// Anthropic /v1/messages ↔ Vercel AI SDK. One turn per request; Claude Code owns the tool loop.
import { generateText, tool, jsonSchema } from 'ai';
import type { LanguageModel, ModelMessage, ToolResultPart } from 'ai';
import { generatedParts, generateTextStreamingIfRequired, openSdkStream } from './stream-only-model.js';
import {
  sseChunk,
  encodeToolUseId,
  splitToolUseId,
  serializeToolResultContent,
  silenceSdkWarnings,
  type FullStreamPart,
  grabRoundTripSignature,
  streamFinishError,
  isProviderTool,
  withoutToolCalls,
  isToolInput,
  isTruncated,
  wrapToolInput,
} from './proxy-shared.js';
import {
  deepMergeProviderOptions,
  effortProviderOptions,
  thinkingProviderOptions,
  type ReasoningMetadata,
} from './provider-factory.js';
import { resolveUpstreamTools } from './tool-search.js';
import { normalizeToolSchemaForNpm } from './tool-schema.js';
import type { AnthropicRequestMessage, AnthropicToolDefinition } from './proxy-types.js';
import { anthropicErrorType, upstreamHttpStatus } from './codex/upstream-error.js';
import {
  augmentClaudeAgentTool,
  isClaudeAgentTool,
  normalizeClaudeAgentInput,
  registerClaudeAgentInput,
  UnavailableSubagentModelError,
  type SubagentRoutingDecision,
  type SubagentModelRouting,
} from './subagent-model-routing.js';

export { silenceSdkWarnings };

// ── Anthropic request shapes (only the fields we read) ───────────────────────
interface AnthropicBlock {
  type: string;
  text?: string;
  thinking?: string;
  signature?: string;
  id?: string;
  name?: string;
  input?: Record<string, unknown>;
  tool_use_id?: string;
  content?: unknown;
  source?: { type: 'base64' | 'url'; media_type?: string; data?: string; url?: string };
  // internal: resolved tool name for a tool_result, set by annotateToolNames
  _name?: string;
}
interface AnthropicMsg { role: 'user' | 'assistant' | 'system'; content: string | AnthropicBlock[]; }

interface SdkUsage {
  inputTokens?: number;
  outputTokens?: number;
  inputTokenDetails?: {
    noCacheTokens?: number;
    cacheReadTokens?: number;
    cacheWriteTokens?: number;
  };
}

interface AnthropicUsage {
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens?: number;
  cache_creation_input_tokens?: number;
}

/**
 * Anthropic clients expect input_tokens to exclude cache reads, with cache
 * counts reported separately. AI SDK usage reports total prompt tokens plus
 * cached-token details, so preserve both through the translation boundary.
 */
function toAnthropicUsage(usage: SdkUsage | undefined, fallbackInputTokens = 0): AnthropicUsage {
  const totalInput = usage?.inputTokens ?? fallbackInputTokens;
  const cacheRead = usage?.inputTokenDetails?.cacheReadTokens;
  const cacheWrite = usage?.inputTokenDetails?.cacheWriteTokens;
  const noCache = usage?.inputTokenDetails?.noCacheTokens;
  return {
    input_tokens: noCache ?? (cacheRead !== undefined ? Math.max(0, totalInput - cacheRead) : totalInput),
    output_tokens: usage?.outputTokens ?? 0,
    ...(cacheRead !== undefined && cacheRead > 0 ? { cache_read_input_tokens: cacheRead } : {}),
    ...(cacheWrite !== undefined && cacheWrite > 0 ? { cache_creation_input_tokens: cacheWrite } : {}),
  };
}

interface AnthropicTool { name: string; description?: string; input_schema: Record<string, unknown>; }
export interface AnthropicRequest {
  model: string;
  system?: string | Array<string | { text?: string }>;
  messages: AnthropicMsg[];
  tools?: AnthropicTool[];
  tool_choice?: { type: 'auto' | 'any' | 'tool' | 'none'; name?: string };
  max_tokens?: number;
  temperature?: number;
  stream?: boolean;
  thinking?: { type?: string; budget_tokens?: number };
  output_config?: { effort?: string };
}

