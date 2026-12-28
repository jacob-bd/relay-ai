import { randomUUID } from 'node:crypto';
import { MessageStream } from '@anthropic-ai/sdk/lib/MessageStream';
import { writeAnthropicStream } from '../sdk-adapter.js';
import { withoutToolCalls } from '../proxy-shared.js';
import type { FreePoolPreferences } from '../types.js';
import type { PoolLimits } from './attempt.js';
import { DEFAULT_POOL_LIMITS } from './codex-runtime.js';
import { retryPoolFailure } from './errors.js';
import { trackClaudePoolSignatures } from './claude-signatures.js';
import { requestFingerprint } from './codex-retry.js';
import { describePoolFailure, poolRouteMember, recordPoolActivity } from './activity.js';
import { poolErrorDetail } from './diagnostic.js';
import { dispatchFreePool, type DispatchRoute } from './dispatch.js';
import { anthropicErrorType, formatUpstreamError, upstreamHttpStatus } from '../codex/upstream-error.js';

export const CLAUDE_POOL_MODEL_ID = 'claude-pool';

export interface ClaudePoolRequest {
  modelId: string;
  stream: boolean;
  signal: AbortSignal;
  estimatedInputTokens?: number;
  toolsDisabled?: boolean;
  effort?: string;
  maxOutputBytes?: number;
}
export interface ClaudeProtocolError {
  type: string;
  message: string;
}
export type ClaudeServeResult =
  | { ok: true; message?: Record<string, unknown> }
  | { ok: false; status: number; error: ClaudeProtocolError; committed: boolean };

/**
 * Coarse duplicate suppression for Claude, keyed by a caller-supplied scope and
 * full-history hash. This is NOT turn identity and MUST NOT be described as one:
 * Claude session headers are client-supplied and are never used to infer a turn
 * or pin a branch. Failure embargos are local and process-scoped.
 */
export type ClaudeHistoryEmbargoClaim =
  | { kind: 'owner'; release(): void; fail(): void }
  | { kind: 'busy' }
  | { kind: 'blocked' };

export class ClaudeHistoryEmbargo {
  private readonly entries = new Map<string, { status: 'active' | 'failed'; expires: number }>();
  constructor(private readonly ttlMs = 60_000, private readonly maxEntries = 100, private readonly now = Date.now) {
    if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) throw new Error('Invalid embargo TTL');
    if (!Number.isSafeInteger(maxEntries) || maxEntries <= 0) throw new Error('Invalid embargo capacity');
  }
  claim(scope: string, historyFingerprint: string): ClaudeHistoryEmbargoClaim {
    if (!scope || !historyFingerprint) throw new Error('scope-and-history-required');
    const key = JSON.stringify([scope, historyFingerprint]);
    const now = this.now();
    // Only terminal failures expire. An active owner must survive a long provider call; it is
    // always settled by release() or fail() on every request path.
    for (const [stored, entry] of this.entries) {
      if (entry.status === 'failed' && entry.expires <= now) this.entries.delete(stored);
    }
    const current = this.entries.get(key);
    if (current) return current.status === 'active' ? { kind: 'busy' } : { kind: 'blocked' };
    if (this.entries.size >= this.maxEntries) {
      // Never evict an in-flight request.
      return { kind: 'blocked' };
    }
    const entry = { status: 'active' as const, expires: this.now() + this.ttlMs };
    this.entries.set(key, entry);
    const settle = () => this.entries.get(key) === entry;
    return {
      kind: 'owner',
      release: () => { if (settle()) this.entries.delete(key); },
      fail: () => { if (settle()) this.entries.set(key, { status: 'failed', expires: this.now() + this.ttlMs }); },
    };
  }
}

export interface ClaudePoolOptions {
  pool: FreePoolPreferences;
  routes: readonly DispatchRoute[];
  request: ClaudePoolRequest;
  limits: PoolLimits;
  write?: (chunk: string) => void;
  retryable?: (error: unknown) => boolean;
  embargo?: ClaudeHistoryEmbargo;
  scope?: { value: string; historyFingerprint: string };
  /** A claim already taken by the runtime, before it awaited preparation. */
  owner?: Extract<ClaudeHistoryEmbargoClaim, { kind: 'owner' }>;
  /** Optional trace sink (the proxy's --trace log): one short line per attempt, failure and answer. */
  trace?: (line: string) => void;
  /** Members left out before dispatch that are worth showing in the log if a later member answered. */
  skipped?: ClaudeSkips | (() => ClaudeSkips);
}

