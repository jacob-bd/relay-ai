import { parseContextOverflow } from './codex-context-budget.js';
import { streamActivity } from './stream-activity.js';
// OpenAI Responses API (/v1/responses) ↔ Vercel AI SDK. One turn per request; Codex owns the tool loop.
import { isProviderKind } from './registry/provider-kind.js';
import { createHash } from 'node:crypto';
import { localTimestamp } from './trace-log.js';
import { generateText, tool, jsonSchema } from 'ai';
import type { LanguageModel, ModelMessage, ToolSet, UserContent } from 'ai';
import {
  sseChunk,
  encodeToolUseId,
  splitToolUseId,
  serializeToolResultContent,
  parseToolArguments,
  silenceSdkWarnings,
  grabRoundTripSignature,
  parseDsmlToolCalls,
  streamFinishError,
  isToolInput,
  isProviderTool,
  type FullStreamPart,
} from './proxy-shared.js';
import {
  deepMergeProviderOptions,
  effortProviderOptions,
  thinkingProviderOptions,
  type ReasoningMetadata,
} from './provider-factory.js';
import { formatUpstreamError } from './codex/upstream-error.js';
import { normalizeToolSchemaForNpm } from './tool-schema.js';
import { generatedParts, generateTextStreamingIfRequired, openSdkStream } from './stream-only-model.js';

export { silenceSdkWarnings };

// ── Responses request shapes ─────────────────────────────────────────────────

export interface ResponsesFunctionCallItem {
  type: 'function_call';
  id?: string;
  call_id: string;
  name: string;
  /** Set when this call targets a nested tool inside a `namespace` wrapper (see ResponsesNamespaceTool). */
  namespace?: string;
  arguments?: string;
}

export interface ResponsesFunctionCallOutputItem {
  type: 'function_call_output';
  /**
   * Absent on app-injected outputs (Codex desktop's `codex_apps_*` page context): they carry
   * `id`/`name`/`namespace` and have no matching function_call.
   */
  call_id?: string;
  id?: string;
  name?: string;
  namespace?: string;
  output: string | unknown;
}

export interface ResponsesMessageItem {
  type?: 'message';
  role: 'user' | 'assistant' | 'developer';
  content: string | Array<{
    type: string;
    text?: string;
    image_url?: string;
    file_id?: string;
    detail?: string;
  }>;
}

export interface ResponsesReasoningItem {
  type: 'reasoning';
  id?: string;
  summary?: Array<{ type: string; text?: string }>;
}

/** Codex collaboration handoff item. Native encrypted content is opaque to Relay. */
export interface ResponsesAgentMessageItem {
  type: 'agent_message';
  id?: string;
  content: Array<{ type: string; text?: string; encrypted_content?: string }>;
}

/** Codex's native managed tool-discovery call — see ResponsesToolSearchTool. */
export interface ResponsesToolSearchCallItem {
  type: 'tool_search_call';
  id?: string;
  call_id: string;
  arguments?: string | Record<string, unknown>;
  status?: string;
}

/** The result of a tool_search_call, surfacing deferred tool definitions (possibly namespace-wrapped). */
export interface ResponsesToolSearchOutputItem {
  type: 'tool_search_output';
  call_id: string;
  id?: string;
  tools?: ResponsesTool[];
}

/** Codex's freeform/custom tool call shape — e.g. apply_patch. See ResponsesCustomTool. */
export interface ResponsesCustomToolCallItem {
  type: 'custom_tool_call';
  id?: string;
  call_id: string;
  name: string;
  input?: unknown;
  status?: string;
}

export interface ResponsesCustomToolCallOutputItem {
  type: 'custom_tool_call_output';
  call_id: string;
  id?: string;
  output?: unknown;
}

/**
 * Newer Codex app-server builds send turn-local tool definitions as an input item
 * instead of (or in addition to) the top-level `tools` array. See liftAdditionalToolsInput.
 */
export interface ResponsesAdditionalToolsItem {
  type: 'additional_tools';
  role?: 'user' | 'assistant' | 'developer';
  content?: ResponsesMessageItem['content'];
  tools?: ResponsesTool[];
}

/**
 * A durable compaction summary item. remote compaction v2 stores the one we emit
 * (see buildCompactionResponseBody) and replays it in later turns' history; we decode
 * its encrypted_content back into a readable message. `context_compaction` is the
 * serde alias Codex also accepts. See translateResponsesInput.
 */
export interface ResponsesCompactionItem {
  type: 'compaction' | 'context_compaction';
  id?: string;
  encrypted_content?: string;
}

export type ResponsesInputItem =
  | ResponsesMessageItem
  | ResponsesFunctionCallItem
  | ResponsesFunctionCallOutputItem
  | ResponsesReasoningItem
  | ResponsesAgentMessageItem
  | ResponsesToolSearchCallItem
  | ResponsesToolSearchOutputItem
  | ResponsesCustomToolCallItem
  | ResponsesCustomToolCallOutputItem
  | ResponsesAdditionalToolsItem
  | ResponsesCompactionItem;

export interface ResponsesFunctionTool {
  type: 'function';
  name: string;
  description?: string;
  parameters?: Record<string, unknown>;
}

/**
 * Codex App's proprietary wrapper for MCP server tools. The real ChatGPT backend
 * unwraps this server-side before the model ever sees it; custom Responses-API
 * providers (us) receive it as-is and must flatten it themselves, or the model
 * never sees any usable MCP tools. See translateResponsesTools.
 */
export interface ResponsesNamespaceTool {
  type: 'namespace';
  name: string;
  description?: string;
  tools: Array<ResponsesFunctionTool | ResponsesCustomTool>;
}

/** Codex's freeform/custom tool definition — e.g. apply_patch. Takes a single opaque input, not a JSON schema. */
export interface ResponsesCustomTool {
  type: 'custom';
  name: string;
  description?: string;
}

/**
 * Codex's native managed tool-search tool (lazy tool discovery for large MCP/connector
 * catalogs). Not a callable function by default — most models can't invoke a bare managed
 * tool type, so we rewrite it into a synthetic function tool (see translateResponsesTools)
 * the model CAN call, then translate the resulting function_call back into a native
 * tool_search_call for Codex (see resolveOutputKind).
 */
export interface ResponsesToolSearchTool {
  type: 'tool_search';
  [key: string]: unknown;
}

export type ResponsesTool = ResponsesFunctionTool | ResponsesNamespaceTool | ResponsesCustomTool | ResponsesToolSearchTool;

export interface ResponsesRequest {
  model: string;
  input: string | ResponsesInputItem[];
  stream?: boolean;
  tools?: ResponsesTool[];
  tool_choice?: 'auto' | 'none' | 'required' | { type?: string; name?: string };
  instructions?: string;
  max_output_tokens?: number;
  temperature?: number;
  previous_response_id?: string;
  reasoning?: { effort?: string; summary?: string };
}

/** A namespace-flattened tool's split-back identity, keyed by its flat SDK tool name. */
export interface CodexNamespaceInfo {
  namespace: string;
  name: string;
  parameters?: Record<string, unknown>;
}

/**
 * Per-request context built while translating the Codex request, needed again when
 * translating the model's response back into Codex's tool-call shapes (namespace
 * split, custom/freeform tools). Rebuilt fresh per request — Codex resends tool
 * defs and replays tool_search_output every turn, so no cross-request state is needed.
 */
export interface CodexToolContext {
  namespaceByFlatName: Map<string, CodexNamespaceInfo>;
  customToolNames: Set<string>;
  /** Keep the client's opt-out even on regular routes that cannot forward tool_choice. */
  toolsDisabled?: boolean;
  /** Fallback markup must obey the same tool list and limits as the SDK. */
  allowsDsml?: (name: string) => boolean;
}

export function createCodexToolContext(): CodexToolContext {
  return { namespaceByFlatName: new Map(), customToolNames: new Set() };
}

export interface CodexSdkCallParams {
  abortSignal?: AbortSignal;
  instructions?: string;
  messages: ModelMessage[];
  tools?: ToolSet;
  toolChoice?: 'auto' | 'none' | 'required' | { type: 'tool'; toolName: string };
  maxOutputTokens?: number;
  temperature?: number;
  providerOptions?: Record<string, Record<string, unknown>>;
  /** Request-scoped transport headers passed to the AI SDK on every upstream attempt. */
  headers?: Record<string, string>;
  /** Non-SDK field — strip before spreading params into streamText/generateText. */
  toolContext?: CodexToolContext;
}

export interface TranslateToolOptions {
  maxTools?: number;
  /** For Relay-owned history, signatures belong to specific input items, not raw IDs. */
  itemSignatures?: ReadonlyMap<object, string>;
  /** Request-scoped transport headers (for example OpenCode Go conversation identity). */
  requestHeaders?: Record<string, string>;
  /** Route's SDK package — selects provider-specific tool schema fixups. */
  npm?: string;
  /**
   * Carry the client's tool_choice into the SDK params. Only the free pool asks for it; regular Codex routes
   * spread these params into the SDK call and must keep sending exactly what they always did.
   */
  forwardToolChoice?: boolean;
}

export const TOOL_SEARCH_NAME = 'tool_search';

// OpenAI-compatible providers commonly enforce the OpenAI function-name limit,
// including OpenRouter's upstream providers. Namespace flattening can exceed that
// limit even when each original name is valid on its own. Keep a readable prefix and
// append a stable digest so aliases remain collision-resistant and reversible through
// CodexToolContext.
const MAX_MODEL_TOOL_NAME_LENGTH = 64;
const TOOL_NAME_DIGEST_LENGTH = 10;

function flatNamespaceName(namespace: string, name: string): string {
  const flat = `${namespace}__${name}`;
  if (flat.length <= MAX_MODEL_TOOL_NAME_LENGTH) return flat;
  const digest = createHash('sha256').update(flat).digest('hex').slice(0, TOOL_NAME_DIGEST_LENGTH);
  const prefixLength = MAX_MODEL_TOOL_NAME_LENGTH - digest.length - 2;
  return `${flat.slice(0, prefixLength)}__${digest}`;
}

