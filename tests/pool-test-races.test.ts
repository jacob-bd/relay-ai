import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadPreferences, savePreferences } from '../src/config.js';
import { runPoolCommand } from '../src/pool/command.js';
import { disabledPoolMembers, memberEndpointRevision } from '../src/pool/disabled.js';
import { PoolHealthStore, poolEndpointScope } from '../src/pool/health.js';
import { fetchProviderCatalog } from '../src/provider-catalog.js';
import { recordModelTestResult, removeProviderFromRegistry, setContextWindowOverride, setModelHidden, setModelMarkedFree } from '../src/registry/crud.js';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import { materializeRegistry } from '../src/registry/materialize.js';
import { handleUiApiRequest } from '../src/ui/api.js';
import { checkUiPoolMember, poolView, verifyUiPoolMember } from '../src/ui/pool-api.js';
import { currentCatalogReceipts } from '../src/pool/catalog.js';
import { prepareClaudePoolRoutes } from '../src/pool/claude-prepare.js';
import { prepareCodexPoolRoutes } from '../src/pool/codex-prepare.js';
import { buildAntigravityPoolRoutes } from '../src/pool/antigravity.js';
import { servableMembers } from '../src/core/pool-model.js';
import { poolEndpointRevision } from '../src/pool/capabilities.js';
import { createMockRequest, createMockResponse } from './helpers/ui-api-test-utils.js';

const test = vi.hoisted(() => vi.fn());
const probe = vi.hoisted(() => vi.fn());
const effort = vi.hoisted(() => vi.fn(async () => false));
const key = vi.hoisted(() => vi.fn(async () => 'fake'));
vi.mock('../src/pool/probe.js', async original => ({
  ...await original<object>(), probePoolModel: probe, probePoolEffort: effort,
}));
vi.mock('../src/test-model.js', () => ({ testModel: test, checkContextWindow: vi.fn() }));
vi.mock('../src/provider-catalog.js', async original => ({
  ...await original<object>(), fetchProviderCatalog: vi.fn(async () => catalog()), resolveLocalProviderApiKey: key,
}));
vi.mock('../src/provider-factory.js', async original => ({ ...await original<object>(), createLanguageModel: async () => ({}) }));

const member = { providerId: 'custom-local', modelId: 'example' };
const pool = { members: [member], effort: 'auto' as const, receipts: [] };
const pass = { ok: true, toolsPassed: true, latencyMs: 15 };
const fail = { ok: false, poolFailure: { kind: 'disabled' }, error: 'retired' };
const catalog = () => materializeRegistry(loadRegistry(), () => 'fake');
let home: string;
beforeEach(() => {
  home = mkdtempSync(join(tmpdir(), 'relay-pool-test-'));
  vi.stubEnv('RELAY_AI_HOME', home);
  vi.spyOn(console, 'log').mockImplementation(() => {});
  const at = '2026-11-01T00:00:00Z';
  saveRegistry({ schemaVersion: 1, providers: [{
    id: member.providerId, name: 'Test', templateId: 'custom-openai', authRef: 'env:FAKE', enabled: true, addedAt: at,
    api: { npm: '@ai-sdk/openai-compatible', url: 'http://127.0.0.1/v1', headers: { account: 'a' } },
    modelsCache: { fetchedAt: at, models: [{ id: member.modelId, name: 'Local', upstreamModelId: member.modelId,
      modelFormat: 'openai', contextWindow: 128000, contextWindowSource: 'provider', cost: { input: 0, output: 0 } }] },
  }] });
  test.mockReset();
  probe.mockReset();
  key.mockReset();
  effort.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  rmSync(home, { recursive: true, force: true });
});
async function uiTest() {
  const { res, result } = createMockResponse();
  handleUiApiRequest(createMockRequest('POST', '/api/providers/models/test', JSON.stringify(member)), res);
  await vi.waitFor(() => expect(result.data).not.toBe(''));
  expect(result.code).toBe(200);
  return JSON.parse(result.data);
}

it('still accepts a Test before the first Add', async () => {
  test.mockResolvedValueOnce(pass);
  expect((await uiTest()).pool?.ok).toBe(true);
  expect(loadPreferences().freePool?.receipts[0].endpointRevision).toBe(memberEndpointRevision(catalog(), member));
});

