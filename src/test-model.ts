import { openSdkStream } from './stream-only-model.js';
import { randomUUID } from 'node:crypto';
import { isValidProbeCall, TEST_MAX_OUTPUT_TOKENS } from './pool/probe.js';
import { streamFinishError } from './proxy-shared.js';
import { poolFailure } from './pool/errors.js';
import { tool, jsonSchema } from 'ai';
import { loadCoreRegistry } from './core/catalog.js';
import { createRegistryModel, createRelayModel } from './core/model.js';
import { loadRegistry } from './registry/io.js';
import { modelTestGuard } from './registry/test-state.js';
import { providerKind } from './registry/provider-kind.js';
import { resolveProviderCredential } from './env.js';
import { getProviderModels, providerModelsById } from './registry/provider-models.js';
import { upstreamHttpStatus } from './codex/upstream-error.js';
import { cachedModelToLocal } from './registry/materialize.js';
import { setContextWindowOverride, setModelNotChat } from './registry/crud.js';

/** Far above any real context window, so a server that checks will refuse it and state its limit. */
const CONTEXT_PROBE_MAX_TOKENS = 100_000_000;

// "maximum context length is N", vLLM's "max_model_len=N". Output-token limits are deliberately not matched.
const CONTEXT_LIMIT_PATTERNS = [
  /max_model_len\s*=\s*(?:max_total_tokens\s*=\s*)?(\d[\d,_]*)/i,
  /maximum context (?:length|window|size)[^0-9]{0,40}?(\d[\d,_]*)/i,
  /context (?:length|window|size) (?:limit )?(?:is|of)[^0-9]{0,10}(\d[\d,_]*)\s*tokens/i,
];

/** The context limit a server states in an error message, or undefined if it states none. */
export function parseContextLimit(text: string): number | undefined {
  for (const pattern of CONTEXT_LIMIT_PATTERNS) {
    const match = pattern.exec(text);
    if (!match?.[1]) continue;
    const value = Number(match[1].replace(/[,_]/g, ''));
    if (Number.isSafeInteger(value) && value >= 1_000 && value < CONTEXT_PROBE_MAX_TOKENS) return value;
  }
  return undefined;
}

function errorText(error: unknown): string {
  if (!error || typeof error !== 'object') return String(error ?? '');
  const e = error as { message?: unknown; responseBody?: unknown; cause?: unknown };
  return [e.message, e.responseBody, e.cause && typeof e.cause === 'object' ? (e.cause as { message?: unknown }).message : undefined]
    .filter((part): part is string => typeof part === 'string')
    .join(' ');
}

const NOT_CHAT_PATTERN = /not a chat model|does not support chat|chat(?: completions?)? (?:is |are )?not supported|only supports? (?:embeddings?|rerank)|is an embedding model/i;

/**
 * True when a failed chat request shows the model is not a chat model: the server says so, or the
 * chat address answers a bare 404 "Not Found" (embedding models on vLLM gateways). A 404 that says
 * anything more ("model not found", "unsupported path") is not counted: the model may chat elsewhere.
 */
export function isNotChatRefusal(error: unknown): boolean {
  const text = errorText(error);
  if (NOT_CHAT_PATTERN.test(text)) return true;
  const status = error && typeof error === 'object' ? (error as { statusCode?: unknown }).statusCode : undefined;
  const letters = text.toLowerCase().replace(/[^a-z]/g, '');
  return status === 404 && /^(?:detail|notfound)+$/.test(letters);
}

/**
 * One request asking for an impossible output length. Many servers refuse it and state their real
 * context size; how the server answers also shows whether the model takes chat requests at all.
 */
