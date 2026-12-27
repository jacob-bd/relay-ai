// src/registry/refresh-models.ts — user-initiated model list refresh per modelSource

import { isDeepStrictEqual } from 'node:util';
import { providerKind } from './provider-kind.js';
import { BACKENDS } from '../constants.js';
import { localIsoTimestamp } from '../trace-log.js';
import { getModels } from '../models.js';
import { fetchAnthropicModels } from './fetch-anthropic-models.js';
import { customEndpointKind } from './custom-endpoint.js';
import { fetchTemplateModels } from './fetch-template-models.js';
import { endpointModelTimeoutMs } from './endpoint-timeout.js';
import { fetchClinePassModels } from './fetch-cline-pass-models.js';
import { fetchCommandCodeModels, COMMANDCODE_BASE_URL } from './fetch-commandcode-models.js';
import { fetchClaudeCodeModels } from '../oauth/claude-code.js';
import { loadRegistry, saveRegistry } from './io.js';
import { resolveModelSource } from './model-source.js';
import { getAgentProviderModels, getProviderModels } from './provider-models.js';
import { validateCustomEndpointUrl } from './url-security.js';
import {
  effectiveProviderBaseUrl,
  resolveProviderTemplate,
  syntheticTemplate,
} from './resolve-template.js';
import {
  buildPricingIndex,
  enrichModelsForProviderPricing,
  enrichPricingAsync,
  loadPricingCache,
} from './pricing.js';
import { cachedModelCount, isLikelyPlaceholderKey, resolveRefreshCredential, skipWithCachedModels } from './refresh-credentials.js';
import {
  enrichGithubCopilotOAuthProviderData,
  readGlobalOpencodeCredential,
  resolveProviderOAuthProviderData,
} from '../env.js';
import type { CachedModel, ProviderRegistry, RegistryProvider } from './types.js';
import { buildOpenAiOAuthModels, CHATGPT_CODEX_UNSUPPORTED_MODELS } from '../data/openai-oauth-models.js';
import { buildXaiOAuthModels } from '../data/xai-oauth-models.js';
import { ANTIGRAVITY_BASE_URLS, ANTIGRAVITY_USER_AGENT } from '../oauth/antigravity-oauth.js';
import { modelPrefersResponsesApi } from '../provider-factory.js';
import { deriveBrand } from '../models.js';
import { resolveContextWindow } from '../context-window.js';
import { resolveCodexClientVersion } from '../codex/version.js';
import { isAntigravityCloudCodeHelperSlot, shouldHideModel } from '../model-compatibility.js';
import { classifyFreeStatus, isFreeStatus } from '../free-models.js';
import { applyModelsDevContextWindows, fetchModelsDevCache, findModelsDevModel } from './models-dev.js';
import {
  copilotPlanTier,
  normalizeCopilotModels,
  type CopilotPlanTier,
} from './copilot-models.js';
import { vertexAnthropicCachedModels } from './vertex-anthropic.js';
import { refreshVertexModels } from './vertex-model-check.js';

export interface RefreshProviderResult {
  id: string;
  name: string;
  ok: boolean;
  modelCount?: number;
  previousModelCount?: number;
  skipped?: boolean;
  reason?: string;
  notice?: string;
}

export interface RefreshModelsResult {
  refreshed: RefreshProviderResult[];
}

function modelInfoToCached(
  m: {
    id: string;
    name: string;
    brand: string;
    modelFormat: string;
    isFree?: boolean;
    contextWindow?: number;
    cost?: CachedModel['cost'];
    sourceBackend?: string;
    freeStatus?: CachedModel['freeStatus'];
  },
  npm?: string,
  apiUrl?: string,
): CachedModel {
  const freeStatus = classifyFreeStatus({ model: m });
  return {
    id: m.id,
    name: m.name,
    upstreamModelId: m.id,
    family: m.brand,
    brand: m.brand,
    contextWindow: m.contextWindow,
    cost: m.cost,
    isFree: m.isFree,
    freeStatus,
    modelFormat: m.modelFormat === 'anthropic' ? 'anthropic' : 'openai',
    sourceBackend: m.sourceBackend,
    npm,
    apiUrl,
  };
}

