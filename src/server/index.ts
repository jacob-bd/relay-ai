import pc from 'picocolors';
import * as p from '@clack/prompts';
import { relayIntro } from '../ui.js';
import { resolveApiKey, readFromCredentialStore } from '../env.js';
import { sanitizeCredential } from './auth.js';
import {
  getLocalIps,
  hostFromHeader,
  resolveAdvertiseAddresses,
  resolveAdvertiseGatewayPort,
} from './advertise-addrs.js';
export {
  getLocalIps,
  resolveAdvertiseAddresses,
  resolveAdvertiseGatewayPort,
  hostFromHeader,
};
import {
  getEnvServerPassword,
  getSavedServerPassword,
  getServerExposedProviders,
  getServerFavoritesOnly,
  getServerFreeModelsOnly,
  getServerListenMode,
  getServerMaskGatewayIds,
  loadPreferences,
  setSavedServerPassword,
  setServerExposedProviders,
  setServerFavoritesOnly,
  setServerFreeModelsOnly,
  setServerListenMode,
  setServerMaskGatewayIds,
} from '../config.js';
import { BACKENDS, MAX_MODEL_CATALOG } from '../constants.js';
import {
  fetchProviderCatalog,
  localProvidersToServerModels,
} from '../provider-catalog.js';
import { providersForTarget } from '../target-compatibility.js';
import { loadRegistry } from '../registry/io.js';
import { ensureOpencodeCloudProviders } from '../registry/crud.js';
import type { ModelInfo } from '../types.js';
import type { ServerModelInfo, GatewayModelOptions } from './models.js';
import {
  upstreamModelId,
  gatewayProviderLabel,
  buildDedupedModelRows,
  indexGatewayModels,
} from './models.js';
import { getReasoningCapabilities } from '../provider-factory.js';
import {
  askFavoritesOnly,
  askFreeModelsOnly,
  askListenMode,
  askMaskGatewayIds,
  askSaveServerPassword,
  askServerPassword,
  askServerStartMode,
  askUseSavedServerPassword,
} from './prompts.js';
import { createGatewayModelCatalog } from './models.js';
import { startServer } from './router.js';
import { prepareServerPool } from './pool.js';
import {
  filterServerModelsByFavorites,
  filterServerModelsByFreeStatus,
  filterServerModelsByProviders,
  summarizeServerProviders,
} from './catalog-filter.js';
import { selectServerProviders, type ServerProviderOption } from './provider-select.js';
import {
  buildVertexRuntimeConfig,
  createVertexModelCatalog,
  hasApplicationDefaultCredentials,
  vertexModelsToServerModels,
} from './vertex-config.js';
import { getServerDebugLogPath, printTraceLog } from '../trace-log.js';

export interface ServerRunConfig {
  exposedProviders: string[] | null;
  maskGatewayIds: boolean;
  favoritesOnly: boolean;
  freeModelsOnly: boolean;
  listenMode: 'local' | 'network';
}

export interface ServerCommandOptions {
  vertex?: boolean;
  quick?: boolean;
  listenMode?: 'local' | 'network';
  providersMode?: 'all' | 'favorites' | 'specific';
  providerIds?: string[];
  freeOnly?: boolean;
  maskGatewayIds?: boolean;
  password?: string;
  trace?: boolean;
}

function cappedWidth(values: string[], label: string, cap: number): number {
  return Math.max(label.length, ...values.map(value => Math.min(value.length, cap)));
}