it.each(['disabled', 'rate-limit'] as const)('preserves a newer %s when the Test began before the first Add', async kind => {
  const now = Date.now();
  const store = new PoolHealthStore({ now: () => now + 1 });
  const scope = poolEndpointScope(member.providerId, memberEndpointRevision(catalog(), member)!, member.modelId);
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  test.mockImplementationOnce(async () => {
    savePreferences({ freePool: pool });
    await store.record([scope], { kind });
    clock.mockReturnValue(now + 2);
    return pass;
  });
  await uiTest();
  expect(await store.cooldownFor({ id: 'route', scopes: [scope] })).toBeGreaterThan(now);
  if (kind === 'disabled') expect(loadPreferences().freePool?.receipts).toEqual([]);
});

it('does not overwrite a newer Test log while waiting for the health writer', async () => {
  savePreferences({ freePool: pool });
  test.mockResolvedValueOnce(fail);
  const record = PoolHealthStore.prototype.record;
  vi.spyOn(PoolHealthStore.prototype, 'record').mockImplementationOnce(async function (this: PoolHealthStore, ...args) {
    recordModelTestResult(member.providerId, member.modelId, pass);
    return record.apply(this, args);
  });
  await uiTest();
  expect(PoolHealthStore.prototype.record).toHaveBeenCalledOnce();
  expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]?.ok).toBe(true);
});

it('keeps a newer no-tools result even when neither Test started with a receipt', async () => {
  savePreferences({ freePool: pool });
  test.mockImplementationOnce(async () => {
    recordModelTestResult(member.providerId, member.modelId, { ...pass, toolsPassed: false });
    return pass;
  });
  await uiTest();
  expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]?.toolsPassed).toBe(false);
  expect(loadPreferences().freePool?.receipts).toEqual([]);
});

it.each([true, false])('rechecks the endpoint at the final health write (ok=%s)', async ok => {
  savePreferences({ freePool: pool });
  const before = catalog();
  const replace = () => {
    const registry = loadRegistry();
    registry.providers[0].api.url = 'http://127.0.0.1/replacement';
    saveRegistry(registry);
  };
  if (ok) {
    const clear = PoolHealthStore.prototype.clear;
    vi.spyOn(PoolHealthStore.prototype, 'clear').mockImplementationOnce(async function (this: PoolHealthStore, ...args) {
      replace();
      return clear.apply(this, args);
    });
  } else {
    const record = PoolHealthStore.prototype.record;
    vi.spyOn(PoolHealthStore.prototype, 'record').mockImplementationOnce(async function (this: PoolHealthStore, ...args) {
      replace();
      return record.apply(this, args);
    });
  }
  test.mockResolvedValueOnce(ok ? pass : fail);
  await uiTest();
  expect(memberEndpointRevision(catalog(), member)).not.toBe(memberEndpointRevision(before, member));
  expect(loadPreferences().freePool?.receipts).toEqual([]);
  expect((await disabledPoolMembers(before, pool)).size).toBe(0);
});

it.each([['ui', true], ['ui', false], ['cli', true], ['cli', false]] as const)(
  'does not apply an old %s Test result to a replacement endpoint (ok=%s)', async (surface, ok) => {
    savePreferences({ freePool: pool });
    const revision = memberEndpointRevision(catalog(), member);
    test.mockImplementationOnce(async () => {
      const registry = loadRegistry();
      registry.providers[0].api.headers = { account: 'b' };
      saveRegistry(registry);
      return ok ? pass : fail;
    });
    if (surface === 'ui') expect((await uiTest()).ok).toBe(ok);
    else expect(await runPoolCommand(['test', member.providerId, member.modelId])).toBe(ok ? 0 : 1);
    expect(memberEndpointRevision(catalog(), member)).not.toBe(revision);
    expect(loadPreferences().freePool?.receipts).toEqual([]);
    expect((await disabledPoolMembers(catalog(), pool)).size).toBe(0);
    expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]).toBeUndefined();
  },
);

