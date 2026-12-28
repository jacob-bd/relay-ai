import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
  clearDisabledPoolMember,
  clearPoolMemberHealth,
  disabledPoolMembers,
  memberEndpointRevision,
  recordTestPoolFailure,
  warnDisabledPoolMembers,
} from './disabled.js';
import { poolView, verifyUiPoolMember, invalidateUiPoolMember, recordUiPoolTestFailure } from '../ui/pool-api.js';
import { setModelHidden, setContextWindowOverride } from '../registry/crud.js';
import { modelTestGuard, recordCompletedTest } from '../registry/test-state.js';
import { loadRegistry } from '../registry/io.js';
import pc from 'picocolors';
import { loadPreferences, savePreferences } from '../config.js';
import { fetchPoolCatalog } from './verify.js';
import { resolveLocalProviderApiKey } from '../provider-catalog.js';
import { createLanguageModel, effortProviderOptions } from '../provider-factory.js';
import { providerRefreshToken } from '../provider-runtime.js';
import type { FavoriteModel, FreePoolPreferences, LocalProvider, PoolCapabilityReceipt } from '../types.js';
import { addFreePoolMember, memberUnchanged, parseFreePool, removeFreePoolMember, sameMember } from './membership.js';
import { parsePoolReceipt } from './capabilities.js';
import { probePoolModel, probePoolEffort } from './probe.js';
import { verifyPoolMember } from './enroll.js';
import { poolProviderHeaders } from './session-id.js';
import { clearForceFail, DEFAULT_FORCE_FAIL_MINUTES, readForceFailState, setForceFail } from './force-fail.js';
import { followPoolActivity, formatPoolCurrentLine, formatPoolEventLines, formatPoolRequestLines, groupPoolActivity, PoolEventFilter, PoolRequestGrouper, readPoolActivity, summarizePoolEvents } from './activity.js';

export const poolHelpText = [
  'Usage: relay-ai pool <command>   (experimental: tested with Claude Code first)',
  '  list                         Saved membership and receipts (no tests)',
  '  fail [--minutes N]           Test failover: fail whichever model answered last (repeat to fail the next one too)',
  '  force-fail <provider/model>... [--minutes N] | off   Test failover: make members fail (default 10 min), no request is sent to them',
  '  log [count] [-f|--follow] [-v|--verbose]   Current model, plus a line only when something happens (failure, failover, switch); -f keeps watching; -v shows every request',
  '  candidates [--search text] [--min-context tokens]  Free models, providers and total (no tests)',
  '  status                       Readiness, context, provider names and effort settings (no tests)',
  '  enable | disable             Add/remove Relay Free Pool in launched tool catalogs',
  '  add <provider> <model>        Save a member without testing; independent of favorites',
  '  remove <provider> <model>     Remove a member',
  '  move <provider> <model> <up|down>  Change routing priority',
  '  test <provider> <model>       1 request, max 1024 output tokens, no retries; response + tools',
  '  context <provider> <model>    Optional context measurement: 1 extra request',
  '  context <provider> <model> <tokens|reset>  Set/reset context without inference',
  '  reasoning <provider> <model>  Optional: up to 5 requests, no retries',
  '  hide | unhide <provider> <model>  Change provider-list visibility',
  '  effort <auto|low|medium|high>  Choose pool effort',
  '  verify [--all] [--reasoning]  Bulk check saved members (default skips Ready; --all retests Ready without dropping receipts on transient errors)',
  '  clean [--disabled] [--unavailable] [--dry-run]  Remove disabled (default) and/or unavailable pool members',
  'Adding, enabling, refreshing the UI list, and launching never run tests.',
  'A saved Test result stays valid until the endpoint changes or the member is removed; it does not expire with time.',
  'Context requests may consume quota even when rejected. Reasoning adds up to 4 checks.',
  'See docs/FREE_POOL.md for UI/CLI equivalents and quota costs.',
].join(String.fromCharCode(10));

