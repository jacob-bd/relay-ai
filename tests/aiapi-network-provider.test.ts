import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCatalogRoutes, makeRouteResolver } from '../src/catalog.js';
import { addProviderFromTemplate } from '../src/registry/add-template.js';
import { loadRegistryProviders, loadRegistryProvidersSync } from '../src/registry/load.js';
import { getTemplateById, listAddableTemplates } from '../src/provider-templates.js';
import { invalidateKeyringReadCache } from '../src/env.js';

const state = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock('@napi-rs/keyring', () => ({
  Entry: class {
    constructor(private service: string, private account: string) {}
    getPassword() { return state.store.get(this.account) ?? null; }
    setPassword(value: string) { state.store.set(this.account, value); }
    deletePassword() { state.store.delete(this.account); }
  },
}));
vi.mock('../src/registry/pricing.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/registry/pricing.js')>()),
  enrichPricingAsync: vi.fn(),
}));

const baseURL = 'https://api.aiapi.network/v1';
const catalog = {
  object: 'list',
  data: [{ id: 'claude-haiku-5-5' }, { id: 'deepseek-v4.1-flash' }],
};

describe('AI API provider', () => {
  let home: string;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-ai-aiapi-network-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    vi.stubEnv('RELAY_AI_KEY_AIAPI_NETWORK', undefined);
    state.store.clear();
    invalidateKeyringReadCache();
    fetchMock = vi.fn(async () => Response.json(catalog));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  it('is an addable OpenAI-compatible template with the AI API endpoint', () => {
    const template = getTemplateById('aiapi-network');
    expect(template).toMatchObject({
      name: 'AI API (aiapi.network)',
      authType: 'api',
      npm: '@ai-sdk/openai-compatible',
      defaultBaseUrl: baseURL,
      modelSource: 'api-list',
      supported: true,
    });
    expect(listAddableTemplates(new Set()).map(t => t.id)).toContain('aiapi-network');
  });

  it('keeps both accounts selectable when AI API and Anthropic list the same Claude ID', async () => {
    const modelId = 'claude-haiku-5-5';
    await addProviderFromTemplate(getTemplateById('anthropic')!, 'anthropic-key');
    await addProviderFromTemplate(getTemplateById('aiapi-network')!, 'aiapi-key');
    const providers = loadRegistryProvidersSync(
      (_, ref) => state.store.get(ref.replace(/^keyring:/, '')) ?? null,
      { agent: 'claude' },
    );
    const resolve = makeRouteResolver(providers);
    const start = resolve('anthropic', modelId)!;
    const { routes } = buildCatalogRoutes(start, [{ providerId: 'aiapi-network', modelId }], resolve);
    expect(routes).toMatchObject([
      { aliasId: start.aliasId, apiKey: 'anthropic-key', realModelId: modelId },
      { aliasId: `anthropic-aiapi-network__${start.aliasId}`, apiKey: 'aiapi-key', realModelId: modelId },
    ]);
  });

  it('adds through the registry flow and keeps the model IDs', async () => {
    const template = getTemplateById('aiapi-network')!;
    expect(await addProviderFromTemplate(template, 'test-key')).toMatchObject({ added: true, modelCount: 2 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`${baseURL}/models`);
    expect(new Headers((init as RequestInit | undefined)?.headers).get('authorization')).toBe('Bearer test-key');
    const [provider] = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(provider!.apiKey).toBe('test-key');
    expect(provider!.models.map(m => [m.id, m.modelFormat, m.completionsUrl])).toEqual([
      ['claude-haiku-5-5', 'openai', `${baseURL}/chat/completions`],
      ['deepseek-v4.1-flash', 'openai', `${baseURL}/chat/completions`],
    ]);
  });
});
