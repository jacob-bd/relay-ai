import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const app = vi.hoisted(() => ({ running: false, home: '', opensWindow: true, openNormally: vi.fn(), start: vi.fn() }));
vi.mock('../src/codex/app-launch.js', async original => ({
  ...(await original<typeof import('../src/codex/app-launch.js')>()),
  isCodexAppRunning: () => app.running,
  openCodexApp: app.openNormally,
  launchOrRestartCodexApp: async (_prompt: unknown, _yes: unknown, openAt: (path: string) => void) => {
    if (app.opensWindow) openAt('/Applications/ChatGPT.app');
  },
}));
vi.mock('../src/codex/usage-unlock.js', async original => ({
  ...(await original<typeof import('../src/codex/usage-unlock.js')>()),
  openCodexAppWithUsageUnlock: app.start,
}));
vi.mock('../src/codex/app-session.js', async original => ({
  ...(await original<typeof import('../src/codex/app-session.js')>()),
  getCodexConfigPath: () => join(app.home, 'config.toml'),
}));
const { launchCodexAppKeepingSend } = await import('../src/codex-app.js');

describe('Native + Relay launch that keeps Send available', () => {
  let output: string;
  const started = (ready: boolean) => ({ app: { exitCode: null, signalCode: null }, ready: Promise.resolve(ready), send: vi.fn() });
  const signIn = (mode: string) => writeFileSync(join(app.home, 'auth.json'), JSON.stringify({ auth_mode: mode }));

  beforeEach(() => {
    vi.useFakeTimers();
    app.home = mkdtempSync(join(tmpdir(), 'relay-keep-send-'));
    app.running = false;
    app.opensWindow = true;
    app.openNormally.mockReset();
    app.start.mockReset().mockReturnValue(started(true));
    output = '';
    vi.spyOn(process.stdout, 'write').mockImplementation(chunk => { output += String(chunk); return true; });
    vi.spyOn(console, 'log').mockImplementation(text => { output += `${text}\n`; });
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    rmSync(app.home, { recursive: true, force: true });
  });

  it('reports running out and recovering once each, and is quiet while usage is available', async () => {
    await launchCodexAppKeepingSend(true);
    const { onState } = app.start.mock.calls[0]![1];
    output = '';
    onState('available');
    expect(output).toBe('');
    for (const state of ['exhausted', 'exhausted', 'available', 'available']) onState(state);
    expect(output.match(/out of usage/g)).toHaveLength(1);
    expect(output.match(/available again/g)).toHaveLength(1);
    expect(app.openNormally).not.toHaveBeenCalled();
  });

  it('opens ChatGPT normally when it cannot be started this way', async () => {
    app.start.mockImplementation(() => { throw new Error('missing program'); });
    await launchCodexAppKeepingSend(true);
    expect(app.openNormally).toHaveBeenCalledTimes(1);
    expect(output).toContain('Opened ChatGPT normally');
  });

  it('opens ChatGPT normally when it closes before showing a window, but never twice', async () => {
    app.start.mockReturnValue(started(false));
    await launchCodexAppKeepingSend(true);
    expect(app.openNormally).toHaveBeenCalledTimes(1);
    app.running = true;
    await launchCodexAppKeepingSend(true);
    expect(app.openNormally).toHaveBeenCalledTimes(1);
  });

  it('says so when ChatGPT was left running', async () => {
    app.opensWindow = false;
    await launchCodexAppKeepingSend();
    expect(output).toContain('Relay did not start this ChatGPT window');
    expect(app.openNormally).not.toHaveBeenCalled();
  });

  it.each([
    ['warns when a signed-in app never reports usage', 'chatgpt', false, true],
    ['stays quiet once usage was read', 'chatgpt', true, false],
    ['stays quiet when signed in with an API key', 'apikey', false, false],
  ])('%s', async (_name, mode, reported, warns) => {
    signIn(mode);
    await launchCodexAppKeepingSend(true);
    if (reported) app.start.mock.calls[0]![1].onState('available');
    vi.advanceTimersByTime(121_000);
    expect(output.includes("hasn't been able to read")).toBe(warns);
  });
});
