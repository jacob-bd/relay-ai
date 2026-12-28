import { describe, expect, it } from 'vitest';
import { prepareClaudeAutoPool } from '../src/pool/claude-launch.js';
import { createAdditivePoolRuntime } from '../src/pool/additive.js';
import { poolEndpointRevision } from '../src/pool/capabilities.js';
import type { LocalProvider, PoolCapabilityReceipt } from '../src/types.js';

const member = { providerId: 'account-2', modelId: 'm' };
const model = {
  id: 'm', name: 'Free Model', family: '', brand: '', modelFormat: 'openai' as const, apiBaseUrl: undefined,
  npm: '@ai-sdk/openai-compatible', upstreamModelId: 'm', contextWindow: 128000,
  baseUrl: 'https://example.test', completionsUrl: 'https://example.test/v1/chat/completions',
  cost: { input: 0, output: 0 },
};
const provider: LocalProvider = {
  id: 'account-2', name: 'Account 2', models: [model], authType: 'api', apiKey: 'key',
};
const revision = poolEndpointRevision({
  providerId: provider.id, authRef: provider.authRef, npm: model.npm,
  baseURL: model.apiBaseUrl, upstreamModelId: model.upstreamModelId, headers: provider.headers,
});
const receipt: PoolCapabilityReceipt = {
  member, endpointRevision: revision,
  verifiedAt: Date.now() - 1000, expiresAt: Date.now() + 3_600_000,
  targets: ['claude'], tools: true, maxOutputTokens: 4096,
  contextWindow: 128000, contextSource: 'provider',
  reasoningAccounting: 'inside-output', effortLevels: [], billingSafe: true,
};
function prefs(enabled: boolean, receipts: PoolCapabilityReceipt[] = [receipt]) {
  return { freePool: { enabled, members: [member], effort: 'auto' as const, receipts } };
}

describe('Claude auto pool gate', () => {
  it.each([{ contextWindow: 64000 }, { contextWindowEstimated: true }, { contextWindow: undefined }])('excludes an ineligible Codex window %j', patch => {
    const { freePool } = prefs(true, [{ ...receipt, targets: ['codex'] }]);
    expect(createAdditivePoolRuntime(freePool, [{ ...provider, models: [{ ...model, ...patch }] }])).toBeUndefined();
  });
  it('never advertises a verified window larger than the current endpoint supports', () => {
    const saved = prefs(true, [{ ...receipt, targets: ['claude', 'codex'], contextWindow: 1_048_576 }]);
    expect.soft(prepareClaudeAutoPool(saved, [provider])?.contextWindow).toBe(115200);
    expect(createAdditivePoolRuntime(saved.freePool, [provider])?.catalog.context_window).toBe(115200);
    expect(saved.freePool.receipts[0].contextWindow).toBe(1_048_576);
  });

  it.each(['claude', 'codex', 'codex-app'])('uses only current endpoint evidence for the %s picker', target => {
    const current = { ...receipt, targets: ['claude', 'codex'] as PoolCapabilityReceipt['targets'], effortLevels: ['low'] };
    const old = { ...current, endpointRevision: 'b'.repeat(64), contextWindow: 1_048_576, effortLevels: ['high'] };
    const saved = prefs(true, [old, current]);
    if (target === 'claude') {
      expect(prepareClaudeAutoPool(saved, [provider])?.contextWindow).toBe(115200);
    } else {
      const launch = createAdditivePoolRuntime(saved.freePool, [provider], { appCatalog: target === 'codex-app' });
      expect(launch?.catalog).toMatchObject({ context_window: 115200, max_context_window: 115200, default_reasoning_level: 'low' });
      expect(createAdditivePoolRuntime(saved.freePool, [{ ...provider, headers: { account: 'changed' } }])).toBeUndefined();
    }
  });

  it('ignores an unavailable member when computing the window and common effort levels', () => {
    const current = { ...receipt, targets: ['claude', 'codex'] as PoolCapabilityReceipt['targets'], effortLevels: ['high'] };
    const gone = { ...current, member: { ...member, providerId: 'removed' }, contextWindow: 1_048_576, effortLevels: [] };
    const saved = prefs(true, [gone, current]);
    saved.freePool.members.unshift(gone.member);
    expect.soft(prepareClaudeAutoPool(saved, [provider])?.contextWindow).toBe(115200);
    expect(createAdditivePoolRuntime(saved.freePool, [provider])?.catalog).toMatchObject({
      context_window: 115200, default_reasoning_level: 'high',
    });
  });
  it('adds Relay Free Pool when enabled and a fresh receipt is servable', () => {
    const pool = prepareClaudeAutoPool(prefs(true), [provider]);
    expect(pool?.displayName).toBe('Relay Free Pool');
    expect(pool?.contextWindow).toBeLessThan(128000);
    expect(pool?.runtime).toBeDefined();
  });
  it('stays out of the launch unless explicitly enabled', () => {
    expect(prepareClaudeAutoPool(prefs(false), [provider])).toBeUndefined();
    expect(prepareClaudeAutoPool({}, [provider])).toBeUndefined();
  });
  it('ignores non-Claude and unverified-tool receipts, and does not retire a member by age', () => {
    const stale = { ...receipt, expiresAt: Date.now() - 1 };
    expect(prepareClaudeAutoPool(prefs(true, [stale]), [provider])).toBeDefined();
    const codexOnly = { ...receipt, targets: ['codex'] as PoolCapabilityReceipt['targets'] };
    expect(prepareClaudeAutoPool(prefs(true, [codexOnly]), [provider])).toBeUndefined();
    const noTools = { ...receipt, tools: false };
    expect(prepareClaudeAutoPool(prefs(true, [noTools]), [provider])).toBeUndefined();
  });
  it('rejects paid and context-estimated members', () => {
    const paid: LocalProvider = { ...provider, models: [{ ...model, cost: { input: 1, output: 2 } }] };
    expect(prepareClaudeAutoPool(prefs(true), [paid])).toBeUndefined();
    const estimated: LocalProvider = { ...provider, models: [{ ...model, contextWindowEstimated: true }] };
    expect(prepareClaudeAutoPool(prefs(true), [estimated])).toBeUndefined();
  });
  it('rejects members missing from the live provider catalog', () => {
    expect(prepareClaudeAutoPool(prefs(true), [])).toBeUndefined();
  });
  it('treats malformed saved pool data as disabled', () => {
    expect(prepareClaudeAutoPool({ freePool: { members: 'nope' } } as never, [provider])).toBeUndefined();
  });
});
