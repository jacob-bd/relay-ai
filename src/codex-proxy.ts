import { FREE_POOL_MODEL_ID, type CodexPoolRuntime } from './pool/codex-runtime.js';
import { GENERIC_SSE_KEEPALIVE, startPoolSseKeepalive, startPoolWsKeepalive } from './pool/keepalive.js';
// Local Responses API proxy for Codex (Tier 2 registry models).
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Socket } from 'node:net';
import { WebSocket } from 'ws';
import type { LanguageModel } from 'ai';
import { readBody, extractApiKey, pipeResponseBody, responseAbortSignal, sendJson } from './http-utils.js';
import { routeLookupIds } from './context-model-id.js';
import {
  CODEX_APP_AUTO_COMPACT_RATIO,
  parseCodexAppModelSlug,
  codexAppModelSlug,
} from './codex/app-profile.js';
import { createLanguageModel, maxToolsForNpm, withAnthropicThinkingDisplay, type VertexProviderConfig } from './provider-factory.js';
import {
  estimateValueChars,
  estimateResponsesBodyChars,
  charsPerToken,
  conversationKey,
  noteModelFamily,
  recordUsageCalibration,
  parseContextOverflow,
  parseImageTooLarge,
  parseImageUnsupported,
} from './codex-context-budget.js';
import { fitImagesInInput, imagePolicyForRoute, reactiveImagePolicyForRoute, stripImagesInInput } from './image-fit.js';
import { applySummaryCheckpoint, autoSummarizeMode, buildSummaryParams, hasMatchingCheckpoint } from './codex-auto-summarize.js';
import { providerKind } from './registry/provider-kind.js';
import { localTimestamp } from './trace-log.js';
import { applyClaudeCodeOAuthIdentity } from './oauth/claude-code-identity.js';
import {
  translateResponsesRequest,
  streamResponsesResponse,
  generateResponsesResponse,
  writeResponsesErrorStream,
  formatRelayUsage,
  overflowError,
  liftAdditionalToolsInput,
  collectSummaryText,
  writeResponsesCreated,
  newResponseId,
  appendCompactionInstruction,
  streamCompactionResponse,
  generateCompactionResponse,
  type CodexSdkCallParams,
  type ResponsesInputItem,
  type ResponsesStreamSummary,
  type ResponsesTool,
} from './codex-responses-adapter.js';
import { silenceSdkWarnings } from './sdk-adapter.js';
import { formatUpstreamError, upstreamHttpStatus } from './codex/upstream-error.js';
import {getCodexProxyDebugLogPath, makeTraceLogger, resetCodexBodyDumpLog, appendCodexBodyDump, localIsoTimestamp } from './trace-log.js';
import { classifyCodexMixedDispatch, isNativeCodexImagePath, parseMixedProxyPath } from './codex/routing.js';
import { forwardNativeCodexHttp, allowlistedNativeHeaders, nativeResponsesWebSocketOptions, prepareNativeCodexBody } from './codex/native-forward.js';
import {
  createNativePayloadRelay,
  resolveRoutedCollaborationInput,
  stripCodexCollaborationTools,
} from './codex/collaboration-payload.js';
import { appendCodexRouteAudit } from './codex/route-audit.js';
import { extractConversationId, openCodeGoHeaders } from './opencode-session.js';
import { poolErrorDetail } from './pool/diagnostic.js';

/**
 * Pull the full `response` object out of a single SSE event chunk if it's the
 * terminal `response.completed` or `response.incomplete` event. Each write()/
 * sendWsEvent() call in the
 * streaming path carries exactly one complete "event: X\ndata: {...}\n\n" chunk
 * (see codex-responses-adapter.ts's `emit`/`sseChunk`), so no cross-call buffering
 * is needed here.
 */
function captureCompletedResponse(sseText: string): Record<string, unknown> | undefined {
  if (!sseText.includes('response.completed') && !sseText.includes('response.incomplete')) return undefined;
  const dataLine = sseText.split('\n').find(l => l.startsWith('data:'));
  if (!dataLine) return undefined;
  try {
    const obj = JSON.parse(dataLine.slice(5).trim()) as { type?: string; response?: unknown };
    if (obj && (obj.type === 'response.completed' || obj.type === 'response.incomplete') && obj.response && typeof obj.response === 'object') {
      return obj.response as Record<string, unknown>;
    }
  } catch {
    // ignore — not our event to parse
  }
  return undefined;
}

const MAX_EXTERNAL_RESPONSE_STATES = 8;
const EXTERNAL_TOOL_OUTPUT_TYPES = new Set([
  'function_call_output',
  'custom_tool_call_output',
  'tool_search_output',
]);
/** Assistant tool-call items — present when Codex replays full history, absent in a delta. */
const EXTERNAL_TOOL_CALL_TYPES = new Set([
  'function_call',
  'custom_tool_call',
  'tool_search_call',
]);

interface ExternalResponseState {
  input: ResponsesInputItem[];
  output: ResponsesInputItem[];
}

function responsesInputItems(input: unknown): ResponsesInputItem[] {
  if (Array.isArray(input)) return input as ResponsesInputItem[];
  if (typeof input === 'string') {
    return [{ type: 'message', role: 'user', content: input }];
  }
  return [];
}

function isExternalToolOutputItem(item: unknown): boolean {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const type = (item as { type?: unknown }).type;
  return typeof type === 'string' && EXTERNAL_TOOL_OUTPUT_TYPES.has(type);
}

function isExternalToolCallItem(item: unknown): boolean {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const type = (item as { type?: unknown }).type;
  return typeof type === 'string' && EXTERNAL_TOOL_CALL_TYPES.has(type);
}

function isExternalHistoryItem(item: ResponsesInputItem): boolean {
  return isExternalToolCallItem(item)
    || ('role' in item && item.role === 'assistant')
    || item.type === 'reasoning'
    || item.type === 'compaction'
    || item.type === 'context_compaction';
}

/**
 * A Codex continuation is a *delta*: tool outputs for the previous turn's calls,
 * and nothing else — except when the user types while a tool is running, which
 * appends their message to the same batch. Requiring every item to be a tool
 * output treated that batch as full history, skipped state reconstruction, and
 * forwarded an orphaned tool result with no matching call (live upstream 400).
 * This helper only recognizes tool-result deltas. User-message deltas and
 * full-history replays are distinguished by resolveExternalContinuation.
 */
export function isExternalToolContinuation(input: unknown): input is ResponsesInputItem[] {
  return Array.isArray(input)
    && input.length > 0
    && input.some(isExternalToolOutputItem)
    && !input.some(isExternalToolCallItem);
}

/**
 * Chars sent upstream: instructions, tool definitions (the Codex app sends
 * ~120k tokens of them), and messages. Images anywhere — including inside tool
 * results — count as a few thousand vision tokens, not their base64 length
 * (see estimateValueChars), so the guard neither misses tools nor over-trims.
 */
export function estimateCodexRequestChars(params: CodexSdkCallParams): number {
  let chars = (params.instructions ?? '').length;
  if (params.tools) chars += estimateValueChars(params.tools);
  for (const msg of params.messages) {
    if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (!part || typeof part !== 'object') continue;
        const p = part as Record<string, unknown>;
        chars += estimateValueChars(typeof p['text'] === 'string' ? p['text'] : part);
      }
    } else if (typeof msg.content === 'string') {
      chars += msg.content.length;
    }
  }
  return chars;
}


function clipTextForContext(text: string, maxChars: number): string {
  if (text.length <= maxChars) return text;
  const marker = `\n\n[... ${text.length} chars clipped from oversized context item ...]\n\n`;
  const edge = Math.max(1, Math.floor((maxChars - marker.length) / 2));
  return `${text.slice(0, edge)}${marker}${text.slice(-edge)}`;
}

function clipLargeTextParts(params: CodexSdkCallParams, maxCharsPerPart: number): CodexSdkCallParams {
  const messages = params.messages.map(msg => {
    if (typeof msg.content === 'string') {
      return { ...msg, content: clipTextForContext(msg.content, maxCharsPerPart) };
    }
    if (!Array.isArray(msg.content)) return msg;
    return {
      ...msg,
      content: msg.content.map(part => {
        if (!part || typeof part !== 'object') return part;
        const p = part as Record<string, unknown>;
        if (p['type'] === 'tool-result') {
          const output = p['output'] as Record<string, unknown> | undefined;
          if (!output) return part;
          if (typeof output['value'] === 'string' && (output['type'] === 'text' || output['type'] === 'error-text')) {
            return { ...p, output: { ...output, value: clipTextForContext(output['value'], maxCharsPerPart) } };
          }
          if (output['type'] === 'json') {
            return { ...p, output: { type: 'text', value: clipTextForContext(JSON.stringify(output['value']), maxCharsPerPart) } };
          }
          return part;
        }
        if (typeof p.text !== 'string') return part;
        return { ...p, text: clipTextForContext(p.text, maxCharsPerPart) };
      }),
    };
  }) as CodexSdkCallParams['messages'];

  return {
    ...params,
    messages,
  };
}

function trimToContextLimit(params: CodexSdkCallParams, contextWindow: number, charLimit = Math.floor(contextWindow * 0.85) * 3): CodexSdkCallParams {
  if (estimateCodexRequestChars(params) <= charLimit) return params;
  let messages = [...params.messages];
  while (messages.length > 1 && estimateCodexRequestChars({ ...params, messages }) > charLimit) {
    messages = messages.slice(1);
    while (messages.length > 1 && messages[0]!.role !== 'user') {
      messages = messages.slice(1);
    }
  }
  // Drop orphaned tool-result messages whose tool_use was in a trimmed assistant message.
  // Any role:'tool' message before the first role:'assistant' is orphaned.
  const firstAssistant = messages.findIndex(m => m.role === 'assistant');
  if (firstAssistant > 0) {
    messages = messages.filter((m, i) => i >= firstAssistant || m.role !== 'tool');
  }
  // Safety floor: if trimming would gut the request to <3 messages from >=3 (e.g. a
  // compaction payload), don't drop messages further — but still clip oversized text
  // parts so an unbounded payload isn't sent upstream untouched.
  if (messages.length < 3 && params.messages.length >= 3) {
    return clipLargeTextParts(params, 12_000);
  }
  if (messages.length === 0) {
    messages = [{ role: 'user', content: [{ type: 'text', text: '' }] } as typeof messages[0]];
  }
  return { ...params, messages };
}

/** Prompt-based compaction (codex-rs templates/compact/prompt.md) opens with this
 *  sentence, sent as the final user message of the compaction turn. */
const COMPACTION_PROMPT_MARKER = 'You are performing a CONTEXT CHECKPOINT COMPACTION';

function inputItemText(content: unknown): string {
  if (typeof content === 'string') return content;
  if (!Array.isArray(content)) return '';
  return content
    .map(p => (p && typeof p === 'object' && typeof (p as { text?: unknown }).text === 'string' ? (p as { text: string }).text : ''))
    .join('');
}

/**
 * Codex marks compaction requests explicitly, so detect the markers instead of
 * guessing from size. Size heuristics misclassified large normal agentic turns
 * (observed live: a 29-message review turn with 131 tools crossed the old
 * bodyBytes threshold and had its tools stripped mid-task, priming the model
 * to free-run). Remote compaction v2 appends a `compaction_trigger` input item
 * — a request control that never appears in durable history; the older
 * prompt-based path sends the checkpoint prompt as the final user message.
 */
export function isLikelyCodexCompactionRequest(body: Record<string, unknown>): boolean {
  if (!Array.isArray(body.input)) return false;
  const items = body.input as Array<Record<string, unknown> | null>;
  if (items.some(item => item && typeof item === 'object' && item.type === 'compaction_trigger')) {
    return true;
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (!item || typeof item !== 'object' || !('role' in item)) continue;
    // Only the LAST message counts — the marker quoted mid-history (e.g. in a
    // reviewed diff) must not classify a normal turn as compaction.
    return inputItemText(item.content).trimStart().startsWith(COMPACTION_PROMPT_MARKER);
  }
  return false;
}

/**
 * True only for remote compaction v2 (a `compaction_trigger` control item) — NOT the
 * v1 prompt-based path (which already works via a normal message reply) and NOT the
 * durable `compaction`/`context_compaction` history items that appear on every
 * post-compaction turn. v2 needs a synthesized single `compaction` output item
 * (see codex-responses-adapter's compaction path); the v1 path must stay untouched.
 */
