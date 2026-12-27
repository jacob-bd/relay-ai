// src/cli.ts
import { isProviderKind } from './registry/provider-kind.js';
import pc from 'picocolors';
import { relayIntro, relayOutro, providerSelectOption, fmtModel, fmtEnabledStar, formatModelLabel } from './ui.js';
import * as p from '@clack/prompts';
import { realpathSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { findClaudeBinary, launchClaude } from './launch.js';
import { resolveApiKey, detectConflicts, buildChildEnv, readGlobalOpencodeCredential } from './env.js';
import { claudeCodeClientModelId, claudeCodeContextWindow } from './context-model-id.js';
import { resolveOrCollectApiKey } from './key-setup.js';
import { needsFirstRunSetup, runFirstRunWizard } from './first-run.js';
import { CODEX_SUBAGENT_MODEL_CAP, MAX_MODEL_CATALOG } from './constants.js';
import { startProxy, startProxyCatalog } from './proxy.js';
import { parseFreePool } from './pool/membership.js';
import { CLAUDE_POOL_MODEL_ID, ClaudePoolRuntime } from './pool/claude-runtime.js';
import { prepareClaudePoolRoutes } from './pool/claude-prepare.js';
import { PoolHealthStore } from './pool/health.js';
import { poolCatalogEntry } from './pool/catalog.js';
import { receiptInForce } from './pool/capabilities.js';
import { warnDisabledPoolMembers } from './pool/disabled.js';
import { prepareClaudeAutoPool, type ClaudeAutoPool } from './pool/claude-launch.js';
import { acquireClaudePoolSessionLock, getClaudePoolSessionLockPath } from './pool/claude-session.js';

import type { ProxyHandle, ProxyRoute } from './proxy.js';
import {
  buildCatalogRoutes,
  localModelToRoute,
  makeRouteResolver,
} from './catalog.js';
import { runServerCommand } from './server/index.js';
import type { ModelFormat } from './types.js';
import { loadPreferences, savePreferences, recordLaunchSelection, getTrustSystemCertificates } from './config.js';
import { applySystemCaTrust } from './tls-trust.js';
import { pickLaunchMode, pickLocalModel, browseAllModels, filterModelsBySearch, MODEL_SEARCH_THRESHOLD } from './prompts.js';
import { fetchProviderCatalog, providersForPicker, resolveLocalProviderApiKey } from './provider-catalog.js';
import { providerRefreshToken } from './provider-runtime.js';
import { BACKENDS, VERSION } from './constants.js';
import { checkForUpdates, formatUpdateNotification } from './update-check.js';
import type { ParsedArgs, ModelInfo, FavoriteModel, LocalProvider, LocalProviderModel } from './types.js';
import { addFavorite, removeFavorite, isFavorite } from './favorites.js';
import {
  browseByProviderChoice,
  buildGlobalFavoriteIndex,
  pickGlobalFavoriteModel,
} from './favorites-picker.js';
import { favoriteProviderDisplayName } from './favorite-provider-display.js';
import { pickFavoriteStartModel } from './codex/favorites-launch.js';
import { runProvidersCommand, providersHelpText } from './providers-command.js';
import { runCodexCommand, codexHelpText } from './codex.js';
import { runGeminiCommand, geminiHelpText } from './gemini.js';
import { runAgyCommand, runAntigravityAppCommand, runAntigravityIdeCommand } from './antigravity.js';
import { runCodexAppCommand, codexAppHelpText } from './codex-app.js';
import { isThreadUnloadDelaySecs } from './codex/thread-unload.js';
import { runClaudeAppCommand, claudeAppHelpText } from './claude-app.js';
import { prepareClaudeTraceLog, prepareProviderTraceLog, printTraceLog } from './trace-log.js';
import { ANTIGRAVITY_BASE_URLS } from './oauth/antigravity-oauth.js';
import { providersForCodexSubagents, providersForTarget } from './target-compatibility.js';
import { refreshModelsDevCacheAsync, isModelsDevCacheStale, loadModelsDevCache } from './registry/models-dev.js';
import { setAgentStdoutMode, isAgentStdoutMode } from './agent-io.js';
import {
  findProviderAndModel,
  launchAllowsNonTty,
  normalizeClaudeAgentArgs,
  planLaunchWizard,
  wantsCleanAgentStdout,
} from './launch-target.js';
import { generateAiDoc, installAiDoc, printAiInstallResult } from './ai-doc.js';
import { launchClaudeWithHttpProxy } from './http-proxy/launch.js';
import { supportsClaudeTransparentMode } from './http-proxy/routes.js';
import { pickerRefresh } from './picker-refresh.js';
const STARTER_CLAUDE_FLAGS = new Set(['--dry-run', '--setup', '--trace', '--http-proxy', '--pool', '--with-native', '--relay-only', '--help', '-h', '--version', '-v']);
const RELAY_LAUNCH_FLAGS = new Set(['--provider', '--model']);

function parseRelayLaunchFlag(
  arg: string,
  rest: string[],
  index: number,
  parsed: ParsedArgs,
): number | 'error' {
  if (arg === '--provider' || arg === '--model') {
    const value = rest[index + 1];
    if (!value || value.startsWith('-')) {
      parsed.error = `Missing value for ${arg}`;
      return 'error';
    }
    if (arg === '--provider') parsed.launchProvider = value;
    else parsed.launchModel = value;
    return index + 1;
  }
  if (arg.startsWith('--provider=')) {
    parsed.launchProvider = arg.slice('--provider='.length);
    return index;
  }
  if (arg.startsWith('--model=')) {
    parsed.launchModel = arg.slice('--model='.length);
    return index;
  }
  return index;
}

function tryConsumeRelayLaunchFlag(
  arg: string,
  rest: string[],
  index: number,
  parsed: ParsedArgs,
): { next: number } | { error: true } | null {
  if (!RELAY_LAUNCH_FLAGS.has(arg) && !arg.startsWith('--provider=') && !arg.startsWith('--model=')) {
    return null;
  }
  const next = parseRelayLaunchFlag(arg, rest, index, parsed);
  if (next === 'error') return { error: true };
  return { next };
}

function consumeOptionValue(
  arg: string,
  rest: string[],
  index: number,
  flag: string,
  parsed: ParsedArgs,
): { value: string; next: number } | null {
  if (arg.startsWith(`${flag}=`)) {
    return { value: arg.slice(flag.length + 1), next: index };
  }
  if (arg !== flag) return null;
  const value = rest[index + 1];
  if (!value || value.startsWith('--')) {
    parsed.error = `Missing value for ${flag}`;
    return null;
  }
  return { value, next: index + 1 };
}

function applyServerProvidersOption(value: string, parsed: ParsedArgs): void {
  const trimmed = value.trim();
  if (trimmed === 'all') {
    parsed.serverProvidersMode = 'all';
    parsed.serverProviderIds = undefined;
    return;
  }
  if (trimmed === 'favorites') {
    parsed.serverProvidersMode = 'favorites';
    parsed.serverProviderIds = undefined;
    return;
  }

  const ids = trimmed.split(',').map(id => id.trim()).filter(Boolean);
  if (ids.length === 0) {
    parsed.error = 'Missing provider ids for --providers';
    return;
  }
  parsed.serverProvidersMode = 'specific';
  parsed.serverProviderIds = ids;
}

function emptyParsed(command: ParsedArgs['command']): ParsedArgs {
  return {
    command,
    showHelp: false,
    showVersion: false,
    dryRun: false,
    setup: false,
    trace: false,
    vertex: false,
    claudeArgs: [],
  };
}

export function parseArgs(args: string[]): ParsedArgs {
  if (args.includes('--ai')) {
    return {
      ...emptyParsed('root'),
      showAi: true,
      aiInstall: args.includes('--install'),
      aiInstallForce: args.includes('--force'),
    };
  }

  if (args.length === 0) return { ...emptyParsed('root'), showHelp: true };

  const [first, ...rest] = args;

  if (first === '--help' || first === '-h') {
    return { ...emptyParsed('root'), showHelp: true };
  }
  if (first === '--version' || first === '-v') {
    return { ...emptyParsed('root'), showVersion: true };
  }

  if (first === 'server') {
    const parsed = emptyParsed('server');
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]!;
      if (arg === '--help' || arg === '-h') parsed.showHelp = true;
      else if (arg === '--version' || arg === '-v') parsed.showVersion = true;
      else if (arg === '--vertex') parsed.vertex = true;
      else if (arg === '--quick' || arg === '--saved') parsed.serverQuick = true;
      else if (arg === '--free-only') parsed.serverFreeOnly = true;
      else if (arg === '--no-free-only') parsed.serverFreeOnly = false;
      else if (arg === '--mask-gateway-ids') parsed.serverMaskGatewayIds = true;
      else if (arg === '--no-mask-gateway-ids') parsed.serverMaskGatewayIds = false;
      else if (arg === '--listen' || arg.startsWith('--listen=')) {
        const consumed = consumeOptionValue(arg, rest, i, '--listen', parsed);
        if (!consumed) return parsed;
        if (consumed.value !== 'local' && consumed.value !== 'network') {
          parsed.error = '--listen must be "local" or "network"';
          return parsed;
        }
        parsed.serverListenMode = consumed.value;
        i = consumed.next;
      }
      else if (arg === '--providers' || arg.startsWith('--providers=')) {
        const consumed = consumeOptionValue(arg, rest, i, '--providers', parsed);
        if (!consumed) return parsed;
        applyServerProvidersOption(consumed.value, parsed);
        if (parsed.error) return parsed;
        i = consumed.next;
      }
      else if (arg === '--password' || arg.startsWith('--password=')) {
        const consumed = consumeOptionValue(arg, rest, i, '--password', parsed);
        if (!consumed) return parsed;
        parsed.serverPassword = consumed.value;
        i = consumed.next;
      }
      else if (arg === '--trace') parsed.trace = true;
      else if (!parsed.error) parsed.error = `Unknown server option: ${arg}`;
    }
    return parsed;
  }

  if (first === 'subagents') {
    const parsed = emptyParsed('models');
    parsed.modelCatalogScope = 'codex-subagents';
    for (const arg of rest) {
      if (arg === '--help' || arg === '-h') parsed.showHelp = true;
      else if (arg === '--version' || arg === '-v') parsed.showVersion = true;
      else if (!parsed.error) parsed.error = 'subagents does not accept model catalog flags';
    }
    return parsed;
  }

  if (first === 'pool') {
    const parsed = emptyParsed('pool');
    parsed.showHelp = rest.includes('--help') || rest.includes('-h');
    parsed.claudeArgs = rest;
    return parsed;
  }

  if (first === 'models' || first === 'favorites') {
    const parsed = emptyParsed('models');
    parsed.modelCatalogScope = 'global';
    for (const arg of rest) {
      if (arg === '--help' || arg === '-h') parsed.showHelp = true;
      else if (arg === '--version' || arg === '-v') parsed.showVersion = true;
      else if (arg === '--agy') parsed.favoritesAgy = true;
      else if (!parsed.error) parsed.error = `Unknown models option: ${arg}`;
    }
    return parsed;
  }

  if (first === 'providers') {
    const parsed = emptyParsed('providers');
    parsed.claudeArgs = [];
    for (const arg of rest) {
      if (arg === '--trace') parsed.trace = true;
      else if (arg === '--help' || arg === '-h') parsed.showHelp = true;
      else if (arg === '--version' || arg === '-v') parsed.showVersion = true;
      else parsed.claudeArgs.push(arg);
    }
    return parsed;
  }

  if (first === 'ui') {
    const parsed = emptyParsed('ui');
    for (const arg of rest) {
      if (arg === 'stop' || arg === 'close' || arg === '--stop') parsed.uiAction = 'stop';
      else if (arg === '--trace') parsed.trace = true;
      else if (arg === '--server') parsed.uiServerMode = true;
      else if (arg === '--background') parsed.uiBackground = true;
      else if (arg === '--help' || arg === '-h') parsed.showHelp = true;
      else if (arg === '--version' || arg === '-v') parsed.showVersion = true;
      else if (!parsed.error) parsed.error = `Unknown ui option: ${arg}`;
    }
    return parsed;
  }

  if (first === 'codex-app' || first === 'chatgpt') {
    const parsed = emptyParsed('codex-app');
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]!;
      if (arg === '--help' || arg === '-h') { parsed.showHelp = true; continue; }
      if (arg === '--version' || arg === '-v') { parsed.showVersion = true; continue; }
      if (arg === '--vertex') { parsed.vertex = true; continue; }
      if (arg === '--yes' || arg === '-y') { parsed.assumeYes = true; continue; }
      if (arg === '--codex-usage-unlock') { parsed.codexUsageUnlock = true; continue; }
      const flag = arg.split('=', 1)[0]!;
      if (flag === '--thread-unload-delay-secs' || flag === '--set-thread-unload-delay-secs') {
        const consumed = consumeOptionValue(arg, rest, i, flag, parsed);
        if (!consumed) return parsed;
        const save = flag === '--set-thread-unload-delay-secs';
        if (save && (i !== 0 || consumed.next !== rest.length - 1)) {
          parsed.error = `Use ${flag} by itself to update the saved delay without launching ChatGPT.`;
          return parsed;
        }
        if (save && consumed.value === 'default') {
          parsed.setCodexAppThreadUnloadDelaySecs = 'default';
          return parsed;
        }
        const seconds = Number(consumed.value);
        if (!/^\d+$/.test(consumed.value) || !isThreadUnloadDelaySecs(seconds)) {
          parsed.error = `${flag} requires a positive whole number of seconds (for example, 1800).`;
          return parsed;
        }
        if (save) parsed.setCodexAppThreadUnloadDelaySecs = seconds;
        else parsed.codexAppThreadUnloadDelaySecs = seconds;
        i = consumed.next;
        continue;
      }
      if (arg === '--with-native') {
        if (parsed.codexLaunchMode === 'relay-only') parsed.error = '--with-native and --relay-only cannot be used together';
        parsed.codexLaunchMode = 'mixed';
        continue;
      }
      if (arg === '--pool') {
        parsed.pool = true;
        continue;
      }
      if (arg === '--relay-only') {
        if (parsed.codexLaunchMode === 'mixed') parsed.error = '--with-native and --relay-only cannot be used together';
        parsed.codexLaunchMode = 'relay-only';
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
      if (consumed !== null) {
        if ('error' in consumed) return parsed;
        i = consumed.next;
        continue;
      }
      parsed.claudeArgs.push(arg);
    }
    if (parsed.codexAppThreadUnloadDelaySecs !== undefined && parsed.claudeArgs.includes('--restore')) {
      parsed.error = '--thread-unload-delay-secs cannot be used with --restore.';
    }
    return parsed;
  }

  if (first === 'claude-app') {
    const parsed = emptyParsed('claude-app');
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]!;
      if (arg === '--help' || arg === '-h') { parsed.showHelp = true; continue; }
      if (arg === '--version' || arg === '-v') { parsed.showVersion = true; continue; }
      if (arg === '--pool') { parsed.pool = true; continue; }
      if (arg === '--http-proxy') {
        parsed.error = '--http-proxy is available only for relay-ai claude';
        return parsed;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
      if (consumed !== null) {
        if ('error' in consumed) return parsed;
        i = consumed.next;
        continue;
      }
      parsed.claudeArgs.push(arg);
    }
    return parsed;
  }

  if (first === 'codex') {
    const parsed = emptyParsed('codex');
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]!;
      if (arg === '--trace') {
        parsed.trace = true;
        continue;
      }
      if (arg === '--vertex') {
        parsed.vertex = true;
        continue;
      }
      if (arg === '--with-native') {
        if (parsed.codexLaunchMode === 'relay-only') parsed.error = '--with-native and --relay-only cannot be used together';
        parsed.codexLaunchMode = 'mixed';
        continue;
      }
      if (arg === '--relay-only') {
        if (parsed.codexLaunchMode === 'mixed') parsed.error = '--with-native and --relay-only cannot be used together';
        parsed.codexLaunchMode = 'relay-only';
        continue;
      }
      if (arg === '--pool') {
        parsed.codexPool = true;
        parsed.pool = true;
        continue;
      }
      if (arg === '--help' || arg === '-h') {
        parsed.showHelp = true;
        continue;
      }
      if (arg === '--version' || arg === '-v') {
        parsed.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
      if (consumed !== null) {
        if ('error' in consumed) return parsed;
        i = consumed.next;
        continue;
      }
      parsed.claudeArgs.push(arg);
    }
    return parsed;
  }

  if (first === 'gemini') {
    const parsed = emptyParsed('gemini');
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]!;
      if (arg === '--trace') {
        parsed.trace = true;
        continue;
      }
      if (arg === '--pool') {
        parsed.pool = true;
        continue;
      }
      if (arg === '--help' || arg === '-h') {
        parsed.showHelp = true;
        continue;
      }
      if (arg === '--version' || arg === '-v') {
        parsed.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
      if (consumed !== null) {
        if ('error' in consumed) return parsed;
        i = consumed.next;
        continue;
      }
      parsed.claudeArgs.push(arg);
    }
    return parsed;
  }

  if (first === 'agy') {
    const parsed = emptyParsed('agy');
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]!;
      if (arg === '--') {
        parsed.claudeArgs.push(...rest.slice(i + 1));
        break;
      }
      if (arg === '--trace') {
        parsed.trace = true;
        continue;
      }
      if (arg === '--pool') {
        parsed.pool = true;
        continue;
      }
      if (arg === '--help' || arg === '-h') {
        parsed.showHelp = true;
        continue;
      }
      if (arg === '--version' || arg === '-v') {
        parsed.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
      if (consumed !== null) {
        if ('error' in consumed) return parsed;
        i = consumed.next;
        continue;
      }
      parsed.claudeArgs.push(arg);
    }
    return parsed;
  }

  if (first === 'antigravity' || first === 'antigravity-ide') {
    const parsed = emptyParsed(first);
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i]!;
      if (arg === '--') {
        parsed.claudeArgs.push(...rest.slice(i + 1));
        break;
      }
      if (first === 'antigravity-ide' && arg === '--use-existing-profile') {
        parsed.useExistingProfile = true;
        continue;
      }
      if (first === 'antigravity-ide' && arg === '--restore') {
        parsed.restore = true;
        continue;
      }
      if (arg === '--trace') {
        parsed.trace = true;
        continue;
      }
      if (arg === '--pool') {
        parsed.pool = true;
        continue;
      }
      if (arg === '--help' || arg === '-h') {
        parsed.showHelp = true;
        continue;
      }
      if (arg === '--version' || arg === '-v') {
        parsed.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
      if (consumed !== null) {
        if ('error' in consumed) return parsed;
        i = consumed.next;
        continue;
      }
      parsed.claudeArgs.push(arg);
    }
    if (parsed.useExistingProfile) {
      const conflicting = parsed.claudeArgs.find(a =>
        a === '--user-data-dir' || a.startsWith('--user-data-dir=') ||
        a === '--extensions-dir' || a.startsWith('--extensions-dir=') ||
        a === '--profile' || a.startsWith('--profile=')
      );
      if (conflicting) {
        parsed.error = '--use-existing-profile cannot be combined with ' + conflicting.split('=')[0];
        return parsed;
      }
    }
    return parsed;
  }

  if (first !== 'claude') {
    return {
      ...emptyParsed('root'),
      error: first.startsWith('-') ? `Unknown root option: ${first}` : `Unknown command: ${first}`,
    };
  }

  const parsed = emptyParsed('claude');
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i]!;
    if (arg === '--') {
      parsed.claudeArgs.push(...rest.slice(i + 1));
      break;
    }

    const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
    if (consumed !== null) {
      if ('error' in consumed) return parsed;
      i = consumed.next;
      continue;
    }

    if (!STARTER_CLAUDE_FLAGS.has(arg)) {
      parsed.claudeArgs.push(arg);
      continue;
    }

    if (arg === '--dry-run') parsed.dryRun = true;
    if (arg === '--setup') parsed.setup = true;
    if (arg === '--trace') parsed.trace = true;
    if (arg === '--http-proxy') parsed.httpProxy = true;
    // Same flags as Codex: pre-answer the "Native + Relay / Relay only" question.
    if (arg === '--with-native' || arg === '--relay-only') {
      const mode = arg === '--with-native' ? 'mixed' : 'relay-only';
      if (parsed.codexLaunchMode && parsed.codexLaunchMode !== mode) parsed.error = '--with-native and --relay-only cannot be used together';
      parsed.codexLaunchMode = mode;
    }
    if (arg === '--pool') {
      parsed.claudePool = true;
      parsed.pool = true;
    }
    if (arg === '--help' || arg === '-h') parsed.showHelp = true;
    if (arg === '--version' || arg === '-v') parsed.showVersion = true;
  }

  return parsed;
}

