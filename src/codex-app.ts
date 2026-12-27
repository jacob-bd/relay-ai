// codex-app.ts — relay-ai codex-app / chatgpt: launch the ChatGPT desktop app (Codex mode) with registry providers
import pc from 'picocolors';
import * as p from '@clack/prompts';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fetchProviderCatalog, launchModelsForProvider, providersForPicker, resolveLocalProviderApiKey } from './provider-catalog.js';
import { loadPreferences, savePreferences } from './config.js';
import { resolveApiKey, readFromCredentialStore } from './env.js';
import { resolveOrCollectApiKey } from './key-setup.js';
import { startCodexProxy } from './codex-proxy.js';
import { warnDisabledPoolMembers } from './pool/disabled.js';
import { additivePoolPreferences, createAdditivePoolRuntime } from './pool/additive.js';
import { FREE_POOL_MODEL_ID, FREE_POOL_PROVIDER_ID } from './pool/codex-runtime.js';
import type { CodexProxyHandle, CodexProxyRoute } from './codex-proxy.js';
import {getCodexProxyDebugLogPath, printTraceLog, localIsoTimestamp } from './trace-log.js';
import { buildAppCatalogFile, formatCodexModelLabel, serializeCatalog } from './codex/catalog.js';
import { captureNativeCodexCatalog } from './codex/native-catalog.js';
import { runCodexCommandSync } from './codex/process.js';
import { buildCodexMixedLaunchPlan, prepareCodexMixedRelayRoutes } from './codex/mixed-launch.js';
import { supportsMultiAgentV2 } from './codex/multi-agent.js';
import { mixedProxyBaseUrl } from './codex/routing.js';
import { pickCodexProvider, pickCodexModel, pickCodexLaunchMode } from './codex/prompts.js';
import {
  codexCompatibleProviders,
  resolveCodexRoute,
  routableModelsForProvider,
  type CodexRoute,
} from './codex/routing.js';
import { buildCodexAppProviderCatalogRoutes } from './codex/app-provider-routes.js';
import { applyAppConfigPatch, previewAppConfigToml } from './codex/app-config.js';
import { verifyCodexAppReadiness } from './codex/app-readiness.js';
import {
  CODEX_APP_THREAD_UNLOAD_DELAY_SECS, PREVIEW_PROXY_PORT, type CodexAppConfigSpec,
} from './codex/app-profile.js';
import { INVALID_THREAD_UNLOAD_DELAY, isThreadUnloadDelaySecs } from './codex/thread-unload.js';
import type { LocalProvider, LocalProviderModel } from './types.js';
import {
  backupConfigToml,
  checkAppSessionLock,
  getAppCatalogPath,
  getAppRestoreStatePath,
  getCodexConfigPath,
  fileSha256,
  recoverInterruptedCodexAppSession,
  restoreCodexAppOverlay,
  saveAppRestoreStateBeforePatch,
  waitForShutdown,
  writeAppSessionLock,
} from './codex/app-session.js';
import { writeOverlayFile } from './codex/session.js';
import {
  codexAppInstallHint,
  codexAppSupported,
  findEmbeddedCodexBinary,
  forceQuitCodexApp,
  isCodexAppRunning,
  launchOrRestartCodexApp,
  openCodexApp,
  quitCodexAppGracefully,
  waitForCodexAppQuit,
} from './codex/app-launch.js';
import { openCodexAppWithUsageUnlock, usageUnlockSupported, type UsageUnlockSession, type UsageUnlockState } from './codex/usage-unlock.js';
import {
  codexAppIntro,
  codexAppOutro,
  logCodexActiveModel,
  logCodexProxy,
  printCodexAppSessionPanel,
} from './codex/ui.js';
import type { ResolvedFavorite } from './favorites-resolver.js';
import { buildFavoritesAppCatalog, codexCliFavoritesSlug } from './codex/favorites-catalog.js';
import {
  buildVertexRuntimeConfig,
  hasApplicationDefaultCredentials,
  type VertexModelEntry,
} from './server/vertex-config.js';
import { MAX_MODEL_CATALOG, VERTEX_ANTHROPIC_NPM } from './constants.js';
import { isVertexAnthropicRegistered, VERTEX_ANTHROPIC_PROVIDER_ID } from './registry/vertex-anthropic.js';
import { resolveContextWindow } from './context-window.js';
import {
  buildCodexProxyRoutesFromResolved,
  assertConfiguredCodexSubagentsResolved,
  pickFavoriteStartModel,
  resolveBootSelection,
  resolveCodexFavorites,
  resolveCodexMixedModels,
} from './codex/favorites-launch.js';
import { shutdownCodexAppSession } from './codex/app-shutdown.js';
import { getFavoritesAppCatalogPath } from './codex/profile.js';
import { getRelayAiCodexDir } from './codex/session.js';
import { prepareCodexRouteAuditLog } from './codex/route-audit.js';
import {
  buildCloudCodeProxyRoute,
  buildOAuthAnthropicProxyRoute,
  startCloudCodeCatalogBackend,
  type CloudCodeBackend,
} from './cloud-code-backend.js';
import type { ProxyRoute } from './proxy.js';
import { pickerRefresh } from './picker-refresh.js';
import { printUiUrlLast } from './ui-background.js';

function codexProxyRouteToCodexRoute(route: CodexProxyRoute, fallbackProviderId: string): CodexRoute {
  return {
    tier: 'proxy',
    modelId: route.modelId,
    providerId: route.providerId ?? fallbackProviderId,
    npm: route.npm,
    apiKey: route.apiKey,
    baseURL: route.baseURL,
    upstreamModelId: route.upstreamModelId,
    authType: route.authType,
    oauthAccountId: route.oauthAccountId,
    contextWindow: route.contextWindow,
    supportedParameters: route.supportedParameters,
    reasoning: route.reasoning,
    interleavedReasoningField: route.interleavedReasoningField,
    reasoningEffortLevels: route.reasoningEffortLevels,
    reasoningEffortConflict: route.reasoningEffortConflict,
    headers: route.headers,
    refreshToken: route.refreshToken,
  };
}

