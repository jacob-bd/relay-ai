import { randomUUID } from 'node:crypto';
import { createLanguageModel } from '../provider-factory.js';
import { providerRefreshToken } from '../provider-runtime.js';
import type { LocalProvider, LocalProviderModel } from '../types.js';
import { poolProviderHeaders } from './session-id.js';

/** Verification and dispatch must use the same account, headers and provider transport. */
export function createPoolLanguageModel(
  provider: LocalProvider, model: LocalProviderModel, apiKey: string, sessionId: string | undefined,
) {
  return createLanguageModel({
    npm: model.npm!, modelId: model.upstreamModelId, apiKey, baseURL: model.apiBaseUrl,
    providerId: provider.id, authType: provider.authType, oauthAccountId: provider.oauthAccountId,
    providerData: provider.providerData, useResponsesLite: model.useResponsesLite, preferWebSockets: model.preferWebSockets,
    sessionId, headers: poolProviderHeaders(provider, model, sessionId),
    refreshToken: providerRefreshToken(provider.id, provider.authType, provider.authRef),
  });
}

export function createPoolProbeModel(provider: LocalProvider, model: LocalProviderModel, apiKey: string) {
  return createPoolLanguageModel(provider, model, apiKey, `relay-pool-verify-${randomUUID()}`);
}
