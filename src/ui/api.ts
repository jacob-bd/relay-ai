import { memberUnchanged, parseFreePool } from '../pool/membership.js';
import { modelTestGuard } from '../registry/test-state.js';
import { clearPoolActivity } from '../pool/activity.js';
import { poolCatalogEntry } from '../pool/catalog.js';
import { handlePoolApi, verifyUiPoolMember, invalidateUiPoolMember, recordUiPoolTestFailure } from './pool-api.js';
import { supportsAdditionalOAuthAccounts } from '../oauth/types.js';
import { isSubscriptionOAuthAcknowledgement, subscriptionOAuthRiskLines } from '../oauth/risk-notice.js';
import { readOAuthAccountLabel } from '../registry/oauth-account.js';
import { describeOAuthAccount, formatOAuthAccount } from '../oauth/identity.js';
import { isProviderKind, providerKind } from '../registry/provider-kind.js';
import { getSupportedApps, getSupportedApp, getRelayLaunchCommand, detectApp, POOL_LAUNCH_APPS } from '../native-launcher.js';
import { exec } from 'node:child_process';
import { localTimestamp } from '../trace-log.js';
import { promisify } from 'node:util';

const execAsync = promisify(exec);
import { existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { loadPreferences, recordLaunchFolder, savePreferences, setAppPathOverride, setServerAutostart, getTrustSystemCertificates, setTrustSystemCertificates } from '../config.js';
import { fetchProviderCatalog } from '../provider-catalog.js';
import { providersForCodexSubagents, providersForTarget, type RelayLaunchTarget } from '../target-compatibility.js';
import { normalizeFavoriteModels } from '../favorites.js';
import { CODEX_SUBAGENT_MODEL_CAP } from '../constants.js';
import { favoriteProviderDisplayName } from '../favorite-provider-display.js';
import {
  preferredRelayCredentialAuthRef,
  readStoredProviderCredential,
  saveProviderCredential,
  resolveProviderCredential,
} from '../env.js';
import { readBody, sendJson } from '../http-utils.js';
import { loadRegistry } from '../registry/io.js';
import { sameProviderTarget } from '../registry/validate.js';
import { resolveModelSource } from '../registry/model-source.js';
import { getAgentProviderModels, getModelDisplayNameOverride, getProviderModels, supportsManualModels } from '../registry/provider-models.js';
import type { ManualModel } from '../registry/types.js';
import {
  AA_SITE_URL, IntelligenceError, buildIntelligenceLookup, hasIntelligenceKey, isIntelligenceStale,
  loadIntelligenceCache, refreshIntelligence, removeIntelligence,
} from '../intelligence/artificial-analysis.js';
import { refreshProviderModels, refreshAllProviderModels } from '../registry/refresh-models.js';
import { getTemplateById, listAccountTemplates, listAddableTemplates, listVisibleOAuthTemplates, PROVIDER_TEMPLATES, supportsAdditionalApiAccounts } from '../provider-templates.js';
import { addProviderFromTemplate, type AddTemplateResult } from '../registry/add-template.js';
import {
  addCustomEndpointProvider,
  customEndpointKind,
  updateCustomEndpointProvider,
  type CustomEndpointKind,
} from '../registry/custom-endpoint.js';
import { validateCustomEndpointUrl } from '../registry/url-security.js';
import {
  applySystemCaTrust, revertSystemCaTrust, isSystemCaSupported, isSystemCaActive, TRUST_SYSTEM_CERTS_NOTICE,
} from '../tls-trust.js';
import { saveNativeOAuthCredential } from '../registry/provider-auth.js';
import { getRelayAccountUsage, readRelayAccountUsage } from '../core/usage.js';
import { removeProviderFromRegistry, renameProvider, setContextWindowOverride, setModelHidden, setModelDisplayNameOverride, setModelKindOverride, recordModelTestResult, setModelMarkedFree, setModelsHidden } from '../registry/crud.js';
import { guessModelKindFromName, MODEL_KINDS, nameKindOutranksChatTest, type ModelKind } from '../registry/model-kind.js';
import type { RegistryProvider } from '../registry/types.js';
import { modelsDevModelKind } from '../registry/models-dev.js';
import { requestXaiDeviceCode, pollXaiDeviceCodeToken } from '../oauth/xai.js';
import { requestOpenAiDeviceCode, pollOpenAiDeviceCodeToken, openAiDeviceCodeUrl } from '../oauth/openai.js';
import { requestGithubDeviceCode, pollGithubDeviceCodeToken } from '../oauth/github.js';
import { requestClinePassDeviceCode, pollClinePassDeviceCode } from '../oauth/cline-pass.js';
import {
  buildClaudeCodeAuthUrl,
  completeClaudeCodeExchange,
  guiCallbackRedirectUri,
} from '../oauth/claude-code.js';
import { claudeCodeProviderData } from '../oauth/claude-code-account.js';
import {
  buildAntigravityAuthUrl,
  completeAntigravityExchange,
} from '../oauth/antigravity-oauth.js';
import { writeSecureLogLine } from '../trace-log.js';
import { providerOptionsFromCatalog } from '../server/index.js';
import { getServerStatus, startGatewayServer, stopGatewayServer, type ServerStartRequest } from './server-control.js';
import { hostFromHeader } from '../server/advertise-addrs.js';
import { classifyFreeStatus, freeStatusLabel, isFreeStatus } from '../free-models.js';
import { checkForUpdates } from '../update-check.js';
import { supportsClaudeTransparentMode } from '../http-proxy/routes.js';
import { copilotPlanTier } from '../registry/copilot-models.js';

const MODELS_TIMEOUT_MS = 30_000;

export type UiServerLifecycleEvent =
  | { type: 'started'; listenMode: 'local' | 'network'; modelCount: number }
  | { type: 'stopped' };

export interface UiApiOptions {
  trace?: boolean;
  traceLogPath?: string;
  /** When `server`, app launch APIs are disabled (Docker admin UI). */
  uiMode?: 'full' | 'server';
  onServerLifecycle?: (event: UiServerLifecycleEvent) => void;
  onShutdown?: () => void;
}

// ── OAuth device-code session store ──────────────────────────────────────────
// Keyed by random session ID returned to the client. Sessions auto-purge on
// first terminal status read so the map doesn't grow unboundedly.

type OAuthSessionStatus = 'pending' | 'done' | 'error';

interface OAuthSession {
  status: OAuthSessionStatus;
  url: string;
  userCode?: string;          // device code flows only
  providerId: string;
  error?: string;
  // PKCE flows only — never sent to client:
  codeVerifier?: string;
  oauthState?: string;
  /** Claude Code: Anthropic shows a code the user pastes back, so the session waits for POST .../oauth/code. */
  awaitsCode?: boolean;
  redirectUri?: string;
  codeResolver?: (code: string) => void;
  errorRejecter?: (err: string) => void;
}

const oauthSessions = new Map<string, OAuthSession>();

async function fetchModelsWithTimeout(opts?: Parameters<typeof fetchProviderCatalog>[0]) {
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error('timeout')), MODELS_TIMEOUT_MS),
  );
  return Promise.race([fetchProviderCatalog(opts), timeout]);
}

/** Shared 500/504 mapping for the two provider-catalog-fetching routes below. */
function sendCatalogFetchError(res: ServerResponse, err: unknown, label: string): void {
  const isTimeout = String(err).includes('timeout');
  sendJson(res, isTimeout ? 504 : 500, { error: isTimeout ? `${label} timed out` : String(err) });
}

function isLoopbackOrigin(origin: string | undefined): boolean {
  if (!origin) return false;
  try {
    const hostname = new URL(origin).hostname;
    return hostname === '127.0.0.1' || hostname === 'localhost' || hostname === '::1';
  } catch {
    return false;
  }
}