/** Learn namespace splits and custom tool names from a request's tool defs (upfront or deferred). */
function ingestToolDefs(tools: ResponsesTool[] | undefined, ctx: CodexToolContext): void {
  for (const t of tools ?? []) {
    if (!t || typeof t !== 'object') continue;
    if (t.type === 'namespace') {
      for (const sub of t.tools ?? []) {
        if (sub?.type === 'custom' && sub.name) {
          // Codex dispatches custom calls by their bare name, even inside a namespace.
          ctx.customToolNames.add(sub.name);
        } else if (sub?.type === 'function' && sub.name) {
          ctx.namespaceByFlatName.set(flatNamespaceName(t.name, sub.name), {
            namespace: t.name,
            name: sub.name,
            parameters: sub.parameters,
          });
        }
      }
    } else if (t.type === 'custom' && t.name) {
      ctx.customToolNames.add(t.name);
    }
  }
}

function flattenNamespaceTools(ns: ResponsesNamespaceTool): Array<ResponsesFunctionTool | ResponsesCustomTool> {
  return (ns.tools ?? [])
    .filter(sub => (sub?.type === 'function' || sub?.type === 'custom') && !!sub.name)
    .map(sub => sub.type === 'custom' ? sub : { ...sub, name: flatNamespaceName(ns.name, sub.name) });
}

/**
 * Newer Codex app-server builds send turn-local tool definitions as an input item
 * (`{type:"additional_tools", tools:[...]}`) instead of the top-level `tools` array.
 * The Vercel AI SDK / Responses translation only reads `tools`, so lift them there
 * before the rest of translation runs, or the model never sees them.
 */
export function liftAdditionalToolsInput(
  input: ResponsesInputItem[],
  tools: ResponsesTool[],
): { input: ResponsesInputItem[]; tools: ResponsesTool[] } {
  let lifted: ResponsesTool[] = [];
  const keptInput: ResponsesInputItem[] = [];
  let changed = false;
  for (const item of input) {
    if (item && item.type === 'additional_tools') {
      changed = true;
      if (Array.isArray(item.tools)) lifted = lifted.concat(item.tools);
      if (item.content !== undefined) {
        keptInput.push({ role: item.role ?? 'developer', content: item.content } as ResponsesMessageItem);
      }
      continue;
    }
    keptInput.push(item);
  }
  if (!changed) return { input, tools };
  return { input: keptInput, tools: lifted.length ? [...tools, ...lifted] : tools };
}

type WriteFn = (chunk: string) => void;

function messageText(content: ResponsesMessageItem['content'] | undefined): string {
  if (typeof content === 'string') return content;
  return (content ?? [])
    .map(p => (p.type === 'output_text' || p.type === 'input_text' || p.type === 'text' ? p.text ?? '' : ''))
    .join('');
}

function messageContent(content: ResponsesMessageItem['content'] | undefined): UserContent {
  if (typeof content === 'string') return content;
  const parts: Array<{ type: 'text'; text: string } | { type: 'image'; image: string }> = (content ?? []).flatMap((part): Array<{ type: 'text'; text: string } | { type: 'image'; image: string }> => {
    if (part.type === 'output_text' || part.type === 'input_text' || part.type === 'text') {
      return typeof part.text === 'string' ? [{ type: 'text' as const, text: part.text }] : [];
    }
    if (part.type === 'input_image' && typeof part.image_url === 'string' && part.image_url.trim()) {
      return [{ type: 'image' as const, image: part.image_url }];
    }
    return [];
  });
  return parts.length > 0 ? parts : [{ type: 'text', text: '' }];
}

/**
 * Split images out of a tool output. The SDK stringifies tool-result content for
 * OpenAI-compatible providers, so an image left in the tool result would ship as
 * megabytes of base64 text (a 3.8 MB screenshot is ~1M tokens and blows the
 * context window). Images are re-attached as a follow-up user message instead,
 * where the SDK converts them to real image parts.
 */
function splitToolOutputImages(output: unknown): { content: string; images: string[] } {
  if (!Array.isArray(output)) return { content: serializeToolResultContent(output), images: [] };
  const images: string[] = [];
  const rest: unknown[] = [];
  for (const part of output) {
    const record = part && typeof part === 'object' ? part as Record<string, unknown> : undefined;
    const imageUrl = record?.['type'] === 'input_image' ? record['image_url'] : undefined;
    if (typeof imageUrl === 'string' && imageUrl.trim()) images.push(imageUrl);
    else rest.push(part);
  }
  if (images.length === 0) return { content: serializeToolResultContent(output), images };
  return {
    content: rest.length > 0 ? serializeToolResultContent(rest) : '[image attached in the following message]',
    images,
  };
}

/** Push a tool result, re-attaching inline images as a follow-up user message. */
/** Pushes the tool result and returns the follow-up user message carrying its images, if any.
 *  The caller places that message, because it must not land between results of one batch. */
function pushToolResult(
  messages: ModelMessage[],
  rawId: string,
  toolName: string,
  output: unknown,
): ModelMessage | undefined {
  const { content, images } = splitToolOutputImages(output);
  messages.push({
    role: 'tool',
    content: [{
      type: 'tool-result',
      toolCallId: rawId,
      toolName,
      output: { type: 'text', value: content },
    }],
  } as ModelMessage);
  if (images.length > 0) {
    return {
      role: 'user',
      content: [
        { type: 'text', text: `Image${images.length > 1 ? 's' : ''} returned by ${toolName} (${rawId}):` },
        ...images.map(image => ({ type: 'image' as const, image })),
      ],
    } as ModelMessage;
  }
  return undefined;
}

function extractDeveloperAndInstructions(
  items: ResponsesInputItem[],
  instructions?: string,
): { system?: string; remaining: ResponsesInputItem[] } {
  const developerParts: string[] = [];
  const remaining: ResponsesInputItem[] = [];
  for (const item of items) {
    if ('role' in item && item.role === 'developer') {
      const text = messageText(item.content);
      if (text.trim()) developerParts.push(text.trim());
    } else {
      remaining.push(item);
    }
  }
  const parts = [...developerParts];
  if (instructions?.trim()) parts.push(instructions.trim());
  const system = parts.length ? parts.join('\n') : undefined;
  return { system, remaining };
}

function annotateToolNamesFromCalls(items: ResponsesInputItem[]): Map<string, string> {
  const nameByCallId = new Map<string, string>();
  for (const item of items) {
    if (item.type === 'function_call') {
      const { rawId } = splitToolUseId(item.call_id);
      nameByCallId.set(rawId, item.namespace ? flatNamespaceName(item.namespace, item.name) : item.name);
    } else if (item.type === 'tool_search_call') {
      const { rawId } = splitToolUseId(item.call_id);
      nameByCallId.set(rawId, TOOL_SEARCH_NAME);
    } else if (item.type === 'custom_tool_call') {
      const { rawId } = splitToolUseId(item.call_id);
      nameByCallId.set(rawId, item.name);
    }
  }
  return nameByCallId;
}

/** Unwrap a custom/freeform tool's model-supplied input into the raw string Codex expects
 *  (e.g. apply_patch's `*** Begin Patch` body). Mirrors the shapes a model may emit: the
 *  raw patch text itself, a JSON string, a `{command:["apply_patch", patch]}` tuple, or
 *  (fallback) the first string value found in an arbitrarily-named single-field object. */
function customToolInputFromArgs(name: string, args: unknown): string {
  if (typeof args === 'string') {
    const trimmed = args.trim();
    if (name === 'apply_patch' && trimmed.startsWith('*** Begin Patch')) return args;
    try {
      return customToolInputFromArgs(name, JSON.parse(trimmed));
    } catch {
      return args;
    }
  }
  if (args && typeof args === 'object') {
    const obj = args as Record<string, unknown>;
    if (Array.isArray(obj.command) && obj.command[0] === 'apply_patch' && typeof obj.command[1] === 'string') {
      return obj.command[1];
    }
    if (typeof obj.input === 'string') return obj.input;
    for (const v of Object.values(obj)) {
      if (typeof v === 'string') return v;
    }
  }
  return serializeToolResultContent(args);
}

function mergeConsecutiveMessages(messages: ModelMessage[]): ModelMessage[] {
  if (messages.length <= 1) return messages;
  const out: ModelMessage[] = [];
  for (const msg of messages) {
    const prev = out[out.length - 1];
    if (prev && prev.role === msg.role) {
      const prevContent = Array.isArray(prev.content) ? prev.content : [{ type: 'text', text: String(prev.content ?? '') }];
      const msgContent = Array.isArray(msg.content) ? msg.content : [{ type: 'text', text: String(msg.content ?? '') }];
      prev.content = [...prevContent, ...msgContent] as typeof prev.content;
    } else {
      out.push(msg);
    }
  }
  return out;
}

function ensureUserFirst(messages: ModelMessage[]): ModelMessage[] {
  if (messages.length === 0) return [{ role: 'user', content: [{ type: 'text', text: '(empty input)' }] } as ModelMessage];
  if (messages[0]!.role === 'assistant') {
    return [{ role: 'user', content: [{ type: 'text', text: '(conversation continued)' }] } as ModelMessage, ...messages];
  }
  return messages;
}

function reasoningSummaryText(item: ResponsesReasoningItem): string {
  return (item.summary ?? [])
    .map(part => (part.type === 'summary_text' ? part.text ?? '' : ''))
    .join('');
}

function makeReasoningOutputItem(id: string, text: string): ResponsesReasoningItem {
  return {
    id,
    type: 'reasoning',
    summary: text.trim() ? [{ type: 'summary_text', text }] : [],
  };
}