export interface TranslateRequestOptions {
  /** Fallback when the client omits effort (e.g. Claude Desktop gateway). */
  defaultEffort?: string;
  /** Effort forced on every request (effort-variant catalog entries); wins over the client's. */
  fixedEffort?: string;
  reasoningMetadata?: ReasoningMetadata;
  /** ChatGPT Codex OAuth requires instructions and manages its own output limit. */
  openAiOAuth?: boolean;
  /** Hard cap on tools sent to the provider (e.g. Groq: 128). Excess tools are silently dropped. */
  maxTools?: number;
  /** Diagnostic sink — e.g. surfaces user turns silently dropped by translateMessages. */
  onDebug?: (msg: string) => void;
  /** Request-local Claude Agent model catalog for SDK-backed partner routes. */
  subagentRouting?: SubagentModelRouting;
  /** Request-scoped transport headers (for example OpenCode Go conversation identity). */
  requestHeaders?: Record<string, string>;
}

/** Read reasoning effort from an Anthropic-format request body. */
export function anthropicEffortFromRequest(body: AnthropicRequest): string | undefined {
  const effort = body.output_config?.effort;
  if (typeof effort === 'string' && effort.trim()) return effort.trim();
  return undefined;
}

export interface SdkCallParams {
  abortSignal?: AbortSignal;
  instructions?: string;
  messages: ModelMessage[];
  tools?: Record<string, ReturnType<typeof tool>>;
  toolChoice?: 'auto' | 'required' | 'none' | { type: 'tool'; toolName: string };
  maxOutputTokens?: number;
  temperature?: number;
  providerOptions?: Record<string, Record<string, unknown>>;
  /** Request-scoped transport headers passed to the AI SDK on every upstream attempt. */
  headers?: Record<string, string>;
  /** Internal response-normalization metadata; never forwarded to an SDK provider. */
  subagentRouting?: SubagentModelRouting;
}

// ── system ───────────────────────────────────────────────────────────────────
function systemToString(system: AnthropicRequest['system']): string | undefined {
  if (!system) return undefined;
  if (typeof system === 'string') return system;
  return system.map(b => (typeof b === 'string' ? b : b.text ?? '')).join('\n');
}

// Claude Code injects context (skills list, system-reminders) as role:'system'
// messages inside the messages array — fold into the system prompt so they aren't dropped.
function inlineSystemText(messages: AnthropicMsg[]): string[] {
  const parts: string[] = [];
  for (const msg of messages) {
    if (msg.role !== 'system') continue;
    const text = typeof msg.content === 'string'
      ? msg.content
      : msg.content.map(b => b.text ?? '').join('\n');
    if (text.trim()) parts.push(text.trim());
  }
  return parts;
}

// ── images ───────────────────────────────────────────────────────────────────
function imagePart(block: AnthropicBlock): { type: 'file'; mediaType: string; data: Uint8Array | { type: 'url'; url: URL } } | null {
  const src = block.source;
  if (!src) return null;
  if (src.type === 'base64' && src.data) {
    return { type: 'file', mediaType: src.media_type ?? 'image', data: Buffer.from(src.data, 'base64') };
  }
  if (src.type === 'url' && src.url) {
    return { type: 'file', mediaType: src.media_type ?? 'image', data: { type: 'url', url: new URL(src.url) } };
  }
  return null;
}

/** Preserve tool-returned images as native SDK content instead of JSON text. */
function toolResultOutput(content: unknown): ToolResultPart['output'] {
  if (!Array.isArray(content) || !content.some(block => block?.type === 'image')) {
    return { type: 'text', value: serializeToolResultContent(content) };
  }
  return {
    type: 'content',
    value: content.map((block: AnthropicBlock | null) => {
      if (block?.type === 'image') {
        const image = imagePart(block);
        if (image) return {
          type: 'file' as const,
          mediaType: image.mediaType,
          data: image.data instanceof Uint8Array ? { type: 'data' as const, data: image.data } : image.data,
        };
      }
      return { type: 'text' as const, text: block?.type === 'text' ? block.text ?? '' : serializeToolResultContent(block) };
    }),
  };
}

