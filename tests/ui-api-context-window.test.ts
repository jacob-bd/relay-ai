import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { handleUiApiRequest } from '../src/ui/api.js';
import * as env from '../src/env.js';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import { createMockRequest, createMockResponse } from './helpers/ui-api-test-utils.js';

async function call(method: string, url: string, body?: unknown) {
  const response = createMockResponse();
  handleUiApiRequest(createMockRequest(method, url, body === undefined ? undefined : JSON.stringify(body)), response.res);
  await vi.waitFor(() => expect(response.result.data).not.toBe(''));
  return { code: response.result.code, json: JSON.parse(response.result.data) };
}

describe('UI context-size route', () => {
  let tempHome: string;
  let previousRelayHome: string | undefined;
  beforeEach(() => {
    tempHome = mkdtempSync(join(tmpdir(), 'relay-ai-ui-ctx-'));
    previousRelayHome = process.env['RELAY_AI_HOME'];
    process.env['RELAY_AI_HOME'] = join(tempHome, 'relay-home');
    vi.spyOn(env, 'resolveProviderCredential').mockResolvedValue('key');
    saveRegistry({ schemaVersion: 1, providers: [{
      id: 'deepseek', templateId: 'deepseek', name: 'DeepSeek', enabled: true,
      api: { npm: '@ai-sdk/openai-compatible', url: 'https://api.deepseek.com' },
      authRef: 'keyring:provider:deepseek', addedAt: '2026-11-03T00:00:00Z',
      modelsCache: { fetchedAt: '2026-11-03T00:00:00Z', models: [
        { id: 'chat-a', name: 'Chat A', upstreamModelId: 'chat-a', modelFormat: 'openai', contextWindow: 64_000 },
      ] },
    }] } as never);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    rmSync(tempHome, { recursive: true, force: true });
    if (previousRelayHome === undefined) delete process.env['RELAY_AI_HOME'];
    else process.env['RELAY_AI_HOME'] = previousRelayHome;
  });

  const row = async () => (await call('GET', '/api/models')).json.providers[0].models[0];

  it('rejects a stale free price before starting a context check', async () => {
    const registry = loadRegistry();
    Object.assign(registry.providers[0]!.modelsCache!.models[0]!, {
      costSource: 'pricing-feed', cost: { input: 0, output: 0 }, freeStatus: 'verified_free',
    });
    saveRegistry(registry);
    writeFileSync(join(tempHome, 'relay-home', 'pricing-cache.json'), JSON.stringify({
      models: [{ model_id: 'chat-a', pricing: [{ platform: 'deepseek', input_per_1m_tokens: 1, output_per_1m_tokens: 2 }] }],
    }));
    const request = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ error: 'unexpected' }, { status: 400 }));
    const result = await call('POST', '/api/providers/models/measure-context', { providerId: 'deepseek', modelId: 'chat-a' });
    expect.soft(result.code).toBe(400);
    expect(request).not.toHaveBeenCalled();
  });

  it('measures a free Google model using the upstream id and saves against the raw registry id', async () => {
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    provider.id = provider.templateId = 'google';
    provider.api = { npm: '@ai-sdk/google', url: 'http://127.0.0.1/v1beta' };
    provider.freeModelIds = ['models/gemini-test'];
    Object.assign(provider.modelsCache!.models[0]!, { id: 'models/gemini-test', upstreamModelId: 'models/gemini-wire' });
    saveRegistry(registry);
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      Response.json({ error: { code: 400, message: 'maximum context length is 65432', status: 'INVALID_ARGUMENT' } }, { status: 400 }));
    const response = await call('POST', '/api/providers/models/measure-context', { providerId: 'google', modelId: 'gemini-test' });
    expect.soft(response.json).toMatchObject({ ok: true, context: { measured: 65432, saved: true } });
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(String(fetchMock.mock.calls[0]![0])).toContain('/v1beta/models/gemini-wire:streamGenerateContent');
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toEqual({
      'models/gemini-test': { contextWindow: 65432, source: 'measured' },
    });
  });

  it('edits a Google model by its picker id without changing the registry id', async () => {
    const registry = loadRegistry();
    const provider = registry.providers[0]!;
    provider.id = provider.templateId = 'google';
    provider.api.npm = '@ai-sdk/google';
    const raw = 'models/gemini-test';
    provider.modelsCache!.models[0]!.id = raw;
    saveRegistry(registry);
    const model = { providerId: 'google', modelId: 'gemini-test' };
    const edit = async (action: string, fields: object) =>
      (await call('POST', '/api/providers/models/' + action, { ...model, ...fields })).json;
    expect.soft(await row()).toMatchObject({ id: model.modelId, registryModelId: raw, contextWindowEstimate: 'name' });
    expect.soft((await edit('context', { contextWindow: 46_000 })).ok).toBe(true);
    expect.soft((await edit('mark-free', { free: true })).ok).toBe(true);
    expect.soft((await edit('kind', { kind: 'chat' })).ok).toBe(true);
    expect.soft(await row()).toMatchObject({ contextWindow: 46_000, contextWindowOverride: 'user',
      userMarkedFree: true, kind: 'chat', kindSource: 'manual' });
    expect.soft((await edit('hide', { hidden: true })).ok).toBe(true);
    expect.soft(loadRegistry().providers[0]).toMatchObject({ hiddenModelIds: [raw], freeModelIds: [raw],
      contextWindowOverrides: { [raw]: { source: 'user', contextWindow: 46_000 } } });
    expect(await edit('hide-many', { modelIds: [model.modelId, raw], hidden: false })).toMatchObject({ changed: 1 });
    expect(await edit('hide-many', { modelIds: [model.modelId], hidden: true })).toMatchObject({ changed: 1 });
  });

  it('saves a size, shows it as custom, and resets it', async () => {
    expect((await call('POST', '/api/providers/models/context', { providerId: 'deepseek', modelId: 'chat-a', contextWindow: 128_000 })).code).toBe(200);
    expect(await row()).toMatchObject({ contextWindow: 128_000, contextWindowOverride: 'user' });

    expect((await call('POST', '/api/providers/models/context', { providerId: 'deepseek', modelId: 'chat-a', contextWindow: null })).code).toBe(200);
    const reset = await row();
    expect(reset.contextWindow).toBe(64_000);
    expect(reset.contextWindowOverride).toBeUndefined();
    expect(loadRegistry().providers[0]!.contextWindowOverrides).toBeUndefined();
  });

  it('rejects bad input', async () => {
    expect((await call('POST', '/api/providers/models/context', { providerId: 'deepseek', modelId: 'chat-a', contextWindow: '128k' })).code).toBe(400);
    expect((await call('POST', '/api/providers/models/context', { providerId: 'deepseek', modelId: 'chat-a', contextWindow: 5 })).code).toBe(400);
  });
});
