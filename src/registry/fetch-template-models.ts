// src/registry/fetch-template-models.ts — test connection and list models for template providers

import { deriveBrand } from '../models.js';
import { resolveContextWindow } from '../context-window.js';
import type { ProviderTemplate } from '../provider-templates.js';
import { normalizeGoogleDisplayName, normalizeGoogleModelId } from './google-model-id.js';
import type { CachedModel } from './types.js';
import { makeTraceLogger, getProviderDebugLogPath } from '../trace-log.js';
import { wireApiKey } from '../no-key-sentinel.js';
import { mergeHeaders } from '../opencode-session.js';
import { classifyFreeStatus, isFreeStatus, isPaidCost } from '../free-models.js';
import { clampModelTimeoutMs, endpointModelTimeoutMs } from './endpoint-timeout.js';
import { isUntrustedCertificateError, untrustedCertificateMessage, UNTRUSTED_CERTIFICATE_CODE } from '../tls-trust.js';

interface OpenAiModelListResponse {
  data?: ProviderModelListRow[];
  models?: ProviderModelListRow[];
  result?: ProviderModelListRow[];
}

interface ProviderModelListRowProperty {
  property_id?: string;
  value?: string;
}

interface ProviderModelListRow {
  id?: string;
  name?: string;
  supported_parameters?: string[] | Record<string, string[]>;
  supported_endpoints?: string[];
  context_length?: number;
  contextWindow?: number;
  context_window?: number;
  isFree?: boolean;
  pricing?: Record<string, string | number | undefined>;
  free_offer?: { then_pricing?: ProviderModelListRow['pricing'] };
  launch_offer?: { regular_pricing?: ProviderModelListRow['pricing'] };
  properties?: ProviderModelListRowProperty[];
  use_responses_lite?: boolean;
  prefer_websockets?: boolean;
}

function modelFormatForNpm(npm: string): 'anthropic' | 'openai' {
  return npm === '@ai-sdk/anthropic' ? 'anthropic' : 'openai';
}

function modelsUrl(baseUrl: string, template: ProviderTemplate): string {
  let trimmed = baseUrl.replace(/\/$/, '');
  if (template.modelsPath) {
    if (trimmed.endsWith('/v1') && (template.modelsPath.startsWith('/models') || template.modelsPath.startsWith('/ai/models'))) {
      trimmed = trimmed.slice(0, -3);
    }
    const path = template.modelsPath.startsWith('/') ? template.modelsPath : `/${template.modelsPath}`;
    return `${trimmed}${path}`;
  }
  
  // Note: the 'openai' token matches path segments like /v1/openai (DeepInfra
  // pattern) and custom proxies like /proxy/openai — both get /models appended
  // directly, not /v1/models. This is the intended heuristic.
  if (/\/(v\d+[a-z]*|openai|beta)$/.test(trimmed)) {
    return `${trimmed}/models`;
  }
  return `${trimmed}/v1/models`;
}

function toNumber(value: unknown): number | undefined {
  if (typeof value !== 'number' && !(typeof value === 'string' && value.trim())) return undefined;
  const num = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(num) && num >= 0 ? num : undefined;
}

function perMillion(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  return Number((value * 1_000_000).toPrecision(12));
}