// ── tool_result name resolution (tool messages need the tool name) ────────────
export function annotateToolNames(messages: AnthropicMsg[]): void {
  const nameById = new Map<string, string>();
  const unmatched: AnthropicBlock[] = [];
  for (const msg of messages) {
    if (!Array.isArray(msg.content)) continue;
    for (const b of msg.content) {
      if (b.type === 'tool_use' && b.id && b.name) nameById.set(splitToolUseId(b.id).rawId, b.name);
      if (b.type === 'tool_result' && b.tool_use_id) {
        b._name = nameById.get(splitToolUseId(b.tool_use_id).rawId);
        if (!b._name) unmatched.push(b);
      }
    }
  }
  // Only out-of-order results can take a name from a later turn.
  for (const b of unmatched) b._name = nameById.get(splitToolUseId(b.tool_use_id!).rawId);
}

function thinkingToSdkPart(
  block: AnthropicBlock,
  npm: string,
): Record<string, unknown> | null {
  const text = block.thinking ?? '';
  if (npm === '@ai-sdk/openai' && !block.signature && !text.trim()) return null;

  const part: Record<string, unknown> = { type: 'reasoning', text };
  if (block.signature) {
    if (npm === '@ai-sdk/google') {
      part.providerOptions = { google: { thoughtSignature: block.signature } };
    } else if (npm === '@ai-sdk/openai' || npm === '@ai-sdk/openai-compatible') {
      part.providerOptions = { openai: { reasoningEncryptedContent: block.signature } };
    }
  }
  return part;
}

// ── messages: Anthropic → SDK ModelMessage[] ─────────────────────────────────
export function translateMessages(
  messages: AnthropicMsg[],
  npm: string,
  onDebug?: (msg: string) => void,
): ModelMessage[] {
  const isGoogle = npm === '@ai-sdk/google';
  const out: ModelMessage[] = [];

  for (const msg of messages) {
    const blocks: AnthropicBlock[] = typeof msg.content === 'string'
      ? [{ type: 'text', text: msg.content }]
      : msg.content ?? [];

    if (msg.role === 'user') {
      const toolResults = blocks.filter(b => b.type === 'tool_result');
      const parts: Array<Record<string, unknown>> = [];
      for (const b of blocks) {
        if (b.type === 'text') parts.push({ type: 'text', text: b.text ?? '' });
        else if (b.type === 'image') { const p = imagePart(b); if (p) parts.push(p); }
      }
      if (blocks.length && !toolResults.length && !parts.length) {
        const types = blocks.map(b => b.type).join(', ');
        onDebug?.(`sdk: dropped user turn with unrecognized block types: [${types}]`);
      }
      if (toolResults.length) {
        out.push({
          role: 'tool',
          content: toolResults.map(tr => ({
            type: 'tool-result',
            toolCallId: splitToolUseId(tr.tool_use_id ?? '').rawId,
            toolName: tr._name ?? 'unknown',
            output: toolResultOutput(tr.content),
          })),
        } as unknown as ModelMessage);
      }
      if (parts.length) out.push({ role: 'user', content: parts } as unknown as ModelMessage);
    } else if (msg.role === 'assistant') {
      const parts: Array<Record<string, unknown>> = [];
      for (const b of blocks) {
        if (b.type === 'text') {
          parts.push({ type: 'text', text: b.text ?? '' });
        } else if (b.type === 'thinking') {
          const part = thinkingToSdkPart(b, npm);
          if (part) parts.push(part);
        } else if (b.type === 'tool_use' && b.id) {
          const { rawId, thoughtSignature } = splitToolUseId(b.id);
          const part: Record<string, unknown> = {
            type: 'tool-call', toolCallId: rawId, toolName: b.name, input: b.input ?? {},
          };
          if (thoughtSignature && isGoogle) part.providerOptions = { google: { thoughtSignature } };
          parts.push(part);
        }
      }
      if (parts.length) out.push({ role: 'assistant', content: parts } as unknown as ModelMessage);
    }
  }

  return out;
}

