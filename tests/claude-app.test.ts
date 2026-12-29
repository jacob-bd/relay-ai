import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { formatGatewayAnthropicModels, type ServerModelInfo } from '../src/server/models.js';
import { poolEndpointRevision, type PoolCapabilityReceipt } from '../src/pool/capabilities.js';
import type { LocalProvider, LocalProviderModel, UserPreferences } from '../src/types.js';

const state = vi.hoisted(() => ({
  providers: [] as LocalProvider[],
  preferences: { favoriteModels: [] } as UserPreferences,
  startServerOptions: null as any,
  close: vi.fn(async () => {}),
  failWrite: '',
}));

vi.mock('@clack/prompts', () => ({
  spinner: vi.fn(() => ({
    start: vi.fn(),
    stop: vi.fn(),
  })),
  log: {
    info: vi.fn(),
    error: vi.fn(),
    warn: vi.fn(),
  },
  confirm: vi.fn(async () => false),
  isCancel: vi.fn(() => false),
}));
// Exercise the real session and config code in an isolated Desktop home.
vi.mock('node:fs', async importOriginal => {
  const fs = await importOriginal<typeof import('node:fs')>();
  return {
    ...fs,
    renameSync: (source: string, target: string) => {
      if (target === state.failWrite) throw new Error('failed to publish');
      fs.renameSync(source, target);
    },
    linkSync: (source: string, target: string) => {
      if (target === state.failWrite) throw new Error('failed to publish');
      fs.linkSync(source, target);
    },
  };
});
vi.mock('../src/claude-desktop/app-session.js', async importOriginal => {
  const session = await importOriginal<typeof import('../src/claude-desktop/app-session.js')>();
  return {
    ...session,
    recoverSessionForUser: vi.fn(session.recoverSessionForUser),
    cleanupSession: vi.fn(session.cleanupSession),
    setupExitCleanup: vi.fn(),
    waitForShutdown: vi.fn(),
  };
});
vi.mock('../src/claude-desktop/app-launch.js', () => ({
  launchOrRestartClaudeApp: vi.fn(),
  claudeAppSupported: vi.fn(),
  isClaudeAppRunning: vi.fn(() => false),
  quitClaudeAppGracefully: vi.fn(),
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
import { startServer } from '../src/server/router.js';
import { getClaudeDesktopConfigJsonPath, getConfigLibraryPath, getMetaJsonPath } from '../src/claude-desktop/app-config.js';
import { isClaudeAppRunning, launchOrRestartClaudeApp, quitClaudeAppGracefully } from '../src/claude-desktop/app-launch.js';
import { cleanupSession, getSessionLockPath, readSessionLock, recoverSessionForUser, setupExitCleanup, waitForShutdown } from '../src/claude-desktop/app-session.js';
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
      npm: model.npm!,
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
  let home: string;
  let logSpy: ReturnType<typeof vi.spyOn>;
  const originalIsTTY = process.stdin.isTTY;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-claude-app-'));
    for (const key of ['HOME', 'LOCALAPPDATA', 'XDG_CONFIG_HOME']) vi.stubEnv(key, home);
    state.failWrite = '';
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    state.providers = [];
    state.preferences = { favoriteModels: [] };
    state.startServerOptions = null;
    state.close.mockReset();
    Object.defineProperty(process.stdin, 'isTTY', { value: true, configurable: true });
  });

  afterEach(() => {
    rmSync(home, { recursive: true, force: true });
    vi.unstubAllEnvs();
    logSpy.mockRestore();
    vi.clearAllMocks();
    Object.defineProperty(process.stdin, 'isTTY', { value: originalIsTTY, configurable: true });
  });

  it('restores Claude Desktop config without requiring a TTY', async () => {
    const code = await runClaudeAppCommand(['--restore']);

    expect(code).toBe(0);
    expect(recoverSessionForUser).toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Restored'));
  });

  it('exits 1 and leaves config alone when --restore finds another live session', async () => {
    vi.mocked(recoverSessionForUser).mockReturnValueOnce({
      recovered: false,
      liveSession: true,
      message: 'Another relay-ai claude-app session is running (pid 4242). Ctrl+C it first, then run --restore.',
    });

    const code = await runClaudeAppCommand(['--restore']);

    expect(code).toBe(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('Another relay-ai claude-app session is running'));
  });

  it('exits 1 when --restore cannot safely read the session lock', async () => {
    vi.mocked(recoverSessionForUser).mockReturnValueOnce({
      recovered: false,
      blocked: true,
      message: 'The relay-ai claude-app session lock is unreadable.',
    });

    const code = await runClaudeAppCommand(['--restore']);

    expect(code).toBe(1);
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('session lock is unreadable'));
  });

  it.each(['proxy', 'lock', 'backup', 'metadata', 'deployment'])(
    'rolls back only its changes on a failed %s setup', async step => {
      const desktop = getClaudeDesktopConfigJsonPath();
      const meta = getMetaJsonPath();
      const original = '{"appliedId":"user","entries":[{"id":"user","name":"Home"}]}';
      mkdirSync(getConfigLibraryPath(), { recursive: true });
      writeFileSync(meta, original);
      writeFileSync(desktop, '{"deploymentMode":"1p","preferences":{"theme":"dark"}}');
      state.providers = [appProvider('local', [appModel('m')])];
      if (step === 'proxy') vi.mocked(startServer).mockRejectedValueOnce(new Error('proxy setup failed'));
      if (step === 'lock') state.failWrite = getSessionLockPath();
      if (step === 'backup') state.failWrite = `${meta}.bak`;
      if (step === 'metadata') state.failWrite = meta;
      if (step === 'deployment') state.failWrite = desktop;

      const code = await runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' });
      expect(code).toBe(1);
      expect(launchOrRestartClaudeApp).not.toHaveBeenCalled();
      expect(state.close).toHaveBeenCalledTimes(step === 'proxy' ? 0 : 1);
      expect(readFileSync(meta, 'utf8')).toBe(original);
      expect(JSON.parse(readFileSync(desktop, 'utf8'))).toEqual({ deploymentMode: '1p', preferences: { theme: 'dark' } });
      expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
      expect(existsSync(getSessionLockPath())).toBe(false);
    },
  );

  it('does not consume a pre-existing backup during launch', async () => {
    mkdirSync(getConfigLibraryPath(), { recursive: true });
    const saved = '{"appliedId":"old","entries":[]}';
    const current = '{"appliedId":"new","entries":[]}';
    writeFileSync(getMetaJsonPath(), current);
    writeFileSync(`${getMetaJsonPath()}.bak`, saved);
    state.providers = [appProvider('local', [appModel('m')])];

    expect(await runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' })).toBe(1);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(current);
    expect(readFileSync(`${getMetaJsonPath()}.bak`, 'utf8')).toBe(saved);
    expect(existsSync(getSessionLockPath())).toBe(false);
  });

  it.each(['desktop', 'metadata'])('does not publish anything for malformed %s JSON', async kind => {
    const path = kind === 'desktop' ? getClaudeDesktopConfigJsonPath() : getMetaJsonPath();
    mkdirSync(getConfigLibraryPath(), { recursive: true });
    writeFileSync(path, 'invalid-fixture{');
    state.providers = [appProvider('local', [appModel('m')])];

    expect(await runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' })).toBe(1);
    expect(launchOrRestartClaudeApp).not.toHaveBeenCalled();
    expect(readFileSync(path, 'utf8')).toBe('invalid-fixture{');
    expect(readdirSync(getConfigLibraryPath())).toEqual(kind === 'desktop' ? [] : ['_meta.json']);
    expect(existsSync(getSessionLockPath())).toBe(false);
  });

  it('records the unpinned mode and cleans up a first launch without original metadata', async () => {
    state.providers = [appProvider('local', [appModel('m')])];
    let observed: ReturnType<typeof readSessionLock> | undefined;
    let appliedId: string | undefined;
    vi.mocked(launchOrRestartClaudeApp).mockImplementationOnce(async () => {
      observed = readSessionLock();
      appliedId = JSON.parse(readFileSync(getMetaJsonPath(), 'utf8')).appliedId;
    });
    vi.mocked(waitForShutdown).mockResolvedValueOnce('sigterm');
    expect(await runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' })).toBe(0);
    expect(observed).toMatchObject({ pid: process.pid, previousDeploymentMode: null, proxyPort: 17646 });
    expect(appliedId).toBe(observed?.uuid);
    expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8'))).toEqual({});
    expect(readdirSync(getConfigLibraryPath())).toEqual([]);
    expect(existsSync(getSessionLockPath())).toBe(false);
  });

  it.each(['starting', 'running', 'setup failure'])('cleans up signals and settings during %s', async phase => {
    const session = await vi.importActual<typeof import('../src/claude-desktop/app-session.js')>('../src/claude-desktop/app-session.js');
    vi.mocked(waitForShutdown).mockImplementationOnce(session.waitForShutdown);
    vi.mocked(setupExitCleanup).mockImplementationOnce(session.setupExitCleanup);
    const events = ['exit', 'SIGINT', 'SIGTERM'] as const;
    const emitter: EventEmitter = process;
    const before = events.map(event => emitter.listeners(event));
    const extra = (i: number) => emitter.listeners(events[i]).filter(fn => !before[i].includes(fn));
    const opening = Promise.withResolvers<void>();
    let signal: AbortSignal | undefined;
    if (phase === 'setup failure') state.failWrite = getSessionLockPath();
    else vi.mocked(launchOrRestartClaudeApp).mockImplementationOnce(async (_, abort) => {
      signal = abort;
      if (phase === 'starting') await opening.promise;
    });
    state.providers = [appProvider('local', [appModel('m')])];
    const command = runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' });
    try {
      await new Promise(resolve => setImmediate(resolve));
      if (phase !== 'setup failure') {
        expect(readSessionLock()).not.toBeNull();
        expect(extra(2)).toHaveLength(1);
        extra(2)[0]('SIGTERM'); // invoke only the handler installed by this command
        await vi.waitFor(() => expect(state.close).toHaveBeenCalledOnce());
        if (phase === 'starting') expect(signal?.aborted).toBe(true);
      }
      expect(await command).toBe(phase === 'setup failure' ? 1 : 0);
      expect(readSessionLock()).toBeNull();
      expect(vi.mocked(confirm)).not.toHaveBeenCalled();
      expect(events.map((_, i) => extra(i).length)).toEqual([0, 0, 0]);
    } finally {
      opening.resolve();
      await new Promise(resolve => setImmediate(resolve));
      extra(2)[0]?.('SIGTERM');
      await command;
      vi.mocked(waitForShutdown).mockReset();
      vi.mocked(setupExitCleanup).mockReset();
      events.forEach((event, i) => extra(i).forEach(fn => emitter.removeListener(event, fn as () => void)));
    }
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
    let sessionId: string | undefined;
    vi.mocked(launchOrRestartClaudeApp).mockImplementationOnce(async () => {
      sessionId = readSessionLock()?.uuid;
    });
    vi.mocked(waitForShutdown).mockImplementationOnce(async () => {
      if (mode !== 'stop') throw new Error('session failed');
      return 'sigterm';
    });
    let closed = false;
    state.close.mockImplementationOnce(async () => {
      await new Promise<void>(resolve => setImmediate(resolve));
      closed = true;
      if (mode === 'close error') throw new Error('close failed');
    });
    const code = await runClaudeAppCommand([], { launchProvider: 'local', launchModel: 'm' });
    expect(code).toBe(mode === 'stop' ? 0 : 1);
    expect(sessionId).toBeTruthy();
    expect(cleanupSession).toHaveBeenCalledExactlyOnceWith(sessionId);
    expect(readSessionLock()).toBeNull();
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