async function refreshZenGoProvider(provider: RegistryProvider): Promise<CachedModel[]> {
  const backendId = providerKind(provider.id) === 'go' || provider.templateId === 'go' ? 'go' : 'zen';
  await fetchModelsDevCache();
  const result = await getModels(BACKENDS[backendId]);
  return result.models
    .filter(m => m.modelFormat !== 'unsupported')
    .map(m => {
      const isAnthropic = m.modelFormat === 'anthropic';
      const npm = isAnthropic ? '@ai-sdk/anthropic' : '@ai-sdk/openai-compatible';
      const apiUrl = isAnthropic ? BACKENDS[backendId].baseUrl : `${BACKENDS[backendId].baseUrl}/v1`;
      return modelInfoToCached(m, npm, apiUrl);
    });
}

async function refreshClaudeCodeOAuthModels(
  accessToken: string,
): Promise<{ models: CachedModel[]; source: 'live' }> {
  const entries = await fetchClaudeCodeModels(accessToken);
  const models: CachedModel[] = entries.map(entry => ({
    id: entry.id,
    name: entry.displayName,
    upstreamModelId: entry.id,
    family: 'claude',
    brand: 'Anthropic',
    contextWindow: entry.maxInputTokens ?? resolveContextWindow(entry.id),
    modelFormat: 'anthropic' as const,
    npm: '@ai-sdk/anthropic',
    apiUrl: 'https://api.anthropic.com',
  }));
  return { models, source: 'live' };
}

async function refreshAntigravityOAuthModels(
  accessToken: string,
): Promise<{ models: CachedModel[]; source: 'live' }> {
  const merged = new Map<string, CachedModel>();

  // Fetch from each endpoint — daily-cloudcode-pa provides preview models (e.g. Gemini 4 Argon),
  // while cloudcode-pa provides standard endpoint models (e.g. Gemini 3.1 Pro, 3.6/3.7 Flash).
  // Merge all discovered models by ID so the user gets the complete catalog.
  for (const base of ANTIGRAVITY_BASE_URLS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(`${base}/v1internal:fetchAvailableModels`, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
          'User-Agent': ANTIGRAVITY_USER_AGENT,
          'Content-Type': 'application/json',
        },
        signal: controller.signal,
      }).finally(() => clearTimeout(timer));

      if (!res.ok) continue;
      const body = await res.json() as Record<string, unknown>;

      const deprecatedModelIds = body.deprecatedModelIds && typeof body.deprecatedModelIds === 'object'
        && !Array.isArray(body.deprecatedModelIds)
        ? body.deprecatedModelIds as Record<string, unknown>
        : {};
      const resolveUpstreamModelId = (id: string): string => {
        let current = id;
        const seen = new Set<string>();
        while (!seen.has(current)) {
          seen.add(current);
          const alias = deprecatedModelIds[current];
          if (!alias || typeof alias !== 'object' || Array.isArray(alias)) break;
          const next = (alias as Record<string, unknown>).newModelId;
          if (typeof next !== 'string' || next.length === 0) break;
          current = next;
        }
        return current;
      };

      // Response shape: { models: { [id]: { displayName, maxTokens, supportsThinking, ... } } }
      const raw: Array<Record<string, unknown> & { id: string }> = body.models && typeof body.models === 'object' && !Array.isArray(body.models)
        ? Object.entries(body.models as Record<string, Record<string, unknown>>).map(([id, model]) => ({ id, ...model }))
        : Array.isArray(body.models)
          ? (body.models as Array<Record<string, unknown>>).filter((m): m is Record<string, unknown> & { id: string } => typeof m.id === 'string' && m.id.length > 0)
          : [];

      for (const m of raw) {
        if (typeof m.id !== 'string' || m.id.length === 0 || isAntigravityCloudCodeHelperSlot(m.id)) continue;
        const id = m.id;
        const name = (m.displayName ?? m.name ?? id) as string;
        const isGemini = id.startsWith('gemini');
        const isClaude = id.startsWith('claude');
        const isOpenAi = id.startsWith('gpt') || id.startsWith('o');
        const maxTokens = typeof m.maxTokens === 'number' ? m.maxTokens : undefined;
        const isReasoning = m.supportsThinking === true || id.includes('thinking') || id.includes('pro') || id.includes('argon');

        const existing = merged.get(id);
        if (!existing || (!existing.reasoning && isReasoning) || (name !== id && existing.name === id)) {
          merged.set(id, {
            id,
            name,
            upstreamModelId: resolveUpstreamModelId(id),
            family: isGemini ? 'gemini' : id.split('-')[0] ?? id,
            brand: isGemini ? 'Google' : isClaude ? 'Anthropic' : isOpenAi ? 'OpenAI' : 'Other',
            contextWindow: maxTokens ?? existing?.contextWindow ?? resolveContextWindow(id),
            modelFormat: 'cloud-code' as const,
            reasoning: isReasoning,
          });
        }
      }
    } catch {
      // try next base URL
    }
  }

  if (merged.size > 0) {
    return { models: Array.from(merged.values()), source: 'live' };
  }

  throw new Error('Antigravity live model refresh failed — Cloud Code returned no usable models');
}