/** Strip top-level null values so models that emit `null` for optional params don't fail schema validation. */
function stripNullInputs(input: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) {
    if (v !== null) out[k] = v;
  }
  return out;
}

export function translateTools(anthropicTools?: AnthropicTool[], npm?: string): Record<string, ReturnType<typeof tool>> | undefined {
  if (!anthropicTools?.length) return undefined;
  const tools: Record<string, ReturnType<typeof tool>> = {};
  for (const t of anthropicTools) {
    if (!t.name || !t.input_schema) continue;
    tools[t.name] = tool({
      description: t.description ?? '',
      inputSchema: jsonSchema(normalizeToolSchemaForNpm(t.input_schema, npm)),
    });
  }
  return Object.keys(tools).length ? tools : undefined;
}

export function translateToolChoice(tc: AnthropicRequest['tool_choice']): SdkCallParams['toolChoice'] {
  if (!tc) return undefined;
  if (tc.type === 'auto' || tc.type === 'none') return tc.type;
  if (tc.type === 'any') return 'required';
  if (tc.type === 'tool' && tc.name) return { type: 'tool', toolName: tc.name };
  return undefined;
}

export function translateRequest(
  body: AnthropicRequest,
  npm: string,
  options?: TranslateRequestOptions,
): SdkCallParams {
  const messages = body.messages ?? [];
  annotateToolNames(messages);

  // Fold inline role:'system' messages (skills list, system-reminders) into the
  // system prompt so they aren't dropped.
  const baseSystem = systemToString(body.system);
  const inlineParts = inlineSystemText(messages);
  const systemText = [baseSystem, ...inlineParts].filter(s => s && s.trim()).join('\n\n')
    || (options?.openAiOAuth ? 'You are a coding assistant.' : undefined);

  // resolveUpstreamTools uses the shared proxy types; the adapter keeps its own
  // minimal request shapes, so cast at this boundary.
  let upstreamTools = body.tool_choice?.type === 'none' ? [] : resolveUpstreamTools(
    body.tools as unknown as AnthropicToolDefinition[] | undefined,
    messages as unknown as AnthropicRequestMessage[],
  ) as unknown as AnthropicTool[];
  if (options?.maxTools !== undefined && upstreamTools.length > options.maxTools) {
    upstreamTools = upstreamTools.slice(0, options.maxTools);
  }
  let responseSubagentRouting: SubagentModelRouting | undefined;
  if (options?.subagentRouting) {
    const agentIndex = upstreamTools.findIndex(toolDefinition => (
      isClaudeAgentTool(toolDefinition as AnthropicToolDefinition)
    ));
    if (agentIndex >= 0) {
      upstreamTools = upstreamTools.map((toolDefinition, index) => (
        index === agentIndex
          ? augmentClaudeAgentTool(
            toolDefinition as AnthropicToolDefinition,
            options.subagentRouting!,
          ) as AnthropicTool
          : toolDefinition
      ));
      responseSubagentRouting = options.subagentRouting;
    }
  }
  const effort = options?.fixedEffort ?? anthropicEffortFromRequest(body) ?? options?.defaultEffort;
  let providerOptions = deepMergeProviderOptions(
    thinkingProviderOptions(npm),
    effortProviderOptions(npm, effort, options?.reasoningMetadata?.upstreamModelId ?? body.model, options?.reasoningMetadata),
  );

  // ChatGPT Codex OAuth backend requires `instructions` in providerOptions and
  // rejects the standard `system` field. It also manages its own output limit.
  if (options?.openAiOAuth && systemText) {
    providerOptions = deepMergeProviderOptions(providerOptions, {
      openai: { instructions: systemText },
    });
  }

  return {
    instructions: options?.openAiOAuth ? undefined : systemText,
    messages: translateMessages(messages, npm, options?.onDebug),
    tools: translateTools(upstreamTools.length ? upstreamTools : undefined, npm),
    toolChoice: translateToolChoice(body.tool_choice),
    maxOutputTokens: options?.openAiOAuth ? undefined : body.max_tokens,
    temperature: body.temperature,
    providerOptions,
    headers: options?.requestHeaders,
    subagentRouting: responseSubagentRouting,
  };
}