const verified = { text: 'passed', tools: 'passed' } as const;

function configureTransport(preferWebSockets = false, useResponsesLite = false, authType: 'api' | 'oauth' = 'oauth') {
  const registry = loadRegistry();
  const provider = registry.providers[0];
  provider.authType = authType;
  provider.api.npm = '@ai-sdk/openai';
  provider.freeModelIds = [member.modelId];
  Object.assign(provider.modelsCache!.models[0], { preferWebSockets, useResponsesLite, contextWindow: 256000 });
  saveRegistry(registry);
}

it('distinguishes each active OAuth transport, preserving ordinary and key-based revisions', () => {
  const revisions = new Set<string>();
  configureTransport();
  const [provider] = catalog();
  const original = poolEndpointRevision({ providerId: provider.id, authRef: provider.authRef, npm: '@ai-sdk/openai',
    baseURL: provider.models[0].apiBaseUrl, upstreamModelId: member.modelId, headers: provider.headers });
  expect(memberEndpointRevision([provider], member)).toBe(original);
  for (const ws of [true, false]) for (const lite of [true, false]) {
    configureTransport(ws, lite);
    revisions.add(memberEndpointRevision(catalog(), member)!);
    configureTransport(ws, lite, 'api');
    expect(memberEndpointRevision(catalog(), member)).toBe(original);
  }
  expect(revisions.size).toBe(4);
});

it.each([true, false])('ignores a pending HTTP result when the transport changes (passed=%s)', async passed => {
  configureTransport();
  savePreferences({ freePool: pool });
  probe.mockImplementationOnce(async () => {
    configureTransport(passed, !passed);
    return passed ? verified : { text: 'failed', tools: 'failed', poolFailure: { kind: 'disabled' } };
  });
  await runPoolCommand(['verify']);
  expect(probe).toHaveBeenCalledOnce();
  expect(loadPreferences().freePool?.receipts).toEqual([]);
  expect((await disabledPoolMembers(catalog(), pool)).size).toBe(0);
});

it('checks the tested transport at discovery and admission on all pool paths', async () => {
  configureTransport(true, true);
  savePreferences({ freePool: pool });
  const signal = new AbortController().signal;
  expect((await verifyUiPoolMember(member.providerId, member.modelId, signal, { evidence: verified }))?.ok).toBe(true);
  const saved = loadPreferences().freePool!;
  for (const active of [true, false]) {
    configureTransport(active, true);
    const options = { pool: saved, providers: catalog(), receipts: saved.receipts, signal, health: new PoolHealthStore() };
    const expected = active ? 1 : 0;
    expect.soft(poolView(options.providers, saved).members[0].status).toBe(active ? 'Ready' : 'Needs test');
    expect.soft(currentCatalogReceipts(saved, options.providers, 'claude')).toHaveLength(expected);
    expect.soft(servableMembers(options, Date.now())).toHaveLength(expected);
    expect.soft(await prepareClaudePoolRoutes({ ...options, body: { messages: [] } })).toHaveLength(expected);
    expect.soft(await prepareCodexPoolRoutes({ ...options, body: { input: 'Hi' } })).toHaveLength(expected);
    expect.soft(buildAntigravityPoolRoutes({ ...options, apiKeys: new Map([[member.providerId, 'fake']]),
      effortMode: 'rows', maxRows: 1 })).toHaveLength(expected);
  }
});

it.each([true, false])('clears only the deleted account’s proof, including Test before Add (member=%s)', async added => {
  const other = { ...member, providerId: 'custom-local-2' };
  const registry = loadRegistry();
  registry.providers.push({ ...registry.providers[0], id: other.providerId, name: 'Second' });
  saveRegistry(registry);
  const members = added ? [member, other] : [other];
  savePreferences({ freePool: { enabled: true, effort: 'medium', members, receipts: [] }, favoriteModels: [member, other] });
  for (const item of [member, other]) {
    expect((await verifyUiPoolMember(item.providerId, item.modelId, new AbortController().signal,
      { evidence: verified }))?.ok).toBe(true);
  }
  const receipts = loadPreferences().freePool!.receipts;
  expect(receipts).toHaveLength(2);
  expect((await removeProviderFromRegistry(member.providerId, { deleteCredential: false })).removed).toBe(true);
  saveRegistry(registry); // Reuse the very same provider id, key reference and upstream route.
  expect(loadPreferences().favoriteModels).toEqual([other]);
  expect(loadPreferences().freePool).toEqual({ enabled: true, effort: 'medium', members, receipts: [receipts[1]] });
});

