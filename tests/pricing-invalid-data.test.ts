import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate } from 'node:timers/promises';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as registry from '../src/registry/io.js';
import {
  buildPricingIndex, enrichModelsForProviderPricing, enrichPricingAsync, fetchPricingCache,
  getUserPricingCachePath, loadBundledPricingCache, loadPricingCache, lookupModelCost,
  type PricingCacheFile,
} from '../src/registry/pricing.js';
import type { ModelsDevCacheFile } from '../src/registry/models-dev.js';
import type { CachedModel } from '../src/registry/types.js';

const model: CachedModel = { id: 'example', name: 'Example', upstreamModelId: 'example', modelFormat: 'openai' };
const paid = { platform: 'groq', input_per_1m_tokens: 1, output_per_1m_tokens: 2 };
const entry = { model_id: model.id, pricing: [paid] };

describe('pricing with malformed catalog rows', () => {
  it('skips broken ids, aliases and tiers without hiding valid prices', () => {
    const index = buildPricingIndex({ models: [
      null, { model_id: 123 },
      { ...entry, aliases: { bad: null, good: 'alias' }, pricing: [
        null, { ...paid, tier: 'standard', input_per_1m_tokens: -1 }, paid,
      ] },
      { ...entry, pricing: 'invalid' },
    ] } as unknown as PricingCacheFile);
    expect(lookupModelCost(index, 'alias', 'groq')).toEqual({ input: 1, output: 2 });
    expect(enrichModelsForProviderPricing([model], index, 'groq', 'groq', {})[0]).toMatchObject({
      cost: { input: 1, output: 2 }, costSource: 'pricing-feed', freeStatus: 'paid',
    });
  });

  it.each([null, '0', false, -1, Infinity, NaN])('rejects invalid input price %s', input => {
    const index = buildPricingIndex({ models: [{ ...entry, pricing: [
      { platform: 'groq', input_per_1m_tokens: input, output_per_1m_tokens: 0 },
    ] }] } as PricingCacheFile);
    expect(lookupModelCost(index, model.id, 'groq')).toBeUndefined();
    const [result] = enrichModelsForProviderPricing([model], index, 'groq', 'groq', {});
    expect(result).toMatchObject({ freeStatus: 'unknown', isFree: false });
    expect(result.cost).toBeUndefined();
  });

  it('skips a null standard price in favor of a paid row from the same platform', () => {
    const index = buildPricingIndex({ models: [{ ...entry, pricing: [
      { platform: 'groq', tier: 'standard', input_per_1m_tokens: 0, output_per_1m_tokens: null }, paid,
    ] }] } as unknown as PricingCacheFile);
    expect(enrichModelsForProviderPricing([model], index, 'groq', 'groq', {})[0]).toMatchObject({
      cost: { input: 1, output: 2 }, costSource: 'pricing-feed', isFree: false, freeStatus: 'paid',
    });
  });

  it.each([
    [{ input_per_1m_tokens: 0, output_per_1m_tokens: 0 }, { input: 0, output: 0 }, 'verified_free'],
    [{ input_per_1m_tokens: 3 }, { input: 3, output: 0 }, 'paid'],
    [{ output_per_1m_tokens: 4 }, { input: 0, output: 4 }, 'paid'],
  ] as const)('keeps numeric prices %j', (row, cost, freeStatus) => {
    const index = buildPricingIndex({ models: [{ ...entry, pricing: [{ platform: 'groq', ...row }] }] });
    expect(enrichModelsForProviderPricing([model], index, 'groq', 'groq', {})[0]).toMatchObject({
      cost, costSource: 'pricing-feed', freeStatus,
    });
  });

  it('keeps the serving provider price alongside broken models.dev buckets and models', () => {
    const metadata = { bad: null, groq: { models: { bad: null, example: { cost: { input: 3, output: 4 } } } } };
    const index = buildPricingIndex({ models: [entry] });
    expect(enrichModelsForProviderPricing([model], index, 'groq', 'groq', metadata as unknown as ModelsDevCacheFile)[0])
      .toMatchObject({ cost: { input: 3, output: 4 }, costSource: 'models.dev' });
  });

  it('does not let malformed provider pricing mask a valid paid fallback', () => {
    const cached: CachedModel = { ...model, costSource: 'provider', cost: { input: -1, output: 0 } };
    const index = buildPricingIndex({ models: [entry] });
    expect(enrichModelsForProviderPricing([cached], index, 'groq', 'groq', {})[0]).toMatchObject({
      cost: { input: 1, output: 2 }, costSource: 'pricing-feed', freeStatus: 'paid',
    });
  });
});

describe('pricing cache recovery', () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-pricing-'));
    vi.stubEnv('RELAY_AI_HOME', home);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  it('falls back to bundled pricing if models is not an array', () => {
    writeFileSync(getUserPricingCachePath(), '{"models":{}}');
    expect(loadPricingCache()).toEqual(loadBundledPricingCache());
  });

  it('keeps a working cache when a fetch contains no usable prices', async () => {
    const original = JSON.stringify({ models: [entry] });
    writeFileSync(getUserPricingCachePath(), original);
    vi.stubGlobal('fetch', async () => Response.json({ models: [
      null, { ...entry, pricing: [{ input_per_1m_tokens: null, output_per_1m_tokens: null }] },
    ] }));
    expect(await fetchPricingCache()).toBeNull();
    expect(readFileSync(getUserPricingCachePath(), 'utf8')).toBe(original);
  });

  it('uses valid prices from a mixed fetch and from the saved cache', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ models: [null, entry] }));
    const fetched = await fetchPricingCache();
    expect(fetched).not.toBeNull();
    for (const cache of [fetched!, loadPricingCache()]) {
      expect(lookupModelCost(buildPricingIndex(cache), model.id, 'groq')).toEqual({ input: 1, output: 2 });
    }
  });

  it('reports a failed background registry save once without an unhandled rejection', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ models: [entry] }));
    vi.spyOn(registry, 'loadRegistry').mockReturnValue({ schemaVersion: 1, providers: [{
      id: 'groq', templateId: 'groq', enabled: true, name: 'Groq', api: {}, authRef: '', addedAt: '',
      modelsCache: { fetchedAt: '', models: [model] },
    }] });
    const save = vi.spyOn(registry, 'saveRegistry').mockImplementation(() => { throw new Error('read-only'); });
    const complete = vi.fn();
    enrichPricingAsync(complete);
    await setImmediate();
    expect(save).toHaveBeenCalledOnce();
    expect(complete).toHaveBeenCalledExactlyOnceWith(false);
  });
});
