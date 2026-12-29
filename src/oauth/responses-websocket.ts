import { streamActivity } from '../stream-activity.js';
// responses-websocket.ts — outbound WebSocket transport for OpenAI's Codex
// "Responses-Lite" protocol (wss://chatgpt.com/backend-api/codex/responses).
//
// Some ChatGPT Codex models (flagged by the backend with prefer_websockets,
// e.g. gpt-5.6-luna) are only served over a WebSocket Responses transport, not
// the HTTP Responses endpoint. This module returns a `fetch` implementation that
// the Vercel AI SDK's OpenAI provider uses transparently: the SDK still calls
// `fetch(url, init)` once per request, but instead of an HTTP POST we open one
// WebSocket per request, send the Responses payload as the first message, and
// stream the JSON event frames back as Server-Sent Events the SDK already parses.
//
// One socket per request → responses are never crossed between concurrent
// requests (e.g. Claude Code's parallel title-generation + main inference).

import { isDeepStrictEqual } from 'node:util';
import type { FetchFunction } from '@ai-sdk/provider-utils';
import type { RawData } from 'ws';
import { CODEX_RESPONSES_WEBSOCKETS_BETA } from '../constants.js';

const RESPONSES_LITE_HEADER = 'x-openai-internal-codex-responses-lite';
// Responses event types after which the stream is complete and the socket closes.
const TERMINAL_EVENT_TYPES = new Set(['response.completed', 'response.failed', 'response.incomplete', 'error']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function recordKeys(value: unknown): string {
  return isRecord(value) ? Object.keys(value).sort().join(',') : '';
}

/** Sanitized one-line summary: types, keys, counts, lengths — never field values. */
/** Numbers only (one level of nesting) — token counts are safe to log, strings are not. */
function numericLeaves(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === 'number') out[key] = entry;
    else if (isRecord(entry)) {
      const nested = Object.fromEntries(Object.entries(entry).filter(([, v]) => typeof v === 'number'));
      if (Object.keys(nested).length > 0) out[key] = nested;
    }
  }
  return out;
}

export function summarizeResponsesLiteEvent(event: unknown): string {
  if (!isRecord(event)) return `kind=${event == null ? 'null' : typeof event}`;
  const parts = [`type=${typeof event.type === 'string' ? event.type : 'unknown'}`, `keys=${recordKeys(event)}`];
  if (typeof event.delta === 'string') parts.push(`deltaChars=${event.delta.length}`);
  if (typeof event.output_index === 'number') parts.push(`hasOutputIndex=1`);
  if (typeof event.item_id === 'string') parts.push(`hasItemId=1`);
  if (isRecord(event.item)) {
    parts.push(`itemType=${typeof event.item.type === 'string' ? event.item.type : 'unknown'}`);
    parts.push(`itemKeys=${recordKeys(event.item)}`);
    if (typeof event.item.arguments === 'string') parts.push(`argumentsChars=${event.item.arguments.length}`);
  }
  if (isRecord(event.response)) {
    parts.push(`responseKeys=${recordKeys(event.response)}`);
    if (Array.isArray(event.response.output)) {
      parts.push(`outputCount=${event.response.output.length}`);
      parts.push(`outputTypes=${event.response.output.map(item => (isRecord(item) && typeof item.type === 'string' ? item.type : 'unknown')).join(',')}`);
    }
    if (isRecord(event.response.usage)) {
      parts.push(`usageKeys=${recordKeys(event.response.usage)}`);
      parts.push(`usage=${JSON.stringify(numericLeaves(event.response.usage))}`);
    }
    if (typeof event.response.status === 'string') parts.push(`status=${event.response.status}`);
  }
  if (isRecord(event.error)) {
    parts.push(`errorKeys=${recordKeys(event.error)}`);
    if (typeof event.error.message === 'string') parts.push(`messageChars=${event.error.message.length}`);
  }
  return parts.join(' ');
}

/**
 * Durable per-function-call state. Responses-Lite frames routinely omit `id`,
 * `arguments` and `status`, and can omit `item_id`/`output_index` on deltas —
 * so identity and accumulated arguments have to live here rather than being
 * re-derived from each frame in isolation.
 */