type ClaudeSkips = ReadonlyArray<{ providerId: string; modelId: string; reason: string }>;

/** Skips can arrive while members are admitted during dispatch, so they are read when logging. */
function readSkips(skipped: ClaudePoolOptions['skipped']): ClaudeSkips {
  return typeof skipped === 'function' ? skipped() : skipped ?? [];
}

function defaultRetryable(error: unknown): boolean {
  const raw = error instanceof Error ? error.message : '';
  const message = formatUpstreamError(error) + ' ' + raw;
  const status = upstreamHttpStatus(error, message);
  return status === 429 || status >= 500 || /ECONNRESET|ETIMEDOUT|ENOTFOUND|fetch failed/i.test(message);
}

function protocolStatus(error: unknown): { status: number; error: ClaudeProtocolError } {
  const message = formatUpstreamError(error);
  const status = upstreamHttpStatus(error, message);
  return { status, error: { type: anthropicErrorType(status), message } };
}

function sseError(error: ClaudeProtocolError): string {
  return 'event: error\ndata: ' + JSON.stringify({ type: 'error', error }) + '\n\n';
}

function claimRejection(kind: 'busy' | 'blocked'): ClaudeServeResult {
  return { ok: false, status: 429, committed: false,
    error: { type: 'rate_limit_error', message: kind === 'busy'
      ? 'A matching request is already in flight'
      : 'A matching request recently failed' } };
}

async function collectMessage(parts: AsyncIterable<{ type: string; [key: string]: unknown }>, model: string, maxBytes: number): Promise<Record<string, unknown>> {
  const lines: string[] = [];
  let bytes = 0;
  let sawError = false;
  await writeAnthropicStream(parts as Parameters<typeof writeAnthropicStream>[0], model, chunk => {
    if (chunk.startsWith('event: error\n')) sawError = true;
    bytes += Buffer.byteLength(chunk, 'utf8');
    if (bytes > maxBytes) throw new Error('nonstream-output-limit');
    for (const line of chunk.split('\n')) if (line.startsWith('data: {')) lines.push(line.slice(6));
  });
  if (sawError) throw new Error('provider error during nonstream aggregation');
  const encoded = new TextEncoder().encode(lines.join('\n') + '\n');
  const stream = MessageStream.fromReadableStream(new ReadableStream({
    start(controller) { controller.enqueue(encoded); controller.close(); },
  }));
  return await stream.finalMessage() as unknown as Record<string, unknown>;
}

/**
 * Serves one Claude Code request from the shared pool. Routes must carry
 * caller-prepared SDK evidence; this function never resolves credentials, tools,
 * sessions or branch identity. Tools are formatted for the client and never run.
 */
export async function serveClaudePool(options: ClaudePoolOptions): Promise<ClaudeServeResult> {
  const state = { requestId: randomUUID().slice(0, 8), served: false, started: Date.now() };
  const result = await serveClaudePoolRequest(options, state);
  if (!result.ok && !state.served) {
    // Closes the request in the log so a request where every member failed still reads as one line.
    for (const item of readSkips(options.skipped)) {
      recordPoolActivity({ target: 'claude', event: 'failed', providerId: item.providerId, modelId: item.modelId, requestId: state.requestId, reason: 'skipped: ' + item.reason });
    }
    recordPoolActivity({ target: 'claude', event: 'gave-up', providerId: 'pool', modelId: 'none', requestId: state.requestId, ms: Date.now() - state.started });
  }
  return result;
}

