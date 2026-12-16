import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handleUiApiRequest } from '../src/ui/api.js';
import * as env from '../src/env.js';
import { loadRegistry, saveRegistry } from '../src/registry/io.js';
import type { RegistryProvider } from '../src/registry/types.js';
import { createMockRequest, createMockResponse } from './helpers/ui-api-test-utils.js';

async function call(method: string, url: string, body?: unknown) {
  const { res, result } = createMockResponse();
  handleUiApiRequest(createMockRequest(method, url, body === undefined ? undefined : JSON.stringify(body)), res);
  await vi.waitFor(() => expect(result.data).not.toBe(''));
  return { code: result.code, json: JSON.parse(result.data) };
}
const edit = (providerId: string, modelId: string, displayName: unknown) =>
  call('POST', '/api/providers/models/display-name', { providerId, modelId, displayName });
const modelId = 'gpt-6.3-astra';
const provider = (id: string, enabled = true): RegistryProvider => ({
  id, enabled, name: id, templateId: 'openai', authRef: `keyring:provider:${id}`, authType: 'api', addedAt: '2026-12-01',
  api: { npm: '@ai-sdk/openai-compatible', url: 'https://fixture.invalid/v1' },
  modelsCache: { fetchedAt: '2026-12-01', models: [{
    id: modelId, name: 'GPT-6.3 Astra', upstreamModelId: 'wire-id', modelFormat: 'openai', contextWindow: 100_000,
  }] },
});

beforeEach(() => {
  vi.spyOn(env, 'resolveProviderCredential').mockResolvedValue('fixture');
  saveRegistry({ schemaVersion: 1, providers: [provider('one'), provider('two', false)] });
});
afterEach(() => vi.restoreAllMocks());

describe('UI model display-name endpoint', () => {
  it('returns original and custom values separately and scopes duplicate labels to account', async () => {
    expect((await edit('one', modelId, `  <Astra> & “Team A”  `)).json).toEqual({ ok: true, customDisplayName: '<Astra> & “Team A”' });
    expect((await edit('two', modelId, '<Astra> & “Team A”')).code).toBe(200);
    const { json } = await call('GET', '/api/models?view=providers');
    expect(json.providers.find((p: { id: string }) => p.id === 'one').models[0]).toMatchObject({
      id: modelId, name: 'GPT-6.3 Astra', customDisplayName: '<Astra> & “Team A”',
    });
    expect(json.providers.find((p: { id: string }) => p.id === 'two')).toMatchObject({
      disabled: true, models: [], renameOnlyModels: [{ id: modelId, customDisplayName: '<Astra> & “Team A”' }],
    });
    const launch = (await call('GET', '/api/models?appId=codex-app')).json;
    expect(launch.providers.some((p: { id: string }) => p.id === 'two')).toBe(false);
    expect((await edit('one', modelId, null)).code).toBe(200);
    expect(loadRegistry().providers.map(p => p.modelDisplayNameOverrides)).toEqual([undefined, { [modelId]: '<Astra> & “Team A”' }]);
  });

  it('rejects malformed writes and can reset a name for a removed model', async () => {
    const credential = vi.mocked(env.resolveProviderCredential);
    expect((await call('POST', '/api/providers/models/display-name', null)).code).toBe(400);
    expect((await edit('one', modelId, '\u001binvalid')).code).toBe(400);
    expect((await edit('one', 'missing', 'Fixture')).code).toBe(400);
    expect((await edit('one', modelId, 'Fixture')).code).toBe(200);
    expect(credential).not.toHaveBeenCalled();
    const registry = loadRegistry();
    registry.providers[0]!.modelsCache!.models = [];
    saveRegistry(registry);
    const { json } = await call('GET', '/api/models?view=providers');
    expect(json.providers.find((p: { id: string }) => p.id === 'one').renameOnlyModels).toEqual([
      { id: modelId, name: modelId, customDisplayName: 'Fixture', resetOnly: true },
    ]);
    expect((await edit('one', modelId, null)).code).toBe(200);
    expect(loadRegistry().providers[0]!.modelDisplayNameOverrides).toBeUndefined();
  });
});