export function formatModelCatalogLines(models: ServerModelInfo[], gateway?: GatewayModelOptions): string[] {
  if (models.length === 0) return [];

  const groups = new Map<string, ServerModelInfo[]>();
  for (const model of models) {
    const label = gatewayProviderLabel(model);
    let list = groups.get(label);
    if (!list) {
      list = [];
      groups.set(label, list);
    }
    list.push(model);
  }

  // Collisions must be computed across the full exposed catalog, not per provider group,
  // or a cross-provider OpenAI id clash never gets scoped.
  const { collisions, identities } = indexGatewayModels(models, gateway);
  const lines: string[] = ['Model catalog:', ''];
  const sortedGroups = [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  for (const [label, groupModels] of sortedGroups) {
    const rows = buildDedupedModelRows(groupModels, gateway, collisions, identities);
    const hiddenDuplicates = groupModels.length - rows.length;
    const duplicateNote = hiddenDuplicates > 0 ? `, ${hiddenDuplicates} duplicate${hiddenDuplicates !== 1 ? 's' : ''} hidden` : '';
    const nameWidth = cappedWidth(rows.map(row => row.name), 'Model', 28);
    const anthropicWidth = cappedWidth(rows.map(row => row.anthropicId), 'Anthropic ID', 46);
    const indexWidth = Math.max(String(rows.length).length, 1);

    lines.push(`  ${label} (${rows.length}${duplicateNote})`);
    lines.push(`  ${'#'.padStart(indexWidth)}  ${'Model'.padEnd(nameWidth)}  ${'Anthropic ID'.padEnd(anthropicWidth)}  OpenAI ID`);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]!;
      lines.push(`  ${String(i + 1).padStart(indexWidth)}  ${row.name.padEnd(nameWidth)}  ${row.anthropicId.padEnd(anthropicWidth)}  ${row.openaiId}`);
    }
    lines.push('');
  }
  return lines;
}

