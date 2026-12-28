import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  backupMetaJson,
  cleanupSession,
  getSessionLockPath,
  hasStaleSession,
  isConcurrentLiveSession,
  isProcessAlive,
  readSessionLock,
  recoverSession,
  startSession,
  writeSessionLock,
} from '../src/claude-desktop/app-session.js';
import { getClaudeDesktopConfigJsonPath, getConfigLibraryPath, getMetaJsonPath, writeRelayAiConfig } from '../src/claude-desktop/app-config.js';

vi.mock('node:fs', async importOriginal => {
  const fs = await importOriginal<typeof import('node:fs')>();
  return { ...fs, renameSync: vi.fn(fs.renameSync), readFileSync: vi.fn(fs.readFileSync) };
});

// Two concurrent `claude-app` launches share one Claude-3p home: one
// _meta.json, one .relay-ai.lock, one .bak. If a second launch takes over
// the lock, the first process's eventual cleanup/--restore must leave that
// shared state alone instead of clobbering the still-live session.
describe('claude-app session ownership', () => {
  let home: string;
  let prevLocalAppData: string | undefined;
  let prevHome: string | undefined;
  let prevXdgConfigHome: string | undefined;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-claude-app-session-'));
    prevLocalAppData = process.env.LOCALAPPDATA;
    prevHome = process.env.HOME;
    // getClaudeDesktopHome()'s Linux branch checks XDG_CONFIG_HOME before
    // falling back to homedir() — GitHub Actions' Ubuntu runners set it to the
    // real ~/.config, so leaving it untouched here makes every test silently
    // read/write the CI runner's actual home instead of this temp dir.
    prevXdgConfigHome = process.env.XDG_CONFIG_HOME;
    process.env.LOCALAPPDATA = home;
    process.env.HOME = home;
    process.env.XDG_CONFIG_HOME = home;
    mkdirSync(getConfigLibraryPath(), { recursive: true });
  });

  afterEach(() => {
    vi.mocked(renameSync).mockReset();
    vi.mocked(readFileSync).mockReset();
    rmSync(home, { recursive: true, force: true });
    if (prevLocalAppData === undefined) delete process.env.LOCALAPPDATA;
    else process.env.LOCALAPPDATA = prevLocalAppData;
    if (prevHome === undefined) delete process.env.HOME;
    else process.env.HOME = prevHome;
    if (prevXdgConfigHome === undefined) delete process.env.XDG_CONFIG_HOME;
    else process.env.XDG_CONFIG_HOME = prevXdgConfigHome;
  });

  it.each([
    'secret-fixture{', 'null', '[]', '{}', '{"appliedId":"","entries":{}}',
    '{"appliedId":"","entries":[null]}', '{"appliedId":2,"entries":[]}',
  ])('rejects invalid metadata before writing a gateway file (%s)', raw => {
    writeFileSync(getMetaJsonPath(), raw);
    expect(() => writeRelayAiConfig(11111)).toThrow(/^Cannot read Claude Desktop _meta\.json\.$/);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(raw);
    expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
  });

  it.skipIf(process.platform === 'win32')('preserves metadata permissions and unrelated profile fields', () => {
    const profile = { id: 'user', name: 'Home', label: 'custom' };
    writeFileSync(getMetaJsonPath(), JSON.stringify({ appliedId: 'user', entries: [profile], custom: true }));
    chmodSync(getMetaJsonPath(), 0o600);
    const uuid = writeRelayAiConfig(11111);
    expect(statSync(getMetaJsonPath()).mode & 0o777).toBe(0o600);
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual({
      appliedId: uuid, entries: [profile, { id: uuid, name: 'Relay AI Gateway' }], custom: true,
    });
  });

  it('leaves the original file and no gateway or temporary file when metadata publication fails', () => {
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(getMetaJsonPath(), original);
    const rename = vi.mocked(renameSync).getMockImplementation()!;
    vi.mocked(renameSync).mockImplementation((source, target) => {
      if (target === getMetaJsonPath()) throw new Error('simulated write error with private data');
      rename(source, target);
    });
    expect(() => writeRelayAiConfig(11111)).toThrow(/^Cannot write Claude Desktop _meta\.json\.$/);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(original);
    expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
  });

  it('leaves another live session alone when its metadata cannot be parsed', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const gateway = join(getConfigLibraryPath(), 'our-uuid.json');
    writeFileSync(gateway, '{}');
    writeFileSync(getMetaJsonPath(), '{"appliedId":"other-uuid","entries":false}');
    writeSessionLock({ pid: process.ppid, startedAt: 'now', uuid: 'other-uuid', proxyPort: 22222 });
    try {
      expect(() => cleanupSession('our-uuid')).not.toThrow();
      expect(existsSync(gateway)).toBe(true);
      expect(readSessionLock()?.uuid).toBe('other-uuid');
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('cannot finish stale recovery over a newer launch that won the race', () => {
    // Another process recovered the dead lock and relaunched just after our first read.
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(getMetaJsonPath(), original);
    backupMetaJson();
    const uuid = writeRelayAiConfig(11111);
    writeSessionLock({ pid: process.ppid, startedAt: 'now', uuid, proxyPort: 11111 });
    writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"3p"}');
    vi.mocked(readFileSync).mockReturnValueOnce(JSON.stringify({
      pid: 0, startedAt: 'then', uuid: 'old-uuid', proxyPort: 22222, previousDeploymentMode: '1p',
    }));

    expect(recoverSession()).toMatchObject({ recovered: false, blocked: true });
    expect(readSessionLock()?.uuid).toBe(uuid);
    expect(readFileSync(`${getMetaJsonPath()}.bak`, 'utf8')).toBe(original);
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8')).appliedId).toBe(uuid);
    expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).deploymentMode).toBe('3p');
  });

  it.each([['3p', '1p'], ['1p', '3p'], [undefined, '3p']])('rejects a handoff from %s to %s before writing a profile', (observed, mode) => {
    const path = getClaudeDesktopConfigJsonPath();
    writeFileSync(path, JSON.stringify({ deploymentMode: mode }));
    // An earlier launch restored the mode after the first read, before lock acquisition.
    vi.mocked(readFileSync).mockReturnValueOnce(Buffer.from(JSON.stringify({ deploymentMode: observed })));
    expect(() => startSession(11111, 'now')).toThrow(/changed/);
    expect(renameSync).not.toHaveBeenCalled();
    expect(JSON.parse(readFileSync(path, 'utf8')).deploymentMode).toBe(mode);
    expect(readSessionLock()).toBeNull();
    expect(readdirSync(getConfigLibraryPath())).toEqual([]);
  });

  it('releases only the new lock if settings become unreadable during handoff', () => {
    const settings = '{"deploymentMode":"1p"}';
    writeFileSync(getClaudeDesktopConfigJsonPath(), settings);
    vi.mocked(readFileSync).mockReturnValueOnce(Buffer.from(settings))
      .mockImplementationOnce(() => { throw new Error('inaccessible'); });
    expect(() => startSession(11111, 'now')).toThrow(/Cannot read/);
    expect(renameSync).not.toHaveBeenCalled();
    expect(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).toBe(settings);
    expect(readSessionLock()).toBeNull();
  });

  it('treats a PID with denied access as possibly live', () => {
    const kill = vi.spyOn(process, 'kill').mockImplementation(() => {
      throw Object.assign(new Error('denied'), { code: 'EPERM' });
    });
    try { expect(isProcessAlive(123)).toBe(true); }
    finally { kill.mockRestore(); }
  });

  it('does not reclaim a malformed session id from a live owner', () => {
    writeSessionLock({ pid: process.ppid, startedAt: 'now', uuid: 'old.id', proxyPort: 11111 });
    expect(recoverSession()).toMatchObject({ blocked: true });
    expect(existsSync(getSessionLockPath())).toBe(true);
  });

  it.each(['restore', 'cleanup'])('does not reactivate a profile deleted during a launch on %s', operation => {
    const user = { id: 'one', name: 'User' };
    const other = { id: 'two', name: 'Other' };
    writeFileSync(getMetaJsonPath(), JSON.stringify({ appliedId: 'one', entries: [user, other] }));
    const { uuid } = startSession(11111, 'now');
    writeFileSync(getMetaJsonPath(), JSON.stringify({
      appliedId: uuid, entries: [other, { id: uuid, name: 'Relay AI Gateway' }],
    }));
    if (operation === 'cleanup') cleanupSession(uuid);
    else expect(recoverSession().recovered).toBe(true);
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual({ appliedId: '', entries: [other] });
    expect(readSessionLock()).toBeNull();
  });

  it('never copies an invalid lock value into Desktop settings', () => {
    const lock = { pid: 0, startedAt: 'then', uuid: 'old', proxyPort: 11111, previousDeploymentMode: 'unknown' };
    writeFileSync(getSessionLockPath(), JSON.stringify(lock));
    const original = '{"deploymentMode":"3p"}';
    writeFileSync(getClaudeDesktopConfigJsonPath(), original);
    expect(recoverSession()).toMatchObject({ recovered: false, blocked: true });
    expect(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).toBe(original);
    expect(existsSync(getSessionLockPath())).toBe(true);
  });

  it('does not delete a profile that predates a conflicting recovery record', () => {
    const original = JSON.stringify({ appliedId: 'user', entries: [{ id: 'user', name: 'Home' }] });
    const profile = join(getConfigLibraryPath(), 'user.json');
    writeFileSync(profile, '{"preferences":true}');
    writeFileSync(getMetaJsonPath(), original);
    backupMetaJson();
    writeSessionLock({ pid: 0, startedAt: 'then', uuid: 'user', proxyPort: 11111 });
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try { expect(recoverSession()).toMatchObject({ blocked: true, recovered: false }); }
    finally { log.mockRestore(); }
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(original);
    expect(readFileSync(getMetaJsonPath() + '.bak', 'utf8')).toBe(original);
    expect(readFileSync(profile, 'utf8')).toBe('{"preferences":true}');
    expect(existsSync(getSessionLockPath())).toBe(true);
  });

  it('safely clears a corrupt session id without touching the referenced file', () => {
    const lock = { pid: 0, startedAt: 'then', uuid: 'old.id', proxyPort: 11111 };
    writeFileSync(getSessionLockPath(), JSON.stringify(lock));
    const file = join(getConfigLibraryPath(), 'old.id.json');
    writeFileSync(file, '{}');
    expect(recoverSession().recovered).toBe(true);
    expect(existsSync(getSessionLockPath())).toBe(false);
    expect(existsSync(file)).toBe(true);
  });

  it.each([false, true])('preserves a live lock on a read error (after corrupt read = %s)', async corruptFirst => {
    const original = await vi.importActual<typeof import('node:fs')>('node:fs');
    const path = getSessionLockPath();
    writeSessionLock({ pid: process.ppid, startedAt: 'live', uuid: 'active', proxyPort: 11111 });
    writeFileSync(getMetaJsonPath(), '{"appliedId":"active","entries":[]}');
    writeFileSync(getMetaJsonPath() + '.bak', '{"appliedId":"other","entries":[]}');
    let count = 0;
    vi.mocked(readFileSync).mockImplementation(((file: string, ...options: []) => {
      if (file !== path) return original.readFileSync(file, ...options);
      if (corruptFirst && count++ === 0) return '{';
      throw Object.assign(new Error('cannot read'), { code: 'EACCES' });
    }) as typeof readFileSync);
    expect(recoverSession()).toMatchObject({ recovered: false, blocked: true });
    expect(existsSync(path)).toBe(true);
    expect(existsSync(getMetaJsonPath() + '.bak')).toBe(true);
    expect(original.readFileSync(getMetaJsonPath(), 'utf8')).toContain('active');
  });

  it('never overwrites a lock published during launch', () => {
    const winner = { pid: process.ppid, startedAt: 'now', uuid: 'new-uuid', proxyPort: 22222 };
    writeSessionLock(winner);
    expect(() => writeSessionLock({ ...winner, uuid: 'our-uuid', pid: process.pid })).toThrow();
    expect(readSessionLock()).toEqual(winner);
  });

  it('does not let delayed cleanup consume a newer session from the same process', () => {
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(getMetaJsonPath(), original);
    backupMetaJson();
    const uuid = writeRelayAiConfig(11111);
    writeSessionLock({ pid: process.pid, startedAt: 'now', uuid, proxyPort: 11111 });
    cleanupSession('old-uuid');
    expect(readSessionLock()?.uuid).toBe(uuid);
    expect(readFileSync(`${getMetaJsonPath()}.bak`, 'utf8')).toBe(original);
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8')).appliedId).toBe(uuid);
  });

  it('--restore cleans up a session created without original metadata', () => {
    const uuid = writeRelayAiConfig(11111);
    writeSessionLock({ pid: process.pid, startedAt: 'now', uuid, proxyPort: 11111 });
    expect(recoverSession().recovered).toBe(true);
    expect(readdirSync(getConfigLibraryPath())).toEqual([]);
    expect(readSessionLock()).toBeNull();
  });

  it.each([true, false])('keeps profiles and settings added during the session (backup = %s)', hasBackup => {
    if (hasBackup) {
      writeFileSync(getMetaJsonPath(), '{"appliedId":"","entries":[]}');
      backupMetaJson();
    }
    const uuid = writeRelayAiConfig(11111);
    writeSessionLock({ pid: process.pid, startedAt: 'now', uuid, proxyPort: 11111 });
    const user = { id: 'user', name: 'Home' };
    const updated = { appliedId: 'user', entries: [user], label: 'keep' };
    writeFileSync(getMetaJsonPath(), JSON.stringify({
      ...updated, entries: [user, { id: uuid, name: 'Relay AI Gateway' }],
    }));
    cleanupSession(uuid);
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual(updated);
    expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
  });

  it('keeps recovery data when metadata is unreadable and restores deployment mode independently', () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(getMetaJsonPath(), original);
    backupMetaJson();
    const uuid = writeRelayAiConfig(11111);
    writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"3p"}');
    writeSessionLock({ pid: process.pid, startedAt: 'now', uuid, proxyPort: 11111, previousDeploymentMode: '1p' });
    const active = readFileSync(getMetaJsonPath(), 'utf8');
    writeFileSync(getMetaJsonPath(), 'invalid-fixture{');
    try {
      expect(recoverSession()).toMatchObject({ recovered: false, blocked: true });
      expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe('invalid-fixture{');
      expect(readFileSync(`${getMetaJsonPath()}.bak`, 'utf8')).toBe(original);
      expect(existsSync(join(getConfigLibraryPath(), `${uuid}.json`))).toBe(true);
      expect(readSessionLock()?.uuid).toBe(uuid);
      expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).deploymentMode).toBe('1p');
      writeFileSync(getMetaJsonPath(), active);
      expect(recoverSession().recovered).toBe(true);
      expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
      expect(readSessionLock()).toBeNull();
    } finally {
      errorSpy.mockRestore();
    }
  });

  it('allows the owning process to clean up its own session', () => {
    writeFileSync(getMetaJsonPath(), JSON.stringify({ appliedId: 'our-uuid', entries: [{ id: 'our-uuid', name: 'Relay AI Gateway' }] }));
    writeFileSync(`${getMetaJsonPath()}.bak`, JSON.stringify({ appliedId: '', entries: [] }));
    writeFileSync(join(getConfigLibraryPath(), 'our-uuid.json'), '{}');
    writeSessionLock({ pid: process.pid, startedAt: new Date().toISOString(), uuid: 'our-uuid', proxyPort: 11111 });

    cleanupSession('our-uuid');

    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual({ appliedId: '', entries: [] });
    expect(existsSync(getSessionLockPath())).toBe(false);
    expect(existsSync(join(getConfigLibraryPath(), 'our-uuid.json'))).toBe(false);
  });

  it('does not restore shared state when another live process holds the lock', () => {
    // Our own (now-orphaned) config from an earlier launch.
    writeFileSync(`${getMetaJsonPath()}.bak`, JSON.stringify({ appliedId: '', entries: [] }));
    writeFileSync(join(getConfigLibraryPath(), 'our-uuid.json'), '{}');

    // A second, still-running relay-ai process has since taken over: it
    // wrote its own config/lock and its appliedId is what Desktop is using
    // right now. process.ppid stands in for "a genuinely different live pid".
    const otherLiveState = { appliedId: 'other-uuid', entries: [{ id: 'other-uuid', name: 'Relay AI Gateway' }] };
    writeFileSync(getMetaJsonPath(), JSON.stringify(otherLiveState));
    writeFileSync(join(getConfigLibraryPath(), 'other-uuid.json'), '{}');
    writeSessionLock({ pid: process.ppid, startedAt: new Date().toISOString(), uuid: 'other-uuid', proxyPort: 22222 });

    cleanupSession('our-uuid');

    // Shared state belongs to the other live session — must be untouched.
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual(otherLiveState);
    expect(readSessionLock()).toMatchObject({ pid: process.ppid, uuid: 'other-uuid' });
    expect(existsSync(join(getConfigLibraryPath(), 'other-uuid.json'))).toBe(true);
    // Our own orphaned config is still safe to remove.
    expect(existsSync(join(getConfigLibraryPath(), 'our-uuid.json'))).toBe(false);
  });

  it('preserves the original backup when a second launch races the first', () => {
    const originalState = { appliedId: '', entries: [] };
    const firstSessionState = {
      appliedId: 'our-uuid',
      entries: [{ id: 'our-uuid', name: 'Relay AI Gateway' }],
    };
    writeFileSync(`${getMetaJsonPath()}.bak`, JSON.stringify(originalState));
    writeFileSync(getMetaJsonPath(), JSON.stringify(firstSessionState));

    backupMetaJson();

    expect(JSON.parse(readFileSync(`${getMetaJsonPath()}.bak`, 'utf8'))).toEqual(originalState);
  });

  it('keeps a config that another live session still references', () => {
    writeFileSync(`${getMetaJsonPath()}.bak`, JSON.stringify({ appliedId: '', entries: [] }));
    writeFileSync(join(getConfigLibraryPath(), 'our-uuid.json'), '{}');
    writeFileSync(join(getConfigLibraryPath(), 'other-uuid.json'), '{}');
    const otherLiveState = {
      appliedId: 'other-uuid',
      entries: [
        { id: 'our-uuid', name: 'Relay AI Gateway' },
        { id: 'other-uuid', name: 'Relay AI Gateway' },
      ],
    };
    writeFileSync(getMetaJsonPath(), JSON.stringify(otherLiveState));
    writeSessionLock({ pid: process.ppid, startedAt: new Date().toISOString(), uuid: 'other-uuid', proxyPort: 22222 });

    cleanupSession('our-uuid');

    expect(existsSync(join(getConfigLibraryPath(), 'our-uuid.json'))).toBe(true);
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual(otherLiveState);
  });

  it('treats a corrupt lock as reclaimable, not a live session', () => {
    writeFileSync(getSessionLockPath(), '{"pid":');

    expect(isConcurrentLiveSession()).toBe(false);
    expect(hasStaleSession()).toBe(true);
  });

  it('treats a lock with the wrong shape as reclaimable, not a live session', () => {
    // Valid JSON, but missing the required fields (e.g. an old-format lock).
    writeFileSync(getSessionLockPath(), JSON.stringify({ pid: process.pid }));

    expect(isConcurrentLiveSession()).toBe(false);
    expect(hasStaleSession()).toBe(true);
  });

  it('--restore self-heals a corrupt lock instead of refusing', () => {
    const originalState = { appliedId: '', entries: [] };
    const currentState = {
      appliedId: 'other-uuid',
      entries: [{ id: 'other-uuid', name: 'Relay AI Gateway' }],
    };
    writeFileSync(getMetaJsonPath(), JSON.stringify(currentState));
    writeFileSync(`${getMetaJsonPath()}.bak`, JSON.stringify(originalState));
    writeFileSync(getSessionLockPath(), '{"pid":');

    const result = recoverSession();

    expect(result).toMatchObject({ recovered: true });
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual(originalState);
    expect(existsSync(getSessionLockPath())).toBe(false);
  });

  it('--restore refuses to clobber another live session', () => {
    const otherLiveState = { appliedId: 'other-uuid', entries: [{ id: 'other-uuid', name: 'Relay AI Gateway' }] };
    writeFileSync(getMetaJsonPath(), JSON.stringify(otherLiveState));
    writeFileSync(`${getMetaJsonPath()}.bak`, JSON.stringify({ appliedId: '', entries: [] }));
    writeSessionLock({ pid: process.ppid, startedAt: new Date().toISOString(), uuid: 'other-uuid', proxyPort: 22222 });

    const result = recoverSession();

    expect(result).toMatchObject({ recovered: false, liveSession: true });
    expect(result.message).toContain(String(process.ppid));
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual(otherLiveState);
    expect(readSessionLock()).toMatchObject({ pid: process.ppid, uuid: 'other-uuid' });
  });
});
