import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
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
  recoverSessionForUser,
  startSession,
  writeSessionLock,
} from '../src/claude-desktop/app-session.js';
import { buildRelayAiConfig, getClaudeDesktopConfigJsonPath, getConfigLibraryPath, getMetaJsonPath, writeRelayAiConfig } from '../src/claude-desktop/app-config.js';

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
    const { uuid } = startSession(11111, 'then');
    const gateway = join(getConfigLibraryPath(), `${uuid}.json`);
    rmSync(getSessionLockPath());
    writeFileSync(getMetaJsonPath(), '{"appliedId":"other-uuid","entries":false}');
    writeSessionLock({ pid: process.ppid, startedAt: 'now', uuid: 'other-uuid', proxyPort: 22222 });
    try {
      expect(() => cleanupSession(uuid)).not.toThrow();
      expect(errorSpy).toHaveBeenCalledOnce();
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

  function expectBlockedRecovery(): void {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try { expect(recoverSession()).toMatchObject({ blocked: true, recovered: false }); }
    finally { log.mockRestore(); }
  }

  it.each([true, false])('does not delete a profile that conflicts with a recovery record (backup = %s)', hasBackup => {
    const original = JSON.stringify({ appliedId: 'user', entries: [{ id: 'user', name: 'Home' }] });
    const profile = join(getConfigLibraryPath(), 'user.json');
    writeFileSync(profile, '{"preferences":true}');
    writeFileSync(getMetaJsonPath(), original);
    if (hasBackup) backupMetaJson();
    writeSessionLock({ pid: 0, startedAt: 'then', uuid: 'user', proxyPort: 11111 });
    expectBlockedRecovery();
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(original);
    if (hasBackup) expect(readFileSync(getMetaJsonPath() + '.bak', 'utf8')).toBe(original);
    expect(readFileSync(profile, 'utf8')).toBe('{"preferences":true}');
    expect(existsSync(getSessionLockPath())).toBe(true);
  });

  function beforeRead(path: string, action: () => void): void {
    const read = vi.mocked(readFileSync).getMockImplementation()!;
    vi.mocked(readFileSync).mockImplementation(((file: string, ...options: []) => {
      if (file === path) action();
      return read(file, ...options);
    }) as typeof readFileSync);
  }

  function expectBlockedCleanup(uuid: string): void {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      cleanupSession(uuid);
      expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('failed. Check the Desktop files'));
    } finally { log.mockRestore(); }
  }

  it.each([
    { reason: 'empty object', name: 'Relay AI Gateway', backup: true, content: '{}' },
    { reason: 'renamed profile', name: 'Work', backup: true, content: '{"preferences":true}' },
    { reason: 'edited gateway', name: 'Relay AI Gateway', backup: true, content: JSON.stringify({ ...buildRelayAiConfig(11111), custom: true }) },
    { reason: 'different port', name: 'Relay AI Gateway', backup: false, content: JSON.stringify(buildRelayAiConfig(22222)) },
    { reason: 'unlisted profile', name: null, backup: true, content: '{"preferences":true}' },
    { reason: 'malformed file', name: null, backup: false, content: 'private-fixture{' },
  ])('preserves the profile during stale recovery ($reason)', ({ name, backup, content }) => {
    const original = '{"appliedId":"","entries":[]}';
    if (backup) writeFileSync(getMetaJsonPath() + '.bak', original);
    const uuid = writeRelayAiConfig(11111);
    const path = join(getConfigLibraryPath(), `${uuid}.json`);
    const meta = name ? JSON.stringify({ appliedId: uuid, entries: [{ id: uuid, name }] }) : original;
    writeFileSync(getMetaJsonPath(), meta);
    writeFileSync(path, content);
    writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"3p"}');
    writeSessionLock({ pid: 0, startedAt: 'then', uuid, proxyPort: 11111, previousDeploymentMode: '1p' });

    expectBlockedRecovery();
    expect(readFileSync(path, 'utf8')).toBe(content);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(meta);
    if (backup) expect(readFileSync(getMetaJsonPath() + '.bak', 'utf8')).toBe(original);
    expect(readSessionLock()?.uuid).toBe(uuid);
    expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).deploymentMode).toBe('1p');
  });

  it('leaves unreadable gateway files and metadata available for retry', () => {
    const { uuid } = startSession(11111, 'now');
    const path = join(getConfigLibraryPath(), `${uuid}.json`);
    const meta = readFileSync(getMetaJsonPath(), 'utf8');
    beforeRead(path, () => { throw Object.assign(new Error('private'), { code: 'EACCES' }); });
    expectBlockedRecovery();
    expect(existsSync(path)).toBe(true);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(meta);
    expect(readSessionLock()?.uuid).toBe(uuid);
    vi.mocked(readFileSync).mockReset();
    expect(recoverSession().recovered).toBe(true);
  });

  it('recovers an interrupted launch when the gateway file is already gone', () => {
    const { uuid } = startSession(11111, 'now');
    rmSync(join(getConfigLibraryPath(), `${uuid}.json`));
    expect(recoverSession().recovered).toBe(true);
    expect(readSessionLock()).toBeNull();
    expect(readdirSync(getConfigLibraryPath())).toEqual([]);
  });

  it.each(['exit', 'restore'])('restores everything after Desktop encrypts the gateway key (%s)', how => {
    const original = JSON.stringify({ appliedId: 'user', entries: [{ id: 'user', name: 'Home' }] });
    writeFileSync(getMetaJsonPath(), original);
    const { uuid } = startSession(11111, '2026-12-28T00:00:00.000Z');
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    const sealed = { ...buildRelayAiConfig(11111), inferenceGatewayApiKey: '__sealed__:v1:ZXhhbXBsZQ==' };
    writeFileSync(profile, JSON.stringify(sealed, null, 2));

    if (how === 'exit') cleanupSession(uuid);
    else expect(recoverSession()).toMatchObject({ recovered: true });

    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(original);
    expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
    expect(existsSync(getSessionLockPath())).toBe(false);
  });

  it('keeps a profile with an encrypted key if anything else in it was edited', () => {
    const { uuid } = startSession(11111, '2026-12-28T00:00:00.000Z');
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    const edited = JSON.stringify({
      ...buildRelayAiConfig(11111), inferenceGatewayApiKey: '__sealed__:v1:ZXhhbXBsZQ==',
      inferenceGatewayBaseUrl: 'https://example.com',
    });
    writeFileSync(profile, edited);
    cleanupSession(uuid);
    expect(readFileSync(profile, 'utf8')).toBe(edited);
  });

  it('keeps an edited profile when the owner exits', () => {
    const { uuid } = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    const meta = readFileSync(getMetaJsonPath(), 'utf8');
    writeFileSync(profile, '{}');
    expectBlockedCleanup(uuid);
    expect(existsSync(profile)).toBe(true);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(meta);
    expect(readSessionLock()?.uuid).toBe(uuid);
  });

  it('checks the gateway again if the profile changes after metadata restoration', () => {
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(getMetaJsonPath(), original);
    const { uuid } = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    const rename = vi.mocked(renameSync).getMockImplementation()!;
    vi.mocked(renameSync).mockImplementation((from, to) => {
      rename(from, to);
      if (to === getMetaJsonPath()) writeFileSync(profile, '{"keep":true}');
    });
    expectBlockedRecovery();
    expect(readFileSync(profile, 'utf8')).toBe('{"keep":true}');
    expect(readSessionLock()?.uuid).toBe(uuid);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(original);
  });

  it.each([
    { action: 'restore backup', backup: true, edited: false },
    { action: 'remove first-launch list', backup: false, edited: false },
    { action: 'rewrite edited list', backup: true, edited: true },
    { action: 'rewrite first-launch list', backup: false, edited: true },
  ])('keeps Desktop edits made while verifying the gateway ($action)', ({ backup, edited }) => {
    const meta = getMetaJsonPath();
    if (backup) writeFileSync(meta, '{"appliedId":"old","entries":[{"id":"old","name":"Old"}]}');
    const { uuid } = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    const gateway = { id: uuid, name: 'Relay AI Gateway' };
    if (edited) writeFileSync(meta, JSON.stringify({ appliedId: uuid, entries: [gateway], label: 'old' }));

    const user = { id: 'work', name: 'Work', label: 'keep' };
    const updated = { appliedId: user.id, entries: [user], custom: { pinned: true } };
    beforeRead(profile, vi.fn().mockImplementationOnce(() => {
      writeFileSync(meta, JSON.stringify({ ...updated, entries: [gateway, user] }));
    }));

    expect(recoverSession().recovered).toBe(true);
    expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
    expect(JSON.parse(readFileSync(meta, 'utf8'))).toEqual(updated);
    expect(readSessionLock()).toBeNull();
  });

  it('keeps recovery state if Desktop metadata becomes unreadable while verifying the gateway', () => {
    const meta = getMetaJsonPath();
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(meta, original);
    writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"1p"}');
    const session = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${session.uuid}.json`);
    beforeRead(profile, vi.fn().mockImplementationOnce(() => writeFileSync(meta, '{')));

    expectBlockedRecovery();
    expect(readFileSync(meta, 'utf8')).toBe('{');
    expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(original);
    expect(existsSync(profile)).toBe(true);
    expect(readSessionLock()).toEqual(session);
    expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).deploymentMode).toBe('1p');
  });

  it.each(['replaced', 'created'])('keeps a backup %s while verifying the gateway', change => {
    const meta = getMetaJsonPath();
    const original = '{"appliedId":"","entries":[]}';
    if (change === 'replaced') writeFileSync(meta, original);
    writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"1p"}');
    const session = startSession(11111, 'now');
    const active = readFileSync(meta, 'utf8');
    const profile = join(getConfigLibraryPath(), `${session.uuid}.json`);
    // A different file with identical bytes is still a replacement.
    const next = join(home, 'next');
    writeFileSync(next, original);
    beforeRead(profile, vi.fn().mockImplementationOnce(() => renameSync(next, `${meta}.bak`)));

    expectBlockedRecovery();
    expect(readFileSync(meta, 'utf8')).toBe(active);
    expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(original);
    expect(existsSync(profile)).toBe(true);
    expect(readSessionLock()).toEqual(session);
    expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).deploymentMode).toBe('1p');
    expect(recoverSession().recovered).toBe(true);
    expect(readFileSync(meta, 'utf8')).toBe(original);
  });

  it.skipIf(process.platform === 'win32')('never promotes a backup swapped for a symlink during recovery', () => {
    const meta = getMetaJsonPath();
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(meta, original);
    const session = startSession(11111, 'now');
    const active = readFileSync(meta, 'utf8');
    const target = join(home, 'target');
    writeFileSync(target, original);
    beforeRead(meta, vi.fn().mockImplementationOnce(() => {
      rmSync(`${meta}.bak`);
      symlinkSync(target, `${meta}.bak`);
    }));

    expectBlockedRecovery();
    expect(readFileSync(meta, 'utf8')).toBe(active);
    expect(existsSync(`${meta}.bak`)).toBe(true);
    expect(readFileSync(target, 'utf8')).toBe(original);
    expect(readSessionLock()).toEqual(session);
  });

  it.each([true, false])('keeps a new backup after saving Desktop edits (had backup = %s)', hasBackup => {
    const meta = getMetaJsonPath();
    if (hasBackup) writeFileSync(meta, '{"appliedId":"","entries":[]}');
    writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"1p"}');
    const session = startSession(11111, 'now');
    const current = JSON.parse(readFileSync(meta, 'utf8'));
    writeFileSync(meta, JSON.stringify({ ...current, custom: true }));
    const replacement = '{"appliedId":"user","entries":[{"id":"user","name":"Work"}]}';
    const rename = vi.mocked(renameSync).getMockImplementation()!;
    vi.mocked(renameSync).mockImplementation((from, to) => {
      rename(from, to);
      if (to === meta) writeFileSync(`${meta}.bak`, replacement);
    });

    expectBlockedCleanup(session.uuid);
    expect(JSON.parse(readFileSync(meta, 'utf8'))).toEqual({ appliedId: '', entries: [], custom: true });
    expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(replacement);
    expect(existsSync(join(getConfigLibraryPath(), `${session.uuid}.json`))).toBe(true);
    expect(readSessionLock()).toEqual(session);
    expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).deploymentMode).toBe('1p');

    const edited = readFileSync(meta, 'utf8');
    expectBlockedRecovery();
    expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(replacement);
    expect(readFileSync(meta, 'utf8')).toBe(edited);
    expect(existsSync(join(getConfigLibraryPath(), `${session.uuid}.json`))).toBe(true);
    expect(readSessionLock()).toEqual(session);

    renameSync(`${meta}.bak`, join(home, 'saved-backup'));
    expect(recoverSession().recovered).toBe(true);
    expect(readFileSync(meta, 'utf8')).toBe(edited);
    expect(readSessionLock()).toBeNull();
    expect(readdirSync(getConfigLibraryPath())).toEqual(['_meta.json']);
  });

  it.each(['edited', 'replaced'])('keeps a backup %s after Desktop unlisted the gateway', change => {
    const meta = getMetaJsonPath();
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(meta, original);
    const session = startSession(11111, 'now');
    const edited = '{"appliedId":"","entries":[],"custom":true}';
    writeFileSync(meta, edited);
    const replacement = change === 'edited' ? '{"appliedId":"","entries":[],"keep":true}' : original;
    if (change === 'edited') writeFileSync(`${meta}.bak`, replacement);
    else {
      const next = join(home, 'next');
      writeFileSync(next, replacement);
      renameSync(next, `${meta}.bak`);
    }

    expectBlockedRecovery();
    expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(replacement);
    expect(readFileSync(meta, 'utf8')).toBe(edited);
    expect(readSessionLock()).toEqual(session);
  });

  describe('recovery for a waiting user', () => {
    const work = { id: 'user', name: 'Work' };
    const saved = (dir: string) => readdirSync(dir).filter(name => name.includes('.relay-saved-'));

    it.each(['unlisted', 'edited profile', 'broken lock', 'unreadable settings'])('never stays stuck and keeps copies (%s)', kind => {
      const meta = getMetaJsonPath();
      const original = JSON.stringify({ appliedId: 'user', entries: [work] });
      writeFileSync(meta, original);
      writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"1p"}');
      const session = startSession(11111, 'now');
      const profile = join(getConfigLibraryPath(), `${session.uuid}.json`);
      if (kind === 'unlisted') {
        writeFileSync(meta, JSON.stringify({ appliedId: 'user', entries: [work], custom: true }));
        writeFileSync(`${meta}.bak`, original + '\n');
      }
      if (kind === 'edited profile') writeFileSync(profile, '{"mine":true}');
      if (kind === 'broken lock') writeFileSync(getSessionLockPath(), '{"previousDeploymentMode":"x"}');
      if (kind === 'unreadable settings') writeFileSync(meta, '{');

      const log = vi.spyOn(console, 'error').mockImplementation(() => {});
      const result = recoverSessionForUser();
      log.mockRestore();
      expect(result.recovered).toBe(true);
      expect(JSON.parse(readFileSync(meta, 'utf8'))).toMatchObject({ appliedId: 'user', entries: [work] });
      expect(existsSync(`${meta}.bak`)).toBe(false);
      expect(hasStaleSession()).toBe(false);
      expect(saved(getConfigLibraryPath()).length).toBeGreaterThan(0);
      if (kind === 'edited profile') {
        const copy = saved(getConfigLibraryPath()).find(name => name.startsWith(session.uuid))!;
        expect(readFileSync(join(getConfigLibraryPath(), copy), 'utf8')).toBe('{"mine":true}');
      }
      if (kind !== 'broken lock') expect(JSON.parse(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).deploymentMode).toBe('1p');
      const next = startSession(22222, 'later');
      expect(recoverSessionForUser().recovered).toBe(true);
      expect(readSessionLock()).toBeNull();
      expect(existsSync(join(getConfigLibraryPath(), `${next.uuid}.json`))).toBe(false);
    });

    it.skipIf(process.platform === 'win32')('works through symlinked settings and null values', () => {
      const real = join(home, 'dotfiles');
      mkdirSync(real);
      const files = [[getMetaJsonPath(), '{"appliedId":null,"entries":[]}'], [getClaudeDesktopConfigJsonPath(), '{"deploymentMode":null}']] as const;
      const links = files.map(([path, content], i) => {
        writeFileSync(join(real, `${i}.json`), content);
        symlinkSync(join(real, `${i}.json`), path);
        return path;
      });
      startSession(11111, 'now');
      expect(JSON.parse(readFileSync(links[1]!, 'utf8')).deploymentMode).toBe('3p');
      expect(recoverSession().recovered).toBe(true);
      expect(lstatSync(links[0]!).isSymbolicLink() && lstatSync(links[1]!).isSymbolicLink()).toBe(true);
      expect(readFileSync(links[0]!, 'utf8')).toBe('{"appliedId":null,"entries":[]}');
      expect(readdirSync(real)).toEqual(['0.json', '1.json']);
    });
  });

  it.each(['before', 'after'])('keeps a profile edited during the metadata read %s restore', when => {
    const meta = getMetaJsonPath();
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(meta, original);
    const session = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${session.uuid}.json`);
    const active = readFileSync(meta, 'utf8');
    beforeRead(meta, () => {
      if (existsSync(`${meta}.bak`) === (when === 'before')) writeFileSync(profile, '{"keep":true}');
    });

    expectBlockedRecovery();
    expect(readFileSync(profile, 'utf8')).toBe('{"keep":true}');
    expect(readFileSync(meta, 'utf8')).toBe(when === 'before' ? active : original);
    expect(readSessionLock()).toEqual(session);
  });

  it('leaves the latest profile list intact if Desktop edits it during the ownership check', () => {
    const meta = getMetaJsonPath();
    const original = '{"appliedId":"","entries":[]}';
    writeFileSync(meta, original);
    const session = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${session.uuid}.json`);
    const updated = '{"appliedId":"user","entries":[{"id":"user","name":"Work"}]}';
    let checkingGateway = false;
    beforeRead(profile, vi.fn().mockImplementationOnce(() => { checkingGateway = true; }));
    beforeRead(getSessionLockPath(), () => {
      if (checkingGateway) writeFileSync(meta, updated);
      checkingGateway = false;
    });

    expectBlockedRecovery();
    expect(readFileSync(meta, 'utf8')).toBe(updated);
    expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(original);
    expect(existsSync(profile)).toBe(true);
    expect(readSessionLock()).toEqual(session);
    expect(recoverSession().recovered).toBe(true);
    expect(readFileSync(meta, 'utf8')).toBe(updated);
  });

  it('preserves metadata when a new owner claims the same profile while it is read', () => {
    const uuid = writeRelayAiConfig(11111);
    const meta = readFileSync(getMetaJsonPath(), 'utf8');
    writeSessionLock({ pid: 0, startedAt: 'then', uuid, proxyPort: 11111 });
    const next = { pid: process.ppid, startedAt: 'now', uuid, proxyPort: 11111 };
    beforeRead(getMetaJsonPath(), () => writeFileSync(getSessionLockPath(), JSON.stringify(next)));
    expectBlockedRecovery();
    expect(readSessionLock()).toEqual(next);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(meta);
  });

  it.each(['lock', 'metadata'])('preserves a gateway if %s changes during the final profile check', change => {
    const session = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${session.uuid}.json`);
    const meta = readFileSync(getMetaJsonPath(), 'utf8');
    const next = { pid: process.ppid, startedAt: 'next', uuid: 'next', proxyPort: 22222 };
    beforeRead(profile, () => {
      if (existsSync(getMetaJsonPath())) return;
      if (change === 'lock') writeFileSync(getSessionLockPath(), JSON.stringify(next));
      else writeFileSync(getMetaJsonPath(), meta);
    });
    expectBlockedRecovery();
    expect(readSessionLock()).toEqual(change === 'lock' ? next : session);
    if (change === 'metadata') expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(meta);
    expect(existsSync(profile)).toBe(true);
  });

  it('keeps an unlisted gateway when the lock cannot be read at exit', () => {
    const { uuid } = startSession(11111, 'now');
    writeFileSync(getMetaJsonPath(), '{"appliedId":"","entries":[]}');
    beforeRead(getSessionLockPath(), () => { throw Object.assign(new Error('private'), { code: 'EACCES' }); });
    expectBlockedCleanup(uuid);
    expect(existsSync(join(getConfigLibraryPath(), `${uuid}.json`))).toBe(true);
    expect(existsSync(getSessionLockPath())).toBe(true);
  });

  it('forgets the launched gateway after a successful restore', () => {
    const { uuid } = startSession(11111, 'now');
    expect(recoverSession().recovered).toBe(true);
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    writeFileSync(profile, JSON.stringify(buildRelayAiConfig(11111)));
    cleanupSession(uuid);
    expect(existsSync(profile)).toBe(true);
  });

  it('preserves an edited orphan after another launch takes over', () => {
    const { uuid } = startSession(11111, 'now');
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    const replacement = JSON.stringify(buildRelayAiConfig(22222));
    writeFileSync(profile, replacement);
    writeFileSync(getMetaJsonPath(), '{"appliedId":"next","entries":[]}');
    writeFileSync(getSessionLockPath(), JSON.stringify({ pid: process.ppid, startedAt: 'now', uuid: 'next', proxyPort: 22222 }));
    expectBlockedCleanup(uuid);
    expect(existsSync(profile)).toBe(true);
    expect(readFileSync(profile, 'utf8')).toBe(replacement);
    expect(readSessionLock()?.uuid).toBe('next');
  });

  it.each([false, true])('recognizes a renamed gateway without a backup (legacy = %s)', legacy => {
    const uuid = writeRelayAiConfig(11111);
    const path = join(getConfigLibraryPath(), `${uuid}.json`);
    if (legacy) {
      const config = JSON.parse(readFileSync(path, 'utf8'));
      delete config.coworkEgressAllowedHosts;
      writeFileSync(path, JSON.stringify(config));
    }
    const user = { id: 'new', name: 'Work' };
    writeFileSync(getMetaJsonPath(), JSON.stringify({ appliedId: user.id, entries: [{ id: uuid, name: 'Renamed' }, user] }));
    writeSessionLock({ pid: 0, startedAt: 'then', uuid, proxyPort: 11111 });
    expect(recoverSession().recovered).toBe(true);
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual({ appliedId: user.id, entries: [user] });
    expect(existsSync(path)).toBe(false);
  });

  it('leaves a new session untouched if it starts while verifying a renamed gateway', () => {
    const uuid = writeRelayAiConfig(11111);
    const profile = join(getConfigLibraryPath(), `${uuid}.json`);
    writeFileSync(getMetaJsonPath(), JSON.stringify({ appliedId: uuid, entries: [{ id: uuid, name: 'Renamed' }] }));
    writeSessionLock({ pid: 0, startedAt: 'then', uuid, proxyPort: 11111 });
    const next = { pid: process.ppid, startedAt: 'now', uuid: 'next', proxyPort: 22222 };
    const updated = JSON.stringify({ appliedId: next.uuid, entries: [{ id: next.uuid, name: 'Relay AI Gateway' }] });
    const read = vi.mocked(readFileSync).getMockImplementation()!;
    vi.mocked(readFileSync).mockImplementation(((file: string, ...options: []) => {
      if (file === profile) {
        writeFileSync(getSessionLockPath(), JSON.stringify(next));
        writeFileSync(getMetaJsonPath(), updated);
      }
      return read(file, ...options);
    }) as typeof readFileSync);
    expectBlockedRecovery();
    expect(readSessionLock()).toEqual(next);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(updated);
  });

  it('never follows a profile link to resolve a conflicting lock', () => {
    const uuid = writeRelayAiConfig(11111);
    const profile = join(getConfigLibraryPath(), 'user.json');
    if (process.platform === 'win32') {
      // Directory junctions do not require the Windows symlink privilege.
      const target = join(home, 'target');
      mkdirSync(target);
      symlinkSync(target, profile, 'junction');
    } else {
      symlinkSync(join(getConfigLibraryPath(), `${uuid}.json`), profile);
    }
    const original = JSON.stringify({ appliedId: 'user', entries: [{ id: 'user', name: 'Home' }] });
    writeFileSync(getMetaJsonPath(), original);
    writeSessionLock({ pid: 0, startedAt: 'then', uuid: 'user', proxyPort: 11111 });
    expectBlockedRecovery();
    expect(vi.mocked(readFileSync).mock.calls.some(([path]) => path === profile)).toBe(false);
    expect(readFileSync(getMetaJsonPath(), 'utf8')).toBe(original);
    expect(existsSync(profile)).toBe(true);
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

  describe('recovery without a usable session id', () => {
    const dead = { pid: 0, startedAt: 'then', uuid: 'old.id', proxyPort: 11111 };
    const user = { id: 'user', name: 'Home', label: 'keep' };
    const gateway = { id: 'relay', name: 'Relay AI Gateway' };
    const original = { appliedId: user.id, entries: [user], custom: true };
    const applied = { ...original, appliedId: gateway.id, entries: [user, gateway] };

    it.each([
      { reason: 'deleted profile', lock: JSON.stringify(dead), current: { ...applied, entries: [gateway] } },
      { reason: 'added profile', lock: '{', current: { ...applied, entries: [user, { id: 'new', name: 'Work' }, gateway] } },
      { reason: 'edited settings', lock: null, current: { ...applied, custom: false } },
      { reason: 'different selection', lock: null, current: { ...applied, appliedId: user.id } },
      { reason: 'duplicate id', lock: '{', current: { ...original, entries: [user, { ...gateway, id: user.id }] } },
      { reason: 'custom gateway', lock: '{', current: { ...applied, entries: [user, { ...gateway, label: 'mine' }] } },
    ])('preserves Desktop files and recovery state after detecting $reason', ({ lock, current }) => {
      const meta = getMetaJsonPath();
      writeFileSync(meta, JSON.stringify(current));
      writeFileSync(`${meta}.bak`, JSON.stringify(original));
      if (lock) writeFileSync(getSessionLockPath(), lock);

      expectBlockedRecovery();
      expect(readFileSync(meta, 'utf8')).toBe(JSON.stringify(current));
      expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(JSON.stringify(original));
      if (lock) expect(readFileSync(getSessionLockPath(), 'utf8')).toBe(lock);
    });

    it.each([
      { ...dead, previousDeploymentMode: '1p' },
      { ...dead, previousDeploymentMode: null },
      { pid: 0, previousDeploymentMode: null },
      { pid: process.ppid, uuid: 'old.id' },
    ])('keeps an invalid lock with restore information or a live owner (%j)', lock => {
      writeFileSync(getSessionLockPath(), JSON.stringify(lock));
      writeFileSync(getClaudeDesktopConfigJsonPath(), '{"deploymentMode":"3p"}');
      const result = recoverSession();
      expect(existsSync(getSessionLockPath())).toBe(true);
      expect(readFileSync(getSessionLockPath(), 'utf8')).toBe(JSON.stringify(lock));
      expect(readFileSync(getClaudeDesktopConfigJsonPath(), 'utf8')).toBe('{"deploymentMode":"3p"}');
      expect(result).toMatchObject({ recovered: false, blocked: true });
    });

    it('keeps an edited backup when recovering a corrupt lock', () => {
      const meta = getMetaJsonPath();
      writeFileSync(meta, JSON.stringify(applied));
      writeFileSync(`${meta}.bak`, JSON.stringify(original));
      writeFileSync(getSessionLockPath(), '{');
      const updated = JSON.stringify({ ...original, custom: false });
      beforeRead(meta, vi.fn().mockImplementationOnce(() => writeFileSync(`${meta}.bak`, updated)));

      expectBlockedRecovery();
      expect(readFileSync(meta, 'utf8')).toBe(JSON.stringify(applied));
      expect(readFileSync(`${meta}.bak`, 'utf8')).toBe(updated);
      expect(readFileSync(getSessionLockPath(), 'utf8')).toBe('{');
    });

    it.each([null, original, applied])('recovers a backup with only Relay changes (%j)', current => {
      const meta = getMetaJsonPath();
      const profile = join(getConfigLibraryPath(), `${gateway.id}.json`);
      writeFileSync(profile, '{"keep":true}');
      if (current) writeFileSync(meta, JSON.stringify(current));
      writeFileSync(`${meta}.bak`, JSON.stringify(original));
      expect(recoverSession().recovered).toBe(true);
      expect(readFileSync(meta, 'utf8')).toBe(JSON.stringify(original));
      expect(existsSync(`${meta}.bak`)).toBe(false);
      expect(readFileSync(profile, 'utf8')).toBe('{"keep":true}');
    });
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
    writeFileSync(join(getConfigLibraryPath(), 'our-uuid.json'), JSON.stringify(buildRelayAiConfig(11111)));
    writeSessionLock({ pid: process.pid, startedAt: new Date().toISOString(), uuid: 'our-uuid', proxyPort: 11111 });

    cleanupSession('our-uuid');

    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual({ appliedId: '', entries: [] });
    expect(existsSync(getSessionLockPath())).toBe(false);
    expect(existsSync(join(getConfigLibraryPath(), 'our-uuid.json'))).toBe(false);
  });

  it('does not restore shared state when another live process holds the lock', () => {
    // Our own (now-orphaned) config from an earlier launch.
    writeFileSync(getMetaJsonPath(), JSON.stringify({ appliedId: '', entries: [] }));
    const { uuid } = startSession(11111, 'then');
    rmSync(getSessionLockPath());

    // A second, still-running relay-ai process has since taken over: it
    // wrote its own config/lock and its appliedId is what Desktop is using
    // right now. process.ppid stands in for "a genuinely different live pid".
    const otherLiveState = { appliedId: 'other-uuid', entries: [{ id: 'other-uuid', name: 'Relay AI Gateway' }] };
    writeFileSync(getMetaJsonPath(), JSON.stringify(otherLiveState));
    writeFileSync(join(getConfigLibraryPath(), 'other-uuid.json'), '{}');
    writeSessionLock({ pid: process.ppid, startedAt: new Date().toISOString(), uuid: 'other-uuid', proxyPort: 22222 });

    cleanupSession(uuid);

    // Shared state belongs to the other live session — must be untouched.
    expect(JSON.parse(readFileSync(getMetaJsonPath(), 'utf8'))).toEqual(otherLiveState);
    expect(readSessionLock()).toMatchObject({ pid: process.ppid, uuid: 'other-uuid' });
    expect(existsSync(join(getConfigLibraryPath(), 'other-uuid.json'))).toBe(true);
    // Our own orphaned config is still safe to remove.
    expect(existsSync(join(getConfigLibraryPath(), `${uuid}.json`))).toBe(false);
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
    writeFileSync(getMetaJsonPath(), JSON.stringify({ appliedId: '', entries: [] }));
    const { uuid } = startSession(11111, 'then');
    rmSync(getSessionLockPath());
    writeFileSync(join(getConfigLibraryPath(), 'other-uuid.json'), '{}');
    const otherLiveState = {
      appliedId: 'other-uuid',
      entries: [
        { id: uuid, name: 'Relay AI Gateway' },
        { id: 'other-uuid', name: 'Relay AI Gateway' },
      ],
    };
    writeFileSync(getMetaJsonPath(), JSON.stringify(otherLiveState));
    writeSessionLock({ pid: process.ppid, startedAt: new Date().toISOString(), uuid: 'other-uuid', proxyPort: 22222 });

    cleanupSession(uuid);

    expect(existsSync(join(getConfigLibraryPath(), `${uuid}.json`))).toBe(true);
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