interface FunctionCallState {
  /** Stable item id reused across added → delta → done for this one call. */
  itemId: string;
  callId: string;
  // Never match an upstream frame against a locally generated placeholder.
  sourceCallId?: string;
  sourceItemId?: string;
  name: string;
  /** Argument deltas appended in arrival order. */
  args: string;
  /** `arguments` as sent on an authoritative (done / completed.output) frame. */
  upstreamArgs?: string;
  /** Complete upstream item fields, merged across every frame that carried them. */
  upstream: Record<string, unknown>;
  outputIndex: number;
  /** An `output_item.added` has been emitted downstream for this call. */
  added: boolean;
  /** An argument delta has been forwarded downstream for this call. */
  deltaForwarded: boolean;
  /** Upstream sent an `output_item.done` for this call (even an incomplete one). */
  doneSeen: boolean;
  /** An authoritative `output_item.done` has been emitted downstream. */
  done: boolean;
  /** Already paired with an item in the final output array. */
  inOutput?: boolean;
  rejected?: boolean;
}

interface MessageState {
  id: string;
  upstreamId?: string;
  index: number;
  text: string;
  done: boolean;
  inOutput?: boolean;
}

export interface ResponsesLiteNormalizeState {
  nextId: number;
  lastMessage?: MessageState;
  lastOutputIndex: number;
  messages: MessageState[];
  functionCalls: FunctionCallState[];
  finalCallIds?: Set<string>;
  /** Last function call touched — the only anchor a delta with no identity has. */
  lastFunctionCall?: FunctionCallState;
}

export function createResponsesLiteNormalizeState(): ResponsesLiteNormalizeState {
  return {
    nextId: 1,
    lastOutputIndex: 0,
    messages: [],
    functionCalls: [],
  };
}

