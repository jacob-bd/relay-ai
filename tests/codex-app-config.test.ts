import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import {
  applyAppConfigPatch,
  captureRestoreState,
  isAppManagedConfig,
  restoreConfigFromState,
  previewAppConfigToml,
  validateAppConfigText,
} from '../src/codex/app-config.js';
import { restoreCodexAppOverlay } from '../src/codex/app-session.js';
import { getBackupsDir } from '../src/codex/session.js';
import { CODEX_APP_PROVIDER_ID, CODEX_APP_THREAD_UNLOAD_DELAY_SECS } from '../src/codex/app-profile.js';
import type { CodexAppConfigSpec } from '../src/codex/app-profile.js';

describe('app-config', () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-codex-app-'));
    vi.stubEnv('HOME', home);
    vi.stubEnv('USERPROFILE', home);
    vi.stubEnv('CODEX_HOME', join(home, '.codex'));
    vi.stubEnv('RELAY_AI_HOME', join(home, '.relay-ai'));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  const proxySpec = (catalogPath: string): CodexAppConfigSpec => ({
    route: {
      tier: 'proxy',
      npm: '@ai-sdk/anthropic',
      apiKey: 'sk-test',
      upstreamModelId: 'claude-sonnet-4-6',
      modelId: 'claude-sonnet-4-6',
      providerId: 'anthropic',
    },
    proxyPort: 54321,
    catalogPath,
  });

  it('patches config and marks app-managed', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, 'sandbox = "workspace-write"\nmodel_reasoning_effort = "high"\n', 'utf8');
    const catalog = join(home, '.relay-ai', 'codex', 'app-models-anthropic.json');
    applyAppConfigPatch(proxySpec(catalog), configPath);
    const text = readFileSync(configPath, 'utf8');
    expect(isAppManagedConfig(text)).toBe(true);
    expect(text).toContain('sandbox = "workspace-write"');
    expect(text).toContain('model_provider = "openai"');
    expect(text).toContain('openai_base_url = "http://127.0.0.1:54321/v1"');
    expect(text).toContain('127.0.0.1:54321');
    expect(text).toContain('model = "claude-sonnet-4-6"');
    expect(text).not.toContain(`[model_providers.${CODEX_APP_PROVIDER_ID}]`);
    expect(text).toContain('model_reasoning_effort = "high"');
  });

  // The catalog id can differ from the id sent upstream. Classifying the route
  // by the alias loses the upstream model's real levels, and this merge then
  // rewrites the user's saved effort to the wrong model's default.
  it('keeps a saved xhigh effort for an alias route whose upstream supports it', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, 'model_reasoning_effort = "xhigh"\n', 'utf8');
    const spec = proxySpec(join(home, '.relay-ai', 'codex', 'app-models-openai.json'));
    spec.route.npm = '@ai-sdk/openai';
    spec.route.providerId = 'openai';
    spec.route.modelId = 'gpt-5.5-fast';
    spec.route.upstreamModelId = 'gpt-5.5';

    applyAppConfigPatch(spec, configPath);
    expect(readFileSync(configPath, 'utf8')).toContain('model_reasoning_effort = "xhigh"');
  });

  it('still corrects a saved effort the upstream model does not support', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, 'model_reasoning_effort = "none"\n', 'utf8');
    const spec = proxySpec(join(home, '.relay-ai', 'codex', 'app-models-openai.json'));
    spec.route.npm = '@ai-sdk/openai';
    spec.route.providerId = 'openai';
    spec.route.modelId = 'pro-alias';
    spec.route.upstreamModelId = 'gpt-5.5-pro';   // documented: medium/high/xhigh, default high

    applyAppConfigPatch(spec, configPath);
    expect(readFileSync(configPath, 'utf8')).toContain('model_reasoning_effort = "high"');
  });

  it('leaves context and auto-compaction to the per-model catalog', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, 'model_context_window = 500000\nmodel_auto_compact_token_limit = 450000\n', 'utf8');
    const spec = proxySpec(join(home, '.relay-ai', 'codex', 'app-models-anthropic.json'));
    spec.route.contextWindow = 200_000;

    applyAppConfigPatch(spec, configPath);

    const text = readFileSync(configPath, 'utf8');
    // A pin here would follow the launch model only; switching models in the app
    // used to leave a smaller window in place.
    expect(text).toContain('model_context_window = 500000');
    expect(text).toContain('model_auto_compact_token_limit = 450000');
  });

  it('does not pin a context window when the user had none', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    const spec = proxySpec(join(home, '.relay-ai', 'codex', 'app-models-anthropic.json'));
    spec.route.contextWindow = 200_000;

    applyAppConfigPatch(spec, configPath);

    const text = readFileSync(configPath, 'utf8');
    expect(text).not.toContain('model_context_window');
    expect(text).not.toContain('model_auto_compact_token_limit');
  });

  it('raises thread_unload_delay_secs so idle threads are not unloaded under the app', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    applyAppConfigPatch(proxySpec('/tmp/catalog.json'), configPath);
    expect(readFileSync(configPath, 'utf8')).toContain(`thread_unload_delay_secs = ${CODEX_APP_THREAD_UNLOAD_DELAY_SECS}`);
  });

  it.each([
    [600, undefined, 172800],
    [604800, undefined, 604800],
    [604800, 1800, 1800],
    [600, 3, 3],
    [604800, 172800, 172800],
  ])('previews and applies the same delay with TOML %i and Relay %s', (original, threadUnloadDelaySecs, expected) => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'));
    const before = `thread_unload_delay_secs = ${original}\n`;
    writeFileSync(configPath, before);
    const spec = { ...proxySpec('/tmp/catalog.json'), threadUnloadDelaySecs };
    expect(previewAppConfigToml(spec)).toContain(`thread_unload_delay_secs = ${expected}\n`);
    expect(readFileSync(configPath, 'utf8')).toBe(before);
    const state = captureRestoreState(before);
    applyAppConfigPatch(spec, configPath);
    expect(readFileSync(configPath, 'utf8')).toContain(`thread_unload_delay_secs = ${expected}\n`);
    restoreConfigFromState(state, configPath);
    expect(readFileSync(configPath, 'utf8')).toContain(`thread_unload_delay_secs = ${original}\n`);
  });

  it('rejects a missing or changed explicit delay at the final pre-launch check', () => {
    const spec = { ...proxySpec('/tmp/catalog.json'), threadUnloadDelaySecs: 1800 };
    const preview = previewAppConfigToml(spec);
    for (const value of ['', 'thread_unload_delay_secs = 172800']) {
      const changed = preview.replace('thread_unload_delay_secs = 1800', value);
      expect(() => validateAppConfigText(changed, spec)).toThrow(/thread_unload_delay_secs/);
    }
  });

  it('rejects invalid explicit delays before writing the overlay', () => {
    const configPath = join(home, '.codex', 'config.toml');
    for (const threadUnloadDelaySecs of [0, -1, 1.5, Infinity, NaN, Number.MAX_SAFE_INTEGER + 1]) {
      const spec = { ...proxySpec('/tmp/catalog.json'), threadUnloadDelaySecs };
      expect(() => applyAppConfigPatch(spec, configPath)).toThrow(/positive.*seconds/i);
    }
    expect(existsSync(configPath)).toBe(false);
  });

  it('keeps a longer user-set thread_unload_delay_secs', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    const longer = CODEX_APP_THREAD_UNLOAD_DELAY_SECS * 2;
    writeFileSync(configPath, `thread_unload_delay_secs = ${longer}\n`, 'utf8');
    applyAppConfigPatch(proxySpec('/tmp/catalog.json'), configPath);
    expect(readFileSync(configPath, 'utf8')).toContain(`thread_unload_delay_secs = ${longer}`);
  });

  it('restore puts back the original thread_unload_delay_secs, or removes it', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });

    const withValue = 'model = "gpt-5"\nthread_unload_delay_secs = 600\n';
    writeFileSync(configPath, withValue, 'utf8');
    const state = captureRestoreState(withValue);
    applyAppConfigPatch(proxySpec('/tmp/catalog.json'), configPath);
    restoreConfigFromState(state, configPath);
    expect(readFileSync(configPath, 'utf8')).toContain('thread_unload_delay_secs = 600');

    const without = 'model = "gpt-5"\n';
    writeFileSync(configPath, without, 'utf8');
    const state2 = captureRestoreState(without);
    applyAppConfigPatch(proxySpec('/tmp/catalog.json'), configPath);
    restoreConfigFromState(state2, configPath);
    expect(readFileSync(configPath, 'utf8')).not.toContain('thread_unload_delay_secs');
  });

  it('restore leaves context settings alone, but reverts a legacy session that changed them', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    const userConfig = 'model = "gpt-5"\nmodel_context_window = 500000\n';
    writeFileSync(configPath, userConfig, 'utf8');

    const current = captureRestoreState(userConfig);
    restoreConfigFromState(current, configPath);
    expect(readFileSync(configPath, 'utf8')).toContain('model_context_window = 500000');

    const legacy = { ...current };
    delete (legacy as { managedModelContext?: boolean }).managedModelContext;
    legacy.hadModelContextWindow = false;
    legacy.modelContextWindow = undefined;
    writeFileSync(configPath, 'model = "gpt-5"\nmodel_context_window = 200000\n', 'utf8');
    restoreConfigFromState(legacy, configPath);
    expect(readFileSync(configPath, 'utf8')).not.toContain('model_context_window');
  });

  it('restore state round-trips model_reasoning_effort', () => {
    const configPath = join(home, '.codex', 'config.toml');
    const before = 'model = "gpt-5"\nmodel_provider = "openai"\nmodel_reasoning_effort = "high"\n';
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, before, 'utf8');
    const state = captureRestoreState(before);
    expect(state.hadModelReasoningEffort).toBe(true);
    applyAppConfigPatch(proxySpec('/tmp/catalog.json'), configPath);
    restoreConfigFromState(state, configPath);
    const after = readFileSync(configPath, 'utf8');
    expect(after).toContain('model_reasoning_effort = "high"');
  });

  it('restore state round-trips original keys', () => {
    const configPath = join(home, '.codex', 'config.toml');
    const before = 'model = "gpt-5"\nmodel_provider = "openai"\n';
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, before, 'utf8');
    const state = captureRestoreState(before);
    applyAppConfigPatch(proxySpec('/tmp/catalog.json'), configPath);
    restoreConfigFromState(state, configPath);
    const after = readFileSync(configPath, 'utf8');
    expect(after).toContain('model = "gpt-5"');
    expect(after).toContain('model_provider = "openai"');
    expect(isAppManagedConfig(after)).toBe(false);
  });

  it('restore state round-trips openai_base_url', () => {
    const configPath = join(home, '.codex', 'config.toml');
    const before = 'model = "gpt-5"\nmodel_provider = "openai"\nopenai_base_url = "https://example.test/v1"\n';
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, before, 'utf8');
    const state = captureRestoreState(before);
    applyAppConfigPatch(proxySpec('/tmp/catalog.json'), configPath);
    restoreConfigFromState(state, configPath);
    const after = readFileSync(configPath, 'utf8');
    expect(after).toContain('openai_base_url = "https://example.test/v1"');
  });

  it('preserves openai_base_url when restoring a legacy snapshot', () => {
    const configPath = join(home, '.codex', 'config.toml');
    const managed = [
      'model = "relay-ai-launch-codex-app/claude-sonnet-4-6"',
      'model_provider = "relay-ai-launch-codex-app"',
      'model_catalog_json = "/tmp/app-models-anthropic.json"',
      'openai_base_url = "https://example.test/v1"',
      '',
      '[model_providers.relay-ai-launch-codex-app]',
      'name = "relay-ai"',
      'base_url = "http://127.0.0.1:54321/v1"',
      'wire_api = "responses"',
      '',
    ].join('\n');
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, managed, 'utf8');
    restoreConfigFromState({
      hadProfile: false,
      hadModel: true,
      model: 'gpt-5',
      hadModelProvider: true,
      modelProvider: 'openai',
      hadModelCatalogJson: false,
      hadModelReasoningEffort: false,
    }, configPath);
    const after = readFileSync(configPath, 'utf8');
    expect(after).toContain('openai_base_url = "https://example.test/v1"');
  });

  it('writes favorites slug as model field', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    const spec: CodexAppConfigSpec = {
      route: {
        tier: 'proxy',
        npm: '@ai-sdk/openai-compatible',
        apiKey: 'sk-test',
        upstreamModelId: 'big-pickle',
        modelId: 'zen__big-pickle',
        providerId: 'zen',
      },
      proxyPort: 54321,
      catalogPath: '/tmp/favorites-catalog.json',
    };
    applyAppConfigPatch(spec, configPath);
    const text = readFileSync(configPath, 'utf8');
    expect(text).toContain('model = "zen__big-pickle"');
  });

  it('preview validates without writing', () => {
    const toml = previewAppConfigToml(proxySpec('/tmp/c.json'));
    expect(toml).toContain('model_provider = "openai"');
    expect(toml).toContain('openai_base_url = "http://127.0.0.1:54321/v1"');
    expect(existsSync(join(home, '.codex', 'config.toml'))).toBe(false);
  });

  it('accepts the capability-protected mixed proxy base URL', () => {
    const configPath = join(home, '.codex', 'config.toml');
    const spec = proxySpec('/tmp/app-models-mixed.json');
    spec.proxyBaseUrl = 'http://127.0.0.1:54321/_relay-codex/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v1';
    applyAppConfigPatch(spec, configPath);
    expect(readFileSync(configPath, 'utf8')).toContain(spec.proxyBaseUrl);
    expect(isAppManagedConfig(readFileSync(configPath, 'utf8'))).toBe(true);
  });

  it('enables multi-agent v2 for mixed desktop launches and restores it', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    const before = 'model = "gpt-5.6-sol"\nmodel_provider = "openai"\n';
    writeFileSync(configPath, before, 'utf8');
    const state = captureRestoreState(before);
    const spec = proxySpec('/tmp/app-models-mixed.json');
    spec.multiAgentV2Enabled = true;
    applyAppConfigPatch(spec, configPath);
    const patched = readFileSync(configPath, 'utf8');
    expect(patched).toContain('[features.multi_agent_v2]');
    expect(patched).toContain('enabled = true');
    restoreConfigFromState(state, configPath);
    expect(readFileSync(configPath, 'utf8')).not.toContain('multi_agent_v2');
  });

  it('does not inject temporary agent registrations into the desktop config', () => {
    const configPath = join(home, '.codex', 'config.toml');
    mkdirSync(join(home, '.codex'), { recursive: true });
    applyAppConfigPatch(proxySpec('/tmp/app-models-mixed.json'), configPath);
    expect(readFileSync(configPath, 'utf8')).not.toContain('[agents.');
  });

  it('restores the newest config backup when an app overlay is orphaned', () => {
    const configPath = join(home, '.codex', 'config.toml');
    const backupDir = getBackupsDir();
    mkdirSync(join(home, '.codex'), { recursive: true });
    mkdirSync(backupDir, { recursive: true });

    const original = 'model = "gpt-5.6-sol"\nmodel_provider = "openai"\n';
    writeFileSync(join(backupDir, 'config.toml.older.bak'), 'model = "gpt-5.5"\n', 'utf8');
    writeFileSync(join(backupDir, 'config.toml.newer.bak'), original, 'utf8');
    writeFileSync(configPath, [
      'model = "go__glm-5.2"',
      'model_provider = "openai"',
      'openai_base_url = "http://127.0.0.1:54321/_relay-codex/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/v1"',
      'model_catalog_json = "/tmp/app-models-mixed.json"',
      '',
    ].join('\n'), 'utf8');

    const result = restoreCodexAppOverlay();

    expect(result.restored).toBe(true);
    expect(readFileSync(configPath, 'utf8')).toBe(original);
  });
});
