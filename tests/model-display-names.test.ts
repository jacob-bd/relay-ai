import { createServer } from 'node:http';
import { once } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildAppCatalogFile } from '../src/codex/catalog.js';
import { buildFavoritesAppCatalog, buildFavoritesCodexCatalog, codexCliFavoritesSlug } from '../src/codex/favorites-catalog.js';
import { composeMixedCodexCatalog } from '../src/codex/mixed-catalog.js';
import { resolveCodexRoute } from '../src/codex/routing.js';
import { startCodexProxy } from '../src/codex-proxy.js';
import { listRelayModels } from '../src/core/catalog.js';
import { resolveAntigravityBootModel } from '../src/antigravity.js';
import { buildAntigravityRoutes } from '../src/antigravity/catalog.js';
import { filterModelsBySearch } from '../src/prompts.js';
import { setModelDisplayNameOverride } from '../src/registry/crud.js';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import { cachedModelToLocal } from '../src/registry/materialize.js';
import { getProviderModels } from '../src/registry/provider-models.js';
import type { RegistryProvider } from '../src/registry/types.js';
import type { ResolvedFavorite } from '../src/favorites-resolver.js';
import type { LocalProvider } from '../src/types.js';

const modelId = 'gpt-6.3-astra';
const wireId = 'gpt-6.3-astra-wire';
const alpha = 'openai-oauth';
const beta = 'openai-oauth-2';
const label = "Team A’s GPT-6.3 Astra";
const fixture = (id: string): RegistryProvider => ({
  id, name: id === alpha ? 'Team A' : 'Team B', templateId: 'openai', enabled: true,
  authType: 'oauth', authRef: `keyring:provider:${id}`, addedAt: '2026-12-01',
  api: { npm: '@ai-sdk/openai-compatible', url: 'https://fixture.invalid/v1' },
  modelsCache: { fetchedAt: '2026-12-01', models: [{
    id: modelId, name: 'GPT-6.3 Astra', upstreamModelId: wireId, modelFormat: 'openai', contextWindow: 100_000,
  }] },
});

function favorites(): ResolvedFavorite[] {
  return loadRegistry().providers.map(provider => ({
    providerId: provider.id, providerName: provider.name,
    apiKey: `fixture-${provider.id}`, authType: 'oauth', oauthAccountId: `account-${provider.id}`,
    model: cachedModelToLocal(getProviderModels(provider)[0]!, provider)!,
  }));
}

beforeEach(() => saveRegistry({ schemaVersion: 1, providers: [fixture(alpha), fixture(beta)] }));
afterEach(() => vi.restoreAllMocks());

