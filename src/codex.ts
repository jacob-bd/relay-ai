// codex.ts — relay-ai codex: launch OpenAI Codex CLI with registry providers
import { receiptInForce } from './pool/capabilities.js';
import { warnDisabledPoolMembers } from './pool/disabled.js';
import pc from 'picocolors';
import * as p from '@clack/prompts';
import { join } from 'node:path';
import { fetchProviderCatalog, providersForPicker, resolveLocalProviderApiKey } from './provider-catalog.js';
import { loadPreferences, recordLaunchSelection } from './config.js';
import { resolveApiKey, readFromCredentialStore } from './env.js';
import { resolveOrCollectApiKey } from './key-setup.js';
import { startCodexProxy } from './codex-proxy.js';
import { FREE_POOL_MODEL_ID, FREE_POOL_PROVIDER_ID, CodexPoolRuntime } from './pool/codex-runtime.js';
import { prepareCodexPoolRoutes } from './pool/codex-prepare.js';
import { parseFreePool } from './pool/membership.js';
import { codexPoolCatalogEntry, codexPoolCatalogModel } from './pool/catalog.js';
import { PoolHealthStore } from './pool/health.js';
import { additivePoolPreferences, createAdditivePoolRuntime } from './pool/additive.js';

import type { CodexProxyHandle } from './codex-proxy.js';
import { buildCatalogFile, formatCodexModelLabel, serializeCatalog, type CodexCatalogModel } from './codex/catalog.js';
import { buildCodexMixedProfileToml, buildCodexProfileToml, getCatalogOutputPath, getProfileOutputPath } from './codex/profile.js';
import { findCodexBinary, buildCodexChildEnv, launchCodex } from './codex/launch.js';
import { pickCodexProvider, pickCodexModel, pickCodexLaunchMode, rejectManagedFlags } from './codex/prompts.js';
import {
  codexCliIntro,
  codexCliOutro,
  logCodexActiveModel,
  logCodexProxy,
  printCodexCliCleanupPanel,
} from './codex/ui.js';
import {
  codexCompatibleProviders,
  resolveCodexRoute,
  routableModelsForProvider,
  type CodexRoute,
} from './codex/routing.js';
import { getReasoningCapabilities } from './provider-factory.js';
import {
  checkSessionLock,
  recoverInterruptedCodexSession,
  remainingOverlayPaths,
  restoreCodexOverlay,
  getCodexHome,
  getRelayAiCodexDir,
  writeOverlayFile,
  writeSessionLock,
} from './codex/session.js';
import {
  buildVertexRuntimeConfig,
  hasApplicationDefaultCredentials,
  type VertexModelEntry,
} from './server/vertex-config.js';
import { MAX_MODEL_CATALOG, VERTEX_ANTHROPIC_NPM } from './constants.js';
import { isVertexAnthropicRegistered, vertexAnthropicCachedModels, VERTEX_ANTHROPIC_PROVIDER_ID } from './registry/vertex-anthropic.js';
import { resolveContextWindow } from './context-window.js';
import type { ResolvedFavorite } from './favorites-resolver.js';
import {
  buildFavoritesCodexCatalog,
  codexCliFavoritesSlug,
  defaultReasoningEffortForFavorite,
} from './codex/favorites-catalog.js';
import {
  buildCodexProxyRoutesFromResolved,
  assertConfiguredCodexSubagentsResolved,
  pickFavoriteStartModel,
  resolveCodexMixedModels,
  resolveCodexFavorites,
} from './codex/favorites-launch.js';
import { captureNativeCodexCatalog } from './codex/native-catalog.js';
import { runCodexCommandSync } from './codex/process.js';
import { buildCodexMixedLaunchPlan, prepareCodexMixedRelayRoutes } from './codex/mixed-launch.js';
import { supportsMultiAgentV2 } from './codex/multi-agent.js';
import { mixedProxyBaseUrl } from './codex/routing.js';
import { getFavoritesCatalogPath } from './codex/profile.js';
import type { LocalProvider, LocalProviderModel } from './types.js';
import {
  buildSingleModelCloudCodeRoute,
  needsCloudCodeBackend,
  partitionAndStartCloudCodeBackend,
  type CloudCodeBackend,
} from './cloud-code-backend.js';
import {getCodexProxyDebugLogPath, printTraceLog, localIsoTimestamp } from './trace-log.js';
import { setAgentStdoutMode, isAgentStdoutMode } from './agent-io.js';
import {
  findProviderAndModel,
  planLaunchWizard,
  wantsCleanAgentStdout,
} from './launch-target.js';
import { pickerRefresh } from './picker-refresh.js';
import { printUiUrlLast } from './ui-background.js';

export { findCodexBinary } from './codex/launch.js';
export { codexCompatibleProviders } from './codex/routing.js';