export function rootHelpText(): string {
  return `${pc.bold('relay-ai')} v${VERSION}
Launch AI coding tools with OpenCode Zen / Go or local providers (Groq, Mistral,
OpenAI, Gemini, Ollama, and more).

${pc.bold('Usage:')}
  relay-ai claude [options] [claude-flags]
  relay-ai claude-app [options]
  relay-ai codex [options] [codex-flags]
  relay-ai codex-app [options]
  relay-ai chatgpt [options]
  relay-ai gemini [options] [gemini-flags]
  relay-ai agy [options] [agy-flags]
  relay-ai antigravity [options]
  relay-ai antigravity-ide [options]
  relay-ai server [options]
  relay-ai ui
  relay-ai models
  relay-ai favorites
  relay-ai subagents
  relay-ai providers
  relay-ai --help
  relay-ai --version
  relay-ai --ai              Full reference for AI agents (run this when unsure)
  relay-ai --ai --install    Install or upgrade agent skill when version changed
  relay-ai --ai --install --force  Reinstall skill even if already current

${pc.bold('Root options:')}
  -h, --help       Show this help
  -v, --version    Show version
  --ai             Print the full reference for AI agents
  --ai --install   Install or upgrade the relay-ai agent skill
  --force          Reinstall the agent skill when used with --ai --install

${pc.bold('Commands:')}
  claude      Launch Claude Code — pick a provider from your registry
  models      Manage favorite models for mid-session /model switching (max ${MAX_MODEL_CATALOG})
  pool        Manage Relay Free Pool (experimental); pool --help lists actions and test costs
  favorites   Alias for models
  subagents   Manage the independent Codex SubAgent model catalog (starts empty)
  providers   Add, import, and manage your AI providers
  server      Run a foreground API gateway (OpenCode Zen / Go and local providers)
  codex       Launch OpenAI Codex CLI with registry providers
  gemini      Launch Google Gemini CLI with registry providers
  agy         Launch Antigravity CLI with registry providers
  antigravity Launch Antigravity app with registry providers (macOS)
  antigravity-ide  Launch Antigravity IDE with registry providers (macOS)
  codex-app   Launch ChatGPT desktop app (Codex mode) with registry providers (macOS + Windows + Linux)
  chatgpt     Alias for codex-app
  claude-app  Launch Claude Desktop app with registry providers (macOS + Windows + Linux)

${pc.bold('Binary aliases:')}
  relay       Same CLI as relay-ai (shortest)
  relayai     Same CLI as relay-ai (shorter to type)

${pc.bold('Favorites:')}
  agy, antigravity, and antigravity-ide list the selected launch model at every
  effort level it supports, then your favorites (relay-ai favorites) at three
  effort levels each: medium and the two above it. Up to ${MAX_MODEL_CATALOG} entries.

${pc.bold('Migration:')}
  Bare relay-ai prints this help instead of launching Claude Code.
  Use relay-ai claude for the wizard and launcher.

${pc.bold('Examples:')}
  relay-ai claude
  relay-ai models
  relay-ai providers
  relay-ai codex
  relay-ai gemini
  relay-ai agy
  relay-ai antigravity
  relay-ai antigravity-ide
  relay-ai codex-app
  relay-ai claude-app
  relay-ai server
  relay-ai claude -c
  relay-ai claude --resume abc-123
  relay-ai claude -- --print "hello"`;
}