// ── response: SDK fullStream → Anthropic SSE ─────────────────────────────────
type WriteFn = (chunk: string) => void;

type LogFn = (msg: () => string) => void;

function logSubagentDecision(log: LogFn | undefined, decision: SubagentRoutingDecision): void {
  if (!log || decision.kind === 'fork' || decision.kind === 'explicit') return;
  log(() => decision.kind === 'family-fallback'
    ? `sdk Agent model "${decision.requestedModelId}" unavailable; using parent ${decision.resolvedModelId}`
    : `sdk Agent model ${decision.kind}: ${'requestedModelId' in decision ? `${decision.requestedModelId} -> ` : ''}${decision.resolvedModelId}`);
}

// Validation must not register a subagent route or cache a signature until the
// entire turn completes. Claude can act on an individual content_block_stop.
function deferredToolUse(
  part: FullStreamPart,
  seen: Set<string>,
  routing?: SubagentModelRouting,
  log?: LogFn,
  start?: FullStreamPart,
) {
  const { toolName: name, toolCallId: id } = part;
  const input = part.input == null ? part.input : wrapToolInput(part.input);
  if (!id?.trim() || seen.has(id) || !name?.trim() || input == null
    || (start?.toolName && start.toolName !== name)) throw new Error('Invalid tool call');
  seen.add(id);
  const agent = routing && name === 'Agent' ? normalizeClaudeAgentInput(input, routing) : undefined;
  const signature = (start && grabRoundTripSignature(start)) ?? grabRoundTripSignature(part);
  return Object.assign(() => {
    const args = agent && routing ? registerClaudeAgentInput(agent, routing).input : input;
    if (agent) logSubagentDecision(log, agent.decision);
    return { type: 'tool_use', id: part.getToolUseId?.() ?? encodeToolUseId(id, signature), name, input: stripNullInputs(args) };
  }, { cutOff: !isToolInput(part.input) });
}

