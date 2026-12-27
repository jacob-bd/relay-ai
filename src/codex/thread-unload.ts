export const INVALID_THREAD_UNLOAD_DELAY = 'Codex App thread unload delay must be a positive whole number of seconds.';

export function isThreadUnloadDelaySecs(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}