async function serveClaudePoolRequest(
  options: ClaudePoolOptions,
  state: { requestId: string; served: boolean; started: number },
): Promise<ClaudeServeResult> {
  const { pool, routes, request, limits, write, embargo, scope } = options;
  let owner = options.owner;
  let ownerFailed = false;
  if (!owner && embargo && scope) {
    const claim = embargo.claim(scope.value, scope.historyFingerprint);
    if (claim.kind !== 'owner') return claimRejection(claim.kind);
    owner = claim;
  }
  const failOwner = () => {
    if (owner?.kind !== 'owner') return;
    ownerFailed = true;
    owner.fail();
  };
  const releaseOwner = () => {
    if (owner?.kind === 'owner') owner.release();
  };
  // Which member answers is otherwise invisible: log each failed attempt and the member that served.
  let attemptedId: string | undefined;
  let attemptStarted = Date.now();
  const logServed = () => {
    const member = attemptedId ? poolRouteMember(attemptedId) : undefined;
    if (!member) return;
    state.served = true;
    // Members ahead of the answering one that were passed over (e.g. too large for their window), so the
    // log says why a preferred member did not answer.
    const order = pool.members.findIndex(item => item.providerId === member.providerId && item.modelId === member.modelId);
    for (const item of readSkips(options.skipped)) {
      const at = pool.members.findIndex(m => m.providerId === item.providerId && m.modelId === item.modelId);
      if (order >= 0 && at >= 0 && at < order) {
        recordPoolActivity({ target: 'claude', event: 'failed', providerId: item.providerId, modelId: item.modelId, requestId: state.requestId, reason: 'skipped: ' + item.reason });
      }
    }
    recordPoolActivity({ target: 'claude', event: 'served', ...member, requestId: state.requestId, ms: Date.now() - attemptStarted });
    options.trace?.(`pool answered: ${member.providerId}/${member.modelId} in ${((Date.now() - attemptStarted) / 1000).toFixed(1)}s`);
  };
  options.trace?.(`pool request: ${routes.length} eligible member(s): ${routes.map(route => `${route.member.providerId}/${route.member.modelId}`).join(', ') || 'none'}`);
  const dispatched = dispatchFreePool(pool, routes, {
    target: 'claude', tools: true, effort: request.effort, signal: request.signal,
  }, {
    limits, retryable: options.retryable ?? defaultRetryable,
    onAttempt: id => {
      attemptedId = id;
      attemptStarted = Date.now();
      const member = poolRouteMember(id);
      if (member) options.trace?.(`pool attempt: ${member.providerId}/${member.modelId}`);
    },
    onFailure: (id, error) => {
      const member = poolRouteMember(id);
      if (!member) return;
      const reason = describePoolFailure(error);
      const detail = reason.startsWith('simulated') ? undefined : poolErrorDetail(error);
      recordPoolActivity({ target: 'claude', event: 'failed', ...member, requestId: state.requestId, reason, ...(detail ? { detail } : {}), ms: Date.now() - attemptStarted });
      options.trace?.(`pool failed: ${member.providerId}/${member.modelId} (${reason}) after ${((Date.now() - attemptStarted) / 1000).toFixed(1)}s${detail ? ': ' + detail : ''}`);
    },
  });
  const parts = trackClaudePoolSignatures(request.toolsDisabled ? withoutToolCalls(dispatched) : dispatched, () => attemptedId);
  let committed = false;
  try {
    if (!request.stream) {
      const message = await collectMessage(parts, request.modelId, request.maxOutputBytes ?? 65536);
      logServed();
      releaseOwner();
      return { ok: true, message };
    }
    if (!write) throw new Error('stream-write-sink-required');
    let sawError = false;
    try {
      await writeAnthropicStream(parts as Parameters<typeof writeAnthropicStream>[0], request.modelId, chunk => {
        if (chunk.startsWith('event: error\n')) {
          sawError = true;
          if (!committed) return; // the caller still owns the HTTP error
        }
        if (chunk.startsWith('event: message_start') || chunk.startsWith('event: content_block')) committed = true;
        write(chunk);
      }, undefined, request.estimatedInputTokens ?? 0);
    } catch (error) {
      const mapped = protocolStatus(error);
      if (!committed || request.signal.aborted) {
        // Nothing reached the client, or the caller left: an identical retry is safe (cooldowns make it
        // fail fast on the same members). A deliberate retry must not inherit a post-commit failure entry.
        releaseOwner();
        return { ok: false, ...mapped, committed };
      }
      // Record the post-commit failure before the error write: a socket that throws again must not
      // leave the identical retry unblocked.
      failOwner();
      if (!sawError) write(sseError(mapped.error));
      return { ok: false, ...mapped, committed: true };
    }
    if (sawError) {
      // A cancellation is the caller leaving, not a provider verdict: let a deliberate retry run.
      if (request.signal.aborted || !committed) releaseOwner();
      else failOwner();
      return { ok: false, status: 502, committed, error: { type: 'api_error', message:
        committed ? 'Provider failed after response commitment' : 'Provider failed before response commitment' } };
    }
    logServed();
    releaseOwner();
    return { ok: true };
  } catch (error) {
    // A failed post-commit write already recorded the embargo; releasing here would erase it.
    if (!ownerFailed) releaseOwner();
    return { ok: false, ...protocolStatus(error), committed };
  }
}

