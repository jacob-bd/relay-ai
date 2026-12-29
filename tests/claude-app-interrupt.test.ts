import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { launchOrRestartClaudeApp } from '../src/claude-desktop/app-launch.js';

// Exercise the actual restart sequence without discovering or touching a real app.
const { exec, confirm } = vi.hoisted(() => ({ exec: vi.fn(() => 'true'), confirm: vi.fn(async () => true) }));
vi.mock('node:child_process', () => ({ execSync: exec, spawn: vi.fn() }));
vi.mock('node:fs', () => ({ existsSync: () => true }));
vi.mock('@clack/prompts', () => ({ confirm, isCancel: () => false, log: { info: vi.fn() } }));
const platform = process.platform;
beforeEach(() => {
  Object.defineProperty(process, 'platform', { value: 'darwin' });
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
  Object.defineProperty(process, 'platform', { value: platform });
});

it.each([0, 300, 5400])('does not quit or reopen Desktop after cancellation at %d ms', async ms => {
  const controller = new AbortController();
  const launching = launchOrRestartClaudeApp(undefined, controller.signal);
  if (ms) await vi.advanceTimersByTimeAsync(ms);
  expect(confirm).toHaveBeenCalledOnce();
  const before = exec.mock.calls.length;
  controller.abort();
  await vi.runAllTimersAsync();
  await launching;
  expect(exec).toHaveBeenCalledTimes(before);
});
