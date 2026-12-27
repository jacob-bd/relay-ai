import { isProviderKind } from './registry/provider-kind.js';
/** Shared ClinePass endpoint and runtime credential rules. */

export const CLINE_PASS_HOST = 'https://api.cline.bot';
export const CLINE_PASS_SDK_BASE_URL = `${CLINE_PASS_HOST}/api/v1`;
export const CLINE_PASS_CATALOG_URL = `${CLINE_PASS_HOST}/api/v1/ai/cline/recommended-models`;
/** Authenticated, non-inference endpoint used to verify API-key credentials. */
export const CLINE_PASS_VALIDATION_URL = `${CLINE_PASS_HOST}/api/v1/users/me`;
export const CLINE_PASS_REGISTER_URL = `${CLINE_PASS_HOST}/api/v1/auth/register`;
export const CLINE_PASS_REFRESH_URL = `${CLINE_PASS_HOST}/api/v1/auth/refresh`;
/** Value written by Relay 0.8.0 before ClinePass reported context metadata. */
export const CLINE_PASS_LEGACY_DEFAULT_CONTEXT_WINDOW = 131_072;
export const CLINE_PASS_WORKOS_PREFIX = 'workos:';

export function isClinePassOAuth(providerId?: string, authType?: string): boolean {
  return providerId !== undefined && isProviderKind(providerId, 'cline-pass') && authType === 'oauth';
}

/** Format only ClinePass OAuth access tokens; API keys remain raw. */
export function formatClineRuntimeCredential(
  providerId: string | undefined,
  authType: 'api' | 'oauth' | 'none' | undefined,
  key: string,
): string {
  if (!isClinePassOAuth(providerId, authType)) return key;
  return key.toLowerCase().startsWith(CLINE_PASS_WORKOS_PREFIX)
    ? key
    : `${CLINE_PASS_WORKOS_PREFIX}${key}`;
}

/**
 * Wrap the SDK fetch used by ClinePass OAuth routes.
 *
 * WorkOS access tokens are stored without the runtime marker. ClinePass
 * requires `workos:` on the wire, and an expired token gets one retry after
 * the caller refreshes it. The request is cloned so a POST body can safely be
 * sent a second time, and the wrapper never retries more than once.
 */
export function createClinePassOAuthFetch(
  initialRuntimeCredential: string,
  refreshToken: () => Promise<string | null>,
  onTokenRefreshed?: (rawToken: string) => void,
  fetchImpl: typeof globalThis.fetch = globalThis.fetch,
): typeof globalThis.fetch {
  let currentRuntimeCredential = initialRuntimeCredential;

  return async (input, init) => {
    const request = new Request(input, init);
    const send = (runtimeCredential: string) => {
      request.signal.throwIfAborted();
      const headers = new Headers(request.headers);
      headers.set('Authorization', `Bearer ${runtimeCredential}`);
      return fetchImpl(request.clone(), { headers });
    };

    const response = await send(currentRuntimeCredential);
    if (response.status !== 401) return response;

    const refreshedRawToken = request.signal.aborted ? null : await refreshToken().catch(() => null);
    const refreshedRuntimeCredential = refreshedRawToken
      ? formatClineRuntimeCredential('cline-pass', 'oauth', refreshedRawToken)
      : null;
    const retry = refreshedRawToken && refreshedRuntimeCredential && refreshedRuntimeCredential !== currentRuntimeCredential;
    if (retry || request.signal.aborted) void response.body?.cancel().catch(() => {});
    request.signal.throwIfAborted();
    if (!retry) return response;

    currentRuntimeCredential = refreshedRuntimeCredential;
    onTokenRefreshed?.(refreshedRawToken);
    return send(currentRuntimeCredential);
  };
}