function traceProbeFailure(label: string): (error: unknown) => void {
  return error => {
    if (process.env.RELAY_AI_TRACE !== '1') return;
    const detail = error instanceof Error ? error.message : String(error);
    console.error(pc.dim('[pool] ' + label + ': ' + detail));
  };
}

/** Receipts are cache data: discard corruption without losing a successful verification. */
export function validPoolReceipts(receipts: readonly PoolCapabilityReceipt[]) {
  const valid: PoolCapabilityReceipt[] = [];
  const seen = new Set<string>();
  let discarded = 0;
  for (const raw of receipts) {
    const receipt = parsePoolReceipt(raw);
    if (!receipt) {
      discarded++;
      continue;
    }
    const key = JSON.stringify([receipt.member.providerId, receipt.member.modelId, receipt.endpointRevision]);
    if (seen.has(key)) {
      discarded++;
      continue;
    }
    seen.add(key);
    valid.push(receipt);
  }
  return { receipts: valid, discarded };
}

type ReceiptChange = {
  member: FavoriteModel;
  revision?: string;
  sameTest: ReturnType<typeof modelTestGuard>['canVerify'];
  receipt?: PoolCapabilityReceipt;
};

function saveVerificationChanges(initial: FreePoolPreferences, changes: ReceiptChange[]): number {
  if (!changes.length) return 0;
  // A later probe or health write may have yielded to another editor. Read and save without awaiting.
  const current = loadPreferences().freePool;
  if (!current) return 0;
  const latest = loadRegistry(undefined, { persist: false }).providers;
  const accepted = changes.filter(({ member, revision, sameTest }) =>
    memberUnchanged(member, initial, current) && sameTest(revision, latest));
  if (!accepted.length) return 0;
  const receipts = current.receipts.filter(item => !accepted.some(({ member }) => sameMember(item.member, member)));
  for (const { receipt } of accepted) if (receipt) receipts.push(receipt);
  const checked = validPoolReceipts(receipts);
  savePreferences({ freePool: { ...current, receipts: checked.receipts } });
  if (checked.discarded > 0) {
    console.log(pc.yellow('Discarded ' + checked.discarded + ' invalid or duplicate receipt(s).'));
  }
  return accepted.filter(change => change.receipt && checked.receipts.some(r => sameMember(r.member, change.member))).length;
}

async function removeMembers(current: FreePoolPreferences, members: FavoriteModel[], providers: LocalProvider[]): Promise<void> {
  savePreferences({ freePool: members.reduce(removeFreePoolMember, current) });
  for (const member of members) await clearPoolMemberHealth(member, providers, current.receipts);
}

