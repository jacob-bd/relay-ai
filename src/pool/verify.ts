import { randomUUID } from 'node:crypto';
import { poolProviderHeaders } from './session-id.js';
import { redactDiagnostic } from './diagnostic.js';
import { createLanguageModel, effortProviderOptions } from '../provider-factory.js';
import { fetchProviderCatalog, resolveLocalProviderApiKey } from '../provider-catalog.js';
import { providerRefreshToken } from '../provider-runtime.js';
import { poolFreeStatus } from '../free-models.js';
import { contextFloorForTarget, meetsContextFloor } from '../target-compatibility.js';
import type { FavoriteModel, LocalProvider, LocalProviderModel } from '../types.js';
import { verifyPoolMember, type EnrollResult } from './enroll.js';
import { poolFailure } from './errors.js';
import { probePoolModel, probePoolEffort, type PoolProbeResult } from './probe.js';

/** All pool verification uses SDK routes, matching Core's pool catalog. */
export function fetchPoolCatalog(): Promise<LocalProvider[]> {
  return fetchProviderCatalog({ agent: 'codex' });
}

/** Membership may be saved before its context size has been measured. */
export function poolMembershipProblem(provider: LocalProvider, model: LocalProviderModel): string | undefined {
  if (poolFreeStatus({ model, providerId: provider.id }) !== 'verified_free') return 'Requires verified zero pricing';
  if (!model.npm || model.modelFormat === 'cloud-code') return 'Unsupported pool transport';
  // Claude Code and Codex both refuse models below this window, so the pool could never route them.
  if (!meetsContextFloor('claude', model.contextWindow)) {
    return `Context window is below ${Math.round(contextFloorForTarget('claude') / 1000)}K, the minimum for Claude Code and Codex`;
  }
  return undefined;
}

/** Routing evidence additionally needs a trustworthy context window. */
export function poolRoutingProblem(provider: LocalProvider, model: LocalProviderModel): string | undefined {
  const membership = poolMembershipProblem(provider, model);
  if (membership) return membership;
  if (model.contextWindowEstimated) return 'Set or measure the context size before Relay can route this model';
  if (!Number.isSafeInteger(model.contextWindow) || !model.contextWindow || model.contextWindow <= 0) {
    return 'A verified context size is required';
  }
  return undefined;
}

/** Guess or missing size: refuse before any provider call, without credentials in the message. */
function enrollmentContextProblem(model: LocalProviderModel): boolean {
  return Boolean(model.contextWindowEstimated)
    || !Number.isSafeInteger(model.contextWindow) || !model.contextWindow || model.contextWindow <= 0;
}

/** Error text for pool diagnostics; strips anything that looks like a credential. */
export function poolDiagnostic(error: unknown): string | undefined {
  return redactDiagnostic(error instanceof Error ? error.message : typeof error === 'string' ? error : '');
}

/** One canonical enrollment path shared by CLI and the UI Test action. */
export async function verifyConfiguredPoolMember(
  member: FavoriteModel,
  providers: readonly LocalProvider[],
  signal: AbortSignal,
  options: { evidence?: PoolProbeResult; reasoning?: boolean; current?: () => boolean } = {},
): Promise<EnrollResult> {
  const provider = providers.find(item => item.id === member.providerId);
  const model = provider?.models.find(item => item.id === member.modelId);
  if (!provider || !model) return { member, status: 'skipped', reason: 'unavailable' };
  if (enrollmentContextProblem(model)) return { member, status: 'skipped', reason: 'unverified-context-window' };
  const routingProblem = poolRoutingProblem(provider, model);
  if (routingProblem) return { member, status: 'skipped', reason: routingProblem };
  try {
    return await verifyPoolMember(member, providers, signal, {
      current: options.current,
      resolveKey: resolveLocalProviderApiKey,
      createModel: (provider, model, apiKey) => createLanguageModel({
        npm: model.npm!, modelId: model.upstreamModelId, apiKey, baseURL: model.apiBaseUrl,
        providerId: provider.id, authType: provider.authType, oauthAccountId: provider.oauthAccountId,
        providerData: provider.providerData,
        // Some gateways (OpenCode Go) reject requests that carry no session id header.
        sessionId: `relay-pool-verify-${randomUUID()}`,
        headers: poolProviderHeaders(provider, model, `relay-pool-verify-${randomUUID()}`),
        refreshToken: providerRefreshToken(provider.id, provider.authType, provider.authRef),
      }),
      probe: options.evidence ? async () => options.evidence! : probePoolModel,
      probeEffort: options.reasoning ? (languageModel, level) => probePoolEffort(languageModel,
        effortProviderOptions(model.npm!, level, model.upstreamModelId, {
          ...model, providerId: provider.id, apiBaseUrl: model.apiBaseUrl,
        }) as never, signal) : undefined,
    });
  } catch (error) {
    // A probe failure is pool evidence only; the caller's ordinary Test stays successful.
    return {
      member,
      status: 'skipped',
      reason: 'probe-failed',
      diagnostic: poolDiagnostic(error),
      poolFailure: poolFailure(error),
    };
  }
}