function nextId(state: ResponsesLiteNormalizeState, prefix: string): string {
  const id = `${prefix}_${state.nextId}`;
  state.nextId += 1;
  return id;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function normalizeErrorEvent(event: Record<string, unknown>): Record<string, unknown> {
  const raw = isRecord(event.error) ? event.error : { message: typeof event.error === 'string' ? event.error : 'upstream error' };
  return {
    type: 'error',
    sequence_number: typeof event.sequence_number === 'number' ? event.sequence_number : 0,
    error: {
      type: asString(raw.type) ?? 'server_error',
      code: asString(raw.code) ?? 'unknown',
      message: asString(raw.message) ?? 'upstream error',
      ...(raw.param == null ? {} : { param: raw.param }),
    },
  };
}

interface FunctionCallHint {
  itemId?: string;
  callId?: string;
  outputIndex?: number;
  name?: string;
}

/** Match upstream IDs first. A reused index identifies an open call, or
 * a unique earlier call when the final output repeats it with missing IDs. */
function resolveFunctionCall(
  state: ResponsesLiteNormalizeState,
  hint: FunctionCallHint,
  phase: 'added' | 'arguments' | 'done' | 'completed',
): FunctionCallState | undefined {
  const { callId, itemId, outputIndex } = hint;
  const calls = state.functionCalls;
  const compatible = (entry: FunctionCallState) =>
    !(callId && entry.sourceCallId && entry.sourceCallId !== callId)
    && !(itemId && entry.sourceItemId && entry.sourceItemId !== itemId);
  const byCall = callId ? calls.find(c => c.sourceCallId === callId) : undefined;
  const byItem = itemId ? calls.find(c => c.sourceItemId === itemId) : undefined;
  if (byCall && byItem && byCall !== byItem) return undefined;
  let match = byCall ?? byItem;
  if (match && !compatible(match)) return undefined;
  if (!match && phase !== 'added') {
    if (phase === 'completed') {
      // The final list can omit earlier reasoning items and shift indexes.
      // Pair only once, and fail closed if repeated calls are indistinguishable.
      const entries = calls.filter(c => !c.inOutput && compatible(c)
        && (!hint.name || !c.name || c.name === hint.name));
      const indexed = entries.filter(c => c.outputIndex === outputIndex);
      const possible = indexed.length ? indexed : entries;
      if (possible.length > 1) return undefined;
      match = possible[0];
    } else {
      const active = (c: FunctionCallState) => !c.doneSeen && compatible(c)
        && (outputIndex === undefined || c.outputIndex === outputIndex);
      if (outputIndex === undefined && state.lastFunctionCall && active(state.lastFunctionCall)) {
        match = state.lastFunctionCall;
      } else {
        for (let i = calls.length - 1; i >= 0; i--) {
          if (active(calls[i])) { match = calls[i]; break; }
        }
      }
      // A second sparse done without a new start may be a replay. Do not
      // synthesize a second action unless the two have distinct identities.
      if (!match && phase === 'done' && calls.some(c => c.doneSeen && compatible(c)
        && (outputIndex === undefined || c.outputIndex === outputIndex))) return undefined;
    }
  }
  if (match) {
    if (callId) match.callId = match.sourceCallId = callId;
    if (itemId) match.sourceItemId = itemId;
    return match;
  }
  let id = itemId ?? nextId(state, 'fc');
  while (calls.some(c => c.itemId === id)) id = nextId(state, 'fc');
  const entry: FunctionCallState = {
    itemId: id,
    sourceItemId: itemId,
    sourceCallId: callId,
    callId: hint.callId ?? hint.itemId ?? nextId(state, 'call'),
    name: '',
    args: '',
    upstream: {},
    outputIndex: hint.outputIndex ?? state.lastOutputIndex,
    added: false,
    deltaForwarded: false,
    doneSeen: false,
    done: false,
  };
  state.functionCalls.push(entry);
  return entry;
}

/** Fold whatever this frame's item did carry into the call's durable state. */
function absorbFunctionItem(entry: FunctionCallState, item: Record<string, unknown>, authoritative: boolean): void {
  entry.upstream = { ...entry.upstream, ...item };
  const name = asString(item.name);
  if (name) entry.name = name;
  // `added` carries `arguments: ''` as a placeholder — only done/completed items
  // are authoritative about the final argument string.
  if (authoritative) entry.upstreamArgs = asString(item.arguments) ?? entry.upstreamArgs;
}

/** The argument string to complete this call with, or undefined if unknowable. */
function resolveFunctionArgs(entry: FunctionCallState): string | undefined {
  const args = entry.upstreamArgs || entry.args;
  if (!args) return undefined;
  // A partial delta stream can still be repaired by completed.output.
  try { return isRecord(JSON.parse(args)) ? args : undefined; }
  catch { return undefined; }
}

function functionItemPayload(entry: FunctionCallState, extra: Record<string, unknown>): Record<string, unknown> {
  return {
    ...entry.upstream,
    type: 'function_call',
    id: entry.itemId,
    call_id: entry.callId,
    name: entry.name,
    ...extra,
  };
}

function functionAddedEvent(entry: FunctionCallState): Record<string, unknown> {
  entry.added = true;
  return {
    type: 'response.output_item.added',
    output_index: entry.outputIndex,
    item: functionItemPayload(entry, { arguments: '' }),
  };
}

function functionDoneEvent(entry: FunctionCallState, args: string): Record<string, unknown> {
  entry.done = true;
  entry.upstreamArgs = args;
  return {
    type: 'response.output_item.done',
    output_index: entry.outputIndex,
    item: functionItemPayload(entry, { arguments: args, status: 'completed' }),
  };
}

/**
 * Emit the added/delta/done triplet a call still owes, using its retained
 * identity and arguments. Returns nothing when the call is already complete —
 * that is what keeps `response.completed` recovery from duplicating a tool call.
 */
function completeFunctionCall(entry: FunctionCallState, args: string, state: ResponsesLiteNormalizeState): unknown[] {
  if (entry.done) return [];
  if (!entry.sourceCallId) {
    while (state.finalCallIds?.has(entry.callId) || state.functionCalls.some(c => c !== entry && c.callId === entry.callId)) {
      entry.callId = nextId(state, 'call');
    }
  }
  const events: unknown[] = [];
  if (!entry.added) events.push(functionAddedEvent(entry));
  if (!entry.deltaForwarded && args.length > 0) {
    entry.deltaForwarded = true;
    events.push({
      type: 'response.function_call_arguments.delta',
      item_id: entry.itemId,
      output_index: entry.outputIndex,
      delta: args,
    });
  }
  events.push(functionDoneEvent(entry, args));
  return events;
}

function messageText(item: Record<string, unknown>): string {
  if (typeof item.text === 'string') return item.text;
  if (!Array.isArray(item.content)) return '';
  let out = '';
  for (const part of item.content) {
    if (isRecord(part) && typeof part.text === 'string' && (part.type === 'output_text' || part.type === 'text')) {
      out += part.text;
    }
  }
  return out;
}

// A progress message is not evidence that the final answer was streamed.
// Keep the id already exposed to the SDK even if a real id arrives late.
function messageEvents(
  state: ResponsesLiteNormalizeState, event: Record<string, unknown>,
  item: Record<string, unknown>, index?: number,
): unknown[] {
  const added = event.type === 'response.output_item.added';
  const delta = event.type === 'response.output_text.delta';
  const final = event.type === undefined;
  const upstreamId = asString(delta ? event.item_id : item.id);
  let text = delta || added ? '' : messageText(item);
  let message = upstreamId ? state.messages.find(m => m.upstreamId === upstreamId) : undefined;
  if (!message && !added) {
    const fits = (m: MessageState) => !m.inOutput && (!upstreamId || !m.upstreamId)
      && (!text || text.startsWith(m.text)) && (!m.done || (!delta && !!text));
    if (index === undefined) {
      if (state.lastMessage && fits(state.lastMessage)) message = state.lastMessage;
    } else {
      message = state.messages.find(m => !m.done && m.index === index && fits(m))
        ?? state.messages.find(m => m.index === index && fits(m));
    }
    // Terminal output can omit earlier items, changing the index of an
    // anonymous block. Pair it only once, even when two messages repeat.
    if (!message && final && text) message = state.messages.find(m => !m.upstreamId && m.text && fits(m));
    if (message) message.upstreamId ??= upstreamId;
  }
  const events: unknown[] = [];
  // Some snapshots extend an already closed block. The SDK cannot accept
  // deltas for a closed id, so send just the new suffix in a fresh block.
  if (message?.done) {
    if (final) message.inOutput = true;
    if (!text.startsWith(message.text) || text.length <= message.text.length) return [];
    text = text.slice(message.text.length);
    message.text += text;
    message = undefined;
  }
  if (!message) {
    if (!added && !delta && !text) return [];
    let id = upstreamId ?? nextId(state, 'msg');
    while (state.messages.some(m => m.id === id)) id = nextId(state, 'msg');
    message = { id, upstreamId, index: index ?? state.lastOutputIndex, text: '', done: false };
    state.messages.push(message);
    events.push({ ...(added ? event : {}), type: 'response.output_item.added', output_index: message.index,
      item: added ? { ...item, id } : { type: 'message', id } });
  }
  state.lastMessage = message;
  if (final) message.inOutput = true;
  state.lastOutputIndex = message.index;
  if (delta) {
    const chunk = typeof event.delta === 'string' ? event.delta : '';
    message.text += chunk;
    events.push({ ...event, item_id: message.id, delta: chunk });
  } else if (!added) {
    if (text.length > message.text.length && text.startsWith(message.text)) {
      events.push({ type: 'response.output_text.delta', item_id: message.id, delta: text.slice(message.text.length) });
      message.text = text;
    }
    message.done = true;
    events.push({ ...event, type: 'response.output_item.done', output_index: message.index, item: { ...item, id: message.id } });
  }
  return events;
}

function incompleteCall(entry?: FunctionCallState) {
  return normalizeErrorEvent({ error: {
    type: 'invalid_response', code: 'incomplete_function_call',
    message: 'Incomplete or ambiguous upstream function call' + (entry ? ' "' + entry.callId + '"' : '') + '.',
  } });
}

// Accept equivalent JSON and let a complete final snapshot repair a fragment.
function contradictsInput(entry: FunctionCallState, input: unknown): boolean {
  const previous = entry.upstreamArgs;
  if (!previous || typeof input !== 'string' || !input || input === previous) return false;
  try { return !isDeepStrictEqual(JSON.parse(input), JSON.parse(previous)); }
  catch { return entry.done; }
}

function functionEvents(
  state: ResponsesLiteNormalizeState, event: Record<string, unknown>,
  item: Record<string, unknown>, outputIndex: number | undefined,
  phase: 'added' | 'done' | 'completed',
): unknown[] {
  const entry = resolveFunctionCall(state, {
    itemId: asString(item.id), callId: asString(item.call_id), name: asString(item.name), outputIndex,
  }, phase);
  if (!entry) return [incompleteCall()];
  if (phase === 'completed') entry.inOutput = true;
  if (entry.name && asString(item.name) && item.name !== entry.name) return [incompleteCall(entry)];
  if (phase !== 'added' && ((item.status != null && item.status !== 'completed') || contradictsInput(entry, item.arguments))) {
    // Delay failure until a nominal success. An incomplete response may
    // still have a legitimate reason such as the output token limit.
    entry.rejected = true;
    entry.doneSeen = true;
  }
  if (entry.done || entry.rejected) return [];
  absorbFunctionItem(entry, item, phase !== 'added');
  state.lastFunctionCall = entry;
  state.lastOutputIndex = entry.outputIndex;
  // The SDK correlates tool-input-start and tool-call by call_id. Do not
  // publish a placeholder that a late upstream ID would invalidate.
  if (phase === 'added') {
    if (entry.added || !entry.sourceCallId || !entry.name) return [];
    return [{ ...event, ...functionAddedEvent(entry) }];
  }
  entry.doneSeen = true;
  if (!entry.name || (!entry.sourceCallId && phase !== 'completed')) return [];
  const args = resolveFunctionArgs(entry);
  if (!args) return [];
  if (phase === 'completed') return completeFunctionCall(entry, args, state);
  const events: unknown[] = [];
  if (!entry.added) events.push(functionAddedEvent(entry));
  events.push({ ...event, ...functionDoneEvent(entry, args) });
  return events;
}

function recoverFromCompletedOutput(
  response: Record<string, unknown>, state: ResponsesLiteNormalizeState, complete: boolean,
): unknown[] {
  const recovered: unknown[] = [];
  if (Array.isArray(response.output)) {
    for (const item of response.output) {
      if (isRecord(item) && typeof item.call_id === 'string') (state.finalCallIds ??= new Set()).add(item.call_id);
    }
    response.output.forEach((item, index) => {
      if (!isRecord(item)) return;
      if (item.type === 'message') {
        recovered.push(...messageEvents(state, {}, item, index));
      } else if (complete && item.type === 'function_call') {
        recovered.push(...functionEvents(state, {}, item, index, 'completed'));
      }
    });
  }
  if (!complete) return recovered;
  for (const entry of state.functionCalls) {
    if (entry.rejected) return [...recovered, incompleteCall(entry)];
    if (entry.done) continue;
    const args = entry.doneSeen && entry.name && resolveFunctionArgs(entry);
    if (!args) return [...recovered, incompleteCall(entry)];
    recovered.push(...completeFunctionCall(entry, args, state));
  }
  return recovered;
}

/**
 * Fill fields `@ai-sdk/openai` requires and recover final output that only
 * exists on `response.completed`. Incomplete frames otherwise become
 * `unknown_chunk` and are dropped while usage still parses — the production
 * "empty response after N calls" shape.
 */
export function normalizeResponsesLiteEvent(event: unknown, state: ResponsesLiteNormalizeState): unknown[] {
  if (!isRecord(event) || typeof event.type !== 'string') return [event];

  if (event.type === 'error') return [normalizeErrorEvent(event)];

  if (event.type === 'response.output_item.added' && isRecord(event.item)) {
    const outputIndex = typeof event.output_index === 'number' ? event.output_index : state.lastOutputIndex;
    state.lastOutputIndex = outputIndex;
    if (event.item.type === 'message') return messageEvents(state, event, event.item, outputIndex);
    if (event.item.type === 'function_call') {
      return functionEvents(state, event, event.item, outputIndex, 'added');
    }
    return [{ ...event, output_index: outputIndex }];
  }

  if (event.type === 'response.output_item.done' && isRecord(event.item)) {
    const outputIndex = typeof event.output_index === 'number' ? event.output_index : state.lastOutputIndex;
    if (event.item.type === 'function_call') {
      return functionEvents(state, event, event.item, typeof event.output_index === 'number' ? outputIndex : undefined, 'done');
    }
    if (event.item.type === 'message') {
      return messageEvents(state, event, event.item, typeof event.output_index === 'number' ? event.output_index : undefined);
    }
    return [{ ...event, output_index: outputIndex }];
  }

  if (event.type === 'response.output_text.delta') {
    return messageEvents(state, event, {}, typeof event.output_index === 'number' ? event.output_index : undefined);
  }

  if (event.type === 'response.function_call_arguments.delta' || event.type === 'response.function_call_arguments.done') {
    const entry = resolveFunctionCall(state, {
      itemId: asString(event.item_id), callId: asString(event.call_id),
      outputIndex: typeof event.output_index === 'number' ? event.output_index : undefined,
    }, 'arguments');
    if (!entry) return [incompleteCall()];
    if (event.type === 'response.function_call_arguments.done' && contradictsInput(entry, event.arguments)) {
      entry.rejected = true;
      return [];
    }
    if (entry.done) return [];
    state.lastFunctionCall = entry;
    state.lastOutputIndex = entry.outputIndex;
    if (event.type === 'response.function_call_arguments.done') {
      entry.upstreamArgs = asString(event.arguments) ?? entry.upstreamArgs;
      return entry.added ? [{ ...event, item_id: entry.itemId, output_index: entry.outputIndex }] : [];
    }
    const delta = typeof event.delta === 'string' ? event.delta : '';
    entry.args += delta;
    // Preserve standalone fragments even on an early socket close. The SDK
    // ignores them unless another tool already occupies this output index.
    if (!entry.added && state.functionCalls.some(c => c.added && !c.done && c.outputIndex === entry.outputIndex)) return [];
    entry.deltaForwarded = true;
    return [{ ...event, item_id: entry.itemId, output_index: entry.outputIndex, delta }];
  }

  if (event.type === 'response.completed' || event.type === 'response.incomplete') {
    const response = isRecord(event.response) ? event.response : {};
    const recovered = recoverFromCompletedOutput(response, state, event.type === 'response.completed');
    for (const message of state.messages) {
      if (message.done) continue;
      recovered.push({ type: 'response.output_item.done', output_index: message.index,
        item: { type: 'message', id: message.id } });
      message.done = true;
    }
    return [...recovered, event];
  }

  return [event];
}

/** Normalize the SDK's HeadersInit into a plain lowercased-key record for `ws`. */
function toHeaderRecord(headers: HeadersInit | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!headers) return out;
  if (headers instanceof Headers) {
    headers.forEach((value, key) => { out[key] = value; });
  } else if (Array.isArray(headers)) {
    for (const [key, value] of headers) out[key] = value;
  } else {
    for (const [key, value] of Object.entries(headers)) out[key] = String(value);
  }
  return out;
}

