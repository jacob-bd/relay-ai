import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import { setContextWindowOverride, setModelMarkedFree } from '../src/registry/crud.js';
import { checkContextWindow, measureContextWindow, probeModel, testModel } from '../src/test-model.js';
import * as pricing from '../src/registry/pricing.js';
import { createRelayModel } from '../src/core/model.js';
import { streamText } from 'ai';
import { runPoolCommand } from '../src/pool/command.js';

vi.mock('../src/core/model.js', () => {
  const create = vi.fn(async () => ({}));
  return { createRelayModel: create, createRegistryModel: create };
});
let probeReply: { error?: unknown } = {};
vi.mock('ai', () => ({
  tool: (definition: unknown) => definition,
  jsonSchema: (schema: unknown) => schema,
  streamText: vi.fn((opts: { maxOutputTokens: number }) => ({
    stream: (async function* () {
      if (opts.maxOutputTokens > 1_000_000) {
        if (probeReply.error) yield { type: 'error', error: probeReply.error };
        else { yield { type: 'text-delta', text: 'OK' }; yield { type: 'finish' }; }
        return;
      }
      yield { type: 'text-delta', text: 'OK' };
      yield { type: 'finish' };
    })(),
  })),
}));

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'relay-test-model-ctx-'));
  vi.stubEnv('RELAY_AI_HOME', dir);
  saveRegistry({ schemaVersion: 1, providers: [{
    id: 'custom-gw', templateId: 'custom-openai', name: 'GW', enabled: true,
    api: { npm: '@ai-sdk/openai-compatible', url: 'https://gw.example.com/v1' },
    authRef: 'keyring:provider:custom-gw', addedAt: '2026-11-03T00:00:00Z',
    modelsCache: { fetchedAt: '2026-11-03T00:00:00Z', models: [
      { id: 'qwen3-14b', name: 'Qwen3 14B', upstreamModelId: 'qwen3-14b', modelFormat: 'openai', contextWindow: 262_144 },
    ] },
  }] });
});
afterEach(() => { vi.unstubAllEnvs(); rmSync(dir, { recursive: true, force: true }); probeReply = {}; });

const vllmError = { message: 'Bad Request', responseBody: '{"error":{"message":"max_tokens=100000000 cannot be greater than max_model_len=max_total_tokens=40960."}}' };