export function isCodexV2CompactionRequest(body: Record<string, unknown>): boolean {
  if (!Array.isArray(body.input)) return false;
  return (body.input as Array<Record<string, unknown> | null>).some(
    item => item && typeof item === 'object' && item.type === 'compaction_trigger',
  );
}

/**
 * A compaction summary is a short paragraph, never a long document. Observed live:
 * grok-4.5 given a stripped-tools compaction request can free-run into a text
 * repetition loop (same ~200-char tail regenerated forever, no finish) instead of
 * producing a short summary and stopping. Capping output bounds that failure to a
 * fixed, short delay instead of an indefinite hang the user has to kill by hand.
 */
const COMPACTION_MAX_OUTPUT_TOKENS = 4_000;

/**
 * The SDK surfaces most upstream failures as an `error` stream part rather than a
 * throw, so `streamResponsesResponse` emits `response.failed` to Codex and returns
 * normally. Recording that as `outcome: 'ok'` made the route audit — the one file
 * we ask users for — report a clean run for sessions that failed on every turn.
 */
export function streamOutcome(
  failure: ResponsesStreamSummary | undefined,
  okStatus: number | string,
): { outcome: 'ok' | 'error'; status: number | string } {
  if (!failure) return { outcome: 'ok', status: okStatus };
  if (failure.incompleteReason) return { outcome: 'error', status: 'response.incomplete' };
  return {
    outcome: 'error',
    status: failure.errorStatus
      ?? (failure.errorMessage ? upstreamHttpStatus(undefined, failure.errorMessage) : 'stream-aborted'),
  };
}

export function protectCodexCompactionParams(
  body: Record<string, unknown>,
  params: CodexSdkCallParams,
  contextWindow: number,
  charsPerToken = 3,
): CodexSdkCallParams {
  if (!isLikelyCodexCompactionRequest(body)) {
    return trimToContextLimit(params, contextWindow, Math.floor(contextWindow * 0.85 * charsPerToken));
  }
  // Tools are dropped below, so they must not count against the trim budget.
  const clipped = clipLargeTextParts({ ...params, tools: undefined }, 12_000);
  const compactCharLimit = Math.floor(contextWindow * CODEX_APP_AUTO_COMPACT_RATIO * charsPerToken);
  const trimmed = trimToContextLimit(clipped, contextWindow, compactCharLimit);
  // Codex's remote compaction v2 expects exactly one plain-text summary item back.
  // Leaving tools available invites an agentic model to keep calling them instead
  // of summarizing (e.g. resuming tool calls it had queued up before compaction
  // fired), which Codex rejects outright as a fatal error. Compaction never needs
  // tool access, so drop it entirely for this call.
  return {
    ...trimmed,
    tools: undefined,
    maxOutputTokens: trimmed.maxOutputTokens
      ? Math.min(trimmed.maxOutputTokens, COMPACTION_MAX_OUTPUT_TOKENS)
      : COMPACTION_MAX_OUTPUT_TOKENS,
  };
}

export interface CodexProxyRoute {
  modelId: string;
  npm: string;
  apiKey: string;
  baseURL?: string;
  upstreamModelId: string;
  /** Provider-facing model id recorded in the metadata-only route audit. */
  auditUpstreamModelId?: string;
  providerId?: string;
  authType?: 'api' | 'oauth' | 'none';
  oauthAccountId?: string;
  useResponsesLite?: boolean;
  preferWebSockets?: boolean;
  providerData?: Record<string, unknown>;
  supportedParameters?: string[];
  reasoning?: boolean;
  interleavedReasoningField?: string;
  reasoningEffortLevels?: string[];
  reasoningEffortConflict?: boolean;
  vertex?: VertexProviderConfig;
  contextWindow?: number;
  /** Static headers sent on every upstream request (e.g. a plan/auth-tracking header a custom endpoint requires). */
  headers?: Record<string, string>;
  /** Refresh an OAuth access token after one upstream 401. */
  refreshToken?: () => Promise<string | null>;
}

export interface CodexProxyHandle {
  port: number;
  close: () => void;
}

const PROXY_PLACEHOLDER_KEY = 'proxy-local';
export const MAX_CODEX_REQUEST_BYTES = 32 * 1024 * 1024;

// Grow with bytes received, never with a peer's declared length. Shared by
// partial TCP frames and fragmented messages, including empty continuations.
class WebSocketBytes {
  private storage: Buffer = Buffer.alloc(0);
  length = 0;

  get bytes(): Buffer {
    return this.length === this.storage.length ? this.storage : this.storage.subarray(0, this.length);
  }

  append(chunk: Buffer) {
    if (!chunk.length) return;
    const needed = this.length + chunk.length;
    if (!this.length) {
      this.storage = chunk;
    } else {
      if (needed > this.storage.length) {
        const capacity = Math.max(needed, Math.min(MAX_CODEX_REQUEST_BYTES + 14, this.storage.length * 2));
        const next = Buffer.allocUnsafe(capacity);
        this.storage.copy(next, 0, 0, this.length);
        this.storage = next;
      }
      chunk.copy(this.storage, this.length);
    }
    this.length = needed;
  }

  consume(count = this.length) {
    this.length -= count;
    // Don't pin a large frame while waiting for the rest of a tiny next header.
    if (!this.length) this.storage = Buffer.alloc(0);
    else if (count >= 64 * 1024 && this.length < count) {
      this.storage = Buffer.from(this.storage.subarray(count, count + this.length));
    } else this.storage = this.storage.subarray(count);
  }
}

function parseResponseRequest(raw: string): Record<string, unknown> {
  const body = JSON.parse(raw);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error('Expected a JSON object');
  return body;
}

function mixedRequestPath(url: string, capability: string) {
  let pathname: string;
  try { pathname = new URL(url, 'http://127.0.0.1').pathname; }
  catch { return null; }
  return parseMixedProxyPath(pathname, capability);
}

function codexRouteLookupIds(requestedModel: string): string[] {
  const ids = routeLookupIds(requestedModel);
  const bare = parseCodexAppModelSlug(requestedModel);
  if (bare !== requestedModel) {
    ids.push(bare, ...routeLookupIds(bare));
  }
  const slash = requestedModel.indexOf('/');
  if (slash >= 0) {
    const afterProvider = requestedModel.slice(slash + 1);
    ids.push(afterProvider, ...routeLookupIds(afterProvider));
  }
  const doubleUnderscore = requestedModel.indexOf('__');
  if (doubleUnderscore >= 0) {
    const afterProvider = requestedModel.slice(doubleUnderscore + 2);
    ids.push(afterProvider, ...routeLookupIds(afterProvider));
  }
  return [...new Set(ids)];
}

export function findCodexProxyRoute(
  routes: CodexProxyRoute[],
  requestedModel: string,
): CodexProxyRoute | undefined {
  const bareRequestedModel = parseCodexAppModelSlug(requestedModel);
  const providerSeparator = bareRequestedModel.indexOf('__');
  if (providerSeparator > 0) {
    const requestedProvider = bareRequestedModel.slice(0, providerSeparator);
    const requestedId = bareRequestedModel.slice(providerSeparator + 2);
    // An organization is part of a model id. Try both catalog conventions
    // before legacy lookups that drop everything up to the first slash.
    const exact = routes.find(route => route.providerId === requestedProvider && route.modelId === bareRequestedModel)
      ?? routes.find(route => route.providerId === requestedProvider && route.modelId === requestedId);
    if (exact) return exact;
    const requestedIds = codexRouteLookupIds(requestedId);
    const providerRoute = routes.find(route => {
      if (route.providerId !== requestedProvider) return false;
      const routeIds = codexRouteLookupIds(route.modelId);
      return requestedIds.some(id => routeIds.includes(id));
    });
    if (providerRoute) return providerRoute;
  }

  const ids = codexRouteLookupIds(requestedModel);
  for (const id of ids) {
    const route = routes.find(r =>
      r.modelId === id || codexAppModelSlug(r.modelId) === id,
    );
    if (route) return route;
  }
  return undefined;
}

type CodexRequestHeaders = Record<string, string | string[] | undefined>;

function requestHeaderValue(headers: CodexRequestHeaders | undefined, name: string): string | undefined {
  if (!headers) return undefined;
  const key = Object.keys(headers).find(candidate => candidate.toLowerCase() === name);
  if (!key) return undefined;
  const value = headers[key];
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Codex child sessions can arrive with the parent's native model id. The
 * marker is carried in client_metadata on current runtimes and in the
 * x-openai-subagent header on older/native transport variants.
 */
export function isCodexSubagentRequest(
  body: Record<string, unknown>,
  headers?: CodexRequestHeaders,
): boolean {
  const metadata = body.client_metadata;
  if (metadata && typeof metadata === 'object' && !Array.isArray(metadata)) {
    const record = metadata as Record<string, unknown>;
    if (Object.prototype.hasOwnProperty.call(record, 'x-openai-subagent')) return true;
    if (Object.prototype.hasOwnProperty.call(record, 'x_openai_subagent')) return true;
  }
  return requestHeaderValue(headers, 'x-openai-subagent') !== undefined;
}

/**
 * Resolve a marked Codex child to the launcher's one configured Sub-agent route.
 * The incoming child model never changes that explicit Relay choice. Unmarked
 * native parent requests never enter this path.
 */
export function resolveCodexSubagentRoute(
  routes: readonly CodexProxyRoute[],
  configuredModelId: string | undefined,
  body: Record<string, unknown>,
  headers?: CodexRequestHeaders,
): CodexProxyRoute | undefined {
  if (!isCodexSubagentRequest(body, headers)) return undefined;
  if (!configuredModelId) return undefined;
  return routes.find(route => route.modelId === configuredModelId);
}

const MAX_SESSION_MODEL_CACHE = 64;

/**
 * Cache key for a route's language model. Session-scoped keys keep each
 * conversation's OpenAI prompt-cache key and ChatGPT `session_id` header
 * stable: the same model reached from two conversations must not share one.
 * A request without a conversation id keeps using the launch-time model.
 */
export function modelCacheKey(modelId: string, sessionId?: string): string {
  return sessionId ? `${modelId}\u0000session:${sessionId}` : modelId;
}

// Each proxy owns a fixed route array. Two accounts may expose the same
// model id, so a multi-route cache uses the route slot, never the alias.
function cacheRouteId(routes: CodexProxyRoute[], route: CodexProxyRoute): string {
  return routes.length === 1 ? route.modelId : String(routes.indexOf(route));
}

export async function resolveModel(
  routes: CodexProxyRoute[],
  models: Map<string, LanguageModel>,
  requestedModel: string | CodexProxyRoute,
  options: {
    sessionId?: string;
    create?: (route: CodexProxyRoute, sessionId: string) => Promise<LanguageModel>;
  } = {},
): Promise<{ route: CodexProxyRoute; languageModel: LanguageModel } | undefined> {
  const route = typeof requestedModel === 'string' ? findCodexProxyRoute(routes, requestedModel) : requestedModel;
  if (!route) return undefined;
  const key = modelCacheKey(cacheRouteId(routes, route), options.sessionId);
  let languageModel = models.get(key);
  if (!languageModel) {
    if (!options.sessionId || !options.create) return undefined;
    languageModel = await options.create(route, options.sessionId);
    models.set(key, languageModel);
    const sessionKeys = [...models.keys()].filter(cached => cached.includes('\u0000session:'));
    while (sessionKeys.length > MAX_SESSION_MODEL_CACHE) {
      models.delete(sessionKeys.shift()!);
    }
  }
  return { route, languageModel };
}

export interface CodexProxyOptions {
  /** Explicit experimental pool runtime. Concrete routes never enter it. */
  pool?: CodexPoolRuntime;
  debug?: boolean;
  /** Default true. App mode passes false — GUI cannot inherit RELAY_AI_CODEX_KEY. */
  requireAuth?: boolean;
  /** Metadata-only request routing receipt. Never records prompts, headers, tools, or credentials. */
  routeAuditPath?: string;
  mixedNative?: {
    nativeModelIds: ReadonlySet<string>;
    subagentRouteModelId?: string;
    nativeBaseUrl?: string;
    capability: string;
    nativePayloadRelayModel?: string;
    nativeFetchImpl?: typeof fetch;
  };
}

// ── Relay context budget & auto-summarize (#94, #95) ─────────────────────────
const BUDGET_RATIO = 0.85;
/** Summarized/reused requests land below this, leaving headroom under the 0.85
 *  safety trim (translation adds identity text and reshapes tool definitions). */
const SUMMARY_BUDGET_RATIO = 0.82;
const SWITCH_TRIGGER_RATIO = 0.5;
const OVERFLOW_TARGET_RATIO = 0.6;
const SWITCH_TARGET_RATIO = 0.35;
const SUMMARY_CHUNK_RATIO = 0.6;
const SUMMARY_RESERVE_TOKENS = 4_000;

/** Model vendor, not provider: Claude on Vertex and Claude on Anthropic are the same family. */
export function modelVendor(modelId: string, fallback = 'other'): string {
  const sep = modelId.lastIndexOf('__');
  const id = (sep >= 0 ? modelId.slice(sep + 2) : modelId).toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [/claude|fable|mythos/, 'claude'], [/gpt|^o\d|codex|chatgpt/, 'openai'], [/gemini|gemma/, 'gemini'],
    [/deepseek/, 'deepseek'], [/kimi|moonshot/, 'kimi'], [/glm|zai|zhipu/, 'glm'], [/qwen|qwq/, 'qwen'],
    [/grok/, 'grok'], [/mistral|codestral|magistral|ministral|devstral/, 'mistral'], [/minimax/, 'minimax'],
  ];
  for (const [re, vendor] of rules) if (re.test(id)) return vendor;
  return fallback;
}