// null means malformed, distinct from a provider that doesn't publish a price.
function parseNativePricing(pricing: ProviderModelListRow['pricing']): CachedModel['cost'] | null {
  if (pricing == null) return undefined;
  if (typeof pricing !== 'object' || Array.isArray(pricing)) return null;

  // Try all aliases in provider order. An omitted side can default to zero,
  // but an explicitly malformed price cannot establish free access.
  const price = (perToken: unknown[], perMillionFields: unknown[]) => {
    let fallback: 0 | null | undefined;
    let unpublished = false;
    for (const fields of [perToken, perMillionFields]) {
      for (const raw of fields) {
        if (raw === undefined) continue;
        if (raw === null) { unpublished = true; continue; }
        const value = fields === perToken ? perMillion(toNumber(raw)) : toNumber(raw);
        if (value && Number.isFinite(value)) return value;
        if (value !== 0) fallback = null;
        else if (fallback === undefined) fallback = 0;
      }
    }
    return fallback === undefined && unpublished ? null : fallback;
  };
  const input = price(
    [pricing.prompt, pricing.input, pricing.input_cost_per_token, pricing.inputCostPerToken],
    [pricing.input_per_1m_tokens, pricing.input_per_million, pricing.inputPer1MTokens],
  );
  const output = price(
    [pricing.completion, pricing.output, pricing.output_cost_per_token, pricing.outputCostPerToken],
    [pricing.output_per_1m_tokens, pricing.output_per_million, pricing.outputPer1MTokens],
  );
  // Providers send null for a cache price they do not have. That says nothing about billing.
  const listed = (...values: unknown[]) => values.filter(value => value !== null);
  const cacheRead = price(listed(pricing.input_cache_read, pricing.cache_read), listed(pricing.cache_read_input_per_million));
  const cacheWrite = price(listed(pricing.input_cache_write, pricing.cache_write), listed(pricing.cache_write_input_per_million));
  const cost: CachedModel['cost'] = {
    input: input ?? 0,
    output: output ?? 0,
    ...(cacheRead != null ? { cache_read: cacheRead } : {}),
    ...(cacheWrite != null ? { cache_write: cacheWrite } : {}),
  };
  // A single positive rate proves billing even when a sibling field is corrupt.
  if (isPaidCost(cost)) return cost;
  if ([input, output, cacheRead, cacheWrite].includes(null)) return null;
  if (input === undefined && output === undefined) return undefined;
  return cost;
}

function parseCloudflarePricing(priceValue: unknown): CachedModel['cost'] | undefined {
  if (!Array.isArray(priceValue)) return undefined;
  let input: number | undefined;
  let output: number | undefined;
  for (const item of priceValue) {
    if (typeof item !== 'object' || !item) continue;
    const row = item as Record<string, unknown>;
    const unit = String(row.unit || '').toLowerCase();
    const price = toNumber(row.price);
    if (price === undefined) {
      if (unit.includes('input') || unit.includes('output')) return undefined;
      continue;
    }
    if (unit.includes('input')) input = price;
    else if (unit.includes('output')) output = price;
  }
  if (input === undefined && output === undefined) return undefined;
  return { input: input ?? 0, output: output ?? 0 };
}

/** Legacy Cloudflare models that reject function-calling schemas. */
const LEGACY_NON_TOOL_MODELS = new Set([
  '@cf/google/gemma-2b-it-lora',
  '@cf/google/gemma-7b-it-lora',
  '@cf/meta-llama/llama-2-7b-chat-hf-lora',
  '@cf/mistral/mistral-7b-instruct-v0.2-lora',
]);

