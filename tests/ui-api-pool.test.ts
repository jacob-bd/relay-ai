import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { ServerResponse } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkUiPoolMember, handlePoolApi, invalidateUiPoolMember, verifyUiPoolMember } from '../src/ui/pool-api.js';
import { createMockRequest, createMockResponse } from './helpers/ui-api-test-utils.js';
import { loadPreferences, savePreferences } from '../src/config.js';
import { poolEndpointRevision } from '../src/pool/capabilities.js';
import { PoolHealthStore, poolEndpointScope } from '../src/pool/health.js';
import { fetchProviderCatalog } from '../src/provider-catalog.js';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';

const fixture = vi.hoisted(() => ({ providers: [] as any[], verify: vi.fn() }));
vi.mock('../src/provider-catalog.js', () => ({
  fetchProviderCatalog: vi.fn(async () => fixture.providers),
  resolveLocalProviderApiKey: async () => 'fake',
}));
vi.mock('../src/provider-factory.js', () => ({ createLanguageModel: async () => ({}) }));
vi.mock('../src/pool/verify.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/pool/verify.js')>();
  return {
    ...original,
    verifyConfiguredPoolMember: (...args: unknown[]) => fixture.verify(...args),
  };
});

let root: string;
let previous: string | undefined;
const member = { providerId: 'free-account', modelId: 'free' };
const second = { providerId: 'second-account', modelId: 'second-free' };
const baseModel = {
  id: 'free', name: 'Free', npm: '@ai-sdk/openai-compatible', upstreamModelId: 'free',
  contextWindow: 128000, cost: { input: 0, output: 0 },
};
const model = (over: Record<string, unknown>) => ({ ...baseModel, ...over });
const receiptFor = (over: Record<string, unknown> = {}) => ({
  member,
  endpointRevision: poolEndpointRevision({ providerId: member.providerId, npm: baseModel.npm, upstreamModelId: baseModel.id }),
  verifiedAt: Date.now(), expiresAt: Date.now() + 86_400_000,
  targets: ['claude', 'codex'], tools: true, maxOutputTokens: 4096,
  contextWindow: 128000, contextSource: 'provider', reasoningAccounting: 'inside-output',
  effortLevels: [], billingSafe: true, ...over,
});

async function call(body?: unknown) {
  const req = createMockRequest(body ? 'POST' : 'GET', '/api/pool', body ? JSON.stringify(body) : undefined);
  const response = createMockResponse();
  Object.assign(response.res, { once() { return this; }, removeListener() { return this; } });
  await handlePoolApi(req, response.res);
  return { code: response.result.code, body: JSON.parse(response.result.data) };
}

beforeEach(() => {
  previous = process.env.RELAY_AI_HOME;
  root = mkdtempSync(join(tmpdir(), 'relay-ui-pool-'));
  process.env.RELAY_AI_HOME = root;
  fixture.providers = [{
    id: member.providerId, name: 'Free Account', models: [
      model({}),
      model({ id: 'guess', contextWindowEstimated: true }),
      model({ id: 'provider-free', cost: { input: 1, output: 1 }, freeStatus: 'free_provider' }),
      model({ id: 'unsupported', npm: undefined, modelFormat: 'cloud-code' }),
      model({ id: 'paid', cost: { input: 1, output: 1 } }),
      model({ id: 'hidden-free', hidden: true }),
    ],
  }, {
    id: 'second-account', name: 'Second Free Account', models: [model({ id: 'second-free' })],
  }];
  fixture.verify.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
  if (previous === undefined) delete process.env.RELAY_AI_HOME;
  else process.env.RELAY_AI_HOME = previous;
  rmSync(root, { recursive: true, force: true });
});