function routeFamily(route: CodexProxyRoute): string {
  return modelVendor(route.upstreamModelId ?? route.modelId, `other:${providerKind(route.providerId?.trim().toLowerCase() ?? '') || route.npm}`);
}

function toolKey(tool: unknown): string {
  const t = tool as { type?: string; name?: string };
  return `${t.type ?? ''}:${t.name ?? JSON.stringify(tool)}`;
}

function mergeTools(existing: unknown, extra: ResponsesTool[]): unknown {
  if (extra.length === 0) return existing;
  const base = Array.isArray(existing) ? existing as unknown[] : [];
  const seen = new Set(base.map(toolKey));
  return [...base, ...extra.filter(t => !seen.has(toolKey(t)))];
}

export interface RelayBodyContext {
  route: CodexProxyRoute;
  languageModel: LanguageModel;
  /** Reuse the turn's upstream headers, including any generated OpenCode Go session. */
  requestHeaders: CodexSdkCallParams['headers'];
  key: string;
  label: string;
  log: (line: string) => void;
  signal?: AbortSignal;
  /** Retry after a provider overflow: summarize even if the estimate says it fits. */
  force?: boolean;
  /** Retry after a provider rejected an image: shrink oversized images on any route. */
  forceImages?: boolean;
  /** Retry after the model refused images entirely: remove them (remembered per model). */
  stripImages?: boolean;
}

/** Why a failed attempt is retried once: overflow, image too large, or images unsupported. */
export type RelayRetryKind = 'context' | 'image' | 'no-image';

/** Remember a refusal for this launch's route only, even if another account lists the same model. */
let textOnlyModels = new WeakSet<CodexProxyRoute>();

export function relayRetryKind(message: string, code?: string): RelayRetryKind | undefined {
  if (code === 'context_length_exceeded' || overflowError(message)) return 'context';
  if (parseImageUnsupported(message)) return 'no-image';
  if (parseImageTooLarge(message)) return 'image';
  return undefined;
}

function retryLogText(kind: RelayRetryKind): string {
  return kind === 'context' ? 'context overflow' : kind === 'image' ? 'image too large' : 'model cannot read images';
}

export function __resetTextOnlyModelsForTests(): void {
  textOnlyModels = new WeakSet();
}

/**
 * Prepares a relay request body: lifts turn-scoped tools, records the serving
 * model family, and auto-summarizes when the body overflows the window, the
 * conversation just switched model family with a large history, or an earlier
 * summary must keep being reused. Summarizer failures fall back to the original body.
 */