export async function writeAnthropicStream(
  fullStream: AsyncIterable<FullStreamPart>,
  modelId: string,
  write: WriteFn,
  log?: LogFn,
  estimatedInputTokens = 0,
  subagentRouting?: SubagentModelRouting,
): Promise<void> {
  const messageId = 'msg_' + Date.now();
  let blockIndex = -1;
  let started = false;
  let openType: 'text' | 'thinking' | 'tool' | null = null;
  let pendingThinkingSig: string | undefined;
  const pendingToolStarts = new Map<string, FullStreamPart>();
  let finishReason = 'end_turn';
  let finished = false;
  let usage: AnthropicUsage = { input_tokens: estimatedInputTokens, output_tokens: 0 };

  const emit = (event: string, data: unknown) => write(sseChunk(event, data));
  const ensureStart = () => {
    if (started) return;
    emit('message_start', {
      type: 'message_start',
      message: {
        id: messageId, type: 'message', role: 'assistant', content: [],
        model: modelId, stop_reason: null, stop_sequence: null,
        usage: { input_tokens: estimatedInputTokens, output_tokens: 0 },
      },
    });
    started = true;
  };
  const closeOpen = (complete = true) => {
    if (openType === 'thinking' && (complete || pendingThinkingSig)) {
      emit('content_block_delta', {
        type: 'content_block_delta', index: blockIndex,
        delta: { type: 'signature_delta', signature: pendingThinkingSig ?? '' },
      });
      pendingThinkingSig = undefined;
    }
    if (openType) emit('content_block_stop', { type: 'content_block_stop', index: blockIndex });
    openType = null;
  };
  const openBlock = (type: 'text' | 'thinking' | 'tool', contentBlock: unknown) => {
    ensureStart(); closeOpen(); blockIndex++; openType = type;
    emit('content_block_start', { type: 'content_block_start', index: blockIndex, content_block: contentBlock });
  };

  const writeContent = (part: FullStreamPart) => {
    switch (part.type) {
      case 'start': ensureStart(); break;

      case 'reasoning-start':
        openBlock('thinking', { type: 'thinking', thinking: '', signature: '' });
        break;
      case 'reasoning-delta':
        if (openType !== 'thinking') openBlock('thinking', { type: 'thinking', thinking: '', signature: '' });
        emit('content_block_delta', {
          type: 'content_block_delta', index: blockIndex,
          delta: { type: 'thinking_delta', thinking: part.text ?? '' },
        });
        break;
      case 'reasoning-end': {
        const sig = grabRoundTripSignature(part);
        if (sig) pendingThinkingSig = sig;
        break;
      }

      case 'text-start':
        openBlock('text', { type: 'text', text: '' });
        break;
      case 'text-delta':
        if (openType !== 'text') openBlock('text', { type: 'text', text: '' });
        emit('content_block_delta', {
          type: 'content_block_delta', index: blockIndex,
          delta: { type: 'text_delta', text: part.text ?? '' },
        });
        break;
    }
  };

  // Keep streaming prose immediately. Only defer the first complete tool and
  // what follows it, preserving the positions of interleaved reasoning blocks.
  const pending: (FullStreamPart | ReturnType<typeof deferredToolUse>)[] = [];
  const flushVisibleText = () => {
    // Never execute deferred tool callbacks or finish unsigned thinking on
    // failure. Detach before writing so a broken sink cannot replay the text.
    let newBlock = true;
    for (const item of pending.splice(0)) {
      if (typeof item === 'function' || item.type !== 'text-delta') {
        newBlock = true;
      } else if (item.text) {
        if (newBlock) closeOpen(false);
        writeContent(item);
        newBlock = false;
      }
    }
  };
  const fail = (message: string, type = 'api_error') => {
    flushVisibleText();
    emit('error', { type: 'error', error: { type, message } });
    return false;
  };
  const seen = new Set<string>();
  const hosted = new Set<string>();
  let incomplete = false;
  const consume = (part: FullStreamPart) => {
    switch (part.type) {
      case 'tool-input-start': {
        const id = part.id ?? part.toolCallId ?? '';
        if (isProviderTool(hosted, id, part)) break;
        const previous = pendingToolStarts.get(id);
        if (previous?.toolName && part.toolName && previous.toolName !== part.toolName) return fail('Invalid tool call');
        pendingToolStarts.set(id, previous ? {
          ...part, toolName: previous.toolName || part.toolName,
          providerMetadata: grabRoundTripSignature(previous) ? previous.providerMetadata : part.providerMetadata,
        } : part);
        break;
      }
      case 'tool-input-delta':
      case 'tool-input-end':
        break;
      case 'tool-call': {
        const inputId = part.toolCallId ?? '';
        const start = pendingToolStarts.get(inputId);
        pendingToolStarts.delete(inputId);
        if (isProviderTool(hosted, inputId, part)) break;
        try {
          pending.push(deferredToolUse(part, seen, subagentRouting, log, start));
        } catch (error) {
          if (!(error instanceof UnavailableSubagentModelError)) return fail('Invalid tool call');
          return fail(error.message, anthropicErrorType(error.statusCode));
        }
        break;
      }

      case 'abort':
        return fail(part.reason || 'Upstream stream aborted');
      case 'finish': {
        const failure = streamFinishError(part.finishReason, part.rawFinishReason);
        if (failure) return fail(failure);
        incomplete = isTruncated(part.finishReason);
        if (pendingToolStarts.size && !incomplete) {
          return fail('Upstream stream ended with incomplete tool arguments');
        }
        finished = true;
        if (part.totalUsage) {
          usage = toAnthropicUsage(part.totalUsage, estimatedInputTokens);
        }
        if (!incomplete && (seen.size || (!hosted.size && part.finishReason === 'tool-calls'))) finishReason = 'tool_use';
        else if (part.finishReason === 'length') finishReason = 'max_tokens';
        break;
      }

      case 'error': {
        const e = part.error as { data?: unknown; message?: string } | undefined;
        const errMsg = e?.message || (typeof part.error === 'string' ? part.error : JSON.stringify(e?.data ?? part.error)) || 'Upstream stream failed';
        const errorType = anthropicErrorType(upstreamHttpStatus(part.error, errMsg));
        log?.(() => `sdk stream error (${errorType}): ${errMsg}`);
        return fail(errMsg, errorType);
      }

      default:
        if (!pending.length) writeContent(part);
        else if (part.type.startsWith('text-') || part.type.startsWith('reasoning-')) pending.push(part);
    }
    return true;
  };
  try {
    for await (const part of fullStream) if (!consume(part)) return;
  } catch (error) {
    // Pool iterators throw instead of yielding an error event. Their caller
    // handles the terminal error and must see the original cause.
    try { flushVisibleText(); } catch { /* the client may already be gone */ }
    throw error;
  }

  if (!finished) {
    fail('Upstream stream ended without a finish event');
    return;
  }
  for (const item of pending) {
    if (typeof item !== 'function') { writeContent(item); continue; }
    if (incomplete && item.cutOff) continue;
    const tool = item();
    openBlock('tool', { ...tool, input: {} });
    emit('content_block_delta', {
      type: 'content_block_delta', index: blockIndex,
      delta: { type: 'input_json_delta', partial_json: JSON.stringify(tool.input) },
    });
    closeOpen();
  }
  closeOpen();
  ensureStart();
  emit('message_delta', { type: 'message_delta', delta: { stop_reason: finishReason, stop_sequence: null }, usage });
  emit('message_stop', { type: 'message_stop' });
}

