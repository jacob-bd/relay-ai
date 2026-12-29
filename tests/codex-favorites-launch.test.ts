import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { generateText } from 'ai';
import { createLanguageModel } from '../src/provider-factory.js';
import * as env from '../src/env.js';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  buildCodexProxyRoutesFromResolved,
  listAvailableFavorites,
  resolveBootSelection,
  resolveCodexFavorites,
} from '../src/codex/favorites-launch.js';
import { getFavoritesCatalogPath, getFavoritesAppCatalogPath } from '../src/codex/profile.js';
import { ownedOverlayPaths, getRelayAiCodexDir } from '../src/codex/session.js';
import { buildCodexChildEnv } from '../src/codex/launch.js';
import { ownedAppCatalogPaths, removeAppCatalogs } from '../src/codex/app-session.js';
import type { CodexRoute } from '../src/codex/routing.js';
import type { ResolvedFavorite } from '../src/favorites-resolver.js';
import type { LocalProvider, FavoriteModel, ModelInfo } from '../src/types.js';

const anthropicProvider: LocalProvider = {
  id: 'anthropic',
  name: 'Anthropic',
  apiKey: 'ant-key',
  models: [{
    id: 'claude-sonnet-4.5',
    name: 'Claude Sonnet 4.5',
    family: 'claude',
    brand: 'Anthropic',
    modelFormat: 'anthropic',
    upstreamModelId: 'claude-sonnet-4-5-20250929',
    baseUrl: 'https://api.anthropic.com',
    contextWindow: 200000,
  }],
};

const secondaryProvider: LocalProvider = {
  id: 'commandcode',
  name: 'Command Code',
  apiKey: 'cc-key',
  models: [{
    id: 'muse-spark-1.3',
    name: 'Muse Spark 1.3',
    family: 'muse',
    brand: 'Command Code',
    modelFormat: 'openai',
    upstreamModelId: 'muse-spark-1.3',
    contextWindow: 200000,
  }],
};

let tempHome: string;
let previousHome: string | undefined;
let previousRelayHome: string | undefined;

beforeEach(() => {
  tempHome = mkdtempSync(join(tmpdir(), 'relay-codex-favorites-'));
  previousHome = process.env['HOME'];
  previousRelayHome = process.env['RELAY_AI_HOME'];
  process.env['HOME'] = tempHome;
  process.env['RELAY_AI_HOME'] = join(tempHome, 'relay-ai');
});

afterEach(() => {
  rmSync(tempHome, { recursive: true, force: true });
  if (previousHome === undefined) delete process.env['HOME'];
  else process.env['HOME'] = previousHome;
  if (previousRelayHome === undefined) delete process.env['RELAY_AI_HOME'];
  else process.env['RELAY_AI_HOME'] = previousRelayHome;
});

