import { describe, expect, it, vi } from 'vitest';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import { materializeRegistry } from '../src/registry/materialize.js';
import { normalizeCopilotModels } from '../src/registry/copilot-models.js';
import { stillFreeForPool } from '../src/registry/test-state.js';
import { poolModelRevision } from '../src/pool/capabilities.js';
import { buildAntigravityPoolRoutes } from '../src/pool/antigravity.js';
import { prepareAntigravityPoolRoutes } from '../src/pool/antigravity-runtime.js';
import { prepareClaudePoolRoutes } from '../src/pool/claude-prepare.js';
import { prepareCodexPoolRoutes } from '../src/pool/codex-prepare.js';
import { PoolHealthStore } from '../src/pool/health.js';
import { verifyConfiguredPoolMember } from '../src/pool/verify.js';

describe('Free Pool pricing after launch', () => {
  it('respects a Copilot refresh that withdraws free access for an otherwise included model', () => {
    const member = { providerId: 'github-copilot-2', modelId: 'gpt-4.1' };
    const registry = loadRegistry();
    const rows = [{ id: member.modelId, billing: { multiplier: 1 }, context_length: 128000 }];
    registry.providers = [{
      id: member.providerId, templateId: 'github-copilot', name: 'Copilot', enabled: true,
      authRef: 'env:TEST_KEY', authType: 'oauth', addedAt: '2026-12-01', api: {},
      modelsCache: { fetchedAt: '2026-12-01', models: normalizeCopilotModels(rows, 'free') },
    }];
    saveRegistry(registry);
    const [provider] = materializeRegistry(registry, () => 'test-key', { agent: 'codex' });
    const revision = poolModelRevision(provider!, provider!.models[0]!);
    expect(stillFreeForPool(member, revision)).toBe(true);
    registry.providers[0]!.modelsCache!.models = normalizeCopilotModels(rows, 'paid');
    saveRegistry(registry);
    expect(stillFreeForPool(member, revision)).toBe(false);
  });

  it.each(['codex', 'claude', 'antigravity'])('rechecks the saved price before %s attempts a member', async target => {
    const member = { providerId: 'custom-gateway', modelId: 'chat' };
    const registry = loadRegistry();
    registry.providers = [{
      id: member.providerId, templateId: 'custom-openai', name: 'Gateway', enabled: true,
      authRef: 'env:TEST_KEY', addedAt: '2026-12-01',
      api: { url: 'https://gateway.example/v1', npm: '@ai-sdk/openai-compatible' },
      modelsCache: { fetchedAt: '2026-12-01', models: [{
        id: member.modelId, name: 'Chat', upstreamModelId: member.modelId, modelFormat: 'openai',
        contextWindow: 262144, contextWindowSource: 'provider', costSource: 'provider', cost: { input: 0, output: 0 },
      }] },
    }];
    saveRegistry(registry);
    const providers = materializeRegistry(registry, () => 'test-key', { agent: 'codex' });
    const signal = new AbortController().signal;
    const result = await verifyConfiguredPoolMember(member, providers, signal, { evidence: { text: 'passed', tools: 'passed' } });
    if (result.status !== 'verified') throw new Error(result.reason);
    const receipts = [result.receipt];
    const pool = { members: [member], effort: 'auto' as const, receipts };
    const health = new PoolHealthStore();
    const opts = { pool, providers, receipts, health, signal };
    const [row] = buildAntigravityPoolRoutes({
      ...opts, apiKeys: new Map([[member.providerId, 'test-key']]), effortMode: 'rows', maxRows: 1,
    });
    const build = vi.fn(async () => ({ model: {} as never, messages: [], maxOutputTokens: 64 }));
    async function prepare() {
      if (target === 'claude') return prepareClaudePoolRoutes({
        ...opts, body: { max_tokens: 64, messages: [{ role: 'user', content: 'Hello' }] },
      });
      if (target === 'codex') return prepareCodexPoolRoutes({ ...opts, body: { input: 'Hello', max_output_tokens: 64 } });
      return (await prepareAntigravityPoolRoutes({ members: row!.poolMembers!, health, build })).routes;
    }
    expect(await (await prepare())[0]!.admit!(signal)).toBeUndefined();
    const [route] = await prepare();
    // The provider refresh lands after route selection but before this member's turn.
    const updated = loadRegistry();
    updated.providers[0]!.modelsCache!.models[0]!.cost = { input: 0.1, output: 1 };
    saveRegistry(updated);
    expect(await route!.admit!(signal)).toBe('no longer verified free');
    if (target === 'antigravity') expect(build).toHaveBeenCalledTimes(1);
  });
});