function sendCors(req: IncomingMessage, res: ServerResponse): void {
  const origin = req.headers.origin;
  const originValue = Array.isArray(origin) ? origin[0] : origin;
  if (isLoopbackOrigin(originValue)) {
    res.setHeader('Access-Control-Allow-Origin', originValue!);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

function traceUi(opts: UiApiOptions | undefined, message: string): void {
  if (!opts?.trace || !opts.traceLogPath) return;
  writeSecureLogLine(opts.traceLogPath, `${localTimestamp()} ${message}`);
}

function notifyServerLifecycle(opts: UiApiOptions, event: UiServerLifecycleEvent): void {
  try {
    opts.onServerLifecycle?.(event);
  } catch {
    // Terminal output must not affect the gateway lifecycle or API response.
  }
}

export function handleUiApiRequest(req: IncomingMessage, res: ServerResponse, opts: UiApiOptions = {}): void {
  sendCors(req, res);
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const url = req.url ?? '';
  traceUi(opts, `${req.method ?? 'GET'} ${url}`);

  if (url === '/api/pool/activity/clear' && req.method === 'POST') {
    handleClearPoolActivity(res);
  } else if (url === '/api/ui/shutdown' && req.method === 'POST') {
    handleUiShutdown(res, opts);
  } else if (url === '/api/pool' && (req.method === 'GET' || req.method === 'POST')) {
    void handlePoolApi(req, res);
  } else if (url === '/api/config' && req.method === 'GET') {
    handleGetConfig(res);
  } else if (url === '/api/update-status' && req.method === 'GET') {
    handleGetUpdateStatus(res);
  } else if (url === '/api/config' && req.method === 'POST') {
    handlePostConfig(req, res);
  } else if (url.startsWith('/api/models') && req.method === 'GET') {
    const params = new URL(url, 'http://localhost').searchParams;
    const appId = params.get('appId') ?? '';
    handleGetModels(res, APP_ID_TO_LAUNCH_TARGET[appId], appId === 'codex-subagents', opts.uiMode, !appId && params.get('view') === 'providers');
  } else if (url === '/api/keys' && req.method === 'POST') {
    handlePostKeys(req, res);
  } else if (url === '/api/providers/refresh' && req.method === 'POST') {
    handleProviderRefresh(req, res);
  } else if (url === '/api/providers/models/test' && req.method === 'POST') {
    handleTestModel(req, res);
  } else if (url === '/api/providers/refresh-all' && req.method === 'POST') {
    handleRefreshAll(res);
  } else if (url === '/api/providers/templates' && req.method === 'GET') {
    handleGetTemplates(res);
  } else if (url === '/api/providers/add' && req.method === 'POST') {
    handleAddProvider(req, res);
  } else if (url === '/api/providers/add-custom' && req.method === 'POST') {
    handleAddCustomProvider(req, res);
  } else if (url === '/api/providers/edit-custom' && req.method === 'POST') {
    handleEditCustomProvider(req, res);
  } else if (url === '/api/usage' && req.method === 'GET') {
    void handleGetUsage(res);
  } else if (url === '/api/usage/refresh' && req.method === 'POST') {
    void handleUsageRefresh(req, res);
  } else if (url === '/api/intelligence/status' && req.method === 'GET') {
    handleIntelligenceStatus(res);
  } else if (url === '/api/intelligence/key' && req.method === 'POST') {
    handleIntelligenceKey(req, res);
  } else if (url === '/api/intelligence/refresh' && req.method === 'POST') {
    handleIntelligenceRefresh(res);
  } else if (url === '/api/intelligence/remove' && req.method === 'POST') {
    handleIntelligenceRemove(res);
  } else if (url === '/api/providers/edit-url' && req.method === 'POST') {
    handleEditServerUrl(req, res);
  } else if (url === '/api/providers/rename' && req.method === 'POST') {
    handleRenameProvider(req, res);
  } else if (url === '/api/providers/delete' && req.method === 'POST') {
    handleDeleteProvider(req, res);
  } else if (url === '/api/providers/models/add' && req.method === 'POST') {
    handleManualModel(req, res, 'add');
  } else if (url === '/api/providers/models/remove' && req.method === 'POST') {
    handleManualModel(req, res, 'remove');
  } else if (url === '/api/providers/models/hide' && req.method === 'POST') {
    handleHideModel(req, res);
  } else if (url === '/api/providers/models/mark-free' && req.method === 'POST') {
    handleMarkModelFree(req, res);
  } else if (url === '/api/providers/models/display-name' && req.method === 'POST') {
    void handleSetModelDisplayName(req, res);
  } else if (url === '/api/providers/models/context' && req.method === 'POST') {
    handleSetContextWindow(req, res);
  } else if (url === '/api/providers/models/kind' && req.method === 'POST') {
    handleSetModelKind(req, res);
  } else if (url === '/api/providers/models/hide-many' && req.method === 'POST') {
    handleHideManyModels(req, res);
  } else if (url === '/api/providers/models/measure-context' && req.method === 'POST') {
    handleMeasureContextWindow(req, res);
  } else if (url === '/api/providers/oauth/start' && req.method === 'POST') {
    handleOAuthStart(req, res, opts);
  } else if (url === '/api/providers/oauth/code' && req.method === 'POST') {
    handleOAuthCode(req, res);
  } else if (url.startsWith('/api/providers/oauth/status') && req.method === 'GET') {
    handleOAuthStatus(req, res);
  } else if (url.startsWith('/oauth/callback') && req.method === 'GET') {
    handleOAuthCallback(req, res);
  } else if (url.startsWith('/api/apps')) {
    if (opts.uiMode === 'server') {
      sendJson(res, 403, { error: 'App launch is unavailable in server admin UI mode.' });
      return;
    }
    if (url === '/api/apps' && req.method === 'GET') handleGetApps(res);
    else if (url === '/api/apps/path' && req.method === 'POST') handleSetAppPath(req, res);
    else if (url === '/api/apps/launch' && req.method === 'POST') handleLaunchApp(req, res, opts);
    else if (url === '/api/apps/browse-folder' && req.method === 'POST') handleBrowseFolder(res);
    else sendJson(res, 404, { error: 'Not found' });
  } else if (url === '/api/server/status' && req.method === 'GET') {
    handleGetServerStatus(req, res);
  } else if (url === '/api/server/providers' && req.method === 'GET') {
    handleGetServerProviders(res);
  } else if (url === '/api/server/start' && req.method === 'POST') {
    handleStartServer(req, res, opts);
  } else if (url === '/api/server/stop' && req.method === 'POST') {
    handleStopServer(res, opts);
  } else if (url === '/api/server/config' && req.method === 'POST') {
    handlePostServerConfig(req, res);
  } else {
    sendJson(res, 404, { error: 'Not found' });
  }
}

function handleClearPoolActivity(res: ServerResponse): void {
  clearPoolActivity();
  sendJson(res, 200, { ok: true });
}

function handleUiShutdown(res: ServerResponse, opts: UiApiOptions): void {
  sendJson(res, 200, { ok: true, message: 'Shutting down Relay UI' });
  setTimeout(() => {
    try {
      if (opts.onShutdown) {
        opts.onShutdown();
      } else {
        process.exit(0);
      }
    } catch {}
  }, 100);
}

async function handleGetUpdateStatus(res: ServerResponse): Promise<void> {
  sendJson(res, 200, await checkForUpdates());
}

function handleGetConfig(res: ServerResponse): void {
  const prefs = loadPreferences();
  sendJson(res, 200, {
    favoriteModels: prefs.favoriteModels ?? [],
    freePoolMembers: prefs.freePool?.members ?? [],
    freePoolEnabled: prefs.freePool?.enabled === true,
    codexSubagentModels: prefs.codexSubagentModels ?? [],
    trustSystemCertificates: getTrustSystemCertificates(),
    systemCertificatesSupported: isSystemCaSupported() || isSystemCaActive(),
    trustSystemCertificatesNotice: TRUST_SYSTEM_CERTS_NOTICE,
  });
}

async function handlePostConfig(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req));
    const update: Parameters<typeof savePreferences>[0] = {};
    if (Array.isArray(body.favoriteModels)) update.favoriteModels = body.favoriteModels;
    if (Array.isArray(body.codexSubagentModels)) {
      const normalized = normalizeFavoriteModels(body.codexSubagentModels, CODEX_SUBAGENT_MODEL_CAP + 1);
      if (normalized.length > CODEX_SUBAGENT_MODEL_CAP) {
        sendJson(res, 400, { error: 'Codex Sub-agents are limited to 1 model' });
        return;
      }
      update.codexSubagentModels = normalized;
    }
    if (Object.keys(update).length > 0) savePreferences(update);
    if (typeof body.trustSystemCertificates === 'boolean') {
      if (body.trustSystemCertificates) {
        const applied = applySystemCaTrust();
        if (!applied.ok) {
          sendJson(res, 400, { error: applied.reason ?? 'Could not trust system certificates.' });
          return;
        }
      } else {
        revertSystemCaTrust();
      }
      setTrustSystemCertificates(body.trustSystemCertificates);
    }
    sendJson(res, 200, { ok: true });
  } catch (err) {
    sendJson(res, 400, { error: String(err) });
  }
}

/**
 * API-key cards may offer "Add another account" when the provider takes just a key. Providers that also
 * need an account id or server URL (Cloudflare, Ollama, …) are added from the terminal instead.
 */
function keyAccountFields(
  entry: { templateId: string; authType?: string } | undefined,
): { canAddKeyAccount?: true; templateId?: string } {
  if (!entry || entry.authType === 'oauth') return {};
  const template = getTemplateById(entry.templateId);
  if (!template || !supportsAdditionalApiAccounts(template) || template.accountIdPrompt || template.urlPrompt) return {};
  return { canAddKeyAccount: true, templateId: template.id };
}

/** The card may offer "Add another account" (device-code sign-ins; browser ones keep a single account for now). */
function canAddAccountField(
  providerId: string,
  authType: string | undefined,
  uiMode?: 'full' | 'server',
): { canAddAccount?: true } {
  const kind = providerKind(providerId);
  return authType === 'oauth'
    && supportsAdditionalOAuthAccounts(kind)
    && canStartOAuthFromUi(providerId, uiMode)
    ? { canAddAccount: true }
    : {};
}

function accountFieldFrom(label: string | undefined): { account?: string } {
  return label ? { account: label } : {};
}

/** Who is signed in (e.g. email · plan). Copilot is skipped on purpose: its username is never sent to the browser. */
function accountField(p: { id: string; authType?: string; oauthAccountId?: string; providerData?: Record<string, unknown>; apiKey?: string }): { account?: string } {
  if (p.authType !== 'oauth' || isProviderKind(p.id, 'github-copilot')) return {};
  return accountFieldFrom(formatOAuthAccount(describeOAuthAccount({
    kind: p.id,
    accountId: p.oauthAccountId,
    providerData: p.providerData,
    accessToken: p.apiKey,
  })));
}