export async function probeModel(
  providerId: string, modelId: string, signal: AbortSignal,
  registry = loadCoreRegistry(), current = modelTestGuard({ providerId, modelId }, registry.providers).canMeasure,
): Promise<{ limit?: number; chat?: boolean }> {
  if (signal.aborted || !current()) return {};
  const inspect = (error: unknown): { limit?: number; chat?: boolean } => {
    const limit = parseContextLimit(errorText(error));
    if (limit !== undefined) return { limit, chat: true };
    return isNotChatRefusal(error) ? { chat: false } : {};
  };
  const controller = new AbortController();
  try {
    // Build from the snapshot that was approved, even if the file changes and changes back meanwhile.
    const model = await createRegistryModel(`${providerId}::${modelId}`, { sessionId: `relay-test-${randomUUID()}` }, registry);
    if (signal.aborted || !current()) return {};
    const { stream } = openSdkStream({ model, prompt: 'Reply with OK.', maxOutputTokens: CONTEXT_PROBE_MAX_TOKENS,
      maxRetries: 0, abortSignal: AbortSignal.any([signal, controller.signal]) });
    for await (const part of stream) {
      if (part.type === 'error') return inspect(part.error);
      if (part.type === 'text-delta') { controller.abort(); return { chat: true }; }
      if (part.type === 'finish') return { chat: true };
    }
    return {};
  } catch (error) {
    if (controller.signal.aborted) return { chat: true };
    return inspect(error);
  }
}

export async function measureContextWindow(providerId: string, modelId: string, signal: AbortSignal): Promise<number | undefined> {
  return (await probeModel(providerId, modelId, signal)).limit;
}

export interface ContextCheckResult {
  /** Size the server stated, or undefined when it stated none. */
  measured?: number;
  /** Size Relay showed before the test. */
  previous?: number;
  /** True when the measured size differed from the shown one and was saved. */
  updated: boolean;
  /** True when the size was written as 'measured' (a change, or confirming a guess). */
  saved?: boolean;
  /** True when a hand-typed size was kept instead of the measured one. */
  keptManual: boolean;
  /** true = the server refused chat for this model; false = it took the chat request; absent = unclear. */
  notChat?: boolean;
}

function rememberChatResult(providerId: string, modelId: string, chat: boolean | undefined): void {
  if (chat === undefined) return;
  try {
    setModelNotChat(providerId, modelId, !chat);
  } catch {
    // Display hint only; a failed save must not fail the test.
  }
}

/**
 * Ollama states a model's context size on `/api/show` (`<arch>.context_length`) but never in a refusal,
 * so the huge-output probe finds nothing there. A read-only lookup, free for local and cloud models alike.
 */