interface OAuthModelRefresh {
  models: CachedModel[];
  baseUrl?: string;
  source: 'live' | 'seed';
  failureReason?: string;
  /** A conservative fallback is safer than an older, potentially paid-only cache. */
  replaceCacheOnFallback?: boolean;
}

function buildCopilotFreeFallback(): CachedModel[] {
  return normalizeCopilotModels([
    {
      id: 'gpt-4.1',
      supported_endpoints: ['/chat/completions'],
      billing: { multiplier: 0 },
      capabilities: { limits: { max_context_window_tokens: 128000 } },
    },
    {
      id: 'gpt-4o',
      supported_endpoints: ['/chat/completions'],
      billing: { multiplier: 0 },
      capabilities: { limits: { max_context_window_tokens: 128000 } },
    },
  ], 'free');
}

async function refreshGithubCopilotOAuthModels(
  accessToken: string,
  tier: CopilotPlanTier,
): Promise<OAuthModelRefresh> {
  const result = await fetchJsonWithAuth(
    'https://api.githubcopilot.com/models',
    accessToken,
    10_000,
    { 'Editor-Version': 'vscode/1.85.1' },
  );
  const body = result.body;
  const rows = Array.isArray(body)
    ? body
    : body && typeof body === 'object'
      ? (Array.isArray((body as Record<string, unknown>)['data'])
          ? (body as Record<string, unknown>)['data'] as unknown[]
          : Array.isArray((body as Record<string, unknown>)['models'])
            ? (body as Record<string, unknown>)['models'] as unknown[]
            : [])
      : [];
  const models = normalizeCopilotModels(rows, tier);
  if (models.length > 0) return { models, source: 'live' };

  return {
    models: buildCopilotFreeFallback(),
    source: 'seed',
    failureReason: result.error ?? 'GitHub Copilot returned no usable chat models',
    replaceCacheOnFallback: tier !== 'paid',
  };
}

/**
 * OAuth model refresh:
 * - OpenAI OAuth: Fetch from chatgpt.com/backend-api/models using the OAuth access token.
 *   Falls back to static seed on network failure or unexpected response format.
 *   Note: api.openai.com/v1/models rejects OAuth tokens — never call that endpoint here.
 * - xAI OAuth: SuperGrok JWT differs from xai-... API keys. Try the live api.x.ai/v1/models
 *   endpoint first; fall back to static seed on 401/403.
 * - claude-code OAuth: Live fetch from api.anthropic.com/v1/models using Bearer auth.
 *   No static fallback — throws on failure so the user sees a clear re-auth prompt.
 * - antigravity OAuth: Live fetch from Cloud Code fetchAvailableModels. No static fallback,
 *   because Antigravity slot IDs change and stale ids can 404 during inference.
 */
async function refreshOAuthProvider(
  provider: RegistryProvider,
  accessToken: string,
): Promise<OAuthModelRefresh> {
  const tpl = provider.templateId ?? provider.id;
  if (tpl === 'openai' || tpl === 'openai-oauth') return refreshOpenAiOAuthModels(accessToken);
  if (tpl === 'xai' || tpl === 'xai-oauth') return refreshXaiOAuthModels(accessToken);
  if (tpl === 'github-copilot') {
    let providerData = await resolveProviderOAuthProviderData(provider.authRef);
    if (copilotPlanTier(providerData) === 'unknown') {
      providerData = await enrichGithubCopilotOAuthProviderData(provider.authRef) ?? providerData;
    }
    return refreshGithubCopilotOAuthModels(accessToken, copilotPlanTier(providerData));
  }
  if (tpl === 'claude-code') return refreshClaudeCodeOAuthModels(accessToken);
  if (tpl === 'antigravity') return refreshAntigravityOAuthModels(accessToken);
  throw new Error(`refreshOAuthProvider: unsupported template "${tpl}"`);
}

/** A parsed model entry, including backend-reported transport capability flags. */
interface OpenAiModelEntry {
  id: string;
  name: string;
  context_window?: number;
  /** Backend flags: model needs the Responses-Lite shape / WebSocket transport. */
  useResponsesLite?: boolean;
  preferWebSockets?: boolean;
}