async function handleGetModels(
  res: ServerResponse,
  target?: RelayLaunchTarget,
  codexSubagents = false,
  uiMode?: 'full' | 'server',
  manageNames = false,
): Promise<void> {
  try {
    // Only the unfiltered Providers-page call needs hidden models back (flagged), so they can be
    // un-hidden; launch pickers pass a target and never see them.
    const includeHidden = !target && !codexSubagents;
    let catalog = (await fetchModelsWithTimeout(includeHidden ? { includeHidden: true } : undefined))
      .filter(provider => provider.authType !== 'oauth' || isUiCatalogOAuthProvider(provider.id, uiMode));
    // Per-app launch pickers pass their target so unsupported/too-small models (context
    // floor, format compatibility) are filtered the same way the CLI wizards filter them.
    if (codexSubagents) catalog = providersForCodexSubagents(catalog);
    else if (target) catalog = providersForTarget(catalog, target);
    const registry = loadRegistry();
    const registryById = new Map(registry.providers.map(p => [p.id, p]));
    const manualIdsByProvider = new Map(registry.providers.map(p => [p.id,
      new Set(getProviderModels(p).filter(m => m.source === 'manual').map(m => m.id)),
    ]));
    // Every provider: sizes that are estimates (a name guess or a models.dev figure), not reported, typed or measured.
    const intelligenceFor = buildIntelligenceLookup(loadIntelligenceCache());
    const estimatedIdsByProvider = new Map(registry.providers
      .map(rp => [rp.id, new Map(getProviderModels(rp)
        .filter(m => m.contextWindowSource === undefined || m.contextWindowSource === 'models.dev')
        .map(m => [m.id, m.contextWindowSource === 'models.dev' ? 'models.dev' : 'name'] as const))]));
    const manualMetadata = (id: string) => {
      const provider = registryById.get(id);
      return {
        supportsManualModels: provider ? provider.enabled && supportsManualModels(provider) : false,
        ...(provider && canEditServerUrl(provider) ? { canEditServerUrl: true, serverUrl: provider.api.url ?? '' } : {}),
        manualModels: (provider?.manualModels ?? []).map(publicManualModel),
      };
    };
    const customById = new Map(
      registry.providers
        .filter(rp => rp.templateId === 'custom-openai' || rp.templateId === 'custom-anthropic')
        .map(rp => [rp.id, {
          kind: rp.templateId === 'custom-anthropic' ? 'anthropic' as const : 'openai' as const,
          baseUrl: rp.api.url ?? '',
          headers: rp.api.headers ?? {},
        }]),
    );
    const providerRows = catalog.map(p => ({
      id: p.id,
      name: p.name,
      favoriteName: favoriteProviderDisplayName(p),
      hasKey: Boolean(p.apiKey),
      freeAccess: !p.apiKey && (() => {
        const t = (registry.providers.find(rp => rp.id === p.id)?.templateId ?? p.id);
        const { getTemplateById } = require('../provider-templates.js');
        return getTemplateById(t)?.anonymousFreeModels === true;
      })(),
      authType: p.authType ?? 'api',
      ...accountField(p),
      ...canAddAccountField(p.id, p.authType, uiMode),
      ...keyAccountFields(registry.providers.find(rp => rp.id === p.id)),
      ...manualMetadata(p.id),
      // Count the same usable models shown below, not raw speech/guard/blocked entries.
      modelCount: p.models.filter(m => !m.hidden).length,
      ...(isProviderKind(p.id, 'github-copilot') ? { subscription: copilotSubscription(p.providerData) } : {}),
      ...(customById.has(p.id) ? { customEndpoint: customById.get(p.id) } : {}),
      models: p.models.map(m => ({
        id: m.id,
        name: m.name,
        ...(m.customDisplayName ? { customDisplayName: m.customDisplayName } : {}),
        ...(m.registryModelId ? { registryModelId: m.registryModelId } : {}),
        isFree: m.isFree ?? false,
        freeStatus: m.freeStatus,
        freeLabel: m.userMarkedFree ? 'Free (marked by you)' : m.localEndpoint ? 'Free (local)' : freeStatusLabel(m.freeStatus),
        ...(m.userMarkedFree ? { userMarkedFree: true } : {}),
        contextWindow: m.contextWindow,
        ...(intelligenceFor(m.id) ? { intelligence: { score: intelligenceFor(m.id)!.score, name: intelligenceFor(m.id)!.name } } : {}),
        cost: m.cost,
        referencePrice: m.referencePrice,
        claudeTransparentCompatible: supportsClaudeTransparentMode(m),
        ...(m.hidden ? { hidden: true } : {}),
        ...modelKindFields(registryById.get(p.id), m.id),
        ...(m.contextWindow !== undefined && estimatedIdsByProvider.get(p.id)?.has(m.id)
          ? { contextWindowEstimate: estimatedIdsByProvider.get(p.id)!.get(m.id) } : {}),
        ...(registryById.get(p.id)?.contextWindowOverrides?.[m.id]
          ? { contextWindowOverride: registryById.get(p.id)!.contextWindowOverrides![m.id]!.source } : {}),
        ...(registryById.get(p.id)?.modelTestResults?.[m.id]
          ? { testResult: registryById.get(p.id)!.modelTestResults![m.id]! } : {}),
        ...(manualIdsByProvider.get(p.id)?.has(m.id)
          ? { source: 'manual' as const } : {}),
      })),
    }));

    const providers: Array<(typeof providerRows)[number] & {
      renameOnlyModels?: Array<{ id: string; name: string; customDisplayName?: string; resetOnly?: boolean }>;
      disabled?: boolean;
      renameOnlyProvider?: boolean;
    }> = providerRows;

    // OAuth providers with 0 models are excluded by materializeOne (no models = not materialized).
    // Surface them anyway so their card appears and the user can click Refresh Models.
    const materializedIds = new Set(catalog.map(p => p.id));
    for (const rp of registry.providers) {
      if (rp.authType !== 'oauth'
        || !isUiCatalogOAuthProvider(rp.id, uiMode)
        || !rp.enabled
        || materializedIds.has(rp.id)) continue;
      let credential: string | null = null;
      let signInIssue: string | undefined;
      try {
        credential = await resolveProviderCredential(rp.id, rp.authRef);
      } catch (err) {
        // A stored sign-in that can no longer be used (expired or revoked refresh token).
        signInIssue = (err instanceof Error ? err.message : String(err))
          .replace(/\.?\s*Sign in again: relay-ai providers auth \S+/, '')   // the card has its own button
          .slice(0, 200);
      }
      // Nothing stored and nothing wrong: not a signed-in account, as before.
      if (!credential && signInIssue === undefined) continue;
      const needsSignIn = !credential;
      providers.push({
        id: rp.id,
        name: rp.name,
        favoriteName: favoriteProviderDisplayName({ id: rp.id, name: rp.name, authType: rp.authType, nameCustomized: rp.nameCustomized }),
        hasKey: !needsSignIn,
        // Keep an expired account on the page so it can be signed in again, renamed or removed.
        ...(needsSignIn ? { needsSignIn: true, signInIssue } : {}),
        freeAccess: false,
        authType: 'oauth',
        ...(isProviderKind(rp.id, 'github-copilot') ? {} : accountFieldFrom(await readOAuthAccountLabel(rp))),
        ...canAddAccountField(rp.id, 'oauth', uiMode),
        ...manualMetadata(rp.id),
        modelCount: needsSignIn ? getAgentProviderModels(rp).length : 0,
        ...(isProviderKind(rp.id, 'github-copilot') && !needsSignIn ? { subscription: copilotSubscription(undefined) } : {}),
        models: [],
      });
    }

    // Empty configured API providers need a browser entry to add their first model.
    // Do not restore providers excluded by a launch target's compatibility filter.
    if (!target && !codexSubagents) {
      for (const rp of registry.providers) {
        if (!rp.enabled || !supportsManualModels(rp) || materializedIds.has(rp.id)
          || getProviderModels(rp).length !== 0) continue;
        const credential = await resolveProviderCredential(rp.id, rp.authRef).catch(() => null);
        providers.push({
          id: rp.id,
          name: rp.name,
          favoriteName: favoriteProviderDisplayName({ id: rp.id, name: rp.name, authType: rp.authType, nameCustomized: rp.nameCustomized }),
          hasKey: Boolean(credential),
          freeAccess: false,
          authType: rp.authType ?? 'api',
          modelCount: 0,
          ...manualMetadata(rp.id),
          ...(customById.has(rp.id) ? { customEndpoint: customById.get(rp.id) } : {}),
          models: [],
        });
      }
    }

    if (manageNames) {
      // Stored but unavailable models are rename-only. Keep them out of `models`,
      // which is also consumed by launch, favorites, testing, and pool pickers.
      for (const rp of registry.providers) {
        const row = providers.find(p => p.id === rp.id);
        const listed = new Set(row?.models.map(m => m.registryModelId ?? m.id));
        const extra = getProviderModels(rp).filter(m => !listed.has(m.id)).map(m => ({
          id: m.id, name: m.name, customDisplayName: getModelDisplayNameOverride(rp, m.id),
        }));
        const present = new Set([...listed, ...extra.map(m => m.id)]);
        const missing = Object.entries(rp.modelDisplayNameOverrides ?? {}).filter(([id]) => !present.has(id))
          .map(([id, customDisplayName]) => ({ id, name: id, customDisplayName, resetOnly: true }));
        const renameOnlyModels = [...extra, ...missing];
        if (!renameOnlyModels.length) continue;
        if (row) row.renameOnlyModels = renameOnlyModels;
        else providers.push({
          id: rp.id, name: rp.name, favoriteName: rp.name, hasKey: false, freeAccess: false,
          authType: rp.authType ?? 'api', modelCount: 0, supportsManualModels: false, manualModels: [],
          ...(!rp.enabled ? { disabled: true } : {}), models: [], renameOnlyModels, renameOnlyProvider: true,
        });
      }
    }

    // The virtual model is a launch choice, not a provider to configure.
    const poolTarget = target ? POOL_TARGET_FOR_LAUNCH[target] : undefined;
    if (poolTarget) {
      const pool = parseFreePool(loadPreferences().freePool);
      const entry = poolCatalogEntry(pool, pool.receipts, poolTarget);
      if (entry) (providers as any[]).unshift({ id: 'relay-free-pool', name: 'Relay Free Pool',
        favoriteName: 'Relay Free Pool', hasKey: true, authType: 'none', modelCount: 1,
        models: [{ id: 'relay-free-pool', name: 'Relay Free Pool', contextWindow: entry.context_window,
          freeStatus: 'verified_free', isFree: true, claudeTransparentCompatible: true, cost: { input: 0, output: 0 } }] });
    }
    sendJson(res, 200, { providers });
  } catch (err) {
    sendCatalogFetchError(res, err, 'Model fetch');
  }
}

function publicManualModel(model: ManualModel) {
  return {
    id: model.id,
    name: model.name,
    contextWindow: model.contextWindow,
    validatedAt: model.validatedAt,
    source: 'manual' as const,
  };
}

async function handleHideModel(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: unknown; modelId?: unknown; hidden?: unknown };
    if (typeof body.providerId !== 'string' || !body.providerId.trim()
      || typeof body.modelId !== 'string' || !body.modelId.trim()
      || typeof body.hidden !== 'boolean') {
      sendJson(res, 400, { ok: false, error: 'providerId, modelId and hidden (true/false) are required' });
      return;
    }
    const result = setModelHidden(body.providerId.trim(), body.modelId.trim(), body.hidden);
    sendJson(res, result.ok ? 200 : 404, result);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be valid JSON' });
  }
}

async function handleMarkModelFree(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: unknown; modelId?: unknown; free?: unknown };
    if (typeof body.providerId !== 'string' || !body.providerId.trim()
      || typeof body.modelId !== 'string' || !body.modelId.trim()
      || typeof body.free !== 'boolean') {
      sendJson(res, 400, { ok: false, error: 'providerId, modelId and free (true/false) are required' });
      return;
    }
    const result = setModelMarkedFree(body.providerId.trim(), body.modelId.trim(), body.free);
    sendJson(res, result.ok ? 200 : 404, result);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be valid JSON' });
  }
}

/** Model type for the Type column: picked by the user, learned from a Test, from models.dev, or guessed from the name. */
function modelKindFields(provider: RegistryProvider | undefined, modelId: string):
  { kind?: ModelKind | 'not-chat'; kindSource?: 'manual' | 'test' | 'models.dev' | 'name' } {
  if (!provider) return {};
  const manual = provider.modelKindOverrides?.[modelId];
  if (manual) return { kind: manual, kindSource: 'manual' };
  if (provider.nonChatModelIds?.includes(modelId)) return { kind: 'not-chat', kindSource: 'test' };
  const guessed = guessModelKindFromName(modelId);
  if (provider.chatModelIds?.includes(modelId)) {
    return nameKindOutranksChatTest(guessed) ? { kind: guessed, kindSource: 'name' } : { kind: 'chat', kindSource: 'test' };
  }
  const known = modelsDevModelKind(provider.id, modelId);
  if (known) return { kind: known, kindSource: 'models.dev' };
  return guessed ? { kind: guessed, kindSource: 'name' } : {};
}

async function handleSetModelKind(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: unknown; modelId?: unknown; kind?: unknown };
    if (typeof body.providerId !== 'string' || typeof body.modelId !== 'string'
      || (body.kind !== null && (typeof body.kind !== 'string' || !(MODEL_KINDS as readonly string[]).includes(body.kind)))) {
      sendJson(res, 400, { ok: false, error: `providerId, modelId and kind (${MODEL_KINDS.join(', ')}, or null to reset) are required` });
      return;
    }
    const result = setModelKindOverride(body.providerId, body.modelId, body.kind as ModelKind | null);
    sendJson(res, result.ok ? 200 : 400, result);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be valid JSON' });
  }
}

async function handleHideManyModels(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: unknown; modelIds?: unknown; hidden?: unknown };
    if (typeof body.providerId !== 'string' || typeof body.hidden !== 'boolean'
      || !Array.isArray(body.modelIds) || !body.modelIds.every(id => typeof id === 'string')) {
      sendJson(res, 400, { ok: false, error: 'providerId, modelIds (list) and hidden (true/false) are required' });
      return;
    }
    const result = setModelsHidden(body.providerId, body.modelIds as string[], body.hidden);
    sendJson(res, result.ok ? 200 : 404, result);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be valid JSON' });
  }
}

async function handleSetModelDisplayName(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let body: { providerId?: unknown; modelId?: unknown; displayName?: unknown } | null;
  try {
    body = JSON.parse(await readBody(req)) as typeof body;
  } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be valid JSON' });
    return;
  }
  if (typeof body?.providerId !== 'string' || !body.providerId.trim() || typeof body.modelId !== 'string'
    || (body.displayName !== null && typeof body.displayName !== 'string')) {
    sendJson(res, 400, { ok: false, error: 'providerId, modelId and displayName (text, or null to reset) are required' });
    return;
  }
  try {
    const result = setModelDisplayNameOverride(body.providerId.trim(), body.modelId, body.displayName);
    sendJson(res, result.ok ? 200 : 400, result);
  } catch {
    sendJson(res, 500, { ok: false, error: 'Could not save the model display name.' });
  }
}

