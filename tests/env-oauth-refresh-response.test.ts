// Exercise the actual refresh, storage and subsequent credential lookup together.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { forceRefreshProviderCredential, invalidateKeyringReadCache, resolveProviderCredential } from '../src/env.js';

const store = vi.hoisted(() => new Map<string, string>());
vi.mock('@napi-rs/keyring', () => ({
  Entry: class {
    constructor(_service: string, private account: string) {}
    getPassword() { return store.get(this.account); }
    setPassword(value: string) { store.set(this.account, value); }
  },
}));

const account = 'oauth:provider:openai-oauth';
const ref = `keyring:${account}`;
const original = {
  type: 'oauth', access: 'old-access', refresh: 'old-refresh', accountId: 'account',
  providerData: { identity: { userId: 'user' }, plan: 'example' },
};

describe('OAuth refresh integrity', () => {
  let home: string;
  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-refresh-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    vi.stubEnv('RELAY_AI_KEY_OPENAI_OAUTH', undefined);
    invalidateKeyringReadCache();
  });
  afterEach(() => {
    store.clear();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    rmSync(home, { recursive: true, force: true });
  });

  it('keeps the unexpired credential after a malformed response, including on the next lookup', async () => {
    const saved = JSON.stringify({ ...original, expires: Date.now() + 3_600_000 });
    store.set(account, saved);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ refresh_token: 'sensitive' })));
    const diag = vi.fn();
    expect(await forceRefreshProviderCredential('openai-oauth', ref, diag)).toBe('old-access');
    expect(store.get(account)).toBe(saved);
    expect(await resolveProviderCredential('openai-oauth', ref)).toBe('old-access');
    expect(JSON.stringify(diag.mock.calls)).not.toContain('sensitive');
  });

  it('keeps an expired record intact and reports a failed refresh for an invalid lifetime', async () => {
    const saved = JSON.stringify({ ...original, expires: 0 });
    store.set(account, saved);
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ access_token: 'new', expires_in: 'soon' })));
    await expect(resolveProviderCredential('openai-oauth', ref)).rejects.toThrow(/invalid token response/);
    expect(store.get(account)).toBe(saved);
  });

  it.each([undefined, '', '  ', null])('retains the old refresh token and identity when the replacement is %j', async refresh_token => {
    store.set(account, JSON.stringify({ ...original, expires: 0 }));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ access_token: 'new', refresh_token })));
    expect(await resolveProviderCredential('openai-oauth', ref)).toBe('new');
    expect(JSON.parse(store.get(account)!)).toEqual({ ...original, access: 'new', expires: expect.any(Number) });
  });

  it('uses the default lifetime for a null expiry field', async () => {
    store.set(account, JSON.stringify({ ...original, expires: 0 }));
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ access_token: 'new', expires_in: null })));
    const now = Date.now();
    expect(await resolveProviderCredential('openai-oauth', ref)).toBe('new');
    expect(JSON.parse(store.get(account)!).expires).toBeGreaterThanOrEqual(now + 3_600_000);
  });

  it.each(['{"type":"oauth","refresh":"private","expires":0}', '{"type":"oauth","refresh":"private"'])(
    'never treats an incomplete OAuth record as a bearer token',
    async raw => {
      store.set(account, raw);
      expect(await resolveProviderCredential('openai-oauth', ref)).toBeNull();
      expect(await forceRefreshProviderCredential('openai-oauth', ref)).toBeNull();
    },
  );
});