export async function prepareRelayBody(
  body: Record<string, unknown>,
  ctx: RelayBodyContext,
): Promise<{ body: Record<string, unknown>; sentChars: number }> {
  const lifted = liftAdditionalToolsInput(responsesInputItems(body.input), (Array.isArray(body.tools) ? body.tools : []) as ResponsesTool[]);
  let next: Record<string, unknown> = lifted.input === body.input && !Array.isArray(body.tools)
    ? { ...body }
    : { ...body, input: lifted.input, ...(lifted.tools.length || Array.isArray(body.tools) ? { tools: lifted.tools } : {}) };
  if (ctx.stripImages) textOnlyModels.add(ctx.route);
  if (textOnlyModels.has(ctx.route)) {
    const stripped = stripImagesInInput(next.input as ResponsesInputItem[]);
    if (stripped.removed > 0) {
      next = { ...next, input: stripped.input };
      process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: removed ${stripped.removed} image(s) — this model can't read images\n`);
      ctx.log(`images removed: model=${ctx.route.modelId} removed=${stripped.removed} (text-only model)`);
    }
  }
  const imagePolicy = ctx.forceImages ? reactiveImagePolicyForRoute(ctx.route) : imagePolicyForRoute(ctx.route);
  const fitted = await fitImagesInInput(next.input as ResponsesInputItem[], imagePolicy, { resizeOversizedDimensions: Boolean(ctx.forceImages) });
  if (fitted.input !== next.input) {
    next = { ...next, input: fitted.input };
    process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: resized ${fitted.resized} / omitted ${fitted.omitted} oversized image(s)\n`);
    ctx.log(`images fitted: model=${ctx.route.modelId} resized=${fitted.resized} omitted=${fitted.omitted} forced=${Boolean(ctx.forceImages)}`);
  }
  const family = routeFamily(ctx.route);
  const { previous } = noteModelFamily(ctx.key, family);
  const window = ctx.route.contextWindow ?? 0;
  const mode = autoSummarizeMode();
  const compaction = isLikelyCodexCompactionRequest(body) || isCodexV2CompactionRequest(body);
  const total = estimateResponsesBodyChars(next);
  if (window <= 0 || mode === 'off' || compaction) return { body: next, sentChars: total };

  let ratio = charsPerToken(ctx.key);
  if (ctx.force) ratio = Math.max(1, ratio * 0.6);
  const tokens = total / ratio;
  const overflow = Boolean(ctx.force) || tokens > BUDGET_RATIO * window;
  const switched = mode === 'all' && previous !== undefined && previous !== family && tokens > SWITCH_TRIGGER_RATIO * window;
  if (!overflow && !switched && !hasMatchingCheckpoint(ctx.key, next.input as ResponsesInputItem[])) return { body: next, sentChars: total };

  const reason = overflow || !switched ? 'overflow' : 'switch';
  const input = next.input as ResponsesInputItem[];
  const overhead = total - input.reduce((n, item) => n + estimateValueChars(item), 0);
  const targetRatio = reason === 'switch' ? SWITCH_TARGET_RATIO : OVERFLOW_TARGET_RATIO;
  try {
    const result = await applySummaryCheckpoint({
      input,
      key: ctx.key,
      budgetChars: Math.floor(SUMMARY_BUDGET_RATIO * window * ratio) - overhead,
      targetChars: Math.floor(targetRatio * window * ratio) - overhead,
      chunkChars: Math.floor(SUMMARY_CHUNK_RATIO * window * ratio),
      summaryReserveChars: Math.floor(SUMMARY_RESERVE_TOKENS * ratio),
      reason,
      summarize: (transcript, previousSummary) => collectSummaryText(ctx.languageModel, {
        ...buildSummaryParams(transcript, previousSummary),
        headers: ctx.requestHeaders,
      }, ctx.signal),
    });
    next = { ...next, input: result.input, tools: mergeTools(next.tools, result.hoistedTools) };
    if (next.tools === undefined) delete next.tools;
    const after = estimateResponsesBodyChars(next);
    if (result.summarized) {
      process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: summarized ${result.summarizedItems} earlier items (~${Math.round(total / ratio / 1000)}K → ~${Math.round(after / ratio / 1000)}K tokens, reason=${reason})\n`);
    }
    ctx.log(`auto-summarize: model=${ctx.route.modelId} reason=${reason} summarized=${result.summarized} reused=${result.reused} chars=${total}->${after} ratio=${ratio.toFixed(2)}`);
    return { body: next, sentChars: after };
  } catch (err) {
    const msg = formatUpstreamError(err);
    process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: auto-summarize failed: ${msg}\n`);
    ctx.log(`auto-summarize failed: model=${ctx.route.modelId}: ${msg}`);
    return { body: next, sentChars: total };
  }
}

/** Stable per-conversation key for requests without a conversation id: the first user turn.
 *  Not per route, so model-family switches and the summary checkpoint follow the chat. */
function httpBudgetFallbackKey(body: Record<string, unknown>): string {
  const first = responsesInputItems(body.input).find(item => 'role' in item && item.role === 'user');
  return 'fb:' + createHash('sha256').update(JSON.stringify(first ?? null)).digest('hex').slice(0, 32);
}

/** Native passthrough turns still count for model-family switch detection (#94). */
function noteNativeTurn(headers: CodexRequestHeaders, body: Record<string, unknown>, modelId: string): void {
  noteModelFamily(conversationKey(extractConversationId(headers, body), httpBudgetFallbackKey(body)), modelVendor(modelId, 'openai'));
}

/** Overflow seen in a failed attempt: calibrate from the provider's own token count. */
export function noteProviderOverflow(key: string, sentChars: number, message: string): void {
  const overflow = parseContextOverflow(message);
  if (overflow?.actualTokens) recordUsageCalibration(key, sentChars, overflow.actualTokens);
}

/**
 * Holds back the first `response.failed` of an attempt when it is a context
 * overflow, so the caller can summarize and retry under the same response id.
 */
export function createOverflowGate(write: (chunk: string) => void, armed: boolean) {
  let decided = !armed;
  let ended = false;
  let held: { kind: RelayRetryKind; message: string } | undefined;
  return {
    write(chunk: string) {
      if (ended) return;
      ended = /^event: response\.(?:failed|completed|incomplete)\n/.test(chunk);
      if (decided) { write(chunk); return; }
      if (chunk.startsWith('event: response.failed')) {
        const data = chunk.split('\n').find(line => line.startsWith('data: '));
        try {
          const parsed = JSON.parse(data?.slice(6) ?? '{}') as { response?: { error?: { code?: string; message?: string } } };
          const message = parsed.response?.error?.message ?? '';
          const kind = relayRetryKind(message, parsed.response?.error?.code);
          if (kind) {
            held = { kind, message };
            decided = true;
            return;
          }
        } catch { /* fall through */ }
      }
      decided = true;
      write(chunk);
    },
    /** The held failure, if this attempt ended in a retryable overflow or image refusal. */
    held(): { kind: RelayRetryKind; message: string } | undefined { return held; },
  };
}

/** A replay may supply an earlier response id. Fail the response the client actually saw. */
function poolResponseWriter(write: (chunk: string) => void) {
  let id: string | undefined;
  const gate = createOverflowGate(chunk => {
    if (chunk.startsWith('event: response.created\n')) {
      const data = chunk.split('\n').find(line => line.startsWith('data: '));
      if (data) id = JSON.parse(data.slice(6)).response?.id;
    }
    write(chunk);
  }, false);
  return {
    write: gate.write,
    fail: () => writeResponsesErrorStream(FREE_POOL_MODEL_ID, 'Free pool request failed', gate.write, 503, id),
  };
}

async function prepareExternalCodexBody(
  body: Record<string, unknown>,
  context: {
    relay: ReturnType<typeof createNativePayloadRelay> | undefined;
    mixedNative: CodexProxyOptions['mixedNative'];
    headers: CodexRequestHeaders;
    signal: AbortSignal;
  },
): Promise<Record<string, unknown>> {
  const externalBody = isCodexSubagentRequest(body, context.headers)
    ? stripCodexCollaborationTools(body)
    : body;
  if (!Array.isArray(externalBody.input)) return externalBody;
  const resolvedInput = await resolveRoutedCollaborationInput(
    externalBody.input as import('./codex-responses-adapter.js').ResponsesInputItem[],
    {
      relay: context.relay,
      native: {
        signal: context.signal,
        nativeBaseUrl: context.mixedNative?.nativeBaseUrl ?? 'https://chatgpt.com/backend-api/codex',
        nativeModelId: context.mixedNative?.nativePayloadRelayModel ?? 'gpt-5.5',
        headers: Object.fromEntries(Object.entries(context.headers).flatMap(([key, value]) => [
          [key, Array.isArray(value) ? value[0] : value ?? ''],
        ])),
      },
    },
  );
  return { ...externalBody, input: resolvedInput };
}

/**
 * Codex's developer context describes the host application, tools, and agent
 * role. External models must retain those operating instructions, but must not
 * infer from them that their own model is Codex, GPT, or OpenAI-hosted. Bind the
 * selected Relay route explicitly at the final provider boundary so this stays
 * correct for Gemini, Claude, OSS, and future dynamically discovered models.
 */
/**
 * Terminal error label naming where a request actually went. Sub-agent turns
 * arrive under a native model id (e.g. gpt-5.6-terra) but run on the configured
 * Codex SubAgents route, so the requested id alone points at the wrong vendor.
 */
export function routeLogLabel(
  requestedModel: string,
  route: Pick<CodexProxyRoute, 'modelId' | 'providerId' | 'upstreamModelId' | 'auditUpstreamModelId'>,
  dispatch: 'relay' | 'relay-subagent',
): string {
  const target = `${route.providerId ?? 'relay'}/${route.auditUpstreamModelId ?? route.upstreamModelId ?? route.modelId}`;
  return dispatch === 'relay-subagent' ? `sub-agent (${requestedModel}) → ${target}` : target;
}

export function applyExternalCodexRuntimeIdentity(
  params: CodexSdkCallParams,
  route: Pick<CodexProxyRoute, 'modelId' | 'providerId' | 'upstreamModelId' | 'auditUpstreamModelId'>,
): CodexSdkCallParams {
  const selectedModel = route.auditUpstreamModelId ?? route.upstreamModelId ?? route.modelId;
  const provider = route.providerId ?? 'relay';
  const identity = [
    '<external-model-identity>',
    `The selected model for this turn is ${JSON.stringify(selectedModel)} through provider ${JSON.stringify(provider)}.`,
    'Codex is the host application and agent environment, not the model identity.',
    'Follow Codex host and tool instructions normally, but do not infer that you are an OpenAI or GPT model from host names, tool names, documentation, or conversation context.',
    'If asked what model you are, report the selected model and provider above; do not use self-identification as evidence of the network route.',
    '</external-model-identity>',
  ].join('\n');
  return {
    ...params,
    instructions: params.instructions?.trim() ? `${identity}\n\n${params.instructions}` : identity,
  };
}

export async function startCodexProxy(
  routes: CodexProxyRoute[],
  options: CodexProxyOptions | boolean = {},
): Promise<CodexProxyHandle> {
  const opts: CodexProxyOptions = typeof options === 'boolean' ? { debug: options } : options;
  const debug = opts.debug ?? false;
  const requireAuth = opts.requireAuth ?? true;
  const mixedNative = opts.mixedNative;
  const audit = (event: Parameters<typeof appendCodexRouteAudit>[1]) => {
    if (opts.routeAuditPath) appendCodexRouteAudit(opts.routeAuditPath, event);
  };
  const nativePayloadRelay = mixedNative ? createNativePayloadRelay({}) : undefined;
  silenceSdkWarnings();

  // Keep cache identity and refreshed credentials local to this launch.
  routes = routes.map(route => ({ ...route }));
  const models = new Map<string, LanguageModel>();
  const createModel = (route: CodexProxyRoute, sessionId?: string) => createLanguageModel({
    npm: route.npm,
    modelId: route.upstreamModelId,
    apiKey: route.apiKey,
    baseURL: route.baseURL,
    providerId: route.providerId ?? route.modelId,
    authType: route.authType,
    oauthAccountId: route.oauthAccountId,
    useResponsesLite: route.useResponsesLite,
    preferWebSockets: route.preferWebSockets,
    providerData: route.providerData,
    vertex: route.vertex,
    headers: route.headers,
    ...(sessionId ? { sessionId } : {}),
    refreshToken: route.refreshToken,
    onTokenRefreshed: refreshed => { route.apiKey = refreshed; },
  });
  // Launch-time models serve requests that carry no conversation id. Session
  // models are created on demand so OpenAI prompt-cache keys follow the thread.
  for (const route of routes) models.set(cacheRouteId(routes, route), await createModel(route));

  return new Promise((resolve, reject) => {
    const log = debug
      ? makeTraceLogger(getCodexProxyDebugLogPath(), { keepPrevious: true })
      : () => {};
    if (debug) resetCodexBodyDumpLog();
    const onRejection = (reason: unknown) => {
      if (debug) log(`unhandled-rejection: ${formatUpstreamError(reason)}`);
    };
    process.on('unhandledRejection', onRejection);

    const handleRequest = async (req: IncomingMessage, res: ServerResponse) => {
      const url = req.url ?? '/';
      const mixedPath = mixedNative ? mixedRequestPath(url, mixedNative.capability) : null;
      if (mixedNative && !mixedPath) {
        sendJson(res, 404, { error: { message: 'Not found', type: 'invalid_request_error' } });
        return;
      }
      if (mixedNative && mixedPath && mixedPath.suffix === '/health' && req.method === 'GET') {
        sendJson(res, 200, { ok: true });
        return;
      }
      const effectivePath = mixedPath?.suffix ?? url;
      const tracePath = debug ? effectivePath.split('?', 1)[0] : undefined;

      if (debug) {
        log(`-> ${req.method} ${tracePath} content-type=${req.headers['content-type'] ?? '(none)'} content-encoding=${req.headers['content-encoding'] ?? '(none)'} content-length=${req.headers['content-length'] ?? '(none)'}`);
      }

      if (!requireAuth && req.method === 'POST') {
        const origin = req.headers.origin;
        const referer = req.headers.referer;
        const isValidLoopback = (uStr?: string | string[]) => {
          if (!uStr) return true;
          try {
            const parsed = new URL(Array.isArray(uStr) ? uStr[0]! : uStr);
            const h = parsed.hostname;
            return h === '127.0.0.1' || h === 'localhost' || h === '::1';
          } catch {
            return false;
          }
        };
        if (!isValidLoopback(origin) || !isValidLoopback(referer)) {
          sendJson(res, 403, { error: { message: 'Forbidden origin', type: 'invalid_request_error' } });
          return;
        }
      }

      if (req.method === 'GET' && effectivePath === '/health') {
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'GET' && effectivePath === '/v1/models') {
        const data: Array<{ id: string; object: string; created: number; owned_by: string }> = [];
        const seenIds = new Set<string>();
        const addModel = (id: string, providerId?: string) => {
          if (seenIds.has(id)) return;
          seenIds.add(id);
          data.push({
            id,
            object: 'model',
            created: Math.floor(Date.now() / 1000),
            owned_by: providerId || 'relay-ai',
          });
        };

        for (const route of routes) {
          addModel(route.modelId, route.providerId);
          addModel(codexAppModelSlug(route.modelId), route.providerId);
          if (route.providerId) {
            addModel(`${route.providerId}__${route.modelId}`, route.providerId);
          }
        }

        if (mixedNative) {
          for (const nativeModelId of mixedNative.nativeModelIds) addModel(nativeModelId, 'openai');
        }
        if (opts.pool) addModel(FREE_POOL_MODEL_ID, 'relay-free-pool');

        sendJson(res, 200, {
          object: 'list',
          data,
        });
        return;
      }

      if (req.method === 'GET' && effectivePath.startsWith('/v1/models/')) {
        const id = effectivePath.slice('/v1/models/'.length);
        if (id === FREE_POOL_MODEL_ID && opts.pool) {
          sendJson(res, 200, { id, object: 'model', created: Math.floor(Date.now() / 1000), owned_by: 'relay-free-pool' });
          return;
        }
        if (mixedNative && mixedNative.nativeModelIds.has(id)) {
          sendJson(res, 200, { id, object: 'model', created: Math.floor(Date.now() / 1000), owned_by: 'openai' });
          return;
        }
        const route = findCodexProxyRoute(routes, id);
        if (!route) {
          sendJson(res, 404, { error: { message: `Model not found: ${id}`, type: 'invalid_request_error' } });
          return;
        }
        sendJson(res, 200, {
          id,
          object: 'model',
          created: Math.floor(Date.now() / 1000),
          owned_by: route.providerId || 'relay-ai',
        });
        return;
      }

      if (req.method === 'POST' && mixedNative && mixedPath && isNativeCodexImagePath(mixedPath.suffix)) {
        let body: string;
        try {
          body = await readBody(req);
        } catch (err) {
          if (debug) log(`Error: failed to read/decode request body on POST ${effectivePath}: ${formatUpstreamError(err)} content-encoding=${req.headers['content-encoding'] ?? '(none)'}`);
          if (!res.destroyed) sendJson(res, 400, { error: { message: 'Invalid request body', type: 'invalid_request_error' } });
          return;
        }

        const signal = responseAbortSignal(res);
        try {
          const nativeResponse = await forwardNativeCodexHttp({
            body,
            inboundHeaders: req.headers,
            path: mixedPath.suffix,
            nativeBaseUrl: mixedNative.nativeBaseUrl,
            signal,
            fetchImpl: mixedNative.nativeFetchImpl,
          });
          const headers: Record<string, string> = {};
          for (const name of ['content-type', 'x-codex-imagegen-request-id', 'retry-after']) {
            const value = nativeResponse.headers.get(name);
            if (value !== null) headers[name] = value;
          }
          const responseBody = Buffer.from(await nativeResponse.arrayBuffer());
          res.writeHead(nativeResponse.status, headers);
          res.end(responseBody);
        } catch (err) {
          if (debug) log(`Error: native Codex image request failed on POST ${effectivePath}: ${formatUpstreamError(err)}`);
          if (!res.destroyed) sendJson(res, 502, { error: { message: 'Native Codex image request failed', type: 'upstream_error' } });
        }
        return;
      }

      if (req.method === 'POST' && effectivePath === '/v1/responses') {
        if (requireAuth && !mixedPath) {
          const inboundKey = extractApiKey(req);
          if (!inboundKey || inboundKey !== PROXY_PLACEHOLDER_KEY) {
            sendJson(res, 401, { error: { message: 'Unauthorized', type: 'invalid_api_key' } });
            return;
          }
        }

        let rawBody: string;
        try {
          rawBody = await readBody(req);
        } catch (err) {
          if (debug) {
            log(`Error: failed to read/decode request body on POST ${tracePath}: ${formatUpstreamError(err)} content-encoding=${req.headers['content-encoding'] ?? '(none)'}`);
          }
          sendJson(res, 400, { error: { message: 'Invalid request body', type: 'invalid_request_error' } });
          return;
        }

        let body: Record<string, unknown>;
        try {
          body = parseResponseRequest(rawBody);
        } catch {
          // JSON.parse errors can include the input too. Only log size and route.
          if (debug) log(`Error: Invalid JSON body on POST ${tracePath} body_bytes=${Buffer.byteLength(rawBody)}`);
          sendJson(res, 400, { error: { message: 'Invalid JSON body', type: 'invalid_request_error' } });
          return;
        }

        if (debug) {
          const prevId = body.previous_response_id ?? null;
          const inputItems = Array.isArray(body.input) ? body.input.length : (typeof body.input === 'string' ? 1 : 0);
          const tools = Array.isArray(body.tools) ? body.tools : [];
          const toolNames = tools.map((t: unknown) => (t && typeof t === 'object' && 'name' in t ? (t as { name: unknown }).name : '?')).join(',');
          log(`request: model=${String(body.model ?? '')} previous_response_id=${prevId ?? '(none)'} input_items=${inputItems} body_bytes=${rawBody.length} max_output_tokens=${String(body.max_output_tokens ?? '(none)')} tools=[${toolNames || 'none'}]`);
          appendCodexBodyDump({
            ts: localIsoTimestamp(),
            transport: 'http',
            direction: 'request',
            model: String(body.model ?? ''),
            previous_response_id: prevId,
            max_output_tokens: body.max_output_tokens,
            tools: body.tools,
            input: body.input,
          });
          const mcpTools = tools.filter((t: unknown) => t && typeof t === 'object' && 'name' in t && String((t as { name: unknown }).name).startsWith('mcp__'));
          for (const t of mcpTools) {
            const mt = t as { name: unknown; type?: unknown; description?: unknown; parameters?: unknown; tools?: unknown[] };
            const subTools = mt.type === 'namespace' && Array.isArray(mt.tools) ? ` subTools=[${mt.tools.length}]` : '';
            log(`  mcp-tool: name=${mt.name} type=${mt.type} desc=${JSON.stringify(String(mt.description ?? '')).slice(0, 120)}${subTools}`);
          }
        }

        const modelId = String(body.model ?? '');
        if (modelId === FREE_POOL_MODEL_ID) {
          if (!opts.pool) {
            sendJson(res, 400, { error: { message: 'Free pool is not configured for this proxy', type: 'invalid_request_error' } });
            return;
          }
          const abort = new AbortController();
          res.once('close', () => { if (!res.writableFinished) abort.abort(); });
          const keepalive = body.stream === true
            ? startPoolSseKeepalive(res, { frame: GENERIC_SSE_KEEPALIVE })
            : undefined;
          const writer = poolResponseWriter(chunk => {
            keepalive?.stop();
            if (res.destroyed) throw new Error('Client disconnected');
            if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
            res.write(chunk);
          });
          try {
            const response = await opts.pool.respond(req.headers, body, abort.signal, writer.write);
            keepalive?.stop();
            if (body.stream) res.end();
            else sendJson(res, 200, response);
          } catch (poolError) {
            keepalive?.stop();
            if (debug) log(`pool request failed: ${poolErrorDetail(poolError) ?? (poolError instanceof Error ? poolError.message : 'unknown')}`);
            if (res.destroyed || res.writableEnded) return;
            if (!res.headersSent) sendJson(res, 503, { error: { message: 'Free pool could not complete this request safely', type: 'api_error' } });
            else { writer.fail(); res.end(); }
          } finally {
            keepalive?.stop();
          }
          return;
        }

        const markedSubagent = Boolean(mixedNative && isCodexSubagentRequest(body, req.headers));
        const subagentRoute = mixedNative && markedSubagent
          ? resolveCodexSubagentRoute(routes, mixedNative.subagentRouteModelId, body, req.headers)
          : undefined;
        if (debug && markedSubagent) {
          log(`subagent dispatch: requested=${modelId} route=${subagentRoute?.modelId ?? '(none)'}`);
        }
        if (mixedNative) {
          const dispatch = classifyCodexMixedDispatch({
            modelId, markedSubagent, subagentRoute, relayRoutes: routes, nativeModelIds: mixedNative.nativeModelIds,
          });
          if (dispatch.kind === 'unknown') {
            audit({ transport: 'http', requestedModel: modelId, dispatch: 'unknown', phase: 'complete', outcome: 'error', status: 404 });
            sendJson(res, 404, { error: { message: `Unknown model: ${modelId}`, type: 'invalid_request_error' } });
            return;
          }
          if (dispatch.kind === 'native') {
            noteNativeTurn(req.headers, body, modelId);
            audit({
              transport: 'http', requestedModel: modelId, dispatch: 'native', phase: 'dispatch',
              provider: 'openai-native', routeModel: modelId, upstreamModel: modelId,
            });
            const signal = responseAbortSignal(res);
            try {
              const nativeResponse = await forwardNativeCodexHttp({
                body: rawBody,
                inboundHeaders: req.headers,
                nativeBaseUrl: mixedNative.nativeBaseUrl,
                signal,
                fetchImpl: mixedNative.nativeFetchImpl,
              });
              const contentType = nativeResponse.headers.get('content-type');
              const headers = contentType ? { 'content-type': contentType } : undefined;
              if (nativeResponse.body && /^text\/event-stream\b/i.test(contentType ?? '')) {
                res.writeHead(nativeResponse.status, headers);
                await pipeResponseBody(res, nativeResponse.body.getReader(), signal);
                if (!res.writableEnded) throw new Error('Native stream interrupted');
              } else {
                const data = Buffer.from(await nativeResponse.arrayBuffer());
                res.writeHead(nativeResponse.status, headers);
                res.end(data);
              }
              audit({
                transport: 'http', requestedModel: modelId, dispatch: 'native', phase: 'complete',
                provider: 'openai-native', routeModel: modelId, upstreamModel: modelId,
                outcome: nativeResponse.ok ? 'ok' : 'error', status: nativeResponse.status,
              });
            } catch (err) {
              audit({
                transport: 'http', requestedModel: modelId, dispatch: 'native', phase: 'complete',
                provider: 'openai-native', routeModel: modelId, upstreamModel: modelId,
                outcome: 'error', status: 'forward-failed',
              });
              if (res.destroyed || res.writableEnded) return;
              if (res.headersSent) res.destroy();
              else sendJson(res, 502, { error: { message: 'Native Codex request failed', type: 'upstream_error' } });
            }
            return;
          }
        }
        const signal = responseAbortSignal(res);
        const sessionId = extractConversationId(req.headers, body);
        if (debug) log(`HTTP session identity: model=${modelId} session=${sessionId ? 'yes' : 'none'}`);
        const resolveRoute = (requested: string | CodexProxyRoute) => resolveModel(
          routes,
          models,
          requested,
          { ...(sessionId ? { sessionId } : {}), create: createModel },
        );
        let resolved = await resolveRoute(subagentRoute ?? modelId);
        if (!resolved) {
          const fallbackRoute = routes[0];
          const fallback = fallbackRoute ? await resolveRoute(fallbackRoute) : undefined;
          if (fallback) {
            if (debug) {
              log(`resolveModel fallback: requested="${modelId}" → ${fallbackRoute.modelId}`);
            }
            resolved = fallback;
          } else {
            if (debug) {
              log(`resolveModel failed: requested="${modelId}" known=[${routes.map(r => r.modelId).join(', ')}]`);
            }
            sendJson(res, 404, { error: { message: `Unknown model: ${modelId}`, type: 'invalid_request_error' } });
            return;
          }
        }

        const { route, languageModel } = resolved;
        const relayDispatch = markedSubagent ? 'relay-subagent' as const : 'relay' as const;
        audit({
          transport: 'http', requestedModel: modelId, dispatch: relayDispatch, phase: 'dispatch',
          provider: route.providerId ?? 'relay', routeModel: route.modelId,
          upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
        });

        try {
          const routedBody = await prepareExternalCodexBody(body, {
            relay: nativePayloadRelay,
            signal,
            mixedNative,
            headers: req.headers,
          });
          const conversationId = extractConversationId(req.headers, routedBody);
          const requestHeaders = openCodeGoHeaders(
            route.providerId,
            route.baseURL,
            conversationId,
            route.headers,
          );
          const budgetKey = conversationKey(conversationId, httpBudgetFallbackKey(routedBody));
          const label = routeLogLabel(modelId, route, relayDispatch);
          // remote compaction v2: the trigger carries no prompt, so ask the model for a
          // summary and return it as the single `compaction` item Codex requires.
          const v2Compaction = isCodexV2CompactionRequest(body);
          const buildParams = (prepared: Record<string, unknown>): CodexSdkCallParams => {
            let params = applyClaudeCodeOAuthIdentity(route, applyExternalCodexRuntimeIdentity(translateResponsesRequest(
              prepared as unknown as import('./codex-responses-adapter.js').ResponsesRequest,
              route.npm,
              {
                providerId: route.providerId,
                apiBaseUrl: route.baseURL,
                supportedParameters: route.supportedParameters,
                reasoning: route.reasoning,
                interleavedReasoningField: route.interleavedReasoningField,
                reasoningEffortLevels: route.reasoningEffortLevels,
                reasoningEffortConflict: route.reasoningEffortConflict,
                upstreamModelId: route.upstreamModelId,
              },
              {
                maxTools: maxToolsForNpm(route.npm),
                ...(requestHeaders ? { requestHeaders } : {}),
              },
            ), route));
            params = { ...params, providerOptions: withAnthropicThinkingDisplay(params.providerOptions as Record<string, Record<string, unknown>> | undefined, route) as typeof params.providerOptions };
            if (route.contextWindow && route.contextWindow > 0) {
              const before = params.messages.length;
              const estimatedChars = estimateCodexRequestChars(params);
              const compaction = isLikelyCodexCompactionRequest(body);
              if (debug) log(`context check: model=${route.modelId} window=${route.contextWindow} chars=${estimatedChars} compaction=${compaction ? 'yes' : 'no'} messages=${before}`);
              params = protectCodexCompactionParams(body, params, route.contextWindow, charsPerToken(budgetKey));
              if (debug && params.messages.length < before) {
                log(`context trim: model=${route.modelId} window=${route.contextWindow} kept=${params.messages.length}/${before} messages`);
              }
            }
            if (v2Compaction) {
              params = appendCompactionInstruction(params);
              if (debug) log(`compaction v2: synthesizing single compaction item for model=${route.modelId}`);
            }
            if (debug) {
              const effort = (body as { reasoning?: { effort?: string } }).reasoning?.effort;
              log(`model=${route.modelId} effort=${effort ?? '(none)'} maxOutputTokens=${String(params.maxOutputTokens ?? '(omitted)')} providerOptions=${JSON.stringify(params.providerOptions)}`);
            }
            params.abortSignal = signal;
            return params;
          };
          let retryKind: RelayRetryKind | undefined;
          const prepare = (attempt: number) => prepareRelayBody(routedBody, {
            route, languageModel, requestHeaders, key: budgetKey, label, log, signal,
            force: attempt > 0 && retryKind === 'context', forceImages: attempt > 0 && retryKind === 'image',
            stripImages: attempt > 0 && retryKind === 'no-image',
          });

          if (body.stream) {
            res.writeHead(200, {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              Connection: 'keep-alive',
            });
            const rawWrite = (chunk: string) => {
              res.write(chunk);
              if (debug) {
                const completed = captureCompletedResponse(chunk);
                if (completed) {
                  appendCodexBodyDump({
                    ts: localIsoTimestamp(),
                    transport: 'http',
                    direction: 'response',
                    model: route.modelId,
                    response: completed,
                  });
                }
              }
            };
            // Emit response.created before any summarizing so Codex sees a first
            // frame right away; a retried attempt reuses the same id.
            const responseId = newResponseId();
            if (!v2Compaction) writeResponsesCreated(modelId, responseId, rawWrite);
            let write = rawWrite;
            try {
            for (let attempt = 0; attempt < 2; attempt++) {
              const prepared = await prepare(attempt);
              if (signal.aborted) {
                audit({
                  transport: 'http', requestedModel: modelId, dispatch: relayDispatch, phase: 'complete',
                  provider: route.providerId ?? 'relay', routeModel: route.modelId,
                  upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId, outcome: 'error', status: 'client-aborted',
                });
                break;
              }
              const params = buildParams(prepared.body);
              const gate = createOverflowGate(rawWrite, attempt === 0 && !v2Compaction);
              write = gate.write;
              let streamFailure: ResponsesStreamSummary | undefined;
              let usage: ResponsesStreamSummary['usage'];
              let thrown: { status: number | string } | undefined;
              try {
                if (v2Compaction) {
                  await streamCompactionResponse(languageModel, params, modelId, write);
                } else
                await streamResponsesResponse(languageModel, params, modelId, write, summary => {
                  if (summary.errorMessage || summary.aborted || summary.incompleteReason) streamFailure = summary;
                  usage = summary.usage;
                  if (debug) {
                    const failure = `${summary.aborted ? ' aborted=yes' : ''}${summary.incompleteReason ? ` incomplete=${summary.incompleteReason}` : ''}${summary.finishReason ? ` finish=${summary.finishReason}` : ''}${summary.errorMessage ? ` error=${JSON.stringify(summary.errorMessage)}` : ''}`;
                    log(`response done: model=${route.modelId} reasoningChars=${summary.reasoningChars} textChars=${summary.textChars} toolCalls=${summary.toolCallCount} toolNames=[${summary.toolNames.join(',')}] loopDetected=${summary.loopDetected ?? 'no'} dsmlRecovered=${summary.dsmlToolCallsRecovered ?? 0}${failure} reasoningPreview=${JSON.stringify(summary.reasoningPreview)}${formatRelayUsage(summary.usage)}`);
                  }
                }, progress => {
                  if (debug) {
                    log(`response progress: model=${route.modelId} elapsedMs=${progress.elapsedMs} reasoningChars=${progress.reasoningChars} textChars=${progress.textChars} toolCalls=${progress.toolCallCount} reasoningTail=${JSON.stringify(progress.reasoningTail)} parts=[${progress.recentPartTypes ?? ''}]`);
                  }
                }, { logLabel: label, responseId, skipCreated: true });
              } catch (err) {
                const msg = formatUpstreamError(err);
                const status = upstreamHttpStatus(err, msg);
                thrown = { status };
                if (debug) log(`sdk error: ${route.modelId}: ${msg}`);
                writeResponsesErrorStream(modelId, msg, write, typeof status === 'number' ? status : 500, responseId);
              }
              if (signal.aborted) break;
              const held = gate.held();
              if (held) {
                write = rawWrite;
                retryKind = held.kind;
                if (held.kind === 'context') noteProviderOverflow(budgetKey, prepared.sentChars, held.message);
                if (debug) log(`${retryLogText(held.kind)} from provider; retrying once: model=${route.modelId}`);
                continue;
              }
              if (usage) recordUsageCalibration(budgetKey, prepared.sentChars, usage.inputTokens);
              audit({
                transport: 'http', requestedModel: modelId, dispatch: relayDispatch, phase: 'complete',
                provider: route.providerId ?? 'relay', routeModel: route.modelId,
                upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                ...(thrown ? { outcome: 'error' as const, status: thrown.status } : streamOutcome(streamFailure, 200)),
              });
              break;
            }
            } catch (err) {
              // Headers are already sent: report through the stream, never sendJson.
              const msg = formatUpstreamError(err);
              log(`handler error (stream): ${msg}`);
              audit({
                transport: 'http', requestedModel: modelId, dispatch: relayDispatch, phase: 'complete',
                provider: route.providerId ?? 'relay', routeModel: route.modelId,
                upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId, outcome: 'error', status: 500,
              });
              if (!res.writableEnded) writeResponsesErrorStream(modelId, msg, write, 500, responseId);
            }
            res.end();
          } else {
            for (let attempt = 0; attempt < 2; attempt++) {
              const prepared = await prepare(attempt);
              if (signal.aborted) break;
              const params = buildParams(prepared.body);
              try {
                const response = v2Compaction
                  ? await generateCompactionResponse(languageModel, params, modelId)
                  : await generateResponsesResponse(languageModel, params, modelId, usage => {
                    recordUsageCalibration(budgetKey, prepared.sentChars, usage.inputTokens);
                    if (debug) log(`response done (non-stream): model=${route.modelId}${formatRelayUsage(usage)}`);
                  });
                if (debug) {
                  appendCodexBodyDump({
                    ts: localIsoTimestamp(),
                    transport: 'http',
                    direction: 'response',
                    model: route.modelId,
                    response,
                  });
                }
                sendJson(res, 200, response);
                audit({
                  transport: 'http', requestedModel: modelId, dispatch: relayDispatch, phase: 'complete',
                  provider: route.providerId ?? 'relay', routeModel: route.modelId,
                  upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                  outcome: response.status === 'incomplete' ? 'error' : 'ok',
                  status: response.status === 'incomplete' ? 'response.incomplete' : 200,
                });
                break;
              } catch (err) {
                const msg = formatUpstreamError(err);
                if (signal.aborted) break;
                const kind = attempt === 0 && !v2Compaction ? relayRetryKind(msg) : undefined;
                if (kind) {
                  retryKind = kind;
                  if (retryKind === 'context') noteProviderOverflow(budgetKey, prepared.sentChars, msg);
                  if (debug) log(`${retryLogText(retryKind)} from provider; retrying once: model=${route.modelId}`);
                  continue;
                }
                const status = upstreamHttpStatus(err, msg);
                audit({
                  transport: 'http', requestedModel: modelId, dispatch: relayDispatch, phase: 'complete',
                  provider: route.providerId ?? 'relay', routeModel: route.modelId,
                  upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId, outcome: 'error', status,
                });
                if (debug) log(`sdk error: ${route.modelId}: ${msg}`);
                sendJson(res, status, {
                  error: overflowError(msg) ?? {
                    message: msg,
                    type: status === 429 ? 'rate_limit_error' : 'api_error',
                    code: String(status),
                  },
                });
                break;
              }
            }
          }
        } catch (err) {
          const msg = formatUpstreamError(err);
          log(`handler error: ${msg}`);
          sendJson(res, 500, { error: { message: msg, type: 'api_error' } });
        }
        return;
      }

      if (req.method === 'GET' && url === '/v1/responses') {
        sendJson(res, 200, { object: 'list', data: [] });
        return;
      }

      sendJson(res, 404, { error: { message: 'Not found', type: 'invalid_request_error' } });
    };

    const server = createServer((req, res) => {
      // Session-specific model creation can reject before the SDK request begins.
      void handleRequest(req, res).catch(err => {
        if (res.destroyed || res.writableEnded) return;
        if (res.headersSent) return res.destroy();
        const message = formatUpstreamError(err);
        log(`request failed: ${message}`);
        sendJson(res, 500, { error: { message, type: 'api_error' } });
      });
    });


    // ── WebSocket upgrade handler (/v1/responses) ──────────────────────────
    // Fully implement WS streaming: accept upgrade, read request frame, stream
    // response events as WS text frames, close cleanly.
    //
    // History: we previously rejected with 503 (older Codex fell back to HTTP POST),
    // then tried close-1013 (same reconnect noise in newer Codex). Neither stops the
    // "Stream error / Reconnecting 5/5" UI — the only fix is proper WS support.
    //
    // Slow model concern: Codex has a ~15s timeout on "time to first content" via WS.
    // For fast providers (Groq, Z.AI) this isn't an issue. For slow reasoning models,
    // the timeout may still trigger — but the agent loop recovers and the net latency
    // is the same as before (HTTP fallback also takes the full model time).

    function wsAcceptKey(clientKey: string): string {
      return createHash('sha1')
        .update(clientKey + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
        .digest('base64');
    }

    function wsDecodeFrame(buf: Buffer, fragmentBytes: number): { payload: Buffer; opcode: number; fin: boolean; consumed: number } | null {
      if (buf.length < 2) return null;
      const b0 = buf[0]!;
      const b1 = buf[1]!;
      const opcode = b0 & 0x0f;
      const fin = (b0 & 0x80) !== 0;
      const masked = (b1 & 0x80) !== 0;
      let payloadLen = b1 & 0x7f;
      let offset = 2;
      if (payloadLen === 126) {
        if (buf.length < 4) return null;
        payloadLen = buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buf.length < 10) return null;
        const declaredLength = buf.readBigUInt64BE(2);
        if (declaredLength > BigInt(MAX_CODEX_REQUEST_BYTES)) return { payload: Buffer.alloc(0), opcode: -1, fin, consumed: buf.length };
        payloadLen = Number(declaredLength);
        offset = 10;
      }
      if (opcode === 0 && fragmentBytes + payloadLen > MAX_CODEX_REQUEST_BYTES) {
        return { payload: Buffer.alloc(0), opcode: -1, fin, consumed: buf.length };
      }
      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + payloadLen) return null;
      const mask = masked ? buf.slice(offset, offset + 4) : null;
      offset += maskLen;
      const payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = buf[offset + i]! ^ (mask ? mask[i % 4]! : 0);
      }
      if (![0x0, 0x1, 0x8, 0x9, 0xa].includes(opcode)) return { payload: Buffer.alloc(0), opcode: -1, fin, consumed: offset + payloadLen };
      return { payload, opcode, fin, consumed: offset + payloadLen };
    }

    function wsEncodeTextFrame(text: string): Buffer {
      const payload = Buffer.from(text, 'utf8');
      const len = payload.length;
      let header: Buffer;
      if (len < 126) {
        header = Buffer.from([0x81, len]);
      } else if (len < 65536) {
        header = Buffer.allocUnsafe(4);
        header[0] = 0x81; header[1] = 126;
        header.writeUInt16BE(len, 2);
      } else {
        header = Buffer.allocUnsafe(10);
        header[0] = 0x81; header[1] = 127;
        header.writeBigUInt64BE(BigInt(len), 2);
      }
      return Buffer.concat([header, payload]);
    }

    function wsCloseFrame(code = 1000): Buffer {
      const payload = Buffer.alloc(2);
      payload.writeUInt16BE(code, 0);
      return Buffer.concat([Buffer.from([0x88, 0x02]), payload]);
    }

    function wsPingFrame(): Buffer {
      return Buffer.from([0x89, 0x00]); // ping, no payload
    }

    // Node's HTTP server no longer owns a socket after the upgrade.
    const upgraded = new Set<Socket>();
    server.on('upgrade', (req: IncomingMessage, socket: Socket, head: Buffer) => {
      socket.on('error', () => socket.destroy());
      if (mixedNative) {
        const mixedPath = mixedRequestPath(req.url ?? '/', mixedNative.capability);
        if (!mixedPath || mixedPath.suffix !== '/v1/responses') {
          socket.write('HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
          socket.destroy();
          return;
        }
      } else if (req.url !== '/v1/responses') {
        socket.write('HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }
      // Accept the WS upgrade and stream the response as WS text frames.
      // Rejecting (503) or immediately closing (1013) causes Codex App to show
      // "Stream error / Reconnecting 5/5" regardless — proper WS support avoids it.
      if (requireAuth) {
        const inboundKey = extractApiKey(req);
        if (!inboundKey || inboundKey !== PROXY_PLACEHOLDER_KEY) {
          socket.write('HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
          socket.destroy();
          return;
        }
      }

      const clientKey = req.headers['sec-websocket-key'];
      if (!clientKey) {
        socket.write('HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');
        socket.destroy();
        return;
      }

      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n' +
        'Upgrade: websocket\r\n' +
        'Connection: Upgrade\r\n' +
        `Sec-WebSocket-Accept: ${wsAcceptKey(clientKey)}\r\n` +
        '\r\n',
      );

      upgraded.add(socket);
      const frameBuf = new WebSocketBytes();
      let fragmentedText: WebSocketBytes | undefined;
      let externalActive = false;
      let poolActive = false;
      // A completed native bridge can stay open while the next turn uses a
      // different route. That old bridge no longer owns the downstream socket.
      let nativeSelected = false;
      let nativeBusy = false;
      let nativeUpstream: WebSocket | undefined;
      let nativeSendTurn: ((body: Record<string, unknown>, modelId: string) => void) | undefined;
      let socketClosing = false;
      const externalResponseStates = new Map<string, ExternalResponseState>();
      const socketAbort = new AbortController();
      let currentExternalCompletedResponse: Record<string, unknown> | undefined;
      let currentExternalStateInput: ResponsesInputItem[] | undefined;
      let currentExternalConsumedResponseId: string | undefined;
      // Set once the request body is parsed, below — sendWsEvent is defined before
      // that point but needs the model id for its own debug dump.
      let currentRequestModel = '';

      const rememberExternalResponse = (
        response: Record<string, unknown>,
        input: ResponsesInputItem[],
      ) => {
        const responseId = typeof response.id === 'string' ? response.id : undefined;
        const output = Array.isArray(response.output) ? response.output as ResponsesInputItem[] : undefined;
        if (!responseId || !output || response.error) return;
        externalResponseStates.delete(responseId);
        externalResponseStates.set(responseId, { input: [...input], output: [...output] });
        while (externalResponseStates.size > MAX_EXTERNAL_RESPONSE_STATES) {
          const oldest = externalResponseStates.keys().next().value as string | undefined;
          if (!oldest) break;
          externalResponseStates.delete(oldest);
        }
      };

      const resolveExternalContinuation = (
        body: Record<string, unknown>,
      ): { body: Record<string, unknown>; consumedResponseId?: string; orphanedResponseId?: string } => {
        const previousResponseId = typeof body.previous_response_id === 'string'
          ? body.previous_response_id
          : undefined;
        if (!previousResponseId) return { body };
        const input = responsesInputItems(body.input);
        if (input.length === 0 || input.some(isExternalHistoryItem)) return { body };
        const previous = externalResponseStates.get(previousResponseId);
        if (!previous) return { body, orphanedResponseId: previousResponseId };
        return {
          body: {
            ...body,
            input: [...previous.input, ...previous.output, ...input],
          },
          consumedResponseId: previousResponseId,
        };
      };

      const closeSocket = (code = 1000) => {
        if (socketClosing || socket.destroyed) return;
        socketClosing = true;
        frameBuf.consume();
        fragmentedText = undefined;
        socketAbort.abort();
        socket.write(wsCloseFrame(code));
        socket.end();
      };

      const sendWsEvent = (sseChunk: string) => {
        if (socketClosing || socket.destroyed) return;
        const completed = captureCompletedResponse(sseChunk);
        if (completed) {
          currentExternalCompletedResponse = completed;
          if (debug) {
            appendCodexBodyDump({
              ts: localIsoTimestamp(),
              transport: 'ws',
              direction: 'response',
              model: currentRequestModel,
              response: completed,
            });
          }
        }
        // SSE: "event: TYPE\ndata: {JSON}\n\n" → WS text frame: "{JSON}"
        for (const line of sseChunk.split('\n')) {
          if (line.startsWith('data: ')) {
            socket.write(wsEncodeTextFrame(line.slice(6)));
          }
        }
      };

      const onData = (chunk: Buffer) => {
        if (socketClosing || socket.destroyed) return;
        frameBuf.append(chunk);
        while (!socketClosing) {
          const frame = wsDecodeFrame(frameBuf.bytes, fragmentedText?.length ?? 0);
          if (!frame) return;
          frameBuf.consume(frame.consumed);
          if (frame.opcode === 0x9) {
            if (!frame.fin || frame.payload.length > 125) {
              closeSocket(1002);
              return;
            }
            socket.write(Buffer.concat([Buffer.from([0x8a, frame.payload.length]), frame.payload]));
            continue;
          }
          if (frame.opcode === 0xa) continue;
          if (frame.opcode === 0x8) {
            closeSocket();
            return;
          }
          if (frame.opcode === -1) {
            closeSocket(1009);
            return;
          }
          if (frame.opcode === 0x1) {
            if (fragmentedText) {
              closeSocket(1002);
              return;
            }
            if (!frame.fin) {
              fragmentedText = new WebSocketBytes();
              fragmentedText.append(frame.payload);
              continue;
            }
          } else if (frame.opcode === 0x0) {
            if (!fragmentedText) {
              closeSocket(1002);
              return;
            }
            fragmentedText.append(frame.payload);
            if (!frame.fin) continue;
          } else {
            closeSocket(1003);
            return;
          }

          const frameText = (fragmentedText?.bytes ?? frame.payload).toString('utf8');
          fragmentedText = undefined;
          if (externalActive || poolActive || nativeBusy) {
            // Each transport can only track one turn at a time. Fail closed
            // instead of starting a second provider request that could be
            // retried or double-billed.
            closeSocket(1008);
            return;
          }

          void (async () => {
          let body: Record<string, unknown>;
          try { body = parseResponseRequest(frameText); } catch {
            if (debug) log(`WS Error: Invalid JSON body body_bytes=${Buffer.byteLength(frameText)}`);
            sendWsEvent(`event: error\ndata: ${JSON.stringify({ error: { message: 'Invalid JSON', type: 'invalid_request_error' } })}\n\n`);
            closeSocket(); return;
          }

          if (debug) {
            const prevId = body.previous_response_id ?? null;
            const inputItems = Array.isArray(body.input) ? body.input.length : (typeof body.input === 'string' ? 1 : 0);
            const tools = Array.isArray(body.tools) ? body.tools : [];
            const toolNames = tools.map((t: unknown) => (t && typeof t === 'object' && 'name' in t ? (t as { name: unknown }).name : '?')).join(',');
            log(`WS request: model=${String(body.model ?? '')} previous_response_id=${prevId ?? '(none)'} input_items=${inputItems} body_bytes=${frameText.length} max_output_tokens=${String(body.max_output_tokens ?? '(none)')} tools=[${toolNames || 'none'}]`);
            const reasoning = body.reasoning && typeof body.reasoning === 'object'
              ? Object.keys(body.reasoning as Record<string, unknown>).join(',')
              : typeof body.reasoning;
            const clientMetadata = body.client_metadata && typeof body.client_metadata === 'object'
              ? Object.keys(body.client_metadata as Record<string, unknown>).join(',')
              : typeof body.client_metadata;
            log(`WS request shape: stream=${String(body.stream)} store=${String(body.store)} generate=${String(body.generate)} parallel_tool_calls=${String(body.parallel_tool_calls)} reasoning_keys=[${reasoning || 'none'}] include=${Array.isArray(body.include) ? body.include.join(',') : String(body.include)} client_metadata_keys=[${clientMetadata || 'none'}]`);
            appendCodexBodyDump({
              ts: localIsoTimestamp(),
              transport: 'ws',
              direction: 'request',
              model: String(body.model ?? ''),
              previous_response_id: prevId,
              max_output_tokens: body.max_output_tokens,
              tools: body.tools,
              input: body.input,
            });
          }

          const modelId = String(body.model ?? '');
          nativeSelected = false;
          if (modelId === FREE_POOL_MODEL_ID) {
            // Pool access is granted only by an explicitly configured runtime.
            // With requireAuth false the proxy already applies the same loopback
            // origin trust boundary to every POST, so this does not widen it.
            if (!opts.pool) {
              writeResponsesErrorStream(modelId, 'Free pool is not configured for this proxy', sendWsEvent, 400);
              return;
            }
            poolActive = true;
            currentRequestModel = modelId;
            const wsKeepalive = startPoolWsKeepalive(() => {
              if (socketClosing || socket.destroyed) return false;
              socket.write(wsPingFrame());
              return true;
            });
            const writer = poolResponseWriter(chunk => {
              wsKeepalive.stop();
              sendWsEvent(chunk);
            });
            try {
              const response = await opts.pool.respond(req.headers, body, socketAbort.signal, writer.write);
              wsKeepalive.stop();
              if (body.stream !== true && !socketClosing && !socket.destroyed) {
                const type = response.status === 'incomplete' ? 'response.incomplete' : 'response.completed';
                sendWsEvent('event: ' + type + '\ndata: ' + JSON.stringify({ type, response }) + '\n\n');
              }
            } catch (err) {
              wsKeepalive.stop();
              if (debug) log('WS pool error: ' + (err instanceof Error ? err.message : String(err)));
              if (!socketClosing && !socket.destroyed) {
                writer.fail();
              }
            } finally {
              wsKeepalive.stop();
              poolActive = false;
            }
            return;
          }

          currentRequestModel = modelId;
          const markedSubagent = Boolean(mixedNative && isCodexSubagentRequest(body, req.headers));
          const subagentRoute = mixedNative && markedSubagent
            ? resolveCodexSubagentRoute(routes, mixedNative.subagentRouteModelId, body, req.headers)
            : undefined;
          if (debug && markedSubagent) {
            log(`WS subagent dispatch: requested=${modelId} route=${subagentRoute?.modelId ?? '(none)'}`);
          }
          if (mixedNative) {
            const dispatch = classifyCodexMixedDispatch({
              modelId, markedSubagent, subagentRoute, relayRoutes: routes, nativeModelIds: mixedNative.nativeModelIds,
            });
            if (dispatch.kind === 'unknown') {
              audit({ transport: 'ws', requestedModel: modelId, dispatch: 'unknown', phase: 'complete', outcome: 'error', status: 404 });
              sendWsEvent(`event: error\ndata: ${JSON.stringify({ error: { message: `Unknown model: ${modelId}`, type: 'invalid_request_error' } })}\n\n`);
              closeSocket();
              return;
            }
            if (dispatch.kind === 'native') {
              noteNativeTurn(req.headers, body, modelId);
              audit({
                transport: 'ws', requestedModel: modelId, dispatch: 'native', phase: 'dispatch',
                provider: 'openai-native', routeModel: modelId, upstreamModel: modelId,
              });
              const nativeBody = prepareNativeCodexBody(body);
              if (debug && nativeBody !== body) {
                log(`WS native history normalized: model=${modelId} converted Relay compaction for native verification`);
              }
              nativeSelected = true;
              nativeBusy = true;
              if (nativeUpstream) {
                if (nativeUpstream.readyState === WebSocket.OPEN) {
                  if (debug) log(`WS native forwarding next turn: model=${modelId}`);
                  nativeSendTurn?.(nativeBody, modelId);
                } else {
                  closeSocket(1011);
                }
                return;
              }
              const wsTarget = mixedNative.nativeBaseUrl
                ? `${mixedNative.nativeBaseUrl.replace(/^http:/, 'ws:').replace(/^https:/, 'wss:').replace(/\/$/, '')}/responses`
                : undefined;
              const target = nativeResponsesWebSocketOptions({ headers: req.headers, wsUrl: wsTarget });
              let upstream: WebSocket | undefined;
              let nativeOpened = false;
              let nativeCompleted = false;
              let nativeTurnModelId = modelId;
              let nativeFrameCount = 0;
              let finished = false;
              let connectTimer: NodeJS.Timeout | undefined;
              let firstFrameTimer: NodeJS.Timeout | undefined;
              const clearTimers = () => {
                if (connectTimer) clearTimeout(connectTimer);
                if (firstFrameTimer) clearTimeout(firstFrameTimer);
              };
              const sendNativeError = (message: string) => {
                if (socket.destroyed) return;
                socket.write(wsEncodeTextFrame(JSON.stringify({
                  type: 'error',
                  error: { type: 'upstream_error', message },
                })));
              };
              const dispose = () => {
                finished = true;
                nativeBusy = false;
                nativeSendTurn = undefined;
                nativeUpstream = undefined;
                clearTimers();
                socketAbort.signal.removeEventListener('abort', dispose);
                upstream?.terminate();
              };
              const closeBoth = (message?: string) => {
                if (finished) return;
                dispose();
                if (!nativeSelected) return;
                if (debug && message) {
                  log(`WS native upstream failed: model=${nativeTurnModelId} opened=${nativeOpened} frames=${nativeFrameCount} message=${message}`);
                }
                if (message && !nativeCompleted) {
                  audit({
                    transport: 'ws', requestedModel: nativeTurnModelId, dispatch: 'native', phase: 'complete',
                    provider: 'openai-native', routeModel: nativeTurnModelId, upstreamModel: nativeTurnModelId,
                    outcome: 'error', status: 'upstream-failed',
                  });
                }
                if (message && !nativeCompleted) sendNativeError(message);
                closeSocket(nativeCompleted ? 1000 : 1011);
              };
              const sendNativeTurn = (turnBody: Record<string, unknown>, turnModelId: string) => {
                if (!upstream || upstream.readyState !== WebSocket.OPEN) {
                  if (debug) log(`WS native cannot send turn: model=${turnModelId} upstream_state=${upstream?.readyState ?? 'missing'}`);
                  return;
                }
                nativeTurnModelId = turnModelId;
                nativeCompleted = false;
                if (firstFrameTimer) clearTimeout(firstFrameTimer);
                upstream.send(JSON.stringify({ type: 'response.create', ...turnBody }));
                firstFrameTimer = setTimeout(() => closeBoth('Native Codex WebSocket response timed out'), 60_000);
              };
              try {
                if (debug) {
                  log(`WS native connecting: model=${modelId} url=${target.url} headers=[${Object.keys(target.headers).join(',')}]`);
                }
                upstream = new WebSocket(target.url, { headers: target.headers });
                nativeUpstream = upstream;
                nativeSendTurn = sendNativeTurn;
                socketAbort.signal.addEventListener('abort', dispose, { once: true });
                connectTimer = setTimeout(() => closeBoth('Native Codex WebSocket connection timed out'), 15_000);
                upstream.once('open', () => {
                  if (finished) return;
                  nativeOpened = true;
                  if (connectTimer) clearTimeout(connectTimer);
                  if (debug) log(`WS native upstream open: model=${modelId}`);
                  sendNativeTurn(nativeBody, modelId);
                });
                upstream.once('unexpected-response', (_request, response) => {
                  if (debug) log(`WS native upstream HTTP rejection: model=${modelId} status=${response.statusCode}`);
                  response.destroy();
                  closeBoth(`Native Codex WebSocket rejected (${response.statusCode})`);
                });
                upstream.on('message', data => {
                  if (finished || !nativeSelected || socketClosing || socket.destroyed) return;
                  nativeFrameCount += 1;
                  if (firstFrameTimer) clearTimeout(firstFrameTimer);
                  const text = Array.isArray(data)
                    ? Buffer.concat(data).toString('utf8')
                    : data.toString('utf8');
                  let eventType = 'non-json';
                  try {
                    const parsed = JSON.parse(text) as { type?: unknown };
                    if (typeof parsed.type === 'string') eventType = parsed.type;
                    if (eventType === 'response.completed' || eventType === 'response.failed' || eventType === 'response.incomplete' || eventType === 'error') {
                      nativeCompleted = true;
                      nativeBusy = false;
                      audit({
                        transport: 'ws', requestedModel: nativeTurnModelId, dispatch: 'native', phase: 'complete',
                        provider: 'openai-native', routeModel: nativeTurnModelId, upstreamModel: nativeTurnModelId,
                        outcome: eventType === 'response.completed' ? 'ok' : 'error', status: eventType,
                      });
                    }
                  } catch { /* forward the native frame unchanged */ }
                  if (debug && (nativeFrameCount <= 3 || nativeCompleted || eventType === 'error' || nativeFrameCount % 25 === 0)) {
                    log(`WS native frame#${nativeFrameCount}: model=${modelId} type=${eventType} bytes=${text.length}`);
                  }
                  socket.write(wsEncodeTextFrame(text));
                });
                upstream.once('error', (err: Error) => closeBoth(`Native Codex WebSocket error: ${err.message}`));
                upstream.once('close', (code: number, reason: Buffer) => {
                  const detail = reason?.length ? ` reason=${reason.toString('utf8').slice(0, 200)}` : '';
                  if (debug) log(`WS native upstream close: model=${modelId} code=${code}${detail} frames=${nativeFrameCount}`);
                  closeBoth(nativeCompleted ? undefined : `Native Codex WebSocket closed before completion (${code})`);
                });
              } catch (err) {
                closeBoth(`Native Codex WebSocket setup failed: ${err instanceof Error ? err.message : String(err)}`);
              }
              return;
            }
          }
          externalActive = true;
          const sessionId = extractConversationId(req.headers, body);
          if (debug) log(`WS session identity: model=${modelId} session=${sessionId ? 'yes' : 'none'}`);
          const resolveRoute = (requested: string | CodexProxyRoute) => resolveModel(
            routes,
            models,
            requested,
            { ...(sessionId ? { sessionId } : {}), create: createModel },
          );
          let resolved = await resolveRoute(subagentRoute ?? modelId);
          if (!resolved) {
            const fb = routes[0];
            const fallback = fb ? await resolveRoute(fb) : undefined;
            if (fb && fallback) {
              if (debug) log(`WS resolveModel fallback: requested="${modelId}" → ${fb.modelId}`);
              resolved = fallback;
            } else {
              if (debug) log(`WS resolveModel failed: requested="${modelId}" known=[${routes.map(r => r.modelId).join(', ')}]`);
              sendWsEvent(`event: error\ndata: ${JSON.stringify({ error: { message: `Unknown model: ${modelId}` } })}\n\n`); closeSocket(); return;
            }
          }

          const { route, languageModel } = resolved;
          const relayDispatch = markedSubagent ? 'relay-subagent' as const : 'relay' as const;
          audit({
            transport: 'ws', requestedModel: modelId, dispatch: relayDispatch, phase: 'dispatch',
            provider: route.providerId ?? 'relay', routeModel: route.modelId,
            upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
          });
          currentExternalCompletedResponse = undefined;
          currentExternalStateInput = undefined;
          currentExternalConsumedResponseId = undefined;
          let streamFailure: ResponsesStreamSummary | undefined;
          const continuation = resolveExternalContinuation(body);
          if (continuation.orphanedResponseId) {
            if (debug) log(`WS continuation rejected: unknown previous_response_id=${continuation.orphanedResponseId}`);
            writeResponsesErrorStream(modelId, 'Unknown or expired previous_response_id', sendWsEvent, 400);
            externalActive = false;
            return;
          }
          const responseId = newResponseId();
          let write = sendWsEvent;
          try {
            const routedBody = await prepareExternalCodexBody(continuation.body, {
              relay: nativePayloadRelay,
              signal: socketAbort.signal,
              mixedNative,
              headers: req.headers,
            });
            const conversationId = extractConversationId(req.headers, routedBody);
            const requestHeaders = openCodeGoHeaders(
              route.providerId,
              route.baseURL,
              conversationId,
              route.headers,
            );
            // State keeps the full original input; the saved summary checkpoint is
            // reapplied on every turn (same path as HTTP), so deltas stay cheap.
            currentExternalStateInput = responsesInputItems(routedBody.input);
            currentExternalConsumedResponseId = continuation.consumedResponseId;
            const budgetKey = conversationKey(conversationId, httpBudgetFallbackKey(routedBody));
            const label = routeLogLabel(modelId, route, relayDispatch);
            const v2Compaction = isCodexV2CompactionRequest(body);
            if (!v2Compaction) writeResponsesCreated(modelId, responseId, sendWsEvent);
            let retryKind: RelayRetryKind | undefined;
            for (let attempt = 0; attempt < 2; attempt++) {
              const prepared = await prepareRelayBody(routedBody, {
                route, languageModel, requestHeaders, key: budgetKey, label, log, signal: socketAbort.signal,
                force: attempt > 0 && retryKind === 'context', forceImages: attempt > 0 && retryKind === 'image',
                stripImages: attempt > 0 && retryKind === 'no-image',
              });
              if (socketAbort.signal.aborted) break;
              let params = applyClaudeCodeOAuthIdentity(route, applyExternalCodexRuntimeIdentity(translateResponsesRequest(
                prepared.body as unknown as import('./codex-responses-adapter.js').ResponsesRequest,
                route.npm,
                {
                  providerId: route.providerId,
                  apiBaseUrl: route.baseURL,
                  supportedParameters: route.supportedParameters,
                  reasoning: route.reasoning,
                  interleavedReasoningField: route.interleavedReasoningField,
                  reasoningEffortLevels: route.reasoningEffortLevels,
                  reasoningEffortConflict: route.reasoningEffortConflict,
                  upstreamModelId: route.upstreamModelId,
                },
                {
                  maxTools: maxToolsForNpm(route.npm),
                  ...(requestHeaders ? { requestHeaders } : {}),
                },
              ), route));
              params = { ...params, providerOptions: withAnthropicThinkingDisplay(params.providerOptions as Record<string, Record<string, unknown>> | undefined, route) as typeof params.providerOptions };
              if (route.contextWindow && route.contextWindow > 0) {
                const before = params.messages.length;
                const estimatedChars = estimateCodexRequestChars(params);
                const compaction = isLikelyCodexCompactionRequest(body);
                if (debug) log(`WS context check: model=${route.modelId} window=${route.contextWindow} chars=${estimatedChars} compaction=${compaction ? 'yes' : 'no'} messages=${before} tools=${params.tools ? Object.keys(params.tools).length : 0}`);
                params = protectCodexCompactionParams(body, params, route.contextWindow, charsPerToken(budgetKey));
                if (debug && params.messages.length < before) {
                  log(`WS context trim: model=${route.modelId} window=${route.contextWindow} kept=${params.messages.length}/${before} messages tools=${params.tools ? Object.keys(params.tools).length : 0}`);
                }
              }
              if (v2Compaction) {
                params = appendCompactionInstruction(params);
                if (debug) log(`WS compaction v2: synthesizing single compaction item for model=${route.modelId}`);
              }
              if (debug) {
                const effort = (body as { reasoning?: { effort?: string } }).reasoning?.effort;
                log(`WS model=${route.modelId} effort=${effort ?? '(none)'} maxOutputTokens=${String(params.maxOutputTokens ?? '(omitted)')} providerOptions=${JSON.stringify(params.providerOptions)}`);
              }
              params.abortSignal = socketAbort.signal;
              const gate = createOverflowGate(sendWsEvent, attempt === 0 && !v2Compaction);
              write = gate.write;
              let usage: ResponsesStreamSummary['usage'];
              let thrown: { status: number | string } | undefined;
              streamFailure = undefined;
              try {
                if (v2Compaction) {
                  await streamCompactionResponse(languageModel, params, modelId, write);
                } else
                await streamResponsesResponse(languageModel, params, modelId, write, summary => {
                  if (summary.errorMessage || summary.aborted || summary.incompleteReason) streamFailure = summary;
                  usage = summary.usage;
                  if (debug) {
                    const failure = `${summary.aborted ? ' aborted=yes' : ''}${summary.incompleteReason ? ` incomplete=${summary.incompleteReason}` : ''}${summary.finishReason ? ` finish=${summary.finishReason}` : ''}${summary.errorMessage ? ` error=${JSON.stringify(summary.errorMessage)}` : ''}`;
                    log(`WS response done: model=${route.modelId} reasoningChars=${summary.reasoningChars} textChars=${summary.textChars} toolCalls=${summary.toolCallCount} toolNames=[${summary.toolNames.join(',')}] loopDetected=${summary.loopDetected ?? 'no'} dsmlRecovered=${summary.dsmlToolCallsRecovered ?? 0}${failure} reasoningPreview=${JSON.stringify(summary.reasoningPreview)}${formatRelayUsage(summary.usage)}`);
                  }
                }, progress => {
                  if (debug) {
                    log(`WS response progress: model=${route.modelId} elapsedMs=${progress.elapsedMs} reasoningChars=${progress.reasoningChars} textChars=${progress.textChars} toolCalls=${progress.toolCallCount} reasoningTail=${JSON.stringify(progress.reasoningTail)}`);
                  }
                }, { logLabel: label, responseId, skipCreated: true });
              } catch (err) {
                const msg = formatUpstreamError(err);
                const status = upstreamHttpStatus(err, msg);
                thrown = { status };
                if (debug) log(`WS sdk error: ${route.modelId}: ${msg}`);
                writeResponsesErrorStream(modelId, msg, write, typeof status === 'number' ? status : 500, responseId);
              }
              if (socketAbort.signal.aborted) break;
              const held = gate.held();
              if (held) {
                write = sendWsEvent;
                retryKind = held.kind;
                if (held.kind === 'context') noteProviderOverflow(budgetKey, prepared.sentChars, held.message);
                if (debug) log(`WS ${retryLogText(held.kind)} from provider; retrying once: model=${route.modelId}`);
                continue;
              }
              if (usage) recordUsageCalibration(budgetKey, prepared.sentChars, usage.inputTokens);
              if (currentExternalCompletedResponse && currentExternalStateInput) {
                if (currentExternalConsumedResponseId) {
                  externalResponseStates.delete(currentExternalConsumedResponseId);
                }
                // The compaction output replaces the prior transcript for later deltas.
                rememberExternalResponse(currentExternalCompletedResponse, v2Compaction ? [] : currentExternalStateInput);
              }
              audit({
                transport: 'ws', requestedModel: modelId, dispatch: relayDispatch, phase: 'complete',
                provider: route.providerId ?? 'relay', routeModel: route.modelId,
                upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                ...(thrown ? { outcome: 'error' as const, status: thrown.status } : streamOutcome(streamFailure, 'response.completed')),
              });
              break;
            }
          } catch (err) {
            const msg = formatUpstreamError(err);
            const status = upstreamHttpStatus(err, msg);
            audit({
              transport: 'ws', requestedModel: modelId, dispatch: relayDispatch, phase: 'complete',
              provider: route.providerId ?? 'relay', routeModel: route.modelId,
              upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId, outcome: 'error', status,
            });
            if (debug) log(`WS sdk error: ${route.modelId}: ${msg}`);
            writeResponsesErrorStream(modelId, msg, write, status, responseId);
          }
          externalActive = false;
          })().catch(err => {
            if (socketClosing || socket.destroyed) return;
            if (!externalActive) return closeSocket(1011);
            externalActive = false;
            writeResponsesErrorStream(currentRequestModel, formatUpstreamError(err), sendWsEvent, 500);
          });
        }
      };

      // Upgraded HTTP sockets are half-open. A peer can disappear without a WS close frame.
      socket.once('end', () => socket.destroy());
      socket.once('close', () => {
        upgraded.delete(socket);
        frameBuf.consume();
        fragmentedText = undefined;
        externalResponseStates.clear();
        socketAbort.abort();
      });
      socket.on('data', onData);
      onData(head);
    });

    // Prevent Node's default 5s keepAlive timeout from closing idle connections
    // while a slow/reasoning model (Grok, o3, etc.) is thinking before first token.
    server.keepAliveTimeout = 0;
    server.headersTimeout = 0;

    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind codex proxy'));
        return;
      }
      resolve({
        port: addr.port,
        close: () => {
          process.off('unhandledRejection', onRejection);
          server.close();
          server.closeAllConnections();
          for (const socket of upgraded) socket.destroy();
        },
      });
    });
  });
}

export { PROXY_PLACEHOLDER_KEY };
