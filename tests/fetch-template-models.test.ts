import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchTemplateModels } from '../src/registry/fetch-template-models.js';
import { buildPricingIndex, enrichModelsForProviderPricing } from '../src/registry/pricing.js';
import { PROVIDER_TEMPLATES } from '../src/provider-templates.js';

describe('fetchTemplateModels', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn());
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('uses x-api-key for Anthropic, not Bearer auth', async () => {
    const anthropic = PROVIDER_TEMPLATES.find(t => t.id === 'anthropic')!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        data: [{ id: 'claude-sonnet-4-6', name: 'Claude Sonnet 4.6' }],
      }),
    } as Response);

    const result = await fetchTemplateModels(anthropic, 'sk-ant-test-key');
    expect(result.error).toBeUndefined();
    expect(result.models.map(m => m.id)).toEqual(['claude-sonnet-4-6']);

    expect(fetch).toHaveBeenCalledWith(
      'https://api.anthropic.com/v1/models',
      expect.objectContaining({
        headers: expect.objectContaining({
          'x-api-key': 'sk-ant-test-key',
          'anthropic-version': '2023-06-01',
        }),
      }),
    );
    const call = vi.mocked(fetch).mock.calls[0]![1] as RequestInit;
    expect((call.headers as Record<string, string>)['Authorization']).toBeUndefined();
  });

  it('uses Bearer auth for OpenAI-compatible providers', async () => {
    const groq = PROVIDER_TEMPLATES.find(t => t.id === 'groq')!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: [{ id: 'llama', name: 'llama' }] }),
    } as Response);

    await fetchTemplateModels(groq, 'gsk-test-key');

    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer gsk-test-key',
        }),
      }),
    );
  });

  it.each([
    ['qwen-cloud-token-plan', 'https://token-plan.ap-southeast-1.maas.aliyuncs.com/compatible-mode/v1/models'],
    ['qwen-cloud-payg', 'https://dashscope-intl.aliyuncs.com/compatible-mode/v1/models'],
  ])('fetches %s models with Bearer auth at its exact endpoint', async (templateId, url) => {
    const template = PROVIDER_TEMPLATES.find(t => t.id === templateId)!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: [{ id: 'qwen-coder', name: 'Qwen Coder' }] }),
    } as Response);

    await fetchTemplateModels(template, 'test-key');

    expect(fetch).toHaveBeenCalledWith(
      url,
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer test-key' }),
      }),
    );
  });

  it('merges extra headers for custom endpoints needing plan/auth-tracking headers', async () => {
    const groq = PROVIDER_TEMPLATES.find(t => t.id === 'groq')!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({ data: [{ id: 'llama', name: 'llama' }] }),
    } as Response);

    await fetchTemplateModels(groq, 'gsk-test-key', undefined, { 'X-Plan': 'coding' });

    expect(fetch).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer gsk-test-key',
          'X-Plan': 'coding',
        }),
      }),
    );
  });

  it('preserves provider-supported request parameters from model list rows', async () => {
    const openrouter = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        data: [{
          id: 'z-ai/glm-5.2',
          name: 'Z.ai: GLM 5.2',
          supported_parameters: ['tools', 'reasoning', 'include_reasoning'],
        }],
      }),
    } as Response);

    const result = await fetchTemplateModels(openrouter, 'sk-or-test');

    expect(result.error).toBeUndefined();
    expect(result.models[0]).toMatchObject({
      id: 'z-ai/glm-5.2',
      supportedParameters: ['tools', 'reasoning', 'include_reasoning'],
    });
  });

  it('uses provider-specific modelsPath and omits Authorization for anonymous Kilo fetches', async () => {
    const kilo = PROVIDER_TEMPLATES.find(t => t.id === 'kilo')!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        data: [{
          id: 'tencent/hy3:free',
          name: 'Tencent: Hy3 (free)',
          isFree: true,
          context_length: 262144,
          pricing: { prompt: '0', completion: '0', input_cache_read: '0' },
        }],
      }),
    } as Response);

    const result = await fetchTemplateModels(kilo, '');

    expect(result.error).toBeUndefined();
    expect(result.models[0]).toMatchObject({
      id: 'tencent/hy3:free',
      isFree: true,
      freeStatus: 'verified_free',
      contextWindow: 262144,
      cost: { input: 0, output: 0, cache_read: 0 },
    });
    expect(fetch).toHaveBeenCalledWith(
      'https://api.kilo.ai/api/gateway/models',
      expect.objectContaining({
        headers: expect.not.objectContaining({
          Authorization: expect.any(String),
        }),
      }),
    );
  });

  it('derives verified free status from zero pricing even when provider flag is false', async () => {
    const openrouter = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        data: [{
          id: 'google/lyria-3-pro-preview',
          name: 'Google: Lyria 3 Pro Preview',
          isFree: false,
          context_length: 1048576,
          pricing: { prompt: '0', completion: '0' },
        }],
      }),
    } as Response);

    const result = await fetchTemplateModels(openrouter, 'sk-or-test');

    expect(result.models[0]).toMatchObject({
      id: 'google/lyria-3-pro-preview',
      isFree: true,
      freeStatus: 'verified_free',
      cost: { input: 0, output: 0 },
    });
  });

  it('uses the paid rate after an allowance, preserving current paid discounts and unconditional zeros', async () => {
    const pricing = { prompt: '0', completion: '0' };
    const free_offer = { then_pricing: { prompt: '0.0000001', completion: '0.000001' } };
    const launch_offer = { regular_pricing: { prompt: '0.0000002', completion: '0.000002' } };
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'limited', pricing, free_offer, launch_offer, isFree: true },
      { id: 'launch', pricing, launch_offer },
      { id: 'discount', pricing: { input_per_million: 3, output_per_million: 4 }, free_offer, launch_offer },
      { id: 'free', pricing },
    ] }));
    const { models } = await fetchTemplateModels(PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!, 'fake');
    expect(models.map(m => [m.freeStatus, m.cost, m.costSource])).toEqual([
      ['paid', { input: 0.1, output: 1 }, 'provider'],
      ['paid', { input: 0.2, output: 2 }, 'provider'],
      ['paid', { input: 3, output: 4 }, 'provider'],
      ['verified_free', { input: 0, output: 0 }, 'provider'],
    ]);
  });

  it('keeps conditional offers with no usable paid rate out of Free even after price enrichment', async () => {
    const pricing = { prompt: 0, completion: 0 };
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'limited', pricing, free_offer: { daily_allowance_usd: 1.5 } },
      { id: 'verified', isFree: true, free_offer: { requires_verification: true, then_pricing: pricing } },
      { id: 'expired', pricing, isFree: true, free_offer: { ends_at: '2020-01-01', then_pricing: { prompt: 'bad' } } },
    ] }));
    const { models } = await fetchTemplateModels(PROVIDER_TEMPLATES.find(t => t.id === 'groq')!, 'fake');
    const index = buildPricingIndex({ models: models.map(m => ({
      model_id: m.id, pricing: [{ platform: 'groq', input_per_1m_tokens: 0, output_per_1m_tokens: 0 }],
    })) });
    expect(models).toHaveLength(3);
    for (const model of [...models, ...enrichModelsForProviderPricing(models, index, 'groq', 'groq', {})]) {
      expect(model).toMatchObject({ isFree: false, freeStatus: 'unknown' });
      expect(model.cost).toBeUndefined();
    }
  });

  it('keeps a free model whose optional cache prices are null', async () => {
    const openrouter = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'a', pricing: { prompt: '0', completion: '0', input_cache_read: null, input_cache_write: null, input_per_1m_tokens: null } },
      { id: 'b', isFree: true, pricing: null },
    ] }));
    const { models } = await fetchTemplateModels(openrouter, 'fake');
    expect(models.map(model => model.freeStatus)).toEqual(['verified_free', 'verified_free']);
  });

  it.each([null, '', '  ', false, [], 'bad', -1])('does not turn an invalid price %j into free access', async price => {
    const openrouter = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'invalid', pricing: { prompt: '0', completion: price } },
      { id: 'explicit-zero', pricing: { prompt: '0', completion: '0' } },
      { id: 'alternate', pricing: { prompt: price, input_per_million: '5', completion: '0' } },
    ] }));
    const { models } = await fetchTemplateModels(openrouter, 'fake');
    expect(models[0]?.cost).toBeUndefined();
    expect(models[0]?.freeStatus).toBe('unknown');
    expect(models[1]?.freeStatus).toBe('verified_free');
    expect(models[2]?.cost).toEqual({ input: 5, output: 0 });
  });

  it('does not trust a free flag over partial paid prices or corrupt cache prices', async () => {
    const openrouter = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'input', isFree: true, pricing: { prompt: '0.000003', completion: 'bad' } },
      { id: 'output', isFree: true, pricing: { prompt: 'bad', completion: '0.000004' } },
      { id: 'read', pricing: { prompt: 0, completion: 0, input_cache_read: -1 } },
      { id: 'write', isFree: true, pricing: { prompt: 0, completion: 0, cache_write: 'bad' } },
      { id: 'invalid', isFree: true, pricing: { prompt: 'bad' } },
      { id: 'flag', isFree: true },
    ] }));
    const { models } = await fetchTemplateModels(openrouter, 'fake');
    expect(models.map(m => m.freeStatus)).toEqual(['paid', 'paid', 'unknown', 'unknown', 'unknown', 'verified_free']);
    expect(models[0]?.cost?.input).toBe(3);
    expect(models[1]?.cost?.output).toBe(4);
  });

  it('treats malformed and zero aliases as unknown in either order', async () => {
    const openrouter = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'alias', isFree: true, pricing: { prompt: 'bad', input_per_million: 0, completion: 0 } },
      { id: 'cache', pricing: { prompt: 0, completion: 0, cache_read: 0, cache_read_input_per_million: 'bad' } },
    ] }));
    const { models } = await fetchTemplateModels(openrouter, 'fake');
    expect(models.map(m => m.freeStatus)).toEqual(['unknown', 'unknown']);
  });

  it('does not let a zero alias conceal a positive price for the same rate', async () => {
    const openrouter = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'cache', pricing: { prompt: 0, completion: 0, cache_read: 0, cache_read_input_per_million: 3 } },
      { id: 'alias', pricing: { prompt: 0, input: '0.000002', completion: 0 } },
      { id: 'malformed', isFree: true, pricing: 'bad' },
      { id: 'both', pricing: { prompt: 0, input_per_million: '0', completion: 0 } },
    ] }));
    const { models } = await fetchTemplateModels(openrouter, 'fake');
    expect(models.map(m => m.freeStatus)).toEqual(['paid', 'paid', 'unknown', 'verified_free']);
    expect(models[0]?.cost?.cache_read).toBe(3);
    expect(models[1]?.cost?.input).toBe(2);
  });

  it('keeps neighboring paid models when malformed entries occur in a model list', async () => {
    const groq = PROVIDER_TEMPLATES.find(t => t.id === 'groq')!;
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      null, { id: 1 }, { id: 'valid', name: 123, pricing: { prompt: '0.000001', completion: '0.000002' } },
    ] }));
    const result = await fetchTemplateModels(groq, 'fake');
    expect(result.error).toBeUndefined();
    expect(result.models).toMatchObject([{ id: 'valid', name: 'valid', cost: { input: 1, output: 2 } }]);
  });

  it('does not grant Cloudflare access to unrelated catalogs with a properties field', async () => {
    const template = PROVIDER_TEMPLATES.find(t => t.id === 'openrouter')!;
    vi.mocked(fetch).mockResolvedValue(Response.json({ data: [
      { id: 'paid', pricing: { prompt: '0.000002' }, properties: [] },
      { id: 'unknown', properties: [{ property_id: 'other' }] },
    ] }));
    const { models } = await fetchTemplateModels(template, 'fake');
    expect(models.map(m => m.freeStatus)).toEqual(['paid', 'unknown']);
  });

  it('ignores a malformed Cloudflare price without changing its free-access rules', async () => {
    const cloudflare = PROVIDER_TEMPLATES.find(t => t.id === 'cloudflare')!;
    const properties = [{ property_id: 'price', value: [{ unit: 'input', price: null }, { unit: 'output', price: '0' }] }];
    vi.mocked(fetch).mockResolvedValue(Response.json({ result: [
      { id: '@cf/test/glm-model', properties }, { id: '@cf/test/standard', properties },
    ] }));
    const { models } = await fetchTemplateModels(cloudflare, 'fake', 'https://example.invalid/v1');
    expect(models[0]?.freeStatus).toBe('unknown');
    expect(models[1]?.freeStatus).toBe('free_provider');
    expect(models[1]?.cost).toBeUndefined();
  });

  it('parses Cloudflare Workers AI result array and properties correctly', async () => {
    const cloudflare = PROVIDER_TEMPLATES.find(t => t.id === 'cloudflare')!;
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      status: 200,
      text: async () => JSON.stringify({
        result: [
          {
            id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
            name: 'llama-3.3-70b-instruct-fp8-fast',
            properties: [
              { property_id: 'context_window', value: '131072' },
              { property_id: 'function_calling', value: 'true' },
            ],
          },
        ],
        success: true,
      }),
    } as Response);

    const baseUrlOverride = 'https://api.cloudflare.com/client/v4/accounts/test-account-id/ai/v1';
    const result = await fetchTemplateModels(cloudflare, 'cf-token-123', baseUrlOverride);

    expect(result.error).toBeUndefined();
    expect(result.models[0]).toMatchObject({
      id: '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
      name: 'llama-3.3-70b-instruct-fp8-fast',
      contextWindow: 131072,
      isFree: true,
    });
    expect(fetch).toHaveBeenCalledWith(
      'https://api.cloudflare.com/client/v4/accounts/test-account-id/ai/models/search?task=Text%20Generation',
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer cf-token-123',
        }),
      }),
    );
  });
});