// ── high-level entry points ──────────────────────────────────────────────────
export async function streamAnthropicResponse(
  model: LanguageModel,
  params: SdkCallParams,
  modelId: string,
  write: WriteFn,
  log?: LogFn,
  estimatedInputTokens = 0,
): Promise<void> {
  const { subagentRouting, ...providerParams } = params;
  const { stream } = openSdkStream({ model, ...providerParams } as Parameters<typeof openSdkStream>[0]);

  await writeAnthropicStream(
    (params.toolChoice === 'none' ? withoutToolCalls(stream) : stream) as AsyncIterable<FullStreamPart>,
    modelId,
    write,
    log,
    estimatedInputTokens,
    subagentRouting,
  );
}

export async function generateAnthropicResponse(
  model: LanguageModel,
  params: SdkCallParams,
  modelId: string,
  options?: { forceStream?: boolean; log?: LogFn },
): Promise<Record<string, unknown>> {
  const { subagentRouting, ...providerParams } = params;
  const result = await generateTextStreamingIfRequired(
    { model, ...providerParams } as Parameters<typeof generateText>[0], options?.forceStream,
  );
  const { finishReason, usage } = result;
  if (finishReason === 'error') throw new Error('Upstream generation failed');
  const seen = new Set<string>();
  const content: ({ type: 'text'; text: string } | ReturnType<typeof deferredToolUse>)[] = [];
  let hosted = false;
  for (const part of generatedParts(result)) {
    if (part.type === 'text' && part.text) content.push({ type: 'text', text: part.text });
    if (part.type !== 'tool-call' || params.toolChoice === 'none') continue;
    if (isTruncated(finishReason) && !isToolInput(part.input)) continue;
    if (part.providerExecuted) { hosted = true; continue; }
    content.push(deferredToolUse(part as FullStreamPart, seen, subagentRouting, options?.log));
  }
  return {
    id: 'msg_' + Date.now(), type: 'message', role: 'assistant', model: modelId,
    content: content.map(part => typeof part === 'function' ? part() : part),
    stop_reason: (seen.size && !isTruncated(finishReason)) || (params.toolChoice !== 'none' && !hosted && finishReason === 'tool-calls')
      ? 'tool_use' : finishReason === 'length' ? 'max_tokens' : 'end_turn',
    usage: toAnthropicUsage(usage),
  };
}
