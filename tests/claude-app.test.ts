import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { formatGatewayAnthropicModels, type ServerModelInfo } from '../src/server/models.js';
import { poolEndpointRevision, type PoolCapabilityReceipt } from '../src/pool/capabilities.js';
import type { LocalProvider, LocalProviderModel, UserPreferences } from '../src/types.js';

const state = vi.hoisted(() => ({
  providers: [] as LocalProvider[],
  preferences: { favoriteModels: [] } as UserPreferences,
  startServerOptions: null as any,
  close: vi.fn(async () => {}),
}));

vi.mock('@clack/prompts', () => ({
  spinner: vi.fn(() => ({
    start: vi.fn(),
    stop: vi.fn(),
  })),
  log: {
    error: vi.fn(),
    warn: vi.fn(),
  },
  confirm: vi.fn(async () => false),
  isCancel: vi.fn(() => false),
}));
vi.mock('../src/claude-desktop/app-session.js', () => ({
  readSessionLock: vi.fn(),
  recoverSession: vi.fn(() => ({ recovered: true, message: 'Restored Claude Desktop relay-ai config.' })),
  hasStaleSession: vi.fn(() => false),
  writeSessionLock: vi.fn(),
  setupExitCleanup: vi.fn(),
  cleanupSession: vi.fn(),
  backupMetaJson: vi.fn(),
  isConcurrentLiveSession: vi.fn(() => false),
  waitForShutdown: vi.fn(),
}));
vi.mock('../src/claude-desktop/app-launch.js', () => ({
  launchOrRestartClaudeApp: vi.fn(),
  claudeAppSupported: vi.fn(),
  isClaudeAppRunning: vi.fn(() => false),
  quitClaudeAppGracefully: vi.fn(),
}));
vi.mock('../src/claude-desktop/app-config.js', () => ({
  writeRelayAiConfig: vi.fn(() => 'test-session-uuid'),
  getClaudeDesktopHome: vi.fn(() => '/tmp/relay-ai-test-claude-home'),
  applyDeploymentMode3p: vi.fn(() => undefined),
}));
vi.mock('../src/registry/load.js', () => ({
  loadRegistryProviders: vi.fn(async () => state.providers),
}));
vi.mock('../src/registry/io.js', () => ({
  loadRegistry: vi.fn(() => ({ schemaVersion: 1, providers: [] })),
}));
vi.mock('../src/config.js', () => ({
  loadPreferences: vi.fn(() => state.preferences),
  savePreferences: vi.fn(),
}));
vi.mock('../src/env.js', () => ({
  resolveProviderCredential: vi.fn(async () => 'resolved-token'),
  resolveApiKey: vi.fn(() => 'resolved-token'),
  readFromCredentialStore: vi.fn(async () => null),
}));
vi.mock('../src/server/router.js', () => ({
  startServer: vi.fn(async (options: any) => {
    state.startServerOptions = options;
    return {
      host: options.host,
      port: 17646,
      url: `http://${options.host}:17646`,
      close: state.close,
    };
  }),
}));

import { confirm } from '@clack/prompts';
import { isClaudeAppRunning, quitClaudeAppGracefully } from '../src/claude-desktop/app-launch.js';
import { cleanupSession, recoverSession, waitForShutdown } from '../src/claude-desktop/app-session.js';
import { modelToServerModelInfo, runClaudeAppCommand } from '../src/claude-app.js';

const helperModel: LocalProviderModel = {
  id: 'gpt-5.5',
  name: 'GPT-5.5',
  family: 'gpt-5',
  brand: 'OpenAI',
  modelFormat: 'openai',
  upstreamModelId: 'gpt-5.5',
  npm: '@ai-sdk/openai',
  apiBaseUrl: 'https://api.openai.com/v1',
  contextWindow: 400_000,
  supportedParameters: ['reasoning_effort'],
  reasoning: true,
  interleavedReasoningField: 'reasoning_content',
  useResponsesLite: true,
  preferWebSockets: true,
};