async function handleSetContextWindow(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: unknown; modelId?: unknown; contextWindow?: unknown };
    if (typeof body.providerId !== 'string' || !body.providerId.trim()
      || typeof body.modelId !== 'string' || !body.modelId.trim()
      || (body.contextWindow !== null && typeof body.contextWindow !== 'number')) {
      sendJson(res, 400, { ok: false, error: 'providerId, modelId and contextWindow (a number, or null to reset) are required' });
      return;
    }
    const result = setContextWindowOverride(body.providerId.trim(), body.modelId.trim(), body.contextWindow as number | null, 'user');
    sendJson(res, result.ok ? 200 : 400, result);
  } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be valid JSON' });
  }
}

/** Free context-size check for one model of a custom endpoint (the browser runs it model by model). */
async function handleMeasureContextWindow(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let body: { providerId?: unknown; modelId?: unknown };
  try { body = JSON.parse(await readBody(req)); } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be valid JSON' }); return;
  }
  if (typeof body.providerId !== 'string' || typeof body.modelId !== 'string') {
    sendJson(res, 400, { ok: false, error: 'providerId and modelId required' }); return;
  }
  const provider = loadRegistry().providers.find(p => p.id === body.providerId);
  const cachedModel = provider?.enabled ? getProviderModels(provider).find(model => model.id === body.modelId) : undefined;
  if (!provider || !cachedModel) {
    sendJson(res, 400, { ok: false, error: 'Model is unavailable.' }); return;
  }
  // The probe asks for a huge output size, so it only runs where that cannot cost money: custom
  // endpoints (the user's own server) and free models (the Free Pool needs a measured size).
  if (!customEndpointKind(provider)
    && !isFreeStatus(classifyFreeStatus({ model: cachedModel, providerId: provider.id, templateId: provider.templateId }))) {
    sendJson(res, 400, { ok: false, error: 'Measuring context sizes is only available for custom endpoints and free models.' }); return;
  }
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  try {
    const { checkContextWindow } = await import('../test-model.js');
    const context = await checkContextWindow(provider.id, body.modelId, controller.signal);
    if (!res.destroyed) sendJson(res, 200, { ok: true, context });
  } catch {
    if (!res.destroyed) sendJson(res, 200, { ok: false, error: 'Could not check this model.' });
  }
}

async function handleManualModel(req: IncomingMessage, res: ServerResponse, action: 'add' | 'remove'): Promise<void> {
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(await readBody(req));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('object required');
    body = parsed as Record<string, unknown>;
  } catch {
    sendJson(res, 400, { ok: false, error: 'Request body must be a JSON object' });
    return;
  }
  const { providerId, modelId, displayName, contextWindow } = body;
  if (typeof providerId !== 'string' || !providerId.trim()
    || typeof modelId !== 'string' || !modelId.trim()) {
    sendJson(res, 400, { ok: false, error: 'providerId and modelId must be non-empty strings' });
    return;
  }
  if (action === 'add' && ((displayName !== undefined && typeof displayName !== 'string')
    || (contextWindow !== undefined && (typeof contextWindow !== 'number'
      || !Number.isSafeInteger(contextWindow) || contextWindow <= 0)))) {
    sendJson(res, 400, { ok: false, error: 'displayName must be a string and contextWindow must be a positive integer when provided' });
    return;
  }
  try {
    // Keep validation dependencies lazy; unrelated UI routes do not need them.
    const { addManualModel, removeManualModel } = await import('../registry/manual-models.js');
    const result = action === 'add'
      ? await addManualModel({
        providerId: providerId.trim(), modelId: modelId.trim(),
        ...(typeof displayName === 'string' && displayName.trim() ? { displayName: displayName.trim() } : {}),
        ...(typeof contextWindow === 'number' ? { contextWindow } : {}),
      })
      : removeManualModel(providerId.trim(), modelId.trim());
    sendJson(res, 200, {
      ok: result.ok,
      ...(!result.ok ? { error: result.error ?? 'Manual model operation failed' } : {}),
      ...(result.ok && 'model' in result && result.model ? { model: publicManualModel(result.model) } : {}),
    });
  } catch {
    sendJson(res, 500, { ok: false, error: `Unable to ${action} manual model. Please try again.` });
  }
}

function copilotSubscription(providerData?: Record<string, unknown>): { tier: 'free' | 'paid' | 'unknown'; label: string } {
  const tier = copilotPlanTier(providerData);
  if (tier === 'free') return { tier, label: 'Copilot Free' };
  if (tier === 'paid') return { tier, label: 'Copilot Paid' };
  return { tier, label: 'Plan unverified' };
}

async function handlePostKeys(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req));
    const { providerId, key, confirmOverwrite } = body;
    if (!providerId || typeof providerId !== 'string') {
      sendJson(res, 400, { error: 'providerId required' }); return;
    }
    if (!key || typeof key !== 'string' || key.trim().length === 0) {
      sendJson(res, 400, { error: 'key must be a non-empty string' }); return;
    }
    // A numbered OpenCode account (`zen-2`) keeps its key in the item its registry entry names.
    const numberedOpencode = ['zen', 'go'].includes(providerKind(providerId)) && providerKind(providerId) !== providerId;
    const ownAuthRef = numberedOpencode ? loadRegistry().providers.find(p => p.id === providerId)?.authRef : undefined;
    const authRef = preferredRelayCredentialAuthRef(providerId, ownAuthRef ?? `keyring:provider:${providerId}`);
    const existing = await readStoredProviderCredential(authRef)
      ?? (providerId === 'go' || providerId === 'zen'
        ? await readStoredProviderCredential('keyring:global:opencode')
        : null);
    if (existing && existing !== key.trim() && confirmOverwrite !== true) {
      sendJson(res, 409, { ok: false, needsConfirmation: true, error: 'A different key is already stored in Relay.' });
      return;
    }
    const saved = await saveProviderCredential(authRef, key.trim());
    if (saved) {
      // A successful storage call alone does not prove that later launches use this key.
      const stored = await readStoredProviderCredential(authRef);
      if (stored !== key.trim()) {
        sendJson(res, 500, { ok: false, error: 'The replacement key could not be read back. It has not been verified as saved.' });
        return;
      }
      const registryProvider = loadRegistry().providers.find(p => p.id === providerId);
      if (registryProvider) {
        const effective = await resolveProviderCredential(providerId, registryProvider.authRef);
        if (effective !== key.trim()) {
          sendJson(res, 409, { ok: false, error: 'Key saved, but another credential setting overrides it. Tests and launches would still use that other credential.' });
          return;
        }
      }
      sendJson(res, 200, { ok: true });
    } else {
      sendJson(res, 500, { error: 'Credential store unavailable — key not saved' });
    }
  } catch (err) {
    sendJson(res, 400, { error: 'Could not save and verify the provider key.' });
  }
}

const CUSTOM_TEMPLATES = [
  { id: '__custom_openai__', name: 'Custom OpenAI-compatible', signupUrl: null, authType: 'api', custom: true },
  { id: '__custom_anthropic__', name: 'Custom Anthropic-compatible', signupUrl: null, authType: 'api', custom: true },
] as const;

function handleGetTemplates(res: ServerResponse): void {
  const registry = loadRegistry();
  const configured = new Set(registry.providers.map(p => p.id));

  const templates = new Map<string, any>();
  const apiTemplates = listAddableTemplates(configured).map(t => ({
    id: t.id,
    name: t.name,
    signupUrl: t.signupUrl ?? null,
    authType: t.authType,
    anonymousFreeModels: t.anonymousFreeModels ?? false,
    urlPrompt: t.urlPrompt ?? null,
    accountIdPrompt: t.accountIdPrompt ?? null,
    defaultBaseUrl: t.defaultBaseUrl ?? null,
    apiKeyOptional: t.apiKeyOptional ?? false,
    noApiKey: t.noApiKey ?? false,
    setupNote: t.setupNote ?? null,
    authMethods: t.authMethods ?? [t.authType],
    custom: false,
  }));
  for (const template of apiTemplates) templates.set(template.id, template);

  const oauthTemplates = listVisibleOAuthTemplates(configured)
    .map(t => ({
      id: t.id,
      name: t.name,
      signupUrl: t.signupUrl ?? null,
      authType: t.authType,
      authMethods: t.authMethods ?? [t.authType],
      subscriptionRisk: t.subscriptionRisk ?? false,
      custom: false,
    }));
  for (const template of oauthTemplates) {
    const existing = templates.get(template.id);
    if (existing) {
      templates.set(template.id, {
        ...existing,
        authMethods: [...new Set([...(existing.authMethods ?? []), ...(template.authMethods ?? [])])],
        subscriptionRisk: template.subscriptionRisk,
      });
    } else {
      templates.set(template.id, template);
    }
  }

  // A provider that is already set up stays in the list so another account can be added from it.
  // Same-credential duplicates are refused by the add paths themselves.
  const configuredKinds = new Set(registry.providers.map(p => providerKind(p.id)));
  for (const t of listAccountTemplates()) {
    if (t.addable === false || ['zen', 'go'].includes(t.id) || !configuredKinds.has(t.id)) continue;
    templates.set(t.id, {
      id: t.id, name: t.name, signupUrl: t.signupUrl ?? null, authType: t.authType,
      anonymousFreeModels: t.anonymousFreeModels ?? false, urlPrompt: t.urlPrompt ?? null,
      accountIdPrompt: t.accountIdPrompt ?? null, defaultBaseUrl: t.defaultBaseUrl ?? null,
      apiKeyOptional: t.apiKeyOptional ?? false, noApiKey: t.noApiKey ?? false,
      setupNote: t.setupNote ?? null, authMethods: t.authMethods ?? [t.authType], custom: false, addAnother: true,
    });
  }
  for (const t of [...listVisibleOAuthTemplates(), ...(getTemplateById('cline-pass') ? [getTemplateById('cline-pass')!] : [])]) {
    if (templates.has(t.id) || !configuredKinds.has(t.id) || !supportsAdditionalOAuthAccounts(t.id)) continue;
    templates.set(t.id, {
      id: t.id, name: t.name, signupUrl: t.signupUrl ?? null, authType: t.authType,
      authMethods: t.authMethods ?? [t.authType], subscriptionRisk: t.subscriptionRisk ?? false,
      custom: false, addAnother: true, oauthOnlyAdd: true,
    });
  }

  const sorted = [...templates.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));
  sendJson(res, 200, { templates: [...sorted, ...CUSTOM_TEMPLATES] });
}

