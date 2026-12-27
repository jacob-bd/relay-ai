import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { aliasModelId } from '../src/proxy.js';
import { addProviderFromTemplate } from '../src/registry/add-template.js';
import { loadRegistryProviders } from '../src/registry/load.js';
import { providerKind } from '../src/registry/provider-kind.js';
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

const baseURL = 'https://api.bf16.ai/v1';
const catalog = {
  object: 'list',
  data: [
    {
      id: 'bf16/auto',
      name: 'Smart Router (Balanced)',
      context_length: 1048576,
    },
    {
      id: 'deepseek/deepseek-v4.1-flash-uncensored',
      name: 'DeepSeek V4.1 Flash 1214 (Uncensored)',
      context_length: 1048576,
      pricing: { prompt: '0.0000000765', completion: '0.000000342', input_cache_read: '0.00000003' },
    },
    {
      id: 'deepseek/deepseek-v4.1-flash-uncensored-fast',
      name: 'DeepSeek V4.1 Flash 1214 Fast (Uncensored)',
      context_length: 1048576,
      pricing: { prompt: '0.000000108', completion: '0.000000405', input_cache_read: '0.00000005' },
    },
    {
      id: 'qwen/qwen4-35b-a3b-uncensored',
      name: 'Qwen4 35B-A3B (Uncensored)',
      context_length: 1048576,
      pricing: { prompt: '0.000000058', completion: '0.00000034', input_cache_read: '0.00000002' },
    },
    {
      id: 'zai-org/glm-5.4-uncensored',
      name: 'GLM-5.4 (Uncensored)',
      context_length: 1048576,
      pricing: { prompt: '0.000002', completion: '0.0000044', input_cache_read: '0.00000028' },
    },
  ],
};

describe('bf16.ai provider', () => {
  let home: string;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-ai-bf16-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    vi.stubEnv('RELAY_AI_KEY_BF16', undefined);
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

  it('is an addable OpenAI-compatible template with the bf16.ai endpoint', () => {
    const template = getTemplateById('bf16');
    expect(template).toMatchObject({
      name: 'bf16.ai',
      authType: 'api',
      npm: '@ai-sdk/openai-compatible',
      defaultBaseUrl: baseURL,
      signupUrl: 'https://bf16.ai/docs/api-keys',
      modelSource: 'api-list',
      supported: true,
    });
    expect(listAddableTemplates(new Set()).map(t => t.id)).toContain('bf16');
    expect(providerKind('bf16')).toBe('bf16');
  });

  it('adds through the registry flow and parses vendor-prefixed IDs, context windows, and pricing', async () => {
    const template = getTemplateById('bf16')!;
    expect(await addProviderFromTemplate(template, 'test-key')).toMatchObject({ added: true, modelCount: 5 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`${baseURL}/models`);
    expect(new Headers((init as RequestInit | undefined)?.headers).get('authorization')).toBe('Bearer test-key');
    const [provider] = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(provider!.apiKey).toBe('test-key');
    expect(provider!.models.map(m => [m.id, m.modelFormat, m.completionsUrl, m.contextWindow])).toEqual([
      ['bf16/auto', 'openai', `${baseURL}/chat/completions`, 1048576],
      ['deepseek/deepseek-v4.1-flash-uncensored', 'openai', `${baseURL}/chat/completions`, 1048576],
      ['deepseek/deepseek-v4.1-flash-uncensored-fast', 'openai', `${baseURL}/chat/completions`, 1048576],
      ['qwen/qwen4-35b-a3b-uncensored', 'openai', `${baseURL}/chat/completions`, 1048576],
      ['zai-org/glm-5.4-uncensored', 'openai', `${baseURL}/chat/completions`, 1048576],
    ]);
    expect(provider!.models[1]?.cost).toEqual({ input: 0.0765, output: 0.342, cache_read: 0.03 });
    expect(provider!.models[2]?.cost).toEqual({ input: 0.108, output: 0.405, cache_read: 0.05 });
    expect(provider!.models[3]?.cost).toEqual({ input: 0.058, output: 0.34, cache_read: 0.02 });
    expect(provider!.models[4]?.cost).toEqual({ input: 2, output: 4.4, cache_read: 0.28 });
  });

  it('scopes vendor-prefixed model IDs under the bf16 provider alias', () => {
    expect(aliasModelId('deepseek/deepseek-v4.1-flash-uncensored', 'bf16'))
      .toBe('anthropic-bf16__deepseek/deepseek-v4.1-flash-uncensored');
  });
});
