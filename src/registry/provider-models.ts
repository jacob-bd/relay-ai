import type { CachedModel, ManualModel, RegistryProvider } from './types.js';
import { VERTEX_ANTHROPIC_NPM } from '../constants.js';
import { isVertexAnthropicProvider, vertexAnthropicCachedModels } from './vertex-anthropic.js';
import { isLocalEndpointUrl, isOllamaCloudModelId } from '../free-models.js';
import { stripGoogleModelPrefix } from './google-model-id.js';
import { providerKind } from './provider-kind.js';
import { shouldHideModel } from '../model-compatibility.js';

const MANUAL_MODEL_PACKAGES = new Set([
  '@ai-sdk/openai-compatible',
  '@ai-sdk/openai',
  '@ai-sdk/anthropic',
  '@openrouter/ai-sdk-provider',
  VERTEX_ANTHROPIC_NPM,
]);

export function supportsManualModels(provider: RegistryProvider): boolean {
  return provider.authType !== 'oauth'
    && !['zen', 'go', 'antigravity'].includes(provider.templateId)
    && MANUAL_MODEL_PACKAGES.has(provider.api.npm ?? '');
}

/** Smallest and largest context size Relay accepts from a user or a server. */
export const MIN_CONTEXT_WINDOW_OVERRIDE = 1_000;
export const MAX_CONTEXT_WINDOW_OVERRIDE = 100_000_000;

export function isValidContextWindow(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value)
    && value >= MIN_CONTEXT_WINDOW_OVERRIDE && value <= MAX_CONTEXT_WINDOW_OVERRIDE;
}

/** A typed or measured size replaces the catalog's size everywhere the model is read. */
function applyContextWindowOverrides(provider: RegistryProvider, models: CachedModel[]): CachedModel[] {
  const overrides = provider.contextWindowOverrides;
  if (!overrides) return models;
  return models.map(model => {
    const override = overrides[model.id];
    if (!override) return model;
    return {
      ...model,
      contextWindow: override.contextWindow,
      contextWindowSource: override.source === 'user' ? 'user' : 'provider',
    };
  });
}

// These SDKs select their own generation endpoint in provider-factory. A
// loopback catalog URL alone does not make a request to them local.
const SDK_OWNED_ENDPOINTS = new Set(['@ai-sdk/openai', '@ai-sdk/xai', '@ai-sdk/google', VERTEX_ANTHROPIC_NPM]);

/** Re-derive both overrides from the registry, never the discovery cache. */
function applyFreeMarks(provider: RegistryProvider, models: CachedModel[]): CachedModel[] {
  const ids = new Set(provider.freeModelIds ?? []);
  const ollama = provider.templateId === 'ollama' || providerKind(provider.id) === 'ollama';
  const localProvider = isLocalEndpointUrl(provider.api.url);
  return models.map(model => {
    const local = (model.apiUrl == null ? localProvider : isLocalEndpointUrl(model.apiUrl))
      && model.modelFormat !== 'cloud-code'
      && !SDK_OWNED_ENDPOINTS.has(model.npm ?? provider.api.npm ?? '')
      && !(ollama && (isOllamaCloudModelId(model.id) || isOllamaCloudModelId(model.upstreamModelId ?? '')));
    const marked = ids.has(model.id);
    if (!local && !marked && !model.localEndpoint && !model.userMarkedFree) return model;
    const { localEndpoint, userMarkedFree, ...cached } = model;
    return { ...cached, ...(marked ? { userMarkedFree: true } : {}), ...(local ? { localEndpoint: true } : {}) };
  });
}

/** Refresh owns modelsCache; the user's entries win collisions without duplicating IDs. */
export function getProviderModels(provider: RegistryProvider): CachedModel[] {
  const isVertex = isVertexAnthropicProvider(provider);
  const base = isVertex
    ? vertexAnthropicCachedModels()
    : (provider.modelsCache?.models ?? []);
  const models = new Map(base.map(model => [model.id, model]));
  if (supportsManualModels(provider)) {
    for (const model of provider.manualModels ?? []) {
      models.set(model.id, {
        ...model,
        ...(isVertex ? { npm: VERTEX_ANTHROPIC_NPM, family: 'claude', brand: 'Anthropic' } : {}),
        modelFormat: provider.api.npm === '@ai-sdk/anthropic' ? 'anthropic' : 'openai',
      });
    }
  }
  return applyFreeMarks(provider, applyContextWindowOverrides(provider, [...models.values()]));
}

/** Older Google caches retain models/ in the registry while launchers show
 * the bare id. Resolve both names to the stored row, preferring literal ids. */
export function providerModelsById(provider: RegistryProvider): Map<string, CachedModel> {
  const models = getProviderModels(provider);
  const byId = new Map(models.map(model => [model.id, model]));
  for (const model of models) {
    if ((model.npm ?? provider.api.npm) !== '@ai-sdk/google' || model.modelFormat === 'cloud-code') continue;
    const id = stripGoogleModelPrefix(model.id);
    if (id && !byId.has(id)) byId.set(id, model);
  }
  return byId;
}

/** Keep the raw discovery cache; agent browsing/counts exclude non-chat and blocked models. */
export function getAgentProviderModels(provider: RegistryProvider): CachedModel[] {
  return getProviderModels(provider).filter(model => !shouldHideModel({
    providerId: provider.id, modelId: model.id, agent: 'claude',
  }));
}

export const MODEL_DISPLAY_NAME_MAX_LENGTH = 200;

export function normalizeModelDisplayName(value: unknown): string | undefined {
  if (typeof value !== 'string' || /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(value)) return undefined;
  const name = value.trim();
  return name && name.length <= MODEL_DISPLAY_NAME_MAX_LENGTH ? name : undefined;
}

export function getModelDisplayNameOverride(provider: RegistryProvider, modelId: string): string | undefined {
  const names = provider.modelDisplayNameOverrides;
  return names && Object.hasOwn(names, modelId) ? names[modelId] : undefined;
}

export function modelIdError(value: unknown): string | undefined {
  if (typeof value !== 'string' || !value.trim()) return 'Model ID is required.';
  if (value.trim().length > 512 || /[\s\u0000-\u001f\u007f]/u.test(value.trim())) {
    return 'Model ID must be at most 512 characters with no whitespace or control characters.';
  }
}

export function contextWindowError(value: unknown): string | undefined {
  if (value !== undefined && (!Number.isSafeInteger(value) || Number(value) <= 0)) {
    return 'Context size must be a positive whole number of tokens, or left blank.';
  }
}

/** Explicitly pick stored fields: a manual entry cannot smuggle routing or credentials. */
export function parseManualModel(raw: unknown): ManualModel | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const m = raw as Record<string, unknown>;
  if (modelIdError(m.id) || typeof m.name !== 'string' || !m.name.trim()
    || m.name.length > 200 || m.source !== 'manual'
    || typeof m.validatedAt !== 'string' || !Number.isFinite(Date.parse(m.validatedAt))
    || contextWindowError(m.contextWindow)
    || (m.modelFormat !== 'openai' && m.modelFormat !== 'anthropic')) return undefined;
  return {
    id: (m.id as string).trim(), name: m.name.trim(), upstreamModelId: (m.id as string).trim(),
    modelFormat: m.modelFormat, source: 'manual', validatedAt: m.validatedAt,
    ...(m.contextWindow === undefined ? {} : { contextWindow: m.contextWindow as number, contextWindowSource: 'user' }),
  };
}