export function claudeHelpText(): string {
  return `${pc.bold('relay-ai claude')} v${VERSION}
Launch Claude Code with OpenCode Zen, Go, or local providers as the API backend.

${pc.bold('Usage:')}
  relay-ai claude [options] [claude-flags]
  relay-ai claude --help
  relay-ai claude --version

${pc.bold('Options:')}
  --dry-run    Run the wizard but show a preview instead of launching Claude Code
  --setup      Hint: use relay-ai providers to add or manage providers
  --trace      Write debug logs to ~/.relay-ai/logs/ and show errors on exit
  --provider   Boot provider id (skip wizard when paired with --model or in print mode)
  --model      Boot model id (skip wizard when paired with --provider or in print mode)
  --http-proxy Keep your normal Anthropic login and add selected/favorite Relay models
  --with-native  Native + Relay models (skips the first question)
  --relay-only   Relay models only (skips the first question)
  --pool       Launch the shared free-model pool (requires relay-ai pool verify)
  --help       Show this command help
  --version    Show version

${pc.bold('Providers:')}
  Cloud (Zen/Go)  Requires OPENCODE_API_KEY — get one at https://opencode.ai/auth
  Registry        Configure with relay-ai providers add or import (Groq, Mistral,
                  Nvidia, DeepSeek, OpenAI, custom endpoints, etc.).

${pc.bold('Model switching:')}
  Run relay-ai models to save favorites (max ${MAX_MODEL_CATALOG}).
  When favorites exist, launch starts a multi-route proxy and Claude Code /model
  lists your starting model plus favorites for live switching.
  With no favorites, launch uses a single model as before.

${pc.bold('Anthropic + Relay mode:')}
  --http-proxy keeps your normal Anthropic login and models available, then adds
  only the selected model and compatible favorites. The terminal prints the exact
  /model commands for switching; Relay models are not added to Claude's built-in picker.

${pc.bold('Note:')}
  Claude Code may save the launched model to ~/.claude/settings.json.
  Bare claude later can still show that model — reset with claude --model sonnet.

${pc.bold('Examples:')}
  relay-ai claude
  relay-ai claude -c
  relay-ai claude --resume abc-123
  relay-ai claude abc-123
  relay-ai claude --dry-run -c
  relay-ai claude --setup
  relay-ai claude --trace --resume abc-123
  relay-ai claude --provider groq --model llama-3.3-70b-versatile
  relay-ai claude --http-proxy --provider moonshot --model kimi-k3
  relay-ai claude --provider groq --model llama-3.3-70b-versatile -p "review this file"
  relay-ai claude -- --print "hello"
  relay-ai claude -- --dangerously-skip-permissions`;
}

export function serverHelpText(): string {
  return `${pc.bold('relay-ai server')} v${VERSION}
Run a foreground API gateway for registry providers, Zen/Go, or Vertex AI.

${pc.bold('Usage:')}
  relay-ai server
  relay-ai server --quick
  relay-ai server --listen network --password <password>
  relay-ai server --vertex
  relay-ai server --help
  relay-ai server --version

${pc.bold('Options:')}
  --quick, --saved             Start immediately from saved/default settings
  --listen local|network       One-run listen mode override
  --providers all|favorites|id1,id2
                               One-run provider catalog override
  --free-only, --no-free-only  One-run free-model filter override
  --mask-gateway-ids           Mask provider names in Anthropic model ids
  --no-mask-gateway-ids        Keep provider names in Anthropic model ids
  --password <value>           One-run network-mode server password
  --vertex                     Use Claude on Google Vertex AI
  --trace                      Write debug logs to ~/.relay-ai/logs/ and show errors on exit

${pc.bold('Behavior:')}
  Default: interactive wizard for exposed providers, discovery id masking (for
  Claude Desktop / Cowork), optional favorites-only catalog, then listen mode.
  Quick mode skips prompts and uses saved settings. Any one-run option also
  starts without prompts. Non-interactive stdin uses quick mode automatically.
  Network quick mode needs --password, RELAY_AI_SERVER_PASSWORD, or a saved password.
  --vertex: Anthropic-compatible gateway to Claude on Google Vertex AI using
  local gcloud Application Default Credentials (no OpenCode API key).
  Binds to port 17645. Network mode asks for a server password.

${pc.bold('Container / env:')}
  RELAY_AI_HOME               Config + providers directory (default: ~/.relay-ai)
  RELAY_AI_SERVER_PASSWORD    Network-mode gateway password (same as --password)
  OPENCODE_API_KEY            Zen/Go upstream key when those providers are exposed
  RELAY_AI_KEY_<PROVIDER>     Per-provider key override (e.g. RELAY_AI_KEY_GROQ)
  See docs/DOCKER.md for Docker Compose.

${pc.bold('Vertex env:')}
  ANTHROPIC_VERTEX_PROJECT_ID or GOOGLE_CLOUD_PROJECT — your GCP project
  GOOGLE_CLOUD_LOCATION or CLOUD_ML_REGION — region (default: global)
  Optional catalog: ~/.relay-ai/vertex-models.json (see assets/vertex-models.example.json)

${pc.bold('Endpoints:')}
  Anthropic-compatible:  ANTHROPIC_BASE_URL=http://127.0.0.1:17645/anthropic
  OpenAI-compatible:     OPENAI_BASE_URL=http://127.0.0.1:17645/openai/v1
  API key: use anything locally; use the server password in network mode.`;
}

export function modelsHelpText(scope: 'global' | 'codex-subagents' = 'global'): string {
  if (scope === 'codex-subagents') {
    return `${pc.bold('relay-ai subagents')} v${VERSION}
Manage the separate Codex SubAgent model catalog.

${pc.bold('Usage:')}
  relay-ai subagents
  relay-ai subagents --help
  relay-ai subagents --version

${pc.bold('Behavior:')}
  Starts empty and is managed independently from General Favorites.
  Search all models at once or browse models by provider.
  Select one model that Codex uses for every SubAgent in mixed mode.
  The Codex SubAgent is saved to ~/.relay-ai/config.json (max ${CODEX_SUBAGENT_MODEL_CAP}).`;
  }
  return `${pc.bold('relay-ai favorites')} v${VERSION}
Manage favorite models for mid-session switching.

${pc.bold('Usage:')}
  relay-ai favorites
  relay-ai models
  relay-ai favorites --help
  relay-ai favorites --version
  relay-ai subagents

${pc.bold('Behavior:')}
  Opens an interactive manager to add or remove favorites.
  Search all providers at once (paginated results) or browse one provider at a time.
  Pick from Zen, Go, or any provider in your registry.
  Global favorites are saved to ~/.relay-ai/config.json (max ${MAX_MODEL_CATALOG}).
  relay-ai subagents manages the Codex SubAgent (starts empty; does not sync with General Favorites).

${pc.bold('How it works:')}
  Claude/Codex/Gemini/server use the global favorites list. The Codex SubAgent is a
  separate model-only catalog used when Codex mixed mode is enabled.
  Favorites appear in supported /model switch menus.
  relay-ai agy, antigravity, and antigravity-ide use the same favorites. Antigravity
  has no effort control, so each model is listed once per effort level: every level
  for the launch model, three (medium and the two above it) for favorites.

${pc.bold('Examples:')}
  relay-ai favorites
  relay-ai claude    # switch menu active when favorites are set`;
}