function disableProvider(enabled = false) {
  const registry = loadRegistry();
  registry.providers[0].enabled = enabled;
  saveRegistry(registry);
}

it.each(['bulk', 'verify', 'check', 'CLI', 'UI'])('retires failed %s evidence even with a temporary disable', async kind => {
  savePreferences({ freePool: pool });
  const signal = new AbortController().signal;
  expect((await verifyUiPoolMember(member.providerId, member.modelId, signal, { evidence: verified }))?.ok).toBe(true);
  probe.mockImplementationOnce(async () => { disableProvider(); return { text: 'failed', tools: 'failed', failure: 'invalid-output' }; });
  test.mockImplementationOnce(async () => { disableProvider(); return { ...pass, toolsPassed: false }; });
  if (kind === 'bulk') await runPoolCommand(['verify', '--all']);
  if (kind === 'verify') await verifyUiPoolMember(member.providerId, member.modelId, signal);
  if (kind === 'check') await checkUiPoolMember(member.providerId, member.modelId, signal);
  if (kind === 'CLI') await runPoolCommand(['test', member.providerId, member.modelId]);
  if (kind === 'UI') await uiTest();
  expect(loadRegistry().providers[0].enabled).toBe(false);
  disableProvider(true);
  expect(loadPreferences().freePool?.receipts).toEqual([]);
});

it('does not invalidate evidence if the provider was already disabled before Test', async () => {
  savePreferences({ freePool: pool });
  expect((await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal,
    { evidence: verified }))?.ok).toBe(true);
  disableProvider();
  test.mockResolvedValueOnce({ ok: false, error: 'unavailable' });
  await uiTest();
  expect(loadPreferences().freePool?.receipts).toHaveLength(1);
  expect(loadRegistry().providers[0].modelTestResults).toBeUndefined();
});

it.each(['created', 'auth', 'row'])('rejects results for a different account or raw row after %s changes', async change => {
  const registry = loadRegistry();
  const provider = registry.providers[0];
  provider.api.npm = '@ai-sdk/google';
  provider.freeModelIds = [member.modelId, 'models/' + member.modelId];
  saveRegistry(registry);
  savePreferences({ freePool: pool });
  test.mockImplementationOnce(async () => {
    if (change === 'created') provider.addedAt = '2026-12-01T00:00:00Z';
    if (change === 'auth') provider.authType = 'oauth';
    if (change === 'row') provider.modelsCache!.models[0].id = 'models/' + member.modelId;
    saveRegistry(registry);
    return pass;
  });
  await uiTest();
  expect.soft(loadPreferences().freePool?.receipts).toEqual([]);
  expect(loadRegistry().providers[0].modelTestResults).toBeUndefined();
});

it.each(['bulk', 'verify', 'check'])('retires a completed failed %s probe after eligibility changes', async kind => {
  const revoke = configureMarkedFree();
  const signal = new AbortController().signal;
  expect((await verifyUiPoolMember(member.providerId, member.modelId, signal, { evidence: verified }))?.ok).toBe(true);
  probe.mockImplementationOnce(async () => { revoke(); return { text: 'failed', tools: 'failed', failure: 'invalid-output' }; });
  if (kind === 'bulk') await runPoolCommand(['verify', '--all']);
  else if (kind === 'verify') await verifyUiPoolMember(member.providerId, member.modelId, signal);
  else await checkUiPoolMember(member.providerId, member.modelId, signal);
  expect(probe).toHaveBeenCalledOnce();
  expect(loadPreferences().freePool?.receipts).toEqual([]);
});

