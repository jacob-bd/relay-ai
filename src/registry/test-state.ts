import { isDeepStrictEqual } from 'node:util';
import { poolEndpointRevision } from '../pool/capabilities.js';
import type { FavoriteModel } from '../types.js';
import { loadRegistry } from './io.js';
import { cachedModelToLocal } from './materialize.js';
import { getProviderModels } from './provider-models.js';
import type { RegistryProvider } from './types.js';

/** Snapshot only the tested endpoint and its last result. Context measurements
 * and display edits must not invalidate a test. No credentials are resolved. */
export function modelTestGuard({ providerId, modelId }: FavoriteModel, initial?: RegistryProvider[]) {
  function read(providers = loadRegistry(undefined, { persist: false }).providers) {
    const provider = providers.find(p => p.id === providerId);
    if (!provider) return; // Catalog-only providers have no local test log.
    if (!provider.enabled) return null;
    const cached = getProviderModels(provider).find(m => m.id === modelId);
    const model = cached && cachedModelToLocal(cached, provider);
    const revision = model?.npm ? poolEndpointRevision({
      providerId, authRef: provider.authRef, npm: model.npm, baseURL: model.apiBaseUrl,
      upstreamModelId: model.upstreamModelId, headers: provider.api.headers,
    }) : undefined;
    return { revision, result: provider.modelTestResults?.[modelId] };
  }
  const before = read(initial);
  return (revision?: string, latest?: RegistryProvider[]) => before !== null
    && (!revision || !before?.revision || revision === before.revision)
    && isDeepStrictEqual(before, read(latest));
}
