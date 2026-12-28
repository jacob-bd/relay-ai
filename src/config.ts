import { parseFreePool } from './pool/membership.js';
import type { UserPreferences, FavoriteModel } from './types.js';
import { basename, dirname, isAbsolute, join, sep } from 'node:path';
import {
  accessSync, constants, existsSync, lstatSync, mkdirSync,
  readFileSync, readlinkSync, realpathSync, renameSync, statSync,
} from 'node:fs';
import { writePrivateFileAtomically } from './atomic-file.js';
import { getAppHome, getConfigPath, getLegacyAppHome, getLegacyConfPath } from './paths.js';
import { CODEX_SUBAGENT_MODEL_CAP, MAX_MODEL_CATALOG } from './constants.js';

function readJsonFile(path: string): UserPreferences | null {
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed as UserPreferences : null;
  } catch {
    return null;
  }
}

function ensureAppHomeMigrated(): void {
  const configPath = getConfigPath();
  if (existsSync(configPath)) return;

  const legacyConfig = join(getLegacyAppHome(), 'config.json');
  if (!existsSync(legacyConfig)) return;

  const data = readFileSync(legacyConfig);
  const legacyVertex = join(getLegacyAppHome(), 'vertex-models.json');
  const vertexPath = join(getAppHome(), 'vertex-models.json');
  if (existsSync(legacyVertex)) {
    if (!lstatSync(vertexPath, { throwIfNoEntry: false })) {
      mkdirSync(getAppHome(), { recursive: true, mode: 0o700 });
      writePrivateFileAtomically(vertexPath, readFileSync(legacyVertex));
    } else if (!statSync(vertexPath).isFile()) {
      throw new Error('Vertex catalog must be a regular file');
    }
  }
  // The presence of config.json tells both the CLI and Core migration is complete.
  writeConfigFile(data);
}

function ensureConfigMigrated(): void {
  ensureAppHomeMigrated();

  const configPath = getConfigPath();
  if (existsSync(configPath)) return;

  const legacyPath = getLegacyConfPath();
  if (!existsSync(legacyPath)) return;

  const legacy = readJsonFile(legacyPath);
  if (!legacy) return;

  writeConfig(legacy);

  try {
    renameSync(legacyPath, `${legacyPath}.migrated`);
  } catch {
    // Migration copy is enough; renaming is best-effort.
  }
}

function readConfig(): UserPreferences {
  ensureConfigMigrated();
  return migrateAntigravityFavorites(readJsonFile(getConfigPath()) ?? {});
}

/** Follow CLI profile precedence without copying or renaming files. Core validates the pool silently. */
export function readCorePreferences(): { favoriteModels?: FavoriteModel[]; freePool?: unknown } {
  const path = [getConfigPath(), join(getLegacyAppHome(), 'config.json'), getLegacyConfPath()].find(existsSync);
  if (!path) return {};
  const { favoriteModels, freePool } = migrateAntigravityFavorites(readJsonFile(path) ?? {}, { persist: false });
  return { favoriteModels, freePool };
}

/**
 * Antigravity used to keep its own favorites list (capped by its native picker
 * slots). It now uses the general favorites, so fold the old list in once —
 * duplicates skipped, capped at MAX_MODEL_CATALOG — and drop the old keys.
 */
export function migrateAntigravityFavorites(
  config: UserPreferences,
  { persist = true }: { persist?: boolean } = {},
): UserPreferences {
  const legacy = config as UserPreferences & {
    antigravityCliFavoriteModels?: FavoriteModel[];
    antigravityCliFavoritesHintShown?: boolean;
  };
  if (!('antigravityCliFavoriteModels' in legacy) && !('antigravityCliFavoritesHintShown' in legacy)) return config;

  const merged = [...(legacy.favoriteModels ?? [])];
  for (const fav of legacy.antigravityCliFavoriteModels ?? []) {
    if (merged.length >= MAX_MODEL_CATALOG) break;
    if (!merged.some(m => m.providerId === fav.providerId && m.modelId === fav.modelId)) merged.push(fav);
  }
  const { antigravityCliFavoriteModels: _models, antigravityCliFavoritesHintShown: _hint, ...rest } = legacy;
  const next: UserPreferences = merged.length > 0 ? { ...rest, favoriteModels: merged } : rest;
  if (persist) writeConfig(next);
  return next;
}

function writeConfig(config: UserPreferences): void {
  writeConfigFile(Buffer.from(`${JSON.stringify(config, null, 2)}\n`));
}