/** Read the Responses-Lite / WebSocket capability flags off a raw model entry. */
function readCapabilityFlags(m: Record<string, unknown>): Pick<OpenAiModelEntry, 'useResponsesLite' | 'preferWebSockets'> {
  const bool = (v: unknown): boolean | undefined => (typeof v === 'boolean' ? v : undefined);
  return {
    useResponsesLite: bool(m['use_responses_lite']),
    preferWebSockets: bool(m['prefer_websockets']),
  };
}

/** Parse model entries from OpenAI-standard or ChatGPT-internal response shapes. */
function parseOpenAiModelEntries(body: unknown): OpenAiModelEntry[] {
  if (!body || typeof body !== 'object') return [];
  const b = body as Record<string, unknown>;

  // ChatGPT backend format: { models: [{ slug, title }] }
  if (Array.isArray(b.models)) {
    return (b.models as Array<Record<string, unknown>>)
      .map(m => ({
        id: (m.slug as string) ?? '',
        name: (m.title as string) ?? (m.name as string) ?? (m.slug as string) ?? '',
        context_window: m.context_window as number | undefined,
        ...readCapabilityFlags(m),
      }))
      .filter(m => m.id.length > 0);
  }
  // Standard OpenAI format: { data: [{ id, name }] }
  if (Array.isArray(b.data)) {
    return (b.data as Array<Record<string, unknown>>)
      .map(m => ({
        id: (m.id as string) ?? '',
        name: (m.name as string) ?? (m.id as string) ?? '',
        context_window: m.context_window as number | undefined,
        ...readCapabilityFlags(m),
      }))
      .filter(m => m.id.length > 0);
  }
  return [];
}

/**
 * Build a CachedModel for a discovered OpenAI OAuth model. The live backend is
 * authoritative for capability flags: when the model is also seeded, live flags
 * are merged over the seed (seed acts as fallback if the backend omits a flag).
 */
function buildDynamicOAuthModel(entry: OpenAiModelEntry, seedById: Map<string, CachedModel>): CachedModel {
  const seed = seedById.get(entry.id);
  if (seed) {
    return {
      ...seed,
      useResponsesLite: entry.useResponsesLite ?? seed.useResponsesLite,
      preferWebSockets: entry.preferWebSockets ?? seed.preferWebSockets,
    };
  }
  const { id } = entry;
  const prefix = id.split('-')[0] ?? id;
  return {
    id,
    name: entry.name,
    upstreamModelId: id,
    family: prefix,
    brand: deriveBrand(prefix),
    contextWindow: entry.context_window ?? resolveContextWindow(id),
    modelFormat: 'openai' as const,
    npm: '@ai-sdk/openai',
    reasoning: findModelsDevModel('openai-oauth', id)?.reasoning ?? modelPrefersResponsesApi(id),
    useResponsesLite: entry.useResponsesLite,
    preferWebSockets: entry.preferWebSockets,
  };
}