describe('custom model display names', () => {
  it('round-trips account-scoped names and resets to the current original without touching cache', () => {
    const baseline = loadRegistry();
    expect(setModelDisplayNameOverride(alpha, modelId, ` ${label} `)).toEqual({ ok: true, customDisplayName: label });
    expect(setModelDisplayNameOverride(beta, modelId, 'Team B’s Astra').ok).toBe(true);
    const next = loadRegistry();
    expect(next.providers.map(({ modelDisplayNameOverrides, ...provider }) => provider)).toEqual(baseline.providers);
    expect(favorites().map(f => f.model)).toEqual([
      expect.objectContaining({ id: modelId, name: 'GPT-6.3 Astra', customDisplayName: label, upstreamModelId: wireId }),
      expect.objectContaining({ id: modelId, name: 'GPT-6.3 Astra', customDisplayName: 'Team B’s Astra', upstreamModelId: wireId }),
    ]);
    expect(listRelayModels().find(model => model.providerId === alpha)).toMatchObject({ displayName: label });
    next.providers[0]!.modelsCache!.models[0]!.name = 'New original';
    saveRegistry(next);
    expect(setModelDisplayNameOverride(alpha, modelId, null).ok).toBe(true);
    expect(loadRegistry().providers[0]!.modelDisplayNameOverrides).toBeUndefined();
    expect(favorites()[0]!.model).not.toHaveProperty('customDisplayName');
    expect(favorites()[0]!.model.name).toBe('New original');
    expect(loadRegistry().providers[1]!.modelDisplayNameOverrides).toEqual({ [modelId]: 'Team B’s Astra' });
  });

  it('retains absent overrides, rejects new unknown models and can reset a stale entry', () => {
    expect(setModelDisplayNameOverride(alpha, modelId, label).ok).toBe(true);
    const stored = loadRegistry();
    stored.providers[0]!.modelsCache!.models = [];
    saveRegistry(stored);
    expect(getProviderModels(loadRegistry().providers[0]!)).toEqual([]);
    expect(setModelDisplayNameOverride(alpha, modelId, 'Unavailable').ok).toBe(false);
    saveRegistry({ ...stored, providers: [{ ...stored.providers[0]!, modelsCache: fixture(alpha).modelsCache }, stored.providers[1]!] });
    expect(favorites()[0]!.model).toMatchObject({ customDisplayName: label });
    saveRegistry(stored);
    expect(setModelDisplayNameOverride(alpha, modelId, null).ok).toBe(true);
    expect(loadRegistry().providers[0]!.modelDisplayNameOverrides).toBeUndefined();
  });

  it('validates names and keeps unusual model keys as data', () => {
    for (const invalid of ['', '  ', 'A\nB', 'A\u001bB', 'A\u0085B', 'A\u2028B', 'x'.repeat(201), false]) {
      expect(setModelDisplayNameOverride(alpha, modelId, invalid).ok).toBe(false);
    }
    const stored = loadRegistry();
    stored.providers[0]!.modelsCache!.models.push({ ...stored.providers[0]!.modelsCache!.models[0]!, id: '__proto__' });
    stored.providers[0]!.modelDisplayNameOverrides = { 'bad id': 'ignored', bad: '\u001b' };
    saveRegistry(stored);
    expect(loadRegistry().providers[0]!.modelDisplayNameOverrides).toBeUndefined();
    expect(setModelDisplayNameOverride(alpha, '__proto__', 'legal label').ok).toBe(true);
    expect(Object.hasOwn(loadRegistry().providers[0]!.modelDisplayNameOverrides!, '__proto__')).toBe(true);
  });

  it('uses the registry ID before normalizing a model and supports manually added models', () => {
    const provider = { ...fixture('custom-google'), enabled: false, authType: 'api' as const,
      api: { npm: '@ai-sdk/google', url: 'https://fixture.invalid/v1' } };
    provider.modelsCache!.models[0] = { id: 'models/gemini-2.5-pro', name: 'models/Gemini Pro', upstreamModelId: 'models/gemini-wire', modelFormat: 'openai' };
    const manual = { id: 'manual-chat', name: 'Manual original', upstreamModelId: 'manual-chat', modelFormat: 'openai' as const, source: 'manual' as const, validatedAt: '2026-12-01' };
    const manualProvider = { ...fixture('custom-manual'), templateId: 'custom-openai', authType: 'api' as const, manualModels: [manual] };
    saveRegistry({ schemaVersion: 1, providers: [provider, manualProvider] });
    expect(setModelDisplayNameOverride(provider.id, 'models/gemini-2.5-pro', 'models/My Gemini').ok).toBe(true);
    expect(setModelDisplayNameOverride(manualProvider.id, manual.id, 'Personal').ok).toBe(true);
    const [google, local] = loadRegistry().providers;
    expect(cachedModelToLocal(getProviderModels(google!)[0]!, google!)).toMatchObject({
      id: 'gemini-2.5-pro', registryModelId: 'models/gemini-2.5-pro', name: 'Gemini Pro',
      customDisplayName: 'models/My Gemini', upstreamModelId: 'gemini-wire',
    });
    expect(getProviderModels(local!).find(m => m.id === manual.id)?.name).toBe('Manual original');
    expect(local!.modelDisplayNameOverrides?.[manual.id]).toBe('Personal');
  });

  it('changes only display_name in all Codex catalogs and preserves original lookup names', () => {
    const plain = favorites();
    const native = { ...buildFavoritesCodexCatalog(undefined, [plain[0]!]).models[0]!, slug: 'gpt-5.5', display_name: 'Native' };
    const catalogs = (entries: ResolvedFavorite[]) => [
      buildAppCatalogFile([entries[0]!.model as LocalProvider['models'][number]], 'Team A', modelId),
      buildFavoritesAppCatalog(entries), buildFavoritesCodexCatalog(undefined, entries),
      composeMixedCodexCatalog({ nativeModels: [native], visibleRelay: entries.map(entry => ({
        resolved: entry, slug: codexCliFavoritesSlug(entry.providerId, entry.model.id),
      })), subagentRelay: [], selectedSlug: codexCliFavoritesSlug(alpha, modelId), externalMultiAgentVersion: 'v1' }),
    ];
    const before = catalogs(plain);
    expect(setModelDisplayNameOverride(alpha, modelId, label).ok).toBe(true);
    const renamed = favorites();
    const after = catalogs(renamed);
    before.forEach((catalog, i) => {
      const target = i === 3 ? 1 : 0;
      expect(after[i]).toEqual({ models: catalog.models.map((model, j) => j === target ? { ...model, display_name: label } : model) });
    });
    const model = renamed[0]!.model as LocalProvider['models'][number];
    expect(filterModelsBySearch([model], 'Team A')).toEqual([model]);
    expect(filterModelsBySearch([model], 'GPT-6.3 Astra')).toEqual([model]);
    expect(filterModelsBySearch([model], modelId)).toEqual([model]);
    const provider = { id: alpha, name: 'Team A', apiKey: 'fixture', models: [model] };
    expect(resolveAntigravityBootModel(provider, 'GPT-6.3 Astra').model).toBe(model);
    expect(resolveAntigravityBootModel(provider, label).model).toBeNull();
    const routes = buildAntigravityRoutes([renamed[0]!, { ...renamed[0]!, model: { ...model, id: 'other-model' } }]);
    expect(new Set(routes.map(route => route.displayName)).size).toBe(routes.length);
    expect(routes.every(route => route.displayName.includes(label))).toBe(true);
  });

  it('dispatches renamed models to their exact account and upstream wire ID, with native routing unchanged', async () => {
    const received: Array<{ authorization?: string; model: string }> = [];
    const upstream = createServer(async (req, res) => {
      let body = '';
      for await (const chunk of req) body += chunk;
      received.push({ authorization: req.headers.authorization, model: JSON.parse(body).model });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.end('data: {"id":"chatcmpl-fixture","choices":[{"index":0,"delta":{"content":"ok"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
    });
    upstream.listen(0, '127.0.0.1');
    await once(upstream, 'listening');
    const baseURL = `http://127.0.0.1:${(upstream.address() as { port: number }).port}/v1`;
    const routes = (entries: ResolvedFavorite[]) => entries.map(entry => {
      const model = entry.model as LocalProvider['models'][number];
      const provider = { id: entry.providerId, name: entry.providerName, apiKey: entry.apiKey, models: [model] };
      const route = resolveCodexRoute(provider, model, entry.apiKey);
      // Mock only the upstream transport; compare actual account/identity fields before dispatch.
      return { ...route, baseURL, modelId: codexCliFavoritesSlug(entry.providerId, model.id) };
    });
    const baseline = routes(favorites());
    expect(setModelDisplayNameOverride(alpha, modelId, label).ok).toBe(true);
    expect(setModelDisplayNameOverride(beta, modelId, label).ok).toBe(true);
    const custom = routes(favorites());
    expect(custom).toEqual(baseline);
    const capability = 'M'.repeat(43);
    const native = vi.fn(async () => new Response('native', { headers: { 'content-type': 'text/event-stream' } }));
    try {
      for (const mixed of [false, true]) {
        const proxy = await startCodexProxy(custom, { requireAuth: false, ...(mixed ? {
          mixedNative: { nativeModelIds: new Set(['gpt-5.5']), capability, nativeFetchImpl: native },
        } : {}) });
        const send = (model: string) => fetch(`http://127.0.0.1:${proxy.port}${mixed ? `/_relay-codex/${capability}` : ''}/v1/responses`, {
          method: 'POST', headers: { authorization: 'Bearer native-fixture' }, body: JSON.stringify({ model, input: 'fixture', stream: true }),
        });
        try {
          for (const route of custom) expect(await (await send(route.modelId)).text()).toContain('response.completed');
          if (mixed) {
            expect(await (await send('gpt-5.5')).text()).toBe('native');
            expect((await send(label)).status).toBe(404);
          }
        } finally { proxy.close(); }
      }
      expect(native).toHaveBeenCalledOnce();
      expect(received).toEqual([alpha, beta, alpha, beta].map(id => ({ authorization: `Bearer fixture-${id}`, model: wireId })));
    } finally { upstream.closeAllConnections(); upstream.close(); }
  });
});
