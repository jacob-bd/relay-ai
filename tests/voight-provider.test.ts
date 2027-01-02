import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addProviderFromTemplate } from '../src/registry/add-template.js';
import { addCustomEndpointProvider } from '../src/registry/custom-endpoint.js';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import { loadRegistryProviders } from '../src/registry/load.js';
import { refreshProviderModels } from '../src/registry/refresh-models.js';
import { modelTestGuard } from '../src/registry/test-state.js';
import { verifyConfiguredPoolMember } from '../src/pool/verify.js';
import { parseFreePool } from '../src/pool/membership.js';
import { poolView } from '../src/ui/pool-api.js';
import { servableMembers } from '../src/core/pool-model.js';
import { getTemplateById, listAddableTemplates } from '../src/provider-templates.js';
import { invalidateKeyringReadCache } from '../src/env.js';

const state = vi.hoisted(() => ({ store: new Map<string, string>() }));
vi.mock('node:dns/promises', () => ({ lookup: async () => [{ address: '192.0.2.1', family: 4 }] }));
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

const baseURL = 'https://gateway.voight.xyz/v1';
const catalog = { data: [{ id: 'qwen/qwen4-35b-a3b' }, { id: 'z-ai/glm-5.3-flash' }] };
const zero = { id: 'qwen/qwen3.8-27b', context_length: 131072, pricing: { prompt: '0', completion: '0' } };
const limited = {
  ...zero,
  free_offer: {
    requires_verification: true, daily_allowance_usd: 1.5, ends_at: '2027-01-05T23:59:59.000Z',
    then_pricing: { prompt: '0.0000001', completion: '0.000001' },
  },
};
const evidence = { text: 'passed', tools: 'passed' } as const;

describe('Voight provider', () => {
  let home: string;
  let fetchMock: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-ai-voight-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    vi.stubEnv('RELAY_AI_KEY_VOIGHT', undefined);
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

  it('is an addable OpenAI-compatible template with the Voight endpoint', () => {
    expect(getTemplateById('voight')).toMatchObject({
      name: 'Voight',
      authType: 'api',
      npm: '@ai-sdk/openai-compatible',
      defaultBaseUrl: baseURL,
      modelSource: 'api-list',
      supported: true,
    });
    expect(listAddableTemplates(new Set()).map(t => t.id)).toContain('voight');
  });

  it('adds through the registry flow and keeps the model IDs', async () => {
    const template = getTemplateById('voight')!;
    expect(await addProviderFromTemplate(template, 'test-key')).toMatchObject({ added: true, modelCount: 2 });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(String(url)).toBe(`${baseURL}/models`);
    expect(new Headers((init as RequestInit | undefined)?.headers).get('authorization')).toBe('Bearer test-key');
    const [provider] = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(provider!.apiKey).toBe('test-key');
    expect(provider!.models.map(m => [m.id, m.modelFormat, m.completionsUrl])).toEqual([
      ['qwen/qwen4-35b-a3b', 'openai', `${baseURL}/chat/completions`],
      ['z-ai/glm-5.3-flash', 'openai', `${baseURL}/chat/completions`],
    ]);
  });

  it('keeps a limited offer available for direct use but out of automatic testing and the Free Pool', async () => {
    fetchMock.mockImplementation(async () => Response.json({ data: [limited] }));
    await addProviderFromTemplate(getTemplateById('voight')!, 'test-key');
    const providers = await loadRegistryProviders(undefined, { agent: 'codex' });
    const member = { providerId: 'voight', modelId: limited.id };
    expect(providers[0]?.models[0]).toMatchObject({
      id: limited.id, cost: { input: 0.1, output: 1 }, freeStatus: 'paid', isFree: false,
    });
    expect(modelTestGuard(member).measureAllowed).toBe(false);
    expect(poolView(providers, parseFreePool(undefined)).candidates).toEqual([]);
    expect(await verifyConfiguredPoolMember(member, providers, new AbortController().signal, { evidence }))
      .toMatchObject({ status: 'skipped', reason: 'Requires verified zero pricing' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([baseURL, 'https://gateway.voight.xyz./v1'])('blocks a legacy zero and saved test at %s before refresh', async baseUrl => {
    fetchMock.mockImplementation(async () => Response.json({ data: [zero] }));
    const { provider } = await addCustomEndpointProvider({
      displayName: 'My gateway', baseUrl, kind: 'openai', apiKey: 'test-key',
    });
    const member = { providerId: provider!.id, modelId: zero.id };
    const original = await loadRegistryProviders(undefined, { agent: 'codex' });
    const result = await verifyConfiguredPoolMember(member, original, new AbortController().signal, { evidence });
    if (result.status !== 'verified') throw new Error(result.reason);
    const pool = { ...parseFreePool(undefined), members: [member], receipts: [result.receipt] };
    expect(servableMembers({ providers: original, pool }, Date.now())).toHaveLength(1);

    // Simulate the old cache, which discarded the offer terms.
    const registry = loadRegistry();
    const cached = registry.providers[0]!.modelsCache!.models[0]!;
    delete cached.conditionalFree;
    saveRegistry(registry);
    const stale = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(stale[0]?.models[0]).toMatchObject({ freeStatus: 'unknown', isFree: false });
    expect(servableMembers({ providers: stale, pool }, Date.now())).toEqual([]);
    expect(poolView(stale, pool).members[0]?.status).toBe('Unavailable');
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockImplementation(async () => Response.json({ data: [limited] }));
    expect(await refreshProviderModels(member.providerId, 'test-key')).toMatchObject({ ok: true });
    const refreshed = await loadRegistryProviders(undefined, { agent: 'codex' });
    expect(refreshed[0]?.models[0]).toMatchObject({ cost: { input: 0.1, output: 1 }, freeStatus: 'paid' });
    expect(servableMembers({ providers: refreshed, pool }, Date.now())).toEqual([]);
  });

  it('clears old free flags only for Voight and preserves an explicit free override', async () => {
    await addProviderFromTemplate(getTemplateById('voight')!, 'test-key');
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    provider.id = 'voight-2';
    const [first, second] = provider.modelsCache!.models;
    Object.assign(first!, { isFree: true, freeStatus: 'verified_free' });
    Object.assign(second!, { isFree: true });
    provider.freeModelIds = [second!.id];
    registry.providers.push({
      ...structuredClone(provider), id: 'custom-voight', templateId: 'custom-openai',
      api: { ...provider.api, url: 'https://gateway.voight.xyz.example/v1' },
    });
    saveRegistry(registry);
    const [voight, other] = loadRegistry(undefined, { persist: false }).providers;
    expect(voight!.modelsCache!.models.map(m => m.isFree)).toEqual([false, false]);
    expect(voight!.freeModelIds).toEqual([second!.id]);
    expect(other!.modelsCache!.models.map(m => m.isFree)).toEqual([true, true]);
  });
});
