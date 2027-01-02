import { isDeepStrictEqual } from 'node:util';
import { isFreeStatus, poolFreeStatus } from '../free-models.js';
import { poolModelRevision } from '../pool/capabilities.js';
import type { FavoriteModel } from '../types.js';
import { recordModelTestResult } from './crud.js';
import { isFreeCopilotModel } from './copilot-models.js';
import { customEndpointKind } from './custom-endpoint.js';
import { loadRegistry } from './io.js';
import { cachedModelToLocal } from './materialize.js';
import { buildPricingIndex, enrichModelsForProviderPricing, loadPricingCache } from './pricing.js';
import { providerModelsById } from './provider-models.js';
import type { CachedModel, ModelTestResult, RegistryProvider } from './types.js';
import { sameProviderTarget } from './validate.js';

// Match the launch catalog. A zero saved from a feed may have expired since
// discovery, even if nobody has modified the registry itself.
function currentFreeStatus(provider: RegistryProvider, cached: CachedModel) {
  if (cached.userMarkedFree || cached.localEndpoint) return 'verified_free';
  const [model] = enrichModelsForProviderPricing([cached], buildPricingIndex(loadPricingCache()), provider.templateId, provider.id);
  return poolFreeStatus({ model: model!, providerId: provider.id, templateId: provider.templateId });
}

/** CLI and UI ordinary Tests publish the same verdict before yielding to pool work.
 * Persist only the display fields, never the provider response or failure object. */
export function recordCompletedTest(
  member: FavoriteModel, result: Omit<ModelTestResult, 'at'>, context?: { measured?: number },
): void {
  const measured = context?.measured && context.measured > 0 ? context.measured : undefined;
  try {
    recordModelTestResult(member.providerId, member.modelId, result.ok ? {
      ok: true, latencyMs: result.latencyMs, toolsPassed: result.toolsPassed,
      ...(context ? { contextConfirmed: measured !== undefined } : {}),
      ...(measured ? { contextWindow: measured } : {}),
    } : {
      ok: false,
      ...(result.error ? { error: result.error } : {}),
      ...(result.transient ? { transient: true } : {}),
    });
  } catch { /* a logging failure must never fail the Test */ }
}

function readModelState(
  { providerId, modelId }: FavoriteModel, providers = loadRegistry(undefined, { persist: false }).providers,
) {
  const provider = providers.find(p => p.id === providerId);
  if (!provider) return; // Catalog-only providers have no local test log.
  const cached = providerModelsById(provider).get(modelId);
  const model = cached && cachedModelToLocal(cached, provider, undefined, 'codex');
  const revision = model?.npm ? poolModelRevision({
    id: providerId, authRef: provider.authRef, authType: provider.authType, headers: provider.api.headers,
  }, model) : undefined;
  return {
    provider, row: cached?.id, revision, result: provider.modelTestResults?.[modelId],
    eligibility: {
      enabled: provider.enabled,
      free: cached && currentFreeStatus(provider, cached),
      legacyCopilot: cached?.freeStatus === undefined && cached?.isFree === undefined && isFreeCopilotModel(providerId, modelId),
      marked: model?.userMarkedFree === true,
      hidden: cached && provider.hiddenModelIds?.includes(cached.id) === true,
    },
    window: model?.contextWindow, estimated: model?.contextWindowEstimated === true,
  };
}

function verifiedForPool(state: NonNullable<ReturnType<typeof readModelState>>): boolean {
  // Old Copilot rows carry no flag. The plan check already ran when the catalog was loaded.
  return state.eligibility.free === 'verified_free'
    || (state.eligibility.free === 'unknown' && state.eligibility.legacyCopilot);
}

/** A launch can outlive a price change. Recheck the attempted member without resolving any credentials. */
export function stillFreeForPool(member: FavoriteModel, revision: string): boolean {
  const state = readModelState(member);
  return !!state && state.revision === revision && state.eligibility.enabled
    && !state.eligibility.hidden && verifiedForPool(state);
}

/** A completed failure retires evidence for the same endpoint even after an
 * eligibility edit. New probes also need unchanged access, and pool success
 * must still describe the current context size. No credentials are resolved. */
export function modelTestGuard(member: FavoriteModel, initial?: RegistryProvider[]) {
  const before = readModelState(member, initial);
  const matches = (scope: 'result' | 'probe' | 'pool' | 'retire') => (revision?: string, latest?: RegistryProvider[]) => {
    // Only an already completed no-tools result can arrive for publication
    // after disablement. A Test started disabled never reached the provider.
    if (scope !== 'retire' && before?.provider.enabled === false) return false;
    if (revision && before?.revision && revision !== before.revision) return false;
    const after = readModelState(member, latest);
    if (!before || !after) return before === after;
    if (!sameProviderTarget(before.provider, after.provider) || before.row !== after.row) return false;
    if (before.revision !== after.revision || !isDeepStrictEqual(before.result, after.result)) return false;
    if (scope === 'result' || scope === 'retire') return true;
    if (!isDeepStrictEqual(before.eligibility, after.eligibility)) return false;
    // A pool catalog (identified by its endpoint revision) may predate both
    // reads, e.g. for the last member of a bulk check.
    if (scope === 'pool' && revision && after.revision && !verifiedForPool(after)) return false;
    return scope === 'probe' || (before.window === after.window && before.estimated === after.estimated);
  };
  const canVerify = matches('pool');
  // Two equal snapshots can both be paid. Require positive authorization at
  // capture, then check the target and eligibility again before dispatch.
  const measureAllowed = !!before?.row && (!!customEndpointKind(before.provider) || isFreeStatus(before.eligibility.free));
  return {
    canRecord: matches('result'), canRetire: matches('retire'), canProbe: matches('probe'), canVerify,
    measureAllowed, canMeasure: () => measureAllowed && canVerify(),
  };
}
