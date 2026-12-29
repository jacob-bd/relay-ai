// In-process lifecycle for the `relay-ai server` gateway, launched from the web UI.
// Runs inside the same Node process as `relay-ai ui` — no child process, no PID file.
// Stops automatically when the UI process exits, same as closing a terminal running
// `relay-ai server` with Ctrl+C.

import { BACKENDS, MAX_MODEL_CATALOG } from '../constants.js';
import {
  getEnvServerPassword,
  getSavedServerPassword,
  getServerAutostart,
  getServerExposedProviders,
  getServerFavoritesOnly,
  getServerFreeModelsOnly,
  getServerListenMode,
  getServerMaskGatewayIds,
  loadPreferences,
  resolveServerAutostart,
  setSavedServerPassword,
  setServerAutostart,
  setServerExposedProviders,
  setServerFavoritesOnly,
  setServerFreeModelsOnly,
  setServerListenMode,
  setServerMaskGatewayIds,
} from '../config.js';
import type { FavoriteModel } from '../types.js';
import { startServer, type ServerHandle } from '../server/router.js';
import { getServerDebugLogPath } from '../trace-log.js';
import {
  buildDedupedModelRows,
  createGatewayModelCatalog,
  gatewayProviderLabel,
  indexGatewayModels,
  type GatewayModelOptions,
  type ServerModelInfo,
} from '../server/models.js';
import {
  filterServerModelsByFavorites,
  filterServerModelsByFreeStatus,
  filterServerModelsByProviders,
  summarizeServerProviders,
} from '../server/catalog-filter.js';
import { resolveAdvertiseAddresses, resolveAdvertiseGatewayPort, formatGatewayUrls } from '../server/advertise-addrs.js';
import { loadServerCatalog, resolveServerUpstreamApiKey } from '../server/index.js';
import { prepareServerPool } from '../server/pool.js';

export type ServerListenMode = 'local' | 'network';

export interface ServerStartRequest {
  favoritesOnly: boolean;
  freeModelsOnly: boolean;
  exposedProviders: string[] | null;
  maskGatewayIds: boolean;
  listenMode: ServerListenMode;
  autostart?: boolean;
  /** Only relevant when listenMode is 'network'. */
  passwordMode?: 'saved' | 'new';
  password?: string;
  savePassword?: boolean;
}

type RunningConfig = Omit<ServerStartRequest, 'passwordMode' | 'password' | 'savePassword'>;

interface RunningState {
  handle: ServerHandle;
  config: RunningConfig;
  serverPassword: string | null;
  /** Derived once from `models` at start time — the exposed model set never changes while running. */
  providerSummary: string;
  modelRows: ServerModelRow[];
}

export interface ServerModelRow {
  providerLabel: string;
  name: string;
  anthropicId: string;
  openaiId: string;
}

export interface ServerSavedConfig {
  favoritesOnly: boolean;
  freeModelsOnly: boolean;
  exposedProviders: string[] | null;
  maskGatewayIds: boolean;
  listenMode: ServerListenMode;
  autostart: boolean;
  hasSavedPassword: boolean;
  /** True when RELAY_AI_SERVER_PASSWORD is set. */
  hasEnvPassword: boolean;
  /**
   * Prefills the Server form from RELAY_AI_SERVER_PASSWORD (Docker / Compose).
   * Not used for keychain-saved passwords. Shown masked with a reveal toggle in the UI.
   */
  prefillPassword?: string;
}

export interface ServerNetworkUrl {
  name: string;
  anthropicUrl: string;
  openaiUrl: string;
}

export interface ServerStatusPayload {
  running: boolean;
  saved: ServerSavedConfig;
  listenMode?: ServerListenMode;
  anthropicUrl?: string;
  openaiUrl?: string;
  networkUrls?: ServerNetworkUrl[];
  apiKey?: string;
  exposedProviders?: string[] | null;
  favoritesOnly?: boolean;
  freeModelsOnly?: boolean;
  maskGatewayIds?: boolean;
  providerSummary?: string;
  models?: ServerModelRow[];
}

type StartAttempt = { binding: boolean };
type StartResult = { ok: true; status: ServerStatusPayload } | { ok: false; error: string };

