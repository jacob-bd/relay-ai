import { isDeepStrictEqual } from 'node:util';
import { poolFreeStatus } from '../free-models.js';
import { poolEndpointRevision } from '../pool/capabilities.js';
import type { FavoriteModel } from '../types.js';
import { recordModelTestResult } from './crud.js';
import { loadRegistry } from './io.js';
import { cachedModelToLocal } from './materialize.js';
import { getProviderModels } from './provider-models.js';
import type { ModelTestResult, RegistryProvider } from './types.js';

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

/** Snapshot the tested endpoint, billing eligibility and last result. Context measurements
 * and display edits must not invalidate a test. No credentials are resolved. */
export function modelTestGuard({ providerId, modelId }: FavoriteModel, initial?: RegistryProvider[]) {
  function read(providers = loadRegistry(undefined, { persist: false }).providers) {
    const provider = providers.find(p => p.id === providerId);
    if (!provider) return; // Catalog-only providers have no local test log.
    if (!provider.enabled) return null;
    const cached = getProviderModels(provider).find(m => m.id === modelId
      || ((m.npm ?? provider.api.npm) === '@ai-sdk/google' && m.id === 'models/' + modelId));
    const model = cached && cachedModelToLocal(cached, provider, undefined, 'codex');
    const revision = model?.npm ? poolEndpointRevision({
      providerId, authRef: provider.authRef, npm: model.npm, baseURL: model.apiBaseUrl,
      upstreamModelId: model.upstreamModelId, headers: provider.api.headers,
    }) : undefined;
    return {
      revision, result: provider.modelTestResults?.[modelId],
      free: model && poolFreeStatus({ model, providerId }),
      marked: model?.userMarkedFree === true,
      hidden: cached && provider.hiddenModelIds?.includes(cached.id) === true,
    };
  }
  const before = read(initial);
  return (revision?: string, latest?: RegistryProvider[]) => before !== null
    && (!revision || !before?.revision || revision === before.revision)
    && isDeepStrictEqual(before, read(latest));
}