async function handleAddCustomProvider(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as {
      kind?: string; displayName?: string; baseUrl?: string; apiKey?: string;
      headers?: Record<string, string>; confirmDuplicate?: boolean;
    };
    const { kind, displayName, baseUrl, apiKey = '', headers, confirmDuplicate } = body;
    if (kind !== 'openai' && kind !== 'anthropic') {
      sendJson(res, 400, { error: 'kind must be "openai" or "anthropic"' }); return;
    }
    if (!displayName?.trim()) {
      sendJson(res, 400, { error: 'displayName required' }); return;
    }
    if (!baseUrl?.trim()) {
      sendJson(res, 400, { error: 'baseUrl required' }); return;
    }
    const result = await addCustomEndpointProvider({
      kind: kind as CustomEndpointKind,
      displayName: displayName.trim(),
      baseUrl: baseUrl.trim(),
      apiKey: apiKey.trim(),
      allowInsecureLocal: true,
      headers: headers && Object.keys(headers).length > 0 ? headers : undefined,
      confirmDuplicate: confirmDuplicate === true,
    });
    if (result.added) {
      sendJson(res, 200, {
        ok: true,
        name: displayName.trim(),
        count: result.modelCount ?? 0,
        ...(result.incomplete ? { incomplete: result.incomplete } : {}),
      });
    } else {
      sendJson(res, 200, {
        ok: false,
        error: result.error,
        hint: result.hint,
        ...(result.code ? { code: result.code } : {}),
        ...(result.duplicateOf ? { duplicateOf: result.duplicateOf } : {}),
      });
    }
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleEditCustomProvider(
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as {
      providerId?: string;
      displayName?: string;
      baseUrl?: string;
      apiKey?: string;
      headers?: Record<string, string>;
      saveAnyway?: boolean;
    };
    if (!body.providerId?.trim()) {
      sendJson(res, 400, { error: 'providerId required' });
      return;
    }
    const result = await updateCustomEndpointProvider({
      providerId: body.providerId.trim(),
      displayName: body.displayName?.trim(),
      baseUrl: body.baseUrl?.trim(),
      apiKey: body.apiKey?.trim(),
      headers: body.headers,
      allowInsecureLocal: true,
      saveAnyway: body.saveAnyway === true,
    });
    if (result.updated) {
      sendJson(res, 200, {
        ok: true,
        name: result.provider?.name ?? body.providerId,
        count: result.modelCount ?? 0,
        ...(result.modelsStale ? { modelsStale: true } : {}),
        ...(result.incomplete ? { incomplete: result.incomplete } : {}),
      });
    } else {
      sendJson(res, 200, {
        ok: false,
        error: result.error,
        hint: result.hint,
        ...(result.code ? { code: result.code } : {}),
        ...(result.canSaveAnyway ? { canSaveAnyway: true } : {}),
      });
    }
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleAddProvider(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req));
    const { templateId, key, baseUrl, accountId } = body;
    if (!templateId || typeof templateId !== 'string') {
      sendJson(res, 400, { error: 'templateId required' }); return;
    }
    const { listSupportedTemplates, listAccountTemplates } = await import('../provider-templates.js');
    const addAccount = body.addAccount === true;
    const template = (addAccount ? listAccountTemplates() : listSupportedTemplates()).find(t => t.id === templateId)
      ?? (addAccount ? listSupportedTemplates().find(t => t.id === templateId) : undefined);
    if (!template) {
      sendJson(res, 404, { error: `Template '${templateId}' not found` }); return;
    }
    if (addAccount && !supportsAdditionalApiAccounts(template)) {
      sendJson(res, 400, { error: `A second account is not available for ${template.name}.` }); return;
    }
    const rawKey = typeof key === 'string' ? key.trim() : '';
    if (!rawKey && !template.anonymousFreeModels && !template.apiKeyOptional) {
      sendJson(res, 400, { error: 'key must be a non-empty string' }); return;
    }
    const keyText = template.apiKeyOptional && !rawKey && !template.anonymousFreeModels ? template.id : rawKey;

    let baseUrlOverride: string | undefined;
    if (template.accountIdPrompt) {
      const rawAccountId = typeof accountId === 'string' ? accountId.trim() : '';
      if (!rawAccountId) {
        sendJson(res, 400, { error: 'accountId required' }); return;
      }
      baseUrlOverride = template.defaultBaseUrl?.replace('{ACCOUNT_ID}', rawAccountId);
    } else if (template.urlPrompt) {
      baseUrlOverride = typeof baseUrl === 'string' ? baseUrl.trim() : '';
      if (!baseUrlOverride) {
        sendJson(res, 400, { error: 'baseUrl required' }); return;
      }
      const usesHttp = /^http:\/\//i.test(baseUrlOverride);
      const valid = await validateCustomEndpointUrl(baseUrlOverride, { allowInsecureLocal: usesHttp });
      if (!valid.ok) {
        sendJson(res, 400, { error: valid.error ?? 'Invalid URL', hint: valid.hint }); return;
      }
    }

    const replaceExisting = template.id === 'cline-pass' && body.replaceExisting === true;
    const result: AddTemplateResult = await addProviderFromTemplate(template, keyText, {
      baseUrl: baseUrlOverride,
      replaceExisting,
      ...(addAccount ? { addAccount: true } : {}),
    });
    if (result.added) {
      sendJson(res, 200, { ok: true, name: result.addedNames?.join(' + ') ?? result.provider?.name ?? template.name, count: result.modelCount ?? 0, ...(result.notice ? { notice: result.notice } : {}) });
    } else {
      sendJson(res, 200, { ok: false, error: result.error, hint: result.hint, ...(result.code ? { code: result.code } : {}) });
    }
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleRefreshAll(res: ServerResponse): Promise<void> {
  try {
    const result = await refreshAllProviderModels(async provider => {
      if (!provider.authRef) return null;
      return resolveProviderCredential(provider.id, provider.authRef);
    });
    // Return per-provider summary: id, name, ok, count
    const summary = result.refreshed.map(r => {
      // OAuth providers can't refresh model lists via the standard API endpoint —
      // the token is for user sessions, not model discovery. This is expected, not broken.
      const isOAuthExpected = !r.ok && !r.skipped && r.reason?.includes('OAuth token');
      return {
        id: r.id,
        name: r.name,
        ok: r.ok || isOAuthExpected,
        count: r.modelCount ?? r.previousModelCount ?? 0,
        skipped: r.skipped ?? isOAuthExpected,
        oauthWarning: isOAuthExpected,
        reason: r.reason,
        ...(r.notice ? { notice: r.notice } : {}),
      };
    });
    sendJson(res, 200, { ok: true, providers: summary, total: summary.reduce((n, p) => n + p.count, 0) });
  } catch (err) {
    sendJson(res, 500, { ok: false, error: String(err) });
  }
}

async function handleTestModel(req: IncomingMessage, res: ServerResponse): Promise<void> {
  let body;
  try { body = JSON.parse(await readBody(req)); } catch {
    sendJson(res, 400, { ok: false, error: 'Invalid request.' }); return;
  }
  if (!body || typeof body.providerId !== 'string' || !body.providerId.trim()
    || typeof body.modelId !== 'string' || !body.modelId.trim()) {
    sendJson(res, 400, { ok: false, error: 'providerId and modelId required' }); return;
  }
  const controller = new AbortController();
  const cancel = () => { if (!res.writableEnded) controller.abort(); };
  res.on('close', cancel);
  try {
    const member = { providerId: body.providerId.trim(), modelId: body.modelId.trim() };
    const initial = parseFreePool(loadPreferences().freePool);
    const startedAt = Date.now();
    const sameTest = modelTestGuard(member);
    const current = () => memberUnchanged(member, initial, loadPreferences().freePool) && sameTest();
    const { testModel } = await import('../test-model.js');
    const result = await testModel(member.providerId, member.modelId, controller.signal);
    if ((!result.ok && result.poolFailure?.kind === 'canceled') || !current()) {
      if (!res.destroyed) sendJson(res, 200, result);
      return;
    }
    // A passing Test also confirms the context size, but only where the probe (which asks for a huge
    // output size) cannot cost money: custom endpoints and free models. Best effort; never fails the Test.
    let context: { measured?: number; previous?: number; updated?: boolean; saved?: boolean; keptManual?: boolean; notChat?: boolean } | undefined;
    if (result.ok && !controller.signal.aborted) {
      try {
        const provider = loadRegistry().providers.find(p => p.id === member.providerId);
        const cachedModel = provider ? getProviderModels(provider).find(m => m.id === member.modelId) : undefined;
        if (provider && cachedModel) {
          const probeAllowed = customEndpointKind(provider)
            || isFreeStatus(classifyFreeStatus({ model: cachedModel, providerId: provider.id, templateId: provider.templateId }));
          // Ollama states its sizes on a read-only lookup, so that is safe even for cloud models.
          if (probeAllowed || providerKind(provider.id) === 'ollama') {
            const { checkContextWindow } = await import('../test-model.js');
            context = await checkContextWindow(provider.id, cachedModel.id, controller.signal, { lookupOnly: !probeAllowed });
          }
        }
      } catch { /* the context check is optional */ }
    }
    if (result.ok && !current()) {
      if (!res.destroyed) sendJson(res, 200, { ...result, context });
      return;
    }
    // Local log of the latest Test (skipped when the user cancelled it).
    if (!controller.signal.aborted) {
      try {
        const measuredCtx = typeof context?.measured === 'number' && context.measured > 0 ? context.measured : undefined;
        recordModelTestResult(member.providerId, member.modelId, result.ok
          ? {
              ok: true,
              latencyMs: result.latencyMs,
              toolsPassed: result.toolsPassed,
              ...(context ? { contextConfirmed: measuredCtx !== undefined } : {}),
              ...(measuredCtx ? { contextWindow: measuredCtx } : {}),
            }
          : {
              ok: false,
              ...(result.error ? { error: result.error } : {}),
              ...('transient' in result && result.transient ? { transient: true } : {}),
            });
      } catch { /* a logging failure must never fail the Test */ }
    }
    // Record the log before yielding to a concurrent Test at the health lock.
    if (!result.ok && !controller.signal.aborted) {
      invalidateUiPoolMember(member.providerId, member.modelId);
      if (result.poolFailure) {
        await recordUiPoolTestFailure(member.providerId, member.modelId, result.poolFailure, controller.signal);
      }
    }
    const poolResult = result.ok && !controller.signal.aborted
      ? await verifyUiPoolMember(member.providerId, member.modelId, controller.signal, {
        initial, startedAt,
        evidence: { text: 'passed', tools: result.toolsPassed ? 'passed' : 'failed' },
      })
      : undefined;
    if (!res.destroyed) sendJson(res, 200, { ...result, ...(context ? { context } : {}), ...(poolResult ? { pool: poolResult } : {}) });
  } catch {
    if (!res.destroyed) sendJson(res, 500, { ok: false, error: 'Model test failed. Try again.' });
  } finally { res.removeListener('close', cancel); }
}

async function handleProviderRefresh(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req));
    const { providerId } = body;
    if (!providerId || typeof providerId !== 'string') {
      sendJson(res, 400, { error: 'providerId required' }); return;
    }
    const registry = loadRegistry();
    const registryProvider = registry.providers.find(p => p.id === providerId);
    if (!registryProvider) {
      sendJson(res, 200, { ok: false, error: 'Provider not found in registry' }); return;
    }
    // A key typed into the UI is a one-request override. Do not let env/keychain
    // resolution silently replace it before the provider API sees the request.
    const explicitKey = typeof body.key === 'string' ? body.key.trim() : '';
    const apiKey = explicitKey || await resolveProviderCredential(providerId, registryProvider.authRef);
    // Use the same refresh path as `relay-ai providers refresh-models` so counts match CLI
    const result = await refreshProviderModels(providerId, apiKey, registry);
    // A cached fallback cannot validate the key the user is about to save.
    const unverified = explicitKey && result.skipped && resolveModelSource(registryProvider) !== 'manual-only';
    if (result.ok && !unverified) {
      sendJson(res, 200, {
        ok: true,
        count: result.modelCount ?? result.previousModelCount ?? getAgentProviderModels(registryProvider).length,
        ...(result.notice ? { notice: result.notice } : {}),
        ...(result.reason ? { warning: result.reason } : {}),
      });
    } else {
      sendJson(res, 200, { ok: false, error: result.reason ?? 'Refresh failed' });
    }
  } catch (err) {
    sendJson(res, 200, { ok: false, error: String(err) });
  }
}