export function antigravityCliHelpText(): string {
  return `${pc.bold('relay-ai agy')} v${VERSION}
Launch Antigravity CLI with Relay AI provider registry.

${pc.bold('Usage:')}
  relay-ai agy [options] [agy-flags]
  relay-ai agy --help
  relay-ai agy --version

${pc.bold('Relay options:')}
  --provider <id>    Use a specific provider (skip picker)
  --model <id>       Use a specific model (skip picker)
  --pool             Launch the shared free-model pool (requires relay-ai pool verify)
  --trace            Write debug log to ~/.relay-ai/logs/antigravity-agy-debug.log
  -h, --help         Show this help
  -v, --version      Show version

${pc.bold('How it works:')}
  Starts a local Cloud Code gateway, points agy at it via CLOUD_CODE_URL,
  and injects Relay AI models into Antigravity's native model picker.
  All Cloud Code traffic routes through Relay — no Google Cloud Code upstream.

${pc.bold('Examples:')}
  relay-ai agy
  relay-ai agy --provider zen --model deepseek-v4-flash-free
  relay-ai agy -p "fix this bug"`;
}

export function antigravityIdeHelpText(): string {
  return `${pc.bold('relay-ai antigravity-ide')} v${VERSION}
Launch Antigravity IDE with Relay AI provider registry.

${pc.bold('Usage:')}
  relay-ai antigravity-ide [options]
  relay-ai antigravity-ide --help
  relay-ai antigravity-ide --version

${pc.bold('Relay options:')}
  --provider <id>    Use a specific provider (skip picker)
  --model <id>       Use a specific model (skip picker)
  --pool             Launch the shared free-model pool (requires relay-ai pool verify)
  --use-existing-profile Use existing profile instead of isolated Relay profile
  --restore          Restore normal configuration if previous session crashed
  --trace            Write debug log to ~/.relay-ai/logs/antigravity-ide-debug.log
  -h, --help         Show this help
  -v, --version      Show version

${pc.bold('How it works:')}
  Creates an isolated Relay-managed IDE profile, starts a local Cloud Code
  gateway, and injects Relay AI models into Antigravity's native picker.
  By default, the normal IDE profile is never modified. With --use-existing-profile,
  Relay temporarily applies its catalog to your normal profile and restores on exit.

${pc.bold('Platform:')}
  macOS (Apple Silicon) — other platforms coming after testing.

${pc.bold('Examples:')}
  relay-ai antigravity-ide
  relay-ai antigravity-ide --provider zen --model deepseek-v4-flash-free`;
}

export function antigravityAppHelpText(): string {
  return `${pc.bold('relay-ai antigravity')} v${VERSION}
Launch Antigravity with Relay AI provider registry.

${pc.bold('Usage:')}
  relay-ai antigravity [options]
  relay-ai antigravity --help
  relay-ai antigravity --version

${pc.bold('Relay options:')}
  --provider <id>    Use a specific provider (skip picker)
  --model <id>       Use a specific model (skip picker)
  --pool             Launch the shared free-model pool (requires relay-ai pool verify)
  --trace            Write debug log to ~/.relay-ai/logs/antigravity-app-debug.log
  -h, --help         Show this help
  -v, --version      Show version

${pc.bold('How it works:')}
  Creates an isolated Relay-managed Antigravity profile, starts a local Cloud
  Code gateway, and injects Relay AI models into Antigravity's native picker.
  The normal Antigravity profile is never modified.

${pc.bold('Favorites:')}
  Lists the selected launch model at every effort level it supports, then your
  favorites (relay-ai favorites) at three effort levels each. Up to ${MAX_MODEL_CATALOG} entries.

${pc.bold('Platform:')}
  macOS (Apple Silicon) — other platforms coming after testing.

${pc.bold('Examples:')}
  relay-ai antigravity
  relay-ai antigravity --provider zen --model deepseek-v4-flash-free`;
}

function printHelp(text: string): void {
  console.log(`\n${text}\n`);
}

async function launchClaudeViaCatalog(
  catalogRoutes: ProxyRoute[],
  startingRoute: Pick<ProxyRoute, 'aliasId'>,
  contextWindow: number | undefined,
  trace: boolean,
  claudeArgs: string[],
  autoPool?: ClaudeAutoPool,
): Promise<number> {
  let proxyHandle: ProxyHandle;
  try {
    proxyHandle = await startProxyCatalog(
      catalogRoutes,
      startingRoute.aliasId,
      trace,
      autoPool
        ? { pool: { runtime: autoPool.runtime, displayName: autoPool.displayName, contextWindow: autoPool.contextWindow } }
        : {},
    );
    const catalogSize = catalogRoutes.length + (autoPool ? 1 : 0);
    p.log.info(
      `Switch menu active — proxy on port ${proxyHandle.port} ` +
      pc.dim(`(${catalogSize} model${catalogSize !== 1 ? 's' : ''} in /model)`),
    );
  } catch (err) {
    p.log.error(`Failed to start proxy: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }

  const childEnv = buildChildEnv(
    `http://127.0.0.1:${proxyHandle.port}`,
    startingRoute.aliasId,
    proxyHandle.token,
    proxyHandle.port,
    contextWindow,
    true,
  );

  const debugLogPath = prepareClaudeTraceLog();
  const traceArgs = trace ? ['--debug-file', debugLogPath] : [];
  if (trace) p.log.info(`Debug log: ${debugLogPath}`);

  const exitCode = await launchClaude(
    childEnv,
    claudeCodeClientModelId(startingRoute.aliasId, contextWindow),
    [...traceArgs, ...claudeArgs],
  );
  proxyHandle.close();
  if (trace) printTraceLog(debugLogPath);
  return exitCode;
}

function printDryRun(
  backendName: string,
  modelId: string,
  baseUrl: string,
  modelFormat: ModelFormat,
  claudeArgs: string[],
  conflicts: Array<{ name: string; value: string }>,
  disableExperimentalBetas: boolean,
  npm?: string,
): void {
  console.log('');
  console.log(pc.bold(pc.cyan('  DRY RUN — would execute:')));
  console.log('');

  const claudeCmd = ['claude', '--model', modelId, ...claudeArgs].join(' ');
  console.log(`  ${pc.bold('Command:')}  ${claudeCmd}`);
  console.log(`  ${pc.bold('Backend:')}  ${backendName}`);
  if (modelFormat === 'openai') {
    console.log(`  ${pc.bold('Proxy:')}    would start local SDK adapter proxy ${pc.dim('(Vercel AI SDK)')}`);
    if (npm) console.log(`             ${pc.dim(`npm: ${npm}`)}`);
  }
  console.log('');

  console.log(`  ${pc.bold('Env vars SET:')}`);
  if (modelFormat === 'openai') {
    console.log(`    ANTHROPIC_BASE_URL=http://127.0.0.1:<port>  ${pc.dim('(local proxy)')}`);
  } else {
    console.log(`    ANTHROPIC_BASE_URL=${baseUrl}`);
  }
  console.log(`    ANTHROPIC_API_KEY=<your OPENCODE_API_KEY>`);
  console.log(`    ANTHROPIC_MODEL=${modelId}`);
  if (disableExperimentalBetas) {
    console.log(`    CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS=1  ${pc.dim('(direct upstream — strips beta headers)')}`);
  } else {
    console.log(`    ${pc.dim('(experimental betas enabled — tool search via local proxy)')}`);
  }
  console.log(`    ENABLE_TOOL_SEARCH=true  ${pc.dim('(defer MCP tools like native Claude Code)')}`);
  console.log(`    CLAUDE_CODE_SIMPLE_SYSTEM_PROMPT=0  ${pc.dim('(keep full system prompt on proxy routes)')}`);
  console.log('');

  if (conflicts.length > 0) {
    console.log(`  ${pc.bold('Env vars REMOVED:')}`);
    for (const c of conflicts) {
      console.log(`    ${pc.dim(c.name)}=${pc.dim(c.value)}`);
    }
    console.log('');
  }

  console.log(pc.dim('  (dry run complete — Claude Code was NOT launched)'));
  console.log('');
}

interface FavoritesCommandOptions {
  scope?: 'global' | 'codex-subagents';
}

export async function runModelsCommand(opts: FavoritesCommandOptions = {}): Promise<number> {
  const scope = opts.scope ?? 'global';
  const maxFavorites = scope === 'codex-subagents' ? CODEX_SUBAGENT_MODEL_CAP : MAX_MODEL_CATALOG;
  const scopeName = scope === 'codex-subagents' ? 'Codex SubAgent' : 'Favorite Models';
  const subagentScope = scope === 'codex-subagents';
  const listLabel = subagentScope ? 'Codex SubAgent' : 'favorites';
  const listItemLabel = subagentScope ? 'Codex SubAgent model' : 'favorite';
  const configKey = scope === 'codex-subagents' ? 'codexSubagentModels' : 'favoriteModels';
  relayIntro(scopeName);

  const spinner = p.spinner();
  spinner.start('Loading providers...');

  const catalog = await fetchProviderCatalog();
  spinner.stop('');

  const pickedProviders = providersForPicker(catalog);
  const allProviders = scope === 'codex-subagents'
    ? providersForCodexSubagents(pickedProviders)
    : pickedProviders;
  const favoriteProviders = allProviders.map(provider => ({
    ...provider,
    name: favoriteProviderDisplayName(provider),
  }));

  if (favoriteProviders.length === 0) {
    p.log.warn('No providers found.');
    p.log.info(`${pc.dim('OpenCode Zen/Go is always available. Add providers with ')}${pc.cyan('relay-ai providers')}${pc.dim('.')}`);
    relayOutro('Done');
    return 0;
  }

  // Build a flat name lookup: "providerId:modelId" → display label
  const modelLookup = new Map<string, { modelName: string; providerName: string }>();
  for (const ap of favoriteProviders) {
    for (const m of ap.models) {
      modelLookup.set(`${ap.id}:${m.id}`, { modelName: m.name || m.id, providerName: ap.name });
    }
  }

  const prefs = loadPreferences();
  let favorites = scope === 'codex-subagents'
    ? prefs.codexSubagentModels ?? []
    : prefs.favoriteModels ?? [];
  let favoritesDirty = false;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    type MenuChoice = string;
    const options: Array<{ value: MenuChoice; label: string; hint: string }> = [];

    // One entry per saved favorite; selecting it removes it
    for (let i = 0; i < favorites.length; i++) {
      const fav = favorites[i]!;
      const entry = modelLookup.get(`${fav.providerId}:${fav.modelId}`);
      const label = entry
        ? `${fmtEnabledStar(true)} ${fmtModel(entry.modelName)} ${pc.dim(`(${entry.providerName})`)}`
        : pc.dim(`★ ${fav.modelId} — provider gone`);
      options.push({ value: `fav-${i}`, label, hint: 'select to remove' });
    }

    const atCap = favorites.length >= maxFavorites;
    options.push({
      value: '__add__',
      label: atCap ? pc.dim(`+ Add a model → (limit of ${maxFavorites} reached)`) : pc.cyan('+ Add a model →'),
      hint: atCap
        ? `Remove a ${listItemLabel} first to make room`
        : `${allProviders.length} provider${allProviders.length !== 1 ? 's' : ''} available`,
    });
    options.push({ value: '__done__', label: 'Done', hint: '' });

    const header = favorites.length === 0
      ? `${scopeName} (0/${maxFavorites})`
      : `${scopeName} (${favorites.length}/${maxFavorites}) — select to remove`;

    const choice = await p.select<string>({
      message: header,
      options,
      initialValue: '__done__',
    });

    if (p.isCancel(choice) || choice === '__done__') break;

    if (choice === '__add__') {
      if (atCap) {
        p.log.warn(`Limit of ${maxFavorites} ${subagentScope ? 'Codex SubAgent' : 'favorites'} reached — remove one first.`);
        continue;
      }

      const globalCount = buildGlobalFavoriteIndex(favoriteProviders).length;
      const addPath = await p.select<string>({
        message: subagentScope ? 'Add a Codex SubAgent model' : 'Add a favorite',
        options: [
          {
            value: 'global',
            label: pc.cyan(subagentScope ? 'Search all models' : 'Search all providers'),
                hint: `${globalCount} models · ${favoriteProviders.length} provider${favoriteProviders.length !== 1 ? 's' : ''}`,
          },
          {
            value: 'free',
            label: pc.cyan('Search free models'),
            hint: `${buildGlobalFavoriteIndex(favoriteProviders).filter(e => e.model.isFree || e.model.freeStatus === 'verified_free' || e.model.freeStatus === 'free_provider').length} free/free-access models`,
          },
          {
            value: 'provider',
            label: pc.cyan('Browse by provider →'),
            hint: 'Pick one provider first',
          },
        ],
      });
      if (p.isCancel(addPath)) continue;

      let provider: LocalProvider | undefined;
      let browsedMultiple: LocalProviderModel[] = [];

      if (addPath === 'global') {
        const globalPick = await pickGlobalFavoriteModel(favoriteProviders, favorites, { listLabel });
        if (globalPick === null) continue;
        if (globalPick !== browseByProviderChoice) {
          provider = favoriteProviders.find(ap => ap.id === globalPick.providerId);
          browsedMultiple = [globalPick.model];
        }
      }
      if (addPath === 'free') {
        const globalPick = await pickGlobalFavoriteModel(favoriteProviders, favorites, { freeOnly: true, listLabel });
        if (globalPick === null) continue;
        if (globalPick !== browseByProviderChoice) {
          provider = favoriteProviders.find(ap => ap.id === globalPick.providerId);
          browsedMultiple = [globalPick.model];
        }
      }

      if (browsedMultiple.length === 0) {
        let currentInitialProvider: string | undefined = undefined;
        while (true) {
          const providerOptions = favoriteProviders.map(ap => providerSelectOption(ap));
          const pickedProviderId: string | symbol = await p.select({
            message: 'Which provider?',
            options: providerOptions,
            initialValue: currentInitialProvider,
          });
          if (p.isCancel(pickedProviderId)) break;

          provider = favoriteProviders.find(ap => ap.id === pickedProviderId)!;
          
          let modelsToPick = provider.models;
          if (provider.models.length > MODEL_SEARCH_THRESHOLD) {
            const searchInput = await p.text({
              message: `Search ${provider.name} models (${provider.models.length} available):`,
              placeholder: 'e.g. flash 3.6, claude, llama',
            });
            if (p.isCancel(searchInput)) {
              currentInitialProvider = provider.id;
              continue;
            }
            modelsToPick = filterModelsBySearch(provider.models, String(searchInput));
            if (modelsToPick.length === 0) {
              p.log.warn('No models match — try a different search');
              currentInitialProvider = provider.id;
              continue;
            }
          }

          const options = modelsToPick.map(m => {
            const favorited = isFavorite(favorites, { providerId: provider!.id, modelId: m.id });
            const label = formatModelLabel(m);
            return {
              value: m.id,
              label: fmtModel(label, m.id),
              hint: favorited ? pc.yellow(`★ already in ${listLabel}`) : '',
            };
          });

          const pickedModelIds = await p.multiselect({
            message: `Select models to add from ${provider.name} ${pc.dim('(Space to select, Enter to confirm)')}`,
            options,
            required: false,
          });

          if (p.isCancel(pickedModelIds)) {
            currentInitialProvider = provider.id;
            continue;
          }

          if (pickedModelIds.length === 0) {
            currentInitialProvider = provider.id;
            continue;
          }

          browsedMultiple = modelsToPick.filter(m => (pickedModelIds as string[]).includes(m.id));
          break;
        }
        if (browsedMultiple.length === 0) continue;
      }

      const addedModels: LocalProviderModel[] = [];
      let duplicateCount = 0;
      let limitReached = false;

      for (const model of browsedMultiple) {
        const fav: FavoriteModel = { providerId: provider!.id, modelId: model.id };
        const result = addFavorite(favorites, fav, maxFavorites);
        if (!result.ok) {
          if (result.reason === 'duplicate') {
            duplicateCount++;
          } else {
            limitReached = true;
            break;
          }
        } else {
          favorites = result.list;
          favoritesDirty = true;
          addedModels.push(model);
        }
      }

      if (addedModels.length > 0) {
        if (addedModels.length === 1) {
          const modelName = addedModels[0].name || addedModels[0].id;
          p.log.success(`Added ${modelName} (${provider!.name}) to ${listLabel}.`);
        } else {
          p.log.success(`Added ${addedModels.length} models from ${provider!.name} to ${listLabel}.`);
        }
      }
      if (duplicateCount > 0) {
        p.log.warn(`${duplicateCount} selected model(s) were already in ${listLabel}.`);
      }
      if (limitReached) {
        p.log.warn(`Limit of ${maxFavorites} ${subagentScope ? 'Codex SubAgent' : 'favorites'} reached — some selected models could not be added.`);
      }
    } else if ((choice as string).startsWith('fav-')) {
      const idx = parseInt((choice as string).slice(4), 10);
      const fav = favorites[idx]!;
      const entry = modelLookup.get(`${fav.providerId}:${fav.modelId}`);
      const label = entry ? `${entry.modelName} (${entry.providerName})` : fav.modelId;
      const confirmed = await p.confirm({ message: `Remove ${label} from ${listLabel}?` });
      if (p.isCancel(confirmed) || !confirmed) continue;
      favorites = removeFavorite(favorites, fav);
      favoritesDirty = true;
      p.log.success(`Removed ${label} from ${listLabel}.`);
    }
  }

  if (favoritesDirty) {
    savePreferences({ [configKey]: favorites });
  }

  const summary = subagentScope
    ? favorites.length === 0
      ? 'No Codex SubAgent configured'
      : `${favorites.length} Codex SubAgent model${favorites.length !== 1 ? 's' : ''} saved`
    : favorites.length === 0
      ? 'No favorites saved'
      : `${favorites.length} favorite${favorites.length !== 1 ? 's' : ''} saved`;
  relayOutro(
    summary,
    favorites.length === 0
      ? pc.dim('Launch uses single-model mode')
      : subagentScope
        ? pc.cyan('Codex will use this model for every Relay SubAgent')
        : pc.cyan('/model menu ready on next launch'),
  );
  return 0;
}