export function codexAppUsesExplicitSelection(
  configOnly: boolean,
  launchProvider?: string,
  launchModel?: string,
): boolean {
  // configOnly is intentionally accepted so the preview behavior stays an
  // explicit, regression-tested part of this decision.
  void configOnly;
  return Boolean(launchProvider && launchModel);
}

type AppShutdownSignal = 'sigint' | 'sigterm' | 'sighup';

export async function waitForShutdownWithConfirm(assumeYes = false): Promise<AppShutdownSignal> {
  while (true) {
    const signal = await waitForShutdown();
    if (signal !== 'sigint') return signal; // SIGTERM/SIGHUP: close immediately, no one to ask
    if (assumeYes) return signal; // unattended launch: no one to ask either
    console.log('');
    const choice = await p.select({
      message: 'Close ChatGPT Desktop and restore your Codex config?',
      options: [
        { value: 'yes', label: 'Yes, close ChatGPT Desktop and restore config' },
        { value: 'no', label: 'No, keep session running' },
      ],
    });
    if (p.isCancel(choice) || choice === 'yes') return signal; // Ctrl+C or Yes = close
    // choice === 'no' → loop back and keep waiting
  }
}

export function unattendedShutdownClosesApp(assumeYes: boolean, signal: AppShutdownSignal): boolean {
  return assumeYes && signal !== 'sigint';
}

async function closeRunningCodexApp(): Promise<boolean> {
  if (!isCodexAppRunning()) return true;

  p.log.step('Stopping ChatGPT Desktop...');
  quitCodexAppGracefully();
  return waitForCodexAppQuit();
}

export async function maybeCloseRunningCodexApp(assumeYes = false): Promise<boolean> {
  if (!isCodexAppRunning()) return true;

  if (assumeYes) {
    return closeRunningCodexApp();
  }

  const shouldClose = await p.confirm({ message: 'ChatGPT Desktop is still running. Close it?' });
  if (!shouldClose || p.isCancel(shouldClose)) return false;
  return closeRunningCodexApp();
}

const USAGE_CHECK_DELAY_MS = 120_000;

/** Whether the ChatGPT app is signed in with a ChatGPT account, the only case where it reports plan usage. */
function signedInWithChatGpt(): boolean {
  try {
    return JSON.parse(readFileSync(join(dirname(getCodexConfigPath()), 'auth.json'), 'utf8')).auth_mode === 'chatgpt';
  } catch {
    return false;
  }
}

/**
 * Native + Relay desktop launches keep Send available for Relay models when the
 * ChatGPT plan runs out. If that way of starting fails, ChatGPT is opened normally instead.
 */
export async function launchCodexAppKeepingSend(assumeYes = false): Promise<void> {
  const unavailable = 'If your ChatGPT plan runs out of usage, the app may block Send for Relay models too.';
  let session: UsageUnlockSession | undefined;
  let openedNormally = false;
  let shown: UsageUnlockState | undefined;
  const onState = (state: UsageUnlockState): void => {
    const before = shown;
    shown = state;
    if (state === before) return;
    if (state === 'exhausted') console.log(pc.yellow('\nChatGPT plan is out of usage: keeping Send available for Relay models. ChatGPT\'s own models stop until it resets.'));
    else if (before === 'exhausted') console.log(pc.green('\nChatGPT plan has usage available again.'));
  };

  await launchOrRestartCodexApp(undefined, assumeYes, appPath => {
    try {
      session = openCodexAppWithUsageUnlock(appPath, {
        onState,
        onProblem: message => console.log(pc.yellow(`\nRelay may not be able to keep Send available: ${message}`)),
      });
    } catch {
      openedNormally = true;
      openCodexApp();
    }
  });
  if (session && !(await session.ready)) {
    openedNormally = true;
    if (!isCodexAppRunning()) openCodexApp();
  }
  if (!session || openedNormally) {
    p.log.warn(openedNormally ? `Opened ChatGPT normally. ${unavailable}` : `Relay did not start this ChatGPT window. ${unavailable}`);
    return;
  }

  p.log.info('Relay models stay usable if your ChatGPT plan runs out of usage. Keep this terminal open: closing it closes ChatGPT.');
  const { app } = session;
  setTimeout(() => {
    if (shown || app.exitCode !== null || app.signalCode !== null || !signedInWithChatGpt()) return;
    console.log(pc.yellow(`\nRelay hasn't been able to read ChatGPT's usage; a ChatGPT update may have changed it. ${unavailable}`));
  }, USAGE_CHECK_DELAY_MS).unref();
}

export function codexAppHelpText(): string {
  return `${pc.bold('relay-ai codex-app')} — launch the ChatGPT desktop app (Codex mode) with your registry providers
${pc.dim('(OpenAI merged the Codex app into ChatGPT desktop on 2026-07-09; "chatgpt" is an alias for this command)')}

${pc.bold('Usage:')}
  relay-ai codex-app [options]
  relay-ai chatgpt [options]
  relay-ai codex-app --vertex
  relay-ai codex-app --restore
  relay-ai codex-app --config
  relay-ai codex-app --help
  relay-ai codex-app --version

${pc.bold('Options:')}
  --vertex     Use Claude on Google Vertex AI (with the Vertex provider added, works with
               --with-native, favorites and --yes: relay-ai providers add vertex-anthropic)
  --with-native Load native Codex models beside Relay models for this launch. On macOS, Windows
               and Linux, keep Send available for Relay models if your ChatGPT plan runs out (see docs/CODEX.md)
  --relay-only Keep the current Relay-only launch behavior
  --thread-unload-delay-secs <seconds>
               Override the idle delay for this launch. Use a positive whole number.
  --set-thread-unload-delay-secs <seconds|default>
               Save the delay or clear it with default, then exit without launching.
               Without an override Relay keeps at least 48 hours. Shorter delays make
               switching devices easier but desktop may show "thread not found" on idle threads.
  --pool       Launch the shared free-model pool (requires relay-ai pool verify)
  --yes, -y     Approve a fully specified launch and skip restart prompts
  --restore    Restore Codex config after an interrupted app session
  --config     Preview the generated Codex app configuration without launching
  --trace      Write proxy debug logs to ~/.relay-ai/logs/ and show errors on exit
  --help       Show this command help
  --version    Show version

${pc.bold('Description:')}
  Picks a provider and model from ~/.relay-ai/providers.json, patches ~/.codex/config.toml
  (with backup + restore on Ctrl+C), starts a local Responses proxy, and opens the
  ChatGPT desktop app in Codex mode. Keep this terminal open while using Codex.

${pc.bold('Platforms:')}
  macOS, Windows, and Linux (ChatGPT desktop app preview).

${pc.bold('Cleanup:')}
  Ctrl+C closes ChatGPT Desktop, restores your previous Codex config, and stops the proxy.
  After crash: relay-ai codex-app --restore

${pc.bold('Preview (no writes):')}
  relay-ai codex-app --config

  See docs/CODEX.md for CLI vs app, files touched, and restore.

${pc.bold('Examples:')}
  relay-ai codex-app
  relay-ai codex-app --vertex
  relay-ai codex-app --provider antigravity --model gemini-3.1-pro-high --with-native --yes
  relay-ai codex-app --config
  relay-ai codex-app --restore
  
${pc.bold('Favorites:')}
  When you have saved favorites via ${pc.cyan('relay-ai models')}, the Codex App
  picker will show your starting model + favorites for mid-session switching.
  Zen/Go favorites are included when an OpenCode API key is available.`;
}