function writeConfigFile(data: Buffer): void {
  let path = getConfigPath();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });

  // A direct preferences write followed leaf links (even to a missing file)
  // and respected a read-only file. A plain rename would bypass both.
  const seen = new Set<string>();
  let file = lstatSync(path, { throwIfNoEntry: false });
  // Resolving one link at a time bypasses the OS limit, even when the leaf is missing.
  if (file?.isSymbolicLink()) statSync(path, { throwIfNoEntry: false });
  while (file?.isSymbolicLink()) {
    if (seen.has(path)) throw new Error('Circular preferences symlink');
    seen.add(path);
    const link = readlinkSync(path);
    // basename/join would turn a directory-only path like "file/" or
    // "file/." into a writable file that the original link cannot read.
    if (link.endsWith(sep) || link.endsWith('/') || ['.', '..'].includes(basename(link))) {
      throw new Error('Preferences must be a regular file');
    }
    const target = isAbsolute(link) ? link : `${dirname(path)}${sep}${link}`;
    path = join(realpathSync.native(dirname(target)), basename(target));
    file = lstatSync(path, { throwIfNoEntry: false });
  }
  if (file) {
    if (!file.isFile()) throw new Error('Preferences must be a regular file');
    accessSync(getConfigPath(), constants.W_OK);
  }
  writePrivateFileAtomically(path, data);
}

/** The pool is an opt-in cache. A corrupt value must not prevent unrelated preferences loading. */
function parseStoredFreePool(value: unknown) {
  if (value === undefined) return undefined;
  try {
    return parseFreePool(value);
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'invalid value';
    console.warn(`Ignoring invalid saved free pool configuration: ${detail}`);
    return { members: [], effort: 'auto' as const, receipts: [] };
  }
}

export function loadPreferences(): UserPreferences {
  const config = readConfig();
  const lastProvider =
    config.lastProvider === 'opencode' ? 'zen' : config.lastProvider;
  return {
    lastBackend: config.lastBackend,
    lastModel: config.lastModel,
    lastProvider,
    lastCodexProvider: config.lastCodexProvider,
    lastCodexModel: config.lastCodexModel,
    lastGeminiProvider: config.lastGeminiProvider,
    lastGeminiModel: config.lastGeminiModel,
    lastAntigravityProvider: config.lastAntigravityProvider,
    lastAntigravityModel: config.lastAntigravityModel,
    antigravityAuthTier: config.antigravityAuthTier,
    antigravityAuthProject: config.antigravityAuthProject,
    lastClaudeAppProvider: config.lastClaudeAppProvider,
    lastClaudeAppModel: config.lastClaudeAppModel,
    lastClaudeTransparentMode: config.lastClaudeTransparentMode,
    recentModelsByProvider: config.recentModelsByProvider,
    favoriteModels: config.favoriteModels,
    freePool: parseStoredFreePool(config.freePool),
    codexSubagentModels: Array.isArray(config.codexSubagentModels)
      ? config.codexSubagentModels.slice(0, CODEX_SUBAGENT_MODEL_CAP)
      : undefined,
    appPathOverrides: config.appPathOverrides,
    recentLaunchFolders: config.recentLaunchFolders,
    server: config.server,
  };
}

