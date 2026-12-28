// src/core/pool-model.ts — the Relay Free Pool as one Core model.
//
// `listRelayModels()` lists "Relay Free Pool" and `createRelayModel('relay-free-pool::relay-free-pool')` returns a
// LanguageModel that tries the pool's members in the user's priority order, with the same eligibility, cooldown,
// disabled-member and failover rules the CLI launchers use (src/pool). Everything is read per call, never cached,
// so a pool edit in `relay-ai ui` takes effect without restarting the host.

import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type {
  LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4GenerateResult, LanguageModelV4StreamPart,
} from '@ai-sdk/provider';
import type { LanguageModel } from 'ai';
import { readCorePreferences } from '../config.js';
import { resolveProviderOAuthProviderData } from '../env.js';
import { isProviderKind } from '../registry/provider-kind.js';
import { copilotPlanTier, filterCachedCopilotModels, type CopilotPlanTier } from '../registry/copilot-models.js';
import { poolFreeStatus } from '../free-models.js';
import { materializeRegistry } from '../registry/materialize.js';
import type { ProviderRegistry } from '../registry/types.js';
import { sameProviderTarget } from '../registry/validate.js';
import { PoolAttemptError, type PoolEvent, MAX_POOL_ATTEMPTS } from '../pool/attempt.js';
import { currentPoolReceipt, poolEndpointRevision } from '../pool/capabilities.js';
import { poolCatalogEntry } from '../pool/catalog.js';
import { poolRequestFitsWindow } from '../pool/context.js';
import { poolRouteKey } from '../pool/continuation.js';
import { DEFAULT_POOL_LIMITS } from '../pool/codex-runtime.js';
import { dispatchFreePool, type DispatchRoute } from '../pool/dispatch.js';
import { describePoolFailure, poolRouteMember, recordPoolActivity } from '../pool/activity.js';
import { poolErrorDetail } from '../pool/diagnostic.js';
import { retryPoolFailure } from '../pool/errors.js';
import { lazyPoolRoute } from '../pool/lazy-route.js';
import { parseFreePool, sameMember } from '../pool/membership.js';
import { poolOutputCap } from '../pool/output-limit.js';
import { PoolHealthStore, poolAccountScope, poolEndpointScope } from '../pool/health.js';
import { poolRouteFromStream } from '../pool/sdk-route.js';
import { PoolSessionRoutes } from '../pool/session.js';
import { POOL_MAX_TOOLS } from '../pool/codex-prepare.js';
import { poolRoutingProblem } from '../pool/verify.js';
import type { FreePoolPreferences, LocalProvider, PoolCapabilityReceipt } from '../types.js';
import { loadCoreRegistry } from './catalog.js';
import { RelayCoreError, isRelayCoreError } from './errors.js';
import { isRelayReasoningLevel } from './reasoning.js';
import type { CreateRelayModelOptions, RelayModelDescriptor, RelayReasoningLevel, RelayRouteId } from './types.js';

export const RELAY_POOL_PROVIDER_ID = 'relay-free-pool';
export const RELAY_POOL_MODEL_ID = 'relay-free-pool';
export const RELAY_POOL_ROUTE_ID = `${RELAY_POOL_PROVIDER_ID}::${RELAY_POOL_MODEL_ID}` as RelayRouteId;

/** Provider-metadata namespace that records which member produced a part, so its signatures never reach another. */
const ORIGIN_NAMESPACE = 'relay-pool';
/** Carries the untouched spec stream part through the coordinator (a symbol, so it is not counted or serialized). */
const RAW = Symbol('relay-pool-raw-part');

/** Placeholder only: catalog and eligibility never need the real credential, which the member model resolves itself. */
const NO_CREDENTIAL_NEEDED = () => 'relay-core-pool';

interface PoolState {
  registry: ProviderRegistry;
  pool: FreePoolPreferences;
  providers: LocalProvider[];
  copilotPlans?: ReadonlyMap<string, CopilotPlanTier>;
}