/**
 * Shared Claude runtime. Translation and tool formatting reuse the SDK adapter;
 * Claude Code owns the tool loop, and no tool ever executes inside Relay.
 */
export class ClaudePoolRuntime {
  /** Duplicate-request ownership for this process; production wiring lives here, not in tests. */
  private readonly embargo = new ClaudeHistoryEmbargo();

  constructor(
    private readonly pool: FreePoolPreferences,
    private readonly prepare: (
      body: Record<string, unknown>,
      signal: AbortSignal,
      sessionId?: string,
      onSkip?: (member: { providerId: string; modelId: string }, reason: string) => void,
    ) => Promise<DispatchRoute[]>,
    private readonly limits: PoolLimits = DEFAULT_POOL_LIMITS,
  ) {}

  async serve(
    body: Record<string, unknown>,
    write: (chunk: string) => void,
    signal: AbortSignal,
    sessionId?: string,
    trace?: (line: string) => void,
  ): Promise<ClaudeServeResult> {
    // A coarse duplicate suppressor keyed by the client session and the full request body. It is not
    // turn identity: an identical request already in flight must not prepare or open a second call.
    // Without a client session id the fallback is this runtime instance, so only identical histories
    // in this process coalesce.
    const scope = {
      value: sessionId ? 'claude-session:' + sessionId : 'claude-pool:no-session',
      historyFingerprint: requestFingerprint(body),
    };
    const claim = this.embargo.claim(scope.value, scope.historyFingerprint);
    if (claim.kind !== 'owner') return claimRejection(claim.kind);
    if (signal.aborted) {
      claim.release();
      throw signal.reason ?? new Error('request aborted');
    }
    const onAbort = () => claim.release();
    signal.addEventListener('abort', onAbort, { once: true });
    const skips: Array<{ providerId: string; modelId: string; reason: string }> = [];
    let routes: DispatchRoute[];
    try {
      routes = await this.prepare(body, signal, sessionId, (member, reason) => skips.push({ ...member, reason }));
    } catch (error) {
      // Preparation never reaches a provider, so an abandoned attempt must not embargo the request.
      claim.release();
      throw error;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
    if (signal.aborted) {
      claim.release();
      throw signal.reason ?? new Error('request aborted');
    }
    let fresh: ClaudeSkips | undefined;
    const skipped = () => (fresh ??= this.newSkips(skips));
    // Effort was resolved per member while preparing routes (verified level sent, otherwise omitted),
    // so admission must not re-reject members for an effort that was deliberately not sent.
    const effort = 'auto';
    return serveClaudePool({
      pool: this.pool,
      routes,
      owner: claim,
      request: {
        modelId: String(body.model ?? CLAUDE_POOL_MODEL_ID),
        stream: body.stream === true,
        toolsDisabled: (body.tool_choice as { type?: string } | undefined)?.type === 'none',
        signal,
        effort,
      },
      limits: this.limits,
      write,
      trace,
      skipped,
      retryable: retryPoolFailure,
    });
  }

  /** Last skip reason shown per member: a skip is logged when it starts or changes, not on every request. */
  private readonly lastSkip = new Map<string, string>();

  private newSkips(skips: ReadonlyArray<{ providerId: string; modelId: string; reason: string }>) {
    const now = new Set<string>();
    const fresh: Array<{ providerId: string; modelId: string; reason: string }> = [];
    for (const item of skips) {
      const key = item.providerId + '/' + item.modelId;
      now.add(key);
      // A cooldown already has its own failure entry from when the member failed.
      if (item.reason.startsWith('cooling down')) continue;
      if (this.lastSkip.get(key) !== item.reason) fresh.push(item);
      this.lastSkip.set(key, item.reason);
    }
    for (const key of [...this.lastSkip.keys()]) if (!now.has(key)) this.lastSkip.delete(key);
    return fresh;
  }
}
