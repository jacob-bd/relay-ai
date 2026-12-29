import http from 'node:http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startCallbackServer, type CallbackServer } from '../src/oauth/callback-server.js';

describe('local OAuth callback server', () => {
  let server: CallbackServer;

  beforeEach(async () => {
    server = await startCallbackServer();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  });

  afterEach(() => {
    server.close();
    vi.useRealTimers();
  });

  // Pass the raw path to Node so the client does not normalize malformed targets.
  function get(path: string) {
    return new Promise<number | undefined>((resolve, reject) => {
      const req = http.get({ host: '127.0.0.1', port: server.port, path, agent: false }, res => {
        res.resume();
        res.on('end', () => resolve(res.statusCode));
      });
      req.on('error', reject);
      req.setTimeout(2_000, () => req.destroy(new Error('No callback response')));
    });
  }

  it.each([
    ['/callback?code=abc%2B123&state=one', { code: 'abc+123', state: 'one', error: undefined }],
    ['/oauth/callback?error=access_denied&state=two', { code: '', state: 'two', error: 'access_denied' }],
  ] as const)('returns the callback and releases its timer for %s', async (path, expected) => {
    expect(server.redirectUri).toBe(`http://127.0.0.1:${server.port}/callback`);
    const pending = server.waitForCallback();
    expect(vi.getTimerCount()).toBe(1);
    expect(await get(path)).toBe(200);
    await expect(pending).resolves.toEqual(expected);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects a pending wait and releases its timer on close', async () => {
    const pending = server.waitForCallback();
    server.close();
    await expect(pending).rejects.toThrow('Server closed');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('closes all pending waits and does not start another timer after shutdown', async () => {
    const pending = Promise.allSettled([server.waitForCallback(), server.waitForCallback()]);
    server.close();
    await vi.advanceTimersByTimeAsync(0);
    expect(vi.getTimerCount()).toBe(0);
    expect((await pending).map(result => result.status)).toEqual(['rejected', 'rejected']);
    await expect(server.waitForCallback()).rejects.toThrow('Server closed');
  });

  it('keeps the five-minute default timeout', async () => {
    const expired = expect(server.waitForCallback()).rejects.toThrow(/OAuth timeout/);
    await vi.advanceTimersByTimeAsync(299_999);
    expect(vi.getTimerCount()).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    await expired;
    expect(vi.getTimerCount()).toBe(0);
  });

  it('does not let an older timeout cancel a later wait', async () => {
    const expired = expect(server.waitForCallback(100)).rejects.toThrow(/OAuth timeout/);
    const later = server.waitForCallback();
    await vi.advanceTimersByTimeAsync(100);
    await expired;
    expect(await get('/callback?code=ok&state=latest')).toBe(200);
    await expect(later).resolves.toMatchObject({ code: 'ok', state: 'latest' });
    expect(vi.getTimerCount()).toBe(0);
  });

  it('rejects malformed and unrelated requests without consuming the callback', async () => {
    const pending = server.waitForCallback();
    try {
      expect(await get('//[')).toBe(400);
      expect(await get('/callback')).toBe(400);
      expect(await get('/oauth/callback?state=expected')).toBe(400);
      expect(await get('/favicon.ico')).toBe(404);
      expect(await get('/callback?code=ok&state=expected')).toBe(200);
      await expect(pending).resolves.toMatchObject({ code: 'ok', state: 'expected' });
    } finally {
      server.close();
      await pending.catch(() => {});
    }
  });
});