/** Fetch and parse JSON from a URL with auth and timeout, returning null on any failure. */
async function fetchJsonWithAuth(
  url: string,
  accessToken: string,
  timeoutMs: number,
  extraHeaders: Record<string, string> = {},
): Promise<{ body: unknown | null; error?: string }> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        Authorization: `Bearer ${accessToken}`,
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        ...extraHeaders,
      },
      signal: controller.signal,
    }).finally(() => clearTimeout(timer));
    if (!response.ok) {
      const detail = await response.text().then(t => t.slice(0, 200)).catch(() => '');
      return { body: null, error: `HTTP ${response.status}${detail ? `: ${detail}` : ''}` };
    }
    return { body: await response.json() };
  } catch (err) {
    return { body: null, error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Fetch OpenAI OAuth (ChatGPT) models using a 3-tier strategy:
 *
 * 1. chatgpt.com/backend-api/codex/models — Codex-specific endpoint.
 *    If it exists, it returns ONLY models the Codex API actually supports,
 *    so no filtering is needed. Self-updating as OpenAI changes Codex availability.
 *
 * 2. chatgpt.com/backend-api/models — all ChatGPT models, filtered by the
 *    confirmed-bad set. Used when the Codex endpoint doesn't exist or returns nothing.
 *
 * 3. Static seed — emergency fallback with no network dependency.
 */
async function refreshOpenAiOAuthModels(
  accessToken: string,
): Promise<{ models: CachedModel[]; source: 'live' | 'seed'; failureReason?: string }> {
  const TIMEOUT_MS = 10_000;
  const seedById = new Map(buildOpenAiOAuthModels().map(m => [m.id, m]));
  const toModels = (entries: OpenAiModelEntry[]) =>
    entries.map(entry => buildDynamicOAuthModel(entry, seedById));

  // The Codex models endpoint gates listings by client version — send the
  // resolved Codex version, not the Claude version.
  const codexVersion = await resolveCodexClientVersion();

  // Tier 1: Codex-specific model listing — source of truth for Codex availability.
  const codexResult = await fetchJsonWithAuth(
    `https://chatgpt.com/backend-api/codex/models?client_version=${codexVersion}`,
    accessToken,
    TIMEOUT_MS,
  );
  const codexEntries = parseOpenAiModelEntries(codexResult.body);
  if (codexEntries.length > 0) {
    return { models: toModels(codexEntries), source: 'live' };
  }

  // Tier 2: General ChatGPT model list, filtered by known Codex restrictions.
  const chatGptResult = await fetchJsonWithAuth(
    'https://chatgpt.com/backend-api/models',
    accessToken,
    TIMEOUT_MS,
  );
  const chatGptEntries = parseOpenAiModelEntries(chatGptResult.body)
    .filter(({ id }) => !CHATGPT_CODEX_UNSUPPORTED_MODELS.has(id));
  if (chatGptEntries.length > 0) {
    return { models: toModels(chatGptEntries), source: 'live' };
  }

  // Tier 3: Static seed — reuse already-built map instead of calling the builder again.
  return {
    models: [...seedById.values()],
    source: 'seed',
    failureReason: chatGptResult.error ?? codexResult.error,
  };
}

/**
 * Try fetching xAI models from api.x.ai/v1/models using the OAuth JWT.
 * Falls back to static seed if rejected (SuperGrok JWT ≠ xai-... API key format).
 */
async function refreshXaiOAuthModels(
  accessToken: string,
): Promise<{ models: CachedModel[]; source: 'live' | 'seed'; failureReason?: string }> {
  const seed = buildXaiOAuthModels();
  const seedById = new Map(seed.map(m => [m.id, m]));

  const result = await fetchJsonWithAuth('https://api.x.ai/v1/models', accessToken, 8_000);
  if (result.body) {
    const entries = ((result.body as { data?: Array<{ id?: string; context_length?: number }> }).data ?? [])
      .filter((m): m is { id: string; context_length?: number } => !!m.id);
    if (entries.length > 0) {
      const live = entries.map(({ id, context_length }) => {
        const cached = seedById.get(id);
        if (cached) return cached;
        const prefix = id.split('-')[0] ?? id;
        return { id, name: id, upstreamModelId: id, family: prefix, brand: deriveBrand(prefix), contextWindow: resolveContextWindow(id, context_length), modelFormat: 'openai' as const, npm: '@ai-sdk/xai', reasoning: modelPrefersResponsesApi(id) } satisfies CachedModel;
      });
      return { models: live, source: 'live' };
    }
  }
  return { models: seed, source: 'seed', failureReason: result.error };
}


async function refreshApiListProvider(
  provider: RegistryProvider,
  apiKey: string,
): Promise<{ models: CachedModel[]; baseUrl?: string; error?: string; incomplete?: string }> {
  const npm = provider.api.npm ?? '@ai-sdk/openai-compatible';
  const catalogTemplate = resolveProviderTemplate(provider);
  const baseUrl = effectiveProviderBaseUrl(provider, catalogTemplate);

  if (!baseUrl) {
    return { models: [], error: 'Provider has no API base URL configured.' };
  }

  let safeBaseUrl = baseUrl;
  const configuredUrl = provider.api.url?.trim();
  const templateDefault = catalogTemplate?.defaultBaseUrl?.trim();
  if (configuredUrl && configuredUrl !== templateDefault) {
    // A custom backend on http:// only got into the registry because the user
    // approved insecure HTTP when adding it, and that grant is not persisted
    // anywhere — so refresh must re-grant it or every local custom backend
    // fails with "Only HTTPS URLs are allowed". This does not widen the guard:
    // validateCustomEndpointUrl still rejects http:// unless every resolved
    // address is loopback or private.
    const urlCheck = await validateCustomEndpointUrl(baseUrl, {
      allowInsecureLocal:
        catalogTemplate?.apiKeyOptional === true || customEndpointKind(provider) !== null,
    });
    if (!urlCheck.ok || !urlCheck.normalizedUrl) {
      return { models: [], error: `${urlCheck.error ?? 'Invalid API base URL.'} ${urlCheck.hint ?? ''}`.trim() };
    }
    safeBaseUrl = urlCheck.normalizedUrl;
  }

  const template = catalogTemplate ?? syntheticTemplate(provider, safeBaseUrl);
  // OpenCode imports can name a custom gateway anything, not just custom-*.
  const timeoutMs = endpointModelTimeoutMs(catalogTemplate?.id ?? 'custom-openai', safeBaseUrl);
  const extraHeaders = provider.api.headers && Object.keys(provider.api.headers).length > 0
    ? provider.api.headers
    : undefined;

  if (npm === '@ai-sdk/anthropic') {
    const fetched = await fetchAnthropicModels(safeBaseUrl, apiKey, extraHeaders, timeoutMs);
    if (fetched.error || fetched.models.length === 0) {
      return { models: [], error: fetched.error ?? 'No models returned.', baseUrl: fetched.baseUrl };
    }
    const anthropicModels = customEndpointKind(provider) ? applyModelsDevContextWindows(fetched.models) : fetched.models;
    return {
      models: anthropicModels.map(m => ({ ...m, apiUrl: fetched.baseUrl })),
      baseUrl: fetched.baseUrl,
      ...(fetched.incomplete ? { incomplete: fetched.incomplete } : {}),
    };
  }

  const fetched = await fetchTemplateModels(template, apiKey, safeBaseUrl, extraHeaders, timeoutMs);
  if (fetched.error || fetched.models.length === 0) {
    return { models: [], error: fetched.error ?? 'No models returned.' };
  }
  const usableModels = !apiKey.trim() && template.anonymousFreeModels
    ? fetched.models.filter(model => isFreeStatus(classifyFreeStatus({
        model,
        providerId: provider.id,
        templateId: provider.templateId,
      })))
    : fetched.models;
  if (usableModels.length === 0) {
    return { models: [], error: 'No free models were returned for anonymous access.' };
  }

  const referencedModels = customEndpointKind(provider) ? applyModelsDevContextWindows(usableModels) : usableModels;
  return {
    models: referencedModels.map(m => ({
      ...m,
      apiUrl: fetched.baseUrl,
    })),
    baseUrl: fetched.baseUrl,
  };
}

function saveProviderCache(
  provider: RegistryProvider,
  models: CachedModel[],
  baseUrl?: string,
): RegistryProvider | undefined {
  // Keep the read, identity check and save synchronous. A request can outlive
  // edits to other providers or even the account that supplied its credentials.
  const current = loadRegistry(undefined, { persist: false });
  const idx = current.providers.findIndex(p => p.id === provider.id);
  const existing = current.providers[idx];
  if (!existing || existing.addedAt !== provider.addedAt || existing.templateId !== provider.templateId
    || existing.authRef !== provider.authRef || existing.authType !== provider.authType
    || !isDeepStrictEqual(existing.api, provider.api)) return undefined;

  const now = localIsoTimestamp();
  const updated = {
    ...existing,
    refreshedAt: now,
    api: baseUrl ? { ...existing.api, url: baseUrl } : existing.api,
    modelsCache: {
      fetchedAt: now,
      models,
    },
  };
  current.providers[idx] = updated;
  saveRegistry(current);
  return updated;
}

function compatibleCachedModels(provider: RegistryProvider, models: CachedModel[]): CachedModel[] {
  if (providerKind(provider.id) !== 'antigravity') return models;
  return models.filter(model => !shouldHideModel({
    providerId: provider.id,
    modelId: model.id,
    agent: 'claude',
  }));
}

export async function refreshProviderModels(
  providerId: string,
  apiKey: string | null,
  registry = loadRegistry(),
): Promise<RefreshProviderResult> {
  const provider = registry.providers.find(p => p.id === providerId);
  if (!provider) {
    return { id: providerId, name: providerId, ok: false, reason: 'Provider not found.' };
  }

  const source = resolveModelSource(provider);
  if (source === 'manual-only') {
    const hint =
      provider.templateId === 'google-vertex' || provider.id === 'google-vertex' || provider.api.npm === '@ai-sdk/google-vertex'
        ? 'Vertex uses gcloud credentials — use relay-ai server --vertex, or refresh after configuring ADC.'
        : 'Manual-only provider — model list is not refreshed automatically.';
    return {
      id: provider.id,
      name: provider.name,
      ok: true,
      skipped: true,
      reason: hint,
    };
  }

  try {
    const previousModelCount = getAgentProviderModels(provider).length;
    let models: CachedModel[] = [];
    let baseUrl: string | undefined;
    let oauthFallbackReason: string | undefined;
    let incompleteReason: string | undefined;
    let refreshNotice: string | undefined;

    if (source === 'zen-go-api') {
      models = await refreshZenGoProvider(provider);
    } else if (source === 'vertex-models-file') {
      const refreshed = await refreshVertexModels();
      if (!refreshed.ok) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: refreshed.error ?? 'Vertex AI model refresh failed.',
        };
      }
      models = vertexAnthropicCachedModels();
      refreshNotice = refreshed.notice;
      incompleteReason = refreshed.warning;
    } else if (source === 'commandcode') {
      const ccBaseUrl = (provider.api.url ?? COMMANDCODE_BASE_URL).replace(/\/$/, '');
      try {
        models = await fetchCommandCodeModels(ccBaseUrl, apiKey ?? undefined);
        baseUrl = ccBaseUrl;
      } catch (err) {
        if (cachedModelCount(provider) > 0) {
          return skipWithCachedModels(
            provider,
            `Command Code catalog refresh failed: ${err instanceof Error ? err.message : String(err)} `
              + 'Kept the existing cached model list; try again later.',
          );
        }
        throw err;
      }
    } else if (source === 'cline-recommended') {
      try {
        models = await fetchClinePassModels(
          apiKey?.trim()
            ? { credential: apiKey.trim(), authType: provider.authType === 'oauth' ? 'oauth' : 'api' }
            : undefined,
        );
        baseUrl = provider.api.url ?? 'https://api.cline.bot/api/v1';
      } catch (err) {
        if (cachedModelCount(provider) > 0) {
          return skipWithCachedModels(
            provider,
            `ClinePass catalog refresh failed: ${err instanceof Error ? err.message : String(err)} `
              + 'Kept the existing cached model list; try again later.',
          );
        }
        throw err;
      }
    } else if (provider.authType === 'oauth' && (['openai', 'xai', 'xai-oauth', 'github-copilot', 'claude-code', 'antigravity'].includes(provider.templateId ?? provider.id) || providerKind(provider.id) === 'openai-oauth' || providerKind(provider.id) === 'xai-oauth')) {
      // OAuth tokens are not valid API keys for the developer endpoints.
      // OpenAI: ChatGPT JWT rejected by api.openai.com; no /v1/models on ChatGPT backend.
      // xAI: SuperGrok JWT rejected by api.x.ai; falls back to static seed.
      if (!apiKey) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: 'OAuth token not available — try signing in again with relay-ai providers auth.',
        };
      }
      const oauthResult = await refreshOAuthProvider(provider, apiKey);
      const failureDetail = oauthResult.failureReason ? ` (${oauthResult.failureReason})` : '';
      if (oauthResult.source === 'seed' && cachedModelCount(provider) > 0 && !oauthResult.replaceCacheOnFallback) {
        // Live discovery failed — keep the existing cache (which may already include
        // models newer than the built-in fallback list) instead of overwriting it.
        return skipWithCachedModels(
          provider,
          `Live model discovery failed${failureDetail} — kept your existing cached model list instead of `
          + "overwriting it with relay-ai's built-in fallback list. Try refreshing again later.",
        );
      }
      if (oauthResult.source === 'seed') {
        oauthFallbackReason = `Live model discovery failed${failureDetail} — showing relay-ai's built-in fallback `
          + 'model list, which may not include the newest models yet. Try refreshing again later.';
      }
      models = oauthResult.models;
      if (models.length === 0) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: 'No models available for this OAuth provider — try signing in again.',
        };
      }
    } else {
      const template = resolveProviderTemplate(provider);
      const keyOptional = template?.apiKeyOptional === true;
      const effectiveKey = keyOptional && isLikelyPlaceholderKey(apiKey) ? '' : apiKey;
      if (!keyOptional && isLikelyPlaceholderKey(effectiveKey)) {
        if (cachedModelCount(provider) > 0) {
          return skipWithCachedModels(
            provider,
            'OpenCode imported a placeholder API key — kept cached model list. '
            + 'Add this provider again via relay-ai providers add with a real key to refresh live.',
          );
        }
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: 'No usable API key — add the provider via relay-ai providers add with a real key.',
        };
      }
      if (!keyOptional && !effectiveKey) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: 'API key not available — cannot refresh models.',
        };
      }
      const fetched = await refreshApiListProvider(provider, effectiveKey ?? '');
      if (fetched.error) {
        if (
          (fetched.error.includes('rejected') || fetched.error.includes('401') || fetched.error.includes('403'))
          && cachedModelCount(provider) > 0
        ) {
          return skipWithCachedModels(
            provider,
            `${fetched.error} Kept ${cachedModelCount(provider)} cached model${cachedModelCount(provider) === 1 ? '' : 's'} from import. `
            + 'Update your API key via relay-ai providers add if you need a live refresh.',
          );
        }
        return { id: provider.id, name: provider.name, ok: false, reason: fetched.error };
      }
      models = fetched.models;
      baseUrl = fetched.baseUrl;
      incompleteReason = fetched.incomplete;
    }

    const pricingCache = loadPricingCache();
    const enriched = compatibleCachedModels(
      provider,
      enrichModelsForProviderPricing(
        models,
        buildPricingIndex(pricingCache),
        provider.templateId,
        provider.id,
      ),
    );
    if (providerKind(provider.id) === 'antigravity' && enriched.length === 0) {
      return {
        id: provider.id,
        name: provider.name,
        ok: false,
        reason: 'Cloud Code returned no usable Antigravity models — kept the existing model cache.',
      };
    }

    const updated = saveProviderCache(provider, enriched, baseUrl);
    if (!updated) {
      return { id: provider.id, name: provider.name, ok: false, reason: 'Provider was removed or changed during refresh. Try again.' };
    }
    // Batch workers already resolved credentials for their original endpoints.
    const idx = registry.providers.indexOf(provider);
    if (idx >= 0) registry.providers[idx] = updated;
    enrichPricingAsync();

    return {
      id: provider.id,
      name: updated.name,
      ok: true,
      modelCount: getAgentProviderModels(updated).length,
      previousModelCount: provider.refreshedAt ? previousModelCount : undefined,
      reason: [oauthFallbackReason, incompleteReason].filter(Boolean).join(' ') || undefined,
      ...(refreshNotice ? { notice: refreshNotice } : {}),
    };
  } catch (err) {
    return {
      id: provider.id,
      name: provider.name,
      ok: false,
      reason: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Share one registry snapshot while bounding network discovery across providers. */
export async function refreshProviderModelsBatch(
  providers: RegistryProvider[],
  resolveKey: (provider: RegistryProvider) => Promise<string | null>,
  registry: ProviderRegistry,
): Promise<RefreshModelsResult> {
  // Keychain/OAuth credential resolution can prompt the user. Keep it serial.
  const keys: Array<string | null> = [];
  for (const provider of providers) keys.push(await resolveRefreshCredential(provider, resolveKey));

  const refreshed: RefreshProviderResult[] = new Array(providers.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < providers.length) {
      const index = next++;
      refreshed[index] = await refreshProviderModels(providers[index]!.id, keys[index]!, registry);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, providers.length) }, worker));
  return { refreshed };
}

