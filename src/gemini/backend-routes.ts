import {
  needsCloudCodeBackend,
  partitionAndStartCloudCodeBackend,
  type BackendPartitionInput,
  type CloudCodeBackend,
} from '../cloud-code-backend.js';
import { isClinePassOAuth } from '../cline-pass.js';
import { providerRefreshToken } from '../provider-runtime.js';
import type { ProxyRoute } from '../proxy.js';
import type { LocalProvider, LocalProviderModel } from '../types.js';

interface GeminiBackendInput extends BackendPartitionInput {
  originalAliasId: string;
}

interface GeminiBackendRoute {
  originalAliasId: string;
  aliasId: string;
  backendUrl: string;
  apiKey: string;
}

export interface GeminiBackendRoutesResult {
  routes: ProxyRoute[];
  launchModelId: string;
  backend: CloudCodeBackend | null;
}

export function geminiModelRoute(provider: LocalProvider, model: LocalProviderModel, apiKey: string): ProxyRoute {
  return {
    aliasId: model.id,
    realModelId: model.upstreamModelId || model.id,
    displayName: model.customDisplayName || model.name || model.id,
    upstreamUrl: model.baseUrl || model.apiBaseUrl || '',
    apiKey,
    modelFormat: model.modelFormat,
    contextWindow: model.contextWindow,
    npm: model.npm,
    baseURL: model.apiBaseUrl,
    providerId: provider.id,
    authType: provider.authType,
    ...(isClinePassOAuth(provider.id, provider.authType)
      ? { refreshToken: providerRefreshToken(provider.id, provider.authType, provider.authRef) }
      : {}),
    oauthAccountId: provider.oauthAccountId,
    providerData: provider.providerData,
    useResponsesLite: model.useResponsesLite,
    preferWebSockets: model.preferWebSockets,
    headers: provider.headers,
    supportedParameters: model.supportedParameters,
    reasoning: model.reasoning,
    interleavedReasoningField: model.interleavedReasoningField,
    reasoningEffortLevels: model.reasoningEffortLevels,
    reasoningEffortConflict: model.reasoningEffortConflict,
  };
}

function routeToModel(route: ProxyRoute): LocalProviderModel {
  return {
    id: route.realModelId,
    name: route.displayName,
    upstreamModelId: route.realModelId,
    family: '',
    brand: '',
    modelFormat: route.modelFormat,
    baseUrl: route.modelFormat === 'anthropic' ? route.upstreamUrl : undefined,
    npm: route.npm,
    apiBaseUrl: route.baseURL,
    contextWindow: route.contextWindow,
    supportedParameters: route.supportedParameters,
    reasoning: route.reasoning,
    interleavedReasoningField: route.interleavedReasoningField,
    reasoningEffortLevels: route.reasoningEffortLevels,
    reasoningEffortConflict: route.reasoningEffortConflict,
  };
}

function routeNeedsBackend(route: ProxyRoute): boolean {
  return needsCloudCodeBackend(routeToModel(route), route.authType);
}

export async function rewriteGeminiBackendRoutes(
  routes: ProxyRoute[],
  launchModelId: string,
  trace?: boolean,
): Promise<GeminiBackendRoutesResult> {
  const backendInputs: GeminiBackendInput[] = routes
    .filter(routeNeedsBackend)
    .map(route => ({
      originalAliasId: route.aliasId,
      providerId: route.providerId ?? '',
      model: routeToModel(route),
      apiKey: route.apiKey,
      providerData: route.providerData,
    }));

  const partitioned = await partitionAndStartCloudCodeBackend(
    backendInputs,
    (proxyRoute, backend, original): GeminiBackendRoute => ({
      originalAliasId: original.originalAliasId,
      aliasId: proxyRoute.aliasId,
      backendUrl: `http://127.0.0.1:${backend.port}`,
      apiKey: backend.token,
    }),
    trace,
  );

  if (!partitioned.backend) {
    return { routes, launchModelId, backend: null };
  }

  const backendAliasMap = new Map(
    partitioned.backendItems.map(item => [item.originalAliasId, item]),
  );

  return {
    backend: partitioned.backend,
    launchModelId: backendAliasMap.get(launchModelId)?.aliasId ?? launchModelId,
    routes: routes.map(route => {
      const backendRoute = backendAliasMap.get(route.aliasId);
      if (!backendRoute) return route;

      return {
        ...route,
        aliasId: backendRoute.aliasId,
        realModelId: backendRoute.aliasId,
        upstreamUrl: backendRoute.backendUrl,
        apiKey: backendRoute.apiKey,
        modelFormat: 'anthropic',
        npm: '@ai-sdk/anthropic',
        baseURL: backendRoute.backendUrl,
        authType: undefined,
      };
    }),
  };
}
