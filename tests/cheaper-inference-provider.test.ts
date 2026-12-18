import { afterEach, expect, it, vi } from 'vitest';
import { getTemplateById, listAddableTemplates } from '../src/provider-templates.js';
import { fetchTemplateModels } from '../src/registry/fetch-template-models.js';

afterEach(() => { vi.unstubAllGlobals(); });

it('discovers compatible Cheaper Inference models and preserves per-million prices', async () => {
  const template = getTemplateById('cheaper-inference')!;
  expect(listAddableTemplates(new Set()).map(t => t.id)).toContain(template.id);
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({
    data: [
      {
        id: 'vendor/model',
        context_length: 128000,
        supported_endpoints: ['/v1/responses', '/v1/chat/completions'],
        supported_parameters: {
          '/v1/chat/completions': ['messages', 'stream', 'tools'],
          '/v1/responses': ['input'],
        },
        pricing: {
          input_per_million: '0.5',
          output_per_million: '2.25',
          cache_read_input_per_million: '0.05',
          cache_write_input_per_million: '0.625',
        },
      },
      { id: 'responses', supported_endpoints: ['/v1/responses'] },
      { id: 'unknown' },
    ],
  }));
  vi.stubGlobal('fetch', fetchMock);
  const result = await fetchTemplateModels(template, 'test-key');
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe('https://api.cheaperinference.com/v1/models?type=text&streaming=true&feature=tool-use');
  expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-key');
  expect(result.models).toMatchObject([{
    id: 'vendor/model',
    modelFormat: 'openai',
    contextWindow: 128000,
    supportedParameters: ['messages', 'stream', 'tools'],
    freeStatus: 'paid',
    costSource: 'provider',
    cost: { input: 0.5, output: 2.25, cache_read: 0.05, cache_write: 0.625 },
  }]);
});

it('keeps chat models with no parameter metadata and preserves zero cache rates', async () => {
  const template = getTemplateById('cheaper-inference')!;
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({
    data: [{
      id: 'chat',
      supported_endpoints: ['/v1/chat/completions'],
      pricing: { input_per_million: '1', output_per_million: '2', cache_read_input_per_million: '0' },
    }],
  })));
  const result = await fetchTemplateModels(template, 'test-key');
  expect(result.models).toMatchObject([{
    id: 'chat',
    cost: { input: 1, output: 2, cache_read: 0 },
  }]);
  expect(result.models[0]?.supportedParameters).toBeUndefined();
});
