// tests/core-model.test.ts
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { getLegacyAppHome } from '../src/paths.js';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CANARY = 'sk-canary-oauth-token-zzz';

// OS keyring unavailable in tests → credential store falls back to secrets.json
// under the temp RELAY_AI_HOME.
vi.mock('@napi-rs/keyring', () => ({
  Entry: class {
    constructor() { throw new Error('keyring unavailable in test'); }
  },
}));

const refreshMock = vi.fn();
vi.mock('../src/oauth/refresh.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/oauth/refresh.js')>();
  return { ...original, refreshStoredOAuthCredential: refreshMock };
});

const createLanguageModelMock = vi.fn();
vi.mock('../src/provider-factory.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/provider-factory.js')>();
  return { ...original, createLanguageModel: createLanguageModelMock };
});

const { createRelayModel } = await import('../src/core/model.js');
const { isRelayCoreError } = await import('../src/core/errors.js');

function oauthCredential(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    type: 'oauth',
    access: `expired-access-${CANARY}`,
    refresh: 'refresh-token-123',
    expires: Date.now() - 60_000, // already expired → triggers refresh
    accountId: 'acct-123',
    providerData: { plan: 'pro' },
    ...overrides,
  });
}

function provider(overrides: Record<string, unknown> = {}) {
  return {
    id: 'groq',
    templateId: 'groq',
    name: 'Groq',
    enabled: true,
    authRef: 'keyring:provider:groq',
    authType: 'api',
    api: { npm: '@ai-sdk/groq', url: 'https://api.groq.com/openai/v1', headers: { 'x-plan': 'pro' } },
    modelsCache: {
      fetchedAt: '2026-07-23T00:00:00Z',
      models: [{
        id: 'llama-3.3-70b', name: 'Llama', upstreamModelId: 'llama-3.3-70b-versatile',
        modelFormat: 'openai', useResponsesLite: true, preferWebSockets: true,
      }],
    },
    addedAt: '2026-07-23T00:00:00Z',
    ...overrides,
  };
}