export function translateResponsesInput(
  input: string | ResponsesInputItem[],
  instructions: string | undefined,
  npm: string,
  toolContext: CodexToolContext = createCodexToolContext(),
  itemSignatures?: ReadonlyMap<object, string>,
): { instructions?: string; messages: ModelMessage[]; deferredTools: ResponsesTool[] } {
  if (typeof input === 'string') {
    return {
      instructions: instructions?.trim() || undefined,
      messages: [{ role: 'user', content: [{ type: 'text', text: input }] } as ModelMessage],
      deferredTools: [],
    };
  }

  const { system, remaining } = extractDeveloperAndInstructions(input, instructions);
  const callIdentity = (item: { call_id: string }) => {
    const id = splitToolUseId(item.call_id, itemSignatures ? null : undefined);
    if (itemSignatures) id.thoughtSignature = itemSignatures.get(item);
    return id;
  };
  // IDs may repeat on later turns. Prefer the most recent preceding call,
  // keeping the old whole-history lookup only for out-of-order results.
  const toolNames = new Map<string, string>();
  let fallbackNames: Map<string, string> | undefined;
  const resultName = (id: string) => toolNames.get(id)
    ?? (fallbackNames ??= annotateToolNamesFromCalls(remaining)).get(id) ?? 'unknown';
  const messages: ModelMessage[] = [];
  const deferredTools: ResponsesTool[] = [];
  let pendingReasoning = '';
  // Providers require every tool call to be followed by its result before any user message.
  // Codex can record a user/app message while a call is running (e.g. a realtime-voice
  // handoff note between a call and its output), so hold such messages until the open calls
  // are answered. A call that never gets a result releases them at the end, in order.
  const openCalls = new Set<string>();
  let held: ModelMessage[] = [];
  const pushContext = (msg: ModelMessage): void => {
    if (openCalls.size > 0) held.push(msg);
    else messages.push(msg);
  };
  const releaseHeld = (): void => {
    messages.push(...held);
    held = [];
  };
  const closeCall = (rawId: string, imageMessage?: ModelMessage): void => {
    openCalls.delete(rawId);
    if (imageMessage) pushContext(imageMessage);
    if (openCalls.size === 0) releaseHeld();
  };

  for (const item of remaining) {
    if (item.type === 'reasoning') {
      pendingReasoning += reasoningSummaryText(item as ResponsesReasoningItem);
      continue;
    }
    if (item.type === 'function_call') {
      const { rawId, thoughtSignature } = callIdentity(item);
      const toolName = item.namespace ? flatNamespaceName(item.namespace, item.name) : item.name;
      toolNames.set(rawId, toolName);
      const parts: Record<string, unknown>[] = [];
      if (pendingReasoning.trim()) {
        parts.push({ type: 'reasoning', text: pendingReasoning });
        pendingReasoning = '';
      }
      const toolPart: Record<string, unknown> = {
        type: 'tool-call',
        toolCallId: rawId,
        toolName,
        input: parseToolArguments(item.arguments),
      };
      if (thoughtSignature && npm === '@ai-sdk/google') {
        toolPart.providerOptions = { google: { thoughtSignature } };
      }
      parts.push(toolPart);
      messages.push({ role: 'assistant', content: parts } as ModelMessage);
      openCalls.add(rawId);
    } else if (item.type === 'function_call_output' && !item.call_id) {
      // App-injected output with no call to pair with: a tool-result without a tool-call is
      // rejected by every provider, so surface it as plain context instead.
      const { content } = splitToolOutputImages(item.output);
      const label = item.name ? `${item.namespace ? `${item.namespace}.` : ''}${item.name}` : 'app context';
      if (content.trim()) {
        pushContext({ role: 'user', content: [{ type: 'text', text: `[${label}]\n${content}` }] } as ModelMessage);
      }
    } else if (item.type === 'function_call_output') {
      const { rawId } = splitToolUseId(item.call_id!);
      const toolName = resultName(rawId);
      closeCall(rawId, pushToolResult(messages, rawId, toolName, item.output));
    } else if (item.type === 'tool_search_call') {
      const { rawId, thoughtSignature } = callIdentity(item);
      toolNames.set(rawId, TOOL_SEARCH_NAME);
      const parts: Record<string, unknown>[] = [];
      if (pendingReasoning.trim()) {
        parts.push({ type: 'reasoning', text: pendingReasoning });
        pendingReasoning = '';
      }
      parts.push({
        type: 'tool-call',
        toolCallId: rawId,
        toolName: TOOL_SEARCH_NAME,
        input: parseToolArguments(item.arguments),
        ...(thoughtSignature && npm === '@ai-sdk/google' ? { providerOptions: { google: { thoughtSignature } } } : {}),
      });
      messages.push({ role: 'assistant', content: parts } as ModelMessage);
      openCalls.add(rawId);
    } else if (item.type === 'tool_search_output') {
      const { rawId } = splitToolUseId(item.call_id);
      const surfacedTools = item.tools ?? [];
      ingestToolDefs(surfacedTools, toolContext);
      for (const t of surfacedTools) {
        if (t.type === 'namespace') deferredTools.push(...flattenNamespaceTools(t));
        else if (t.type === 'function' || t.type === 'custom') deferredTools.push(t);
      }
      messages.push({
        role: 'tool',
        content: [{
          type: 'tool-result',
          toolCallId: rawId,
          toolName: TOOL_SEARCH_NAME,
          output: { type: 'text', value: serializeToolResultContent(surfacedTools) },
        }],
      } as ModelMessage);
      closeCall(rawId);
    } else if (item.type === 'custom_tool_call') {
      const { rawId, thoughtSignature } = callIdentity(item);
      toolNames.set(rawId, item.name);
      const parts: Record<string, unknown>[] = [];
      if (pendingReasoning.trim()) {
        parts.push({ type: 'reasoning', text: pendingReasoning });
        pendingReasoning = '';
      }
      parts.push({
        type: 'tool-call',
        toolCallId: rawId,
        toolName: item.name,
        input: { input: typeof item.input === 'string' ? item.input : serializeToolResultContent(item.input) },
        ...(thoughtSignature && npm === '@ai-sdk/google' ? { providerOptions: { google: { thoughtSignature } } } : {}),
      });
      messages.push({ role: 'assistant', content: parts } as ModelMessage);
      openCalls.add(rawId);
    } else if (item.type === 'custom_tool_call_output') {
      const { rawId } = splitToolUseId(item.call_id);
      closeCall(rawId, pushToolResult(messages, rawId, resultName(rawId), item.output));
    } else if (item.type === 'agent_message') {
      const text = messageText(item.content);
      if (text.trim()) {
        pushContext({ role: 'user', content: [{ type: 'text', text }] } as ModelMessage);
      }
    } else if (item.type === 'compaction' || item.type === 'context_compaction') {
      // A prior remote-compaction-v2 summary we emitted (buildCompactionResponseBody),
      // now replayed as history. Decode it back into a readable message so the model
      // still has the compacted context. Undecodable content (e.g. a real-backend item)
      // degrades to an empty summary rather than throwing.
      const summary = decodeCompactionContent(item.encrypted_content) ?? '';
      if (summary.trim()) {
        pushContext({ role: 'user', content: [{ type: 'text', text: `[Summary of earlier conversation]\n${summary}` }] } as ModelMessage);
      }
    } else if ('role' in item) {
      const role = item.role === 'assistant' ? 'assistant' : 'user';
      const content = messageContent(item.content);
      if (role === 'user') pushContext({ role, content } as ModelMessage);
      else messages.push({ role, content } as ModelMessage);
    }
  }
  releaseHeld();

  return {
    instructions: system,
    messages: ensureUserFirst(mergeConsecutiveMessages(messages)),
    deferredTools,
  };
}

const TOOL_SEARCH_DESCRIPTION = 'Search the available deferred Codex tools, plugin tools, MCP namespaces, and connectors by query. Use this when a needed tool is not already present in the current tool list. Returns matching tool definitions for a follow-up call.';
const TOOL_SEARCH_PARAMETERS: Record<string, unknown> = {
  type: 'object',
  properties: {
    query: { type: 'string', description: 'Search query describing the tool or capability needed.' },
    limit: { type: 'number', description: 'Maximum number of matching tools to return. Defaults to 8.' },
  },
  required: ['query'],
  additionalProperties: false,
};

/** apply_patch and other Codex `custom` tools take one opaque string input, not a JSON schema. */
const CUSTOM_TOOL_INPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: { input: { type: 'string', description: 'Freeform input for this custom tool (e.g. a patch body).' } },
  required: ['input'],
  additionalProperties: false,
};

export function translateResponsesTools(
  tools?: ResponsesTool[],
  options: TranslateToolOptions = {},
): CodexSdkCallParams['tools'] {
  if (!tools?.length) return undefined;
  const out: Record<string, ReturnType<typeof tool>> = {};
  let toolCount = 0;
  const addTool = (name: string, description: string | undefined, parameters: Record<string, unknown> | undefined): void => {
    if (options.maxTools !== undefined && toolCount >= options.maxTools) return;
    out[name] = tool({
      description: description ?? '',
      inputSchema: jsonSchema(normalizeToolSchemaForNpm(parameters ?? { type: 'object', properties: {} }, options.npm)),
    });
    toolCount++;
  };

  for (const t of tools) {
    if (!t || typeof t !== 'object') continue;
    if (t.type === 'namespace') {
      // Flatten "mcp__<server>" + nested "query_docs" -> "mcp__<server>__query_docs" so the
      // model can call it as a plain function. The response side (resolveOutputKind) splits
      // it back into {namespace, name} before handing the call to Codex — Codex's own MCP
      // dispatcher only recognizes the namespaced shape, not the flat joined name.
      for (const nested of t.tools ?? []) {
        if (!nested.name) continue;
        if (nested.type === 'custom') {
          addTool(nested.name, nested.description, CUSTOM_TOOL_INPUT_SCHEMA);
        } else if (nested.type === 'function') {
          addTool(flatNamespaceName(t.name, nested.name), nested.description, nested.parameters);
        }
      }
      continue;
    }
    if (t.type === 'custom') {
      if (!t.name) continue;
      addTool(t.name, t.description, CUSTOM_TOOL_INPUT_SCHEMA);
      continue;
    }
    if (t.type === 'tool_search') {
      addTool(TOOL_SEARCH_NAME, TOOL_SEARCH_DESCRIPTION, TOOL_SEARCH_PARAMETERS);
      continue;
    }
    if (t.type !== 'function' || !t.name) continue;
    addTool(t.name, t.description, t.parameters);
  }
  return Object.keys(out).length ? out : undefined;
}

