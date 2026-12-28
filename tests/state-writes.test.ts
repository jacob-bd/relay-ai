import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs, { closeSync, openSync, renameSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { loadPreferences, savePreferences } from '../src/config.js';
import { getAppHome, getConfigPath, getLegacyAppHome, getLegacyConfPath, getProvidersPath } from '../src/paths.js';
import { loadVertexModelEntries } from '../src/vertex-env.js';
import { emptyRegistry, loadRegistry, saveRegistry } from '../src/registry/io.js';
import { removeProviderFromRegistry } from '../src/registry/crud.js';
import * as env from '../src/env.js';

// Keep real files and descriptors. Interleave saves or fail a single operation
// without racing worker processes or relying on timing.
vi.mock('node:fs', async importOriginal => {
  const real = await importOriginal<typeof import('node:fs') & { default: typeof fs }>();
  return {
    ...real,
    openSync: vi.fn(real.openSync),
    closeSync: vi.fn(real.closeSync),
    renameSync: vi.fn(real.renameSync),
    writeFileSync: vi.fn(real.writeFileSync),
    get writeSync() { return real.default.writeSync; },
  };
});

let home: string;
beforeEach(() => {
  home = fs.mkdtempSync(join(tmpdir(), 'relay-state-'));
  vi.stubEnv('HOME', home);
  vi.stubEnv('XDG_CONFIG_HOME', home);
  vi.stubEnv('APPDATA', home);
  vi.stubEnv('RELAY_AI_HOME', join(home, 'app'));
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetAllMocks();
  vi.unstubAllEnvs();
  fs.rmSync(home, { recursive: true, force: true });
});

describe('preferences publication', () => {
  it('lets a reader finish the previous snapshot while new readers see the update', () => {
    savePreferences({ lastModel: 'previous' });
    const fd = fs.openSync(getConfigPath(), 'r');
    try {
      savePreferences({ lastModel: 'new' });
      expect(JSON.parse(fs.readFileSync(fd, 'utf8')).lastModel).toBe('previous');
      expect(loadPreferences().lastModel).toBe('new');
      expect(fs.readdirSync(getAppHome())).toEqual(['config.json']);
    } finally {
      fs.closeSync(fd);
    }
  });

  it('keeps the previous file intact if a write fails after some bytes', () => {
    savePreferences({ lastModel: 'previous' });
    const previous = fs.readFileSync(getConfigPath());
    vi.mocked(writeFileSync).mockImplementationOnce(file => {
      fs.writeFileSync(file, '{');
      throw new Error('disk full');
    });

    expect(() => savePreferences({ lastModel: 'new' })).toThrow('disk full');
    expect(fs.readFileSync(getConfigPath())).toEqual(previous);
    expect(fs.readdirSync(getAppHome())).toEqual(['config.json']);
  });

  it('does not publish when close fails or leave a temporary copy', () => {
    vi.mocked(closeSync).mockImplementationOnce(fd => {
      fs.closeSync(fd);
      throw new Error('close failed');
    });

    expect(() => savePreferences({ lastModel: 'new' })).toThrow('close failed');
    expect(fs.readdirSync(getAppHome())).toEqual([]);
  });

  it.each(['app', 'conf'])('keeps the legacy %s profile available for retry if publication fails', source => {
    const path = source === 'app' ? join(getLegacyAppHome(), 'config.json') : getLegacyConfPath();
    fs.mkdirSync(dirname(path), { recursive: true });
    fs.writeFileSync(path, '{"lastModel":"old"}');
    vi.mocked(renameSync).mockImplementationOnce(() => { throw new Error('rename failed'); });

    expect(() => loadPreferences()).toThrow('rename failed');
    expect(fs.readdirSync(getAppHome())).toEqual([]);
    expect(fs.existsSync(path)).toBe(true);
    expect(loadPreferences().lastModel).toBe('old');
    expect(fs.existsSync(source === 'app' ? path : `${path}.migrated`)).toBe(true);
  });

  it('retries a failed Vertex catalog migration before committing the new profile', () => {
    const old = getLegacyAppHome();
    const catalog = join(old, 'vertex-models.json');
    const current = join(getAppHome(), 'vertex-models.json');
    fs.mkdirSync(catalog, { recursive: true }); // simulate an unreadable legacy file
    fs.writeFileSync(join(old, 'config.json'), '{"lastModel":"vertex-model"}');
    expect(() => loadPreferences()).toThrow();
    expect.soft(fs.existsSync(getConfigPath())).toBe(false);
    fs.rmdirSync(catalog);
    const data = '[{"id":"vertex-model","display_name":"Vertex Model"}]';
    fs.writeFileSync(catalog, data);
    expect(loadPreferences().lastModel).toBe('vertex-model');
    expect(fs.readFileSync(current, 'utf8')).toBe(data);
  });

  function prepareVertexMigration() {
    const old = getLegacyAppHome();
    const catalog = join(old, 'vertex-models.json');
    const data = '[{"id":"legacy","display_name":"Legacy"}]';
    fs.mkdirSync(old);
    fs.writeFileSync(join(old, 'config.json'), '{"lastModel":"legacy"}');
    fs.writeFileSync(catalog, data);
    fs.mkdirSync(getAppHome());
    return { catalog, data, current: join(getAppHome(), 'vertex-models.json') };
  }

  it.skipIf(process.platform === 'win32')('keeps migration retryable when the Vertex destination is a dangling link', () => {
    const { catalog, data, current } = prepareVertexMigration();
    fs.symlinkSync('../missing.json', current);

    expect.soft(() => loadPreferences()).toThrow();
    expect.soft(fs.existsSync(getConfigPath())).toBe(false);
    expect(fs.readlinkSync(current)).toBe('../missing.json');
    expect(fs.existsSync(join(home, 'missing.json'))).toBe(false);
    expect(fs.readFileSync(catalog, 'utf8')).toBe(data);
    expect.soft(loadVertexModelEntries()).toEqual(JSON.parse(data));

    fs.unlinkSync(current);
    expect(loadPreferences().lastModel).toBe('legacy');
    expect(fs.readFileSync(current, 'utf8')).toBe(data);
  });

  it('does not accept a directory as a migrated Vertex catalog', () => {
    const { current } = prepareVertexMigration();
    fs.mkdirSync(current);
    expect.soft(() => loadPreferences()).toThrow();
    expect(fs.existsSync(getConfigPath())).toBe(false);
    expect(fs.statSync(current).isDirectory()).toBe(true);
  });

  it.skipIf(process.platform === 'win32')('preserves a working link to a newer Vertex catalog', () => {
    const { current } = prepareVertexMigration();
    const edited = '[{"id":"new","display_name":"New"}]';
    fs.writeFileSync(join(home, 'edited.json'), edited);
    fs.symlinkSync('../edited.json', current);
    expect(loadPreferences().lastModel).toBe('legacy');
    expect(fs.readlinkSync(current)).toBe('../edited.json');
    expect(fs.readFileSync(current, 'utf8')).toBe(edited);
  });

  it('preserves a newer Vertex catalog when retrying a failed preferences migration', () => {
    const old = getLegacyAppHome();
    fs.mkdirSync(old, { recursive: true });
    fs.writeFileSync(join(old, 'config.json'), '{"lastModel":"existing"}');
    fs.writeFileSync(join(old, 'vertex-models.json'), '[]');
    vi.mocked(renameSync).mockImplementation((from, to) => {
      if (to === getConfigPath()) throw new Error('full');
      fs.renameSync(from, to);
    });
    expect(() => loadPreferences()).toThrow('full');
    const current = join(getAppHome(), 'vertex-models.json');
    const edited = '[{"id":"new","display_name":"New"}]';
    fs.writeFileSync(current, edited);
    vi.mocked(renameSync).mockImplementation(fs.renameSync);
    expect(loadPreferences().lastModel).toBe('existing');
    expect(fs.readFileSync(current, 'utf8')).toBe(edited);
  });

  it.skipIf(process.platform === 'win32').each([true, false])('keeps a relative symlink to a target (exists=%s)', exists => {
    fs.mkdirSync(getAppHome());
    fs.chmodSync(getAppHome(), 0o750);
    const target = join(home, 'prefs.json');
    if (exists) fs.writeFileSync(target, '{"lastProvider":"test"}');
    fs.symlinkSync('../prefs.json', getConfigPath());

    savePreferences({ lastModel: 'new' });

    expect(fs.readlinkSync(getConfigPath())).toBe('../prefs.json');
    expect(JSON.parse(fs.readFileSync(target, 'utf8'))).toEqual(
      exists ? { lastProvider: 'test', lastModel: 'new' } : { lastModel: 'new' },
    );
    expect(fs.statSync(target).mode & 0o777).toBe(0o600);
    expect(fs.statSync(getAppHome()).mode & 0o777).toBe(0o750);
  });

  it.skipIf(process.platform === 'win32')('leaves circular preferences symlinks intact', () => {
    fs.mkdirSync(getAppHome());
    fs.symlinkSync('config.json', getConfigPath());
    expect(() => savePreferences({ lastModel: 'new' })).toThrow();
    expect(fs.readlinkSync(getConfigPath())).toBe('config.json');
  });

  it.skipIf(process.platform === 'win32').each(['prefs.json/', 'prefs.json/.', 'missing.json/'])(
    'does not turn a directory-only symlink target into a file write (%s)', link => {
      fs.mkdirSync(getAppHome());
      const target = join(home, 'prefs.json');
      fs.writeFileSync(target, '{"keep":true}');
      fs.symlinkSync('../nested', getConfigPath());
      fs.symlinkSync(link, join(home, 'nested'));
      expect.soft(() => savePreferences({ lastModel: 'partial' })).toThrow();
      expect(fs.readlinkSync(getConfigPath())).toBe('../nested');
      expect(fs.readlinkSync(join(home, 'nested'))).toBe(link);
      expect(fs.readFileSync(target, 'utf8')).toBe('{"keep":true}');
      expect(fs.existsSync(join(home, 'missing.json'))).toBe(false);
    },
  );

  it.skipIf(process.platform === 'win32').each([true, false])(
    'does not write through a chain the OS cannot follow (target exists=%s)', exists => {
      fs.mkdirSync(getAppHome());
      const target = join(home, 'link100');
      if (exists) fs.writeFileSync(target, '{"keep":true}');
      fs.symlinkSync('../link0', getConfigPath());
      for (let i = 0; i < 100; i++) fs.symlinkSync('link' + (i + 1), join(home, 'link' + i));
      expect(() => fs.readFileSync(getConfigPath())).toThrow(/ELOOP/);
      expect.soft(() => savePreferences({ lastModel: 'partial' })).toThrow();
      expect(fs.readlinkSync(getConfigPath())).toBe('../link0');
      if (exists) expect(fs.readFileSync(target, 'utf8')).toBe('{"keep":true}');
      else expect(fs.existsSync(target)).toBe(false);
    },
  );

  it.skipIf(process.platform === 'win32' || process.getuid?.() === 0)('respects a read-only preferences file', () => {
    savePreferences({ lastModel: 'previous' });
    fs.chmodSync(getConfigPath(), 0o400);
    expect(() => savePreferences({ lastModel: 'new' })).toThrow();
    expect(JSON.parse(fs.readFileSync(getConfigPath(), 'utf8')).lastModel).toBe('previous');
  });
});

describe('registry publication', () => {
  it.each([true, false])('prunes favorites only after provider removal succeeds (save fails=%s)', async fails => {
    const saved = { providerId: 'custom-local', modelId: 'demo' };
    const other = { providerId: 'custom-other', modelId: 'other' };
    saveRegistry({ ...emptyRegistry(), providers: [{
      id: saved.providerId, name: 'Local', templateId: 'custom-openai', enabled: true, authRef: 'env:FAKE',
      api: { npm: '@ai-sdk/openai-compatible', url: 'http://127.0.0.1/v1' }, addedAt: '2026-11-01T00:00:00Z',
    }] });
    savePreferences({ favoriteModels: [saved], freePool: { enabled: true, members: [saved], receipts: [], effort: 'auto' } });
    vi.mocked(renameSync).mockImplementation((from, to) => {
      if (to === getProvidersPath()) {
        if (fails) throw new Error('disk full');
        savePreferences({ favoriteModels: [saved, other] });
      }
      fs.renameSync(from, to);
    });
    const removal = removeProviderFromRegistry(saved.providerId, { deleteCredential: false });
    if (fails) await expect(removal).rejects.toThrow('disk full');
    else await expect(removal).resolves.toMatchObject({ removed: true });
    expect(loadRegistry().providers.some(provider => provider.id === saved.providerId)).toBe(fails);
    expect(loadPreferences().freePool?.members).toEqual([saved]);
    expect(loadPreferences().favoriteModels).toEqual(fails ? [saved] : [other]);
  });

  it('still deletes an unused credential when the favorites save fails after removal', async () => {
    const saved = { providerId: 'custom-local', modelId: 'demo' };
    const authRef = 'keyring:provider:custom-local';
    saveRegistry({ ...emptyRegistry(), providers: [{
      id: saved.providerId, name: 'Local', templateId: 'custom-openai', enabled: true, authRef,
      api: { npm: '@ai-sdk/openai-compatible', url: 'http://127.0.0.1/v1' }, addedAt: '2026-11-01T00:00:00Z',
    }] });
    savePreferences({ favoriteModels: [saved] });
    const remove = vi.spyOn(env, 'deleteProviderCredential').mockResolvedValue(true);
    vi.mocked(renameSync).mockImplementation((from, to) => {
      if (to === getConfigPath()) throw new Error('disk full');
      fs.renameSync(from, to);
    });
    await expect(removeProviderFromRegistry(saved.providerId)).rejects.toThrow('disk full');
    expect(loadRegistry().providers).toEqual([]);
    expect(remove).toHaveBeenCalledExactlyOnceWith(authRef);
  });

  it('publishes complete independent snapshots when another writer finishes just before rename', () => {
    const path = join(home, 'custom', 'registry.json');
    const first = { ...emptyRegistry(), importedAt: 'first' };
    const second = { ...emptyRegistry(), importedAt: 'second' };
    vi.mocked(renameSync).mockImplementationOnce((from, to) => {
      saveRegistry(second, path);
      expect(JSON.parse(fs.readFileSync(path, 'utf8'))).toEqual(second);
      fs.renameSync(from, to);
    });

    saveRegistry(first, path);

    expect(JSON.parse(fs.readFileSync(path, 'utf8'))).toEqual(first);
    expect(fs.readdirSync(dirname(path))).toEqual(['registry.json']);
  });

  it('does not publish just the prefix returned by a short write', () => {
    const registry = { ...emptyRegistry(), importedAt: '多字节' };
    const write = fs.writeSync;
    const short = vi.spyOn(fs, 'writeSync').mockImplementationOnce(fd => write(fd, '{'));
    saveRegistry(registry);
    expect(short).toHaveBeenCalled();
    expect(fs.readFileSync(getProvidersPath(), 'utf8')).toBe(`${JSON.stringify(registry, null, 2)}\n`);
  });

  it('removes its own staging file after a failed rename and leaves unrelated files alone', () => {
    fs.mkdirSync(getAppHome());
    const path = getProvidersPath();
    fs.writeFileSync(`${path}.tmp`, 'another writer');
    vi.mocked(renameSync).mockImplementationOnce(() => { throw new Error('rename failed'); });

    expect(() => saveRegistry(emptyRegistry())).toThrow('rename failed');
    expect(fs.readdirSync(getAppHome())).toEqual(['providers.json.tmp']);
    expect(fs.readFileSync(`${path}.tmp`, 'utf8')).toBe('another writer');
  });

  it('never truncates or removes a staging file that it could not create exclusively', () => {
    vi.mocked(openSync).mockImplementationOnce((path, flags, mode) => {
      fs.writeFileSync(path, 'another writer');
      return fs.openSync(path, flags, mode);
    });

    expect(() => saveRegistry(emptyRegistry())).toThrow(/EEXIST/);
    const [file] = fs.readdirSync(getAppHome());
    expect(fs.readFileSync(join(getAppHome(), file), 'utf8')).toBe('another writer');
  });

  it.skipIf(process.platform === 'win32')('replaces registry and backup symlinks without writing through them', () => {
    fs.mkdirSync(getAppHome());
    const path = getProvidersPath();
    const original = join(home, 'original');
    const unrelated = join(home, 'unrelated');
    const previous = Buffer.from([0x7b, 0xff, 0x7d]);
    fs.writeFileSync(original, previous);
    fs.writeFileSync(unrelated, 'keep');
    fs.symlinkSync(original, path);
    fs.symlinkSync(unrelated, `${path}.bak`);

    saveRegistry(emptyRegistry());

    expect(fs.readFileSync(unrelated, 'utf8')).toBe('keep');
    expect(fs.readFileSync(original)).toEqual(previous);
    expect(fs.readFileSync(`${path}.bak`)).toEqual(previous);
    expect(fs.statSync(`${path}.bak`).mode & 0o777).toBe(0o600);
    expect(fs.lstatSync(path).isFile()).toBe(true);
    expect(fs.statSync(getAppHome()).mode & 0o777).toBe(0o700);
  });

  it('continues saving if the backup destination is unavailable', () => {
    saveRegistry(emptyRegistry());
    fs.mkdirSync(`${getProvidersPath()}.bak`);
    const next = { ...emptyRegistry(), importedAt: 'next' };
    saveRegistry(next);
    expect(JSON.parse(fs.readFileSync(getProvidersPath(), 'utf8'))).toEqual(next);
    expect(fs.readdirSync(getAppHome()).sort()).toEqual(['providers.json', 'providers.json.bak']);
  });
});