/** Pool settings plus the pool members' providers, read fresh and without touching any credential. */
export function loadPoolState(
  registryPath?: string,
  copilotPlans?: ReadonlyMap<string, CopilotPlanTier>,
  ignoreEnabled = false,
  only?: ServableMember,
): PoolState | undefined {
  let pool: FreePoolPreferences;
  try {
    pool = parseFreePool(readCorePreferences().freePool);
  } catch {
    return undefined;
  }
  if (only) pool.members = pool.members.filter(member => sameMember(member, only.member));
  if ((!ignoreEnabled && pool.enabled !== true) || pool.members.length === 0) return undefined;
  const ids = new Set(pool.members.map(member => member.providerId));
  const registry = loadCoreRegistry(registryPath);
  const trimmed = {
    ...registry,
    providers: registry.providers.filter(provider => ids.has(provider.id)).map(provider => {
      // A lazy attempt needs only its own registry row, including a possible manual override.
      if (only) {
        const id = only.model.registryModelId ?? only.model.id;
        const cache = provider.modelsCache;
        provider = {
          ...provider,
          modelsCache: cache && { ...cache, models: cache.models.filter(m => m.id === id) },
          manualModels: provider.manualModels?.filter(m => m.id === id),
        };
      }
      // Never apply a plan read from another credential, even if the provider id was reused.
      if (!copilotPlans || !isProviderKind(provider.id, 'github-copilot') || !provider.modelsCache) return provider;
      const tier = copilotPlans.get(provider.authRef);
      if (!tier) return { ...provider, enabled: false };
      return { ...provider, modelsCache: { ...provider.modelsCache,
        models: filterCachedCopilotModels(provider.modelsCache.models, tier) } };
    }),
  };
  // Same agent the other SDK-driven surfaces use, so a member's endpoint revision matches its saved Test.
  return { pool, registry: trimmed, copilotPlans, providers: materializeRegistry(trimmed, NO_CREDENTIAL_NEEDED, { agent: 'codex' }) };
}

/** The state a real request judges members by: Copilot's plan is read (only for Copilot members), nothing else. */
export async function loadPoolStateForCall(ignoreEnabled = false): Promise<PoolState | undefined> {
  const first = loadPoolState(undefined, undefined, ignoreEnabled);
  if (!first) return undefined;
  const plans = new Map<string, CopilotPlanTier>();
  for (const provider of first.registry.providers) {
    if (!provider.enabled || !isProviderKind(provider.id, 'github-copilot') || plans.has(provider.authRef)) continue;
    try { plans.set(provider.authRef, copilotPlanTier(await resolveProviderOAuthProviderData(provider.authRef))); }
    catch { plans.set(provider.authRef, 'unknown'); }
  }
  return plans.size ? loadPoolState(undefined, plans, ignoreEnabled) : first;
}

interface ServableMember {
  member: { providerId: string; modelId: string };
  provider: LocalProvider;
  model: LocalProvider['models'][number];
  revision: string;
  receipt: PoolCapabilityReceipt;
  /** `provider::model` route id Core builds the member's own model from. */
  routeId: RelayRouteId;
}

export function servableMembers(state: Pick<PoolState, 'pool' | 'providers'>, now: number, planKnown = true): ServableMember[] {
  const found: ServableMember[] = [];
  for (const member of state.pool.members) {
    const provider = state.providers.find(item => item.id === member.providerId);
    const model = provider?.models.find(item => item.id === member.modelId);
    if (!provider || !model || !model.npm || model.modelFormat === 'cloud-code') continue;
    // Without the plan (a credential-free listing) a Copilot member rests on its saved Test result, which
    // was only possible while the model was verified free; a real request re-checks it with the plan.
    const planPending = !planKnown && isProviderKind(provider.id, 'github-copilot');
    if (!planPending && poolFreeStatus({ model, providerId: provider.id }) !== 'verified_free') continue;
    if (!planPending && poolRoutingProblem(provider, model)) continue;
    const revision = poolEndpointRevision({
      providerId: provider.id, authRef: provider.authRef, npm: model.npm,
      baseURL: model.apiBaseUrl, upstreamModelId: model.upstreamModelId, headers: provider.headers,
    });
    const receipt = currentPoolReceipt(state.pool.receipts, member, revision, now, model);
    if (!receipt || !receipt.billingSafe || !receipt.targets.includes('core')) continue;
    found.push({ member, provider, model, revision, receipt, routeId: `${provider.id}::${model.registryModelId ?? model.id}` });
  }
  return found;
}