export function savePreferences(prefs: Partial<Pick<UserPreferences, 'lastBackend' | 'lastModel' | 'lastProvider' | 'lastCodexProvider' | 'lastCodexModel' | 'lastGeminiProvider' | 'lastGeminiModel' | 'lastAntigravityProvider' | 'lastAntigravityModel' | 'antigravityAuthTier' | 'antigravityAuthProject' | 'lastClaudeAppProvider' | 'lastClaudeAppModel' | 'lastClaudeTransparentMode' | 'recentModelsByProvider' | 'favoriteModels' | 'freePool' | 'codexSubagentModels' | 'appPathOverrides' | 'recentLaunchFolders'>>): void {
  const config = readConfig();
  if (prefs.lastBackend !== undefined) config.lastBackend = prefs.lastBackend;
  if (prefs.lastModel !== undefined) config.lastModel = prefs.lastModel;
  if (prefs.lastProvider !== undefined) config.lastProvider = prefs.lastProvider;
  if (prefs.lastCodexProvider !== undefined) config.lastCodexProvider = prefs.lastCodexProvider;
  if (prefs.lastCodexModel !== undefined) config.lastCodexModel = prefs.lastCodexModel;
  if (prefs.lastGeminiProvider !== undefined) config.lastGeminiProvider = prefs.lastGeminiProvider;
  if (prefs.lastGeminiModel !== undefined) config.lastGeminiModel = prefs.lastGeminiModel;
  if (prefs.lastAntigravityProvider !== undefined) config.lastAntigravityProvider = prefs.lastAntigravityProvider;
  if (prefs.lastAntigravityModel !== undefined) config.lastAntigravityModel = prefs.lastAntigravityModel;
  if (prefs.antigravityAuthTier !== undefined) config.antigravityAuthTier = prefs.antigravityAuthTier;
  if (prefs.antigravityAuthProject !== undefined) config.antigravityAuthProject = prefs.antigravityAuthProject;
  if (prefs.lastClaudeAppProvider !== undefined) config.lastClaudeAppProvider = prefs.lastClaudeAppProvider;
  if (prefs.lastClaudeAppModel !== undefined) config.lastClaudeAppModel = prefs.lastClaudeAppModel;
  if (prefs.lastClaudeTransparentMode !== undefined) config.lastClaudeTransparentMode = prefs.lastClaudeTransparentMode;
  if (prefs.recentModelsByProvider !== undefined) config.recentModelsByProvider = prefs.recentModelsByProvider;
  if (prefs.favoriteModels !== undefined) config.favoriteModels = prefs.favoriteModels;
  if (prefs.freePool !== undefined) config.freePool = parseFreePool(prefs.freePool);
  if (prefs.codexSubagentModels !== undefined) {
    config.codexSubagentModels = prefs.codexSubagentModels.slice(0, CODEX_SUBAGENT_MODEL_CAP);
  }
  if (prefs.appPathOverrides !== undefined) config.appPathOverrides = prefs.appPathOverrides;
  if (prefs.recentLaunchFolders !== undefined) config.recentLaunchFolders = prefs.recentLaunchFolders;
  writeConfig(config);
}

export function getAppPathOverride(appId: string): string | undefined {
  const value = loadPreferences().appPathOverrides?.[appId];
  return typeof value === 'string' && value.trim() ? value : undefined;
}

export function setAppPathOverride(appId: string, path: string | null): Record<string, string> {
  const config = readConfig();
  const next = { ...(config.appPathOverrides ?? {}) };
  const trimmed = path?.trim() ?? '';
  if (trimmed) next[appId] = trimmed;
  else delete next[appId];
  config.appPathOverrides = next;
  if (Object.keys(next).length === 0) delete config.appPathOverrides;
  writeConfig(config);
  return next;
}

const MAX_RECENT_MODELS = 3;
const MAX_RECENT_LAUNCH_FOLDERS = 6;

export function recordLaunchFolder(folder: string): string[] {
  const trimmed = folder.trim();
  if (!trimmed) return loadPreferences().recentLaunchFolders ?? [];
  const config = readConfig();
  const prev = config.recentLaunchFolders ?? [];
  const next = [trimmed, ...prev.filter(path => path !== trimmed)].slice(0, MAX_RECENT_LAUNCH_FOLDERS);
  config.recentLaunchFolders = next;
  writeConfig(config);
  return next;
}

export function recordLaunchSelection(
  agent: 'claude' | 'codex' | 'gemini',
  providerId: string,
  modelId: string,
  prefs: UserPreferences,
): void {
  const prevRecent = prefs.recentModelsByProvider?.[providerId] ?? [];
  const updatedRecent = [modelId, ...prevRecent.filter(id => id !== modelId)].slice(0, MAX_RECENT_MODELS);
  savePreferences({
    ...(agent === 'claude'
      ? { lastProvider: providerId, lastModel: modelId }
      : agent === 'codex'
      ? { lastCodexProvider: providerId, lastCodexModel: modelId }
      : { lastGeminiProvider: providerId, lastGeminiModel: modelId }),
    recentModelsByProvider: { ...prefs.recentModelsByProvider, [providerId]: updatedRecent },
  });
}

const SERVER_PASSWORD_SERVICE = 'relay-ai-server-password';
const SERVER_PASSWORD_ACCOUNT = 'server-password';

async function getServerPasswordKeyring() {
  try {
    const { Entry } = await import('@napi-rs/keyring');
    return new Entry(SERVER_PASSWORD_SERVICE, SERVER_PASSWORD_ACCOUNT);
  } catch {
    return null;
  }
}

function removePasswordFallback(config: UserPreferences): void {
  if (!config.server || config.server.savedPassword === undefined) return;
  delete config.server.savedPassword;
  if (Object.keys(config.server).length === 0) delete config.server;
  writeConfig(config);
}