describe('Oversized probe eligibility', () => {
  beforeEach(() => {
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    provider.id = provider.templateId = 'groq';
    provider.modelsCache!.models[0]!.cost = { input: 2, output: 5 };
    saveRegistry(registry);
    vi.mocked(createRelayModel).mockClear();
    vi.mocked(streamText).mockClear();
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => { vi.restoreAllMocks(); });

  it('does not spend a paid built-in model request for CLI context measurement', async () => {
    expect.soft(await runPoolCommand(['context', 'groq', 'qwen3-14b'])).toBe(1);
    expect.soft(createRelayModel).not.toHaveBeenCalled();
    expect(streamText).not.toHaveBeenCalled();
  });

  const price = (value: number) => writeFileSync(join(dir, 'pricing-cache.json'), JSON.stringify({
    models: [{ model_id: 'qwen3-14b', pricing: [{ platform: 'groq', tier: 'standard',
      input_per_1m_tokens: value, output_per_1m_tokens: value }] }],
  }));
  it('rechecks the price when the feed changes immediately after the eligibility read', async () => {
    const registry = loadRegistry();
    Object.assign(registry.providers[0]!.modelsCache!.models[0]!, {
      costSource: 'pricing-feed', cost: { input: 0, output: 0 }, freeStatus: 'verified_free', isFree: true,
    });
    saveRegistry(registry);
    price(0);
    const read = pricing.loadPricingCache;
    vi.spyOn(pricing, 'loadPricingCache').mockImplementationOnce(() => {
      const initial = read();
      price(2);
      return initial;
    });
    await runPoolCommand(['context', 'groq', 'qwen3-14b']);
    expect.soft(createRelayModel).not.toHaveBeenCalled();
    expect(streamText).not.toHaveBeenCalled();
  });

  it('builds the oversized request from the approved registry if it is swapped and restored meanwhile', async () => {
    const approved = loadRegistry();
    Object.assign(approved.providers[0]!.modelsCache!.models[0]!, {
      costSource: 'pricing-feed', cost: { input: 0, output: 0 }, freeStatus: 'verified_free', isFree: true,
    });
    saveRegistry(approved);
    price(0);
    const read = pricing.loadPricingCache;
    let reads = 0;
    vi.spyOn(pricing, 'loadPricingCache').mockImplementation(() => {
      // The second read is the last check before the model is built.
      if (++reads === 2) {
        const paid = structuredClone(approved);
        paid.providers[0]!.api.url = 'https://paid.example/v1';
        saveRegistry(paid);
      }
      return read();
    });
    let target: string | undefined;
    vi.mocked(createRelayModel).mockImplementationOnce((async (...args: unknown[]) => {
      const snapshot = args[2] as typeof approved | undefined;
      target = (snapshot ?? loadRegistry()).providers[0]!.api.url;
      saveRegistry(approved);
      return {};
    }) as never);
    await checkContextWindow('groq', 'qwen3-14b');
    expect(createRelayModel).toHaveBeenCalledOnce();
    expect(target).toBe('https://gw.example.com/v1');
  });

  it.each(['paid', 'unknown', 'absent'])('blocks standalone oversized requests for a %s model', async kind => {
    const registry = loadRegistry();
    if (kind === 'unknown') delete registry.providers[0]!.modelsCache!.models[0]!.cost;
    if (kind === 'absent') registry.providers = [];
    saveRegistry(registry);
    const signal = new AbortController().signal;
    await probeModel('groq', 'qwen3-14b', signal);
    await measureContextWindow('groq', 'qwen3-14b', signal);
    expect.soft(createRelayModel).not.toHaveBeenCalled();
    expect(streamText).not.toHaveBeenCalled();
  });

  it.each(['before', 'during', 'missing', 'provider'])('uses current probe pricing (%s)', async stage => {
    const registry = loadRegistry();
    Object.assign(registry.providers[0]!.modelsCache!.models[0]!, {
      costSource: stage === 'provider' ? 'provider' : 'pricing-feed', cost: { input: 0, output: 0 },
      freeStatus: 'verified_free', isFree: true,
    });
    saveRegistry(registry);
    if (stage !== 'missing') price(stage === 'during' ? 0 : 2);
    if (stage === 'during') vi.mocked(createRelayModel).mockImplementationOnce(async () => {
      price(2);
      return {} as never;
    });
    await runPoolCommand(['context', 'groq', 'qwen3-14b']);
    expect.soft(createRelayModel).toHaveBeenCalledTimes(['during', 'provider'].includes(stage) ? 1 : 0);
    expect(streamText).toHaveBeenCalledTimes(stage === 'provider' ? 1 : 0);
  });

  it.each(['free_provider', 'nvidia-2'])('still measures models with free provider access (%s)', async kind => {
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    const id = kind === 'nvidia-2' ? kind : provider.id;
    if (kind === 'nvidia-2') Object.assign(provider, { id, templateId: 'nvidia' });
    Object.assign(provider.modelsCache!.models[0]!, { cost: undefined, ...(kind === 'free_provider' ? { freeStatus: kind } : {}) });
    saveRegistry(registry);
    await runPoolCommand(['context', id, 'qwen3-14b']);
    expect(streamText).toHaveBeenCalled();
  });

  it.each(['ollama-2', 'google', 'openai', 'xai'])('sends no paid %s probe through a loopback catalog', async id => {
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    provider.id = id;
    provider.templateId = id.replace(/-2$/, '');
    provider.api.url = 'http://127.0.0.1/v1';
    if (id === 'ollama-2') provider.modelsCache!.models[0]!.upstreamModelId = 'qwen3:cloud';
    else provider.api.npm = '@ai-sdk/' + id;
    saveRegistry(registry);
    expect.soft(await runPoolCommand(['context', id, 'qwen3-14b'])).toBe(1);
    expect.soft(createRelayModel).not.toHaveBeenCalled();
    expect(streamText).not.toHaveBeenCalled();
  });

  it('still permits manual CLI context changes without a request', async () => {
    expect(await runPoolCommand(['context', 'groq', 'qwen3-14b', '50000'])).toBe(0);
    expect(await runPoolCommand(['context', 'groq', 'qwen3-14b', 'reset'])).toBe(0);
    expect(streamText).not.toHaveBeenCalled();
  });

  it('honors an explicit free mark and stops at the first response', async () => {
    setModelMarkedFree('groq', 'qwen3-14b', true);
    probeReply = { error: vllmError };
    expect(await runPoolCommand(['context', 'groq', 'qwen3-14b'])).toBe(0);
    expect(streamText).toHaveBeenCalledOnce();
    expect(loadRegistry().providers[0]!.contextWindowOverrides?.['qwen3-14b'].contextWindow).toBe(40960);
  });

  it.each(['Test', 'measure'])('does not start a %s request if free access changes during model creation', async kind => {
    setModelMarkedFree('groq', 'qwen3-14b', true);
    vi.mocked(createRelayModel).mockImplementationOnce(async () => {
      setModelMarkedFree('groq', 'qwen3-14b', false);
      return {} as never;
    });
    if (kind === 'measure') await checkContextWindow('groq', 'qwen3-14b');
    else expect.soft(await testModel('groq', 'qwen3-14b')).toMatchObject({ ok: false, poolFailure: { kind: 'canceled' } });
    expect(streamText).not.toHaveBeenCalled();
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toBeUndefined();
  });
});

describe('Measure context size', () => {
  it('tests a normalized Google id using its registry route and honors the stored manual window', async () => {
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    provider.api.npm = '@ai-sdk/google';
    provider.modelsCache!.models[0]!.id = 'models/gemini-test';
    provider.contextWindowOverrides = { 'models/gemini-test': { source: 'user', contextWindow: 50_000 } };
    saveRegistry(registry);
    probeReply = { error: vllmError };
    vi.mocked(createRelayModel).mockClear();
    expect.soft(await testModel(provider.id, 'gemini-test')).toMatchObject({ ok: true });
    expect(await checkContextWindow(provider.id, 'gemini-test')).toMatchObject({
      previous: 50_000, measured: 40960, updated: false, keptManual: true,
    });
    expect(vi.mocked(createRelayModel).mock.calls.map(([route]) => route))
      .toEqual(['custom-gw::models/gemini-test', 'custom-gw::models/gemini-test']);
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toEqual(provider.contextWindowOverrides);
  });

  it('does not strip a literal models/ prefix on other SDKs or override an exact id', async () => {
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    const model = provider.modelsCache!.models[0]!;
    model.id = 'models/test';
    saveRegistry(registry);
    expect(await testModel(provider.id, 'test')).toMatchObject({ ok: false });
    model.npm = '@ai-sdk/google';
    provider.modelsCache!.models.push({ ...model, id: 'test', npm: '@ai-sdk/openai-compatible' });
    saveRegistry(registry);
    expect(await testModel(provider.id, 'test')).toMatchObject({ ok: true });
    expect(createRelayModel).toHaveBeenLastCalledWith('custom-gw::test', expect.anything());
  });

  it.each(['hidden', 'disabled'])('keeps a completed refusal when %s, without a tool fallback request', async edit => {
    const stream = vi.mocked(streamText);
    stream.mockClear();
    stream.mockImplementationOnce(() => ({
      stream: (async function* () {
        const registry = loadRegistry();
        if (edit === 'disabled') registry.providers[0].enabled = false;
        else registry.providers[0].hiddenModelIds = ['qwen3-14b'];
        saveRegistry(registry);
        yield { type: 'error', error: { statusCode: 400, responseBody: 'tool_choice=required is not supported' } };
      })(),
    } as never));
    const result = await testModel('custom-gw', 'qwen3-14b');
    expect(result.ok).toBe(false);
    expect(result.poolFailure?.kind).not.toBe('canceled');
    expect(stream).toHaveBeenCalledOnce();
  });
  it.each(['context', 'test', 'aborted context'])('ignores stale %s evidence for a replaced or canceled request', async mode => {
    const controller = new AbortController();
    const original = vi.mocked(createRelayModel).getMockImplementation()!;
    vi.mocked(createRelayModel).mockImplementationOnce(async (...args) => {
      if (mode === 'aborted context') controller.abort();
      else {
        const registry = loadRegistry();
        registry.providers[0].api.url = 'http://127.0.0.1/replacement';
        saveRegistry(registry);
      }
      return original(...args);
    });
    probeReply = { error: vllmError };
    if (mode === 'test') await testModel('custom-gw', 'qwen3-14b', controller.signal);
    else await checkContextWindow('custom-gw', 'qwen3-14b', controller.signal);
    const provider = loadRegistry().providers[0];
    expect.soft(provider.chatModelIds).toBeUndefined();
    expect(provider.contextWindowOverrides).toBeUndefined();
  });
  it('saves a measured size that differs from the shown one', async () => {
    probeReply = { error: vllmError };
    const result = await checkContextWindow('custom-gw', 'qwen3-14b');
    expect(result).toMatchObject({ measured: 40_960, previous: 262_144, updated: true, keptManual: false });
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toEqual({ 'qwen3-14b': { contextWindow: 40_960, source: 'measured' } });
  });

  it('keeps a hand-typed size', async () => {
    setContextWindowOverride('custom-gw', 'qwen3-14b', 50_000, 'user');
    probeReply = { error: vllmError };
    const result = await checkContextWindow('custom-gw', 'qwen3-14b');
    expect(result).toMatchObject({ measured: 40_960, updated: false, keptManual: true });
    expect(loadRegistry().providers[0]!.contextWindowOverrides!['qwen3-14b']).toEqual({ contextWindow: 50_000, source: 'user' });
  });

  it('changes nothing when the server states no size', async () => {
    const result = await checkContextWindow('custom-gw', 'qwen3-14b');
    expect(result).toMatchObject({ updated: false });
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toBeUndefined();
  });

  it('saves a confirmed guess as measured, so it stops being an estimate', async () => {
    probeReply = { error: { message: 'max_model_len=262144' } };
    const result = await checkContextWindow('custom-gw', 'qwen3-14b');
    expect(result).toMatchObject({ measured: 262_144, updated: false, saved: true });
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toEqual({ 'qwen3-14b': { contextWindow: 262_144, source: 'measured' } });
  });

  it('Measure learns "not chat" when the server refuses the chat request; a passing Test records chat', async () => {
    probeReply = { error: { statusCode: 404, responseBody: '{"detail":"Not Found"}' } };
    expect(await checkContextWindow('custom-gw', 'qwen3-14b')).toMatchObject({ notChat: true });
    expect(loadRegistry().providers[0]!.nonChatModelIds).toEqual(['qwen3-14b']);
    // A passing Test (a text reply) proves chat.
    probeReply = {};
    const result = await testModel('custom-gw', 'qwen3-14b');
    expect(result).toMatchObject({ ok: true, notChat: false });
    expect(loadRegistry().providers[0]!.nonChatModelIds).toBeUndefined();
    expect(loadRegistry().providers[0]!.chatModelIds).toEqual(['qwen3-14b']);
  });

  it('a confirmed models.dev estimate also becomes measured', async () => {
    const registry = loadRegistry();
    registry.providers[0]!.modelsCache!.models[0]!.contextWindowSource = 'models.dev';
    saveRegistry(registry);
    probeReply = { error: { message: 'max_model_len=262144' } };
    const result = await checkContextWindow('custom-gw', 'qwen3-14b');
    expect(result).toMatchObject({ measured: 262_144, saved: true });
  });

  it('does not write when it matches a size the provider already reported', async () => {
    const registry = loadRegistry();
    registry.providers[0]!.modelsCache!.models[0]!.contextWindowSource = 'provider';
    saveRegistry(registry);
    probeReply = { error: { message: 'max_model_len=262144' } };
    const result = await checkContextWindow('custom-gw', 'qwen3-14b');
    expect(result).toMatchObject({ measured: 262_144, updated: false });
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toBeUndefined();
  });

  it('a measured size survives a refresh and a reload', async () => {
    probeReply = { error: vllmError };
    await checkContextWindow('custom-gw', 'qwen3-14b');
    const registry = loadRegistry();
    registry.providers[0]!.modelsCache = { fetchedAt: 'later', models: [
      { id: 'qwen3-14b', name: 'Qwen3 14B', upstreamModelId: 'qwen3-14b', modelFormat: 'openai', contextWindow: 262_144 },
    ] };
    saveRegistry(registry);
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toEqual({ 'qwen3-14b': { contextWindow: 40_960, source: 'measured' } });
  });
});
