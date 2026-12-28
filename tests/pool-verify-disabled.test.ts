import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runPoolCommand } from '../src/pool/command.js';
import { savePreferences, loadPreferences } from '../src/config.js';
import { PoolHealthStore, poolEndpointScope } from '../src/pool/health.js';
import { poolEndpointRevision } from '../src/pool/capabilities.js';
import { probePoolEffort, probePoolModel } from '../src/pool/probe.js';
import { fetchProviderCatalog } from '../src/provider-catalog.js';
import type { LocalProvider } from '../src/types.js';

const fixture = vi.hoisted(() => ({
  provider: {
    id: 'account-2', name: 'Account 2', apiKey: 'k',
    models: [{
      id: 'free-model', name: 'Free model', family: '', brand: '', modelFormat: 'openai',
      upstreamModelId: 'free-model', npm: '@ai-sdk/openai-compatible',
      apiBaseUrl: 'http://127.0.0.1:1/v1', contextWindow: 128000, reasoning: false,
      cost: { input: 0, output: 0 },
    }],
  },
}));
const provider = fixture.provider as LocalProvider;
const probeResult = vi.hoisted(() => ({ ok: true }));

vi.mock('../src/provider-catalog.js', () => ({
  fetchProviderCatalog: vi.fn(async () => [fixture.provider]),
  resolveLocalProviderApiKey: vi.fn(async () => 'key'),
}));
vi.mock('../src/provider-factory.js', () => ({
  createLanguageModel: vi.fn(async () => ({})),
  effortProviderOptions: vi.fn(() => ({})),
}));
vi.mock('../src/provider-runtime.js', () => ({ providerRefreshToken: () => undefined }));
vi.mock('../src/pool/probe.js', () => ({
  probePoolModel: vi.fn(async () => probeResult.ok
    ? { text: 'passed' as const, tools: 'passed' as const }
    : { text: 'failed' as const, tools: 'failed' as const, failure: 'provider' as const }),
  probePoolEffort: vi.fn(async () => false),
}));

let home: string;
let previousHome: string | undefined;
beforeEach(() => {
  previousHome = process.env.RELAY_AI_HOME;
  home = mkdtempSync(join(tmpdir(), 'relay-pool-verify-disabled-'));
  process.env.RELAY_AI_HOME = home;
  vi.spyOn(console, 'log').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
  if (previousHome === undefined) delete process.env.RELAY_AI_HOME; else process.env.RELAY_AI_HOME = previousHome;
  rmSync(home, { recursive: true, force: true });
});

