import type { ReasoningMetadata } from '../provider-factory.js';
import {
  decodeCompactionContent,
  translateResponsesRequest,
  type CodexSdkCallParams,
  type ResponsesRequest,
  type TranslateToolOptions,
} from '../codex-responses-adapter.js';
import { splitToolUseId } from '../proxy-shared.js';

export interface PoolRouteIdentity {
  account: string;
  endpointRevision: string;
  model: string;
}

export function poolRouteKey(route: PoolRouteIdentity): string {
  return JSON.stringify([route.account, route.endpointRevision, route.model]);
}

export interface ContinuationLimits {
  ttlMs: number;
  maxEntries: number;
  /** Largest single snapshot, excluding image payloads. */
  maxBytes: number;
  /** Most items in a single snapshot. */
  maxItems: number;
  /**
   * Memory bound across every retained snapshot, least recently used first. Each snapshot holds its whole
   * history, so this must be far above one snapshot: sessions that run side by side have to coexist.
   */
  maxTotalBytes: number;
}

type Item = Record<string, unknown>;

const CALL_TYPES = new Set(['function_call', 'custom_tool_call', 'tool_search_call']);

/** Keyed by position in the unfiltered transcript. Providers can reuse a raw id on every turn. */
export type CallOrigins = Record<number, { route: string; id: string; signature: string }>;

export function poolHistoryOrigins(body: object): CallOrigins | undefined {
  return bodyOrigins.get(body);
}

/** Resolved bodies carry provenance to prepare/remember without changing their wire shape. */
const bodyOrigins = new WeakMap<object, CallOrigins>();

interface State {
  scope: string;
  input: Item[];
  output: Item[];
  instructions?: string;
  source: string;
  origins: CallOrigins;
  expires: number;
  bytes: number;
}

const DEFAULT_LIMITS: ContinuationLimits = {
  ttlMs: 3_600_000,
  maxEntries: 2_000,
  maxBytes: 4 * 1024 * 1024,
  maxItems: 2_000,
  maxTotalBytes: 128 * 1024 * 1024,
};

function snapshotSize(state: State): { contentBytes: number; retainedBytes: number } {
  // Keep large screenshots eligible, but charge the full URL to the LRU without serializing its payload.
  const placeholder = '[image]';
  let omittedBytes = 0;
  const content = JSON.stringify(state, function (this: Item, key, value: unknown) {
    if (key !== 'image_url' || this.type !== 'input_image' || typeof value !== 'string') return value;
    omittedBytes += Buffer.byteLength(value) - placeholder.length;
    return placeholder;
  });
  const contentBytes = Buffer.byteLength(content);
  return { contentBytes, retainedBytes: contentBytes + omittedBytes };
}

function items(input: unknown): Item[] {
  if (typeof input === 'string') return [{ type: 'message', role: 'user', content: input }];
  if (!Array.isArray(input)) throw new Error('unsupported-input');
  return structuredClone(input) as Item[];
}

function checkLimit(name: string, value: number): void {
  if (!Number.isSafeInteger(value) || value <= 0) throw new Error('Invalid continuation limit: ' + name);
}

/**
 * Relay-owned Responses history, scoped by a caller-supplied session and branch.
 * A previous_response_id without owned history is refused rather than reconstructed
 * from whatever items the client happened to send.
 */
export class PoolContinuationStore {
  private readonly states = new Map<string, State>();
  private readonly limits: ContinuationLimits;

  constructor(limits: Partial<ContinuationLimits> = {}, private readonly now = Date.now) {
    this.limits = { ...DEFAULT_LIMITS, ...limits };
    for (const [name, value] of Object.entries(this.limits)) checkLimit(name, value);
  }

  remember(
    responseId: string,
    scope: string,
    request: Record<string, unknown>,
    output: Item[],
    source: PoolRouteIdentity,
    outputSignatures?: ReadonlyMap<string, string>,
  ): void {
    if (!responseId) throw new Error('response-id-required');
    if (!scope) throw new Error('real-session-and-branch-required');
    const storedInput = items(request.input);
    const storedOutput = structuredClone(output);
    if (storedInput.length + storedOutput.length > this.limits.maxItems) {
      throw new Error('continuation-history-too-large');
    }
    // Only Relay's own outputs establish trust. Store plain data so the snapshot
    // byte limits also cover signatures, without including them in a response.
    const route = poolRouteKey(source);
    const origins: CallOrigins = { ...bodyOrigins.get(request) };
    storedOutput.forEach((item, index) => {
      const id = item.call_id;
      if (!CALL_TYPES.has(String(item.type)) || typeof id !== 'string') return;
      const signature = outputSignatures ? outputSignatures.get(id) : splitToolUseId(id, null).thoughtSignature;
      if (signature) origins[storedInput.length + index] = { route, id, signature };
    });
    const state: State = {
      scope,
      input: storedInput,
      output: storedOutput,
      ...(typeof request.instructions === 'string' ? { instructions: request.instructions } : {}),
      source: route,
      origins,
      expires: this.now() + this.limits.ttlMs,
      bytes: 0,
    };
    const { contentBytes, retainedBytes } = snapshotSize(state);
    if (contentBytes > this.limits.maxBytes) throw new Error('continuation-history-too-large');
    state.bytes = retainedBytes;
    this.prune();
    const key = JSON.stringify([scope, responseId]);
    this.states.delete(key);
    this.states.set(key, state);
    let total = 0;
    for (const entry of this.states.values()) total += entry.bytes;
    // The snapshot just stored is never the one evicted.
    while (this.states.size > 1 && (this.states.size > this.limits.maxEntries || total > this.limits.maxTotalBytes)) {
      const oldest = this.states.keys().next().value!;
      total -= this.states.get(oldest)!.bytes;
      this.states.delete(oldest);
    }
  }

