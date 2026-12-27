import { afterEach, expect, it, vi } from 'vitest';
import { generateText } from 'ai';
import { createLanguageModel } from '../src/provider-factory.js';
import { getTemplateById } from '../src/provider-templates.js';
import { fetchTemplateModels } from '../src/registry/fetch-template-models.js';

const template = getTemplateById('perplexity')!;

afterEach(() => { vi.unstubAllGlobals(); });

it.each([
  { headers: undefined, expected: 'relay-ai' },
  { headers: { 'x-pplx-integration': 'custom' }, expected: 'custom' },
])('sends $expected when listing Perplexity models', async ({ headers, expected }) => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) =>
    Response.json({ data: [{ id: 'sonar' }] }));
  vi.stubGlobal('fetch', fetchMock);
  await fetchTemplateModels(template, 'test-key', undefined, headers);
  const sent = new Headers(fetchMock.mock.calls[0]![1].headers);
  expect(sent.get('X-Pplx-Integration')).toBe(expected);
  expect(sent.get('Authorization')).toBe('Bearer test-key');
});

it.each([
  { name: 'existing account', baseURL: template.defaultBaseUrl, headers: undefined, expected: 'relay-ai' },
  { name: 'new account', baseURL: template.defaultBaseUrl, headers: template.headers, expected: 'relay-ai' },
  { name: 'saved override', baseURL: undefined, headers: { 'x-pplx-integration': 'custom' }, expected: 'custom' },
  { name: 'other endpoint', baseURL: 'https://example.com', headers: undefined, expected: null },
])('sends the correct Perplexity chat headers for $name', async ({ baseURL, headers, expected }) => {
  const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => Response.json({
    id: 'test', model: 'sonar', created: 1, object: 'chat.completion',
    choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 },
  }));
  vi.stubGlobal('fetch', fetchMock);
  const model = await createLanguageModel({
    npm: template.npm, modelId: 'sonar', apiKey: 'test-key', baseURL, headers,
  });
  await generateText({ model, prompt: 'hello', maxRetries: 0 });
  const sent = new Headers(fetchMock.mock.calls[0]![1].headers);
  expect(sent.get('X-Pplx-Integration')).toBe(expected);
  expect(sent.get('Authorization')).toBe('Bearer test-key');
});
