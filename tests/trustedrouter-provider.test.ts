import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addProviderFromTemplate } from '../src/registry/add-template.js';
import { fetchTemplateModels } from '../src/registry/fetch-template-models.js';
import { loadRegistryProviders } from '../src/registry/load.js';
import { getTemplateById, listAddableTemplates } from '../src/provider-templates.js';
import { aliasModelId } from '../src/proxy.js';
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

const baseURL = 'https://api.trustedrouter.com/v1';
const catalog = {
  object: 'list',
  data: [
    {
      id: 'z-ai/glm-5.4',
      name: 'Z.ai: GLM 5.4',
      context_length: 1_048_576,
      pricing: { prompt: '0.0000007385', completion: '0.000002321', input_cache_read: '0.00000013715' },
      top_provider: { context_length: 1_048_576, max_completion_tokens: 131_072, is_moderated: false },
      supported_parameters: ['tools', 'tool_choice', 'max_tokens', 'temperature', 'reasoning'],
    },
    { id: 'anthropic/claude-haiku-5.5', context_length: null },
  ],
};

describe('TrustedRouter provider', () => {
  let home: string;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-ai-trustedrouter-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    vi.stubEnv('RELAY_AI_KEY_TRUSTEDROUTER', undefined);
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

  it('is an addable OpenAI-compatible template with the TrustedRouter endpoint', () => {
    const template = getTemplateById('trustedrouter');
    expect(template).toMatchObject({
      name: 'TrustedRouter',
      authType: 'api',
      npm: '@ai-sdk/openai-compatible',
      defaultBaseUrl: baseURL,
      modelSource: 'api-list',
      headers: { 'X-Title': 'Relay AI' },
      supported: true,
    });
    expect(listAddableTemplates(new Set()).map(t => t.id)).toContain('trustedrouter');
  });

  it('adds through the registry flow and keeps vendor-prefixed model IDs', async () => {
    const template = getTemplateById('trustedrouter')!;
    expect(await addProviderFromTemplate(template, 'test-key')).toMatchObject({ added: true, modelCount: 2 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`${baseURL}/models`);
    expect(new Headers((init as RequestInit | undefined)?.headers).get('authorization')).toBe('Bearer test-key');
    expect(new Headers((init as RequestInit | undefined)?.headers).get('x-title')).toBe('Relay AI');
    const [provider] = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(provider!.apiKey).toBe('test-key');
    expect(provider!.headers).toEqual({ 'X-Title': 'Relay AI' });
    expect(provider!.models.map(m => [m.id, m.modelFormat, m.completionsUrl])).toEqual([
      ['z-ai/glm-5.4', 'openai', `${baseURL}/chat/completions`],
      ['anthropic/claude-haiku-5.5', 'openai', `${baseURL}/chat/completions`],
    ]);
  });

  it('reads names, context windows and per-token prices from the model list', async () => {
    const { models, error } = await fetchTemplateModels(getTemplateById('trustedrouter')!, 'test-key');
    expect(error).toBeUndefined();
    expect(models[0]).toMatchObject({
      id: 'z-ai/glm-5.4',
      name: 'Z.ai: GLM 5.4',
      contextWindow: 1_048_576,
      contextWindowSource: 'provider',
      costSource: 'provider',
      isFree: false,
    });
    expect(models[0]!.cost!.input).toBeCloseTo(0.7385);
    expect(models[0]!.cost!.output).toBeCloseTo(2.321);
    expect(models[1]!.contextWindow).toBeGreaterThan(0);
  });

  it('scopes its Claude models so they never take a bare Anthropic ID', () => {
    expect(aliasModelId('anthropic/claude-haiku-5.5', 'trustedrouter')).toBe('anthropic-trustedrouter__anthropic/claude-haiku-5.5');
  });
});