/** Levels every servable member verified, in the order the first one lists them. */
function commonEffortLevels(members: readonly ServableMember[]): RelayReasoningLevel[] {
  if (!members.length) return [];
  return members[0]!.receipt.effortLevels
    .filter(level => members.every(item => item.receipt.effortLevels.includes(level)))
    .filter(isRelayReasoningLevel);
}

function checkReasoning(members: readonly ServableMember[], level?: RelayReasoningLevel): void {
  if (level === undefined) return;
  const levels = commonEffortLevels(members);
  if (!levels.includes(level)) {
    throw new RelayCoreError(
      'UNSUPPORTED_REASONING_LEVEL',
      `Relay Free Pool cannot apply reasoning level "${level}": every member must have verified it (verified by all: ${levels.join(', ') || 'none'}).`,
      { routeId: RELAY_POOL_ROUTE_ID },
    );
  }
}

/**
 * The catalog row for the pool, or undefined when it is not enabled or no member can serve Core.
 * Credential-free and read-only. Cooldowns never hide it, so it does not appear and disappear in a picker.
 */
export function relayPoolDescriptor(now = Date.now(), registryPath?: string): RelayModelDescriptor | undefined {
  const state = loadPoolState(registryPath);
  if (!state) return undefined;
  const members = servableMembers(state, now, false);
  const entry = poolCatalogEntry(state.pool, members.map(item => item.receipt), 'core', now);
  if (!entry) return undefined;
  const levels = commonEffortLevels(members);
  return {
    routeId: RELAY_POOL_ROUTE_ID,
    providerId: RELAY_POOL_PROVIDER_ID,
    providerName: 'Relay Free Pool',
    providerShortName: 'Free Pool',
    modelId: RELAY_POOL_MODEL_ID,
    upstreamModelId: RELAY_POOL_MODEL_ID,
    displayName: 'Relay Free Pool',
    authType: 'none',
    favorite: false,
    contextWindow: entry.context_window,
    pricing: { input: 0, output: 0 },
    capabilities: {
      tools: 'unknown',
      vision: 'unknown',
      reasoning: levels.length ? 'adjustable' : 'unknown',
      ...(levels.length ? { reasoningLevels: levels } : {}),
    },
  };
}

type Part = LanguageModelV4StreamPart;
type Providers = Record<string, Record<string, unknown>>;

/** Adds the producing member to any provider metadata a part already carries. */
export function tagPart<T extends { providerMetadata?: Providers }>(part: T, key: string): T {
  if (!part.providerMetadata || Object.keys(part.providerMetadata).length === 0) return part;
  return { ...part, providerMetadata: { ...part.providerMetadata, [ORIGIN_NAMESPACE]: { route: key } } };
}

/**
 * A member only receives provider state (signatures, item ids) it produced itself. Anything from another member,
 * or with no recorded origin, is dropped: a foreign signature is rejected by most providers.
 */
export function isolateHistory(prompt: LanguageModelV4CallOptions['prompt'], key: string): LanguageModelV4CallOptions['prompt'] {
  return prompt.map(message => {
    if (message.role !== 'assistant' || !Array.isArray(message.content)) return message;
    return {
      ...message,
      content: message.content.map(part => {
        const options = (part as { providerOptions?: Providers }).providerOptions;
        if (!options) return part;
        const { providerOptions: _drop, ...clean } = part as unknown as { providerOptions?: Providers } & Record<string, unknown>;
        const origin = (options[ORIGIN_NAMESPACE] as { route?: string } | undefined)?.route;
        if (origin !== key) return clean as unknown as typeof part;
        const { [ORIGIN_NAMESPACE]: _tag, ...own } = options;
        return (Object.keys(own).length ? { ...clean, providerOptions: own } : clean) as unknown as typeof part;
      }),
    } as typeof message;
  });
}