const helperProvider: LocalProvider = {
  id: 'openai-oauth',
  name: 'OpenAI (ChatGPT)',
  apiKey: 'oauth-token',
  authType: 'oauth',
  oauthAccountId: 'account-123',
  headers: { 'x-provider-plan': 'plus' },
  providerData: { accountUuid: 'account-uuid-123' },
  models: [helperModel],
};

function appModel(id: string): LocalProviderModel {
  return {
    id,
    name: id,
    family: 'test',
    brand: 'Test',
    modelFormat: 'openai',
    upstreamModelId: id,
    npm: '@ai-sdk/openai-compatible',
    apiBaseUrl: 'https://example.test/v1',
  };
}

function appProvider(id: string, models: LocalProviderModel[]): LocalProvider {
  return {
    id,
    name: id,
    apiKey: `${id}-key`,
    authType: 'api',
    models,
  };
}

const poolMember = { providerId: 'free-account', modelId: 'free-model' };

function freePoolProvider(): LocalProvider {
  return {
    id: poolMember.providerId,
    name: 'Free Account',
    apiKey: 'free-key',
    authType: 'api',
    models: [{
      ...appModel(poolMember.modelId),
      name: 'Free Model',
      isFree: true,
      contextWindow: 128_000,
    }],
  };
}

function poolReceipt(provider: LocalProvider): PoolCapabilityReceipt {
  const model = provider.models[0]!;
  return {
    member: poolMember,
    endpointRevision: poolEndpointRevision({
      providerId: provider.id,
      authRef: provider.authRef,
      npm: model.npm,
      baseURL: model.apiBaseUrl,
      upstreamModelId: model.upstreamModelId,
      headers: provider.headers,
    }),
    verifiedAt: Date.now() - 1_000,
    expiresAt: Date.now() + 60_000,
    targets: ['claude'],
    tools: true,
    maxOutputTokens: 8_192,
    contextWindow: 128_000,
    contextSource: 'provider',
    reasoningAccounting: 'separate',
    effortLevels: [],
    billingSafe: true,
  };
}

describe('modelToServerModelInfo', () => {
  it('builds regular ServerModelInfo with auth and model metadata', () => {
    const info = modelToServerModelInfo(helperModel, helperProvider);

    expect(info).toMatchObject({
      id: helperModel.id,
      providerId: helperProvider.id,
      apiKey: helperProvider.apiKey,
      authType: helperProvider.authType,
      oauthAccountId: helperProvider.oauthAccountId,
      headers: helperProvider.headers,
      providerData: helperProvider.providerData,
      supportedParameters: helperModel.supportedParameters,
      reasoning: true,
      interleavedReasoningField: 'reasoning_content',
      useResponsesLite: true,
      preferWebSockets: true,
    });
  });

  it('allows cloud-code backend overrides without dropping context metadata', () => {
    const info = modelToServerModelInfo(helperModel, helperProvider, {
      modelFormat: 'anthropic',
      baseUrl: 'http://127.0.0.1:9999',
      apiKey: 'backend-token',
      completionsUrl: undefined,
      npm: undefined,
      apiBaseUrl: undefined,
    });

    expect(info).toMatchObject({
      modelFormat: 'anthropic',
      apiKey: 'backend-token',
      contextWindow: helperModel.contextWindow,
    });
  });
});

describe('Linux Claude Desktop launcher', () => {
  it('uses direct executable launching for the active RDP session', () => {
    const source = readFileSync(new URL('../src/claude-desktop/app-launch.ts', import.meta.url), 'utf8');
    expect(source).toContain('linuxLaunchEnv()');
    expect(source).not.toContain('gtk-launch');
  });

  it('documents deterministic Linux restart for tray-hidden instances', () => {
    const source = readFileSync(new URL('../src/claude-desktop/app-launch.ts', import.meta.url), 'utf8');
    expect(source).toContain('Restarting Claude Desktop to apply relay-ai settings...');
    expect(source).toContain('linuxQuit();');
  });
});

