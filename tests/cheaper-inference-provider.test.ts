import { afterEach, expect, it, vi } from 'vitest';
import { getTemplateById, listAddableTemplates } from '../src/provider-templates.js';
import { fetchTemplateModels } from '../src/registry/fetch-template-models.js';

afterEach(() => { vi.unstubAllGlobals(); });

it('discovers compatible Cheaper Inference models and preserves per-million prices', async () => {
  const template = getTemplateById('cheaper-inference')!;
  expect(listAddableTemplates(new Set()).map(t => t.id)).toContain(template.id);
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({
    data: [
      { id: 'vendor/model', supported_endpoints: ['/v1/chat/completions'],
        pricing: { input_per_million: '0.5', output_per_million: '2.25' } },
      { id: 'responses', supported_endpoints: ['/v1/responses'] },
      { id: 'unknown' },
    ],
  }));
  vi.stubGlobal('fetch', fetchMock);
  const result = await fetchTemplateModels(template, 'test-key');
  const [url, init] = fetchMock.mock.calls[0]!;
  expect(url).toBe('https://api.cheaperinference.com/v1/models?type=text&streaming=true&feature=tool-use');
  expect(new Headers(init?.headers).get('authorization')).toBe('Bearer test-key');
  expect(result.models).toMatchObject([
    { id: 'vendor/model', modelFormat: 'openai', cost: { input: 0.5, output: 2.25 } },
  ]);
});