function hasResponsesLiteHeader(headers: Record<string, string>): boolean {
  return Object.entries(headers).some(
    ([k, v]) => k.toLowerCase() === RESPONSES_LITE_HEADER && v.toLowerCase() === 'true',
  );
}

/** Extract the request body as a string (the SDK sends a JSON string). */
function bodyToString(body: BodyInit | null | undefined): string {
  if (body == null) return '';
  if (typeof body === 'string') return body;
  if (body instanceof Uint8Array) return Buffer.from(body).toString('utf8');
  if (body instanceof ArrayBuffer) return Buffer.from(new Uint8Array(body)).toString('utf8');
  return String(body);
}

/**
 * Apply the Responses-Lite request shape to the outgoing payload. These fields
 * are set on the wire (not via SDK providerOptions) so the transport fully owns
 * the Luna request shape. Adjust here if live traffic shows different field names.
 */
function applyResponsesLiteShape(payload: Record<string, unknown>): Record<string, unknown> {
  const reasoning = (payload.reasoning && typeof payload.reasoning === 'object')
    ? { ...(payload.reasoning as Record<string, unknown>) }
    : {};
  reasoning.context = 'all_turns';
  return {
    ...payload,
    reasoning,
    parallel_tool_calls: false,
    store: false,
  };
}