  resolve(scope: string, request: Record<string, unknown>): { body: Record<string, unknown>; source?: string } {
    const body = structuredClone(request);
    const previous = body.previous_response_id;
    if (previous === undefined || previous === null) return { body };
    if (typeof previous !== 'string' || !previous) throw new Error('unsupported-continuation: invalid response id');
    const state = this.states.get(JSON.stringify([scope, previous]));
    if (!scope || !state || state.expires <= this.now()) {
      throw new Error('unsupported-continuation: missing Relay-owned history');
    }
    // Retain recently used branches ahead of idle snapshots when capacity is reached.
    const key = JSON.stringify([scope, previous]);
    this.states.delete(key);
    this.states.set(key, state);
    body.input = [...structuredClone(state.input), ...structuredClone(state.output), ...items(body.input)];
    body.instructions ??= state.instructions;
    delete body.previous_response_id;
    bodyOrigins.set(body, structuredClone(state.origins));
    return { body, source: state.source };
  }

  private prune(): void {
    const now = this.now();
    for (const [key, state] of this.states) {
      if (state.expires <= now) this.states.delete(key);
    }
  }
}

function isOpaqueCompaction(item: Item): boolean {
  return (item.type === 'compaction' || item.type === 'context_compaction')
    && decodeCompactionContent(item.encrypted_content as string | undefined) === null;
}

function hasReasoningSummary(item: Item): boolean {
  return Array.isArray(item.summary) && item.summary.some(part =>
    part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string'
    && ((part as { text: string }).text).trim().length > 0);
}

/**
 * Translates reconstructed Responses history for one attempt. Switching routes
 * keeps human-visible history and removes route-bound signatures and reasoning.
 */
export function preparePoolHistory(
  body: Record<string, unknown>,
  source: string | undefined,
  target: PoolRouteIdentity,
  npm: string,
  metadata?: ReasoningMetadata,
  options?: TranslateToolOptions,
  origins?: CallOrigins,
): CodexSdkCallParams {
  const fresh = structuredClone(body);
  const rawInput = items(fresh.input);
  const targetKey = poolRouteKey(target);
  const owners = origins ?? bodyOrigins.get(body);
  // Bind before removing compaction, developer and additional_tools items.
  // A missing entry in a Relay-owned transcript always means unsigned.
  const itemSignatures = owners || source !== targetKey ? new Map<object, string>() : undefined;
  if (owners && itemSignatures && npm === '@ai-sdk/google') {
    for (const [index, entry] of Object.entries(owners)) {
      const item = rawInput[Number(index)];
      if (item && CALL_TYPES.has(String(item.type)) && item.call_id === entry.id && entry.route === targetKey) {
        itemSignatures.set(item, entry.signature);
      }
    }
  }
  const hadOpaque = rawInput.some(item =>
    isOpaqueCompaction(item) || (item.type === 'reasoning' && typeof item.encrypted_content === 'string'));
  const input = rawInput
    .filter(item => !isOpaqueCompaction(item))
    .map(item => {
      if (item.type !== 'reasoning' || typeof item.encrypted_content !== 'string') return item;
      const { encrypted_content: _encrypted, ...rest } = item;
      return rest;
    });
  const hasReadableHistory = input.some(item => item.type !== 'reasoning' || hasReasoningSummary(item));
  if (hadOpaque && !hasReadableHistory) {
    throw new Error('unsupported-continuation: opaque provider state requires original route');
  }
  fresh.input = input;
  const params = translateResponsesRequest(fresh as unknown as ResponsesRequest, npm, metadata,
    { ...options, itemSignatures });
  if (source === targetKey) return params;
  params.messages = params.messages.map(message => ({ ...message,
    content: Array.isArray(message.content)
      ? message.content.filter(part => part.type !== 'reasoning')
      : message.content,
  })) as typeof params.messages;
  return params;
}