export async function ollamaContextLimit(providerId: string, modelId: string, signal: AbortSignal): Promise<number | undefined> {
  try {
    const provider = loadRegistry().providers.find(p => p.id === providerId);
    if (!provider?.enabled || providerKind(provider.id) !== 'ollama' || !provider.api.url || signal.aborted) return undefined;
    const { canVerify } = modelTestGuard({ providerId, modelId }, [provider]);
    const root = provider.api.url.replace(/\/+$/, '').replace(/\/v1$/, '');
    const key = await resolveProviderCredential(provider.id, provider.authRef).catch(() => '');
    if (signal.aborted || !canVerify()) return undefined;
    const upstream = getProviderModels(provider).find(m => m.id === modelId)?.upstreamModelId ?? modelId;
    const response = await fetch(`${root}/api/show`, {
      method: 'POST', signal,
      headers: { 'Content-Type': 'application/json', ...(key && key !== 'ollama' ? { Authorization: `Bearer ${key}` } : {}) },
      body: JSON.stringify({ model: upstream }),
    });
    if (!response.ok) return undefined;
    const info = ((await response.json()) as { model_info?: Record<string, unknown> }).model_info ?? {};
    for (const [name, value] of Object.entries(info)) {
      if (name.endsWith('.context_length') && typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return value;
    }
  } catch { /* no answer: leave the estimate */ }
  return undefined;
}

export async function checkContextWindow(
  providerId: string, modelId: string, signal?: AbortSignal, opts?: { lookupOnly?: boolean },
): Promise<ContextCheckResult> {
  const timeout = AbortSignal.timeout(20_000);
  const bounded = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const registry = loadCoreRegistry();
  const provider = registry.providers.find(p => p.id === providerId);
  const cached = provider?.enabled ? providerModelsById(provider).get(modelId) : undefined;
  if (!provider || !cached) throw new Error('Model is unavailable.');
  const guard = modelTestGuard({ providerId, modelId }, [provider]);
  if (!opts?.lookupOnly && !guard.measureAllowed) {
    throw new Error('Measuring context sizes is only available for custom endpoints and free models.');
  }
  const current = opts?.lookupOnly ? guard.canVerify : guard.canMeasure;
  // lookupOnly skips the huge-output probe (which must never reach a paid model) and only reads what the server states.
  const probe = opts?.lookupOnly ? {} as { limit?: number; chat?: boolean } : await probeModel(providerId, cached.id, bounded, registry, current);
  const measured = probe.limit ?? (providerKind(provider.id) === 'ollama' && !bounded.aborted && current()
    ? await ollamaContextLimit(providerId, modelId, bounded) : undefined);
  if (bounded.aborted || !current()) return { updated: false, keptManual: false };
  rememberChatResult(providerId, modelId, probe.chat);
  const notChat = probe.chat === undefined ? {} : { notChat: !probe.chat };
  const previous = cachedModelToLocal(cached, provider)?.contextWindow;
  const keptManual = provider.contextWindowOverrides?.[cached.id]?.source === 'user';
  // A guess (not reported, typed or measured) that the server confirms is saved too, so it stops being an estimate.
  const confirmsGuess = measured !== undefined && measured === previous
    && (cached?.contextWindowSource === undefined || cached.contextWindowSource === 'models.dev');
  if (measured === undefined || keptManual || (measured === previous && !confirmsGuess)) {
    return { measured, previous, updated: false, keptManual: keptManual && measured !== undefined && measured !== previous, ...notChat };
  }
  let saved = false;
  try {
    saved = setContextWindowOverride(providerId, cached.id, measured, 'measured').ok;
  } catch {
    // Still report what the server said; the next Test can save it.
  }
  return { measured, previous, updated: saved && measured !== previous, saved, keptManual: false, ...notChat };
}

/** One bounded inference request, not a model-list/credential-storage check. */
export async function testModel(
  providerId: string,
  modelId: string,
  signal?: AbortSignal,
  opts?: { withoutTools?: boolean; autoToolChoice?: boolean },
): Promise<any> {
  const provider = loadRegistry().providers.find(p => p.id === providerId);
  const cached = provider?.enabled ? providerModelsById(provider).get(modelId) : undefined;
  if (!provider || !cached) {
    return { ok: false, error: 'Model is no longer available. Refresh this provider.' };
  }
  const { canRecord, canProbe } = modelTestGuard({ providerId, modelId }, [provider]);
  const started = Date.now();
  const timeout = AbortSignal.timeout(30_000);
  const abortSignal = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    const model = await createRelayModel(`${providerId}::${cached.id}`, { sessionId: `relay-test-${randomUUID()}` });
    abortSignal.throwIfAborted();
    if (!canProbe()) throw new DOMException('Model changed during Test', 'AbortError');
    const { stream } = openSdkStream({
      model,
      prompt: opts?.withoutTools
        ? 'Say OK.'
        : 'Call relay_pool_probe with value "ok". Do not perform any other action.',
      maxOutputTokens: TEST_MAX_OUTPUT_TOKENS,
      ...(opts?.withoutTools ? {} : {
        ...(opts?.autoToolChoice ? {} : { toolChoice: 'required' as const }),
        tools: {
          relay_pool_probe: tool({
            description: 'Harmless capability check; never executed.',
            inputSchema: jsonSchema<{ value: string }>({
              type: 'object',
              properties: { value: { type: 'string', enum: ['ok'] } },
              required: ['value'],
              additionalProperties: false,
            }),
          }),
        },
      }),
      maxRetries: 0,
      abortSignal,
    });
    let text = '';
    let finished = false;
    let hitLimit = false;
    let toolsPassed: boolean | undefined;
    for await (const part of stream) {
      if (part.type === 'error') throw part.error;
      if (part.type === 'abort') throw new DOMException('Provider canceled the test', 'AbortError');
      if (part.type === 'tool-input-start' && part.providerExecuted) toolsPassed = false;
      if (part.type === 'text-delta') text += part.text;
      if (part.type === 'tool-call') toolsPassed = toolsPassed !== false && isValidProbeCall(part);
      if (part.type === 'finish') {
        hitLimit = part.finishReason === 'length';
        if (streamFinishError(part.finishReason, part.rawFinishReason)) throw new Error('invalid-finish');
        finished = !hitLimit && part.finishReason !== 'content-filter';
        // A vendor-specific completion may prove chat works. The pool cannot use it.
        if (part.finishReason === 'other') toolsPassed = false;
      }
    }
    abortSignal.throwIfAborted();
    if (!finished || (!text.trim() && !toolsPassed)) {
      if (hitLimit && !text.trim()) {
        return { ok: false, error: 'The model used its whole 1024-token test budget before answering (likely hidden reasoning). It may still work in a real session; try the test again.' };
      }
      return { ok: false, error: 'The model returned no complete text response. Try again or choose another model.' };
    }
    const latencyMs = Date.now() - started;
    if (canRecord()) rememberChatResult(providerId, modelId, true);
    return { ok: true, latencyMs, notChat: false, toolsPassed: toolsPassed === true };
  } catch (error) {
    // Do not retry a canceled request even if its message mentions tools.
    const classified = abortSignal.aborted ? undefined : poolFailure(error);
    if (classified?.kind === 'canceled' || !canRecord()) {
      return { ok: false, error: 'The test was canceled.', transient: true, poolFailure: { kind: 'canceled' } };
    }
    const errTxt = errorText(error);
    // Some OpenAI-compatible servers (e.g. vLLM / NIM) reject tool_choice="required" while still supporting tools in auto mode.
    if (!opts?.withoutTools && !opts?.autoToolChoice && !abortSignal.aborted
      && /tool_choice|auto tool choice|choice.*required|required.*tool/i.test(errTxt) && canProbe()) {
      return testModel(providerId, modelId, signal, { autoToolChoice: true });
    }
    // Some servers (Ollama) refuse the tool part for models that chat fine but cannot call tools.
    // That is a capability, not a failure: retry as a plain chat and report tools as not supported.
    if (!opts?.withoutTools && !abortSignal.aborted && /does not support tools|tools? (?:are|is) not supported|tool calling/i.test(errTxt) && canProbe()) {
      return testModel(providerId, modelId, signal, { withoutTools: true });
    }
    if (!abortSignal.aborted && isNotChatRefusal(error)) {
      rememberChatResult(providerId, modelId, false);
      return { ok: false, notChat: true, error: 'This is not a chat model (the server refused the chat request), so Relay cannot use it. You can hide it.' };
    }
    // Never return raw upstream errors: they can contain keys, headers or request bodies.
    const status = upstreamHttpStatus(error, '');
    const text = errorText(error);
    const message = abortSignal.aborted ? 'No response within 30 seconds, or the test was cancelled.'
      : classified?.kind === 'disabled' && classified.note
        ? `Model unavailable: ${classified.note}.`
      : status === 404 && /unsupported_path|not an? (?:\w+ )?surface/i.test(text)
        ? "This provider's endpoint doesn't serve this model. Try the same model on your other provider for this gateway (e.g. the OpenAI-style one)."
      : status === 403 && /subscription .* does not include model/i.test(text) ? "Your plan doesn't include this model."
      : status === 401 || status === 403 ? 'Access denied. Check the provider key or sign in again.'
      : status === 429 ? 'Provider rate limit reached. Try again later.'
      : status === 402 ? 'Provider quota or credits exhausted.'
      : 'The model could not respond. Check the provider credentials and connection, then try again.';
    // Rate limits, quota, timeouts and server/network errors say nothing about the model itself.
    const transient = abortSignal.aborted || status === 429 || status === 402
      || status === undefined || (typeof status === 'number' && status >= 500);
    return {
      ok: false,
      error: message,
      ...(transient ? { transient: true } : {}),
      ...(classified ? { poolFailure: { kind: classified.kind, ...(classified.note ? { note: classified.note } : {}), ...(classified.status ? { status: classified.status } : {}) } } : {}),
    };
  }
}