function printModelCatalog(models: ServerModelInfo[], gateway?: GatewayModelOptions): void {
  if (models.length === 0) return;

  for (const line of formatModelCatalogLines(models, gateway)) {
    if (line === 'Model catalog:') {
      console.log(pc.bold(line));
    } else if (/^  [^#\d\s].+\(\d+/.test(line)) {
      console.log(pc.bold(line));
    } else if (/^  \s*#\s+Model\s+Anthropic ID\s+OpenAI ID/.test(line)) {
      console.log(pc.dim(line));
    } else {
      console.log(line);
    }
  }
}

export function providerOptionsFromCatalog(catalog: import('../types.js').LocalProvider[]): ServerProviderOption[] {
  const options: ServerProviderOption[] = [];
  for (const provider of providersForTarget(catalog, 'server')) {
    options.push({
      id: provider.id,
      name: provider.name,
      modelCount: provider.models.length,
    });
  }
  return options.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base', numeric: true }));
}

export interface ServerCatalog {
  models: ServerModelInfo[];
  /** Full provider catalog, used to resolve free-pool members and their receipts. */
  providers: import('../types.js').LocalProvider[];
}

export async function loadServerCatalog(): Promise<ServerCatalog> {
  const catalog = await fetchProviderCatalog({ agent: 'server' });
  const models: ServerModelInfo[] = [];

  const serverProviders = providersForTarget(catalog, 'server');
  if (serverProviders.length > 0) {
    models.push(...localProvidersToServerModels(serverProviders));
  }

  return { models: models.map(enrichServerModelReasoning), providers: catalog };
}

export async function loadServerModels(): Promise<ServerModelInfo[]> {
  return (await loadServerCatalog()).models;
}

export function enrichServerModelReasoning(model: ServerModelInfo): ServerModelInfo {
  if (!model.npm || model.modelFormat !== 'openai') return model;
  const caps = getReasoningCapabilities(model.npm, upstreamModelId(model), {
    providerId: model.providerId,
    apiBaseUrl: model.apiBaseUrl,
    supportedParameters: model.supportedParameters,
    reasoning: model.reasoning,
    interleavedReasoningField: model.interleavedReasoningField,
    reasoningEffortLevels: model.reasoningEffortLevels,
    reasoningEffortConflict: model.reasoningEffortConflict,
  });
  if (!caps.defaultLevel) return model;
  return { ...model, defaultEffort: caps.defaultLevel };
}

function waitForShutdownSignal(): Promise<'SIGINT' | 'SIGTERM'> {
  return new Promise(resolve => {
    const cleanup = () => {
      process.off('SIGINT', onSigint);
      process.off('SIGTERM', onSigterm);
    };
    const onSigint = () => {
      cleanup();
      resolve('SIGINT');
    };
    const onSigterm = () => {
      cleanup();
      resolve('SIGTERM');
    };

    process.once('SIGINT', onSigint);
    process.once('SIGTERM', onSigterm);
  });
}

/** Exported for tests — mirrors UI Ctrl+C confirm behavior. */
export async function resolveServerShutdownDecision(
  signal: NodeJS.Signals,
  promptClose: () => Promise<boolean | symbol> = () => p.confirm({
    message: 'Relay AI server is still running. Close it?',
    initialValue: true,
  }),
): Promise<'close' | 'keep'> {
  if (signal !== 'SIGINT') return 'close';
  const shouldClose = await promptClose();
  if (p.isCancel(shouldClose)) return 'close';
  return shouldClose ? 'close' : 'keep';
}

async function waitForShutdown(): Promise<void> {
  while (true) {
    const signal = await waitForShutdownSignal();
    const decision = await resolveServerShutdownDecision(signal);
    if (decision === 'close') return;
  }
}

async function getServerPasswordForMode(
  mode: 'local' | 'network',
): Promise<{ password: string | null; wasSaved: boolean } | undefined> {
  if (mode === 'local') return { password: null, wasSaved: false };

  const savedPassword = await getSavedServerPassword();
  let serverPassword: string | null = null;
  let wasSaved = false;

  if (savedPassword) {
    const savedChoice = await askUseSavedServerPassword();
    if (!savedChoice) return undefined;
    if (savedChoice === 'use-saved') {
      serverPassword = savedPassword;
      wasSaved = true;
    } else {
      serverPassword = await askServerPassword();
    }
  } else {
    serverPassword = await askServerPassword();
  }

  if (!serverPassword) return undefined;

  if (serverPassword !== savedPassword) {
    const savePassword = await askSaveServerPassword();
    if (savePassword === null) return undefined;
    if (savePassword) {
      await setSavedServerPassword(serverPassword);
      wasSaved = true;
    }
  }

  return { password: serverPassword, wasSaved };
}

async function getServerPasswordForQuickMode(
  mode: 'local' | 'network',
  passwordOverride?: string,
): Promise<{ password: string | null; wasSaved: boolean } | undefined> {
  if (mode === 'local') return { password: null, wasSaved: false };

  const trimmedOverride = passwordOverride?.trim();
  if (trimmedOverride) return { password: trimmedOverride, wasSaved: false };

  const fromEnv = getEnvServerPassword();
  if (fromEnv) return { password: fromEnv, wasSaved: false };

  const savedPassword = await getSavedServerPassword();
  if (savedPassword) return { password: savedPassword, wasSaved: true };

  p.log.error('Network server quick-start needs a password via `--password`, `RELAY_AI_SERVER_PASSWORD`, or a saved server password.');
  p.log.info('Run `relay-ai server` and choose Configure & start to save one, or pass a one-run password / env var.');
  return undefined;
}

function savedServerRunConfig(): ServerRunConfig {
  return {
    exposedProviders: getServerExposedProviders(),
    maskGatewayIds: getServerMaskGatewayIds(),
    favoritesOnly: getServerFavoritesOnly(),
    freeModelsOnly: getServerFreeModelsOnly(),
    listenMode: getServerListenMode(),
  };
}

function hasServerRunOverrides(options: ServerCommandOptions): boolean {
  return options.listenMode !== undefined
    || options.providersMode !== undefined
    || options.freeOnly !== undefined
    || options.maskGatewayIds !== undefined
    || options.password !== undefined;
}

function applyServerRunOverrides(config: ServerRunConfig, options: ServerCommandOptions): ServerRunConfig {
  const next: ServerRunConfig = { ...config };

  if (options.listenMode) next.listenMode = options.listenMode;
  if (options.freeOnly !== undefined) next.freeModelsOnly = options.freeOnly;
  if (options.maskGatewayIds !== undefined) next.maskGatewayIds = options.maskGatewayIds;

  if (options.providersMode === 'all') {
    next.favoritesOnly = false;
    next.exposedProviders = null;
  } else if (options.providersMode === 'favorites') {
    next.favoritesOnly = true;
    next.exposedProviders = null;
  } else if (options.providersMode === 'specific') {
    next.favoritesOnly = false;
    next.exposedProviders = options.providerIds ?? [];
  }

  return next;
}

function shouldUseQuickServerMode(options: ServerCommandOptions): boolean {
  return Boolean(options.quick || hasServerRunOverrides(options) || !process.stdin.isTTY);
}

async function configureExposedProviders(): Promise<string[] | null | undefined> {
  p.log.info('Add providers to expose. Listed providers are removed when selected — like favorites.');
  const spinner = p.spinner();
  spinner.start('Loading providers...');
  const catalog = await fetchProviderCatalog({ agent: 'server' });
  spinner.stop('');

  const available = providerOptionsFromCatalog(catalog);
  const picked = await selectServerProviders(available, getServerExposedProviders() ?? undefined);
  if (!picked) return undefined;
  setServerExposedProviders(picked);
  p.log.success(`Saved ${picked.length} provider${picked.length !== 1 ? 's' : ''} for future server runs.`);
  return picked;
}

async function runServerWizard(): Promise<{ runConfig: ServerRunConfig; promptForPassword: boolean } | undefined> {
  relayIntro('Server');

  const startMode = await askServerStartMode();
  if (!startMode) return undefined;

  if (startMode === 'quick') {
    return { runConfig: savedServerRunConfig(), promptForPassword: false };
  }

  const favoritesOnly = await askFavoritesOnly(getServerFavoritesOnly());
  if (favoritesOnly === null) return undefined;
  setServerFavoritesOnly(favoritesOnly);
  if (favoritesOnly) {
    p.log.info('Manage favorites with `relay-ai models`.');
  }

  const freeModelsOnly = await askFreeModelsOnly(getServerFreeModelsOnly());
  if (freeModelsOnly === null) return undefined;
  setServerFreeModelsOnly(freeModelsOnly);

  let exposedProviders: string[] | null | undefined = null;
  if (!favoritesOnly) {
    exposedProviders = await configureExposedProviders();
    if (exposedProviders === undefined) return undefined;
  }

  const maskGatewayIds = await askMaskGatewayIds(getServerMaskGatewayIds());
  if (maskGatewayIds === null) return undefined;
  setServerMaskGatewayIds(maskGatewayIds);

  const listenMode = await askListenMode();
  if (!listenMode) return undefined;
  setServerListenMode(listenMode);

  return {
    runConfig: { exposedProviders, maskGatewayIds, favoritesOnly, freeModelsOnly, listenMode },
    promptForPassword: true,
  };
}

async function runVertexServerCommand(options: ServerCommandOptions = {}): Promise<number> {
  relayIntro('Vertex Gateway');

  const vertexConfig = buildVertexRuntimeConfig();
  if (!vertexConfig) {
    p.log.error('Set ANTHROPIC_VERTEX_PROJECT_ID or GOOGLE_CLOUD_PROJECT to your GCP project.');
    return 1;
  }

  if (!hasApplicationDefaultCredentials()) {
    p.log.error('Google Application Default Credentials not found.');
    p.log.info('Run: gcloud auth application-default login');
    return 1;
  }

  const mode = await askListenMode();
  if (!mode) return 0;

  const pwResult = await getServerPasswordForMode(mode);
  if (pwResult === undefined) return 0;
  const { password: serverPassword, wasSaved: passwordWasSaved } = pwResult;

  const host = mode === 'network' ? '0.0.0.0' : '127.0.0.1';
  const models = vertexModelsToServerModels(vertexConfig);
  const debugLogPath = options.trace ? getServerDebugLogPath() : undefined;
  if (debugLogPath) p.log.info(`Debug log: ${debugLogPath}`);

  const server = await startServer({
    host,
    port: 17645,
    apiKey: 'vertex-local',
    serverPassword,
    catalog: createVertexModelCatalog(models),
    backends: BACKENDS,
    vertex: {
      project: vertexConfig.project,
      location: vertexConfig.location,
    },
    debugLogPath,
  });

  console.log('');
  console.log(pc.bold(pc.green('Vertex gateway running')));
  console.log(`  Anthropic:  http://127.0.0.1:${server.port}/anthropic`);
  console.log(`  Models:     ${models.map(model => model.id).join(', ')}`);
  if (mode === 'network') {
    const publicPort = resolveAdvertiseGatewayPort(server.port);
    for (const { name, address } of resolveAdvertiseAddresses()) {
      console.log(`  Network (${name}):  http://${address}:${publicPort}/anthropic`);
    }
    if (passwordWasSaved) {
      console.log('  API key:    saved, rotate with `relay-ai server` → Configure & start');
    } else {
      console.log(`  API key:    ${serverPassword}`);
    }
  } else {
    console.log('  API key:    any non-empty value');
  }
  console.log(pc.dim('  Auth:       gcloud Application Default Credentials'));
  console.log('');
  printModelCatalog(models);
  console.log(pc.dim('Press Ctrl+C to stop.'));

  await waitForShutdown();
  await server.close();
  if (debugLogPath) printTraceLog(debugLogPath);
  return 0;
}

export async function resolveServerUpstreamApiKey(): Promise<string | null> {
  let apiKey = sanitizeCredential(resolveApiKey());
  if (apiKey) return apiKey;

  apiKey = sanitizeCredential(await readFromCredentialStore((reason) => {
    p.log.warn(`Credential store unavailable — ${reason}`);
  }));
  if (apiKey) {
    const isMac = process.platform === 'darwin';
    const isWindows = process.platform === 'win32';
    const storeName = isMac ? 'macOS Keychain' : isWindows ? 'Windows Credential Manager' : 'Secret Service';
    p.log.success(`Found key in ${storeName}`);
    return apiKey;
  }

  const catalog = await fetchProviderCatalog({ agent: 'server' });
  if (catalog.some(provider => provider.apiKey.trim() || provider.models.length > 0)) {
    return 'registry-local';
  }

  return null;
}

export async function runServerCommand(options: ServerCommandOptions = {}): Promise<number> {
  if (options.vertex) {
    return runVertexServerCommand(options);
  }

  // Docker / empty RELAY_AI_HOME: seed Zen/Go before credential + catalog checks.
  await ensureOpencodeCloudProviders();

  const apiKey = await resolveServerUpstreamApiKey();
  if (!apiKey) {
    p.log.error('No providers configured. Run `relay-ai providers add` or import, or set OPENCODE_API_KEY for Zen/Go.');
    return 1;
  }

  const quickMode = shouldUseQuickServerMode(options);
  const resolved = quickMode
    ? {
        runConfig: applyServerRunOverrides(savedServerRunConfig(), options),
        promptForPassword: false,
      }
    : await runServerWizard();
  if (!resolved) return 0;

  const { runConfig, promptForPassword } = resolved;
  const pwResult = promptForPassword
    ? await getServerPasswordForMode(runConfig.listenMode)
    : await getServerPasswordForQuickMode(runConfig.listenMode, options.password);
  if (pwResult === undefined) return promptForPassword ? 0 : 1;
  const { password: serverPassword, wasSaved: passwordWasSaved } = pwResult;

  const mode = runConfig.listenMode;
  const host = mode === 'network' ? '0.0.0.0' : '127.0.0.1';
  const spinner = p.spinner();
  spinner.start('Fetching available models...');

  let models: ServerModelInfo[];
  let poolSetup: ReturnType<typeof prepareServerPool>;
  try {
    const loaded = await loadServerCatalog();
    models = loaded.models;
    // Off by default: this returns undefined unless the user enabled the pool
    // and at least one member has a passing Test.
    poolSetup = prepareServerPool(loaded.providers);
    if (runConfig.exposedProviders) {
      models = filterServerModelsByProviders(models, runConfig.exposedProviders);
    }
    if (runConfig.favoritesOnly) {
      const favorites = loadPreferences().favoriteModels ?? [];
      if (favorites.length === 0) {
        spinner.stop(pc.red('No favorite models configured'));
        p.log.error('Run `relay-ai models` to add favorites, or turn off favorites-only in the server wizard.');
        return 1;
      }
      models = filterServerModelsByFavorites(models, favorites).slice(0, MAX_MODEL_CATALOG);
      if (models.length === 0) {
        spinner.stop(pc.red('No favorite models matched the current provider filter'));
        p.log.error('Adjust favorites with `relay-ai models` or change exposed providers in the server wizard.');
        return 1;
      }
    }
    if (runConfig.freeModelsOnly) {
      models = filterServerModelsByFreeStatus(models);
      if (models.length === 0 && !poolSetup) {
        spinner.stop(pc.red('No free models matched the current server filters'));
        p.log.error('Turn off free-models-only mode or add a provider with free models.');
        return 1;
      }
    }
    // The pool is its own model and survives provider/favorites filters.
    if (poolSetup) models = [...models, poolSetup.model];
    if (runConfig.favoritesOnly) {
      p.log.info(
        `Favorites-only mode active — GET /anthropic/v1/models returns ${models.length} favorites.`,
      );
      p.log.info('Desktop/Cowork picker will only show these. Edit with `relay-ai models`.');
    }
    if (models.length === 0) {
      spinner.stop(pc.red('No models to expose'));
      p.log.error('Add providers with `relay-ai providers add` or configure exposed providers in the server wizard.');
      return 1;
    }

    const localCount = models.filter(m => m.apiKey !== undefined).length;
    const summary = summarizeServerProviders(models);
    const filterNote = runConfig.exposedProviders
      ? ` — ${runConfig.exposedProviders.length} provider${runConfig.exposedProviders.length !== 1 ? 's' : ''}`
      : '';
    const favoritesNote = runConfig.favoritesOnly ? ' — favorites only' : '';
    const freeNote = runConfig.freeModelsOnly ? ' — free models only' : '';
    const maskNote = runConfig.maskGatewayIds ? ' — discovery ids masked' : '';
    spinner.stop(`Loaded ${models.length} models (${localCount} from registry providers)${filterNote}${favoritesNote}${freeNote}${maskNote}`);
    if (summary) p.log.info(summary);
  } catch (err) {
    spinner.stop(pc.red('Failed to load models'));
    console.error(pc.red(String(err instanceof Error ? err.message : err)));
    return 1;
  }

  const gateway = runConfig.maskGatewayIds ? { maskGatewayIds: true as const } : undefined;
  const debugLogPath = options.trace ? getServerDebugLogPath() : undefined;
  if (debugLogPath) p.log.info(`Debug log: ${debugLogPath}`);
  const server = await startServer({
    host,
    port: 17645,
    apiKey,
    serverPassword,
    catalog: createGatewayModelCatalog(models, gateway),
    backends: BACKENDS,
    gateway,
    ...(poolSetup ? { pool: poolSetup.options } : {}),
    debugLogPath,
  });

  console.log('');
  console.log(pc.bold(pc.green('Relay AI server running')));
  const publicPort = resolveAdvertiseGatewayPort(server.port);
  console.log(`  Anthropic:  http://127.0.0.1:${publicPort}/anthropic`);
  console.log(`  OpenAI:     http://127.0.0.1:${publicPort}/openai/v1`);
  if (mode === 'network') {
    for (const { name, address } of resolveAdvertiseAddresses()) {
      console.log(`  Network (${name}):`);
      console.log(`    Anthropic:  http://${address}:${publicPort}/anthropic`);
      console.log(`    OpenAI:     http://${address}:${publicPort}/openai/v1`);
    }
    if (passwordWasSaved) {
      console.log('  API key:    saved, rotate with `relay-ai server` → Configure & start');
    } else {
      console.log(`  API key:    ${serverPassword}`);
    }
  } else {
    console.log('  API key:    any non-empty value');
  }
  if (runConfig.exposedProviders) {
    console.log(pc.dim(`  Providers:  ${runConfig.exposedProviders.join(', ')}`));
  }
  if (runConfig.favoritesOnly) {
    console.log(pc.dim('  Catalog:    favorite models only'));
  }
  if (runConfig.freeModelsOnly) {
    console.log(pc.dim('  Pricing:    free/free-access models only'));
  }
  if (runConfig.maskGatewayIds) {
    console.log(pc.dim('  Discovery:  gateway ids masked for Claude Desktop / Cowork'));
  }
  console.log('');
  printModelCatalog(models, gateway);
  console.log(pc.dim('Press Ctrl+C to stop.'));

  await waitForShutdown();
  await server.close();
  if (debugLogPath) printTraceLog(debugLogPath);
  return 0;
}
