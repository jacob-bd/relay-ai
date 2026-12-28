import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { loadPreferences, savePreferences } from '../src/config.js';
import { runPoolCommand } from '../src/pool/command.js';
import { disabledPoolMembers, memberEndpointRevision } from '../src/pool/disabled.js';
import { PoolHealthStore, poolEndpointScope } from '../src/pool/health.js';
import { recordModelTestResult } from '../src/registry/crud.js';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import { materializeRegistry } from '../src/registry/materialize.js';
import { handleUiApiRequest } from '../src/ui/api.js';
import { createMockRequest, createMockResponse } from './helpers/ui-api-test-utils.js';

const test = vi.hoisted(() => vi.fn());
vi.mock('../src/test-model.js', () => ({ testModel: test, checkContextWindow: vi.fn() }));
vi.mock('../src/provider-catalog.js', async original => ({
  ...await original<object>(), fetchProviderCatalog: async () => catalog(), resolveLocalProviderApiKey: async () => 'fake',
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
