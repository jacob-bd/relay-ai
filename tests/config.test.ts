import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  clearSavedServerPassword,
  getAppPathOverride,
  getSavedServerPassword,
  getServerAutostart,
  getServerFreeModelsOnly,
  getServerListenMode,
  loadPreferences,
  recordLaunchFolder,
  resolveServerAutostart,
  savePreferences,
  setAppPathOverride,
  setSavedServerPassword,
  setServerAutostart,
  setServerFreeModelsOnly,
  setServerListenMode,
} from '../src/config.js';
import { getAppHome, getConfigPath, getLegacyAppHome, getLegacyConfPath } from '../src/paths.js';

let tempHome: string;
let previousHome: string | undefined;

const keyring = vi.hoisted(() => ({ available: true, password: null as string | null }));
vi.mock('@napi-rs/keyring', () => ({
  Entry: class {
    getPassword() { return keyring.password; }
    setPassword(value: string) {
      if (!keyring.available) throw new Error('keyring unavailable');
      keyring.password = value;
    }
    deletePassword() { keyring.password = null; }
  },
}));

beforeEach(() => {
  keyring.available = true;
  keyring.password = null;
  tempHome = mkdtempSync(join(tmpdir(), 'relay-ai-test-'));
  previousHome = process.env['HOME'];
  process.env['HOME'] = tempHome;
  process.env['RELAY_AI_HOME'] = join(tempHome, 'app-home');
});

afterEach(() => {
  rmSync(tempHome, { recursive: true, force: true });
  if (previousHome === undefined) delete process.env['HOME'];
  else process.env['HOME'] = previousHome;
  delete process.env['RELAY_AI_HOME'];
});

describe('app paths', () => {
  it('uses RELAY_AI_HOME when set', () => {
    process.env['RELAY_AI_HOME'] = join(tempHome, 'custom-home');

    expect(getAppHome()).toBe(join(tempHome, 'custom-home'));
  });

  it('still accepts legacy OPENCODE_STARTER_HOME override', () => {
    delete process.env['RELAY_AI_HOME'];
    process.env['OPENCODE_STARTER_HOME'] = join(tempHome, 'legacy-override');

    expect(getAppHome()).toBe(join(tempHome, 'legacy-override'));
  });

  it('defaults to a .relay-ai folder under the user home', () => {
    expect(getAppHome({ HOME: tempHome })).toBe(join(tempHome, '.relay-ai'));
  });

  it('stores config.json inside the app home', () => {
    process.env['RELAY_AI_HOME'] = join(tempHome, 'app');

    expect(getConfigPath()).toBe(join(tempHome, 'app', 'config.json'));
  });
});

