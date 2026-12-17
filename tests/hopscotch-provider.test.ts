import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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

const baseURL = 'https://api.hopscotchlabs.ai/v1';
const catalog = {
  object: 'list',
  data: [{ id: 'z-ai/glm-5.3' }, { id: 'google-aistudio/gemini-4-neon' }],
};

describe('Hopscotch provider', () => {
  let home: string;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-ai-hopscotch-'));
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

  it('is an addable OpenAI-compatible template with the Hopscotch endpoint', () => {
    const template = getTemplateById('hopscotch');
    expect(template).toMatchObject({
      name: 'Hopscotch',
      authType: 'api',
      npm: '@ai-sdk/openai-compatible',
      defaultBaseUrl: baseURL,
      modelSource: 'api-list',
      supported: true,
    });
    expect(listAddableTemplates(new Set()).map(t => t.id)).toContain('hopscotch');
  });

  it('adds through the registry flow and keeps pinned provider/model IDs', async () => {
    const template = getTemplateById('hopscotch')!;
    expect(await addProviderFromTemplate(template, 'test-key')).toMatchObject({ added: true, modelCount: 2 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`${baseURL}/models`);
    expect(new Headers((init as RequestInit | undefined)?.headers).get('authorization')).toBe('Bearer test-key');
    const [provider] = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(provider!.apiKey).toBe('test-key');
    expect(provider!.models.map(m => [m.id, m.modelFormat, m.completionsUrl])).toEqual([
      ['z-ai/glm-5.3', 'openai', `${baseURL}/chat/completions`],
      ['google-aistudio/gemini-4-neon', 'openai', `${baseURL}/chat/completions`],
    ]);
  });
});