function parseModelList(body: OpenAiModelListResponse, template: ProviderTemplate): CachedModel[] {
  const { npm } = template;
  const rows = body?.data ?? body?.models ?? body?.result;
  if (!Array.isArray(rows)) return [];
  const format = modelFormatForNpm(npm);
  const models: CachedModel[] = [];

  for (const row of rows) {
    const name = typeof row?.name === 'string' ? row.name : undefined;
    const idField = name?.startsWith('@cf/') || name?.startsWith('@hf/') ? name : row?.id;
    const rawId = typeof idField === 'string' ? idField.trim() : '';
    if (!rawId) continue;

    let contextWindowFromProps: number | undefined;
    let isFreeFromProps: boolean | undefined;
    let costFromProps: CachedModel['cost'] | undefined;
    if (template.id === 'cloudflare' && Array.isArray(row.properties)) {
      if (LEGACY_NON_TOOL_MODELS.has(rawId)) continue;

      const cwProp = row.properties.find(p => p?.property_id === 'context_window');
      if (cwProp?.value) contextWindowFromProps = toNumber(cwProp.value as string | number);
      const priceProp = row.properties.find(p => p?.property_id === 'price');
      const isRestrictedPaidPlan = rawId.includes('/glm-') || rawId.includes('/kimi-');
      if (isRestrictedPaidPlan) {
        costFromProps = parseCloudflarePricing(priceProp?.value);
        isFreeFromProps = false;
      } else {
        // Cloudflare provides 10,000 free Neurons per day for all standard models
        isFreeFromProps = true;
        if (priceProp?.value) {
          costFromProps = parseCloudflarePricing(priceProp.value);
        }
      }
    }

    const { id, upstreamModelId } = normalizeGoogleModelId(rawId, npm);
    const family = id.replace(/^@[a-z0-9_-]+\//i, '').split(/[-/:]/)[0] ?? id;
    const parsedCost = costFromProps ?? parseNativePricing(row.pricing);
    // A catalog zero may cover only a daily allowance or a launch period.
    // Keep a current paid rate, otherwise use the first billable rate after the offer.
    const conditionalFree = row.free_offer != null || row.launch_offer?.regular_pricing != null;
    const cost = conditionalFree
      ? [parsedCost, parseNativePricing(row.free_offer?.then_pricing), parseNativePricing(row.launch_offer?.regular_pricing)]
        .find(rate => rate && isPaidCost(rate)) ?? undefined
      : parsedCost ?? undefined;
    const freeStatus = classifyFreeStatus({
      model: { cost, isFree: isFreeFromProps ?? (!conditionalFree && parsedCost !== null && row.isFree) },
      // Cloudflare standard models carry a list price but are covered by the free
      // daily Neuron allowance, so free access is a provider rule, not a price.
      freeAccess: isFreeFromProps === true,
    });
    const reportedWindow =
      contextWindowFromProps ??
      row.context_length ??
      row.contextWindow ??
      row.context_window;
    const contextWindow = reportedWindow ?? resolveContextWindow(id);
    models.push({
      id,
      name: normalizeGoogleDisplayName(name, id),
      upstreamModelId,
      family,
      brand: deriveBrand(family),
      contextWindow,
      // Marks a size the provider stated, so a guessed one can be labelled as an estimate.
      ...(reportedWindow !== undefined ? { contextWindowSource: 'provider' as const } : {}),
      cost,
      ...(cost ? { costSource: 'provider' as const } : {}),
      ...(conditionalFree || freeStatus === 'verified_free' ? { conditionalFree } : {}),
      isFree: isFreeStatus(freeStatus),
      freeStatus,
      modelFormat: format,
      npm,
      supportedParameters: Array.isArray(row.supported_parameters) ? row.supported_parameters : undefined,
      useResponsesLite: typeof row.use_responses_lite === 'boolean' ? row.use_responses_lite : undefined,
      preferWebSockets: typeof row.prefer_websockets === 'boolean' ? row.prefer_websockets : undefined,
    });
  }

  return models;
}

export interface FetchTemplateModelsResult {
  models: CachedModel[];
  baseUrl: string;
  error?: string;
  hint?: string;
  /** Machine-readable failure kind (e.g. 'untrusted-certificate') so UIs can offer a fix. */
  code?: string;
}

/** Probe provider API with API key; returns models on success. */
export async function fetchTemplateModels(
  template: ProviderTemplate,
  apiKey: string,
  baseUrlOverride?: string,
  extraHeaders?: Record<string, string>,
  timeoutMs?: number,
): Promise<FetchTemplateModelsResult> {
  const trimmedOverride = baseUrlOverride?.trim();
  const baseUrl = (trimmedOverride || template.defaultBaseUrl)?.replace(/\/$/, '');
  if (!baseUrl) {
    return {
      models: [],
      baseUrl: '',
      error: 'This provider needs a base URL.',
      hint: template.urlPrompt
        ? 'Enter the API base URL when adding this provider.'
        : 'This template is missing a default base URL — report a bug.',
    };
  }

  if (template.modelSource === 'static-seed') {
    const models: CachedModel[] = (template.staticModels || []).map(sm => {
      const family = sm.id.split(/[-/:]/)[0] ?? sm.id;
      return {
        id: sm.id,
        name: sm.name,
        upstreamModelId: sm.id,
        family,
        brand: deriveBrand(family),
        contextWindow: resolveContextWindow(sm.id),
        modelFormat: modelFormatForNpm(template.npm),
        npm: template.npm,
      };
    });
    return { models, baseUrl };
  }

  const catalogUrl = modelsUrl(baseUrl, template);
  const url = template.id === 'cheaper-inference'
    ? `${catalogUrl}?type=text&streaming=true&feature=tool-use`
    : catalogUrl;
  const defaultTimeoutMs = endpointModelTimeoutMs(template.id, baseUrl);
  const effectiveTimeoutMs = clampModelTimeoutMs(timeoutMs ?? defaultTimeoutMs, defaultTimeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);

  const headers: Record<string, string> = { Accept: 'application/json' };
  const trimmedApiKey = wireApiKey(apiKey);
  if (template.npm === '@ai-sdk/anthropic') {
    if (trimmedApiKey) headers['x-api-key'] = trimmedApiKey;
    headers['anthropic-version'] = '2023-06-01';
  } else if (trimmedApiKey) {
    headers['Authorization'] = `Bearer ${trimmedApiKey}`;
  }
  Object.assign(headers, mergeHeaders(template.headers, extraHeaders));

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers,
      redirect: 'manual',
      signal: controller.signal,
    });

    if (response.status >= 300 && response.status < 400) {
      return {
        models: [],
        baseUrl,
        error: 'Provider redirected the connection test.',
        hint: 'Check the base URL — redirects are blocked for security.',
      };
    }

    let logTrace: ((msg: string) => void) | undefined;
    if (process.env.RELAY_AI_TRACE === '1') {
      logTrace = makeTraceLogger(getProviderDebugLogPath());
    }

    if (!response.ok) {
      // The HTTP status is already known; a broken error body must not turn
      // a rejected key into a connection failure and lose cached-model fallback.
      const body = await response.text().catch(() => '');
      if (logTrace) {
        logTrace(`[fetchTemplateModels] HTTP ${response.status} from ${url}`);
        logTrace(`[fetchTemplateModels] Body: ${body}`);
      }
      const detail = body.slice(0, 200).trim();
      if (response.status === 401 || response.status === 403) {
        return {
          models: [],
          baseUrl,
          error: 'API key was rejected.',
          hint: template.signupUrl
            ? `Get or verify your key at ${template.signupUrl}`
            : 'Double-check the key you pasted.',
        };
      }
      return {
        models: [],
        baseUrl,
        error: `Provider returned HTTP ${response.status}.`,
        hint: detail || 'Check your API key and try again.',
      };
    }

    const rawBodyText = await response.text();
    if (logTrace) {
      logTrace(`[fetchTemplateModels] HTTP ${response.status} from ${url}`);
      logTrace(`[fetchTemplateModels] Body: ${rawBodyText}`);
    }

    let json: OpenAiModelListResponse = {};
    try {
      if (rawBodyText.trim()) {
        json = JSON.parse(rawBodyText) as OpenAiModelListResponse;
      }
    } catch {
      // Failed to parse, use empty object
    }

    if (template.id === 'cheaper-inference') {
      // The catalog also contains models served only via Responses or Messages.
      const chat = '/v1/chat/completions';
      const data = json.data
        ?.filter(row => Array.isArray(row?.supported_endpoints) && row.supported_endpoints.includes(chat))
        .map(row => ({
          ...row,
          supported_parameters: Array.isArray(row.supported_parameters)
            ? row.supported_parameters
            : row.supported_parameters?.[chat],
        }));
      json = { data };
    }

    const models = parseModelList(json, template);
    if (models.length === 0) {
      return {
        models: [],
        baseUrl,
        error: 'Connected but no models were returned.',
        hint: 'The API key may be valid but model listing is unavailable for this provider.',
      };
    }

    return { models, baseUrl };
  } catch (err) {
    if (isUntrustedCertificateError(err)) {
      return { models: [], baseUrl, ...untrustedCertificateMessage(), code: UNTRUSTED_CERTIFICATE_CODE };
    }
    const timedOut = controller.signal.aborted;
    return {
      models: [],
      baseUrl,
      error: timedOut
        ? `Connection timed out after ${Math.round(effectiveTimeoutMs / 1000)} seconds.`
        : 'Could not reach the provider.',
      hint: timedOut
        ? 'Check your network or try again.'
        : 'Verify the provider is online and your API key is correct.',
    };
  } finally {
    clearTimeout(timer);
  }
}