function providerForCodexPicker(provider: LocalProvider): LocalProvider {
  return { ...provider, models: routableModelsForProvider(provider, 'codex-app') };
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

async function runCodexAppVertexLaunch(configOnly: boolean, trace: boolean, threadUnloadDelaySecs?: number): Promise<number> {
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
      message: 'Select a starting Vertex AI model:',
      options: config.models.map(m => ({ value: m, label: m.display_name, hint: m.id })),
    });
    if (p.isCancel(choice)) { p.cancel('Cancelled.'); return 0; }
    selectedEntry = choice as VertexModelEntry;
  }

  process.env['ANTHROPIC_VERTEX_PROJECT_ID'] = config.project;
  process.env['GOOGLE_CLOUD_LOCATION'] = config.location;

  const vertexConfig = { project: config.project, location: config.location };
  const vertexModels = config.models.map(vertexEntryToLocalModel);
  const catalogPath = getAppCatalogPath('vertex');

  const route = {
    tier: 'proxy' as const,
    modelId: selectedEntry.id,
    upstreamModelId: selectedEntry.upstream_id ?? selectedEntry.id,
    npm: VERTEX_ANTHROPIC_NPM,
    apiKey: '',
    providerId: 'vertex',
    contextWindow: resolveContextWindow(selectedEntry.id),
  };

  if (configOnly) {
    const home = process.env['HOME'] ?? '';
    const shortenPath = (fp: string) => home ? fp.replace(home, '~') : fp;
    console.log('');
    console.log(pc.bold(pc.cyan('  CONFIG PREVIEW — relay-ai codex-app --vertex')));
    console.log('');
    console.log(`  ${pc.bold('Mode:')}     Vertex AI`);
    console.log(`  ${pc.bold('Project:')} ${config.project}`);
    console.log(`  ${pc.bold('Location:')} ${config.location}`);
    console.log(`  ${pc.bold('Model:')}    ${selectedEntry.display_name}`);
    console.log(`  ${pc.bold('Catalog:')} ${vertexModels.length} model${vertexModels.length !== 1 ? 's' : ''} available`);
    console.log(previewAppConfigToml({ route, proxyPort: PREVIEW_PROXY_PORT, catalogPath, threadUnloadDelaySecs }));
    console.log('');
    console.log(`  ${pc.bold('Catalog file:')}`);
    console.log(`    ${pc.dim(shortenPath(catalogPath))}`);
    console.log('');
    console.log(pc.dim('  No app was launched.'));
    console.log(pc.dim('  Run ') + pc.cyan('relay-ai codex-app --vertex') + pc.dim(' to launch.'));
    console.log('');
    return 0;
  }

  let proxyHandle: CodexProxyHandle | null = null;
  let sessionActive = false;
  let shutdownFailed = false;
  let resourcesClosed = false;
  const closeResources = (): void => {
    if (resourcesClosed) return;
    resourcesClosed = true;
    proxyHandle?.close();
  };
  const restoreOverlay = () => {
    const result = restoreCodexAppOverlay();
    if (!result.liveSession) sessionActive = false;
    return result;
  };
  const restoreOverlaySafely = (): void => {
    try {
      restoreOverlay();
    } catch (err) {
      p.log.error(String(err instanceof Error ? err.message : err));
    }
  };
  try {
    proxyHandle = await startCodexProxy(
      vertexModels.map(m => ({
        modelId: m.id,
        upstreamModelId: m.upstreamModelId,
        npm: VERTEX_ANTHROPIC_NPM,
        apiKey: '',
        providerId: 'vertex',
        vertex: vertexConfig,
        contextWindow: m.contextWindow,
      })),
      { requireAuth: false, debug: trace },
    );
    const proxyPort = proxyHandle.port;

    const catalogFile = buildAppCatalogFile(vertexModels, 'Vertex AI', selectedEntry.id);
    writeOverlayFile(catalogPath, serializeCatalog(catalogFile));

    const spec: CodexAppConfigSpec = {
      route,
      proxyPort,
      catalogPath,
      threadUnloadDelaySecs,
    };

    saveAppRestoreStateBeforePatch();
    sessionActive = true;
    const backupPath = backupConfigToml();
    applyAppConfigPatch(spec);
    await verifyCodexAppReadiness(spec);

    writeAppSessionLock({
      pid: process.pid,
      startedAt: localIsoTimestamp(),
      configPath: getCodexConfigPath(),
      catalogPaths: [catalogPath],
      restoreStatePath: getAppRestoreStatePath(),
      backupPath,
      proxyPort,
      patchedConfigSha256: fileSha256(getCodexConfigPath()),
      ...(backupPath ? { originalConfigSha256: fileSha256(backupPath) } : {}),
    });

    p.log.info(`Vertex AI · ${selectedEntry.display_name} — project: ${config.project} / location: ${config.location}`);
    logCodexProxy(proxyPort);
    logCodexActiveModel(selectedEntry.display_name, selectedEntry.id);

    try {
      await launchOrRestartCodexApp();
    } catch (err) {
      p.log.warn(String(err instanceof Error ? err.message : err));
      p.log.info(codexAppInstallHint());
      throw err;
    }

    printCodexAppSessionPanel({
      modelLabel: selectedEntry.display_name,
      modelId: selectedEntry.id,
      providerName: 'Vertex AI',
      restoreCommand: 'relay-ai codex-app --restore',
    });

    codexAppOutro(selectedEntry.display_name);
    printUiUrlLast();
    await waitForShutdownWithConfirm();
    console.log('');

    try {
      const result = await shutdownCodexAppSession({
        isAppRunning: isCodexAppRunning,
        quitApp: quitCodexAppGracefully,
        waitForAppExit: () => waitForCodexAppQuit(),
        ...(process.platform === 'win32' ? { forceQuitApp: forceQuitCodexApp } : {}),
        restoreOverlay,
        closeResources,
      });
      p.log.success(result.message);
      return 0;
    } catch (err) {
      shutdownFailed = true;
      p.log.error(String(err instanceof Error ? err.message : err));
      return 1;
    }
  } finally {
    if (sessionActive && !isCodexAppRunning()) restoreOverlaySafely();
    closeResources();
    if (sessionActive && !shutdownFailed) {
      p.log.error('ChatGPT Desktop is still running; config restoration was skipped. Close Desktop, then run relay-ai codex-app --restore.');
    }
  }
}

