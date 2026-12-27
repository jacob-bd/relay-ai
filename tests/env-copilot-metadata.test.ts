import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const state = vi.hoisted(() => ({
  passwords: new Map<string, string>(),
}));

vi.mock('@napi-rs/keyring', () => ({
  Entry: class Entry {
    private readonly key: string;

    constructor(service: string, account: string) {
      this.key = `${service}:${account}`;
    }

    getPassword(): string | null {
      return state.passwords.get(this.key) ?? null;
    }

    setPassword(value: string): void {
      state.passwords.set(this.key, value);
    }

    deletePassword(): void {
      state.passwords.delete(this.key);
    }
  },
}));

vi.mock('../src/oauth/github.js', async importOriginal => ({
  ...await importOriginal<typeof import('../src/oauth/github.js')>(),
  fetchCopilotAccount: vi.fn(),
}));

import { enrichGithubCopilotOAuthProviderData, invalidateKeyringReadCache } from '../src/env.js';
import { fetchCopilotAccount } from '../src/oauth/github.js';

describe('Copilot OAuth metadata enrichment', () => {
  beforeEach(() => {
    const home = mkdtempSync(join(tmpdir(), 'relay-copilot-plan-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    state.passwords.clear();
    invalidateKeyringReadCache();
    vi.mocked(fetchCopilotAccount).mockReset();
    return () => { vi.unstubAllEnvs(); rmSync(home, { recursive: true, force: true }); };
  });

  it('looks up an older credential by its long-lived token and persists merged metadata', async () => {
    state.passwords.set('relay-ai:oauth:provider:github-copilot', JSON.stringify({
      type: 'oauth',
      access: 'copilot-session',
      refresh: 'ghu_refresh',
      expires: Date.now() + 60_000,
      providerData: { retained: true },
    }));
    vi.mocked(fetchCopilotAccount).mockResolvedValue({
      lookup_status: 'known',
      is_free_plan: true,
      copilot_plan: 'free',
    });

    const providerData = await enrichGithubCopilotOAuthProviderData(
      'keyring:oauth:provider:github-copilot',
    );

    expect(fetchCopilotAccount).toHaveBeenCalledWith('ghu_refresh');
    expect(providerData).toEqual({
      retained: true,
      copilot: { lookup_status: 'known', is_free_plan: true, copilot_plan: 'free' },
    });
    const stored = JSON.parse(state.passwords.get('relay-ai:oauth:provider:github-copilot') ?? '{}');
    expect(stored.providerData).toEqual(providerData);
    expect(stored.access).toBe('copilot-session');
    expect(stored.refresh).toBe('ghu_refresh');
  });

  it.each(['sign-out', 'replacement'])('discards late plan data after %s', async change => {
    const key = 'relay-ai:oauth:provider:github-copilot';
    const old = { type: 'oauth', access: 'old', refresh: 'old-refresh', expires: 1000 };
    const next = { ...old, access: 'new', refresh: 'new-refresh', providerData: { plan: 'new' } };
    state.passwords.set(key, JSON.stringify(old));
    vi.mocked(fetchCopilotAccount).mockImplementationOnce(async () => {
      if (change === 'sign-out') state.passwords.delete(key);
      else state.passwords.set(key, JSON.stringify(next));
      return { lookup_status: 'known', is_free_plan: true };
    });
    const metadata = await enrichGithubCopilotOAuthProviderData('keyring:oauth:provider:github-copilot');
    expect(state.passwords.get(key)).toBe(change === 'sign-out' ? undefined : JSON.stringify(next));
    expect(metadata).toEqual(change === 'sign-out' ? undefined : next.providerData);
  });

  it.each(['github-copilot', 'github-copilot-2'])('merges a late plan into a rotated %s session', async id => {
    const account = 'oauth:provider:' + id;
    const key = 'relay-ai:' + account;
    const old = { type: 'oauth', access: 'old', refresh: 'ghu-same', accountId: 'a', expires: 1000 };
    const next = { ...old, access: 'new', expires: 2000, providerData: { retained: true, copilot: { lookup_status: 'unknown' } } };
    const paid = { lookup_status: 'known' as const, is_free_plan: false };
    state.passwords.set(key, JSON.stringify(old));
    vi.mocked(fetchCopilotAccount).mockImplementationOnce(async () => {
      state.passwords.set(key, JSON.stringify(next));
      return paid;
    });
    const metadata = await enrichGithubCopilotOAuthProviderData('keyring:' + account);
    expect(metadata).toEqual({ retained: true, copilot: paid });
    expect(JSON.parse(state.passwords.get(key)!)).toMatchObject({ ...next, providerData: metadata });
  });

  it('keeps existing metadata when the account lookup is temporarily unavailable', async () => {
    state.passwords.set('relay-ai:oauth:provider:github-copilot', JSON.stringify({
      type: 'oauth',
      access: 'copilot-session',
      refresh: 'ghu_refresh',
      expires: Date.now() + 60_000,
      providerData: { copilot: { lookup_status: 'unknown' } },
    }));
    vi.mocked(fetchCopilotAccount).mockRejectedValue(new Error('offline'));

    const providerData = await enrichGithubCopilotOAuthProviderData(
      'keyring:oauth:provider:github-copilot',
    );

    expect(providerData).toEqual({ copilot: { lookup_status: 'unknown' } });
  });
});