export async function getSavedServerPassword(): Promise<string | null> {
  const keyring = await getServerPasswordKeyring();
  const config = readConfig();
  if (config.server?.savedPassword) {
    const pwd = config.server.savedPassword;
    if (keyring) {
      try {
        keyring.setPassword(pwd);
        removePasswordFallback(config);
      } catch {
        // Fallback: keep in config.json if keyring fails
      }
    }
    return pwd;
  }

  if (keyring) {
    try {
      return keyring.getPassword();
    } catch {
      return null;
    }
  }
  return null;
}

/** Network gateway password from env (Docker / Compose / quick-start). Never log this. */
export function getEnvServerPassword(): string | null {
  const value = process.env['RELAY_AI_SERVER_PASSWORD']?.trim();
  return value || null;
}

/** Prefer RELAY_AI_SERVER_PASSWORD, then a saved password. */
export async function resolveConfiguredServerPassword(): Promise<string | null> {
  return getEnvServerPassword() ?? (await getSavedServerPassword());
}

export async function setSavedServerPassword(password: string): Promise<void> {
  const keyring = await getServerPasswordKeyring();
  const config = readConfig();
  let saved = false;
  if (keyring) {
    try {
      keyring.setPassword(password);
      saved = true;
    } catch {
      // Fall back to the preferences file below.
    }
  }
  // A stale fallback would overwrite this password on the next read.
  if (saved) return removePasswordFallback(config);
  config.server = {
    ...(config.server ?? {}),
    savedPassword: password,
  };
  writeConfig(config);
}

export async function clearSavedServerPassword(): Promise<void> {
  const keyring = await getServerPasswordKeyring();
  if (keyring) {
    try {
      keyring.deletePassword();
    } catch {
      // Ignore
    }
  }
  removePasswordFallback(readConfig());
}

export function getServerExposedProviders(): string[] | null {
  const list = readConfig().server?.exposedProviders;
  return list && list.length > 0 ? list : null;
}

export function setServerExposedProviders(providerIds: string[]): void {
  const config = readConfig();
  config.server = {
    ...(config.server ?? {}),
    exposedProviders: providerIds,
  };
  writeConfig(config);
}

export function getServerMaskGatewayIds(): boolean {
  return readConfig().server?.maskGatewayIds ?? true;
}

export function setServerMaskGatewayIds(mask: boolean): void {
  const config = readConfig();
  config.server = {
    ...(config.server ?? {}),
    maskGatewayIds: mask,
  };
  writeConfig(config);
}

export function getTrustSystemCertificates(): boolean {
  return readConfig().trustSystemCertificates === true;
}

export function setTrustSystemCertificates(trust: boolean): void {
  const config = readConfig();
  config.trustSystemCertificates = trust;
  writeConfig(config);
}

export function getServerFavoritesOnly(): boolean {
  return readConfig().server?.favoritesOnly ?? false;
}

export function setServerFavoritesOnly(favoritesOnly: boolean): void {
  const config = readConfig();
  config.server = {
    ...(config.server ?? {}),
    favoritesOnly,
  };
  writeConfig(config);
}

export function getServerFreeModelsOnly(): boolean {
  return readConfig().server?.freeModelsOnly ?? false;
}

export function setServerFreeModelsOnly(freeModelsOnly: boolean): void {
  const config = readConfig();
  config.server = {
    ...(config.server ?? {}),
    freeModelsOnly,
  };
  writeConfig(config);
}

export function getServerListenMode(): 'local' | 'network' {
  return readConfig().server?.listenMode === 'network' ? 'network' : 'local';
}

export function setServerListenMode(listenMode: 'local' | 'network'): void {
  const config = readConfig();
  config.server = {
    ...(config.server ?? {}),
    listenMode,
  };
  writeConfig(config);
}

export function getServerAutostart(): boolean {
  return readConfig().server?.autostart ?? false;
}

export function setServerAutostart(autostart: boolean): void {
  const config = readConfig();
  config.server = {
    ...(config.server ?? {}),
    autostart,
  };
  writeConfig(config);
}

/** Check RELAY_AI_SERVER_AUTOSTART env var first, then config preference. */
export function resolveServerAutostart(env: NodeJS.ProcessEnv = process.env): boolean {
  const envVal = env['RELAY_AI_SERVER_AUTOSTART']?.trim().toLowerCase();
  if (envVal !== undefined && envVal !== '') {
    return ['1', 'true', 'yes', 'on'].includes(envVal);
  }
  return getServerAutostart();
}