/**
 * OpenRouter reserves credit for the full `max_tokens` up front and rejects the
 * request with HTTP 402 when the balance can't cover the reservation — even when
 * the actual reply would cost a fraction of it. Codex asks for a blind 65536
 * regardless of the model's real output limit, so accounts with usable credit
 * still 402 on "whats ur name?". Nothing in the registry records a per-model
 * output cap to clamp against, so send none and let OpenRouter apply the model
 * default.
 */
function omitsMaxOutputTokens(metadata?: ReasoningMetadata): boolean {
  return (metadata?.providerId !== undefined && isProviderKind(metadata.providerId, 'openrouter'))
    || (metadata?.apiBaseUrl?.includes('openrouter.ai') ?? false);
}

export function translateResponsesRequest(
  body: ResponsesRequest,
  npm: string,
  metadata?: ReasoningMetadata,
  options: TranslateToolOptions = {},
): CodexSdkCallParams {
  const toolContext = createCodexToolContext();
  let effectiveTools = body.tools ?? [];
  let effectiveInput = body.input;
  if (Array.isArray(effectiveInput)) {
    const lifted = liftAdditionalToolsInput(effectiveInput, effectiveTools);
    effectiveInput = lifted.input;
    effectiveTools = lifted.tools;
  }
  // Learn namespace/custom tool identities from the upfront tool defs before translating
  // input, so replayed history items (function_call{namespace,...}, custom_tool_call) and
  // the eventual response split resolve consistently against the same context.
  ingestToolDefs(effectiveTools, toolContext);

  const { instructions: system, messages, deferredTools } = translateResponsesInput(
    effectiveInput, body.instructions, npm, toolContext, options.itemSignatures,
  );
  const effort = body.reasoning?.effort;
  const providerOptions = deepMergeProviderOptions(
    thinkingProviderOptions(npm),
    effortProviderOptions(npm, effort, metadata?.upstreamModelId ?? body.model, metadata),
  );
  const tools = translateResponsesTools([...effectiveTools, ...deferredTools], { ...options, npm });
  const choice = translateResponsesToolChoice(body.tool_choice);
  if (choice === 'none') toolContext.toolsDisabled = true;
  toolContext.allowsDsml = name => !!tools && Object.hasOwn(tools, name)
    && choice !== 'none' && (typeof choice !== 'object' || choice.toolName === name);
  // The Cloud Code backend uses an Anthropic SDK hop. Its unknown-model default
  // is only 4096 tokens (including Gemini's hidden thoughts), so Codex turns that
  // omit a cap regularly end before the worker can produce code or a tool call.
  const bridgedGemini = npm === '@ai-sdk/anthropic' && metadata?.providerId !== undefined && isProviderKind(metadata.providerId, 'antigravity')
    && /(?:^|__)gemini-/.test(metadata.upstreamModelId ?? body.model);
  return {
    instructions: system,
    messages,
    tools,
    ...(options.forwardToolChoice ? { toolChoice: choice } : {}),
    toolContext,
    maxOutputTokens: omitsMaxOutputTokens(metadata) ? undefined : body.max_output_tokens ?? (bridgedGemini ? 65536 : undefined),
    temperature: body.temperature,
    providerOptions,
    headers: options.requestHeaders,
  };
}

function translateResponsesToolChoice(
  choice: ResponsesRequest['tool_choice'],
): CodexSdkCallParams['toolChoice'] {
  if (choice === 'auto' || choice === 'none' || choice === 'required') return choice;
  if (!choice || typeof choice !== 'object') return undefined;
  if (choice.type === 'function' || choice.type === 'custom') {
    return typeof choice.name === 'string' && choice.name ? { type: 'tool', toolName: choice.name } : undefined;
  }
  if (choice.type === 'tool_search') return { type: 'tool', toolName: TOOL_SEARCH_NAME };
  return undefined;
}