describe('buildCodexProxyRoutesFromResolved', () => {
  it.each([true, false])('retries the right ClinePass account after a 401 (explicit callback=%s)', async explicit => {
    const id = 'cline-pass-2';
    const provider = { ...secondaryProvider, id, authType: 'oauth' as const, authRef: 'keyring:oauth:provider:cline-pass-2' };
    const refresh = vi.fn(async () => 'new');
    const lookup = vi.spyOn(env, 'forceRefreshProviderCredential').mockResolvedValue('new');
    const auth: string[] = [];
    vi.stubGlobal('fetch', async (_input: unknown, init: RequestInit) => {
      auth.push(new Headers(init.headers).get('authorization')!);
      if (auth.length === 1) return Response.json({ error: { message: 'expired' } }, { status: 401 });
      return Response.json({ id: 'r', created: 1, model: 'm', object: 'chat.completion',
        choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'ok' } }] });
    });
    try {
      const [route] = buildCodexProxyRoutesFromResolved([{
        providerId: id, providerName: id, model: { ...provider.models[0]!, apiBaseUrl: 'http://localhost/v1' },
        apiKey: 'old', refreshToken: explicit ? refresh : undefined,
      }], new Map([[id, provider]]));
      const model = await createLanguageModel({ ...route!, modelId: route!.upstreamModelId });
      expect((await generateText({ model, prompt: 'hi', maxRetries: 0 })).text).toBe('ok');
      expect(auth).toEqual(['Bearer workos:old', 'Bearer workos:new']);
      expect(refresh).toHaveBeenCalledTimes(explicit ? 1 : 0);
      expect(lookup).toHaveBeenCalledTimes(explicit ? 0 : 1);
      if (!explicit) expect(lookup).toHaveBeenCalledWith(id, provider.authRef, undefined, 'old');
    } finally {
      lookup.mockRestore();
      vi.unstubAllGlobals();
    }
  });

  it('maps ResolvedFavorite[] to CodexProxyRoute[]', () => {
    const resolved: ResolvedFavorite[] = [
      {
        providerId: 'anthropic',
        providerName: 'Anthropic',
        model: anthropicProvider.models[0]!,
        apiKey: 'ant-key',
      },
    ];
    const routes = buildCodexProxyRoutesFromResolved(
      resolved,
      new Map([['anthropic', anthropicProvider]]),
    );
    expect(routes).toHaveLength(1);
    expect(routes[0]?.modelId).toBe('anthropic__claude-sonnet-4.5');
    expect(routes[0]?.upstreamModelId).toBe('claude-sonnet-4-5-20250929');
  });

  it('skips OAuth favorites without API key, and warns', () => {
    const oauthProvider: LocalProvider = {
      id: 'xai-oauth',
      name: 'xAI (OAuth)',
      apiKey: '',
      authType: 'oauth',
      models: [{
        id: 'grok-build-0.1',
        name: 'Grok Build 0.1',
        family: 'grok',
        brand: 'xAI',
        modelFormat: 'openai',
        upstreamModelId: 'grok-build-0.1',
        contextWindow: 128000,
      }],
    };
    const resolved: ResolvedFavorite[] = [
      {
        providerId: 'xai-oauth',
        providerName: 'xAI (OAuth)',
        model: oauthProvider.models[0]!,
        apiKey: '',
      },
    ];
    const routes = buildCodexProxyRoutesFromResolved(
      resolved,
      new Map([['xai-oauth', oauthProvider]]),
    );
    expect(routes).toHaveLength(0);
  });

  it('skips entries whose provider is missing from the map', () => {
    const resolved: ResolvedFavorite[] = [
      { providerId: 'unknown', providerName: 'X', model: anthropicProvider.models[0]!, apiKey: 'k' },
    ];
    const routes = buildCodexProxyRoutesFromResolved(resolved, new Map());
    expect(routes).toEqual([]);
  });

  it('carries models.dev reasoning-effort levels through to the proxy route (favorite launch)', () => {
    const commandCode: LocalProvider = {
      id: 'commandcode',
      name: 'Command Code',
      apiKey: 'cc-key',
      models: [{
        id: 'meta/muse-spark-1.3-contributor',
        name: 'Muse Spark 1.3',
        family: 'muse',
        brand: 'Command Code',
        modelFormat: 'openai',
        upstreamModelId: 'meta/muse-spark-1.3-contributor',
        npm: '@ai-sdk/openai-compatible',
        apiBaseUrl: 'https://api.commandcode.ai/provider/v1',
        contextWindow: 200000,
        reasoning: true,
        reasoningEffortLevels: ['minimal', 'low', 'medium', 'high', 'xhigh'],
      }],
    };
    const resolved: ResolvedFavorite[] = [
      { providerId: 'commandcode', providerName: 'Command Code', model: commandCode.models[0]!, apiKey: 'cc-key' },
    ];
    const routes = buildCodexProxyRoutesFromResolved(resolved, new Map([['commandcode', commandCode]]));
    expect(routes).toHaveLength(1);
    expect(routes[0]!.reasoningEffortLevels).toEqual(['minimal', 'low', 'medium', 'high', 'xhigh']);
    expect(routes[0]!.reasoningEffortConflict).toBeUndefined();
  });
});