describe('pool command verification and health', () => {
  const model = fixture.provider.models[0]!;
  const revision = poolEndpointRevision({ providerId: 'account-2', npm: model.npm, baseURL: model.apiBaseUrl, upstreamModelId: 'free-model' });
  const scope = poolEndpointScope('account-2', revision, 'free-model');
  const receipt = { member: { providerId: 'account-2', modelId: 'free-model' }, endpointRevision: revision, verifiedAt: 1, expiresAt: 2,
    targets: ['codex' as const], tools: true, maxOutputTokens: 4096, contextWindow: 128000, contextSource: 'provider' as const,
    reasoningAccounting: 'inside-output' as const, effortLevels: [], billingSafe: true };
  const member = receipt.member;
  const pass = { text: 'passed', tools: 'passed' } as const;

  it('does not invalidate a Ready receipt on cancellation while waiting to save a failure', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
    const before = loadPreferences().freePool;
    const listeners = process.listeners('SIGINT');
    const record = PoolHealthStore.prototype.record;
    vi.spyOn(PoolHealthStore.prototype, 'record').mockImplementationOnce(async function (this: PoolHealthStore, ...args) {
      process.listeners('SIGINT').find(fn => !listeners.includes(fn))!('SIGINT');
      return record.apply(this, args);
    });
    vi.mocked(probePoolModel).mockResolvedValueOnce({ text: 'failed', tools: 'failed', poolFailure: { kind: 'disabled' } });
    expect(await runPoolCommand(['verify', '--all'])).toBe(1);
    expect(PoolHealthStore.prototype.record).toHaveBeenCalledOnce();
    expect(await new PoolHealthStore().disabledFor([scope])).toBeUndefined();
    expect(loadPreferences().freePool).toEqual(before);
  });

  it('stops on provider cancellation of an effort check without re-enabling the member', async () => {
    const store = new PoolHealthStore();
    await store.record([scope], { kind: 'disabled', note: 'retest' });
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [{ ...receipt, effortLevels: ['high'] }] } });
    const before = loadPreferences().freePool;
    vi.mocked(fetchProviderCatalog).mockResolvedValueOnce([
      { ...provider, models: [{ ...model, reasoning: true, reasoningEffortLevels: ['low', 'high'] }] },
    ]);
    vi.mocked(probePoolModel).mockResolvedValueOnce(pass);
    vi.mocked(probePoolEffort).mockClear().mockResolvedValueOnce('canceled');
    await runPoolCommand(['verify', '--reasoning']);
    expect.soft(probePoolEffort).toHaveBeenCalledOnce();
    expect.soft(loadPreferences().freePool).toEqual(before);
    expect((await store.disabledFor([scope]))?.note).toBe('retest');
  });

  it.each([true, false])('does not let a single CLI Test replace newer evidence (ok=%s)', async ok => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    const testModel = vi.fn(async () => {
      savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
      return ok ? { ok, toolsPassed: true } : { ok, poolFailure: { kind: 'disabled' } };
    });
    vi.doMock('../src/test-model.js', () => ({ testModel, checkContextWindow: vi.fn() }));
    try {
      expect(await runPoolCommand(['test', member.providerId, member.modelId])).toBe(ok ? 0 : 1);
      expect(testModel).toHaveBeenCalledOnce();
      expect(console.error).not.toHaveBeenCalled();
      expect(loadPreferences().freePool?.receipts.map(r => r.verifiedAt)).toEqual([1]);
      expect(await new PoolHealthStore().disabledFor([scope])).toBeUndefined();
    } finally { vi.doUnmock('../src/test-model.js'); }
  });

  it('distinguishes repeated Disabled verdicts in the same millisecond', async () => {
    const store = new PoolHealthStore({ now: () => 100 });
    const result = { kind: 'disabled', note: 'same' } as const;
    await store.record([scope], result);
    const previous = await store.disabledFor([scope]);
    await store.record([scope], result);
    expect(await store.disabledFor([scope])).not.toEqual(previous);
  });

  it('keeps a Ready receipt on provider cancellation of a single CLI test', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
    const before = loadPreferences().freePool;
    const testModel = vi.fn(async () => ({ ok: false, poolFailure: { kind: 'canceled' } }));
    vi.doMock('../src/test-model.js', () => ({ testModel, checkContextWindow: vi.fn() }));
    try {
      expect(await runPoolCommand(['test', member.providerId, member.modelId])).toBe(1);
      expect(testModel).toHaveBeenCalledOnce();
      expect(console.error).not.toHaveBeenCalled();
      expect(loadPreferences().freePool).toEqual(before);
    } finally { vi.doUnmock('../src/test-model.js'); }
  });

  it.each(['base', 'first effort', 'last effort', 'health lookup'])(
    'keeps prior results and stops the interrupted check during %s', async phase => {
      const first = { ...member, providerId: 'first' };
      const saved = { ...receipt, effortLevels: ['high'], expiresAt: Number.MAX_SAFE_INTEGER,
        targets: ['codex' as const, 'antigravity' as const, 'core' as const] };
      const store = new PoolHealthStore();
      await store.record([scope], { kind: 'disabled', note: 'retest needed' });
      savePreferences({ freePool: { members: [first, member], effort: 'auto', receipts: [saved] } });
      vi.mocked(fetchProviderCatalog).mockResolvedValueOnce([
        { ...provider, id: first.providerId },
        { ...provider, models: [{ ...model, reasoning: true, reasoningEffortLevels: ['low', 'high'] }] },
      ]);
      // Invoke only the command's own handler. Never signal the test process.
      const existing = process.listeners('SIGINT');
      const cancel = () => {
        const handler = process.listeners('SIGINT').find(fn => !existing.includes(fn));
        if (!handler) throw new Error('Missing command signal handler');
        handler('SIGINT');
      };
      vi.mocked(probePoolModel).mockResolvedValueOnce(pass).mockImplementationOnce(async (_, signal) => {
        if (phase === 'base') { cancel(); signal.throwIfAborted(); }
        if (phase === 'health lookup') {
          const read = PoolHealthStore.prototype.disabledFor;
          vi.spyOn(PoolHealthStore.prototype, 'disabledFor').mockImplementationOnce(async function (this: PoolHealthStore, scopes) {
            cancel();
            return read.call(this, scopes);
          });
        }
        return pass;
      });
      let efforts = 0;
      vi.mocked(probePoolEffort).mockImplementation(async () => {
        efforts++;
        if (phase === 'first effort' || (phase === 'last effort' && efforts === 2)) cancel();
        return phase !== 'first effort';
      });
      try {
        expect(await runPoolCommand(['verify', '--reasoning'])).toBe(1);
        const receipts = loadPreferences().freePool!.receipts;
        expect(receipts.some(item => item.member.providerId === first.providerId)).toBe(true);
        expect(receipts.find(item => item.member.providerId === member.providerId)).toEqual(saved);
        expect((await store.disabledFor([scope]))?.note).toBe('retest needed');
        expect(efforts).toBe(phase === 'base' ? 0 : phase === 'first effort' ? 1 : 2);
        expect(process.listeners('SIGINT')).toEqual(existing);
      } finally {
        vi.mocked(probePoolEffort).mockReset();
      }
    },
  );

  it('merges a new result into the latest priorities, settings and other test results', async () => {
    const other = { providerId: 'another-account', modelId: member.modelId };
    const added = { providerId: provider.id, modelId: 'added' };
    const candidate = { providerId: provider.id, modelId: 'not-enrolled' };
    savePreferences({ freePool: { enabled: true, members: [member, other], effort: 'auto', receipts: [] } });
    vi.mocked(fetchProviderCatalog).mockResolvedValueOnce([provider, { ...provider, id: other.providerId }]);
    vi.mocked(probePoolModel).mockResolvedValueOnce(pass).mockImplementationOnce(async () => {
      savePreferences({ freePool: {
        enabled: false, members: [other, member, added], effort: 'high',
        receipts: [{ ...receipt, member: other }, { ...receipt, member: candidate }],
      } });
      return pass;
    });
    expect(await runPoolCommand(['verify'])).toBe(0);
    const latest = loadPreferences().freePool!;
    expect(latest).toMatchObject({ enabled: false, members: [other, member, added], effort: 'high' });
    expect(latest.receipts.map(r => r.member)).toEqual([other, candidate, member]);
    expect(latest.receipts[0].verifiedAt).toBe(1);
  });

  it('does not restore a removed member or its evidence while a probe is in flight', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    vi.mocked(probePoolModel).mockImplementationOnce(async () => {
      await runPoolCommand(['remove', member.providerId, member.modelId]);
      return pass;
    });
    expect(await runPoolCommand(['verify'])).toBe(0);
    expect(loadPreferences().freePool).toMatchObject({ members: [], receipts: [] });
  });

  it('does not clear Disabled or restore a receipt invalidated during a retest', async () => {
    const store = new PoolHealthStore();
    await store.record([scope], { kind: 'disabled', note: 'previous verdict' });
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
    vi.mocked(probePoolModel).mockImplementationOnce(async () => {
      savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
      return pass;
    });
    expect(await runPoolCommand(['verify', '--all'])).toBe(0);
    expect(loadPreferences().freePool?.receipts).toEqual([]);
    expect((await store.disabledFor([scope]))?.note).toBe('previous verdict');
  });

  it('keeps a new disabled verdict even when there was no receipt to invalidate', async () => {
    const store = new PoolHealthStore();
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    vi.mocked(probePoolModel).mockImplementationOnce(async () => {
      await store.record([scope], { kind: 'disabled', note: 'new verdict' });
      return pass;
    });
    expect(await runPoolCommand(['verify'])).toBe(0);
    expect((await store.disabledFor([scope]))?.note).toBe('new verdict');
    expect(loadPreferences().freePool?.receipts).toEqual([]);
  });

  it('does not let a successful verification release another active recovery', async () => {
    let now = Date.now();
    const store = new PoolHealthStore({ now: () => now });
    const route = { id: 'm', scopes: [scope] };
    await store.record([scope], { kind: 'transient' });
    now = (await store.cooldownFor(route))! + 1;
    const recovery = await store.acquire(route);
    if (!recovery.ok) throw new Error('expected to claim recovery');
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    vi.mocked(probePoolModel).mockResolvedValueOnce(pass);
    expect(await runPoolCommand(['verify'])).toBe(0);
    expect(loadPreferences().freePool?.receipts).toHaveLength(1);
    await expect(store.acquire(route)).resolves.toMatchObject({ ok: false, reason: 'recovery-in-flight' });
    await recovery.settle(true);
  });

  it.each(['new verdict', 'same note', 'repeated', 'cancel', 'lock failure'])('rechecks a verification waiting for the health lock (%s)', async change => {
    let now = Date.now();
    const store = new PoolHealthStore({ now: () => now });
    const result = { kind: 'disabled', note: 'retest' } as const;
    if (change !== 'new verdict') await store.record([scope], result);
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    const listeners = process.listeners('SIGINT');
    const clear = PoolHealthStore.prototype.clear;
    vi.spyOn(PoolHealthStore.prototype, 'clear').mockImplementationOnce(async function (this: PoolHealthStore, scopes, options) {
      if (change === 'lock failure') throw new Error('lock timeout');
      if (change === 'cancel') process.listeners('SIGINT').find(fn => !listeners.includes(fn))!('SIGINT');
      else {
        if (change === 'same note') await clear.call(store, [scope]);
        now++;
        await store.record([scope], result);
      }
      return clear.call(this, scopes, options);
    });
    vi.mocked(probePoolModel).mockResolvedValueOnce(pass);
    await runPoolCommand(['verify', '--all']);
    expect.soft(loadPreferences().freePool?.receipts).toEqual([]);
    expect(await store.disabledFor([scope])).toEqual({ note: 'retest', since: now });
  });

  it('checks for newer evidence again after the last async health write', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [] } });
    vi.mocked(probePoolModel).mockResolvedValueOnce(pass);
    vi.spyOn(PoolHealthStore.prototype, 'clear').mockImplementationOnce(async () => {
      savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
      return 0;
    });
    expect(await runPoolCommand(['verify'])).toBe(0);
    expect(loadPreferences().freePool?.receipts.map(r => r.verifiedAt)).toEqual([1]);
  });

  it('ignores a late failure if a second endpoint receipt changed during the probe', async () => {
    const prior = { ...receipt, endpointRevision: 'b'.repeat(64) };
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [prior, receipt] } });
    vi.mocked(probePoolModel).mockImplementationOnce(async () => {
      savePreferences({ freePool: {
        members: [member], effort: 'auto', receipts: [prior, { ...receipt, verifiedAt: 2 }],
      } });
      return { text: 'failed', tools: 'failed', failure: 'provider', poolFailure: { kind: 'disabled' } };
    });
    expect(await runPoolCommand(['verify', '--all'])).toBe(1);
    expect(loadPreferences().freePool?.receipts.map(r => r.verifiedAt)).toEqual([1, 2]);
    expect(await new PoolHealthStore().disabledFor([scope])).toBeUndefined();
  });

  it('preserves a Ready result on a transient retest and cancellation', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
    const original = loadPreferences().freePool;
    vi.mocked(probePoolModel)
      .mockResolvedValueOnce({ text: 'failed', tools: 'failed', failure: 'timeout' })
      .mockRejectedValueOnce(new DOMException('Cancelled', 'AbortError'));
    expect(await runPoolCommand(['verify', '--all'])).toBe(1);
    expect(loadPreferences().freePool).toEqual(original);
    expect(await runPoolCommand(['verify', '--all'])).toBe(1);
    expect(loadPreferences().freePool).toEqual(original);
  });

  it('leaves the saved evidence alone when the provider reports cancellation', async () => {
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
    const original = loadPreferences().freePool;
    vi.mocked(probePoolModel).mockResolvedValueOnce({
      text: 'failed', tools: 'failed', failure: 'provider', poolFailure: { kind: 'canceled' },
    });
    expect(await runPoolCommand(['verify', '--all'])).toBe(1);
    expect(loadPreferences().freePool).toEqual(original);
  });

  it.each(['remove', 'clean'])('keeps edits made during %s health cleanup', async action => {
    const added = { providerId: provider.id, modelId: 'added' };
    savePreferences({ freePool: { members: [member], effort: 'auto', receipts: [receipt] } });
    await new PoolHealthStore().record([scope], { kind: 'disabled' });
    vi.spyOn(PoolHealthStore.prototype, 'clear').mockImplementationOnce(async () => {
      const current = loadPreferences().freePool!;
      savePreferences({ freePool: { ...current, members: [...current.members, added], effort: 'high' } });
      return 1;
    });
    expect(await runPoolCommand(action === 'clean' ? ['clean'] : ['remove', member.providerId, member.modelId])).toBe(0);
    expect(loadPreferences().freePool).toMatchObject({ members: [added], effort: 'high', receipts: [] });
  });

  it('tests a disabled member even though its saved result looks fine, and a pass re-enables it', async () => {
    savePreferences({ freePool: { members: [{ providerId: provider.id, modelId: 'free-model' }], effort: 'auto', receipts: [receipt] } });
    const store = new PoolHealthStore();
    await store.record([scope], { kind: 'disabled', note: 'model no longer available' });
    probeResult.ok = true;
    expect(await runPoolCommand(['verify'])).toBe(0);
    expect(await store.disabledFor([scope])).toBeUndefined();
    expect(loadPreferences().freePool?.receipts).toHaveLength(1);
  });

  it('leaves it disabled when the test still fails', async () => {
    savePreferences({ freePool: { members: [{ providerId: provider.id, modelId: 'free-model' }], effort: 'auto', receipts: [receipt] } });
    const store = new PoolHealthStore();
    await store.record([scope], { kind: 'disabled', note: 'model no longer available' });
    probeResult.ok = false;
    expect(await runPoolCommand(['verify'])).toBe(1);
    expect((await store.disabledFor([scope]))?.note).toBe('model no longer available');
    expect(loadPreferences().freePool?.receipts).toEqual([]);
  });
});