let running: RunningState | null = null;
let startInFlight: { attempt: StartAttempt; result: Promise<StartResult> } | null = null;
let stopInFlight: Promise<boolean> | null = null;

// The OS keychain read behind getSavedServerPassword() is a blocking native call, and this
// flag is polled every few seconds from the UI — cache it briefly so the poll loop doesn't
// hit the keychain on every tick. Refreshed immediately below whenever we save a password.
const SAVED_PASSWORD_CACHE_TTL_MS = 30_000;
let hasSavedPasswordCache: { value: boolean; expiresAt: number } | null = null;

async function hasSavedPasswordCached(): Promise<boolean> {
  const now = Date.now();
  if (hasSavedPasswordCache && hasSavedPasswordCache.expiresAt > now) return hasSavedPasswordCache.value;
  const value = Boolean(await getSavedServerPassword());
  hasSavedPasswordCache = { value, expiresAt: now + SAVED_PASSWORD_CACHE_TTL_MS };
  return value;
}

function buildModelRows(models: ServerModelInfo[], gateway?: GatewayModelOptions): ServerModelRow[] {
  const groups = new Map<string, ServerModelInfo[]>();
  for (const model of models) {
    const label = gatewayProviderLabel(model);
    const list = groups.get(label);
    if (list) list.push(model);
    else groups.set(label, [model]);
  }

  // Collisions must be computed across the full exposed catalog, not per provider group,
  // or a cross-provider OpenAI id clash never gets scoped.
  const index = indexGatewayModels(models, gateway);
  const rows: ServerModelRow[] = [];
  for (const [providerLabel, groupModels] of groups) {
    for (const row of buildDedupedModelRows(groupModels, gateway, index)) rows.push({ providerLabel, ...row });
  }
  return rows.sort((a, b) => a.providerLabel.localeCompare(b.providerLabel) || a.name.localeCompare(b.name));
}

async function buildSavedConfig(): Promise<ServerSavedConfig> {
  const envPassword = getEnvServerPassword();
  return {
    favoritesOnly: getServerFavoritesOnly(),
    freeModelsOnly: getServerFreeModelsOnly(),
    exposedProviders: getServerExposedProviders(),
    maskGatewayIds: getServerMaskGatewayIds(),
    listenMode: getServerListenMode(),
    autostart: resolveServerAutostart(),
    hasSavedPassword: await hasSavedPasswordCached(),
    hasEnvPassword: Boolean(envPassword),
    ...(envPassword ? { prefillPassword: envPassword } : {}),
  };
}

export async function getServerStatus(opts?: { requestHost?: string }): Promise<ServerStatusPayload> {
  const saved = await buildSavedConfig();
  if (!running) return { running: false, saved };

  const { handle, config, serverPassword, providerSummary, modelRows } = running;
  const publicPort = resolveAdvertiseGatewayPort(handle.port);
  const loopback = formatGatewayUrls('127.0.0.1', publicPort);

  const payload: ServerStatusPayload = {
    running: true,
    saved,
    listenMode: config.listenMode,
    anthropicUrl: loopback.anthropicUrl,
    openaiUrl: loopback.openaiUrl,
    exposedProviders: config.exposedProviders,
    favoritesOnly: config.favoritesOnly,
    freeModelsOnly: config.freeModelsOnly,
    maskGatewayIds: config.maskGatewayIds,
    providerSummary,
    models: modelRows,
  };

  if (config.listenMode === 'network') {
    payload.networkUrls = resolveAdvertiseAddresses({ requestHost: opts?.requestHost }).map(
      ({ name, address }) => {
        const urls = formatGatewayUrls(address, publicPort);
        return { name, anthropicUrl: urls.anthropicUrl, openaiUrl: urls.openaiUrl };
      },
    );
    payload.apiKey = serverPassword ?? undefined;
  } else {
    payload.apiKey = 'any non-empty value';
  }

  return payload;
}