export async function runPoolCommand(args: string[]): Promise<number> {
  try {
    const pool = parseFreePool(loadPreferences().freePool);
    const [action = 'list', first, second] = args;
    if (action === '--help' || action === '-h') { console.log(poolHelpText); return 0; }
    if (action === 'candidates' || (action === 'status' && args.length === 1)) {
      const catalogForView = await fetchPoolCatalog();
      const view = poolView(catalogForView, pool, await disabledPoolMembers(catalogForView, pool));
      let search = ''; let minContext = 0;
      for (let i = 1; i < args.length; i += 2) {
        if (!args[i + 1]) throw new Error(poolHelpText);
        if (args[i] === '--search') search = args[i + 1].toLowerCase();
        else if (args[i] === '--min-context') {
          minContext = Number(args[i + 1]);
          if (!Number.isSafeInteger(minContext) || minContext < 0) throw new Error('Use a nonnegative context size');
        } else throw new Error(poolHelpText);
      }
      const models = view.candidates.filter(model =>
        (!search || [model.name, model.modelId, model.providerName, model.providerId].join(' ').toLowerCase().includes(search))
        && (model.contextWindow ?? 0) >= minContext);
      console.log(JSON.stringify(action === 'candidates'
        ? { total: view.candidates.length, shown: models.length, models } : view, null, 2));
      return 0;
    }
    if (['test', 'context', 'reasoning', 'hide', 'unhide'].includes(action) && first && second) {
      if (args.length !== 3 && !(action === 'context' && args.length === 4)) throw new Error(poolHelpText);
      if (action === 'hide' || action === 'unhide') {
        const result = setModelHidden(first, second, action === 'hide');
        if (!result.ok) throw new Error(result.error);
        console.log(JSON.stringify(result)); return 0;
      }
      const { testModel, checkContextWindow } = await import('../test-model.js');
      if (action === 'context') {
        if (args.length === 4) {
          const value = args[3] === 'reset' ? null : Number(args[3]);
          if (value !== null && (!Number.isSafeInteger(value) || value <= 0)) throw new Error('Use a positive token count or reset');
          const result = setContextWindowOverride(first, second, value, 'user');
          if (!result.ok) throw new Error(result.error);
          console.log(JSON.stringify(result)); return 0;
        }
        console.log('Context measurement: 1 extra request; may consume quota even if rejected.');
        console.log(JSON.stringify(await checkContextWindow(first, second))); return 0;
      }
      const signal = new AbortController().signal;
      if (action === 'reasoning') {
        console.log('Optional reasoning test: up to 5 requests, no retries.');
        const result = await verifyUiPoolMember(first, second, signal, { reasoning: true });
        console.log(JSON.stringify(result ?? { ok: false, reason: 'not-eligible' }));
        return result?.ok ? 0 : 1;
      }
      console.log('Test: 1 request, up to 1024 output tokens, no retries.');
      const startedAt = Date.now();
      const member = { providerId: first, modelId: second };
      const guard = modelTestGuard(member);
      const result = await testModel(first, second, signal);
      const current = result.ok && result.toolsPassed ? guard.canProbe : guard.canRecord;
      if (result.poolFailure?.kind === 'canceled' || !current() || !memberUnchanged(member, pool, loadPreferences().freePool)) {
        console.log(JSON.stringify(result));
        return result.ok ? 0 : 1;
      }
      recordCompletedTest(member, result);
      if (!result.ok) {
        invalidateUiPoolMember(first, second);
        if (result.poolFailure) await recordUiPoolTestFailure(first, second, result.poolFailure);
      }
      const readiness = result.ok ? await verifyUiPoolMember(first, second, signal, {
        initial: pool, startedAt,
        evidence: { text: 'passed', tools: result.toolsPassed ? 'passed' : 'failed' },
      }) : undefined;
      console.log(JSON.stringify({ ...result, ...(readiness ? { pool: readiness } : {}) }));
      return result.ok ? 0 : 1;
    }
    if (action === 'fail') {
      // Generic form: no names. Fail the member that answered most recently, adding to anything already forced.
      const rest = args.slice(1);
      let minutes = DEFAULT_FORCE_FAIL_MINUTES;
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '--minutes') minutes = Number(rest[++i]);
        else throw new Error(poolHelpText);
      }
      const last = readPoolActivity(200).find(entry => entry.event === 'served');
      if (!last) throw new Error('No pool request has been answered yet. Send a message through Relay Free Pool first.');
      const target = `${last.providerId}/${last.modelId}`;
      const already = readForceFailState()?.members ?? [];
      if (already.includes(target)) {
        console.log(`${target} is already being forced to fail. Send a message so the next member answers, then run this again.`);
        return 0;
      }
      const state = setForceFail([...already, target], minutes);
      console.log(`Failing ${target}${already.length ? ` (already failing: ${already.join(', ')})` : ''}.`);
      console.log(`Active until ${new Date(state.expiresAt).toLocaleTimeString()}. Send a message in your session and watch: relay-ai pool log -f`);
      console.log('Run again to fail whichever member answers next; clear with: relay-ai pool force-fail off');
      return 0;
    }
    if (action === 'force-fail') {
      const rest = args.slice(1);
      if (rest.length === 0) {
        const state = readForceFailState();
        console.log(state
          ? `Forcing failures on: ${state.members.join(', ')} (until ${new Date(state.expiresAt).toLocaleTimeString()})`
          : 'No forced failures active.');
        return 0;
      }
      if (rest.length === 1 && ['off', 'clear', 'stop'].includes(rest[0]!)) {
        clearForceFail();
        console.log('Forced failures cleared. The pool behaves normally again.');
        return 0;
      }
      let minutes = DEFAULT_FORCE_FAIL_MINUTES;
      const members: string[] = [];
      for (let i = 0; i < rest.length; i++) {
        if (rest[i] === '--minutes') { minutes = Number(rest[++i]); continue; }
        if (!rest[i]!.includes('/')) throw new Error('Use provider/model, for example: kilo/reflection/beam-free');
        members.push(rest[i]!);
      }
      if (members.length === 0) throw new Error(poolHelpText);
      const state = setForceFail(members, minutes);
      console.log(`Forcing failures on: ${state.members.join(', ')}`);
      console.log(`They fail before any request is sent, until ${new Date(state.expiresAt).toLocaleTimeString()} (or run: relay-ai pool force-fail off).`);
      console.log('Send a message in a session started on the latest build and watch: relay-ai pool log -f');
      return 0;
    }
    if (action === 'log' && args.length <= 4) {
      const rest = args.slice(1);
      const follow = rest.includes('-f') || rest.includes('--follow');
      const verbose = rest.includes('-v') || rest.includes('--verbose');
      const countArg = rest.find(arg => !arg.startsWith('-'));
      if (rest.some(arg => arg.startsWith('-') && !['-f', '--follow', '-v', '--verbose'].includes(arg))) throw new Error(poolHelpText);
      const count = countArg === undefined ? 20 : Math.min(200, Math.max(1, Number(countArg) || 20));
      // A disabled member would otherwise only show up as a skip, and only when it outranks the answering one.
      try { await warnDisabledPoolMembers(await fetchPoolCatalog(), pool); } catch { /* the log must still print */ }
      // Finished requests, oldest first (several can run at once, so lines are grouped by request).
      const all = groupPoolActivity([...readPoolActivity(Math.max(count * 40, 400))].reverse());
      if (!follow) {
        if (all.length === 0) { console.log('No pool requests recorded yet.'); return 0; }
        if (verbose) {
          for (const r of all.slice(-count).reverse()) console.log(formatPoolRequestLines(r));
          return 0;
        }
        const state = summarizePoolEvents(all);
        console.log(formatPoolCurrentLine(state));
        if (state.events.length === 0) console.log(pc.dim('No failures or failovers recorded. Use -v to see every request.'));
        for (const block of state.events.slice(-count).reverse()) console.log(formatPoolEventLines(block));
        return 0;
      }
      // Follow: current state first, then new lines as they happen (oldest first so they continue the list).
      const filter = new PoolEventFilter();
      for (const r of all) filter.push(r);
      console.log(formatPoolCurrentLine({ current: filter.current, since: filter.since, quiet: filter.quiet }));
      console.log(pc.dim(verbose
        ? 'Watching: one line per request. Ctrl+C to stop.'
        : 'Watching: a line appears only when something happens (failure, failover, switch). Use -v for every request. Ctrl+C to stop.'));
      const controller = new AbortController();
      process.once('SIGINT', () => controller.abort());
      process.once('SIGTERM', () => controller.abort());
      const grouper = new PoolRequestGrouper();
      await followPoolActivity(e => {
        const done = grouper.add(e);
        if (!done) return;
        if (verbose) { console.log(formatPoolRequestLines(done)); return; }
        const block = filter.push(done);
        if (block) console.log(formatPoolEventLines(block));
      }, controller.signal);
      return 0;
    }
    if (action === 'list' && args.length <= 1) {
      console.log(JSON.stringify(pool, null, 2));
      return 0;
    }
    if (action === 'clean') {
      const rest = args.slice(1);
      let includeDisabled = false;
      let includeUnavailable = false;
      let dryRun = false;
      for (const flag of rest) {
        if (flag === '--disabled') includeDisabled = true;
        else if (flag === '--unavailable') includeUnavailable = true;
        else if (flag === '--dry-run') dryRun = true;
        else throw new Error(poolHelpText);
      }
      if (!includeDisabled && !includeUnavailable) includeDisabled = true;
      const providers = await fetchPoolCatalog();
      const disabledNow = await disabledPoolMembers(providers, pool);
      const view = poolView(providers, pool, disabledNow);
      const current = parseFreePool(loadPreferences().freePool);
      const victims = view.members.filter(m =>
        ((includeDisabled && m.status === 'Disabled') || (includeUnavailable && m.status === 'Unavailable'))
        && memberUnchanged(m, pool, current));
      if (victims.length === 0) {
        console.log('No matching pool members to remove.');
        return 0;
      }
      for (const victim of victims) {
        console.log((dryRun ? pc.yellow('would remove') : pc.red('removed')) + '  '
          + victim.providerId + ' / ' + victim.modelId + '  ' + pc.dim(victim.status + (victim.reason ? ': ' + victim.reason : '')));
      }
      if (dryRun) {
        console.log(pc.dim(`Dry run: ${victims.length} member(s) would be removed.`));
        return 0;
      }
      await removeMembers(current, victims, providers);
      console.log(`Removed ${victims.length} pool member(s).`);
      return 0;
    }
    if (action === 'verify') {
      const rest = args.slice(1);
      let includeAll = false;
      let checkReasoning = false;
      for (const flag of rest) {
        if (flag === '--all') includeAll = true;
        else if (flag === '--reasoning') checkReasoning = true;
        else throw new Error(poolHelpText);
      }
      if (pool.members.length === 0) throw new Error('Add pool members before verifying.');
      const initialProviders = loadRegistry(undefined, { persist: false }).providers;
      const providers = await fetchPoolCatalog();
      const controller = new AbortController();
      const onSignal = () => controller.abort();
      process.once('SIGINT', onSignal);
      process.once('SIGTERM', onSignal);
      const changes: ReceiptChange[] = [];
      // A disabled member looks Ready from its receipt alone; it must be tested again to come back.
      const disabledNow = await disabledPoolMembers(providers, pool);
      const initialView = poolView(providers, pool, disabledNow);
      const statusByKey = new Map(initialView.members.map(item => [item.providerId + '/' + item.modelId, item]));
      const rateLimitedProviders = new Set<string>();
      let passed = 0;
      let disabledCount = 0;
      let unavailableCount = 0;
      let transientCount = 0;
      let failed = 0;
      console.log('Explicit bulk test: up to ' + pool.members.length * (checkReasoning ? 5 : 1) + ' requests'
        + (includeAll || checkReasoning ? ' (retesting all eligible members).' : '; Ready members are skipped (use --all to retest them).'));
      try {
        for (const member of pool.members) {
          if (controller.signal.aborted) break;
          const key = member.providerId + '/' + member.modelId;
          const viewEntry = statusByKey.get(key);
          if (viewEntry?.status === 'Unavailable') {
            unavailableCount++;
            console.log(pc.red('unavailable') + '  ' + member.providerId + ' / ' + member.modelId + '  ' + pc.dim(viewEntry.reason ?? 'Model is unavailable or hidden'));
            continue;
          }
          const wasReady = viewEntry?.status === 'Ready';
          if (wasReady && !includeAll && !checkReasoning) continue;
          if (rateLimitedProviders.has(member.providerId)) {
            transientCount++;
            console.log(pc.yellow('skipped ') + '  ' + member.providerId + ' / ' + member.modelId + '  ' + pc.dim('provider rate-limited earlier in this run'));
            continue;
          }
          const foundProvider = providers.find(item => item.id === member.providerId);
          const foundModel = foundProvider?.models.find(item => item.id === member.modelId);
          const startedAt = Date.now();
          const revision = memberEndpointRevision(providers, member);
          const guard = modelTestGuard(member, initialProviders);
          const sameTest = guard.canVerify;
          const current = () => !controller.signal.aborted && sameTest(revision)
            && memberUnchanged(member, pool, loadPreferences().freePool);
          if (!current()) {
            failed++;
            console.log(pc.yellow('skipped ') + '  ' + member.providerId + ' / ' + member.modelId + '  pool member changed');
            continue;
          }
          const result = await verifyPoolMember(member, providers, controller.signal, {
            current,
            resolveKey: resolveLocalProviderApiKey,
            createModel: (provider, model, apiKey) => createLanguageModel({
              npm: model.npm!, modelId: model.upstreamModelId,
              apiKey, baseURL: model.apiBaseUrl, providerId: provider.id,
              authType: provider.authType, oauthAccountId: provider.oauthAccountId,
              providerData: provider.providerData,
              headers: poolProviderHeaders(provider, model, `relay-pool-verify-${randomUUID()}`),
              sessionId: `relay-pool-verify-${randomUUID()}`,
              refreshToken: providerRefreshToken(provider.id, provider.authType, provider.authRef),
            }),
            probe: (languageModel, sig) => probePoolModel(
              languageModel,
              sig,
              20_000,
              traceProbeFailure(member.providerId + '/' + member.modelId + ' probe'),
            ),
            probeEffort: checkReasoning && foundProvider && foundModel
              ? (languageModel, level) => probePoolEffort(
                languageModel,
                effortProviderOptions(foundModel.npm!, level, foundModel.upstreamModelId, {
                  ...foundModel, providerId: foundProvider.id, apiBaseUrl: foundModel.apiBaseUrl,
                }) as never,
                controller.signal,
                20_000,
                traceProbeFailure(member.providerId + '/' + member.modelId + ' effort ' + level),
              )
              : undefined,
          });
          if (controller.signal.aborted) break;
          if (result.status === 'verified') {
            // A failed Test can disable even a member with no previous receipt to invalidate.
            const disabled = await disabledPoolMembers(providers, { members: [member] });
            if (controller.signal.aborted) break;
            if (isDeepStrictEqual(disabled.get(key), disabledNow.get(key)) && current()) {
              const accepted = await clearDisabledPoolMember(member, result.receipt.endpointRevision, undefined, {
                disabled: disabledNow.get(key), signal: controller.signal, startedAt,
                beforeClear: () => { if (!current()) throw new Error('Pool member changed during verification'); },
              });
              if (!accepted) {
                failed++;
                console.log(pc.yellow('skipped ') + '  ' + member.providerId + ' / ' + member.modelId + '  health changed or unavailable');
                continue;
              }
              changes.push({ member, revision, sameTest, receipt: result.receipt });
              console.log(pc.green('verified') + '  ' + member.providerId + ' / ' + member.modelId);
            } else {
              console.log(pc.yellow('skipped ') + '  ' + member.providerId + ' / ' + member.modelId + '  pool member changed');
            }
            passed++;
          } else {
            const failure = result.poolFailure;
            const rateLimited = failure?.kind === 'rate-limit' || failure?.kind === 'quota';
            const isTransient = rateLimited || failure?.kind === 'transient' || result.reason === 'probe-timeout';
            if (rateLimited) rateLimitedProviders.add(member.providerId);
            let markedDisabled = false;
            let disabledNote: string | undefined;
            if ((failure?.kind === 'disabled' || failure?.kind === 'missing') && current()) {
              const recorded = await recordTestPoolFailure(member, providers, failure, undefined, current);
              if (controller.signal.aborted) break;
              markedDisabled = recorded.disabled;
              disabledNote = recorded.note ?? failure.note;
            }
            // Keep existing Ready receipts intact when --all hits a transient 429/5xx/timeout.
            if (failure?.kind !== 'canceled' && result.reason !== 'pool-member-changed' && (!wasReady || !isTransient)) {
              changes.push({ member, revision, sameTest: result.reason.startsWith('probe-') ? guard.canRecord : sameTest });
            }
            if (markedDisabled) {
              disabledCount++;
              failed++;
              console.log(pc.red('disabled') + '  ' + member.providerId + ' / ' + member.modelId + '  ' + pc.dim(disabledNote ?? result.reason));
            } else if (isTransient) {
              transientCount++;
              failed++;
              console.log(pc.yellow('transient') + '  ' + member.providerId + ' / ' + member.modelId + '  ' + pc.dim(result.reason + (wasReady ? ' (existing receipt kept)' : '')));
            } else {
              failed++;
              console.log(pc.yellow('skipped ') + '  ' + member.providerId + ' / ' + member.modelId + '  ' + pc.dim(result.reason));
            }
          }
        }
      } catch (error) {
        // Keep completed checks when the in-flight member throws on cancellation.
        if (!controller.signal.aborted) throw error;
      } finally {
        process.off('SIGINT', onSignal);
        process.off('SIGTERM', onSignal);
      }
      const verifiedCount = saveVerificationChanges(pool, changes);
      if (controller.signal.aborted) return 1;
      const parts = [`${verifiedCount} verified`];
      if (passed > verifiedCount) parts.push(`${passed - verifiedCount} superseded`);
      if (transientCount > 0) parts.push(`${transientCount} temporary/rate-limited`);
      if (disabledCount > 0) parts.push(`${disabledCount} disabled`);
      if (unavailableCount > 0) parts.push(`${unavailableCount} unavailable`);
      console.log(pc.dim(`Summary: ${parts.join(' · ')}.`));
      if (disabledCount > 0 || unavailableCount > 0) {
        const cleanFlags = [disabledCount > 0 ? '--disabled' : '', unavailableCount > 0 ? '--unavailable' : ''].filter(Boolean).join(' ');
        console.log(pc.dim(`To remove dead members, preview with: relay-ai pool clean ${cleanFlags} --dry-run`));
      }
      console.log(pc.dim('Saved Test results stay valid until the endpoint changes. Membership was not changed.'));
      return failed === pool.members.length ? 1 : 0;
    }
    if (action === 'remove' && args.length === 3) {
      const providers = await fetchPoolCatalog().catch(() => []);
      await removeMembers(parseFreePool(loadPreferences().freePool), [{ providerId: first!, modelId: second! }], providers);
      console.log('Free pool saved.');
      return 0;
    }
    let next;
    if (action === 'add' && args.length === 3) {
      next = addFreePoolMember(pool, { providerId: first!, modelId: second! });
    } else if ((action === 'enable' || action === 'disable') && args.length === 1) {
      next = parseFreePool({ ...pool, enabled: action === 'enable' });
    } else if (action === 'move' && args.length === 4 && ['up', 'down'].includes(args[3])) {
      const index = pool.members.findIndex(member => member.providerId === first && member.modelId === second);
      if (index < 0) throw new Error('Model is not in the pool');
      const target = index + (args[3] === 'up' ? -1 : 1);
      next = parseFreePool(pool);
      if (target >= 0 && target < next.members.length) [next.members[index], next.members[target]] = [next.members[target], next.members[index]];
    } else if (action === 'effort' && args.length === 2) {
      next = parseFreePool({ ...pool, effort: first! });
    } else throw new Error(poolHelpText);
    savePreferences({ freePool: next });
    console.log('Free pool saved.');
    return 0;
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Unable to update free pool');
    return 1;
  }
}