/**
 * Build a `fetch` that speaks the Codex Responses-Lite WebSocket protocol.
 * @param wsUrl e.g. wss://chatgpt.com/backend-api/codex/responses
 * @param log optional debug logger (wired to the proxy trace log under --trace)
 */
export function createResponsesWebSocketFetch(wsUrl: string, log?: (msg: string) => void): FetchFunction {
  const debug = (msg: string) => { try { log?.(`ws: ${msg}`); } catch { /* ignore */ } };
  return async (_input, init): Promise<Response> => {
    const { WebSocket } = await import('ws');

    const headers = toHeaderRecord(init?.headers);
    headers['OpenAI-Beta'] = CODEX_RESPONSES_WEBSOCKETS_BETA;
    debug(`connecting ${wsUrl} headers=[${Object.keys(headers).join(', ')}]`);

    // Parse the SDK-built Responses body and, when this is a Responses-Lite
    // model, fold in the transport-specific request fields.
    let payload: Record<string, unknown> = {};
    try {
      payload = JSON.parse(bodyToString(init?.body)) as Record<string, unknown>;
    } catch {
      payload = {};
    }
    if (hasResponsesLiteHeader(headers)) {
      payload = applyResponsesLiteShape(payload);
    }
    debug(
      `request type=response.create keys=${Object.keys(payload).sort().join(',')} `
      + `toolCount=${Array.isArray(payload.tools) ? payload.tools.length : 0} `
      + `store=${String(payload.store)} parallelToolCalls=${String(payload.parallel_tool_calls)} `
      + `reasoningKeys=${recordKeys(payload.reasoning)}`,
    );
    // The Codex WS Responses protocol is internally tagged: the first (and only)
    // client message must be a `response.create` event carrying the Responses
    // body fields at the top level, alongside the type tag — not the raw body.
    // (See openai/codex `ResponsesWsRequest`, `#[serde(tag = "type")]`.)
    const outgoing = JSON.stringify({ type: 'response.create', ...payload });

    const encoder = new TextEncoder();
    const signal = init?.signal;
    let release: () => void;
    const activity = streamActivity.getStore();
    let frameCount = 0;
    let closed = false;
    const normalizeState = createResponsesLiteNormalizeState();

    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        if (signal?.aborted) { controller.close(); return; }
        // Let ws abort rejected upgrades and emit a status-only error. Listening
        // for unexpected-response disables that cleanup, even for a stalled body.
        const socket = new WebSocket(wsUrl, { headers });
        const close = () => {
          if (closed) return;
          release();
          controller.close();
        };
        release = () => {
          closed = true;
          signal?.removeEventListener('abort', close);
          try { socket.close(); } catch { /* ignore */ }
        };
        const fail = (message: string) => {
          if (closed) return;
          debug(`fail messageChars=${message.length}`);
          // Surface as an SSE error event the SDK's responses parser understands.
          try {
            const [errorEvent] = normalizeResponsesLiteEvent({ type: 'error', error: { message } }, normalizeState);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorEvent)}\n\n`));
          } catch { /* ignore */ }
          close();
        };

        socket.on('open', () => {
          if (closed) { socket.close(); return; }
          debug(`open — sending ${outgoing.length}B payload`);
          socket.send(outgoing);
        });

        socket.on('message', (data: RawData) => {
          if (closed) return;
          activity?.();
          const text = Array.isArray(data)
            ? Buffer.concat(data).toString('utf8')
            : data.toString('utf8');
          frameCount += 1;
          let event: unknown;
          try {
            event = JSON.parse(text);
          } catch {
            debug(`frame#${frameCount} non-json chars=${text.length}`);
            controller.enqueue(encoder.encode(`data: ${text.replace(/\r?\n/g, ' ')}\n\n`));
            return;
          }
          const frameType = isRecord(event) && typeof event.type === 'string' ? event.type : undefined;
          // The closing frame carries the usage report, which is what cache diagnosis needs.
          if (frameCount <= 8 || (frameType && TERMINAL_EVENT_TYPES.has(frameType))) debug(`frame#${frameCount} ${summarizeResponsesLiteEvent(event)}`);
          for (const next of normalizeResponsesLiteEvent(event, normalizeState)) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(next)}\n\n`));
          }
          const type = isRecord(event) && typeof event.type === 'string' ? event.type : undefined;
          if (type && TERMINAL_EVENT_TYPES.has(type)) {
            debug(`terminal event: ${type} (after ${frameCount} frames)`);
            close();
          }
        });

        socket.on('error', (err: Error) => fail(err.message));
        socket.on('close', (code: number, reason: Buffer) => {
          debug(`close code=${code} frames=${frameCount}${reason?.length ? ` reasonChars=${reason.length}` : ''}`);
          fail(`WebSocket closed before a terminal response (${code})`);
        });

        signal?.addEventListener('abort', close, { once: true });
      },
      cancel() {
        if (!closed) release();
      },
    });

    return new Response(stream, {
      status: 200,
      headers: { 'content-type': 'text/event-stream; charset=utf-8' },
    });
  };
}