it.each(['hidden', 'unreadable'])('retires a no-tools result even if the catalog becomes %s during publication', async mode => {
  savePreferences({ freePool: pool });
  const signal = new AbortController().signal;
  expect((await verifyUiPoolMember(member.providerId, member.modelId, signal, { evidence: verified }))?.ok).toBe(true);
  vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
    if (mode === 'unreadable') throw new Error('catalog temporarily unavailable');
    expect(setModelHidden(member.providerId, member.modelId, true).ok).toBe(true);
    return catalog();
  });
  await verifyUiPoolMember(member.providerId, member.modelId, signal, { evidence: { text: 'passed', tools: 'failed' } });
  expect(loadPreferences().freePool?.receipts).toEqual([]);
});

function configureMarkedFree(rawId = member.modelId, google = false) {
  const registry = loadRegistry();
  const provider = registry.providers[0];
  provider.api.url = 'https://mock.invalid/v1';
  if (google) provider.api.npm = '@ai-sdk/google';
  provider.freeModelIds = [rawId];
  Object.assign(provider.modelsCache!.models[0], {
    id: rawId, upstreamModelId: rawId, costSource: 'provider', cost: { input: 2, output: 4 },
  });
  saveRegistry(registry);
  savePreferences({ freePool: pool });
  expect(catalog()[0].models[0]).toMatchObject({ id: member.modelId, userMarkedFree: true });
  return () => expect(setModelMarkedFree(member.providerId, rawId, false).ok).toBe(true);
}

it.each(['plain', 'google'])('rechecks a later %s member after its free override was removed', async kind => {
  const google = kind === 'google';
  const revoke = configureMarkedFree(google ? 'models/' + member.modelId : member.modelId, google);
  const registry = loadRegistry();
  const models = registry.providers[0].modelsCache!.models;
  models.push({ ...models[0], id: 'other', upstreamModelId: 'other', cost: { input: 0, output: 0 } });
  saveRegistry(registry);
  const other = { ...member, modelId: 'other' };
  savePreferences({ freePool: { ...pool, members: [other, member] } });
  probe.mockImplementationOnce(async () => { revoke(); return verified; }).mockResolvedValue(verified);
  await runPoolCommand(['verify']);
  expect(probe).toHaveBeenCalledOnce();
  expect(key).toHaveBeenCalledOnce();
  expect(loadPreferences().freePool?.receipts.map(r => r.member)).toEqual([other]);
});