function warnShortThreadDelay(seconds: number | undefined): void {
  if (seconds !== undefined && seconds < CODEX_APP_THREAD_UNLOAD_DELAY_SECS) {
    console.warn(pc.yellow('Shorter delays make switching devices easier, but desktop may show "thread not found" on idle threads.'));
  }
}

export async function runCodexAppCommand(args: string[], opts: {
  vertex?: boolean;
  launchProvider?: string;
  launchModel?: string;
  codexLaunchMode?: 'mixed' | 'relay-only';
  assumeYes?: boolean;
  pool?: boolean;
  threadUnloadDelaySecs?: number;
  setThreadUnloadDelaySecs?: number | 'default';
} = {}): Promise<number> {
  if (args.includes('--help') || args.includes('-h')) {
    console.log(codexAppHelpText());
    return 0;
  }

  if (opts.setThreadUnloadDelaySecs !== undefined) {
    const delay = opts.setThreadUnloadDelaySecs === 'default' ? undefined : opts.setThreadUnloadDelaySecs;
    savePreferences({ codexAppThreadUnloadDelaySecs: delay });
    console.log(delay === undefined
      ? 'Cleared the saved Codex App delay. Future launches will keep at least 48 hours.'
      : `Saved a ${delay}-second idle delay for future Codex App launches.`);
    warnShortThreadDelay(delay);
    return 0;
  }

  if (args.includes('--restore')) {
    const result = restoreCodexAppOverlay();
    console.log(result.message);
    return result.liveSession ? 1 : 0;
  }

  const configOnly = args.includes('--config');
  // With the Vertex provider added, --vertex just preselects it so native
  // models, favorites and --yes work; otherwise keep the dedicated Vertex launch.
  const vertexProviderAdded = Boolean(opts.vertex) && isVertexAnthropicRegistered();
  const legacyVertex = Boolean(opts.vertex) && !vertexProviderAdded;
  const launchProvider = vertexProviderAdded ? opts.launchProvider ?? VERTEX_ANTHROPIC_PROVIDER_ID : opts.launchProvider;
  if (legacyVertex && opts.codexLaunchMode === 'mixed') {
    console.error(pc.red('--vertex --with-native needs the Vertex provider. Add it once with: relay-ai providers add vertex-anthropic'));
    return 1;
  }
  if (opts.assumeYes && !configOnly) {
    if (legacyVertex || !launchProvider || !opts.launchModel || !opts.codexLaunchMode) {
      console.error(pc.red('--yes requires --provider, --model, and either --with-native or --relay-only.'));
      return 1;
    }
  }

  try {
    codexAppSupported();
  } catch (err) {
    console.error(pc.red(String(err instanceof Error ? err.message : err)));
    return 1;
  }

  const prefs = loadPreferences();
  const threadUnloadDelaySecs = opts.threadUnloadDelaySecs ?? prefs.codexAppThreadUnloadDelaySecs;
  if (threadUnloadDelaySecs !== undefined && !isThreadUnloadDelaySecs(threadUnloadDelaySecs)) {
    console.error(pc.red(`${INVALID_THREAD_UNLOAD_DELAY} Reset with relay-ai codex-app --set-thread-unload-delay-secs default.`));
    return 1;
  }
  warnShortThreadDelay(threadUnloadDelaySecs);
  const interrupted = recoverInterruptedCodexAppSession();
  const trace = args.includes('--trace');
  const debugLogPath = getCodexProxyDebugLogPath();
  if (trace && !configOnly) {
    p.log.info(`Debug log: ${debugLogPath}`);
  }

  const isTty = Boolean(process.stdin.isTTY);
  if (!configOnly) {
    const sessionCheck = checkAppSessionLock(isTty || Boolean(opts.assumeYes));
    if (!sessionCheck.ok) {
      if (sessionCheck.reason === 'non_tty') {
        console.error(pc.red('relay-ai codex-app requires an interactive terminal.'));
        return 1;
      }
      console.error(pc.yellow(`Another relay-ai codex-app session may be running (pid ${sessionCheck.lock.pid}).`));
      console.error('Stop it with Ctrl+C in that terminal, or run relay-ai codex-app --restore after it exits.');
      return 1;
    }
  }

  if (!configOnly) {
    codexAppIntro();
    if (interrupted.recovered) {
      p.log.warn('Recovered from an interrupted codex-app session (restored Codex config).');
    }
  }

  if (legacyVertex) {
    return runCodexAppVertexLaunch(configOnly, trace, threadUnloadDelaySecs);
  }

  const catalogSpinner = p.spinner();
  catalogSpinner.start('Loading your providers...');
  let catalog;
  try {
    catalog = await fetchProviderCatalog({ agent: 'codex-app' });
  } catch (err) {
    catalogSpinner.stop('');
    console.error(pc.red(String(err instanceof Error ? err.message : err)));
    return 1;
  }
  catalogSpinner.stop('');

  const compatible = codexCompatibleProviders(providersForPicker(catalog), 'codex-app');
  if (compatible.length === 0) {
    if (!configOnly) {
      p.log.warn('No Codex-compatible providers in your registry.');
      p.log.info('Add a provider with relay-ai providers add.');
    }
    return 0;
  }

  const explicitPool = opts.pool === true
    || (launchProvider === 'relay-free-pool' && opts.launchModel === 'relay-free-pool');
  const additivePool = additivePoolPreferences(prefs, { force: explicitPool });
  const appAdditive = additivePool
    ? createAdditivePoolRuntime(additivePool, providersForPicker(catalog), { appCatalog: true })
    : undefined;
  if (appAdditive && additivePool) await warnDisabledPoolMembers(providersForPicker(catalog), additivePool);
  const additivePoolRuntime = appAdditive?.runtime;
  const additivePoolModel = appAdditive?.catalog;
  if (additivePool && !appAdditive && !configOnly) {
    p.log.warn('Relay Free Pool is enabled but has no verified member. Run: relay-ai pool verify');
  }

  let favorites = prefs.favoriteModels ?? [];
  let mixedMode = opts.codexLaunchMode === 'mixed';
  if (!configOnly && isTty && !explicitPool && !(launchProvider && opts.launchModel) && opts.codexLaunchMode === undefined) {
    const selectedLaunchMode = await pickCodexLaunchMode('ChatGPT');
    if (!selectedLaunchMode) return 0;
    mixedMode = selectedLaunchMode === 'mixed';
  }
  let favoritesActive = favorites.length > 0 && !mixedMode;
  const favoritesPickable = favorites.length > 0;

  // True when the Relay Free Pool is what the session opens on, with the native models (mixed), the favorites,
  // or nothing else around it. activeProvider/selectedModel are then placeholders and must not be launched or recorded.
  let startOnPool = false;
  let activeProvider = providerForCodexPicker(
    compatible.find(lp => lp.id === prefs.lastCodexProvider) ?? compatible[0]!,
  );
  let selectedModel = activeProvider.models.find(m => m.id === prefs.lastCodexModel)
    ?? activeProvider.models[0]!;

  // --config must preview the exact unattended launch selection. Ignoring
  // explicit flags here made a safe preview silently show the previously saved
  // model instead of the requested provider/model pair.
  if (explicitPool) {
    // --pool (or UI provider = model = relay-free-pool): start the session on the free pool.
    startOnPool = true;
  } else if (codexAppUsesExplicitSelection(configOnly, launchProvider, opts.launchModel)) {
    const bootSelection = resolveBootSelection(
      compatible,
      launchProvider!,
      opts.launchModel!,
      providerForCodexPicker,
    );
    if ('error' in bootSelection) {
      p.log.error(bootSelection.error);
      return 1;
    }
    activeProvider = bootSelection.provider;
    selectedModel = bootSelection.model;
  } else if (vertexProviderAdded) {
    // --vertex without --model: skip the provider list, pick a Vertex model.
    const vertexProvider = compatible.find(lp => lp.id === launchProvider);
    if (!vertexProvider) {
      p.log.error(`Provider '${launchProvider}' has no models available for the ChatGPT app.`);
      return 1;
    }
    activeProvider = providerForCodexPicker(vertexProvider);
    selectedModel = activeProvider.models[0]!;
    if (!configOnly) {
      const picked = await pickCodexModel(activeProvider, prefs);
      if (!picked || picked === 'back') return 0;
      selectedModel = picked;
    }
  } else if (!configOnly) {
    let currentInitialProvider = prefs.lastCodexProvider && compatible.some(o => o.id === prefs.lastCodexProvider)
      ? prefs.lastCodexProvider
      : compatible[0]!.id;
    while (true) {
      const pickedProvider = await pickCodexProvider(compatible, prefs, favoritesPickable, currentInitialProvider, Boolean(appAdditive));
      if (!pickedProvider) return 0;
      if (pickedProvider === '__pool__') {
        startOnPool = true;
        break;
      }
      
      if (pickedProvider === '__favorites__') {
        const favoriteStart = await pickFavoriteStartModel(
          compatible,
          favorites,
          'codex-app',
          prefs,
          async () => {
            const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: 'codex-app' })), 'codex-app');
            for (const lp of compatible) {
              const loaded = fresh.find(f => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          },
          providerForCodexPicker,
        );
        if (favoriteStart === 'back') {
          currentInitialProvider = '__favorites__';
          continue;
        }
        if (!favoriteStart) {
          p.log.warn('No saved Codex App favorites are currently available.');
          return 0;
        }
        activeProvider = favoriteStart.provider;
        selectedModel = favoriteStart.model;
        break;
      } else {
        activeProvider = providerForCodexPicker(pickedProvider as LocalProvider);
        const pickerProvider = activeProvider;
        const pickedModelResult = await pickCodexModel(activeProvider, prefs, pickerRefresh(pickerProvider, async () => {
          const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: 'codex-app' })), 'codex-app')
            .find(lp => lp.id === pickerProvider.id);
          return fresh && providerForCodexPicker(fresh);
        }));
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

  // "All provider models" is a launch-scoped replacement for saved favorites.
  // The Codex CLI already expands it here; the App flow used to ignore the
  // flag and silently fall back to the saved favorites catalog.
  const poolStart = startOnPool ? additivePoolModel : undefined;
  if (startOnPool && !poolStart) {
    console.error(pc.red('No verified free pool member can be advertised yet. Run: relay-ai pool verify'));
    return 1;
  }
  // The pool has no upstream of its own; this route only names the proxy tier for the launch config.
  const poolRoute: CodexRoute = {
    tier: 'proxy', modelId: FREE_POOL_MODEL_ID, providerId: FREE_POOL_PROVIDER_ID,
    npm: '@ai-sdk/openai-compatible', upstreamModelId: FREE_POOL_MODEL_ID, apiKey: '',
  };

  if (!startOnPool && activeProvider.launchAllModels) {
    favorites = activeProvider.models.map(model => ({ providerId: activeProvider.id, modelId: model.id }));
    favoritesActive = !mixedMode;
  }

  if (favoritesActive && !configOnly) {
    if (activeProvider.launchAllModels) {
      p.log.info(
        `All provider models mode active — Codex App picker will show up to ${Math.min(favorites.length, MAX_MODEL_CATALOG)} models; saved favorites are not used.`,
      );
    } else {
      p.log.info(
        `Favorites mode active — Codex App picker will show ${favorites.length + 1} models (1 starting + ${favorites.length} favorites).`,
      );
      p.log.info('Edit with `relay-ai models`.');
    }
  }

  const apiKey: string = startOnPool ? '' : (await resolveLocalProviderApiKey(activeProvider)) ?? '';
  if (!apiKey && !startOnPool) {
    if (!configOnly) {
      p.log.error(`No credential for ${activeProvider.name}. Run relay-ai providers auth ${activeProvider.id}.`);
    }
    return 1;
  }

  if (!startOnPool) activeProvider.apiKey = apiKey;

  let cloudCodeBackend: CloudCodeBackend | null = null;
  let cloudCodeBackendFav: CloudCodeBackend | null = null;
  // No favorites and not "All provider models": the picked model only, not the provider's whole list.
  const appProviderRoutes = mixedMode || favoritesActive || startOnPool
    ? null
    : await buildCodexAppProviderCatalogRoutes({ ...activeProvider, models: launchModelsForProvider(activeProvider, selectedModel) }, apiKey, selectedModel.id, trace);
  cloudCodeBackend = appProviderRoutes?.backend ?? null;

  const route = startOnPool
    ? poolRoute
    : appProviderRoutes
    ? codexProxyRouteToCodexRoute(appProviderRoutes.selectedRoute, activeProvider.id)
    : resolveCodexRoute(activeProvider, selectedModel, apiKey);
  const appRoute = { ...route, tier: 'proxy' as const };
  const routable = startOnPool ? [] : appProviderRoutes?.routable ?? routableModelsForProvider(activeProvider, 'codex-app');
  const catalogModels = appProviderRoutes?.catalogModels ?? routable;

  let resolvedFavorites: ResolvedFavorite[] = [];
  let providersById: Map<string, LocalProvider> = new Map();

  if (favoritesActive) {
    const res = await resolveCodexFavorites(
      startOnPool ? undefined : activeProvider, startOnPool ? undefined : selectedModel,
      compatible, favorites, 'codex-app', !startOnPool && activeProvider.launchAllModels ? MAX_MODEL_CATALOG : undefined,
    );
    resolvedFavorites = res.resolvedFavorites;
    providersById = res.providersById;
  }

  let mixedPlan: ReturnType<typeof buildCodexMixedLaunchPlan> | null = null;
  if (mixedMode) {
    try {
      const embeddedBinary = findEmbeddedCodexBinary();
      if (!embeddedBinary) throw new Error('Embedded ChatGPT/Codex runtime was not found; mixed Desktop mode is unavailable on this installation');
      const version = runCodexCommandSync(embeddedBinary, ['--version']).stdout.trim();
      const mixedModels = await resolveCodexMixedModels({
        activeProvider,
        selectedModel: startOnPool ? undefined : selectedModel,
        compatible,
        generalFavorites: favorites,
        allProviderModels: !startOnPool && activeProvider.launchAllModels,
        subagentFavorites: prefs.codexSubagentModels ?? [],
      });
      if (mixedModels.capacitySkipped.length > 0) {
        p.log.warn(
          `Skipped ${mixedModels.capacitySkipped.length} favorite(s) because the mixed catalog is full: `
            + mixedModels.capacitySkipped.map(f => `${f.providerId}:${f.modelId}`).join(', '),
        );
      }
      assertConfiguredCodexSubagentsResolved(prefs.codexSubagentModels ?? [], mixedModels);
      const multiAgentV2Supported = mixedModels.subagents.length === 0 || supportsMultiAgentV2(embeddedBinary);
      if (!multiAgentV2Supported) {
        throw new Error('This ChatGPT/Codex runtime does not support multi_agent_v2, which is required for the configured Codex SubAgent');
      }
      const nativeCatalog = await captureNativeCodexCatalog({ target: 'app', binaryPath: embeddedBinary, codexVersion: version });
      const preparedRoutes = await prepareCodexMixedRelayRoutes(mixedModels, trace);
      cloudCodeBackendFav = preparedRoutes.cloudCodeBackend;
      mixedPlan = buildCodexMixedLaunchPlan({
        nativeCatalog,
        models: mixedModels,
        relayRoutes: preparedRoutes.routes,
        multiAgentV2Supported,
        startSlug: startOnPool ? FREE_POOL_MODEL_ID : undefined,
      });
    } catch (err) {
      cloudCodeBackendFav?.handle.close();
      cloudCodeBackendFav = null;
      console.error(pc.red(`\nMixed Codex App mode is unavailable: ${err instanceof Error ? err.message : err}`));
      console.error('Use relay-ai codex-app --relay-only to continue with Relay models.');
      return 1;
    }
  }

  let proxyHandle: CodexProxyHandle | null = null;
  let sessionActive = false;
  let shutdownFailed = false;
  let resourcesClosed = false;
  const closeResources = (): void => {
    if (resourcesClosed) return;
    resourcesClosed = true;
    proxyHandle?.close();
    cloudCodeBackend?.handle.close();
    cloudCodeBackendFav?.handle.close();
  };
  const restoreOverlay = () => {
    const result = restoreCodexAppOverlay();
    if (!result.liveSession) sessionActive = false;
    return result;
  };
  const restoreOverlaySafely = (): void => {
    try {
      restoreOverlay();
    } catch (err) {
      p.log.error(String(err instanceof Error ? err.message : err));
    }
  };
  try {
    const catalogPath = mixedPlan
      ? join(getRelayAiCodexDir(), 'app-models-mixed.json')
      : favoritesActive && resolvedFavorites.length > 0
        ? getFavoritesAppCatalogPath()
        : getAppCatalogPath(route.providerId);

    const activeRoute = mixedPlan ? {
      tier: 'proxy' as const,
      modelId: mixedPlan.selectedSlug,
      providerId: poolStart ? FREE_POOL_PROVIDER_ID : activeProvider.id,
      npm: '',
      upstreamModelId: '',
      apiKey: '',
      contextWindow: poolStart ? poolStart.context_window : selectedModel.contextWindow,
    } : favoritesActive && resolvedFavorites.length > 0 ? {
      tier: 'proxy' as const,
      modelId: poolStart ? FREE_POOL_MODEL_ID : codexCliFavoritesSlug(activeProvider.id, selectedModel.id),
      providerId: poolStart ? FREE_POOL_PROVIDER_ID : activeProvider.id,
      npm: '',
      upstreamModelId: '',
      apiKey: '',
      contextWindow: poolStart ? poolStart.context_window : selectedModel.contextWindow,
    } : appRoute;

    const specBase = { route: activeRoute, catalogPath, threadUnloadDelaySecs };

    if (configOnly) {
      const home = process.env['HOME'] ?? '';
      const shortenPath = (fp: string) => home ? fp.replace(home, '~') : fp;

      console.log('');
      console.log(pc.bold(pc.cyan('  CONFIG PREVIEW — relay-ai codex-app')));
      console.log('');

      if (mixedPlan) {
        console.log(`  ${pc.bold('Mode:')}     Native + Relay mixed catalog`);
        console.log(`  ${pc.bold('Native:')}   ${mixedPlan.nativeModelIds.size} native Codex models`);
        console.log(`  ${pc.bold('Relay:')}    ${mixedPlan.relayRoutes.length} Relay routes (${mixedPlan.subagentModelCount} Codex SubAgent model)`);
      } else if (favoritesActive) {
        console.log(`  ${pc.bold('Mode:')}     Favorites Catalog (${resolvedFavorites.length} model${resolvedFavorites.length !== 1 ? 's' : ''})`);
        console.log('');
        console.log(`  ${pc.bold('Models:')}`);
        for (const r of resolvedFavorites) {
          console.log(`    ${pc.cyan(r.model.id)}  ${pc.dim(`(${r.providerName})`)}`);
        }
      } else if (poolStart) {
        console.log(`  ${pc.bold('Mode:')}     Relay Free Pool`);
        console.log(`  ${pc.bold('Model:')}    ${poolStart.display_name} (${FREE_POOL_MODEL_ID})`);
      } else {
        console.log(`  ${pc.bold('Mode:')}     Single model`);
        console.log(`  ${pc.bold('Provider:')} ${activeProvider.name}`);
        console.log(`  ${pc.bold('Model:')}    ${formatCodexModelLabel(selectedModel)}`);
        console.log(`  ${pc.bold('Catalog:')}  ${routable.length} model${routable.length !== 1 ? 's' : ''} available`);
      }

      console.log('');
      console.log(`  ${pc.bold('config.toml patch preview:')}`);
      const tomlPreview = previewAppConfigToml({
        ...specBase,
        proxyPort: PREVIEW_PROXY_PORT,
        ...(mixedPlan?.multiAgentV2Enabled ? { multiAgentV2Enabled: true } : {}),
        ...(mixedPlan ? { proxyBaseUrl: `${mixedProxyBaseUrl(PREVIEW_PROXY_PORT, mixedPlan.capability)}/v1` } : {}),
      });
      for (const line of tomlPreview.split('\n')) {
        console.log(`    ${pc.dim(line)}`);
      }

      console.log('');
      console.log(`  ${pc.bold('Catalog file:')}`);
      console.log(`    ${pc.dim(shortenPath(catalogPath))}`);
      console.log('');
      console.log(pc.dim('  No app was launched.'));
      console.log(pc.dim('  Run ') + pc.cyan('relay-ai codex-app') + pc.dim(' to launch.'));
      console.log('');

      return 0;
    }

    let proxyPort: number;
    const routeAuditPath = mixedPlan ? prepareCodexRouteAuditLog() : undefined;
    if (mixedPlan) {
      proxyHandle = await startCodexProxy(mixedPlan.relayRoutes, {
        requireAuth: false,
        debug: trace,
        pool: additivePoolRuntime,
        routeAuditPath,
        mixedNative: {
          nativeModelIds: mixedPlan.nativeModelIds,
          subagentRouteModelId: mixedPlan.subagentRouteModelId,
          capability: mixedPlan.capability,
          nativePayloadRelayModel: mixedPlan.nativePayloadRelayModel,
        },
      });
      proxyPort = proxyHandle.port;
      p.log.info(`Route audit (metadata only): ${routeAuditPath}`);
    } else if (favoritesActive && resolvedFavorites.length > 0) {
      const needsBackend = (r: typeof resolvedFavorites[0]) => {
        const m = r.model as LocalProviderModel;
        const prov = providersById.get(r.providerId);
        return m.modelFormat === 'cloud-code'
          || (m.modelFormat === 'anthropic' && prov?.authType === 'oauth');
      };
      const backendResolved = resolvedFavorites.filter(needsBackend);
      const regularResolved = resolvedFavorites.filter(r => !needsBackend(r));

      let backendCodexRoutes: import('./codex-proxy.js').CodexProxyRoute[] = [];
      if (backendResolved.length > 0) {
        const backendRoutes: ProxyRoute[] = backendResolved.map(r => {
          const provider = providersById.get(r.providerId);
          const providerData = (provider?.providerData ?? {}) as Record<string, unknown>;
          const m = r.model as LocalProviderModel;
          const route = m.modelFormat === 'cloud-code'
            ? buildCloudCodeProxyRoute(m, r.apiKey, providerData, r.providerId)
            : buildOAuthAnthropicProxyRoute(m, r.apiKey, r.providerId, providerData);
          return { ...route, oauthAccountId: provider?.oauthAccountId, providerData };
        });
        const startingAlias = backendRoutes[0]!.aliasId;
        cloudCodeBackendFav = await startCloudCodeCatalogBackend(backendRoutes, startingAlias, trace);
        backendCodexRoutes = backendRoutes.map((cr, i) => ({
          // Same slug buildFavoritesAppCatalog lists; cr.aliasId is only the backend's name for it.
          modelId: codexCliFavoritesSlug(backendResolved[i]!.providerId, backendResolved[i]!.model.id),
          npm: '@ai-sdk/anthropic',
          apiKey: cloudCodeBackendFav!.token,
          baseURL: `http://127.0.0.1:${cloudCodeBackendFav!.port}`,
          upstreamModelId: cr.aliasId,
          providerId: cr.providerId ?? backendResolved[i]!.providerId,
          authType: 'oauth' as const,
          oauthAccountId: cr.oauthAccountId,
          providerData: cr.providerData,
          contextWindow: cr.contextWindow,
        }));
      }

      const regularRoutes = buildCodexProxyRoutesFromResolved(regularResolved, providersById);
      proxyHandle = await startCodexProxy(
        [...backendCodexRoutes, ...regularRoutes],
        { requireAuth: false, debug: trace, pool: additivePoolRuntime },
      );
      proxyPort = proxyHandle.port;
    } else if (startOnPool) {
      // The pool alone: no other route, the proxy only serves the pool model.
      proxyHandle = await startCodexProxy([], { requireAuth: false, debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else {
      if (!appProviderRoutes) {
        throw new Error('Codex App provider routes were not initialized');
      }
      proxyHandle = await startCodexProxy(
        appProviderRoutes.routes,
        { requireAuth: false, debug: trace, pool: additivePoolRuntime },
      );
      proxyPort = proxyHandle.port;
    }

    const modelLabel = poolStart ? poolStart.display_name : formatCodexModelLabel(selectedModel);
    const launchModelId = poolStart ? FREE_POOL_MODEL_ID : selectedModel.id;
    const launchProviderName = poolStart ? 'Relay Free Pool' : activeProvider.name;
    const catalogFile = mixedPlan
      ? mixedPlan.catalog
      : favoritesActive && resolvedFavorites.length > 0
        ? buildFavoritesAppCatalog(resolvedFavorites)
        : startOnPool
          ? { models: [] }
          : buildAppCatalogFile(catalogModels, activeProvider.name, appRoute.modelId);
    if (additivePoolModel) catalogFile.models.push(additivePoolModel);

    writeOverlayFile(catalogPath, serializeCatalog(catalogFile));

    const spec: CodexAppConfigSpec = {
      ...specBase,
      proxyPort,
      ...(mixedPlan?.multiAgentV2Enabled ? { multiAgentV2Enabled: true } : {}),
      ...(mixedPlan ? { proxyBaseUrl: `${mixedProxyBaseUrl(proxyPort, mixedPlan.capability)}/v1` } : {}),
    };

    saveAppRestoreStateBeforePatch();
    sessionActive = true;
    const backupPath = backupConfigToml();
    applyAppConfigPatch(spec);
    await verifyCodexAppReadiness(spec);

    writeAppSessionLock({
      pid: process.pid,
      startedAt: localIsoTimestamp(),
      configPath: getCodexConfigPath(),
      catalogPaths: [catalogPath],
      restoreStatePath: getAppRestoreStatePath(),
      backupPath,
      proxyPort,
      patchedConfigSha256: fileSha256(getCodexConfigPath()),
      ...(backupPath ? { originalConfigSha256: fileSha256(backupPath) } : {}),
    });

    if (!startOnPool) {
      const prevRecent = prefs.recentModelsByProvider?.[activeProvider.id] ?? [];
      const updatedRecent = [selectedModel.id, ...prevRecent.filter(id => id !== selectedModel.id)].slice(0, 3);
      savePreferences({
        lastCodexProvider: activeProvider.id,
        lastCodexModel: selectedModel.id,
        recentModelsByProvider: { ...prefs.recentModelsByProvider, [activeProvider.id]: updatedRecent },
      });
    }

    logCodexProxy(proxyPort);

    logCodexActiveModel(modelLabel, launchModelId);

    try {
      if (mixedPlan && usageUnlockSupported()) await launchCodexAppKeepingSend(opts.assumeYes);
      else await launchOrRestartCodexApp(undefined, opts.assumeYes);
    } catch (err) {
      p.log.warn(String(err instanceof Error ? err.message : err));
      p.log.info(codexAppInstallHint());
      throw err;
    }

    printCodexAppSessionPanel({
      modelLabel,
      modelId: launchModelId,
      providerName: launchProviderName,
      restoreCommand: 'relay-ai codex-app --restore',
    });

    codexAppOutro(modelLabel);
    printUiUrlLast();
    await waitForShutdownWithConfirm(opts.assumeYes);
    if (trace) printTraceLog(debugLogPath);
    console.log('');

    try {
      const result = await shutdownCodexAppSession({
        isAppRunning: isCodexAppRunning,
        quitApp: quitCodexAppGracefully,
        waitForAppExit: () => waitForCodexAppQuit(),
        ...(process.platform === 'win32' ? { forceQuitApp: forceQuitCodexApp } : {}),
        restoreOverlay,
        closeResources,
      });
      p.log.success(result.message);
      return 0;
    } catch (err) {
      shutdownFailed = true;
      p.log.error(String(err instanceof Error ? err.message : err));
      return 1;
    }
  } finally {
    if (sessionActive && !isCodexAppRunning()) restoreOverlaySafely();
    closeResources();
    if (sessionActive && !shutdownFailed) {
      p.log.error('ChatGPT Desktop is still running; config restoration was skipped. Close Desktop, then run relay-ai codex-app --restore.');
    }
  }
}