export function startGatewayServer(
  req: ServerStartRequest,
  opts?: { requestHost?: string },
): Promise<StartResult> {
  if (stopInFlight) return Promise.resolve({ ok: false, error: 'Server is stopping. Try again when it stops.' });
  if (running) return Promise.resolve({ ok: false, error: 'Server is already running. Stop it first.' });
  // Two near-simultaneous start requests would otherwise both pass the `running`
  // check above and race through the async setup below — serialize on the
  // in-flight promise instead of just the (only-set-at-the-end) `running` flag.
  if (startInFlight) return startInFlight.result;
  const attempt = { binding: false };
  const result = doStartGatewayServer(req, attempt, opts).finally(() => {
    if (startInFlight?.attempt === attempt) startInFlight = null;
  });
  startInFlight = { attempt, result };
  return result;
}

async function doStartGatewayServer(
  req: ServerStartRequest,
  attempt: StartAttempt,
  opts?: { requestHost?: string },
): Promise<StartResult> {
  if (req.listenMode !== 'local' && req.listenMode !== 'network') {
    return { ok: false, error: 'Invalid listen mode.' };
  }

  // Another Start can replace this attempt while a credential or catalog read is pending.
  const isCanceled = () => startInFlight?.attempt !== attempt;
  const canceled = { ok: false, error: 'Server start canceled.' } as const;
  const apiKey = await resolveServerUpstreamApiKey();
  if (isCanceled()) return canceled;
  if (!apiKey) {
    return { ok: false, error: 'No providers configured. Add a provider in Providers & Keys first.' };
  }

  let serverPassword: string | null = null;
  if (req.listenMode === 'network') {
    if (req.passwordMode === 'saved') {
      const configured = (await getSavedServerPassword()) ?? getEnvServerPassword();
      if (!configured) {
        return {
          ok: false,
          error: 'No configured password found — set RELAY_AI_SERVER_PASSWORD, or enter a new password.',
        };
      }
      serverPassword = configured;
    } else {
      const trimmed = (req.password ?? '').trim();
      // Empty field: prefer env (Docker Compose), then keychain-saved.
      if (!trimmed) {
        const configured = getEnvServerPassword() ?? (await getSavedServerPassword());
        if (!configured) return { ok: false, error: 'A server password is required for network mode.' };
        serverPassword = configured;
      } else {
        serverPassword = trimmed;
        if (req.savePassword) {
          await setSavedServerPassword(trimmed);
          hasSavedPasswordCache = { value: true, expiresAt: Date.now() + SAVED_PASSWORD_CACHE_TTL_MS };
        }
      }
    }
    if (isCanceled()) return canceled;
  }

  let models: ServerModelInfo[];
  let poolSetup: ReturnType<typeof prepareServerPool>;
  try {
    const loaded = await loadServerCatalog();
    if (isCanceled()) return canceled;
    models = loaded.models;
    // Off by default: undefined unless the pool is enabled and tested.
    poolSetup = prepareServerPool(loaded.providers);
  } catch (err) {
    return { ok: false, error: `Failed to load models: ${err instanceof Error ? err.message : String(err)}` };
  }

  if (req.exposedProviders) models = filterServerModelsByProviders(models, req.exposedProviders);

  if (req.favoritesOnly) {
    const favorites: FavoriteModel[] = loadPreferences().favoriteModels ?? [];
    if (favorites.length === 0) {
      return { ok: false, error: 'No favorite models configured. Add favorites in the Favorites tab first.' };
    }
    models = filterServerModelsByFavorites(models, favorites).slice(0, MAX_MODEL_CATALOG);
    if (models.length === 0) {
      return { ok: false, error: 'No favorite models matched the current provider filter.' };
    }
  }

  if (req.freeModelsOnly) {
    models = filterServerModelsByFreeStatus(models);
    if (models.length === 0 && !poolSetup) {
      return { ok: false, error: 'No free models matched the current server filters.' };
    }
  }

  // The pool is a separate virtual model; provider and favorites filters do not hide it.
  if (poolSetup) models = [...models, poolSetup.model];

  if (models.length === 0) {
    return { ok: false, error: 'No models to expose. Add providers or adjust the exposed-provider filter.' };
  }

  // Persist wizard choices so the terminal `relay-ai server` quick-start path and this
  // panel stay in sync, matching the CLI wizard's own save-as-you-go behavior.
  setServerFavoritesOnly(req.favoritesOnly);
  setServerFreeModelsOnly(req.freeModelsOnly);
  if (!req.favoritesOnly) {
    // null / empty = all providers (used with free-models-only to expose every free model).
    setServerExposedProviders(req.exposedProviders ?? []);
  }
  setServerMaskGatewayIds(req.maskGatewayIds);
  setServerListenMode(req.listenMode);
  if (req.autostart !== undefined) {
    setServerAutostart(req.autostart);
  }

  const host = req.listenMode === 'network' ? '0.0.0.0' : '127.0.0.1';
  const gateway = req.maskGatewayIds ? { maskGatewayIds: true as const } : undefined;

  attempt.binding = true;
  try {
    // Derive status before binding. A bad catalog must not strand a listener.
    const prepared = {
      serverPassword,
      config: {
        favoritesOnly: req.favoritesOnly,
        freeModelsOnly: req.freeModelsOnly,
        exposedProviders: req.exposedProviders,
        maskGatewayIds: req.maskGatewayIds,
        listenMode: req.listenMode,
        autostart: req.autostart ?? resolveServerAutostart(),
      },
      providerSummary: summarizeServerProviders(models),
      modelRows: buildModelRows(models, gateway),
    };
    const handle = await startServer({
      host,
      port: 17645,
      apiKey,
      serverPassword,
      catalog: createGatewayModelCatalog(models, gateway),
      backends: BACKENDS,
      gateway,
      ...(poolSetup ? { pool: poolSetup.options } : {}),
      debugLogPath: getServerDebugLogPath(),
    });
    running = { handle, ...prepared };
  } catch (err) {
    const code = (err as NodeJS.ErrnoException)?.code;
    const message = code === 'EADDRINUSE'
      ? 'Port 17645 is already in use — stop the other relay-ai server instance first.'
      : `Failed to start server: ${err instanceof Error ? err.message : String(err)}`;
    return { ok: false, error: message };
  } finally {
    attempt.binding = false;
  }

  // A listen already in progress cannot be canceled. Leave its handle for Stop.
  if (isCanceled()) return canceled;
  const status = await getServerStatus({ requestHost: opts?.requestHost });
  return isCanceled() ? canceled : { ok: true, status };
}