export function codexHelpText(): string {
  return `${pc.bold('relay-ai codex')} — launch OpenAI Codex CLI with your registry providers

${pc.bold('Usage:')}
  relay-ai codex [options] [codex-flags]
  relay-ai codex --vertex
  relay-ai codex --restore
  relay-ai codex --config
  relay-ai codex --help
  relay-ai codex --version

${pc.bold('Options:')}
  --trace      Write proxy debug logs to ~/.relay-ai/logs/ and show errors on exit
  --provider   Boot provider id (skip wizard when paired with --model or non-interactive)
  --model      Boot model id (skip wizard when paired with --provider or non-interactive)
  --vertex     Use Claude on Google Vertex AI (with the Vertex provider added, works with
               --with-native and favorites: relay-ai providers add vertex-anthropic)
  --with-native Load native Codex models beside Relay models for this launch
  --relay-only Keep the current Relay-only launch behavior
  --pool       Launch the shared free-model pool (requires relay-ai pool verify)
  --restore    Remove interrupted-session overlay files
  --config     Preview/write launch configuration without starting Codex
  --help       Show this command help
  --version    Show version

${pc.bold('Description:')}
  Picks a provider and model from ~/.relay-ai/providers.json, writes a temporary
  relay-ai-launch profile (never touches ~/.codex/config.toml), and launches Codex.
  Overlay files are removed automatically when Codex exits; use --restore after a crash.
  Anthropic and other registry models route through a local Responses API proxy.

${pc.bold('Prerequisites:')}
  npm install -g @openai/codex

${pc.bold('Cleanup:')}
  Temporary files: ~/.codex/relay-ai-launch.config.toml and ~/.relay-ai/codex/*
  Auto-removed on normal exit. After crash or force-quit: relay-ai codex --restore

${pc.bold('Passing flags to Codex:')}
  Add Codex flags directly — no "--" separator needed.
  relay-ai launches with sandbox disabled (danger-full-access) by default so shell
  tools can reach the network. Override with your own -s flag if you want a tighter sandbox.
  relay-ai manages --profile, -m, -p (profile), --provider, and --model; other flags go to Codex.
  See docs/CODEX.md for sandbox, network, and troubleshooting.

${pc.bold('OAuth:')}
  For ChatGPT Plus/Pro, run relay-ai providers auth openai-oauth first.

${pc.bold('Examples:')}
  relay-ai codex
  relay-ai codex --trace
  relay-ai codex --provider zen --model deepseek-v4-flash-free
  relay-ai codex --provider zen --model deepseek-v4-flash-free exec "fix the bug"
  relay-ai codex -s workspace-write
  relay-ai codex --restore
  relay-ai codex --help
${pc.bold('Favorites:')}
  When you have saved favorites via ${pc.cyan('relay-ai models')}, the Codex
  picker will show your starting model + favorites for mid-session switching.
  Zen/Go favorites are included when an OpenCode API key is available.`;
}

async function writeLaunchArtifacts(
  route: CodexRoute,
  selectedModel: import('./types.js').LocalProviderModel,
  providerName: string,
  proxyPort?: number,
  supportsWebSockets?: boolean,
  extraCatalogModels: CodexCatalogModel[] = [],
  catalogOverride?: CodexCatalogModel,
): Promise<{ profilePath: string; catalogPath: string }> {
  const catalogPath = getCatalogOutputPath(route.providerId);
  const catalog = catalogOverride
    ? { models: [catalogOverride] }
    : buildCatalogFile([selectedModel], providerName);
  if (!catalogOverride && extraCatalogModels.length > 0) catalog.models.push(...extraCatalogModels);
  writeOverlayFile(catalogPath, serializeCatalog(catalog));
  const profilePath = getProfileOutputPath();
  const caps = getReasoningCapabilities(route.npm, route.upstreamModelId, {
    providerId: route.providerId,
    apiBaseUrl: route.baseURL,
    supportedParameters: route.supportedParameters,
    reasoning: route.reasoning,
    interleavedReasoningField: route.interleavedReasoningField,
    reasoningEffortLevels: route.reasoningEffortLevels,
    reasoningEffortConflict: route.reasoningEffortConflict,
  });
  writeOverlayFile(profilePath, buildCodexProfileToml({
    route,
    proxyPort,
    catalogPath,
    modelReasoningEffort: caps.defaultLevel || undefined,
    ...(supportsWebSockets === undefined ? {} : { supportsWebSockets }),
  }));
  return { profilePath, catalogPath };
}

async function writeFavoritesLaunchArtifacts(
  resolved: ResolvedFavorite[],
  starting: ResolvedFavorite,
  proxyPort: number,
  extraCatalogModels: CodexCatalogModel[] = [],
  /** Open the session on this (Relay Free Pool) row instead of `starting`. */
  startOnModel?: CodexCatalogModel,
): Promise<{ profilePath: string; catalogPath: string }> {
  const catalogPath = getFavoritesCatalogPath();
  const catalog = buildFavoritesCodexCatalog(undefined, resolved);
  if (extraCatalogModels.length > 0) catalog.models.push(...extraCatalogModels);
  writeOverlayFile(catalogPath, serializeCatalog(catalog));
  const profilePath = getProfileOutputPath();
  const model = starting.model as import('./types.js').LocalProviderModel;
  const dummyRoute: CodexRoute = {
    tier: 'proxy',
    modelId: startOnModel ? startOnModel.slug : codexCliFavoritesSlug(starting.providerId, model.id),
    providerId: 'relay-ai-proxy',
    npm: model.npm ?? '@ai-sdk/openai-compatible',
    upstreamModelId: startOnModel ? startOnModel.slug : model.upstreamModelId || model.id,
    apiKey: '',
  };
  writeOverlayFile(profilePath, buildCodexProfileToml({
    route: dummyRoute,
    proxyPort,
    catalogPath,
    modelReasoningEffort: startOnModel
      ? startOnModel.default_reasoning_level ?? undefined
      : defaultReasoningEffortForFavorite(starting),
    ...(extraCatalogModels.length > 0 ? { supportsWebSockets: false } : {}),
  }));
  return { profilePath, catalogPath };
}

async function writeMixedLaunchArtifacts(
  plan: ReturnType<typeof buildCodexMixedLaunchPlan>,
  proxyPort: number,
  extraCatalogModels: CodexCatalogModel[] = [],
): Promise<{ profilePath: string; catalogPath: string }> {
  const catalogPath = join(getRelayAiCodexDir(), 'models-mixed.json');
  const catalog = extraCatalogModels.length > 0
    ? { models: [...plan.catalog.models, ...extraCatalogModels] }
    : plan.catalog;
  writeOverlayFile(catalogPath, serializeCatalog(catalog));
  const profilePath = getProfileOutputPath();
  writeOverlayFile(profilePath, buildCodexMixedProfileToml({
    model: plan.selectedSlug,
    catalogPath,
    baseUrl: `${mixedProxyBaseUrl(proxyPort, plan.capability)}/v1`,
    multiAgentV2Enabled: plan.multiAgentV2Enabled,
  }));
  return {
    profilePath,
    catalogPath,
  };
}