const EFFORT_CLAIM_KEYS = new Set([
  'effort', 'reasoningEffort', 'reasoning_effort', 'thinkingLevel', 'thinkingBudget',
  'thinking_budget', 'effortLevel', 'budget_tokens',
]);

/** Drops per-call keys that claim a reasoning level: a member runs only a level its own Test verified. */
function withoutEffortClaims(options: Providers | undefined): Providers | undefined {
  if (!options) return options;
  const strip = (value: unknown, depth: number): unknown => {
    if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 3) return value;
    return Object.fromEntries(Object.entries(value as Record<string, unknown>)
      .filter(([key]) => !EFFORT_CLAIM_KEYS.has(key))
      .map(([key, nested]) => [key, strip(nested, depth + 1)]));
  };
  return strip(options, 0) as Providers;
}

function finishReasonOf(part: Part): string | undefined {
  if (part.type !== 'finish') return undefined;
  const reason = (part as { finishReason?: unknown }).finishReason;
  return typeof reason === 'string' ? reason : (reason as { unified?: string } | undefined)?.unified;
}

/** The coordinator's own checks read `text` and a string `finishReason`; the original part rides along untouched. */
function toPoolEvent(part: Part, key: string): PoolEvent {
  const tagged = tagPart(part as Part & { providerMetadata?: Providers }, key);
  const event: PoolEvent = { ...(tagged as unknown as PoolEvent) };
  if (part.type === 'text-delta' || part.type === 'reasoning-delta') event.text = (part as { delta?: string }).delta;
  if (part.type === 'finish') event.finishReason = finishReasonOf(part);
  (event as unknown as Record<symbol, unknown>)[RAW] = tagged;
  return event;
}

function rawPart(event: PoolEvent): Part {
  return (event as unknown as Record<symbol, unknown>)[RAW] as Part;
}

