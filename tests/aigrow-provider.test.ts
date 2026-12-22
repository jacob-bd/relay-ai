import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCatalogRoutes, makeRouteResolver } from '../src/catalog.js';
import { addProviderFromTemplate } from '../src/registry/add-template.js';
import { loadRegistryProviders } from '../src/registry/load.js';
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

const baseURL = 'https://aigrow.gg/v1';
const catalog = {
  object: 'list',
  data: [{ id: 'claude-sonnet-5.5' }, { id: 'gpt-6.3-astra' }],
};

describe('AIGROW provider', () => {
  let home: string;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-ai-aigrow-'));
    vi.stubEnv('RELAY_AI_HOME', home);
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

  it('is an addable OpenAI-compatible template with the AIGROW endpoint', () => {
    const template = getTemplateById('aigrow');
    expect(template).toMatchObject({
      name: 'AIGROW',
      authType: 'api',
      npm: '@ai-sdk/openai-compatible',
      defaultBaseUrl: baseURL,
      modelSource: 'api-list',
      supported: true,
    });
    expect(listAddableTemplates(new Set()).map(t => t.id)).toContain('aigrow');
  });

  it('keeps the same Claude model switchable across Anthropic and AIGROW', async () => {
    await addProviderFromTemplate(getTemplateById('aigrow')!, 'test-key');
    const [provider] = await loadRegistryProviders(undefined, { agent: 'claude' });
    const modelId = 'claude-sonnet-5.5';
    const anthropic = {
      ...provider!, id: 'anthropic', name: 'Anthropic',
      models: provider!.models.map(model => ({
        ...model, modelFormat: 'anthropic' as const, npm: '@ai-sdk/anthropic', baseUrl: 'https://api.anthropic.com',
      })),
    };
    const resolve = makeRouteResolver([anthropic, provider!]);
    const start = resolve('anthropic', modelId)!;
    const { routes } = buildCatalogRoutes(start, [{ providerId: 'aigrow', modelId }], resolve);
    expect(routes.map(r => r.aliasId)).toEqual([start.aliasId, `anthropic-aigrow__${start.aliasId}`]);
    expect(routes[1]?.realModelId).toBe(modelId);
  });

  it('adds through the registry flow and keeps the unprefixed model IDs', async () => {
    const template = getTemplateById('aigrow')!;
    expect(await addProviderFromTemplate(template, 'test-key')).toMatchObject({ added: true, modelCount: 2 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`${baseURL}/models`);
    expect(new Headers((init as RequestInit | undefined)?.headers).get('authorization')).toBe('Bearer test-key');
    const [provider] = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(provider!.apiKey).toBe('test-key');
    expect(provider!.models.map(m => [m.id, m.modelFormat, m.completionsUrl])).toEqual([
      ['claude-sonnet-5.5', 'openai', `${baseURL}/chat/completions`],
      ['gpt-6.3-astra', 'openai', `${baseURL}/chat/completions`],
    ]);
  });
});