let intelligenceRefreshing = false;

async function intelligenceStatusBody() {
  const cache = loadIntelligenceCache();
  return {
    hasKey: await hasIntelligenceKey(),
    fetchedAt: cache?.fetchedAt && cache.models.length > 0 ? cache.fetchedAt : null,
    modelCount: cache?.models.length ?? 0,
    indexVersion: cache?.indexVersion ?? null,
    refreshing: intelligenceRefreshing,
    sourceUrl: AA_SITE_URL,
  };
}

function handleIntelligenceStatus(res: ServerResponse): void {
  void (async () => {
    const body = await intelligenceStatusBody();
    // Daily refresh: when the saved scores are a day old, update them in the background.
    if (body.hasKey && !intelligenceRefreshing && isIntelligenceStale(loadIntelligenceCache())) {
      intelligenceRefreshing = true;
      void refreshIntelligence().catch(() => {}).finally(() => { intelligenceRefreshing = false; });
    }
    sendJson(res, 200, { ...body, refreshing: intelligenceRefreshing });
  })();
}

async function handleIntelligenceKey(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { key?: unknown };
    const key = typeof body.key === 'string' ? body.key.trim() : '';
    if (!key) { sendJson(res, 400, { ok: false, error: 'Paste your Artificial Analysis API key.' }); return; }
    // Prove the key works before storing it.
    const { fetchIntelligenceScores, saveIntelligenceKey: save } = await import('../intelligence/artificial-analysis.js');
    const cache = await fetchIntelligenceScores(key);
    if (!(await save(key))) { sendJson(res, 200, { ok: false, error: 'Could not store the key in the system credential store.' }); return; }
    const { writeIntelligenceCache } = await import('../intelligence/artificial-analysis.js');
    writeIntelligenceCache(cache);
    sendJson(res, 200, { ok: true, ...(await intelligenceStatusBody()) });
  } catch (err) {
    sendJson(res, 200, { ok: false, error: err instanceof IntelligenceError ? err.message : 'Could not check the key.' });
  }
}

async function handleIntelligenceRefresh(res: ServerResponse): Promise<void> {
  try {
    intelligenceRefreshing = true;
    await refreshIntelligence();
    sendJson(res, 200, { ok: true, ...(await intelligenceStatusBody()) });
  } catch (err) {
    sendJson(res, 200, { ok: false, error: err instanceof IntelligenceError ? err.message : 'Refresh failed.' });
  } finally { intelligenceRefreshing = false; }
}

/** Saved usage; accounts never checked are checked once here (first view after sign-in or install). */
async function handleGetUsage(res: ServerResponse): Promise<void> {
  try {
    sendJson(res, 200, { ok: true, accounts: await readRelayAccountUsage({ fetchMissing: true }) });
  } catch {
    sendJson(res, 500, { ok: false, error: 'Could not read usage.' });
  }
}

/** Manual usage check: one account (`providerId`) or every signed-in account. */
async function handleUsageRefresh(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const raw = await readBody(req);
    const body = (raw.trim() ? JSON.parse(raw) : {}) as { providerId?: unknown };
    if (body.providerId !== undefined && typeof body.providerId !== 'string') {
      sendJson(res, 400, { ok: false, error: 'providerId must be a string' }); return;
    }
    const providerIds = typeof body.providerId === 'string' ? [body.providerId] : undefined;
    sendJson(res, 200, { ok: true, accounts: await getRelayAccountUsage({ providerIds }) });
  } catch {
    sendJson(res, 400, { ok: false, error: 'Could not check usage.' });
  }
}

async function handleIntelligenceRemove(res: ServerResponse): Promise<void> {
  await removeIntelligence();
  sendJson(res, 200, { ok: true, ...(await intelligenceStatusBody()) });
}

/** Built-in providers that ask for a server address when added (Ollama, LM Studio, …) can have it changed later. */
function canEditServerUrl(provider: RegistryProvider): boolean {
  if (customEndpointKind(provider)) return false;
  const template = getTemplateById(provider.templateId ?? providerKind(provider.id));
  return Boolean(template?.urlPrompt && !template.accountIdPrompt);
}

async function handleEditServerUrl(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: unknown; baseUrl?: unknown };
    if (typeof body.providerId !== 'string' || typeof body.baseUrl !== 'string' || !body.baseUrl.trim()) {
      sendJson(res, 400, { ok: false, error: 'providerId and baseUrl required' }); return;
    }
    const registry = loadRegistry();
    const provider = registry.providers.find(p => p.id === body.providerId);
    if (!provider || !canEditServerUrl(provider)) {
      sendJson(res, 400, { ok: false, error: 'This provider has no server address to edit.' }); return;
    }
    const newUrl = body.baseUrl.trim().replace(/\/+$/, '');
    const valid = await validateCustomEndpointUrl(newUrl, { allowInsecureLocal: /^http:\/\//i.test(newUrl) });
    if (!valid.ok) { sendJson(res, 400, { ok: false, error: valid.error ?? 'Invalid URL', hint: valid.hint }); return; }
    const previous = provider.api.url ?? '';
    if (previous.replace(/\/+$/, '') === newUrl) { sendJson(res, 200, { ok: true, unchanged: true }); return; }
    const apiKey = await resolveProviderCredential(provider.id, provider.authRef);
    const current = loadRegistry().providers.find(p => p.id === provider.id);
    if (!current || !sameProviderTarget(current, provider)) {
      sendJson(res, 200, { ok: false, error: 'Provider was changed during the edit. Try again.' }); return;
    }
    // Probe the candidate in memory. Refresh checks the original endpoint again
    // when it commits the new address and the discovered models together.
    const refreshed = await refreshProviderModels(provider.id, apiKey, registry, valid.normalizedUrl ?? newUrl);
    if (!refreshed.ok || refreshed.skipped) {
      sendJson(res, 200, { ok: false, error: refreshed.reason ?? 'Could not read models from that address.' }); return;
    }
    sendJson(res, 200, { ok: true, count: refreshed.modelCount ?? 0 });
  } catch (err) {
    sendJson(res, 200, { ok: false, error: err instanceof Error ? err.message : 'Could not change the address.' });
  }
}

async function handleRenameProvider(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: string; name?: string };
    const providerId = typeof body.providerId === 'string' ? body.providerId.trim() : '';
    if (!providerId || typeof body.name !== 'string') {
      sendJson(res, 400, { error: 'providerId and name required' }); return;
    }
    const result = renameProvider(providerId, body.name);
    if (result.renamed) {
      sendJson(res, 200, { ok: true, name: result.name });
    } else {
      sendJson(res, 200, { ok: false, error: result.error });
    }
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleDeleteProvider(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: string };
    const { providerId } = body;
    if (!providerId || typeof providerId !== 'string') {
      sendJson(res, 400, { error: 'providerId required' }); return;
    }
    const result = await removeProviderFromRegistry(providerId);
    if (result.removed) {
      sendJson(res, 200, { ok: true, name: result.name });
    } else {
      sendJson(res, 200, { ok: false, error: result.error ?? 'Provider not found' });
    }
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

const DEVICE_CODE_PROVIDER_IDS = new Set(['xai-oauth', 'openai-oauth', 'github-copilot', 'cline-pass']);
const PKCE_PROVIDER_IDS = new Set(['claude-code', 'antigravity']);
// Device-code OAuth can be started from any UI. The local (full) UI can also start
// the Antigravity browser sign-in, after the account-risk confirmation; Claude Code's
// pasted-code flow stays in the terminal. Docker/server admin UI stays device-code only.
function canStartOAuthFromUi(providerId: string, uiMode?: 'full' | 'server'): boolean {
  const kind = providerKind(providerId);
  if (DEVICE_CODE_PROVIDER_IDS.has(kind)) return true;
  return uiMode !== 'server' && PKCE_PROVIDER_IDS.has(kind);
}

function isUiCatalogOAuthProvider(providerId: string, uiMode?: 'full' | 'server'): boolean {
  const kind = providerKind(providerId);
  if (DEVICE_CODE_PROVIDER_IDS.has(kind)) return true;
  if (uiMode === 'server') return false;
  return PKCE_PROVIDER_IDS.has(kind);
}

async function refreshOAuthProviderModels(providerId: string): Promise<void> {
  const registry = loadRegistry();
  const entry = registry.providers.find(p => p.id === providerId);
  if (!entry) return;
  const apiKey = await resolveProviderCredential(providerId, entry.authRef);
  await refreshProviderModels(providerId, apiKey, registry);
}