for (const surface of ['cli', 'ui']) {
  it.each(['catalog', 'credentials', 'reply'])('rechecks live pricing during ' + surface + ' %s', async stage => {
    const registry = loadRegistry();
    const provider = registry.providers[0];
    provider.api.url = 'https://mock.invalid/v1';
    provider.templateId = 'groq';
    provider.modelsCache!.models[0].costSource = 'pricing-feed';
    saveRegistry(registry);
    savePreferences({ freePool: pool });
    const price = (value: number) => writeFileSync(join(home, 'pricing-cache.json'), JSON.stringify({
      models: [{ model_id: member.modelId, pricing: [{ platform: 'groq', tier: 'standard',
        input_per_1m_tokens: value, output_per_1m_tokens: value }] }],
    }));
    price(0);
    vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
      const baseline = catalog();
      if (stage === 'catalog') price(1);
      return baseline;
    });
    key.mockImplementationOnce(async () => { if (stage === 'credentials') price(1); return 'fake'; });
    probe.mockImplementationOnce(async () => { if (stage === 'reply') price(1); return verified; });
    if (surface === 'cli') await runPoolCommand(['verify']);
    else await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect.soft(key).toHaveBeenCalledTimes(stage === 'catalog' ? 0 : 1);
    expect.soft(probe).toHaveBeenCalledTimes(stage === 'reply' ? 1 : 0);
    expect(loadPreferences().freePool?.receipts).toEqual([]);
  });

  it.each(['hide', 'unmark'])('retires stale ' + surface + ' readiness when a no-tools result overlaps an edit (%s)', async edit => {
    const revoke = configureMarkedFree();
    expect((await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal,
      { evidence: verified }))?.ok).toBe(true);
    expect(loadPreferences().freePool?.receipts).toHaveLength(1);
    test.mockImplementationOnce(async () => {
      if (edit === 'hide') expect(setModelHidden(member.providerId, member.modelId, true).ok).toBe(true);
      else revoke();
      return { ...pass, toolsPassed: false };
    });
    if (surface === 'cli') expect(await runPoolCommand(['test', member.providerId, member.modelId])).toBe(0);
    else await uiTest();
    if (edit === 'hide') expect(setModelHidden(member.providerId, member.modelId, false).ok).toBe(true);
    else expect(setModelMarkedFree(member.providerId, member.modelId, true).ok).toBe(true);
    expect.soft(loadPreferences().freePool?.receipts).toEqual([]);
    expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]?.toolsPassed).toBe(false);
  });

  it('preserves earlier evidence for an interrupted ' + surface + ' recheck if a member becomes ineligible', async () => {
    const revoke = configureMarkedFree();
    expect((await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal,
      { evidence: verified }))?.ok).toBe(true);
    const before = loadPreferences().freePool;
    key.mockImplementationOnce(async () => { revoke(); return 'fake'; });
    if (surface === 'cli') await runPoolCommand(['verify', '--all']);
    else await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(probe).not.toHaveBeenCalled();
    expect(loadPreferences().freePool).toEqual(before);
  });

  for (const change of ['free revocation', 'context reduction']) {
    it.each(['credentials', 'base', 'effort'])('stops ' + surface + ' probes on ' + change + ' during %s', async phase => {
      savePreferences({ freePool: pool });
      const revoke = change === 'free revocation' ? configureMarkedFree()
        : () => expect(setContextWindowOverride(member.providerId, member.modelId, 64000).ok).toBe(true);
      vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
        const providers = catalog();
        Object.assign(providers[0].models[0], { reasoning: true, reasoningEffortLevels: ['medium', 'high'] });
        return providers;
      });
      key.mockImplementationOnce(async () => { if (phase === 'credentials') revoke(); return 'fake'; });
      probe.mockImplementationOnce(async () => { if (phase === 'base') revoke(); return verified; });
      effort.mockImplementationOnce(async () => { if (phase === 'effort') revoke(); return true; });
      if (surface === 'cli') await runPoolCommand(['verify', '--reasoning']);
      else await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal, { reasoning: true });
      expect(key).toHaveBeenCalledOnce();
      expect.soft(probe).toHaveBeenCalledTimes(phase === 'credentials' ? 0 : 1);
      expect.soft(effort).toHaveBeenCalledTimes(phase === 'effort' ? 1 : 0);
      expect(loadPreferences().freePool?.receipts).toEqual([]);
    });
  }
}

it.each(['no tools', 'failed'] as const)('an in-flight bulk pass cannot overrule a newer CLI Test (%s)', async kind => {
  savePreferences({ freePool: pool });
  const result = kind === 'no tools' ? { ...pass, toolsPassed: false } : { ok: false, error: 'incomplete' };
  test.mockResolvedValueOnce(result);
  probe.mockImplementationOnce(async () => {
    expect(await runPoolCommand(['test', member.providerId, member.modelId])).toBe(result.ok ? 0 : 1);
    return verified;
  });
  await runPoolCommand(['verify']);
  expect(probe).toHaveBeenCalledOnce();
  expect.soft(loadPreferences().freePool?.receipts).toEqual([]);
  expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]).toMatchObject(result);
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining('0 verified'));
});

it('does not record a canceled CLI Test or replace earlier evidence', async () => {
  recordModelTestResult(member.providerId, member.modelId, pass);
  test.mockResolvedValueOnce({ ok: false, error: 'canceled', poolFailure: { kind: 'canceled' } });
  expect(await runPoolCommand(['test', member.providerId, member.modelId])).toBe(1);
  expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]).toMatchObject(pass);
});