function wrapPoolError(error: unknown): unknown {
  if (isRelayCoreError(error)) return error;
  if (error instanceof PoolAttemptError) {
    // Output already started: the member's own error is the honest one (it was never replayed elsewhere).
    if (error.committed) return error.cause ?? error;
    return new RelayCoreError(
      'PROVIDER_LOAD_FAILED',
      'All free pool members failed' + (error.cause ? ': ' + describePoolFailure(error.cause) : ''),
      { routeId: RELAY_POOL_ROUTE_ID, retryable: true, cause: error.cause ?? error },
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  if (message.startsWith('No eligible free pool members')) {
    return new RelayCoreError('UNSUPPORTED_MODEL', message, { routeId: RELAY_POOL_ROUTE_ID, retryable: true, cause: error });
  }
  return error;
}

/** Conversations stay on the member that last answered them (until it fails), across calls and model instances. */
const sessions = new PoolSessionRoutes();

type PoolOptions = CreateRelayModelOptions & { ignoreEnabled?: boolean };

interface BuildContext {
  options?: PoolOptions;
  state: PoolState;
  call: LanguageModelV4CallOptions;
  /** Always set: Go and Zen members require a session header, so a per-call id stands in when the host gave none. */
  sessionId: string;
  health: PoolHealthStore;
  requestId: string;
  now: number;
  onBuilt?: () => void;
}

/** Check only the member being attempted. Never redirect a prepared request to a new endpoint or account. */
function currentMemberRegistry(item: ServableMember, context: BuildContext): ProviderRegistry | undefined {
  const state = loadPoolState(undefined, context.state.copilotPlans, context.options?.ignoreEnabled === true, item);
  // A duplicate provider can be hidden during materialization but still win the raw registry lookup.
  if (!state || state.registry.providers.length !== 1) return undefined;
  const original = context.state.registry.providers.find(provider => provider.id === item.provider.id);
  if (!original || !sameProviderTarget(state.registry.providers[0]!, original)) return undefined;
  const [current] = servableMembers(state, Date.now());
  if (!current || current.routeId !== item.routeId || current.revision !== item.revision
    || current.model.useResponsesLite !== item.model.useResponsesLite
    || current.model.preferWebSockets !== item.model.preferWebSockets
    || !isDeepStrictEqual(current.receipt, item.receipt)) return undefined;
  return state.registry;
}

/** Import lazily because model.ts imports this file for the pool route. */
async function memberModel(item: ServableMember, context: BuildContext, signal: AbortSignal) {
  const { createRegistryModel } = await import('./model.js');
  signal.throwIfAborted();
  const registry = currentMemberRegistry(item, context);
  if (!registry) return undefined;
  return createRegistryModel(item.routeId, {
    sessionId: context.sessionId,
    ...(context.options?.onDebug ? { onDebug: context.options.onDebug } : {}),
    ...(context.options?.fetchImpl ? { fetchImpl: context.options.fetchImpl } : {}),
    ...(context.options?.reasoning !== undefined ? { reasoning: context.options.reasoning } : {}),
  }, registry);
}

function buildRoutes(members: readonly ServableMember[], context: BuildContext, skips: string[]): DispatchRoute[] {
  return members.map(item => {
    const key = poolRouteKey({ account: item.provider.id, endpointRevision: item.revision, model: item.model.id });
    const scopes = [poolEndpointScope(item.provider.id, item.revision, item.model.id)];
    const accountScopes = [poolAccountScope(item.provider.id)];
    const label = item.provider.id + '/' + item.model.id;
    return lazyPoolRoute({
      member: item.member, revision: item.revision, freeStatus: 'verified_free', catalogVerified: true,
      accessVerified: true, billingSafe: true, targets: item.receipt.targets, toolsVerified: item.receipt.tools,
      defaultEffortVerified: true, effortLevels: item.receipt.effortLevels, contextFits: true, contextVerified: true,
    }, async signal => {
      const gone = (reason: string) => { skips.push(label + ': ' + reason); return { skip: reason }; };
      const off = await context.health.disabledFor(scopes);
      if (off) return gone('DISABLED: ' + off.note + ' (run Test to re-enable)');
      const until = await context.health.cooldownFor({ id: item.revision, scopes: [...scopes, ...accountScopes] });
      if (until !== undefined && until > context.now) return gone('cooling down after a failure');

      const outputCap = poolOutputCap(item.provider.id, item.model.id, item.receipt.contextWindow);
      const asked = context.call.maxOutputTokens ?? outputCap;
      if (!Number.isSafeInteger(asked) || asked <= 0) return gone('invalid output limit');
      const requestedOutput = Math.min(asked, outputCap);
      const tools = context.call.tools && context.call.tools.length > POOL_MAX_TOOLS
        ? context.call.tools.slice(0, POOL_MAX_TOOLS) : context.call.tools;
      const prompt = isolateHistory(context.call.prompt, key);
      if (!poolRequestFitsWindow({ prompt, tools }, item.receipt.contextWindow, requestedOutput).fits) {
        return gone('request too large for its context window');
      }

      let model: Awaited<ReturnType<typeof memberModel>>;
      try {
        model = await memberModel(item, context, signal);
        if (!model) return gone('member or saved Test changed');
      } catch (error) {
        if (isRelayCoreError(error) && (error.code === 'CREDENTIAL_UNAVAILABLE' || error.code === 'OAUTH_REFRESH_FAILED')) {
          return gone('no credential');
        }
        return gone('could not be prepared: ' + (error instanceof Error ? error.message : String(error)));
      }
      if (typeof model === 'string' || typeof (model as LanguageModelV4).doStream !== 'function') {
        return gone('could not be prepared: unsupported model object');
      }
      context.onBuilt?.();
      const member = model as LanguageModelV4;
      return {
        route: poolRouteFromStream({
          member: item.member, revision: item.revision, freeStatus: 'verified_free', catalogVerified: true,
          accessVerified: true, billingSafe: true, targets: item.receipt.targets, toolsVerified: item.receipt.tools,
          defaultEffortVerified: true, effortLevels: item.receipt.effortLevels, contextFits: true, contextVerified: true,
        }, abortSignal => {
          const source = (async () => (await member.doStream({
            ...context.call,
            prompt,
            tools,
            maxOutputTokens: requestedOutput,
            providerOptions: withoutEffortClaims(context.call.providerOptions as Providers | undefined) as never,
            abortSignal,
          })).stream)();
          return (async function* () {
            const reader = (await source).getReader();
            try {
              while (true) {
                const { done, value } = await reader.read();
                if (done) return;
                yield toPoolEvent(value, key);
              }
            } finally {
              await reader.cancel().catch(() => {});
            }
          })();
        }, { store: context.health, scopes, accountScopes }, () => currentMemberRegistry(item, context) !== undefined),
      };
    });
  });
}

/** Runs one call through the shared coordinator and yields the members' spec stream parts. */
async function* runPool(
  options: PoolOptions | undefined,
  call: LanguageModelV4CallOptions,
): AsyncGenerator<Part> {
  const signal = call.abortSignal ?? new AbortController().signal;
  signal.throwIfAborted();
  const state = await loadPoolStateForCall(options?.ignoreEnabled === true);
  signal.throwIfAborted();
  if (!state) {
    throw new RelayCoreError('UNSUPPORTED_MODEL', 'Relay Free Pool is not enabled or has no members — set it up with `relay-ai pool` or relay-ai ui.', { routeId: RELAY_POOL_ROUTE_ID });
  }
  const now = Date.now();
  const members = servableMembers(state, now);
  if (members.length) checkReasoning(members, options?.reasoning);
  const skips: string[] = [];
  const requestId = randomUUID().slice(0, 8);
  const started = { at: Date.now() };
  let answering: string | undefined;
  const routes = buildRoutes(members, {
    options, state, call, requestId, now, health: new PoolHealthStore(),
    // A host-supplied conversation id is kept; otherwise Go/Zen members still get a header for this call.
    sessionId: options?.sessionId ?? randomUUID(),
  }, skips);
  const hasTools = Boolean(call.tools?.length);
  const events = dispatchFreePool(state.pool, routes, {
    target: 'core', tools: hasTools, effort: options?.reasoning ?? 'auto', signal,
    ...(options?.sessionId ? { conversationScope: options.sessionId } : {}),
  }, {
    limits: { ...DEFAULT_POOL_LIMITS, attempts: MAX_POOL_ATTEMPTS },
    sessions, retryable: retryPoolFailure,
    onAttempt: id => { answering = id; started.at = Date.now(); },
    onFailure: (id, error) => {
      const member = poolRouteMember(id);
      if (!member) return;
      const reason = describePoolFailure(error);
      const detail = reason.startsWith('simulated') ? undefined : poolErrorDetail(error);
      recordPoolActivity({ target: 'core', event: 'failed', ...member, requestId, reason, ...(detail ? { detail } : {}), ms: Date.now() - started.at });
    },
  });
  let served = false;
  const hosted = new Set<string>();
  try {
    for await (const event of events) {
      if (event.type === 'finish') served = true;
      const part = rawPart(event);
      if (part.type === 'tool-input-start' && part.providerExecuted) hosted.add(part.id);
      // Core callers can supply executable SDK tools. Preserve the provider's
      // ownership before the host SDK sees either the stream or the collected call.
      yield part.type === 'tool-call' && hosted.has(part.toolCallId)
        ? { ...part, providerExecuted: true } : part;
    }
  } catch (error) {
    if (!signal.aborted) {
      for (const line of skips) {
        const [member, ...reason] = line.split(': ');
        const [providerId, ...model] = (member ?? '').split('/');
        recordPoolActivity({ target: 'core', event: 'failed', providerId: providerId ?? 'pool', modelId: model.join('/') || 'none', requestId, reason: 'skipped: ' + reason.join(': ') });
      }
      recordPoolActivity({ target: 'core', event: 'gave-up', providerId: 'pool', modelId: 'none', requestId, ms: Date.now() - started.at });
    }
    throw wrapPoolError(error);
  }
  const answered = answering ? poolRouteMember(answering) : undefined;
  if (served && answered) recordPoolActivity({ target: 'core', event: 'served', ...answered, requestId, ms: Date.now() - started.at });
}

/** Collects a pool stream into one non-streaming result. */
async function generateFromStream(parts: AsyncIterable<Part>): Promise<LanguageModelV4GenerateResult> {
  const content: LanguageModelV4GenerateResult['content'] = [];
  type Block = Extract<typeof content[number], { type: 'text' | 'reasoning' }>;
  const active = { text: new Map<string, Block>(), reasoning: new Map<string, Block>() };
  let warnings: LanguageModelV4GenerateResult['warnings'] = [];
  // The coordinator rejects streams without a valid finish. Drain it fully so it records success.
  let finish!: Extract<Part, { type: 'finish' }>;
  for await (const part of parts) {
    switch (part.type) {
      case 'stream-start': warnings = part.warnings; break;
      case 'text-start': case 'text-delta': case 'text-end':
      case 'reasoning-start': case 'reasoning-delta': case 'reasoning-end': {
        const type = part.type.startsWith('text-') ? 'text' : 'reasoning';
        const ending = part.type === 'text-end' || part.type === 'reasoning-end';
        const existing = active[type].get(part.id);
        if (!existing && ending && !part.providerMetadata) break;
        const block: Block = existing ?? { type, text: '' };
        if (!existing) {
          // Reserve the first position even when the provider omits the start or interleaves other parts.
          content.push(block);
          active[type].set(part.id, block);
        }
        if ('delta' in part) block.text += part.delta ?? '';
        if (part.providerMetadata) block.providerMetadata = part.providerMetadata;
        if (ending) active[type].delete(part.id);
        break;
      }
      case 'tool-result':
        if (!part.preliminary) content.push(part);
        break;
      case 'tool-call': case 'tool-approval-request': case 'custom':
      case 'file': case 'reasoning-file': case 'source':
        content.push(part);
        break;
      case 'finish': finish = part; break;
      default: break;
    }
  }
  const { finishReason, usage, providerMetadata } = finish;
  return {
    content, finishReason, usage, warnings,
    ...(providerMetadata ? { providerMetadata } : {}),
  };
}

/** The pool as a LanguageModel. Pool settings are read on every call. */
export function createRelayPoolModel(options?: PoolOptions): LanguageModel {
  const state = loadPoolState(undefined, undefined, options?.ignoreEnabled === true);
  const members = state ? servableMembers(state, Date.now(), false) : [];
  if (!state || members.length === 0) {
    throw new RelayCoreError('UNSUPPORTED_MODEL', 'Relay Free Pool is not enabled or has no usable members — set it up with `relay-ai pool` or relay-ai ui.', { routeId: RELAY_POOL_ROUTE_ID });
  }
  checkReasoning(members, options?.reasoning);
  const model: LanguageModelV4 = {
    specificationVersion: 'v4',
    provider: 'relay',
    modelId: RELAY_POOL_MODEL_ID,
    supportedUrls: {},
    async doStream(call) {
      const iterator = runPool(options, call)[Symbol.asyncIterator]();
      // Pull the first part now so a pool that cannot answer rejects the call instead of returning a dead stream.
      const first = await iterator.next();
      const stream = new ReadableStream<Part>({
        async start(controller) {
          if (!first.done) controller.enqueue(first.value);
          else controller.close();
        },
        async pull(controller) {
          try {
            const next = await iterator.next();
            if (next.done) controller.close();
            else controller.enqueue(next.value);
          } catch (error) {
            controller.error(error);
          }
        },
        async cancel() { await iterator.return?.(undefined); },
      });
      return { stream };
    },
    async doGenerate(call) {
      const result = await generateFromStream({ [Symbol.asyncIterator]: () => runPool(options, call) });
      return result;
    },
  };
  return model;
}
