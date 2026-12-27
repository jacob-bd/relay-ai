// Opt-in: starts a throwaway, signed-out copy of the installed ChatGPT desktop app.
//   npm run test:live:usage-unlock
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { findCodexApp } from '../src/codex/app-launch.js';
import { openCodexAppWithUsageUnlock, usageUnlockSupported } from '../src/codex/usage-unlock.js';

const enabled = usageUnlockSupported() && (
  process.env['npm_lifecycle_event'] === 'test:live:usage-unlock' || process.env['CODEX_USAGE_UNLOCK_LIVE'] === '1'
);
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

describe.skipIf(!enabled)('codex usage unlock in the real app', () => {
  it('edits exhausted usage, then refreshes at the reset time', async () => {
    const appPath = findCodexApp();
    if (!appPath) throw new Error('Install ChatGPT Desktop to run the usage test.');
    const home = mkdtempSync(join(tmpdir(), 'relay-usage-live-'));
    for (const name of ['codex', 'data']) mkdirSync(join(home, name));
    const windows: string[] = [];
    const states: string[] = [];
    const { app, ready, send } = openCodexAppWithUsageUnlock(appPath, {
      tickMs: 200,
      args: [`--user-data-dir=${join(home, 'data')}`],
      env: {
        ...process.env, CODEX_HOME: join(home, 'codex'), CODEX_ELECTRON_USER_DATA_PATH: join(home, 'data'),
        CODEX_ELECTRON_START_IN_BACKGROUND: '1', CODEX_ELECTRON_DISABLE_QUIT_CONFIRMATION: '1',
      },
      onState: state => states.push(state),
      onWindow: id => windows.push(id),
    });
    const exited = new Promise(resolve => app.once('close', resolve));
    const expression = `(async () => {
      const body = globalThis.__relayUsageHook ? document.body?.innerText.trim() : '';
      if (!body) return null;
      let refreshed = 0;
      addEventListener('visibilitychange', () => { refreshed += 1; });
      const usage = allowed => JSON.stringify({ user_id: 'u', plan_type: 'plus', rate_limit: { allowed,
        primary_window: { used_percent: allowed ? 0 : 100, reset_at: Math.floor(Date.now() / 1000) - 4 } } });
      const read = async text => JSON.parse(await new Response(new Response(text).body).text()).rate_limit;
      const out = await read(usage(false));
      await new Promise(resolve => setTimeout(resolve, 2500));
      const ok = await read(usage(true));
      return { allowed: out.allowed, used: out.primary_window.used_percent, refreshed, okUsed: ok.primary_window.used_percent };
    })()`;
    try {
      expect(await ready).toBe(true);
      // A fresh Windows profile can spend over 30 seconds initializing the sign-in screen.
      const deadline = Date.now() + 75_000;
      let result: any = null;
      while (Date.now() < deadline && !result && app.exitCode === null && app.signalCode === null) {
        await sleep(500);
        for (const id of windows) {
          const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, id).catch(() => null);
          result = reply?.result?.value ?? null;
          if (result) break;
        }
      }
      expect(result).toEqual({ allowed: true, used: 99, refreshed: 1, okUsed: 0 });
      expect(states).toEqual(['exhausted', 'available']);
    } finally {
      app.kill();
      await Promise.race([exited, sleep(5000).then(() => app.kill('SIGKILL'))]);
      await sleep(500);
      rmSync(home, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }, 110_000);
});