it.each(['cli', 'ui'])('the %s no-tools Test retires an old receipt even below the pool window', async surface => {
  savePreferences({ freePool: pool });
  test.mockResolvedValueOnce(pass);
  expect((await uiTest()).pool?.ok).toBe(true);
  expect(loadPreferences().freePool?.receipts).toHaveLength(1);
  expect(setContextWindowOverride(member.providerId, member.modelId, 64000, 'user').ok).toBe(true);
  test.mockResolvedValueOnce({ ...pass, toolsPassed: false });
  if (surface === 'cli') expect(await runPoolCommand(['test', member.providerId, member.modelId])).toBe(0);
  else await uiTest();
  expect(setContextWindowOverride(member.providerId, member.modelId, null, 'user').ok).toBe(true);
  expect(loadPreferences().freePool?.receipts).toEqual([]);
  expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]?.toolsPassed).toBe(false);
});

it.each(['probe', 'later', 'health'] as const)('bulk verification respects a newer no-tools Test during %s', async phase => {
  const second = { ...member, modelId: 'second' };
  const registry = loadRegistry();
  const models = registry.providers[0].modelsCache!.models;
  models.push({ ...models[0], id: second.modelId, upstreamModelId: second.modelId });
  saveRegistry(registry);
  savePreferences({ freePool: { ...pool, members: [member, second] } });
  const invalidate = () => recordModelTestResult(member.providerId, member.modelId, { ...pass, toolsPassed: false });
  if (phase === 'health') {
    const clear = PoolHealthStore.prototype.clear;
    vi.spyOn(PoolHealthStore.prototype, 'clear').mockImplementationOnce(async function (this: PoolHealthStore, ...args) {
      invalidate();
      return clear.apply(this, args);
    });
  }
  probe.mockImplementationOnce(async () => {
    if (phase === 'probe') invalidate();
    return verified;
  }).mockImplementationOnce(async () => {
    if (phase === 'later') invalidate();
    return verified;
  });
  await runPoolCommand(['verify']);
  expect(probe).toHaveBeenCalledTimes(2);
  expect(loadPreferences().freePool?.receipts.map(r => r.member)).toEqual([second]);
  expect(console.log).toHaveBeenCalledWith(expect.stringContaining('1 verified'));
});

it.each([true, false])('invalidates a Ready receipt on a no-tools Test during a check (added=%s)', async added => {
  if (added) savePreferences({ freePool: pool });
  test.mockResolvedValueOnce(pass);
  expect((await uiTest()).pool?.ok).toBe(true);
  expect(loadPreferences().freePool?.receipts).toHaveLength(1);
  test.mockResolvedValueOnce({ ...pass, toolsPassed: false });
  probe.mockImplementationOnce(async () => {
    await uiTest();
    return verified;
  });
  await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
  expect(probe).toHaveBeenCalledOnce();
  expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]?.toolsPassed).toBe(false);
  expect(loadPreferences().freePool?.receipts).toEqual([]);
});

it.each([true, false])('respects a no-tools Test after reverting to an estimate (aborted=%s)', async aborted => {
  test.mockResolvedValueOnce(pass);
  expect((await uiTest()).pool?.ok).toBe(true);
  const controller = new AbortController();
  vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
    if (aborted) controller.abort();
    const providers = catalog();
    providers[0].models[0].contextWindowEstimated = true;
    return providers;
  });
  await verifyUiPoolMember(member.providerId, member.modelId, controller.signal, {
    evidence: { text: 'passed', tools: 'failed' },
  });
  expect(loadPreferences().freePool?.receipts).toHaveLength(aborted ? 1 : 0);
  expect(probe).not.toHaveBeenCalled();
});

it.each(['cli', 'ui'] as const)('does not contact a provider disabled during %s catalog load', async surface => {
  savePreferences({ freePool: pool });
  vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
    const stale = catalog();
    const registry = loadRegistry();
    registry.providers[0].enabled = false;
    saveRegistry(registry);
    return stale;
  });
  probe.mockResolvedValueOnce(verified);
  if (surface === 'cli') await runPoolCommand(['verify']);
  else {
    const { res, result } = createMockResponse();
    handleUiApiRequest(createMockRequest('POST', '/api/pool', JSON.stringify({ ...member, action: 'verify' })), res);
    await vi.waitFor(() => expect(result.data).not.toBe(''));
  }
  expect(loadRegistry().providers[0].enabled).toBe(false);
  expect(probe).not.toHaveBeenCalled();
  expect(loadPreferences().freePool?.receipts).toEqual([]);
});
