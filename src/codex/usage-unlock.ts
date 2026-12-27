// Native + Relay desktop launches keep Send usable for Relay models while the signed-in
// ChatGPT plan is out of usage.
//
// The app disables Send for every model when a usage message says `rate_limit.allowed: false`.
// ChatGPT is started with Chromium's private debugging pipe (inherited fds, no network port, no
// file changed) and the copy of that message its window reads is edited to "99% used". Each
// message is judged on its own, so nothing is changed once OpenAI reports usage again.
// OpenAI's servers still enforce the real limit. Per-model limits (`additional_rate_limits`) are
// left alone: the app matches them by model name, and Relay's names always carry a provider prefix.
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { Readable, Writable } from 'node:stream';
import { linuxLaunchEnv } from '../linux-display.js';
import { darwinMainExecutableCandidates, windowsMainExecutableCandidates } from './app-launch.js';

export type UsageUnlockState = 'exhausted' | 'available';

const BINDING = '__relayUsageNote';
/** How often the window compares the clock with the reset time while usage is exhausted. */
const RESET_TICK_MS = 5_000;
/** How long a launch waits for the first window before carrying on. */
const READY_TIMEOUT_MS = 10_000;

export function usageUnlockSupported(platform: NodeJS.Platform = process.platform): boolean {
  return platform === 'darwin' || platform === 'win32' || platform === 'linux';
}

/**
 * Runs inside the ChatGPT window via Function#toString, so it must not reference anything outside itself.
 *
 * Usage arrives two ways, as a `/wham/usage` reply and as a live `usage.snapshot` push; both are
 * decoded with JSON.parse. Hiding the exhausted state also disarms the app's own "check again at
 * the reset time" timer, so this one asks for a refresh then, using the signal the app already
 * reacts to when its window becomes visible.
 */
export function installUsageHook(binding: string, tickMs: number): void {
  const scope = globalThis as any;
  if (scope.location?.protocol !== 'app:' || scope.__relayUsageHook) return;
  scope.__relayUsageHook = true;
  const RETRY_MS = 60_000;
  const RESET_GRACE_MS = 5_000;
  const parse = JSON.parse;
  let last: string | undefined;
  let timer: any;
  let nextCheckAt = 0;
  let lastCheckAt = 0;

  const note = (state: string) => {
    if (state === last) return;
    last = state;
    try { scope[binding]?.(state); } catch { /* reporting only */ }
  };
  const stopWatching = () => {
    if (timer !== undefined) scope.clearInterval(timer);
    timer = undefined;
  };
  // Polling the clock, instead of one long timeout, stays correct across sleep.
  const watchReset = (resetAtMs: number) => {
    nextCheckAt = Math.max(resetAtMs + RESET_GRACE_MS, lastCheckAt + RETRY_MS);
    if (timer !== undefined) return;
    timer = scope.setInterval(() => {
      const now = Date.now();
      if (now < nextCheckAt) return;
      lastCheckAt = now;
      nextCheckAt = now + RETRY_MS;
      scope.dispatchEvent(new scope.Event('visibilitychange'));
    }, tickMs);
  };
  const edit = (usage: any) => {
    const limit = usage.rate_limit;
    if (limit.allowed && limit.limit_reached !== true) {
      stopWatching();
      note('available');
      return;
    }
    let resetAtMs = 0;
    for (const window of [limit.primary_window, limit.secondary_window]) {
      if (!(window?.used_percent >= 100)) continue;
      window.used_percent = 99;
      if (typeof window.reset_at === 'number') resetAtMs = Math.max(resetAtMs, window.reset_at * 1000);
    }
    limit.allowed = true;
    limit.limit_reached = false;
    if ('rate_limit_reached_type' in usage) usage.rate_limit_reached_type = null;
    if ('rate_limit_upsell' in usage) usage.rate_limit_upsell = null;
    if (resetAtMs > 0) watchReset(resetAtMs);
    note('exhausted');
  };
  const visit = (value: any, depth: number) => {
    if (!value || typeof value !== 'object' || depth > 8) return;
    const isUsage = 'rate_limit' in value && 'plan_type' in value && 'user_id' in value;
    if (isUsage && typeof value.rate_limit?.allowed === 'boolean') edit(value);
    else if (isUsage && value.rate_limit === null) note('available'); // a plan without this limit
    else for (const child of Object.values(value)) visit(child, depth + 1);
  };
  JSON.parse = function (text: string, reviver?: any) {
    const value = parse(text, reviver);
    if (typeof text === 'string' && text.includes('"rate_limit"') && text.includes('"plan_type"')) visit(value, 0);
    return value;
  };
}