describe('free pool UI API', () => {
  it('shows the complete free-only catalog with table metadata and account names', async () => {
    const result = await call();
    expect(result.body.candidates.map((item: any) => item.modelId)).toEqual([
      'free', 'guess', 'provider-free', 'unsupported', 'second-free',
    ]);
    const free = result.body.candidates.find((item: any) => item.modelId === 'free');
    expect(free).toMatchObject({
      providerName: 'Free Account', name: 'Free', contextWindow: 128000,
      freeStatus: 'verified_free', canAdd: true, canRouteUntilTested: true,
    });
    expect(free.cost).toEqual({ input: 0, output: 0 });
    expect(result.body.candidates.find((item: any) => item.modelId === 'guess'))
      .toMatchObject({ contextWindowEstimated: true, canAdd: true, canRouteUntilTested: false });
    expect(result.body.candidates.find((item: any) => item.modelId === 'provider-free'))
      .toMatchObject({ canAdd: false, addReason: 'Requires verified zero pricing' });
    expect(result.body.candidates.find((item: any) => item.modelId === 'unsupported'))
      .toMatchObject({ canAdd: false, addReason: 'Unsupported pool transport' });
    expect(result.body.candidates.find((item: any) => item.modelId === 'second-free'))
      .toMatchObject({ providerName: 'Second Free Account' });
  });

  it('adds without testing, persists the enabled toggle and keeps Favorites separate', async () => {
    savePreferences({ favoriteModels: [{ providerId: 'paid', modelId: 'm' }] });
    expect((await call({ action: 'enabled', enabled: true })).code).toBe(200);
    expect((await call({ action: 'add', ...member })).code).toBe(200);
    const result = await call();
    expect(result.body.enabled).toBe(true);
    expect(result.body.members[0]).toMatchObject({ status: 'Needs test', targets: [] });
    expect(loadPreferences().favoriteModels).toEqual([{ providerId: 'paid', modelId: 'm' }]);
    expect((await call({ action: 'add', ...member, modelId: 'guess' })).code).toBe(200);
    expect((await call()).body.members[1]).toMatchObject({ status: 'Needs test', reason: expect.stringMatching(/context size/) });
    expect((await call({ action: 'add', ...member, modelId: 'paid' })).code).toBe(400);
    expect((await call({ action: 'add', ...member, receipts: [] })).code).toBe(400);
  });

  it('does not restore a Ready receipt invalidated while reading an enable request', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receiptFor()] } });
    const pending = call({ action: 'enabled', enabled: true });
    expect(invalidateUiPoolMember(member.providerId, member.modelId)).toBe(true);
    expect(await pending).toEqual({ code: 200, body: { ok: true } });
    expect(loadPreferences().freePool).toMatchObject({ enabled: true, receipts: [] });
  });

  it('moves from the current position after an edit made while reading the request', async () => {
    const third = { ...member, modelId: 'guess' };
    savePreferences({ freePool: { members: [member, second], effort: 'auto', receipts: [] } });
    const pending = call({ action: 'move', ...member, direction: 1 });
    savePreferences({ freePool: { members: [second, member, third], effort: 'high', receipts: [] } });
    expect((await pending).code).toBe(200);
    expect(loadPreferences().freePool).toMatchObject({ members: [second, third, member], effort: 'high' });
  });

  it('keeps a second addition completed while the first was loading the catalog', async () => {
    vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
      await call({ action: 'add', ...second });
      return fixture.providers;
    });
    expect((await call({ action: 'add', ...member })).code).toBe(200);
    expect(loadPreferences().freePool?.members).toEqual([second, member]);
  });

  it.each(['remove', 'remove-batch'])('keeps edits during %s health cleanup', async action => {
    savePreferences({ freePool: { enabled: true, members: [member, second], effort: 'auto', receipts: [receiptFor()] } });
    // The first model is gone from the catalog. Only its old receipt identifies the health entry.
    fixture.providers = fixture.providers.filter(provider => provider.id !== member.providerId);
    const clear = vi.spyOn(PoolHealthStore.prototype, 'clear').mockImplementationOnce(async () => {
      await call({ action: 'enabled', enabled: false });
      return 1;
    });
    const batch = action === 'remove-batch';
    const result = await call(batch ? { action, members: [member, second] } : { action, ...member });
    expect(result).toEqual({ code: 200, body: batch ? { ok: true, removed: 2 } : { ok: true } });
    expect(clear).toHaveBeenCalledTimes(batch ? 2 : 1);
    expect(loadPreferences().freePool).toMatchObject({ enabled: false, members: batch ? [] : [second], receipts: [] });
  });

  it('does not erase a new Disabled verdict when a removed model has already been re-added', async () => {
    const store = new PoolHealthStore();
    const scope = poolEndpointScope(member.providerId, receiptFor().endpointRevision, member.modelId);
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    const clear = PoolHealthStore.prototype.clear;
    vi.spyOn(PoolHealthStore.prototype, 'clear').mockImplementationOnce(async function (this: PoolHealthStore, scopes, options) {
      await call({ action: 'add', ...member });
      await store.record([scope], { kind: 'disabled', note: 'new verdict' });
      return clear.call(this, scopes, options);
    });
    expect((await call({ action: 'remove', ...member })).code).toBe(200);
    expect(loadPreferences().freePool?.members).toEqual([member]);
    expect((await store.disabledFor([scope]))?.note).toBe('new verdict');
  });

  it.each(['check', 'verify'])('refuses to clear a newer Disabled result on %s', async action => {
    const store = new PoolHealthStore();
    const scope = poolEndpointScope(member.providerId, receiptFor().endpointRevision, member.modelId);
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    fixture.verify.mockImplementationOnce(async () => {
      await store.record([scope], { kind: 'disabled', note: 'new verdict' });
      return { status: 'verified', receipt: receiptFor() };
    });
    const run = action === 'check' ? checkUiPoolMember : verifyUiPoolMember;
    const result = await run(member.providerId, member.modelId, new AbortController().signal);
    expect.soft(result?.ok).toBe(false);
    expect.soft(loadPreferences().freePool?.receipts).toEqual([]);
    expect((await store.disabledFor([scope]))?.note).toBe('new verdict');
  });

  it('keeps a rate limit received while the successful check was in flight', async () => {
    const store = new PoolHealthStore();
    const scope = poolEndpointScope(member.providerId, receiptFor().endpointRevision, member.modelId);
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    fixture.verify.mockImplementationOnce(async () => {
      await store.record([scope], { kind: 'rate-limit' });
      return { status: 'verified', receipt: receiptFor() };
    });
    await checkUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(await store.cooldownFor({ id: member.modelId, scopes: [scope] })).toBeGreaterThan(Date.now());
  });

  it.each(['verified', 'skipped'])('preserves a newer test result over a late %s result', async status => {
    const latest = receiptFor({ effortLevels: ['medium'] });
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    fixture.verify.mockImplementationOnce(async () => {
      savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [latest] } });
      return status === 'verified' ? { status, receipt: receiptFor() }
        : { status, reason: 'probe-failed', poolFailure: { kind: 'disabled' } };
    });
    await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(loadPreferences().freePool?.receipts[0]?.effortLevels).toEqual(['medium']);
    expect((await call()).body.members[0].status).toBe('Ready');
  });

  it('rechecks membership after waiting for the lock to record a permanent failure', async () => {
    const store = new PoolHealthStore();
    const scope = poolEndpointScope(member.providerId, receiptFor().endpointRevision, member.modelId);
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    fixture.verify.mockResolvedValueOnce({ status: 'skipped', reason: 'probe-failed', poolFailure: { kind: 'disabled' } });
    const record = PoolHealthStore.prototype.record;
    vi.spyOn(PoolHealthStore.prototype, 'record').mockImplementationOnce(async function (this: PoolHealthStore, ...args) {
      await call({ action: 'remove', ...member });
      return record.apply(this, args);
    });
    await checkUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(await store.disabledFor([scope])).toBeUndefined();
  });

  it('does not treat removal while loading the catalog as a Test before Add', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
      savePreferences({ freePool: { members: [], effort: 'auto', receipts: [] } });
      return fixture.providers;
    });
    fixture.verify.mockResolvedValueOnce({ status: 'verified', receipt: receiptFor() });
    await call({ action: 'verify', ...member });
    expect(loadPreferences().freePool?.receipts).toEqual([]);
  });

  it('reuses a successful Test before Add by storing its receipt, then Add carries it forward', async () => {
    fixture.verify.mockResolvedValueOnce({ status: 'verified', receipt: receiptFor() });
    const tested = await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(tested).toMatchObject({ ok: true, status: 'verified' });
    expect(loadPreferences().freePool?.members).toEqual([]);
    expect(loadPreferences().freePool?.receipts).toHaveLength(1);

    await call({ action: 'add', ...member });
    const result = await call();
    expect(result.body.members[0]).toMatchObject({ status: 'Ready' });
    expect(result.body.members[0].targets).toEqual(expect.arrayContaining(['claude', 'codex', 'antigravity']));
    expect(loadPreferences().freePool?.receipts).toHaveLength(1);
  });

  it('fails closed after a later Test failure without removing membership', async () => {
    savePreferences({ freePool: { enabled: true, members: [member], effort: 'auto', receipts: [receiptFor()] } });
    fixture.verify.mockResolvedValueOnce({ status: 'skipped', reason: 'probe-provider' });
    expect(await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal))
      .toMatchObject({ ok: false, status: 'skipped', reason: 'probe-provider' });
    const result = await call();
    expect(result.body.members[0]).toMatchObject({ status: 'Needs test', targets: [] });
    expect(loadPreferences().freePool?.members).toEqual([member]);
    expect(loadPreferences().freePool?.receipts).toEqual([]);
  });

  it.each(['AbortError', 'TimeoutError'])('preserves Ready and the last Test when Retest all is interrupted by %s', async name => {
    const previousTest = { ok: true, toolsPassed: true, at: '2026-11-01T00:00:00Z' };
    saveRegistry({ schemaVersion: 1, providers: [{
      id: member.providerId, templateId: 'custom-openai', enabled: true, name: 'Free Account',
      api: { npm: baseModel.npm }, authRef: 'fake', addedAt: previousTest.at,
      modelTestResults: { [member.modelId]: previousTest },
    }] });
    savePreferences({ freePool: { enabled: true, members: [member], effort: 'auto', receipts: [receiptFor()] } });
    const controller = new AbortController();
    // Run the real verifier and probe with a caller signal that aborts before the SDK opens a stream.
    const { verifyConfiguredPoolMember } = await vi.importActual<typeof import('../src/pool/verify.js')>('../src/pool/verify.js');
    fixture.verify.mockImplementationOnce((subject, providers, signal) => {
      controller.abort(new DOMException('Interrupted', name));
      return verifyConfiguredPoolMember(subject, providers, signal);
    });
    const result = await checkUiPoolMember(member.providerId, member.modelId, controller.signal, { preserveReceiptOnTransient: true });
    expect.soft(result).toMatchObject({ ok: false, status: 'transient', transient: true });
    expect.soft((await call()).body.members[0].status).toBe('Ready');
    expect(loadRegistry().providers[0].modelTestResults?.[member.modelId]).toEqual(previousTest);
  });

  it.each(['skipped', 'verified'])('ignores a late %s result when Test verification is cancelled', async status => {
    savePreferences({ freePool: { enabled: true, members: [member], effort: 'auto', receipts: [receiptFor()] } });
    const before = loadPreferences().freePool;
    const controller = new AbortController();
    fixture.verify.mockImplementationOnce(async () => {
      controller.abort();
      return status === 'verified' ? { status, receipt: receiptFor({ effortLevels: ['high'] }) }
        : { status, reason: 'probe-failed', poolFailure: { kind: 'canceled' } };
    });
    const result = await verifyUiPoolMember(member.providerId, member.modelId, controller.signal);
    expect.soft(result).toMatchObject({ ok: false, status: 'skipped' });
    expect(loadPreferences().freePool).toEqual(before);
  });

  it.each(['check', 'verify'])('preserves Ready when only the provider cancels a %s', async action => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receiptFor()] } });
    const before = loadPreferences().freePool;
    const signal = new AbortController().signal;
    fixture.verify.mockResolvedValueOnce({ status: 'skipped', reason: 'probe-failed', poolFailure: { kind: 'canceled' } });
    const run = action === 'check' ? checkUiPoolMember : verifyUiPoolMember;
    const result = await run(member.providerId, member.modelId, signal);
    expect(result?.ok).toBe(false);
    expect(signal.aborted).toBe(false);
    expect(loadPreferences().freePool).toEqual(before);
  });

  it('still clears Ready when a completed Retest all probe returns invalid output', async () => {
    savePreferences({ freePool: { enabled: true, members: [member], effort: 'auto', receipts: [receiptFor()] } });
    fixture.verify.mockResolvedValueOnce({ status: 'skipped', reason: 'probe-invalid-output' });
    const result = await checkUiPoolMember(member.providerId, member.modelId, new AbortController().signal, { preserveReceiptOnTransient: true });
    expect(result.status).toBe('failed');
    expect(loadPreferences().freePool?.receipts).toEqual([]);
  });

  it('preserves a concurrent removal and ignores non-pool free entries', async () => {
    savePreferences({ freePool: { enabled: true, members: [member], effort: 'auto', receipts: [] } });
    fixture.verify.mockImplementationOnce(async () => {
      savePreferences({ freePool: { enabled: true, members: [], effort: 'auto', receipts: [] } });
      return { status: 'verified', receipt: receiptFor() };
    });
    await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(loadPreferences().freePool?.members).toEqual([]);
    expect(loadPreferences().freePool?.receipts).toEqual([]);
    await call({ action: 'add', ...member });
    expect((await call()).body.members[0].status).toBe('Needs test');
    expect(await verifyUiPoolMember(member.providerId, 'provider-free', new AbortController().signal)).toBeUndefined();
    expect(await verifyUiPoolMember(member.providerId, 'unsupported', new AbortController().signal)).toBeUndefined();
  });

  it('skips a guessed context size before any provider probe', async () => {
    fixture.verify.mockClear();
    expect(await verifyUiPoolMember(member.providerId, 'guess', new AbortController().signal))
      .toMatchObject({ ok: false, status: 'skipped', reason: 'unverified-context-window' });
    expect(fixture.verify).not.toHaveBeenCalled();
    // Paid models are outside the pool: Test returns no pool result and no probe runs.
    expect(await verifyUiPoolMember(member.providerId, 'paid', new AbortController().signal)).toBeUndefined();
    expect(fixture.verify).not.toHaveBeenCalled();
  });

  it('reports pool probe failures without throwing and clears stale receipts on demand', async () => {
    savePreferences({ freePool: { enabled: true, members: [member], effort: 'auto', receipts: [receiptFor()] } });
    fixture.verify.mockRejectedValueOnce(new Error('upstream said no (key sk-test-secret-1234567890)'));
    const failed = await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(failed).toMatchObject({ ok: false, status: 'skipped', reason: 'pool-verification-failed' });
    expect(failed?.diagnostic).not.toMatch(/sk-test-secret/);
    expect(loadPreferences().freePool?.receipts).toHaveLength(1);

    expect(invalidateUiPoolMember(member.providerId, member.modelId)).toBe(true);
    expect(loadPreferences().freePool?.members).toEqual([member]);
    expect(loadPreferences().freePool?.receipts).toEqual([]);
    expect((await call()).body.members[0].status).toBe('Needs test');
    expect(invalidateUiPoolMember(member.providerId, member.modelId)).toBe(false);
  });

  it('keeps a failed receipt save from throwing out of the helper', async () => {
    fixture.verify.mockResolvedValueOnce({ status: 'verified', receipt: receiptFor({ endpointRevision: 'not-a-hash' }) });
    const result = await verifyUiPoolMember(member.providerId, member.modelId, new AbortController().signal);
    expect(result).toMatchObject({ ok: false, status: 'skipped', reason: 'receipt-save-failed' });
  });

  it.each(['catalog', 'probe'])('preserves Ready when Check reasoning disconnects during the %s', async stage => {
    savePreferences({ freePool: { enabled: true, members: [member], effort: 'auto', receipts: [receiptFor()] } });
    const before = loadPreferences().freePool;
    const req = createMockRequest('POST', '/api/pool', JSON.stringify({ action: 'verify', ...member, reasoning: true }));
    const res = new ServerResponse(req);
    const disconnect = () => { res.destroy(); res.emit('close'); };
    if (stage === 'catalog') {
      vi.mocked(fetchProviderCatalog).mockImplementationOnce(async () => {
        disconnect();
        return fixture.providers;
      });
    }
    fixture.verify.mockImplementationOnce(async () => {
      if (stage === 'probe') disconnect();
      return { status: 'skipped', reason: 'probe-invalid-output' };
    });
    await handlePoolApi(req, res);
    expect.soft(fixture.verify).toHaveBeenCalledTimes(stage === 'catalog' ? 0 : 1);
    expect.soft(loadPreferences().freePool).toEqual(before);
    expect(res.headersSent).toBe(false);
  });

  it('keeps the explicit verify API backward compatible', async () => {
    await call({ action: 'add', ...member });
    fixture.verify.mockResolvedValueOnce({ status: 'verified', receipt: receiptFor() });
    expect((await call({ action: 'verify', ...member })).code).toBe(200);
    expect((await call()).body.members[0].status).toBe('Ready');
  });

  it('reorders by direction and by absolute index', async () => {
    await call({ action: 'add', ...member });
    await call({ action: 'add', providerId: member.providerId, modelId: 'guess' });
    await call({ action: 'add', providerId: 'second-account', modelId: 'second-free' });
    expect((await call()).body.members.map((m: any) => m.modelId)).toEqual(['free', 'guess', 'second-free']);

    expect((await call({ action: 'move', ...member, direction: 1 })).code).toBe(200);
    expect((await call()).body.members.map((m: any) => m.modelId)).toEqual(['guess', 'free', 'second-free']);

    expect((await call({ action: 'move', ...member, toIndex: 2 })).code).toBe(200);
    expect((await call()).body.members.map((m: any) => m.modelId)).toEqual(['guess', 'second-free', 'free']);

    expect((await call({ action: 'move', ...member, toIndex: 9 })).code).toBe(400);
    expect((await call({ action: 'move', ...member })).code).toBe(400);
  });
});