async function handleOAuthStart(
  req: IncomingMessage,
  res: ServerResponse,
  opts: { uiMode?: 'full' | 'server' } = {},
): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { providerId?: string; riskAcknowledgement?: unknown; addAccount?: unknown };
    const { providerId } = body;
    if (!providerId || !canStartOAuthFromUi(providerId, opts.uiMode)) {
      sendJson(res, 400, { error: 'Unsupported OAuth provider.' }); return;
    }
    // `providerId` is the provider kind (adding or first sign-in) or an existing account id (sign in again).
    const kind = providerKind(providerId);
    const addAccount = body.addAccount === true;
    if (addAccount && !supportsAdditionalOAuthAccounts(kind)) {
      sendJson(res, 400, { error: 'A second account for this provider is not available yet.' }); return;
    }

    const sessionId = randomUUID();

    if (kind === 'xai-oauth') {
      const device = await requestXaiDeviceCode();
      const url = device.verification_uri_complete ?? device.verification_uri;
      const session: OAuthSession = { status: 'pending', url, userCode: device.user_code, providerId };
      oauthSessions.set(sessionId, session);

      pollXaiDeviceCodeToken(device).then(async tokens => {
        const savedId = await saveNativeOAuthCredential(providerId, tokens, undefined, undefined, { addAccount });
        await refreshOAuthProviderModels(typeof savedId === 'string' ? savedId : providerId);
        oauthSessions.set(sessionId, { ...session, status: 'done' });
      }).catch(err => {
        oauthSessions.set(sessionId, { ...session, status: 'error', error: err instanceof Error ? err.message : String(err) });
      });

      sendJson(res, 200, { sessionId, url, userCode: device.user_code });
      return;
    }

    if (kind === 'github-copilot') {
      const device = await requestGithubDeviceCode();
      const url = device.verification_uri;
      const session: OAuthSession = { status: 'pending', url, userCode: device.user_code, providerId };
      oauthSessions.set(sessionId, session);

      pollGithubDeviceCodeToken(device).then(async tokens => {
        const savedId = await saveNativeOAuthCredential(providerId, tokens, undefined, undefined, { addAccount });
        await refreshOAuthProviderModels(typeof savedId === 'string' ? savedId : providerId);
        oauthSessions.set(sessionId, { ...session, status: 'done' });
      }).catch(err => {
        oauthSessions.set(sessionId, { ...session, status: 'error', error: err instanceof Error ? err.message : String(err) });
      });

      sendJson(res, 200, { sessionId, url, userCode: device.user_code });
      return;
    }

    if (kind === 'cline-pass') {
      const device = await requestClinePassDeviceCode();
      const url = device.verification_uri_complete ?? device.verification_uri;
      const session: OAuthSession = { status: 'pending', url, userCode: device.user_code, providerId };
      oauthSessions.set(sessionId, session);

      pollClinePassDeviceCode(device).then(async result => {
        const savedId = await saveNativeOAuthCredential(providerId, result.tokens, result.accountId, result.providerData, { addAccount });
        await refreshOAuthProviderModels(typeof savedId === 'string' ? savedId : providerId);
        oauthSessions.set(sessionId, { ...session, status: 'done' });
      }).catch(err => {
        oauthSessions.set(sessionId, { ...session, status: 'error', error: err instanceof Error ? err.message : String(err) });
      });

      sendJson(res, 200, { sessionId, url, userCode: device.user_code });
      return;
    }

    if (PKCE_PROVIDER_IDS.has(kind)) {
      // The terminal asks the user to type "agree" first; the UI must too, and the server
      // enforces it so a hand-made request cannot skip the warning.
      if (!isSubscriptionOAuthAcknowledgement(body.riskAcknowledgement)) {
        sendJson(res, 200, { needsConfirmation: true, risk: subscriptionOAuthRiskLines(kind as 'claude-code' | 'antigravity') });
        return;
      }

      // Claude Code: Anthropic's page shows a code; the user pastes it into the UI (POST .../oauth/code).
      if (kind === 'claude-code') {
        const { authUrl, codeVerifier, oauthState, redirectUri } = await buildClaudeCodeAuthUrl();
        const session: OAuthSession = {
          status: 'pending', url: authUrl, providerId, codeVerifier, oauthState, redirectUri, awaitsCode: true,
        };
        oauthSessions.set(sessionId, session);

        const codePromise = new Promise<string>((resolve, reject) => {
          session.codeResolver = resolve;
          session.errorRejecter = (err: string) => reject(new Error(err));
          setTimeout(() => reject(new Error('OAuth timeout — sign-in not completed')), 10 * 60 * 1000);
        });

        codePromise.then(async code => {
          const { tokens, bootstrap } = await completeClaudeCodeExchange(code, codeVerifier, oauthState, redirectUri);
          const savedId = await saveNativeOAuthCredential(
            providerId, tokens, bootstrap.accountId, claudeCodeProviderData(bootstrap), { addAccount },
          );
          await refreshOAuthProviderModels(typeof savedId === 'string' ? savedId : providerId);
          oauthSessions.set(sessionId, { ...session, status: 'done' });
        }).catch(err => {
          oauthSessions.set(sessionId, { ...session, status: 'error', error: err instanceof Error ? err.message : String(err) });
        });

        sendJson(res, 200, { sessionId, authUrl, pkce: true, needsCode: true });
        return;
      }

      // PKCE / browser-redirect flow (Antigravity).
      const host = (req.headers.host as string | undefined) ?? '127.0.0.1';
      const redirectUri = guiCallbackRedirectUri(host);

      let pkce: Awaited<ReturnType<typeof buildAntigravityAuthUrl>>;
      if (kind === 'antigravity') {
        pkce = await buildAntigravityAuthUrl(redirectUri);
      } else {
        sendJson(res, 400, { error: `PKCE flow for "${providerId}" not yet implemented` }); return;
      }

      const { authUrl, codeVerifier, oauthState } = pkce;
      const session: OAuthSession = {
        status: 'pending',
        url: authUrl,
        providerId,
        codeVerifier,
        oauthState,
      };
      oauthSessions.set(sessionId, session);

      // The callback route will call session.codeResolver when the code arrives.
      const codePromise = new Promise<string>((resolve, reject) => {
        session.codeResolver = resolve;
        session.errorRejecter = (err: string) => reject(new Error(err));
        setTimeout(() => reject(new Error('OAuth timeout — sign-in not completed')), 10 * 60 * 1000);
      });
      oauthSessions.set(sessionId, session); // re-set with resolvers attached

      codePromise.then(async (code) => {
        let providerData: Record<string, unknown> = {};
        let accountId: string | undefined;
        let tokens: import('../oauth/types.js').OAuthTokenResponse;

        if (kind === 'antigravity') {
          const result = await completeAntigravityExchange(code, codeVerifier, redirectUri);
          tokens = result.tokens;
          accountId = result.userInfo.email;
          if (result.projectId) providerData.projectId = result.projectId;
          if (result.tierId) providerData.tier = result.tierId;
        } else {
          throw new Error(`Unknown PKCE provider: ${providerId}`);
        }

        const savedId = await saveNativeOAuthCredential(providerId, tokens, accountId, providerData, { addAccount });

        await refreshOAuthProviderModels(typeof savedId === 'string' ? savedId : providerId);
        oauthSessions.set(sessionId, { ...session, status: 'done' });
      }).catch(err => {
        oauthSessions.set(sessionId, { ...session, status: 'error', error: err instanceof Error ? err.message : String(err) });
      });

      sendJson(res, 200, { sessionId, authUrl, pkce: true });
      return;
    }

    // openai-oauth
    const device = await requestOpenAiDeviceCode();
    const url = openAiDeviceCodeUrl();
    const session: OAuthSession = { status: 'pending', url, userCode: device.user_code, providerId };
    oauthSessions.set(sessionId, session);

    pollOpenAiDeviceCodeToken(device).then(async ({ tokens, accountId }) => {
      const savedId = await saveNativeOAuthCredential(providerId, tokens, accountId, undefined, { addAccount });
      await refreshOAuthProviderModels(typeof savedId === 'string' ? savedId : providerId);
      oauthSessions.set(sessionId, { ...session, status: 'done' });
    }).catch(err => {
      oauthSessions.set(sessionId, { ...session, status: 'error', error: err instanceof Error ? err.message : String(err) });
    });

    sendJson(res, 200, { sessionId, url, userCode: device.user_code });
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

const MAX_PASTED_CODE_LENGTH = 4000;

/** Claude Code: hand the code the user pasted to the sign-in session that is waiting for it. */
async function handleOAuthCode(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as { sessionId?: unknown; code?: unknown };
    const sessionId = typeof body.sessionId === 'string' ? body.sessionId : '';
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!sessionId || !code || code.length > MAX_PASTED_CODE_LENGTH) {
      sendJson(res, 400, { error: 'sessionId and a code are required.' }); return;
    }
    const session = oauthSessions.get(sessionId);
    if (!session) { sendJson(res, 404, { error: 'Session not found or expired' }); return; }
    if (!session.awaitsCode || session.status !== 'pending' || !session.codeResolver) {
      sendJson(res, 400, { error: 'This sign-in is not waiting for a code.' }); return;
    }
    session.awaitsCode = false;   // a code is accepted once
    session.codeResolver(code);
    sendJson(res, 200, { ok: true });
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

