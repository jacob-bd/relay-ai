import { isDeepStrictEqual } from 'node:util';
import { poolFreeStatus } from '../free-models.js';
import { poolEndpointRevision } from '../pool/capabilities.js';
import type { FavoriteModel } from '../types.js';
import { recordModelTestResult } from './crud.js';
import { customEndpointKind } from './custom-endpoint.js';
import { loadRegistry } from './io.js';
import { cachedModelToLocal } from './materialize.js';
import { buildPricingIndex, enrichModelsForProviderPricing, loadPricingCache } from './pricing.js';
import { providerModelsById } from './provider-models.js';
import type { CachedModel, ModelTestResult, RegistryProvider } from './types.js';

// Match the launch catalog. A zero saved from a feed may have expired since
// discovery, even if nobody has modified the registry itself.
function currentFreeStatus(provider: RegistryProvider, cached: CachedModel) {
  if (cached.userMarkedFree || cached.localEndpoint) return 'verified_free';
  const [model] = enrichModelsForProviderPricing([cached], buildPricingIndex(loadPricingCache()), provider.templateId, provider.id);
  return poolFreeStatus({ model: model!, providerId: provider.id, templateId: provider.templateId });
}

/** The context probe requests an oversized output. Paid built-ins must never receive it. */
export function allowsContextProbe(provider: RegistryProvider, model: CachedModel): boolean {
  return !!customEndpointKind(provider) || currentFreeStatus(provider, model) === 'verified_free';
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

/** A completed failure retires evidence for the same endpoint even after an
 * eligibility edit. New probes also need unchanged access, and pool success
 * must still describe the current context size. No credentials are resolved. */
export function modelTestGuard({ providerId, modelId }: FavoriteModel, initial?: RegistryProvider[]) {
  function read(providers = loadRegistry(undefined, { persist: false }).providers) {
    const provider = providers.find(p => p.id === providerId);
    if (!provider) return; // Catalog-only providers have no local test log.
    if (!provider.enabled) return null;
    const cached = providerModelsById(provider).get(modelId);
    const model = cached && cachedModelToLocal(cached, provider, undefined, 'codex');
    const revision = model?.npm ? poolEndpointRevision({
      providerId, authRef: provider.authRef, npm: model.npm, baseURL: model.apiBaseUrl,
      upstreamModelId: model.upstreamModelId, headers: provider.api.headers,
    }) : undefined;
    return {
      revision, result: provider.modelTestResults?.[modelId],
      eligibility: {
        template: provider.templateId,
        free: cached && currentFreeStatus(provider, cached),
        marked: model?.userMarkedFree === true,
        hidden: cached && provider.hiddenModelIds?.includes(cached.id) === true,
      },
      window: model?.contextWindow, estimated: model?.contextWindowEstimated === true,
    };
  }
  const before = read(initial);
  const matches = (scope: 'result' | 'probe' | 'pool') => (revision?: string, latest?: RegistryProvider[]) => {
    if (before === null || (revision && before?.revision && revision !== before.revision)) return false;
    const after = read(latest);
    if (!before || !after) return before === after;
    if (before.revision !== after.revision || !isDeepStrictEqual(before.result, after.result)) return false;
    if (scope === 'result') return true;
    if (!isDeepStrictEqual(before.eligibility, after.eligibility)) return false;
    // A pool catalog (identified by its endpoint revision) may predate both
    // reads, e.g. for the last member of a bulk check.
    if (scope === 'pool' && revision && after.revision && after.eligibility.free !== 'verified_free') return false;
    return scope === 'probe' || (before.window === after.window && before.estimated === after.estimated);
  };
  return { canRecord: matches('result'), canProbe: matches('probe'), canVerify: matches('pool') };
}