export async function refreshAllProviderModels(
  resolveKey: (provider: RegistryProvider) => Promise<string | null>,
): Promise<RefreshModelsResult> {
  const opencodeKey = await readGlobalOpencodeCredential();
  const registry = loadRegistry();

  if (opencodeKey) {
    let changed = false;
    if (!registry.providers.some(p => p.id === 'zen')) {
      registry.providers.push({
        id: 'zen',
        templateId: 'zen',
        name: 'OpenCode Zen',
        enabled: true,
        authRef: 'keyring:global:opencode',
        authType: 'none',
        subscriptionFilter: 'free',
        api: {},
        addedAt: localIsoTimestamp(),
      });
      changed = true;
    }
    if (!registry.providers.some(p => p.id === 'go')) {
      registry.providers.push({
        id: 'go',
        templateId: 'go',
        name: 'OpenCode Go',
        enabled: true,
        authRef: 'keyring:global:opencode',
        authType: 'none',
        subscriptionFilter: 'go',
        api: {},
        addedAt: localIsoTimestamp(),
      });
      changed = true;
    }
    if (changed) {
      saveRegistry(registry);
    }
  }

  const enabledProviders = registry.providers.filter(p => p.enabled);

  return refreshProviderModelsBatch(enabledProviders, resolveKey, registry);
}