function handleOAuthStatus(req: IncomingMessage, res: ServerResponse): void {
  const searchParams = new URL(req.url ?? '', 'http://localhost').searchParams;
  const sessionId = searchParams.get('sessionId') ?? '';
  const session = oauthSessions.get(sessionId);
  if (!session) { sendJson(res, 404, { error: 'Session not found or expired' }); return; }
  sendJson(res, 200, { status: session.status, error: session.error });
  if (session.status !== 'pending') oauthSessions.delete(sessionId);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function callbackPage(type: 'success' | 'error', message: string): string {
  const icon = type === 'success' ? '&#10003;' : '&#10007;';
  const color = type === 'success' ? '#22c55e' : '#ef4444';
  const title = type === 'success' ? 'Authentication successful' : 'Authentication failed';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${title}</title></head>
<body style="font-family:system-ui;display:flex;justify-content:center;align-items:center;height:100vh;margin:0">
<div style="text-align:center;padding:2rem;background:#fff;border-radius:8px;box-shadow:0 2px 10px rgba(0,0,0,.1);max-width:400px">
<div style="color:${color};font-size:2.5rem">${icon}</div>
<h1 style="margin:.5rem 0">${title}</h1>
<p style="color:#666">${escapeHtml(message)}</p>
</div></body></html>`;
}

function handleOAuthCallback(req: IncomingMessage, res: ServerResponse): void {
  const sp = new URL(req.url ?? '', 'http://localhost').searchParams;
  const code = sp.get('code') ?? '';
  const state = sp.get('state') ?? '';
  const error = sp.get('error') ?? '';

  let matchedSession: OAuthSession | undefined;
  for (const session of oauthSessions.values()) {
    if (session.oauthState === state) { matchedSession = session; break; }
  }

  if (!matchedSession) {
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(callbackPage('error', 'Unknown or expired OAuth session. Please try signing in again.'));
    return;
  }

  if (error) {
    matchedSession.errorRejecter?.(error);
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(callbackPage('error', `Authorization denied: ${error}`));
    return;
  }

  if (!code) {
    matchedSession.errorRejecter?.('No authorization code received');
    res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(callbackPage('error', 'No authorization code received. Please try again.'));
    return;
  }

  matchedSession.codeResolver?.(code);
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(callbackPage('success', 'You can close this tab and return to relay-ai.'));
}

function handleGetApps(res: ServerResponse): void {
  try {
    const apps = getSupportedApps();
    sendJson(res, 200, { apps, recentLaunchFolders: loadPreferences().recentLaunchFolders ?? [] });
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}


/** Maps a `relay-ai ui` app card id to the launch target `target-compatibility.ts` understands. */
/** Launch targets that can start on the Relay Free Pool, and the pool target each one is served from. */
const POOL_TARGET_FOR_LAUNCH: Partial<Record<RelayLaunchTarget, 'claude' | 'codex' | 'antigravity' | 'core'>> = {
  claude: 'claude', 'claude-app': 'claude', codex: 'codex', 'codex-app': 'codex', gemini: 'core', antigravity: 'antigravity',
};

const APP_ID_TO_LAUNCH_TARGET: Record<string, RelayLaunchTarget> = {
  claude: 'claude',
  'claude-app': 'claude-app',
  codex: 'codex',
  'codex-app': 'codex-app',
  gemini: 'gemini',
  agy: 'antigravity',
  antigravity: 'antigravity',
  'antigravity-ide': 'antigravity',
};

async function handleLaunchApp(req: IncomingMessage, res: ServerResponse, opts: UiApiOptions): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req));
    const { appId, favorites, cwd } = body;
    const httpProxy = body.httpProxy === true;
    const withNative = body.withNative === true;
    let pool = body.pool === true;
    if (body.pool !== undefined && typeof body.pool !== 'boolean') { sendJson(res, 400, { error: 'pool must be a boolean' }); return; }
    let { providerId, modelId } = body as { providerId?: string; modelId?: string };
    if (providerId === 'relay-free-pool' && modelId === 'relay-free-pool') {
      pool = true;
      providerId = undefined;
      modelId = undefined;
    }
    if (pool && (!POOL_LAUNCH_APPS.has(body.appId) || body.favorites || providerId || modelId)) {
      sendJson(res, 400, { error: 'Choose the free pool alone, without another model selection.' }); return;
    }
    if (!appId) {
      sendJson(res, 400, { error: 'Missing appId' });
      return;
    }
    if (!getSupportedApp(appId)) {
      sendJson(res, 400, { error: `Unknown app: ${appId}` });
      return;
    }
    if (body.httpProxy !== undefined && typeof body.httpProxy !== 'boolean') {
      sendJson(res, 400, { error: 'httpProxy must be true or false.' });
      return;
    }
    if (body.withNative !== undefined && typeof body.withNative !== 'boolean') {
      sendJson(res, 400, { error: 'withNative must be true or false.' });
      return;
    }
    if (withNative && appId !== 'codex' && appId !== 'codex-app') {
      sendJson(res, 400, { error: 'Native Codex mixed mode is available only for Codex CLI and ChatGPT Desktop.' });
      return;
    }
    if (httpProxy && appId !== 'claude') {
      sendJson(res, 400, { error: 'Anthropic + Relay mode is available only for Claude Code CLI.' });
      return;
    }

    const { installed, path } = detectApp(appId);
    if (!installed || !path) {
      sendJson(res, 400, { error: `App ${appId} is not installed on this system.` });
      return;
    }

    if (!favorites && (providerId || modelId) && (!providerId || !modelId)) {
      sendJson(res, 400, { error: 'Both providerId and modelId are required to launch a specific Relay model.' });
      return;
    }
    if (httpProxy && providerId && modelId) {
      let catalog;
      try {
        catalog = await fetchModelsWithTimeout();
      } catch (err) {
        sendCatalogFetchError(res, err, 'Model validation');
        return;
      }
      const selectedModel = catalog
        .find(provider => provider.id === providerId)
        ?.models.find(model => model.id === modelId);
      if (!selectedModel || !supportsClaudeTransparentMode(selectedModel)) {
        sendJson(res, 400, {
          error: 'The selected model cannot be combined with your Anthropic login.',
        });
        return;
      }
    }

    // Resolve the first favorite so the terminal can skip its interactive picker.
    // Without this the launch command has no --provider/--model and the terminal
    // shows the full provider wizard even though the user already chose "Favorites".
    if (favorites && !httpProxy && !providerId && !modelId) {
      const prefs = loadPreferences();
      const favList = prefs.favoriteModels ?? [];
      if (favList.length > 0) {
        providerId = favList[0]!.providerId;
        modelId = favList[0]!.modelId;
      }
    }

    const launchFolder = typeof cwd === 'string' && cwd.trim() ? cwd.trim() : undefined;
    if (launchFolder) {
      try {
        if (!statSync(launchFolder).isDirectory()) {
          sendJson(res, 400, { error: 'Launch folder must be a directory.' });
          return;
        }
      } catch {
        sendJson(res, 400, { error: 'Launch folder does not exist.' });
        return;
      }
      recordLaunchFolder(launchFolder);
    }

    const launchCmd = getRelayLaunchCommand(appId, {
      pool,
      providerId,
      modelId,
      cwd: launchFolder,
      trace: opts.trace,
      httpProxy,
      ...(withNative ? { withNative: true } : {}),
    });
    traceUi(
      opts,
      `launch app=${appId} provider=${providerId ?? ''} model=${modelId ?? ''} favorites=${Boolean(favorites)} http-proxy=${httpProxy} resolved-from-favorites=${Boolean(favorites && providerId)} cwd=${launchFolder ?? ''} command=${launchCmd}`,
    );

    // Execute command asynchronously to open the terminal window detached
    exec(launchCmd, (err) => {
      if (err) {
        traceUi(opts, `launch error app=${appId} error=${err.message}`);
        console.error('Failed to spawn native terminal window:', err);
      }
    });

    sendJson(res, 200, { ok: true, command: launchCmd });
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleSetAppPath(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req));
    const { appId, path } = body;
    if (!appId || typeof appId !== 'string') {
      sendJson(res, 400, { error: 'Missing appId' });
      return;
    }

    if (path !== null && (typeof path !== 'string' || !path.trim())) {
      sendJson(res, 400, { error: 'path must be a non-empty string, or null to clear the override.' });
      return;
    }

    const trimmed = typeof path === 'string' ? path.trim() : null;
    if (trimmed && !existsSync(trimmed)) {
      sendJson(res, 400, { error: 'That path does not exist.' });
      return;
    }

    setAppPathOverride(appId, trimmed);
    sendJson(res, 200, { ok: true, apps: getSupportedApps() });
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleGetServerStatus(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    sendJson(res, 200, await getServerStatus({ requestHost: hostFromHeader(req.headers.host) }));
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleGetServerProviders(res: ServerResponse): Promise<void> {
  try {
    const catalog = await fetchModelsWithTimeout({ agent: 'server' });
    sendJson(res, 200, { providers: providerOptionsFromCatalog(catalog) });
  } catch (err) {
    sendCatalogFetchError(res, err, 'Provider fetch');
  }
}

async function handleStartServer(req: IncomingMessage, res: ServerResponse, opts: UiApiOptions): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req)) as Partial<ServerStartRequest>;
    if (typeof body.favoritesOnly !== 'boolean') {
      sendJson(res, 400, { error: 'favoritesOnly must be a boolean' }); return;
    }
    if (typeof body.maskGatewayIds !== 'boolean') {
      sendJson(res, 400, { error: 'maskGatewayIds must be a boolean' }); return;
    }
    if (body.listenMode !== 'local' && body.listenMode !== 'network') {
      sendJson(res, 400, { error: 'listenMode must be "local" or "network"' }); return;
    }
    // Server admin UI / Docker: published ports only reach 0.0.0.0.
    const listenMode = opts.uiMode === 'server' ? 'network' : body.listenMode;
    const request: ServerStartRequest = {
      favoritesOnly: body.favoritesOnly,
      freeModelsOnly: Boolean(body.freeModelsOnly),
      exposedProviders: Array.isArray(body.exposedProviders) ? body.exposedProviders : null,
      maskGatewayIds: body.maskGatewayIds,
      listenMode,
      autostart: typeof body.autostart === 'boolean' ? body.autostart : undefined,
      passwordMode: body.passwordMode === 'saved' ? 'saved' : 'new',
      password: typeof body.password === 'string' ? body.password : undefined,
      savePassword: Boolean(body.savePassword),
    };
    const result = await startGatewayServer(request, {
      requestHost: hostFromHeader(req.headers.host),
    });
    if (result.ok) {
      notifyServerLifecycle(opts, {
        type: 'started',
        listenMode: request.listenMode,
        modelCount: result.status.models?.length ?? 0,
      });
    }
    sendJson(res, 200, result);
  } catch (err) {
    sendJson(res, 500, { ok: false, error: String(err) });
  }
}

async function handlePostServerConfig(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = JSON.parse(await readBody(req));
    if (typeof body.autostart === 'boolean') {
      setServerAutostart(body.autostart);
    }
    sendJson(res, 200, { ok: true });
  } catch (err) {
    sendJson(res, 400, { error: String(err) });
  }
}

async function handleStopServer(res: ServerResponse, opts: UiApiOptions): Promise<void> {
  try {
    const result = await stopGatewayServer();
    if (result.stopped) notifyServerLifecycle(opts, { type: 'stopped' });
    sendJson(res, 200, result);
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}

async function handleBrowseFolder(res: ServerResponse): Promise<void> {
  try {
    let resultPath = '';
    const isMac = process.platform === 'darwin';
    const isWindows = process.platform === 'win32';

    if (isMac) {
      const script = 'POSIX path of (choose folder with prompt "Select launch folder:")';
      try {
        const { stdout } = await execAsync(`osascript -e '${script}'`);
        resultPath = stdout.trim();
      } catch (err: any) {
        if (err.code === 1 || String(err.stderr).includes('-128') || String(err.stdout).includes('-128')) {
          sendJson(res, 200, { ok: true, canceled: true });
          return;
        }
        throw err;
      }
    } else if (isWindows) {
      // The try/catch + exit 1 is load-bearing: without it PowerShell reports
      // dialog failures (e.g. "not running in UserInteractive mode" when the
      // UI server was started from a non-interactive session like SSH) as
      // non-terminating errors and still exits 0 with empty stdout, which
      // looks identical to the user canceling.
      //
      // The owner form must be Show()n (invisible: opacity 0, 1x1, no
      // border/taskbar) — WinForms only applies TopMost to the native handle
      // when the form is actually shown, and without a shown TopMost owner
      // the dialog opens at the bottom of the z-order, behind the browser,
      // with no taskbar button: it exists but the user never sees it.
      const psCommand = [
        'try {',
        '  Add-Type -AssemblyName System.Windows.Forms',
        '  $f = New-Object System.Windows.Forms.FolderBrowserDialog',
        '  $f.Description = "Select launch folder"',
        '  $owner = New-Object System.Windows.Forms.Form',
        '  $owner.TopMost = $true',
        '  $owner.ShowInTaskbar = $false',
        '  $owner.FormBorderStyle = "None"',
        '  $owner.Opacity = 0',
        '  $owner.Width = 1',
        '  $owner.Height = 1',
        '  $owner.StartPosition = "CenterScreen"',
        '  $owner.Show()',
        '  $owner.Activate()',
        '  if ($f.ShowDialog($owner) -eq "OK") { $f.SelectedPath }',
        '  $owner.Close()',
        '} catch {',
        '  [Console]::Error.WriteLine($_.Exception.Message)',
        '  exit 1',
        '}',
      ].join('\n');
      try {
        // -Sta is required: System.Windows.Forms dialogs throw
        // ThreadStateException under PowerShell's default MTA apartment state.
        // -EncodedCommand sidesteps cmd.exe quoting: -Command "..." mangled
        // the script (its newlines were never actually stripped).
        const encoded = Buffer.from(psCommand, 'utf16le').toString('base64');
        const { stdout } = await execAsync(`powershell -NoProfile -Sta -EncodedCommand ${encoded}`);
        resultPath = stdout.trim();
      } catch (err) {
        sendJson(res, 500, { error: `Failed to open folder picker: ${err instanceof Error ? err.message : String(err)}` });
        return;
      }
    } else {
      try {
        const { stdout } = await execAsync('zenity --file-selection --directory --title="Select launch folder"');
        resultPath = stdout.trim();
      } catch {
        try {
          const { stdout } = await execAsync('kdialog --getexistingdirectory .');
          resultPath = stdout.trim();
        } catch {
          sendJson(res, 500, { error: 'No GUI folder picker available on this platform' });
          return;
        }
      }
    }

    if (!resultPath) {
      sendJson(res, 200, { ok: true, canceled: true });
      return;
    }

    sendJson(res, 200, { ok: true, path: resultPath });
  } catch (err) {
    sendJson(res, 500, { error: String(err) });
  }
}