function printCodexCleanupReminder(hadProxy: boolean): void {
  if (isAgentStdoutMode()) return;
  const left = remainingOverlayPaths();
  if (left.length > 0) {
    p.log.warn('Temporary Codex overlay files may still be on disk.');
    p.log.info('Run: relay-ai codex --restore');
    return;
  }
  const parts = ['Temporary Codex profile removed.'];
  if (hadProxy) parts.push('Local Responses proxy stopped.');
  parts.push('If a future session acts stuck: relay-ai codex --restore');
  p.log.info(parts.join(' '));
}

function vertexEntryToLocalModel(entry: VertexModelEntry): import('./types.js').LocalProviderModel {
  return {
    id: entry.id,
    name: entry.display_name,
    family: 'claude',
    brand: 'Anthropic',
    modelFormat: 'openai',
    upstreamModelId: entry.upstream_id ?? entry.id,
    baseUrl: '',
    npm: VERTEX_ANTHROPIC_NPM,
    contextWindow: resolveContextWindow(entry.id),
  };
}

async function runCodexVertexLaunch(
  passthroughArgs: string[],
  trace: boolean,
): Promise<number> {
  if (!hasApplicationDefaultCredentials()) {
    p.log.error('Google Application Default Credentials not found.');
    p.log.info('Run: gcloud auth application-default login');
    return 1;
  }

  const config = buildVertexRuntimeConfig();
  if (!config) {
    p.log.error('ANTHROPIC_VERTEX_PROJECT_ID (or GOOGLE_CLOUD_PROJECT) is not set.');
    p.log.info('Set your project: export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id');
    return 1;
  }

  let selectedEntry: VertexModelEntry;
  if (config.models.length === 1) {
    selectedEntry = config.models[0]!;
  } else {
    const choice = await p.select({
      message: 'Select a Vertex AI model:',
      options: config.models.map(m => ({ value: m, label: m.display_name, hint: m.id })),
    });
    if (p.isCancel(choice)) { p.cancel('Cancelled.'); return 0; }
    selectedEntry = choice as VertexModelEntry;
  }

  process.env['ANTHROPIC_VERTEX_PROJECT_ID'] = config.project;
  process.env['GOOGLE_CLOUD_LOCATION'] = config.location;

  const vertexConfig = { project: config.project, location: config.location };
  const allModels = config.models.map(vertexEntryToLocalModel);
  const allRoutes = allModels.map(m => ({
    modelId: m.id,
    upstreamModelId: m.upstreamModelId,
    npm: VERTEX_ANTHROPIC_NPM,
    apiKey: '',
    providerId: 'vertex',
    vertex: vertexConfig,
    contextWindow: m.contextWindow,
  }));

  const startingRoute: CodexRoute = {
    tier: 'proxy',
    modelId: selectedEntry.id,
    upstreamModelId: selectedEntry.upstream_id ?? selectedEntry.id,
    npm: VERTEX_ANTHROPIC_NPM,
    apiKey: '',
    providerId: 'vertex',
  };

  const debugLogPath = getCodexProxyDebugLogPath();
  let proxyHandle: CodexProxyHandle | null = null;
  try {
    p.log.info(`Vertex AI · ${selectedEntry.display_name} — project: ${config.project} / location: ${config.location}`);
    proxyHandle = await startCodexProxy(allRoutes, { debug: trace });
    const proxyPort = proxyHandle.port;

    const catalogPath = getCatalogOutputPath('vertex');
    writeOverlayFile(catalogPath, serializeCatalog(buildCatalogFile(allModels, 'Vertex AI')));
    const profilePath = getProfileOutputPath();
    const caps = getReasoningCapabilities(VERTEX_ANTHROPIC_NPM, selectedEntry.id);
    writeOverlayFile(profilePath, buildCodexProfileToml({
      route: startingRoute,
      proxyPort,
      catalogPath,
      modelReasoningEffort: caps.defaultLevel || undefined,
    }));

    writeSessionLock({
      pid: process.pid,
      startedAt: localIsoTimestamp(),
      profilePath,
      catalogPaths: [catalogPath],
      proxyPort,
    });

    if (!isAgentStdoutMode()) {
      logCodexProxy(proxyPort);
      logCodexActiveModel(selectedEntry.display_name, selectedEntry.id);
      printCodexCliCleanupPanel('relay-ai codex --restore');
    }

    const childEnv = buildCodexChildEnv(startingRoute, proxyPort);
    const exitCode = await launchCodex(selectedEntry.id, childEnv, passthroughArgs);
    if (trace) printTraceLog(debugLogPath);
    printCodexCleanupReminder(true);
    return exitCode;
  } finally {
    proxyHandle?.close();
    restoreCodexOverlay();
  }
}

