// tests/core-catalog.test.ts
import type { RelayReasoningLevel } from '../src/core/types.js';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { getConfigPath, getLegacyAppHome, getLegacyConfPath } from '../src/paths.js';
import { listRelayModels } from '../src/core/catalog.js';
import { isRelayCoreError } from '../src/core/errors.js';

const CANARY = 'sk-canary-token-abc123';

function provider(overrides: Record<string, unknown>) {
  return {
    id: 'provider-one',
    templateId: 'provider-one',
    name: 'Provider One',
    enabled: true,
    authRef: 'keychain:provider-one',
    authType: 'api',
    api: { npm: '@ai-sdk/groq', url: 'https://api.groq.com/openai/v1', headers: { authorization: `Bearer ${CANARY}` } },
    modelsCache: {
      fetchedAt: '2026-07-23T00:00:00Z',
      models: [
        { id: 'shared-model', name: 'Shared Model', upstreamModelId: 'shared-model', modelFormat: 'openai' },
      ],
    },
    addedAt: '2026-07-23T00:00:00Z',
    ...overrides,
  };
}

describe('listRelayModels', () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-core-catalog-'));
    vi.stubEnv('HOME', home);
    vi.stubEnv('APPDATA', home);
    vi.stubEnv('XDG_CONFIG_HOME', home);
    vi.stubEnv('RELAY_AI_HOME', home);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  function writeRegistry(providers: unknown[], schemaVersion = 1) {
    writeFileSync(join(home, 'providers.json'), JSON.stringify({ schemaVersion, providers }));
  }

  function writeConfig(config: unknown) {
    writeFileSync(join(home, 'config.json'), JSON.stringify(config));
  }

  it('produces distinct route ids for two providers exposing the same bare model id', () => {
    writeRegistry([
      provider({}),
      provider({ id: 'provider-two', name: 'Provider Two', authRef: 'keychain:provider-two' }),
    ]);
    const models = listRelayModels();
    expect(models).toHaveLength(2);
    expect(models.map(m => m.routeId).sort()).toEqual([
      'provider-one::shared-model',
      'provider-two::shared-model',
    ]);
  });

  it('excludes disabled providers', () => {
    writeRegistry([provider({}), provider({ id: 'provider-off', name: 'Off', enabled: false })]);
    const models = listRelayModels();
    expect(models).toHaveLength(1);
    expect(models[0]!.providerId).toBe('provider-one');
  });

  it('marks favorites and sorts them first', () => {
    writeRegistry([
      provider({}),
      provider({ id: 'aaa-first', name: 'AAA First', authRef: 'keychain:aaa' }),
    ]);
    writeConfig({ favoriteModels: [{ providerId: 'provider-one', modelId: 'shared-model' }] });
    const models = listRelayModels();
    expect(models[0]!.routeId).toBe('provider-one::shared-model');
    expect(models[0]!.favorite).toBe(true);
    expect(models[1]!.favorite).toBe(false);
  });

  it.each(['current', 'legacy app', 'legacy conf'])('reads retired favorites from the %s profile without migrating files', profile => {
    writeRegistry([provider({})]);
    const path = profile === 'current' ? getConfigPath()
      : profile === 'legacy app' ? join(getLegacyAppHome(), 'config.json') : getLegacyConfPath();
    mkdirSync(dirname(path), { recursive: true });
    const original = JSON.stringify({ antigravityCliFavoriteModels: [{ providerId: 'provider-one', modelId: 'shared-model' }] });
    writeFileSync(path, original);
    if (profile === 'legacy app') writeFileSync(join(getLegacyAppHome(), 'vertex-models.json'), '[]');
    const before = readdirSync(home, { recursive: true }).sort();

    expect(listRelayModels()[0]?.favorite).toBe(true);
    expect(readdirSync(home, { recursive: true }).sort()).toEqual(before);
    expect(readFileSync(path, 'utf8')).toBe(original);
  });

  it('reads a legacy Vertex catalog in place until the current profile takes precedence', () => {
    writeRegistry([provider({ id: 'vertex-anthropic', templateId: 'vertex-anthropic' })]);
    mkdirSync(getLegacyAppHome(), { recursive: true });
    writeFileSync(join(getLegacyAppHome(), 'config.json'), '{}');
    const vertex = (id: string) => JSON.stringify([{ id, display_name: id }]);
    writeFileSync(join(getLegacyAppHome(), 'vertex-models.json'), vertex('legacy-id'));
    const before = readdirSync(home, { recursive: true }).sort();
    expect(listRelayModels().map(m => m.routeId)).toEqual(['vertex-anthropic::legacy-id']);
    expect(readdirSync(home, { recursive: true }).sort()).toEqual(before);
    writeConfig({});
    expect(listRelayModels().map(m => m.routeId)).not.toContain('vertex-anthropic::legacy-id');
    writeFileSync(join(home, 'vertex-models.json'), vertex('current-id'));
    expect(listRelayModels().map(m => m.routeId)).toEqual(['vertex-anthropic::current-id']);
  });

  it('maps pricing snake_case → camelCase and passes contextWindow through', () => {
    writeRegistry([provider({
      modelsCache: {
        fetchedAt: '2026-07-23T00:00:00Z',
        models: [{
          id: 'priced', name: 'Priced', upstreamModelId: 'priced', modelFormat: 'openai',
          contextWindow: 131072,
          cost: { input: 1.5, output: 10, cache_read: 0.15, cache_write: 1.875 },
        }],
      },
    })]);
    const [m] = listRelayModels();
    expect(m!.contextWindow).toBe(131072);
    expect(m!.pricing).toEqual({ input: 1.5, output: 10, cacheRead: 0.15, cacheWrite: 1.875 });
  });

  it('classifies reasoning via getReasoningCapabilities (claude → adjustable with levels)', () => {
    writeRegistry([provider({
      api: { npm: '@ai-sdk/anthropic' },
      modelsCache: {
        fetchedAt: '2026-07-23T00:00:00Z',
        models: [
          { id: 'claude-sonnet-4-6', name: 'Sonnet', upstreamModelId: 'claude-sonnet-4-6', modelFormat: 'anthropic' },
          { id: 'plain-model', name: 'Plain', upstreamModelId: 'plain-model', modelFormat: 'openai', npm: '@ai-sdk/groq' },
        ],
      },
    })]);
    const models = listRelayModels();
    const claude = models.find(m => m.modelId === 'claude-sonnet-4-6')!;
    expect(claude.capabilities.reasoning).toBe('adjustable');
    expect(claude.capabilities.reasoningLevels).toContain('high');
    expect(claude.capabilities.defaultReasoningLevel).toBe('high');
    // The documented round-trip must compile: a level read off the descriptor
    // is assignable to CreateRelayModelOptions.reasoning with no cast.
    const roundTrip: RelayReasoningLevel[] = claude.capabilities.reasoningLevels ?? [];
    const chosen: RelayReasoningLevel | undefined = roundTrip[0];
    expect(chosen).toBeDefined();
    const plain = models.find(m => m.modelId === 'plain-model')!;
    expect(plain.capabilities.reasoning).toBe('none');
    expect(plain.capabilities.tools).toBe('unknown');
    expect(plain.capabilities.vision).toBe('unknown');
  });

  it('uses provider-reported metadata for OpenRouter reasoning classification', () => {
    writeRegistry([provider({
      api: { npm: '@openrouter/ai-sdk-provider', url: 'https://openrouter.ai/api/v1' },
      modelsCache: {
        fetchedAt: '2026-07-23T00:00:00Z',
        models: [{
          id: 'vendor/some-reasoner:free', name: 'Reasoner', upstreamModelId: 'vendor/some-reasoner:free',
          modelFormat: 'openai', reasoning: true, supportedParameters: ['reasoning', 'tools'],
        }],
      },
    })]);
    const [m] = listRelayModels();
    expect(m!.capabilities.reasoning).toBe('adjustable');
    expect(m!.modelId).toBe('vendor/some-reasoner:free');
  });

  it('exposes models.dev-declared effort levels for openai-compatible routes (cross-bucket)', () => {
    const effortRow = (values: string[]) => ({
      id: 'meta/muse-spark-1.3-contributor',
      reasoning: true,
      reasoning_options: [{ type: 'effort', values }],
    });
    // Written into the isolated home so loadModelsDevCache() reads it, not the bundled snapshot.
    writeFileSync(join(home, 'models-dev-cache.json'), JSON.stringify({
      _relay_meta: { fetched_at: new Date().toISOString() },
      'nano-gpt': { id: 'nano-gpt', models: { 'meta/muse-spark-1.3-contributor': effortRow(['minimal', 'low', 'medium', 'high', 'xhigh']) } },
      kilo: { id: 'kilo', models: { 'meta/muse-spark-1.3-contributor': effortRow(['minimal', 'low', 'medium', 'high', 'xhigh', 'max']) } },
    }));
    writeRegistry([provider({
      id: 'commandcode',
      templateId: 'commandcode',
      name: 'Command Code',
      authRef: 'keychain:commandcode',
      api: { npm: '@ai-sdk/openai-compatible', url: 'https://api.commandcode.ai/provider/v1' },
      modelsCache: {
        fetchedAt: '2026-09-24T00:00:00Z',
        models: [{
          id: 'meta/muse-spark-1.3-contributor',
          name: 'Muse Spark 1.3',
          upstreamModelId: 'meta/muse-spark-1.3-contributor',
          modelFormat: 'openai',
          npm: '@ai-sdk/openai-compatible',
        }],
      },
    })]);

    const [m] = listRelayModels();
    expect(m!.capabilities.reasoning).toBe('adjustable');
    expect(m!.capabilities.reasoningLevels).toEqual(['minimal', 'low', 'medium', 'high', 'xhigh']);
    expect(m!.capabilities.defaultReasoningLevel).toBe('medium');
  });

  it('reports fixed reasoning from a models.dev reasoning flag with no controllable levels (Core matches Codex)', () => {
    // Locks in the intended convergence: Core inherits models.dev's reasoning
    // fallback (like the Codex materializer), so a model that reasons but exposes
    // no settable effort reads as 'fixed', not 'none'. Non-openai-compatible npm
    // on purpose — the effort feature is scoped to openai-compatible, this is the flag.
    writeFileSync(join(home, 'models-dev-cache.json'), JSON.stringify({
      _relay_meta: { fetched_at: new Date().toISOString() },
      deepinfra: { id: 'deepinfra', models: { 'vendor/reasoner-27b': { id: 'vendor/reasoner-27b', reasoning: true } } },
      filler: { id: 'filler', models: { x: { id: 'x' } } },
    }));
    writeRegistry([provider({
      id: 'deepinfra',
      templateId: 'deepinfra',
      name: 'DeepInfra',
      authRef: 'keychain:deepinfra',
      api: { npm: '@ai-sdk/deepinfra', url: 'https://api.deepinfra.com/v1/openai' },
      modelsCache: {
        fetchedAt: '2026-09-24T00:00:00Z',
        models: [{
          id: 'vendor/reasoner-27b',
          name: 'Reasoner 27B',
          upstreamModelId: 'vendor/reasoner-27b',
          modelFormat: 'openai',
          npm: '@ai-sdk/deepinfra',
        }],
      },
    })]);
    const [m] = listRelayModels();
    expect(m!.capabilities.reasoning).toBe('fixed');
    expect(m!.capabilities.reasoningLevels).toBeUndefined();
  });

  it('exposes no credential material', () => {
    writeRegistry([provider({})]);
    const models = listRelayModels();
    const json = JSON.stringify(models);
    expect(json).not.toMatch(/api[_-]?key|access[_-]?token|refresh[_-]?token|authRef|authorization/i);
    expect(json).not.toContain(CANARY);
  });

  it('exposes a compact template label while preserving the provider name', () => {
    writeRegistry([provider({
      id: 'custom-google',
      templateId: 'antigravity',
      name: 'Antigravity (Google Cloud Code Assist)',
      authRef: 'keychain:custom-google',
    })]);
    const [model] = listRelayModels();
    expect(model!.providerName).toBe('Antigravity (Google Cloud Code Assist)');
    expect(model!.providerShortName).toBe('Antigravity');
  });

  it('uses a renamed provider name instead of the template label, keeping accounts distinct', () => {
    writeRegistry([
      provider({ id: 'antigravity', templateId: 'antigravity', name: 'agy-elt', nameCustomized: true, authRef: 'keychain:antigravity' }),
      provider({ id: 'antigravity-2', templateId: 'antigravity', name: 'agy-jai3', nameCustomized: true, authRef: 'keychain:antigravity-2' }),
    ]);
    const shortNames = listRelayModels().map(m => `${m.providerId}=${m.providerShortName}`).sort();
    expect(shortNames).toEqual(['antigravity-2=agy-jai3', 'antigravity=agy-elt']);
  });

  it('falls back to the provider name when no compact template label exists', () => {
    writeRegistry([provider({})]);
    const [model] = listRelayModels();
    expect(model!.providerShortName).toBe('Provider One');
  });

  it('rejects a newer registry schema and never rewrites the file', () => {
    writeRegistry([provider({})], 99);
    const before = readFileSync(join(home, 'providers.json'), 'utf8');
    let caught: unknown;
    try {
      listRelayModels();
    } catch (err) {
      caught = err;
    }
    expect(isRelayCoreError(caught)).toBe(true);
    expect((caught as { code: string }).code).toBe('UNSUPPORTED_REGISTRY_VERSION');
    expect(readFileSync(join(home, 'providers.json'), 'utf8')).toBe(before);
    expect(readdirSync(home).sort()).toEqual(['providers.json']);
  });

  it('applies in-memory migrations but does not persist them', () => {
    // { id: 'openai', authType: 'oauth' } triggers migrateOAuthOpenAiProvider.
    writeRegistry([provider({ id: 'openai', name: 'OpenAI', authType: 'oauth', api: { npm: '@ai-sdk/openai' } })]);
    const before = readFileSync(join(home, 'providers.json'), 'utf8');
    const models = listRelayModels();
    expect(models[0]!.providerId).toBe('openai-oauth');
    expect(models[0]!.routeId).toBe('openai-oauth::shared-model');
    expect(models[0]!.authType).toBe('oauth');
    // File on disk untouched — no migration persistence, no .bak.
    expect(readFileSync(join(home, 'providers.json'), 'utf8')).toBe(before);
    expect(readdirSync(home).sort()).toEqual(['providers.json']);
  });
});