describe('dotfolder config', () => {
  it('ignores a corrupt saved free pool without losing other preferences', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    mkdirSync(dirname(getConfigPath()), { recursive: true });
    writeFileSync(getConfigPath(), JSON.stringify({ lastModel: 'keep-me', freePool: { members: 'broken' } }));

    expect(loadPreferences()).toMatchObject({
      lastModel: 'keep-me',
      freePool: { members: [], effort: 'auto', receipts: [] },
    });
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('Ignoring invalid saved free pool configuration'));
  });

  it('writes preferences to config.json in the app home', () => {
    savePreferences({ lastBackend: 'zen', lastModel: 'claude-sonnet-4-6' });

    expect(loadPreferences()).toMatchObject({
      lastBackend: 'zen',
      lastModel: 'claude-sonnet-4-6',
    });
    expect(JSON.parse(readFileSync(getConfigPath(), 'utf8'))).toMatchObject({
      lastBackend: 'zen',
      lastModel: 'claude-sonnet-4-6',
    });
  });

  it('remembers the last Claude transparent-mode answer', () => {
    savePreferences({ lastClaudeTransparentMode: true });
    expect(loadPreferences().lastClaudeTransparentMode).toBe(true);
    expect(JSON.parse(readFileSync(getConfigPath(), 'utf8')).lastClaudeTransparentMode).toBe(true);
  });

  it('merges the retired Antigravity favorites list into general favorites once', () => {
    mkdirSync(dirname(getConfigPath()), { recursive: true });
    writeFileSync(getConfigPath(), JSON.stringify({
      favoriteModels: [{ providerId: 'global', modelId: 'claude' }, { providerId: 'xai-oauth', modelId: 'grok-4.3' }],
      antigravityCliFavoriteModels: [
        { providerId: 'xai-oauth', modelId: 'grok-4.3' },
        { providerId: 'go', modelId: 'minimax-m3' },
      ],
      antigravityCliFavoritesHintShown: true,
    }));

    expect(loadPreferences().favoriteModels).toEqual([
      { providerId: 'global', modelId: 'claude' },
      { providerId: 'xai-oauth', modelId: 'grok-4.3' },
      { providerId: 'go', modelId: 'minimax-m3' },
    ]);
    const saved = JSON.parse(readFileSync(getConfigPath(), 'utf8'));
    expect(saved).not.toHaveProperty('antigravityCliFavoriteModels');
    expect(saved).not.toHaveProperty('antigravityCliFavoritesHintShown');
    expect(saved.favoriteModels).toHaveLength(3);
  });

  it('stops merging retired Antigravity favorites at the favorites cap', () => {
    mkdirSync(dirname(getConfigPath()), { recursive: true });
    const general = Array.from({ length: 49 }, (_, i) => ({ providerId: 'p', modelId: `m-${i}` }));
    writeFileSync(getConfigPath(), JSON.stringify({
      favoriteModels: general,
      antigravityCliFavoriteModels: [{ providerId: 'a', modelId: 'x' }, { providerId: 'a', modelId: 'y' }],
    }));
    const favorites = loadPreferences().favoriteModels!;
    expect(favorites).toHaveLength(50);
    expect(favorites.at(-1)).toEqual({ providerId: 'a', modelId: 'x' });
  });

  it('starts Codex Sub-agents empty and persists it independently from General Favorites', () => {
    expect(loadPreferences().codexSubagentModels).toBeUndefined();

    const general = [{ providerId: 'global', modelId: 'claude' }];
    const subagents = [
      { providerId: 'kilo', modelId: 'kilo-auto/free' },
      { providerId: 'google', modelId: 'gemini-3.5-flash' },
    ];
    savePreferences({ favoriteModels: general, codexSubagentModels: subagents });

    expect(loadPreferences().codexSubagentModels).toEqual([subagents[0]]);
    expect(loadPreferences().favoriteModels).toEqual(general);
    expect(JSON.parse(readFileSync(getConfigPath(), 'utf8'))).toMatchObject({
      favoriteModels: general,
      codexSubagentModels: [subagents[0]],
    });
  });

  it('migrates a legacy multi-model Codex Sub-agent catalog by keeping its first entry', () => {
    const configPath = getConfigPath();
    mkdirSync(dirname(configPath), { recursive: true });
    writeFileSync(configPath, JSON.stringify({
      codexSubagentModels: [
        { providerId: 'deepseek', modelId: 'deepseek-v4-flash' },
        { providerId: 'go', modelId: 'minimax-m3' },
        { providerId: 'google', modelId: 'gemini-3.5-flash' },
      ],
    }), 'utf8');

    expect(loadPreferences().codexSubagentModels).toEqual([
      { providerId: 'deepseek', modelId: 'deepseek-v4-flash' },
    ]);
  });

  it('saves and clears app path overrides', () => {
    setAppPathOverride('codex', '/tmp/custom-codex');

    expect(getAppPathOverride('codex')).toBe('/tmp/custom-codex');
    expect(loadPreferences().appPathOverrides).toEqual({ codex: '/tmp/custom-codex' });

    setAppPathOverride('codex', null);

    expect(getAppPathOverride('codex')).toBeUndefined();
    expect(loadPreferences().appPathOverrides).toBeUndefined();
  });

  it('records recent launch folders with most recent first', () => {
    recordLaunchFolder('/Users/jbendavi/project-a');
    recordLaunchFolder('/Users/jbendavi/project-b');
    recordLaunchFolder('/Users/jbendavi/project-a');

    expect(loadPreferences().recentLaunchFolders).toEqual([
      '/Users/jbendavi/project-a',
      '/Users/jbendavi/project-b',
    ]);
  });

  it('migrates legacy lastProvider opencode to zen on read', () => {
    const configPath = getConfigPath();
    mkdirSync(dirname(configPath), { recursive: true });
    writeFileSync(configPath, JSON.stringify({ lastProvider: 'opencode' }), 'utf8');

    expect(loadPreferences().lastProvider).toBe('zen');
  });

  it('returns null when no server password is saved', async () => {
    expect(await getSavedServerPassword()).toBeNull();
  });

  it('saves and clears a server password', async () => {
    await setSavedServerPassword('my-lan-password');
    expect(await getSavedServerPassword()).toBe('my-lan-password');
    expect(existsSync(getConfigPath())).toBe(false);

    await clearSavedServerPassword();
    expect(await getSavedServerPassword()).toBeNull();
  });

  it('does not migrate an obsolete fallback over a newly saved server password', async () => {
    setServerFreeModelsOnly(true);
    keyring.available = false;
    await setSavedServerPassword('old');
    expect(await getSavedServerPassword()).toBe('old');
    keyring.available = true;
    await setSavedServerPassword('new');
    expect(keyring.password).toBe('new');
    expect(await getSavedServerPassword()).toBe('new');
    expect(await getSavedServerPassword()).toBe('new');
    expect(keyring.password).toBe('new');
    expect(getServerFreeModelsOnly()).toBe(true);
    expect(JSON.parse(readFileSync(getConfigPath(), 'utf8')).server).not.toHaveProperty('savedPassword');
  });

  it('still migrates the fallback when the store recovers without a replacement', async () => {
    keyring.available = false;
    await setSavedServerPassword('fallback');
    keyring.available = true;
    expect(await getSavedServerPassword()).toBe('fallback');
    expect(keyring.password).toBe('fallback');
    expect(JSON.parse(readFileSync(getConfigPath(), 'utf8')).server).toBeUndefined();
  });

  it('saves server free-models-only preference', () => {
    expect(getServerFreeModelsOnly()).toBe(false);

    setServerFreeModelsOnly(true);
    expect(getServerFreeModelsOnly()).toBe(true);

    setServerFreeModelsOnly(false);
    expect(getServerFreeModelsOnly()).toBe(false);
  });

  it('saves server listen-mode preference', () => {
    expect(getServerListenMode()).toBe('local');

    setServerListenMode('network');
    expect(getServerListenMode()).toBe('network');

    setServerListenMode('local');
    expect(getServerListenMode()).toBe('local');
  });

  it('persists and resolves server autostart preference and env override', () => {
    expect(getServerAutostart()).toBe(false);
    expect(resolveServerAutostart({})).toBe(false);

    setServerAutostart(true);
    expect(getServerAutostart()).toBe(true);
    expect(resolveServerAutostart({})).toBe(true);

    expect(resolveServerAutostart({ RELAY_AI_SERVER_AUTOSTART: '0' })).toBe(false);
    expect(resolveServerAutostart({ RELAY_AI_SERVER_AUTOSTART: 'true' })).toBe(true);
  });

  it('creates the app home lazily', () => {
    expect(existsSync(process.env['RELAY_AI_HOME']!)).toBe(false);

    savePreferences({ lastProvider: 'zen' });

    expect(existsSync(process.env['RELAY_AI_HOME']!)).toBe(true);
  });

  it('migrates config from the previous conf path once', () => {
    const legacyPath = getLegacyConfPath();
    rmSync(process.env['RELAY_AI_HOME']!, { recursive: true, force: true });
    mkdirSync(dirname(legacyPath), { recursive: true });
    writeFileSync(legacyPath, JSON.stringify({ lastProvider: 'nvidia' }), 'utf8');

    expect(loadPreferences().lastProvider).toBe('nvidia');
    expect(JSON.parse(readFileSync(getConfigPath(), 'utf8'))).toMatchObject({
      lastProvider: 'nvidia',
    });
    expect(existsSync(`${legacyPath}.migrated`)).toBe(true);
  });

  it('migrates config from ~/.opencode-starter on first read', () => {
    delete process.env['RELAY_AI_HOME'];
    delete process.env['OPENCODE_STARTER_HOME'];
    const legacyAppHome = getLegacyAppHome({ HOME: tempHome });
    mkdirSync(legacyAppHome, { recursive: true });
    writeFileSync(join(legacyAppHome, 'config.json'), JSON.stringify({ lastModel: 'claude' }), 'utf8');

    expect(loadPreferences().lastModel).toBe('claude');
    const migratedPath = getConfigPath({ HOME: tempHome });
    expect(existsSync(migratedPath)).toBe(true);
    expect(JSON.parse(readFileSync(migratedPath, 'utf8'))).toMatchObject({
      lastModel: 'claude',
    });
  });
});

describe('free pool preferences', () => {
  it('round trips independently from favorites and retains unavailable members', () => {
    const favoriteModels = [{ providerId: 'paid-account', modelId: 'paid-model' }];
    const freePool = { members: [{ providerId: 'removed-account-2', modelId: 'removed-model' }], effort: 'high' as const, receipts: [] };
    savePreferences({ favoriteModels, freePool });
    savePreferences({ lastCodexModel: 'concrete-model' });
    expect(loadPreferences()).toMatchObject({ favoriteModels, freePool });
    savePreferences({ freePool: { members: [], effort: 'auto', receipts: [] } });
    expect(loadPreferences().favoriteModels).toEqual(favoriteModels);
    expect(loadPreferences().freePool?.members).toEqual([]);
  });
});
