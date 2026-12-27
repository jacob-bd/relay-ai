import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  getAppRestoreStatePath,
  backupConfigToml,
  fileSha256,
  getCodexConfigPath,
  recoverInterruptedCodexAppSession,
  restoreCodexAppOverlay,
  saveAppRestoreStateBeforePatch,
  writeAppSessionLock,
} from '../src/codex/app-session.js';
import { applyAppConfigPatch } from '../src/codex/app-config.js';
import type { CodexAppConfigSpec } from '../src/codex/app-profile.js';

describe('codex app session', () => {
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-codex-app-session-'));
    vi.stubEnv('HOME', home);
    vi.stubEnv('USERPROFILE', home);
    vi.stubEnv('CODEX_HOME', join(home, '.codex'));
    vi.stubEnv('RELAY_AI_HOME', join(home, '.relay-ai'));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  function proxySpec(catalogPath: string): CodexAppConfigSpec {
    return {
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
    };
  }

  it.each(['', 'thread_unload_delay_secs = 604800\n'])('restores %j after a crash, relaunch and concurrent edit', original => {
    const configPath = getCodexConfigPath();
    mkdirSync(join(home, '.codex'));
    writeFileSync(configPath, original);
    const catalogPath = join(home, '.relay-ai', 'codex', 'app-models-test.json');
    function launch(threadUnloadDelaySecs: number) {
      saveAppRestoreStateBeforePatch();
      const backupPath = backupConfigToml()!;
      applyAppConfigPatch({ ...proxySpec(catalogPath), threadUnloadDelaySecs });
      expect(readFileSync(configPath, 'utf8')).toContain(`thread_unload_delay_secs = ${threadUnloadDelaySecs}\n`);
      writeAppSessionLock({
        pid: process.pid, startedAt: new Date().toISOString(), configPath, catalogPaths: [catalogPath],
        restoreStatePath: getAppRestoreStatePath(), backupPath,
        patchedConfigSha256: fileSha256(configPath), originalConfigSha256: fileSha256(backupPath),
      });
    }
    launch(1800);
    expect(recoverInterruptedCodexAppSession().recovered).toBe(true);
    expect(readFileSync(configPath, 'utf8')).toBe(original);
    launch(60);
    writeFileSync(configPath, readFileSync(configPath, 'utf8') + 'sandbox_mode = "read-only"\n');
    expect(restoreCodexAppOverlay().restored).toBe(true);
    const restored = readFileSync(configPath, 'utf8');
    expect(restored).toContain('sandbox_mode = "read-only"');
    if (original) expect(restored).toContain(original);
    else expect(restored).not.toContain('thread_unload_delay_secs');
  });

  it('a second launch over an unrestored session keeps the original config as the restore target', () => {
    const configPath = getCodexConfigPath();
    mkdirSync(join(home, '.codex'), { recursive: true });
    const original = 'model = "gpt-5"\nmodel_provider = "openai"\n';
    writeFileSync(configPath, original, 'utf8');
    const catalogPath = join(home, '.relay-ai', 'codex', 'app-models-anthropic.json');

    // First launch, then the user quits without restoring.
    saveAppRestoreStateBeforePatch();
    applyAppConfigPatch(proxySpec(catalogPath), configPath);
    // Second launch: Relay's leftover config must not become the "original".
    saveAppRestoreStateBeforePatch();
    applyAppConfigPatch(proxySpec(catalogPath), configPath);
    writeAppSessionLock({
      pid: process.pid,
      startedAt: new Date().toISOString(),
      configPath,
      catalogPaths: [catalogPath],
      restoreStatePath: getAppRestoreStatePath(),
      proxyPort: 54321,
    });

    expect(restoreCodexAppOverlay().restored).toBe(true);
    const restored = readFileSync(configPath, 'utf8');
    expect(restored).toContain('model = "gpt-5"');
    expect(restored).toContain('model_provider = "openai"');
    expect(restored).not.toContain('relay');
  });

  it('allows the owning relay-ai process to restore its own app session', () => {
    const configPath = getCodexConfigPath();
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, 'model = "gpt-5"\nmodel_provider = "openai"\n', 'utf8');

    saveAppRestoreStateBeforePatch();
    const catalogPath = join(home, '.relay-ai', 'codex', 'app-models-anthropic.json');
    applyAppConfigPatch(proxySpec(catalogPath), configPath);
    writeAppSessionLock({
      pid: process.pid,
      startedAt: new Date().toISOString(),
      configPath,
      catalogPaths: [catalogPath],
      restoreStatePath: getAppRestoreStatePath(),
      proxyPort: 54321,
    });

    const result = restoreCodexAppOverlay();

    expect(result.restored).toBe(true);
    expect(result.liveSession).toBeUndefined();
    expect(readFileSync(configPath, 'utf8')).toContain('model = "gpt-5"');
    expect(readFileSync(configPath, 'utf8')).toContain('model_provider = "openai"');
    expect(existsSync(getAppRestoreStatePath())).toBe(false);
  });

  it('restores the original config byte-for-byte when the Relay patch did not change concurrently', () => {
    const configPath = getCodexConfigPath();
    mkdirSync(join(home, '.codex'), { recursive: true });
    const original = '# preserve formatting exactly\nmodel="gpt-5"\nmodel_provider = "openai"\n';
    writeFileSync(configPath, original, 'utf8');

    saveAppRestoreStateBeforePatch();
    const backupPath = backupConfigToml()!;
    const catalogPath = join(home, '.relay-ai', 'codex', 'app-models-anthropic.json');
    applyAppConfigPatch(proxySpec(catalogPath), configPath);
    writeAppSessionLock({
      pid: process.pid,
      startedAt: new Date().toISOString(),
      configPath,
      catalogPaths: [catalogPath],
      restoreStatePath: getAppRestoreStatePath(),
      backupPath,
      proxyPort: 54321,
      patchedConfigSha256: fileSha256(configPath),
      originalConfigSha256: fileSha256(backupPath),
    });

    expect(restoreCodexAppOverlay().restored).toBe(true);
    expect(readFileSync(configPath, 'utf8')).toBe(original);
  });

  it('preserves unrelated concurrent config edits instead of overwriting them with the backup', () => {
    const configPath = getCodexConfigPath();
    mkdirSync(join(home, '.codex'), { recursive: true });
    writeFileSync(configPath, 'model = "gpt-5"\nmodel_provider = "openai"\n', 'utf8');

    saveAppRestoreStateBeforePatch();
    const backupPath = backupConfigToml()!;
    const catalogPath = join(home, '.relay-ai', 'codex', 'app-models-anthropic.json');
    applyAppConfigPatch(proxySpec(catalogPath), configPath);
    const patchedHash = fileSha256(configPath);
    writeFileSync(configPath, `${readFileSync(configPath, 'utf8')}sandbox = "workspace-write"\n`, 'utf8');
    writeAppSessionLock({
      pid: process.pid,
      startedAt: new Date().toISOString(),
      configPath,
      catalogPaths: [catalogPath],
      restoreStatePath: getAppRestoreStatePath(),
      backupPath,
      proxyPort: 54321,
      patchedConfigSha256: patchedHash,
      originalConfigSha256: fileSha256(backupPath),
    });

    expect(restoreCodexAppOverlay().restored).toBe(true);
    const restored = readFileSync(configPath, 'utf8');
    expect(restored).toContain('model = "gpt-5"');
    expect(restored).toContain('sandbox = "workspace-write"');
  });
});