describe('resolveCodexFavorites', () => {
  it('resolves active provider + favorites and filters stale favorites', async () => {
    const favorites: FavoriteModel[] = [
      { providerId: 'anthropic', modelId: 'claude-sonnet-4.5' },
      { providerId: 'unknown', modelId: 'missing-model' }, // stale
    ];
    const compatible = [anthropicProvider];
    const { resolvedFavorites, providersById } = await resolveCodexFavorites(
      anthropicProvider,
      anthropicProvider.models[0]!,
      compatible,
      favorites,
      'codex',
    );

    expect(resolvedFavorites).toHaveLength(1);
    expect(resolvedFavorites[0]?.providerId).toBe('anthropic');
    expect(resolvedFavorites[0]?.model.id).toBe('claude-sonnet-4.5');
    expect(providersById.get('anthropic')).toEqual(anthropicProvider);
  });

  it('keeps every provider model when launched with the all-models cap', async () => {
    const models = Array.from({ length: 25 }, (_, i) => ({
      ...anthropicProvider.models[0]!,
      id: `model-${i}`,
      name: `Model ${i}`,
      upstreamModelId: `model-${i}`,
    }));
    const provider: LocalProvider = { ...anthropicProvider, models };
    const favorites: FavoriteModel[] = models.map(model => ({ providerId: 'anthropic', modelId: model.id }));

    const capped = await resolveCodexFavorites(provider, models[0]!, [provider], favorites, 'codex');
    expect(capped.resolvedFavorites).toHaveLength(20);

    const all = await resolveCodexFavorites(provider, models[0]!, [provider], favorites, 'codex', 50);
    expect(all.resolvedFavorites).toHaveLength(25);
  });

});

describe('codex launch selection helpers', () => {
  it('resolves boot provider/model through the supplied wrapper', () => {
    const result = resolveBootSelection(
      [anthropicProvider],
      'anthropic',
      'claude-sonnet-4.5',
      provider => ({ ...provider, name: `${provider.name} wrapped` }),
    );

    expect(result).toMatchObject({
      provider: expect.objectContaining({ name: 'Anthropic wrapped' }),
      model: expect.objectContaining({ id: 'claude-sonnet-4.5' }),
    });
  });

  it('returns an empty list when no saved favorite is currently available', () => {
    const result = listAvailableFavorites(
      [],
      [{ providerId: 'missing', modelId: 'ghost' }],
      'codex',
    );

    expect(result).toEqual([]);
  });

  it('lists available favorites in saved order with their owning providers', () => {
    const result = listAvailableFavorites(
      [anthropicProvider, secondaryProvider],
      [
        { providerId: 'commandcode', modelId: 'muse-spark-1.3' },
        { providerId: 'anthropic', modelId: 'claude-sonnet-4.5' },
        { providerId: 'unknown', modelId: 'stale' },
      ],
      'codex',
      provider => provider,
    );

    expect(result.map(entry => `${entry.provider.id}::${entry.model.id}`)).toEqual([
      'commandcode::muse-spark-1.3',
      'anthropic::claude-sonnet-4.5',
    ]);
  });
});

describe('codex favorites launch config paths', () => {
  it('getFavoritesCatalogPath is matched by --restore glob', () => {
    const path = getFavoritesCatalogPath();
    expect(path).toMatch(/models-favorites\.json$/);

    // Create the dummy models-favorites.json file so ownedOverlayPaths sees it
    mkdirSync(getRelayAiCodexDir(), { recursive: true });
    writeFileSync(path, '{}');

    expect(ownedOverlayPaths()).toEqual(expect.arrayContaining([expect.stringMatching(/models-favorites\.json/)]));
  });

  it('buildCodexChildEnv injects RELAY_AI_CODEX_KEY=proxy-local for multi-route proxy', () => {
    const dummyRoute: CodexRoute = {
      tier: 'proxy',
      modelId: 'claude-sonnet-4.5',
      providerId: 'anthropic',
      npm: '@ai-sdk/anthropic',
      upstreamModelId: 'claude-sonnet-4.5',
      apiKey: 'ant-key',
    };
    const env = buildCodexChildEnv(dummyRoute, 12345);
    expect(env.RELAY_AI_CODEX_KEY).toBe('proxy-local');
  });

  it('getFavoritesAppCatalogPath filename matches --restore glob and is cleaned up', () => {
    const path = getFavoritesAppCatalogPath();
    expect(path).toMatch(/app-models-favorites\.json$/);

    // Create the dummy app-models-favorites.json file so ownedAppCatalogPaths sees it
    mkdirSync(getRelayAiCodexDir(), { recursive: true });
    writeFileSync(path, '{}');

    expect(ownedAppCatalogPaths()).toEqual(expect.arrayContaining([expect.stringMatching(/app-models-favorites\.json/)]));

    removeAppCatalogs();
    expect(existsSync(path)).toBe(false);
  });
});