export async function stopGatewayServer(): Promise<{ ok: true; stopped: boolean }> {
  if (stopInFlight) {
    // Wait for the same outcome, but only the first caller emits the stopped event.
    await stopInFlight;
    return { ok: true, stopped: false };
  }
  // Detach blocked setup and status reads. Only an outstanding listen can still
  // produce a handle, and it must finish closing before a new Start can bind.
  const binding = startInFlight?.attempt.binding ? startInFlight.result : null;
  startInFlight = null;
  if (!running && !binding) return { ok: true, stopped: false };
  stopInFlight = doStopGatewayServer(binding).finally(() => { stopInFlight = null; });
  return { ok: true, stopped: await stopInFlight };
}

async function doStopGatewayServer(binding: Promise<StartResult> | null): Promise<boolean> {
  if (binding) await binding;
  if (!running) return false;
  try {
    await running.handle.close();
  } catch (err) {
    // The router caches the close promise, including an already-closed rejection.
    if (running.handle.server.listening === false) running = null;
    throw err;
  }
  running = null;
  return true;
}

/**
 * Auto-starts the in-process API Gateway from saved configuration or env parameters.
 * Does not throw — returns null and logs warning on configuration or startup error.
 */
export async function startGatewayServerFromSavedConfig(opts?: { requestHost?: string }): Promise<ServerStatusPayload | null> {
  const req: ServerStartRequest = {
    favoritesOnly: getServerFavoritesOnly(),
    freeModelsOnly: getServerFreeModelsOnly(),
    exposedProviders: getServerExposedProviders(),
    maskGatewayIds: getServerMaskGatewayIds(),
    listenMode: getServerListenMode(),
    autostart: resolveServerAutostart(),
    passwordMode: 'saved',
  };

  const res = await startGatewayServer(req, opts);
  if (res.ok) {
    return res.status;
  }
  console.warn(`[server-autostart] Warning: ${res.error}`);
  return null;
}