describe('createRelayModel', () => {
  let home: string;
  let prevHome: string | undefined;
  const sentinel = { __languageModel: true };

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-core-model-'));
    prevHome = process.env.RELAY_AI_HOME;
    process.env.RELAY_AI_HOME = home;
    refreshMock.mockReset();
    createLanguageModelMock.mockReset();
    createLanguageModelMock.mockResolvedValue(sentinel);
    refreshMock.mockImplementation(async (providerId: string, cred: { refresh: string; accountId?: string; providerData?: Record<string, unknown> }) => ({
      type: 'oauth',
      access: `${providerId}-new-access-token`,
      refresh: cred.refresh,
      expires: Date.now() + 3_600_000,
      accountId: cred.accountId,
      providerData: cred.providerData,
    }));
  });

  afterEach(() => {
    if (prevHome === undefined) delete process.env.RELAY_AI_HOME;
    else process.env.RELAY_AI_HOME = prevHome;
    rmSync(home, { recursive: true, force: true });
  });

  function writeRegistry(providers: unknown[]) {
    writeFileSync(join(home, 'providers.json'), JSON.stringify({ schemaVersion: 1, providers }));
  }

  function writeSecrets(accounts: Record<string, string>) {
    writeFileSync(join(home, 'secrets.json'), JSON.stringify({ version: 1, accounts }));
  }

  async function expectCode(routeId: string, code: string) {
    let caught: unknown;
    try {
      await createRelayModel(routeId as `${string}::${string}`);
    } catch (err) {
      caught = err;
    }
    expect(isRelayCoreError(caught)).toBe(true);
    expect((caught as { code: string }).code).toBe(code);
    return caught;
  }

  it('constructs a legacy Vertex route without migrating files', async ({ onTestFinished }) => {
    vi.stubEnv('HOME', home);
    onTestFinished(() => vi.unstubAllEnvs());
    writeRegistry([provider({ id: 'vertex-anthropic', templateId: 'vertex-anthropic', authType: 'none', authRef: 'none' })]);
    mkdirSync(getLegacyAppHome());
    writeFileSync(join(getLegacyAppHome(), 'config.json'), '{}');
    writeFileSync(join(getLegacyAppHome(), 'vertex-models.json'), JSON.stringify([{ id: 'custom', display_name: 'Custom' }]));
    const before = readdirSync(home, { recursive: true }).sort();
    await createRelayModel('vertex-anthropic::custom');
    expect(createLanguageModelMock).toHaveBeenCalledWith(expect.objectContaining({ modelId: 'custom' }));
    expect(readdirSync(home, { recursive: true }).sort()).toEqual(before);
  });

  it('constructs a model for an API-key provider', async () => {
    writeRegistry([provider({})]);
    writeSecrets({ 'provider:groq': 'gsk_test_key' });
    const model = await createRelayModel('groq::llama-3.3-70b');
    expect(model).toMatchObject({ specificationVersion: 'v4' });
    expect(createLanguageModelMock).toHaveBeenCalledTimes(1);
    expect(createLanguageModelMock.mock.calls[0]![0]).toEqual({
      npm: '@ai-sdk/groq',
      modelId: 'llama-3.3-70b-versatile',
      apiKey: 'gsk_test_key',
      baseURL: 'https://api.groq.com/openai/v1',
      providerId: 'groq',
      authType: 'api',
      oauthAccountId: undefined,
      providerData: undefined,
      headers: { 'x-plan': 'pro' },
      useResponsesLite: true,
      preferWebSockets: true,
    });
  });

  it('puts the host session id on the provider spec (it becomes the OpenAI cache key)', async () => {
    writeRegistry([provider({})]);
    writeSecrets({ 'provider:groq': 'gsk_test_key' });
    await createRelayModel('groq::llama-3.3-70b', { sessionId: 'conversation-1' });
    expect(createLanguageModelMock.mock.calls[0]![0].sessionId).toBe('conversation-1');
  });

  it('forwards an optional onDebug hook on the provider spec', async () => {
    writeRegistry([provider({})]);
    writeSecrets({ 'provider:groq': 'gsk_test_key' });
    const onDebug = () => undefined;
    await createRelayModel('groq::llama-3.3-70b', { onDebug });
    expect(createLanguageModelMock.mock.calls[0]![0].onDebug).toBe(onDebug);
  });

  it('adds a caller-supplied OpenCode Go session header to every model call', async () => {
    const baseModel = {
      specificationVersion: 'v4',
      provider: 'openai-compatible.go',
      modelId: 'deepseek-v4-flash',
      supportedUrls: {},
      doGenerate: vi.fn(async () => ({ warnings: [], text: 'ok' })),
      doStream: vi.fn(async () => ({ stream: new ReadableStream() })),
    } as any;
    createLanguageModelMock.mockResolvedValue(baseModel);
    writeRegistry([provider({
      id: 'go',
      templateId: 'go',
      name: 'OpenCode Go',
      api: { npm: '@ai-sdk/openai-compatible', url: 'https://opencode.ai/zen/go' },
    })]);
    writeSecrets({ 'provider:groq': 'go-key' });

    const model = await createRelayModel('go::llama-3.3-70b', { sessionId: 'conversation-1' }) as any;
    await model.doGenerate({ headers: { 'x-client': 'keep' } });

    expect(baseModel.doGenerate).toHaveBeenCalledWith(expect.objectContaining({
      headers: {
        'x-opencode-session': 'conversation-1',
        'User-Agent': expect.stringMatching(/^relay-ai\//),
        'x-client': 'keep',
      },
    }));
  });

  it('never fabricates an OpenCode Go session for a reusable embedded Core model', async () => {
    const baseModel = {
      specificationVersion: 'v4',
      provider: 'openai-compatible.go',
      modelId: 'deepseek-v4-flash',
      supportedUrls: {},
      doGenerate: vi.fn(async () => ({ warnings: [], text: 'ok' })),
      doStream: vi.fn(async () => ({ stream: new ReadableStream() })),
    } as any;
    createLanguageModelMock.mockResolvedValue(baseModel);
    writeRegistry([provider({
      id: 'go',
      templateId: 'go',
      name: 'OpenCode Go',
      api: { npm: '@ai-sdk/openai-compatible', url: 'https://opencode.ai/zen/go' },
    })]);
    writeSecrets({ 'provider:groq': 'go-key' });

    // No sessionId supplied — the model could be reused across conversations, so
    // Core must add only the user agent, never a fabricated session header.
    const model = await createRelayModel('go::llama-3.3-70b') as any;
    await model.doGenerate({ headers: {} });

    const headers = baseModel.doGenerate.mock.calls.at(-1)![0].headers;
    expect(headers['User-Agent']).toMatch(/^relay-ai\//);
    expect(headers['x-opencode-session']).toBeUndefined();
  });

  it('missing provider → ROUTE_NOT_FOUND', async () => {
    writeRegistry([provider({})]);
    await expectCode('nope::model', 'ROUTE_NOT_FOUND');
  });

  it('disabled provider → PROVIDER_DISABLED', async () => {
    writeRegistry([provider({ enabled: false })]);
    await expectCode('groq::llama-3.3-70b', 'PROVIDER_DISABLED');
  });

  it('missing cached model → UNSUPPORTED_MODEL', async () => {
    writeRegistry([provider({})]);
    await expectCode('groq::no-such-model', 'UNSUPPORTED_MODEL');
  });

  it('missing credential → CREDENTIAL_UNAVAILABLE', async () => {
    writeRegistry([provider({})]);
    writeSecrets({});
    const err = await expectCode('groq::llama-3.3-70b', 'CREDENTIAL_UNAVAILABLE');
    expect((err as Error).message).toContain('relay-ai ui');
  });

  it('permits an anonymous numbered Kilo account when no key is stored', async () => {
    writeRegistry([provider({ id: 'kilo-2', templateId: 'kilo', authRef: 'keyring:provider:kilo-2',
      api: { npm: '@ai-sdk/openai-compatible', url: 'https://api.kilo.ai/api/gateway' } })]);
    await createRelayModel('kilo-2::llama-3.3-70b');
    expect(createLanguageModelMock).toHaveBeenCalledWith(expect.objectContaining({ providerId: 'kilo-2', apiKey: '' }));
  });

  it('expiring OpenAI OAuth credential travels through the refresh path before construction', async () => {
    writeRegistry([provider({
      id: 'openai-oauth', templateId: 'openai', name: 'OpenAI (ChatGPT)',
      authRef: 'keyring:oauth:provider:openai-oauth', authType: 'oauth',
      api: { npm: '@ai-sdk/openai' },
      modelsCache: {
        fetchedAt: '2026-07-23T00:00:00Z',
        models: [{ id: 'gpt-5.6', name: 'GPT-5.6', upstreamModelId: 'gpt-5.6', modelFormat: 'openai' }],
      },
    })]);
    writeSecrets({ 'oauth:provider:openai-oauth': oauthCredential() });
    const model = await createRelayModel('openai-oauth::gpt-5.6');
    expect(model).toMatchObject({ specificationVersion: 'v4' });
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(refreshMock.mock.calls[0]![0]).toBe('openai-oauth');
    const spec = createLanguageModelMock.mock.calls[0]![0];
    expect(spec.apiKey).toBe('openai-oauth-new-access-token');
    expect(spec.authType).toBe('oauth');
    expect(spec.oauthAccountId).toBe('acct-123');
    expect(spec.providerData).toEqual({ plan: 'pro' });
  });

  it('expiring xAI OAuth credential travels through the refresh path before construction', async () => {
    writeRegistry([provider({
      id: 'xai-oauth', templateId: 'xai', name: 'xAI',
      authRef: 'keyring:oauth:provider:xai-oauth', authType: 'oauth',
      api: { npm: '@ai-sdk/xai', url: undefined, headers: undefined },
      modelsCache: {
        fetchedAt: '2026-07-23T00:00:00Z',
        models: [{ id: 'grok-4.5', name: 'Grok', upstreamModelId: 'grok-4.5', modelFormat: 'openai' }],
      },
    })]);
    writeSecrets({ 'oauth:provider:xai-oauth': oauthCredential() });
    await createRelayModel('xai-oauth::grok-4.5');
    expect(refreshMock).toHaveBeenCalledTimes(1);
    expect(refreshMock.mock.calls[0]![0]).toBe('xai-oauth');
    expect(createLanguageModelMock.mock.calls[0]![0].apiKey).toBe('xai-oauth-new-access-token');
  });

  it('OAuth refresh failure → OAUTH_REFRESH_FAILED, never leaking the canary', async () => {
    refreshMock.mockRejectedValue(new Error(`upstream 401: authorization: Bearer ${CANARY}`));
    writeRegistry([provider({
      id: 'openai-oauth', templateId: 'openai', name: 'OpenAI (ChatGPT)',
      authRef: 'keyring:oauth:provider:openai-oauth', authType: 'oauth',
      api: { npm: '@ai-sdk/openai' },
      modelsCache: {
        fetchedAt: '2026-07-23T00:00:00Z',
        models: [{ id: 'gpt-5.6', name: 'GPT-5.6', upstreamModelId: 'gpt-5.6', modelFormat: 'openai' }],
      },
    })]);
    writeSecrets({ 'oauth:provider:openai-oauth': oauthCredential() });
    const err = await expectCode('openai-oauth::gpt-5.6', 'OAUTH_REFRESH_FAILED');
    expect((err as Error).message).not.toContain(CANARY);
    expect(JSON.stringify(err)).not.toContain(CANARY);
    expect((err as { retryable: boolean }).retryable).toBe(true);
  });

  it('re-reads state on every call (provider disabled between calls)', async () => {
    writeRegistry([provider({})]);
    writeSecrets({ 'provider:groq': 'gsk_test_key' });
    await createRelayModel('groq::llama-3.3-70b');
    writeRegistry([provider({ enabled: false })]);
    await expectCode('groq::llama-3.3-70b', 'PROVIDER_DISABLED');
  });

  it('invalid route id → INVALID_ROUTE_ID', async () => {
    await expectCode('bare-model', 'INVALID_ROUTE_ID');
  });
});