describe('runClaudeAppCommand', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  const originalIsTTY = process.stdin.isTTY;

  beforeEach(() => {
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    state.providers = [];
    state.preferences = { favoriteModels: [] };
    state.startServerOptions = null;
    state.close.mockReset();
    Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });
  });

  afterEach(() => {
    logSpy.mockRestore();
    vi.clearAllMocks();
    Object.defineProperty(process.stdin, 'isTTY', { value: originalIsTTY, configurable: true });
  });

  it('restores Claude Desktop config without requiring a TTY', async () => {
    const code = await runClaudeAppCommand(['--restore']);

    expect(code).toBe(0);
    expect(recoverSession).toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Restored'));
  });

  it('exits 1 and leaves config alone when --restore finds another live session', async () => {
    vi.mocked(recoverSession).mockReturnValueOnce({
      recovered: false,
      liveSession: true,
      message: 'Another relay-ai claude-app session is running (pid 4242). Ctrl+C it first, then run --restore.',
    });

    const code = await runClaudeAppCommand(['--restore']);

    expect(code).toBe(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Another relay-ai claude-app session is running'));
  });

  it('exits 1 when --restore cannot safely read the session lock', async () => {
    vi.mocked(recoverSession).mockReturnValueOnce({
      recovered: false,
      blocked: true,
      message: 'The relay-ai claude-app session lock is unreadable.',
    });

    const code = await runClaudeAppCommand(['--restore']);

    expect(code).toBe(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('session lock is unreadable'));
  });

  it.each(['sigterm', 'sigint'] as const)('only asks to close a running app on Ctrl+C (%s)', async signal => {
    state.providers = [appProvider('local', [appModel('m')])];
    vi.mocked(waitForShutdown).mockResolvedValueOnce(signal);
    vi.mocked(isClaudeAppRunning).mockReturnValue(true);
    vi.mocked(confirm).mockResolvedValue(true);
    try {
      const code = await runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' });
      expect(code).toBe(0);
      expect(cleanupSession).toHaveBeenCalledOnce();
      expect(state.close).toHaveBeenCalledOnce();
      const calls = signal === 'sigint' ? 1 : 0;
      expect(isClaudeAppRunning).toHaveBeenCalledTimes(calls);
      expect(confirm).toHaveBeenCalledTimes(calls);
      expect(quitClaudeAppGracefully).toHaveBeenCalledTimes(calls);
    } finally {
      vi.mocked(isClaudeAppRunning).mockReset();
      vi.mocked(confirm).mockReset();
    }
  });

  it.each(['stop', 'failure', 'close error'])('restores the session and awaits its proxy on %s', async mode => {
    state.providers = [appProvider('local', [appModel('m')])];
    if (mode !== 'stop') vi.mocked(waitForShutdown).mockRejectedValueOnce(new Error('session failed'));
    let closed = false;
    state.close.mockImplementationOnce(async () => {
      await new Promise<void>(resolve => setImmediate(resolve));
      closed = true;
      if (mode === 'close error') throw new Error('close failed');
    });
    const code = await runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' });
    expect(code).toBe(mode === 'stop' ? 0 : 1);
    expect(cleanupSession).toHaveBeenCalledExactlyOnceWith('test-session-uuid');
    expect(state.close).toHaveBeenCalledOnce();
    expect(closed).toBe(true);
  });

  it('preserves OAuth and model metadata for direct single-model launches', async () => {
    state.providers = [{
      id: 'openai-oauth',
      name: 'OpenAI (ChatGPT)',
      apiKey: 'oauth-token',
      authType: 'oauth',
      oauthAccountId: 'account-123',
      headers: { 'x-provider-plan': 'plus' },
      models: [{
        id: 'gpt-5.5',
        name: 'GPT-5.5',
        family: 'gpt-5',
        brand: 'OpenAI',
        modelFormat: 'openai',
        upstreamModelId: 'gpt-5.5',
        npm: '@ai-sdk/openai',
        apiBaseUrl: 'https://api.openai.com/v1',
        contextWindow: 400_000,
        supportedParameters: ['reasoning_effort'],
        reasoning: true,
        interleavedReasoningField: 'reasoning_content',
      }],
    }];

    const code = await runClaudeAppCommand([], {
      launchProvider: 'openai-oauth',
      launchModel: 'gpt-5.5',
    });

    expect(code).toBe(0);
    // GPT-5.5 has adjustable effort, so it is listed once per level; the first is 'none'.
    const [model] = state.startServerOptions.catalog.list();
    expect(model).toMatchObject({
      id: 'gpt-5.5-effort-none',
      upstreamModelId: 'gpt-5.5',
      fixedEffort: 'none',
      providerId: 'openai-oauth',
      authType: 'oauth',
      oauthAccountId: 'account-123',
      supportedParameters: ['reasoning_effort'],
      reasoning: true,
      interleavedReasoningField: 'reasoning_content',
      headers: { 'x-provider-plan': 'plus' },
    });
  });

  it('exposes the selected model followed by saved favorites', async () => {
    const selected = appProvider('selected', [appModel('selected-model')]);
    const favorite = appProvider('favorite', [appModel('favorite-model')]);
    state.providers = [selected, favorite];
    state.preferences = {
      favoriteModels: [{ providerId: favorite.id, modelId: favorite.models[0]!.id }],
    };

    const code = await runClaudeAppCommand([], {
      launchProvider: selected.id,
      launchModel: selected.models[0]!.id,
    });

    expect(code).toBe(0);
    expect(state.startServerOptions.catalog.list().map((model: ServerModelInfo) =>
      `${model.providerId}/${model.id}`,
    )).toEqual([
      'selected/selected-model',
      'favorite/favorite-model',
    ]);
  });

  it('uses single-entry 1M discovery only for the Claude App gateway', async () => {
    const selectedModel = {
      ...appModel('selected-long-model'),
      name: 'Selected Long Model',
      contextWindow: 1_000_000,
    };
    const selected = appProvider('selected', [selectedModel]);
    state.providers = [selected];

    const code = await runClaudeAppCommand([], {
      launchProvider: selected.id,
      launchModel: selectedModel.id,
    });

    expect(code).toBe(0);
    expect(state.startServerOptions.gateway).toEqual({
      maskGatewayIds: true,
      longContextDisplay: 'single-1m',
    });
    const listed = formatGatewayAnthropicModels(
      state.startServerOptions.catalog.list(),
      state.startServerOptions.gateway,
    );
    expect(listed.data).toHaveLength(1);
    expect(listed.data[0]).toMatchObject({
      display_name: 'Selected Long Model (selected) 1M',
      supports_1m: false,
      max_input_tokens: 1_000_000,
    });
    expect(listed.data[0]?.id).toMatch(/\[1m\]$/);
  });

  it('does not duplicate the selected model when it is saved as a favorite', async () => {
    const selected = appProvider('selected', [appModel('selected-model')]);
    state.providers = [selected];
    state.preferences = {
      favoriteModels: [{ providerId: selected.id, modelId: selected.models[0]!.id }],
    };

    const code = await runClaudeAppCommand([], {
      launchProvider: selected.id,
      launchModel: selected.models[0]!.id,
    });

    expect(code).toBe(0);
    expect(state.startServerOptions.catalog.list()).toHaveLength(1);
  });

  it('caps the catalog at 50 models including the selected model', async () => {
    const selectedModel = appModel('selected-model');
    const favoriteModels = Array.from({ length: 50 }, (_, index) => appModel(`favorite-${index}`));
    const selected = appProvider('selected', [selectedModel, ...favoriteModels]);
    state.providers = [selected];
    state.preferences = {
      favoriteModels: favoriteModels.map(model => ({
        providerId: selected.id,
        modelId: model.id,
      })),
    };

    const code = await runClaudeAppCommand([], {
      launchProvider: selected.id,
      launchModel: selectedModel.id,
    });

    expect(code).toBe(0);
    const catalog = state.startServerOptions.catalog.list() as ServerModelInfo[];
    expect(catalog).toHaveLength(50);
    expect(catalog[0]?.id).toBe(selectedModel.id);
    expect(catalog.at(-1)?.id).toBe('favorite-48');
  });

  it('adds Relay Free Pool to the Claude Desktop catalog when the pool is enabled', async () => {
    const selected = appProvider('selected', [appModel('selected-model')]);
    const poolProvider = freePoolProvider();
    state.providers = [selected, poolProvider];
    state.preferences = {
      favoriteModels: [],
      freePool: {
        enabled: true,
        members: [poolMember],
        effort: 'auto',
        receipts: [poolReceipt(poolProvider)],
      },
    };

    const code = await runClaudeAppCommand([], {
      launchProvider: selected.id,
      launchModel: selected.models[0]!.id,
    });

    expect(code).toBe(0);
    const catalog = state.startServerOptions.catalog.list() as ServerModelInfo[];
    expect(catalog.map(model => model.id)).toEqual(['selected-model', 'claude-pool']);
    expect(catalog.at(-1)).toMatchObject({
      name: 'Relay Free Pool',
      providerId: 'relay-pool',
      modelFormat: 'unsupported',
      contextWindow: 115_200,
    });
    // Claude Desktop sends this exact id back; masking only rewrites anthropic-* aliases.
    expect(state.startServerOptions.catalog.get('claude-pool')).toBeDefined();
    expect(state.startServerOptions.pool).toBeDefined();
    expect(state.startServerOptions.pool.displayName).toBe('Relay Free Pool');
  });

  it('leaves the Claude Desktop launch unchanged when the pool is disabled', async () => {
    const selected = appProvider('selected', [appModel('selected-model')]);
    const poolProvider = freePoolProvider();
    state.providers = [selected, poolProvider];
    state.preferences = {
      favoriteModels: [],
      freePool: {
        enabled: false,
        members: [poolMember],
        effort: 'auto',
        receipts: [poolReceipt(poolProvider)],
      },
    };

    const code = await runClaudeAppCommand([], {
      launchProvider: selected.id,
      launchModel: selected.models[0]!.id,
    });

    expect(code).toBe(0);
    expect(state.startServerOptions.catalog.list().map((model: ServerModelInfo) => model.id)).toEqual([
      'selected-model',
    ]);
    expect(state.startServerOptions.pool).toBeUndefined();
  });

  it('starts Claude Desktop on the pool when --pool is passed even if additive pool is disabled', async () => {
    const selected = appProvider('selected', [appModel('selected-model')]);
    const poolProvider = freePoolProvider();
    state.providers = [selected, poolProvider];
    state.preferences = {
      favoriteModels: [],
      freePool: {
        enabled: false,
        members: [poolMember],
        effort: 'auto',
        receipts: [poolReceipt(poolProvider)],
      },
    };

    const code = await runClaudeAppCommand([], { pool: true });

    expect(code).toBe(0);
    const catalog = state.startServerOptions.catalog.list();
    expect(catalog.map((model: ServerModelInfo) => model.id)).toEqual(['claude-pool']);
    expect(state.startServerOptions.pool).toBeDefined();
    expect(state.startServerOptions.pool.displayName).toBe('Relay Free Pool');
  });

  it('reserves a catalog slot for the pool without exceeding 50 models', async () => {
    const selectedModel = appModel('selected-model');
    const favoriteModels = Array.from({ length: 50 }, (_, index) => appModel(`favorite-${index}`));
    const selected = appProvider('selected', [selectedModel, ...favoriteModels]);
    const poolProvider = freePoolProvider();
    state.providers = [selected, poolProvider];
    state.preferences = {
      favoriteModels: favoriteModels.map(model => ({
        providerId: selected.id,
        modelId: model.id,
      })),
      freePool: {
        enabled: true,
        members: [poolMember],
        effort: 'auto',
        receipts: [poolReceipt(poolProvider)],
      },
    };

    const code = await runClaudeAppCommand([], {
      launchProvider: selected.id,
      launchModel: selectedModel.id,
    });

    expect(code).toBe(0);
    const catalog = state.startServerOptions.catalog.list() as ServerModelInfo[];
    expect(catalog).toHaveLength(50);
    expect(catalog.at(-1)?.id).toBe('claude-pool');
    expect(catalog.some(model => model.id === 'favorite-48')).toBe(false);
  });
});
