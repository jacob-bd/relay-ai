// Claude auto-inclusion for the shared free pool.
//
// The pool is opt-in (freePool.enabled). When enabled and at least one saved
// member is servable for Claude right now, Relay Free Pool is added to the
// normal Claude Relay catalog alongside the launched model and favorites. Every
// gate here mirrors prepareClaudePoolRoutes so the advertised model is one a
// request can actually route to. With no servable member this returns undefined
// and the launch is the ordinary one.

import type { FreePoolPreferences, LocalProvider, UserPreferences } from '../types.js';
import { currentCatalogReceipts, poolCatalogEntry } from './catalog.js';
import { prepareClaudePoolRoutes } from './claude-prepare.js';
import { ClaudePoolRuntime } from './claude-runtime.js';
import { PoolHealthStore } from './health.js';
import { parseFreePool } from './membership.js';

export interface ClaudeAutoPool {
  pool: FreePoolPreferences;
  displayName: string;
  contextWindow: number;
  runtime: ClaudePoolRuntime;
}

/**
 * Build the pool descriptor for a Claude launch, or undefined when the opt-in
 * pool cannot serve this launch. Never throws on a malformed saved value; the
 * ordinary launch must stay available.
 */
export function prepareClaudeAutoPool(
  prefs: Pick<UserPreferences, 'freePool'> | undefined,
  providers: readonly LocalProvider[],
  now = Date.now(),
  options: { force?: boolean } = {},
): ClaudeAutoPool | undefined {
  let pool: FreePoolPreferences;
  try {
    pool = parseFreePool(prefs?.freePool);
  } catch {
    return undefined;
  }
  if ((!options.force && pool.enabled !== true) || pool.members.length === 0) return undefined;
  const receipts = currentCatalogReceipts(pool, providers, 'claude', now);
  const entry = poolCatalogEntry(pool, receipts, 'claude', now);
  if (!entry) return undefined;

  const health = new PoolHealthStore();
  const runtime = new ClaudePoolRuntime(pool, (body, signal, sessionId, onSkip) => prepareClaudePoolRoutes({
    pool, providers, receipts, body, signal, sessionId, health, onSkip,
  }));
  return { pool, displayName: entry.display_name, contextWindow: entry.context_window, runtime };
}
