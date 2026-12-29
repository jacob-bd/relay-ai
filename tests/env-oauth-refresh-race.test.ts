// A rotating refresh token can only be spent once. If another process refreshed
// while we waited, we must use ITS result (or its newer refresh token), never ours.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const state = vi.hoisted(() => ({
  store: new Map<string, string>(),
  gets: 0,
  /** Swapped in right after the first read, simulating another process writing the keychain. */
  afterFirstRead: undefined as { account: string; value: string | null } | undefined,
  duringRefresh: undefined as (() => void | Promise<void>) | undefined,
  refreshCalls: [] as Array<{ providerId: string; refresh: string }>,
  refreshError: undefined as Error | undefined,
  exchangeData: undefined as Record<string, unknown> | undefined,
}));

vi.mock('@napi-rs/keyring', () => ({
  Entry: class {
    #account: string;
    constructor(_service: string, account: string) { this.#account = account; }
    getPassword(): string | null {
      state.gets += 1;
      const value = state.store.get(this.#account) ?? null;
      if (state.gets === 1 && state.afterFirstRead) {
        const { account, value: replacement } = state.afterFirstRead;
        if (replacement === null) state.store.delete(account);
        else state.store.set(account, replacement);
      }
      return value;
    }
    setPassword(value: string): void { state.store.set(this.#account, value); }
    deletePassword(): void { state.store.delete(this.#account); }
  },
}));

vi.mock('../src/oauth/refresh.js', async importOriginal => ({
  ...(await importOriginal<typeof import('../src/oauth/refresh.js')>()),
  refreshStoredOAuthCredential: vi.fn(async (providerId: string, cred: { refresh: string; providerData?: Record<string, unknown> }) => {
    state.refreshCalls.push({ providerId, refresh: cred.refresh });
    await state.duringRefresh?.();
    if (state.refreshError) throw state.refreshError;
    const { tokensToStoredCredential } = await import('../src/oauth/types.js');
    return tokensToStoredCredential({
      access_token: 'REFRESHED', refresh_token: 'R-NEXT', providerData: state.exchangeData,
    }, cred.refresh, undefined, cred.providerData);
  }),
}));

import { forceRefreshProviderCredential, invalidateKeyringReadCache, resolveProviderCredential } from '../src/env.js';
import { OAuthRefreshRevokedError } from '../src/oauth/refresh-http.js';

const ACCOUNT = 'oauth:provider:openai-oauth';
const AUTH_REF = `keyring:${ACCOUNT}`;
const cred = (access: string, refresh: string, expiresInMs: number) =>
  JSON.stringify({ type: 'oauth', access, refresh, expires: Date.now() + expiresInMs });

const refreshOutcomes = [
  ['successful refresh', undefined],
  ['revoked refresh', new OAuthRefreshRevokedError('old refresh revoked')],
  ['transient failure', new Error('temporary outage')],
] as const;

function pauseRefresh() {
  const started = Promise.withResolvers<void>();
  const release = Promise.withResolvers<void>();
  state.duringRefresh = () => { started.resolve(); return release.promise; };
  return { started: started.promise, release: release.resolve };
}

describe('OAuth refresh across processes', () => {
  const prevHome = process.env.RELAY_AI_HOME;
  let home: string;

  beforeEach(() => {
    home = mkdtempSync(join(tmpdir(), 'relay-ai-race-'));
    process.env.RELAY_AI_HOME = home;
    state.store.clear();
    state.gets = 0;
    state.afterFirstRead = undefined;
    state.duringRefresh = undefined;
    state.refreshCalls = [];
    state.refreshError = undefined;
    state.exchangeData = undefined;
    invalidateKeyringReadCache();
    delete process.env['RELAY_AI_KEY_OPENAI_OAUTH'];
  });

  afterEach(() => {
    if (prevHome === undefined) delete process.env.RELAY_AI_HOME;
    else process.env.RELAY_AI_HOME = prevHome;
    rmSync(home, { recursive: true, force: true });
  });

  it('uses the token another process just refreshed instead of spending the old refresh token', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    state.afterFirstRead = { account: ACCOUNT, value: cred('A2', 'R2', 3_600_000) };

    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBe('A2');
    expect(state.refreshCalls).toEqual([]);
  });

  it('refreshes with the NEWEST refresh token when the other process left an expired one', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    state.afterFirstRead = { account: ACCOUNT, value: cred('A2', 'R2', -5_000) };

    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBe('REFRESHED');
    expect(state.refreshCalls).toEqual([{ providerId: 'openai-oauth', refresh: 'R2' }]);
  });

  it('does not exchange a new token for a different session’s late 401', async () => {
    const { providerRefreshToken } = await import('../src/provider-runtime.js');
    state.store.set(ACCOUNT, cred('A2', 'R2', 3_600_000));
    const refresh = providerRefreshToken('openai-oauth', 'oauth', AUTH_REF)!;
    expect(await refresh('A1')).toBe('A2');
    expect(state.refreshCalls).toEqual([]);
    expect(await refresh('A2')).toBe('REFRESHED');
    expect(state.refreshCalls).toEqual([{ providerId: 'openai-oauth', refresh: 'R2' }]);
  });

  it('after an upstream 401, reuses a token another process already replaced', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', 3_600_000));
    state.afterFirstRead = { account: ACCOUNT, value: cred('A2', 'R2', 3_600_000) };

    expect(await forceRefreshProviderCredential('openai-oauth', AUTH_REF)).toBe('A2');
    expect(state.refreshCalls).toEqual([]);
  });

  it('does not revive a sign-in removed while waiting for the lock', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    state.afterFirstRead = { account: ACCOUNT, value: null };
    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBeNull();
    expect(state.refreshCalls).toEqual([]);
    expect(state.store.has(ACCOUNT)).toBe(false);
  });

  it('does not discard a rotated token when only metadata changed during refresh', async () => {
    const expired = cred('A1', 'R1', -10_000);
    state.store.set(ACCOUNT, expired);
    state.duringRefresh = () => {
      state.store.set(ACCOUNT, JSON.stringify({ ...JSON.parse(expired), providerData: { plan: 'new' } }));
    };
    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBe('REFRESHED');
    expect(JSON.parse(state.store.get(ACCOUNT)!)).toMatchObject({ refresh: 'R-NEXT', providerData: { plan: 'new' } });
  });

  it('keeps a newly discovered Copilot plan when rotation carries a stale plan', async () => {
    const account = 'oauth:provider:github-copilot';
    const expired = { ...JSON.parse(cred('A1', 'R1', -1000)), providerData: { copilot: { lookup_status: 'unknown' } } };
    const paid = { copilot: { is_free_plan: false, lookup_status: 'known' } };
    state.exchangeData = { copilot: { lookup_status: 'unknown' } };
    state.store.set(account, JSON.stringify(expired));
    state.duringRefresh = () => { state.store.set(account, JSON.stringify({ ...expired, providerData: paid })); };
    expect(await resolveProviderCredential('github-copilot', `keyring:${account}`)).toBe('REFRESHED');
    expect(JSON.parse(state.store.get(account)!)).toMatchObject({ refresh: 'R-NEXT', providerData: paid });
  });

  it('keeps the known plan from an exchange when a concurrent lookup was inconclusive', async () => {
    const account = 'oauth:provider:github-copilot';
    const expired = cred('A1', 'R1', -1000);
    const paid = { copilot: { is_free_plan: false, lookup_status: 'known' } };
    state.exchangeData = paid;
    state.store.set(account, expired);
    state.duringRefresh = () => {
      state.store.set(account, JSON.stringify({ ...JSON.parse(expired), providerData: { copilot: { lookup_status: 'unknown' } } }));
    };
    expect(await resolveProviderCredential('github-copilot', `keyring:${account}`)).toBe('REFRESHED');
    expect(JSON.parse(state.store.get(account)!)).toMatchObject({ refresh: 'R-NEXT', providerData: paid });
  });

  it.each(refreshOutcomes)('keeps a new sign-in during a %s for the previous one', async (_case, error) => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    const replacement = cred('A2', 'R2', 3_600_000);
    state.duringRefresh = () => { state.store.set(ACCOUNT, replacement); };
    state.refreshError = error;
    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBe('A2');
    expect(state.store.get(ACCOUNT)).toBe(replacement);
    expect(state.refreshCalls).toHaveLength(1);
  });

  it.each(refreshOutcomes)('respects sign-out during a %s even with time left on the old token', async (_case, error) => {
    state.store.set(ACCOUNT, cred('A1', 'R1', 30_000));
    state.duringRefresh = () => { state.store.delete(ACCOUNT); };
    state.refreshError = error;
    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBeNull();
    expect(state.store.has(ACCOUNT)).toBe(false);
  });

  it('uses the original access token on a transient failure if it is still valid and unchanged', async () => {
    const saved = cred('A1', 'R1', 30_000);
    state.store.set(ACCOUNT, saved);
    state.refreshError = new Error('temporary outage');
    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBe('A1');
    expect(state.store.get(ACCOUNT)).toBe(saved);
  });

  it('shares a refresh for the same credential but does not make a new sign-in wait for it', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    const previous = pauseRefresh();
    const first = resolveProviderCredential('openai-oauth', AUTH_REF);
    await previous.started;
    const second = resolveProviderCredential('openai-oauth', AUTH_REF);
    await vi.waitFor(() => expect(state.gets).toBe(3));
    const replacement = cred('A2', 'R2', 3_600_000);
    state.store.set(ACCOUNT, replacement);
    const updated = resolveProviderCredential('openai-oauth', AUTH_REF);
    let observed: string | null | undefined;
    try {
      void updated.then(token => { observed = token; }, () => { observed = null; });
      await vi.waitFor(() => expect(observed).toBe('A2'));
    } finally {
      previous.release();
    }
    expect(await Promise.all([first, second])).toEqual(['A2', 'A2']);
    expect(state.refreshCalls).toHaveLength(1);
    expect(state.store.get(ACCOUNT)).toBe(replacement);
  });

  it('shares the newest refresh token acquired under lock with later callers', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    state.afterFirstRead = { account: ACCOUNT, value: cred('A2', 'R2', 30_000) };
    state.refreshError = new Error('temporary outage');
    const pending = pauseRefresh();
    const first = resolveProviderCredential('openai-oauth', AUTH_REF);
    await pending.started;
    const second = resolveProviderCredential('openai-oauth', AUTH_REF);
    await vi.waitFor(() => expect(state.gets).toBe(3));
    pending.release();
    expect(await Promise.all([first, second])).toEqual(['A2', 'A2']);
    expect(state.refreshCalls.map(call => call.refresh)).toEqual(['R2']);
  });

  it('does not return an expired replacement or drop its pending refresh when old work finishes', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    const previous = pauseRefresh();
    const first = resolveProviderCredential('openai-oauth', AUTH_REF);
    await previous.started;

    const replacement = cred('A2', 'R2', -10_000);
    state.store.set(ACCOUNT, replacement);
    const next = pauseRefresh();
    const second = resolveProviderCredential('openai-oauth', AUTH_REF);
    await vi.waitFor(() => expect(state.gets).toBe(3));
    previous.release();
    expect(await first).toBeNull();
    expect(state.store.get(ACCOUNT)).toBe(replacement);

    await next.started;
    const previousReads = state.gets;
    const follower = resolveProviderCredential('openai-oauth', AUTH_REF);
    await vi.waitFor(() => expect(state.gets).toBe(previousReads + 1));
    state.refreshError = new Error('temporary outage');
    next.release();
    const results = await Promise.allSettled([second, follower]);
    expect(results).toEqual([
      { status: 'rejected', reason: state.refreshError },
      { status: 'rejected', reason: state.refreshError },
    ]);
    expect(state.refreshCalls.map(call => call.refresh)).toEqual(['R1', 'R2']);
  });

  it('still force-refreshes when nobody else did', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', 3_600_000));
    expect(await forceRefreshProviderCredential('openai-oauth', AUTH_REF)).toBe('REFRESHED');
    expect(state.refreshCalls).toEqual([{ providerId: 'openai-oauth', refresh: 'R1' }]);
  });

  it('leaves the normal path alone: a valid token needs no lock and no extra keychain read', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', 3_600_000));
    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBe('A1');
    expect(state.gets).toBe(1);
    expect(state.refreshCalls).toEqual([]);
  });

  it('releases its lock when done', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    await resolveProviderCredential('openai-oauth', AUTH_REF);
    expect(readdirSync(join(home, 'locks'))).toEqual([]);
  });

  it('numbered accounts get their own lock and refresh through their kind', async () => {
    const account = 'oauth:provider:openai-oauth-2';
    state.store.set(account, cred('B1', 'S1', -10_000));
    expect(await resolveProviderCredential('openai-oauth-2', `keyring:${account}`)).toBe('REFRESHED');
    expect(state.refreshCalls).toEqual([{ providerId: 'openai-oauth-2', refresh: 'S1' }]);
  });

  it('tells the user how to sign in again when the provider says the sign-in is no longer valid', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', -10_000));
    state.refreshError = new OAuthRefreshRevokedError('OpenAI token refresh failed (400)');

    await expect(resolveProviderCredential('openai-oauth', AUTH_REF)).rejects.toThrow(/relay-ai providers auth openai-oauth/);
  });

  it('a numbered account is told to sign in again on itself', async () => {
    const account = 'oauth:provider:openai-oauth-2';
    state.store.set(account, cred('B1', 'S1', -10_000));
    state.refreshError = new OAuthRefreshRevokedError('OpenAI token refresh failed (400)');

    await expect(resolveProviderCredential('openai-oauth-2', `keyring:${account}`)).rejects.toThrow(/relay-ai providers auth openai-oauth-2/);
  });

  it('still uses the old token while it is valid, even if the refresh was revoked', async () => {
    state.store.set(ACCOUNT, cred('A1', 'R1', 30_000));   // inside the refresh window, not yet expired
    state.refreshError = new OAuthRefreshRevokedError('OpenAI token refresh failed (400)');

    expect(await resolveProviderCredential('openai-oauth', AUTH_REF)).toBe('A1');
  });
});