export function newResponseId(): string {
  return `resp_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function newItemId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function emptyMessage(hadTool: boolean) {
  // Preserve the legacy summary fallback for genuinely empty turns. A
  // provider-run tool with no client-facing answer is not a compaction error.
  const text = hadTool ? '' : '(conversation context was too large to summarize)';
  return { id: newItemId('msg'), type: 'message', role: 'assistant', status: 'completed', content: [{ type: 'output_text', text }] };
}

function functionCallItemId(upstreamId: string): string {
  return upstreamId.startsWith('fc_') ? upstreamId : newItemId('fc');
}

interface ResponsesUsage {
  input_tokens: number;
  output_tokens: number;
  total_tokens: number;
  /** OpenAI Responses shape; lets Codex and traces show prompt-cache hits. */
  input_tokens_details?: { cached_tokens: number };
}

/** Token usage for relay logs and context calibration (#92). `inputTokens` includes cached tokens. */
export interface RelayUsage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

type SdkUsageLike = {
  inputTokens?: number;
  outputTokens?: number;
  inputTokenDetails?: { cacheReadTokens?: number; cacheWriteTokens?: number };
} | undefined;

function relayUsageFrom(u: SdkUsageLike): RelayUsage {
  return {
    inputTokens: u?.inputTokens ?? 0,
    outputTokens: u?.outputTokens ?? 0,
    cacheReadTokens: u?.inputTokenDetails?.cacheReadTokens ?? 0,
    cacheWriteTokens: u?.inputTokenDetails?.cacheWriteTokens ?? 0,
  };
}

/** Log suffix shared by the HTTP and WS relay paths. */
export function formatRelayUsage(u: RelayUsage | undefined): string {
  return u ? ` usage=in:${u.inputTokens} out:${u.outputTokens} cacheRead:${u.cacheReadTokens} cacheWrite:${u.cacheWriteTokens}` : '';
}

function usageFromPart(part: FullStreamPart): ResponsesUsage {
  const input = part.totalUsage?.inputTokens ?? 0;
  const output = part.totalUsage?.outputTokens ?? 0;
  const cached = part.totalUsage?.inputTokenDetails?.cacheReadTokens ?? 0;
  return {
    input_tokens: input,
    output_tokens: output,
    total_tokens: input + output,
    ...(cached > 0 ? { input_tokens_details: { cached_tokens: cached } } : {}),
  };
}

interface StreamingToolState {
  itemId: string;
  callId: string;
  signature?: string;
  name: string;
  outputIndex?: number;
  args: string;
  ended?: boolean;
  complete?: boolean;
  /** Resolved once at tool start so the item id prefix and final item type stay in lockstep. */
  kind: ToolOutputKind;
}

/** Codex reports unreadable arguments back to the model. Freeform tools have no JSON to
 * reject, so they get an empty input and never a fragment that could run. */
function codexToolArguments(kind: ToolOutputKind, input: unknown): string {
  if (isToolInput(input)) return JSON.stringify(input);
  if (kind.kind === 'custom' || kind.kind === 'tool_search') return '{}';
  return typeof input === 'string' ? input : JSON.stringify(input);
}

function hasCompleteInput(tool: StreamingToolState): boolean {
  if (tool.complete) return true;
  // Some providers emit only argument deltas, without a consolidated tool-call.
  try { return isToolInput(JSON.parse(tool.args)); } catch { return false; }
}

const CODEX_SUBAGENT_TOOL_NAMES = new Set(['spawn_agent', 'multi_agent_v1__spawn_agent']);

function isCodexSubagentToolName(toolName: string): boolean {
  return CODEX_SUBAGENT_TOOL_NAMES.has(toolName) || toolName.endsWith('__spawn_agent');
}

function normalizeCodexSubagentArguments(toolName: string, argsStr: string): string {
  if (!isCodexSubagentToolName(toolName)) return argsStr;

  const args = parseToolArguments(argsStr);
  for (const key of ['model', 'reasoning_effort', 'service_tier']) {
    if (args[key] === '') delete args[key];
  }

  const items = args.items;
  const message = args.message;
  if (Array.isArray(items) && items.length > 0) {
    delete args.message;
  } else if (typeof message === 'string' && message.trim()) {
    delete args.items;
  } else if (Array.isArray(items) && items.length === 0) {
    delete args.items;
  }

  return JSON.stringify(args);
}

type ToolOutputKind =
  | { kind: 'namespace'; namespace: string; name: string }
  | { kind: 'tool_search' }
  | { kind: 'custom' }
  | { kind: 'plain' };

/** Decide how a model tool-call should be shaped for Codex, based on the request's tool context. */
function resolveOutputKind(flatName: string, ctx?: CodexToolContext): ToolOutputKind {
  if (!ctx) return { kind: 'plain' };
  if (flatName === TOOL_SEARCH_NAME) return { kind: 'tool_search' };
  if (ctx.customToolNames.has(flatName)) return { kind: 'custom' };
  const ns = ctx.namespaceByFlatName.get(flatName);
  if (ns) return { kind: 'namespace', namespace: ns.namespace, name: ns.name };
  return { kind: 'plain' };
}

/**
 * Codex-native item id prefixes: `fc_` function calls, `tsc_` tool searches,
 * `ctc_` custom tool calls. The native backend validates these on replayed
 * history, so a relay turn stored under the wrong prefix (all three used to be
 * `fc_`) makes the whole thread fail with `invalid_id_prefix` the moment the
 * user switches to a native model in the same conversation.
 */
function toolItemId(kind: ToolOutputKind, upstreamId: string): string {
  switch (kind.kind) {
    case 'tool_search':
      return upstreamId.startsWith('tsc_') ? upstreamId : newItemId('tsc');
    case 'custom':
      return upstreamId.startsWith('ctc_') ? upstreamId : newItemId('ctc');
    default:
      return functionCallItemId(upstreamId);
  }
}

/**
 * Build the same Codex-facing tool item for both opening and completion events.
 * This is the fix for relay-ai/relay-ai#21: Codex's own MCP dispatcher only recognizes
 * the {namespace, name} shape, not the flat joined name we ask the model to call —
 * a plain `function_call{name:"mcp__server__tool"}` reply gets rejected with
 * "unsupported call: mcp__server__tool" (confirmed against a live Codex session).
 */
function buildToolItem(
  kind: ToolOutputKind,
  flatName: string,
  callId: string,
  itemId: string,
  completedArgs?: string,
): Record<string, unknown> {
  const status = completedArgs === undefined ? 'in_progress' : 'completed';
  const argsStr = completedArgs === undefined ? '' : normalizeCodexSubagentArguments(flatName, completedArgs);
  switch (kind.kind) {
    case 'namespace':
      return { type: 'function_call', id: itemId, call_id: callId, namespace: kind.namespace, name: kind.name, arguments: argsStr, status };
    case 'tool_search': {
      const args = parseToolArguments(argsStr);
      if (typeof args.limit === 'string' && /^-?\d+$/.test(args.limit)) args.limit = Number(args.limit);
      return { type: 'tool_search_call', id: itemId, call_id: callId, execution: 'client', arguments: args, status };
    }
    case 'custom':
      return { type: 'custom_tool_call', id: itemId, call_id: callId, name: flatName, input: completedArgs === undefined ? '' : customToolInputFromArgs(flatName, parseToolArguments(argsStr)), status };
    default:
      return { type: 'function_call', id: itemId, call_id: callId, name: flatName, arguments: argsStr, status };
  }
}

export interface ResponsesStreamSummary {
  reasoningChars: number;
  reasoningPreview: string;
  textChars: number;
  toolCallCount: number;
  toolNames: string[];
  /** Set when writeResponsesStream force-stopped the generation early — see REPEAT_TAIL_CHARS. */
  loopDetected?: 'reasoning' | 'text';
  /** Set when leaked DeepSeek DSML tool-call markup was recovered into real function calls. */
  dsmlToolCallsRecovered?: number;
  /** Set when the stream was aborted (idle timeout — upstream stopped sending data). */
  aborted?: boolean;
  /** Set when the stream ended with an upstream error part (e.g. HTTP 4xx/5xx). */
  errorMessage?: string;
  /** Upstream HTTP status from that error part, when the SDK error carries one. */
  errorStatus?: number;
  /** Set when the error was a provider "prompt too long" refusal (#95). */
  contextOverflow?: { actualTokens?: number; maxTokens?: number };
  finishReason?: string;
  incompleteReason?: 'max_output_tokens' | 'content_filter';
  /** Provider usage from the finish part, when the provider reported one. */
  usage?: RelayUsage;
}

function incompleteReasonForFinish(finishReason?: string): ResponsesStreamSummary['incompleteReason'] {
  if (finishReason === 'length') return 'max_output_tokens';
  if (finishReason === 'content-filter') return 'content_filter';
  return undefined;
}

export interface ResponsesStreamProgress {
  reasoningChars: number;
  reasoningTail: string;
  textChars: number;
  toolCallCount: number;
  elapsedMs: number;
  /** Stream part types received since the previous progress report, e.g. `raw:41,text-delta:2`.
   *  Distinguishes a silent stream from one that keeps delivering contentless parts. */
  recentPartTypes?: string;
}

/** Minimum time between onProgress calls, so a genuinely runaway/looping generation is
 *  still visible in the trace log before (or instead of) a final onDone summary. */
const PROGRESS_INTERVAL_MS = 3_000;

/**
 * Observed live: xAI grok-4.5 given a large, tools-stripped compaction request can finish
 * reasoning normally, then free-run regenerating an identical block of text forever instead
 * of reaching `finish` (same trailing 200 chars unchanged across dozens of progress checks
 * while textChars kept climbing). Checked on the same cadence as onProgress, independent of
 * whether tracing is enabled — this is a safety mechanism, not a debug feature.
 */
const REPEAT_TAIL_CHARS = 200;
/** Consecutive stale-tail checks (each PROGRESS_INTERVAL_MS apart) before concluding the
 *  model is looping rather than coincidentally producing similar output between checks. */
const REPEAT_STREAK_LIMIT = 3;
const LOOP_NOTICE = '\n\n[relay-ai: generation stopped after detecting a repetition loop]';

interface RepeatTracker {
  tail: string;
  len: number;
  streak: number;
}

const INITIAL_REPEAT_TRACKER: RepeatTracker = { tail: '', len: 0, streak: 0 };

/** Stale tail + substantial continued growth = regenerating the same content, not just
 *  naturally ending on similar words. Requiring both avoids false positives on a stream
 *  that briefly stalls with no new output at all. */
function trackRepetition(current: string, prev: RepeatTracker): RepeatTracker {
  const tail = current.length >= REPEAT_TAIL_CHARS ? current.slice(-REPEAT_TAIL_CHARS) : current;
  const grew = current.length - prev.len >= REPEAT_TAIL_CHARS;
  const stale = tail.length === REPEAT_TAIL_CHARS && tail === prev.tail && grew;
  return { tail, len: current.length, streak: stale ? prev.streak + 1 : 0 };
}

export interface WriteResponsesStreamOptions {
  /** The pool owns its own continuation history. Never publish these signatures to other sessions. */
  outputSignatures?: Map<string, string>;
  /** Client cancellation is not a provider timeout. */
  clientSignal?: AbortSignal;
  /** Called when the stream is force-stopped (repetition loop) BEFORE breaking out of
   *  fullStream. Breaking alone does not cancel the SDK's upstream request — the SDK
   *  keeps consuming internally to settle its own promises — so the caller must abort. */
  onForceStop?: (reason: string) => void;
  /** From translateResponsesRequest — resolves namespace/custom/tool_search tool calls back to Codex's shapes. */
  toolContext?: CodexToolContext;
  /** Compaction can remove tools after translation. */
  disableDsml?: boolean;
  /** Names the real route in terminal error lines; defaults to the requested model id. */
  logLabel?: string;
  /** Caller-owned response id, so a retried attempt keeps the id Codex already saw. */
  responseId?: string;
  /** The caller already emitted response.created (see writeResponsesCreated). */
  skipCreated?: boolean;
}

/** Emits response.created up front so Codex sees a first frame before any slow pre-work. */
export function writeResponsesCreated(modelId: string, responseId: string, write: WriteFn): void {
  write(sseChunk('response.created', {
    type: 'response.created',
    response: { id: responseId, object: 'response', model: modelId, created_at: Math.floor(Date.now() / 1000), status: 'in_progress', output: [] },
  }));
}

export async function writeResponsesStream(
  fullStream: AsyncIterable<FullStreamPart>,
  modelId: string,
  write: WriteFn,
  onDone?: (summary: ResponsesStreamSummary) => void,
  onProgress?: (progress: ResponsesStreamProgress) => void,
  options?: WriteResponsesStreamOptions,
): Promise<void> {
  const emit = (type: string, data: unknown) => write(sseChunk(type, data));
  const responseId = options?.responseId ?? newResponseId();
  const createdAt = Math.floor(Date.now() / 1000);
  let usage: ResponsesUsage = { input_tokens: 0, output_tokens: 0, total_tokens: 0 };
  let relayUsage: RelayUsage | undefined;

  if (!options?.skipCreated) emit('response.created', {
    type: 'response.created',
    response: {
      id: responseId,
      object: 'response',
      model: modelId,
      created_at: createdAt,
      status: 'in_progress',
      output: [],
    },
  });

  let outputIndex = 0;
  let textItemId: string | null = null;
  let textOutputIndex = 0;
  let textFull = '';
  let finished = false;
  const toolStates: StreamingToolState[] = [];
  const toolStatesById = new Map<string, StreamingToolState>();
  const hosted = new Set<string>();
  let currentToolState: StreamingToolState | null = null;
  const streamStartedAt = Date.now();
  let lastProgressAt = streamStartedAt;
  const recentPartCounts = new Map<string, number>();
  // reasoningText accumulates every reasoning block (stats, loop detection);
  // the open block streams its own summary text live (#93).
  let reasoningItemId: string | null = null;
  let reasoningText = '';
  let reasoningBlockText = '';
  let reasoningOutputIndex = 0;
  const outputItems: unknown[] = [];
  let invalidTool = false;
  let reasoningRepeat = INITIAL_REPEAT_TRACKER;
  let textRepeat = INITIAL_REPEAT_TRACKER;
  let loopDetected: 'reasoning' | 'text' | undefined;
  let finishReason: string | undefined;

  const openReasoningBlock = () => {
    reasoningItemId = newItemId('rs');
    reasoningOutputIndex = outputIndex++;
    reasoningBlockText = '';
    emit('response.output_item.added', {
      type: 'response.output_item.added',
      output_index: reasoningOutputIndex,
      item: { id: reasoningItemId, type: 'reasoning', summary: [] },
    });
    emit('response.reasoning_summary_part.added', {
      type: 'response.reasoning_summary_part.added',
      item_id: reasoningItemId,
      output_index: reasoningOutputIndex,
      summary_index: 0,
      part: { type: 'summary_text', text: '' },
    });
  };

  const closeReasoningBlock = () => {
    if (!reasoningItemId) return;
    const id = reasoningItemId;
    emit('response.reasoning_summary_text.done', {
      type: 'response.reasoning_summary_text.done',
      item_id: id,
      output_index: reasoningOutputIndex,
      summary_index: 0,
      text: reasoningBlockText,
    });
    emit('response.reasoning_summary_part.done', {
      type: 'response.reasoning_summary_part.done',
      item_id: id,
      output_index: reasoningOutputIndex,
      summary_index: 0,
      part: { type: 'summary_text', text: reasoningBlockText },
    });
    const item = makeReasoningOutputItem(id, reasoningBlockText);
    emit('response.output_item.done', {
      type: 'response.output_item.done',
      output_index: reasoningOutputIndex,
      item,
    });
    outputItems[reasoningOutputIndex] = item;
    reasoningItemId = null;
    reasoningBlockText = '';
  };

  const ensureTextItem = (): string => {
    if (!textItemId) {
      textItemId = newItemId('msg');
      textOutputIndex = outputIndex;
      outputIndex++;
      emit('response.output_item.added', {
        type: 'response.output_item.added',
        output_index: textOutputIndex,
        item: { id: textItemId, type: 'message', role: 'assistant', status: 'in_progress', content: [] },
      });
      emit('response.content_part.added', {
        type: 'response.content_part.added',
        item_id: textItemId,
        output_index: textOutputIndex,
        content_index: 0,
        part: { type: 'output_text', text: '' },
      });
    }
    return textItemId;
  };

  // A leaked tool block has no message item. Defer only a possible marker
  // and its suffix, so no provisional text index displaces a real tool call.
  let prefix = '';
  let markupAt = -1;
  const emitText = (delta: string) => {
    ensureTextItem();
    emit('response.output_text.delta', {
      type: 'response.output_text.delta', item_id: textItemId,
      output_index: textOutputIndex, content_index: 0, delta,
    });
  };
  const appendText = (delta: string) => {
    textFull += delta;
    if (options?.disableDsml || options?.toolContext?.toolsDisabled) return emitText(delta);
    if (markupAt !== -1) return;
    // A delimiter may arrive alone, before the marker. Keep only trailing
    // whitespace pending and restore it verbatim for ordinary prose.
    if (!delta.trim()) { prefix += delta; return; }
    const chunk = prefix + delta;
    prefix = '';
    for (let i = chunk.indexOf('<'); i >= 0; i = chunk.indexOf('<', i + 1)) {
      const head = chunk.slice(i, i + 64).replace(/[|｜\s]/g, '').toLowerCase();
      const marker = '<dsmltool_calls>';
      const recognized = head.startsWith(marker);
      if (!recognized && (chunk.length - i >= 64 || !marker.startsWith(head))) continue;
      const prose = chunk.slice(0, i).trimEnd();
      if (prose) emitText(prose);
      if (recognized) markupAt = textFull.length - chunk.length + prose.length;
      else prefix = chunk.slice(prose.length);
      return;
    }
    const prose = chunk.trimEnd();
    if (prose) emitText(prose);
    prefix = chunk.slice(prose.length);
  };

  const rememberToolState = (state: StreamingToolState): StreamingToolState => {
    toolStates.push(state);
    toolStatesById.set(state.itemId, state);
    toolStatesById.set(state.callId, state);
    currentToolState = state;
    return state;
  };

  const createToolState = (
    rawId: string,
    name: string | undefined,
    signature: string | undefined,
  ): StreamingToolState => {
    if (!name?.trim()) invalidTool = true;
    const kind = resolveOutputKind(name ?? '', options?.toolContext);
    const itemId = toolItemId(kind, rawId);
    return rememberToolState({
      itemId,
      callId: rawId,
      signature,
      name: name ?? 'unknown',
      args: '',
      kind,
    });
  };

  const findToolState = (part: FullStreamPart): StreamingToolState | null => {
    const key = part.id ?? part.toolCallId;
    if (key) return toolStatesById.get(key) ?? null;
    return currentToolState;
  };

  // Input fragments alone do not establish who executes the call. In
  // particular xAI only flags hosted tools on the final SDK tool-call.
  const publishTool = (state: StreamingToolState): number => {
    if (state.outputIndex !== undefined) return state.outputIndex;
    state.outputIndex = outputIndex++;
    emit('response.output_item.added', {
      type: 'response.output_item.added',
      output_index: state.outputIndex,
      item: buildToolItem(state.kind, state.name, state.callId, state.itemId),
    });
    if (state.kind.kind !== 'custom' && state.kind.kind !== 'tool_search') {
      emit('response.function_call_arguments.delta', {
        type: 'response.function_call_arguments.delta',
        item_id: state.itemId,
        output_index: state.outputIndex,
        delta: state.args,
      });
    }
    return state.outputIndex;
  };

  const fail = (error: unknown) => {
    const msg = formatUpstreamError(error);
    const overflow = parseContextOverflow(msg);
    const is429 = msg.includes('429') ||
      (error && typeof error === 'object' &&
        ((error as { statusCode?: number }).statusCode === 429 ||
         (error as { lastError?: { statusCode?: number } }).lastError?.statusCode === 429));
    process.stderr.write(`[relay-ai] ${localTimestamp()} ${options?.logLabel ?? modelId}: ${msg}\n`);
    onDone?.({
      reasoningChars: reasoningText.length,
      reasoningPreview: reasoningText.slice(0, 200),
      textChars: textFull.length,
      toolCallCount: toolStates.length,
      toolNames: toolStates.map(t => t.name),
      loopDetected,
      errorMessage: msg,
      errorStatus: (error as { statusCode?: number } | undefined)?.statusCode,
      ...(overflow ? { contextOverflow: overflow } : {}),
    });
    emit('response.failed', {
      type: 'response.failed',
      response: {
        id: responseId,
        object: 'response',
        model: modelId,
        created_at: createdAt,
        status: 'failed',
        output: [],
        error: overflowError(msg) ?? { message: msg, type: is429 ? 'rate_limit_error' : 'api_error', ...(is429 ? { code: '429' } : {}) },
      },
    });
  };

  let suppressedTool = false;
  for await (const part of fullStream) {
    recentPartCounts.set(part.type, (recentPartCounts.get(part.type) ?? 0) + 1);
    if (options?.toolContext?.toolsDisabled && part.type.startsWith('tool-')) {
      suppressedTool = true;
      continue;
    }
    switch (part.type) {
      case 'reasoning-start':
        closeReasoningBlock();
        openReasoningBlock();
        break;

      case 'reasoning-delta': {
        if (!reasoningItemId) openReasoningBlock();
        const delta = part.text ?? '';
        reasoningText += delta;
        reasoningBlockText += delta;
        if (delta) {
          emit('response.reasoning_summary_text.delta', {
            type: 'response.reasoning_summary_text.delta',
            item_id: reasoningItemId,
            output_index: reasoningOutputIndex,
            summary_index: 0,
            delta,
          });
        }
        break;
      }

      case 'reasoning-end':
        closeReasoningBlock();
        break;

      case 'text-delta':
        appendText(part.text ?? '');
        break;

      case 'tool-input-start': {
        const sig = grabRoundTripSignature(part);
        const id = part.id ?? part.toolCallId;
        if (isProviderTool(hosted, id ?? '', part)) { currentToolState = null; break; }
        if (!id?.trim()) { invalidTool = true; break; }
        const existing = toolStatesById.get(id);
        if (existing) {
          if (part.toolName && part.toolName !== existing.name) invalidTool = true;
          existing.signature ??= sig;
          currentToolState = existing;
        } else {
          createToolState(id, part.toolName, sig);
        }
        break;
      }

      case 'tool-input-delta': {
        const state = findToolState(part);
        if (state && !state.ended) state.args += part.delta ?? part.text ?? '';
        break;
      }

      case 'tool-input-end': {
        const state = findToolState(part);
        if (state) state.ended = true;
        break;
      }

      case 'tool-call': {
        const sig = grabRoundTripSignature(part);
        const key = part.toolCallId ?? part.id;
        if (isProviderTool(hosted, key ?? '', part)) {
          const pending = key && toolStatesById.get(key);
          if (pending) {
            if (pending.complete) invalidTool = true;
            toolStates.splice(toolStates.indexOf(pending), 1);
            toolStatesById.delete(pending.itemId);
            toolStatesById.delete(pending.callId);
            if (currentToolState === pending) currentToolState = null;
          }
          break;
        }
        if (!key?.trim()) { invalidTool = true; break; }
        const state = toolStatesById.get(key) ?? createToolState(key, part.toolName, sig);
        state.ended = true;
        state.signature ??= sig;
        if (part.input == null || (part.toolName && state.name !== part.toolName)) {
          invalidTool = true;
          break;
        }
        const args = codexToolArguments(state.kind, part.input);
        if (state.complete && args !== state.args) invalidTool = true;
        state.args = args;
        state.complete = true;
        publishTool(state);
        break;
      }

      case 'finish-step':
        if (part.finishReason) finishReason = part.finishReason;
        break;
      case 'finish': {
        const failure = streamFinishError(part.finishReason, part.rawFinishReason);
        if (failure) return fail(new Error(failure));
        finished = true;
        if (part.finishReason) finishReason = part.finishReason;
        if (part.totalUsage) {
          usage = usageFromPart(part);
          relayUsage = relayUsageFrom(part.totalUsage as SdkUsageLike);
        }
        break;
      }

      case 'abort': {
        // The SDK ends the stream cleanly after an abort (no throw), so without
        // this case a timed-out request would finalize as status:"completed" and
        // Codex would treat dead-connection silence as a valid empty answer.
        const msg = `stream aborted: ${part.reason ?? 'no data received from provider'}`;
        if (!options?.clientSignal?.aborted) {
          process.stderr.write(`[relay-ai] ${localTimestamp()} ${options?.logLabel ?? modelId}: ${msg}\n`);
        }
        onDone?.({
          reasoningChars: reasoningText.length,
          reasoningPreview: reasoningText.slice(0, 200),
          textChars: textFull.length,
          toolCallCount: toolStates.length,
          toolNames: toolStates.map(t => t.name),
          loopDetected,
          aborted: true,
        });
        emit('response.failed', {
          type: 'response.failed',
          response: {
            id: responseId,
            object: 'response',
            model: modelId,
            created_at: createdAt,
            status: 'failed',
            output: [],
            error: { message: msg, type: 'api_error' },
          },
        });
        return;
      }

      case 'error': return fail(part.error);

      default:
        break;
    }

    const now = Date.now();
    if (now - lastProgressAt >= PROGRESS_INTERVAL_MS) {
      lastProgressAt = now;
      reasoningRepeat = trackRepetition(reasoningText, reasoningRepeat);
      textRepeat = trackRepetition(textFull, textRepeat);
      if (reasoningRepeat.streak >= REPEAT_STREAK_LIMIT) loopDetected = 'reasoning';
      else if (textRepeat.streak >= REPEAT_STREAK_LIMIT) loopDetected = 'text';

      if (onProgress) {
        onProgress({
          reasoningChars: reasoningText.length,
          reasoningTail: reasoningText.slice(-200),
          textChars: textFull.length,
          toolCallCount: toolStates.length,
          elapsedMs: now - streamStartedAt,
          recentPartTypes: [...recentPartCounts].map(([type, n]) => `${type}:${n}`).join(','),
        });
      }
      recentPartCounts.clear();

      if (loopDetected) {
        options?.onForceStop?.(`repetition loop detected (${loopDetected})`);
        break;
      }
    }
  }

  if (!finished && !loopDetected) return fail(new Error('Upstream stream ended without a finish event'));
  const incompleteReason = incompleteReasonForFinish(finishReason);
  const commitTools = !loopDetected && !incompleteReason;
  let dsml = commitTools && !toolStates.length && !hosted.size && !options?.disableDsml && markupAt !== -1
    ? parseDsmlToolCalls(textFull) : null;
  if (dsml?.calls.some(call => options?.toolContext?.allowsDsml?.(call.name) === false)) dsml = null;
  if (!dsml && markupAt !== -1) emitText(textFull.slice(markupAt));
  else if (prefix) emitText(prefix);

  if (loopDetected) {
    textFull += LOOP_NOTICE;
    emitText(LOOP_NOTICE);
  }

  // Codex can execute the first output_item.done immediately. Validate the
  // whole batch before emitting any completion, even for delta-only providers.
  if (commitTools && (invalidTool || !toolStates.every(hasCompleteInput))) {
    return fail(new Error('Invalid or incomplete tool call'));
  }

  // DSML markup can only be recognized after its closing tag. Retain any
  // prose before it and finalize recovered calls just like structured calls.
  const finalText = dsml ? textFull.slice(0, markupAt) : textFull;
  if (textItemId && (!dsml || finalText)) {
    emit('response.output_text.done', {
      type: 'response.output_text.done',
      item_id: textItemId,
      output_index: textOutputIndex,
      content_index: 0,
      text: finalText,
    });
    emit('response.content_part.done', {
      type: 'response.content_part.done',
      item_id: textItemId,
      output_index: textOutputIndex,
      content_index: 0,
      part: { type: 'output_text', text: finalText },
    });
    const textItem = {
      id: textItemId,
      type: 'message',
      role: 'assistant',
      status: incompleteReason ? 'incomplete' : 'completed',
      content: [{ type: 'output_text', text: finalText }],
    };
    emit('response.output_item.done', {
      type: 'response.output_item.done',
      output_index: textOutputIndex,
      item: textItem,
    });
    outputItems[textOutputIndex] = textItem;
  }

  closeReasoningBlock();

  for (const call of dsml?.calls ?? []) {
    const tool = createToolState(newItemId('fc'), call.name, undefined);
    tool.args = JSON.stringify(call.args);
  }

  // Codex executes output_item.done calls before the terminal response event.
  // Never commit a tool batch from an incomplete generation: partial custom
  // arguments otherwise parse as {} and become executable empty commands.
  for (const tool of commitTools ? toolStates : []) {
    const id = tool.callId;
    if (!options?.outputSignatures) encodeToolUseId(id, tool.signature, false);
    else if (tool.signature) options.outputSignatures.set(id, tool.signature);
    const fcItem = buildToolItem(tool.kind, tool.name, id, tool.itemId, tool.args);
    const index = { item_id: tool.itemId, output_index: publishTool(tool) };
    if (tool.kind.kind === 'custom') {
      emit('response.custom_tool_call_input.delta', {
        type: 'response.custom_tool_call_input.delta', ...index, delta: fcItem.input,
      });
      emit('response.custom_tool_call_input.done', {
        type: 'response.custom_tool_call_input.done', ...index, input: fcItem.input,
      });
    } else if (tool.kind.kind !== 'tool_search') {
      emit('response.function_call_arguments.done', {
        type: 'response.function_call_arguments.done', ...index, arguments: fcItem.arguments,
      });
    }
    emit('response.output_item.done', {
      type: 'response.output_item.done',
      output_index: index.output_index,
      item: fcItem,
    });
    outputItems[index.output_index] = fcItem;
  }

  if (outputItems.length === 0 && !incompleteReason) {
    outputItems.push(emptyMessage(suppressedTool || hosted.size > 0));
  }

  onDone?.({
    reasoningChars: reasoningText.length,
    reasoningPreview: reasoningText.slice(0, 200),
    textChars: textFull.length,
    toolCallCount: toolStates.length,
    toolNames: toolStates.map(t => t.name),
    loopDetected,
    dsmlToolCallsRecovered: dsml?.calls.length,
    finishReason,
    incompleteReason,
    ...(relayUsage ? { usage: relayUsage } : {}),
  });

  const terminalEvent = incompleteReason ? 'response.incomplete' : 'response.completed';
  emit(terminalEvent, {
    type: terminalEvent,
    response: {
      id: responseId,
      object: 'response',
      model: modelId,
      created_at: createdAt,
      status: incompleteReason ? 'incomplete' : 'completed',
      ...(incompleteReason ? { incomplete_details: { reason: incompleteReason } } : {}),
      output: outputItems.filter(Boolean),
      usage,
    },
  });
}

/** Byte liveness catches silent Zen drops; content progress bounds connected stalls. */
const STREAM_IDLE_TIMEOUT_MS = 120_000;
const STREAM_PROGRESS_TIMEOUT_MS = 600_000;

function configuredTimeout(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}

export interface StreamResponsesOptions {
  idleTimeoutMs?: number;
  progressTimeoutMs?: number;
  logLabel?: string;
  responseId?: string;
  skipCreated?: boolean;
}

export async function streamResponsesResponse(
  model: LanguageModel,
  params: CodexSdkCallParams,
  modelId: string,
  write: WriteFn,
  onDone?: (summary: ResponsesStreamSummary) => void,
  onProgress?: (progress: ResponsesStreamProgress) => void,
  options?: StreamResponsesOptions,
): Promise<void> {
  const idleTimeoutMs = options?.idleTimeoutMs ?? configuredTimeout('RELAY_AI_STREAM_IDLE_TIMEOUT_MS', STREAM_IDLE_TIMEOUT_MS);
  const progressTimeoutMs = options?.progressTimeoutMs ?? configuredTimeout('RELAY_AI_STREAM_PROGRESS_TIMEOUT_MS', STREAM_PROGRESS_TIMEOUT_MS);
  const abort = new AbortController();
  const signal = params.abortSignal ? AbortSignal.any([params.abortSignal, abort.signal]) : abort.signal;
  let idleTimer = setTimeout(
    () => abort.abort(new Error(`no data received from provider for ${Math.round(idleTimeoutMs / 1000)}s`)),
    idleTimeoutMs,
  );

  let active = true;
  const resetLiveness = () => {
    if (!active) return;
    clearTimeout(idleTimer);
    idleTimer = setTimeout(() => abort.abort(new Error('no data received from provider for ' + idleTimeoutMs / 1000 + 's')), idleTimeoutMs);
  };
  const resetProgress = () => {
    clearTimeout(progressTimer);
    progressTimer = setTimeout(() => abort.abort(new Error('no content progress from provider for ' + progressTimeoutMs / 1000 + 's')), progressTimeoutMs);
  };
  let progressTimer: ReturnType<typeof setTimeout>;
  resetProgress();
  return streamActivity.run(resetLiveness, async () => {
    try {
      const { toolContext, ...sdkParams } = params;
      const { stream } = openSdkStream({ model, ...sdkParams, maxRetries: 0, abortSignal: signal } as Parameters<typeof openSdkStream>[0]);

      const watchedStream = (async function* () {
        try {
          for await (const part of stream as AsyncIterable<FullStreamPart>) {
            // SDK parts also count as activity for embedded models without a Relay fetch.
            resetLiveness();
            if ((['text-delta', 'reasoning-delta'].includes(part.type) && Boolean(part.text))
              || (part.type === 'tool-input-delta' && Boolean(part.delta))
              || ['tool-call', 'finish', 'finish-step'].includes(part.type)) resetProgress();
            yield part;
          }
        } catch (error) {
          if (!signal.aborted) throw error;
          yield { type: 'abort', reason: String(signal.reason) };
        } finally {
          clearTimeout(idleTimer);
          clearTimeout(progressTimer);
        }
      })();

      await writeResponsesStream(watchedStream, modelId, write, onDone, onProgress, {
        clientSignal: params.abortSignal,
        onForceStop: reason => abort.abort(new Error(reason)),
        toolContext: sdkParams.toolChoice === 'none'
          ? { ...(toolContext ?? createCodexToolContext()), toolsDisabled: true } : toolContext,
        disableDsml: !sdkParams.tools || sdkParams.toolChoice === 'none',
        logLabel: options?.logLabel,
        responseId: options?.responseId,
        skipCreated: options?.skipCreated,
      });
    } finally {
      active = false;
      clearTimeout(idleTimer);
      clearTimeout(progressTimer);
    }
  });
}

export async function generateResponsesResponse(
  model: LanguageModel,
  params: CodexSdkCallParams,
  modelId: string,
  onUsage?: (usage: RelayUsage) => void,
): Promise<Record<string, unknown>> {
  const { toolContext, ...sdkParams } = params;
  const r = await generateTextStreamingIfRequired({ model, ...sdkParams, maxRetries: 0 } as Parameters<typeof generateText>[0]);
  if (r.finishReason === 'error') throw new Error('Upstream generation failed');
  const incompleteReason = incompleteReasonForFinish(r.finishReason);
  const createdAt = Math.floor(Date.now() / 1000);
  const responseId = newResponseId();
  const output: unknown[] = [];

  const calls: typeof r.toolCalls = [];
  const seen = new Set<string>();
  for (const part of generatedParts(r)) {
    if (part.type === 'reasoning') {
      if (part.text.trim()) output.push(makeReasoningOutputItem(newItemId('rs'), part.text));
      continue;
    }
    if (part.type === 'text') {
      output.push({
        id: newItemId('msg'),
        type: 'message',
        role: 'assistant',
        status: incompleteReason ? 'incomplete' : 'completed',
        content: [{ type: 'output_text', text: part.text }],
      });
      continue;
    }
    if (incompleteReason || part.providerExecuted || toolContext?.toolsDisabled || sdkParams.toolChoice === 'none') continue;
    const tc = part;
    if (!tc.toolCallId?.trim() || seen.has(tc.toolCallId) || !tc.toolName?.trim() || tc.input == null) {
      throw new Error('Invalid tool call');
    }
    seen.add(tc.toolCallId);
    calls.push(tc);
    const kind = resolveOutputKind(tc.toolName, toolContext);
    output.push(buildToolItem(
      kind,
      tc.toolName,
      tc.toolCallId,
      toolItemId(kind, tc.toolCallId),
      codexToolArguments(kind, tc.input),
    ));
  }
  // Codex keeps the raw id. Only remember signatures for an entirely valid batch.
  for (const tc of calls) encodeToolUseId(tc.toolCallId, grabRoundTripSignature(tc as FullStreamPart), false);

  if (output.length === 0 && !incompleteReason) {
    output.push(emptyMessage(!!r.toolCalls?.length));
  }

  const inputTokens = r.usage?.inputTokens ?? 0;
  const outputTokens = r.usage?.outputTokens ?? 0;
  if (r.usage) onUsage?.(relayUsageFrom(r.usage as SdkUsageLike));

  return {
    id: responseId,
    object: 'response',
    model: modelId,
    created_at: createdAt,
    status: incompleteReason ? 'incomplete' : 'completed',
    ...(incompleteReason ? { incomplete_details: { reason: incompleteReason } } : {}),
    output,
    usage: {
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: inputTokens + outputTokens,
    },
  };
}

// ── Remote compaction v2 ─────────────────────────────────────────────────────
//
// Codex "remote compaction v2" sends a bare {type:"compaction_trigger"} input item
// and its parser (codex-rs/core/src/compact_remote_v2.rs::collect_compaction_output)
// requires the response to contain EXACTLY ONE output item of type "compaction"
// (ResponseItem::Compaction, with a required `encrypted_content` string) plus a
// completed event — anything else is `Fatal("expected exactly one compaction output
// item, got N from M")`. A normal model turn returns reasoning+message (2 items, 0
// compaction), which is the bug. So for a v2 trigger we ask the model for a plain-text
// summary and wrap it as the single compaction item Codex expects. relay-ai is the
// backend for this whole conversation, so `encrypted_content` is opaque to Codex — we
// just base64-encode the summary and decode it on replay (see translateResponsesInput).

/** Injected as the final user turn on a v2 compaction request (the trigger carries no prompt). */
export const COMPACTION_SUMMARY_INSTRUCTION =
  'You are performing a CONTEXT CHECKPOINT COMPACTION. Summarize the conversation so far into a concise but complete summary that preserves the user\'s goals, key decisions and facts, the current state of the work, and any pending or in-progress tasks. Output only the summary text.';

function encodeCompactionContent(summary: string): string {
  return Buffer.from(JSON.stringify({ v: 1, summary }), 'utf8').toString('base64');
}

/** Inverse of encodeCompactionContent. Returns null for content we didn't produce
 *  (e.g. a real-OpenAI-backend item) so callers degrade gracefully instead of throwing. */
export function decodeCompactionContent(encrypted: string | undefined): string | null {
  if (!encrypted) return null;
  try {
    const obj = JSON.parse(Buffer.from(encrypted, 'base64').toString('utf8')) as { v?: unknown; summary?: unknown };
    return obj?.v === 1 && typeof obj.summary === 'string' ? obj.summary : null;
  } catch {
    return null;
  }
}

/** A fixed `id` keeps the item byte-identical across turns (prompt-cache stable). */
export function makeCompactionItem(summary: string, id: string = newItemId('cmp')): Record<string, unknown> {
  return { type: 'compaction', id, encrypted_content: encodeCompactionContent(summary) };
}

/** Append the summarization instruction as a final user turn so the model produces a summary. */
export function appendCompactionInstruction(params: CodexSdkCallParams): CodexSdkCallParams {
  return {
    ...params,
    tools: undefined,
    messages: [
      ...params.messages,
      { role: 'user', content: [{ type: 'text', text: COMPACTION_SUMMARY_INSTRUCTION }] } as ModelMessage,
    ],
  };
}

/**
 * Compaction v2 and automatic summaries both replace conversation history.
 * ChatGPT login requires streaming. Accept only a complete, nonempty result.
 */
export async function collectSummaryText(model: LanguageModel, params: CodexSdkCallParams, signal?: AbortSignal): Promise<string> {
  const idle = new AbortController();
  const { toolContext: _context, abortSignal: caller, ...sdkParams } = params;
  const abortSignal = AbortSignal.any([idle.signal, caller, signal].filter((s): s is AbortSignal => !!s));
  abortSignal.throwIfAborted();
  const idleMs = configuredTimeout('RELAY_AI_STREAM_IDLE_TIMEOUT_MS', STREAM_IDLE_TIMEOUT_MS);
  const progressMs = configuredTimeout('RELAY_AI_STREAM_PROGRESS_TIMEOUT_MS', STREAM_PROGRESS_TIMEOUT_MS);
  const timer = setTimeout(() => idle.abort(new Error(`summary: no data from provider for ${idleMs / 1000}s`)), idleMs);
  const progress = setTimeout(() => idle.abort(new Error(`summary: no content progress for ${progressMs / 1000}s`)), progressMs);
  let active = true;
  const activity = () => { if (active) timer.refresh(); }; // refresh() revives a cleared timer
  return streamActivity.run(activity, async () => {
    let firstError: { error: unknown } | undefined;
    let finished = false;
    try {
      const { stream } = openSdkStream({
        model, ...sdkParams, maxRetries: 0, abortSignal,
        onError: event => { firstError ??= event; },
      } as Parameters<typeof openSdkStream>[0]);
      let text = '';
      for await (const part of stream) {
        abortSignal.throwIfAborted();
        if (part.type === 'error') throw part.error;
        if ((part.type === 'text-delta' || part.type === 'reasoning-delta') && part.text) {
          activity();
          progress.refresh();
        }
        if (part.type === 'text-delta') text += part.text;
        if (part.type === 'finish') finished = !streamFinishError(part.finishReason, part.rawFinishReason);
      }
      abortSignal.throwIfAborted();
      if (firstError) throw firstError.error;
      if (!finished) throw new Error('summary: provider returned an incomplete summary');
      if (!text.trim()) throw new Error('summary: provider returned an empty summary');
      return text;
    } catch (error) {
      throw firstError?.error ?? abortSignal.reason ?? error;
    } finally {
      active = false;
      clearTimeout(timer);
      clearTimeout(progress);
      if (!finished) idle.abort();
    }
  });
}

/** The full non-streaming Responses body for a v2 compaction turn: exactly one compaction item. */
export function buildCompactionResponseBody(summary: string, modelId: string) {
  return {
    id: newResponseId(),
    object: 'response',
    model: modelId,
    created_at: Math.floor(Date.now() / 1000),
    status: 'completed',
    output: [makeCompactionItem(summary)],
  };
}

/** Emit the SSE form of a v2 compaction turn (created → output_item added/done → completed). */
export function writeCompactionSse(
  summary: string, modelId: string, write: WriteFn,
  beforeWrite?: (response: Record<string, unknown>) => void,
): Record<string, unknown> {
  const emit = (type: string, data: unknown) => write(sseChunk(type, data));
  const completed = buildCompactionResponseBody(summary, modelId);
  beforeWrite?.(completed);
  const [item] = completed.output;
  emit('response.created', {
    type: 'response.created',
    response: { ...completed, status: 'in_progress', output: [] },
  });
  emit('response.output_item.added', { type: 'response.output_item.added', output_index: 0, item });
  emit('response.output_item.done', { type: 'response.output_item.done', output_index: 0, item });
  emit('response.completed', { type: 'response.completed', response: completed });
  return completed;
}

/** Run the model to produce a summary, return it as the single-compaction-item Responses body. */
export async function generateCompactionResponse(
  model: LanguageModel,
  params: CodexSdkCallParams,
  modelId: string,
): Promise<Record<string, unknown>> {
  const text = await collectSummaryText(model, params);
  return buildCompactionResponseBody(text.trim(), modelId);
}

/** Streaming variant: summarize internally (compaction is non-interactive), then emit the SSE. */
export async function streamCompactionResponse(
  model: LanguageModel,
  params: CodexSdkCallParams,
  modelId: string,
  write: WriteFn,
): Promise<void> {
  const text = await collectSummaryText(model, params);
  writeCompactionSse(text.trim(), modelId, write);
}

export function responsesErrorBody(
  modelId: string,
  message: string,
  statusCode = 401,
  responseId = newResponseId(),
): Record<string, unknown> {
  return {
    id: responseId,
    object: 'response',
    model: modelId,
    created_at: Math.floor(Date.now() / 1000),
    status: 'failed',
    output: [],
    error: overflowError(message) ?? { message, type: statusCode === 429 ? 'rate_limit_error' : 'api_error', code: String(statusCode) },
  };
}

/** Codex treats `context_length_exceeded` as non-retryable; a bare api_error made it retry 5x (#95). */
export function overflowError(message: string): { message: string; type: string; code: string } | undefined {
  return parseContextOverflow(message)
    ? { message, type: 'invalid_request_error', code: 'context_length_exceeded' }
    : undefined;
}

export function writeResponsesErrorStream(modelId: string, message: string, write: WriteFn, statusCode = 401, responseId?: string): void {
  write(sseChunk('response.failed', {
    type: 'response.failed',
    response: responsesErrorBody(modelId, message, statusCode, responseId),
  }));
}