export async function runCodexCommand(
  codexArgs: string[],
  trace = false,
  launch: { launchProvider?: string; launchModel?: string; vertex?: boolean; codexLaunchMode?: 'mixed' | 'relay-only'; pool?: boolean } = {},
): Promise<number> {
  if (codexArgs.includes('--help') || codexArgs.includes('-h')) {
    console.log(codexHelpText());
    return 0;
  }

  if (codexArgs.includes('--restore')) {
    const removed = restoreCodexOverlay();
    if (removed.length) {
      console.log(`Restored: removed ${removed.length} relay-ai Codex overlay file(s).`);
    } else {
      console.log('Nothing to restore.');
    }
    return 0;
  }

  const codexPath = findCodexBinary();
  if (!codexPath) {
    console.error(pc.red('\nError: codex binary not found on PATH.\n'));
    console.error('Install OpenAI Codex CLI:');
    console.error('  npm install -g @openai/codex\n');
    return 1;
  }

  const interrupted = recoverInterruptedCodexSession();

  const configOnly = codexArgs.includes('--config');
  const passthroughArgs = rejectManagedFlags(codexArgs.filter(a => a !== '--config'));
  const agentStdout = wantsCleanAgentStdout('codex', passthroughArgs);
  setAgentStdoutMode(agentStdout);
  const debugLogPath = getCodexProxyDebugLogPath();
  if (trace && !configOnly) {
    p.log.info(`Debug log: ${debugLogPath}`);
  }

  const isTty = Boolean(process.stdin.isTTY);
  // With the Vertex provider added, --vertex preselects it in the normal
  // registry launch (native mixing, favorites); otherwise keep the dedicated path.
  if (launch.vertex && isVertexAnthropicRegistered()) {
    launch = { ...launch, vertex: false, launchProvider: launch.launchProvider ?? VERTEX_ANTHROPIC_PROVIDER_ID };
    if (!launch.launchModel) {
      if (!isTty) {
        console.error(pc.red('relay-ai codex --vertex needs --model <id> outside an interactive terminal.'));
        return 1;
      }
      const choice = await p.select({
        message: 'Select a Vertex AI model:',
        options: vertexAnthropicCachedModels().map(m => ({ value: m.id, label: m.name, hint: m.id })),
      });
      if (p.isCancel(choice)) { p.cancel('Cancelled.'); return 0; }
      launch.launchModel = String(choice);
    }
  } else if (launch.vertex && launch.codexLaunchMode === 'mixed') {
    console.error(pc.red('--vertex --with-native needs the Vertex provider. Add it once with: relay-ai providers add vertex-anthropic'));
    return 1;
  }
  if (launch.vertex) {
    if (!configOnly) {
      const sessionCheck = checkSessionLock(isTty);
      if (!sessionCheck.ok) {
        if (sessionCheck.reason === 'non_tty') {
          console.error(pc.red('relay-ai codex --vertex requires an interactive terminal.'));
          return 1;
        }
        console.error(pc.yellow(`Another relay-ai codex session may be running (pid ${sessionCheck.lock.pid}).`));
        console.error('Run relay-ai codex --restore to clean up, or wait for it to finish.');
        return 1;
      }
    }
    return runCodexVertexLaunch(passthroughArgs, trace);
  }

  const prefs = loadPreferences();

  // The UI/native launcher selects the pool as a regular catalog pair. Normalize
  // it here so every entry point reaches the one standalone pool branch.
  if (!launch.pool) {
    const pickedPoolProvider = launch.launchProvider === FREE_POOL_PROVIDER_ID;
    const pickedPoolModel = launch.launchModel === FREE_POOL_MODEL_ID;
    if (pickedPoolProvider || (pickedPoolModel && launch.launchProvider === undefined)) {
      launch = { ...launch, pool: true, launchProvider: undefined, launchModel: undefined };
    }
  }

  const explicitMixedPool = Boolean(launch.pool && launch.codexLaunchMode === 'mixed');
  if (launch.pool && !explicitMixedPool) {
    const pool = parseFreePool(prefs.freePool);
    if (pool.members.length === 0) {
      console.error(pc.red('No free pool members. Add one with: relay-ai pool add <provider-account> <model>'));
      return 1;
    }
    const fresh = pool.receipts.filter(receipt => receiptInForce(receipt, Date.now()));
    if (fresh.length === 0) {
      console.error(pc.red('No verified free pool members. Run: relay-ai pool verify'));
      return 1;
    }
    if (configOnly) {
      console.log('Free pool mode: ' + pool.members.length + ' member(s), ' + fresh.length + ' verified receipt(s).');
      return 0;
    }
    const poolSession = checkSessionLock(isTty);
    if (!poolSession.ok) {
      if (poolSession.reason === 'non_tty') {
        console.error(pc.red('relay-ai codex --pool requires an interactive terminal.'));
        return 1;
      }
      console.error(pc.yellow('Another relay-ai codex session may be running (pid ' + poolSession.lock.pid + ').'));
      console.error('Run relay-ai codex --restore to clean up, or wait for it to finish.');
      return 1;
    }
    if (!agentStdout) codexCliIntro();
    let poolProxy: CodexProxyHandle | null = null;
    try {
      const providers = await fetchProviderCatalog();
      const health = new PoolHealthStore();
      await warnDisabledPoolMembers(providers, pool, health);
      const runtime = new CodexPoolRuntime(pool, (body, source, signal, sessionId, onSkip) => prepareCodexPoolRoutes({
        pool, providers, receipts: pool.receipts, body, source, signal, sessionId, health, onSkip,
      }));
      poolProxy = await startCodexProxy([], { requireAuth: true, debug: trace, pool: runtime });
      const entry = codexPoolCatalogEntry(pool, pool.receipts);
      const poolCatalogModel = codexPoolCatalogModel(pool, pool.receipts);
      if (!entry || !poolCatalogModel) {
        console.error(pc.red('No verified free pool member can be advertised yet. Run: relay-ai pool verify'));
        return 1;
      }
      const poolModel: import('./types.js').LocalProviderModel = {
        id: FREE_POOL_MODEL_ID, name: entry.display_name, family: '', brand: '',
        modelFormat: 'openai', upstreamModelId: FREE_POOL_MODEL_ID,
        npm: '@ai-sdk/openai-compatible', contextWindow: entry.context_window,
      };
      const poolRoute: CodexRoute = {
        tier: 'proxy', modelId: FREE_POOL_MODEL_ID, providerId: FREE_POOL_PROVIDER_ID,
        npm: '@ai-sdk/openai-compatible', upstreamModelId: FREE_POOL_MODEL_ID, apiKey: '',
      };
      const { profilePath, catalogPath } = await writeLaunchArtifacts(
        poolRoute, poolModel, entry.display_name, poolProxy.port, false, [], poolCatalogModel,
      );
      writeSessionLock({
        pid: process.pid,
        startedAt: localIsoTimestamp(),
        profilePath,
        catalogPaths: [catalogPath],
        proxyPort: poolProxy.port,
      });
      if (!agentStdout) {
        logCodexProxy(poolProxy.port);
        logCodexActiveModel(entry.display_name, FREE_POOL_MODEL_ID);
        printCodexCliCleanupPanel('relay-ai codex --restore');
        codexCliOutro(entry.display_name, entry.display_name, FREE_POOL_MODEL_ID);
        printUiUrlLast();
      }
      const childEnv = buildCodexChildEnv(poolRoute, poolProxy.port, {});
      const exitCode = await launchCodex(FREE_POOL_MODEL_ID, childEnv, passthroughArgs);
      if (trace) printTraceLog(debugLogPath);
      printCodexCleanupReminder(true);
      return exitCode;
    } catch (err) {
      console.error(pc.red('Free pool launch failed: ' + (err instanceof Error ? err.message : String(err))));
      return 1;
    } finally {
      poolProxy?.close();
      restoreCodexOverlay();
    }
  }


  const launchPlan = planLaunchWizard({
    explicit: { providerId: launch.launchProvider, modelId: launch.launchModel },
    childArgs: passthroughArgs,
    agent: 'codex',
    prefs,
  });
  if (launchPlan.error) {
    console.error(pc.red(`\nError: ${launchPlan.error}\n`));
    return 1;
  }
  const allowNonTty = !!(launchPlan.skip && launchPlan.target) || explicitMixedPool;

  if (!configOnly) {
    const sessionCheck = checkSessionLock(isTty || allowNonTty);
    if (!sessionCheck.ok) {
      if (sessionCheck.reason === 'non_tty') {
        console.error(pc.red(
          'relay-ai codex requires an interactive terminal (or use --provider and --model for non-interactive launch).',
        ));
        return 1;
      }
      console.error(pc.yellow(`Another relay-ai codex session may be running (pid ${sessionCheck.lock.pid}).`));
      console.error('Run relay-ai codex --restore to clean up, or wait for it to finish.');
      return 1;
    }
  }

  if (!configOnly) {
    if (!agentStdout) codexCliIntro();
    if (interrupted.recovered && !agentStdout) {
      p.log.warn(
        'Found leftover Codex files from an interrupted session (closed terminal, crash, or force-quit).',
      );
      p.log.info(
        `Removed ${interrupted.removedCount ?? 'those'} file(s) automatically. `
        + 'If anything still looks wrong: relay-ai codex --restore',
      );
    }
  }

  let catalog;
  if (agentStdout) {
    try {
      catalog = await fetchProviderCatalog({ agent: 'codex' });
    } catch (err) {
      console.error(pc.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
  } else {
    const catalogSpinner = p.spinner();
    catalogSpinner.start('Loading your providers...');
    try {
      catalog = await fetchProviderCatalog({ agent: 'codex' });
    } catch (err) {
      catalogSpinner.stop('');
      console.error(pc.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
    catalogSpinner.stop('');
  }

  const compatible = codexCompatibleProviders(providersForPicker(catalog), 'codex');
  if (compatible.length === 0) {
    if (!configOnly) {
      p.log.warn('No Codex-compatible providers in your registry.');
      p.log.info('Add a provider with relay-ai providers add, or sign in with relay-ai providers auth openai-oauth.');
    }
    return 0;
  }

  const additivePool = additivePoolPreferences(prefs, { force: explicitMixedPool });
  const additive = additivePool
    ? createAdditivePoolRuntime(additivePool, providersForPicker(catalog))
    : undefined;
  if (additive && additivePool) await warnDisabledPoolMembers(providersForPicker(catalog), additivePool);
  const additivePoolRuntime = additive?.runtime;
  const additivePoolModel = additive?.catalog;
  if (additivePool && !additive && !agentStdout) {
    p.log.warn('Relay Free Pool is enabled but has no verified member in this catalog. Run: relay-ai pool verify');
  }

  let favorites = prefs.favoriteModels ?? [];
  let mixedMode = launch.codexLaunchMode === 'mixed';
  if (!configOnly && isTty && !launchPlan.skip && launch.codexLaunchMode === undefined) {
    const selectedLaunchMode = await pickCodexLaunchMode();
    if (!selectedLaunchMode) return 0;
    mixedMode = selectedLaunchMode === 'mixed';
  }
  let favoritesActive = favorites.length > 0 && !launchPlan.skip && !mixedMode;
  const favoritesPickable = favorites.length > 0 && !launchPlan.skip;
  if (favoritesActive && !configOnly) {
    p.log.info(
      `Favorites mode active — Codex picker will show ${favorites.length + 1} models (1 starting + ${favorites.length} favorites).`,
    );
    p.log.info('Edit with `relay-ai models`.');
  }
  // True when the Relay Free Pool is the model the session opens on, with the native models (mixed) or the
  // favorites around it. activeProvider/selectedModel are then placeholders and must not be launched or recorded.
  let startOnPool = explicitMixedPool;
  let activeProvider = compatible.find(lp => lp.id === prefs.lastCodexProvider) ?? compatible[0]!;
  let selectedModel = activeProvider.models.find(m => m.id === prefs.lastCodexModel) ?? activeProvider.models[0]!;

  if (startOnPool) {
    // Explicit --pool --with-native: skip interactive picker and open mixed mode on the pool.
  } else if (!configOnly && launchPlan.skip && launchPlan.target) {
    const resolved = findProviderAndModel(compatible, launchPlan.target);
    if (!resolved) {
      p.log.error(
        `Provider/model not found: ${launchPlan.target.providerId} / ${launchPlan.target.modelId}`,
      );
      return 1;
    }
    activeProvider = resolved.provider;
    selectedModel = resolved.model;
    if (!agentStdout) {
      p.log.step(`Using ${selectedModel.customDisplayName || selectedModel.name || selectedModel.id} (${activeProvider.name})`);
    }
  } else if (!configOnly) {
    let currentInitialProvider = prefs.lastCodexProvider && compatible.some(o => o.id === prefs.lastCodexProvider)
      ? prefs.lastCodexProvider
      : compatible[0]!.id;
    while (true) {
      const pickedProvider = await pickCodexProvider(compatible, prefs, favoritesPickable, currentInitialProvider, Boolean(additive));
      if (!pickedProvider) return 0;

      if (pickedProvider === '__pool__') {
        // With native models or favorites around it, the pool opens the session inside that catalog.
        // Alone, it is the standalone pool launch.
        if (!mixedMode && !favoritesActive) {
          return runCodexCommand(codexArgs, trace, { ...launch, pool: true });
        }
        startOnPool = true;
        break;
      }
      
      if (pickedProvider === '__favorites__') {
        const favoriteStart = await pickFavoriteStartModel(
          compatible,
          favorites,
          'codex',
          prefs,
          async () => {
            const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: 'codex' })), 'codex');
            for (const lp of compatible) {
              const loaded = fresh.find(f => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          },
          provider => ({ ...provider, models: routableModelsForProvider(provider, 'codex') }),
        );
        if (favoriteStart === 'back') {
          currentInitialProvider = '__favorites__';
          continue;
        }
        if (!favoriteStart) {
          p.log.warn('No saved Codex favorites are currently available.');
          return 0;
        }
        activeProvider = favoriteStart.provider;
        selectedModel = favoriteStart.model;
        break;
      } else {
        activeProvider = pickedProvider as LocalProvider;
        const pickerProvider = activeProvider;
        const pickedModelResult = await pickCodexModel(activeProvider, prefs, pickerRefresh(pickerProvider, async () =>
          codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: 'codex' })), 'codex')
            .find(lp => lp.id === pickerProvider.id)));
        if (pickedModelResult === 'back') {
          currentInitialProvider = activeProvider.id;
          continue;
        }
        if (!pickedModelResult) return 0;
        selectedModel = pickedModelResult;
        break;
      }
    }
  }

  if (!startOnPool && activeProvider.launchAllModels) {
    favorites = activeProvider.models.map(model => ({ providerId: activeProvider.id, modelId: model.id }));
    favoritesActive = !mixedMode;
  }

  let resolvedFavorites: ResolvedFavorite[] = [];
  let providersById: Map<string, LocalProvider> = new Map();

  if (favoritesActive) {
    const res = await resolveCodexFavorites(
      startOnPool ? undefined : activeProvider,
      startOnPool ? undefined : selectedModel,
      compatible,
      favorites,
      'codex',
      !startOnPool && activeProvider.launchAllModels ? MAX_MODEL_CATALOG : undefined,
    );
    resolvedFavorites = res.resolvedFavorites;
    providersById = res.providersById;
  }

  // Favorites that no longer resolve leave only the pool: launch it on its own.
  if (startOnPool && !mixedMode && resolvedFavorites.length === 0) {
    if (!agentStdout) p.log.warn('None of your Codex favorites are available right now. Starting on the Relay Free Pool alone.');
    return runCodexCommand(codexArgs, trace, { ...launch, pool: true });
  }

  const poolStart = startOnPool ? additivePoolModel : undefined;
  if (startOnPool && !poolStart) {
    console.error(pc.red('No verified free pool member can be advertised yet. Run: relay-ai pool verify'));
    return 1;
  }

  const apiKey: string = startOnPool ? '' : (await resolveLocalProviderApiKey(activeProvider)) ?? '';
  if (!apiKey && !startOnPool) {
    if (!configOnly) {
      p.log.error(`No credential for ${activeProvider.name}. Run relay-ai providers auth ${activeProvider.id} or add an API key.`);
    }
    return 1;
  }

  // The pool has no upstream of its own; this route only names the proxy tier for the launch env.
  const route: CodexRoute = startOnPool
    ? {
      tier: 'proxy', modelId: FREE_POOL_MODEL_ID, providerId: FREE_POOL_PROVIDER_ID,
      npm: '@ai-sdk/openai-compatible', upstreamModelId: FREE_POOL_MODEL_ID, apiKey: '',
    }
    : resolveCodexRoute(activeProvider, selectedModel, apiKey);

  let cloudCodeBackend: CloudCodeBackend | null = null;
  let cloudCodeBackendFav: CloudCodeBackend | null = null;
  let mixedPlan: ReturnType<typeof buildCodexMixedLaunchPlan> | null = null;
  if (mixedMode) {
    try {
      const version = runCodexCommandSync(codexPath, ['--version']).stdout.trim();
      const mixedModels = await resolveCodexMixedModels({
        activeProvider,
        selectedModel: startOnPool ? undefined : selectedModel,
        compatible,
        generalFavorites: favorites,
        allProviderModels: !startOnPool && activeProvider.launchAllModels,
        subagentFavorites: prefs.codexSubagentModels ?? [],
      });
      assertConfiguredCodexSubagentsResolved(prefs.codexSubagentModels ?? [], mixedModels);
      const multiAgentV2Supported = mixedModels.subagents.length === 0 || supportsMultiAgentV2(codexPath);
      if (!multiAgentV2Supported) {
        throw new Error('This Codex CLI does not support multi_agent_v2, which is required for the configured Codex SubAgent');
      }
      const nativeCatalog = await captureNativeCodexCatalog({ target: 'cli', binaryPath: codexPath, codexVersion: version });
      const preparedRoutes = await prepareCodexMixedRelayRoutes(mixedModels, trace);
      cloudCodeBackend = preparedRoutes.cloudCodeBackend;
      mixedPlan = buildCodexMixedLaunchPlan({
        nativeCatalog,
        models: mixedModels,
        relayRoutes: preparedRoutes.routes,
        multiAgentV2Supported,
        startSlug: startOnPool ? FREE_POOL_MODEL_ID : undefined,
      });
    } catch (err) {
      cloudCodeBackend?.handle.close();
      cloudCodeBackend = null;
      console.error(pc.red(`\nMixed Codex mode is unavailable: ${err instanceof Error ? err.message : err}`));
      console.error('Use relay-ai codex --relay-only to continue with Relay models.');
      return 1;
    }
  }

  let proxyHandle: CodexProxyHandle | null = null;
  try {
    let proxyPort: number | undefined;
    if (mixedPlan) {
      proxyHandle = await startCodexProxy(mixedPlan.relayRoutes, {
        requireAuth: false,
        debug: trace,
        pool: additivePoolRuntime,
        mixedNative: {
          nativeModelIds: mixedPlan.nativeModelIds,
          subagentRouteModelId: mixedPlan.subagentRouteModelId,
          capability: mixedPlan.capability,
          nativePayloadRelayModel: mixedPlan.nativePayloadRelayModel,
        },
      });
      proxyPort = proxyHandle.port;
    } else if (favoritesActive && resolvedFavorites.length > 0) {
      const needsBackend = (r: typeof resolvedFavorites[0]) => {
        const m = r.model as LocalProviderModel;
        const prov = providersById.get(r.providerId);
        return needsCloudCodeBackend(m, prov?.authType);
      };
      const backendResolved = resolvedFavorites.filter(needsBackend);
      const regularResolved = resolvedFavorites.filter(r => !needsBackend(r));

      let backendCodexRoutes: import('./codex-proxy.js').CodexProxyRoute[] = [];

      if (backendResolved.length > 0) {
        const partitioned = await partitionAndStartCloudCodeBackend(
          backendResolved.map(r => {
            const provider = providersById.get(r.providerId);
            return {
              providerId: r.providerId,
              model: r.model as LocalProviderModel,
              apiKey: r.apiKey,
              oauthAccountId: provider?.oauthAccountId,
              providerData: (provider?.providerData ?? {}) as Record<string, unknown>,
            };
          }),
          (cr, backend, original) => ({
            // Same slug the favorites catalog lists; cr.aliasId is only the backend's name for it.
            modelId: codexCliFavoritesSlug(original.providerId, original.model.id),
            npm: '@ai-sdk/anthropic',
            apiKey: backend.token,
            baseURL: `http://127.0.0.1:${backend.port}`,
            upstreamModelId: cr.aliasId,
            providerId: cr.providerId ?? original.providerId,
            authType: 'oauth' as const,
            oauthAccountId: original.oauthAccountId,
            providerData: original.providerData,
            contextWindow: cr.contextWindow,
          }),
          trace,
        );
        cloudCodeBackendFav = partitioned.backend;
        backendCodexRoutes = partitioned.backendItems;
      }

      const regularRoutes = buildCodexProxyRoutesFromResolved(regularResolved, providersById);
      const allRoutes = [...backendCodexRoutes, ...regularRoutes];

      proxyHandle = await startCodexProxy(allRoutes, { requireAuth: true, debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else if (route.tier === 'cloud-code') {
      const providerData = (activeProvider.providerData ?? {}) as Record<string, unknown>;
      const { proxyRoute: cloudRoute, backend } = await buildSingleModelCloudCodeRoute(
        selectedModel,
        apiKey,
        route.providerId,
        providerData,
        trace,
      );
      cloudCodeBackend = backend;
      proxyHandle = await startCodexProxy([{
        modelId: cloudRoute.aliasId,
        npm: '@ai-sdk/anthropic',
        apiKey: cloudCodeBackend.token,
        baseURL: `http://127.0.0.1:${cloudCodeBackend.port}`,
        upstreamModelId: cloudRoute.aliasId,
        providerId: route.providerId,
        authType: route.authType,
        oauthAccountId: route.oauthAccountId,
        providerData,
        contextWindow: route.contextWindow,
        supportedParameters: route.supportedParameters,
        reasoning: route.reasoning,
        interleavedReasoningField: route.interleavedReasoningField,
        reasoningEffortLevels: route.reasoningEffortLevels,
        reasoningEffortConflict: route.reasoningEffortConflict,
      }], { debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else if (route.authType === 'oauth' && selectedModel.modelFormat === 'anthropic') {
      const providerData = (activeProvider.providerData ?? {}) as Record<string, unknown>;
      const { proxyRoute: oauthRoute, backend } = await buildSingleModelCloudCodeRoute(
        selectedModel,
        apiKey,
        route.providerId,
        providerData,
        trace,
      );
      cloudCodeBackend = backend;
      proxyHandle = await startCodexProxy([{
        modelId: oauthRoute.aliasId,
        npm: '@ai-sdk/anthropic',
        apiKey: cloudCodeBackend.token,
        baseURL: `http://127.0.0.1:${cloudCodeBackend.port}`,
        upstreamModelId: oauthRoute.aliasId,
        providerId: route.providerId,
        authType: route.authType,
        oauthAccountId: route.oauthAccountId,
        providerData,
        contextWindow: route.contextWindow,
        supportedParameters: route.supportedParameters,
        reasoning: route.reasoning,
        interleavedReasoningField: route.interleavedReasoningField,
        reasoningEffortLevels: route.reasoningEffortLevels,
        reasoningEffortConflict: route.reasoningEffortConflict,
      }], { debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else if (route.tier === 'proxy') {
      proxyHandle = await startCodexProxy([{
        modelId: route.modelId,
        npm: route.npm,
        apiKey: route.apiKey,
        baseURL: route.baseURL,
        upstreamModelId: route.upstreamModelId,
        providerId: route.providerId,
        authType: route.authType,
        oauthAccountId: route.oauthAccountId,
        providerData: route.providerData,
        contextWindow: route.contextWindow,
        supportedParameters: route.supportedParameters,
        reasoning: route.reasoning,
        interleavedReasoningField: route.interleavedReasoningField,
        reasoningEffortLevels: route.reasoningEffortLevels,
        reasoningEffortConflict: route.reasoningEffortConflict,
        headers: route.headers,
        refreshToken: route.refreshToken,
      }], { debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    }

    const startingFavorite = resolvedFavorites.find(
      r => r.providerId === activeProvider.id && r.model.id === selectedModel.id,
    ) ?? resolvedFavorites[0];
    // Only advertise the pool when this launch actually runs a proxy for it.
    // A direct OpenAI route has no Relay process to dispatch to, so adding the
    // row would point Codex at a model nobody serves.
    const servedPoolModel = additivePoolModel && proxyPort ? additivePoolModel : undefined;
    const poolCatalogModels = servedPoolModel ? [servedPoolModel] : [];
    const { profilePath, catalogPath } = mixedPlan && proxyPort
      ? await writeMixedLaunchArtifacts(mixedPlan, proxyPort, poolCatalogModels)
      : favoritesActive && resolvedFavorites.length > 0 && proxyPort && startingFavorite
      ? await writeFavoritesLaunchArtifacts(resolvedFavorites, startingFavorite, proxyPort, poolCatalogModels, poolStart)
      : await writeLaunchArtifacts(
        route, selectedModel, activeProvider.name, proxyPort,
        servedPoolModel ? false : undefined, poolCatalogModels,
      );

    writeSessionLock({
      pid: process.pid,
      startedAt: localIsoTimestamp(),
      profilePath,
      catalogPaths: [catalogPath],
      proxyPort,
    });

    if (configOnly) {
      const home = process.env['HOME'] ?? '';
      const shortenPath = (p: string) => home ? p.replace(home, '~') : p;

      console.log('');
      console.log(pc.bold(pc.cyan('  CONFIG PREVIEW — relay-ai codex')));
      console.log('');

      if (mixedPlan) {
        console.log(`  ${pc.bold('Mode:')}     Native + Relay mixed catalog`);
        console.log(`  ${pc.bold('Native:')}   ${mixedPlan.nativeModelIds.size} native Codex models`);
        console.log(`  ${pc.bold('Relay:')}    ${mixedPlan.relayRoutes.length} Relay routes (${mixedPlan.subagentModelCount} Codex SubAgent model)`);
      } else if (favoritesActive && resolvedFavorites.length > 0) {
        console.log(`  ${pc.bold('Mode:')}     Favorites Catalog (${resolvedFavorites.length} model${resolvedFavorites.length !== 1 ? 's' : ''})`);
        console.log('');
        console.log(`  ${pc.bold('Models:')}`);
        for (const r of resolvedFavorites) {
          console.log(`    ${pc.cyan(r.model.id)}  ${pc.dim(`(${r.providerName})`)}`);
        }
      } else {
        console.log(`  ${pc.bold('Mode:')}     Single model`);
        console.log(`  ${pc.bold('Provider:')} ${activeProvider.name}`);
        console.log(`  ${pc.bold('Model:')}    ${selectedModel.id}`);
      }
      if (servedPoolModel) {
        console.log(`  ${pc.bold('Pool:')}     ${servedPoolModel.display_name} (${servedPoolModel.slug}, ${servedPoolModel.context_window} ctx)`);
      }

      console.log('');
      console.log(`  ${pc.bold('Files written:')}`);
      console.log(`    ${pc.dim(shortenPath(profilePath))}`);
      console.log(`    ${pc.dim(shortenPath(catalogPath))}`);
      console.log('');
      console.log(pc.dim('  No Codex process was started.'));
      console.log(pc.dim('  Run ') + pc.cyan('relay-ai codex') + pc.dim(' to launch.'));
      console.log('');

      restoreCodexOverlay();
      return 0;
    }

    if (!startOnPool) recordLaunchSelection('codex', activeProvider.id, selectedModel.id, prefs);

    const modelLabel = poolStart ? poolStart.display_name : formatCodexModelLabel(selectedModel);
    const launchProviderName = poolStart ? 'Relay Free Pool' : activeProvider.name;

    if (!agentStdout) {
      if ((route.tier === 'proxy' || route.tier === 'cloud-code') && proxyPort) {
        logCodexProxy(proxyPort);
      }
    }

    const favoritesLaunch = favoritesActive && resolvedFavorites.length > 0;
    const launchModelId = poolStart
      ? FREE_POOL_MODEL_ID
      : favoritesLaunch
      ? codexCliFavoritesSlug(activeProvider.id, selectedModel.id)
      : mixedPlan?.selectedSlug ?? selectedModel.id;
    if (!agentStdout) {
      logCodexActiveModel(modelLabel, launchModelId);
      printCodexCliCleanupPanel('relay-ai codex --restore');
      codexCliOutro(launchProviderName, modelLabel, launchModelId);
      printUiUrlLast();
    }
    const dummyRoute: CodexRoute = {
      tier: 'proxy',
      modelId: launchModelId,
      providerId: 'relay-ai-proxy',
      npm: selectedModel.npm ?? '@ai-sdk/openai-compatible',
      upstreamModelId: selectedModel.upstreamModelId || selectedModel.id,
      apiKey: '',
    };
    const childEnv = buildCodexChildEnv(
      (favoritesLaunch || route.tier === 'cloud-code') ? dummyRoute : route,
      proxyPort,
      { mixedNative: !!mixedPlan },
    );
    const hadProxy = (!!mixedPlan || route.tier === 'proxy' || route.tier === 'cloud-code' || favoritesLaunch) && !!proxyPort;
    const exitCode = await launchCodex(launchModelId, childEnv, passthroughArgs);
    if (trace) printTraceLog(debugLogPath);
    printCodexCleanupReminder(hadProxy);
    return exitCode;
  } finally {
    proxyHandle?.close();
    if (cloudCodeBackend) {
      cloudCodeBackend.handle.close();
    }
    if (cloudCodeBackendFav) {
      cloudCodeBackendFav.handle.close();
    }
    restoreCodexOverlay();
  }
}
