import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';
import { installUsageHook, usageUnlockSupported } from '../src/codex/usage-unlock.js';

const RESET = 1_800_000_000; // seconds

function usage(overrides: Record<string, unknown> = {}) {
  return {
    user_id: 'u', account_id: 'a', plan_type: 'plus',
    rate_limit: {
      allowed: false, limit_reached: true,
      primary_window: { used_percent: 8, reset_at: RESET - 9000 },
      secondary_window: { used_percent: 100, reset_at: RESET },
    },
    additional_rate_limits: [{ limit_name: 'other', rate_limit: { allowed: false } }],
    rate_limit_reached_type: { type: 'rate_limit_reached' },
    rate_limit_upsell: { banner_type: 'x' },
    ...overrides,
  };
}
const available = usage({ rate_limit: { allowed: true, limit_reached: false, primary_window: { used_percent: 100 } } });

/** Run the hook the way the app does: from its source text, in a separate global scope. */
function windowWithHook(protocol = 'app:') {
  const clock = { now: (RESET - 600) * 1000 };
  const states: string[] = [];
  const ticks = new Map<number, () => void>();
  const refresh = vi.fn();
  const scope: any = {
    location: { protocol },
    note: (state: string) => states.push(state),
    Event: class { constructor(readonly type: string) {} },
    dispatchEvent: (event: { type: string }) => refresh(event.type),
    setInterval: (fn: () => void) => { ticks.set(ticks.size + 1, fn); return ticks.size; },
    clearInterval: (id: number) => ticks.delete(id),
    Date: { now: () => clock.now },
  };
  runInNewContext(`(${installUsageHook.toString()})("note", 5000)`, scope);
  const decode = (value: unknown) => {
    scope.text = JSON.stringify(value);
    return JSON.parse(runInNewContext('JSON.stringify(JSON.parse(text))', scope));
  };
  const tickAt = (seconds: number) => { clock.now = seconds * 1000; for (const tick of [...ticks.values()]) tick(); };
  return { decode, tickAt, refresh, states, ticks };
}

describe('codex usage unlock hook', () => {
  it('shows an exhausted usage reply as 99% and changes nothing else', () => {
    const { decode, states } = windowWithHook();
    const expected = usage({ rate_limit_reached_type: null, rate_limit_upsell: null });
    expected.rate_limit = {
      allowed: true, limit_reached: false,
      primary_window: { used_percent: 8, reset_at: RESET - 9000 },
      secondary_window: { used_percent: 99, reset_at: RESET },
    };
    expect(decode(usage())).toEqual(expected);
    expect(states).toEqual(['exhausted']);
  });

  it('covers the live usage push for every client', () => {
    const { decode } = windowWithHook();
    const [message] = decode([{ type: 'message', payload: { type: 'usage.snapshot', payload: { sequence: 1, usage_by_client: { electron: usage(), browser: usage() } } } }]);
    const { sequence, usage_by_client: clients } = message.payload.payload;
    expect(sequence).toBe(1);
    expect([clients.electron.rate_limit.allowed, clients.browser.rate_limit.allowed]).toEqual([true, true]);
  });

  it('leaves usage alone once OpenAI allows it again', () => {
    const { decode, states, ticks } = windowWithHook();
    decode(usage());
    expect(ticks.size).toBe(1);
    expect(decode(available)).toEqual(available);
    expect(states).toEqual(['exhausted', 'available']);
    expect(ticks.size).toBe(0);
  });

  it('asks for a refresh just after the reset, then at most once a minute until it clears', () => {
    const { decode, tickAt, refresh } = windowWithHook();
    decode(usage());
    tickAt(RESET - 1);
    expect(refresh).not.toHaveBeenCalled();
    tickAt(RESET + 6);
    expect(refresh).toHaveBeenCalledWith('visibilitychange');
    decode(usage()); // OpenAI is late: still exhausted, reset time in the past
    tickAt(RESET + 30);
    expect(refresh).toHaveBeenCalledTimes(1);
    tickAt(RESET + 70);
    expect(refresh).toHaveBeenCalledTimes(2);
    decode(available);
    tickAt(RESET + 500);
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it('waits for the later reset when both limits are used up', () => {
    const { decode, tickAt, refresh } = windowWithHook();
    const both = usage();
    both.rate_limit.primary_window.used_percent = 100;
    decode(both);
    tickAt(RESET - 100);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('recognises a plan that reports no limit, without changing it', () => {
    const { decode, states } = windowWithHook();
    const unlimited = usage({ rate_limit: null });
    expect(decode(unlimited)).toEqual(unlimited);
    expect(states).toEqual(['available']);
  });

  it('ignores unrelated data and pages outside the app', () => {
    const unrelated = { text: '"rate_limit" "plan_type"', rate_limit: { allowed: false }, plan_type: 'x' };
    expect(windowWithHook().decode(unrelated)).toEqual(unrelated);
    expect(windowWithHook('https:').decode(usage())).toEqual(usage());
  });

  it('supports all three desktop platforms', () => {
    expect((['darwin', 'win32', 'linux', 'freebsd'] as const).map(usageUnlockSupported)).toEqual([true, true, true, false]);
  });
});