export interface UsageUnlockSession {
  app: ChildProcess;
  /** False when ChatGPT failed to start or closed before showing a window. */
  ready: Promise<boolean>;
  send: (method: string, params?: object, sessionId?: string) => Promise<any>;
}

export interface UsageUnlockOptions {
  onState?: (state: UsageUnlockState) => void;
  onProblem?: (message: string) => void;
  onWindow?: (sessionId: string) => void;
  args?: string[];
  env?: NodeJS.ProcessEnv;
  tickMs?: number;
}

/** Start ChatGPT and install the hook in each of its windows before any page code runs. */
export function openCodexAppWithUsageUnlock(appPath: string, options: UsageUnlockOptions = {}): UsageUnlockSession {
  // Linux's packaged launcher execs ChatGPT with the original arguments and pipes.
  let candidates = [appPath];
  if (process.platform === 'win32') candidates = windowsMainExecutableCandidates(appPath);
  if (process.platform === 'darwin') candidates = darwinMainExecutableCandidates(appPath);
  const executable = candidates.find(candidate => existsSync(candidate));
  if (!executable) throw new Error(`Could not find the ChatGPT program inside ${appPath}.`);

  // Closing this pipe (for example when Relay exits) also closes ChatGPT.
  const app = spawn(executable, ['--remote-debugging-pipe', ...(options.args ?? [])], {
    env: process.platform === 'linux' ? linuxLaunchEnv(options.env) : options.env ?? process.env,
    detached: true,
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
  });
  const toApp = app.stdio[3] as Writable;
  const fromApp = app.stdio[4] as Readable;
  const source = `(${installUsageHook.toString()})(${JSON.stringify(BINDING)}, ${options.tickMs ?? RESET_TICK_MS})`;
  const waiting = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  let closed = false;
  let nextId = 0;
  let buffer = Buffer.alloc(0);
  let settleReady: (started: boolean) => void = () => {};
  const ready = new Promise<boolean>(resolve => { settleReady = resolve; });
  setTimeout(() => settleReady(true), READY_TIMEOUT_MS).unref();

  const send: UsageUnlockSession['send'] = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    if (closed) return reject(new Error('ChatGPT closed'));
    const id = ++nextId;
    waiting.set(id, { resolve, reject });
    toApp.write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
  });
  const problem = (error: unknown) => {
    if (!closed) options.onProblem?.(error instanceof Error ? error.message : String(error));
  };

  // A paused window only answers once resumed, so queue everything in order without waiting.
  const prepareWindow = async (sessionId: string) => {
    await Promise.all([
      send('Page.enable', {}, sessionId),
      send('Runtime.enable', {}, sessionId),
      send('Runtime.addBinding', { name: BINDING }, sessionId),
      send('Page.addScriptToEvaluateOnNewDocument', { source }, sessionId),
      send('Runtime.evaluate', { expression: source }, sessionId),
      send('Runtime.runIfWaitingForDebugger', {}, sessionId),
    ]);
    settleReady(true);
    options.onWindow?.(sessionId);
  };

  const receive = (message: any) => {
    if (message.id) {
      const pending = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) pending?.reject(new Error(message.error.message));
      else pending?.resolve(message.result);
    } else if (message.method === 'Target.attachedToTarget') {
      prepareWindow(message.params.sessionId).catch(problem);
    } else if (message.method === 'Runtime.bindingCalled' && message.params.name === BINDING) {
      options.onState?.(message.params.payload);
    }
  };
  fromApp.on('data', (chunk: Buffer) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (let end = buffer.indexOf(0); end >= 0; end = buffer.indexOf(0)) {
      const text = buffer.subarray(0, end).toString('utf8');
      buffer = buffer.subarray(end + 1);
      receive(JSON.parse(text));
    }
  });
  const finish = () => {
    closed = true;
    settleReady(false);
    for (const { reject } of waiting.values()) reject(new Error('ChatGPT closed'));
    waiting.clear();
  };
  toApp.on('error', () => {});
  fromApp.on('error', () => {});
  app.once('exit', finish);
  app.once('error', error => { problem(error); finish(); });

  send('Target.setAutoAttach', {
    autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: 'page' }],
  }).catch(problem);
  return { app, ready, send };
}