export async function runClaudeCommand(parsed: ParsedArgs): Promise<number> {
  const { dryRun, setup, trace, httpProxy, launchProvider, launchModel, codexLaunchMode } = parsed;
  const claudeArgs = normalizeClaudeAgentArgs(parsed.claudeArgs);
  const agentStdout = wantsCleanAgentStdout('claude', claudeArgs);
  setAgentStdoutMode(agentStdout);

  // Prerequisite: claude binary
  const claudePath = findClaudeBinary();
  if (!claudePath) {
    console.error(pc.red('\nError: claude binary not found on PATH.\n'));
    console.error('Install Claude Code:');
    console.error('  npm install -g @anthropic-ai/claude-code\n');
    return 1;
  }

  const claudePoolWithNative = Boolean(parsed.claudePool && (httpProxy || codexLaunchMode === 'mixed'));
  if (parsed.claudePool && !claudePoolWithNative) {
    const pool = parseFreePool(loadPreferences().freePool);
    if (pool.members.length === 0) {
      console.error(pc.red('No free pool members. Add one with: relay-ai pool add <provider-account> <model>'));
      return 1;
    }
    const fresh = pool.receipts.filter(receipt => receiptInForce(receipt, Date.now()));
    if (fresh.length === 0) {
      console.error(pc.red('No verified free pool members. Run: relay-ai pool verify'));
      return 1;
    }
    const entry = poolCatalogEntry(pool, pool.receipts, 'claude');
    if (!entry) {
      console.error(pc.red('No verified free pool member is currently Claude-compatible. Run: relay-ai pool verify'));
      return 1;
    }
    if (dryRun) {
      console.log('Free pool mode: ' + pool.members.length + ' member(s), ' + fresh.length + ' verified receipt(s).');
      console.log('Would launch Claude Code against ' + entry.id + ' with a ' + entry.context_window + '-token window.');
      return 0;
    }
    let poolSession: ReturnType<typeof acquireClaudePoolSessionLock>;
    try {
      poolSession = acquireClaudePoolSessionLock();
    } catch (err) {
      console.error(pc.red('Could not reserve this Claude pool session: ' + (err instanceof Error ? err.message : String(err))));
      return 1;
    }
    if (!poolSession.ok) {
      if (poolSession.reason === 'unreadable') {
        console.error(pc.red('The Claude pool session lock is unreadable. Remove ' + getClaudePoolSessionLockPath() + ' and retry.'));
      } else {
        console.error(pc.yellow('Another relay-ai claude --pool session is running (pid ' + poolSession.pid + ').'));
      }
      return 1;
    }
    try {
      let providers: Awaited<ReturnType<typeof fetchProviderCatalog>>;
      try {
        providers = await fetchProviderCatalog();
      } catch (err) {
        console.error(pc.red(String(err instanceof Error ? err.message : err)));
        return 1;
      }
      const health = new PoolHealthStore();
      await warnDisabledPoolMembers(providers, pool, health);
      const runtime = new ClaudePoolRuntime(pool, (body, signal, sessionId, onSkip) => prepareClaudePoolRoutes({
        pool, providers, receipts: pool.receipts, body, signal, sessionId, health, onSkip,
      }));
      let handle: ProxyHandle;
      try {
        handle = await startProxyCatalog([], CLAUDE_POOL_MODEL_ID, trace, {
          pool: { runtime, displayName: entry.display_name, contextWindow: entry.context_window },
        });
      } catch (err) {
        p.log.error('Failed to start free pool proxy: ' + (err instanceof Error ? err.message : String(err)));
        return 1;
      }
      try {
        const childEnv = buildChildEnv(
          'http://127.0.0.1:' + handle.port, CLAUDE_POOL_MODEL_ID, handle.token,
          handle.port, entry.context_window, true,
        );
        const debugLogPath = prepareClaudeTraceLog();
        const traceArgs = trace ? ['--debug-file', debugLogPath] : [];
        if (trace) p.log.info('Debug log: ' + debugLogPath);
        if (!agentStdout) {
          p.log.info('Free pool mode - ' + pool.members.length + ' member(s), ' + fresh.length + ' verified receipt(s).');
          p.log.info('Proxy on port ' + handle.port);
        }
        const exitCode = await launchClaude(
          childEnv,
          claudeCodeClientModelId(CLAUDE_POOL_MODEL_ID, entry.context_window),
          [...traceArgs, ...claudeArgs],
        );
        if (trace) printTraceLog(debugLogPath);
        return exitCode;
      } finally {
        handle.close();
      }
    } finally {
      poolSession.release();
    }
  }

  const prefs = dryRun ? {} as ReturnType<typeof loadPreferences> : loadPreferences();
  const conflicts = detectConflicts();

  let favorites = dryRun ? [] : (prefs.favoriteModels ?? []);
  const httpProxyOnly = Boolean((httpProxy && !launchProvider && !launchModel) || claudePoolWithNative);
  const launchPlan = httpProxyOnly
    ? { skip: true, target: null }
    : planLaunchWizard({
        explicit: { providerId: launchProvider, modelId: launchModel },
        childArgs: claudeArgs,
        agent: 'claude',
        prefs,
      });
  if (launchPlan.error) {
    console.error(pc.red(`\nError: ${launchPlan.error}\n`));
    return 1;
  }
  let switchMenuActive = favorites.length > 0 && !launchPlan.skip;

  // Without a resolved target (boot flags / print-mode prefs) or the http-proxy
  // bypass, the launch would open the interactive wizard. Bail early with a
  // friendly message when there is no TTY, instead of crashing inside clack with
  // an opaque ERR_TTY_INIT_FAILED. Mirrors the guard in codex.ts.
  if (!launchAllowsNonTty(launchPlan, httpProxyOnly) && !process.stdin.isTTY) {
    console.error(
      pc.red(
        'relay-ai claude requires an interactive terminal (or use --provider and --model for non-interactive launch).',
      ),
    );
    return 1;
  }

  if (!agentStdout) relayIntro('Claude Code');

  if (setup && !dryRun && !agentStdout) {
    p.log.info('Provider setup now lives in relay-ai providers — opening that next is recommended.');
  }

  if (!httpProxyOnly && !dryRun && await needsFirstRunSetup()) {
    const firstRun = await runFirstRunWizard(trace);
    if (firstRun === 'cancel') return 0;
  }

  let catalog: Awaited<ReturnType<typeof fetchProviderCatalog>>;
  if (agentStdout) {
    try {
      catalog = await fetchProviderCatalog();
    } catch (err) {
      console.error(pc.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
  } else {
    const catalogSpinner = p.spinner();
    catalogSpinner.start('Loading your providers...');
    try {
      catalog = await fetchProviderCatalog();
    } catch (err) {
      catalogSpinner.stop('');
      console.error(pc.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
    catalogSpinner.stop('');
  }

  const allProviders = providersForTarget(providersForPicker(catalog), 'claude');
  if (allProviders.length === 0 && !httpProxyOnly) {
    p.log.warn('No providers available.');
    p.log.info(pc.dim('Run relay-ai providers add or import to get started.'));
    return 0;
  }

  // Relay Free Pool joins every supported Claude launch when the pool is
  // enabled (or explicitly requested via --pool) and at least one member has
  // fresh, servable Claude evidence.
  const autoPool = dryRun || (parsed.claudePool && !claudePoolWithNative)
    ? undefined
    : prepareClaudeAutoPool(prefs, catalog, Date.now(), { force: claudePoolWithNative });
  if (autoPool) await warnDisabledPoolMembers(catalog, autoPool.pool);
  if (autoPool) switchMenuActive = true;

  const runTransparentProxy = async (selected?: FavoriteModel, startOnPool = false): Promise<number> => {
    if (startOnPool && !autoPool) {
      console.error(pc.red('No verified free pool member is currently Claude-compatible. Run: relay-ai pool verify'));
      return 1;
    }
    if (dryRun) {
      console.log('');
      console.log(pc.bold(pc.cyan('  DRY RUN — would keep Anthropic and add Relay models:')));
      console.log('');
      console.log(`  ${pc.bold('Anthropic:')} normal Claude Code login and models`);
      console.log(`  ${pc.bold('Selected:')}  ${startOnPool ? autoPool!.displayName : selected ? `${selected.providerId} / ${selected.modelId}` : '(none)'}`);
      console.log(`  ${pc.bold('Favorites:')} ${favorites.length} saved`);
      console.log('');
      console.log(pc.dim('  (dry run complete — Claude Code was NOT launched)'));
      console.log('');
      return 0;
    }

    const debugLogPath = prepareClaudeTraceLog();
    const traceArgs = trace ? ['--debug-file', debugLogPath] : [];
    if (trace && !agentStdout) p.log.info(`Debug log: ${debugLogPath}`);
    try {
      const result = await launchClaudeWithHttpProxy({
        providers: catalog,
        favorites,
        selected,
        baseEnv: process.env,
        claudeArgs: [...traceArgs, ...claudeArgs],
        debug: trace,
        pool: autoPool
          ? { runtime: autoPool.runtime, displayName: autoPool.displayName, contextWindow: autoPool.contextWindow }
          : undefined,
        startOnPool,
        onProxyReady: proxy => {
          if (agentStdout) return;
          const count = proxy.handle.modelIds.length;
          p.log.info(
            count === 0
              ? 'Secure Anthropic passthrough ready; no compatible Relay models were added.'
              : `Secure Anthropic passthrough ready with ${count} Relay model${count === 1 ? '' : 's'}.`,
          );
          for (const modelId of proxy.handle.modelIds) p.log.message(pc.dim(`  /model ${modelId}`));
        },
      });
      if (!agentStdout && result.proxy.loaded.unavailable.length > 0) {
        p.log.warn(
          `${result.proxy.loaded.unavailable.length} favorite${result.proxy.loaded.unavailable.length === 1 ? '' : 's'} unavailable or missing credentials.`,
        );
      }
      if (!agentStdout && result.proxy.loaded.unsupported.length > 0) {
        p.log.warn(
          `${result.proxy.loaded.unsupported.length} incompatible favorite${result.proxy.loaded.unsupported.length === 1 ? '' : 's'} skipped.`,
        );
      }
      if (trace) printTraceLog(debugLogPath);
      return result.exitCode;
    } catch (error) {
      p.log.error(
        `Could not start secure Anthropic + Relay mode: ${error instanceof Error ? error.message : String(error)}`,
      );
      return 1;
    }
  };

  if (httpProxyOnly) return runTransparentProxy(undefined, claudePoolWithNative);

  // Same first question as Codex/ChatGPT. Skipped for --http-proxy, --with-native/--relay-only, or an explicit provider/model.
  let launchMode: 'mixed' | 'relay-only' = httpProxy ? 'mixed' : codexLaunchMode ?? 'relay-only';
  if (!httpProxy && !launchPlan.skip && codexLaunchMode === undefined) {
    const picked = await pickLaunchMode('Claude');
    if (!picked) return 0;
    launchMode = picked;
    if (!dryRun) savePreferences({ lastClaudeTransparentMode: picked === 'mixed' });
  }

  const providerOptions = allProviders.map(lp => providerSelectOption(lp));

  if (favorites.length > 0) {
    providerOptions.unshift({
      value: '__favorites__',
      label: '⭐ Favorites Catalog',
      hint: `${favorites.length} saved favorites`,
    });
  }

  // Relay Free Pool as the session's starting model: right under Favorites Catalog, only when the pool
  // is enabled and at least one member has fresh Claude evidence (autoPool is undefined otherwise).
  if (autoPool) {
    providerOptions.splice(favorites.length > 0 ? 1 : 0, 0, {
      value: '__pool__',
      label: '🏊 Relay Free Pool',
      hint: 'experimental · starts on the pool, falls back across your free models',
    });
  }

  const initialProvider =
    prefs.lastProvider && providerOptions.some(o => o.value === prefs.lastProvider)
      ? prefs.lastProvider
      : providerOptions[0]!.value;

  let activeProvider: LocalProvider;
  let selectedModel: LocalProviderModel;

  if (launchPlan.skip && launchPlan.target) {
    const resolved = findProviderAndModel(allProviders, launchPlan.target);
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
    if (!dryRun) recordLaunchSelection('claude', activeProvider.id, selectedModel.id, prefs);
  } else {
    let currentInitialProvider = initialProvider;
    while (true) {
      const chosen = await p.select<string>({
        message: 'Which provider?',
        options: providerOptions,
        initialValue: currentInitialProvider,
      });

      if (p.isCancel(chosen)) {
        p.cancel('Cancelled.');
        return 0;
      }

      const providerChoice = chosen as string;

      if (providerChoice === '__pool__' && autoPool) {
        if (launchMode === 'mixed') {
          return runTransparentProxy(undefined, true);
        }
        const resolvePoolFavorite = makeRouteResolver(catalog.length > 0 ? catalog : null);
        const favoriteRoutes = favorites
          .map(fav => resolvePoolFavorite(fav.providerId, fav.modelId))
          .filter((route): route is ProxyRoute => route !== undefined)
          .slice(0, MAX_MODEL_CATALOG - 1);
        if (dryRun) {
          console.log('');
          console.log(pc.bold(pc.cyan('  DRY RUN — would execute (Relay Free Pool start):')));
          console.log('');
          console.log(`  ${pc.bold('Starting model:')} ${autoPool.displayName}`);
          console.log(`  ${pc.bold('/model catalog:')} ${favoriteRoutes.length + 1} model(s)`);
          console.log('');
          console.log(pc.dim('  (dry run complete — Claude Code was NOT launched)'));
          console.log('');
          return 0;
        }
        return launchClaudeViaCatalog(
          favoriteRoutes,
          { aliasId: CLAUDE_POOL_MODEL_ID },
          autoPool.contextWindow,
          trace,
          claudeArgs,
          autoPool,
        );
      }

      if (providerChoice === '__favorites__') {
        const favStart = await pickFavoriteStartModel(
          allProviders,
          favorites,
          'claude',
          prefs,
          async () => {
            const fresh = providersForTarget(providersForPicker(await fetchProviderCatalog()), 'claude');
            for (const lp of allProviders) {
              const loaded = fresh.find(f => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          },
        );
        if (favStart === 'back') {
          currentInitialProvider = '__favorites__';
          continue;
        }
        if (!favStart) {
          p.log.warn('No saved favorites are currently available.');
          return 0;
        }
        activeProvider = favStart.provider;
        selectedModel = favStart.model;
        if (!dryRun) recordLaunchSelection('claude', activeProvider.id, selectedModel.id, prefs);
        break;
      } else {
        activeProvider = allProviders.find(lp => lp.id === providerChoice)!;
        const pickerProvider = activeProvider;
        const pickedModelResult = await pickLocalModel(activeProvider, conflicts, prefs, pickerRefresh(pickerProvider, async () =>
          providersForTarget(providersForPicker(await fetchProviderCatalog()), 'claude').find(lp => lp.id === pickerProvider.id)));
        if (pickedModelResult === 'back') {
          currentInitialProvider = activeProvider.id;
          continue;
        }
        if (!pickedModelResult) return 0;
        selectedModel = pickedModelResult;

        if (!dryRun) recordLaunchSelection('claude', activeProvider.id, selectedModel.id, prefs);
        break;
      }
    }
  }

  if (activeProvider.launchAllModels) {
    favorites = activeProvider.models.map(model => ({ providerId: activeProvider.id, modelId: model.id }));
    switchMenuActive = true;
  }

  let useHttpProxy = Boolean(httpProxy);
  if (!httpProxy && launchMode === 'mixed') {
    if (supportsClaudeTransparentMode(selectedModel)) {
      useHttpProxy = true;
    } else {
      p.log.info(`${selectedModel.customDisplayName || selectedModel.name || selectedModel.id} can't run alongside your normal Claude models, so this launch uses Relay models only.`);
    }
  }

  if (useHttpProxy) {
    return runTransparentProxy({
      providerId: activeProvider.id,
      modelId: selectedModel.id,
    });
  }

  // Claude Code only gets 1M for confirmed 1M+ windows; estimated sizes are capped at 200K.
  const claudeContextWindow = claudeCodeContextWindow(selectedModel);
  const localProviders = catalog.length > 0 ? catalog : null;
  if (switchMenuActive) {
    const resolveRoute = makeRouteResolver(
      localProviders,
    );
    const startingRoute = resolveRoute(activeProvider.id, selectedModel.id) ?? null;
    if (!startingRoute) {
      p.log.error('Could not resolve a proxy route for the selected model.');
      return 1;
    }
    const { routes: catalogRoutes, droppedFavorites } = buildCatalogRoutes(startingRoute, favorites, resolveRoute);
    if (droppedFavorites.length > 0) {
      p.log.warn(
        `Skipping ${droppedFavorites.length} favorite${droppedFavorites.length === 1 ? '' : 's'} `
        + 'that are no longer available in /model',
      );
    }

    if (dryRun) {
      const endpoint = selectedModel.baseUrl ?? selectedModel.completionsUrl ?? '(unknown)';
      console.log('');
      console.log(pc.bold(pc.cyan('  DRY RUN — would execute (switch-menu mode):')));
      console.log('');
      console.log(`  ${pc.bold('Provider:')}      ${activeProvider.name}`);
      console.log(`  ${pc.bold('Starting model:')} ${selectedModel.id}`);
      console.log(`  ${pc.bold('Endpoint:')}      ${endpoint}`);
      console.log(`  ${pc.bold('/model catalog:')} ${catalogRoutes.length} model(s)`);
      catalogRoutes.forEach(r => console.log(`    ${pc.dim(r.displayName)}`));
      console.log('');
      console.log(pc.dim('  (dry run complete — Claude Code was NOT launched)'));
      console.log('');
      return 0;
    }

    return launchClaudeViaCatalog(
      catalogRoutes,
      startingRoute,
      claudeContextWindow,
      trace,
      claudeArgs,
      autoPool,
    );
  }

  // ── Single-model path ──

  if (dryRun) {
    const formatDesc = selectedModel.modelFormat === 'anthropic'
      ? 'direct passthrough'
      : 'via SDK adapter proxy';
    const endpoint = selectedModel.modelFormat === 'anthropic'
      ? (selectedModel.baseUrl ?? '(unknown)')
      : (selectedModel.npm ?? 'SDK');
    console.log('');
    console.log(pc.bold(pc.cyan('  DRY RUN — would execute:')));
    console.log('');
    console.log(`  ${pc.bold('Provider:')}  ${activeProvider.name}`);
    console.log(`  ${pc.bold('Model:')}     ${selectedModel.id}`);
    console.log(`  ${pc.bold('Format:')}    ${selectedModel.modelFormat} (${formatDesc})`);
    console.log(`  ${pc.bold(selectedModel.modelFormat === 'anthropic' ? 'Endpoint:' : 'SDK npm:')} ${endpoint}`);
    console.log(`  ${pc.bold('Key:')}       ${activeProvider.name} provider key`);
    console.log('');
    console.log(pc.dim('  (dry run complete — Claude Code was NOT launched)'));
    console.log('');
    return 0;
  }

  const launchApiKey = await resolveLocalProviderApiKey(activeProvider);
  if (!launchApiKey?.trim()) {
    p.log.error(
      `No credential found for ${activeProvider.name}. Add a key with relay-ai providers or set OPENCODE_API_KEY.`,
    );
    return 1;
  }

  let proxyHandle: ProxyHandle | null = null;
  let childEnv: NodeJS.ProcessEnv;
  let launchClaudeModelId = claudeCodeClientModelId(selectedModel.id, claudeContextWindow);

  const isAntigravityOAuth = isProviderKind(activeProvider.id, 'antigravity') && activeProvider.authType === 'oauth';
  const isOAuthAnthropic = selectedModel.modelFormat === 'anthropic' && activeProvider.authType === 'oauth' && !isAntigravityOAuth;

  // Free Pool present: any single-model launch becomes a two-model catalog so
  // /model offers both the launched model and Relay Free Pool. The route is the
  // same one the ordinary single-model launch would have built.
  const poolStartRoute = autoPool ? localModelToRoute(activeProvider, selectedModel) : null;
  if (autoPool && !poolStartRoute) {
    p.log.warn('Relay Free Pool skipped for this launch: the selected model has no proxy route.');
  }
  if (autoPool && poolStartRoute) {
    try {
      proxyHandle = await startProxyCatalog([poolStartRoute], poolStartRoute.aliasId, trace, {
        pool: { runtime: autoPool.runtime, displayName: autoPool.displayName, contextWindow: autoPool.contextWindow },
      });
      if (!isAgentStdoutMode()) {
        p.log.info(`Relay Free Pool added to the catalog (proxy port ${proxyHandle.port}).`);
      }
    } catch (err) {
      p.log.error(`Failed to start catalog proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    launchClaudeModelId = poolStartRoute.aliasId;
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      poolStartRoute.aliasId,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow,
      true,
    );
  } else if (isAntigravityOAuth) {
    // Cloud Code Assist — proxy translates Anthropic → Assist format.
    try {
      proxyHandle = await startProxy(
        ANTIGRAVITY_BASE_URLS[0],
        selectedModel.id,
        trace,
        claudeContextWindow,
        {
          providerId: activeProvider.id,
          authType: 'oauth',
          providerData: activeProvider.providerData,
          modelFormat: 'cloud-code',
        },
        launchApiKey,
      );
      if (!isAgentStdoutMode()) p.log.info(`Cloud Code proxy started on port ${proxyHandle.port}`);
    } catch (err) {
      p.log.error(`Failed to start Cloud Code proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow,
    );
  } else if (isOAuthAnthropic) {
    // Claude Code OAuth — proxy injects compatibility metadata and Bearer auth.
    try {
      proxyHandle = await startProxy(
        selectedModel.baseUrl ?? 'https://api.anthropic.com',
        selectedModel.id,
        trace,
        claudeContextWindow,
        {
          providerId: activeProvider.id,
          authType: 'oauth',
          oauthAccountId: activeProvider.oauthAccountId,
          providerData: activeProvider.providerData,
          modelFormat: 'anthropic',
        },
        launchApiKey,
      );
      if (!isAgentStdoutMode()) p.log.info(`OAuth proxy started on port ${proxyHandle.port}`);
    } catch (err) {
      p.log.error(`Failed to start OAuth proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow,
    );
  } else if (selectedModel.modelFormat === 'anthropic' && activeProvider.id.startsWith('custom-')) {
    // Custom Claude-style gateways: go through Relay's pass-through, which sends the key both as
    // x-api-key and Bearer (some gateways accept only Bearer) plus the
    // endpoint's custom headers. A direct launch would send x-api-key only and drop those headers.
    try {
      proxyHandle = await startProxy(
        selectedModel.baseUrl!,
        selectedModel.id,
        trace,
        claudeContextWindow,
        {
          providerId: activeProvider.id,
          authType: 'api',
          modelFormat: 'anthropic',
          upstreamModelId: selectedModel.upstreamModelId,
          headers: activeProvider.headers,
        },
        launchApiKey,
      );
      if (!isAgentStdoutMode()) p.log.info(`Relay proxy started on port ${proxyHandle.port}`);
    } catch (err) {
      p.log.error(`Failed to start proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow,
    );
  } else if (selectedModel.modelFormat === 'anthropic') {
    childEnv = buildChildEnv(
      selectedModel.baseUrl!,
      selectedModel.id,
      launchApiKey,
      undefined,
      claudeContextWindow,
    );
  } else {
    try {
      proxyHandle = await startProxy(
        selectedModel.completionsUrl ?? '',
        selectedModel.id,
        trace,
        claudeContextWindow,
        {
          npm: selectedModel.npm,
          baseURL: selectedModel.apiBaseUrl,
          upstreamModelId: selectedModel.upstreamModelId,
          providerId: activeProvider.id,
          authType: activeProvider.authType,
          oauthAccountId: activeProvider.oauthAccountId,
          supportedParameters: selectedModel.supportedParameters,
          reasoning: selectedModel.reasoning,
          interleavedReasoningField: selectedModel.interleavedReasoningField,
          reasoningEffortLevels: selectedModel.reasoningEffortLevels,
          reasoningEffortConflict: selectedModel.reasoningEffortConflict,
          useResponsesLite: selectedModel.useResponsesLite,
          preferWebSockets: selectedModel.preferWebSockets,
          refreshToken: providerRefreshToken(activeProvider.id, activeProvider.authType, activeProvider.authRef),
          headers: activeProvider.headers,
        },
        launchApiKey,
      );
      if (!isAgentStdoutMode()) {
        p.log.info(
          `SDK adapter proxy started on port ${proxyHandle.port}` +
          (selectedModel.npm ? pc.dim(` (${selectedModel.npm})`) : ''),
        );
      }
    } catch (err) {
      p.log.error(`Failed to start SDK adapter proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow,
    );
  }

  if (selectedModel.modelFormat === 'anthropic' && !isOAuthAnthropic) {
    childEnv['CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS'] = '1';
  }

  const debugLogPath = prepareClaudeTraceLog();
  const traceArgs = trace ? ['--debug-file', debugLogPath] : [];
  if (trace) p.log.info(`Debug log: ${debugLogPath}`);

  const exitCode = await launchClaude(
    childEnv,
    launchClaudeModelId,
    [...traceArgs, ...claudeArgs],
  );
  proxyHandle?.close();
  if (trace) printTraceLog(debugLogPath);
  return exitCode;
}

export async function main(args: string[] = process.argv.slice(2)): Promise<number> {
  const parsed = parseArgs(args);

  // Opt-in (providers trust-certs / UI checkbox): trust the OS certificate store
  // before anything connects. A failure here must never block launching.
  if (getTrustSystemCertificates() && !parsed.dryRun) applySystemCaTrust();

  if (process.stdout.isTTY) {
    const update = await checkForUpdates();
    if (update.updateAvailable && update.latestVersion) {
      console.log(`\n${formatUpdateNotification(update.currentVersion, update.latestVersion)}\n`);
    }
  }

  if (parsed.error) {
    console.error(pc.red(`\nError: ${parsed.error}\n`));
    printHelp(rootHelpText());
    return 1;
  }

  // Only spend a network fetch when the cache is actually stale (>24h). A fresh
  // bundled/user cache serves fine offline, and --dry-run must not write.
  if (shouldRefreshModelsDev(parsed) && !parsed.dryRun && isModelsDevCacheStale(loadModelsDevCache())) {
    refreshModelsDevCacheAsync();
  }

  if (parsed.command === 'root') {
    if (parsed.showAi) {
      if (parsed.aiInstall) {
        return printAiInstallResult(installAiDoc({ force: parsed.aiInstallForce }));
      }
      console.log(generateAiDoc());
      return 0;
    }
    if (parsed.showVersion) {
      console.log(VERSION);
    } else {
      printHelp(rootHelpText());
    }
    return 0;
  }

  if (parsed.command === 'server') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      printHelp(serverHelpText());
      return 0;
    }
    return runServerCommand({
      vertex: parsed.vertex,
      quick: parsed.serverQuick,
      listenMode: parsed.serverListenMode,
      providersMode: parsed.serverProvidersMode,
      providerIds: parsed.serverProviderIds,
      freeOnly: parsed.serverFreeOnly,
      maskGatewayIds: parsed.serverMaskGatewayIds,
      password: parsed.serverPassword,
      trace: parsed.trace,
    });
  }

  if (parsed.command === 'ui') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(`Usage: relay-ai ui [stop] [--trace] [--server]

Open the settings UI in your browser. If a Relay UI is already running (for example the
one started next to a tool launch), this opens your browser on it instead of starting
another. Tool launches keep a Relay UI running in the background without opening a
browser; set RELAY_AI_NO_UI=1 to skip that.

Commands:
  relay-ai ui stop   Shut down any running Relay UI server

Options:
  --server   Admin UI for Docker / always-on gateway (hides Apps & Launch and Antigravity;
             binds 0.0.0.0, port RELAY_AI_UI_PORT or 8787, no browser open)
  --trace    Write debug logs under ~/.relay-ai/logs/`);
      return 0;
    }
    if (parsed.uiAction === 'stop') {
      const { stopUiServer } = await import('./ui-command.js');
      const result = await stopUiServer();
      if (result.stopped) {
        console.log(`\n  ${pc.green('✓')} ${result.message}\n`);
        return 0;
      }
      console.log(`\n  ${pc.dim(result.message)}\n`);
      return 0;
    }
    const { runUiCommand } = await import('./ui-command.js');
    return runUiCommand({ trace: parsed.trace, serverMode: parsed.uiServerMode, background: parsed.uiBackground });
  }

  if (parsed.command === 'pool') {
    const { poolHelpText, runPoolCommand } = await import('./pool/command.js');
    if (parsed.showHelp) { printHelp(poolHelpText); return 0; }
    return await runPoolCommand(parsed.claudeArgs);
  }

  if (parsed.command === 'models') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      printHelp(modelsHelpText(parsed.modelCatalogScope === 'codex-subagents' ? 'codex-subagents' : 'global'));
      return 0;
    }
    if (parsed.favoritesAgy) {
      p.log.info('Antigravity now uses your general favorites — `--agy` is no longer needed.');
    }
    return runModelsCommand({ scope: parsed.modelCatalogScope ?? 'global' });
  }

  if (parsed.command === 'providers') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      printHelp(providersHelpText());
      return 0;
    }
    if (parsed.trace) {
      process.env.RELAY_AI_TRACE = '1';
      const providerTraceLogPath = prepareProviderTraceLog();
      try {
        return await runProvidersCommand(parsed.claudeArgs);
      } finally {
        printTraceLog(providerTraceLogPath);
      }
    }
    return runProvidersCommand(parsed.claudeArgs);
  }

  if (isToolLaunch(parsed)) {
    const { announceBackgroundUi, shouldEnsureBackgroundUi } = await import('./ui-background.js');
    if (shouldEnsureBackgroundUi({ dryRun: parsed.dryRun })) await announceBackgroundUi();
  }

  if (parsed.command === 'codex-app') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(codexAppHelpText());
      return 0;
    }
    if (parsed.codexUsageUnlock) {
      console.error(pc.yellow('--codex-usage-unlock is no longer needed and is ignored. On macOS, Windows and Linux, Native + Relay (--with-native) keeps Relay models usable automatically when your ChatGPT plan runs out.'));
    }
    return runCodexAppCommand(parsed.claudeArgs, {
      vertex: parsed.vertex, launchProvider: parsed.launchProvider, launchModel: parsed.launchModel,
      codexLaunchMode: parsed.codexLaunchMode, assumeYes: parsed.assumeYes, pool: parsed.pool,
      threadUnloadDelaySecs: parsed.codexAppThreadUnloadDelaySecs,
      setThreadUnloadDelaySecs: parsed.setCodexAppThreadUnloadDelaySecs,
    });
  }

  if (parsed.command === 'claude-app') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(claudeAppHelpText());
      return 0;
    }
    return runClaudeAppCommand(parsed.claudeArgs, { launchProvider: parsed.launchProvider, launchModel: parsed.launchModel, pool: parsed.pool });
  }

  if (parsed.command === 'codex') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(codexHelpText());
      return 0;
    }
    return runCodexCommand(parsed.claudeArgs, parsed.trace, {
      launchProvider: parsed.launchProvider,
      launchModel: parsed.launchModel,
      vertex: parsed.vertex,
      codexLaunchMode: parsed.codexLaunchMode,
      pool: parsed.codexPool,
    });
  }

  if (parsed.command === 'gemini') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(geminiHelpText());
      return 0;
    }
    return runGeminiCommand(parsed.claudeArgs, parsed.trace, {
      launchProvider: parsed.launchProvider,
      launchModel: parsed.launchModel,
      pool: parsed.pool,
    });
  }

  if (parsed.command === 'agy') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(antigravityCliHelpText());
      return 0;
    }
    return runAgyCommand(parsed.claudeArgs, parsed.trace, {
      launchProvider: parsed.launchProvider,
      launchModel: parsed.launchModel,
      pool: parsed.pool,
    });
  }

  if (parsed.command === 'antigravity') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(antigravityAppHelpText());
      return 0;
    }
    return runAntigravityAppCommand(parsed.claudeArgs, parsed.trace, {
      launchProvider: parsed.launchProvider,
      launchModel: parsed.launchModel,
      pool: parsed.pool,
    });
  }

  if (parsed.command === 'antigravity-ide') {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(antigravityIdeHelpText());
      return 0;
    }
    return runAntigravityIdeCommand(parsed.claudeArgs, parsed.trace, {
      launchProvider: parsed.launchProvider,
      launchModel: parsed.launchModel,
      pool: parsed.pool,
      useExistingProfile: parsed.useExistingProfile,
      restore: parsed.restore,
    });
  }

  if (parsed.showVersion) {
    console.log(VERSION);
    return 0;
  }
  if (parsed.showHelp) {
    printHelp(claudeHelpText());
    return 0;
  }

  return runClaudeCommand(parsed);
}

const TOOL_LAUNCH_COMMANDS = new Set<ParsedArgs['command']>([
  'claude', 'claude-app', 'codex', 'codex-app', 'gemini', 'agy', 'antigravity', 'antigravity-ide',
]);

/** A real tool launch (not help, version or `--restore`) gets the Relay UI running beside it. */
export function isToolLaunch(parsed: ParsedArgs): boolean {
  return TOOL_LAUNCH_COMMANDS.has(parsed.command)
    && parsed.setCodexAppThreadUnloadDelaySecs === undefined
    && !parsed.showHelp
    && !parsed.showVersion
    && !parsed.claudeArgs.includes('--restore')
    && !parsed.restore;
}

/** Background catalog refresh is useful for real launches, but recovery/help
 * commands must be able to finish without leaving a Windows network handle
 * alive during Node shutdown. */
export function shouldRefreshModelsDev(parsed: ParsedArgs): boolean {
  return !parsed.showVersion
    && parsed.setCodexAppThreadUnloadDelaySecs === undefined
    && !parsed.showAi
    && !parsed.showHelp
    && !parsed.claudeArgs.includes('--restore');
}

function isCliEntryPoint(): boolean {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(fileURLToPath(import.meta.url)) === realpathSync(process.argv[1]);
  } catch {
    return false;
  }
}

if (isCliEntryPoint()) {
  main().then((exitCode) => {
    gracefulExit(exitCode);
  }).catch((err: unknown) => {
    if (err === Symbol.for('clack:cancel')) {
      gracefulExit(0);
      return;
    }
    console.error(pc.red('\nUnexpected error:'), err);
    gracefulExit(1);
  });
}

/**
 * Set the exit code and let the event loop drain naturally instead of calling
 * process.exit() immediately. On Windows, process.exit() force-tears-down
 * libuv handles that may still be mid-cleanup (stdin listeners from
 * @clack/prompts, native keyring module), triggering:
 *   Assertion failed: !(handle->flags & UV_HANDLE_CLOSING), file src\win\async.c
 * A safety-net timer (unref'd, so it won't keep the process alive) forces
 * exit if something lingers.
 */
function gracefulExit(code: number): void {
  process.exitCode = code;
  setTimeout(() => process.exit(code), 500).unref();
}
