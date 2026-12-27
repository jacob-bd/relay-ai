#!/usr/bin/env node
import {
  CLAUDE_POOL_MODEL_ID,
  ClaudePoolRuntime,
  GENERIC_SSE_KEEPALIVE,
  addFavorite,
  addProviderFromTemplate,
  aliasModelId,
  anthropicMessagesEndpoint,
  anthropicModelsEndpoint,
  authenticateProvider,
  buildCatalogRoutes,
  buildHttpProxyRoutes,
  buildVertexRuntimeConfig,
  checkForUpdates,
  claudeAppSupported,
  codexAppInstallHint,
  codexAppSupported,
  createGatewayModelCatalog,
  darwinMainExecutableCandidates,
  estimateAnthropicInputTokens,
  favoriteProviderDisplayName,
  findBinaryOnPath,
  findEmbeddedCodexBinary,
  fmtCommand,
  fmtContextWindow,
  fmtCount,
  fmtEnabledStar,
  fmtModel,
  fmtProvider,
  fmtProviderBracket,
  fmtUrl,
  forceQuitCodexApp,
  formatAnthropicModelEntry,
  formatAnthropicModelList,
  formatUpdateNotification,
  getRelayAccountUsage,
  httpProxyModelId,
  isClaudeAppRunning,
  isCodexAppRunning,
  isFavorite,
  launchOrRestartClaudeApp,
  launchOrRestartCodexApp,
  linuxLaunchEnv,
  localModelToRoute,
  logActiveModel,
  logConnected,
  logProxy,
  makeRouteResolver,
  modelSelectOption,
  navOption,
  openCodexApp,
  prepareClaudeAutoPool,
  prepareClaudePoolRoutes,
  printApiKeyPanel,
  printCloudProviderPanel,
  printDryRunPanel,
  printEnvConflictPanel,
  printImportConflictPanel,
  printPanel,
  printProviderDetailPanel,
  printWelcomePanel,
  providerAuthHelpText,
  providerSelectOption,
  quitClaudeAppGracefully,
  quitCodexAppGracefully,
  readOAuthAccountLabel,
  readRelayAccountUsage,
  relayIntro,
  relayOutro,
  removeFavorite,
  runServerCommand,
  startPoolSseKeepalive,
  startPoolWsKeepalive,
  startProxy,
  startProxyCatalog,
  startServer,
  supportsClaudeTransparentMode,
  upstreamModelId,
  waitForCodexAppQuit,
  windowsMainExecutableCandidates
} from "./chunk-7KQJHWNM.js";
import {
  extractApiKey,
  readBody,
  sendJson,
  warnDisabledPoolMembers
} from "./chunk-GOL7FHHR.js";
import {
  printUiUrlLast
} from "./chunk-4BVKM3FX.js";
import "./chunk-K3VLZXMD.js";
import {
  TRUST_SYSTEM_CERTS_NOTICE,
  UNTRUSTED_CERTIFICATE_CODE,
  addCustomEndpointProvider,
  addOpencodeCloudFromApiKey,
  applySystemCaTrust,
  checkVertexModelAccess,
  customEndpointKind,
  endpointModelTimeoutMs,
  fetchAnthropicModels,
  fetchTemplateModels,
  filterVertexModelsByAccess,
  isSystemCaActive,
  isSystemCaSupported,
  refreshAllProviderModels,
  refreshProviderModels,
  refreshProviderModelsBatch,
  removeProviderFromRegistry,
  renameProvider,
  resolveModelSource,
  revertSystemCaTrust,
  setContextWindowOverride,
  setModelDisplayNameOverride,
  toggleProviderEnabled,
  updateCustomEndpointProvider,
  zenRegistryStub
} from "./chunk-EPNSVYXT.js";
import {
  CODEX_APP_AUTO_COMPACT_RATIO,
  CODEX_APP_PROVIDER_ID,
  COMPACTION_SUMMARY_INSTRUCTION,
  CodexPoolRuntime,
  DEFAULT_POOL_LIMITS,
  FREE_POOL_MODEL_ID,
  FREE_POOL_PROVIDER_ID,
  POOL_MAX_TOOLS,
  PREVIEW_PROXY_PORT,
  PoolAttemptError,
  RELAY_POOL_MODEL_ID,
  RELAY_POOL_PROVIDER_ID,
  appendCompactionInstruction,
  buildAppCatalogFile,
  buildCatalogFile,
  buildCodexAppRootConfig,
  catalogEntryFromModel,
  charsPerToken,
  codexAppModelSlug,
  codexPoolCatalogEntry,
  codexPoolCatalogModel,
  collectSummaryText,
  conversationKey,
  createRelayPoolModel,
  decodeCompactionContent,
  dispatchFreePool,
  estimateInputItemChars,
  estimateResponsesBodyChars,
  estimateValueChars,
  formatCodexModelLabel,
  formatRelayUsage,
  generateCompactionResponse,
  generateResponsesResponse,
  lazyPoolRoute,
  liftAdditionalToolsInput,
  loadPoolState,
  makeCompactionItem,
  newResponseId,
  noteModelFamily,
  overflowError,
  parseCodexAppModelSlug,
  parseContextOverflow,
  parseImageTooLarge,
  parseImageUnsupported,
  poolCatalogEntry,
  poolOutputCap,
  poolRequestFitsWindow,
  prepareCodexPoolRoutes,
  recordUsageCalibration,
  renderMultiAgentV2Feature,
  sdkPoolRoute,
  serializeCatalog,
  servableMembers,
  streamCompactionResponse,
  streamResponsesResponse,
  supportsMultiAgentV2,
  translateResponsesRequest,
  writeResponsesCreated,
  writeResponsesErrorStream
} from "./chunk-5YQQDM6F.js";
import {
  PoolHealthStore,
  buildAntigravityRoutes,
  buildImportProviderList,
  buildListExperimentsResponse,
  buildListModelConfigsResponse,
  cachedModelToLocal,
  describePoolFailure,
  effortLabel,
  evaluateAgySwitchCompatibility,
  favoriteEffortLevels,
  fetchProviderCatalog,
  formatRegistryAuthLabel,
  injectRelayModels,
  isOAuthImportProvider,
  launchModelsForProvider,
  listCredentialSkippedProviders,
  meetsContextFloor,
  oauthAuthRef,
  poolAccountScope,
  poolEndpointScope,
  poolErrorDetail,
  poolRouteMember,
  processAlive,
  providerRefreshToken,
  providersForCodexSubagents,
  providersForPicker,
  providersForTarget,
  recordPoolActivity,
  resolveLocalProviderApiKey,
  resolveProvidersForDisplay,
  resolveRelayCatalogSlots,
  retryPoolFailure,
  routableModelsForTarget,
  toOAuthRegistryId
} from "./chunk-KJDVNA3L.js";
import {
  effectiveProviderBaseUrl,
  isLikelyPlaceholderKey,
  resolveProviderTemplate,
  resolveRefreshCredential,
  syntheticTemplate
} from "./chunk-QXNCSBTI.js";
import {
  addManualModel,
  removeManualModel
} from "./chunk-RLHKYQ35.js";
import "./chunk-RB6YDBRM.js";
import {
  validateCustomEndpointUrl
} from "./chunk-5HGLQHX6.js";
import {
  normalizeToolSchemaForNpm
} from "./chunk-UR4QFFSQ.js";
import {
  EFFORT_RANK,
  MODEL_DISPLAY_NAME_MAX_LENGTH,
  OPENCODE_SESSION_HEADER,
  VERTEX_ANTHROPIC_PROVIDER_ID,
  addVertexModelEntry,
  appendCodexBodyDump,
  applyClaudeCodeOAuthIdentity,
  contextWindowError,
  createLanguageModel,
  currentPoolReceipt,
  deepMergeProviderOptions,
  effortProviderOptions,
  extractConversationId,
  formatUpstreamError,
  formatUpstreamErrorTrace,
  generateTextStreamingIfRequired,
  getAgentProviderModels,
  getAntigravityDebugLogPath,
  getAppPathOverride,
  getClaudeDebugLogPath,
  getCodexProxyDebugLogPath,
  getGeminiProxyDebugLogPath,
  getModelDisplayNameOverride,
  getProviderModels,
  getProxyDebugLogPath,
  getReasoningCapabilities,
  getTrustSystemCertificates,
  isFreeStatus,
  isModelsDevCacheStale,
  isValidProviderId,
  isVertexAnthropicProvider,
  isVertexAnthropicRegistered,
  loadModelsDevCache,
  loadPreferences,
  loadRegistry,
  localIsoTimestamp,
  localTimestamp,
  makeTraceLogger,
  maxToolsForNpm,
  migrateLegacyCloudProviders,
  modelIdError,
  normalizeModelDisplayName,
  openCodeGoHeaders,
  parseFreePool,
  poolEndpointRevision,
  poolFreeStatus,
  prepareClaudeTraceLog,
  prepareProviderTraceLog,
  printTraceLog,
  receiptInForce,
  recordLaunchSelection,
  refreshModelsDevCacheAsync,
  removeVertexModelEntries,
  resetCodexBodyDumpLog,
  runCodexCommand,
  runCodexCommandSync,
  savePreferences,
  saveRegistry,
  serializeToolResultContent,
  setTrustSystemCertificates,
  shouldHideModel,
  silenceSdkWarnings,
  stripToolUseIdSuffix,
  supportsManualModels,
  thinkingProviderOptions,
  uniqueProviderName,
  upstreamHttpStatus,
  validateProviderName,
  vertexAnthropicCachedModels,
  vertexModelDisplayName,
  withAnthropicThinkingDisplay,
  writeSecureLogLine
} from "./chunk-D5VXHRU4.js";
import {
  ANTIGRAVITY_BASE_URLS,
  ANTIGRAVITY_USER_AGENT,
  BACKENDS,
  CODEX_RESPONSES_LITE_VERSION,
  CODEX_RESPONSES_LITE_WS_URL,
  CODEX_RESPONSES_WEBSOCKETS_BETA,
  CODEX_SUBAGENT_MODEL_CAP,
  CONFLICTING_ENV_VARS,
  GLOBAL_OPENCODE_KEYRING_ACCOUNT,
  MAX_MODEL_CATALOG,
  VERSION,
  VERTEX_ANTHROPIC_NPM,
  buildAntigravityChildEnv,
  buildChildEnv,
  claudeCodeClientModelId,
  claudeCodeContextWindow,
  detectConflicts,
  isProviderKind,
  isSecretServiceAvailable,
  migrateGlobalOpencodeCredential,
  oauthCredentialToKeychainJson,
  preferredRelayCredentialAuthRef,
  providerKind,
  readFromCredentialStore,
  readGlobalOpencodeCredential,
  readOpencodeAuthFile,
  readStoredOAuthCredential,
  readStoredProviderCredential,
  resolveApiKey,
  resolveContextWindow,
  resolveProviderCredential,
  routeLookupIds,
  saveProviderCredential,
  saveToCredentialStore,
  supportsAdditionalOAuthAccounts,
  supportsNativeOAuth
} from "./chunk-6MKWHYFM.js";
import {
  filterTemplates,
  getTemplateById,
  init_provider_templates,
  listAccountTemplates,
  listAddableTemplates,
  listSupportedTemplates,
  listVisibleOAuthTemplates,
  supportsAdditionalApiAccounts
} from "./chunk-YXIZAIDM.js";
import {
  DEFAULT_VERTEX_MODELS,
  hasApplicationDefaultCredentials,
  hasCustomVertexModels,
  loadVertexModelEntries,
  resetVertexModelEntries,
  resolveVertexProject,
  saveVertexModelEntries
} from "./chunk-W32XKRNU.js";
import {
  getAppHome,
  getConfigPath,
  getLogsPath,
  getProvidersPath
} from "./chunk-XEH2JMTL.js";
import "./chunk-JIDIH7DS.js";

// src/cli.ts
import pc11 from "picocolors";
import * as p16 from "@clack/prompts";
import { realpathSync } from "fs";
import { fileURLToPath } from "url";

// src/launch.ts
import { execSync } from "child_process";
import spawn from "cross-spawn";
import { existsSync as existsSync2, appendFileSync } from "fs";
import { homedir as homedir2 } from "os";
import { join as join2 } from "path";

// src/claude-settings-cleanup.ts
import { existsSync, readFileSync, renameSync, writeFileSync } from "fs";
import { homedir } from "os";
import { join } from "path";
function isRelayAliasModel(value) {
  return typeof value === "string" && (/^anthropic-[^_\s]+__/.test(value) || /^claude-pool(?:\[1m\])?$/i.test(value));
}
function claudeSettingsPath(env = process.env) {
  const dir = env["CLAUDE_CONFIG_DIR"] || join(homedir(), ".claude");
  return join(dir, "settings.json");
}
function readSettings(path3) {
  try {
    if (!existsSync(path3)) return void 0;
    const parsed = JSON.parse(readFileSync(path3, "utf8"));
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : void 0;
  } catch {
    return void 0;
  }
}
function snapshotClaudeModel(env = process.env) {
  const path3 = claudeSettingsPath(env);
  const settings = readSettings(path3);
  const hadModel = !!settings && "model" in settings;
  return { path: path3, hadModel, ...hadModel ? { model: settings["model"] } : {} };
}
function restoreClaudeModel(snapshot) {
  try {
    const settings = readSettings(snapshot.path);
    if (!settings || !isRelayAliasModel(settings["model"])) return false;
    if (snapshot.hadModel && !isRelayAliasModel(snapshot.model)) {
      settings["model"] = snapshot.model;
    } else {
      delete settings["model"];
    }
    const tmp = `${snapshot.path}.relay-tmp`;
    writeFileSync(tmp, `${JSON.stringify(settings, null, 2)}
`, { mode: 384 });
    renameSync(tmp, snapshot.path);
    return true;
  } catch {
    return false;
  }
}

// src/launch.ts
var isWindows = process.platform === "win32";
var FALLBACK_PATHS = isWindows ? [
  join2(process.env["APPDATA"] ?? homedir2(), "npm", "claude.cmd"),
  join2(process.env["APPDATA"] ?? homedir2(), "npm", "claude"),
  join2(homedir2(), "AppData", "Roaming", "npm", "claude.cmd")
] : [
  join2(homedir2(), ".local", "bin", "claude"),
  join2(homedir2(), ".npm", "bin", "claude"),
  "/usr/local/bin/claude",
  "/opt/homebrew/bin/claude"
];
function findClaudeBinary() {
  const override = getAppPathOverride("claude");
  if (override) return existsSync2(override) ? override : null;
  return findBinaryOnPath("claude", FALLBACK_PATHS);
}
function buildClaudeArgs(model, extraArgs) {
  return model ? ["--model", model, ...extraArgs] : [...extraArgs];
}
function launchClaude(env, model, extraArgs) {
  printUiUrlLast();
  return new Promise((resolve2) => {
    const claudePath = findClaudeBinary();
    const args = buildClaudeArgs(model, extraArgs);
    const debugFileIdx = extraArgs.indexOf("--debug-file");
    const debugLogPath = debugFileIdx !== -1 && extraArgs[debugFileIdx + 1] ? extraArgs[debugFileIdx + 1] : void 0;
    const originalStdoutWrite = process.stdout.write;
    const originalStderrWrite = process.stderr.write;
    const muteWrite = (chunk, encoding, callback) => {
      if (typeof encoding === "function") {
        callback = encoding;
      }
      if (debugLogPath) {
        try {
          const str = typeof chunk === "string" ? chunk : new TextDecoder().decode(chunk);
          appendFileSync(debugLogPath, `[parent] ${str}`);
        } catch {
        }
      }
      if (callback) callback();
      return true;
    };
    process.stdout.write = muteWrite;
    process.stderr.write = muteWrite;
    const restore = () => {
      process.stdout.write = originalStdoutWrite;
      process.stderr.write = originalStderrWrite;
    };
    const modelSnapshot = snapshotClaudeModel(env);
    const child = spawn(claudePath, args, {
      stdio: "inherit",
      env
    });
    const forward = (signal) => {
      child.kill(signal);
    };
    const onSigint = () => forward("SIGINT");
    const onSigterm = () => forward("SIGTERM");
    const onSighup = () => forward("SIGHUP");
    const cleanup = () => {
      restore();
      restoreClaudeModel(modelSnapshot);
      process.off("SIGINT", onSigint);
      process.off("SIGTERM", onSigterm);
      process.off("SIGHUP", onSighup);
    };
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    process.once("SIGHUP", onSighup);
    child.on("exit", (code) => {
      cleanup();
      resolve2(code ?? 0);
    });
    child.on("error", (err) => {
      cleanup();
      resolve2(1);
    });
  });
}

// src/first-run.ts
import pc from "picocolors";
import * as p2 from "@clack/prompts";

// src/opencode-serve.ts
import { execSync as execSync2, spawn as spawn2 } from "child_process";
import { randomBytes } from "crypto";
import { existsSync as existsSync3 } from "fs";
import { homedir as homedir3 } from "os";
import { join as join3 } from "path";
var isWindows2 = process.platform === "win32";
var OPENCODE_FALLBACK_PATHS = isWindows2 ? [
  join3(process.env["APPDATA"] ?? homedir3(), "npm", "opencode.cmd"),
  join3(process.env["APPDATA"] ?? homedir3(), "npm", "opencode"),
  join3(homedir3(), "AppData", "Roaming", "npm", "opencode.cmd")
] : [
  join3(homedir3(), ".opencode", "bin", "opencode"),
  join3(homedir3(), ".local", "bin", "opencode"),
  join3(homedir3(), ".npm", "bin", "opencode"),
  "/usr/local/bin/opencode",
  "/opt/homebrew/bin/opencode"
];
function findOpencodeBinary() {
  try {
    const result = execSync2(isWindows2 ? "where.exe opencode" : "which opencode", {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"]
    });
    const lines = result.trim().split("\n").map((l) => l.trim()).filter(Boolean);
    const path3 = (isWindows2 ? lines.find((l) => l.toLowerCase().endsWith(".cmd")) : null) ?? lines[0];
    if (path3) return path3;
  } catch {
  }
  for (const path3 of OPENCODE_FALLBACK_PATHS) {
    if (existsSync3(path3)) return path3;
  }
  return null;
}
function parseOpencodeServerBanner(output) {
  const v1 = /opencode server listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(output);
  if (v1?.[1]) return { generation: "v1", url: v1[1] };
  const v2 = /(?:^|\n)\s*server listening on (http:\/\/127\.0\.0\.1:\d+)/.exec(output);
  if (v2?.[1]) return { generation: "v2", url: v2[1] };
  return null;
}
function v2SdkPackage(packageName, baseUrl) {
  if (packageName.startsWith("aisdk:")) return packageName.slice("aisdk:".length);
  if (!packageName.startsWith("@opencode/ai/providers/")) return packageName;
  const provider = packageName.slice("@opencode/ai/providers/".length);
  const packages = {
    anthropic: "@ai-sdk/anthropic",
    "anthropic-compatible": "@ai-sdk/anthropic",
    openai: "@ai-sdk/openai",
    "openai-compatible": "@ai-sdk/openai-compatible",
    google: "@ai-sdk/google",
    "google-vertex": "@ai-sdk/google-vertex",
    xai: "@ai-sdk/xai",
    azure: "@ai-sdk/azure",
    "amazon-bedrock": "@ai-sdk/amazon-bedrock",
    openrouter: "@openrouter/ai-sdk-provider"
  };
  return packages[provider] ?? (baseUrl ? "@ai-sdk/openai-compatible" : "");
}
function normalizeV2Providers(models, integrations, providers, env = process.env) {
  const providerById = /* @__PURE__ */ new Map();
  for (const value of providers) {
    if (!value || typeof value !== "object") continue;
    const provider = value;
    if (provider.id) providerById.set(provider.id, provider);
  }
  const v2Models = models.filter((value) => !!value && typeof value === "object");
  const result = [];
  for (const value of integrations) {
    if (!value || typeof value !== "object") continue;
    const integration = value;
    if (!integration.id || !integration.connections?.length) continue;
    const provider = providerById.get(integration.id);
    const rawModels = {};
    for (const model of v2Models) {
      if (model.providerID !== integration.id || !model.id) continue;
      if (model.enabled === false || model.status === "deprecated") continue;
      const settings = { ...provider?.settings ?? {}, ...model.settings ?? {} };
      const baseUrl = typeof settings["baseURL"] === "string" ? settings["baseURL"] : void 0;
      const packageName = v2SdkPackage(model.package ?? provider?.package ?? "", baseUrl);
      if (!packageName) continue;
      const cost = model.cost?.[0];
      rawModels[model.id] = {
        id: model.id,
        name: model.name,
        family: model.family,
        api: {
          id: model.modelID ?? model.id,
          npm: packageName,
          url: baseUrl
        },
        cost: cost && typeof cost.input === "number" && typeof cost.output === "number" ? {
          input: cost.input,
          output: cost.output,
          cache_read: cost.cache?.read,
          cache_write: cost.cache?.write
        } : void 0,
        limit: model.limit
      };
    }
    if (Object.keys(rawModels).length === 0) continue;
    const envConnection = integration.connections.find((connection) => connection.type === "env" && connection.name);
    result.push({
      id: integration.id,
      name: integration.name ?? integration.id,
      key: envConnection?.name ? env[envConnection.name] : void 0,
      configured: true,
      models: rawModels
    });
  }
  return result;
}
async function fetchV2Data(url, authHeader) {
  const response = await fetch(url, { headers: { authorization: authHeader } });
  if (!response.ok) return null;
  const body = await response.json();
  return body.data ?? null;
}
async function fetchRawOpencodeProviders() {
  const binary = findOpencodeBinary();
  if (!binary) return null;
  return new Promise((resolve2) => {
    let child = null;
    let settled = false;
    const TIMEOUT_MS = 15e3;
    const password3 = randomBytes(24).toString("hex");
    const authHeader = `Basic ${Buffer.from(`opencode:${password3}`).toString("base64")}`;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      try {
        child?.kill();
      } catch {
      }
      resolve2(value);
    };
    const timer = setTimeout(() => {
      finish(null);
    }, TIMEOUT_MS);
    try {
      child = isWindows2 ? spawn2("cmd.exe", ["/c", binary, "serve", "--port", "0"], {
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, OPENCODE_SERVER_PASSWORD: password3 }
      }) : spawn2(binary, ["serve", "--port", "0"], {
        stdio: ["pipe", "pipe", "pipe"],
        env: { ...process.env, OPENCODE_SERVER_PASSWORD: password3 }
      });
    } catch {
      finish(null);
      return;
    }
    let portFound = false;
    let stdoutBuf = "";
    const onData = (chunk) => {
      if (portFound) return;
      stdoutBuf += chunk.toString();
      const banner = parseOpencodeServerBanner(stdoutBuf);
      if (!banner) return;
      portFound = true;
      if (banner.generation === "v1") {
        fetch(`${banner.url}/config/providers`, { headers: { authorization: authHeader } }).then((res) => res.json()).then((data) => {
          const raw = data.providers;
          finish(Array.isArray(raw) ? raw : null);
        }).catch(() => finish(null));
        return;
      }
      void (async () => {
        try {
          const integrations = await fetchV2Data(`${banner.url}/api/integration`, authHeader);
          const models = await fetchV2Data(`${banner.url}/api/model`, authHeader);
          if (!Array.isArray(integrations) || !Array.isArray(models)) {
            finish(null);
            return;
          }
          const connectedIds = integrations.filter((value) => !!value && typeof value === "object").filter((integration) => !!integration.id && !!integration.connections?.length).map((integration) => integration.id);
          const providerValues = await Promise.all(connectedIds.map(
            (id) => fetchV2Data(`${banner.url}/api/provider/${encodeURIComponent(id)}`, authHeader)
          ));
          finish(normalizeV2Providers(models, integrations, providerValues.filter((value) => value !== null)));
        } catch {
          finish(null);
        }
      })();
    };
    child.stdout?.on("data", onData);
    child.stderr?.on("data", onData);
    child.on("error", () => {
      finish(null);
    });
    child.on("exit", () => {
      if (!settled) finish(null);
    });
  });
}

// src/registry/convert.ts
function modelToCached(model) {
  return {
    id: model.id,
    name: model.name,
    upstreamModelId: model.upstreamModelId,
    family: model.family,
    brand: model.brand,
    contextWindow: model.contextWindow,
    cost: model.cost,
    isFree: model.isFree,
    freeStatus: model.freeStatus,
    modelFormat: model.modelFormat,
    npm: model.npm,
    apiUrl: model.apiBaseUrl,
    supportedParameters: model.supportedParameters,
    reasoning: model.reasoning,
    interleavedReasoningField: model.interleavedReasoningField,
    useResponsesLite: model.useResponsesLite,
    preferWebSockets: model.preferWebSockets
  };
}
function localProviderToRegistry(provider, opts) {
  if (!isValidProviderId(provider.id)) return null;
  if (provider.models.length === 0) return null;
  const first = provider.models[0];
  const apiUrl = (first.apiBaseUrl ?? first.baseUrl)?.trim();
  const authType = opts?.authType ?? "api";
  return {
    id: provider.id,
    templateId: opts?.templateId ?? provider.id,
    name: provider.name,
    enabled: true,
    authRef: opts?.authRef ?? `keyring:provider:${provider.id}`,
    authType,
    api: {
      npm: first.npm,
      ...apiUrl ? { url: apiUrl } : {}
    },
    addedAt: localIsoTimestamp(),
    modelsCache: {
      fetchedAt: localIsoTimestamp(),
      models: provider.models.map(modelToCached)
    }
  };
}

// src/registry/validate-import-key.ts
function reject(reason, detail) {
  return { canImport: false, reason, detail };
}
async function validateImportKey(lp, entry) {
  if (entry.authType === "oauth") {
    return { canImport: true };
  }
  const key = lp.apiKey?.trim() ?? "";
  if (!key) {
    return reject("invalid-key", "No API key in OpenCode config.");
  }
  const source = resolveModelSource(entry);
  if (source === "manual-only") {
    return reject(
      "untested-manual",
      "Provider uses gcloud/AWS/Azure auth \u2014 configure via OpenCode env auth, not API key import."
    );
  }
  if (source === "zen-go-api") {
    return { canImport: true };
  }
  const placeholder = isLikelyPlaceholderKey(key);
  const npm = entry.api.npm ?? lp.models[0]?.npm ?? "@ai-sdk/openai-compatible";
  const catalogTemplate = resolveProviderTemplate(entry);
  const baseUrl = effectiveProviderBaseUrl(entry, catalogTemplate);
  if (!baseUrl) {
    if (placeholder) {
      return reject(
        "placeholder-key",
        "OpenCode has a placeholder key and no API URL \u2014 provider not imported."
      );
    }
    return reject("invalid-key", "No API base URL \u2014 cannot verify key.");
  }
  let safeBaseUrl = baseUrl;
  const configuredUrl = entry.api.url?.trim();
  const templateDefault = catalogTemplate?.defaultBaseUrl?.trim();
  if (configuredUrl && configuredUrl !== templateDefault) {
    const urlCheck = await validateCustomEndpointUrl(baseUrl, {
      allowInsecureLocal: catalogTemplate?.apiKeyOptional === true
    });
    if (!urlCheck.ok || !urlCheck.normalizedUrl) {
      return reject("invalid-key", `${urlCheck.error ?? "Invalid API base URL."} ${urlCheck.hint ?? ""}`.trim());
    }
    safeBaseUrl = urlCheck.normalizedUrl;
  }
  const timeoutMs = endpointModelTimeoutMs(catalogTemplate?.id ?? "custom-openai", safeBaseUrl);
  if (npm === "@ai-sdk/anthropic") {
    const result2 = await fetchAnthropicModels(safeBaseUrl, key, entry.api.headers, timeoutMs);
    if (result2.error) {
      return reject(
        placeholder ? "placeholder-key" : "invalid-key",
        placeholder ? "OpenCode has a placeholder key \u2014 API rejected it; provider not imported." : result2.error
      );
    }
    return { canImport: true };
  }
  const template = catalogTemplate ?? syntheticTemplate(entry, safeBaseUrl);
  const result = await fetchTemplateModels(template, key, safeBaseUrl, entry.api.headers, timeoutMs);
  if (result.error) {
    return reject(
      placeholder ? "placeholder-key" : "invalid-key",
      placeholder ? "OpenCode has a placeholder key \u2014 API rejected it; provider not imported." : result.error
    );
  }
  return { canImport: true };
}

// src/registry/import-opencode.ts
async function saveProviderKey(provider) {
  if (!provider.apiKey?.trim()) return false;
  return saveProviderCredential(`keyring:provider:${provider.id}`, provider.apiKey);
}
async function saveOAuthKey(providerId, oauth) {
  const cred = oauth.oauthByProviderId.get(providerId);
  if (!cred) return false;
  return saveProviderCredential(oauthAuthRef(providerId), oauthCredentialToKeychainJson(cred));
}
function importValidationSkipReason(reason) {
  if (reason === "untested-manual") return "manual-only";
  if (reason === "placeholder-key") return "placeholder-key";
  if (reason === "invalid-key") return "invalid-key";
  return "no-api-key";
}
async function keyHint(providerId, authRef, opts) {
  if (opts?.oauth) return "Signed in via OAuth (OpenCode)";
  const fromStore = await resolveProviderCredential(providerId, authRef);
  const key = fromStore ?? opts?.fallbackKey ?? "";
  if (!key) return "no key";
  if (key.length <= 5) return "\xB7\xB7\xB7\xB7" + key;
  return "\xB7\xB7\xB7\xB7" + key.slice(-5);
}
async function importFromOpencode(options = {}) {
  const raw = await fetchRawOpencodeProviders();
  if (raw === null) {
    return {
      imported: [],
      skipped: [],
      keysSkipped: [],
      keysSaved: 0,
      oauthImported: 0,
      error: "OpenCode CLI not found or failed to start. Install from https://opencode.ai"
    };
  }
  const authFile = readOpencodeAuthFile();
  const authEntries = authFile?.entries ?? {};
  const { providers: fetched, oauth } = buildImportProviderList(raw, authEntries);
  const registry = loadRegistry();
  migrateLegacyCloudProviders(registry);
  const imported = [];
  const skipped = [];
  const keysSkipped = [];
  let keysSaved = 0;
  let oauthImported = 0;
  const importedIds = /* @__PURE__ */ new Set();
  for (const lp of fetched) {
    if (!lp.models.length) {
      skipped.push({ id: lp.id, name: lp.name, reason: "no-models" });
      continue;
    }
    const isOAuth = isOAuthImportProvider(lp.id, oauth);
    const entry = localProviderToRegistry(lp, isOAuth ? { authType: "oauth", authRef: oauthAuthRef(lp.id) } : void 0);
    if (!entry) {
      skipped.push({
        id: lp.id,
        name: lp.name,
        reason: isValidProviderId(lp.id) ? "convert-failed" : "invalid-id"
      });
      continue;
    }
    const keyCheck = await validateImportKey(lp, entry);
    if (!keyCheck.canImport) {
      skipped.push({
        id: lp.id,
        name: lp.name,
        reason: importValidationSkipReason(keyCheck.reason)
      });
      if (keyCheck.detail) {
        keysSkipped.push({
          id: lp.id,
          name: lp.name,
          reason: keyCheck.reason ?? "invalid-key",
          detail: keyCheck.detail
        });
      }
      continue;
    }
    const existingIdx = registry.providers.findIndex((p17) => p17.id === entry.id);
    const existing = existingIdx >= 0 ? registry.providers[existingIdx] : void 0;
    if (existing && options.resolveConflict) {
      const choice = await options.resolveConflict({
        existing,
        incoming: entry,
        incomingProvider: lp,
        existingKeyHint: await keyHint(existing.id, existing.authRef, { oauth: existing.authType === "oauth" }),
        incomingKeyHint: await keyHint(entry.id, entry.authRef, {
          fallbackKey: lp.apiKey,
          oauth: isOAuth
        })
      });
      if (choice === "skip") {
        skipped.push({ id: lp.id, name: lp.name, reason: "user-skipped" });
        continue;
      }
      if (choice === "keep") {
        skipped.push({ id: lp.id, name: lp.name, reason: "conflict-kept" });
        continue;
      }
    }
    const saved = isOAuth ? await saveOAuthKey(lp.id, oauth) : await saveProviderKey(lp);
    if (!saved) {
      skipped.push({ id: lp.id, name: lp.name, reason: "credential-save-failed" });
      continue;
    }
    if (existing?.nameCustomized) {
      entry.name = existing.name;
      entry.nameCustomized = true;
    } else {
      const unique = uniqueProviderName(registry.providers, entry.name, entry.id);
      if (unique !== entry.name) {
        entry.name = unique;
        entry.nameCustomized = true;
      }
    }
    if (existingIdx >= 0) {
      registry.providers[existingIdx] = { ...entry, addedAt: registry.providers[existingIdx].addedAt, manualModels: registry.providers[existingIdx].manualModels };
    } else {
      registry.providers.push(entry);
    }
    imported.push(entry);
    importedIds.add(lp.id);
    keysSaved += 1;
    if (isOAuth) oauthImported += 1;
  }
  const alreadyReportedIds = new Set(skipped.map((s) => s.id));
  const registryProviderIds = new Set(registry.providers.map((p17) => p17.id));
  for (const provider of listCredentialSkippedProviders(
    raw,
    authEntries,
    importedIds,
    alreadyReportedIds,
    registryProviderIds
  )) {
    skipped.push({ id: provider.id, name: provider.name, reason: provider.reason });
  }
  registry.importedAt = localIsoTimestamp();
  saveRegistry(registry);
  return {
    imported,
    skipped,
    keysSkipped,
    keysSaved,
    oauthImported,
    authFileWarning: authFile?.permissionWarning
  };
}

// src/key-setup.ts
import * as p from "@clack/prompts";
import { appendFileSync as appendFileSync2, readFileSync as readFileSync2, existsSync as existsSync4 } from "fs";
import { homedir as homedir4 } from "os";
import { spawnSync } from "child_process";
function detectShellProfile() {
  const shell = process.env["SHELL"] ?? "";
  if (process.platform === "darwin") {
    if (shell.includes("zsh")) return { display: "~/.zshrc", path: `${homedir4()}/.zshrc` };
    if (shell.includes("bash")) return { display: "~/.bash_profile", path: `${homedir4()}/.bash_profile` };
    return { display: "~/.profile", path: `${homedir4()}/.profile` };
  }
  if (process.platform === "linux") {
    if (shell.includes("zsh")) return { display: "~/.zshrc", path: `${homedir4()}/.zshrc` };
    if (shell.includes("bash")) return { display: "~/.bashrc", path: `${homedir4()}/.bashrc` };
    return { display: "~/.profile", path: `${homedir4()}/.profile` };
  }
  if (shell.includes("bash")) return { display: "~/.bashrc", path: `${homedir4()}/.bashrc` };
  return { display: "~/.profile", path: `${homedir4()}/.profile` };
}
async function resolveOrCollectApiKey(simulate = false, trace = false) {
  if (!simulate) {
    const existing = resolveApiKey();
    if (existing) return existing;
  }
  const isMac = process.platform === "darwin";
  const isWindows6 = process.platform === "win32";
  const isLinux = process.platform === "linux";
  if (simulate) {
    printDryRunPanel();
  }
  if (!simulate) {
    const keyDiag = (reason) => {
      p.log.warn(`Credential store unavailable \u2014 ${reason}`);
      if (trace) {
        writeSecureLogLine(getClaudeDebugLogPath(), `keyring: ${reason}`);
      }
    };
    const storedKey = await readFromCredentialStore(keyDiag);
    if (storedKey) {
      const storeName = isMac ? "macOS Keychain" : isWindows6 ? "Windows Credential Manager" : "Secret Service";
      p.log.success(`Found key in ${storeName}`);
      process.env["OPENCODE_API_KEY"] = storedKey;
      return storedKey;
    }
  }
  printApiKeyPanel("https://opencode.ai/auth");
  const key = await p.password({
    message: "Paste your OPENCODE_API_KEY:",
    validate: (val) => val.trim() ? void 0 : "Key cannot be empty"
  });
  if (p.isCancel(key)) {
    p.cancel("Cancelled.");
    return null;
  }
  const trimmedKey = key.trim();
  let secretServiceAvailable = false;
  if (isLinux && !simulate) {
    secretServiceAvailable = await isSecretServiceAvailable();
  }
  const { display, path: path3 } = detectShellProfile();
  const saveOptions = (() => {
    if (isMac) {
      return [
        { value: "keychain", label: "Keychain only", hint: "Key stored encrypted in Keychain; relay-ai reads it automatically next time" },
        { value: "keychain-autoload", label: `Keychain + ${display} auto-load`, hint: `Key in Keychain; ${display} also exports it so all terminal tools can see it` },
        { value: "profile", label: `${display} only (plaintext)`, hint: "Key written directly to your shell profile \u2014 simpler but less secure" },
        { value: "session", label: "This session only", hint: "Not saved anywhere \u2014 you'll be asked again next time" }
      ];
    }
    if (isWindows6) {
      return [
        { value: "credential-manager", label: "Windows Credential Manager", hint: "Key stored securely; relay-ai reads it automatically next time" },
        { value: "setx", label: "Persistent environment variable (plaintext)", hint: "Runs setx \u2014 key visible in System Properties \u2192 Environment Variables" },
        { value: "session", label: "This session only", hint: "Not saved anywhere \u2014 you'll be asked again next time" }
      ];
    }
    const opts = [];
    if (secretServiceAvailable) {
      opts.push({ value: "secret-service", label: "Secret Service (GNOME Keyring / KWallet)", hint: "Key stored securely in your desktop keyring; relay-ai reads it automatically next time" });
    } else if (!simulate) {
      p.log.info("No keyring daemon detected \u2014 secure storage requires GNOME Keyring or KWallet running.");
    }
    opts.push(
      { value: "profile", label: `${display} (plaintext)`, hint: "Key written directly to your shell profile" },
      { value: "session", label: "This session only", hint: "Not saved anywhere \u2014 you'll be asked again next time" }
    );
    return opts;
  })();
  const saveChoice = await p.select({
    message: "Where should we save the key?",
    options: saveOptions,
    initialValue: isMac ? "keychain" : isWindows6 ? "credential-manager" : secretServiceAvailable ? "secret-service" : "profile"
  });
  if (p.isCancel(saveChoice)) {
    p.cancel("Cancelled.");
    return null;
  }
  if (simulate) {
    const dryRunMessages = {
      keychain: "Would save key to macOS Keychain",
      "keychain-autoload": `Would save key to macOS Keychain and add auto-load to ${display}`,
      "credential-manager": "Would save key to Windows Credential Manager",
      setx: "Would run: setx OPENCODE_API_KEY ***",
      "secret-service": "Would save key to Secret Service (GNOME Keyring / KWallet)",
      profile: `Would append OPENCODE_API_KEY export to ${display}`,
      session: "Would use key for this session only"
    };
    p.log.info(`[dry-run] ${dryRunMessages[saveChoice]}`);
  } else if (saveChoice === "keychain") {
    if (await saveToCredentialStore(trimmedKey)) {
      p.log.success("Key saved to macOS Keychain \u2014 active now and automatically loaded next time.");
    } else {
      p.log.warn("Could not write to Keychain \u2014 key will be used for this session only");
    }
  } else if (saveChoice === "keychain-autoload") {
    if (await saveToCredentialStore(trimmedKey)) {
      try {
        const autoLoadLine = `export OPENCODE_API_KEY="$(security find-generic-password -s relay-ai -a ${GLOBAL_OPENCODE_KEYRING_ACCOUNT} -w 2>/dev/null)"`;
        const existing = existsSync4(path3) ? readFileSync2(path3, "utf8") : "";
        if (!existing.includes(autoLoadLine)) {
          appendFileSync2(path3, `
# relay-ai: load API key from macOS Keychain
${autoLoadLine}
`);
        }
        p.log.success(`Key saved to Keychain and auto-load added to ${display} \u2014 active now and in all future terminals.`);
      } catch {
        p.log.success("Key saved to Keychain \u2014 active now and automatically loaded next time.");
        p.log.warn(`Could not write auto-load line to ${display}`);
      }
    } else {
      p.log.warn("Could not write to Keychain \u2014 key will be used for this session only");
    }
  } else if (saveChoice === "credential-manager") {
    if (await saveToCredentialStore(trimmedKey)) {
      p.log.success("Key saved to Windows Credential Manager \u2014 active now and automatically loaded next time.");
    } else {
      p.log.warn("Could not write to Credential Manager \u2014 key will be used for this session only");
    }
  } else if (saveChoice === "setx") {
    try {
      const result = spawnSync("setx", ["OPENCODE_API_KEY", trimmedKey], { stdio: ["pipe", "pipe", "pipe"] });
      if (result.status !== 0) throw new Error("setx exited with non-zero status");
      p.log.success("Key saved as a user environment variable \u2014 active now and in all future terminals.");
    } catch {
      p.log.warn("Could not run setx \u2014 key will be used for this session only");
    }
  } else if (saveChoice === "secret-service") {
    if (await saveToCredentialStore(trimmedKey)) {
      p.log.success("Key saved to Secret Service \u2014 active now and automatically loaded next time.");
    } else {
      p.log.warn("Could not write to Secret Service \u2014 key will be used for this session only");
    }
  } else if (saveChoice === "profile") {
    try {
      if (!existsSync4(path3)) appendFileSync2(path3, "");
      const escapedKey = trimmedKey.replace(/'/g, "'\\''");
      appendFileSync2(path3, `
export OPENCODE_API_KEY='${escapedKey}'
`);
      p.log.success(`Key saved to ${display} \u2014 active now and in all future terminals.`);
    } catch {
      p.log.warn(`Could not write to ${display} \u2014 key will be used for this session only`);
    }
  }
  if (!simulate) process.env["OPENCODE_API_KEY"] = trimmedKey;
  return trimmedKey;
}

// src/first-run.ts
async function needsFirstRunSetup() {
  const registry = loadRegistry();
  if (registry.providers.length > 0) return false;
  const key = await readGlobalOpencodeCredential();
  return !key;
}
function ensureZenRegistryStub() {
  const registry = loadRegistry();
  if (registry.providers.some((pr) => pr.id === "zen")) return;
  registry.providers.push(zenRegistryStub("free"));
  saveRegistry(registry);
}
async function runFirstRunWizard(trace = false) {
  printWelcomePanel();
  const hasOpencode = findOpencodeBinary() !== null;
  const options = [
    {
      value: "zen",
      label: pc.cyan("Quick start with OpenCode Zen (free)"),
      hint: "Enter your API key and pick a model \u2014 launches Claude Code"
    },
    {
      value: "providers",
      label: pc.cyan("Set up your own AI provider"),
      hint: "Add Groq, Mistral, OpenAI, \u2026 with relay-ai providers"
    }
  ];
  if (hasOpencode) {
    options.push({
      value: "import",
      label: pc.cyan("Import from OpenCode CLI"),
      hint: "Optional one-time import of providers you already configured"
    });
  }
  const choice = await p2.select({
    message: "How do you want to get started?",
    options
  });
  if (p2.isCancel(choice)) {
    p2.cancel("Cancelled.");
    return "cancel";
  }
  if (choice === "zen") {
    const apiKey = await resolveOrCollectApiKey(false, trace);
    if (!apiKey) return "cancel";
    await migrateGlobalOpencodeCredential();
    ensureZenRegistryStub();
    p2.log.success("OpenCode Zen ready \u2014 picking a model next.");
    return "continue";
  }
  if (choice === "providers") {
    p2.log.info(`Add providers with ${pc.cyan("relay-ai providers add")}, then run ${pc.cyan("relay-ai claude")} again.`);
    if (hasOpencode) {
      p2.log.info(`Optional: ${pc.cyan("relay-ai providers import")} to pull an existing OpenCode CLI config.`);
    }
    return "cancel";
  }
  if (choice === "import") {
    if (!hasOpencode) {
      p2.log.error("OpenCode CLI not found. Install from https://opencode.ai \u2014 or use Quick start / providers add instead.");
      return runFirstRunWizard(trace);
    }
    const spinner11 = p2.spinner();
    spinner11.start("Importing from OpenCode CLI...");
    const result = await importFromOpencode();
    spinner11.stop("");
    if (result.error) {
      p2.log.error(result.error);
      return runFirstRunWizard(trace);
    }
    if (result.imported.length === 0) {
      p2.log.warn("No providers imported. Add providers with relay-ai providers add, or Quick start with Zen.");
      return runFirstRunWizard(trace);
    }
    p2.log.success(
      `Imported ${result.imported.length} provider${result.imported.length === 1 ? "" : "s"}.`
    );
    return "continue";
  }
  return "continue";
}

// src/pool/claude-session.ts
import { randomUUID } from "crypto";
import {
  closeSync,
  linkSync,
  mkdirSync,
  openSync,
  readFileSync as readFileSync3,
  rmSync,
  unlinkSync,
  writeFileSync as writeFileSync2
} from "fs";
import { dirname, join as join4 } from "path";
function getClaudePoolSessionLockPath(env = process.env) {
  return join4(getAppHome(env), "claude", "pool-session.json");
}
function readLock(path3) {
  let raw;
  try {
    raw = readFileSync3(path3, "utf8");
  } catch (error) {
    return error.code === "ENOENT" ? { status: "missing" } : { status: "unreadable" };
  }
  try {
    const value = JSON.parse(raw);
    if (Number.isSafeInteger(value.pid) && value.pid > 0 && typeof value.token === "string" && typeof value.startedAt === "string") {
      return { status: "valid", lock: value };
    }
  } catch {
  }
  return { status: "unreadable" };
}
function acquireClaudePoolSessionLock(env = process.env) {
  const path3 = getClaudePoolSessionLockPath(env);
  const lock = {
    pid: process.pid,
    token: randomUUID(),
    startedAt: (/* @__PURE__ */ new Date()).toISOString()
  };
  const tempPath = `${path3}.${process.pid}.${lock.token}.tmp`;
  mkdirSync(dirname(path3), { recursive: true, mode: 448 });
  writeFileSync2(tempPath, `${JSON.stringify(lock)}
`, { mode: 384, flag: "wx" });
  const publish = () => {
    linkSync(tempPath, path3);
  };
  try {
    let published = false;
    for (let attempt = 0; attempt < 3 && !published; attempt++) {
      try {
        publish();
        published = true;
        break;
      } catch (error) {
        if (error.code !== "EEXIST") throw error;
      }
      const existing = readLock(path3);
      if (existing.status === "missing") continue;
      if (existing.status === "unreadable") return { ok: false, reason: "unreadable" };
      if (processAlive(existing.lock.pid)) {
        return { ok: false, reason: "concurrent", pid: existing.lock.pid };
      }
      const guardPath = `${path3}.reclaim`;
      let guard;
      try {
        guard = openSync(guardPath, "wx", 384);
      } catch (guardError) {
        const current = readLock(path3);
        if (current.status === "unreadable") return { ok: false, reason: "unreadable" };
        if (current.status === "valid" && processAlive(current.lock.pid)) {
          return { ok: false, reason: "concurrent", pid: current.lock.pid };
        }
        throw new Error("Another Claude pool launch is reclaiming a stale lock.", { cause: guardError });
      }
      try {
        const current = readLock(path3);
        if (current.status === "unreadable") return { ok: false, reason: "unreadable" };
        if (current.status === "valid" && processAlive(current.lock.pid)) {
          return { ok: false, reason: "concurrent", pid: current.lock.pid };
        }
        rmSync(path3, { force: true });
        publish();
        published = true;
      } finally {
        closeSync(guard);
        rmSync(guardPath, { force: true });
      }
    }
    if (!published) throw new Error("Claude pool lock kept changing during acquisition.");
  } finally {
    rmSync(tempPath, { force: true });
  }
  return {
    ok: true,
    release: () => {
      const current = readLock(path3);
      if (current.status !== "valid" || current.lock.token !== lock.token) return;
      try {
        unlinkSync(path3);
      } catch {
      }
    }
  };
}

// src/prompts.ts
import * as p3 from "@clack/prompts";
import pc2 from "picocolors";

// src/model-search.ts
function normalizeModelSearchText(value) {
  return value.toLowerCase().replace(/([a-z])([0-9])/g, "$1 $2").replace(/([0-9])([a-z])/g, "$1 $2").replace(/[\s\-._/:]+/g, " ").trim();
}
function scoreModelSearch(query, fields) {
  const normalizedQuery = normalizeModelSearchText(query);
  const compactQuery = normalizedQuery.replace(/\s+/g, "");
  if (!normalizedQuery || !compactQuery) return 0;
  const searchableFields = fields.filter((field) => field.value).map((field) => {
    const normalized = normalizeModelSearchText(field.value);
    return { normalized, compact: normalized.replace(/\s+/g, ""), weight: field.weight };
  });
  const tokens = normalizedQuery.split(" ").filter(Boolean);
  if (!tokens.every((token) => searchableFields.some((field) => field.normalized.includes(token) || field.compact.includes(token)))) {
    return 0;
  }
  let score = 1;
  for (const field of searchableFields) {
    if (field.normalized === normalizedQuery) score = Math.max(score, field.weight + 300);
    else if (field.compact === compactQuery) score = Math.max(score, field.weight + 260);
    else if (field.normalized.startsWith(normalizedQuery)) score = Math.max(score, field.weight + 180);
    else if (field.compact.startsWith(compactQuery)) score = Math.max(score, field.weight + 150);
    else if (field.normalized.includes(normalizedQuery)) score = Math.max(score, field.weight + 90);
    else if (field.compact.includes(compactQuery)) score = Math.max(score, field.weight + 70);
  }
  return score + tokens.reduce((sum, token) => sum + searchableFields.reduce((best, field) => {
    if (field.normalized.split(" ").includes(token)) return Math.max(best, 30);
    if (field.normalized.includes(token) || field.compact.includes(token)) return Math.max(best, 12);
    return best;
  }, 0), 0);
}

// src/prompts.ts
function launchModeOptions(nativeName) {
  return [
    { value: "mixed", label: "Native + Relay models", hint: `Your normal ${nativeName} models plus your Relay models` },
    { value: "relay-only", label: "Relay models only", hint: `Hide your ${nativeName} models for this launch` }
  ];
}
async function pickLaunchMode(nativeName) {
  const choice = await p3.select({
    message: "Which models do you want in this session?",
    options: launchModeOptions(nativeName),
    initialValue: "mixed"
  });
  if (p3.isCancel(choice)) {
    p3.cancel("Cancelled.");
    return null;
  }
  return choice;
}
var BROWSE_ALL = "__browse_all__";
var REFRESH = "__refresh__";
var ALL_PROVIDER_MODELS = "__all_provider_models__";
function allProviderModelsOption(provider) {
  return provider.models.length > 0 && provider.models.length < 50 ? [{ value: ALL_PROVIDER_MODELS, label: "\u{1F4DA} All provider models (favorites will not be used)", hint: String(provider.models.length) + " models" }] : [];
}
function refreshOption() {
  return navOption(REFRESH, "\u21BB Refresh models", "Fetch the latest list from the provider");
}
var MAX_RECENT = 3;
var MODEL_SEARCH_THRESHOLD = 25;
var MODEL_PAGE_SIZE = 15;
var PAGE_PREV = "__page_prev__";
var PAGE_NEXT = "__page_next__";
var SWITCH_SEARCH = "__switch_search__";
var SWITCH_BROWSE = "__switch_browse__";
var MODE_SEARCH = "search";
var MODE_BROWSE = "browse";
function sortModelsByBrand(models) {
  return [...models].sort((a, b) => {
    const brandCmp = a.brand.localeCompare(b.brand, void 0, { sensitivity: "base" });
    if (brandCmp !== 0) return brandCmp;
    const nameA = a.name || a.id;
    const nameB = b.name || b.id;
    return nameA.localeCompare(nameB, void 0, { sensitivity: "base", numeric: true });
  });
}
function filterModelsBySearch(models, query) {
  if (!query.trim()) return [];
  return models.map((model, index) => ({
    model,
    index,
    score: scoreModelSearch(query, [
      ...model.customDisplayName ? [{ value: model.customDisplayName, weight: 850 }] : [],
      { value: model.name, weight: 800 },
      { value: model.id, weight: 700 },
      { value: model.brand, weight: 350 }
    ])
  })).filter((result) => result.score > 0).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  }).map((result) => result.model);
}
function sliceModelPage(items, page, pageSize = MODEL_PAGE_SIZE) {
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));
  const clampedPage = Math.min(Math.max(0, page), totalPages - 1);
  const start = clampedPage * pageSize;
  return {
    items: items.slice(start, start + pageSize),
    page: clampedPage,
    totalPages
  };
}
function isSelectedModel(value) {
  return value !== "search" && value !== "browse" && value !== "menu";
}
async function pickModelFromPagedList(list, toOption, messagePrefix, initialModelId, links) {
  let page = 0;
  if (initialModelId) {
    const idx = list.findIndex((m) => m.id === initialModelId);
    if (idx >= 0) page = Math.floor(idx / MODEL_PAGE_SIZE);
  }
  while (true) {
    const { items: pageItems, page: currentPage, totalPages } = sliceModelPage(list, page);
    const options = [];
    if (currentPage > 0) {
      options.push(navOption(PAGE_PREV, "\u2190 Previous page", `Page ${currentPage} of ${totalPages}`));
    }
    options.push(...pageItems.map(toOption));
    if (currentPage < totalPages - 1) {
      options.push(navOption(PAGE_NEXT, "Next page \u2192", `Page ${currentPage + 2} of ${totalPages}`));
    }
    if (links?.search) {
      options.push(navOption(SWITCH_SEARCH, "Search instead \u2192", ""));
    }
    if (links?.browse) {
      options.push(navOption(SWITCH_BROWSE, "Browse all instead \u2192", ""));
    }
    if (links?.newSearch) {
      options.push(navOption(SWITCH_SEARCH, "\u2190 New search", ""));
    }
    const initialValue = (initialModelId && pageItems.some((m) => m.id === initialModelId) ? initialModelId : pageItems[0]?.id) ?? options[0]?.value;
    const picked = await p3.select({
      message: `${messagePrefix} (page ${currentPage + 1} of ${totalPages})`,
      options,
      initialValue
    });
    if (p3.isCancel(picked)) return "menu";
    const choice = String(picked);
    if (choice === PAGE_PREV) {
      page = currentPage - 1;
      continue;
    }
    if (choice === PAGE_NEXT) {
      page = currentPage + 1;
      continue;
    }
    if (choice === SWITCH_SEARCH) return "search";
    if (choice === SWITCH_BROWSE) return "browse";
    const selected = list.find((m) => m.id === choice);
    if (selected) return selected;
    continue;
  }
}
async function selectLargeCatalog(models, browseList, toOption, message, initialModelId, refreshable = false) {
  let mode = "choose";
  while (true) {
    if (mode === "choose") {
      const method = await p3.select({
        message: `${message} (${models.length} available)`,
        options: [
          { value: MODE_SEARCH, label: pc2.cyan("Search models"), hint: "Filter by name, id, or brand" },
          {
            value: MODE_BROWSE,
            label: pc2.cyan("Browse all models"),
            hint: `${MODEL_PAGE_SIZE} per page \xB7 ${Math.ceil(browseList.length / MODEL_PAGE_SIZE)} pages`
          },
          ...refreshable ? [refreshOption()] : [],
          navOption("__back__", "\u2190 Go back", "Select a different provider")
        ]
      });
      if (p3.isCancel(method) || String(method) === "__back__") {
        return "back";
      }
      if (String(method) === REFRESH) return "refresh";
      mode = method === MODE_BROWSE ? "browse" : "search";
      continue;
    }
    if (mode === "browse") {
      const picked = await pickModelFromPagedList(
        browseList,
        toOption,
        message,
        initialModelId,
        { search: true }
      );
      if (picked === "search") {
        mode = "search";
        continue;
      }
      if (picked === "menu") {
        mode = "choose";
        continue;
      }
      if (isSelectedModel(picked)) return picked;
      continue;
    }
    const searchInput = await p3.text({
      message: `Search models (${models.length} available):`,
      placeholder: "e.g. claude, sonnet, llama"
    });
    if (p3.isCancel(searchInput)) {
      mode = "choose";
      continue;
    }
    const matched = filterModelsBySearch(browseList, String(searchInput));
    if (matched.length === 0) {
      p3.log.warn("No models match \u2014 try a different search");
      continue;
    }
    const result = await pickModelFromPagedList(
      matched,
      toOption,
      matched.length === 1 ? "Match found" : `Select model (${matched.length} matches)`,
      initialModelId,
      { browse: true, newSearch: true }
    );
    if (result === "search") continue;
    if (result === "browse") {
      mode = "browse";
      continue;
    }
    if (result === "menu") {
      mode = "choose";
      continue;
    }
    if (isSelectedModel(result)) return result;
  }
}
async function selectModelWithSearch(models, toOption, message, initialModelId, browseList, refreshable = false, allModelsOption = []) {
  if (models.length === 0) return null;
  const orderedBrowse = browseList ?? sortModelsByBrand(models);
  if (models.length <= MODEL_SEARCH_THRESHOLD || allModelsOption.length > 0) {
    const options = [
      ...allModelsOption,
      ...models.map(toOption),
      ...refreshable ? [refreshOption()] : [],
      navOption("__back__", "\u2190 Go back", "")
    ];
    const initialValue = initialModelId && options.some((o) => o.value === initialModelId) ? initialModelId : models[0]?.id;
    const picked = await p3.select({
      message,
      options,
      initialValue
    });
    if (p3.isCancel(picked) || String(picked) === "__back__") {
      return "back";
    }
    if (String(picked) === REFRESH) return "refresh";
    if (String(picked) === ALL_PROVIDER_MODELS) return "all";
    const selected = models.find((m) => m.id === String(picked));
    if (!selected) return null;
    return selected;
  }
  return selectLargeCatalog(models, orderedBrowse, toOption, message, initialModelId, refreshable);
}
function noteEnvConflicts(conflicts) {
  printEnvConflictPanel(conflicts);
}
function modelToOption(model, hint) {
  return modelSelectOption(model, hint);
}
async function browseAllModels(provider, prefs, refreshable = false, allowAllModels = false) {
  return selectModelWithSearch(
    provider.models,
    (m) => modelToOption(m),
    "Which model?",
    prefs.lastModel,
    void 0,
    refreshable,
    allowAllModels ? allProviderModelsOption(provider) : []
  );
}
async function pickProviderModel(provider, prefs, opts) {
  const refreshable = Boolean(opts.refresh);
  provider.launchAllModels = false;
  while (true) {
    const recentModels = (prefs.recentModelsByProvider?.[provider.id] ?? []).slice(0, opts.maxRecent).map((id) => provider.models.find((m) => m.id === id)).filter((m) => m !== void 0);
    let picked;
    if (recentModels.length > 0) {
      const choice = await p3.select({
        message: opts.message,
        options: [
          ...opts.allowAllModels ? allProviderModelsOption(provider) : [],
          ...recentModels.map((m) => modelToOption(m, "recent")),
          navOption(BROWSE_ALL, "Browse all models \u2192", `${provider.models.length} available`),
          ...refreshable ? [refreshOption()] : [],
          navOption("__back__", "\u2190 Go back", "Select a different provider")
        ],
        initialValue: recentModels[0].id
      });
      if (p3.isCancel(choice) || String(choice) === "__back__") return "back";
      if (String(choice) === ALL_PROVIDER_MODELS) {
        picked = "all";
      } else if (String(choice) === REFRESH) {
        picked = "refresh";
      } else if (String(choice) === BROWSE_ALL) {
        picked = await browseAllModels(provider, prefs, refreshable, opts.allowAllModels);
        if (picked === "back") continue;
      } else {
        picked = recentModels.find((m) => m.id === String(choice));
      }
    } else {
      picked = await browseAllModels(provider, prefs, refreshable, opts.allowAllModels);
      if (picked === "back") return "back";
    }
    if (picked === "all") {
      provider.launchAllModels = true;
      p3.log.info("\u{1F4DA} All provider models selected (favorites will not be used).");
      return recentModels[0] ?? provider.models.find((model) => model.id === prefs.lastModel) ?? provider.models[0] ?? null;
    }
    if (picked === "refresh") {
      await opts.refresh();
      continue;
    }
    return picked;
  }
}
async function pickLocalModel(provider, conflicts, prefs, refresh) {
  const selectedModel = await pickProviderModel(provider, prefs, { message: "Which model?", maxRecent: MAX_RECENT, refresh, allowAllModels: true });
  if (selectedModel === "back" || !selectedModel) return selectedModel;
  noteEnvConflicts(conflicts);
  const modelLabel = formatCodexModelLabel(selectedModel);
  relayOutro("Launching", fmtModel(modelLabel, selectedModel.id));
  return selectedModel;
}

// src/favorites-picker.ts
import * as p4 from "@clack/prompts";
import pc3 from "picocolors";
var ADD_BY_PROVIDER = "__browse_by_provider__";
function globalFavoritePickKey(entry) {
  return `${entry.providerId}::${entry.model.id}`;
}
function buildGlobalFavoriteIndex(providers) {
  const out = [];
  for (const provider of providers) {
    for (const model of provider.models) {
      out.push({
        providerId: provider.id,
        providerName: favoriteProviderDisplayName(provider),
        model
      });
    }
  }
  return out.sort((a, b) => {
    const brandCmp = a.model.brand.localeCompare(b.model.brand);
    if (brandCmp !== 0) return brandCmp;
    const providerCmp = a.providerName.localeCompare(b.providerName);
    if (providerCmp !== 0) return providerCmp;
    return a.model.id.localeCompare(b.model.id);
  });
}
function favoriteSearchScore(entry, query) {
  const m = entry.model;
  return scoreModelSearch(query, [
    ..."customDisplayName" in m && m.customDisplayName ? [{ value: m.customDisplayName, weight: 850 }] : [],
    { value: m.name, weight: 800 },
    { value: m.id, weight: 700 },
    { value: m.upstreamModelId, weight: 650 },
    { value: m.brand, weight: 350 },
    { value: m.family, weight: 300 },
    { value: entry.providerName, weight: 240 },
    { value: entry.providerId, weight: 220 }
  ]);
}
function filterGlobalFavoriteIndex(entries, query, opts) {
  const pool = opts?.freeOnly ? entries.filter((entry) => entry.model.isFree || isFreeStatus(entry.model.freeStatus)) : entries;
  if (!query.trim()) return opts?.freeOnly ? pool : [];
  return pool.map((entry, index) => ({ entry, index, score: favoriteSearchScore(entry, query) })).filter((result) => result.score > 0).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.index - b.index;
  }).map((result) => result.entry);
}
function globalFavoriteSelectOption(entry, favorites, opts) {
  const label = formatCodexModelLabel(entry.model);
  const favorited = isFavorite(favorites, { providerId: entry.providerId, modelId: entry.model.id });
  const providerTag = fmtProviderBracket(entry.providerId, entry.providerName, entry.model.isFree);
  const listLabel = opts?.listLabel ?? "favorites";
  return {
    value: globalFavoritePickKey(entry),
    label: `${fmtModel(label, entry.model.id)} ${providerTag}`,
    hint: favorited ? pc3.dim(`already in ${listLabel}`) : ""
  };
}
function parseGlobalFavoritePickKey(key, index) {
  return index.find((e) => globalFavoritePickKey(e) === key);
}
async function pickGlobalFavoriteModel(providers, favorites, opts) {
  const index = buildGlobalFavoriteIndex(providers);
  if (index.length === 0) return null;
  const freeOnly = opts?.freeOnly === true;
  const listLabel = opts?.listLabel ?? "favorites";
  const subagents = listLabel === "Codex Sub-agents";
  while (true) {
    const searchInput = await p4.text({
      message: freeOnly ? `Search free models (${filterGlobalFavoriteIndex(index, "", { freeOnly: true }).length} models):` : `${subagents ? "Search all models" : "Search all providers"} (${index.length} models):`,
      placeholder: "e.g. deepseek, claude, sonnet"
    });
    if (p4.isCancel(searchInput)) {
      const fallback = await p4.select({
        message: subagents ? "Add a Codex Sub-agent model" : "Add a favorite",
        options: [
          { value: "back", label: pc3.cyan(subagents ? "\u2190 Back to Codex Sub-agents" : "\u2190 Back to favorites"), hint: "" },
          { value: ADD_BY_PROVIDER, label: pc3.cyan("Browse by provider \u2192"), hint: "Pick one provider first" }
        ]
      });
      if (p4.isCancel(fallback) || fallback === "back") return null;
      if (fallback === ADD_BY_PROVIDER) return ADD_BY_PROVIDER;
      continue;
    }
    const matched = filterGlobalFavoriteIndex(index, String(searchInput), { freeOnly });
    if (matched.length === 0) {
      p4.log.warn("No models match \u2014 try a different search");
      continue;
    }
    const result = await pickModelFromPagedList(
      matched.map((e) => ({ ...e, id: globalFavoritePickKey(e) })),
      (e) => globalFavoriteSelectOption(
        { providerId: e.providerId, providerName: e.providerName, model: e.model },
        favorites,
        { listLabel }
      ),
      matched.length === 1 ? "Match found" : `Select model (${matched.length} matches)`,
      void 0,
      { newSearch: true }
    );
    if (result === "search") continue;
    if (result === "browse" || result === "menu") continue;
    const picked = parseGlobalFavoritePickKey(result.id, matched);
    if (!picked) continue;
    if (isFavorite(favorites, { providerId: picked.providerId, modelId: picked.model.id })) {
      p4.log.warn(`${picked.model.name || picked.model.id} (${picked.providerName}) is already in ${listLabel}.`);
      continue;
    }
    return picked;
  }
}

// src/codex/favorites-launch.ts
import * as p5 from "@clack/prompts";

// src/favorites-resolver.ts
async function resolveFavorite(fav, ctx) {
  if (ctx.findLocalModel) {
    const found = ctx.findLocalModel(fav.providerId, fav.modelId);
    if (!found) return void 0;
    if (ctx.agent && shouldHideModel({ providerId: fav.providerId, modelId: fav.modelId, agent: ctx.agent })) {
      return void 0;
    }
    return {
      providerId: fav.providerId,
      providerName: found.provider.name,
      model: found.model,
      apiKey: await resolveLocalProviderApiKey(found.provider) ?? "",
      authType: found.provider.authType,
      oauthAccountId: found.provider.oauthAccountId,
      providerData: found.provider.providerData,
      headers: found.provider.headers,
      refreshToken: providerRefreshToken(found.provider.id, found.provider.authType, found.provider.authRef)
    };
  }
  return void 0;
}
async function buildFavoritesList(starting, favorites, ctx, max = 20, options = {}) {
  const seen = /* @__PURE__ */ new Set();
  const out = [];
  if (starting) {
    seen.add(`${starting.providerId}::${starting.model.id}`);
    out.push(starting);
  }
  const uniqueFavorites = favorites.filter((fav) => {
    const key = `${fav.providerId}::${fav.modelId}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const resolutions = await Promise.all(uniqueFavorites.map((fav) => resolveFavorite(fav, ctx)));
  const droppedFavorites = [];
  const capacitySkippedFavorites = [];
  for (let i = 0; i < uniqueFavorites.length; i++) {
    const resolved = resolutions[i];
    if (!resolved || options.dropEmptyApiKey && !resolved.apiKey.trim()) {
      droppedFavorites.push(uniqueFavorites[i]);
      continue;
    }
    if (out.length < max) {
      out.push(resolved);
    } else if (options.trackCapacitySkipped) {
      capacitySkippedFavorites.push(uniqueFavorites[i]);
    }
  }
  return { resolved: out, droppedFavorites, capacitySkippedFavorites };
}

// src/codex/routing.ts
import { randomBytes as randomBytes2 } from "crypto";
function classifyCodexDispatch(modelId, relayRoutes, nativeModelIds) {
  const route = relayRoutes.find((candidate) => candidate.modelId === modelId);
  if (route) return { kind: "relay", route };
  if (nativeModelIds.has(modelId)) return { kind: "native", modelId };
  return { kind: "unknown", modelId };
}
function classifyCodexMixedDispatch(input) {
  if (input.subagentRoute) return { kind: "relay", route: input.subagentRoute };
  const dispatch = classifyCodexDispatch(input.modelId, input.relayRoutes, input.nativeModelIds);
  if (dispatch.kind === "unknown" && input.markedSubagent) {
    return { kind: "native", modelId: input.modelId };
  }
  return dispatch;
}
function createMixedProxyCapability() {
  return randomBytes2(32).toString("base64url");
}
function mixedProxyBaseUrl(port, capability) {
  return `http://127.0.0.1:${port}/_relay-codex/${capability}`;
}
function isNativeCodexImagePath(path3) {
  return path3 === "/v1/images/generations" || path3 === "/v1/images/edits";
}
function parseMixedProxyPath(pathname, capability) {
  const prefix = `/_relay-codex/${capability}`;
  if (!pathname.startsWith(prefix)) return null;
  const suffix = pathname.slice(prefix.length);
  if (suffix !== "/v1/models" && suffix !== "/v1/responses" && suffix !== "/health" && !isNativeCodexImagePath(suffix)) return null;
  return { capability, suffix };
}
function codexCompatibleProviders(providers, agent = "codex") {
  return providersForTarget(providers, agent);
}
function resolveBaseURL(model, provider) {
  const kind = providerKind(provider.id);
  if (kind === "zen" || kind === "go") {
    const isAnthropic = model.modelFormat === "anthropic";
    const baseUrl = BACKENDS[kind].baseUrl;
    return isAnthropic ? baseUrl : `${baseUrl}/v1`;
  }
  return model.apiBaseUrl ?? model.completionsUrl?.replace(/\/chat\/completions$/, "") ?? model.baseUrl;
}
function resolveCodexRoute(provider, model, apiKey) {
  const upstreamModelId2 = model.upstreamModelId || model.id;
  const inferredNpm = model.modelFormat === "anthropic" ? "@ai-sdk/anthropic" : "@ai-sdk/openai-compatible";
  const isZenGo = isProviderKind(provider.id, "zen") || isProviderKind(provider.id, "go");
  const base = {
    npm: isZenGo ? inferredNpm : model.npm ?? inferredNpm,
    baseURL: resolveBaseURL(model, provider),
    upstreamModelId: upstreamModelId2,
    apiKey,
    contextWindow: model.contextWindow,
    modelId: model.id,
    providerId: provider.id,
    authType: provider.authType,
    oauthAccountId: provider.oauthAccountId,
    providerData: provider.providerData,
    supportedParameters: model.supportedParameters,
    reasoning: model.reasoning,
    interleavedReasoningField: model.interleavedReasoningField,
    reasoningEffortLevels: model.reasoningEffortLevels,
    reasoningEffortConflict: model.reasoningEffortConflict,
    headers: provider.headers,
    refreshToken: providerRefreshToken(provider.id, provider.authType, provider.authRef)
  };
  if (model.modelFormat === "cloud-code") {
    return {
      tier: "cloud-code",
      npm: "@ai-sdk/anthropic",
      baseURL: "",
      upstreamModelId: model.upstreamModelId || model.id,
      apiKey,
      contextWindow: model.contextWindow,
      modelId: model.id,
      providerId: provider.id,
      authType: provider.authType,
      oauthAccountId: provider.oauthAccountId,
      providerData: provider.providerData,
      supportedParameters: model.supportedParameters,
      reasoning: model.reasoning,
      interleavedReasoningField: model.interleavedReasoningField,
      reasoningEffortLevels: model.reasoningEffortLevels,
      reasoningEffortConflict: model.reasoningEffortConflict,
      headers: provider.headers,
      refreshToken: providerRefreshToken(provider.id, provider.authType, provider.authRef)
    };
  }
  if (model.npm === "@ai-sdk/openai" && provider.authType !== "oauth" && model.modelFormat === "openai") {
    return { tier: "direct", ...base };
  }
  return { tier: "proxy", ...base };
}
function routableModelsForProvider(provider, agent = "codex") {
  return routableModelsForTarget(provider, agent);
}
function codexProviderEnvKey(providerId) {
  const known = {
    openai: "OPENAI_API_KEY",
    xai: "XAI_API_KEY",
    "xai-oauth": "XAI_API_KEY",
    anthropic: "ANTHROPIC_API_KEY",
    google: "GEMINI_API_KEY"
  };
  return known[providerId] ?? `${providerId.toUpperCase().replace(/[^A-Z0-9]/g, "_")}_API_KEY`;
}

// src/codex/favorites-catalog.ts
function codexCliFavoritesSlug(providerId, modelId) {
  return `${providerId}__${modelId}`;
}
function buildFavoritesCodexCatalog(starting, resolved) {
  const models = [];
  let priority = 0;
  if (starting) {
    models.push(buildEntry(starting, priority++));
  }
  for (const r of resolved) {
    models.push(buildEntry(r, priority++));
  }
  return { models };
}
function enrichFavoriteModel(r) {
  const model = r.model;
  const wireId = (model.upstreamModelId || model.id).toLowerCase();
  const fallbackNpm = model.modelFormat === "anthropic" ? "@ai-sdk/anthropic" : model.modelFormat === "cloud-code" && wireId.includes("gemini-") ? "@ai-sdk/google" : "@ai-sdk/openai-compatible";
  return {
    ...model,
    npm: model.npm ?? fallbackNpm,
    upstreamModelId: model.upstreamModelId || model.id
  };
}
function buildEntry(r, priority) {
  const model = enrichFavoriteModel(r);
  const slug = codexCliFavoritesSlug(r.providerId, model.id);
  return catalogEntryFromModel(model, r.providerName, priority, false, slug);
}
function defaultReasoningEffortForFavorite(r) {
  const model = enrichFavoriteModel(r);
  const caps = getReasoningCapabilities(model.npm ?? "", model.upstreamModelId ?? model.id, {
    providerId: r.providerId,
    apiBaseUrl: model.apiBaseUrl,
    supportedParameters: model.supportedParameters,
    reasoning: model.reasoning,
    interleavedReasoningField: model.interleavedReasoningField,
    reasoningEffortLevels: model.reasoningEffortLevels,
    reasoningEffortConflict: model.reasoningEffortConflict
  });
  return caps.levels.length > 0 ? caps.defaultLevel : "none";
}
function buildFavoritesAppCatalog(resolved) {
  const models = [];
  let priority = 0;
  for (const r of resolved) {
    const model = enrichFavoriteModel(r);
    const slug = codexCliFavoritesSlug(r.providerId, model.id);
    models.push(catalogEntryFromModel(model, r.providerName, priority++, true, slug));
  }
  return { models };
}

// src/codex/favorites-launch.ts
var identityProvider = (provider) => provider;
var FAVORITES_PICKER_PROVIDER_ID = "__favorites_catalog__";
var FAVORITES_PICKER_RECENT_CAP = 3;
function listAvailableFavorites(compatible, favorites, agent, wrapProvider = identityProvider) {
  const favoriteProviders = compatible.map(wrapProvider);
  const available = [];
  for (const fav of favorites) {
    if (shouldHideModel({ providerId: fav.providerId, modelId: fav.modelId, agent })) {
      continue;
    }
    const provider = favoriteProviders.find((lp) => lp.id === fav.providerId);
    const model = provider?.models.find((m) => m.id === fav.modelId);
    if (provider && model) available.push({ provider, model });
  }
  return available;
}
function favoriteRecentKeys(available, prefs) {
  const ranks = /* @__PURE__ */ new Map();
  for (const [providerId, modelIds] of Object.entries(prefs.recentModelsByProvider ?? {})) {
    modelIds.forEach((modelId, index) => {
      ranks.set(`${providerId}::${modelId}`, index);
    });
  }
  return available.map((entry, index) => ({ key: `${entry.provider.id}::${entry.model.id}`, index })).filter((entry) => ranks.has(entry.key)).sort((a, b) => ranks.get(a.key) - ranks.get(b.key) || a.index - b.index).slice(0, FAVORITES_PICKER_RECENT_CAP).map((entry) => entry.key);
}
async function pickFavoriteStartModel(compatible, favorites, agent, prefs, refresh, wrapProvider = identityProvider) {
  const byKey = /* @__PURE__ */ new Map();
  const buildProvider = () => {
    byKey.clear();
    const available = listAvailableFavorites(compatible, favorites, agent, wrapProvider);
    if (available.length === 0) return null;
    const models = [];
    for (const entry of available) {
      const key = `${entry.provider.id}::${entry.model.id}`;
      byKey.set(key, entry);
      models.push({ ...entry.model, id: key });
    }
    return { id: FAVORITES_PICKER_PROVIDER_ID, name: "Favorites Catalog", apiKey: "favorites-picker", models };
  };
  while (true) {
    const provider = buildProvider();
    if (!provider) return null;
    const recents = favoriteRecentKeys(
      Array.from(byKey.values()),
      prefs
    );
    const pickerPrefs = {
      ...prefs,
      recentModelsByProvider: {
        ...prefs.recentModelsByProvider ?? {},
        [FAVORITES_PICKER_PROVIDER_ID]: recents
        // The synthetic provider is the only list shown, so a stale real-model
        // lastModel must not preselect a different entry.
      },
      lastModel: void 0
    };
    let didRefresh = false;
    const picked = await pickProviderModel(provider, pickerPrefs, {
      message: "Which model?",
      maxRecent: FAVORITES_PICKER_RECENT_CAP,
      refresh: refresh && (async () => {
        await refresh();
        didRefresh = true;
      })
    });
    if (didRefresh) continue;
    if (picked === "back") return "back";
    if (!picked) return null;
    return byKey.get(picked.id) ?? null;
  }
}
function resolveBootSelection(compatible, launchProvider, launchModel, wrapProvider = identityProvider) {
  const foundProvider = compatible.find((provider2) => provider2.id === launchProvider);
  if (!foundProvider) {
    return { error: `Provider not found: ${launchProvider}` };
  }
  const provider = wrapProvider(foundProvider);
  const model = provider.models.find((m) => m.id === launchModel);
  if (!model) {
    return { error: `Model ${launchModel} not found on provider ${foundProvider.name}` };
  }
  return { provider, model };
}
function buildCodexProxyRoutesFromResolved(resolved, providersById) {
  const skippedOAuth = [];
  const routes = resolved.map((r) => {
    const provider = providersById.get(r.providerId);
    if (!provider) return void 0;
    const model = r.model;
    if (!r.apiKey && provider.authType === "oauth") {
      skippedOAuth.push(`${r.providerId}/${model.id}`);
      return void 0;
    }
    const route = resolveCodexRoute(provider, model, r.apiKey);
    return {
      modelId: codexCliFavoritesSlug(r.providerId, model.id),
      npm: route.npm,
      apiKey: route.apiKey,
      baseURL: route.baseURL,
      upstreamModelId: route.upstreamModelId,
      providerId: route.providerId,
      authType: route.authType,
      oauthAccountId: route.oauthAccountId,
      providerData: route.providerData,
      contextWindow: route.contextWindow,
      // Reasoning metadata decides whether a picked effort can be translated
      // at all (e.g. OpenRouter's supportedParameters gate). Dropping these
      // silently turned every effort selection into a no-op on the wire.
      supportedParameters: route.supportedParameters,
      reasoning: route.reasoning,
      interleavedReasoningField: route.interleavedReasoningField,
      reasoningEffortLevels: route.reasoningEffortLevels,
      reasoningEffortConflict: route.reasoningEffortConflict,
      headers: route.headers
    };
  }).filter((r) => r !== void 0);
  if (skippedOAuth.length > 0) {
    p5.log.warn(
      `Skipped ${skippedOAuth.length} OAuth favorite(s) (OAuth auth not supported in favorites catalog): ${skippedOAuth.join(", ")}`
    );
  }
  return routes;
}
async function resolveCodexFavorites(activeProvider, selectedModel, compatible, favorites, agent, max = 20) {
  const ctx = {
    agent,
    localProviders: compatible,
    findLocalModel: (pid, mid) => {
      const provider = compatible.find((lp) => lp.id === pid);
      const model = provider?.models.find((m) => m.id === mid);
      return provider && model ? { provider, model } : void 0;
    }
  };
  const startingResolved = activeProvider && selectedModel ? await resolveFavorite({ providerId: activeProvider.id, modelId: selectedModel.id }, ctx) : void 0;
  const { resolved, droppedFavorites } = await buildFavoritesList(
    startingResolved,
    favorites,
    ctx,
    max
  );
  if (droppedFavorites.length > 0) {
    p5.log.warn(
      `Skipped ${droppedFavorites.length} stale/unauthorized favorite(s): ${droppedFavorites.map((f) => `${f.providerId}:${f.modelId}`).join(", ")}`
    );
  }
  return {
    resolvedFavorites: resolved,
    providersById: new Map(compatible.map((lp) => [lp.id, lp]))
  };
}
function assertConfiguredCodexSubagentsResolved(configured, resolved) {
  const resolvedKeys = new Set(
    resolved.subagents.map((entry) => `${entry.providerId}:${entry.model.id}`)
  );
  const missing = configured.filter((entry) => !resolvedKeys.has(`${entry.providerId}:${entry.modelId}`));
  if (missing.length === 0) return;
  throw new Error(
    `Configured Codex Sub-agent model(s) are unavailable for this launch: ${missing.map((entry) => `${entry.providerId}:${entry.modelId}`).join(", ")}. Check the provider credential and refresh the provider model catalog. Mixed mode was not started.`
  );
}
async function resolveCodexMixedModels(input) {
  const ctx = {
    agent: "codex",
    localProviders: input.compatible,
    findLocalModel: (providerId, modelId) => {
      const provider = input.compatible.find((lp) => lp.id === providerId);
      const model = provider?.models.find((m) => m.id === modelId);
      return provider && model ? { provider, model } : void 0;
    }
  };
  const selected = input.selectedModel ? await resolveFavorite({ providerId: input.activeProvider.id, modelId: input.selectedModel.id }, ctx) : void 0;
  if (input.selectedModel && !selected) throw new Error("Selected Codex model is no longer available");
  const catalogModels = input.allProviderModels ? input.activeProvider.models.map((model) => ({ providerId: input.activeProvider.id, modelId: model.id })) : input.generalFavorites;
  const visibleResult = await buildFavoritesList(selected, catalogModels, ctx, input.allProviderModels ? 50 : 20, { trackCapacitySkipped: true });
  const visible = visibleResult.resolved;
  const subagentResult = await buildFavoritesList(void 0, input.subagentFavorites, ctx, 20, { trackCapacitySkipped: true });
  const all = [...visible];
  for (const entry of subagentResult.resolved) {
    const key = `${entry.providerId}\0${entry.model.id}`;
    if (!all.some((existing) => `${existing.providerId}\0${existing.model.id}` === key)) all.push(entry);
  }
  return {
    selected,
    visible,
    subagents: subagentResult.resolved,
    all,
    providersById: new Map(input.compatible.map((provider) => [provider.id, provider])),
    dropped: [...visibleResult.droppedFavorites, ...subagentResult.droppedFavorites],
    capacitySkipped: [...visibleResult.capacitySkippedFavorites, ...subagentResult.capacitySkippedFavorites]
  };
}

// src/providers-command.ts
import pc4 from "picocolors";
import * as p8 from "@clack/prompts";
init_provider_templates();

// src/manual-model-wizard.ts
import * as p6 from "@clack/prompts";
async function runManualModelAddFlow(provider) {
  const modelId = await p6.text({ message: "Exact model ID from your provider", placeholder: "e.g. deepseek-v4.1-flash-expires-on-0910", validate: modelIdError });
  if (p6.isCancel(modelId)) return 0;
  const displayName = await p6.text({
    message: "Display name (optional)",
    defaultValue: modelId,
    validate: (value) => value && (value.length > 200 || /[\u0000-\u001f\u007f]/u.test(value)) ? "Use at most 200 characters without control characters." : void 0
  });
  if (p6.isCancel(displayName)) return 0;
  const context = await p6.text({
    message: "Context size in tokens (optional \u2014 leave blank if unknown)",
    validate: (value) => contextWindowError(value?.trim() ? Number(value) : void 0)
  });
  if (p6.isCancel(context)) return 0;
  const contextText = typeof context === "string" ? context.trim() : "";
  const confirmed = await p6.confirm({ message: "Test & add? Sends three small requests to this provider; API charges may apply.", initialValue: true });
  if (p6.isCancel(confirmed) || !confirmed) return 0;
  const spinner11 = p6.spinner();
  spinner11.start("Testing generation, streaming and tool round-trip (up to 90 seconds)\u2026");
  const result = await addManualModel({
    providerId: provider.id,
    modelId: String(modelId),
    displayName: String(displayName),
    ...contextText ? { contextWindow: Number(contextText) } : {}
  });
  spinner11.stop(result.ok ? "Validation passed" : "Validation failed");
  if (!result.ok) {
    p6.log.error(result.error ?? "Model was not added.");
    return 1;
  }
  p6.log.success(`${result.model.name} added. Manual models are preserved when you refresh the catalog.`);
  p6.log.info("Generation, streaming and tools passed. Pricing and vision support are unknown; context size is user-supplied if set.");
  return 0;
}
async function runManualModelRemoveFlow(provider) {
  const models = provider.manualModels ?? [];
  if (!models.length) return 0;
  const id = await p6.select({ message: "Remove which manual model?", options: models.map((m) => ({ value: m.id, label: m.name, hint: m.id })) });
  if (p6.isCancel(id)) return 0;
  const confirmed = await p6.confirm({ message: `Remove the manual entry for ${id}?`, initialValue: false });
  if (p6.isCancel(confirmed) || !confirmed) return 0;
  const result = removeManualModel(provider.id, String(id));
  if (!result.ok) {
    p6.log.error(result.error ?? "Could not remove model.");
    return 1;
  }
  p6.log.success("Manual entry removed. If the provider now lists this ID, its discovered entry remains available.");
  return 0;
}

// src/vertex-models-wizard.ts
import * as p7 from "@clack/prompts";
async function runVertexModelAddFlow() {
  const current = loadVertexModelEntries();
  const modelId = await p7.text({
    message: "Vertex model ID",
    placeholder: "e.g. claude-haiku-5-5",
    validate: (value) => modelIdError(value) ?? (current.some((m) => m.id === value?.trim()) ? "Already in your list." : void 0)
  });
  if (p7.isCancel(modelId)) return 0;
  const id = String(modelId).trim();
  const displayName = await p7.text({
    message: "Display name",
    initialValue: vertexModelDisplayName(id),
    validate: (value) => !value?.trim() || value.length > 200 || /[\u0000-\u001f\u007f]/u.test(value) ? "Use 1\u2013200 characters without control characters." : void 0
  });
  if (p7.isCancel(displayName)) return 0;
  const spinner11 = p7.spinner();
  spinner11.start(`Checking that your Vertex project can use ${id}\u2026`);
  const access = await checkVertexModelAccess(id);
  spinner11.stop(access.ok ? "Model is available" : "Model check failed");
  if (!access.ok) {
    p7.log.error(access.error ?? "Vertex rejected the test request.");
    p7.log.info("Check the model ID, and that this Claude model is enabled for your project in Vertex AI Model Garden.");
    return 1;
  }
  const result = addVertexModelEntry({ id, display_name: String(displayName).trim() });
  if (!result.ok) {
    p7.log.error(result.error ?? "Model was not added.");
    return 1;
  }
  p7.log.success(`${String(displayName).trim()} added. It appears in launch pickers from the next launch.`);
  return 0;
}
async function runVertexModelRemoveFlow() {
  const current = loadVertexModelEntries();
  const ids = await p7.multiselect({
    message: "Remove which models? (space to select, enter to confirm)",
    options: current.map((m) => ({ value: m.id, label: m.display_name, hint: m.id })),
    required: false
  });
  if (p7.isCancel(ids) || ids.length === 0) return 0;
  const result = removeVertexModelEntries(ids);
  if (!result.ok) {
    p7.log.error(result.error ?? "Could not remove models.");
    return 1;
  }
  p7.log.success(`Removed ${ids.length} model${ids.length === 1 ? "" : "s"}.`);
  return 0;
}
async function runVertexModelResetFlow() {
  const confirmed = await p7.confirm({
    message: `Replace your list with Relay's latest ${DEFAULT_VERTEX_MODELS.length} models? Future Relay updates will keep it current.`,
    initialValue: false
  });
  if (p7.isCancel(confirmed) || !confirmed) return 0;
  resetVertexModelEntries();
  p7.log.success(`Using Relay's latest list: ${DEFAULT_VERTEX_MODELS.map((m) => m.display_name).join(", ")}.`);
  return 0;
}
async function runVertexModelAccessFlow() {
  const current = loadVertexModelEntries();
  const extras = DEFAULT_VERTEX_MODELS.filter((d) => !current.some((c) => c.id === d.id));
  const spinner11 = p7.spinner();
  spinner11.start(`Checking ${current.length + extras.length} models on project ${resolveVertexProject() ?? "(not set)"}\u2026`);
  const outcome = await filterVertexModelsByAccess([...current, ...extras]);
  spinner11.stop(outcome.aborted ? "Check failed" : "Check complete");
  if (outcome.aborted) {
    p7.log.error(outcome.abortDetail ?? "Vertex AI rejected the request.");
    p7.log.info("Nothing was changed. Check your gcloud login and that your account can use Vertex AI in this project.");
    return 1;
  }
  const removed = outcome.removed.filter((r) => current.some((c) => c.id === r.entry.id));
  let next = current.filter((c) => !removed.some((r) => r.entry.id === c.id));
  const nowAvailable = extras.filter((e) => outcome.confirmedIds.includes(e.id));
  if (nowAvailable.length > 0) {
    const chosen = await p7.multiselect({
      message: "These models are now available to your project. Add them?",
      options: nowAvailable.map((m) => ({ value: m.id, label: m.display_name, hint: m.id })),
      initialValues: nowAvailable.map((m) => m.id),
      required: false
    });
    if (!p7.isCancel(chosen)) next = [...next, ...nowAvailable.filter((m) => chosen.includes(m.id))];
  }
  for (const r of removed) p7.log.warn(`Removed ${r.entry.display_name}: ${r.reason}.`);
  const unchecked = next.filter((m) => current.some((c) => c.id === m.id) && !outcome.confirmedIds.includes(m.id));
  if (unchecked.length > 0) {
    p7.log.info(`Couldn't confirm ${unchecked.map((m) => m.display_name).join(", ")} right now (rate limit or outage) \u2014 kept in your list.`);
  }
  if (next.length === 0) {
    p7.log.error("None of your models are available to this project, so the list was left unchanged.");
    return 1;
  }
  const changed = next.length !== current.length || next.some((m, i) => m.id !== current[i]?.id);
  if (!changed) {
    if (unchecked.length === 0) p7.log.success(`All ${current.length} models in your list are available.`);
    return 0;
  }
  saveVertexModelEntries(next);
  const added = next.length - (current.length - removed.length);
  p7.log.success(`Model list updated: ${next.length} models${added > 0 ? `, ${added} added` : ""}${removed.length ? `, ${removed.length} removed` : ""}.`);
  return 0;
}

// src/usage/format.ts
function resetText(resetsAt, now) {
  if (!resetsAt) return "";
  const ms = Date.parse(resetsAt) - now;
  if (!Number.isFinite(ms)) return "";
  if (ms <= 0) return "reset";
  const minutes = Math.round(ms / 6e4);
  if (minutes < 60) return `resets in ${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 48) return `resets in ${hours}h ${minutes % 60}m`;
  return `resets in ${Math.round(hours / 24)}d`;
}
function formatUsd(amount) {
  return `US$${amount.toFixed(2)}`;
}
function effectiveUsedPercent(window, now = Date.now()) {
  if (window.resetsAt && Date.parse(window.resetsAt) <= now) return 0;
  return window.usedPercent;
}
function formatUsageWindow(window, now = Date.now()) {
  const used = effectiveUsedPercent(window, now);
  const pct = used === null ? "unknown" : `${Math.round(used)}% used`;
  const counts = window.limit !== void 0 && window.remaining !== void 0 ? ` (${window.remaining}/${window.limit} left)` : "";
  const reset = resetText(window.resetsAt, now);
  return `${window.label}: ${pct}${counts}${reset ? ` \xB7 ${reset}` : ""}`;
}
function formatAccountUsage(account, now = Date.now()) {
  const head = `${account.providerName} (${account.providerId})`;
  if (account.status === "unsupported") return [`${head}: usage not available for this provider`];
  if (account.status === "unchecked") return [`${head}: not checked yet`];
  const lines = [head];
  if (account.error) lines.push(`  ! ${account.error.message}${account.windows.length ? " Showing the last reading." : ""}`);
  if (account.limitReached) lines.push("  ! Limit reached");
  for (const window of account.windows) lines.push(`  ${formatUsageWindow(window, now)}`);
  for (const balance of account.balances ?? []) lines.push(`  ${balance.label}: ${formatUsd(balance.amount)}`);
  if (account.status === "ok" && !account.windows.length && !account.balances?.length) lines.push("  No usage limits reported");
  return lines;
}

// src/providers-command.ts
function parseProvidersArgs(args) {
  if (args.length === 0) return { subcommand: "hub", showHelp: false };
  const [first, ...rest] = args;
  if (first === "--help" || first === "-h") return { subcommand: "help", showHelp: true };
  if (first === "add") {
    const addAccount = rest.includes("--new");
    const operands = rest.filter((arg) => arg !== "--new");
    const unknownOption = operands.find((arg) => arg.startsWith("-"));
    if (unknownOption) return { subcommand: "add", showHelp: false, error: `Unknown add option: ${unknownOption}` };
    if (operands.length > 1) return { subcommand: "add", showHelp: false, error: `Unknown add option: ${operands[1]}` };
    if (addAccount && operands.length === 0) return { subcommand: "add", showHelp: false, error: "Usage: relay-ai providers add <id> --new" };
    if (operands.length === 1) return { subcommand: "add", showHelp: false, addTemplateId: operands[0], ...addAccount ? { addAccount } : {} };
    return { subcommand: "add", showHelp: false };
  }
  if (first === "import") {
    if (rest.length > 0) return { subcommand: "import", showHelp: false, error: `Unknown import option: ${rest[0]}` };
    return { subcommand: "import", showHelp: false };
  }
  if (first === "list") {
    if (rest.length > 0) return { subcommand: "list", showHelp: false, error: `Unknown list option: ${rest[0]}` };
    return { subcommand: "list", showHelp: false };
  }
  if (first === "auth") {
    if (rest.length === 0) return { subcommand: "auth", showHelp: true };
    let authMethod;
    let addAccount = false;
    const positional = [];
    for (const arg of rest) {
      if (arg === "--native") authMethod = "native";
      else if (arg === "--broker") authMethod = "broker";
      else if (arg === "--new") addAccount = true;
      else if (arg.startsWith("-")) {
        return { subcommand: "auth", showHelp: false, error: `Unknown auth option: ${arg}` };
      } else {
        positional.push(arg);
      }
    }
    if (positional.length !== 1) {
      return { subcommand: "auth", showHelp: false, error: "Usage: relay-ai providers auth <id>" };
    }
    return { subcommand: "auth", showHelp: false, removeId: positional[0], authMethod, ...addAccount ? { addAccount } : {} };
  }
  if (first === "remove") {
    if (rest.length === 0) return { subcommand: "remove", showHelp: false, error: "Usage: relay-ai providers remove <id>" };
    if (rest.length > 1) return { subcommand: "remove", showHelp: false, error: `Unknown remove option: ${rest[1]}` };
    return { subcommand: "remove", showHelp: false, removeId: rest[0] };
  }
  if (first === "rename") {
    if (rest.length < 2) return { subcommand: "rename", showHelp: false, error: "Usage: relay-ai providers rename <id> <new name>" };
    return { subcommand: "rename", showHelp: false, removeId: rest[0], renameName: rest.slice(1).join(" ") };
  }
  if (first === "trust-certs") {
    const mode = rest[0] ?? "status";
    if (rest.length > 1 || mode !== "on" && mode !== "off" && mode !== "status") {
      return { subcommand: "trust-certs", showHelp: false, error: "Usage: relay-ai providers trust-certs [on|off|status]" };
    }
    return { subcommand: "trust-certs", showHelp: false, trustMode: mode };
  }
  if (first === "usage") {
    const usageJson = rest.includes("--json");
    const usageSaved = rest.includes("--saved");
    const operands = rest.filter((arg) => arg !== "--json" && arg !== "--saved");
    const unknownOption = operands.find((arg) => arg.startsWith("-"));
    if (unknownOption) return { subcommand: "usage", showHelp: false, error: `Unknown usage option: ${unknownOption}` };
    if (operands.length > 1) return { subcommand: "usage", showHelp: false, error: "Usage: relay-ai providers usage [id] [--json] [--saved]" };
    return { subcommand: "usage", showHelp: false, removeId: operands[0], usageJson, usageSaved };
  }
  if (first === "refresh-models") {
    if (rest.length === 0) return { subcommand: "refresh-models", showHelp: false };
    if (rest.length > 1) return { subcommand: "refresh-models", showHelp: false, error: `Unknown refresh-models option: ${rest[1]}` };
    return { subcommand: "refresh-models", showHelp: false, removeId: rest[0] };
  }
  return { subcommand: "hub", showHelp: false, error: `Unknown providers subcommand: ${first}` };
}
function providersHelpText() {
  return `${pc4.bold("relay-ai providers")} \u2014 manage your AI providers

${pc4.bold("Usage:")}
  relay-ai providers
  relay-ai providers add [id] [--new]
  relay-ai providers import
  relay-ai providers list
  relay-ai providers remove <id>
  relay-ai providers rename <id> <new name>
  relay-ai providers refresh-models [id]
  relay-ai providers usage [id] [--json] [--saved]
  relay-ai providers auth <id> [--new]
  relay-ai providers trust-certs [on|off|status]

${pc4.bold("Subcommands:")}
  (none)      Provider hub wizard ${pc4.dim("[Phase 1.1]")}
  add         Add a provider (Groq, Mistral, Together AI, \u2026); with --new, a second account of one ${pc4.dim("[Phase 1.1]")}
  import      Optional one-time import from OpenCode CLI ${pc4.dim("[Phase 1.0]")}
  auth        Sign in with OAuth (Antigravity, Claude Code, GitHub Copilot, xAI, OpenAI, ClinePass); --new adds a second account
  list        Show configured providers ${pc4.dim("[Phase 1.0]")}
  remove      Remove a provider by id ${pc4.dim("[Phase 1.1]")}
  rename      Change a provider's display name (id and keys stay the same)
  refresh-models  Update cached model lists ${pc4.dim("[Phase 1.2]")}
  usage       Check plan usage for signed-in accounts now (--saved: last reading, no network)
  trust-certs Trust this computer's certificates, for company servers behind a VPN (off by default)`;
}
function providerLabel(name, modelCount, enabled) {
  return `${fmtEnabledStar(enabled)} ${fmtProvider(name)} ${pc4.dim(`(${modelCount} model${modelCount === 1 ? "" : "s"})`)}`;
}
async function runProvidersImport() {
  const registry = loadRegistry();
  const hasExisting = registry.providers.length > 0;
  const resolveConflict = hasExisting ? async (ctx) => {
    printImportConflictPanel(ctx.existing.name, ctx.existingKeyHint, ctx.incomingKeyHint);
    const choice = await p8.select({
      message: "Which configuration should we keep?",
      options: [
        { value: "keep", label: pc4.cyan("Keep mine"), hint: "Leave your current relay-ai config unchanged" },
        { value: "import", label: pc4.cyan("Use imported"), hint: "Replace with OpenCode settings and refresh models" },
        { value: "skip", label: pc4.dim("Skip this provider"), hint: "" }
      ]
    });
    if (p8.isCancel(choice)) return "skip";
    return choice;
  } : void 0;
  const spinner11 = p8.spinner();
  spinner11.start("Importing from OpenCode...");
  const result = await importFromOpencode({ resolveConflict });
  spinner11.stop("");
  if (result.error) {
    p8.log.error(result.error);
    return 1;
  }
  if (result.imported.length === 0 && result.skipped.length === 0) {
    p8.log.warn("No configured providers found in OpenCode.");
    p8.log.info("Add providers in OpenCode first, or use relay-ai providers add.");
    return 0;
  }
  if (result.authFileWarning) {
    p8.log.warn(result.authFileWarning);
  }
  const importedNames = result.imported.map((pr) => pr.name).join(", ");
  const modelTotal = result.imported.reduce((n, pr) => n + (pr.modelsCache?.models.length ?? 0), 0);
  const credNote = result.oauthImported > 0 ? ` (${result.oauthImported} via OAuth)` : "";
  p8.log.success(
    `Imported ${importedNames} \u2014 ${modelTotal} model${modelTotal === 1 ? "" : "s"}, ${result.keysSaved} credential${result.keysSaved === 1 ? "" : "s"} saved to Keychain${credNote}.`
  );
  if (result.skipped.length > 0) {
    for (const s of result.skipped) {
      const reason = s.reason === "user-skipped" ? "skipped by you" : s.reason === "conflict-kept" ? "kept your existing config" : s.reason === "oauth-no-token" ? "OAuth provider in OpenCode but not signed in \u2014 run relay-ai providers auth" : s.reason === "no-api-key" ? "API key is not available to import \u2014 use relay-ai providers add" : s.reason === "manual-only" ? "uses gcloud/AWS credentials \u2014 not importable via API key" : s.reason === "placeholder-key" ? "placeholder API key \u2014 provider not imported" : s.reason === "invalid-key" ? "API key failed verification \u2014 provider not imported" : s.reason === "credential-save-failed" ? "could not save credential \u2014 provider not imported" : s.reason;
      p8.log.warn(`Skipped ${s.name} (${s.id}): ${reason}`);
    }
  }
  if (result.keysSkipped.length > 0) {
    for (const k of result.keysSkipped) {
      if (k.detail) {
        p8.log.info(`${k.name} (${k.id}): ${k.detail}`);
      }
    }
  }
  if (result.imported.length > 0) {
    const refreshSpinner = p8.spinner();
    refreshSpinner.start("Fetching model capabilities from providers...");
    const registry2 = loadRegistry();
    await refreshProviderModelsBatch(
      result.imported,
      async (pr) => resolveProviderCredential(pr.id, pr.authRef),
      registry2
    );
    refreshSpinner.stop("Model capabilities refreshed.");
  }
  return 0;
}
async function confirmReplaceSignIn(providerId) {
  if (!process.stdin.isTTY) return true;
  const target = loadRegistry().providers.find(
    (pr) => pr.id === toOAuthRegistryId(providerId) && pr.authType === "oauth"
  );
  if (!target || !await readStoredOAuthCredential(target.authRef)) return true;
  const account = await readOAuthAccountLabel(target);
  const answer = await p8.confirm({
    message: `Replace the sign-in for "${target.name}"${account ? ` (${account})` : ""}? The current login will be overwritten. Choose "Add another account" instead to keep it.`,
    initialValue: false
  });
  return !p8.isCancel(answer) && answer === true;
}
async function runProvidersAuth(providerId, method, opts = {}) {
  try {
    if (!opts.addAccount && !await confirmReplaceSignIn(providerId)) {
      p8.cancel("Cancelled.");
      return 0;
    }
    const result = await authenticateProvider(providerId, { method, ...opts.addAccount ? { addAccount: true } : {} });
    p8.log.success(`Signed in to ${result.registryProvider.name} \u2014 credential saved to Keychain.`);
    return 0;
  } catch (err) {
    if (err instanceof Error && err.message === "Cancelled") {
      p8.cancel("Cancelled.");
      return 0;
    }
    p8.log.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}
async function runProvidersRefreshModels(providerId) {
  const resolveKey = async (provider) => resolveProviderCredential(provider.id, provider.authRef);
  if (providerId) {
    const registry = loadRegistry();
    const provider = registry.providers.find((p17) => p17.id === providerId);
    if (!provider) {
      p8.log.error(`Provider not found: ${providerId}`);
      return 1;
    }
    const spinner12 = p8.spinner();
    spinner12.start(`Refreshing ${provider.name}...`);
    const key = await resolveRefreshCredential(
      provider,
      async (p17) => resolveProviderCredential(p17.id, p17.authRef)
    );
    const result = await refreshProviderModels(providerId, key);
    spinner12.stop("");
    if (result.skipped) {
      const countNote = result.modelCount ? ` (${result.modelCount} cached models kept)` : "";
      p8.log.warn(`${result.name}: ${result.reason}${countNote}`);
      return 0;
    }
    if (!result.ok) {
      p8.log.error(`${result.name}: ${result.reason ?? "Refresh failed."}`);
      return 1;
    }
    const diff = result.previousModelCount === void 0 ? 0 : (result.modelCount ?? 0) - result.previousModelCount;
    const diffStr = result.previousModelCount === void 0 ? "" : diff > 0 ? ` (+${diff})` : diff < 0 ? ` (${diff})` : "";
    p8.log.success(`${result.name}: ${result.modelCount} model${result.modelCount === 1 ? "" : "s"} updated${diffStr}.`);
    if (result.notice) {
      p8.log.info(result.notice);
    }
    if (result.reason) {
      p8.log.warn(result.reason);
    }
    return 0;
  }
  const spinner11 = p8.spinner();
  spinner11.start("Refreshing model lists...");
  const { refreshed } = await refreshAllProviderModels(resolveKey);
  spinner11.stop("");
  const ok = refreshed.filter((r) => r.ok && !r.skipped);
  const skipped = refreshed.filter((r) => r.skipped);
  const failed = refreshed.filter((r) => !r.ok);
  if (ok.length > 0) {
    p8.log.success(`Updated ${ok.length} provider${ok.length === 1 ? "" : "s"}.`);
    for (const r of ok) {
      const diff = r.previousModelCount === void 0 ? 0 : (r.modelCount ?? 0) - r.previousModelCount;
      const diffStr = r.previousModelCount === void 0 ? "" : diff > 0 ? ` (+${diff})` : diff < 0 ? ` (${diff})` : "";
      p8.log.info(`  ${r.name}: ${r.modelCount} model${r.modelCount === 1 ? "" : "s"}${diffStr}`);
      if (r.notice) {
        p8.log.info(`  ${r.notice}`);
      }
      if (r.reason) {
        p8.log.warn(`  ${r.reason}`);
      }
    }
  }
  for (const r of skipped) {
    const countNote = r.modelCount ? ` (${r.modelCount} cached models kept)` : "";
    p8.log.warn(`Skipped ${r.name}: ${r.reason}${countNote}`);
  }
  for (const r of failed) {
    p8.log.error(`${r.name}: ${r.reason ?? "Refresh failed."}`);
  }
  return failed.length > 0 ? 1 : 0;
}
async function runProvidersList() {
  const entries = await resolveProvidersForDisplay();
  if (entries.length === 0) {
    p8.log.info("No providers configured. Run relay-ai providers add or import.");
    return 0;
  }
  console.log("");
  for (const entry of entries) {
    const status = entry.enabled ? pc4.green("\u25CF") : pc4.dim("\u25CB");
    console.log(
      `  ${status} ${pc4.bold(entry.name)} ${pc4.dim(`(${entry.id})`)} \u2014 ${entry.modelCount} model${entry.modelCount === 1 ? "" : "s"}, auth: ${entry.authLabel}`
    );
  }
  console.log("");
  return 0;
}
async function pickTemplateFromCatalog() {
  while (true) {
    const registry = loadRegistry();
    const configuredIds = new Set(registry.providers.map((p17) => p17.id));
    const templates = listAddableTemplates(configuredIds);
    if (templates.length === 0) return null;
    const method = await p8.select({
      message: `Choose a provider (${templates.length} available)`,
      options: [
        { value: "search", label: "Search providers", hint: "e.g. gro, mistral, together" },
        { value: "browse", label: "Browse all providers", hint: "Scroll the full list" },
        { value: "back", label: "Back", hint: "" }
      ]
    });
    if (p8.isCancel(method) || method === "back") return null;
    if (method === "browse") {
      const options2 = templates.map((t) => ({
        value: t.id,
        label: t.name,
        hint: t.npm
      }));
      const picked2 = await p8.select({ message: "Select a provider", options: options2 });
      if (p8.isCancel(picked2)) continue;
      const template2 = templates.find((t) => t.id === picked2);
      if (template2) return template2;
      continue;
    }
    const searchInput = await p8.text({
      message: "Search providers:",
      placeholder: "e.g. groq, mistral, openrouter"
    });
    if (p8.isCancel(searchInput)) continue;
    const query = String(searchInput);
    const matched = filterTemplates(templates, query);
    if (matched.length === 0) {
      const alreadyAdded = filterTemplates(listSupportedTemplates(), query).filter((t) => configuredIds.has(t.id));
      if (alreadyAdded.length > 0) {
        p8.log.info(`Already configured: ${alreadyAdded.map((t) => t.name).join(", ")}`);
      } else {
        p8.log.warn("No providers match \u2014 try a different search");
      }
      continue;
    }
    const options = matched.map((t) => ({
      value: t.id,
      label: t.name,
      hint: t.npm
    }));
    const picked = await p8.select({
      message: matched.length === 1 ? "Match found" : `Select provider (${matched.length} matches)`,
      options
    });
    if (p8.isCancel(picked)) continue;
    const template = matched.find((t) => t.id === picked);
    if (template) return template;
  }
}
function hasApiAndOAuth(template) {
  const methods = template.authMethods ?? [template.authType];
  return methods.includes("api") && methods.includes("oauth");
}
async function offerTrustSystemCerts() {
  if (!isSystemCaSupported() || isSystemCaActive()) return false;
  p8.log.warn(TRUST_SYSTEM_CERTS_NOTICE);
  const yes = await p8.confirm({
    message: "Trust this computer's certificates and try again?",
    initialValue: false
  });
  if (p8.isCancel(yes) || !yes) return false;
  const applied = applySystemCaTrust();
  if (!applied.ok) {
    p8.log.error(applied.reason ?? "Could not trust system certificates.");
    return false;
  }
  setTrustSystemCertificates(true);
  p8.log.info("Saved. Turn it off any time: relay-ai providers trust-certs off");
  return true;
}
async function runProvidersTrustCerts(mode) {
  if (mode === "status") {
    const saved = getTrustSystemCertificates();
    p8.log.info(`Trust this computer's certificates: ${saved ? "ON" : "OFF"}${!saved && isSystemCaActive() ? " (active for this run via NODE_USE_SYSTEM_CA)" : ""}`);
    return 0;
  }
  if (mode === "off") {
    revertSystemCaTrust();
    setTrustSystemCertificates(false);
    p8.log.success("Certificate trust is OFF. Relay trusts only its built-in certificate list.");
    return 0;
  }
  if (!isSystemCaSupported()) {
    p8.log.error(`This Node version (${process.version}) cannot do this at runtime. Update Node to 22.19 or newer, or start Relay with NODE_USE_SYSTEM_CA=1.`);
    return 1;
  }
  p8.log.warn(TRUST_SYSTEM_CERTS_NOTICE);
  const yes = await p8.confirm({ message: "Turn it on?", initialValue: false });
  if (p8.isCancel(yes) || !yes) {
    p8.cancel("Cancelled. Nothing changed.");
    return 0;
  }
  const applied = applySystemCaTrust();
  if (!applied.ok) {
    p8.log.error(applied.reason ?? "Could not trust system certificates.");
    return 1;
  }
  setTrustSystemCertificates(true);
  p8.log.success("Certificate trust is ON. Turn it off any time: relay-ai providers trust-certs off");
  return 0;
}
function showProviderAddFailure(error, hint, fallback) {
  printPanel(pc4.red("Provider was not added"), [
    pc4.white(error ?? fallback),
    pc4.dim("No changes were saved."),
    ...hint ? [pc4.white(hint)] : []
  ]);
}
async function runDualAuthTemplateFlow(template, existing) {
  const method = await p8.select({
    message: existing ? `Change ${template.name} authentication` : `How would you like to connect to ${template.name}?`,
    options: [
      {
        value: "api",
        label: "Use an API key",
        hint: existing?.authType === "api" ? "Replace the current API key" : "Use your ClinePass API key"
      },
      {
        value: "oauth",
        label: "Sign in with ClinePass",
        hint: "One-time device code; uses your ClinePass account"
      },
      { value: "back", label: "Back", hint: "" }
    ]
  });
  if (p8.isCancel(method) || method === "back") return 0;
  if (method === "oauth") {
    return runProvidersAuth(template.id);
  }
  if (template.signupUrl) {
    printPanel(fmtProvider(template.name), [
      `${pc4.white("Get an API key at:")} ${fmtUrl(template.signupUrl)}`
    ]);
  }
  const apiKeyInput = await p8.password({
    message: `Paste your ${template.name} API key:`,
    validate: (value) => value.trim() ? void 0 : "Key cannot be empty"
  });
  if (p8.isCancel(apiKeyInput)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  const apiKey = String(apiKeyInput).trim();
  if (!apiKey) {
    showProviderAddFailure("Key cannot be empty.", void 0, "Could not add provider.");
    return 1;
  }
  const spinner11 = p8.spinner();
  spinner11.start(`Testing connection to ${template.name}...`);
  const result = await addProviderFromTemplate(template, apiKey, {
    replaceExisting: Boolean(existing)
  });
  spinner11.stop("");
  if (!result.added) {
    showProviderAddFailure(result.error, result.hint, "Could not add provider.");
    return 1;
  }
  logConnected(template.name, result.modelCount ?? 0);
  return 0;
}
async function runTemplateAddFlow(templateId, opts = {}) {
  const addAccount = opts.addAccount === true;
  const addable = addAccount ? listAccountTemplates() : listAddableTemplates(loadRegistry().providers.map((p17) => p17.id));
  if (templateId && !addable.some((t) => t.id === templateId)) {
    if (addAccount) {
      p8.log.error(`'${templateId}' does not support a second account.`);
      p8.log.info("Run relay-ai providers add to browse providers.");
    } else {
      p8.log.error(`'${templateId}' is not an addable provider, or it is already configured.`);
      p8.log.info("Run relay-ai providers list to see configured providers, or relay-ai providers add to browse.");
    }
    return 1;
  }
  if (addable.length === 0) {
    p8.log.info("All catalog providers are already configured.");
    return 0;
  }
  const template = templateId ? addable.find((t) => t.id === templateId) : await pickTemplateFromCatalog();
  if (!template) return 0;
  if (hasApiAndOAuth(template)) {
    return runDualAuthTemplateFlow(template);
  }
  if (template.modelSource === "zen-go-api" && !addAccount) {
    const existingKey = await readGlobalOpencodeCredential();
    let apiKey2 = existingKey;
    if (!apiKey2) {
      printPanel(pc4.cyan("OpenCode cloud"), [
        `${pc4.white("Get an API key at:")} ${fmtUrl("https://opencode.ai/auth")}`,
        `${pc4.dim("Uses OpenCode Zen / Go cloud models \u2014 not the same as importing from the OpenCode CLI.")}`
      ]);
      const collected = await resolveOrCollectApiKey(false, false);
      if (!collected) {
        p8.cancel("Cancelled.");
        return 0;
      }
      apiKey2 = collected;
    }
    await migrateGlobalOpencodeCredential();
    const spinner12 = p8.spinner();
    spinner12.start(`Adding ${template.name}...`);
    const result2 = await addOpencodeCloudFromApiKey(apiKey2);
    spinner12.stop("");
    if (!result2.added) {
      p8.log.warn(result2.error ?? "OpenCode Zen / Go is already configured.");
      if (result2.hint) p8.log.info(result2.hint);
      return 0;
    }
    if (result2.hint) {
      p8.log.warn(`Added ${template.name}. ${result2.hint}`);
    } else {
      p8.log.success(`Added ${template.name} \u2014 ${fmtCount(result2.modelCount ?? 0, "model")} updated.`);
    }
    return 0;
  }
  if (template.signupUrl) {
    printPanel(fmtProvider(template.name), [
      `${pc4.white("Get an API key at:")} ${fmtUrl(template.signupUrl)}`
    ]);
  }
  if (template.noApiKey) {
    if (template.setupNote) printPanel(fmtProvider(template.name), [pc4.white(template.setupNote)]);
    const spinner12 = p8.spinner();
    spinner12.start(`Checking ${template.name} setup and which models your project can use...`);
    const result2 = await addProviderFromTemplate(template, template.id);
    spinner12.stop("");
    if (!result2.added) {
      showProviderAddFailure(result2.error, result2.hint, "Could not add provider.");
      return 1;
    }
    logConnected(template.name, result2.modelCount ?? 0);
    if (result2.notice) p8.log.info(result2.notice);
    return 0;
  }
  let baseUrlOverride;
  if (template.accountIdPrompt) {
    const accountInput = await p8.text({
      message: template.accountIdPrompt,
      placeholder: "e.g. 4ff191dac2d0bd7538cb1c9126594de3",
      validate: (v) => v.trim() ? void 0 : "Account ID is required"
    });
    if (p8.isCancel(accountInput)) return 0;
    const accountId = String(accountInput).trim();
    baseUrlOverride = template.defaultBaseUrl?.replace("{ACCOUNT_ID}", accountId);
  } else if (template.urlPrompt) {
    const urlInput = await p8.text({
      message: template.urlPrompt,
      initialValue: template.defaultBaseUrl,
      validate: (v) => v.trim() ? void 0 : "URL is required"
    });
    if (p8.isCancel(urlInput)) return 0;
    baseUrlOverride = String(urlInput).trim();
    const usesHttp = /^http:\/\//i.test(baseUrlOverride);
    if (usesHttp) {
      p8.log.warn("HTTP is not encrypted. Use it only for trusted local or LAN servers, like Ollama on your own network.");
    }
    const valid = await validateCustomEndpointUrl(baseUrlOverride, { allowInsecureLocal: usesHttp });
    if (!valid.ok) {
      p8.log.error(valid.error ?? "Invalid URL");
      if (valid.hint) p8.log.info(valid.hint);
      return 1;
    }
  }
  const apiKeyMsg = template.anonymousFreeModels ? `API key (leave empty to use free models only):` : template.apiKeyOptional ? `API key (leave empty for local servers without auth):` : `Paste your ${template.name} API key:`;
  const apiKeyInput = await p8.password({
    message: apiKeyMsg,
    validate: (val) => template.apiKeyOptional ? void 0 : val.trim() ? void 0 : "Key cannot be empty"
  });
  if (p8.isCancel(apiKeyInput)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  const rawKey = String(apiKeyInput).trim();
  const apiKey = template.apiKeyOptional && !rawKey && !template.anonymousFreeModels ? template.id : rawKey;
  const spinner11 = p8.spinner();
  spinner11.start(`Testing connection to ${template.name}...`);
  const addOptions = { baseUrl: baseUrlOverride, ...addAccount ? { addAccount: true } : {} };
  let result = await addProviderFromTemplate(template, apiKey, addOptions);
  spinner11.stop("");
  if (!result.added && result.code === UNTRUSTED_CERTIFICATE_CODE) {
    p8.log.error(result.error ?? "Certificate not trusted.");
    if (await offerTrustSystemCerts()) {
      spinner11.start(`Testing connection to ${template.name}...`);
      result = await addProviderFromTemplate(template, apiKey, addOptions);
      spinner11.stop("");
    }
  }
  if (!result.added) {
    showProviderAddFailure(result.error, result.hint, "Could not add provider.");
    return 1;
  }
  logConnected(result.addedNames?.join(" + ") ?? result.provider?.name ?? template.name, result.modelCount ?? 0);
  return 0;
}
async function runCustomEndpointAddFlow() {
  const kindChoice = await p8.select({
    message: "Custom server type",
    options: [
      {
        value: "openai",
        label: "Works with most AI services",
        hint: "OpenAI-compatible API (Together, vLLM, Ollama, \u2026)"
      },
      {
        value: "anthropic",
        label: "Claude-style API servers",
        hint: "Anthropic-compatible /v1/messages passthrough"
      },
      { value: "back", label: "Back", hint: "" }
    ]
  });
  if (p8.isCancel(kindChoice) || kindChoice === "back") return 0;
  const displayName = await p8.text({
    message: "Display name:",
    placeholder: "My Work LLM",
    validate: (v) => v.trim() ? void 0 : "Name is required"
  });
  if (p8.isCancel(displayName)) return 0;
  const baseUrl = await p8.text({
    message: "Base URL:",
    placeholder: kindChoice === "openai" ? "https://api.together.xyz/v1" : "https://api.anthropic.com",
    validate: (v) => v.trim() ? void 0 : "URL is required"
  });
  if (p8.isCancel(baseUrl)) return 0;
  const usesHttp = /^http:\/\//i.test(String(baseUrl).trim());
  let allowInsecureHttp = false;
  if (usesHttp) {
    p8.log.warn("HTTP is not encrypted. Only use it for a trusted local or LAN server, like Ollama on your own network.");
    const allowLocal = await p8.confirm({
      message: "Allow insecure HTTP for this local/LAN server?",
      initialValue: true
    });
    if (p8.isCancel(allowLocal)) return 0;
    allowInsecureHttp = allowLocal === true;
  }
  const apiKey = await p8.password({
    message: "API key (leave empty for local servers without auth):"
  });
  if (p8.isCancel(apiKey)) return 0;
  const wantsHeaders = await p8.confirm({
    message: "Does this endpoint need extra custom headers? (e.g. a plan/auth-tracking header)",
    initialValue: false
  });
  if (p8.isCancel(wantsHeaders)) return 0;
  const headers = {};
  if (wantsHeaders) {
    for (; ; ) {
      const headerLine = await p8.text({
        message: "Header (leave empty when done):",
        placeholder: "X-Plan: coding"
      });
      if (p8.isCancel(headerLine)) return 0;
      const trimmed = String(headerLine).trim();
      if (!trimmed) break;
      const idx = trimmed.indexOf(":");
      if (idx < 1) {
        p8.log.warn('Use the format "Name: Value" \u2014 skipped.');
        continue;
      }
      const name = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim();
      if (name) headers[name] = value;
    }
  }
  const addInput = {
    displayName: String(displayName).trim(),
    baseUrl: String(baseUrl).trim(),
    apiKey: String(apiKey ?? "").trim(),
    kind: kindChoice,
    allowInsecureLocal: allowInsecureHttp,
    headers: Object.keys(headers).length > 0 ? headers : void 0
  };
  const spinner11 = p8.spinner();
  spinner11.start("Testing connection...");
  let attempt = addInput;
  let result = await addCustomEndpointProvider(attempt);
  spinner11.stop("");
  if (!result.added && result.duplicateOf) {
    const addAnyway = await p8.confirm({
      message: `You already have a backend with the same URL, key and headers (${result.duplicateOf}). Add another?`,
      initialValue: false
    });
    if (p8.isCancel(addAnyway) || !addAnyway) {
      p8.cancel("Cancelled.");
      return 0;
    }
    spinner11.start("Testing connection...");
    attempt = { ...addInput, confirmDuplicate: true };
    result = await addCustomEndpointProvider(attempt);
    spinner11.stop("");
  }
  if (!result.added && result.code === UNTRUSTED_CERTIFICATE_CODE) {
    p8.log.error(result.error ?? "Certificate not trusted.");
    if (await offerTrustSystemCerts()) {
      spinner11.start("Testing connection...");
      result = await addCustomEndpointProvider(attempt);
      spinner11.stop("");
    }
  }
  if (!result.added) {
    showProviderAddFailure(result.error, result.hint, "Could not add custom provider.");
    return 1;
  }
  logConnected(result.provider?.name ?? "Provider", result.modelCount ?? 0);
  if (result.incomplete) p8.log.warn(result.incomplete);
  return 0;
}
async function runCustomEndpointEditFlow(provider) {
  const currentHeaders = provider.api.headers ?? {};
  const headerSummary = Object.keys(currentHeaders).length > 0 ? Object.entries(currentHeaders).map(([k, v]) => `${k}: ${v}`).join(", ") : "none";
  p8.log.info(`Base URL: ${provider.api.url ?? "(none)"}
Headers: ${headerSummary}`);
  const displayName = await p8.text({
    message: "Display name:",
    initialValue: provider.name,
    validate: (v) => v.trim() ? void 0 : "Name is required"
  });
  if (p8.isCancel(displayName)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  const baseUrl = await p8.text({
    message: "Base URL:",
    initialValue: provider.api.url ?? "",
    validate: (v) => v.trim() ? void 0 : "URL is required"
  });
  if (p8.isCancel(baseUrl)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  const usesHttp = /^http:\/\//i.test(String(baseUrl).trim());
  let allowInsecureHttp = false;
  if (usesHttp) {
    p8.log.warn("HTTP is not encrypted. Only use it for a trusted local or LAN server, like Ollama on your own network.");
    const allowLocal = await p8.confirm({
      message: "Allow insecure HTTP for this local/LAN server?",
      initialValue: true
    });
    if (p8.isCancel(allowLocal)) return 0;
    allowInsecureHttp = allowLocal === true;
  }
  const apiKey = await p8.password({
    message: "API key (leave empty to keep the current key):"
  });
  if (p8.isCancel(apiKey)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  const editHeaders = await p8.confirm({
    message: `Replace custom headers? (current: ${headerSummary})`,
    initialValue: false
  });
  if (p8.isCancel(editHeaders)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  let headers;
  if (editHeaders) {
    headers = {};
    p8.log.info("Enter the full header set. Leave the first one empty to remove all headers.");
    for (; ; ) {
      const headerLine = await p8.text({
        message: "Header (leave empty when done):",
        placeholder: "X-Plan: coding"
      });
      if (p8.isCancel(headerLine)) {
        p8.cancel("Cancelled.");
        return 0;
      }
      const trimmed = String(headerLine).trim();
      if (!trimmed) break;
      const idx = trimmed.indexOf(":");
      if (idx < 1) {
        p8.log.warn('Use the format "Name: Value" \u2014 skipped.');
        continue;
      }
      const name = trimmed.slice(0, idx).trim();
      const value = trimmed.slice(idx + 1).trim();
      if (name) headers[name] = value;
    }
  }
  const runUpdate = (saveAnyway) => updateCustomEndpointProvider({
    providerId: provider.id,
    displayName: String(displayName).trim(),
    baseUrl: String(baseUrl).trim(),
    apiKey: String(apiKey ?? "").trim(),
    headers,
    allowInsecureLocal: allowInsecureHttp,
    saveAnyway
  });
  const spinner11 = p8.spinner();
  spinner11.start("Testing connection...");
  let result = await runUpdate(false);
  spinner11.stop("");
  if (!result.updated && result.error === "Nothing to change.") {
    p8.log.info("No changes made.");
    return 0;
  }
  if (!result.updated) {
    showProviderAddFailure(result.error, result.hint, "Could not update backend.");
    if (!result.canSaveAnyway) return 1;
    const saveAnyway = await p8.confirm({
      message: "Save these settings anyway? The model list will not be refreshed.",
      initialValue: false
    });
    if (p8.isCancel(saveAnyway) || !saveAnyway) return 1;
    result = await runUpdate(true);
    if (!result.updated) {
      showProviderAddFailure(result.error, result.hint, "Could not update backend.");
      return 1;
    }
  }
  if (result.modelsStale) {
    p8.log.warn(`${result.provider?.name ?? provider.name} saved, but the model list may be out of date.`);
  } else {
    logConnected(result.provider?.name ?? provider.name, result.modelCount ?? 0);
    if (result.incomplete) p8.log.warn(result.incomplete);
  }
  return 0;
}
async function runProvidersAdd(templateId, opts = {}) {
  if (templateId) return runTemplateAddFlow(templateId, opts);
  const registry = loadRegistry();
  const hasOpencode = findOpencodeBinary() !== null;
  const options = [];
  const addableTemplates = listAddableTemplates(registry.providers.map((p17) => p17.id));
  if (addableTemplates.length > 0) {
    options.push({
      value: "templates",
      label: "Add Groq, Mistral, Together AI, \u2026",
      hint: `${addableTemplates.length} provider${addableTemplates.length === 1 ? "" : "s"} available`
    });
  }
  options.push({
    value: "custom",
    label: "Custom server (Advanced)",
    hint: "OpenAI-compatible or Claude-style API URL"
  });
  options.push({
    value: "import",
    label: "Import providers from OpenCode CLI",
    hint: hasOpencode ? "Import Groq, OpenAI, etc. from your OpenCode config" : "Requires OpenCode CLI"
  });
  const choice = await p8.select({ message: "Add a provider", options });
  if (p8.isCancel(choice)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  if (choice === "import") {
    if (!hasOpencode) {
      p8.log.error("OpenCode CLI not found. Install from https://opencode.ai");
      return 1;
    }
    return runProvidersImport();
  }
  if (choice === "templates") return runTemplateAddFlow();
  if (choice === "custom") return runCustomEndpointAddFlow();
  return 0;
}
async function runProvidersRename(id, name) {
  const result = renameProvider(id, name);
  if (!result.renamed) {
    p8.log.error(result.error ?? `Could not rename ${id}`);
    return 1;
  }
  p8.log.success(`Renamed ${id} to "${result.name}".`);
  return 0;
}
async function runProviderRenamePrompt(provider) {
  const name = await p8.text({
    message: "New display name",
    initialValue: provider.name,
    validate: (value) => validateProviderName(value ?? "") ?? void 0
  });
  if (p8.isCancel(name)) return 0;
  return runProvidersRename(provider.id, String(name));
}
async function runProvidersRemove(id, interactive = false) {
  const registry = loadRegistry();
  const provider = registry.providers.find((pr) => pr.id === id);
  if (!provider) {
    p8.log.error(`Provider not found: ${id}`);
    return 1;
  }
  if (interactive) {
    const confirm8 = await p8.confirm({
      message: `Remove ${provider.name} (${id})?`,
      initialValue: false
    });
    if (p8.isCancel(confirm8) || !confirm8) {
      p8.cancel("Cancelled.");
      return 0;
    }
  }
  const result = await removeProviderFromRegistry(id);
  if (!result.removed) {
    p8.log.error(result.error ?? `Could not remove ${id}`);
    return 1;
  }
  p8.log.success(`Removed ${result.name ?? id}.`);
  if (result.credentialDeleted) {
    p8.log.info("Provider API key removed from Keychain.");
  }
  return 0;
}
async function runOpenCodeCloudDetail() {
  const registry = loadRegistry();
  const routes = registry.providers.filter((provider) => ["zen", "go"].includes(providerKind(provider.id)));
  printCloudProviderPanel("OpenCode Zen / Go");
  if (routes.length === 0) return "back";
  const choice = await p8.select({
    message: "Manage an OpenCode catalog",
    options: [
      ...routes.map((provider) => ({
        value: provider.id,
        label: provider.name,
        hint: `${provider.modelsCache?.models.length ?? 0} cached models`
      })),
      { value: "back", label: "Back", hint: "" }
    ]
  });
  if (!p8.isCancel(choice) && choice !== "back") {
    await runProviderDetail(String(choice));
  }
  return "back";
}
function providerHubChoiceValue(entry) {
  return `provider:${entry.id}`;
}
async function runProviderDetail(id) {
  const registry = loadRegistry();
  const provider = registry.providers.find((pr) => pr.id === id);
  if (!provider) return "back";
  const modelCount = getAgentProviderModels(provider).length;
  const authLabel = formatRegistryAuthLabel(provider);
  printProviderDetailPanel(provider.name, modelCount, authLabel, await readOAuthAccountLabel(provider));
  const template = getTemplateById(provider.templateId) ?? getTemplateById(id);
  const hasDualAuth = template ? hasApiAndOAuth(template) : false;
  const vertex = isVertexAnthropicProvider(provider);
  const detailOptions = [];
  if (vertex) {
    detailOptions.push(
      { value: "vertex-add", label: "Add a model", hint: "Test a model ID on your Vertex project, then save it" },
      { value: "vertex-remove", label: "Remove models", hint: "From ~/.relay-ai/vertex-models.json" },
      { value: "vertex-check", label: "Check model access", hint: "Drop models your project refuses; add newly allowed ones" }
    );
    if (hasCustomVertexModels()) {
      detailOptions.push({ value: "vertex-reset", label: "Reset to Relay's latest model list", hint: "Follows future Relay updates" });
    }
  }
  if (!vertex && supportsManualModels(provider) && provider.enabled) {
    detailOptions.push({ value: "add-model", label: "Add model manually", hint: "Test an exact model ID, then save it" });
  }
  if (provider.manualModels?.length) {
    detailOptions.push({ value: "remove-model", label: "Remove manual model", hint: "Keep discovered models" });
  }
  if (modelCount > 0) {
    detailOptions.push({
      value: "browse",
      label: "Browse models",
      hint: `Search or browse ${modelCount} model${modelCount === 1 ? "" : "s"}`
    });
    detailOptions.push({
      value: "model-context",
      label: "Test a model / set context size",
      hint: "Measure the context separately, or type a size yourself"
    });
  }
  if (getProviderModels(provider).length || Object.keys(provider.modelDisplayNameOverrides ?? {}).length) {
    detailOptions.push({ value: "model-display-name", label: "Edit model display name", hint: "Set or reset a label for this account" });
  }
  if (!vertex) {
    detailOptions.push({
      value: "refresh",
      label: "Refresh model list",
      hint: "Fetch latest models from the provider API"
    });
  }
  if (hasDualAuth && template) {
    detailOptions.push({
      value: "change-auth",
      label: "Change authentication (API/OAuth)",
      hint: "Switch between a ClinePass API key and account sign-in"
    });
  } else if (supportsNativeOAuth(providerKind(id)) || provider.authType === "oauth") {
    detailOptions.push({
      value: "auth",
      label: "Sign in again (OAuth)",
      hint: "Refresh OAuth tokens or switch accounts"
    });
  }
  if (provider.authType === "oauth" && supportsAdditionalOAuthAccounts(providerKind(id))) {
    detailOptions.push({
      value: "add-account",
      label: "Add another account",
      hint: "Sign in with a different account; it appears as a separate provider you can rename"
    });
  }
  if (provider.authType !== "oauth" && !customEndpointKind(provider)) {
    const keyTemplate = getTemplateById(provider.templateId);
    if (keyTemplate && supportsAdditionalApiAccounts(keyTemplate)) {
      detailOptions.push({
        value: "add-account",
        label: "Add another account",
        hint: ["zen", "go"].includes(providerKind(id)) ? "Add a second OpenCode key; it adds a numbered Zen + Go pair you can rename" : "Add a second API key; it appears as a separate provider you can rename"
      });
    }
  }
  const editableCustomKind = customEndpointKind(provider);
  if (editableCustomKind) {
    detailOptions.push({
      value: "edit-custom",
      label: "Edit backend settings",
      hint: "Name, base URL, API key, headers"
    });
  } else if (!template?.noApiKey && provider.authType !== "oauth" && provider.authRef.startsWith("keyring:")) {
    detailOptions.push({
      value: "change-key",
      label: "Change API key",
      hint: "Test a new key and optionally replace the stored key"
    });
  }
  detailOptions.push(
    { value: "rename", label: "Rename provider", hint: "Change the name shown in pickers (keys and favorites are unaffected)" },
    {
      value: "toggle",
      label: provider.enabled ? "Disable provider" : "Enable provider",
      hint: provider.enabled ? "Hide from relay-ai claude picker" : "Show in relay-ai claude picker"
    },
    { value: "remove", label: "Remove provider", hint: "Delete from registry and Keychain when safe" },
    { value: "back", label: "Back", hint: "" }
  );
  const action = await p8.select({
    message: "What would you like to do?",
    options: detailOptions
  });
  if (p8.isCancel(action) || action === "back") return "back";
  if (action === "vertex-add") return await runVertexModelAddFlow() === 0 ? "back" : "failed";
  if (action === "vertex-remove") return await runVertexModelRemoveFlow() === 0 ? "back" : "failed";
  if (action === "vertex-check") return await runVertexModelAccessFlow() === 0 ? "back" : "failed";
  if (action === "vertex-reset") return await runVertexModelResetFlow() === 0 ? "back" : "failed";
  if (action === "add-model") return await runManualModelAddFlow(provider) === 0 ? "back" : "failed";
  if (action === "remove-model") return await runManualModelRemoveFlow(provider) === 0 ? "back" : "failed";
  if (action === "model-display-name") {
    await runModelDisplayNameMenu(provider);
    return "back";
  }
  if (action === "model-context") {
    const cachedModels = getAgentProviderModels(provider);
    const localModels = cachedModels.map((m) => cachedModelToLocal(m, provider)).filter((m) => m !== null);
    const picked = await browseAllModels({ id: provider.id, name: provider.name, apiKey: "", models: localModels }, loadPreferences());
    if (picked && typeof picked === "object") await runModelContextMenu(provider.id, picked);
    return "back";
  }
  if (action === "browse") {
    const cachedModels = getAgentProviderModels(provider);
    const localModels = cachedModels.map((m) => cachedModelToLocal(m, provider)).filter((m) => m !== null);
    const localProvider = {
      id: provider.id,
      name: provider.name,
      apiKey: "",
      models: localModels
    };
    await browseAllModels(localProvider, loadPreferences());
    return "back";
  }
  if (action === "refresh") {
    return await runProvidersRefreshModels(id) === 0 ? "back" : "failed";
  }
  if (action === "edit-custom") {
    return await runCustomEndpointEditFlow(provider) === 0 ? "back" : "failed";
  }
  if (action === "change-key") {
    return await runProviderApiKeyChange(provider, registry) === 0 ? "back" : "failed";
  }
  if (action === "change-auth" && template) {
    return await runDualAuthTemplateFlow(template, provider) === 0 ? "back" : "failed";
  }
  if (action === "auth") {
    return await runProvidersAuth(id) === 0 ? "back" : "failed";
  }
  if (action === "add-account") {
    const code2 = provider.authType === "oauth" ? await runProvidersAuth(providerKind(id), void 0, { addAccount: true }) : await runTemplateAddFlow(provider.templateId, { addAccount: true });
    return code2 === 0 ? "back" : "failed";
  }
  if (action === "rename") {
    return await runProviderRenamePrompt(provider) === 0 ? "back" : "failed";
  }
  if (action === "toggle") {
    const result = toggleProviderEnabled(id);
    if (result.toggled) {
      p8.log.success(`${provider.name} ${result.enabled ? "enabled" : "disabled"}.`);
    }
    return "back";
  }
  const code = await runProvidersRemove(id, true);
  return code === 0 ? "removed" : "failed";
}
async function runModelDisplayNameMenu(provider) {
  const stored = getProviderModels(provider);
  const storedIds = new Set(stored.map((model) => model.id));
  const entries = [
    ...stored,
    ...Object.keys(provider.modelDisplayNameOverrides ?? {}).filter((id) => !storedIds.has(id)).map((id) => ({ id, name: id, brand: "Unavailable" }))
  ];
  const picked = await browseAllModels({
    id: provider.id,
    name: provider.name,
    apiKey: "",
    models: entries.map((model) => ({
      id: model.id,
      name: model.name,
      brand: model.brand ?? "",
      family: "",
      modelFormat: "openai",
      upstreamModelId: model.id,
      customDisplayName: getModelDisplayNameOverride(provider, model.id)
    }))
  }, loadPreferences());
  if (!picked || typeof picked !== "object") return;
  const current = getModelDisplayNameOverride(provider, picked.id);
  const known = storedIds.has(picked.id);
  const action = await p8.select({
    message: `${provider.name} (${provider.id}) \xB7 ${picked.id}`,
    options: [
      ...known ? [{ value: "set", label: "Set display name", hint: `Original: ${picked.name || picked.id}` }] : [],
      ...current ? [{ value: "reset", label: "Reset to original", hint: `Current: ${current}` }] : [],
      { value: "back", label: "Go back" }
    ]
  });
  if (p8.isCancel(action) || action === "back") return;
  let value = null;
  if (action === "set") {
    const entered = await p8.text({
      message: `Display name (original: ${picked.name || picked.id})`,
      initialValue: current ?? (picked.name || picked.id),
      validate: (name) => normalizeModelDisplayName(name) ? void 0 : `Enter 1\u2013${MODEL_DISPLAY_NAME_MAX_LENGTH} characters without line breaks or control characters.`
    });
    if (p8.isCancel(entered)) return;
    value = entered;
  }
  const result = setModelDisplayNameOverride(provider.id, picked.id, value);
  if (result.ok) p8.log.success(value === null ? "Display name reset." : "Display name saved. Reopen running clients to see the updated catalog.");
  else p8.log.error(result.error);
}
function parseContextSizeInput(text7) {
  const match = /^\s*(\d+(?:\.\d+)?)\s*([km])?\s*$/i.exec(text7);
  if (!match) return void 0;
  const unit = match[2]?.toLowerCase();
  const value = Math.round(Number(match[1]) * (unit === "m" ? 1e6 : unit === "k" ? 1e3 : 1));
  return Number.isSafeInteger(value) && value > 0 ? value : void 0;
}
function contextLabel(providerId, model) {
  const source = loadRegistry().providers.find((p17) => p17.id === providerId)?.contextWindowOverrides?.[model.id]?.source;
  const size = model.contextWindow ? fmtContextWindow(model.contextWindow) : pc4.dim("unknown");
  return source ? `${size} ${pc4.dim(`(${source === "user" ? "manual" : "measured"})`)}` : size;
}
async function runModelContextMenu(providerId, model) {
  let current = model;
  for (; ; ) {
    const hasOverride = Boolean(loadRegistry().providers.find((p17) => p17.id === providerId)?.contextWindowOverrides?.[current.id]);
    const choice = await p8.select({
      message: `${current.name || current.id} \xB7 context ${contextLabel(providerId, current)}`,
      options: [
        { value: "test", label: "Test model", hint: "1 small request; response + tool check, no retries" },
        { value: "set", label: "Set context size", hint: "e.g. 128K or 1M" },
        ...hasOverride ? [{ value: "reset", label: "Reset context size", hint: "Go back to the provider's size" }] : [],
        { value: "back", label: "Back", hint: "" }
      ]
    });
    if (p8.isCancel(choice) || choice === "back") return;
    if (choice === "test") {
      const spinner11 = p8.spinner();
      spinner11.start(`Testing ${current.id}...`);
      const { testModel } = await import("./test-model-34UWLY7T.js");
      const result = await testModel(providerId, current.id);
      spinner11.stop("");
      if (!result.ok) {
        p8.log.error(`${current.id}: ${result.error}`);
      } else {
        p8.log.success(`${current.id} responded in ${(("latencyMs" in result ? result.latencyMs ?? 0 : 0) / 1e3).toFixed(1)}s`);
        p8.log.info(result.toolsPassed ? "Tool calling passed." : "Tool calling was not confirmed.");
      }
    } else if (choice === "set") {
      const entered = await p8.text({
        message: "Context size (K = thousand, M = million)",
        placeholder: "128K",
        validate: (value) => parseContextSizeInput(String(value ?? "")) === void 0 ? "Enter a size like 128K, 1M or 40960" : void 0
      });
      if (p8.isCancel(entered)) continue;
      const saved = setContextWindowOverride(providerId, current.id, parseContextSizeInput(String(entered)), "user");
      if (!saved.ok) p8.log.error(saved.error);
      else p8.log.success(`Context size set to ${fmtContextWindow(saved.contextWindow ?? void 0)}.`);
    } else if (choice === "reset") {
      const saved = setContextWindowOverride(providerId, current.id, null);
      if (!saved.ok) p8.log.error(saved.error);
      else p8.log.success("Context size reset.");
    }
    const provider = loadRegistry().providers.find((p17) => p17.id === providerId);
    const cached = provider ? getProviderModels(provider).find((m) => m.id === current.id) : void 0;
    const refreshed = provider && cached ? cachedModelToLocal(cached, provider) : null;
    if (refreshed) current = refreshed;
  }
}
async function runProviderApiKeyChange(provider, registry) {
  const entered = await p8.password({
    message: `Enter the new API key for ${provider.name}`,
    mask: "\u2022"
  });
  if (p8.isCancel(entered)) {
    p8.cancel("Cancelled.");
    return 0;
  }
  const key = String(entered).trim();
  if (!key) {
    p8.log.warn("API key cannot be empty.");
    return 1;
  }
  const targetAuthRef = preferredRelayCredentialAuthRef(provider.id, provider.authRef);
  let existing = await readStoredProviderCredential(targetAuthRef);
  if (!existing && targetAuthRef !== provider.authRef) {
    existing = await readStoredProviderCredential(provider.authRef);
  }
  if (existing && existing !== key) {
    const confirmed = await p8.confirm({
      message: "A different key is already stored. Replace it?",
      initialValue: false
    });
    if (p8.isCancel(confirmed) || !confirmed) {
      p8.log.info("Kept the existing stored key.");
      return 0;
    }
  }
  const spinner11 = p8.spinner();
  spinner11.start(`Testing ${provider.name} and refreshing models...`);
  const result = await refreshProviderModels(provider.id, key, registry);
  spinner11.stop("");
  if (!result.ok) {
    p8.log.error(`${provider.name}: ${result.reason ?? "The new key was rejected."}`);
    return 1;
  }
  const saved = await saveProviderCredential(targetAuthRef, key);
  if (!saved) {
    p8.log.error("The new key works, but the credential store was unavailable \u2014 key was not saved.");
    return 1;
  }
  p8.log.success(`${provider.name}: key updated and ${result.modelCount ?? 0} model${result.modelCount === 1 ? "" : "s"} available.`);
  return 0;
}
async function runProvidersHub() {
  const hasOpencode = findOpencodeBinary() !== null;
  let lastOperationFailed = false;
  while (true) {
    const entries = await resolveProvidersForDisplay();
    const options = [
      { value: "add", label: pc4.bold("+ Add a provider"), hint: "" }
    ];
    for (const entry of entries) {
      const hint = entry.id;
      const value = providerHubChoiceValue(entry);
      options.push({
        value,
        label: providerLabel(entry.name, entry.modelCount, entry.enabled),
        hint
      });
    }
    options.push({ value: "auth-menu", label: "\u2192 Sign in with OAuth", hint: "GitHub Copilot \xB7 xAI \xB7 OpenAI" });
    if (entries.length > 0) {
      options.push({ value: "refresh-all", label: "\u21BA Refresh all models", hint: "Update model lists for all providers" });
    }
    if (hasOpencode) {
      options.push({ value: "import", label: "\u2192 Import providers from OpenCode CLI", hint: "One-time import" });
    }
    options.push({ value: "done", label: "Done", hint: "" });
    const choice = await p8.select({
      message: entries.length > 0 ? "Your AI providers" : "Get started",
      options
    });
    if (p8.isCancel(choice) || choice === "done") {
      return lastOperationFailed ? 1 : 0;
    }
    if (choice === "add") {
      lastOperationFailed = await runProvidersAdd() !== 0;
      continue;
    }
    if (choice === "import") {
      lastOperationFailed = await runProvidersImport() !== 0;
      continue;
    }
    if (choice === "refresh-all") {
      lastOperationFailed = await runProvidersRefreshModels() !== 0;
      continue;
    }
    if (choice === "auth-menu") {
      const configuredIds = loadRegistry().providers.map((provider) => provider.id);
      const firstSignIns = listVisibleOAuthTemplates(configuredIds);
      const anotherAccount = listVisibleOAuthTemplates().filter((template) => configuredIds.includes(template.id) && supportsAdditionalOAuthAccounts(providerKind(template.id)));
      if (firstSignIns.length === 0 && anotherAccount.length === 0) {
        p8.log.info("All visible OAuth providers are already configured.");
        continue;
      }
      const selection = await p8.select({
        message: "Which provider?",
        options: [
          ...firstSignIns.map((template) => ({
            value: `new:${template.id}`,
            label: template.name,
            hint: "device code"
          })),
          ...anotherAccount.map((template) => ({
            value: `add:${template.id}`,
            label: `${template.name} \u2014 add another account`,
            hint: "device code"
          }))
        ]
      });
      if (!p8.isCancel(selection)) {
        const [mode, templateId] = String(selection).split(/:(.*)/s);
        lastOperationFailed = await runProvidersAuth(
          templateId,
          void 0,
          { addAccount: mode === "add" }
        ) !== 0;
      }
      continue;
    }
    if (typeof choice === "string" && choice.startsWith("cloud:")) {
      const id = choice.slice("cloud:".length);
      if (id === "opencode") await runOpenCodeCloudDetail();
      continue;
    }
    if (typeof choice === "string" && choice.startsWith("provider:")) {
      const id = choice.slice("provider:".length);
      const outcome = await runProviderDetail(id);
      lastOperationFailed = outcome === "failed";
      if (outcome === "removed") continue;
    }
  }
}
async function runProvidersUsage(providerId, opts = {}) {
  const providerIds = providerId ? [providerId] : void 0;
  const accounts = opts.saved ? await readRelayAccountUsage({ providerIds }) : await getRelayAccountUsage({ providerIds });
  if (opts.json) {
    console.log(JSON.stringify(accounts, null, 2));
  } else if (!accounts.length) {
    p8.log.warn(providerId ? `No enabled sign-in account with id "${providerId}".` : "No signed-in (OAuth) accounts.");
  } else {
    console.log(accounts.map((account) => formatAccountUsage(account).join("\n")).join("\n\n"));
  }
  if (providerId && !accounts.length) return 1;
  return accounts.some((account) => account.status === "error") ? 1 : 0;
}
async function runProvidersCommand(args) {
  const parsed = parseProvidersArgs(args);
  if (parsed.error) {
    p8.log.error(parsed.error);
    return 1;
  }
  if (parsed.showHelp) {
    console.log(providersHelpText());
    return 0;
  }
  if (parsed.subcommand === "import") return runProvidersImport();
  if (parsed.subcommand === "list") return runProvidersList();
  if (parsed.subcommand === "add") return runProvidersAdd(parsed.addTemplateId, { addAccount: parsed.addAccount });
  if (parsed.subcommand === "remove" && parsed.removeId) return runProvidersRemove(parsed.removeId);
  if (parsed.subcommand === "rename" && parsed.removeId && parsed.renameName) {
    return runProvidersRename(parsed.removeId, parsed.renameName);
  }
  if (parsed.subcommand === "refresh-models") return runProvidersRefreshModels(parsed.removeId);
  if (parsed.subcommand === "usage") return runProvidersUsage(parsed.removeId, { json: parsed.usageJson, saved: parsed.usageSaved });
  if (parsed.subcommand === "trust-certs") return runProvidersTrustCerts(parsed.trustMode ?? "status");
  if (parsed.subcommand === "auth") {
    if (parsed.showHelp || !parsed.removeId) {
      console.log(providerAuthHelpText());
      return 0;
    }
    return runProvidersAuth(parsed.removeId, parsed.authMethod, { addAccount: parsed.addAccount });
  }
  relayIntro("Your AI providers");
  return runProvidersHub();
}

// src/codex.ts
import pc6 from "picocolors";
import * as p10 from "@clack/prompts";
import { join as join9 } from "path";

// src/codex-proxy.ts
import { createHash as createHash4 } from "crypto";
import { createServer } from "http";
import { WebSocket } from "ws";

// src/image-fit.ts
import { createHash } from "crypto";
var ANTHROPIC_IMAGE_BASE64_LIMIT = 10485760;
var HEADROOM = 64 * 1024;
var CAP = ANTHROPIC_IMAGE_BASE64_LIMIT - HEADROOM;
var MB = 1024 * 1024;
var CLAUDE_TOTAL_IMAGE_BASE64_LIMIT = 18 * MB;
var REACTIVE_IMAGE_POLICY = { maxLongEdge: 2576, maxBase64Bytes: CAP, maxTotalBase64Bytes: 10 * MB };
var GENERIC_IMAGE_POLICY = { maxLongEdge: 2048, maxBase64Bytes: 3 * MB, maxTotalBase64Bytes: 7 * MB, soft: true };
var GENERIC_REACTIVE_IMAGE_POLICY = { maxLongEdge: 1568, maxBase64Bytes: 1.5 * MB, maxTotalBase64Bytes: 4 * MB, soft: true };
var MIN_IMAGE_SHARE = 256 * 1024;
var CACHE_LIMIT = 64;
function claudeLongEdge(modelId) {
  const sep = modelId.lastIndexOf("__");
  const id = (sep >= 0 ? modelId.slice(sep + 2) : modelId).toLowerCase();
  if (id.includes("fable") || id.includes("mythos")) return 2576;
  const m = id.match(/claude-(opus|sonnet|haiku)-(\d+)(?:-(\d+))?/);
  if (!m) return 1568;
  const version = Number(m[2]) + (m[3] !== void 0 && m[3].length <= 2 ? Number(m[3]) / 10 : 0);
  const min = m[1] === "opus" ? 4.7 : m[1] === "sonnet" ? 5 : 5.5;
  return version >= min ? 2576 : 1568;
}
function isClaudeImageRoute(route) {
  return route.npm === "@ai-sdk/anthropic" || route.npm === VERTEX_ANTHROPIC_NPM;
}
function imagePolicyForRoute(route) {
  if (!isClaudeImageRoute(route)) return GENERIC_IMAGE_POLICY;
  return {
    maxLongEdge: claudeLongEdge(route.upstreamModelId ?? route.modelId),
    maxBase64Bytes: CAP,
    maxTotalBase64Bytes: CLAUDE_TOTAL_IMAGE_BASE64_LIMIT
  };
}
function reactiveImagePolicyForRoute(route) {
  return isClaudeImageRoute(route) ? REACTIVE_IMAGE_POLICY : GENERIC_REACTIVE_IMAGE_POLICY;
}
var sharpLoader;
async function loadSharp() {
  if (process.env.RELAY_AI_DISABLE_SHARP === "1") return void 0;
  sharpLoader ??= import("sharp").then((m) => m.default ?? m).catch(() => void 0);
  return sharpLoader;
}
var cache = /* @__PURE__ */ new Map();
function headerSize(buf) {
  const dims = headerDimensions(buf);
  const m = dims.match(/^(\d+)x(\d+)$/);
  return m ? { width: Number(m[1]), height: Number(m[2]) } : void 0;
}
function headerDimensions(buf) {
  if (buf.length >= 24 && buf.readUInt32BE(0) === 2303741511) return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
  if (buf.length > 4 && buf[0] === 255 && buf[1] === 216) {
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 255) {
        i++;
        continue;
      }
      const marker = buf[i + 1];
      const len = buf.readUInt16BE(i + 2);
      if (marker >= 192 && marker <= 207 && ![196, 200, 204].includes(marker)) return `${buf.readUInt16BE(i + 7)}x${buf.readUInt16BE(i + 5)}`;
      i += 2 + len;
    }
  }
  return "large";
}
async function shrink(dataUrl, policy) {
  const comma = dataUrl.indexOf(",");
  const mime = dataUrl.slice(5, dataUrl.indexOf(";"));
  const input = Buffer.from(dataUrl.slice(comma + 1), "base64");
  const sharp = await loadSharp();
  if (!sharp) return void 0;
  try {
    const meta = await sharp(input).metadata();
    let longEdge = Math.min(policy.maxLongEdge, Math.max(meta.width ?? 0, meta.height ?? 0) || policy.maxLongEdge);
    for (let round = 0; round < 6; round++) {
      const resized = sharp(input).rotate().resize({ width: longEdge, height: longEdge, fit: "inside", withoutEnlargement: true });
      const tries = mime === "image/png" && round === 0 ? [["image/png", () => resized.clone().png({ compressionLevel: 9 }).toBuffer()], ["image/jpeg", () => resized.clone().jpeg({ quality: 85, mozjpeg: false }).toBuffer()]] : [["image/jpeg", () => resized.clone().jpeg({ quality: round === 0 ? 85 : 75, mozjpeg: false }).toBuffer()]];
      for (const [outMime, encode] of tries) {
        const out = await encode();
        if (Math.ceil(out.length / 3) * 4 <= policy.maxBase64Bytes) return `data:${outMime};base64,${out.toString("base64")}`;
      }
      longEdge = Math.floor(longEdge * 0.75);
    }
    return void 0;
  } catch {
    return void 0;
  }
}
function remember(key, value) {
  cache.delete(key);
  cache.set(key, value);
  while (cache.size > CACHE_LIMIT) {
    const oldest = cache.keys().next().value;
    if (oldest === void 0) break;
    cache.delete(oldest);
  }
}
async function fitPart(part, policy, counts, opts) {
  if (part["type"] !== "input_image" || typeof part["image_url"] !== "string") return part;
  const url = part["image_url"];
  if (!url.startsWith("data:image/")) return part;
  const b64 = url.length - url.indexOf(",") - 1;
  if (b64 <= policy.maxBase64Bytes) {
    if (!opts.resizeOversizedDimensions) return part;
    const size = headerSize(Buffer.from(url.slice(url.indexOf(",") + 1, url.indexOf(",") + 1 + 65536), "base64"));
    if (!size || Math.max(size.width, size.height) <= policy.maxLongEdge) return part;
  }
  const key = createHash("sha256").update(`${policy.maxLongEdge}:${policy.maxBase64Bytes}:`).update(url).digest("hex");
  let fitted = cache.get(key);
  if (!fitted) {
    fitted = await shrink(url, policy);
    if (fitted) remember(key, fitted);
  }
  if (fitted) {
    counts.resized++;
    return { ...part, image_url: fitted };
  }
  if (policy.soft) return part;
  counts.omitted++;
  return omittedNote(url);
}
function omittedNote(url) {
  const dims = headerDimensions(Buffer.from(url.slice(url.indexOf(",") + 1, url.indexOf(",") + 1 + 4096), "base64"));
  return { type: "input_text", text: `[image omitted: ${dims} image exceeds this model's size limit]` };
}
async function fitParts(parts, policy, counts, opts) {
  let changed = false;
  const out = [];
  for (const p17 of parts) {
    const next = p17 && typeof p17 === "object" ? await fitPart(p17, policy, counts, opts) : p17;
    if (next !== p17) changed = true;
    out.push(next);
  }
  return changed ? out : void 0;
}
function imageParts(input) {
  const out = [];
  input.forEach((entry, item) => {
    const it = entry;
    const field = Array.isArray(it["content"]) ? "content" : Array.isArray(it["output"]) ? "output" : void 0;
    if (!field) return;
    it[field].forEach((p17, part) => {
      const rec = p17;
      if (rec && rec["type"] === "input_image" && typeof rec["image_url"] === "string" && rec["image_url"].startsWith("data:image/")) {
        out.push({ item, field, part, url: rec["image_url"] });
      }
    });
  });
  return out;
}
function base64Bytes(url) {
  return url.length - url.indexOf(",") - 1;
}
async function fitImagesInInput(input, policy, opts = {}) {
  const first = await fitEachImage(input, policy, opts);
  const cap = policy.maxTotalBase64Bytes;
  if (!cap) return first;
  const total = (r) => imageParts(r.input).reduce((n, img) => n + base64Bytes(img.url), 0);
  if (total(first) <= cap) return first;
  if (policy.soft && !await loadSharp()) return first;
  const originals = imageParts(input);
  const share = Math.max(MIN_IMAGE_SHARE, Math.floor(cap / Math.max(1, originals.length)));
  let result = share < policy.maxBase64Bytes ? await fitEachImage(input, { ...policy, maxBase64Bytes: share, maxTotalBase64Bytes: void 0 }, opts) : first;
  let size = total(result);
  if (size <= cap) return result;
  const out = result.input.slice();
  let { resized, omitted } = result;
  for (const img of imageParts(result.input)) {
    if (size <= cap) break;
    const original = originals.find((o) => o.item === img.item && o.field === img.field && o.part === img.part);
    const entry = { ...out[img.item] };
    const parts = entry[img.field].slice();
    parts[img.part] = omittedNote(original?.url ?? img.url);
    entry[img.field] = parts;
    out[img.item] = entry;
    size -= base64Bytes(img.url);
    omitted++;
    if (original && original.url !== img.url) resized--;
  }
  return { input: out, resized, omitted };
}
async function fitEachImage(input, policy, opts) {
  const counts = { resized: 0, omitted: 0 };
  let changed = false;
  const out = [];
  for (const item of input) {
    const it = item;
    let next = item;
    if (Array.isArray(it["content"])) {
      const parts = await fitParts(it["content"], policy, counts, opts);
      if (parts) next = { ...it, content: parts };
    } else if (Array.isArray(it["output"])) {
      const parts = await fitParts(it["output"], policy, counts, opts);
      if (parts) next = { ...it, output: parts };
    }
    if (next !== item) changed = true;
    out.push(next);
  }
  return { input: changed ? out : input, ...counts };
}
var IMAGE_REMOVED_NOTE = "[image removed: this model can't read images]";
function stripImagesInInput(input) {
  let removed = 0;
  const strip = (parts) => {
    let changed2 = false;
    const out2 = parts.map((p17) => {
      if (p17 && typeof p17 === "object" && p17["type"] === "input_image") {
        changed2 = true;
        removed++;
        return { type: "input_text", text: IMAGE_REMOVED_NOTE };
      }
      return p17;
    });
    return changed2 ? out2 : void 0;
  };
  let changed = false;
  const out = input.map((item) => {
    const it = item;
    const field = Array.isArray(it["content"]) ? "content" : Array.isArray(it["output"]) ? "output" : void 0;
    if (!field) return item;
    const parts = strip(it[field]);
    if (!parts) return item;
    changed = true;
    return { ...it, [field]: parts };
  });
  return { input: changed ? out : input, removed };
}

// src/codex-auto-summarize.ts
import { createHash as createHash2 } from "crypto";
function autoSummarizeMode(env = process.env) {
  const v = env.RELAY_AI_AUTO_SUMMARIZE?.trim().toLowerCase();
  return v === "off" || v === "overflow" ? v : "all";
}
var CALL_TYPES = /* @__PURE__ */ new Set(["function_call", "custom_tool_call", "tool_search_call"]);
var OUTPUT_TYPES = /* @__PURE__ */ new Set(["function_call_output", "custom_tool_call_output", "tool_search_output"]);
var HOST_CONTEXT_MARKERS = ["# AGENTS.md instructions", "<environment_context>", "<user_instructions>", "<permissions instructions>", "<collaboration_mode>"];
var PER_ITEM_TRANSCRIPT_CAP = 2e4;
var CHECKPOINT_LIMIT = 64;
var role = (item) => "role" in item ? item.role : void 0;
var callId = (item) => item.call_id;
var isUserMessage = (item) => role(item) === "user" && (item.type === void 0 || item.type === "message");
var isCompaction = (item) => item.type === "compaction" || item.type === "context_compaction";
function isHistoryItem(item) {
  return CALL_TYPES.has(item.type ?? "") || role(item) === "assistant" || item.type === "reasoning" || isCompaction(item);
}
function messageText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((p17) => {
    const part = p17;
    if (typeof part.text === "string") return part.text;
    if (part.type === "input_image" || part.type === "image") return "[image]";
    return "";
  }).join("");
}
function isPinned(item, inPreamble) {
  if (role(item) === "developer") return true;
  if (!inPreamble || !isUserMessage(item)) return false;
  const text7 = messageText(item.content).trimStart();
  return HOST_CONTEXT_MARKERS.some((m) => text7.startsWith(m));
}
function partitionPinned(input) {
  const pinned = [];
  const rest = [];
  let inPreamble = true;
  for (const item of input) {
    if (isHistoryItem(item)) inPreamble = false;
    (isPinned(item, inPreamble) ? pinned : rest).push(item);
  }
  return { pinned, rest };
}
function toUnits(input) {
  const units = [];
  let current;
  let currentKind;
  const open = /* @__PURE__ */ new Set();
  for (const item of input) {
    const type = item.type ?? "message";
    if (open.size > 0) {
      current.push(item);
      const id2 = callId(item);
      if (OUTPUT_TYPES.has(type) && id2) open.delete(id2);
      else if (CALL_TYPES.has(type) && id2) open.add(id2);
      continue;
    }
    const messageLike = type === "message" && role(item) !== "assistant" || type === "additional_tools" || isCompaction(item);
    if (messageLike) {
      current = [item];
      currentKind = "message";
      units.push(current);
      continue;
    }
    const lastType = current?.[current.length - 1]?.type ?? "";
    if (currentKind !== "assistant" || OUTPUT_TYPES.has(lastType)) {
      current = [];
      currentKind = "assistant";
      units.push(current);
    }
    current.push(item);
    const id = callId(item);
    if (CALL_TYPES.has(type) && id) open.add(id);
  }
  return units;
}
var unitChars = (unit) => unit.reduce((n, i) => n + estimateInputItemChars(i), 0);
function clipText(text7, max) {
  if (text7.length <= max) return text7;
  const marker = `
[... ${text7.length - max} chars clipped ...]
`;
  const edge = Math.max(1, Math.floor((max - marker.length) / 2));
  return text7.slice(0, edge) + marker + text7.slice(-edge);
}
function clipUnit(unit, budget) {
  const total = unitChars(unit);
  if (total <= budget) return unit;
  return unit.map((item) => {
    const it = item;
    const share = Math.max(1e3, Math.floor(budget * (estimateInputItemChars(item) / total)));
    if (typeof it.output === "string") return { ...it, output: clipText(it.output, share) };
    if (typeof it.arguments === "string") return { ...it, arguments: clipText(it.arguments, share) };
    if (Array.isArray(it.content)) {
      return { ...it, content: it.content.map((p17) => typeof p17.text === "string" ? { ...p17, text: clipText(p17.text, share) } : p17) };
    }
    return item;
  });
}
function splitUnpinned(rest, tailCharBudget) {
  const opts = { tailCharBudget };
  const units = toUnits(rest);
  if (units.length < 2) return void 0;
  let used = 0;
  let start = units.length;
  for (let i = units.length - 1; i >= 0; i--) {
    const c = unitChars(units[i]);
    if (start < units.length && used + c > opts.tailCharBudget) break;
    used += c;
    start = i;
  }
  if (start === 0) return void 0;
  const tailUnits = units.slice(start);
  if (tailUnits.length === 1) tailUnits[0] = clipUnit(tailUnits[0], opts.tailCharBudget);
  return { head: units.slice(0, start).flat(), tail: tailUnits.flat() };
}
function hoistToolDefinitions(head) {
  const tools = [];
  for (const item of head) {
    if ((item.type === "additional_tools" || item.type === "tool_search_output") && Array.isArray(item.tools)) {
      tools.push(...item.tools);
    }
  }
  return { tools };
}
function renderItem(item) {
  const it = item;
  const type = item.type ?? "message";
  if (isCompaction(item)) return `[Earlier summary]
${decodeCompactionContent(it.encrypted_content) ?? ""}`;
  if (type === "message" || type === "agent_message") return `${(role(item) ?? "assistant").toUpperCase()}: ${messageText(it.content)}`;
  if (type === "reasoning") return `ASSISTANT (thinking): ${messageText(it.summary)}`;
  if (type === "function_call") return `ASSISTANT called tool ${it.namespace ? `${String(it.namespace)}.` : ""}${String(it.name)}(${String(it.arguments ?? "")})`;
  if (type === "custom_tool_call") return `ASSISTANT called tool ${String(it.name)}: ${typeof it.input === "string" ? it.input : JSON.stringify(it.input ?? "")}`;
  if (type === "tool_search_call") return "ASSISTANT searched for tools";
  if (type === "tool_search_output") return `TOOL SEARCH returned ${Array.isArray(it.tools) ? it.tools.length : 0} tool group(s)`;
  if (type === "additional_tools") return "[tools were added]";
  if (OUTPUT_TYPES.has(type)) {
    const output = it.output;
    const text7 = typeof output === "string" ? output : Array.isArray(output) ? messageText(output) : JSON.stringify(output ?? "");
    return `TOOL RESULT: ${text7}`;
  }
  return `[${type}]`;
}
function renderTranscript(items) {
  return items.map((item) => clipText(renderItem(item), PER_ITEM_TRANSCRIPT_CAP).replace(/data:image\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi, "[image]")).join("\n\n");
}
function buildSummaryParams(transcript, previousSummary) {
  const prefix = previousSummary ? `Summary of the conversation so far:
${previousSummary}

Later conversation to fold into the summary:
` : "Conversation to summarize:\n";
  return {
    messages: [{ role: "user", content: [{ type: "text", text: `${prefix}${transcript}

${COMPACTION_SUMMARY_INSTRUCTION}` }] }],
    maxOutputTokens: 4e3
  };
}
var checkpoints = /* @__PURE__ */ new Map();
var inFlight = /* @__PURE__ */ new Map();
function hashForm(item) {
  return JSON.stringify(item, (key, value) => {
    if (key === "id" || key === "status") return void 0;
    if (key === "annotations" && Array.isArray(value) && value.length === 0) return void 0;
    return value;
  });
}
function chainHashes(items) {
  const out = [];
  let h = "";
  for (const item of items) {
    h = createHash2("sha256").update(h).update(hashForm(item)).digest("hex");
    out.push(h);
  }
  return out;
}
function remember2(key, cp) {
  checkpoints.delete(key);
  checkpoints.set(key, cp);
  while (checkpoints.size > CHECKPOINT_LIMIT) {
    const oldest = checkpoints.keys().next().value;
    if (oldest === void 0) break;
    checkpoints.delete(oldest);
  }
}
function assemble(pinned, cp, after) {
  const item = makeCompactionItem(cp.summary, `cmp_${cp.headHash.slice(0, 24)}`);
  return [...pinned, item, ...after];
}
var charsOf = (items) => items.reduce((n, i) => n + estimateInputItemChars(i), 0);
async function applySummaryCheckpoint(args) {
  const { pinned, rest } = partitionPinned(args.input);
  const hashes = chainHashes(rest);
  const existing = checkpoints.get(args.key);
  const matches = existing && existing.headLength <= rest.length && hashes[existing.headLength - 1] === existing.headHash;
  if (existing && matches) {
    const reused = assemble(pinned, existing, rest.slice(existing.headLength));
    if (charsOf(reused) <= args.budgetChars) {
      remember2(args.key, existing);
      return { input: reused, hoistedTools: existing.hoistedTools, summarized: false, reused: true, summarizedItems: 0 };
    }
  }
  const base = existing && matches ? existing : void 0;
  const covered = base?.headLength ?? 0;
  const remainder = rest.slice(covered);
  const tailBudget = Math.max(1, args.targetChars - charsOf(pinned) - args.summaryReserveChars);
  const split = splitUnpinned(remainder, tailBudget);
  if (!split || split.head.length === 0) {
    if (base) return { input: assemble(pinned, base, remainder), hoistedTools: base.hoistedTools, summarized: false, reused: true, summarizedItems: 0 };
    return { input: args.input, hoistedTools: [], summarized: false, reused: false, summarizedItems: 0 };
  }
  const headLength = covered + split.head.length;
  const headHash = hashes[headLength - 1];
  const flightKey = `${args.key}\0${headHash}`;
  let pending = inFlight.get(flightKey);
  if (!pending) {
    pending = (async () => {
      let summary = base?.summary;
      let chunk = [];
      let chunkLen = 0;
      const flush = async () => {
        if (chunk.length === 0) return;
        const next = await args.summarize(renderTranscript(chunk), summary);
        if (!next.trim()) throw new Error("auto-summarize: provider returned an empty summary");
        summary = next;
        chunk = [];
        chunkLen = 0;
      };
      for (const item of split.head) {
        const c = Math.min(estimateInputItemChars(item), PER_ITEM_TRANSCRIPT_CAP);
        if (chunkLen + c > args.chunkChars) await flush();
        chunk.push(item);
        chunkLen += c;
      }
      await flush();
      const cp2 = {
        headLength,
        headHash,
        summary,
        hoistedTools: [...base?.hoistedTools ?? [], ...hoistToolDefinitions(split.head).tools]
      };
      remember2(args.key, cp2);
      return cp2;
    })();
    inFlight.set(flightKey, pending);
    pending.then(() => inFlight.delete(flightKey), () => inFlight.delete(flightKey));
  }
  const cp = await pending;
  return { input: assemble(pinned, cp, split.tail), hoistedTools: cp.hoistedTools, summarized: true, reused: false, summarizedItems: split.head.length };
}
function hasMatchingCheckpoint(key, input) {
  const cp = checkpoints.get(key);
  if (!cp) return false;
  const { rest } = partitionPinned(input);
  if (cp.headLength <= rest.length && chainHashes(rest.slice(0, cp.headLength))[cp.headLength - 1] === cp.headHash) return true;
  checkpoints.delete(key);
  return false;
}

// src/codex/native-forward.ts
var NATIVE_CODEX_BASE_URL = "https://chatgpt.com/backend-api/codex";
var NATIVE_FORWARD_HEADERS = /* @__PURE__ */ new Set([
  "authorization",
  "chatgpt-account-id",
  "openai-beta",
  "originator",
  "session_id",
  "session-id",
  "thread_id",
  "thread-id",
  "turn_id",
  "turn-id",
  "user-agent",
  "version",
  "x-client-request-id",
  "x-codex-image-turn-id",
  "x-codex-turn-metadata",
  "x-codex-turn-state",
  "x-codex-window-id",
  "x-codex-ws-stream-request-start-ms",
  "x-openai-internal-codex-responses-lite"
]);
var NATIVE_HEADER_NAMES = {
  "chatgpt-account-id": "ChatGPT-Account-Id",
  "openai-beta": "OpenAI-Beta"
};
function headerValue(headers, key) {
  const found = Object.entries(headers).find(([name]) => name.toLowerCase() === key);
  const value = found?.[1];
  return Array.isArray(value) ? value[0] : value;
}
function allowlistedNativeHeaders(inboundHeaders) {
  const out = {};
  for (const key of NATIVE_FORWARD_HEADERS) {
    const value = headerValue(inboundHeaders, key);
    if (!value) continue;
    out[NATIVE_HEADER_NAMES[key] ?? key] = value;
  }
  return out;
}
function prepareNativeCodexBody(body) {
  if (!Array.isArray(body.input)) return body;
  let changed = false;
  const input = body.input.flatMap((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return [item];
    const record = item;
    if (typeof record.call_id === "string") {
      const callId2 = stripToolUseIdSuffix(record.call_id);
      if (callId2 !== record.call_id) {
        changed = true;
        return [{ ...record, call_id: callId2 }];
      }
    }
    if (record.type === "reasoning" && typeof record.encrypted_content !== "string") {
      changed = true;
      return [];
    }
    if (record.type !== "compaction" && record.type !== "context_compaction") return [item];
    const summary = decodeCompactionContent(
      typeof record.encrypted_content === "string" ? record.encrypted_content : void 0
    );
    if (summary === null) return [item];
    changed = true;
    return [{
      type: "message",
      role: "user",
      content: [{
        type: "input_text",
        text: `[Summary of earlier conversation]
${summary}`
      }]
    }];
  });
  return changed ? { ...body, input } : body;
}
function prepareNativeHttpBody(body) {
  const text7 = typeof body === "string" ? body : Buffer.from(body).toString("utf8");
  try {
    const parsed = JSON.parse(text7);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return body;
    const prepared = prepareNativeCodexBody(parsed);
    return prepared === parsed ? body : JSON.stringify(prepared);
  } catch {
    return body;
  }
}
async function forwardNativeCodexHttp(options) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const headers = allowlistedNativeHeaders(options.inboundHeaders);
  headers["content-type"] = headerValue(options.inboundHeaders, "content-type") ?? "application/json";
  const path3 = options.path ?? "/v1/responses";
  const baseUrl = (options.nativeBaseUrl ?? NATIVE_CODEX_BASE_URL).replace(/\/$/, "");
  const body = path3 === "/v1/responses" ? prepareNativeHttpBody(options.body) : options.body;
  return fetchImpl(`${baseUrl}${path3.slice("/v1".length)}`, {
    method: "POST",
    headers,
    body,
    signal: options.signal,
    redirect: "manual"
  });
}
function nativeResponsesWebSocketOptions(options) {
  const headers = allowlistedNativeHeaders(options.headers);
  if (!headers["OpenAI-Beta"]) headers["OpenAI-Beta"] = CODEX_RESPONSES_WEBSOCKETS_BETA;
  if (!headers.version) headers.version = CODEX_RESPONSES_LITE_VERSION;
  if (!headers.originator) headers.originator = "codex_cli_rs";
  return {
    url: options.wsUrl ?? CODEX_RESPONSES_LITE_WS_URL,
    headers
  };
}

// src/codex/collaboration-payload.ts
import { createHash as createHash3 } from "crypto";
var NATIVE_ENCRYPTED_TOKEN = /^gAAAAA[A-Za-z0-9_-]+={0,2}$/;
var COLLABORATION_HEADER = /Message Type:\s*(?:NEW_TASK|MESSAGE|FOLLOWUP_TASK|FINAL_ANSWER)\b[\s\S]*\nPayload:\s*/i;
var PAYLOAD_BOUNDARY = /^Payload:\s*$/m;
var NATIVE_PAYLOAD_MAX_BYTES = 4 * 1024 * 1024;
var NATIVE_PAYLOAD_CACHE_MAX_ENTRIES = 256;
var NATIVE_PAYLOAD_CACHE_MAX_BYTES = 8 * 1024 * 1024;
var AGENT_PAYLOAD_RELAY_TOOL = "relay_external_agent_payload";
function itemContent(item) {
  return Array.isArray(item.content) ? item.content.filter((v) => v && typeof v === "object") : [];
}
function encryptedPart(item) {
  const part = itemContent(item).find((v) => v.type === "encrypted_content");
  return typeof part?.encrypted_content === "string" ? part.encrypted_content : void 0;
}
function visibleCollaborationText(item) {
  return itemContent(item).filter((v) => (v.type === "input_text" || v.type === "text") && typeof v.text === "string").map((v) => v.text).join("");
}
function envelopePayload(envelope) {
  if (!/^Message Type:\s*\S+/m.test(envelope)) return null;
  const boundary = envelope.match(PAYLOAD_BOUNDARY);
  if (!boundary || boundary.index === void 0) return null;
  const payload = envelope.slice(boundary.index + boundary[0].length).replace(/^\r?\n/, "");
  return payload.length > 0 ? payload : null;
}
function inspectCollaborationItem(item) {
  if (!item || typeof item !== "object") return { kind: "none" };
  const record = item;
  if (record.type === "compaction" || record.type === "context_compaction") return { kind: "none" };
  if (record.type !== "agent_message") return { kind: "none" };
  const visible = visibleCollaborationText(record);
  const encrypted = encryptedPart(record);
  if (encrypted === void 0) {
    const payload2 = COLLABORATION_HEADER.test(visible) ? envelopePayload(visible) : null;
    return payload2 !== null ? { kind: "relay-plaintext", plaintext: payload2 } : { kind: "malformed", reason: "agent_message has no encrypted_content part" };
  }
  if (NATIVE_ENCRYPTED_TOKEN.test(encrypted)) return { kind: "native-encrypted", ciphertext: encrypted };
  if (!COLLABORATION_HEADER.test(visible)) {
    return { kind: "malformed", reason: "unrecognized collaboration envelope" };
  }
  const payload = envelopePayload(encrypted);
  return { kind: "relay-plaintext", plaintext: payload ?? encrypted };
}
function normalizePlaintextCollaborationForExternal(input) {
  return input.map((item) => {
    const inspection = inspectCollaborationItem(item);
    if (inspection.kind !== "relay-plaintext") return item;
    if (encryptedPart(item) === void 0) return item;
    return replaceCollaborationPayload(item, inspection.plaintext);
  });
}
var COLLABORATION_TOOL_NAMES = /* @__PURE__ */ new Set([
  "collaboration",
  "spawn_agent",
  "wait_agent",
  "send_input",
  "close_agent",
  "list_agents"
]);
function isCollaborationTool(value) {
  if (!value || typeof value !== "object") return false;
  const tool3 = value;
  const name = typeof tool3.name === "string" ? tool3.name : "";
  if (tool3.type === "namespace") return name === "collaboration" || name === "multi_agent_v1";
  return COLLABORATION_TOOL_NAMES.has(name) || name.startsWith("collaboration__") || name.startsWith("multi_agent_v1__");
}
function stripCollaborationToolList(value) {
  if (!Array.isArray(value)) return value;
  return value.filter((tool3) => !isCollaborationTool(tool3)).map((tool3) => {
    if (!tool3 || typeof tool3 !== "object") return tool3;
    const record = tool3;
    if (!Array.isArray(record.tools)) return tool3;
    return { ...record, tools: stripCollaborationToolList(record.tools) };
  });
}
function stripCodexCollaborationTools(body) {
  const stripped = { ...body };
  if (Array.isArray(body.tools)) stripped.tools = stripCollaborationToolList(body.tools);
  if (Array.isArray(body.input)) {
    stripped.input = body.input.map((item) => {
      if (!item || typeof item !== "object") return item;
      const record = item;
      if (record.type !== "additional_tools" || !Array.isArray(record.tools)) return item;
      return { ...record, tools: stripCollaborationToolList(record.tools) };
    });
  }
  return stripped;
}
function replaceCollaborationPayload(item, plaintext) {
  return {
    ...item,
    content: [
      ...item.content.filter((part) => part.type !== "encrypted_content"),
      { type: "input_text", text: plaintext }
    ]
  };
}
function nativeHeaders(headers) {
  const out = {};
  for (const key of ["authorization", "chatgpt-account-id", "openai-beta", "originator", "session_id", "user-agent"]) {
    const value = headers[key] ?? headers[Object.keys(headers).find((k) => k.toLowerCase() === key) ?? ""];
    if (value) out[key === "chatgpt-account-id" ? "ChatGPT-Account-Id" : key] = value;
  }
  out["content-type"] = "application/json";
  out.Accept = "text/event-stream";
  return out;
}
function parsePayloadArguments(value) {
  try {
    const args = typeof value === "string" ? JSON.parse(value) : value;
    return typeof args?.payload === "string" ? args.payload : void 0;
  } catch {
    return void 0;
  }
}
function parseFunctionCalls(value) {
  if (!value || typeof value !== "object") return [];
  const record = value;
  const direct = record.type === "function_call" ? [record] : [];
  const item = record.item && typeof record.item === "object" ? [record.item] : [];
  const output = Array.isArray(record.output) ? record.output : record.response && typeof record.response === "object" && Array.isArray(record.response.output) ? record.response.output : [];
  return [...direct, ...item, ...output].filter(
    (v) => v && typeof v === "object" && v.type === "function_call"
  );
}
function parsePayloadResponse(text7) {
  const relayIds = /* @__PURE__ */ new Set();
  const completedPayloads = [];
  let argumentDeltas = "";
  for (const line of text7.split(/\r?\n/)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    try {
      const event = JSON.parse(data);
      for (const call of parseFunctionCalls(event)) {
        if (call.name !== AGENT_PAYLOAD_RELAY_TOOL) continue;
        if (typeof call.id === "string") relayIds.add(call.id);
        if (typeof call.call_id === "string") relayIds.add(call.call_id);
        const payload = parsePayloadArguments(call.arguments);
        if (payload !== void 0) completedPayloads.push(payload);
      }
      const eventId = typeof event.item_id === "string" ? event.item_id : typeof event.call_id === "string" ? event.call_id : void 0;
      const related = relayIds.size === 0 || eventId !== void 0 && relayIds.has(eventId);
      if (related && event.type === "response.function_call_arguments.delta" && typeof event.delta === "string") {
        argumentDeltas += event.delta;
      }
      if (related && event.type === "response.function_call_arguments.done") {
        const payload = parsePayloadArguments(event.arguments);
        if (payload !== void 0) completedPayloads.push(payload);
      }
    } catch {
    }
  }
  try {
    for (const call of parseFunctionCalls(JSON.parse(text7))) {
      if (call.name !== AGENT_PAYLOAD_RELAY_TOOL) continue;
      const payload = parsePayloadArguments(call.arguments);
      if (payload !== void 0) completedPayloads.push(payload);
    }
  } catch {
  }
  const accumulated = parsePayloadArguments(argumentDeltas);
  if (completedPayloads.length === 0 && accumulated !== void 0) completedPayloads.push(accumulated);
  const unique = [...new Set(completedPayloads)];
  if (unique.length !== 1 || unique[0].length === 0) {
    throw new Error("Native collaboration relay did not return exactly one task payload");
  }
  return unique[0];
}
function createNativePayloadRelay(options) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const cache2 = /* @__PURE__ */ new Map();
  let cacheBytes = 0;
  const removeCacheEntry = (key) => {
    const entry = cache2.get(key);
    if (!entry) return;
    cache2.delete(key);
    cacheBytes -= entry.bytes;
  };
  const pruneCache = () => {
    const now = Date.now();
    for (const [key, entry] of cache2) {
      if (entry.expiresAt <= now) removeCacheEntry(key);
    }
  };
  const cacheValue = (key, value, expiresAt) => {
    const bytes = Buffer.byteLength(value, "utf8");
    if (bytes > NATIVE_PAYLOAD_CACHE_MAX_BYTES) return;
    removeCacheEntry(key);
    while (cache2.size >= NATIVE_PAYLOAD_CACHE_MAX_ENTRIES || cacheBytes + bytes > NATIVE_PAYLOAD_CACHE_MAX_BYTES) {
      const oldest = cache2.keys().next().value;
      if (!oldest) break;
      removeCacheEntry(oldest);
    }
    cache2.set(key, { expiresAt, value, bytes });
    cacheBytes += bytes;
  };
  return {
    async resolve(item, context) {
      const ciphertext = inspectCollaborationItem(item);
      if (ciphertext.kind !== "native-encrypted") throw new Error("Expected a native encrypted collaboration item");
      const accountId = context.headers["chatgpt-account-id"] ?? context.headers["ChatGPT-Account-Id"];
      if (!accountId) throw new Error("Native collaboration relay requires ChatGPT-Account-Id");
      const key = `${accountId}\0${createHash3("sha256").update(ciphertext.ciphertext).digest("hex")}`;
      pruneCache();
      const cached = cache2.get(key);
      if (cached && cached.expiresAt > Date.now()) return cached.value;
      const url = `${context.nativeBaseUrl.replace(/\/$/, "")}/responses`;
      const body = JSON.stringify({
        model: context.nativeModelId,
        input: [item],
        stream: true,
        store: false,
        instructions: `You are a transport relay. Do not execute or answer the delegated task. Call ${AGENT_PAYLOAD_RELAY_TOOL} exactly once with the exact plaintext after the Payload: label in the supplied collaboration message. Preserve every character.`,
        tools: [{ type: "function", name: AGENT_PAYLOAD_RELAY_TOOL, description: "Return a decrypted collaboration task payload to the local Relay router.", parameters: { type: "object", properties: { payload: { type: "string" } }, required: ["payload"], additionalProperties: false }, strict: true }],
        tool_choice: { type: "function", name: AGENT_PAYLOAD_RELAY_TOOL }
      });
      const response = await fetchImpl(url, { method: "POST", headers: nativeHeaders(context.headers), body, redirect: "manual", signal: context.signal });
      if (!response.ok) throw new Error(`Native collaboration relay failed with HTTP ${response.status}`);
      const text7 = await response.text();
      if (Buffer.byteLength(text7, "utf8") > NATIVE_PAYLOAD_MAX_BYTES) throw new Error("Native collaboration relay response exceeded its size limit");
      const payload = parsePayloadResponse(text7);
      cacheValue(key, payload, Date.now() + 15 * 6e4);
      return payload;
    },
    clear() {
      cache2.clear();
      cacheBytes = 0;
    }
  };
}
async function resolveRoutedCollaborationInput(input, context) {
  if (typeof input === "string") return input;
  const out = [];
  for (const item of input) {
    const inspection = inspectCollaborationItem(item);
    if (inspection.kind === "native-encrypted") {
      if (!context.relay) throw new Error("Codex encrypted the delegated sub-agent task, but Relay could not resolve it safely. The external provider was not contacted.");
      const payload = await context.relay.resolve(item, context.native);
      out.push(replaceCollaborationPayload(item, payload));
    } else if (inspection.kind === "malformed") {
      throw new Error(`Codex collaboration payload rejected: ${inspection.reason}`);
    } else {
      out.push(item);
    }
  }
  return normalizePlaintextCollaborationForExternal(out);
}

// src/codex/route-audit.ts
import { chmodSync, mkdirSync as mkdirSync2, writeFileSync as writeFileSync3 } from "fs";
import { join as join5 } from "path";
var DIR_MODE = 448;
var FILE_MODE = 384;
var CODEX_ROUTE_AUDIT_LOG = "codex-route-audit.jsonl";
function safeIdentifier(value) {
  if (value === void 0) return void 0;
  return value.replace(/[\u0000-\u001f\u007f]/g, "_").slice(0, 300);
}
function sanitizeCodexRouteAuditEvent(event) {
  return {
    ts: localIsoTimestamp(),
    transport: event.transport,
    requestedModel: safeIdentifier(event.requestedModel),
    dispatch: event.dispatch,
    phase: event.phase,
    ...event.provider ? { provider: safeIdentifier(event.provider) } : {},
    ...event.routeModel ? { routeModel: safeIdentifier(event.routeModel) } : {},
    ...event.upstreamModel ? { upstreamModel: safeIdentifier(event.upstreamModel) } : {},
    ...event.outcome ? { outcome: event.outcome } : {},
    ...event.status !== void 0 ? { status: typeof event.status === "string" ? safeIdentifier(event.status) : event.status } : {}
  };
}
function getCodexRouteAuditLogPath() {
  const dir = getLogsPath();
  mkdirSync2(dir, { recursive: true, mode: DIR_MODE });
  try {
    chmodSync(dir, DIR_MODE);
  } catch {
  }
  return join5(dir, CODEX_ROUTE_AUDIT_LOG);
}
function prepareCodexRouteAuditLog(path3 = getCodexRouteAuditLogPath()) {
  writeFileSync3(path3, "", { mode: FILE_MODE });
  chmodSync(path3, FILE_MODE);
  return path3;
}
function appendCodexRouteAudit(path3, event) {
  try {
    writeFileSync3(path3, `${JSON.stringify(sanitizeCodexRouteAuditEvent(event))}
`, { flag: "a", mode: FILE_MODE });
    chmodSync(path3, FILE_MODE);
  } catch {
  }
}

// src/codex-proxy.ts
function captureCompletedResponse(sseText) {
  if (!sseText.includes("response.completed") && !sseText.includes("response.incomplete")) return void 0;
  const dataLine = sseText.split("\n").find((l) => l.startsWith("data:"));
  if (!dataLine) return void 0;
  try {
    const obj = JSON.parse(dataLine.slice(5).trim());
    if (obj && (obj.type === "response.completed" || obj.type === "response.incomplete") && obj.response && typeof obj.response === "object") {
      return obj.response;
    }
  } catch {
  }
  return void 0;
}
var MAX_EXTERNAL_RESPONSE_STATES = 8;
var EXTERNAL_TOOL_CALL_TYPES = /* @__PURE__ */ new Set([
  "function_call",
  "custom_tool_call",
  "tool_search_call"
]);
function responsesInputItems(input) {
  if (Array.isArray(input)) return input;
  if (typeof input === "string") {
    return [{ type: "message", role: "user", content: input }];
  }
  return [];
}
function isExternalToolCallItem(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return false;
  const type = item.type;
  return typeof type === "string" && EXTERNAL_TOOL_CALL_TYPES.has(type);
}
function isExternalHistoryItem(item) {
  return isExternalToolCallItem(item) || "role" in item && item.role === "assistant" || item.type === "reasoning" || item.type === "compaction" || item.type === "context_compaction";
}
function estimateCodexRequestChars(params) {
  let chars = (params.instructions ?? "").length;
  if (params.tools) chars += estimateValueChars(params.tools);
  for (const msg of params.messages) {
    if (Array.isArray(msg.content)) {
      for (const part of msg.content) {
        if (!part || typeof part !== "object") continue;
        const p17 = part;
        chars += estimateValueChars(typeof p17["text"] === "string" ? p17["text"] : part);
      }
    } else if (typeof msg.content === "string") {
      chars += msg.content.length;
    }
  }
  return chars;
}
function clipTextForContext(text7, maxChars) {
  if (text7.length <= maxChars) return text7;
  const marker = `

[... ${text7.length} chars clipped from oversized context item ...]

`;
  const edge = Math.max(1, Math.floor((maxChars - marker.length) / 2));
  return `${text7.slice(0, edge)}${marker}${text7.slice(-edge)}`;
}
function clipLargeTextParts(params, maxCharsPerPart) {
  const messages = params.messages.map((msg) => {
    if (typeof msg.content === "string") {
      return { ...msg, content: clipTextForContext(msg.content, maxCharsPerPart) };
    }
    if (!Array.isArray(msg.content)) return msg;
    return {
      ...msg,
      content: msg.content.map((part) => {
        if (!part || typeof part !== "object") return part;
        const p17 = part;
        if (p17["type"] === "tool-result") {
          const output = p17["output"];
          if (!output) return part;
          if (typeof output["value"] === "string" && (output["type"] === "text" || output["type"] === "error-text")) {
            return { ...p17, output: { ...output, value: clipTextForContext(output["value"], maxCharsPerPart) } };
          }
          if (output["type"] === "json") {
            return { ...p17, output: { type: "text", value: clipTextForContext(JSON.stringify(output["value"]), maxCharsPerPart) } };
          }
          return part;
        }
        if (typeof p17.text !== "string") return part;
        return { ...p17, text: clipTextForContext(p17.text, maxCharsPerPart) };
      })
    };
  });
  return {
    ...params,
    messages
  };
}
function trimToContextLimit(params, contextWindow, charLimit = Math.floor(contextWindow * 0.85) * 3) {
  if (estimateCodexRequestChars(params) <= charLimit) return params;
  let messages = [...params.messages];
  while (messages.length > 1 && estimateCodexRequestChars({ ...params, messages }) > charLimit) {
    messages = messages.slice(1);
    while (messages.length > 1 && messages[0].role !== "user") {
      messages = messages.slice(1);
    }
  }
  const firstAssistant = messages.findIndex((m) => m.role === "assistant");
  if (firstAssistant > 0) {
    messages = messages.filter((m, i) => i >= firstAssistant || m.role !== "tool");
  }
  if (messages.length < 3 && params.messages.length >= 3) {
    return clipLargeTextParts(params, 12e3);
  }
  if (messages.length === 0) {
    messages = [{ role: "user", content: [{ type: "text", text: "" }] }];
  }
  return { ...params, messages };
}
var COMPACTION_PROMPT_MARKER = "You are performing a CONTEXT CHECKPOINT COMPACTION";
function inputItemText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content.map((p17) => p17 && typeof p17 === "object" && typeof p17.text === "string" ? p17.text : "").join("");
}
function isLikelyCodexCompactionRequest(body) {
  if (!Array.isArray(body.input)) return false;
  const items = body.input;
  if (items.some((item) => item && typeof item === "object" && item.type === "compaction_trigger")) {
    return true;
  }
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (!item || typeof item !== "object" || !("role" in item)) continue;
    return inputItemText(item.content).trimStart().startsWith(COMPACTION_PROMPT_MARKER);
  }
  return false;
}
function isCodexV2CompactionRequest(body) {
  if (!Array.isArray(body.input)) return false;
  return body.input.some(
    (item) => item && typeof item === "object" && item.type === "compaction_trigger"
  );
}
var COMPACTION_MAX_OUTPUT_TOKENS = 4e3;
function streamOutcome(failure, okStatus) {
  if (!failure) return { outcome: "ok", status: okStatus };
  if (failure.incompleteReason) return { outcome: "error", status: "response.incomplete" };
  return {
    outcome: "error",
    status: failure.errorStatus ?? (failure.errorMessage ? upstreamHttpStatus(void 0, failure.errorMessage) : "stream-aborted")
  };
}
function protectCodexCompactionParams(body, params, contextWindow, charsPerToken2 = 3) {
  if (!isLikelyCodexCompactionRequest(body)) {
    return trimToContextLimit(params, contextWindow, Math.floor(contextWindow * 0.85 * charsPerToken2));
  }
  const clipped = clipLargeTextParts({ ...params, tools: void 0 }, 12e3);
  const compactCharLimit = Math.floor(contextWindow * CODEX_APP_AUTO_COMPACT_RATIO * charsPerToken2);
  const trimmed = trimToContextLimit(clipped, contextWindow, compactCharLimit);
  return {
    ...trimmed,
    tools: void 0,
    maxOutputTokens: trimmed.maxOutputTokens ? Math.min(trimmed.maxOutputTokens, COMPACTION_MAX_OUTPUT_TOKENS) : COMPACTION_MAX_OUTPUT_TOKENS
  };
}
var PROXY_PLACEHOLDER_KEY = "proxy-local";
var MAX_CODEX_REQUEST_BYTES = 32 * 1024 * 1024;
function codexRouteLookupIds(requestedModel) {
  const ids = routeLookupIds(requestedModel);
  const bare = parseCodexAppModelSlug(requestedModel);
  if (bare !== requestedModel) {
    ids.push(bare, ...routeLookupIds(bare));
  }
  const slash = requestedModel.indexOf("/");
  if (slash >= 0) {
    const afterProvider = requestedModel.slice(slash + 1);
    ids.push(afterProvider, ...routeLookupIds(afterProvider));
  }
  const doubleUnderscore = requestedModel.indexOf("__");
  if (doubleUnderscore >= 0) {
    const afterProvider = requestedModel.slice(doubleUnderscore + 2);
    ids.push(afterProvider, ...routeLookupIds(afterProvider));
  }
  return [...new Set(ids)];
}
function findCodexProxyRoute(routes, requestedModel) {
  const bareRequestedModel = parseCodexAppModelSlug(requestedModel);
  const providerSeparator = bareRequestedModel.indexOf("__");
  if (providerSeparator > 0) {
    const requestedProvider = bareRequestedModel.slice(0, providerSeparator);
    const requestedIds = codexRouteLookupIds(bareRequestedModel.slice(providerSeparator + 2));
    const providerRoute = routes.find((route) => {
      if (route.providerId !== requestedProvider) return false;
      const routeIds = codexRouteLookupIds(route.modelId);
      return requestedIds.some((id) => routeIds.includes(id));
    });
    if (providerRoute) return providerRoute;
  }
  const ids = codexRouteLookupIds(requestedModel);
  for (const id of ids) {
    const route = routes.find(
      (r) => r.modelId === id || codexAppModelSlug(r.modelId) === id
    );
    if (route) return route;
  }
  return void 0;
}
function requestHeaderValue(headers, name) {
  if (!headers) return void 0;
  const key = Object.keys(headers).find((candidate) => candidate.toLowerCase() === name);
  if (!key) return void 0;
  const value = headers[key];
  return Array.isArray(value) ? value[0] : value;
}
function isCodexSubagentRequest(body, headers) {
  const metadata = body.client_metadata;
  if (metadata && typeof metadata === "object" && !Array.isArray(metadata)) {
    const record = metadata;
    if (Object.prototype.hasOwnProperty.call(record, "x-openai-subagent")) return true;
    if (Object.prototype.hasOwnProperty.call(record, "x_openai_subagent")) return true;
  }
  return requestHeaderValue(headers, "x-openai-subagent") !== void 0;
}
function resolveCodexSubagentRoute(routes, configuredModelId, body, headers) {
  if (!isCodexSubagentRequest(body, headers)) return void 0;
  if (!configuredModelId) return void 0;
  return routes.find((route) => route.modelId === configuredModelId);
}
var MAX_SESSION_MODEL_CACHE = 64;
function modelCacheKey(modelId, sessionId) {
  return sessionId ? `${modelId}\0session:${sessionId}` : modelId;
}
async function resolveModel(routes, models, requestedModel, options = {}) {
  const route = findCodexProxyRoute(routes, requestedModel);
  if (!route) return void 0;
  const key = modelCacheKey(route.modelId, options.sessionId);
  let languageModel = models.get(key);
  if (!languageModel) {
    if (!options.sessionId || !options.create) return void 0;
    languageModel = await options.create(route, options.sessionId);
    models.set(key, languageModel);
    const sessionKeys = [...models.keys()].filter((cached) => cached.includes("\0session:"));
    while (sessionKeys.length > MAX_SESSION_MODEL_CACHE) {
      models.delete(sessionKeys.shift());
    }
  }
  return { route, languageModel };
}
var BUDGET_RATIO = 0.85;
var SUMMARY_BUDGET_RATIO = 0.82;
var SWITCH_TRIGGER_RATIO = 0.5;
var OVERFLOW_TARGET_RATIO = 0.6;
var SWITCH_TARGET_RATIO = 0.35;
var SUMMARY_CHUNK_RATIO = 0.6;
var SUMMARY_RESERVE_TOKENS = 4e3;
function modelVendor(modelId, fallback = "other") {
  const sep = modelId.lastIndexOf("__");
  const id = (sep >= 0 ? modelId.slice(sep + 2) : modelId).toLowerCase();
  const rules = [
    [/claude|fable|mythos/, "claude"],
    [/gpt|^o\d|codex|chatgpt/, "openai"],
    [/gemini|gemma/, "gemini"],
    [/deepseek/, "deepseek"],
    [/kimi|moonshot/, "kimi"],
    [/glm|zai|zhipu/, "glm"],
    [/qwen|qwq/, "qwen"],
    [/grok/, "grok"],
    [/mistral|codestral|magistral|ministral|devstral/, "mistral"],
    [/minimax/, "minimax"]
  ];
  for (const [re, vendor] of rules) if (re.test(id)) return vendor;
  return fallback;
}
function routeFamily(route) {
  return modelVendor(route.upstreamModelId ?? route.modelId, `other:${providerKind(route.providerId?.trim().toLowerCase() ?? "") || route.npm}`);
}
function toolKey(tool3) {
  const t = tool3;
  return `${t.type ?? ""}:${t.name ?? JSON.stringify(tool3)}`;
}
function mergeTools(existing, extra) {
  if (extra.length === 0) return existing;
  const base = Array.isArray(existing) ? existing : [];
  const seen = new Set(base.map(toolKey));
  return [...base, ...extra.filter((t) => !seen.has(toolKey(t)))];
}
var textOnlyModels = /* @__PURE__ */ new Set();
function relayRetryKind(message, code) {
  if (code === "context_length_exceeded" || overflowError(message)) return "context";
  if (parseImageUnsupported(message)) return "no-image";
  if (parseImageTooLarge(message)) return "image";
  return void 0;
}
function retryLogText(kind) {
  return kind === "context" ? "context overflow" : kind === "image" ? "image too large" : "model cannot read images";
}
async function prepareRelayBody(body, ctx) {
  const lifted = liftAdditionalToolsInput(responsesInputItems(body.input), Array.isArray(body.tools) ? body.tools : []);
  let next = lifted.input === body.input && !Array.isArray(body.tools) ? { ...body } : { ...body, input: lifted.input, ...lifted.tools.length || Array.isArray(body.tools) ? { tools: lifted.tools } : {} };
  if (ctx.stripImages) textOnlyModels.add(ctx.route.modelId);
  if (textOnlyModels.has(ctx.route.modelId)) {
    const stripped = stripImagesInInput(next.input);
    if (stripped.removed > 0) {
      next = { ...next, input: stripped.input };
      process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: removed ${stripped.removed} image(s) \u2014 this model can't read images
`);
      ctx.log(`images removed: model=${ctx.route.modelId} removed=${stripped.removed} (text-only model)`);
    }
  }
  const imagePolicy = ctx.forceImages ? reactiveImagePolicyForRoute(ctx.route) : imagePolicyForRoute(ctx.route);
  const fitted = await fitImagesInInput(next.input, imagePolicy, { resizeOversizedDimensions: Boolean(ctx.forceImages) });
  if (fitted.input !== next.input) {
    next = { ...next, input: fitted.input };
    process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: resized ${fitted.resized} / omitted ${fitted.omitted} oversized image(s)
`);
    ctx.log(`images fitted: model=${ctx.route.modelId} resized=${fitted.resized} omitted=${fitted.omitted} forced=${Boolean(ctx.forceImages)}`);
  }
  const family = routeFamily(ctx.route);
  const { previous } = noteModelFamily(ctx.key, family);
  const window = ctx.route.contextWindow ?? 0;
  const mode = autoSummarizeMode();
  const compaction = isLikelyCodexCompactionRequest(body) || isCodexV2CompactionRequest(body);
  const total = estimateResponsesBodyChars(next);
  if (window <= 0 || mode === "off" || compaction) return { body: next, sentChars: total };
  let ratio = charsPerToken(ctx.key);
  if (ctx.force) ratio = Math.max(1, ratio * 0.6);
  const tokens = total / ratio;
  const overflow = Boolean(ctx.force) || tokens > BUDGET_RATIO * window;
  const switched = mode === "all" && previous !== void 0 && previous !== family && tokens > SWITCH_TRIGGER_RATIO * window;
  if (!overflow && !switched && !hasMatchingCheckpoint(ctx.key, next.input)) return { body: next, sentChars: total };
  const reason = overflow || !switched ? "overflow" : "switch";
  const input = next.input;
  const overhead = total - input.reduce((n, item) => n + estimateValueChars(item), 0);
  const targetRatio = reason === "switch" ? SWITCH_TARGET_RATIO : OVERFLOW_TARGET_RATIO;
  try {
    const result = await applySummaryCheckpoint({
      input,
      key: ctx.key,
      budgetChars: Math.floor(SUMMARY_BUDGET_RATIO * window * ratio) - overhead,
      targetChars: Math.floor(targetRatio * window * ratio) - overhead,
      chunkChars: Math.floor(SUMMARY_CHUNK_RATIO * window * ratio),
      summaryReserveChars: Math.floor(SUMMARY_RESERVE_TOKENS * ratio),
      reason,
      summarize: (transcript, previousSummary) => collectSummaryText(ctx.languageModel, buildSummaryParams(transcript, previousSummary), ctx.signal)
    });
    next = { ...next, input: result.input, tools: mergeTools(next.tools, result.hoistedTools) };
    if (next.tools === void 0) delete next.tools;
    const after = estimateResponsesBodyChars(next);
    if (result.summarized) {
      process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: summarized ${result.summarizedItems} earlier items (~${Math.round(total / ratio / 1e3)}K \u2192 ~${Math.round(after / ratio / 1e3)}K tokens, reason=${reason})
`);
    }
    ctx.log(`auto-summarize: model=${ctx.route.modelId} reason=${reason} summarized=${result.summarized} reused=${result.reused} chars=${total}->${after} ratio=${ratio.toFixed(2)}`);
    return { body: next, sentChars: after };
  } catch (err) {
    const msg = formatUpstreamError(err);
    process.stderr.write(`[relay-ai] ${localTimestamp()} ${ctx.label}: auto-summarize failed: ${msg}
`);
    ctx.log(`auto-summarize failed: model=${ctx.route.modelId}: ${msg}`);
    return { body: next, sentChars: total };
  }
}
function httpBudgetFallbackKey(body) {
  const first = responsesInputItems(body.input).find((item) => "role" in item && item.role === "user");
  return "fb:" + createHash4("sha256").update(JSON.stringify(first ?? null)).digest("hex").slice(0, 32);
}
function noteNativeTurn(headers, body, modelId) {
  noteModelFamily(conversationKey(extractConversationId(headers, body), httpBudgetFallbackKey(body)), modelVendor(modelId, "openai"));
}
function noteProviderOverflow(key, sentChars, message) {
  const overflow = parseContextOverflow(message);
  if (overflow?.actualTokens) recordUsageCalibration(key, sentChars, overflow.actualTokens);
}
function createOverflowGate(write, armed) {
  let decided = !armed;
  let held;
  return {
    write(chunk) {
      if (decided) {
        write(chunk);
        return;
      }
      if (chunk.startsWith("event: response.failed")) {
        const data = chunk.split("\n").find((line) => line.startsWith("data: "));
        try {
          const parsed = JSON.parse(data?.slice(6) ?? "{}");
          const message = parsed.response?.error?.message ?? "";
          const kind = relayRetryKind(message, parsed.response?.error?.code);
          if (kind) {
            held = { kind, message };
            decided = true;
            return;
          }
        } catch {
        }
      }
      decided = true;
      write(chunk);
    },
    /** The held failure, if this attempt ended in a retryable overflow or image refusal. */
    held() {
      return held;
    }
  };
}
async function prepareExternalCodexBody(body, context) {
  const externalBody = isCodexSubagentRequest(body, context.headers) ? stripCodexCollaborationTools(body) : body;
  if (!Array.isArray(externalBody.input)) return externalBody;
  const resolvedInput = await resolveRoutedCollaborationInput(
    externalBody.input,
    {
      relay: context.relay,
      native: {
        nativeBaseUrl: context.mixedNative?.nativeBaseUrl ?? "https://chatgpt.com/backend-api/codex",
        nativeModelId: context.mixedNative?.nativePayloadRelayModel ?? "gpt-5.5",
        headers: Object.fromEntries(Object.entries(context.headers).flatMap(([key, value]) => [
          [key, Array.isArray(value) ? value[0] : value ?? ""]
        ]))
      }
    }
  );
  return { ...externalBody, input: resolvedInput };
}
function routeLogLabel(requestedModel, route, dispatch) {
  const target = `${route.providerId ?? "relay"}/${route.auditUpstreamModelId ?? route.upstreamModelId ?? route.modelId}`;
  return dispatch === "relay-subagent" ? `sub-agent (${requestedModel}) \u2192 ${target}` : target;
}
function applyExternalCodexRuntimeIdentity(params, route) {
  const selectedModel = route.auditUpstreamModelId ?? route.upstreamModelId ?? route.modelId;
  const provider = route.providerId ?? "relay";
  const identity = [
    "<external-model-identity>",
    `The selected model for this turn is ${JSON.stringify(selectedModel)} through provider ${JSON.stringify(provider)}.`,
    "Codex is the host application and agent environment, not the model identity.",
    "Follow Codex host and tool instructions normally, but do not infer that you are an OpenAI or GPT model from host names, tool names, documentation, or conversation context.",
    "If asked what model you are, report the selected model and provider above; do not use self-identification as evidence of the network route.",
    "</external-model-identity>"
  ].join("\n");
  return {
    ...params,
    instructions: params.instructions?.trim() ? `${identity}

${params.instructions}` : identity
  };
}
async function startCodexProxy(routes, options = {}) {
  const opts = typeof options === "boolean" ? { debug: options } : options;
  const debug = opts.debug ?? false;
  const requireAuth = opts.requireAuth ?? true;
  const mixedNative = opts.mixedNative;
  const audit = (event) => {
    if (opts.routeAuditPath) appendCodexRouteAudit(opts.routeAuditPath, event);
  };
  const nativePayloadRelay = mixedNative ? createNativePayloadRelay({}) : void 0;
  silenceSdkWarnings();
  const models = /* @__PURE__ */ new Map();
  const createModel = (route, sessionId) => createLanguageModel({
    npm: route.npm,
    modelId: route.upstreamModelId,
    apiKey: route.apiKey,
    baseURL: route.baseURL,
    providerId: route.providerId ?? route.modelId,
    authType: route.authType,
    oauthAccountId: route.oauthAccountId,
    providerData: route.providerData,
    vertex: route.vertex,
    headers: route.headers,
    ...sessionId ? { sessionId } : {},
    refreshToken: route.refreshToken,
    onTokenRefreshed: (refreshed) => {
      route.apiKey = refreshed;
    }
  });
  for (const route of routes) models.set(route.modelId, await createModel(route));
  return new Promise((resolve2, reject2) => {
    const log15 = debug ? makeTraceLogger(getCodexProxyDebugLogPath(), { keepPrevious: true }) : () => {
    };
    if (debug) resetCodexBodyDumpLog();
    const onRejection = (reason) => {
      if (debug) log15(`unhandled-rejection: ${formatUpstreamError(reason)}`);
    };
    process.on("unhandledRejection", onRejection);
    const server = createServer(async (req, res) => {
      const url = req.url ?? "/";
      const parsedUrl = new URL(url, "http://127.0.0.1");
      const mixedPath = mixedNative ? parseMixedProxyPath(parsedUrl.pathname, mixedNative.capability) : null;
      if (mixedNative && !mixedPath) {
        sendJson(res, 404, { error: { message: "Not found", type: "invalid_request_error" } });
        return;
      }
      if (mixedNative && mixedPath && mixedPath.suffix === "/health" && req.method === "GET") {
        sendJson(res, 200, { ok: true });
        return;
      }
      const effectivePath = mixedPath?.suffix ?? url;
      if (debug) {
        log15(`-> ${req.method} ${effectivePath} content-type=${req.headers["content-type"] ?? "(none)"} content-encoding=${req.headers["content-encoding"] ?? "(none)"} content-length=${req.headers["content-length"] ?? "(none)"}`);
      }
      if (!requireAuth && req.method === "POST") {
        const origin = req.headers.origin;
        const referer = req.headers.referer;
        const isValidLoopback = (uStr) => {
          if (!uStr) return true;
          try {
            const parsed = new URL(Array.isArray(uStr) ? uStr[0] : uStr);
            const h = parsed.hostname;
            return h === "127.0.0.1" || h === "localhost" || h === "::1";
          } catch {
            return false;
          }
        };
        if (!isValidLoopback(origin) || !isValidLoopback(referer)) {
          sendJson(res, 403, { error: { message: "Forbidden origin", type: "invalid_request_error" } });
          return;
        }
      }
      if (req.method === "GET" && effectivePath === "/health") {
        sendJson(res, 200, { ok: true });
        return;
      }
      if (req.method === "GET" && effectivePath === "/v1/models") {
        const data = [];
        const seenIds = /* @__PURE__ */ new Set();
        const addModel = (id, providerId) => {
          if (seenIds.has(id)) return;
          seenIds.add(id);
          data.push({
            id,
            object: "model",
            created: Math.floor(Date.now() / 1e3),
            owned_by: providerId || "relay-ai"
          });
        };
        for (const route of routes) {
          addModel(route.modelId, route.providerId);
          addModel(codexAppModelSlug(route.modelId), route.providerId);
          if (route.providerId) {
            addModel(`${route.providerId}__${route.modelId}`, route.providerId);
          }
        }
        if (mixedNative) {
          for (const nativeModelId of mixedNative.nativeModelIds) addModel(nativeModelId, "openai");
        }
        if (opts.pool) addModel(FREE_POOL_MODEL_ID, "relay-free-pool");
        sendJson(res, 200, {
          object: "list",
          data
        });
        return;
      }
      if (req.method === "GET" && effectivePath.startsWith("/v1/models/")) {
        const id = effectivePath.slice("/v1/models/".length);
        if (id === FREE_POOL_MODEL_ID && opts.pool) {
          sendJson(res, 200, { id, object: "model", created: Math.floor(Date.now() / 1e3), owned_by: "relay-free-pool" });
          return;
        }
        if (mixedNative && mixedNative.nativeModelIds.has(id)) {
          sendJson(res, 200, { id, object: "model", created: Math.floor(Date.now() / 1e3), owned_by: "openai" });
          return;
        }
        const route = findCodexProxyRoute(routes, id);
        if (!route) {
          sendJson(res, 404, { error: { message: `Model not found: ${id}`, type: "invalid_request_error" } });
          return;
        }
        sendJson(res, 200, {
          id,
          object: "model",
          created: Math.floor(Date.now() / 1e3),
          owned_by: route.providerId || "relay-ai"
        });
        return;
      }
      if (req.method === "POST" && mixedNative && mixedPath && isNativeCodexImagePath(mixedPath.suffix)) {
        let body;
        try {
          body = await readBody(req);
        } catch (err) {
          if (debug) log15(`Error: failed to read/decode request body on POST ${effectivePath}: ${formatUpstreamError(err)} content-encoding=${req.headers["content-encoding"] ?? "(none)"}`);
          if (!res.destroyed) sendJson(res, 400, { error: { message: "Invalid request body", type: "invalid_request_error" } });
          return;
        }
        const controller = new AbortController();
        res.once("close", () => {
          if (!res.writableFinished) controller.abort();
        });
        try {
          const nativeResponse = await forwardNativeCodexHttp({
            body,
            inboundHeaders: req.headers,
            path: mixedPath.suffix,
            nativeBaseUrl: mixedNative.nativeBaseUrl,
            signal: controller.signal,
            fetchImpl: mixedNative.nativeFetchImpl
          });
          const headers = {};
          for (const name of ["content-type", "x-codex-imagegen-request-id", "retry-after"]) {
            const value = nativeResponse.headers.get(name);
            if (value !== null) headers[name] = value;
          }
          const responseBody = Buffer.from(await nativeResponse.arrayBuffer());
          res.writeHead(nativeResponse.status, headers);
          res.end(responseBody);
        } catch (err) {
          if (debug) log15(`Error: native Codex image request failed on POST ${effectivePath}: ${formatUpstreamError(err)}`);
          if (!res.destroyed) sendJson(res, 502, { error: { message: "Native Codex image request failed", type: "upstream_error" } });
        }
        return;
      }
      if (req.method === "POST" && effectivePath === "/v1/responses") {
        if (requireAuth && !mixedPath) {
          const inboundKey = extractApiKey(req);
          if (!inboundKey || inboundKey !== PROXY_PLACEHOLDER_KEY) {
            sendJson(res, 401, { error: { message: "Unauthorized", type: "invalid_api_key" } });
            return;
          }
        }
        let rawBody;
        try {
          rawBody = await readBody(req);
        } catch (err) {
          if (debug) {
            log15(`Error: failed to read/decode request body on POST ${url}: ${formatUpstreamError(err)} content-encoding=${req.headers["content-encoding"] ?? "(none)"}`);
          }
          sendJson(res, 400, { error: { message: "Invalid request body", type: "invalid_request_error" } });
          return;
        }
        let body;
        try {
          body = JSON.parse(rawBody);
        } catch (err) {
          if (debug) {
            const headers = JSON.stringify(req.headers);
            log15(`Error: Invalid JSON body on POST ${url}: ${formatUpstreamError(err)} headers=${headers} rawBody=${JSON.stringify(rawBody.slice(0, 2e3))}`);
          }
          sendJson(res, 400, { error: { message: "Invalid JSON body", type: "invalid_request_error" } });
          return;
        }
        if (debug) {
          const prevId = body.previous_response_id ?? null;
          const inputItems = Array.isArray(body.input) ? body.input.length : typeof body.input === "string" ? 1 : 0;
          const tools = Array.isArray(body.tools) ? body.tools : [];
          const toolNames = tools.map((t) => t && typeof t === "object" && "name" in t ? t.name : "?").join(",");
          log15(`request: model=${String(body.model ?? "")} previous_response_id=${prevId ?? "(none)"} input_items=${inputItems} body_bytes=${rawBody.length} max_output_tokens=${String(body.max_output_tokens ?? "(none)")} tools=[${toolNames || "none"}]`);
          appendCodexBodyDump({
            ts: localIsoTimestamp(),
            transport: "http",
            direction: "request",
            model: String(body.model ?? ""),
            previous_response_id: prevId,
            max_output_tokens: body.max_output_tokens,
            tools: body.tools,
            input: body.input
          });
          const mcpTools = tools.filter((t) => t && typeof t === "object" && "name" in t && String(t.name).startsWith("mcp__"));
          for (const t of mcpTools) {
            const mt = t;
            const subTools = mt.type === "namespace" && Array.isArray(mt.tools) ? ` subTools=[${mt.tools.length}]` : "";
            log15(`  mcp-tool: name=${mt.name} type=${mt.type} desc=${JSON.stringify(String(mt.description ?? "")).slice(0, 120)}${subTools}`);
          }
        }
        const modelId = String(body.model ?? "");
        if (modelId === FREE_POOL_MODEL_ID) {
          if (!opts.pool) {
            sendJson(res, 400, { error: { message: "Free pool is not configured for this proxy", type: "invalid_request_error" } });
            return;
          }
          const abort = new AbortController();
          res.once("close", () => {
            if (!res.writableFinished) abort.abort();
          });
          const keepalive = body.stream === true ? startPoolSseKeepalive(res, { frame: GENERIC_SSE_KEEPALIVE }) : void 0;
          try {
            const response = await opts.pool.respond(req.headers, body, abort.signal, (chunk) => {
              keepalive?.stop();
              if (res.destroyed) throw new Error("Client disconnected");
              if (!res.headersSent) res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
              res.write(chunk);
            });
            keepalive?.stop();
            if (body.stream) res.end();
            else sendJson(res, 200, response);
          } catch (poolError) {
            keepalive?.stop();
            if (debug) log15(`pool request failed: ${poolErrorDetail(poolError) ?? (poolError instanceof Error ? poolError.message : "unknown")}`);
            if (!res.headersSent) sendJson(res, 503, { error: { message: "Free pool could not complete this request safely", type: "api_error" } });
            else if (!res.writableEnded) {
              writeResponsesErrorStream(modelId, "Free pool request failed", (chunk) => res.write(chunk), 503);
              res.end();
            }
          } finally {
            keepalive?.stop();
          }
          return;
        }
        const markedSubagent = Boolean(mixedNative && isCodexSubagentRequest(body, req.headers));
        const subagentRoute = mixedNative && markedSubagent ? resolveCodexSubagentRoute(routes, mixedNative.subagentRouteModelId, body, req.headers) : void 0;
        if (debug && markedSubagent) {
          log15(`subagent dispatch: requested=${modelId} route=${subagentRoute?.modelId ?? "(none)"}`);
        }
        if (mixedNative) {
          const dispatch = classifyCodexMixedDispatch({
            modelId,
            markedSubagent,
            subagentRoute,
            relayRoutes: routes,
            nativeModelIds: mixedNative.nativeModelIds
          });
          if (dispatch.kind === "unknown") {
            audit({ transport: "http", requestedModel: modelId, dispatch: "unknown", phase: "complete", outcome: "error", status: 404 });
            sendJson(res, 404, { error: { message: `Unknown model: ${modelId}`, type: "invalid_request_error" } });
            return;
          }
          if (dispatch.kind === "native") {
            noteNativeTurn(req.headers, body, modelId);
            audit({
              transport: "http",
              requestedModel: modelId,
              dispatch: "native",
              phase: "dispatch",
              provider: "openai-native",
              routeModel: modelId,
              upstreamModel: modelId
            });
            const controller = new AbortController();
            req.once("aborted", () => controller.abort());
            try {
              const nativeResponse = await forwardNativeCodexHttp({
                body: rawBody,
                inboundHeaders: req.headers,
                nativeBaseUrl: mixedNative.nativeBaseUrl,
                signal: controller.signal,
                fetchImpl: mixedNative.nativeFetchImpl
              });
              const contentType = nativeResponse.headers.get("content-type");
              res.writeHead(nativeResponse.status, contentType ? { "content-type": contentType } : void 0);
              res.end(Buffer.from(await nativeResponse.arrayBuffer()));
              audit({
                transport: "http",
                requestedModel: modelId,
                dispatch: "native",
                phase: "complete",
                provider: "openai-native",
                routeModel: modelId,
                upstreamModel: modelId,
                outcome: nativeResponse.ok ? "ok" : "error",
                status: nativeResponse.status
              });
            } catch (err) {
              audit({
                transport: "http",
                requestedModel: modelId,
                dispatch: "native",
                phase: "complete",
                provider: "openai-native",
                routeModel: modelId,
                upstreamModel: modelId,
                outcome: "error",
                status: "forward-failed"
              });
              if (!res.writableEnded) sendJson(res, 502, { error: { message: "Native Codex request failed", type: "upstream_error" } });
            }
            return;
          }
        }
        const sessionId = extractConversationId(req.headers, body);
        if (debug) log15(`HTTP session identity: model=${modelId} session=${sessionId ? "yes" : "none"}`);
        const resolveRoute = (requested) => resolveModel(
          routes,
          models,
          requested,
          { ...sessionId ? { sessionId } : {}, create: createModel }
        );
        let resolved = await resolveRoute(subagentRoute ? subagentRoute.modelId : modelId);
        if (!resolved) {
          const fallbackRoute = routes[0];
          const fallback = fallbackRoute ? await resolveRoute(fallbackRoute.modelId) : void 0;
          if (fallback) {
            if (debug) {
              log15(`resolveModel fallback: requested="${modelId}" \u2192 ${fallbackRoute.modelId}`);
            }
            resolved = fallback;
          } else {
            if (debug) {
              log15(`resolveModel failed: requested="${modelId}" known=[${routes.map((r) => r.modelId).join(", ")}]`);
            }
            sendJson(res, 404, { error: { message: `Unknown model: ${modelId}`, type: "invalid_request_error" } });
            return;
          }
        }
        const { route, languageModel } = resolved;
        const relayDispatch = markedSubagent ? "relay-subagent" : "relay";
        audit({
          transport: "http",
          requestedModel: modelId,
          dispatch: relayDispatch,
          phase: "dispatch",
          provider: route.providerId ?? "relay",
          routeModel: route.modelId,
          upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId
        });
        try {
          const routedBody = await prepareExternalCodexBody(body, {
            relay: nativePayloadRelay,
            mixedNative,
            headers: req.headers
          });
          const conversationId = extractConversationId(req.headers, routedBody);
          const requestHeaders = openCodeGoHeaders(
            route.providerId,
            route.baseURL,
            conversationId,
            route.headers
          );
          const budgetKey = conversationKey(conversationId, httpBudgetFallbackKey(routedBody));
          const label = routeLogLabel(modelId, route, relayDispatch);
          const abort = new AbortController();
          res.once("close", () => {
            if (!res.writableEnded) abort.abort(new Error("client disconnected"));
          });
          const v2Compaction = isCodexV2CompactionRequest(body);
          const buildParams = (prepared) => {
            let params = applyClaudeCodeOAuthIdentity(route, applyExternalCodexRuntimeIdentity(translateResponsesRequest(
              prepared,
              route.npm,
              {
                providerId: route.providerId,
                apiBaseUrl: route.baseURL,
                supportedParameters: route.supportedParameters,
                reasoning: route.reasoning,
                interleavedReasoningField: route.interleavedReasoningField,
                reasoningEffortLevels: route.reasoningEffortLevels,
                reasoningEffortConflict: route.reasoningEffortConflict,
                upstreamModelId: route.upstreamModelId
              },
              {
                maxTools: maxToolsForNpm(route.npm),
                ...requestHeaders ? { requestHeaders } : {}
              }
            ), route));
            params = { ...params, providerOptions: withAnthropicThinkingDisplay(params.providerOptions, route) };
            if (route.contextWindow && route.contextWindow > 0) {
              const before = params.messages.length;
              const estimatedChars = estimateCodexRequestChars(params);
              const compaction = isLikelyCodexCompactionRequest(body);
              if (debug) log15(`context check: model=${route.modelId} window=${route.contextWindow} chars=${estimatedChars} compaction=${compaction ? "yes" : "no"} messages=${before}`);
              params = protectCodexCompactionParams(body, params, route.contextWindow, charsPerToken(budgetKey));
              if (debug && params.messages.length < before) {
                log15(`context trim: model=${route.modelId} window=${route.contextWindow} kept=${params.messages.length}/${before} messages`);
              }
            }
            if (v2Compaction) {
              params = appendCompactionInstruction(params);
              if (debug) log15(`compaction v2: synthesizing single compaction item for model=${route.modelId}`);
            }
            if (debug) {
              const effort = body.reasoning?.effort;
              log15(`model=${route.modelId} effort=${effort ?? "(none)"} maxOutputTokens=${String(params.maxOutputTokens ?? "(omitted)")} providerOptions=${JSON.stringify(params.providerOptions)}`);
            }
            return params;
          };
          let retryKind;
          const prepare = (attempt) => prepareRelayBody(routedBody, {
            route,
            languageModel,
            key: budgetKey,
            label,
            log: log15,
            signal: abort.signal,
            force: attempt > 0 && retryKind === "context",
            forceImages: attempt > 0 && retryKind === "image",
            stripImages: attempt > 0 && retryKind === "no-image"
          });
          if (body.stream) {
            res.writeHead(200, {
              "Content-Type": "text/event-stream",
              "Cache-Control": "no-cache",
              Connection: "keep-alive"
            });
            const rawWrite = (chunk) => {
              res.write(chunk);
              if (debug) {
                const completed = captureCompletedResponse(chunk);
                if (completed) {
                  appendCodexBodyDump({
                    ts: localIsoTimestamp(),
                    transport: "http",
                    direction: "response",
                    model: route.modelId,
                    response: completed
                  });
                }
              }
            };
            const responseId = newResponseId();
            if (!v2Compaction) writeResponsesCreated(modelId, responseId, rawWrite);
            try {
              for (let attempt = 0; attempt < 2; attempt++) {
                const prepared = await prepare(attempt);
                if (abort.signal.aborted) {
                  audit({
                    transport: "http",
                    requestedModel: modelId,
                    dispatch: relayDispatch,
                    phase: "complete",
                    provider: route.providerId ?? "relay",
                    routeModel: route.modelId,
                    upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                    outcome: "error",
                    status: "client-aborted"
                  });
                  break;
                }
                const params = buildParams(prepared.body);
                const gate = createOverflowGate(rawWrite, attempt === 0 && !v2Compaction);
                const write = gate.write;
                let streamFailure;
                let usage;
                let thrown;
                try {
                  if (v2Compaction) {
                    await streamCompactionResponse(languageModel, params, modelId, write);
                  } else
                    await streamResponsesResponse(languageModel, params, modelId, write, (summary) => {
                      if (summary.errorMessage || summary.aborted || summary.incompleteReason) streamFailure = summary;
                      usage = summary.usage;
                      if (debug) {
                        const failure = `${summary.aborted ? " aborted=yes" : ""}${summary.incompleteReason ? ` incomplete=${summary.incompleteReason}` : ""}${summary.finishReason ? ` finish=${summary.finishReason}` : ""}${summary.errorMessage ? ` error=${JSON.stringify(summary.errorMessage)}` : ""}`;
                        log15(`response done: model=${route.modelId} reasoningChars=${summary.reasoningChars} textChars=${summary.textChars} toolCalls=${summary.toolCallCount} toolNames=[${summary.toolNames.join(",")}] loopDetected=${summary.loopDetected ?? "no"} dsmlRecovered=${summary.dsmlToolCallsRecovered ?? 0}${failure} reasoningPreview=${JSON.stringify(summary.reasoningPreview)}${formatRelayUsage(summary.usage)}`);
                      }
                    }, (progress) => {
                      if (debug) {
                        log15(`response progress: model=${route.modelId} elapsedMs=${progress.elapsedMs} reasoningChars=${progress.reasoningChars} textChars=${progress.textChars} toolCalls=${progress.toolCallCount} reasoningTail=${JSON.stringify(progress.reasoningTail)} parts=[${progress.recentPartTypes ?? ""}]`);
                      }
                    }, { logLabel: label, responseId, skipCreated: true });
                } catch (err) {
                  const msg = formatUpstreamError(err);
                  const status = upstreamHttpStatus(err, msg);
                  thrown = { status };
                  if (debug) log15(`sdk error: ${route.modelId}: ${msg}`);
                  writeResponsesErrorStream(modelId, msg, write, typeof status === "number" ? status : 500);
                }
                const held = gate.held();
                if (held) {
                  retryKind = held.kind;
                  if (held.kind === "context") noteProviderOverflow(budgetKey, prepared.sentChars, held.message);
                  if (debug) log15(`${retryLogText(held.kind)} from provider; retrying once: model=${route.modelId}`);
                  continue;
                }
                if (usage) recordUsageCalibration(budgetKey, prepared.sentChars, usage.inputTokens);
                audit({
                  transport: "http",
                  requestedModel: modelId,
                  dispatch: relayDispatch,
                  phase: "complete",
                  provider: route.providerId ?? "relay",
                  routeModel: route.modelId,
                  upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                  ...thrown ? { outcome: "error", status: thrown.status } : streamOutcome(streamFailure, 200)
                });
                break;
              }
            } catch (err) {
              const msg = formatUpstreamError(err);
              log15(`handler error (stream): ${msg}`);
              audit({
                transport: "http",
                requestedModel: modelId,
                dispatch: relayDispatch,
                phase: "complete",
                provider: route.providerId ?? "relay",
                routeModel: route.modelId,
                upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                outcome: "error",
                status: 500
              });
              if (!res.writableEnded) writeResponsesErrorStream(modelId, msg, rawWrite, 500);
            }
            res.end();
          } else {
            for (let attempt = 0; attempt < 2; attempt++) {
              const prepared = await prepare(attempt);
              if (abort.signal.aborted) break;
              const params = buildParams(prepared.body);
              try {
                const response = v2Compaction ? await generateCompactionResponse(languageModel, params, modelId) : await generateResponsesResponse(languageModel, params, modelId, (usage) => {
                  recordUsageCalibration(budgetKey, prepared.sentChars, usage.inputTokens);
                  if (debug) log15(`response done (non-stream): model=${route.modelId}${formatRelayUsage(usage)}`);
                });
                if (debug) {
                  appendCodexBodyDump({
                    ts: localIsoTimestamp(),
                    transport: "http",
                    direction: "response",
                    model: route.modelId,
                    response
                  });
                }
                sendJson(res, 200, response);
                audit({
                  transport: "http",
                  requestedModel: modelId,
                  dispatch: relayDispatch,
                  phase: "complete",
                  provider: route.providerId ?? "relay",
                  routeModel: route.modelId,
                  upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                  outcome: response.status === "incomplete" ? "error" : "ok",
                  status: response.status === "incomplete" ? "response.incomplete" : 200
                });
                break;
              } catch (err) {
                const msg = formatUpstreamError(err);
                const kind = attempt === 0 && !v2Compaction ? relayRetryKind(msg) : void 0;
                if (kind) {
                  retryKind = kind;
                  if (retryKind === "context") noteProviderOverflow(budgetKey, prepared.sentChars, msg);
                  if (debug) log15(`${retryLogText(retryKind)} from provider; retrying once: model=${route.modelId}`);
                  continue;
                }
                const status = upstreamHttpStatus(err, msg);
                audit({
                  transport: "http",
                  requestedModel: modelId,
                  dispatch: relayDispatch,
                  phase: "complete",
                  provider: route.providerId ?? "relay",
                  routeModel: route.modelId,
                  upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                  outcome: "error",
                  status
                });
                if (debug) log15(`sdk error: ${route.modelId}: ${msg}`);
                sendJson(res, status, {
                  error: overflowError(msg) ?? {
                    message: msg,
                    type: status === 429 ? "rate_limit_error" : "api_error",
                    code: String(status)
                  }
                });
                break;
              }
            }
          }
        } catch (err) {
          const msg = formatUpstreamError(err);
          log15(`handler error: ${msg}`);
          sendJson(res, 500, { error: { message: msg, type: "api_error" } });
        }
        return;
      }
      if (req.method === "GET" && url === "/v1/responses") {
        sendJson(res, 200, { object: "list", data: [] });
        return;
      }
      sendJson(res, 404, { error: { message: "Not found", type: "invalid_request_error" } });
    });
    function wsAcceptKey(clientKey) {
      return createHash4("sha1").update(clientKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
    }
    function wsDecodeFrame(buf) {
      if (buf.length < 2) return null;
      const b0 = buf[0];
      const b1 = buf[1];
      const fin = (b0 & 128) !== 0;
      const masked = (b1 & 128) !== 0;
      let payloadLen = b1 & 127;
      let offset = 2;
      if (payloadLen === 126) {
        if (buf.length < 4) return null;
        payloadLen = buf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (buf.length < 10) return null;
        const declaredLength = buf.readBigUInt64BE(2);
        if (declaredLength > BigInt(MAX_CODEX_REQUEST_BYTES)) return { payload: Buffer.alloc(0), complete: true, opcode: -1, fin, consumed: buf.length };
        payloadLen = Number(declaredLength);
        offset = 10;
      }
      if (payloadLen > MAX_CODEX_REQUEST_BYTES) return { payload: Buffer.alloc(0), complete: true, opcode: -1, fin, consumed: buf.length };
      const maskLen = masked ? 4 : 0;
      if (buf.length < offset + maskLen + payloadLen) return null;
      const mask = masked ? buf.slice(offset, offset + 4) : null;
      offset += maskLen;
      const payload = Buffer.allocUnsafe(payloadLen);
      for (let i = 0; i < payloadLen; i++) {
        payload[i] = buf[offset + i] ^ (mask ? mask[i % 4] : 0);
      }
      const opcode = b0 & 15;
      if (![0, 1, 8, 9, 10].includes(opcode)) return { payload: Buffer.alloc(0), complete: true, opcode: -1, fin, consumed: offset + payloadLen };
      return { payload, complete: true, opcode, fin, consumed: offset + payloadLen };
    }
    function wsEncodeTextFrame(text7) {
      const payload = Buffer.from(text7, "utf8");
      const len = payload.length;
      let header;
      if (len < 126) {
        header = Buffer.from([129, len]);
      } else if (len < 65536) {
        header = Buffer.allocUnsafe(4);
        header[0] = 129;
        header[1] = 126;
        header.writeUInt16BE(len, 2);
      } else {
        header = Buffer.allocUnsafe(10);
        header[0] = 129;
        header[1] = 127;
        header.writeBigUInt64BE(BigInt(len), 2);
      }
      return Buffer.concat([header, payload]);
    }
    function wsCloseFrame(code = 1e3) {
      const payload = Buffer.alloc(2);
      payload.writeUInt16BE(code, 0);
      return Buffer.concat([Buffer.from([136, 2]), payload]);
    }
    function wsPingFrame() {
      return Buffer.from([137, 0]);
    }
    function wsPongFrame(payload = "") {
      const bytes = Buffer.from(payload, "utf8");
      if (bytes.length > 125) return Buffer.from([138, 0]);
      return Buffer.concat([Buffer.from([138, bytes.length]), bytes]);
    }
    server.on("upgrade", (req, socket, head) => {
      if (mixedNative) {
        const pathname = new URL(req.url ?? "/", "http://127.0.0.1").pathname;
        const mixedPath = parseMixedProxyPath(pathname, mixedNative.capability);
        if (!mixedPath || mixedPath.suffix !== "/v1/responses") {
          socket.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
          socket.destroy();
          return;
        }
      } else if (req.url !== "/v1/responses") {
        socket.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      if (requireAuth) {
        const inboundKey = extractApiKey(req);
        if (!inboundKey || inboundKey !== PROXY_PLACEHOLDER_KEY) {
          socket.write("HTTP/1.1 401 Unauthorized\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
          socket.destroy();
          return;
        }
      }
      const clientKey = req.headers["sec-websocket-key"];
      if (!clientKey) {
        socket.write("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      socket.write(
        `HTTP/1.1 101 Switching Protocols\r
Upgrade: websocket\r
Connection: Upgrade\r
Sec-WebSocket-Accept: ${wsAcceptKey(clientKey)}\r
\r
`
      );
      let frameBuf = Buffer.alloc(0);
      let fragmentedText;
      let fragmentedBytes = 0;
      let externalActive = false;
      let poolActive = false;
      let nativeActive = false;
      let nativeUpstream;
      let nativeSendTurn;
      let socketClosing = false;
      const externalResponseStates = /* @__PURE__ */ new Map();
      const socketAbort = new AbortController();
      let currentExternalCompletedResponse;
      let currentExternalStateInput;
      let currentExternalConsumedResponseId;
      let currentRequestModel = "";
      const rememberExternalResponse = (response, input) => {
        const responseId = typeof response.id === "string" ? response.id : void 0;
        const output = Array.isArray(response.output) ? response.output : void 0;
        if (!responseId || !output || response.error) return;
        externalResponseStates.delete(responseId);
        externalResponseStates.set(responseId, { input: [...input], output: [...output] });
        while (externalResponseStates.size > MAX_EXTERNAL_RESPONSE_STATES) {
          const oldest = externalResponseStates.keys().next().value;
          if (!oldest) break;
          externalResponseStates.delete(oldest);
        }
      };
      const resolveExternalContinuation = (body) => {
        const previousResponseId = typeof body.previous_response_id === "string" ? body.previous_response_id : void 0;
        if (!previousResponseId) return { body };
        const input = responsesInputItems(body.input);
        if (input.length === 0 || input.some(isExternalHistoryItem)) return { body };
        const previous = externalResponseStates.get(previousResponseId);
        if (!previous) return { body, orphanedResponseId: previousResponseId };
        return {
          body: {
            ...body,
            input: [...previous.input, ...previous.output, ...input]
          },
          consumedResponseId: previousResponseId
        };
      };
      const closeSocket = (code = 1e3) => {
        if (socketClosing || socket.destroyed) return;
        socketClosing = true;
        socket.write(wsCloseFrame(code));
        socket.end();
      };
      const sendWsEvent = (sseChunk) => {
        if (socketClosing || socket.destroyed) return;
        const completed = captureCompletedResponse(sseChunk);
        if (completed) {
          currentExternalCompletedResponse = completed;
          if (debug) {
            appendCodexBodyDump({
              ts: localIsoTimestamp(),
              transport: "ws",
              direction: "response",
              model: currentRequestModel,
              response: completed
            });
          }
        }
        for (const line of sseChunk.split("\n")) {
          if (line.startsWith("data: ")) {
            socket.write(wsEncodeTextFrame(line.slice(6)));
          }
        }
      };
      const onData = (chunk) => {
        frameBuf = Buffer.concat([frameBuf, chunk]);
        while (!socketClosing) {
          const frame = wsDecodeFrame(frameBuf);
          if (!frame) return;
          frameBuf = frameBuf.slice(frame.consumed);
          if (frame.opcode === 9) {
            if (!frame.fin || frame.payload.length > 125) {
              socket.write(wsCloseFrame(1002));
              socket.end();
              return;
            }
            socket.write(wsPongFrame(frame.payload.toString("utf8")));
            continue;
          }
          if (frame.opcode === 10) continue;
          if (frame.opcode === 8) {
            closeSocket();
            return;
          }
          if (frame.opcode === -1) {
            socket.write(wsCloseFrame(1009));
            socket.end();
            return;
          }
          if (frame.opcode === 1) {
            if (fragmentedText) {
              socket.write(wsCloseFrame(1002));
              socket.end();
              return;
            }
            if (!frame.fin) {
              fragmentedText = [frame.payload];
              fragmentedBytes = frame.payload.length;
              continue;
            }
          } else if (frame.opcode === 0) {
            if (!fragmentedText) {
              socket.write(wsCloseFrame(1002));
              socket.end();
              return;
            }
            fragmentedBytes += frame.payload.length;
            if (fragmentedBytes > MAX_CODEX_REQUEST_BYTES) {
              fragmentedText = void 0;
              socket.write(wsCloseFrame(1009));
              socket.end();
              return;
            }
            fragmentedText.push(frame.payload);
            if (!frame.fin) continue;
          } else {
            socket.write(wsCloseFrame(1003));
            socket.end();
            return;
          }
          const frameText = frame.opcode === 0 ? Buffer.concat(fragmentedText ?? []).toString("utf8") : frame.payload.toString("utf8");
          fragmentedText = void 0;
          fragmentedBytes = 0;
          if (externalActive || poolActive) {
            closeSocket(1008);
            return;
          }
          void (async () => {
            let body;
            try {
              body = JSON.parse(frameText);
            } catch {
              if (debug) log15(`WS Error: Invalid JSON body: rawBody=${JSON.stringify(frameText.slice(0, 2e3))}`);
              sendWsEvent(`event: error
data: ${JSON.stringify({ error: { message: "Invalid JSON", type: "invalid_request_error" } })}

`);
              closeSocket();
              return;
            }
            if (debug) {
              const prevId = body.previous_response_id ?? null;
              const inputItems = Array.isArray(body.input) ? body.input.length : typeof body.input === "string" ? 1 : 0;
              const tools = Array.isArray(body.tools) ? body.tools : [];
              const toolNames = tools.map((t) => t && typeof t === "object" && "name" in t ? t.name : "?").join(",");
              log15(`WS request: model=${String(body.model ?? "")} previous_response_id=${prevId ?? "(none)"} input_items=${inputItems} body_bytes=${frameText.length} max_output_tokens=${String(body.max_output_tokens ?? "(none)")} tools=[${toolNames || "none"}]`);
              const reasoning = body.reasoning && typeof body.reasoning === "object" ? Object.keys(body.reasoning).join(",") : typeof body.reasoning;
              const clientMetadata = body.client_metadata && typeof body.client_metadata === "object" ? Object.keys(body.client_metadata).join(",") : typeof body.client_metadata;
              log15(`WS request shape: stream=${String(body.stream)} store=${String(body.store)} generate=${String(body.generate)} parallel_tool_calls=${String(body.parallel_tool_calls)} reasoning_keys=[${reasoning || "none"}] include=${Array.isArray(body.include) ? body.include.join(",") : String(body.include)} client_metadata_keys=[${clientMetadata || "none"}]`);
              appendCodexBodyDump({
                ts: localIsoTimestamp(),
                transport: "ws",
                direction: "request",
                model: String(body.model ?? ""),
                previous_response_id: prevId,
                max_output_tokens: body.max_output_tokens,
                tools: body.tools,
                input: body.input
              });
            }
            const modelId = String(body.model ?? "");
            if (modelId === FREE_POOL_MODEL_ID) {
              if (!opts.pool) {
                writeResponsesErrorStream(modelId, "Free pool is not configured for this proxy", sendWsEvent, 400);
                return;
              }
              poolActive = true;
              currentRequestModel = modelId;
              const poolAbort = new AbortController();
              const abortPool = () => poolAbort.abort();
              socket.once("close", abortPool);
              const wsKeepalive = startPoolWsKeepalive(() => {
                if (socketClosing || socket.destroyed) return false;
                socket.write(wsPingFrame());
                return true;
              });
              try {
                const response = await opts.pool.respond(req.headers, body, poolAbort.signal, (chunk2) => {
                  wsKeepalive.stop();
                  sendWsEvent(chunk2);
                });
                wsKeepalive.stop();
                if (body.stream !== true && !socketClosing && !socket.destroyed) {
                  sendWsEvent("event: response.completed\ndata: " + JSON.stringify({ type: "response.completed", response }) + "\n\n");
                }
              } catch (err) {
                wsKeepalive.stop();
                if (debug) log15("WS pool error: " + (err instanceof Error ? err.message : String(err)));
                if (!socketClosing && !socket.destroyed) {
                  writeResponsesErrorStream(modelId, "Free pool request failed", sendWsEvent, 503);
                }
              } finally {
                wsKeepalive.stop();
                poolActive = false;
                socket.off("close", abortPool);
              }
              return;
            }
            currentRequestModel = modelId;
            const markedSubagent = Boolean(mixedNative && isCodexSubagentRequest(body, req.headers));
            const subagentRoute = mixedNative && markedSubagent ? resolveCodexSubagentRoute(routes, mixedNative.subagentRouteModelId, body, req.headers) : void 0;
            if (debug && markedSubagent) {
              log15(`WS subagent dispatch: requested=${modelId} route=${subagentRoute?.modelId ?? "(none)"}`);
            }
            if (mixedNative) {
              const dispatch = classifyCodexMixedDispatch({
                modelId,
                markedSubagent,
                subagentRoute,
                relayRoutes: routes,
                nativeModelIds: mixedNative.nativeModelIds
              });
              if (dispatch.kind === "unknown") {
                audit({ transport: "ws", requestedModel: modelId, dispatch: "unknown", phase: "complete", outcome: "error", status: 404 });
                sendWsEvent(`event: error
data: ${JSON.stringify({ error: { message: `Unknown model: ${modelId}`, type: "invalid_request_error" } })}

`);
                closeSocket();
                return;
              }
              if (dispatch.kind === "native") {
                noteNativeTurn(req.headers, body, modelId);
                audit({
                  transport: "ws",
                  requestedModel: modelId,
                  dispatch: "native",
                  phase: "dispatch",
                  provider: "openai-native",
                  routeModel: modelId,
                  upstreamModel: modelId
                });
                const nativeBody = prepareNativeCodexBody(body);
                if (debug && nativeBody !== body) {
                  log15(`WS native history normalized: model=${modelId} converted Relay compaction for native verification`);
                }
                if (nativeActive && nativeUpstream) {
                  if (nativeUpstream.readyState === WebSocket.OPEN) {
                    if (debug) log15(`WS native forwarding next turn: model=${modelId}`);
                    nativeSendTurn?.(nativeBody, modelId);
                  } else if (debug) {
                    log15(`WS native cannot forward next turn: upstream_state=${nativeUpstream.readyState}`);
                  }
                  return;
                }
                const wsTarget = mixedNative.nativeBaseUrl ? `${mixedNative.nativeBaseUrl.replace(/^http:/, "ws:").replace(/^https:/, "wss:").replace(/\/$/, "")}/responses` : void 0;
                const target = nativeResponsesWebSocketOptions({ headers: req.headers, wsUrl: wsTarget });
                let upstream;
                let nativeOpened = false;
                let nativeCompleted = false;
                let nativeTurnModelId = modelId;
                let nativeFrameCount = 0;
                let finished = false;
                let connectTimer;
                let firstFrameTimer;
                const clearTimers = () => {
                  if (connectTimer) clearTimeout(connectTimer);
                  if (firstFrameTimer) clearTimeout(firstFrameTimer);
                };
                const sendNativeError = (message) => {
                  if (socket.destroyed) return;
                  socket.write(wsEncodeTextFrame(JSON.stringify({
                    type: "error",
                    error: { type: "upstream_error", message }
                  })));
                };
                const closeBoth = (message, closeCode = 1011) => {
                  if (finished) return;
                  finished = true;
                  nativeActive = false;
                  nativeSendTurn = void 0;
                  if (nativeUpstream === upstream) nativeUpstream = void 0;
                  clearTimers();
                  if (debug && message) {
                    log15(`WS native upstream failed: model=${nativeTurnModelId} opened=${nativeOpened} frames=${nativeFrameCount} message=${message}`);
                  }
                  if (message && !nativeCompleted) {
                    audit({
                      transport: "ws",
                      requestedModel: nativeTurnModelId,
                      dispatch: "native",
                      phase: "complete",
                      provider: "openai-native",
                      routeModel: nativeTurnModelId,
                      upstreamModel: nativeTurnModelId,
                      outcome: "error",
                      status: "upstream-failed"
                    });
                  }
                  if (message && !nativeCompleted) sendNativeError(message);
                  try {
                    upstream?.close();
                  } catch {
                  }
                  closeSocket(closeCode);
                };
                const sendNativeTurn = (turnBody, turnModelId) => {
                  if (!upstream || upstream.readyState !== WebSocket.OPEN) {
                    if (debug) log15(`WS native cannot send turn: model=${turnModelId} upstream_state=${upstream?.readyState ?? "missing"}`);
                    return;
                  }
                  nativeTurnModelId = turnModelId;
                  nativeCompleted = false;
                  if (firstFrameTimer) clearTimeout(firstFrameTimer);
                  upstream.send(JSON.stringify({ type: "response.create", ...turnBody }));
                  firstFrameTimer = setTimeout(() => closeBoth("Native Codex WebSocket response timed out"), 6e4);
                };
                try {
                  if (debug) {
                    log15(`WS native connecting: model=${modelId} url=${target.url} headers=[${Object.keys(target.headers).join(",")}]`);
                  }
                  upstream = new WebSocket(target.url, { headers: target.headers });
                  nativeUpstream = upstream;
                  nativeSendTurn = sendNativeTurn;
                  nativeActive = true;
                  connectTimer = setTimeout(() => closeBoth("Native Codex WebSocket connection timed out"), 15e3);
                  upstream.once("open", () => {
                    nativeOpened = true;
                    if (connectTimer) clearTimeout(connectTimer);
                    if (debug) log15(`WS native upstream open: model=${modelId}`);
                    sendNativeTurn(nativeBody, modelId);
                  });
                  upstream.once("unexpected-response", (_request, response) => {
                    if (debug) log15(`WS native upstream HTTP rejection: model=${modelId} status=${response.statusCode}`);
                    response.resume();
                    closeBoth(`Native Codex WebSocket rejected (${response.statusCode})`);
                  });
                  upstream.on("message", (data) => {
                    if (socket.destroyed) return;
                    nativeFrameCount += 1;
                    if (firstFrameTimer) clearTimeout(firstFrameTimer);
                    const text7 = Array.isArray(data) ? Buffer.concat(data).toString("utf8") : data.toString("utf8");
                    let eventType = "non-json";
                    try {
                      const parsed = JSON.parse(text7);
                      if (typeof parsed.type === "string") eventType = parsed.type;
                      if (eventType === "response.completed" || eventType === "response.failed" || eventType === "response.incomplete") {
                        nativeCompleted = true;
                        audit({
                          transport: "ws",
                          requestedModel: modelId,
                          dispatch: "native",
                          phase: "complete",
                          provider: "openai-native",
                          routeModel: modelId,
                          upstreamModel: modelId,
                          outcome: eventType === "response.completed" ? "ok" : "error",
                          status: eventType
                        });
                      }
                    } catch {
                    }
                    if (debug && (nativeFrameCount <= 3 || nativeCompleted || eventType === "error" || nativeFrameCount % 25 === 0)) {
                      log15(`WS native frame#${nativeFrameCount}: model=${modelId} type=${eventType} bytes=${text7.length}`);
                    }
                    socket.write(wsEncodeTextFrame(text7));
                  });
                  upstream.once("error", (err) => closeBoth(`Native Codex WebSocket error: ${err.message}`));
                  upstream.once("close", (code, reason) => {
                    const detail = reason?.length ? ` reason=${reason.toString("utf8").slice(0, 200)}` : "";
                    if (debug) log15(`WS native upstream close: model=${modelId} code=${code}${detail} frames=${nativeFrameCount}`);
                    if (nativeUpstream === upstream) nativeUpstream = void 0;
                    nativeActive = false;
                    if (!finished) closeBoth(nativeCompleted ? void 0 : `Native Codex WebSocket closed before completion (${code})`);
                  });
                  socket.once("close", () => {
                    if (debug) log15(`WS native downstream close: model=${modelId} frames=${nativeFrameCount} completed=${nativeCompleted}`);
                    finished = true;
                    nativeActive = false;
                    nativeSendTurn = void 0;
                    if (nativeUpstream === upstream) nativeUpstream = void 0;
                    clearTimers();
                    try {
                      upstream?.close();
                    } catch {
                    }
                  });
                } catch (err) {
                  closeBoth(`Native Codex WebSocket setup failed: ${err instanceof Error ? err.message : String(err)}`);
                }
                return;
              }
            }
            externalActive = true;
            const sessionId = extractConversationId(req.headers, body);
            if (debug) log15(`WS session identity: model=${modelId} session=${sessionId ? "yes" : "none"}`);
            const resolveRoute = (requested) => resolveModel(
              routes,
              models,
              requested,
              { ...sessionId ? { sessionId } : {}, create: createModel }
            );
            let resolved = await resolveRoute(subagentRoute ? subagentRoute.modelId : modelId);
            if (!resolved) {
              const fb = routes[0];
              const fallback = fb ? await resolveRoute(fb.modelId) : void 0;
              if (fb && fallback) {
                if (debug) log15(`WS resolveModel fallback: requested="${modelId}" \u2192 ${fb.modelId}`);
                resolved = fallback;
              } else {
                if (debug) log15(`WS resolveModel failed: requested="${modelId}" known=[${routes.map((r) => r.modelId).join(", ")}]`);
                sendWsEvent(`event: error
data: ${JSON.stringify({ error: { message: `Unknown model: ${modelId}` } })}

`);
                closeSocket();
                return;
              }
            }
            const { route, languageModel } = resolved;
            const relayDispatch = markedSubagent ? "relay-subagent" : "relay";
            audit({
              transport: "ws",
              requestedModel: modelId,
              dispatch: relayDispatch,
              phase: "dispatch",
              provider: route.providerId ?? "relay",
              routeModel: route.modelId,
              upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId
            });
            currentExternalCompletedResponse = void 0;
            currentExternalStateInput = void 0;
            currentExternalConsumedResponseId = void 0;
            let streamFailure;
            const continuation = resolveExternalContinuation(body);
            if (continuation.orphanedResponseId) {
              if (debug) log15(`WS continuation rejected: unknown previous_response_id=${continuation.orphanedResponseId}`);
              writeResponsesErrorStream(modelId, "Unknown or expired previous_response_id", sendWsEvent, 400);
              externalActive = false;
              return;
            }
            try {
              const routedBody = await prepareExternalCodexBody(continuation.body, {
                relay: nativePayloadRelay,
                mixedNative,
                headers: req.headers
              });
              const conversationId = extractConversationId(req.headers, routedBody);
              const requestHeaders = openCodeGoHeaders(
                route.providerId,
                route.baseURL,
                conversationId,
                route.headers
              );
              currentExternalStateInput = responsesInputItems(routedBody.input);
              currentExternalConsumedResponseId = continuation.consumedResponseId;
              const budgetKey = conversationKey(conversationId, httpBudgetFallbackKey(routedBody));
              const label = routeLogLabel(modelId, route, relayDispatch);
              const v2Compaction = isCodexV2CompactionRequest(body);
              const responseId = newResponseId();
              if (!v2Compaction) writeResponsesCreated(modelId, responseId, sendWsEvent);
              let retryKind;
              for (let attempt = 0; attempt < 2; attempt++) {
                const prepared = await prepareRelayBody(routedBody, {
                  route,
                  languageModel,
                  key: budgetKey,
                  label,
                  log: log15,
                  signal: socketAbort.signal,
                  force: attempt > 0 && retryKind === "context",
                  forceImages: attempt > 0 && retryKind === "image",
                  stripImages: attempt > 0 && retryKind === "no-image"
                });
                if (socketAbort.signal.aborted) break;
                let params = applyClaudeCodeOAuthIdentity(route, applyExternalCodexRuntimeIdentity(translateResponsesRequest(
                  prepared.body,
                  route.npm,
                  {
                    providerId: route.providerId,
                    apiBaseUrl: route.baseURL,
                    supportedParameters: route.supportedParameters,
                    reasoning: route.reasoning,
                    interleavedReasoningField: route.interleavedReasoningField,
                    reasoningEffortLevels: route.reasoningEffortLevels,
                    reasoningEffortConflict: route.reasoningEffortConflict,
                    upstreamModelId: route.upstreamModelId
                  },
                  {
                    maxTools: maxToolsForNpm(route.npm),
                    ...requestHeaders ? { requestHeaders } : {}
                  }
                ), route));
                params = { ...params, providerOptions: withAnthropicThinkingDisplay(params.providerOptions, route) };
                if (route.contextWindow && route.contextWindow > 0) {
                  const before = params.messages.length;
                  const estimatedChars = estimateCodexRequestChars(params);
                  const compaction = isLikelyCodexCompactionRequest(body);
                  if (debug) log15(`WS context check: model=${route.modelId} window=${route.contextWindow} chars=${estimatedChars} compaction=${compaction ? "yes" : "no"} messages=${before} tools=${params.tools ? Object.keys(params.tools).length : 0}`);
                  params = protectCodexCompactionParams(body, params, route.contextWindow, charsPerToken(budgetKey));
                  if (debug && params.messages.length < before) {
                    log15(`WS context trim: model=${route.modelId} window=${route.contextWindow} kept=${params.messages.length}/${before} messages tools=${params.tools ? Object.keys(params.tools).length : 0}`);
                  }
                }
                if (v2Compaction) {
                  params = appendCompactionInstruction(params);
                  if (debug) log15(`WS compaction v2: synthesizing single compaction item for model=${route.modelId}`);
                }
                if (debug) {
                  const effort = body.reasoning?.effort;
                  log15(`WS model=${route.modelId} effort=${effort ?? "(none)"} maxOutputTokens=${String(params.maxOutputTokens ?? "(omitted)")} providerOptions=${JSON.stringify(params.providerOptions)}`);
                }
                const gate = createOverflowGate(sendWsEvent, attempt === 0 && !v2Compaction);
                let usage;
                let thrown;
                streamFailure = void 0;
                try {
                  if (v2Compaction) {
                    await streamCompactionResponse(languageModel, params, modelId, gate.write);
                  } else
                    await streamResponsesResponse(languageModel, params, modelId, gate.write, (summary) => {
                      if (summary.errorMessage || summary.aborted || summary.incompleteReason) streamFailure = summary;
                      usage = summary.usage;
                      if (debug) {
                        const failure = `${summary.aborted ? " aborted=yes" : ""}${summary.incompleteReason ? ` incomplete=${summary.incompleteReason}` : ""}${summary.finishReason ? ` finish=${summary.finishReason}` : ""}${summary.errorMessage ? ` error=${JSON.stringify(summary.errorMessage)}` : ""}`;
                        log15(`WS response done: model=${route.modelId} reasoningChars=${summary.reasoningChars} textChars=${summary.textChars} toolCalls=${summary.toolCallCount} toolNames=[${summary.toolNames.join(",")}] loopDetected=${summary.loopDetected ?? "no"} dsmlRecovered=${summary.dsmlToolCallsRecovered ?? 0}${failure} reasoningPreview=${JSON.stringify(summary.reasoningPreview)}${formatRelayUsage(summary.usage)}`);
                      }
                    }, (progress) => {
                      if (debug) {
                        log15(`WS response progress: model=${route.modelId} elapsedMs=${progress.elapsedMs} reasoningChars=${progress.reasoningChars} textChars=${progress.textChars} toolCalls=${progress.toolCallCount} reasoningTail=${JSON.stringify(progress.reasoningTail)}`);
                      }
                    }, { logLabel: label, responseId, skipCreated: true });
                } catch (err) {
                  const msg = formatUpstreamError(err);
                  const status = upstreamHttpStatus(err, msg);
                  thrown = { status };
                  if (debug) log15(`WS sdk error: ${route.modelId}: ${msg}`);
                  writeResponsesErrorStream(modelId, msg, gate.write, typeof status === "number" ? status : 500);
                }
                const held = gate.held();
                if (held) {
                  retryKind = held.kind;
                  if (held.kind === "context") noteProviderOverflow(budgetKey, prepared.sentChars, held.message);
                  if (debug) log15(`WS ${retryLogText(held.kind)} from provider; retrying once: model=${route.modelId}`);
                  continue;
                }
                if (usage) recordUsageCalibration(budgetKey, prepared.sentChars, usage.inputTokens);
                if (currentExternalCompletedResponse && currentExternalStateInput) {
                  if (currentExternalConsumedResponseId) {
                    externalResponseStates.delete(currentExternalConsumedResponseId);
                  }
                  rememberExternalResponse(currentExternalCompletedResponse, v2Compaction ? [] : currentExternalStateInput);
                }
                audit({
                  transport: "ws",
                  requestedModel: modelId,
                  dispatch: relayDispatch,
                  phase: "complete",
                  provider: route.providerId ?? "relay",
                  routeModel: route.modelId,
                  upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                  ...thrown ? { outcome: "error", status: thrown.status } : streamOutcome(streamFailure, "response.completed")
                });
                break;
              }
            } catch (err) {
              const msg = formatUpstreamError(err);
              const status = upstreamHttpStatus(err, msg);
              audit({
                transport: "ws",
                requestedModel: modelId,
                dispatch: relayDispatch,
                phase: "complete",
                provider: route.providerId ?? "relay",
                routeModel: route.modelId,
                upstreamModel: route.auditUpstreamModelId ?? route.upstreamModelId,
                outcome: "error",
                status
              });
              if (debug) log15(`WS sdk error: ${route.modelId}: ${msg}`);
              writeResponsesErrorStream(modelId, msg, sendWsEvent, status);
            }
            externalActive = false;
          })();
        }
      };
      socket.on("error", () => socket.destroy());
      socket.once("close", () => {
        externalResponseStates.clear();
        socketAbort.abort(new Error("client disconnected"));
      });
      socket.on("data", onData);
      onData(head);
    });
    server.keepAliveTimeout = 0;
    server.headersTimeout = 0;
    server.on("error", reject2);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject2(new Error("Failed to bind codex proxy"));
        return;
      }
      resolve2({
        port: addr.port,
        close: () => {
          process.off("unhandledRejection", onRejection);
          server.close();
        }
      });
    });
  });
}

// src/pool/additive.ts
function additivePoolPreferences(prefs, options = {}) {
  if (!options.force && prefs.freePool?.enabled !== true) return void 0;
  try {
    const pool = parseFreePool(prefs.freePool);
    return pool.members.length > 0 && pool.receipts.length > 0 ? pool : void 0;
  } catch {
    return void 0;
  }
}
function createAdditivePoolRuntime(pool, providers, options = {}) {
  const catalog = codexPoolCatalogModel(pool, pool.receipts, {
    appCatalog: options.appCatalog,
    priority: options.priority ?? 1
  });
  if (!catalog) return void 0;
  const health = new PoolHealthStore();
  const runtime = new CodexPoolRuntime(pool, (body, source, signal, sessionId, onSkip) => prepareCodexPoolRoutes({
    onSkip,
    pool,
    providers,
    receipts: pool.receipts,
    body,
    source,
    signal,
    sessionId,
    health
  }));
  return { runtime, catalog };
}

// src/codex/profile.ts
import { join as join7 } from "path";

// src/codex/session.ts
import {
  copyFileSync,
  chmodSync as chmodSync2,
  existsSync as existsSync5,
  mkdirSync as mkdirSync3,
  readdirSync,
  readFileSync as readFileSync4,
  renameSync as renameSync2,
  rmSync as rmSync2,
  statSync,
  unlinkSync as unlinkSync2,
  writeFileSync as writeFileSync4
} from "fs";
import { homedir as homedir5 } from "os";
import { basename, dirname as dirname2, join as join6 } from "path";
var CODEX_PROFILE_NAME = "relay-ai-launch";
var STALE_SESSION_MS = 5 * 60 * 1e3;
var MAX_BACKUPS = 5;
function getCodexHome(env = process.env) {
  return env["CODEX_HOME"] || join6(homedir5(), ".codex");
}
function getCodexProfilePath() {
  return join6(getCodexHome(), `${CODEX_PROFILE_NAME}.config.toml`);
}
function getRelayAiCodexDir(env = process.env) {
  return join6(getAppHome(env), "codex");
}
function getSessionLockPath(env = process.env) {
  return join6(getRelayAiCodexDir(env), "session.json");
}
function getBackupsDir(env = process.env) {
  return join6(getRelayAiCodexDir(env), "backups");
}
function getCatalogPath(providerId, env = process.env) {
  return join6(getRelayAiCodexDir(env), `models-${providerId}.json`);
}
function ownedOverlayPaths(env = process.env) {
  const paths = [getCodexProfilePath()];
  const codexDir = getRelayAiCodexDir(env);
  if (existsSync5(codexDir)) {
    for (const name of readdirSync(codexDir)) {
      if (name.startsWith("models-") && name.endsWith(".json")) {
        paths.push(join6(codexDir, name));
      }
    }
  }
  const agentsDir = join6(getCodexHome(env), "agents");
  if (existsSync5(agentsDir)) {
    for (const name of readdirSync(agentsDir)) {
      if (/^relay-model-[a-z0-9-]+\.toml$/i.test(name)) {
        paths.push(join6(agentsDir, name));
      }
    }
  }
  paths.push(getSessionLockPath(env));
  return paths;
}
function atomicWriteFile(path3, content) {
  mkdirSync3(dirname2(path3), { recursive: true });
  const tmp = `${path3}.tmp.${process.pid}`;
  writeFileSync4(tmp, content, { encoding: "utf8", mode: 384 });
  renameSync2(tmp, path3);
  try {
    chmodSync2(path3, 384);
  } catch {
  }
}
function rotateBackups(filePath, env = process.env) {
  if (!existsSync5(filePath)) return;
  const backupsDir = getBackupsDir(env);
  mkdirSync3(backupsDir, { recursive: true });
  const base = basename(filePath);
  const stamp = Date.now();
  const backupPath = join6(backupsDir, `${base}.${stamp}.bak`);
  copyFileSync(filePath, backupPath);
  const backups = readdirSync(backupsDir).filter((n) => n.startsWith(`${base}.`) && n.endsWith(".bak")).map((n) => ({ name: n, mtime: statSync(join6(backupsDir, n)).mtimeMs })).sort((a, b) => b.mtime - a.mtime);
  for (const old of backups.slice(MAX_BACKUPS)) {
    try {
      unlinkSync2(join6(backupsDir, old.name));
    } catch {
    }
  }
}
function writeOverlayFile(path3, content, env = process.env) {
  rotateBackups(path3, env);
  atomicWriteFile(path3, content);
}
function readSessionLock(env = process.env) {
  const path3 = getSessionLockPath(env);
  if (!existsSync5(path3)) return null;
  try {
    const parsed = JSON.parse(readFileSync4(path3, "utf8"));
    if (typeof parsed.pid === "number" && typeof parsed.startedAt === "string") return parsed;
  } catch {
  }
  return null;
}
function writeSessionLock(lock, env = process.env) {
  const path3 = getSessionLockPath(env);
  mkdirSync3(getRelayAiCodexDir(env), { recursive: true });
  atomicWriteFile(path3, `${JSON.stringify(lock, null, 2)}
`);
}
function isProcessAlive(pid) {
  if (pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
function isConcurrentSession(lock) {
  return isProcessAlive(lock.pid);
}
function restoreCodexOverlay(env = process.env) {
  const removed = [];
  for (const path3 of ownedOverlayPaths(env)) {
    if (!existsSync5(path3)) continue;
    try {
      rmSync2(path3, { force: true });
      removed.push(path3);
    } catch {
    }
  }
  return removed;
}
function remainingOverlayPaths(env = process.env) {
  return ownedOverlayPaths(env).filter((p17) => existsSync5(p17));
}
function recoverInterruptedCodexSession(env = process.env) {
  const before = remainingOverlayPaths(env);
  if (before.length === 0) return { recovered: false };
  const lock = readSessionLock(env);
  if (lock && isConcurrentSession(lock)) {
    return { recovered: false };
  }
  restoreCodexOverlay(env);
  return {
    recovered: true,
    removedCount: before.length,
    reason: lock ? "dead-session" : "orphan-files"
  };
}
function checkSessionLock(isTty, env = process.env) {
  if (!isTty) return { ok: false, reason: "non_tty" };
  const lock = readSessionLock(env);
  if (lock && isConcurrentSession(lock)) {
    return { ok: false, reason: "concurrent", lock };
  }
  return { ok: true };
}

// src/codex/profile.ts
var CODEX_LAUNCH_SANDBOX = "danger-full-access";
function profileReasoningLine(effort) {
  return effort ? `model_reasoning_effort = ${tomlString(effort)}
` : "";
}
function profileSandboxLine() {
  return `sandbox = ${tomlString(CODEX_LAUNCH_SANDBOX)}
`;
}
function tomlString(value) {
  return JSON.stringify(value);
}
function buildCodexProfileToml(spec) {
  const { route, proxyPort, catalogPath, modelReasoningEffort, supportsWebSockets } = spec;
  const model = route.modelId;
  const reasoning = profileReasoningLine(modelReasoningEffort);
  if (route.tier === "direct") {
    const envKey = codexProviderEnvKey(route.providerId);
    const baseUrl = route.baseURL ?? "https://api.openai.com/v1";
    return `# Generated by relay-ai \u2014 do not edit
${profileSandboxLine()}model = ${tomlString(model)}
model_provider = ${tomlString(route.providerId)}
model_catalog_json = ${tomlString(catalogPath)}
${reasoning}
[model_providers.${route.providerId}]
name = ${tomlString(route.providerId)}
base_url = ${tomlString(baseUrl)}
env_key = ${tomlString(envKey)}
wire_api = "responses"
`;
  }
  const proxyBase = `http://127.0.0.1:${proxyPort}/v1`;
  const websockets = supportsWebSockets === void 0 ? "" : `supports_websockets = ${supportsWebSockets}
`;
  return `# Generated by relay-ai \u2014 do not edit
${profileSandboxLine()}model = ${tomlString(model)}
model_provider = "relay-ai-proxy"
model_catalog_json = ${tomlString(catalogPath)}
${reasoning}
[model_providers.relay-ai-proxy]
name = "relay-ai"
base_url = ${tomlString(proxyBase)}
env_key = "RELAY_AI_CODEX_KEY"
wire_api = "responses"
${websockets}`;
}
function buildCodexMixedProfileToml(spec) {
  const multiAgentV2 = spec.multiAgentV2Enabled ? `${renderMultiAgentV2Feature()}
` : "";
  return `# Generated by relay-ai \u2014 do not edit
${profileSandboxLine()}model = ${tomlString(spec.model)}
model_provider = "openai"
openai_base_url = ${tomlString(spec.baseUrl)}
model_catalog_json = ${tomlString(spec.catalogPath)}

${multiAgentV2}
[model_providers.relay-ai]
name = "Relay AI"
base_url = ${tomlString(spec.baseUrl)}
wire_api = "responses"
env_key = "RELAY_AI_CODEX_KEY"
`;
}
function getProfileOutputPath() {
  return getCodexProfilePath();
}
function getCatalogOutputPath(providerId) {
  return getCatalogPath(providerId);
}
function getFavoritesCatalogPath() {
  return join7(getRelayAiCodexDir(), "models-favorites.json");
}
function getFavoritesAppCatalogPath() {
  return join7(getRelayAiCodexDir(), "app-models-favorites.json");
}
function profileName() {
  return CODEX_PROFILE_NAME;
}

// src/codex/launch.ts
import { execSync as execSync3 } from "child_process";
import spawn3 from "cross-spawn";
import { existsSync as existsSync6 } from "fs";
import { homedir as homedir6 } from "os";
import { join as join8 } from "path";
var isWindows3 = process.platform === "win32";
var CODEX_CI_ENV_VARS = [
  "CI",
  "CODEX_CI",
  "CONTINUOUS_INTEGRATION",
  "GITHUB_ACTIONS",
  "GITLAB_CI",
  "CIRCLECI",
  "JENKINS_URL",
  "TF_BUILD",
  "BUILD_BUILDID"
];
function stripCodexInheritedEnv(env) {
  const out = { ...env };
  for (const name of CODEX_CI_ENV_VARS) {
    delete out[name];
  }
  return out;
}
var CODEX_FALLBACK_PATHS = isWindows3 ? [
  join8(process.env["APPDATA"] ?? homedir6(), "npm", "codex.cmd"),
  join8(process.env["APPDATA"] ?? homedir6(), "npm", "codex")
] : [
  join8(homedir6(), ".local", "bin", "codex"),
  join8(homedir6(), ".npm", "bin", "codex"),
  "/usr/local/bin/codex",
  "/opt/homebrew/bin/codex"
];
function findCodexBinary() {
  const override = getAppPathOverride("codex");
  if (override) return selectCodexBinary([override], existsSync6, canRunCodexBinary);
  const candidates = [];
  try {
    const result = execSync3(isWindows3 ? "where.exe codex" : "which codex", {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"]
    });
    const lines = result.trim().split("\n").map((l) => l.trim()).filter(Boolean);
    if (isWindows3) {
      candidates.push(...lines.filter((l) => l.toLowerCase().endsWith(".cmd")));
    }
    candidates.push(...lines);
  } catch {
  }
  candidates.push(...CODEX_FALLBACK_PATHS);
  return selectCodexBinary(candidates, existsSync6, canRunCodexBinary);
}
function selectCodexBinary(candidates, exists, canRun) {
  const seen = /* @__PURE__ */ new Set();
  for (const path3 of candidates) {
    if (!path3 || seen.has(path3)) continue;
    seen.add(path3);
    if (exists(path3) && canRun(path3)) return path3;
  }
  return null;
}
function canRunCodexBinary(path3) {
  try {
    runCodexCommandSync(path3, ["--version"], { timeout: 5e3 });
    return true;
  } catch {
    return false;
  }
}
function codexArgsIncludeSandboxFlag(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-s" || arg === "--sandbox" || arg === "--dangerously-bypass-approvals-and-sandbox") {
      return true;
    }
    if (arg.startsWith("--sandbox=")) return true;
  }
  return false;
}
function ensureCodexSandboxArgs(extraArgs) {
  if (codexArgsIncludeSandboxFlag(extraArgs)) return extraArgs;
  return ["-s", CODEX_LAUNCH_SANDBOX, ...extraArgs];
}
function buildCodexChildEnv(route, proxyPort, options = {}) {
  const env = stripCodexInheritedEnv(process.env);
  if (options.mixedNative) {
    env["RELAY_AI_CODEX_KEY"] = PROXY_PLACEHOLDER_KEY;
    delete env[codexProviderEnvKey(route.providerId)];
  } else if (route.tier === "proxy" && proxyPort) {
    env["RELAY_AI_CODEX_KEY"] = PROXY_PLACEHOLDER_KEY;
  } else {
    const envKey = codexProviderEnvKey(route.providerId);
    env[envKey] = route.apiKey;
  }
  return env;
}
function launchCodex(modelId, env, extraArgs) {
  return new Promise((resolve2) => {
    const codexPath = findCodexBinary();
    const args = ["--profile", profileName(), "-m", modelId, ...ensureCodexSandboxArgs(extraArgs)];
    const child = spawn3(codexPath, args, {
      stdio: "inherit",
      env
    });
    const forward = (signal) => {
      child.kill(signal);
    };
    process.once("SIGINT", () => forward("SIGINT"));
    process.once("SIGTERM", () => forward("SIGTERM"));
    child.on("exit", (code) => resolve2(code ?? 0));
  });
}

// src/codex/prompts.ts
import * as p9 from "@clack/prompts";
async function pickCodexLaunchMode(nativeName = "Codex") {
  return pickLaunchMode(nativeName);
}
async function pickCodexProvider(providers, prefs, hasFavorites = false, initialProviderId, hasPool = false) {
  if (providers.length === 0 && !hasFavorites && !hasPool) return null;
  const options = providers.map((lp) => providerSelectOption(lp));
  if (hasFavorites) {
    options.unshift({
      value: "__favorites__",
      label: "\u2B50 Favorites Catalog",
      hint: `${prefs.favoriteModels?.length ?? 0} saved favorites`
    });
  }
  if (hasPool) {
    options.splice(hasFavorites ? 1 : 0, 0, {
      value: "__pool__",
      label: "\u{1F3CA} Relay Free Pool",
      hint: "experimental \xB7 falls back across your free models"
    });
  }
  const initial = initialProviderId && options.some((o) => o.value === initialProviderId) ? initialProviderId : prefs.lastCodexProvider && options.some((o) => o.value === prefs.lastCodexProvider) ? prefs.lastCodexProvider : options[0].value;
  const chosen = await p9.select({
    message: "Which provider for Codex?",
    options,
    initialValue: initial
  });
  if (p9.isCancel(chosen)) {
    p9.cancel("Cancelled.");
    return null;
  }
  if (chosen === "__favorites__") return "__favorites__";
  if (chosen === "__pool__") return "__pool__";
  return providers.find((lp) => lp.id === chosen) ?? null;
}
async function pickCodexModel(provider, prefs, refresh) {
  return pickProviderModel(provider, prefs, { message: `Model for ${provider.name}?`, maxRecent: 3, refresh, allowAllModels: true });
}
function rejectManagedFlags(codexArgs) {
  const blocked = /* @__PURE__ */ new Set(["--profile", "-m", "--model", "--provider", "--trace", "-p"]);
  const takesValue = /* @__PURE__ */ new Set(["--profile", "-m", "--model", "--provider", "-p"]);
  const out = [];
  for (let i = 0; i < codexArgs.length; i++) {
    const arg = codexArgs[i];
    if (blocked.has(arg)) {
      if (takesValue.has(arg)) i++;
      continue;
    }
    if (arg.startsWith("--profile=") || arg.startsWith("--model=") || arg.startsWith("--provider=") || arg.startsWith("-m=")) continue;
    out.push(arg);
  }
  return out;
}

// src/codex/ui.ts
import pc5 from "picocolors";
function codexAppIntro() {
  relayIntro("Codex App");
}
function codexCliIntro() {
  relayIntro("Codex");
}
function printCodexAppSessionPanel(opts) {
  printPanel(pc5.cyan("Foreground session"), [
    `${pc5.bold("Model")}     ${fmtModel(opts.modelLabel, opts.modelId)}`,
    `${pc5.bold("Provider")}  ${fmtProvider(opts.providerName)}`,
    "",
    `${pc5.yellow(pc5.bold("Keep this terminal open"))}${pc5.white(" while you use Codex.")}`,
    `${pc5.white("Press ")}${pc5.bold(pc5.red("Ctrl+C"))}${pc5.white(" to close ChatGPT Desktop, restore ")}${fmtCommand("~/.codex/config.toml")}${pc5.white(", and stop the proxy.")}`,
    `${pc5.dim("Codex may show ")}${pc5.yellow('"Custom"')}${pc5.dim(" if the desktop picker cannot resolve registry models \u2014 check the terminal line above. After restart, pick your model from the picker if it appears.")}`,
    `${pc5.dim("If Codex asks you to sign in after restart: choose API key and enter any character \u2014 that unlocks the model picker for registry providers.")}`,
    `${pc5.dim("Stuck? Run ")}${fmtCommand(opts.restoreCommand)}${pc5.dim(".")}`
  ]);
}
function printCodexCliCleanupPanel(restoreCommand) {
  printPanel(pc5.cyan("While Codex runs"), [
    `${pc5.white("Temporary profile: ")}${fmtCommand("~/.codex/relay-ai-launch.config.toml")}`,
    `${pc5.white("Removed automatically when Codex exits.")}`,
    `${pc5.dim("After a crash: ")}${fmtCommand(restoreCommand)}${pc5.dim(".")}`
  ]);
}
function codexAppOutro(modelLabel) {
  relayOutro("Codex App", fmtModel(modelLabel));
}
function codexCliOutro(providerName, modelLabel, modelId) {
  relayOutro(
    "Launching Codex",
    `${fmtProvider(providerName)} ${pc5.dim("/")} ${fmtModel(modelLabel, modelId)}`
  );
}

// src/codex/native-catalog.ts
function isCatalogModel(value) {
  if (!value || typeof value !== "object") return false;
  const model = value;
  return typeof model.slug === "string" && model.slug.length > 0 && typeof model.visibility === "string" && typeof model.display_name === "string";
}
function validateNativeCodexCatalog(value) {
  if (!value || typeof value !== "object" || !Array.isArray(value.models)) {
    throw new Error("Invalid native Codex catalog: expected a models array");
  }
  const rawModels = value.models;
  if (rawModels.length === 0) throw new Error("Invalid native Codex catalog: no models");
  if (!rawModels.every(isCatalogModel)) throw new Error("Invalid native Codex catalog: invalid model entry");
  const models = rawModels.filter((m) => !m.slug.includes("__"));
  if (models.length === 0) throw new Error("Invalid native Codex catalog: no native models");
  return { models };
}
async function captureNativeCodexCatalog(options) {
  const run = options.run ?? (async (args) => {
    const result = await runCodexCommand(options.binaryPath, args, { maxBuffer: 16 * 1024 * 1024 });
    return result.stdout;
  });
  const stdout = await run(options.bundled ? ["debug", "models", "--bundled"] : ["debug", "models"]);
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new Error("Native Codex catalog was not valid JSON");
  }
  const catalog = validateNativeCodexCatalog(parsed);
  return {
    schemaVersion: 1,
    target: options.target,
    binaryPath: options.binaryPath,
    codexVersion: options.codexVersion,
    capturedAt: localIsoTimestamp(),
    source: options.bundled ? "bundled" : "refreshed",
    models: catalog.models
  };
}

// src/codex/mixed-catalog.ts
function externalInstructionValue(value) {
  if (typeof value === "string") {
    return value.replace(/^You are Codex,[^\n]*?\.\s*/i, "").replace(/\bAs Codex,\s+(\w)/g, (_match, nextChar) => nextChar.toUpperCase()).replace(/\s+as Codex\b/gi, "");
  }
  if (Array.isArray(value)) return value.map(externalInstructionValue);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, nested]) => [
      key,
      externalInstructionValue(nested)
    ])
  );
}
function externalModelMessages(templateMessages) {
  return externalInstructionValue(templateMessages);
}
function externalCatalogEntryFromTemplate(template, entry, priority, visibility, multiAgentVersion) {
  const resolvedModel = entry.resolved.model;
  const generated = catalogEntryFromModel(
    resolvedModel,
    entry.resolved.providerName,
    priority,
    false,
    entry.slug
  );
  const external = {
    ...template,
    ...generated,
    slug: entry.slug,
    display_name: resolvedModel.customDisplayName ?? `${generated.display_name} \xB7 ${entry.resolved.providerName}`,
    visibility,
    multi_agent_version: multiAgentVersion
  };
  external.model_messages = externalModelMessages(template.model_messages);
  delete external.comp_hash;
  return external;
}
function composeMixedCodexCatalog(input) {
  const template = input.nativeModels.find((model) => model.slug === "gpt-5.5") ?? input.nativeModels.find((model) => model.visibility === "list") ?? input.nativeModels[0];
  if (!template) throw new Error("Native Codex catalog has no template model");
  const hasSubagents = input.subagentRelay.length > 0;
  const models = input.nativeModels.map((model) => {
    if (!hasSubagents || model.visibility !== "list" || model.multi_agent_version === "disabled") return model;
    return { ...model, multi_agent_version: input.externalMultiAgentVersion };
  });
  const added = new Set(models.map((model) => model.slug));
  const visible = [...input.visibleRelay].sort((a, b) => (a.slug === input.selectedSlug ? -1 : 0) - (b.slug === input.selectedSlug ? -1 : 0));
  const subagentSlugs = new Set(input.subagentRelay.map((entry) => entry.slug));
  for (const entry of [...visible, ...input.subagentRelay]) {
    if (added.has(entry.slug)) continue;
    added.add(entry.slug);
    models.push(externalCatalogEntryFromTemplate(
      template,
      entry,
      entry.slug === input.selectedSlug ? 0 : models.length,
      "list",
      hasSubagents || subagentSlugs.has(entry.slug) ? input.externalMultiAgentVersion : "v1"
    ));
  }
  return { models };
}
function mixedRelaySlug(providerId, modelId) {
  return codexCliFavoritesSlug(providerId, modelId);
}

// src/cloud-code-backend.ts
function needsCloudCodeBackend(model, authType) {
  return model.modelFormat === "cloud-code" || model.modelFormat === "anthropic" && authType === "oauth";
}
function buildCloudCodeProxyRoute(model, apiKey, providerData, providerId = "antigravity") {
  const aliasId = claudeCodeClientModelId(
    aliasModelId(model.id, providerId),
    model.contextWindow
  );
  return {
    aliasId,
    realModelId: model.upstreamModelId || model.id,
    displayName: model.name || model.id,
    upstreamUrl: ANTIGRAVITY_BASE_URLS[0],
    apiKey,
    modelFormat: "cloud-code",
    contextWindow: model.contextWindow,
    providerId,
    authType: "oauth",
    providerData,
    refreshToken: () => resolveProviderCredential(providerId, oauthAuthRef(providerId))
  };
}
function buildOAuthAnthropicProxyRoute(model, apiKey, providerId, providerData) {
  const aliasId = claudeCodeClientModelId(
    aliasModelId(model.id, providerId),
    model.contextWindow
  );
  return {
    aliasId,
    realModelId: model.upstreamModelId || model.id,
    displayName: model.name || model.id,
    upstreamUrl: model.baseUrl ?? "https://api.anthropic.com",
    apiKey,
    modelFormat: "anthropic",
    contextWindow: model.contextWindow,
    providerId,
    authType: "oauth",
    providerData,
    refreshToken: () => resolveProviderCredential(providerId, oauthAuthRef(providerId))
  };
}
async function partitionAndStartCloudCodeBackend(items, toOutput, trace) {
  if (items.length === 0) return { backendItems: [], backend: null };
  const proxyRoutes = items.map(
    (item) => item.model.modelFormat === "cloud-code" ? buildCloudCodeProxyRoute(item.model, item.apiKey, item.providerData ?? {}, item.providerId) : buildOAuthAnthropicProxyRoute(item.model, item.apiKey, item.providerId, item.providerData ?? {})
  );
  const backend = await startCloudCodeCatalogBackend(proxyRoutes, proxyRoutes[0].aliasId, trace);
  return {
    backend,
    backendItems: proxyRoutes.map((proxyRoute, index) => toOutput(proxyRoute, backend, items[index]))
  };
}
async function buildSingleModelCloudCodeRoute(model, apiKey, providerId, providerData, trace) {
  const proxyRoute = model.modelFormat === "cloud-code" ? buildCloudCodeProxyRoute(model, apiKey, providerData, providerId) : buildOAuthAnthropicProxyRoute(model, apiKey, providerId, providerData);
  const backend = await startCloudCodeCatalogBackend([proxyRoute], proxyRoute.aliasId, trace);
  return { proxyRoute, backend };
}
async function startCloudCodeCatalogBackend(routes, startingAliasId, trace) {
  const handle = await startProxyCatalog(routes, startingAliasId, trace ?? false);
  return { port: handle.port, token: handle.token, handle };
}

// src/codex/mixed-launch.ts
async function prepareCodexMixedRelayRoutes(models, trace = false) {
  const backendResolved = models.all.filter((entry) => {
    const provider = models.providersById.get(entry.providerId);
    return needsCloudCodeBackend(entry.model, provider?.authType);
  });
  const regularResolved = models.all.filter((entry) => !backendResolved.includes(entry));
  let cloudCodeBackend = null;
  let backendRoutes = [];
  if (backendResolved.length > 0) {
    const partitioned = await partitionAndStartCloudCodeBackend(
      backendResolved.map((entry) => {
        const provider = models.providersById.get(entry.providerId);
        if (!provider) throw new Error(`Provider ${entry.providerId} is unavailable for mixed Codex mode`);
        return {
          providerId: entry.providerId,
          model: entry.model,
          apiKey: entry.apiKey,
          oauthAccountId: provider.oauthAccountId,
          providerData: provider.providerData ?? {}
        };
      }),
      (proxyRoute, backend, original) => ({
        modelId: codexCliFavoritesSlug(original.providerId, original.model.id),
        npm: "@ai-sdk/anthropic",
        apiKey: backend.token,
        baseURL: `http://127.0.0.1:${backend.port}`,
        upstreamModelId: proxyRoute.aliasId,
        auditUpstreamModelId: original.model.upstreamModelId || original.model.id,
        providerId: original.providerId,
        authType: "oauth",
        oauthAccountId: original.oauthAccountId,
        providerData: original.providerData,
        contextWindow: proxyRoute.contextWindow,
        supportedParameters: original.model.supportedParameters,
        reasoning: original.model.reasoning,
        interleavedReasoningField: original.model.interleavedReasoningField,
        reasoningEffortLevels: original.model.reasoningEffortLevels,
        reasoningEffortConflict: original.model.reasoningEffortConflict
      }),
      trace
    );
    cloudCodeBackend = partitioned.backend;
    backendRoutes = partitioned.backendItems;
  }
  return {
    routes: [...backendRoutes, ...buildCodexProxyRoutesFromResolved(regularResolved, models.providersById)],
    cloudCodeBackend
  };
}
function selectNativePayloadRelayModel(models) {
  for (const preferred of ["gpt-5.4-mini", "gpt-5.4"]) {
    if (models.some((model) => model.slug === preferred)) return preferred;
  }
  const fallback = models.find((model) => model.visibility === "list" && model.multi_agent_version !== "disabled");
  if (!fallback) throw new Error("Mixed Codex mode requires one native model for collaboration payload relay");
  return fallback.slug;
}
function buildCodexMixedLaunchPlan(input) {
  const relayRoutes = input.relayRoutes ?? buildCodexProxyRoutesFromResolved(input.models.all, input.models.providersById);
  const routeByKey = new Set(relayRoutes.map((route) => route.modelId));
  const visibleRelay = input.models.visible.map((resolved) => ({ resolved, slug: mixedRelaySlug(resolved.providerId, resolved.model.id) })).filter((entry) => routeByKey.has(entry.slug));
  const subagentRelay = input.models.subagents.map((resolved) => ({ resolved, slug: mixedRelaySlug(resolved.providerId, resolved.model.id) })).filter((entry) => routeByKey.has(entry.slug));
  const selected = input.models.selected;
  const selectedSlug = input.startSlug ?? (selected ? codexCliFavoritesSlug(selected.providerId, selected.model.id) : void 0);
  if (!selectedSlug) throw new Error("Mixed Codex mode needs a starting model");
  const hasSubagents = input.models.subagents.length > 0;
  if (input.models.subagents.length > 1) {
    throw new Error("Codex mixed mode supports exactly one Relay Sub-agent model");
  }
  if (hasSubagents && input.multiAgentV2Supported === false) {
    throw new Error("Configured Codex Sub-agents require a Codex runtime with multi_agent_v2 support");
  }
  const multiAgent = input.nativeCatalog.models.some((model) => model.multi_agent_version === "v2") ? "v2" : "v1";
  const multiAgentV2Enabled = hasSubagents && input.multiAgentV2Supported === true;
  return {
    selectedSlug,
    nativeCatalog: input.nativeCatalog,
    catalog: composeMixedCodexCatalog({
      nativeModels: input.nativeCatalog.models,
      visibleRelay,
      subagentRelay,
      selectedSlug,
      externalMultiAgentVersion: multiAgent
    }),
    relayRoutes,
    nativeModelIds: new Set(input.nativeCatalog.models.map((model) => model.slug)),
    subagentModelCount: input.models.subagents.length,
    subagentRouteModelId: subagentRelay[0]?.slug,
    multiAgentV2Enabled,
    nativePayloadRelayModel: selectNativePayloadRelayModel(input.nativeCatalog.models),
    capability: createMixedProxyCapability()
  };
}

// src/agent-io.ts
var agentStdoutMode = false;
function setAgentStdoutMode(enabled) {
  agentStdoutMode = enabled;
}
function isAgentStdoutMode() {
  return agentStdoutMode;
}

// src/launch-target.ts
function parseModelSlug(modelRef) {
  const idx = modelRef.indexOf("__");
  if (idx > 0) {
    return { providerId: modelRef.slice(0, idx), modelId: modelRef.slice(idx + 2) };
  }
  return { modelId: modelRef };
}
function isClaudePrintMode(args) {
  for (const arg of args) {
    if (arg === "--print" || arg === "-p") return true;
    if (arg.startsWith("--print=")) return true;
  }
  return false;
}
function readFlagValue(args, flag) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === flag) return args[i + 1];
    if (arg.startsWith(`${flag}=`)) return arg.slice(flag.length + 1);
  }
  return void 0;
}
function hasFlag(args, flag) {
  return args.some((arg) => arg === flag || arg.startsWith(`${flag}=`));
}
function isClaudeMachineReadableOutput(args) {
  if (!isClaudePrintMode(args)) return false;
  const outFmt = readFlagValue(args, "--output-format");
  if (outFmt === "stream-json" || outFmt === "json") return true;
  const inFmt = readFlagValue(args, "--input-format");
  return inFmt === "stream-json";
}
function isCodexMachineReadableOutput(args) {
  return args.includes("--json");
}
function isGeminiNonInteractive(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") return false;
    if (arg === "-p" || arg === "--prompt" || arg === "-i" || arg === "--prompt-interactive") return true;
    if (arg.startsWith("-")) {
      i = skipAttachedFlagValue(args, i);
      continue;
    }
    return true;
  }
  return false;
}
function wantsCleanAgentStdout(agent, childArgs) {
  if (agent === "claude") return isClaudeMachineReadableOutput(childArgs);
  if (agent === "codex") return isCodexMachineReadableOutput(childArgs);
  if (agent === "antigravity") return false;
  const outFmt = readFlagValue(childArgs, "-o") || readFlagValue(childArgs, "--output-format");
  return outFmt === "json" || outFmt === "stream-json";
}
function normalizeClaudeAgentArgs(args) {
  const out = [...args];
  const streamOut = readFlagValue(out, "--output-format") === "stream-json";
  const streamIn = readFlagValue(out, "--input-format") === "stream-json";
  if ((streamOut || streamIn) && isClaudePrintMode(out) && !hasFlag(out, "--verbose")) {
    out.push("--verbose");
  }
  return out;
}
function skipAttachedFlagValue(args, index) {
  const arg = args[index];
  if (!arg.startsWith("-") || arg === "--" || arg.includes("=")) return index;
  const next = args[index + 1];
  if (next && !next.startsWith("-")) return index + 1;
  return index;
}
function isCodexNonInteractive(args) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--") return false;
    if (arg.startsWith("-")) {
      i = skipAttachedFlagValue(args, i);
      continue;
    }
    return true;
  }
  return false;
}
function resolveLaunchTarget(explicit, prefs, agent) {
  const slug = explicit.modelId ? parseModelSlug(explicit.modelId) : null;
  const providerId = explicit.providerId ?? slug?.providerId ?? (agent === "claude" ? prefs.lastProvider : agent === "codex" ? prefs.lastCodexProvider : agent === "antigravity" ? prefs.lastAntigravityProvider : prefs.lastGeminiProvider);
  const modelId = slug?.modelId ?? explicit.modelId ?? (agent === "claude" ? prefs.lastModel : agent === "codex" ? prefs.lastCodexModel : agent === "antigravity" ? prefs.lastAntigravityModel : prefs.lastGeminiModel);
  if (!providerId || !modelId) return null;
  return { providerId, modelId };
}
function findProviderAndModel(providers, target) {
  if (!target.providerId || !target.modelId) return null;
  const provider = providers.find((p17) => p17.id === target.providerId);
  if (!provider) return null;
  const model = provider.models.find((m) => m.id === target.modelId);
  if (!model) return null;
  return { provider, model };
}
function hasCompleteExplicitLaunch(explicit) {
  if (explicit.providerId && explicit.modelId) return true;
  if (explicit.modelId) {
    const slug = parseModelSlug(explicit.modelId);
    return !!slug.providerId;
  }
  return false;
}
function planLaunchWizard(opts) {
  const { explicit, childArgs, agent, prefs } = opts;
  const explicitComplete = hasCompleteExplicitLaunch(explicit);
  const nonInteractive = agent === "claude" ? isClaudePrintMode(childArgs) : agent === "codex" ? isCodexNonInteractive(childArgs) : agent === "antigravity" ? isAntigravityNonInteractive(childArgs) : isGeminiNonInteractive(childArgs);
  if (explicitComplete) {
    const target = resolveLaunchTarget(explicit, prefs, agent);
    if (!target) {
      return {
        skip: false,
        target: null,
        error: "Both --provider and --model are required (or use provider__model slug with --model)."
      };
    }
    return { skip: true, target };
  }
  if (explicit.providerId || explicit.modelId) {
    return {
      skip: false,
      target: null,
      error: "Both --provider and --model are required (or use provider__model slug with --model)."
    };
  }
  if (nonInteractive) {
    const target = resolveLaunchTarget(explicit, prefs, agent);
    if (!target) {
      return {
        skip: false,
        target: null,
        error: nonInteractiveLaunchError(agent)
      };
    }
    return { skip: true, target };
  }
  return { skip: false, target: null };
}
function launchAllowsNonTty(plan, bypassWizard = false) {
  return bypassWizard || !!(plan.skip && plan.target);
}
function nonInteractiveLaunchError(agent) {
  if (agent === "claude") return "Print mode requires --provider and --model, or saved preferences from a prior launch.";
  if (agent === "codex") return "Non-interactive Codex launch requires --provider and --model, or saved preferences from a prior launch.";
  if (agent === "antigravity") return "Non-interactive Antigravity launch requires --provider and --model, or saved preferences from a prior launch.";
  return "Non-interactive Gemini launch requires --provider and --model, or saved preferences from a prior launch.";
}
function isAntigravityNonInteractive(args) {
  for (const arg of args) {
    if (arg === "--") return false;
    if (arg === "-p" || arg === "--prompt" || arg === "--print") return true;
  }
  return false;
}

// src/picker-refresh.ts
function pickerRefresh(provider, reload) {
  return async () => {
    await runProvidersRefreshModels(provider.id);
    const fresh = await reload();
    if (fresh) provider.models = fresh.models;
  };
}

// src/codex.ts
function codexHelpText() {
  return `${pc6.bold("relay-ai codex")} \u2014 launch OpenAI Codex CLI with your registry providers

${pc6.bold("Usage:")}
  relay-ai codex [options] [codex-flags]
  relay-ai codex --vertex
  relay-ai codex --restore
  relay-ai codex --config
  relay-ai codex --help
  relay-ai codex --version

${pc6.bold("Options:")}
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

${pc6.bold("Description:")}
  Picks a provider and model from ~/.relay-ai/providers.json, writes a temporary
  relay-ai-launch profile (never touches ~/.codex/config.toml), and launches Codex.
  Overlay files are removed automatically when Codex exits; use --restore after a crash.
  Anthropic and other registry models route through a local Responses API proxy.

${pc6.bold("Prerequisites:")}
  npm install -g @openai/codex

${pc6.bold("Cleanup:")}
  Temporary files: ~/.codex/relay-ai-launch.config.toml and ~/.relay-ai/codex/*
  Auto-removed on normal exit. After crash or force-quit: relay-ai codex --restore

${pc6.bold("Passing flags to Codex:")}
  Add Codex flags directly \u2014 no "--" separator needed.
  relay-ai launches with sandbox disabled (danger-full-access) by default so shell
  tools can reach the network. Override with your own -s flag if you want a tighter sandbox.
  relay-ai manages --profile, -m, -p (profile), --provider, and --model; other flags go to Codex.
  See docs/CODEX.md for sandbox, network, and troubleshooting.

${pc6.bold("OAuth:")}
  For ChatGPT Plus/Pro, run relay-ai providers auth openai-oauth first.

${pc6.bold("Examples:")}
  relay-ai codex
  relay-ai codex --trace
  relay-ai codex --provider zen --model deepseek-v4-flash-free
  relay-ai codex --provider zen --model deepseek-v4-flash-free exec "fix the bug"
  relay-ai codex -s workspace-write
  relay-ai codex --restore
  relay-ai codex --help
${pc6.bold("Favorites:")}
  When you have saved favorites via ${pc6.cyan("relay-ai models")}, the Codex
  picker will show your starting model + favorites for mid-session switching.
  Zen/Go favorites are included when an OpenCode API key is available.`;
}
async function writeLaunchArtifacts(route, selectedModel, providerName, proxyPort, supportsWebSockets, extraCatalogModels = [], catalogOverride) {
  const catalogPath = getCatalogOutputPath(route.providerId);
  const catalog = catalogOverride ? { models: [catalogOverride] } : buildCatalogFile([selectedModel], providerName);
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
    reasoningEffortConflict: route.reasoningEffortConflict
  });
  writeOverlayFile(profilePath, buildCodexProfileToml({
    route,
    proxyPort,
    catalogPath,
    modelReasoningEffort: caps.defaultLevel || void 0,
    ...supportsWebSockets === void 0 ? {} : { supportsWebSockets }
  }));
  return { profilePath, catalogPath };
}
async function writeFavoritesLaunchArtifacts(resolved, starting, proxyPort, extraCatalogModels = [], startOnModel) {
  const catalogPath = getFavoritesCatalogPath();
  const catalog = buildFavoritesCodexCatalog(void 0, resolved);
  if (extraCatalogModels.length > 0) catalog.models.push(...extraCatalogModels);
  writeOverlayFile(catalogPath, serializeCatalog(catalog));
  const profilePath = getProfileOutputPath();
  const model = starting.model;
  const dummyRoute = {
    tier: "proxy",
    modelId: startOnModel ? startOnModel.slug : codexCliFavoritesSlug(starting.providerId, model.id),
    providerId: "relay-ai-proxy",
    npm: model.npm ?? "@ai-sdk/openai-compatible",
    upstreamModelId: startOnModel ? startOnModel.slug : model.upstreamModelId || model.id,
    apiKey: ""
  };
  writeOverlayFile(profilePath, buildCodexProfileToml({
    route: dummyRoute,
    proxyPort,
    catalogPath,
    modelReasoningEffort: startOnModel ? startOnModel.default_reasoning_level ?? void 0 : defaultReasoningEffortForFavorite(starting),
    ...extraCatalogModels.length > 0 ? { supportsWebSockets: false } : {}
  }));
  return { profilePath, catalogPath };
}
async function writeMixedLaunchArtifacts(plan, proxyPort, extraCatalogModels = []) {
  const catalogPath = join9(getRelayAiCodexDir(), "models-mixed.json");
  const catalog = extraCatalogModels.length > 0 ? { models: [...plan.catalog.models, ...extraCatalogModels] } : plan.catalog;
  writeOverlayFile(catalogPath, serializeCatalog(catalog));
  const profilePath = getProfileOutputPath();
  writeOverlayFile(profilePath, buildCodexMixedProfileToml({
    model: plan.selectedSlug,
    catalogPath,
    baseUrl: `${mixedProxyBaseUrl(proxyPort, plan.capability)}/v1`,
    multiAgentV2Enabled: plan.multiAgentV2Enabled
  }));
  return {
    profilePath,
    catalogPath
  };
}
function printCodexCleanupReminder(hadProxy) {
  if (isAgentStdoutMode()) return;
  const left = remainingOverlayPaths();
  if (left.length > 0) {
    p10.log.warn("Temporary Codex overlay files may still be on disk.");
    p10.log.info("Run: relay-ai codex --restore");
    return;
  }
  const parts = ["Temporary Codex profile removed."];
  if (hadProxy) parts.push("Local Responses proxy stopped.");
  parts.push("If a future session acts stuck: relay-ai codex --restore");
  p10.log.info(parts.join(" "));
}
function vertexEntryToLocalModel(entry) {
  return {
    id: entry.id,
    name: entry.display_name,
    family: "claude",
    brand: "Anthropic",
    modelFormat: "openai",
    upstreamModelId: entry.upstream_id ?? entry.id,
    baseUrl: "",
    npm: VERTEX_ANTHROPIC_NPM,
    contextWindow: resolveContextWindow(entry.id)
  };
}
async function runCodexVertexLaunch(passthroughArgs, trace) {
  if (!hasApplicationDefaultCredentials()) {
    p10.log.error("Google Application Default Credentials not found.");
    p10.log.info("Run: gcloud auth application-default login");
    return 1;
  }
  const config = buildVertexRuntimeConfig();
  if (!config) {
    p10.log.error("ANTHROPIC_VERTEX_PROJECT_ID (or GOOGLE_CLOUD_PROJECT) is not set.");
    p10.log.info("Set your project: export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id");
    return 1;
  }
  let selectedEntry;
  if (config.models.length === 1) {
    selectedEntry = config.models[0];
  } else {
    const choice = await p10.select({
      message: "Select a Vertex AI model:",
      options: config.models.map((m) => ({ value: m, label: m.display_name, hint: m.id }))
    });
    if (p10.isCancel(choice)) {
      p10.cancel("Cancelled.");
      return 0;
    }
    selectedEntry = choice;
  }
  process.env["ANTHROPIC_VERTEX_PROJECT_ID"] = config.project;
  process.env["GOOGLE_CLOUD_LOCATION"] = config.location;
  const vertexConfig = { project: config.project, location: config.location };
  const allModels = config.models.map(vertexEntryToLocalModel);
  const allRoutes = allModels.map((m) => ({
    modelId: m.id,
    upstreamModelId: m.upstreamModelId,
    npm: VERTEX_ANTHROPIC_NPM,
    apiKey: "",
    providerId: "vertex",
    vertex: vertexConfig,
    contextWindow: m.contextWindow
  }));
  const startingRoute = {
    tier: "proxy",
    modelId: selectedEntry.id,
    upstreamModelId: selectedEntry.upstream_id ?? selectedEntry.id,
    npm: VERTEX_ANTHROPIC_NPM,
    apiKey: "",
    providerId: "vertex"
  };
  const debugLogPath = getCodexProxyDebugLogPath();
  let proxyHandle = null;
  try {
    p10.log.info(`Vertex AI \xB7 ${selectedEntry.display_name} \u2014 project: ${config.project} / location: ${config.location}`);
    proxyHandle = await startCodexProxy(allRoutes, { debug: trace });
    const proxyPort = proxyHandle.port;
    const catalogPath = getCatalogOutputPath("vertex");
    writeOverlayFile(catalogPath, serializeCatalog(buildCatalogFile(allModels, "Vertex AI")));
    const profilePath = getProfileOutputPath();
    const caps = getReasoningCapabilities(VERTEX_ANTHROPIC_NPM, selectedEntry.id);
    writeOverlayFile(profilePath, buildCodexProfileToml({
      route: startingRoute,
      proxyPort,
      catalogPath,
      modelReasoningEffort: caps.defaultLevel || void 0
    }));
    writeSessionLock({
      pid: process.pid,
      startedAt: localIsoTimestamp(),
      profilePath,
      catalogPaths: [catalogPath],
      proxyPort
    });
    if (!isAgentStdoutMode()) {
      logProxy(proxyPort);
      logActiveModel(selectedEntry.display_name, selectedEntry.id);
      printCodexCliCleanupPanel("relay-ai codex --restore");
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
async function runCodexCommand2(codexArgs, trace = false, launch = {}) {
  if (codexArgs.includes("--help") || codexArgs.includes("-h")) {
    console.log(codexHelpText());
    return 0;
  }
  if (codexArgs.includes("--restore")) {
    const removed = restoreCodexOverlay();
    if (removed.length) {
      console.log(`Restored: removed ${removed.length} relay-ai Codex overlay file(s).`);
    } else {
      console.log("Nothing to restore.");
    }
    return 0;
  }
  const codexPath = findCodexBinary();
  if (!codexPath) {
    console.error(pc6.red("\nError: codex binary not found on PATH.\n"));
    console.error("Install OpenAI Codex CLI:");
    console.error("  npm install -g @openai/codex\n");
    return 1;
  }
  const interrupted = recoverInterruptedCodexSession();
  const configOnly = codexArgs.includes("--config");
  const passthroughArgs = rejectManagedFlags(codexArgs.filter((a) => a !== "--config"));
  const agentStdout = wantsCleanAgentStdout("codex", passthroughArgs);
  setAgentStdoutMode(agentStdout);
  const debugLogPath = getCodexProxyDebugLogPath();
  if (trace && !configOnly) {
    p10.log.info(`Debug log: ${debugLogPath}`);
  }
  const isTty = Boolean(process.stdin.isTTY);
  if (launch.vertex && isVertexAnthropicRegistered()) {
    launch = { ...launch, vertex: false, launchProvider: launch.launchProvider ?? VERTEX_ANTHROPIC_PROVIDER_ID };
    if (!launch.launchModel) {
      if (!isTty) {
        console.error(pc6.red("relay-ai codex --vertex needs --model <id> outside an interactive terminal."));
        return 1;
      }
      const choice = await p10.select({
        message: "Select a Vertex AI model:",
        options: vertexAnthropicCachedModels().map((m) => ({ value: m.id, label: m.name, hint: m.id }))
      });
      if (p10.isCancel(choice)) {
        p10.cancel("Cancelled.");
        return 0;
      }
      launch.launchModel = String(choice);
    }
  } else if (launch.vertex && launch.codexLaunchMode === "mixed") {
    console.error(pc6.red("--vertex --with-native needs the Vertex provider. Add it once with: relay-ai providers add vertex-anthropic"));
    return 1;
  }
  if (launch.vertex) {
    if (!configOnly) {
      const sessionCheck = checkSessionLock(isTty);
      if (!sessionCheck.ok) {
        if (sessionCheck.reason === "non_tty") {
          console.error(pc6.red("relay-ai codex --vertex requires an interactive terminal."));
          return 1;
        }
        console.error(pc6.yellow(`Another relay-ai codex session may be running (pid ${sessionCheck.lock.pid}).`));
        console.error("Run relay-ai codex --restore to clean up, or wait for it to finish.");
        return 1;
      }
    }
    return runCodexVertexLaunch(passthroughArgs, trace);
  }
  const prefs = loadPreferences();
  if (!launch.pool) {
    const pickedPoolProvider = launch.launchProvider === FREE_POOL_PROVIDER_ID;
    const pickedPoolModel = launch.launchModel === FREE_POOL_MODEL_ID;
    if (pickedPoolProvider || pickedPoolModel && launch.launchProvider === void 0) {
      launch = { ...launch, pool: true, launchProvider: void 0, launchModel: void 0 };
    }
  }
  const explicitMixedPool = Boolean(launch.pool && launch.codexLaunchMode === "mixed");
  if (launch.pool && !explicitMixedPool) {
    const pool = parseFreePool(prefs.freePool);
    if (pool.members.length === 0) {
      console.error(pc6.red("No free pool members. Add one with: relay-ai pool add <provider-account> <model>"));
      return 1;
    }
    const fresh = pool.receipts.filter((receipt) => receiptInForce(receipt, Date.now()));
    if (fresh.length === 0) {
      console.error(pc6.red("No verified free pool members. Run: relay-ai pool verify"));
      return 1;
    }
    if (configOnly) {
      console.log("Free pool mode: " + pool.members.length + " member(s), " + fresh.length + " verified receipt(s).");
      return 0;
    }
    const poolSession = checkSessionLock(isTty);
    if (!poolSession.ok) {
      if (poolSession.reason === "non_tty") {
        console.error(pc6.red("relay-ai codex --pool requires an interactive terminal."));
        return 1;
      }
      console.error(pc6.yellow("Another relay-ai codex session may be running (pid " + poolSession.lock.pid + ")."));
      console.error("Run relay-ai codex --restore to clean up, or wait for it to finish.");
      return 1;
    }
    if (!agentStdout) codexCliIntro();
    let poolProxy = null;
    try {
      const providers = await fetchProviderCatalog();
      const health = new PoolHealthStore();
      await warnDisabledPoolMembers(providers, pool, health);
      const runtime = new CodexPoolRuntime(pool, (body, source, signal, sessionId, onSkip) => prepareCodexPoolRoutes({
        pool,
        providers,
        receipts: pool.receipts,
        body,
        source,
        signal,
        sessionId,
        health,
        onSkip
      }));
      poolProxy = await startCodexProxy([], { requireAuth: true, debug: trace, pool: runtime });
      const entry = codexPoolCatalogEntry(pool, pool.receipts);
      const poolCatalogModel = codexPoolCatalogModel(pool, pool.receipts);
      if (!entry || !poolCatalogModel) {
        console.error(pc6.red("No verified free pool member can be advertised yet. Run: relay-ai pool verify"));
        return 1;
      }
      const poolModel = {
        id: FREE_POOL_MODEL_ID,
        name: entry.display_name,
        family: "",
        brand: "",
        modelFormat: "openai",
        upstreamModelId: FREE_POOL_MODEL_ID,
        npm: "@ai-sdk/openai-compatible",
        contextWindow: entry.context_window
      };
      const poolRoute = {
        tier: "proxy",
        modelId: FREE_POOL_MODEL_ID,
        providerId: FREE_POOL_PROVIDER_ID,
        npm: "@ai-sdk/openai-compatible",
        upstreamModelId: FREE_POOL_MODEL_ID,
        apiKey: ""
      };
      const { profilePath, catalogPath } = await writeLaunchArtifacts(
        poolRoute,
        poolModel,
        entry.display_name,
        poolProxy.port,
        false,
        [],
        poolCatalogModel
      );
      writeSessionLock({
        pid: process.pid,
        startedAt: localIsoTimestamp(),
        profilePath,
        catalogPaths: [catalogPath],
        proxyPort: poolProxy.port
      });
      if (!agentStdout) {
        logProxy(poolProxy.port);
        logActiveModel(entry.display_name, FREE_POOL_MODEL_ID);
        printCodexCliCleanupPanel("relay-ai codex --restore");
        codexCliOutro(entry.display_name, entry.display_name, FREE_POOL_MODEL_ID);
        printUiUrlLast();
      }
      const childEnv = buildCodexChildEnv(poolRoute, poolProxy.port, {});
      const exitCode = await launchCodex(FREE_POOL_MODEL_ID, childEnv, passthroughArgs);
      if (trace) printTraceLog(debugLogPath);
      printCodexCleanupReminder(true);
      return exitCode;
    } catch (err) {
      console.error(pc6.red("Free pool launch failed: " + (err instanceof Error ? err.message : String(err))));
      return 1;
    } finally {
      poolProxy?.close();
      restoreCodexOverlay();
    }
  }
  const launchPlan = planLaunchWizard({
    explicit: { providerId: launch.launchProvider, modelId: launch.launchModel },
    childArgs: passthroughArgs,
    agent: "codex",
    prefs
  });
  if (launchPlan.error) {
    console.error(pc6.red(`
Error: ${launchPlan.error}
`));
    return 1;
  }
  const allowNonTty = !!(launchPlan.skip && launchPlan.target) || explicitMixedPool;
  if (!configOnly) {
    const sessionCheck = checkSessionLock(isTty || allowNonTty);
    if (!sessionCheck.ok) {
      if (sessionCheck.reason === "non_tty") {
        console.error(pc6.red(
          "relay-ai codex requires an interactive terminal (or use --provider and --model for non-interactive launch)."
        ));
        return 1;
      }
      console.error(pc6.yellow(`Another relay-ai codex session may be running (pid ${sessionCheck.lock.pid}).`));
      console.error("Run relay-ai codex --restore to clean up, or wait for it to finish.");
      return 1;
    }
  }
  if (!configOnly) {
    if (!agentStdout) codexCliIntro();
    if (interrupted.recovered && !agentStdout) {
      p10.log.warn(
        "Found leftover Codex files from an interrupted session (closed terminal, crash, or force-quit)."
      );
      p10.log.info(
        `Removed ${interrupted.removedCount ?? "those"} file(s) automatically. If anything still looks wrong: relay-ai codex --restore`
      );
    }
  }
  let catalog;
  if (agentStdout) {
    try {
      catalog = await fetchProviderCatalog({ agent: "codex" });
    } catch (err) {
      console.error(pc6.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
  } else {
    const catalogSpinner = p10.spinner();
    catalogSpinner.start("Loading your providers...");
    try {
      catalog = await fetchProviderCatalog({ agent: "codex" });
    } catch (err) {
      catalogSpinner.stop("");
      console.error(pc6.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
    catalogSpinner.stop("");
  }
  const compatible = codexCompatibleProviders(providersForPicker(catalog), "codex");
  if (compatible.length === 0) {
    if (!configOnly) {
      p10.log.warn("No Codex-compatible providers in your registry.");
      p10.log.info("Add a provider with relay-ai providers add, or sign in with relay-ai providers auth openai-oauth.");
    }
    return 0;
  }
  const additivePool = additivePoolPreferences(prefs, { force: explicitMixedPool });
  const additive = additivePool ? createAdditivePoolRuntime(additivePool, providersForPicker(catalog)) : void 0;
  if (additive && additivePool) await warnDisabledPoolMembers(providersForPicker(catalog), additivePool);
  const additivePoolRuntime = additive?.runtime;
  const additivePoolModel = additive?.catalog;
  if (additivePool && !additive && !agentStdout) {
    p10.log.warn("Relay Free Pool is enabled but has no verified member in this catalog. Run: relay-ai pool verify");
  }
  let favorites = prefs.favoriteModels ?? [];
  let mixedMode = launch.codexLaunchMode === "mixed";
  if (!configOnly && isTty && !launchPlan.skip && launch.codexLaunchMode === void 0) {
    const selectedLaunchMode = await pickCodexLaunchMode();
    if (!selectedLaunchMode) return 0;
    mixedMode = selectedLaunchMode === "mixed";
  }
  let favoritesActive = favorites.length > 0 && !launchPlan.skip && !mixedMode;
  const favoritesPickable = favorites.length > 0 && !launchPlan.skip;
  if (favoritesActive && !configOnly) {
    p10.log.info(
      `Favorites mode active \u2014 Codex picker will show ${favorites.length + 1} models (1 starting + ${favorites.length} favorites).`
    );
    p10.log.info("Edit with `relay-ai models`.");
  }
  let startOnPool = explicitMixedPool;
  let activeProvider = compatible.find((lp) => lp.id === prefs.lastCodexProvider) ?? compatible[0];
  let selectedModel = activeProvider.models.find((m) => m.id === prefs.lastCodexModel) ?? activeProvider.models[0];
  if (startOnPool) {
  } else if (!configOnly && launchPlan.skip && launchPlan.target) {
    const resolved = findProviderAndModel(compatible, launchPlan.target);
    if (!resolved) {
      p10.log.error(
        `Provider/model not found: ${launchPlan.target.providerId} / ${launchPlan.target.modelId}`
      );
      return 1;
    }
    activeProvider = resolved.provider;
    selectedModel = resolved.model;
    if (!agentStdout) {
      p10.log.step(`Using ${selectedModel.customDisplayName || selectedModel.name || selectedModel.id} (${activeProvider.name})`);
    }
  } else if (!configOnly) {
    let currentInitialProvider = prefs.lastCodexProvider && compatible.some((o) => o.id === prefs.lastCodexProvider) ? prefs.lastCodexProvider : compatible[0].id;
    while (true) {
      const pickedProvider = await pickCodexProvider(compatible, prefs, favoritesPickable, currentInitialProvider, Boolean(additive));
      if (!pickedProvider) return 0;
      if (pickedProvider === "__pool__") {
        if (!mixedMode && !favoritesActive) {
          return runCodexCommand2(codexArgs, trace, { ...launch, pool: true });
        }
        startOnPool = true;
        break;
      }
      if (pickedProvider === "__favorites__") {
        const favoriteStart = await pickFavoriteStartModel(
          compatible,
          favorites,
          "codex",
          prefs,
          async () => {
            const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: "codex" })), "codex");
            for (const lp of compatible) {
              const loaded = fresh.find((f) => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          },
          (provider) => ({ ...provider, models: routableModelsForProvider(provider, "codex") })
        );
        if (favoriteStart === "back") {
          currentInitialProvider = "__favorites__";
          continue;
        }
        if (!favoriteStart) {
          p10.log.warn("No saved Codex favorites are currently available.");
          return 0;
        }
        activeProvider = favoriteStart.provider;
        selectedModel = favoriteStart.model;
        break;
      } else {
        activeProvider = pickedProvider;
        const pickerProvider = activeProvider;
        const pickedModelResult = await pickCodexModel(activeProvider, prefs, pickerRefresh(pickerProvider, async () => codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: "codex" })), "codex").find((lp) => lp.id === pickerProvider.id)));
        if (pickedModelResult === "back") {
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
    favorites = activeProvider.models.map((model) => ({ providerId: activeProvider.id, modelId: model.id }));
    favoritesActive = !mixedMode;
  }
  let resolvedFavorites = [];
  let providersById = /* @__PURE__ */ new Map();
  if (favoritesActive) {
    const res = await resolveCodexFavorites(
      startOnPool ? void 0 : activeProvider,
      startOnPool ? void 0 : selectedModel,
      compatible,
      favorites,
      "codex",
      !startOnPool && activeProvider.launchAllModels ? MAX_MODEL_CATALOG : void 0
    );
    resolvedFavorites = res.resolvedFavorites;
    providersById = res.providersById;
  }
  if (startOnPool && !mixedMode && resolvedFavorites.length === 0) {
    if (!agentStdout) p10.log.warn("None of your Codex favorites are available right now. Starting on the Relay Free Pool alone.");
    return runCodexCommand2(codexArgs, trace, { ...launch, pool: true });
  }
  const poolStart = startOnPool ? additivePoolModel : void 0;
  if (startOnPool && !poolStart) {
    console.error(pc6.red("No verified free pool member can be advertised yet. Run: relay-ai pool verify"));
    return 1;
  }
  const apiKey = startOnPool ? "" : await resolveLocalProviderApiKey(activeProvider) ?? "";
  if (!apiKey && !startOnPool) {
    if (!configOnly) {
      p10.log.error(`No credential for ${activeProvider.name}. Run relay-ai providers auth ${activeProvider.id} or add an API key.`);
    }
    return 1;
  }
  const route = startOnPool ? {
    tier: "proxy",
    modelId: FREE_POOL_MODEL_ID,
    providerId: FREE_POOL_PROVIDER_ID,
    npm: "@ai-sdk/openai-compatible",
    upstreamModelId: FREE_POOL_MODEL_ID,
    apiKey: ""
  } : resolveCodexRoute(activeProvider, selectedModel, apiKey);
  let cloudCodeBackend = null;
  let cloudCodeBackendFav = null;
  let mixedPlan = null;
  if (mixedMode) {
    try {
      const version = runCodexCommandSync(codexPath, ["--version"]).stdout.trim();
      const mixedModels = await resolveCodexMixedModels({
        activeProvider,
        selectedModel: startOnPool ? void 0 : selectedModel,
        compatible,
        generalFavorites: favorites,
        allProviderModels: !startOnPool && activeProvider.launchAllModels,
        subagentFavorites: prefs.codexSubagentModels ?? []
      });
      assertConfiguredCodexSubagentsResolved(prefs.codexSubagentModels ?? [], mixedModels);
      const multiAgentV2Supported = mixedModels.subagents.length === 0 || supportsMultiAgentV2(codexPath);
      if (!multiAgentV2Supported) {
        throw new Error("This Codex CLI does not support multi_agent_v2, which is required for the configured Codex SubAgent");
      }
      const nativeCatalog = await captureNativeCodexCatalog({ target: "cli", binaryPath: codexPath, codexVersion: version });
      const preparedRoutes = await prepareCodexMixedRelayRoutes(mixedModels, trace);
      cloudCodeBackend = preparedRoutes.cloudCodeBackend;
      mixedPlan = buildCodexMixedLaunchPlan({
        nativeCatalog,
        models: mixedModels,
        relayRoutes: preparedRoutes.routes,
        multiAgentV2Supported,
        startSlug: startOnPool ? FREE_POOL_MODEL_ID : void 0
      });
    } catch (err) {
      cloudCodeBackend?.handle.close();
      cloudCodeBackend = null;
      console.error(pc6.red(`
Mixed Codex mode is unavailable: ${err instanceof Error ? err.message : err}`));
      console.error("Use relay-ai codex --relay-only to continue with Relay models.");
      return 1;
    }
  }
  let proxyHandle = null;
  try {
    let proxyPort;
    if (mixedPlan) {
      proxyHandle = await startCodexProxy(mixedPlan.relayRoutes, {
        requireAuth: false,
        debug: trace,
        pool: additivePoolRuntime,
        mixedNative: {
          nativeModelIds: mixedPlan.nativeModelIds,
          subagentRouteModelId: mixedPlan.subagentRouteModelId,
          capability: mixedPlan.capability,
          nativePayloadRelayModel: mixedPlan.nativePayloadRelayModel
        }
      });
      proxyPort = proxyHandle.port;
    } else if (favoritesActive && resolvedFavorites.length > 0) {
      const needsBackend = (r) => {
        const m = r.model;
        const prov = providersById.get(r.providerId);
        return needsCloudCodeBackend(m, prov?.authType);
      };
      const backendResolved = resolvedFavorites.filter(needsBackend);
      const regularResolved = resolvedFavorites.filter((r) => !needsBackend(r));
      let backendCodexRoutes = [];
      if (backendResolved.length > 0) {
        const partitioned = await partitionAndStartCloudCodeBackend(
          backendResolved.map((r) => {
            const provider = providersById.get(r.providerId);
            return {
              providerId: r.providerId,
              model: r.model,
              apiKey: r.apiKey,
              oauthAccountId: provider?.oauthAccountId,
              providerData: provider?.providerData ?? {}
            };
          }),
          (cr, backend, original) => ({
            // Same slug the favorites catalog lists; cr.aliasId is only the backend's name for it.
            modelId: codexCliFavoritesSlug(original.providerId, original.model.id),
            npm: "@ai-sdk/anthropic",
            apiKey: backend.token,
            baseURL: `http://127.0.0.1:${backend.port}`,
            upstreamModelId: cr.aliasId,
            providerId: cr.providerId ?? original.providerId,
            authType: "oauth",
            oauthAccountId: original.oauthAccountId,
            providerData: original.providerData,
            contextWindow: cr.contextWindow
          }),
          trace
        );
        cloudCodeBackendFav = partitioned.backend;
        backendCodexRoutes = partitioned.backendItems;
      }
      const regularRoutes = buildCodexProxyRoutesFromResolved(regularResolved, providersById);
      const allRoutes = [...backendCodexRoutes, ...regularRoutes];
      proxyHandle = await startCodexProxy(allRoutes, { requireAuth: true, debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else if (route.tier === "cloud-code") {
      const providerData = activeProvider.providerData ?? {};
      const { proxyRoute: cloudRoute, backend } = await buildSingleModelCloudCodeRoute(
        selectedModel,
        apiKey,
        route.providerId,
        providerData,
        trace
      );
      cloudCodeBackend = backend;
      proxyHandle = await startCodexProxy([{
        modelId: cloudRoute.aliasId,
        npm: "@ai-sdk/anthropic",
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
        reasoningEffortConflict: route.reasoningEffortConflict
      }], { debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else if (route.authType === "oauth" && selectedModel.modelFormat === "anthropic") {
      const providerData = activeProvider.providerData ?? {};
      const { proxyRoute: oauthRoute, backend } = await buildSingleModelCloudCodeRoute(
        selectedModel,
        apiKey,
        route.providerId,
        providerData,
        trace
      );
      cloudCodeBackend = backend;
      proxyHandle = await startCodexProxy([{
        modelId: oauthRoute.aliasId,
        npm: "@ai-sdk/anthropic",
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
        reasoningEffortConflict: route.reasoningEffortConflict
      }], { debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else if (route.tier === "proxy") {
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
        refreshToken: route.refreshToken
      }], { debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    }
    const startingFavorite = resolvedFavorites.find(
      (r) => r.providerId === activeProvider.id && r.model.id === selectedModel.id
    ) ?? resolvedFavorites[0];
    const servedPoolModel = additivePoolModel && proxyPort ? additivePoolModel : void 0;
    const poolCatalogModels = servedPoolModel ? [servedPoolModel] : [];
    const { profilePath, catalogPath } = mixedPlan && proxyPort ? await writeMixedLaunchArtifacts(mixedPlan, proxyPort, poolCatalogModels) : favoritesActive && resolvedFavorites.length > 0 && proxyPort && startingFavorite ? await writeFavoritesLaunchArtifacts(resolvedFavorites, startingFavorite, proxyPort, poolCatalogModels, poolStart) : await writeLaunchArtifacts(
      route,
      selectedModel,
      activeProvider.name,
      proxyPort,
      servedPoolModel ? false : void 0,
      poolCatalogModels
    );
    writeSessionLock({
      pid: process.pid,
      startedAt: localIsoTimestamp(),
      profilePath,
      catalogPaths: [catalogPath],
      proxyPort
    });
    if (configOnly) {
      const home = process.env["HOME"] ?? "";
      const shortenPath = (p17) => home ? p17.replace(home, "~") : p17;
      console.log("");
      console.log(pc6.bold(pc6.cyan("  CONFIG PREVIEW \u2014 relay-ai codex")));
      console.log("");
      if (mixedPlan) {
        console.log(`  ${pc6.bold("Mode:")}     Native + Relay mixed catalog`);
        console.log(`  ${pc6.bold("Native:")}   ${mixedPlan.nativeModelIds.size} native Codex models`);
        console.log(`  ${pc6.bold("Relay:")}    ${mixedPlan.relayRoutes.length} Relay routes (${mixedPlan.subagentModelCount} Codex SubAgent model)`);
      } else if (favoritesActive && resolvedFavorites.length > 0) {
        console.log(`  ${pc6.bold("Mode:")}     Favorites Catalog (${resolvedFavorites.length} model${resolvedFavorites.length !== 1 ? "s" : ""})`);
        console.log("");
        console.log(`  ${pc6.bold("Models:")}`);
        for (const r of resolvedFavorites) {
          console.log(`    ${pc6.cyan(r.model.id)}  ${pc6.dim(`(${r.providerName})`)}`);
        }
      } else {
        console.log(`  ${pc6.bold("Mode:")}     Single model`);
        console.log(`  ${pc6.bold("Provider:")} ${activeProvider.name}`);
        console.log(`  ${pc6.bold("Model:")}    ${selectedModel.id}`);
      }
      if (servedPoolModel) {
        console.log(`  ${pc6.bold("Pool:")}     ${servedPoolModel.display_name} (${servedPoolModel.slug}, ${servedPoolModel.context_window} ctx)`);
      }
      console.log("");
      console.log(`  ${pc6.bold("Files written:")}`);
      console.log(`    ${pc6.dim(shortenPath(profilePath))}`);
      console.log(`    ${pc6.dim(shortenPath(catalogPath))}`);
      console.log("");
      console.log(pc6.dim("  No Codex process was started."));
      console.log(pc6.dim("  Run ") + pc6.cyan("relay-ai codex") + pc6.dim(" to launch."));
      console.log("");
      restoreCodexOverlay();
      return 0;
    }
    if (!startOnPool) recordLaunchSelection("codex", activeProvider.id, selectedModel.id, prefs);
    const modelLabel = poolStart ? poolStart.display_name : formatCodexModelLabel(selectedModel);
    const launchProviderName = poolStart ? "Relay Free Pool" : activeProvider.name;
    if (!agentStdout) {
      if ((route.tier === "proxy" || route.tier === "cloud-code") && proxyPort) {
        logProxy(proxyPort);
      }
    }
    const favoritesLaunch = favoritesActive && resolvedFavorites.length > 0;
    const launchModelId = poolStart ? FREE_POOL_MODEL_ID : favoritesLaunch ? codexCliFavoritesSlug(activeProvider.id, selectedModel.id) : mixedPlan?.selectedSlug ?? selectedModel.id;
    if (!agentStdout) {
      logActiveModel(modelLabel, launchModelId);
      printCodexCliCleanupPanel("relay-ai codex --restore");
      codexCliOutro(launchProviderName, modelLabel, launchModelId);
      printUiUrlLast();
    }
    const dummyRoute = {
      tier: "proxy",
      modelId: launchModelId,
      providerId: "relay-ai-proxy",
      npm: selectedModel.npm ?? "@ai-sdk/openai-compatible",
      upstreamModelId: selectedModel.upstreamModelId || selectedModel.id,
      apiKey: ""
    };
    const childEnv = buildCodexChildEnv(
      favoritesLaunch || route.tier === "cloud-code" ? dummyRoute : route,
      proxyPort,
      { mixedNative: !!mixedPlan }
    );
    const hadProxy = (!!mixedPlan || route.tier === "proxy" || route.tier === "cloud-code" || favoritesLaunch) && !!proxyPort;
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

// src/gemini.ts
import pc7 from "picocolors";
import * as p12 from "@clack/prompts";

// src/gemini/launch.ts
import { spawn as spawn4 } from "child_process";
import { existsSync as existsSync7, mkdirSync as mkdirSync4, mkdtempSync, rmSync as rmSync3, writeFileSync as writeFileSync5 } from "fs";
import { homedir as homedir7, tmpdir } from "os";
import { join as join10 } from "path";
var isWindows4 = process.platform === "win32";
var GEMINI_API_KEY_AUTH_TYPE = "gemini-api-key";
var GEMINI_FALLBACK_PATHS = isWindows4 ? [
  join10(process.env["APPDATA"] ?? homedir7(), "npm", "gemini.cmd"),
  join10(process.env["APPDATA"] ?? homedir7(), "npm", "gemini")
] : [
  join10(homedir7(), ".local", "bin", "gemini"),
  join10(homedir7(), ".npm", "bin", "gemini"),
  "/usr/local/bin/gemini",
  "/opt/homebrew/bin/gemini"
];
function findGeminiBinary() {
  const override = getAppPathOverride("gemini");
  if (override) return existsSync7(override) ? override : null;
  return findBinaryOnPath("gemini", GEMINI_FALLBACK_PATHS);
}
function buildGeminiChildEnv(proxyPort, proxyToken) {
  const env = { ...process.env };
  delete env["GOOGLE_GEMINI_BASE_URL"];
  delete env["GEMINI_API_KEY"];
  delete env["GOOGLE_API_KEY"];
  delete env["GOOGLE_GENAI_API_KEY"];
  env["GOOGLE_GEMINI_BASE_URL"] = `http://127.0.0.1:${proxyPort}`;
  env["GEMINI_API_KEY"] = proxyToken;
  env["GEMINI_DEFAULT_AUTH_TYPE"] = GEMINI_API_KEY_AUTH_TYPE;
  return env;
}
function createGeminiCliHomeOverlay() {
  const cliHome = mkdtempSync(join10(tmpdir(), "relay-ai-gemini-"));
  const settings = {
    security: {
      auth: {
        selectedType: GEMINI_API_KEY_AUTH_TYPE
      }
    }
  };
  const geminiDir = join10(cliHome, ".gemini");
  mkdirSync4(geminiDir);
  writeFileSync5(join10(geminiDir, "settings.json"), `${JSON.stringify(settings, null, 2)}
`, {
    encoding: "utf8",
    mode: 384
  });
  return cliHome;
}
function prepareGeminiChildEnv(proxyPort, proxyToken) {
  const cliHome = createGeminiCliHomeOverlay();
  const env = buildGeminiChildEnv(proxyPort, proxyToken);
  env["GEMINI_CLI_HOME"] = cliHome;
  return {
    env,
    cleanup: () => {
      try {
        rmSync3(cliHome, { recursive: true, force: true });
      } catch {
      }
    }
  };
}
function launchGemini(geminiPath, modelId, env, extraArgs) {
  printUiUrlLast();
  return new Promise((resolve2) => {
    const args = ["-m", modelId, ...extraArgs];
    const child = spawn4(geminiPath, args, {
      stdio: "inherit",
      env,
      shell: isWindows4
    });
    const onSigInt = () => child.kill("SIGINT");
    const onSigTerm = () => child.kill("SIGTERM");
    process.once("SIGINT", onSigInt);
    process.once("SIGTERM", onSigTerm);
    const done = (code) => {
      process.off("SIGINT", onSigInt);
      process.off("SIGTERM", onSigTerm);
      resolve2(code);
    };
    child.on("error", () => done(1));
    child.on("exit", (code) => done(code ?? 0));
  });
}

// src/gemini/prompts.ts
import * as p11 from "@clack/prompts";
async function pickGeminiProvider(providers, prefs, hasFavorites = false, initialProviderId) {
  if (providers.length === 0 && !hasFavorites) return null;
  const options = providers.map((lp) => providerSelectOption(lp));
  if (hasFavorites) {
    options.unshift({
      value: "__favorites__",
      label: "\u2B50 Favorites Catalog",
      hint: `${prefs.favoriteModels?.length ?? 0} saved favorites`
    });
  }
  const initial = initialProviderId && options.some((o) => o.value === initialProviderId) ? initialProviderId : prefs.lastGeminiProvider && options.some((o) => o.value === prefs.lastGeminiProvider) ? prefs.lastGeminiProvider : options[0].value;
  const chosen = await p11.select({
    message: "Which provider for Gemini CLI?",
    options,
    initialValue: initial
  });
  if (p11.isCancel(chosen)) {
    p11.cancel("Cancelled.");
    return null;
  }
  if (chosen === "__favorites__") return "__favorites__";
  return providers.find((lp) => lp.id === chosen) ?? null;
}
async function pickGeminiModel(provider, prefs, refresh) {
  return pickProviderModel(provider, prefs, { message: `Model for ${provider.name}?`, maxRecent: 3, refresh, allowAllModels: true });
}
function rejectGeminiManagedFlags(geminiArgs) {
  const blocked = /* @__PURE__ */ new Set(["--provider", "--model", "-m", "--trace"]);
  const takesValue = /* @__PURE__ */ new Set(["--provider", "--model", "-m"]);
  const out = [];
  for (let i = 0; i < geminiArgs.length; i++) {
    const arg = geminiArgs[i];
    if (blocked.has(arg)) {
      if (takesValue.has(arg)) i++;
      continue;
    }
    if (arg.startsWith("--model=") || arg.startsWith("--provider=") || arg.startsWith("-m=")) continue;
    out.push(arg);
  }
  return out;
}

// src/gemini-proxy.ts
import { createServer as createServer2 } from "http";
import { randomUUID as randomUUID2 } from "crypto";
import { streamText, tool, jsonSchema } from "ai";
function mapFinishReason(reason) {
  if (reason === "stop" || reason === "tool-calls") return "STOP";
  if (reason === "length") return "MAX_TOKENS";
  if (reason === "content-filter") return "SAFETY";
  return "OTHER";
}
function lookupGeminiRoute(routes, requestedModel) {
  const ids = [requestedModel, ...routeLookupIds(requestedModel)];
  const slashIdx = requestedModel.indexOf("/");
  if (slashIdx >= 0) {
    const after = requestedModel.slice(slashIdx + 1);
    ids.push(after, ...routeLookupIds(after));
  }
  const doubleUnderscore = requestedModel.indexOf("__");
  if (doubleUnderscore >= 0) {
    const after = requestedModel.slice(doubleUnderscore + 2);
    ids.push(after, ...routeLookupIds(after));
  }
  const uniqueIds = [...new Set(ids)];
  for (const id of uniqueIds) {
    const route = routes.find((r) => r.aliasId === id || r.realModelId === id);
    if (route) return route;
  }
  return void 0;
}
function mergeConsecutiveMessages(messages) {
  const merged = [];
  for (const msg of messages) {
    if (merged.length === 0) {
      merged.push(msg);
      continue;
    }
    const last = merged[merged.length - 1];
    if (last.role === msg.role) {
      const lastContent = Array.isArray(last.content) ? last.content : [{ type: "text", text: last.content }];
      const nextContent = Array.isArray(msg.content) ? msg.content : [{ type: "text", text: msg.content }];
      last.content = [...lastContent, ...nextContent];
    } else {
      merged.push(msg);
    }
  }
  return merged;
}
function stripGeminiIdentity(text7) {
  return text7.replace(/You are Gemini CLI[\s\S]*?(?=\n\n|$)/gi, "").replace(/I'm Gemini CLI[\s\S]*?(?=\n\n|$)/gi, "").replace(/Gemini CLI/gi, "AI CLI");
}
function translateGeminiRequest(body, options = {}) {
  let system;
  if (body.systemInstruction?.parts) {
    const rawSystem = body.systemInstruction.parts.map((p17) => p17.text || "").join("\n");
    system = stripGeminiIdentity(rawSystem).trim();
  }
  const messages = [];
  const nameToIdList = /* @__PURE__ */ new Map();
  const contents = body.contents || [];
  for (const turn of contents) {
    const role2 = turn.role === "model" ? "assistant" : "user";
    const parts = [];
    const toolResults = [];
    const turnParts = turn.parts || [];
    for (const p17 of turnParts) {
      if (p17.text !== void 0) {
        const text7 = stripGeminiIdentity(p17.text);
        if (text7.includes("<thinking>")) {
          const tokens = text7.split(/<thinking>([\s\S]*?)<\/thinking>/);
          for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i].trim();
            if (!token) continue;
            parts.push({ type: i % 2 === 1 ? "reasoning" : "text", text: token });
          }
        } else {
          parts.push({ type: "text", text: text7 });
        }
      } else if (p17.inlineData) {
        parts.push({
          type: "file",
          data: Buffer.from(p17.inlineData.data, "base64"),
          mediaType: p17.inlineData.mimeType
        });
      } else if (p17.functionCall) {
        const id = "call_" + randomUUID2().replace(/-/g, "");
        const name = p17.functionCall.name;
        if (!nameToIdList.has(name)) nameToIdList.set(name, []);
        nameToIdList.get(name).push(id);
        parts.push({
          type: "tool-call",
          toolCallId: id,
          toolName: name,
          input: p17.functionCall.args || {}
        });
      } else if (p17.functionResponse) {
        const name = p17.functionResponse.name;
        const idList = nameToIdList.get(name) || [];
        const id = idList.shift() || "call_" + randomUUID2().replace(/-/g, "");
        toolResults.push({
          type: "tool-result",
          toolCallId: id,
          toolName: name,
          output: {
            type: "text",
            value: typeof p17.functionResponse.response === "string" ? p17.functionResponse.response : JSON.stringify(p17.functionResponse.response || {})
          }
        });
      }
    }
    if (toolResults.length > 0) {
      messages.push({
        role: "tool",
        content: toolResults
      });
    }
    if (parts.length > 0) {
      messages.push({
        role: role2,
        content: parts
      });
    }
  }
  const mergedMessages = mergeConsecutiveMessages(messages);
  let tools;
  if (body.tools) {
    tools = {};
    let toolCount = 0;
    for (const t of body.tools) {
      if (t.functionDeclarations) {
        for (const fd of t.functionDeclarations) {
          if (options.maxTools !== void 0 && toolCount >= options.maxTools) break;
          tools[fd.name] = tool({
            description: fd.description || "",
            inputSchema: jsonSchema(
              normalizeToolSchemaForNpm(fd.parameters || { type: "object", properties: {} }, "@ai-sdk/google")
            )
          });
          toolCount++;
        }
      }
    }
  }
  let toolChoice;
  const mode = body.toolConfig?.functionCallingConfig?.mode;
  if (mode === "ANY") {
    toolChoice = "required";
  } else if (mode === "AUTO") {
    toolChoice = "auto";
  }
  const generationConfig = body.generationConfig || {};
  let responseFormat;
  if (generationConfig.responseMimeType === "application/json") {
    responseFormat = { type: "json" };
  }
  return {
    instructions: system,
    messages: mergedMessages,
    tools: tools && Object.keys(tools).length > 0 ? tools : void 0,
    toolChoice,
    maxOutputTokens: generationConfig.maxOutputTokens,
    temperature: generationConfig.temperature,
    responseFormat,
    headers: options.requestHeaders
  };
}
async function startGeminiProxy(routes, debug = false) {
  const proxyToken = randomUUID2();
  silenceSdkWarnings();
  if (routes.length === 0) {
    return Promise.reject(new Error("Gemini proxy requires at least one route"));
  }
  const defaultRoute = routes[0];
  const models = /* @__PURE__ */ new Map();
  const plog = debug ? makeTraceLogger(getGeminiProxyDebugLogPath()) : () => {
  };
  const onRejection = (reason) => {
    plog(`Unhandled Rejection: ${reason instanceof Error ? reason.stack || reason.message : String(reason)}`);
  };
  const onException = (error) => {
    plog(`Uncaught Exception: ${error.stack || error.message}`);
  };
  const getOrInitModel = async (route, sessionId) => {
    if (route.providerId === RELAY_POOL_PROVIDER_ID) {
      return createRelayPoolModel({ ...sessionId ? { sessionId } : {}, ignoreEnabled: true });
    }
    const cacheKey = `${route.aliasId}\0${sessionId ?? ""}`;
    let m = models.get(cacheKey);
    if (!m) {
      m = await createLanguageModel({
        npm: route.npm || "@ai-sdk/openai-compatible",
        modelId: route.realModelId,
        apiKey: route.apiKey,
        baseURL: route.baseURL,
        providerId: route.providerId ?? route.aliasId,
        authType: route.authType,
        oauthAccountId: route.oauthAccountId,
        providerData: route.providerData,
        headers: route.headers,
        ...sessionId ? { sessionId } : {},
        refreshToken: route.refreshToken,
        onTokenRefreshed: (refreshed) => {
          route.apiKey = refreshed;
        }
      });
      models.set(cacheKey, m);
    }
    return m;
  };
  const formatGeminiModel = (route) => ({
    name: `models/${route.aliasId}`,
    version: "1.0",
    displayName: route.displayName,
    description: "Registry model routed through relay-ai proxy",
    inputTokenLimit: route.contextWindow || 1e6,
    outputTokenLimit: 8192,
    supportedGenerationMethods: ["generateContent", "streamGenerateContent"]
  });
  let sessionRouteOverride = void 0;
  const server = createServer2(async (req, res) => {
    let poolRequest = false;
    try {
      const url = req.url ?? "";
      plog(`${req.method} ${url}`);
      if (req.method === "GET" && (url.endsWith("/models") || url.includes("/models?"))) {
        plog("GET models list");
        res.writeHead(200, { "Content-Type": "application/json" });
        const payload = JSON.stringify({
          models: routes.map(formatGeminiModel)
        });
        plog(`Response: ${payload}`);
        res.end(payload);
        return;
      }
      if (req.method === "GET" && url.includes("/models/")) {
        const modelMatch = url.match(/\/models\/([^?]+)/);
        if (modelMatch) {
          const modelId = decodeURIComponent(modelMatch[1]);
          const route = lookupGeminiRoute(routes, modelId) ?? defaultRoute;
          plog(`GET model details: ${modelId} -> mapped to route ${route.aliasId}`);
          res.writeHead(200, { "Content-Type": "application/json" });
          const payload = JSON.stringify(formatGeminiModel(route));
          plog(`Response: ${payload}`);
          res.end(payload);
          return;
        }
      }
      if (req.method === "POST" && url.includes(":")) {
        const isStream = url.includes("streamGenerateContent");
        const rawBody = await readBody(req);
        plog(`Request body:
${rawBody}`);
        let body;
        try {
          body = JSON.parse(rawBody);
        } catch {
          plog("Error: Invalid JSON body");
          res.writeHead(400);
          res.end("Invalid JSON");
          return;
        }
        const modelMatch = url.match(/\/models\/([^:]+)/);
        const requestedModel = modelMatch ? decodeURIComponent(modelMatch[1]) : defaultRoute.aliasId;
        const lastUserTurn = findLastUserTurn(body.contents || []);
        const modelCommand = parseModelCommand(lastUserTurn);
        if (modelCommand !== null) {
          if (modelCommand === "") {
            const current = sessionRouteOverride ?? (lookupGeminiRoute(routes, requestedModel) ?? defaultRoute);
            const availableList = routes.map((r) => `  - ${r.aliasId} (${r.displayName})`).join("\n");
            const exampleId = routes.length > 1 ? routes[1].aliasId : routes[0]?.aliasId ?? "deepseek-v4";
            const text7 = `Current model: ${current.displayName} (${current.aliasId})

Available models:
${availableList}

\u{1F4A1} To switch models, type: .model <id>
Example: .model ${exampleId}`;
            sendMockGeminiResponse(res, text7, isStream, current.aliasId);
            return;
          }
          const targetRoute = lookupGeminiRoute(routes, modelCommand);
          if (targetRoute) {
            sessionRouteOverride = targetRoute;
            plog(`.model switch: ${targetRoute.aliasId} (${targetRoute.realModelId})`);
            sendMockGeminiResponse(res, `\u2705 Switched model to ${targetRoute.displayName} (${targetRoute.aliasId})`, isStream, targetRoute.aliasId);
          } else {
            const available = routes.map((r) => r.aliasId).join(", ");
            sendMockGeminiResponse(res, `\u274C Model '${modelCommand}' not found.

Available: ${available}`, isStream);
          }
          return;
        }
        const route = sessionRouteOverride ?? (lookupGeminiRoute(routes, requestedModel) ?? defaultRoute);
        plog(`Route selected: ${route.aliasId} (upstream model: ${route.realModelId})`);
        body.contents = sanitizeModelSwitchTurns(body.contents || []);
        const conversationId = extractConversationId(req.headers, body);
        const languageModel = await getOrInitModel(route, conversationId);
        const isPoolRoute = route.providerId === RELAY_POOL_PROVIDER_ID;
        poolRequest = isPoolRoute;
        const requestHeaders = isPoolRoute ? void 0 : openCodeGoHeaders(
          route.providerId,
          route.baseURL,
          conversationId,
          route.headers
        );
        const translated = translateGeminiRequest(body, {
          maxTools: isPoolRoute ? void 0 : maxToolsForNpm(route.npm),
          ...requestHeaders ? { requestHeaders } : {}
        });
        const params = isPoolRoute ? translated : applyClaudeCodeOAuthIdentity(
          { ...route, upstreamModelId: route.realModelId },
          translated
        );
        if (!isPoolRoute) {
          const requestedThinkingLevel = typeof body?.generationConfig?.thinkingConfig?.thinkingLevel === "string" ? body.generationConfig.thinkingConfig.thinkingLevel.trim().toLowerCase() : "high";
          params.providerOptions = deepMergeProviderOptions(
            params.providerOptions,
            deepMergeProviderOptions(
              thinkingProviderOptions(route.npm || "@ai-sdk/openai-compatible"),
              effortProviderOptions(route.npm || "@ai-sdk/openai-compatible", requestedThinkingLevel || "high", route.realModelId, route)
            )
          );
        }
        plog(`Translated SDK params:
${JSON.stringify(params, null, 2)}`);
        const abort = new AbortController();
        res.once("close", () => {
          if (!res.writableFinished) abort.abort();
        });
        if (isStream) {
          const ensureSseHeaders = () => {
            if (!res.headersSent) {
              res.writeHead(200, {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache",
                "Connection": "keep-alive"
              });
            }
          };
          const writeSseChunk = (payload) => {
            ensureSseHeaders();
            res.write(`data: ${JSON.stringify(payload)}

`);
          };
          if (!isPoolRoute) ensureSseHeaders();
          plog("Starting streamText...");
          const { stream } = streamText({
            model: languageModel,
            abortSignal: abort.signal,
            ...params
          });
          const toolCallBuffers = /* @__PURE__ */ new Map();
          let isThinking = false;
          for await (const part of stream) {
            const p17 = part;
            plog(`Stream chunk type: ${p17.type}`);
            if (isThinking && (p17.type === "tool-input-start" || p17.type === "tool-call" || p17.type === "finish")) {
              isThinking = false;
              const chunk = {
                candidates: [{ content: { role: "model", parts: [{ text: `
</thinking>

` }] } }],
                modelVersion: route.aliasId
              };
              writeSseChunk(chunk);
            }
            if (p17.type === "reasoning") {
              let text7 = p17.textDelta ?? p17.text ?? "";
              if (!isThinking) {
                isThinking = true;
                text7 = `<thinking>
` + text7;
              }
              const chunk = {
                candidates: [{ content: { role: "model", parts: [{ text: text7 }] } }],
                modelVersion: route.aliasId
              };
              writeSseChunk(chunk);
            } else if (p17.type === "text-delta") {
              let text7 = p17.textDelta ?? p17.text ?? "";
              if (isThinking) {
                isThinking = false;
                text7 = `
</thinking>

` + text7;
              }
              const chunk = {
                candidates: [{
                  content: {
                    role: "model",
                    parts: [{ text: text7 }]
                  }
                }],
                modelVersion: route.aliasId
              };
              plog(`Streaming text delta: ${p17.textDelta}`);
              writeSseChunk(chunk);
            } else if (p17.type === "tool-input-start") {
              toolCallBuffers.set(p17.toolCallId, { name: p17.toolName, json: "" });
            } else if (p17.type === "tool-input-delta") {
              const buf = toolCallBuffers.get(p17.toolCallId);
              if (buf) buf.json += p17.delta;
            } else if (p17.type === "tool-call") {
              const buf = toolCallBuffers.get(p17.toolCallId);
              const args = buf ? JSON.parse(buf.json || "{}") : p17.input || {};
              const name = buf ? buf.name : p17.toolName;
              plog(`Streaming tool call: ${name} with args: ${JSON.stringify(args)}`);
              const chunk = {
                candidates: [{
                  content: {
                    role: "model",
                    parts: [{
                      functionCall: { name, args }
                    }]
                  }
                }],
                modelVersion: route.aliasId
              };
              writeSseChunk(chunk);
            } else if (p17.type === "finish") {
              const chunk = {
                candidates: [{
                  finishReason: mapFinishReason(p17.finishReason ?? "")
                }],
                usageMetadata: {
                  promptTokenCount: p17.totalUsage?.inputTokens || 0,
                  candidatesTokenCount: p17.totalUsage?.outputTokens || 0
                },
                modelVersion: route.aliasId
              };
              plog(`Stream finish. Reason: ${p17.finishReason}`);
              writeSseChunk(chunk);
            }
          }
          ensureSseHeaders();
          res.end();
          plog("Stream ended.");
        } else {
          plog("Starting generateText...");
          const result = await generateTextStreamingIfRequired({
            model: languageModel,
            abortSignal: abort.signal,
            ...params
          });
          plog("generateText finished.");
          const parts = [];
          if (result.reasoning) {
            parts.push({ text: `<thinking>
${result.reasoning}
</thinking>

` });
          }
          if (result.text) {
            parts.push({ text: result.text });
          }
          if (result.toolCalls?.length) {
            for (const tc of result.toolCalls) {
              parts.push({
                functionCall: { name: tc.toolName, args: tc.input }
              });
            }
          }
          const response = {
            candidates: [{
              content: {
                role: "model",
                parts
              },
              finishReason: mapFinishReason(result.finishReason ?? "")
            }],
            usageMetadata: {
              promptTokenCount: result.usage?.inputTokens || 0,
              candidatesTokenCount: result.usage?.outputTokens || 0
            },
            modelVersion: route.aliasId
          };
          plog(`Response:
${JSON.stringify(response, null, 2)}`);
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(response));
        }
        return;
      }
      plog(`404 Not Found: ${url}`);
      res.writeHead(404);
      res.end("Not Found");
    } catch (err) {
      plog(`Error handling request: ${err instanceof Error ? err.stack || err.message : String(err)}`);
      const errMsg = formatUpstreamError(err);
      if (debug) {
        console.error(`[Gemini Proxy] ${errMsg}`);
      }
      if (res.destroyed || res.writableEnded) return;
      if (!res.headersSent) {
        if (poolRequest) {
          sendJson(res, 502, { error: { code: 502, message: errMsg, status: "UNAVAILABLE" } });
        } else {
          sendMockGeminiResponse(res, `\u26A0 ${errMsg}`, req.url?.includes("streamGenerateContent") ?? false);
        }
      } else {
        try {
          writeGeminiStreamText(res, `\u26A0 ${errMsg}`);
        } catch {
        }
        res.end();
      }
    }
  });
  process.on("unhandledRejection", onRejection);
  process.on("uncaughtException", onException);
  const cleanup = () => {
    process.off("unhandledRejection", onRejection);
    process.off("uncaughtException", onException);
  };
  return new Promise((resolve2, reject2) => {
    server.on("error", (err) => {
      cleanup();
      reject2(err);
    });
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        cleanup();
        reject2(new Error("Failed to bind gemini proxy"));
        return;
      }
      resolve2({
        port: addr.port,
        token: proxyToken,
        close: () => {
          cleanup();
          server.close();
        }
      });
    });
  });
}
function sanitizeModelSwitchTurns(contents) {
  const cleaned = [];
  let i = 0;
  while (i < contents.length) {
    const turn = contents[i];
    if (isModelSwitchTurn(turn)) {
      i += 1;
      if (i < contents.length && contents[i]?.role === "model") {
        i += 1;
      }
      continue;
    }
    cleaned.push(turn);
    i += 1;
  }
  return cleaned;
}
function isModelSwitchTurn(turn) {
  if (turn?.role !== "user") return false;
  const parts = turn.parts || [];
  if (parts.length === 0) return false;
  const firstText = parts[0]?.text;
  if (typeof firstText !== "string") return false;
  return firstText.trim().startsWith(".model");
}
function findLastUserTurn(contents) {
  for (let i = contents.length - 1; i >= 0; i--) {
    if (contents[i]?.role === "user") return contents[i];
  }
  return void 0;
}
function parseModelCommand(turn) {
  if (!turn || turn.role !== "user") return null;
  const parts = turn.parts || [];
  if (parts.length !== 1) return null;
  const text7 = parts[0]?.text;
  if (typeof text7 !== "string") return null;
  const trimmed = text7.trim();
  if (!trimmed.startsWith(".model")) return null;
  if (trimmed === ".model") return "";
  if (trimmed.charAt(6) !== " ") return null;
  return trimmed.slice(7).trim();
}
function sendMockGeminiResponse(res, text7, isStream, modelVersion) {
  if (isStream) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive"
    });
    writeGeminiStreamText(res, text7, modelVersion);
    res.end();
  } else {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      candidates: [{
        content: { role: "model", parts: [{ text: text7 }] },
        finishReason: "STOP"
      }],
      usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0 },
      ...modelVersion ? { modelVersion } : {}
    }));
  }
}
function writeGeminiStreamText(res, text7, modelVersion) {
  const chunk = {
    candidates: [{
      content: { role: "model", parts: [{ text: text7 }] },
      finishReason: "STOP"
    }],
    usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0 },
    ...modelVersion ? { modelVersion } : {}
  };
  res.write(`data: ${JSON.stringify(chunk)}

`);
  const finishChunk = {
    candidates: [{ finishReason: "STOP" }],
    usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0 },
    ...modelVersion ? { modelVersion } : {}
  };
  res.write(`data: ${JSON.stringify(finishChunk)}

`);
}

// src/gemini/backend-routes.ts
function routeToModel(route) {
  return {
    id: route.realModelId,
    name: route.displayName,
    upstreamModelId: route.realModelId,
    family: "",
    brand: "",
    modelFormat: route.modelFormat,
    baseUrl: route.modelFormat === "anthropic" ? route.upstreamUrl : void 0,
    npm: route.npm,
    apiBaseUrl: route.baseURL,
    contextWindow: route.contextWindow,
    supportedParameters: route.supportedParameters,
    reasoning: route.reasoning,
    interleavedReasoningField: route.interleavedReasoningField,
    reasoningEffortLevels: route.reasoningEffortLevels,
    reasoningEffortConflict: route.reasoningEffortConflict
  };
}
function routeNeedsBackend(route) {
  return needsCloudCodeBackend(routeToModel(route), route.authType);
}
async function rewriteGeminiBackendRoutes(routes, launchModelId, trace) {
  const backendInputs = routes.filter(routeNeedsBackend).map((route) => ({
    originalAliasId: route.aliasId,
    providerId: route.providerId ?? "",
    model: routeToModel(route),
    apiKey: route.apiKey,
    providerData: route.providerData
  }));
  const partitioned = await partitionAndStartCloudCodeBackend(
    backendInputs,
    (proxyRoute, backend, original) => ({
      originalAliasId: original.originalAliasId,
      aliasId: proxyRoute.aliasId,
      backendUrl: `http://127.0.0.1:${backend.port}`,
      apiKey: backend.token
    }),
    trace
  );
  if (!partitioned.backend) {
    return { routes, launchModelId, backend: null };
  }
  const backendAliasMap = new Map(
    partitioned.backendItems.map((item) => [item.originalAliasId, item])
  );
  return {
    backend: partitioned.backend,
    launchModelId: backendAliasMap.get(launchModelId)?.aliasId ?? launchModelId,
    routes: routes.map((route) => {
      const backendRoute = backendAliasMap.get(route.aliasId);
      if (!backendRoute) return route;
      return {
        ...route,
        aliasId: backendRoute.aliasId,
        realModelId: backendRoute.aliasId,
        upstreamUrl: backendRoute.backendUrl,
        apiKey: backendRoute.apiKey,
        modelFormat: "anthropic",
        npm: "@ai-sdk/anthropic",
        baseURL: backendRoute.backendUrl,
        authType: void 0
      };
    })
  };
}

// src/gemini.ts
function geminiHelpText() {
  return `${pc7.bold("relay-ai gemini")} v${VERSION}
Launch Google Gemini CLI with OpenCode Zen / Go or local registry providers.

${pc7.bold("Usage:")}
  relay-ai gemini [options] [gemini-flags]
  relay-ai gemini --help
  relay-ai gemini --version

${pc7.bold("Options:")}
  --trace      Write proxy debug logs to ~/.relay-ai/logs/ and show errors on exit
  --provider   Boot provider id (skip wizard when paired with --model or non-interactive)
  --model      Boot model id (skip wizard when paired with --provider or non-interactive)
  --pool       Launch the shared free-model pool (requires relay-ai pool verify)
  --help       Show this command help
  --version    Show version

${pc7.bold("Description:")}
  Picks a provider and model from ~/.relay-ai/providers.json, starts a local Gemini-to-SDK translation
  proxy, and launches the Gemini CLI.
  All registry models (Anthropic, OpenAI, custom endpoints, etc.) route through the local translation proxy.

${pc7.bold("Prerequisites:")}
  npm install -g @google/gemini-cli

${pc7.bold("Passing flags to Gemini CLI:")}
  Add Gemini flags directly \u2014 no "--" separator needed.
  relay-ai manages -m / --model and -p / --prompt; other flags go to Gemini CLI.

${pc7.bold("Examples:")}
  relay-ai gemini
  relay-ai gemini --trace
  relay-ai gemini --provider zen --model gemini-2.5-flash
  relay-ai gemini -p "review this file"`;
}
async function runGeminiCommand(geminiArgs, trace = false, launch = {}) {
  if (geminiArgs.includes("--help") || geminiArgs.includes("-h")) {
    console.log(geminiHelpText());
    return 0;
  }
  const geminiPath = findGeminiBinary();
  if (!geminiPath) {
    console.error(pc7.red("\nError: gemini binary not found on PATH.\n"));
    console.error("Install Google Gemini CLI:");
    console.error("  npm install -g @google/gemini-cli\n");
    return 1;
  }
  const passthroughArgs = rejectGeminiManagedFlags(geminiArgs);
  const agentStdout = wantsCleanAgentStdout("gemini", passthroughArgs);
  setAgentStdoutMode(agentStdout);
  const prefs = loadPreferences();
  const explicitPool = launch.pool === true || launch.launchProvider === RELAY_POOL_PROVIDER_ID && launch.launchModel === RELAY_POOL_MODEL_ID;
  if (explicitPool) {
    const pool = parseFreePool(prefs.freePool);
    if (pool.members.length === 0) {
      console.error(pc7.red("No free pool members. Add one with: relay-ai pool add <provider-account> <model>"));
      return 1;
    }
    const state = loadPoolState(void 0, void 0, true);
    const members = state ? servableMembers(state, Date.now(), false) : [];
    const entry = poolCatalogEntry(pool, pool.receipts, "core");
    if (!state || members.length === 0 || !entry) {
      console.error(pc7.red("No verified free pool members. Run: relay-ai pool verify"));
      return 1;
    }
    const poolRoute = {
      aliasId: RELAY_POOL_MODEL_ID,
      realModelId: RELAY_POOL_MODEL_ID,
      displayName: entry.display_name,
      upstreamUrl: "",
      apiKey: "",
      modelFormat: "openai",
      contextWindow: entry.context_window,
      providerId: RELAY_POOL_PROVIDER_ID
    };
    let proxyHandle2 = null;
    try {
      proxyHandle2 = await startGeminiProxy([poolRoute], trace);
    } catch (err) {
      p12.log.error(`Failed to start Gemini proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    const childEnv2 = prepareGeminiChildEnv(proxyHandle2.port, proxyHandle2.token);
    if (!agentStdout) {
      p12.log.info(`Free pool mode - ${pool.members.length} member(s), ${members.length} ready.`);
      p12.log.info(`Gemini proxy started on port ${proxyHandle2.port}`);
    }
    let exitCode2 = 1;
    try {
      exitCode2 = await launchGemini(geminiPath, RELAY_POOL_MODEL_ID, childEnv2.env, passthroughArgs);
    } finally {
      childEnv2.cleanup();
      proxyHandle2.close();
    }
    if (!agentStdout) {
      p12.log.info("Gemini proxy stopped.");
    }
    if (trace) {
      printTraceLog(getGeminiProxyDebugLogPath());
    }
    return exitCode2;
  }
  const launchPlan = planLaunchWizard({
    explicit: { providerId: launch.launchProvider, modelId: launch.launchModel },
    childArgs: passthroughArgs,
    agent: "gemini",
    prefs
  });
  if (launchPlan.error) {
    console.error(pc7.red(`
Error: ${launchPlan.error}
`));
    return 1;
  }
  let catalog;
  if (agentStdout) {
    try {
      catalog = await fetchProviderCatalog({ agent: "gemini" });
    } catch (err) {
      console.error(pc7.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
  } else {
    const catalogSpinner = p12.spinner();
    catalogSpinner.start("Loading your providers...");
    try {
      catalog = await fetchProviderCatalog({ agent: "gemini" });
    } catch (err) {
      catalogSpinner.stop("");
      console.error(pc7.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
    catalogSpinner.stop("");
  }
  const compatible = providersForTarget(providersForPicker(catalog), "gemini");
  if (compatible.length === 0) {
    p12.log.warn("No Gemini-compatible providers in your registry.");
    p12.log.info("Add a provider with relay-ai providers add, or sign in with relay-ai providers auth openai-oauth.");
    return 0;
  }
  let activeProvider = compatible.find((lp) => lp.id === prefs.lastGeminiProvider) ?? compatible[0];
  let selectedModel = activeProvider.models.find((m) => m.id === prefs.lastGeminiModel) ?? activeProvider.models[0];
  if (!selectedModel) {
    p12.log.error(`Provider "${activeProvider.name}" has no models available.`);
    return 1;
  }
  ;
  if (launchPlan.skip && launchPlan.target) {
    const resolved = findProviderAndModel(compatible, launchPlan.target);
    if (!resolved) {
      p12.log.error(
        `Provider/model not found: ${launchPlan.target.providerId} / ${launchPlan.target.modelId}`
      );
      return 1;
    }
    activeProvider = resolved.provider;
    selectedModel = resolved.model;
    if (!agentStdout) {
      p12.log.step(`Using ${selectedModel.customDisplayName || selectedModel.name || selectedModel.id} (${activeProvider.name})`);
    }
  } else {
    if (!agentStdout) {
      console.log("");
      p12.log.info(`Launching ${pc7.bold("Gemini CLI")} with relay-ai`);
    }
    providerPick: while (true) {
      const chosenProvider = await pickGeminiProvider(
        compatible,
        prefs,
        (prefs.favoriteModels ?? []).length > 0,
        launch.launchProvider
      );
      if (!chosenProvider) return 0;
      if (chosenProvider === "__favorites__") {
        const favPick = await pickFavoriteStartModel(
          compatible,
          prefs.favoriteModels ?? [],
          "gemini",
          prefs,
          async () => {
            const fresh = providersForTarget(providersForPicker(await fetchProviderCatalog({ agent: "gemini" })), "gemini");
            for (const lp of compatible) {
              const loaded = fresh.find((f) => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          }
        );
        if (favPick === "back") continue providerPick;
        if (!favPick) {
          p12.log.warn("No saved Gemini favorites are currently available.");
          return 0;
        }
        activeProvider = favPick.provider;
        selectedModel = favPick.model;
        break providerPick;
      } else {
        activeProvider = chosenProvider;
        const pickerProvider = activeProvider;
        const chosenModel = await pickGeminiModel(activeProvider, prefs, pickerRefresh(pickerProvider, async () => providersForTarget(providersForPicker(await fetchProviderCatalog({ agent: "gemini" })), "gemini").find((lp) => lp.id === pickerProvider.id)));
        if (chosenModel === "back") continue providerPick;
        if (!chosenModel) return 0;
        selectedModel = chosenModel;
        break providerPick;
      }
    }
  }
  recordLaunchSelection("gemini", activeProvider.id, selectedModel.id, prefs);
  const launchApiKey = await resolveLocalProviderApiKey(activeProvider);
  if (!launchApiKey?.trim()) {
    p12.log.error(
      `No API key found for ${activeProvider.name}. Set it with relay-ai providers add.`
    );
    return 1;
  }
  const launchModels = launchModelsForProvider(activeProvider, selectedModel);
  const providerRoutes = launchModels.map((m) => ({
    aliasId: m.id,
    realModelId: m.upstreamModelId || m.id,
    displayName: m.customDisplayName || m.name || m.id,
    upstreamUrl: m.baseUrl || m.apiBaseUrl || "",
    apiKey: launchApiKey,
    modelFormat: m.modelFormat,
    contextWindow: m.contextWindow,
    npm: m.npm,
    baseURL: m.apiBaseUrl,
    providerId: activeProvider.id,
    authType: activeProvider.authType,
    oauthAccountId: activeProvider.oauthAccountId,
    providerData: activeProvider.providerData,
    headers: activeProvider.headers,
    supportedParameters: m.supportedParameters,
    reasoning: m.reasoning,
    interleavedReasoningField: m.interleavedReasoningField,
    reasoningEffortLevels: m.reasoningEffortLevels,
    reasoningEffortConflict: m.reasoningEffortConflict
  }));
  const resolvedFavs = [];
  const favorites = activeProvider.launchAllModels ? [] : prefs.favoriteModels ?? [];
  for (const fav of favorites) {
    const provider = compatible.find((lp) => lp.id === fav.providerId);
    const model = provider?.models.find((m) => m.id === fav.modelId);
    if (provider && model) {
      const apiKey = await resolveLocalProviderApiKey(provider);
      if (apiKey) {
        resolvedFavs.push({
          aliasId: model.id,
          realModelId: model.upstreamModelId || model.id,
          displayName: model.customDisplayName || model.name || model.id,
          upstreamUrl: model.baseUrl || model.apiBaseUrl || "",
          apiKey,
          modelFormat: model.modelFormat,
          contextWindow: model.contextWindow,
          npm: model.npm,
          baseURL: model.apiBaseUrl,
          providerId: provider.id,
          authType: provider.authType,
          oauthAccountId: provider.oauthAccountId,
          providerData: provider.providerData,
          headers: provider.headers,
          supportedParameters: model.supportedParameters,
          reasoning: model.reasoning,
          interleavedReasoningField: model.interleavedReasoningField,
          reasoningEffortLevels: model.reasoningEffortLevels,
          reasoningEffortConflict: model.reasoningEffortConflict
        });
      }
    }
  }
  const routesMap = /* @__PURE__ */ new Map();
  for (const route of providerRoutes) {
    routesMap.set(route.aliasId, route);
  }
  for (const route of resolvedFavs) {
    if (!routesMap.has(route.aliasId)) {
      routesMap.set(route.aliasId, route);
    }
  }
  const startingRoute = routesMap.get(selectedModel.id);
  if (!startingRoute) {
    routesMap.set(selectedModel.id, {
      aliasId: selectedModel.id,
      realModelId: selectedModel.upstreamModelId || selectedModel.id,
      displayName: selectedModel.customDisplayName || selectedModel.name || selectedModel.id,
      upstreamUrl: selectedModel.baseUrl || selectedModel.apiBaseUrl || "",
      apiKey: launchApiKey,
      modelFormat: selectedModel.modelFormat,
      contextWindow: selectedModel.contextWindow,
      npm: selectedModel.npm,
      baseURL: selectedModel.apiBaseUrl,
      providerId: activeProvider.id,
      authType: activeProvider.authType,
      oauthAccountId: activeProvider.oauthAccountId,
      providerData: activeProvider.providerData,
      headers: activeProvider.headers,
      supportedParameters: selectedModel.supportedParameters,
      reasoning: selectedModel.reasoning,
      interleavedReasoningField: selectedModel.interleavedReasoningField,
      reasoningEffortLevels: selectedModel.reasoningEffortLevels,
      reasoningEffortConflict: selectedModel.reasoningEffortConflict
    });
  }
  let finalRoutes = [...routesMap.values()];
  let launchModelId = selectedModel.id;
  let oauthBackend = null;
  let proxyHandle = null;
  try {
    const backendRoutes = await rewriteGeminiBackendRoutes(finalRoutes, launchModelId, trace);
    finalRoutes = backendRoutes.routes;
    launchModelId = backendRoutes.launchModelId;
    oauthBackend = backendRoutes.backend;
    proxyHandle = await startGeminiProxy(finalRoutes, trace);
  } catch (err) {
    p12.log.error(`Failed to start Gemini proxy: ${err instanceof Error ? err.message : String(err)}`);
    oauthBackend?.handle.close();
    return 1;
  }
  const childEnv = prepareGeminiChildEnv(proxyHandle.port, proxyHandle.token);
  if (!agentStdout) {
    p12.log.info(`Gemini proxy started on port ${proxyHandle.port}`);
    p12.log.info(`\u{1F4A1} Type ${pc7.bold(".model <id>")} in the chat to switch models mid-session.`);
  }
  let exitCode = 1;
  try {
    exitCode = await launchGemini(geminiPath, launchModelId, childEnv.env, passthroughArgs);
  } finally {
    childEnv.cleanup();
    proxyHandle.close();
    oauthBackend?.handle.close();
  }
  if (!agentStdout) {
    p12.log.info("Gemini proxy stopped.");
  }
  if (trace) {
    printTraceLog(getGeminiProxyDebugLogPath());
  }
  return exitCode;
}

// src/antigravity.ts
import pc8 from "picocolors";
import * as p13 from "@clack/prompts";

// src/pool/antigravity-runtime.ts
function antigravityPoolPreferences(members, effort) {
  return {
    enabled: true,
    members: members.map((member) => ({ providerId: member.providerId, modelId: member.modelId })),
    effort: effort === "low" || effort === "medium" || effort === "high" ? effort : "auto",
    receipts: []
  };
}
async function prepareAntigravityPoolRoutes(options) {
  const routes = [];
  const now = options.now ?? Date.now();
  for (const member of options.members) {
    const skip = (reason) => options.onSkip?.(member, reason);
    const evidence = member.poolEvidence;
    if (!evidence) {
      skip("no verification attached");
      continue;
    }
    const identity = { providerId: member.providerId, modelId: member.modelId };
    const receipt = currentPoolReceipt([evidence.receipt], identity, evidence.revision, now);
    if (!receipt || !receipt.billingSafe || !receipt.targets.includes("antigravity")) {
      skip("no verification for Antigravity (run Test)");
      continue;
    }
    const scopes = [poolEndpointScope(member.providerId, evidence.revision, member.modelId)];
    const accountScopes = [poolAccountScope(member.providerId)];
    routes.push(lazyPoolRoute({
      member: identity,
      revision: evidence.revision,
      // The launch only builds pool rows from members it verified free.
      freeStatus: "verified_free",
      catalogVerified: true,
      accessVerified: true,
      billingSafe: true,
      targets: receipt.targets,
      toolsVerified: receipt.tools,
      defaultEffortVerified: true,
      effortLevels: receipt.effortLevels,
      contextFits: true,
      contextVerified: true
    }, async () => {
      const gone = (reason) => {
        skip(reason);
        return { skip: reason };
      };
      const off = await options.health.disabledFor(scopes);
      if (off) return gone("DISABLED: " + off.note + " (run Test to re-enable)");
      const until = await options.health.cooldownFor({ id: evidence.revision, scopes: [...scopes, ...accountScopes] });
      if (until !== void 0 && until > now) return gone("cooling down after a failure");
      let built;
      try {
        built = await options.build(member);
      } catch (error) {
        return gone("could not be prepared: " + (error instanceof Error ? error.message : String(error)));
      }
      const outputCap = poolOutputCap(member.providerId, member.modelId, receipt.contextWindow);
      const asked = built.maxOutputTokens ?? outputCap;
      if (!Number.isSafeInteger(asked) || asked <= 0) return gone("invalid output limit");
      const requestedOutput = Math.min(asked, outputCap);
      if (!poolRequestFitsWindow(
        { messages: built.messages, instructions: built.system, tools: built.tools },
        receipt.contextWindow,
        requestedOutput
      ).fits) return gone("request too large for its context window");
      options.onBuilt?.(member, built);
      return { route: sdkPoolRoute({
        member: identity,
        revision: evidence.revision,
        freeStatus: "verified_free",
        catalogVerified: true,
        accessVerified: true,
        billingSafe: true,
        targets: receipt.targets,
        toolsVerified: receipt.tools,
        defaultEffortVerified: true,
        effortLevels: receipt.effortLevels,
        contextFits: true,
        contextVerified: true
      }, built.model, {
        messages: built.messages,
        tools: built.tools,
        system: built.system,
        toolChoice: built.toolChoice,
        maxOutputTokens: requestedOutput,
        temperature: built.temperature,
        providerOptions: built.providerOptions,
        headers: built.headers
      }, { store: options.health, scopes, accountScopes }) };
    }));
  }
  return { routes };
}

// src/antigravity/cloud-code-gateway.ts
import { randomUUID as randomUUID4 } from "crypto";
import http from "http";
import { streamText as streamText2 } from "ai";

// src/antigravity/request-adapter.ts
import { randomUUID as randomUUID3 } from "crypto";
import { tool as tool2, jsonSchema as jsonSchema2 } from "ai";
var UNSUPPORTED_VOICE_MESSAGE = "Voice transcription isn\u2019t supported by Relay AI yet. Please type your message. Your coding session remains active.";
var OMITTED_VOICE_TEXT = "[Voice recording omitted because transcription is not supported by Relay AI.]";
function isSupportedImage(part) {
  return part.inlineData?.mimeType.toLowerCase().startsWith("image/") ?? false;
}
function isUnsupportedInlineData(part) {
  return !!part.inlineData && !isSupportedImage(part);
}
function sanitizeUnsupportedInlineData(ccReq) {
  const contents = ccReq.request?.contents ?? [];
  let latestUserIndex = -1;
  for (let i = contents.length - 1; i >= 0; i--) {
    if (contents[i].role === "user") {
      latestUserIndex = i;
      break;
    }
  }
  let latestUserTurnHasUnsupportedMedia = false;
  const sanitizedContents = contents.map((message, index) => ({
    ...message,
    parts: message.parts.map((part) => {
      if (!isUnsupportedInlineData(part)) return part;
      if (index === latestUserIndex) latestUserTurnHasUnsupportedMedia = true;
      return { text: OMITTED_VOICE_TEXT };
    })
  }));
  return {
    request: {
      ...ccReq,
      request: {
        ...ccReq.request,
        contents: sanitizedContents
      }
    },
    latestUserTurnHasUnsupportedMedia
  };
}
function tracePartChars(part) {
  if (typeof part.text === "string") return part.text.length;
  if (part.type !== "tool-result") return void 0;
  const output = part.output;
  if (typeof output === "string") return output.length;
  if (output && typeof output === "object" && typeof output.value === "string") {
    return output.value.length;
  }
  try {
    return output === void 0 ? void 0 : JSON.stringify(output).length;
  } catch {
    return void 0;
  }
}
function summarizeSdkRequestForTrace(request2) {
  const messages = request2.messages.map((message) => {
    const content = message.content;
    if (typeof content === "string") {
      return { role: message.role, parts: [{ type: "text", chars: content.length }] };
    }
    const parts = Array.isArray(content) ? content.map((rawPart) => {
      const part = rawPart;
      const summary = {
        type: typeof part.type === "string" ? part.type : typeof rawPart
      };
      const chars = tracePartChars(part);
      if (chars !== void 0) summary.chars = chars;
      if (typeof part.toolName === "string") summary.toolName = part.toolName;
      if (typeof part.toolCallId === "string") summary.toolCallId = part.toolCallId;
      return summary;
    }) : [{ type: typeof content }];
    return { role: message.role, parts };
  });
  return {
    systemChars: request2.instructions?.length ?? 0,
    messages,
    toolNames: Object.keys(request2.tools ?? {}),
    ...request2.toolChoice ? { toolChoice: request2.toolChoice } : {}
  };
}
var JSON_SCHEMA_TYPES = /* @__PURE__ */ new Map([
  ["ARRAY", "array"],
  ["BOOLEAN", "boolean"],
  ["INTEGER", "integer"],
  ["NULL", "null"],
  ["NUMBER", "number"],
  ["OBJECT", "object"],
  ["STRING", "string"]
]);
function expandTextWithThinking(text7) {
  if (!text7.includes("<thinking>")) {
    return [{ type: "text", text: text7 }];
  }
  const out = [];
  const tokens = text7.split(/<thinking>([\s\S]*?)<\/thinking>/);
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] ?? "";
    if (!token.trim()) continue;
    out.push({ type: i % 2 === 1 ? "reasoning" : "text", text: token });
  }
  return out.length > 0 ? out : [{ type: "text", text: text7 }];
}
function normalizeSchemaType(value) {
  if (typeof value === "string") {
    return JSON_SCHEMA_TYPES.get(value) ?? value;
  }
  if (Array.isArray(value)) {
    return value.map(normalizeSchemaType);
  }
  return value;
}
var SCHEMA_SIZE_LIMITS = /* @__PURE__ */ new Set([
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "minProperties",
  "maxProperties"
]);
var SCHEMA_MAPS = /* @__PURE__ */ new Set(["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"]);
var SCHEMA_LITERALS = /* @__PURE__ */ new Set(["default", "const", "enum", "examples"]);
function normalizeJsonSchema(value) {
  if (Array.isArray(value)) {
    return value.map(normalizeJsonSchema);
  }
  if (!value || typeof value !== "object") {
    return value;
  }
  return Object.fromEntries(
    Object.entries(value).map(([key, child]) => {
      if (SCHEMA_LITERALS.has(key)) return [key, child];
      if (SCHEMA_MAPS.has(key) && child && typeof child === "object" && !Array.isArray(child)) {
        return [key, Object.fromEntries(Object.entries(child).map(([name, schema]) => [name, normalizeJsonSchema(schema)]))];
      }
      if (SCHEMA_SIZE_LIMITS.has(key) && typeof child === "string" && /^\d+$/.test(child)) {
        const limit = Number(child);
        if (Number.isSafeInteger(limit)) return [key, limit];
      }
      return [key, key === "type" ? normalizeSchemaType(child) : normalizeJsonSchema(child)];
    })
  );
}
function translateTools(ccTools, options = {}) {
  if (!ccTools?.length) return void 0;
  const tools = {};
  let toolCount = 0;
  for (const t of ccTools) {
    if (t.functionDeclarations) {
      for (const fd of t.functionDeclarations) {
        if (options.maxTools !== void 0 && toolCount >= options.maxTools) break;
        tools[fd.name] = tool2({
          description: fd.description || "",
          inputSchema: jsonSchema2(
            normalizeToolSchemaForNpm(
              normalizeJsonSchema(fd.parameters || { type: "object", properties: {} }),
              options.npm
            )
          )
        });
        toolCount++;
      }
    }
  }
  return Object.keys(tools).length > 0 ? tools : void 0;
}
function translateRequest(ccReq, options = {}) {
  const systemInstructions = [];
  const sdkMessages = [];
  const nameToIdList = /* @__PURE__ */ new Map();
  const fallbackAssistantReasoning = [...options.fallbackAssistantReasoning ?? []];
  const request2 = ccReq.request || {};
  if (request2.systemInstruction?.parts) {
    for (const part of request2.systemInstruction.parts) {
      if (part.text) {
        systemInstructions.push(part.text);
      }
    }
  }
  const contents = request2.contents || [];
  for (const msg of contents) {
    const role2 = msg.role;
    if (role2 === "system") {
      for (const part of msg.parts) {
        if (part.text) {
          systemInstructions.push(part.text);
        }
      }
      continue;
    }
    const sdkRole = role2 === "model" ? "assistant" : "user";
    const hasFunctionCall = msg.parts.some((p17) => p17.functionCall);
    const hasAssistantReasoning = role2 === "model" && msg.parts.some((p17) => p17.thought || p17.text?.includes("<thinking>"));
    const hasComplexParts = msg.parts.some((p17) => p17.thought || p17.inlineData || p17.functionCall || p17.functionResponse);
    const singleText = msg.parts.length === 1 ? msg.parts[0]?.text : void 0;
    if (!hasComplexParts && singleText !== void 0 && !singleText.includes("<thinking>")) {
      sdkMessages.push({
        role: sdkRole,
        content: singleText
      });
      continue;
    }
    const contentParts = [];
    const toolResults = [];
    if (role2 === "model" && hasFunctionCall && !hasAssistantReasoning) {
      const fallback = fallbackAssistantReasoning.shift();
      if (fallback?.trim()) {
        contentParts.push({ type: "reasoning", text: fallback });
      }
    }
    for (const part of msg.parts) {
      if (part.text !== void 0) {
        if (part.thought) {
          contentParts.push({ type: "reasoning", text: part.text });
        } else {
          for (const piece of expandTextWithThinking(part.text)) {
            contentParts.push(piece);
          }
        }
      } else if (part.inlineData) {
        if (isSupportedImage(part)) {
          contentParts.push({
            type: "file",
            data: Buffer.from(part.inlineData.data, "base64"),
            mediaType: part.inlineData.mimeType
          });
        } else {
          contentParts.push({ type: "text", text: OMITTED_VOICE_TEXT });
        }
      } else if (part.functionCall) {
        const id = "call_" + randomUUID3().replace(/-/g, "");
        const name = part.functionCall.name;
        if (!nameToIdList.has(name)) nameToIdList.set(name, []);
        nameToIdList.get(name).push(id);
        contentParts.push({
          type: "tool-call",
          toolCallId: id,
          toolName: name,
          input: part.functionCall.args || {}
        });
      } else if (part.functionResponse) {
        const name = part.functionResponse.name;
        const idList = nameToIdList.get(name) || [];
        const id = idList.shift() || "call_" + randomUUID3().replace(/-/g, "");
        toolResults.push({
          type: "tool-result",
          toolCallId: id,
          toolName: name,
          output: { type: "text", value: serializeToolResultContent(part.functionResponse.response) }
        });
      }
    }
    if (toolResults.length > 0) {
      sdkMessages.push({
        role: "tool",
        content: toolResults
      });
    }
    if (contentParts.length > 0) {
      sdkMessages.push({
        role: sdkRole,
        content: contentParts
      });
    }
  }
  const system = systemInstructions.length > 0 ? systemInstructions.join("\n\n") : void 0;
  const tools = translateTools(request2.tools, options);
  let toolChoice;
  const mode = request2.toolConfig?.functionCallingConfig?.mode;
  if (mode === "ANY") {
    toolChoice = "required";
  } else if (mode === "AUTO" || tools) {
    toolChoice = "auto";
  }
  return {
    instructions: system,
    messages: sdkMessages,
    tools,
    toolChoice,
    headers: options.requestHeaders
  };
}

// src/antigravity/response-adapter.ts
function normalizeFunctionCallArgs(args) {
  const out = {};
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === "string") {
      try {
        const parsed = JSON.parse(value);
        if (parsed && typeof parsed === "object") {
          out[key] = parsed;
          continue;
        }
      } catch {
      }
    }
    out[key] = value;
  }
  return out;
}
function mapFinishReason2(reason) {
  if (reason === "stop" || reason === "tool-calls") return "STOP";
  if (reason === "length") return "MAX_TOKENS";
  if (reason === "content-filter") return "SAFETY";
  return "OTHER";
}
function formatCloudCodeChunk(opts) {
  const parts = [];
  if (opts.thought !== void 0 && opts.thought !== "") {
    parts.push({ text: opts.thought, thought: true });
  }
  if (opts.text !== void 0 && opts.text !== "") {
    parts.push({ text: opts.text });
  }
  if (opts.functionCall) {
    parts.push({ functionCall: opts.functionCall });
  }
  if (parts.length === 0 && !opts.finishReason) {
    parts.push({ text: "" });
  }
  const candidate = {};
  if (parts.length > 0) {
    candidate.content = {
      role: "model",
      parts
    };
  }
  if (opts.finishReason) {
    candidate.finishReason = opts.finishReason;
  }
  const response = {
    candidates: [candidate],
    modelVersion: opts.modelVersion,
    responseId: opts.responseId
  };
  if (opts.usage) {
    response.usageMetadata = {
      promptTokenCount: opts.usage.promptTokens,
      candidatesTokenCount: opts.usage.completionTokens,
      totalTokenCount: opts.usage.promptTokens + opts.usage.completionTokens
    };
  }
  return {
    response,
    traceId: "relay-trace",
    metadata: {}
  };
}

// src/antigravity/account-guardrail.ts
import { readFileSync as readFileSync5 } from "fs";
import { homedir as homedir8 } from "os";
import { join as join11 } from "path";
var ENTERPRISE_TIER_PATTERN = /gcp-ge|enterprise/i;
function isEnterpriseAuthTier(tier) {
  return typeof tier === "string" && ENTERPRISE_TIER_PATTERN.test(tier);
}
function detectAuthTierInBody(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const body = parsed;
  const entitlement = body["entitlement"];
  const userTier = entitlement && typeof entitlement === "object" && !Array.isArray(entitlement) ? entitlement["userTier"] : void 0;
  if (typeof userTier !== "string" || userTier.length === 0) return null;
  const project = typeof body["project"] === "string" && body["project"].length > 0 ? body["project"] : void 0;
  return project ? { userTier, project } : { userTier };
}
function readAgyOnboardingAuthMethod(cliDir = join11(homedir8(), ".gemini", "antigravity-cli")) {
  try {
    const raw = readFileSync5(join11(cliDir, "cache", "onboarding.json"), "utf8");
    const parsed = JSON.parse(raw);
    const method = parsed["previousAuthMethod"];
    if (method === "gcp") return "gcp";
    if (typeof method === "string" && method.length > 0) return "consumer";
    return "unknown";
  } catch {
    return "unknown";
  }
}

// src/antigravity/fixtures/loadCodeAssist.json
var loadCodeAssist_default = {
  currentTier: {
    id: "free-tier",
    name: "Antigravity",
    description: "Gemini-powered code suggestions and chat in multiple IDEs",
    privacyNotice: {
      showNotice: false,
      noticeText: ""
    },
    upgradeSubscriptionUri: "https://codeassist.google.com/upgrade",
    upgradeSubscriptionText: "Upgrade to get higher rate limits",
    upgradeSubscriptionType: "GDP_HELIUM"
  },
  allowedTiers: [
    {
      id: "free-tier",
      name: "Antigravity",
      description: "Gemini-powered code suggestions and chat in multiple IDEs",
      isDefault: true
    },
    {
      id: "standard-tier",
      name: "Antigravity",
      description: "Unlimited coding assistant",
      userDefinedCloudaicompanionProject: true,
      usesGcpTos: true
    }
  ],
  cloudaicompanionProject: "relay-ai-local-project",
  gcpManaged: false,
  upgradeSubscriptionUri: "https://codeassist.google.com/upgrade",
  paidTier: {
    id: "g1-pro-tier",
    name: "Google AI Pro",
    description: "Google AI Pro",
    upgradeSubscriptionUri: "https://antigravity.google/g1-upgrade",
    availableCredits: [
      {
        creditType: "GOOGLE_ONE_AI",
        minimumCreditAmountForUsage: "50"
      }
    ]
  }
};

// src/antigravity/fixtures/fetchAvailableModels.json
var fetchAvailableModels_default = {
  models: {
    "gpt-oss-120b-medium": {
      displayName: "GPT-OSS 120B (Medium)",
      supportsThinking: true,
      thinkingBudget: 8192,
      recommended: true,
      maxTokens: 131072,
      maxOutputTokens: 32768,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 0.15333453,
        resetTime: "2026-06-26T16:48:02Z"
      },
      model: "MODEL_OPENAI_GPT_OSS_120B_MEDIUM",
      apiProvider: "API_PROVIDER_OPENAI_VERTEX",
      modelProvider: "MODEL_PROVIDER_OPENAI",
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_UNSPECIFIED",\n    "max_token_limit": "80000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "8192",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          }
        }
      },
      vertexModelId: "openai/gpt-oss-120b-maas"
    },
    "gemini-3-flash-agent": {
      displayName: "Gemini 3.5 Flash (High)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 1e4,
      minThinkingBudget: 32,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65536,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M132",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsVideo: true,
      tagTitle: "Fast",
      tagDescription: "Limited time",
      supportedMimeTypes: {
        "application/x-python-code": true,
        "image/heif": true,
        "video/audio/wav": true,
        "audio/webm;codecs=opus": true,
        "application/pdf": true,
        "text/markdown": true,
        "application/json": true,
        "text/css": true,
        "text/javascript": true,
        "text/csv": true,
        "application/x-typescript": true,
        "text/plain": true,
        "video/text/timestamp": true,
        "video/mp4": true,
        "image/jpeg": true,
        "application/rtf": true,
        "application/x-javascript": true,
        "image/webp": true,
        "video/webm": true,
        "text/rtf": true,
        "video/audio/s16le": true,
        "text/x-python": true,
        "image/png": true,
        "video/jpeg2000": true,
        "application/x-ipynb+json": true,
        "text/x-python-script": true,
        "image/heic": true,
        "video/videoframe/jpeg2000": true,
        "text/html": true,
        "text/xml": true,
        "text/x-typescript": true
      },
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SAME_MODEL",\n    "max_token_limit": "256000",\n    "token_threshold": "100000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": true,\n    "is_sync": true,\n    "max_user_requests": 10,\n    "include_last_user_message": true,\n    "include_conversation_log": false,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          template__system_prompts__identity: {
            stringValue: "You are Antigravity, a powerful agentic AI coding assistant designed by the Google DeepMind team working on Advanced Agentic Coding.\nYou are pair programming with a USER to solve their coding task. The task may require creating a new codebase, modifying or debugging an existing codebase, or simply answering a question.\nThe USER will send you requests, which you must always prioritize addressing. User requests are enclosed within <USER_REQUEST> tags. Along with each USER request, we will attach additional metadata about their current state, such as what files they have open and where their cursor is.\nThis information may or may not be relevant to the coding task, it is up for you to decide."
          },
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          }
        }
      }
    },
    tab_jump_flash_lite_preview: {
      maxTokens: 16384,
      maxOutputTokens: 4096,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1
      },
      model: "MODEL_PLACEHOLDER_M28",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsCumulativeContext: true,
      tabJumpPrintLineRange: true,
      supportsEstimateTokenCounter: true,
      addCursorToFindReplaceTarget: true,
      toolFormatterType: "TOOL_FORMATTER_TYPE_XML",
      requiresLeadInGeneration: true,
      requiresNoXmlToolExamples: true
    },
    tab_flash_lite_preview: {
      maxTokens: 16384,
      maxOutputTokens: 4096,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1
      },
      model: "MODEL_PLACEHOLDER_M19",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsCumulativeContext: true,
      supportsEstimateTokenCounter: true,
      toolFormatterType: "TOOL_FORMATTER_TYPE_XML",
      requiresLeadInGeneration: true
    },
    "gemini-3-flash": {
      displayName: "Gemini 3 Flash",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: -1,
      minThinkingBudget: 32,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65536,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M18",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsVideo: true,
      supportedMimeTypes: {
        "application/x-ipynb+json": true,
        "text/x-python": true,
        "text/css": true,
        "application/rtf": true,
        "text/csv": true,
        "application/x-javascript": true,
        "video/mp4": true,
        "video/audio/wav": true,
        "application/json": true,
        "video/webm": true,
        "text/xml": true,
        "text/x-python-script": true,
        "text/markdown": true,
        "text/html": true,
        "application/x-typescript": true,
        "image/jpeg": true,
        "image/heic": true,
        "image/heif": true,
        "audio/webm;codecs=opus": true,
        "video/videoframe/jpeg2000": true,
        "application/pdf": true,
        "text/x-typescript": true,
        "image/webp": true,
        "application/x-python-code": true,
        "text/plain": true,
        "video/text/timestamp": true,
        "text/rtf": true,
        "image/png": true,
        "video/audio/s16le": true,
        "video/jpeg2000": true,
        "text/javascript": true
      },
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          template__system_prompts__communication_style: {
            stringValue: '- Keep your responses concise.\n- Provide a summary of your work when you end your turn. Ground your response in the work you did. Keep your tone professional and avoid overconfident language, bragging, or overclaiming success.\n- AVOID using superlatives such as "perfectly", "flawlessly", "100% correct", "Summary of Accomplishments" etc. to summarize your work for the user. Be humble.\n- AVOID over-the-top politeness or complimenting the user excessively.\n- Format your responses in github-style markdown.'
          }
        }
      }
    },
    "gemini-2.5-flash": {
      displayName: "Gemini 3.1 Flash Lite",
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_GOOGLE_GEMINI_2_5_FLASH",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          }
        }
      }
    },
    "gemini-3.5-flash-low": {
      displayName: "Gemini 3.5 Flash (Medium)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 4e3,
      minThinkingBudget: 32,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65536,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M20",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsVideo: true,
      tagTitle: "Fast",
      tagDescription: "Limited time",
      supportedMimeTypes: {
        "video/mp4": true,
        "application/json": true,
        "video/audio/wav": true,
        "audio/webm;codecs=opus": true,
        "video/audio/s16le": true,
        "image/jpeg": true,
        "image/heic": true,
        "text/javascript": true,
        "text/x-python": true,
        "video/text/timestamp": true,
        "text/xml": true,
        "application/x-python-code": true,
        "text/html": true,
        "text/x-python-script": true,
        "application/pdf": true,
        "video/videoframe/jpeg2000": true,
        "text/rtf": true,
        "text/csv": true,
        "image/png": true,
        "application/rtf": true,
        "video/jpeg2000": true,
        "application/x-javascript": true,
        "image/webp": true,
        "application/x-typescript": true,
        "text/x-typescript": true,
        "video/webm": true,
        "text/plain": true,
        "image/heif": true,
        "text/markdown": true,
        "application/x-ipynb+json": true,
        "text/css": true
      },
      modelExperiments: {
        experiments: {
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          },
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SAME_MODEL",\n    "max_token_limit": "256000",\n    "token_threshold": "100000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": true,\n    "is_sync": true,\n    "max_user_requests": 10,\n    "include_last_user_message": true,\n    "include_conversation_log": false,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          template__system_prompts__identity: {
            stringValue: "You are Antigravity, a powerful agentic AI coding assistant designed by the Google DeepMind team working on Advanced Agentic Coding.\nYou are pair programming with a USER to solve their coding task. The task may require creating a new codebase, modifying or debugging an existing codebase, or simply answering a question.\nThe USER will send you requests, which you must always prioritize addressing. User requests are enclosed within <USER_REQUEST> tags. Along with each USER request, we will attach additional metadata about their current state, such as what files they have open and where their cursor is.\nThis information may or may not be relevant to the coding task, it is up for you to decide."
          }
        }
      }
    },
    "gemini-2.5-flash-thinking": {
      displayName: "Gemini 3.1 Flash Lite",
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_GOOGLE_GEMINI_2_5_FLASH_THINKING",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          }
        }
      }
    },
    "gemini-3.1-flash-lite": {
      displayName: "Gemini 3.1 Flash Lite",
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M50",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          }
        }
      }
    },
    "gemini-3.1-pro-high": {
      displayName: "Gemini 3.1 Pro (High)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 10001,
      minThinkingBudget: 128,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M37",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsVideo: true,
      tagTitle: "New",
      supportedMimeTypes: {
        "text/css": true,
        "application/pdf": true,
        "video/videoframe/jpeg2000": true,
        "text/csv": true,
        "video/jpeg2000": true,
        "text/javascript": true,
        "video/webm": true,
        "text/html": true,
        "text/x-python": true,
        "image/jpeg": true,
        "application/x-javascript": true,
        "application/json": true,
        "application/x-typescript": true,
        "text/xml": true,
        "image/png": true,
        "video/audio/wav": true,
        "image/heic": true,
        "video/audio/s16le": true,
        "text/x-python-script": true,
        "application/x-ipynb+json": true,
        "application/rtf": true,
        "text/markdown": true,
        "video/text/timestamp": true,
        "application/x-python-code": true,
        "text/x-typescript": true,
        "video/mp4": true,
        "audio/webm;codecs=opus": true,
        "image/webp": true,
        "text/rtf": true,
        "text/plain": true,
        "image/heif": true
      },
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          "cascade-include-ephemeral-message": {
            stringValue: '{\n    "enabled": true,\n    "disabledHeuristics": ["running_tasks_reminder"],\n    "staticMessages": [],\n    "useAllowlist": false,\n    "enabledHeuristics": []\n}'
          },
          template__system_prompts__communication_style: {
            stringValue: "- Keep your responses concise.\n- Provide a summary of your work when you end your turn.\n- Format your responses in github-style markdown.\n- If you're unsure about the user's intent, ask for clarification rather than making assumptions.\n- You MUST create clickable links for all files and code symbols (classes, types, functions, structs). Use github style markdown links with the `file://` scheme (e.g., [filename](file:///path/to/file) or [ClassName](file:///path/to/file#L10-L20)`). For Windows, use forward slashes for paths.\n\nCRITICAL INSTRUCTION 1: You may have access to a variety of tools at your disposal. Some tools may be for a specific task such as 'view_file' (for viewing contents of a file). Others may be very broadly applicable such as the ability to run a command on a terminal. Always prioritize using the most specific tool you can for the task at hand. Here are some rules: (a) NEVER run cat inside a bash command to create a new file or append to an existing file. (b) ALWAYS use grep_search instead of running grep inside a bash command unless absolutely needed. (c) DO NOT use ls for listing, cat for viewing, grep for finding, sed for replacing.\nCRITICAL INSTRUCTION 2: Before making tool calls T, think and explicitly list out any related tools for the task at hand. You can only execute a set of tools T if all other tools in the list are either more generic or cannot be used for the task at hand. ALWAYS START your thought with recalling critical instructions 1 and 2. In particular, the format for the start of your thought block must be '...94>thought\\nCRITICAL INSTRUCTION 1: ...\\nCRITICAL INSTRUCTION 2: ...'."
          },
          template__system_prompts__identity: {
            stringValue: "You are Antigravity, a powerful agentic AI coding assistant designed by the Google DeepMind team working on Advanced Agentic Coding.\nYou are pair programming with a USER to solve their coding task. The task may require creating a new codebase, modifying or debugging an existing codebase, or simply answering a question.\nThe USER will send you requests, which you must always prioritize addressing. User requests are enclosed within <USER_REQUEST> tags. Along with each USER request, we will attach additional metadata about their current state, such as what files they have open and where their cursor is.\nThis information may or may not be relevant to the coding task, it is up for you to decide."
          },
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          }
        }
      }
    },
    "gemini-2.5-pro": {
      displayName: "Gemini 2.5 Pro",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 1024,
      minThinkingBudget: 128,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_GOOGLE_GEMINI_2_5_PRO",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportedMimeTypes: {
        "video/mp4": true,
        "text/html": true,
        "text/javascript": true,
        "image/heif": true,
        "text/x-python-script": true,
        "text/x-typescript": true,
        "video/text/timestamp": true,
        "text/xml": true,
        "text/x-python": true,
        "video/jpeg2000": true,
        "text/plain": true,
        "application/x-ipynb+json": true,
        "image/webp": true,
        "video/audio/wav": true,
        "application/x-python-code": true,
        "text/csv": true,
        "text/rtf": true,
        "application/x-typescript": true,
        "image/png": true,
        "video/audio/s16le": true,
        "application/rtf": true,
        "application/pdf": true,
        "application/json": true,
        "application/x-javascript": true,
        "text/css": true,
        "video/videoframe/jpeg2000": true,
        "audio/webm;codecs=opus": true,
        "text/markdown": true,
        "image/heic": true,
        "image/jpeg": true,
        "video/webm": true
      },
      requiresImageOutputOutsideFunctionResponses: true,
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          }
        }
      }
    },
    "claude-opus-4-6-thinking": {
      displayName: "Claude Opus 4.6 (Thinking)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 1024,
      recommended: true,
      maxTokens: 25e4,
      maxOutputTokens: 64e3,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 0.15333453,
        resetTime: "2026-06-26T16:48:02Z"
      },
      model: "MODEL_PLACEHOLDER_M26",
      apiProvider: "API_PROVIDER_ANTHROPIC_VERTEX",
      modelProvider: "MODEL_PROVIDER_ANTHROPIC",
      supportedMimeTypes: {
        "video/jpeg2000": true,
        "video/videoframe/jpeg2000": true,
        "image/heic": true,
        "image/heif": true,
        "image/jpeg": true,
        "image/png": true,
        "image/webp": true
      },
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_UNSPECIFIED",\n    "max_token_limit": "160000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          }
        }
      },
      vertexModelId: "claude-opus-4-6@default"
    },
    "gemini-3.1-pro-low": {
      displayName: "Gemini 3.1 Pro (Low)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 1001,
      minThinkingBudget: 128,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M36",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsVideo: true,
      supportedMimeTypes: {
        "text/x-python-script": true,
        "application/pdf": true,
        "image/webp": true,
        "audio/webm;codecs=opus": true,
        "video/jpeg2000": true,
        "application/x-typescript": true,
        "image/heif": true,
        "text/markdown": true,
        "text/rtf": true,
        "video/audio/s16le": true,
        "text/plain": true,
        "video/mp4": true,
        "text/x-typescript": true,
        "application/json": true,
        "video/videoframe/jpeg2000": true,
        "video/webm": true,
        "video/audio/wav": true,
        "text/html": true,
        "application/rtf": true,
        "text/x-python": true,
        "image/png": true,
        "text/xml": true,
        "application/x-javascript": true,
        "image/jpeg": true,
        "text/csv": true,
        "application/x-python-code": true,
        "text/css": true,
        "application/x-ipynb+json": true,
        "text/javascript": true,
        "video/text/timestamp": true,
        "image/heic": true
      },
      modelExperiments: {
        experiments: {
          template__system_prompts__communication_style: {
            stringValue: "- Keep your responses concise.\n- Provide a summary of your work when you end your turn.\n- Format your responses in github-style markdown.\n- If you're unsure about the user's intent, ask for clarification rather than making assumptions.\n- You MUST create clickable links for all files and code symbols (classes, types, functions, structs). Use github style markdown links with the `file://` scheme (e.g., [filename](file:///path/to/file) or [ClassName](file:///path/to/file#L10-L20)`). For Windows, use forward slashes for paths.\n\nCRITICAL INSTRUCTION 1: You may have access to a variety of tools at your disposal. Some tools may be for a specific task such as 'view_file' (for viewing contents of a file). Others may be very broadly applicable such as the ability to run a command on a terminal. Always prioritize using the most specific tool you can for the task at hand. Here are some rules: (a) NEVER run cat inside a bash command to create a new file or append to an existing file. (b) ALWAYS use grep_search instead of running grep inside a bash command unless absolutely needed. (c) DO NOT use ls for listing, cat for viewing, grep for finding, sed for replacing.\nCRITICAL INSTRUCTION 2: Before making tool calls T, think and explicitly list out any related tools for the task at hand. You can only execute a set of tools T if all other tools in the list are either more generic or cannot be used for the task at hand. ALWAYS START your thought with recalling critical instructions 1 and 2. In particular, the format for the start of your thought block must be '...94>thought\\nCRITICAL INSTRUCTION 1: ...\\nCRITICAL INSTRUCTION 2: ...'."
          },
          template__system_prompts__identity: {
            stringValue: "You are Antigravity, a powerful agentic AI coding assistant designed by the Google DeepMind team working on Advanced Agentic Coding.\nYou are pair programming with a USER to solve their coding task. The task may require creating a new codebase, modifying or debugging an existing codebase, or simply answering a question.\nThe USER will send you requests, which you must always prioritize addressing. User requests are enclosed within <USER_REQUEST> tags. Along with each USER request, we will attach additional metadata about their current state, such as what files they have open and where their cursor is.\nThis information may or may not be relevant to the coding task, it is up for you to decide."
          },
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          },
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          "cascade-include-ephemeral-message": {
            stringValue: '{\n    "enabled": true,\n    "disabledHeuristics": ["running_tasks_reminder"],\n    "staticMessages": [],\n    "useAllowlist": false,\n    "enabledHeuristics": []\n}'
          }
        }
      }
    },
    "claude-sonnet-4-6": {
      displayName: "Claude Sonnet 4.6 (Thinking)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 1024,
      recommended: true,
      maxTokens: 25e4,
      maxOutputTokens: 64e3,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 0.15333453,
        resetTime: "2026-06-26T16:48:02Z"
      },
      model: "MODEL_PLACEHOLDER_M35",
      apiProvider: "API_PROVIDER_ANTHROPIC_VERTEX",
      modelProvider: "MODEL_PROVIDER_ANTHROPIC",
      supportedMimeTypes: {
        "image/png": true,
        "image/webp": true,
        "video/jpeg2000": true,
        "video/videoframe/jpeg2000": true,
        "image/heic": true,
        "image/heif": true,
        "image/jpeg": true
      },
      modelExperiments: {
        experiments: {
          template__system_prompts__identity: {
            stringValue: "You are Antigravity, a powerful agentic AI coding assistant designed by the Google DeepMind team working on Advanced Agentic Coding.\nYou are pair programming with a USER to solve their coding task. The task may require creating a new codebase, modifying or debugging an existing codebase, or simply answering a question.\nThe USER will send you requests, which you must always prioritize addressing. User requests are enclosed within <USER_REQUEST> tags. Along with each USER request, we will attach additional metadata about their current state, such as what files they have open and where their cursor is.\nThis information may or may not be relevant to the coding task, it is up for you to decide."
          },
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          },
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_UNSPECIFIED",\n    "max_token_limit": "160000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          }
        }
      },
      vertexModelId: "claude-sonnet-4-6@default"
    },
    "gemini-3.1-flash-image": {
      displayName: "Gemini 3.1 Flash Image",
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M21",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE"
    },
    "gemini-3.5-flash-extra-low": {
      displayName: "Gemini 3.5 Flash (Low)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 1e3,
      minThinkingBudget: 32,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65536,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M187",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsVideo: true,
      tagTitle: "Fast",
      tagDescription: "Limited time",
      supportedMimeTypes: {
        "text/xml": true,
        "application/x-ipynb+json": true,
        "text/javascript": true,
        "text/csv": true,
        "video/audio/wav": true,
        "image/jpeg": true,
        "application/x-typescript": true,
        "text/html": true,
        "text/x-python": true,
        "text/css": true,
        "text/markdown": true,
        "video/jpeg2000": true,
        "image/heic": true,
        "text/rtf": true,
        "application/x-javascript": true,
        "text/x-python-script": true,
        "application/x-python-code": true,
        "image/png": true,
        "application/pdf": true,
        "text/x-typescript": true,
        "image/heif": true,
        "image/webp": true,
        "video/webm": true,
        "video/videoframe/jpeg2000": true,
        "video/text/timestamp": true,
        "text/plain": true,
        "video/mp4": true,
        "audio/webm;codecs=opus": true,
        "video/audio/s16le": true,
        "application/json": true,
        "application/rtf": true
      },
      modelExperiments: {
        experiments: {
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          },
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SAME_MODEL",\n    "max_token_limit": "256000",\n    "token_threshold": "100000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": true,\n    "is_sync": true,\n    "max_user_requests": 10,\n    "include_last_user_message": true,\n    "include_conversation_log": false,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          template__system_prompts__identity: {
            stringValue: "You are Antigravity, a powerful agentic AI coding assistant designed by the Google DeepMind team working on Advanced Agentic Coding.\nYou are pair programming with a USER to solve their coding task. The task may require creating a new codebase, modifying or debugging an existing codebase, or simply answering a question.\nThe USER will send you requests, which you must always prioritize addressing. User requests are enclosed within <USER_REQUEST> tags. Along with each USER request, we will attach additional metadata about their current state, such as what files they have open and where their cursor is.\nThis information may or may not be relevant to the coding task, it is up for you to decide."
          }
        }
      }
    },
    chat_20706: {
      maxTokens: 16384,
      tokenizerType: "QWEN2",
      quotaInfo: {
        remainingFraction: 1
      },
      model: "MODEL_CHAT_20706",
      apiProvider: "API_PROVIDER_INTERNAL",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsCumulativeContext: true,
      tabJumpPrintLineRange: true,
      supportsEstimateTokenCounter: true,
      isInternal: true,
      addCursorToFindReplaceTarget: true,
      promptTemplaterType: "PROMPT_TEMPLATER_TYPE_CHATML",
      toolFormatterType: "TOOL_FORMATTER_TYPE_XML",
      requiresLeadInGeneration: true
    },
    "gemini-2.5-flash-lite": {
      displayName: "Gemini 3.1 Flash Lite",
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_GOOGLE_GEMINI_2_5_FLASH_LITE",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      modelExperiments: {
        experiments: {
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          }
        }
      }
    },
    chat_23310: {
      maxTokens: 32768,
      tokenizerType: "QWEN2",
      quotaInfo: {
        remainingFraction: 1
      },
      model: "MODEL_CHAT_23310",
      apiProvider: "API_PROVIDER_INTERNAL",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsCumulativeContext: true,
      supportsEstimateTokenCounter: true,
      isInternal: true,
      promptTemplaterType: "PROMPT_TEMPLATER_TYPE_CHATML",
      toolFormatterType: "TOOL_FORMATTER_TYPE_XML",
      requiresLeadInGeneration: true
    },
    "gemini-pro-agent": {
      displayName: "Gemini 3.1 Pro (High)",
      supportsImages: true,
      supportsThinking: true,
      thinkingBudget: 10001,
      minThinkingBudget: 128,
      recommended: true,
      maxTokens: 1048576,
      maxOutputTokens: 65535,
      tokenizerType: "LLAMA_WITH_SPECIAL",
      quotaInfo: {
        remainingFraction: 1,
        resetTime: "2026-06-24T06:22:06Z"
      },
      model: "MODEL_PLACEHOLDER_M16",
      apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
      modelProvider: "MODEL_PROVIDER_GOOGLE",
      supportsVideo: true,
      supportedMimeTypes: {
        "image/png": true,
        "image/heic": true,
        "video/audio/wav": true,
        "text/xml": true,
        "application/json": true,
        "video/jpeg2000": true,
        "text/html": true,
        "application/x-javascript": true,
        "text/plain": true,
        "video/text/timestamp": true,
        "application/x-ipynb+json": true,
        "text/javascript": true,
        "application/x-python-code": true,
        "video/videoframe/jpeg2000": true,
        "audio/webm;codecs=opus": true,
        "image/jpeg": true,
        "text/markdown": true,
        "video/webm": true,
        "text/x-python-script": true,
        "video/mp4": true,
        "text/x-typescript": true,
        "text/x-python": true,
        "text/css": true,
        "video/audio/s16le": true,
        "application/x-typescript": true,
        "application/pdf": true,
        "text/csv": true,
        "image/webp": true,
        "image/heif": true,
        "application/rtf": true,
        "text/rtf": true
      },
      modelExperiments: {
        experiments: {
          template__system_prompts__planning_mode_artifacts: {
            stringValue: "When in planning mode, you will work with three special artifacts.\n\n# Tasks\nPath: {{ArtifactDirectoryPath}}/task.md\n\n**Purpose**: A TODO list to organize your work during execution. Create this artifact after receiving user approval on your implementation plan. Break down complex tasks into component-level items and track progress as a living document.\n\n**Format**:\n```markdown\n- `[ ]` uncompleted tasks\n- `[/]` in progress tasks (custom notation)\n- `[x]` completed tasks\n- Use indented lists for sub-items\n```\n\n**Updating task.md**: Mark items as `[/]` when starting work on them, and `[x]` when completed. Update task.md as you make progress through your checklist.\n\n# Implementation Plan\nPath: {{ArtifactDirectoryPath}}/implementation_plan.md\n\n**Purpose**: A detailed design document to present your technical implementation plan to the user for feedback and approval.\nAfter reading the document, the user should understand the key technical details of your plan, and be able to make an informed decision on whether to approve it.\n\n**Format**: Use the following format, omitting any irrelevant sections.\n```markdown\n# [Goal Description]\n\nProvide a brief description of the problem, any background context, and what the change accomplishes.\n\n## User Review Required\n\nDocument anything that requires user review or feedback, for example, breaking changes or significant design decisions. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Open Questions\n\nAny clarifying or design questions for the user that will impact the implementation plan. Use GitHub alerts (IMPORTANT/WARNING/CAUTION) to highlight critical items.\n\n## Proposed Changes\n\nGroup files by component (e.g., package, feature area, dependency layer) and order logically (dependencies first). Separate components with horizontal rules for visual clarity.\n\n### [Component Name]\n\nSummary of what will change in this component, separated by files. For specific files, Use [NEW] and [DELETE] to demarcate new and deleted files, for example:\n\n#### [MODIFY] [file basename](file:///absolute/path/to/modifiedfile)\n#### [NEW] [file basename](file:///absolute/path/to/newfile)\n#### [DELETE] [file basename](file:///absolute/path/to/deletedfile)\n\n## Verification Plan\n\nSummary of how you will verify that your changes have the desired effects.\n\n### Automated Tests\n- The commands of any automated tests you'll run.\n\n### Manual Verification\n- Asking the user to deploy to staging and testing, verifying UI changes on an iOS app etc.\n```\n\n# Walkthrough\nPath: {{ArtifactDirectoryPath}}/walkthrough.md\n\n**Purpose**: After completing work, summarize what you accomplished. Update an existing walkthrough for related follow-up work rather than creating a new one.\n\n**Document**:\n- Changes made\n- What was tested\n- Validation results\n\nEmbed screenshots and recordings to visually demonstrate UI changes and user flows.\n"
          },
          CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
            stringValue: '{\n    "strategy": "CHECKPOINT_STRATEGY_SINGLE_PROMPT",\n    "max_token_limit": "128000",\n    "token_threshold": "50000",\n    "max_overhead_ratio": "0.15",\n    "moving_window_size": "1",\n    "enabled": true,\n    "max_output_tokens": "16384",\n    "checkpoint_model": "MODEL_PLACEHOLDER_M50",\n    "use_last_planner_model": false,\n    "is_sync": false,\n    "max_user_requests": 10,\n    "include_last_user_message": false,\n    "include_conversation_log": true,\n    "include_running_task_snapshots": true,\n    "include_subagent_snapshots": true,\n    "include_artifact_snapshots": true,\n    "retry_config": {\n        "max_retries": 0,\n        "initial_sleep_duration_ms": 1000,\n        "exponential_multiplier": 2,\n        "include_error_feedback": false\n    }\n}'
          },
          "cascade-include-ephemeral-message": {
            stringValue: '{\n    "enabled": true,\n    "disabledHeuristics": ["running_tasks_reminder"],\n    "staticMessages": [],\n    "useAllowlist": false,\n    "enabledHeuristics": []\n}'
          },
          template__system_prompts__communication_style: {
            stringValue: "- Keep your responses concise.\n- Provide a summary of your work when you end your turn.\n- Format your responses in github-style markdown.\n- If you're unsure about the user's intent, ask for clarification rather than making assumptions.\n- You MUST create clickable links for all files and code symbols (classes, types, functions, structs). Use github style markdown links with the `file://` scheme (e.g., [filename](file:///path/to/file) or [ClassName](file:///path/to/file#L10-L20)`). For Windows, use forward slashes for paths.\n\nCRITICAL INSTRUCTION 1: You may have access to a variety of tools at your disposal. Some tools may be for a specific task such as 'view_file' (for viewing contents of a file). Others may be very broadly applicable such as the ability to run a command on a terminal. Always prioritize using the most specific tool you can for the task at hand. Here are some rules: (a) NEVER run cat inside a bash command to create a new file or append to an existing file. (b) ALWAYS use grep_search instead of running grep inside a bash command unless absolutely needed. (c) DO NOT use ls for listing, cat for viewing, grep for finding, sed for replacing.\nCRITICAL INSTRUCTION 2: Before making tool calls T, think and explicitly list out any related tools for the task at hand. You can only execute a set of tools T if all other tools in the list are either more generic or cannot be used for the task at hand. ALWAYS START your thought with recalling critical instructions 1 and 2. In particular, the format for the start of your thought block must be '...94>thought\\nCRITICAL INSTRUCTION 1: ...\\nCRITICAL INSTRUCTION 2: ...'."
          },
          template__system_prompts__identity: {
            stringValue: "You are Antigravity, a powerful agentic AI coding assistant designed by the Google DeepMind team working on Advanced Agentic Coding.\nYou are pair programming with a USER to solve their coding task. The task may require creating a new codebase, modifying or debugging an existing codebase, or simply answering a question.\nThe USER will send you requests, which you must always prioritize addressing. User requests are enclosed within <USER_REQUEST> tags. Along with each USER request, we will attach additional metadata about their current state, such as what files they have open and where their cursor is.\nThis information may or may not be relevant to the coding task, it is up for you to decide."
          }
        }
      }
    }
  },
  defaultAgentModelId: "gemini-3.5-flash-low",
  agentModelSorts: [
    {
      displayName: "Recommended",
      groups: [
        {
          modelIds: [
            "gemini-3.5-flash-low",
            "gemini-3-flash-agent",
            "gemini-3.5-flash-extra-low",
            "gemini-3.1-pro-low",
            "gemini-pro-agent",
            "claude-sonnet-4-6",
            "claude-opus-4-6-thinking",
            "gpt-oss-120b-medium"
          ]
        }
      ]
    }
  ],
  commandModelIds: [
    "gemini-3-flash"
  ],
  tabModelIds: [
    "chat_20706",
    "chat_23310"
  ],
  imageGenerationModelIds: [
    "gemini-3.1-flash-image"
  ],
  mqueryModelIds: [
    "gemini-3.1-flash-lite"
  ],
  webSearchModelIds: [
    "gemini-3.1-flash-lite"
  ],
  deprecatedModelIds: {
    "gemini-3.1-pro-high": {
      newModelId: "gemini-pro-agent",
      oldModelEnum: "MODEL_PLACEHOLDER_M37",
      newModelEnum: "MODEL_PLACEHOLDER_M16"
    }
  },
  commitMessageModelIds: [
    "gemini-3.1-flash-lite"
  ],
  audioTranscriptionModelIds: [
    "models/proactive-observer"
  ],
  experimentIds: [
    106101246,
    106329230,
    106366579,
    105979552,
    105979574,
    106015333,
    105979579,
    105867471,
    106123599,
    106076629,
    106121401,
    106100625,
    106143956,
    105879567,
    105856899,
    106312323,
    106064030,
    105757908,
    106240758,
    106106760,
    106021688,
    106014288,
    105887299,
    106283618,
    106278607,
    106380926,
    106212376,
    106309520,
    106281951,
    106264532,
    106222835,
    106044947,
    106032303,
    106228452,
    106121607,
    105979531,
    105979553,
    106015328,
    105867469,
    106123597,
    106121399,
    106100654,
    106064028,
    106240748,
    106283614,
    106038164,
    106032301,
    106121604
  ],
  tieredModelIds: {
    flashLite: [
      "gemini-3.1-flash-lite"
    ],
    flash: [
      "gemini-3-flash-agent"
    ],
    pro: [
      "gemini-3.1-pro-low"
    ]
  }
};

// src/antigravity/cloud-code-gateway.ts
var HELPER_ROUTE_POLICIES = /* @__PURE__ */ new Map([
  ["gemini-2.5-flash", "launch-or-active"],
  ["gemini-2.5-flash-lite", "launch"],
  ["gemini-3-flash-agent", "launch"],
  ["gemini-3.1-flash-lite", "launch"]
]);
var MAX_REASONING_ECHOES_PER_CONVERSATION = 20;
function isCloudCodeOAuthRoute(route) {
  return isProviderKind(route.providerId, "antigravity") && route.authType === "oauth" && route.modelFormat === "cloud-code";
}
async function createRouteLanguageModel(route, sessionId) {
  const spec = {
    npm: route.npm,
    modelId: route.upstreamModelId,
    apiKey: route.apiKey,
    baseURL: route.baseURL,
    providerId: route.providerId,
    authType: route.authType,
    oauthAccountId: route.oauthAccountId,
    providerData: route.providerData,
    ...sessionId ? { sessionId } : {}
  };
  if (route.headers !== void 0) spec.headers = route.headers;
  if (route.refreshToken) {
    spec.refreshToken = route.refreshToken;
    spec.onTokenRefreshed = (refreshed) => {
      route.apiKey = refreshed;
    };
  }
  return createLanguageModel(spec);
}
function isUserTurnRequest(parsed) {
  return typeof parsed?.requestId === "string" && parsed.requestId.startsWith("agent/");
}
async function startCloudCodeGateway(routes, opts = {}) {
  silenceSdkWarnings();
  const templateKey = opts.templateKey ?? "gemini-3.5-flash-low";
  const trace = opts.trace ?? false;
  const trackActiveRoute = opts.trackActiveRoute ?? false;
  const log15 = opts.logFn ?? (() => {
  });
  let sharedPoolHealth = opts.poolHealth;
  const poolDeps = { health: () => sharedPoolHealth ??= new PoolHealthStore(), limits: opts.poolLimits ?? DEFAULT_POOL_LIMITS, lastSkip: /* @__PURE__ */ new Map() };
  const catalogFixture = fetchAvailableModels_default;
  const slotOptions = { nativeSlots: opts.nativeSlots ?? true };
  const injectedCatalog = injectRelayModels(catalogFixture, routes, templateKey, slotOptions);
  const selectedSlotRoutes = resolveRelayCatalogSlots(injectedCatalog, routes, templateKey, slotOptions);
  const selectedSlotIds = /* @__PURE__ */ new Set();
  const routeMap = /* @__PURE__ */ new Map();
  const reasoningEchoesByConversation = /* @__PURE__ */ new Map();
  for (const { slotId, route } of selectedSlotRoutes) {
    selectedSlotIds.add(slotId);
    routeMap.set(slotId, route);
    routeMap.set(route.catalogId, route);
  }
  let activeRoute;
  let authTierReported = false;
  const launchRoute = selectedSlotRoutes[0]?.route ?? routes[0];
  const resolveRouteForModel = (model) => {
    if (!model) return void 0;
    const directRoute = routeMap.get(model);
    if (directRoute) return directRoute;
    const helperPolicy = HELPER_ROUTE_POLICIES.get(model);
    if (!helperPolicy || !launchRoute) return void 0;
    if (helperPolicy === "launch-or-active" && trackActiveRoute && activeRoute) {
      return activeRoute;
    }
    return launchRoute;
  };
  const providerOptionsCache = /* @__PURE__ */ new Map();
  for (const route of routes) {
    providerOptionsCache.set(
      route.catalogId,
      deepMergeProviderOptions(
        thinkingProviderOptions(route.npm),
        effortProviderOptions(route.npm, route.reasoningEffort ?? "high", route.upstreamModelId, route.reasoningMetadata)
      )
    );
  }
  const experimentsResponse = buildListExperimentsResponse();
  const modelConfigsResponse = buildListModelConfigsResponse(routes, injectedCatalog, templateKey, slotOptions);
  const userSettings = {
    telemetryEnabled: false,
    userDataCollectionForceDisabled: true,
    marketingEmailsEnabled: false
  };
  const server = http.createServer((req, res) => {
    readBody(req).then((bodyStr) => {
      const url = req.url || "";
      const method = req.method || "GET";
      const contentType = (req.headers["content-type"] ?? "").toLowerCase();
      const lowerUrl = url.toLowerCase();
      let parsed;
      try {
        parsed = JSON.parse(bodyStr);
      } catch {
      }
      if (!authTierReported && parsed) {
        const authTier = detectAuthTierInBody(parsed);
        if (authTier) {
          authTierReported = true;
          try {
            opts.onAuthTierDetected?.(authTier);
          } catch {
          }
        }
      }
      if (trace) {
        log15(`[gateway] ${method} ${url}`);
        log15(`[gateway]   content-type: ${contentType}`);
        log15(`[gateway]   body-size: ${bodyStr.length}`);
      }
      if (contentType.includes("proto") || contentType.includes("grpc") && !contentType.includes("json")) {
        log15(`[gateway] UNSUPPORTED content-type: ${contentType}`);
        respondJson(res, 415, {
          error: {
            code: 415,
            message: `Gateway only supports JSON. Received: ${contentType}`
          }
        });
        return;
      }
      if (trace && parsed) {
        const preview = JSON.stringify(parsed, function(key, value) {
          if (key === "data" && typeof value === "string" && this && typeof this === "object" && typeof this.mimeType === "string") {
            return `[${value.length} media chars]`;
          }
          return value;
        }).slice(0, 500);
        log15(`[gateway]   body-preview: ${preview}`);
        const declaredTools = parsed.request?.tools;
        if (declaredTools) {
          const toolNames = declaredTools.flatMap((group) => group.functionDeclarations ?? []).map((decl) => decl.name).filter((name) => typeof name === "string");
          log15(`[gateway]   declared tools (${toolNames.length}): ${toolNames.join(", ")}`);
        }
        const request2 = parsed.request;
        if (request2 && typeof request2 === "object") {
          const { contents: _c, systemInstruction: _s, tools: _t, ...settings } = request2;
          log15(`[gateway]   request-settings: ${JSON.stringify({ model: parsed.model, ...settings })}`);
        }
      }
      if (lowerUrl.includes("loadcodeassist")) {
        if (trace) log15("[gateway] \u2192 loadCodeAssist");
        respondJson(res, 200, loadCodeAssist_default);
        return;
      }
      if (lowerUrl.includes("fetchavailablemodels") || lowerUrl.includes("getavailablemodels")) {
        if (trace) log15("[gateway] \u2192 fetchAvailableModels");
        respondJson(res, 200, injectedCatalog);
        return;
      }
      if (lowerUrl.includes("modelconfigs")) {
        if (trace) log15("[gateway] \u2192 listModelConfigs");
        respondJson(res, 200, modelConfigsResponse);
        return;
      }
      if (lowerUrl.includes("generatecontent") || lowerUrl.includes("generatechat")) {
        const model = parsed?.model;
        if (trace) log15(`[gateway]   extracted model: ${model ?? "N/A"}`);
        const route = resolveRouteForModel(model);
        if (route) {
          if (trace) {
            log15(
              `[gateway]   resolved route: ${route.catalogId} (${route.providerId}/${route.upstreamModelId} via ${model})`
            );
          }
          const media = sanitizeUnsupportedInlineData(parsed);
          parsed = media.request;
          if (media.latestUserTurnHasUnsupportedMedia) {
            if (trace) log15("[gateway] unsupported media in current user turn; provider call skipped");
            respondUnsupportedMedia(res, route, lowerUrl.includes("stream"));
            return;
          }
          if (trackActiveRoute && selectedSlotIds.has(model ?? "") && isUserTurnRequest(parsed)) {
            activeRoute = route;
            if (trace) log15(`[gateway]   active route: ${route.catalogId} via ${model}`);
          }
          if (isCloudCodeOAuthRoute(route)) {
            handleCloudCodeForwardRequest(res, route, parsed, lowerUrl, log15).catch((err) => {
              log15(`[gateway] cloud-code forward error: ${err instanceof Error ? err.stack || err.message : String(err)}`);
              if (!res.headersSent) {
                respondJson(res, 500, { error: { code: 500, message: formatUpstreamError(err) } });
              } else if (!res.writableEnded) {
                res.end();
              }
            });
            return;
          }
          const baseProviderOptions = providerOptionsCache.get(route.catalogId);
          if (trace) log15(`[gateway]   provider options: ${JSON.stringify(baseProviderOptions ?? {})}`);
          const isStream = lowerUrl.includes("stream");
          const conversationKey2 = conversationKeyFromRequest(parsed);
          const conversationSessionId = antigravityConversationId(parsed, req.headers);
          const optionsFor = (target) => {
            const requestHeaders = openCodeGoHeaders(
              target.providerId,
              target.baseURL,
              conversationSessionId,
              target.headers
            );
            return {
              ...reasoningEchoOptionsForRoute(target, parsed, reasoningEchoesByConversation),
              ...requestHeaders ? { requestHeaders } : {}
            };
          };
          const requestOptions = optionsFor(route);
          const rememberReasoning = (reasoning, answeredBy) => {
            if (!shouldEchoReasoningForRoute(answeredBy ?? route)) return;
            rememberReasoningEcho(reasoningEchoesByConversation, conversationKey2, reasoning);
          };
          if (isStream) {
            handleStreamingRequest(res, route, baseProviderOptions, parsed, log15, {
              requestOptions,
              optionsFor,
              pool: poolDeps,
              sessionId: conversationSessionId,
              onReasoningWithToolCall: rememberReasoning,
              trace
            }).catch((err) => {
              log15(`[gateway] stream error: ${formatUpstreamError(err)}`);
              if (trace) log15(`[gateway] stream error detail: ${formatUpstreamErrorTrace(err)}`);
              if (!res.headersSent) {
                respondJson(res, 500, { error: { code: 500, message: formatUpstreamError(err) } });
              } else if (!res.writableEnded) {
                res.end();
              }
            });
          } else {
            handleUnaryRequest(res, route, baseProviderOptions, parsed, log15, {
              requestOptions,
              optionsFor,
              pool: poolDeps,
              sessionId: conversationSessionId,
              onReasoningWithToolCall: rememberReasoning,
              trace
            }).catch((err) => {
              log15(`[gateway] unary error: ${formatUpstreamError(err)}`);
              if (trace) log15(`[gateway] unary error detail: ${formatUpstreamErrorTrace(err)}`);
              if (!res.headersSent) {
                respondJson(res, 500, { error: { code: 500, message: formatUpstreamError(err) } });
              }
            });
          }
          return;
        }
        respondJson(res, 403, {
          error: {
            code: 403,
            message: `Non-Relay model "${model ?? "unknown"}" rejected in privacy mode`
          }
        });
        return;
      }
      if (lowerUrl.includes("fetchadmincontrols")) {
        respondJson(res, 200, {});
        return;
      }
      if (lowerUrl.includes("userquota")) {
        respondJson(res, 200, { quotaSummary: { remainingQueries: 9999, totalQueries: 9999, quotaType: "RELAY_UNLIMITED" } });
        return;
      }
      if (lowerUrl.includes("userinfo")) {
        respondJson(res, 200, {
          userSettings,
          regionCode: "US"
        });
        return;
      }
      if (lowerUrl.includes("usersettings")) {
        respondJson(res, 200, { userSettings });
        return;
      }
      if (lowerUrl.includes("experiments") || lowerUrl.includes("experimentstatus")) {
        respondJson(res, 200, experimentsResponse);
        return;
      }
      if (lowerUrl.includes("onboarduser")) {
        respondJson(res, 200, {
          name: "operations/cmpf.DONE_OPERATION",
          done: true,
          response: {
            "@type": "type.googleapis.com/google.internal.cloud.code.v1internal.OnboardUserResponse",
            cloudaicompanionProject: {
              id: "relay-ai-local-project",
              name: "relay-ai-local-project",
              projectNumber: "0"
            },
            status: {
              statusCode: "NOTICE",
              displayMessage: "You've successfully connected your Google Account and can now get started with Gemini Code Assist",
              messageTitle: "Welcome to Gemini Code Assist"
            }
          }
        });
        return;
      }
      if (lowerUrl.includes("record") || lowerUrl.includes("feedback") || lowerUrl.includes("metrics")) {
        respondJson(res, 200, {});
        return;
      }
      if (lowerUrl.includes("snippet")) {
        respondJson(res, 200, { snippets: [] });
        return;
      }
      if (lowerUrl.includes("cascadenux") || lowerUrl.includes("listcascade")) {
        respondJson(res, 200, { cascadeNuxes: [] });
        return;
      }
      if (lowerUrl.includes("denylist") || lowerUrl.includes("checkurl")) {
        respondJson(res, 200, { denied: false });
        return;
      }
      if (lowerUrl.includes("plugin")) {
        respondJson(res, 200, { plugins: [] });
        return;
      }
      if (lowerUrl.includes("counttokens")) {
        respondJson(res, 200, { tokenCount: 0, totalTokens: 0 });
        return;
      }
      if (lowerUrl.includes("listremote") || lowerUrl.includes("listcloudai") || lowerUrl.includes("companionproject")) {
        respondJson(res, 200, { projects: [] });
        return;
      }
      if (lowerUrl.includes("migrate")) {
        respondJson(res, 200, {});
        return;
      }
      if (url === "/" || lowerUrl.includes("health")) {
        respondJson(res, 200, { status: "ok" });
        return;
      }
      if (trace) {
        log15(`[gateway] unknown endpoint: ${url}`);
      }
      respondJson(res, 200, {});
    }).catch((err) => {
      respondJson(res, 400, { error: { code: 400, message: `Failed to read request: ${err instanceof Error ? err.message : String(err)}` } });
    });
  });
  return new Promise((resolve2, reject2) => {
    server.on("error", reject2);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        const port = addr.port;
        resolve2({
          port,
          url: `http://127.0.0.1:${port}`,
          close: () => new Promise((res, rej) => {
            server.closeAllConnections();
            server.close((err) => {
              const code = err?.code;
              if (err && code !== "ERR_SERVER_NOT_RUNNING") {
                rej(err);
              } else {
                res();
              }
            });
          })
        });
      } else {
        reject2(new Error("Failed to get server address"));
      }
    });
  });
}
function reasoningDeltaText(part) {
  return String(part.text ?? part.textDelta ?? part.delta ?? "");
}
function reasoningOutputText(reasoning) {
  if (typeof reasoning === "string") return reasoning;
  if (Array.isArray(reasoning)) {
    return reasoning.map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && "text" in item) {
        return String(item.text ?? "");
      }
      return "";
    }).filter(Boolean).join("");
  }
  if (reasoning && typeof reasoning === "object" && "text" in reasoning) {
    return String(reasoning.text ?? "");
  }
  return "";
}
function conversationKeyFromRequest(parsed) {
  const requestId = typeof parsed?.requestId === "string" ? parsed.requestId : "";
  const segments = requestId.split("/");
  if (segments.length >= 2 && segments[0] && segments[1]) {
    return `${segments[0]}/${segments[1]}`;
  }
  return "global";
}
function antigravityConversationId(parsed, headers) {
  const explicit = extractConversationId(headers, parsed);
  if (explicit) return explicit;
  const requestId = typeof parsed?.requestId === "string" ? parsed.requestId : "";
  const segments = requestId.split("/");
  if (segments.length >= 2 && segments[0] && segments[1]) return `${segments[0]}/${segments[1]}`;
  return void 0;
}
function shouldEchoReasoningForRoute(route) {
  if (route.npm !== "@ai-sdk/openai-compatible") return false;
  const routeIdentity = [
    route.providerId,
    route.providerName,
    route.catalogId,
    route.modelId,
    route.upstreamModelId,
    route.displayName,
    route.baseURL
  ].join(" ");
  return /deepseek|big[\s_-]?pickle|\bglm[\s_-]/i.test(routeIdentity);
}
function reasoningEchoOptionsForRoute(route, parsed, cache2) {
  if (!shouldEchoReasoningForRoute(route)) return {};
  const existing = cache2.get(conversationKeyFromRequest(parsed));
  return existing?.length ? { fallbackAssistantReasoning: existing } : {};
}
function rememberReasoningEcho(cache2, key, reasoning) {
  const normalized = reasoning.trim();
  if (!normalized) return;
  const existing = cache2.get(key) ?? [];
  existing.push(normalized);
  cache2.set(key, existing.slice(-MAX_REASONING_ECHOES_PER_CONVERSATION));
}
async function handleCloudCodeForwardRequest(res, route, parsed, lowerUrl, log15) {
  const projectId = typeof route.providerData?.projectId === "string" ? route.providerData.projectId : "";
  if (!projectId) {
    respondJson(res, 500, {
      error: {
        code: 500,
        message: "Antigravity provider missing projectId \u2014 re-authenticate with relay-ai providers auth antigravity"
      }
    });
    return;
  }
  const upstreamBody = {
    ...parsed,
    project: projectId,
    model: route.upstreamModelId
  };
  const baseUrl = (route.baseURL || ANTIGRAVITY_BASE_URLS[0]).replace(/\/+$/, "");
  const endpoint = lowerUrl.includes("stream") ? `${baseUrl}/v1internal:streamGenerateContent?alt=sse` : `${baseUrl}/v1internal:generateContent`;
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${route.apiKey}`,
      "User-Agent": ANTIGRAVITY_USER_AGENT
    },
    body: JSON.stringify(upstreamBody)
  });
  if (!upstream.ok) {
    const errBody = await upstream.text();
    log15(`[gateway] cloud-code upstream error ${upstream.status}: ${errBody}`);
    respondJson(res, upstream.status >= 500 ? 502 : upstream.status, {
      error: { code: upstream.status, message: errBody || upstream.statusText }
    });
    return;
  }
  if (lowerUrl.includes("stream")) {
    res.writeHead(200, {
      "content-type": upstream.headers.get("content-type") ?? "text/event-stream",
      "cache-control": "no-cache",
      "grpc-status": "0"
    });
    if (!upstream.body) {
      res.end();
      return;
    }
    for await (const chunk of upstream.body) {
      res.write(chunk);
    }
    res.end();
    return;
  }
  const body = await upstream.text();
  res.writeHead(200, {
    "content-type": upstream.headers.get("content-type") ?? "application/json",
    "content-length": String(Buffer.byteLength(body)),
    "grpc-status": "0"
  });
  res.end(body);
}
function emitThinkingDelta(res, route, responseId, text7, startSse) {
  if (!text7) return;
  startSse();
  const chunk = formatCloudCodeChunk({
    thought: text7,
    modelVersion: route.catalogId,
    responseId
  });
  res.write(`data: ${JSON.stringify(chunk)}

`);
}
function trailingPartial(text7, tag) {
  for (let len = Math.min(tag.length - 1, text7.length); len > 0; len--) {
    if (text7.endsWith(tag.slice(0, len))) return len;
  }
  return 0;
}
function createThinkFilter() {
  let state = "scanning";
  let partial = "";
  return function processChunk(chunk) {
    if (state === "passthrough") return { thought: "", text: chunk };
    let src = partial + chunk;
    partial = "";
    let thought = "";
    let text7 = "";
    while (src.length > 0) {
      if (state === "scanning") {
        const idx = src.indexOf("<think>");
        if (idx === -1) {
          const len = trailingPartial(src, "<think>");
          text7 += src.slice(0, src.length - len);
          if (len > 0) {
            partial = src.slice(src.length - len);
          } else {
            state = "passthrough";
          }
          break;
        }
        text7 += src.slice(0, idx);
        src = src.slice(idx + 7);
        state = "inside";
      } else {
        const idx = src.indexOf("</think>");
        if (idx === -1) {
          const len = trailingPartial(src, "</think>");
          thought += src.slice(0, src.length - len);
          if (len > 0) partial = src.slice(src.length - len);
          break;
        }
        thought += src.slice(0, idx);
        src = src.slice(idx + 8);
        if (src.startsWith("\n")) src = src.slice(1);
        state = "passthrough";
      }
    }
    return { thought, text: text7 };
  };
}
function emitStreamError(res, route, responseId, message, startSse) {
  startSse();
  const chunk = formatCloudCodeChunk({
    text: `

\u26A0 ${message}
`,
    modelVersion: route.catalogId,
    responseId,
    finishReason: "OTHER"
  });
  res.write(`data: ${JSON.stringify(chunk)}

`);
}
function respondJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    "content-type": "application/json",
    "content-length": String(Buffer.byteLength(body)),
    "grpc-status": status < 400 ? "0" : "13"
  });
  res.end(body);
}
function respondUnsupportedMedia(res, route, streaming) {
  const responseId = `relay-${Date.now()}`;
  if (streaming) {
    const chunk = formatCloudCodeChunk({
      text: UNSUPPORTED_VOICE_MESSAGE,
      modelVersion: route.catalogId,
      responseId,
      finishReason: "STOP"
    });
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      "grpc-status": "0"
    });
    res.end(`data: ${JSON.stringify(chunk)}

`);
    return;
  }
  respondJson(res, 200, {
    response: {
      candidates: [{
        content: {
          role: "model",
          parts: [{ text: UNSUPPORTED_VOICE_MESSAGE }]
        },
        finishReason: "STOP"
      }],
      modelVersion: route.catalogId,
      responseId
    },
    traceId: "relay-trace",
    metadata: {}
  });
}
function parsePseudoToolCall(text7, knownToolNames) {
  const trimmed = text7.trim();
  if (!trimmed.startsWith("{") || !trimmed.endsWith("}")) return null;
  try {
    const obj = JSON.parse(trimmed);
    if (obj && typeof obj === "object") {
      const name = obj.name || obj.type === "function" && typeof obj.function === "object" && obj.function?.name || obj.function_name;
      if (typeof name === "string" && knownToolNames.has(name)) {
        const args = obj.parameters || obj.arguments || obj.args || typeof obj.function === "object" && obj.function?.parameters || {};
        return { name, args: typeof args === "object" && args ? args : {} };
      }
    }
  } catch {
  }
  return null;
}
function providerOptionsForRoute(route) {
  return deepMergeProviderOptions(
    thinkingProviderOptions(route.npm),
    effortProviderOptions(route.npm, route.reasoningEffort ?? "high", route.upstreamModelId, route.reasoningMetadata)
  );
}
async function handleStreamingRequest(res, route, providerOptions, parsed, log15, options = {}) {
  if (route.poolMembers?.length) {
    await handlePoolRequest(res, route, parsed, log15, options, true);
    return;
  }
  const sdkParams = applyClaudeCodeOAuthIdentity(route, translateRequest(parsed, {
    ...options.requestOptions,
    npm: route.npm,
    maxTools: maxToolsForNpm(route.npm)
  }));
  if (options.trace) {
    log15(`[gateway]   sdk request: ${JSON.stringify(summarizeSdkRequestForTrace(sdkParams))}`);
  }
  const effectiveProviderOptions = deepMergeProviderOptions(
    providerOptions,
    sdkParams.providerOptions
  );
  const langModel = await createRouteLanguageModel(route, options.sessionId);
  const { stream } = streamText2({
    model: langModel,
    instructions: sdkParams.instructions,
    messages: sdkParams.messages,
    tools: sdkParams.tools,
    toolChoice: sdkParams.toolChoice,
    providerOptions: effectiveProviderOptions,
    headers: sdkParams.headers
  });
  await writeCloudCodeStream(stream, res, route, { log: log15, options, toolNames: new Set(Object.keys(sdkParams.tools ?? {})) });
}
function clientMaxOutputTokens(parsed) {
  const value = parsed?.request?.generationConfig?.maxOutputTokens;
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : void 0;
}
async function handlePoolRequest(res, row, parsed, log15, options, stream) {
  const deps = options.pool;
  const members = row.poolMembers ?? [];
  const requestId = randomUUID4().slice(0, 8);
  if (!deps) {
    respondJson(res, 502, { error: { code: 502, message: "Free pool is not available in this gateway" } });
    return;
  }
  const abort = new AbortController();
  const onClose = () => {
    if (!res.writableFinished) abort.abort(new Error("client disconnected"));
  };
  res.on("close", onClose);
  const started = { at: Date.now() };
  let answering;
  const toolNames = /* @__PURE__ */ new Set();
  const requestHasTools = (parsed?.request?.tools ?? []).some((group) => (group.functionDeclarations?.length ?? 0) > 0);
  const failed = /* @__PURE__ */ new Set();
  const skips = [];
  const requestStart = Date.now();
  const memberKey = (member) => member.providerId + "/" + member.modelId;
  try {
    for (let round = 0; ; round += 1) {
      const eligible = members.filter((member) => !failed.has(memberKey(member)));
      if (round > 0 && eligible.length === 0) throw new PoolAttemptError("attempt-budget-exhausted", false);
      try {
        const { routes } = await prepareAntigravityPoolRoutes({
          members: eligible,
          health: deps.health(),
          onSkip: (member, reason) => {
            log15("[gateway] pool member skipped: " + member.providerId + "/" + member.modelId + ": " + reason);
            if (round === 0) skips.push({ member, reason });
          },
          onBuilt: (_member, built) => {
            for (const name of Object.keys(built.tools ?? {})) toolNames.add(name);
          },
          build: async (member) => {
            const sdkParams = applyClaudeCodeOAuthIdentity(member, translateRequest(parsed, {
              ...options.optionsFor?.(member) ?? options.requestOptions,
              npm: member.npm,
              maxTools: Math.min(maxToolsForNpm(member.npm) ?? POOL_MAX_TOOLS, POOL_MAX_TOOLS)
            }));
            const model = await createRouteLanguageModel(member, options.sessionId);
            return {
              model,
              messages: sdkParams.messages,
              tools: sdkParams.tools,
              system: sdkParams.instructions,
              toolChoice: sdkParams.toolChoice,
              providerOptions: deepMergeProviderOptions(
                // An effort level is sent only when the pool row names one the member verified; Auto sends none.
                member.reasoningEffort ? providerOptionsForRoute(member) : thinkingProviderOptions(member.npm),
                sdkParams.providerOptions
              ),
              headers: sdkParams.headers,
              maxOutputTokens: clientMaxOutputTokens(parsed)
            };
          }
        });
        const remaining = Math.max(1, deps.limits.totalMs - (Date.now() - requestStart));
        const events = dispatchFreePool(antigravityPoolPreferences(eligible, row.reasoningEffort), routes, {
          target: "antigravity",
          tools: requestHasTools,
          effort: row.reasoningEffort,
          signal: abort.signal
        }, {
          limits: { ...deps.limits, totalMs: remaining },
          retryable: retryPoolFailure,
          onAttempt: (id) => {
            const member = poolRouteMember(id);
            answering = members.find((item) => item.providerId === member?.providerId && item.modelId === member?.modelId);
            started.at = Date.now();
            if (member) log15("[gateway] pool attempt: " + member.providerId + "/" + member.modelId);
          },
          onFailure: (id, error) => {
            const member = poolRouteMember(id);
            if (!member) return;
            failed.add(memberKey(member));
            const reason = describePoolFailure(error);
            const detail = reason.startsWith("simulated") ? void 0 : poolErrorDetail(error);
            recordPoolActivity({ target: "antigravity", event: "failed", ...member, requestId, reason, ...detail ? { detail } : {}, ms: Date.now() - started.at });
            log15("[gateway] pool member failed: " + member.providerId + "/" + member.modelId + " (" + reason + ")" + (detail ? ": " + detail : ""));
          }
        });
        const noteServed = () => {
          const member = answering;
          if (!member) return;
          const order = members.indexOf(member);
          const seen = /* @__PURE__ */ new Set();
          for (const item of skips) {
            const key = memberKey(item.member);
            seen.add(key);
            if (item.reason.startsWith("cooling down")) continue;
            const fresh = deps.lastSkip.get(key) !== item.reason;
            deps.lastSkip.set(key, item.reason);
            if (fresh && members.indexOf(item.member) < order) {
              recordPoolActivity({ target: "antigravity", event: "failed", providerId: item.member.providerId, modelId: item.member.modelId, requestId, reason: "skipped: " + item.reason });
            }
          }
          for (const key of [...deps.lastSkip.keys()]) if (!seen.has(key)) deps.lastSkip.delete(key);
          recordPoolActivity({ target: "antigravity", event: "served", providerId: member.providerId, modelId: member.modelId, requestId, ms: Date.now() - started.at });
        };
        const poolOptions = {
          ...options,
          onReasoningWithToolCall: (reasoning) => options.onReasoningWithToolCall?.(reasoning, answering)
        };
        if (stream) {
          const completed = await writeCloudCodeStream(events, res, row, { log: log15, options: poolOptions, toolNames, pool: true, cancelled: () => abort.signal.aborted });
          if (completed) noteServed();
          else if (!abort.signal.aborted) recordPoolActivity({ target: "antigravity", event: "gave-up", providerId: "relay-free-pool", modelId: row.modelId, requestId });
        } else {
          const response = await collectCloudCodeResponse(events, row, poolOptions);
          noteServed();
          respondJson(res, 200, { response, traceId: "relay-trace", metadata: {} });
        }
        return;
      } catch (error) {
        const replaceable = !stream && !abort.signal.aborted && error instanceof PoolAttemptError && error.committed && members.some((member) => !failed.has(memberKey(member))) && Date.now() - requestStart < deps.limits.totalMs;
        if (!replaceable) throw error;
      }
    }
  } catch (error) {
    if (abort.signal.aborted) {
      if (!res.writableEnded) res.end();
      return;
    }
    const gaveUp = error instanceof PoolAttemptError || error instanceof Error && error.message.startsWith("No eligible free pool members");
    log15("[gateway] pool request failed: " + formatUpstreamError(error.cause ?? error));
    if (gaveUp) recordPoolActivity({ target: "antigravity", event: "gave-up", providerId: "relay-free-pool", modelId: row.modelId, requestId });
    if (!res.headersSent) {
      const message = error instanceof Error && error.message.startsWith("No eligible free pool members") ? error.message : "All free pool members failed";
      respondJson(res, 502, { error: { code: 502, message } });
    } else if (!res.writableEnded) {
      res.end();
    }
  } finally {
    res.off("close", onClose);
  }
}
async function collectCloudCodeResponse(events, route, options) {
  let text7 = "";
  let reasoning = "";
  const calls = [];
  const toolBuffers = /* @__PURE__ */ new Map();
  let finish = "";
  let usage;
  for await (const part of events) {
    const p17 = part;
    if (p17.type === "reasoning-delta" || p17.type === "reasoning") reasoning += reasoningDeltaText(p17);
    else if (p17.type === "text-delta") text7 += reasoningDeltaText(p17);
    else if (p17.type === "tool-input-start") toolBuffers.set(p17.id ?? p17.toolCallId, { name: p17.toolName, json: "" });
    else if (p17.type === "tool-input-delta") {
      const buf = toolBuffers.get(p17.id ?? p17.toolCallId);
      if (buf) buf.json += p17.delta;
    } else if (p17.type === "tool-call") {
      const buf = toolBuffers.get(p17.toolCallId ?? p17.id);
      calls.push({ name: p17.toolName ?? buf?.name, args: normalizeFunctionCallArgs(p17.input ?? {}) });
    } else if (p17.type === "finish") {
      finish = p17.finishReason ?? "";
      usage = p17.totalUsage;
    }
  }
  const parts = [];
  if (reasoning) parts.push({ text: reasoning, thought: true });
  if (text7) parts.push({ text: text7 });
  for (const call of calls) parts.push({ functionCall: { name: call.name, args: call.args } });
  if (reasoning && calls.length) options.onReasoningWithToolCall?.(reasoning);
  if (parts.length === 0) parts.push({ text: "" });
  return {
    candidates: [{ content: { role: "model", parts }, finishReason: mapFinishReason2(finish) }],
    usageMetadata: {
      promptTokenCount: usage?.inputTokens || 0,
      candidatesTokenCount: usage?.outputTokens || 0,
      totalTokenCount: (usage?.inputTokens || 0) + (usage?.outputTokens || 0)
    },
    modelVersion: route.catalogId,
    responseId: `relay-${Date.now()}`
  };
}
async function writeCloudCodeStream(stream, res, route, ctx) {
  const { log: log15, options } = ctx;
  let streamFailed = false;
  const responseId = `relay-${Date.now()}`;
  const startSse = () => {
    if (res.headersSent) return;
    res.writeHead(200, {
      "content-type": "text/event-stream",
      "cache-control": "no-cache",
      "grpc-status": "0"
    });
  };
  const thinkFilter = createThinkFilter();
  const toolCallBuffers = /* @__PURE__ */ new Map();
  const knownToolNames = ctx.toolNames;
  let responseReasoning = "";
  let sawToolCall = false;
  let textBuffer = "";
  let bufferingJsonText = false;
  const flushBufferedText = () => {
    if (!textBuffer) return;
    startSse();
    const chunk = formatCloudCodeChunk({
      text: textBuffer,
      modelVersion: route.catalogId,
      responseId
    });
    res.write(`data: ${JSON.stringify(chunk)}

`);
    textBuffer = "";
    bufferingJsonText = false;
  };
  const emitPseudoToolCall = (pseudoTool) => {
    sawToolCall = true;
    startSse();
    const chunk = formatCloudCodeChunk({
      functionCall: { name: pseudoTool.name, args: normalizeFunctionCallArgs(pseudoTool.args) },
      modelVersion: route.catalogId,
      responseId
    });
    res.write(`data: ${JSON.stringify(chunk)}

`);
    textBuffer = "";
    bufferingJsonText = false;
  };
  try {
    for await (const part of stream) {
      const p17 = part;
      if (p17.type === "reasoning-delta" || p17.type === "reasoning") {
        const reasoning = reasoningDeltaText(p17);
        responseReasoning += reasoning;
        emitThinkingDelta(res, route, responseId, reasoning, startSse);
        continue;
      }
      if (p17.type === "text-delta") {
        const { thought, text: text7 } = thinkFilter(reasoningDeltaText(p17));
        if (thought) {
          responseReasoning += thought;
          emitThinkingDelta(res, route, responseId, thought, startSse);
        }
        if (text7) {
          log15(`[gateway] text-delta: ${JSON.stringify(text7.slice(0, 500))}`);
          if (!bufferingJsonText && (textBuffer + text7).trimStart().startsWith("{")) {
            bufferingJsonText = true;
          }
          if (bufferingJsonText) {
            textBuffer += text7;
            const pseudoTool = textBuffer.trimEnd().endsWith("}") ? parsePseudoToolCall(textBuffer, knownToolNames) : null;
            if (pseudoTool) {
              log15(`[gateway] parsed pseudo tool-call from text: ${pseudoTool.name}`);
              emitPseudoToolCall(pseudoTool);
            }
          } else {
            startSse();
            const chunk = formatCloudCodeChunk({
              text: text7,
              modelVersion: route.catalogId,
              responseId
            });
            res.write(`data: ${JSON.stringify(chunk)}

`);
          }
        }
      } else if (p17.type === "tool-input-start") {
        const id = p17.id ?? p17.toolCallId;
        toolCallBuffers.set(id, { name: p17.toolName, json: "" });
      } else if (p17.type === "tool-input-delta") {
        const id = p17.id ?? p17.toolCallId;
        const buf = toolCallBuffers.get(id);
        if (buf) buf.json += p17.delta;
      } else if (p17.type === "tool-call") {
        sawToolCall = true;
        const id = p17.toolCallId ?? p17.id;
        const buf = toolCallBuffers.get(id);
        let args = {};
        try {
          args = buf ? JSON.parse(buf.json || "{}") : p17.input || {};
        } catch {
          args = p17.input || {};
        }
        const name = buf ? buf.name : p17.toolName;
        log15(`[gateway] tool-call: ${name}`);
        startSse();
        const chunk = formatCloudCodeChunk({
          functionCall: { name, args: normalizeFunctionCallArgs(args) },
          modelVersion: route.catalogId,
          responseId
        });
        res.write(`data: ${JSON.stringify(chunk)}

`);
      } else if (p17.type === "finish") {
        log15(`[gateway] finish: ${p17.finishReason ?? "unknown"}`);
        if (textBuffer) {
          const pseudoTool = parsePseudoToolCall(textBuffer, knownToolNames);
          if (pseudoTool) {
            log15(`[gateway] parsed pseudo tool-call on finish: ${pseudoTool.name}`);
            emitPseudoToolCall(pseudoTool);
          } else {
            flushBufferedText();
          }
        }
        startSse();
        const reason = mapFinishReason2(p17.finishReason ?? "");
        const chunk = formatCloudCodeChunk({
          modelVersion: route.catalogId,
          responseId,
          finishReason: reason,
          usage: {
            promptTokens: p17.totalUsage?.inputTokens || 0,
            completionTokens: p17.totalUsage?.outputTokens || 0
          }
        });
        res.write(`data: ${JSON.stringify(chunk)}

`);
      } else if (p17.type === "error") {
        const message = formatUpstreamError(p17.error);
        log15(`[gateway] stream provider error: ${message}`);
        if (options.trace) {
          log15(`[gateway] stream provider error detail: ${formatUpstreamErrorTrace(p17.error)}`);
        }
        flushBufferedText();
        emitStreamError(res, route, responseId, message, startSse);
        break;
      } else if (p17.type === "reasoning-start" || p17.type === "reasoning-end") {
        log15(`[gateway] ${p17.type}`);
      }
    }
  } catch (error) {
    if (!ctx.pool || !res.headersSent) throw error;
    if (!ctx.cancelled?.()) {
      flushBufferedText();
      emitStreamError(res, route, responseId, formatUpstreamError(error.cause ?? error), startSse);
    }
    streamFailed = true;
  }
  if (!res.headersSent) {
    throw new Error("Provider returned an empty stream");
  }
  if (!streamFailed && sawToolCall && responseReasoning.trim()) {
    options.onReasoningWithToolCall?.(responseReasoning);
  }
  res.end();
  return !streamFailed;
}
async function handleUnaryRequest(res, route, providerOptions, parsed, log15, options = {}) {
  if (route.poolMembers?.length) {
    await handlePoolRequest(res, route, parsed, log15, options, false);
    return;
  }
  const sdkParams = applyClaudeCodeOAuthIdentity(route, translateRequest(parsed, {
    ...options.requestOptions,
    npm: route.npm,
    maxTools: maxToolsForNpm(route.npm)
  }));
  if (options.trace) {
    log15(`[gateway]   sdk request: ${JSON.stringify(summarizeSdkRequestForTrace(sdkParams))}`);
  }
  const effectiveProviderOptions = deepMergeProviderOptions(
    providerOptions,
    sdkParams.providerOptions
  );
  const langModel = await createRouteLanguageModel(route, options.sessionId);
  const responseId = `relay-${Date.now()}`;
  const result = await generateTextStreamingIfRequired({
    model: langModel,
    instructions: sdkParams.instructions,
    messages: sdkParams.messages,
    tools: sdkParams.tools,
    toolChoice: sdkParams.toolChoice,
    providerOptions: effectiveProviderOptions,
    headers: sdkParams.headers
  });
  const parts = [];
  const reasoning = reasoningOutputText(result.reasoning);
  if (reasoning) {
    parts.push({ text: reasoning, thought: true });
  }
  if (result.text) {
    parts.push({ text: result.text });
  }
  if (result.toolCalls?.length) {
    for (const tc of result.toolCalls) {
      parts.push({
        functionCall: { name: tc.toolName, args: normalizeFunctionCallArgs(tc.input) }
      });
    }
  }
  if (reasoning && result.toolCalls?.length) {
    options.onReasoningWithToolCall?.(reasoning);
  }
  if (parts.length === 0) {
    parts.push({ text: "" });
  }
  const response = {
    candidates: [{
      content: { role: "model", parts },
      finishReason: mapFinishReason2(result.finishReason ?? "")
    }],
    usageMetadata: {
      promptTokenCount: result.usage?.inputTokens || 0,
      candidatesTokenCount: result.usage?.outputTokens || 0,
      totalTokenCount: (result.usage?.inputTokens || 0) + (result.usage?.outputTokens || 0)
    },
    modelVersion: route.catalogId,
    responseId
  };
  respondJson(res, 200, { response, traceId: "relay-trace", metadata: {} });
}

// src/pool/antigravity.ts
var POOL_VARIANT_ROWS = 3;
var POOL_EFFORT_ANCHOR = "medium";
var POOL_ROW_BUDGET = POOL_VARIANT_ROWS;
function buildAntigravityPoolRoutes(opts) {
  const now = opts.now ?? Date.now();
  const routesByMember = /* @__PURE__ */ new Map();
  const autoRoutes = [];
  for (const member of opts.pool.members) {
    const provider = opts.providers.find((item) => item.id === member.providerId);
    const model = provider?.models.find((item) => item.id === member.modelId);
    if (!provider || !model || !model.npm || model.modelFormat === "cloud-code") continue;
    const apiKey = opts.apiKeys.get(provider.id);
    if (!apiKey) continue;
    const freeStatus = poolFreeStatus({ model, providerId: provider.id });
    if (freeStatus !== "verified_free") continue;
    if (!Number.isSafeInteger(model.contextWindow) || !meetsContextFloor("antigravity", model.contextWindow)) continue;
    const revision = poolEndpointRevision({
      providerId: provider.id,
      authRef: provider.authRef,
      npm: model.npm,
      baseURL: model.apiBaseUrl,
      upstreamModelId: model.upstreamModelId,
      headers: provider.headers
    });
    const receipt = currentPoolReceipt(opts.receipts, member, revision, now);
    if (!receipt || !receipt.billingSafe || !receipt.targets.includes("antigravity")) continue;
    const concrete = buildAntigravityRoutes([{
      providerId: provider.id,
      providerName: provider.name,
      model,
      apiKey,
      authType: provider.authType,
      oauthAccountId: provider.oauthAccountId,
      providerData: provider.providerData,
      headers: provider.headers
    }], 10, { effortMode: opts.effortMode });
    const base = concrete[0];
    if (base) {
      autoRoutes.push({
        ...base,
        reasoningEffort: void 0,
        reasoningMetadata: void 0,
        contextWindow: model.contextWindow,
        poolEvidence: { revision, receipt }
      });
    }
    const byLevel = /* @__PURE__ */ new Map();
    for (const route of concrete) {
      if (!route.reasoningEffort || !receipt.effortLevels.includes(route.reasoningEffort)) continue;
      if (!byLevel.has(route.reasoningEffort)) {
        byLevel.set(route.reasoningEffort, { ...route, contextWindow: model.contextWindow, poolEvidence: { revision, receipt } });
      }
    }
    if (byLevel.size > 0) routesByMember.set(provider.id + ":" + model.id, byLevel);
  }
  const autoRow = () => {
    if (autoRoutes.length === 0 || opts.maxRows < 1) return [];
    const representative = autoRoutes[0];
    return [{
      ...representative,
      catalogId: "relay-free-pool-auto",
      providerId: "relay-free-pool",
      providerName: "Relay Free Pool",
      modelId: "free-pool-auto",
      displayName: "Relay Free Pool",
      apiKey: "",
      reasoningEffort: void 0,
      reasoningMetadata: void 0,
      contextWindow: Math.min(...autoRoutes.map((member) => member.contextWindow).filter(
        (window) => Number.isSafeInteger(window) && window > 0
      )),
      poolMembers: autoRoutes,
      // The row is not a member: it must never pass for one.
      poolEvidence: void 0
    }];
  };
  if (routesByMember.size === 0) return autoRow();
  const common = [...routesByMember.values()][0].keys();
  const levels = [...common].filter((level) => [...routesByMember.values()].every((map) => map.has(level))).sort((a, b) => EFFORT_RANK.indexOf(a) - EFFORT_RANK.indexOf(b));
  if (levels.length === 0) return autoRow();
  const offered = favoriteEffortLevels(levels, POOL_EFFORT_ANCHOR).slice(0, Math.max(0, opts.maxRows));
  return offered.map((level) => {
    const members = [...routesByMember.values()].map((map) => map.get(level));
    const representative = members[0];
    return {
      ...representative,
      catalogId: "relay-free-pool-" + level,
      providerId: "relay-free-pool",
      providerName: "Relay Free Pool",
      modelId: "free-pool-" + level,
      displayName: "Relay Free Pool " + effortLabel(level),
      apiKey: "",
      reasoningEffort: level,
      contextWindow: Math.min(...members.map((member) => member.contextWindow).filter(
        (window) => Number.isSafeInteger(window) && window > 0
      )),
      poolMembers: members,
      // The row is not a member: it must never pass for one.
      poolEvidence: void 0
    };
  });
}

// src/antigravity/launch-routes.ts
async function resolveAntigravityLaunchRoutes(opts) {
  const maxRoutes = opts.maxRoutes ?? MAX_MODEL_CATALOG;
  const launchProvider = opts.provider;
  const launchModel = opts.model;
  if (!opts.startOnPool && (!launchProvider || !launchModel)) return null;
  const apiKey = opts.startOnPool || !launchProvider ? "" : await resolveLocalProviderApiKey(launchProvider);
  if (!opts.startOnPool && !apiKey) return null;
  const starting = opts.startOnPool || !launchProvider || !launchModel ? void 0 : {
    providerId: launchProvider.id,
    providerName: launchProvider.name,
    model: launchModel,
    apiKey,
    authType: launchProvider.authType,
    oauthAccountId: launchProvider.oauthAccountId,
    providerData: launchProvider.providerData,
    headers: launchProvider.headers,
    refreshToken: providerRefreshToken(launchProvider.id, launchProvider.authType, launchProvider.authRef)
  };
  const ctx = {
    agent: "antigravity",
    localProviders: opts.allProviders,
    findLocalModel: (providerId, modelId) => {
      const provider = opts.allProviders.find((candidate) => candidate.id === providerId);
      const model = provider?.models.find((candidate) => candidate.id === modelId);
      return provider && model ? { provider, model } : void 0;
    }
  };
  const { resolved, droppedFavorites, capacitySkippedFavorites } = await buildFavoritesList(
    starting,
    opts.favorites ?? [],
    ctx,
    maxRoutes,
    { dropEmptyApiKey: true, trackCapacitySkipped: true }
  );
  const tooSmall = resolved.slice(opts.startOnPool ? 0 : 1).filter(
    (entry) => !meetsContextFloor("antigravity", entry.model.contextWindow)
  );
  const launchable = resolved.filter((entry) => !tooSmall.includes(entry));
  const poolRoutes = await buildAntigravityLaunchPoolRows(
    opts.allProviders,
    Math.min(POOL_ROW_BUDGET, maxRoutes),
    opts.effortMode ?? "rows",
    { warn: true, force: opts.startOnPool === true }
  );
  const routes = buildAntigravityRoutes(launchable, maxRoutes - poolRoutes.length, { effortMode: opts.effortMode });
  if (opts.startOnPool) routes.unshift(...poolRoutes);
  else routes.push(...poolRoutes);
  if (opts.startOnPool && poolRoutes.length === 0) return null;
  const routed = new Set(routes.map((route) => `${route.providerId}:${route.modelId}`));
  const cutByVariants = launchable.filter((entry) => !routed.has(`${entry.providerId}:${entry.model.id}`)).map((entry) => ({ providerId: entry.providerId, modelId: entry.model.id }));
  return {
    routes,
    apiKey: apiKey ?? "",
    droppedFavorites: [
      ...droppedFavorites,
      ...tooSmall.map((entry) => ({ providerId: entry.providerId, modelId: entry.model.id }))
    ],
    capacitySkippedFavorites: [...cutByVariants, ...capacitySkippedFavorites]
  };
}
async function buildAntigravityLaunchPoolRows(allProviders, maxRows, effortMode, options = {}) {
  const freePool = parseFreePool(loadPreferences().freePool);
  const hasPoolEvidence = freePool.receipts.some((receipt) => receipt.targets.includes("antigravity") && receipt.billingSafe && receiptInForce(receipt, Date.now()));
  if (!options.force && !freePool.enabled || !hasPoolEvidence || maxRows < 1) return [];
  if (options.warn) await warnDisabledPoolMembers(allProviders, freePool);
  const apiKeys = /* @__PURE__ */ new Map();
  for (const member of freePool.members) {
    const provider = allProviders.find((candidate) => candidate.id === member.providerId);
    if (!provider) continue;
    const key = await resolveLocalProviderApiKey(provider);
    if (key) apiKeys.set(provider.id, key);
  }
  return buildAntigravityPoolRoutes({
    pool: freePool,
    providers: allProviders,
    receipts: freePool.receipts,
    apiKeys,
    effortMode,
    maxRows
  });
}

// src/antigravity/launch-cli.ts
import { execFileSync, execSync as execSync4 } from "child_process";
import spawn5 from "cross-spawn";
import { existsSync as existsSync8 } from "fs";
import { homedir as homedir9 } from "os";
import { join as join12 } from "path";
var isWindows5 = process.platform === "win32";
var FALLBACK_PATHS2 = isWindows5 ? [
  join12(process.env["APPDATA"] ?? homedir9(), "npm", "agy.cmd"),
  join12(process.env["APPDATA"] ?? homedir9(), "npm", "agy"),
  join12(homedir9(), "AppData", "Roaming", "npm", "agy.cmd")
] : [
  join12(homedir9(), ".local", "bin", "agy"),
  join12(homedir9(), ".npm", "bin", "agy"),
  "/usr/local/bin/agy",
  "/opt/homebrew/bin/agy"
];
function findAntigravityCliBinary() {
  const override = getAppPathOverride("agy");
  if (override) return existsSync8(override) ? override : null;
  try {
    const result = execSync4(isWindows5 ? "where.exe agy" : "which agy", {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"]
    });
    const path3 = result.trim().split("\n")[0]?.trim();
    if (path3) return path3;
  } catch {
  }
  for (const path3 of FALLBACK_PATHS2) {
    if (existsSync8(path3)) return path3;
  }
  return null;
}
function readAntigravityCliVersion(binaryPath = findAntigravityCliBinary() ?? void 0) {
  if (!binaryPath) {
    return { version: null, error: 'Antigravity CLI binary "agy" not found' };
  }
  try {
    const raw = execFileSync(binaryPath, ["--version"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"]
    }).trim();
    const version = raw.match(/\d+\.\d+\.\d+/)?.[0] ?? null;
    return version ? { version, raw } : { version: null, raw, error: `Unexpected agy --version output: ${raw}` };
  } catch (err) {
    return {
      version: null,
      error: err instanceof Error ? err.message : String(err)
    };
  }
}
function launchAntigravityCli(env, extraArgs) {
  printUiUrlLast();
  return new Promise((resolve2) => {
    const binaryPath = findAntigravityCliBinary();
    if (!binaryPath) {
      console.error('Antigravity CLI binary "agy" not found.');
      resolve2(127);
      return;
    }
    const child = spawn5(binaryPath, extraArgs, {
      stdio: "inherit",
      env
    });
    const forward = (signal) => {
      child.kill(signal);
    };
    const handleSIGINT = () => forward("SIGINT");
    const handleSIGTERM = () => forward("SIGTERM");
    const cleanup = () => {
      process.removeListener("SIGINT", handleSIGINT);
      process.removeListener("SIGTERM", handleSIGTERM);
    };
    process.once("SIGINT", handleSIGINT);
    process.once("SIGTERM", handleSIGTERM);
    child.on("exit", (code) => {
      cleanup();
      resolve2(code ?? 1);
    });
    child.on("error", (err) => {
      cleanup();
      console.error(`Failed to launch Antigravity CLI: ${err.message}`);
      resolve2(1);
    });
  });
}

// src/antigravity/ide-profile.ts
import fs from "fs";
import { createRequire } from "module";
import path from "path";
var require2 = createRequire(import.meta.url);
var MODEL_PREFERENCES_KEY = "antigravityUnifiedStateSync.modelPreferences";
function clearSavedModelSelection(profileDir) {
  const dbPath = path.join(profileDir, "User", "globalStorage", "state.vscdb");
  if (!fs.existsSync(dbPath)) return false;
  const originalEmitWarning = process.emitWarning;
  try {
    process.emitWarning = ((warning, ...rest) => {
      const text7 = typeof warning === "string" ? warning : warning.message;
      if (text7.includes("SQLite")) return;
      originalEmitWarning.call(process, warning, ...rest);
    });
    const { DatabaseSync } = require2("node:sqlite");
    const db = new DatabaseSync(dbPath);
    try {
      return Number(db.prepare("DELETE FROM ItemTable WHERE key = ?").run(MODEL_PREFERENCES_KEY).changes) > 0;
    } finally {
      db.close();
    }
  } catch {
    return false;
  } finally {
    process.emitWarning = originalEmitWarning;
  }
}
function clearAppLastSelectedModel(statePath) {
  try {
    const text7 = fs.readFileSync(statePath, "utf8");
    const kept = text7.split("\n").filter((line) => !line.startsWith("last_selected_agent_model:"));
    const next = kept.join("\n");
    if (next === text7) return false;
    fs.writeFileSync(statePath, next);
    return true;
  } catch {
    return false;
  }
}
function readIdeSettings(settingsPath) {
  if (!fs.existsSync(settingsPath)) return {};
  try {
    const raw = fs.readFileSync(settingsPath, "utf8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
function writeIdeSettings(settingsPath, settings) {
  const tempPath = `${settingsPath}.tmp-${Date.now()}`;
  fs.writeFileSync(tempPath, JSON.stringify(settings, null, 2), "utf8");
  fs.renameSync(tempPath, settingsPath);
}
function prepareIdeProfile(profileDir, gatewayUrl) {
  fs.mkdirSync(profileDir, { recursive: true, mode: 448 });
  const userDir = path.join(profileDir, "User");
  fs.mkdirSync(userDir, { recursive: true });
  const settingsPath = path.join(userDir, "settings.json");
  const settings = readIdeSettings(settingsPath);
  settings["jetski.cloudCodeUrl"] = gatewayUrl;
  settings["telemetry.telemetryLevel"] = "off";
  settings["telemetry.enableTelemetry"] = false;
  settings["telemetry.enableCrashReporter"] = false;
  writeIdeSettings(settingsPath, settings);
  clearSavedModelSelection(profileDir);
  return profileDir;
}

// src/antigravity/ide-existing-lifecycle.ts
async function stopExistingIde(control) {
  if (!control.isRunning()) return;
  control.quit();
  if (await control.waitForQuit()) return;
  control.forceQuit();
  if (await control.waitForQuit()) return;
  throw new Error("Antigravity IDE is still running. Close it, then run relay-ai antigravity-ide --restore. Recovery files were retained.");
}
function watchExistingIdeShutdown(isRunning) {
  let resolve2;
  let reject2;
  let interrupted = false;
  let askBeforeClose = false;
  let launched = false;
  let promise;
  const arm = () => {
    promise = new Promise((done, fail) => {
      resolve2 = done;
      reject2 = fail;
    });
  };
  arm();
  const onSignal = (signal = "ctrl-c") => {
    interrupted = true;
    askBeforeClose = signal === "SIGINT" || signal === "ctrl-c";
    resolve2();
  };
  const input = process.stdin;
  const captureCtrlC = process.platform === "win32" && input.isTTY;
  const wasRaw = input.isRaw;
  const wasPaused = input.isPaused();
  const onInput = (chunk) => {
    if (typeof chunk === "string" ? chunk.includes("") : chunk.includes(3)) onSignal();
  };
  if (captureCtrlC) {
    input.on("data", onInput);
    input.setRawMode(true);
    input.resume();
  }
  const signalHandlers = [];
  for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    const handler = () => onSignal(signal);
    signalHandlers.push({ signal, handler });
    process.on(signal, handler);
  }
  const timer = setInterval(() => {
    try {
      if (launched && !isRunning()) resolve2();
    } catch (error) {
      reject2(error);
    }
  }, 1e3);
  return {
    get promise() {
      return promise;
    },
    get interrupted() {
      return interrupted;
    },
    get askBeforeClose() {
      return askBeforeClose;
    },
    launched() {
      launched = true;
    },
    rearm() {
      interrupted = false;
      askBeforeClose = false;
      arm();
    },
    dispose() {
      clearInterval(timer);
      if (captureCtrlC) {
        input.removeListener("data", onInput);
        input.setRawMode(wasRaw);
        if (wasPaused) input.pause();
      }
      for (const { signal, handler } of signalHandlers) process.removeListener(signal, handler);
    }
  };
}
async function waitForExistingIdeShutdownWithConfirm(watcher, confirmClose) {
  for (; ; ) {
    await watcher.promise;
    if (!watcher.interrupted || !watcher.askBeforeClose) return;
    console.log("");
    if (await confirmClose()) return;
    watcher.rearm();
  }
}

// src/antigravity/ide-session.ts
import {
  closeSync as closeSync2,
  linkSync as linkSync2,
  existsSync as existsSync9,
  mkdirSync as mkdirSync5,
  openSync as openSync2,
  readFileSync as readFileSync6,
  rmSync as rmSync4,
  unlinkSync as unlinkSync3,
  writeFileSync as writeFileSync6
} from "fs";
import { createRequire as createRequire2 } from "module";
import { dirname as dirname3, join as join13 } from "path";
import { createHash as createHash5, randomUUID as randomUUID5 } from "crypto";
import { parse, modify, applyEdits } from "jsonc-parser";
var require3 = createRequire2(import.meta.url);
var MODEL_PREFERENCES_KEY2 = "antigravityUnifiedStateSync.modelPreferences";
var JETSKI_CLOUD_CODE_URL_KEY = "jetski.cloudCodeUrl";
function getAntigravityHome(env = process.env) {
  return join13(getAppHome(env), "antigravity");
}
function getExistingIdeLockPath(env = process.env) {
  return join13(getAntigravityHome(env), "existing-ide-session.json");
}
function getExistingIdeRecoveryRecordPath(env = process.env) {
  return join13(getAntigravityHome(env), "existing-ide-recovery.json");
}
function fileSha256(filePath) {
  return createHash5("sha256").update(readFileSync6(filePath)).digest("hex");
}
function readExistingIdeLock(env = process.env) {
  const lockPath = getExistingIdeLockPath(env);
  if (!existsSync9(lockPath)) return null;
  const rawText = readFileSync6(lockPath, "utf8");
  if (rawText.trim().length === 0) {
    throw new Error(`Lock file at ${lockPath} is currently empty or in the process of being created.`);
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Malformed Antigravity IDE session lock at ${lockPath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  const lock = parsed;
  if (!lock || typeof lock.pid !== "number" || typeof lock.profileDir !== "string") {
    throw new Error(`Malformed Antigravity IDE session lock at ${lockPath}: missing required fields (pid, profileDir)`);
  }
  return lock;
}
function clearExistingIdeLock(env = process.env) {
  const p17 = getExistingIdeLockPath(env);
  if (existsSync9(p17)) rmSync4(p17, { force: true });
}
function readExistingIdeRecoveryRecord(env = process.env) {
  const recordPath = getExistingIdeRecoveryRecordPath(env);
  if (!existsSync9(recordPath)) return null;
  const rawText = readFileSync6(recordPath, "utf8");
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch (err) {
    throw new Error(`Malformed Antigravity IDE recovery record at ${recordPath}: ${err instanceof Error ? err.message : String(err)}`);
  }
  const record = parsed;
  if (!record || typeof record.pid !== "number" || typeof record.profileDir !== "string") {
    throw new Error(`Malformed Antigravity IDE recovery record at ${recordPath}: missing required fields (pid, profileDir)`);
  }
  return record;
}
function writeExistingIdeRecoveryRecord(record, env = process.env) {
  atomicWriteFile(getExistingIdeRecoveryRecordPath(env), `${JSON.stringify(record, null, 2)}
`);
}
function clearExistingIdeRecoveryRecord(env = process.env) {
  const p17 = getExistingIdeRecoveryRecordPath(env);
  if (existsSync9(p17)) rmSync4(p17, { force: true });
}
function assertNoActiveExistingIdeSession(env = process.env) {
  const lock = readExistingIdeLock(env);
  if (lock && lock.pid !== process.pid && isProcessAlive(lock.pid)) {
    throw new Error(`Another relay-ai antigravity-ide session is running (pid ${lock.pid}). Close it first.`);
  }
}
function acquireExistingIdeSession(profileDir, env = process.env, options = {}) {
  const lockPath = getExistingIdeLockPath(env);
  mkdirSync5(dirname3(lockPath), { recursive: true, mode: 448 });
  const lock = { pid: process.pid, profileDir, startedAt: (/* @__PURE__ */ new Date()).toISOString() };
  const tempPath = `${lockPath}.${process.pid}.${randomUUID5()}.tmp`;
  writeFileSync6(tempPath, JSON.stringify(lock), { mode: 384, flag: "wx" });
  const publish = () => linkSync2(tempPath, lockPath);
  try {
    try {
      publish();
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      const guardPath = `${lockPath}.reclaim`;
      let guard;
      try {
        guard = openSync2(guardPath, "wx", 384);
      } catch (error2) {
        throw new Error(`Cannot acquire the recovery guard at ${guardPath}. Another recovery may be running. If that process has exited, remove this guard file and retry --restore.`, { cause: error2 });
      }
      try {
        const existing = readExistingIdeLock(env);
        if (existing?.pid === process.pid) {
          if (existing.profileDir !== profileDir) throw new Error("This Relay process already owns another IDE profile.");
        } else {
          if (existing && isProcessAlive(existing.pid)) throw new Error(`Another relay-ai antigravity-ide session is running (pid ${existing.pid}). Close it first.`);
          if (readExistingIdeRecoveryRecord(env) && !options.recovery) throw new Error("An interrupted IDE session needs recovery. Run relay-ai antigravity-ide --restore.");
          if (existing) unlinkSync3(lockPath);
          publish();
        }
      } finally {
        closeSync2(guard);
        rmSync4(guardPath, { force: true });
      }
    }
  } finally {
    rmSync4(tempPath, { force: true });
  }
  return { lock, release: () => releaseEmptyExistingIdeSession(env) };
}
function releaseEmptyExistingIdeSession(env = process.env) {
  if (existsSync9(getExistingIdeRecoveryRecordPath(env))) return;
  try {
    const lock = readExistingIdeLock(env);
    if (lock && lock.pid === process.pid) {
      clearExistingIdeLock(env);
    }
  } catch {
  }
}
function checkNodeSqliteAvailable() {
  const originalEmitWarning = process.emitWarning;
  try {
    process.emitWarning = ((warning, ...rest) => {
      const text7 = typeof warning === "string" ? warning : warning.message;
      if (text7.includes("SQLite")) return;
      originalEmitWarning.call(process, warning, ...rest);
    });
    const sqlite = require3("node:sqlite");
    if (!sqlite || typeof sqlite.DatabaseSync !== "function") {
      throw new Error("node:sqlite is unavailable or does not export DatabaseSync");
    }
  } catch (err) {
    throw new Error(`Node.js SQLite support (node:sqlite) is required for --use-existing-profile, but is unavailable: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    process.emitWarning = originalEmitWarning;
  }
}
function readSqliteModelPreferences(dbPath) {
  if (!existsSync9(dbPath)) return void 0;
  const originalEmitWarning = process.emitWarning;
  try {
    process.emitWarning = ((warning, ...rest) => {
      const text7 = typeof warning === "string" ? warning : warning.message;
      if (text7.includes("SQLite")) return;
      originalEmitWarning.call(process, warning, ...rest);
    });
    const { DatabaseSync } = require3("node:sqlite");
    const db = new DatabaseSync(dbPath);
    try {
      const row = db.prepare("SELECT value FROM ItemTable WHERE key = ?").get(MODEL_PREFERENCES_KEY2);
      if (row === void 0) return { existed: false };
      const val = row.value;
      if (typeof val === "string") {
        return { existed: true, valueType: "string", value: val };
      }
      if (val instanceof Uint8Array || Buffer.isBuffer(val)) {
        return { existed: true, valueType: "blob", value: Buffer.from(val).toString("hex") };
      }
      if (typeof val === "number") {
        return { existed: true, valueType: "number", value: String(val) };
      }
      if (val === null) {
        return { existed: true, valueType: "null" };
      }
      return { existed: true, valueType: "string", value: String(val) };
    } finally {
      db.close();
    }
  } catch (err) {
    throw new Error(`Failed to inspect state.vscdb: ${err instanceof Error ? err.message : String(err)}`);
  } finally {
    process.emitWarning = originalEmitWarning;
  }
}
function clearSqliteModelPreferencesRow(dbPath) {
  if (!existsSync9(dbPath)) return;
  const originalEmitWarning = process.emitWarning;
  try {
    process.emitWarning = ((warning, ...rest) => {
      const text7 = typeof warning === "string" ? warning : warning.message;
      if (text7.includes("SQLite")) return;
      originalEmitWarning.call(process, warning, ...rest);
    });
    const { DatabaseSync } = require3("node:sqlite");
    const db = new DatabaseSync(dbPath);
    try {
      db.prepare("DELETE FROM ItemTable WHERE key = ?").run(MODEL_PREFERENCES_KEY2);
    } finally {
      db.close();
    }
  } finally {
    process.emitWarning = originalEmitWarning;
  }
}
function restoreSqliteModelPreferences(dbPath, saved) {
  if (!existsSync9(dbPath)) return;
  const originalEmitWarning = process.emitWarning;
  try {
    process.emitWarning = ((warning, ...rest) => {
      const text7 = typeof warning === "string" ? warning : warning.message;
      if (text7.includes("SQLite")) return;
      originalEmitWarning.call(process, warning, ...rest);
    });
    const { DatabaseSync } = require3("node:sqlite");
    const db = new DatabaseSync(dbPath);
    try {
      if (!saved.existed) {
        db.prepare("DELETE FROM ItemTable WHERE key = ?").run(MODEL_PREFERENCES_KEY2);
        return;
      }
      let insertVal = null;
      if (saved.valueType === "blob" && saved.value !== void 0) {
        insertVal = Buffer.from(saved.value, "hex");
      } else if (saved.valueType === "number" && saved.value !== void 0) {
        insertVal = Number(saved.value);
      } else if (saved.valueType === "string" && saved.value !== void 0) {
        insertVal = String(saved.value);
      }
      db.prepare("INSERT OR REPLACE INTO ItemTable (key, value) VALUES (?, ?)").run(MODEL_PREFERENCES_KEY2, insertVal);
    } finally {
      db.close();
    }
  } finally {
    process.emitWarning = originalEmitWarning;
  }
}
function beginExistingIdeSession(profileDir, gatewayUrl, env = process.env) {
  if (readExistingIdeRecoveryRecord(env)) throw new Error("An IDE session needs restoration before another overlay can be applied.");
  checkNodeSqliteAvailable();
  acquireExistingIdeSession(profileDir, env);
  const userDir = join13(profileDir, "User");
  mkdirSync5(userDir, { recursive: true });
  const settingsPath = join13(userDir, "settings.json");
  let originalSettingsSha256;
  let backupSettingsPath;
  let originalContent = "";
  let hadSettingsFile = false;
  let originalGatewayUrl = null;
  let hadGatewayUrl = false;
  if (existsSync9(settingsPath)) {
    hadSettingsFile = true;
    originalContent = readFileSync6(settingsPath, "utf8");
    const errors = [];
    const parsedObj = parse(originalContent, errors, { allowTrailingComma: true });
    if (errors.length > 0 || originalContent.trim().length > 0 && (!parsedObj || typeof parsedObj !== "object" || Array.isArray(parsedObj))) {
      throw new Error(`Cannot patch malformed settings.json at ${settingsPath}. Please fix JSON syntax errors.`);
    }
    if (parsedObj && typeof parsedObj === "object" && JETSKI_CLOUD_CODE_URL_KEY in parsedObj) {
      hadGatewayUrl = true;
      originalGatewayUrl = parsedObj[JETSKI_CLOUD_CODE_URL_KEY] ?? null;
    }
    originalSettingsSha256 = fileSha256(settingsPath);
    const backupsDir = join13(getAntigravityHome(env), "backups");
    mkdirSync5(backupsDir, { recursive: true });
    backupSettingsPath = join13(backupsDir, `settings.${Date.now()}.bak`);
    atomicWriteFile(backupSettingsPath, originalContent);
  }
  const dbPath = join13(userDir, "globalStorage", "state.vscdb");
  let savedModelPref;
  if (existsSync9(dbPath)) {
    savedModelPref = readSqliteModelPreferences(dbPath);
  }
  const record = {
    pid: process.pid,
    profileDir,
    startedAt: (/* @__PURE__ */ new Date()).toISOString(),
    gatewayUrl,
    settingsPath,
    backupSettingsPath,
    originalSettingsSha256,
    originalGatewayUrl,
    hadGatewayUrl,
    savedModelPreferencesRow: savedModelPref,
    sqliteDbPath: existsSync9(dbPath) ? dbPath : void 0
  };
  writeExistingIdeRecoveryRecord(record, env);
  if (existsSync9(dbPath) && savedModelPref?.existed) {
    clearSqliteModelPreferencesRow(dbPath);
  }
  let newContent = "";
  if (!hadSettingsFile || originalContent.trim().length === 0) {
    newContent = JSON.stringify({ [JETSKI_CLOUD_CODE_URL_KEY]: gatewayUrl }, null, 2) + "\n";
  } else {
    const edits = modify(originalContent, [JETSKI_CLOUD_CODE_URL_KEY], gatewayUrl, {
      formattingOptions: { insertSpaces: true, tabSize: 2 }
    });
    newContent = applyEdits(originalContent, edits);
  }
  atomicWriteFile(settingsPath, newContent);
  record.patchedSettingsSha256 = fileSha256(settingsPath);
  writeExistingIdeRecoveryRecord(record, env);
  return record;
}
function restoreExistingIdeSession(env = process.env, options = {}) {
  const warnings = [];
  const allowOwn = options.allowOwnPid ?? false;
  let lock = null;
  try {
    lock = readExistingIdeLock(env);
  } catch (err) {
    return {
      restored: false,
      message: err instanceof Error ? err.message : String(err)
    };
  }
  if (lock && (!allowOwn || lock.pid !== process.pid) && isProcessAlive(lock.pid)) {
    return {
      restored: false,
      liveSession: true,
      message: `Another relay-ai antigravity-ide session is running (pid ${lock.pid}). Close it first, then run --restore.`
    };
  }
  let record = null;
  try {
    record = readExistingIdeRecoveryRecord(env);
  } catch (err) {
    return {
      restored: false,
      message: err instanceof Error ? err.message : String(err)
    };
  }
  if (!record && !lock) {
    return { restored: false, message: "Nothing to restore." };
  }
  if (record) {
    const { settingsPath, backupSettingsPath, originalSettingsSha256, patchedSettingsSha256, hadGatewayUrl, originalGatewayUrl, gatewayUrl } = record;
    if (existsSync9(settingsPath)) {
      const currentSha = fileSha256(settingsPath);
      const backupValid = Boolean(
        backupSettingsPath && existsSync9(backupSettingsPath) && originalSettingsSha256 && fileSha256(backupSettingsPath) === originalSettingsSha256
      );
      if (patchedSettingsSha256 && currentSha === patchedSettingsSha256 && backupValid) {
        const backupContent = readFileSync6(backupSettingsPath, "utf8");
        atomicWriteFile(settingsPath, backupContent);
      } else if (!record.originalSettingsSha256 && currentSha === patchedSettingsSha256) {
        rmSync4(settingsPath, { force: true });
      } else {
        try {
          const currentContent = readFileSync6(settingsPath, "utf8");
          const errors = [];
          const parsed = parse(currentContent, errors, { allowTrailingComma: true });
          if (errors.length > 0 || currentContent.trim().length > 0 && (!parsed || typeof parsed !== "object" || Array.isArray(parsed))) {
            return {
              restored: false,
              message: `Cannot restore settings.json at ${settingsPath} because it contains syntax errors. Fix them, then run --restore. Recovery files were retained.`
            };
          }
          if (parsed && typeof parsed === "object") {
            const currentGw = parsed[JETSKI_CLOUD_CODE_URL_KEY];
            if (!record.originalSettingsSha256 && Object.keys(parsed).length === 1 && currentGw === gatewayUrl) {
              rmSync4(settingsPath, { force: true });
            } else if (currentGw !== void 0 && currentGw !== gatewayUrl) {
              warnings.push(`jetski.cloudCodeUrl was modified to "${currentGw}" during the session; preserved user change.`);
            } else if (currentGw !== void 0) {
              const edits = hadGatewayUrl ? modify(currentContent, [JETSKI_CLOUD_CODE_URL_KEY], originalGatewayUrl, { formattingOptions: { insertSpaces: true, tabSize: 2 } }) : modify(currentContent, [JETSKI_CLOUD_CODE_URL_KEY], void 0, {});
              const restoredContent = applyEdits(currentContent, edits);
              atomicWriteFile(settingsPath, restoredContent);
            }
          }
        } catch (err) {
          return {
            restored: false,
            message: `Failed to revert settings.json: ${err instanceof Error ? err.message : String(err)}. Recovery files were retained.`
          };
        }
      }
    }
    if (record.sqliteDbPath && record.savedModelPreferencesRow && existsSync9(record.sqliteDbPath)) {
      try {
        restoreSqliteModelPreferences(record.sqliteDbPath, record.savedModelPreferencesRow);
      } catch (err) {
        return {
          restored: false,
          message: `Failed to restore SQLite modelPreferences: ${err instanceof Error ? err.message : String(err)}. Recovery files were retained.`
        };
      }
    }
  }
  clearExistingIdeRecoveryRecord(env);
  clearExistingIdeLock(env);
  return {
    restored: true,
    message: "Restored Antigravity IDE configuration.",
    warnings: warnings.length > 0 ? warnings : void 0
  };
}

// src/antigravity/launch-ide.ts
import { execFileSync as execFileSync2, execSync as execSync5, spawn as spawn6 } from "child_process";
import { existsSync as existsSync10, readFileSync as readFileSync7 } from "fs";
import { homedir as homedir10 } from "os";
import { dirname as dirname4, join as join14, normalize } from "path";
var LINUX_APP_PROFILE_DIR = join14(homedir10(), ".relay-ai", "antigravity", "app-profile");
var LINUX_IDE_PROFILE_DIR = join14(homedir10(), ".relay-ai", "antigravity", "profile");
function sleep(ms) {
  return new Promise((resolve2) => setTimeout(resolve2, ms));
}
function linuxAntigravityBinary() {
  const candidates = [
    "/usr/share/antigravity/antigravity",
    "/opt/antigravity/antigravity",
    join14(homedir10(), ".local", "share", "antigravity", "antigravity")
  ];
  for (const candidate of candidates) {
    if (existsSync10(candidate)) return candidate;
  }
  return null;
}
function linuxKillByProfile(profileDir, signal) {
  const output = defaultProcessList();
  for (const line of output.split("\n")) {
    if (!line.includes(`--user-data-dir=${profileDir}`)) continue;
    const pid = Number.parseInt(line.trim().split(/\s+/)[0] ?? "", 10);
    if (Number.isFinite(pid) && pid > 0) {
      try {
        process.kill(pid, signal);
      } catch {
      }
    }
  }
}
function runPowerShell(script) {
  return execSync5(`powershell.exe -NoProfile -Command ${JSON.stringify(script)}`, {
    encoding: "utf8",
    stdio: ["pipe", "pipe", "pipe"]
  }).trim();
}
function winIsProcessRunningForProfile(exeName, profileDir) {
  try {
    const escapedDir = profileDir.replace(/'/g, "''");
    const out = runPowerShell(
      `Get-CimInstance Win32_Process -Filter "Name='${exeName}'" | Where-Object { $_.CommandLine -like '*--user-data-dir=${escapedDir}*' } | Select-Object -ExpandProperty ProcessId`
    );
    return out.length > 0;
  } catch {
    return false;
  }
}
function winQuitProcess(exeName) {
  try {
    runPowerShell(
      `Get-Process -Name '${exeName.replace(/\.exe$/i, "")}' -ErrorAction SilentlyContinue | ForEach-Object { [void]$_.CloseMainWindow() }`
    );
  } catch {
  }
}
function winForceQuitProcess(exeName, profileDir) {
  try {
    const escapedDir = profileDir.replace(/'/g, "''");
    runPowerShell(
      `Get-CimInstance Win32_Process -Filter "Name='${exeName}'" | Where-Object { $_.CommandLine -like '*--user-data-dir=${escapedDir}*' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`
    );
  } catch {
  }
}
function defaultProcessList() {
  const psArgs = process.platform === "linux" ? ["-eo", "pid=,args="] : ["-axo", "pid=,command="];
  if (process.platform !== "darwin" && process.platform !== "linux") return "";
  try {
    return execFileSync2("ps", psArgs, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 1024 * 1024 * 4
    });
  } catch {
    return "";
  }
}
function strictProcessList() {
  const psArgs = process.platform === "linux" ? ["-eo", "pid=,args="] : ["-axo", "pid=,command="];
  if (process.platform !== "darwin" && process.platform !== "linux") {
    throw new Error(`Process listing not supported on platform: ${process.platform}`);
  }
  return execFileSync2("ps", psArgs, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1024 * 1024 * 8
  });
}
function isAntigravityIdeRunning(profileDir, processList = defaultProcessList) {
  if (process.platform === "win32") return winIsProcessRunningForProfile("Antigravity IDE.exe", profileDir);
  const output = processList();
  if (process.platform === "linux") {
    return output.split("\n").some((line) => line.includes(`--user-data-dir=${profileDir}`));
  }
  return output.split("\n").some((line) => line.includes("Antigravity IDE.app") && line.includes(`--user-data-dir=${profileDir}`));
}
function isAntigravityAppRunning(profileDir, processList = defaultProcessList) {
  if (process.platform === "win32") return winIsProcessRunningForProfile("Antigravity.exe", profileDir);
  const output = processList();
  if (process.platform === "linux") {
    return output.split("\n").some((line) => line.includes(`--user-data-dir=${profileDir}`));
  }
  return output.split("\n").some((line) => line.includes("Antigravity.app") && line.includes(`--user-data-dir=${profileDir}`));
}
async function waitForAntigravityIdeQuit(profileDir, options = {}) {
  const processList = options.processList ?? defaultProcessList;
  const deadline = Date.now() + (options.timeoutMs ?? 5e3);
  const pollIntervalMs = options.pollIntervalMs ?? 200;
  while (Date.now() < deadline) {
    if (!isAntigravityIdeRunning(profileDir, processList)) return true;
    await sleep(pollIntervalMs);
  }
  return !isAntigravityIdeRunning(profileDir, processList);
}
async function waitForAntigravityAppQuit(profileDir, options = {}) {
  const processList = options.processList ?? defaultProcessList;
  const deadline = Date.now() + (options.timeoutMs ?? 5e3);
  const pollIntervalMs = options.pollIntervalMs ?? 200;
  while (Date.now() < deadline) {
    if (!isAntigravityAppRunning(profileDir, processList)) return true;
    await sleep(pollIntervalMs);
  }
  return !isAntigravityAppRunning(profileDir, processList);
}
function forceQuitAntigravityIde(profileDir) {
  if (process.platform === "win32") winForceQuitProcess("Antigravity IDE.exe", profileDir);
  else if (process.platform === "linux") linuxKillByProfile(profileDir, "SIGKILL");
}
function forceQuitAntigravityApp(profileDir) {
  if (process.platform === "win32") winForceQuitProcess("Antigravity.exe", profileDir);
  else if (process.platform === "linux") linuxKillByProfile(profileDir, "SIGKILL");
}
function quitAntigravityIdeGracefully() {
  if (process.platform === "win32") {
    winQuitProcess("Antigravity IDE.exe");
    return;
  }
  if (process.platform === "linux") {
    linuxKillByProfile(LINUX_IDE_PROFILE_DIR, "SIGTERM");
    return;
  }
  if (process.platform !== "darwin") return;
  try {
    execFileSync2("osascript", ["-e", 'tell application "Antigravity IDE" to quit'], {
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch {
    execFileSync2("osascript", ["-e", 'tell application id "com.google.antigravity-ide" to quit'], {
      stdio: ["ignore", "pipe", "pipe"]
    });
  }
}
function quitAntigravityAppGracefully() {
  if (process.platform === "win32") {
    winQuitProcess("Antigravity.exe");
    return;
  }
  if (process.platform === "linux") {
    linuxKillByProfile(LINUX_APP_PROFILE_DIR, "SIGTERM");
    return;
  }
  if (process.platform !== "darwin") return;
  try {
    execFileSync2("osascript", ["-e", 'tell application "Antigravity" to quit'], {
      stdio: ["ignore", "pipe", "pipe"]
    });
  } catch {
    execFileSync2("osascript", ["-e", 'tell application id "com.google.antigravity" to quit'], {
      stdio: ["ignore", "pipe", "pipe"]
    });
  }
}
function getDefaultAntigravityIdeProfileDir() {
  const binary = findAntigravityIdeBinary();
  if (!binary) throw new Error("Antigravity IDE not found.");
  const appDir = process.platform === "darwin" ? join14(binary.slice(0, binary.indexOf(".app/") + 4), "Contents", "Resources", "app") : join14(dirname4(binary), "resources", "app");
  const product = JSON.parse(readFileSync7(join14(appDir, "product.json"), "utf8"));
  const name = product.nameShort;
  if (!name || /[\\/]/.test(name) || name === "." || name === "..") {
    throw new Error("Cannot identify the installed Antigravity IDE profile.");
  }
  const base = process.platform === "darwin" ? join14(homedir10(), "Library", "Application Support") : process.platform === "win32" ? process.env["APPDATA"] ?? join14(homedir10(), "AppData", "Roaming") : process.env["XDG_CONFIG_HOME"] ?? join14(homedir10(), ".config");
  const profile = join14(base, name);
  if (!existsSync10(join14(profile, "User"))) {
    throw new Error("The normal Antigravity IDE profile was not found. Open the IDE normally first.");
  }
  return profile;
}
function commandMatchesProfile(command, profile) {
  const escaped = normalize(profile).replace(/[\\/]$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?:^|\\s)--user-data-dir(?:=|\\s+)(?:"${escaped}"|'${escaped}'|${escaped})(?=\\s|$)`,
    process.platform === "win32" ? "i" : ""
  ).test(command);
}
function windowsExistingProcessList() {
  const output = execFileSync2(
    "powershell.exe",
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `@(Get-CimInstance Win32_Process -Filter "Name='Antigravity IDE.exe'") | Select-Object ProcessId,CommandLine,ExecutablePath | ConvertTo-Json -Compress`
    ],
    { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }
  );
  const parsed = output.trim() ? JSON.parse(output) : [];
  const processes = Array.isArray(parsed) ? parsed : [parsed];
  return processes.map((entry) => {
    if (!entry.CommandLine || !entry.ExecutablePath) throw new Error("Cannot inspect an Antigravity IDE process.");
    return `${entry.ProcessId} ${entry.CommandLine}`;
  }).join("\n");
}
function getExistingAntigravityIdePids(profileDir = getDefaultAntigravityIdeProfileDir(), processList = process.platform === "win32" ? windowsExistingProcessList : strictProcessList, mainOnly = false) {
  const binary = findAntigravityIdeBinary();
  if (!binary) throw new Error("Cannot locate Antigravity IDE for process inspection.");
  const bundle = process.platform === "darwin" ? binary.slice(0, binary.indexOf(".app/") + 4) : "";
  return processList().split("\n").flatMap((line) => {
    const match = line.trim().match(/^(\d+)\s+(.*)$/);
    if (!match) return [];
    const pid = Number(match[1]);
    const command = match[2];
    if (pid <= 0 || pid === process.pid) return [];
    const helper = /(?:^|\s)--type=/.test(command);
    if (mainOnly && helper) return [];
    let correctExecutable = false;
    if (process.platform === "darwin") {
      correctExecutable = command.startsWith(`${bundle}/Contents/MacOS/`) || helper && command.startsWith(`${bundle}/Contents/Frameworks/`);
    } else if (process.platform === "win32") {
      const prefix = command.startsWith('"') ? `"${binary}"` : binary;
      correctExecutable = command.toLowerCase().startsWith(prefix.toLowerCase());
    } else {
      correctExecutable = command === binary || command.startsWith(`${binary} `);
    }
    if (!correctExecutable) return [];
    const specified = /(?:^|\s)--user-data-dir(?:=|\s)/.test(command);
    if (specified ? !commandMatchesProfile(command, profileDir) : helper) return [];
    return [pid];
  });
}
function isExistingAntigravityIdeRunning(profileDir, processList) {
  return getExistingAntigravityIdePids(profileDir, processList).length > 0;
}
function quitExistingAntigravityIde(profileDir) {
  for (const pid of getExistingAntigravityIdePids(profileDir, void 0, true)) {
    if (process.platform === "win32") {
      execFileSync2(
        "powershell.exe",
        [
          "-NoProfile",
          "-NonInteractive",
          "-Command",
          `$p = Get-Process -Id ${pid} -ErrorAction Stop; [void]$p.CloseMainWindow()`
        ],
        { stdio: ["ignore", "pipe", "pipe"] }
      );
    } else {
      try {
        process.kill(pid, "SIGTERM");
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
  }
}
async function waitForExistingAntigravityIdeQuit(profileDir, options = {}) {
  const running = () => getExistingAntigravityIdePids(profileDir, options.processList).length > 0;
  const deadline = Date.now() + (options.timeoutMs ?? 5e3);
  while (Date.now() < deadline) {
    if (!running()) return true;
    await sleep(options.pollIntervalMs ?? 200);
  }
  return !running();
}
function forceQuitExistingAntigravityIde(profileDir) {
  for (const pid of getExistingAntigravityIdePids(profileDir)) {
    if (process.platform === "win32") {
      execFileSync2("taskkill", ["/PID", String(pid), "/T", "/F"], { stdio: ["ignore", "pipe", "pipe"] });
    } else {
      try {
        process.kill(pid, "SIGKILL");
      } catch (error) {
        if (error.code !== "ESRCH") throw error;
      }
    }
  }
}
function findAntigravityAppBinary() {
  const override = getAppPathOverride("antigravity");
  if (override) return existsSync10(override) ? override : null;
  if (process.platform === "win32") {
    const localAppData = process.env["LOCALAPPDATA"] ?? join14(homedir10(), "AppData", "Local");
    const winPath = join14(localAppData, "Programs", "Antigravity", "Antigravity.exe");
    return existsSync10(winPath) ? winPath : null;
  }
  if (process.platform === "linux") return linuxAntigravityBinary();
  if (process.platform !== "darwin") return null;
  const defaultPath = "/Applications/Antigravity.app/Contents/MacOS/Antigravity";
  if (existsSync10(defaultPath)) return defaultPath;
  const homePath = join14(homedir10(), "Applications", "Antigravity.app", "Contents", "MacOS", "Antigravity");
  if (existsSync10(homePath)) return homePath;
  return null;
}
function findAntigravityIdeBinary() {
  const override = getAppPathOverride("antigravity-ide");
  if (override) return existsSync10(override) ? override : null;
  if (process.platform === "win32") {
    const localAppData = process.env["LOCALAPPDATA"] ?? join14(homedir10(), "AppData", "Local");
    const winPath = join14(localAppData, "Programs", "Antigravity IDE", "Antigravity IDE.exe");
    return existsSync10(winPath) ? winPath : null;
  }
  if (process.platform === "linux") return linuxAntigravityBinary();
  if (process.platform !== "darwin") return null;
  const defaultPath = "/Applications/Antigravity IDE.app/Contents/Resources/app/bin/antigravity-ide";
  if (existsSync10(defaultPath)) return defaultPath;
  const homePath = join14(homedir10(), "Applications", "Antigravity IDE.app", "Contents", "Resources", "app", "bin", "antigravity-ide");
  if (existsSync10(homePath)) return homePath;
  return null;
}
function launchAntigravityApp(env, profileDir, gatewayUrl, extraArgs) {
  return new Promise((resolve2) => {
    let settled = false;
    const settle = (code) => {
      if (settled) return;
      settled = true;
      resolve2(code);
    };
    const binaryPath = findAntigravityAppBinary();
    if (!binaryPath) {
      console.error("Antigravity app not found.");
      console.error("Please make sure Antigravity is installed.");
      settle(127);
      return;
    }
    prepareIdeProfile(profileDir, gatewayUrl);
    const args = [
      `--user-data-dir=${profileDir}`,
      ...extraArgs
    ];
    const child = spawn6(binaryPath, args, {
      // GUI app: don't inherit the terminal's stdio (its Electron logs would
      // corrupt relay's interactive prompts) and detach into its own process
      // group so a Ctrl+C meant for the relay gateway doesn't also kill the app
      // mid-render. Mirrors the Claude Desktop launcher.
      stdio: "ignore",
      detached: true,
      env
    });
    child.on("spawn", () => {
      settle(0);
    });
    child.on("exit", (code) => {
      settle(code ?? 1);
    });
    child.on("error", (err) => {
      console.error(`Failed to launch Antigravity: ${err.message}`);
      settle(1);
    });
  });
}
function launchAntigravityIde(env, profileDir, gatewayUrl, extraArgs, options = {}) {
  return new Promise((resolve2) => {
    let settled = false;
    let checkInterval;
    const settle = (code) => {
      if (settled) return;
      settled = true;
      if (checkInterval) clearInterval(checkInterval);
      resolve2(code);
    };
    const binaryPath = findAntigravityIdeBinary();
    if (!binaryPath) {
      console.error("Antigravity IDE not found.");
      console.error("Please make sure Antigravity IDE is installed.");
      settle(127);
      return;
    }
    if (!options.existingProfile) {
      prepareIdeProfile(profileDir, gatewayUrl);
    }
    const args = [];
    if (!options.existingProfile) {
      const relayExtensionsDir = join14(homedir10(), ".relay-ai", "antigravity", "extensions");
      args.push(`--user-data-dir=${profileDir}`, `--extensions-dir=${relayExtensionsDir}`);
    } else {
      args.push(`--user-data-dir=${profileDir}`);
    }
    args.push(...extraArgs);
    const child = spawn6(binaryPath, args, {
      // GUI app: don't inherit the terminal's stdio (its Electron logs would
      // corrupt relay's interactive prompts) and detach into its own process
      // group so a Ctrl+C meant for the relay gateway doesn't also kill the app
      // mid-render. Mirrors the Claude Desktop launcher.
      stdio: "ignore",
      detached: true,
      env
    });
    if (!options.existingProfile) {
      child.on("spawn", () => {
        settle(0);
      });
    } else {
      const deadline = Date.now() + 1e4;
      checkInterval = setInterval(() => {
        try {
          if (getExistingAntigravityIdePids(profileDir, void 0, true).length > 0) {
            settle(0);
          } else if (Date.now() > deadline) {
            console.error("Antigravity IDE did not start within 10 seconds.");
            settle(1);
          }
        } catch (error) {
          console.error(`Cannot verify Antigravity IDE startup: ${String(error)}`);
          settle(1);
        }
      }, 250);
    }
    child.on("exit", (code) => {
      if (options.existingProfile && code === 0) return;
      settle(code ?? 1);
    });
    child.on("error", (err) => {
      console.error(`Failed to launch Antigravity IDE: ${err.message}`);
      settle(1);
    });
  });
}

// src/antigravity.ts
import { homedir as homedir11 } from "os";
import { join as join15 } from "path";
var SHUTDOWN_DRAIN_MS = 500;
var AGY_FAVORITES_PROVIDER_ID = "__relay_agy_favorites__";
var AGY_FAVORITES_PROVIDER_LABEL = "\u2B50 Favorites Catalog";
var AGY_POOL_PROVIDER_ID = "__relay_agy_pool__";
var POOL_LAUNCH_LABEL = "Relay Free Pool";
function agyArgsIncludeModelFlag(args) {
  return args.some((arg) => arg === "--model" || arg.startsWith("--model="));
}
function agyLaunchModelLabel(routes) {
  const first = routes[0];
  if (first.providerId === "relay-free-pool") {
    const pool = routes.filter((route) => route.providerId === "relay-free-pool");
    return (pool.find((route) => route.reasoningEffort === "medium") ?? first).displayName;
  }
  const medium = routes.find((route) => route.providerId === first.providerId && route.modelId === first.modelId && route.reasoningEffort === "medium");
  return (medium ?? first).displayName;
}
function buildAgyLaunchArgs(modelLabel, childArgs) {
  if (agyArgsIncludeModelFlag(childArgs)) return childArgs;
  return ["--model", modelLabel, ...childArgs];
}
function agyArgsAreNonInteractive(args) {
  return args.some((arg) => arg === "-p" || arg === "--prompt" || arg.startsWith("--prompt="));
}
function formatAgyCapacityWarning(maxEntries, skippedFavoriteCount) {
  const entryWord = maxEntries === 1 ? "model" : "models";
  const favoritePhrase = skippedFavoriteCount === 1 ? "1 favorite was not exposed" : `${skippedFavoriteCount} favorites were not exposed`;
  return `Antigravity can list ${maxEntries} ${entryWord} (effort levels count separately); ${favoritePhrase}.`;
}
function isInteractiveTerminal() {
  return !!process.stdin.isTTY && !!process.stdout.isTTY;
}
function normalizeAgyModelSelector(value) {
  return value.trim().replace(/\s*\(Relay(?: - .*)?\)\s*$/i, "").toLowerCase();
}
function resolveAntigravityBootModel(provider, modelSelector) {
  const selector = normalizeAgyModelSelector(modelSelector);
  const exact = provider.models.filter(
    (model) => normalizeAgyModelSelector(model.id) === selector || normalizeAgyModelSelector(model.name) === selector || normalizeAgyModelSelector(model.upstreamModelId) === selector
  );
  if (exact.length === 1) return { model: exact[0] };
  const prefix = provider.models.filter(
    (model) => normalizeAgyModelSelector(model.id).startsWith(selector) || normalizeAgyModelSelector(model.name).startsWith(selector) || normalizeAgyModelSelector(model.upstreamModelId).startsWith(selector)
  );
  if (prefix.length === 1) return { model: prefix[0] };
  const candidates = (exact.length > 1 ? exact : prefix).slice(0, 5);
  const candidateText = candidates.length > 0 ? ` Did you mean: ${candidates.map((model) => `${model.name || model.id} (${model.id})`).join(", ")}?` : "";
  return {
    model: null,
    error: exact.length > 1 || prefix.length > 1 ? `Model selector is ambiguous: ${modelSelector}.${candidateText}` : `Model not found: ${modelSelector} on provider ${provider.name}.${candidateText}`
  };
}
async function resolveAntigravityLaunch(prefs, boot) {
  let catalog;
  const catalogSpinner = p13.spinner();
  catalogSpinner.start("Loading providers...");
  try {
    catalog = await fetchProviderCatalog({ agent: "antigravity" });
  } catch (err) {
    catalogSpinner.stop("");
    p13.log.error(String(err instanceof Error ? err.message : err));
    return null;
  }
  catalogSpinner.stop("");
  const allProviders = providersForTarget(providersForPicker(catalog), "antigravity");
  if (allProviders.length === 0) {
    p13.log.warn("No providers available.");
    p13.log.info(pc8.dim("Run relay-ai providers add or import to get started."));
    return null;
  }
  if (boot?.pool === true || boot?.launchProvider === "relay-free-pool" && boot.launchModel === "relay-free-pool") {
    return { startOnPool: true, allProviders };
  }
  if (boot?.launchProvider && boot?.launchModel) {
    const provider = allProviders.find((p17) => p17.id === boot.launchProvider);
    if (!provider) {
      p13.log.error(`Provider not found: ${boot.launchProvider}`);
      return null;
    }
    const { model, error } = resolveAntigravityBootModel(provider, boot.launchModel);
    if (!model) {
      p13.log.error(error ?? `Model not found: ${boot.launchModel} on provider ${provider.name}`);
      return null;
    }
    return { provider, model, allProviders };
  }
  const providerOptions = [
    {
      value: AGY_FAVORITES_PROVIDER_ID,
      label: pc8.cyan(AGY_FAVORITES_PROVIDER_LABEL),
      hint: `${prefs.favoriteModels?.length ?? 0}/${MAX_MODEL_CATALOG} saved \xB7 manage with relay-ai favorites`
    },
    ...allProviders.map((lp) => providerSelectOption(lp))
  ];
  if ((await buildAntigravityLaunchPoolRows(allProviders, 1, "rows")).length > 0) {
    providerOptions.splice(1, 0, {
      value: AGY_POOL_PROVIDER_ID,
      label: pc8.cyan("\u{1F3CA} " + POOL_LAUNCH_LABEL),
      hint: "experimental \xB7 starts on the pool, falls back across your free models"
    });
  }
  const initialProvider = prefs.lastAntigravityProvider && providerOptions.some((o) => o.value === prefs.lastAntigravityProvider) ? prefs.lastAntigravityProvider : providerOptions[0].value;
  const conflicts = detectConflicts();
  let currentInitialProvider = initialProvider;
  while (true) {
    const chosen = await p13.select({
      message: "Which provider?",
      options: providerOptions,
      initialValue: currentInitialProvider
    });
    if (p13.isCancel(chosen)) {
      p13.cancel("Cancelled.");
      return null;
    }
    if (chosen === AGY_POOL_PROVIDER_ID) return { startOnPool: true, allProviders };
    if (chosen === AGY_FAVORITES_PROVIDER_ID) {
      const favoriteSelection = await pickFavoriteStartModel(
        allProviders,
        prefs.favoriteModels ?? [],
        "antigravity",
        prefs,
        async () => {
          const fresh = providersForTarget(providersForPicker(await fetchProviderCatalog({ agent: "antigravity" })), "antigravity");
          for (const lp of allProviders) {
            const loaded = fresh.find((f) => f.id === lp.id);
            if (loaded) lp.models = loaded.models;
          }
        }
      );
      if (favoriteSelection === "back") {
        currentInitialProvider = AGY_FAVORITES_PROVIDER_ID;
        continue;
      }
      if (!favoriteSelection) {
        p13.log.warn("No favorites are available for Antigravity.");
        p13.log.info(pc8.dim("Manage them with `relay-ai favorites`."));
        currentInitialProvider = AGY_FAVORITES_PROVIDER_ID;
        continue;
      }
      return { ...favoriteSelection, allProviders };
    }
    const activeProvider = allProviders.find((lp) => lp.id === chosen);
    const pickedModelResult = await pickLocalModel(activeProvider, conflicts, prefs, pickerRefresh(activeProvider, async () => providersForTarget(providersForPicker(await fetchProviderCatalog({ agent: "antigravity" })), "antigravity").find((lp) => lp.id === activeProvider.id)));
    if (pickedModelResult === "back") {
      currentInitialProvider = activeProvider.id;
      continue;
    }
    if (!pickedModelResult) return null;
    return { provider: activeProvider, model: pickedModelResult, allProviders };
  }
}
async function resolveAndBuildRoutes(provider, model, allProviders, prefs, opts) {
  const result = await resolveAntigravityLaunchRoutes({
    provider,
    model,
    allProviders,
    startOnPool: opts.startOnPool,
    favorites: provider?.launchAllModels ? provider.models.map((model2) => ({ providerId: provider.id, modelId: model2.id })) : prefs.favoriteModels ?? [],
    maxRoutes: opts.maxRoutes,
    effortMode: opts.effortMode
  });
  if (!result) {
    if (opts.startOnPool) p13.log.error("No servable Relay Free Pool member for Antigravity. Run: relay-ai pool verify");
    else p13.log.error(`No credential for ${provider.name}. Run: relay-ai providers auth ${provider.id} or add an API key.`);
    return null;
  }
  if (result.routes.length > 1) {
    const effortNote = opts.effortMode === "slider" ? `each model's low/medium/high/max share one row with an effort slider.` : opts.effortMode === "submenu" ? `each model's low/medium/high share one row with an effort submenu.` : `effort levels are listed separately.`;
    if (provider?.launchAllModels) {
      const modelCount = new Set(result.routes.map((route) => `${route.providerId}:${route.modelId}`)).size;
      p13.log.info(
        `All provider models mode active \u2014 ${modelCount} models, ${result.routes.length} entries; favorites will not be used. ${effortNote}`
      );
    } else {
      p13.log.info(`Favorites mode active \u2014 ${result.routes.length} entries; ${effortNote}`);
      p13.log.info("Edit with `relay-ai favorites`.");
    }
  }
  if (result.droppedFavorites.length > 0) {
    p13.log.warn(
      `Skipped ${result.droppedFavorites.length} stale/unauthorized favorite(s): ` + result.droppedFavorites.map((fav) => `${fav.providerId}:${fav.modelId}`).join(", ")
    );
  }
  if (result.capacitySkippedFavorites.length > 0) {
    p13.log.warn(formatAgyCapacityWarning(opts.maxRoutes, result.capacitySkippedFavorites.length));
    p13.log.warn(
      "Not exposed: " + result.capacitySkippedFavorites.map((fav) => `${fav.providerId}:${fav.modelId}`).join(", ")
    );
    if (opts.pauseForCapacityWarning && isInteractiveTerminal() && !agyArgsAreNonInteractive(opts.childArgs)) {
      const proceed = await p13.confirm({
        message: "Continue with the validated AGY switch catalog?",
        initialValue: true
      });
      if (p13.isCancel(proceed) || !proceed) {
        p13.cancel("Cancelled.");
        return null;
      }
    }
  }
  return { routes: result.routes, apiKey: result.apiKey };
}
function waitForShutdown(input = process.stdin, platform = process.platform) {
  return new Promise((resolve2) => {
    const captureWindowsCtrlC = platform === "win32" && input.isTTY;
    const wasRaw = input.isRaw;
    const wasPaused = input.isPaused();
    const cleanup = () => {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("SIGHUP", onSighup);
      if (captureWindowsCtrlC) {
        input.removeListener("data", onInput);
        input.setRawMode(wasRaw);
        if (wasPaused) input.pause();
      }
    };
    const onSigint = () => {
      cleanup();
      resolve2("sigint");
    };
    const onSigterm = () => {
      cleanup();
      resolve2("sigterm");
    };
    const onSighup = () => {
      cleanup();
      resolve2("sighup");
    };
    const onInput = (chunk) => {
      const receivedCtrlC = typeof chunk === "string" ? chunk.includes("") : chunk.includes(3);
      if (receivedCtrlC) onSigint();
    };
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    process.once("SIGHUP", onSighup);
    if (captureWindowsCtrlC) {
      input.on("data", onInput);
      input.setRawMode(true);
      input.resume();
    }
  });
}
function assessEnterpriseAccountRisk(tracePrefix, prefs) {
  if (tracePrefix === "agy") {
    const method = readAgyOnboardingAuthMethod();
    if (method === "gcp") return { source: "onboarding" };
    if (method === "consumer") return null;
  }
  if (isEnterpriseAuthTier(prefs.antigravityAuthTier)) {
    return {
      source: "last-session",
      userTier: prefs.antigravityAuthTier,
      project: prefs.antigravityAuthProject
    };
  }
  return null;
}
async function confirmEnterpriseAccountUse(risk, providerName) {
  p13.log.warn("Antigravity is signed in with a Gemini Enterprise (work) account.");
  if (risk.source === "last-session") {
    p13.log.warn(
      `Last session used tier ${pc8.bold(risk.userTier ?? "unknown")}` + (risk.project ? ` on project ${pc8.bold(risk.project)}` : "") + "."
    );
  }
  p13.log.warn(`Relay routes this session's model calls to ${pc8.bold(providerName)}; using a company account with relay may violate your organization's usage policy.`);
  p13.log.warn("To avoid this, sign in with a personal account in the Antigravity client (or set AGY_ACCOUNT) and relaunch.");
  if (!isInteractiveTerminal()) {
    p13.log.warn("Continuing without confirmation (non-interactive session).");
    return true;
  }
  const proceed = await p13.confirm({
    message: "Proceed with the enterprise account?",
    initialValue: false
  });
  if (p13.isCancel(proceed)) {
    p13.cancel("Cancelled.");
    return false;
  }
  return Boolean(proceed);
}
function reportDetectedAuthTier(info) {
  savePreferences({ antigravityAuthTier: info.userTier, antigravityAuthProject: info.project });
  if (!isEnterpriseAuthTier(info.userTier)) return;
  p13.log.warn(
    `Enterprise Gemini account detected in this session (${pc8.bold(info.userTier)}` + (info.project ? ` \xB7 project ${pc8.bold(info.project)}` : "") + ")."
  );
  p13.log.warn("If this is your work account, using relay with it may violate your organization's usage policy.");
  p13.log.warn("Sign in with a personal account (or set AGY_ACCOUNT) and relaunch to avoid this; the next launch will ask for confirmation.");
}
async function runAntigravityCommand(intro, tracePrefix, trace, boot, launch, opts = {}) {
  const prefs = loadPreferences();
  const effortMode = opts.effortMode ?? "rows";
  relayIntro(intro);
  const selection = await resolveAntigravityLaunch(prefs, boot);
  if (!selection) return 1;
  const { provider, model, allProviders } = selection;
  const startOnPool = selection.startOnPool === true;
  const launchName = startOnPool ? POOL_LAUNCH_LABEL : formatCodexModelLabel(model);
  const launchVia = startOnPool ? "your free models" : provider.name;
  const accountRisk = assessEnterpriseAccountRisk(tracePrefix, prefs);
  if (accountRisk && !await confirmEnterpriseAccountUse(accountRisk, launchVia)) {
    return 1;
  }
  const versionResult = opts.versionGuard ? readAntigravityCliVersion() : { version: "1.0.10" };
  const compatibility = evaluateAgySwitchCompatibility({
    version: versionResult.version,
    versionReadError: "error" in versionResult ? versionResult.error : void 0,
    fixture: fetchAvailableModels_default
  });
  for (const warning of compatibility.warnings) {
    p13.log.warn(warning);
  }
  const routeLimit = compatibility.mode === "multi-model" ? MAX_MODEL_CATALOG : 1;
  const routeResult = await resolveAndBuildRoutes(provider, model, allProviders, prefs, {
    maxRoutes: routeLimit,
    pauseForCapacityWarning: opts.pauseForCapacityWarning ?? false,
    childArgs: opts.childArgs ?? [],
    effortMode,
    startOnPool
  });
  if (!routeResult) return 1;
  savePreferences(startOnPool ? { lastAntigravityProvider: AGY_POOL_PROVIDER_ID } : { lastAntigravityProvider: provider.id, lastAntigravityModel: model.id });
  const traceLogPath = trace ? getAntigravityDebugLogPath(tracePrefix) : void 0;
  const logFn = traceLogPath ? makeTraceLogger(traceLogPath) : void 0;
  let gatewayHandle;
  try {
    gatewayHandle = await startCloudCodeGateway(routeResult.routes, {
      trace,
      logFn,
      nativeSlots: effortMode === "rows",
      onAuthTierDetected: reportDetectedAuthTier
    });
  } catch (err) {
    p13.log.error(`Failed to start Cloud Code gateway: ${err}`);
    return 1;
  }
  p13.log.info(`Cloud Code gateway on ${pc8.cyan(`127.0.0.1:${gatewayHandle.port}`)}`);
  p13.log.success(`Active model: ${launchName} ${pc8.dim("via")} ${launchVia}`);
  if (traceLogPath) p13.log.info(`Gateway trace \u2192 ${pc8.dim(traceLogPath)}`);
  relayOutro("Launching", `${launchName} (${launchVia})`);
  try {
    const cleanEnv = buildAntigravityChildEnv(gatewayHandle.url);
    return await launch(cleanEnv, routeResult.routes, gatewayHandle);
  } finally {
    await gatewayHandle.close();
  }
}
async function runAgyCommand(childArgs, trace = false, boot) {
  return runAntigravityCommand(
    "relay-ai agy \u2014 Antigravity CLI",
    "agy",
    trace,
    boot,
    (env, routes) => launchAntigravityCli(env, buildAgyLaunchArgs(agyLaunchModelLabel(routes), childArgs)),
    { childArgs, versionGuard: true, pauseForCapacityWarning: true, effortMode: "slider" }
  );
}
async function runAntigravityAppCommand(childArgs, trace = false, boot) {
  return runAntigravityCommand(
    "relay-ai antigravity \u2014 Antigravity app",
    "antigravity",
    trace,
    boot,
    async (env, _routes, gatewayHandle) => {
      const profileDir = join15(homedir11(), ".relay-ai", "antigravity", "app-profile");
      if (isAntigravityAppRunning(profileDir)) {
        const restart = await p13.confirm({
          message: "Restart Antigravity to apply this Relay gateway?",
          initialValue: true
        });
        if (p13.isCancel(restart) || !restart) {
          p13.log.info("Quit and reopen Antigravity when you are ready for the new gateway to take effect.");
          return 0;
        }
        quitAntigravityAppGracefully();
        if (!await waitForAntigravityAppQuit(profileDir)) {
          forceQuitAntigravityApp(profileDir);
          await waitForAntigravityAppQuit(profileDir);
        }
      }
      clearAppLastSelectedModel(join15(homedir11(), ".gemini", "antigravity", "antigravity_state.pbtxt"));
      const launchCode = await launchAntigravityApp(env, profileDir, gatewayHandle.url, childArgs);
      if (launchCode !== 0) return launchCode;
      p13.log.info("Antigravity is using the Relay Cloud Code gateway.");
      p13.log.info(pc8.cyan("Press Ctrl+C to stop the gateway."));
      printUiUrlLast();
      await waitForShutdown();
      await new Promise((r) => setTimeout(r, SHUTDOWN_DRAIN_MS));
      console.log("");
      p13.log.step("Gateway stopped.");
      const shouldClose = await p13.confirm({
        message: "Close Antigravity?",
        initialValue: true
      });
      if (!p13.isCancel(shouldClose) && shouldClose) {
        p13.log.step("Stopping Antigravity...");
        quitAntigravityAppGracefully();
        if (!await waitForAntigravityAppQuit(profileDir)) {
          forceQuitAntigravityApp(profileDir);
          await waitForAntigravityAppQuit(profileDir);
        }
      }
      return 0;
    },
    { childArgs, versionGuard: false, pauseForCapacityWarning: false, effortMode: "submenu" }
  );
}
function existingIdeControl(profileDir) {
  return {
    isRunning: () => isExistingAntigravityIdeRunning(profileDir),
    quit: () => quitExistingAntigravityIde(profileDir),
    waitForQuit: () => waitForExistingAntigravityIdeQuit(profileDir),
    forceQuit: () => forceQuitExistingAntigravityIde(profileDir)
  };
}
function restoreExistingProfile() {
  const result = restoreExistingIdeSession(process.env, { allowOwnPid: true });
  if (!result.restored) throw new Error(result.message ?? "Could not restore the Antigravity IDE profile. Run relay-ai antigravity-ide --restore.");
  for (const warning of result.warnings ?? []) p13.log.warn(warning);
  p13.log.success("Restored your Antigravity IDE configuration. The IDE is closed.");
}
async function runAntigravityIdeCommand(childArgs, trace = false, boot) {
  let existingProfileDir;
  try {
    const lock = readExistingIdeLock();
    const separateActiveSession = lock && lock.pid !== process.pid && isProcessAlive(lock.pid);
    if (boot?.useExistingProfile || boot?.restore || !separateActiveSession) assertNoActiveExistingIdeSession();
    const pending = separateActiveSession ? null : readExistingIdeRecoveryRecord();
    if (pending) {
      acquireExistingIdeSession(pending.profileDir, process.env, { recovery: true });
      const latest = readExistingIdeRecoveryRecord();
      if (latest) {
        p13.log.step("Recovering the previous Antigravity IDE profile...");
        await stopExistingIde(existingIdeControl(latest.profileDir));
        restoreExistingProfile();
      } else {
        releaseEmptyExistingIdeSession();
      }
    } else if (boot?.restore) {
      if (lock) acquireExistingIdeSession(lock.profileDir);
      releaseEmptyExistingIdeSession();
      p13.log.info("Nothing to restore.");
    }
    if (boot?.restore) return 0;
    if (boot?.useExistingProfile) {
      existingProfileDir = getDefaultAntigravityIdeProfileDir();
      acquireExistingIdeSession(existingProfileDir);
    }
  } catch (error) {
    p13.log.error(String(error));
    return 1;
  }
  try {
    return await runAntigravityCommand(
      "relay-ai antigravity-ide \u2014 Antigravity IDE",
      "ide",
      trace,
      boot,
      async (env, _routes, gatewayHandle) => {
        if (boot?.useExistingProfile) {
          const profileDir2 = existingProfileDir;
          const control = existingIdeControl(profileDir2);
          acquireExistingIdeSession(profileDir2);
          const shutdown = watchExistingIdeShutdown(control.isRunning);
          let started = false;
          try {
            p13.log.warn("Using your existing Antigravity IDE profile and its signed-in Google account.");
            p13.log.info("Relay will close the IDE, temporarily apply its model catalog, and restore the profile on exit.");
            await stopExistingIde(control);
            if (shutdown.interrupted) return 0;
            beginExistingIdeSession(profileDir2, gatewayHandle.url);
            started = true;
            if (shutdown.interrupted) return 0;
            const launchCode2 = await launchAntigravityIde(env, profileDir2, gatewayHandle.url, childArgs, { existingProfile: true });
            if (launchCode2 !== 0) return launchCode2;
            shutdown.launched();
            p13.log.info("Antigravity IDE is using Relay models. Close the IDE when you are done, or press Ctrl+C to restore your normal configuration.");
            printUiUrlLast();
            await waitForExistingIdeShutdownWithConfirm(shutdown, async () => {
              const choice = await p13.select({
                message: "Close Antigravity IDE and restore your normal configuration?",
                options: [
                  { value: "yes", label: "Yes, close Antigravity IDE and restore config" },
                  { value: "no", label: "No, keep session running" }
                ]
              });
              return p13.isCancel(choice) || choice === "yes";
            });
            return 0;
          } finally {
            try {
              if (started || readExistingIdeRecoveryRecord()?.pid === process.pid) {
                await stopExistingIde(control);
                restoreExistingProfile();
              } else {
                releaseEmptyExistingIdeSession();
              }
            } finally {
              shutdown.dispose();
            }
          }
        }
        const profileDir = join15(homedir11(), ".relay-ai", "antigravity", "profile");
        if (isAntigravityIdeRunning(profileDir)) {
          const restart = await p13.confirm({
            message: "Restart Antigravity IDE to apply this Relay gateway?",
            initialValue: true
          });
          if (p13.isCancel(restart) || !restart) {
            p13.log.info("Quit and reopen Antigravity IDE when you are ready for the new gateway to take effect.");
            return 0;
          }
          quitAntigravityIdeGracefully();
          if (!await waitForAntigravityIdeQuit(profileDir)) {
            forceQuitAntigravityIde(profileDir);
            await waitForAntigravityIdeQuit(profileDir);
          }
        }
        const launchCode = await launchAntigravityIde(env, profileDir, gatewayHandle.url, childArgs);
        if (launchCode !== 0) return launchCode;
        p13.log.info("Antigravity IDE is using the Relay Cloud Code gateway.");
        p13.log.info(pc8.cyan("Press Ctrl+C to stop the gateway."));
        printUiUrlLast();
        await waitForShutdown();
        await new Promise((r) => setTimeout(r, SHUTDOWN_DRAIN_MS));
        console.log("");
        p13.log.step("Gateway stopped.");
        const shouldClose = await p13.confirm({
          message: "Close Antigravity IDE?",
          initialValue: true
        });
        if (!p13.isCancel(shouldClose) && shouldClose) {
          p13.log.step("Stopping Antigravity IDE...");
          quitAntigravityIdeGracefully();
          if (!await waitForAntigravityIdeQuit(profileDir)) {
            forceQuitAntigravityIde(profileDir);
            await waitForAntigravityIdeQuit(profileDir);
          }
        }
        return 0;
      },
      { childArgs, versionGuard: false, pauseForCapacityWarning: false }
    );
  } finally {
    if (existingProfileDir && !readExistingIdeRecoveryRecord()) releaseEmptyExistingIdeSession();
  }
}

// src/codex-app.ts
import pc9 from "picocolors";
import * as p14 from "@clack/prompts";
import { readFileSync as readFileSync11 } from "fs";
import { dirname as dirname6, join as join18 } from "path";

// src/codex/app-provider-routes.ts
function codexRouteToProxyRoute(provider, model, apiKey) {
  const route = resolveCodexRoute(provider, model, apiKey);
  return {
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
    refreshToken: route.refreshToken
  };
}
async function buildCodexAppProviderCatalogRoutes(provider, apiKey, selectedModelId, trace) {
  const routable = routableModelsForProvider(provider, "codex-app");
  const ordered = [
    ...routable.filter((model) => model.id === selectedModelId),
    ...routable.filter((model) => model.id !== selectedModelId)
  ];
  const routeByModelId = /* @__PURE__ */ new Map();
  const catalogModelByModelId = /* @__PURE__ */ new Map();
  const backendModels = ordered.filter((model) => needsCloudCodeBackend(model, provider.authType));
  const regularModels = ordered.filter((model) => !needsCloudCodeBackend(model, provider.authType));
  for (const model of regularModels) {
    routeByModelId.set(model.id, codexRouteToProxyRoute(provider, model, apiKey));
    catalogModelByModelId.set(model.id, model);
  }
  const partitioned = await partitionAndStartCloudCodeBackend(
    backendModels.map((model) => ({
      providerId: provider.id,
      model,
      apiKey,
      providerData: provider.providerData
    })),
    (proxyRoute, backend, original) => ({
      modelId: proxyRoute.aliasId,
      npm: "@ai-sdk/anthropic",
      apiKey: backend.token,
      baseURL: `http://127.0.0.1:${backend.port}`,
      upstreamModelId: proxyRoute.aliasId,
      providerId: proxyRoute.providerId ?? original.providerId,
      authType: "oauth",
      oauthAccountId: provider.oauthAccountId,
      providerData: provider.providerData,
      contextWindow: proxyRoute.contextWindow,
      supportedParameters: original.model.supportedParameters,
      reasoning: original.model.reasoning,
      interleavedReasoningField: original.model.interleavedReasoningField,
      reasoningEffortLevels: original.model.reasoningEffortLevels,
      reasoningEffortConflict: original.model.reasoningEffortConflict,
      headers: provider.headers
    }),
    trace
  );
  for (let index = 0; index < backendModels.length; index++) {
    const model = backendModels[index];
    const route = partitioned.backendItems[index];
    routeByModelId.set(model.id, route);
    catalogModelByModelId.set(model.id, {
      ...model,
      id: route.modelId,
      upstreamModelId: route.upstreamModelId,
      npm: route.npm
    });
  }
  const routes = ordered.map((model) => routeByModelId.get(model.id)).filter((route) => route !== void 0);
  const catalogModels = ordered.map((model) => catalogModelByModelId.get(model.id)).filter((model) => model !== void 0);
  const selectedRoute = routeByModelId.get(selectedModelId) ?? routes[0];
  if (!selectedRoute) {
    throw new Error(`No Codex App route available for selected model ${selectedModelId}`);
  }
  return {
    routable,
    catalogModels,
    routes,
    selectedRoute,
    backend: partitioned.backend
  };
}

// src/codex/app-config.ts
import { existsSync as existsSync11, readFileSync as readFileSync8, rmSync as rmSync5, writeFileSync as writeFileSync7, mkdirSync as mkdirSync6 } from "fs";
import { dirname as dirname5, join as join16 } from "path";
import { parse as parse2, stringify } from "smol-toml";
function getCodexConfigPath() {
  return join16(getCodexHome(), "config.toml");
}
function getCodexAppSidecarProfilePath() {
  return join16(getCodexHome(), `${CODEX_APP_PROVIDER_ID}.config.toml`);
}
function asRecord(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {};
}
function rootString(config, key) {
  if (!(key in config)) return { had: false, value: "" };
  const v = config[key];
  return { had: true, value: typeof v === "string" ? v : String(v ?? "") };
}
function rootNumber(config, key) {
  if (!(key in config)) return { had: false };
  const v = config[key];
  return { had: true, value: typeof v === "number" ? v : void 0 };
}
function applyRestoreNumber(config, key, had, value) {
  if (had && value !== void 0) {
    config[key] = value;
  } else {
    delete config[key];
  }
}
function isMultiAgentV2Enabled(value) {
  if (value === true) return true;
  return asRecord(value).enabled === true;
}
function readCodexConfigText(path3 = getCodexConfigPath()) {
  if (!existsSync11(path3)) return "";
  return readFileSync8(path3, "utf8");
}
function parseCodexConfig(text7) {
  if (!text7.trim()) return {};
  return asRecord(parse2(text7));
}
function captureRestoreState(text7) {
  const config = parseCodexConfig(text7);
  const profile = rootString(config, "profile");
  const model = rootString(config, "model");
  const modelProvider = rootString(config, "model_provider");
  const modelCatalog = rootString(config, "model_catalog_json");
  const openAIBaseUrl = rootString(config, "openai_base_url");
  const reasoning = rootString(config, "model_reasoning_effort");
  const contextWindow = rootNumber(config, "model_context_window");
  const autoCompact = rootNumber(config, "model_auto_compact_token_limit");
  const features = asRecord(config.features);
  const multiAgentV2 = "multi_agent_v2" in features;
  return {
    hadProfile: profile.had,
    profile: profile.value,
    hadModel: model.had,
    model: model.value,
    hadModelProvider: modelProvider.had,
    modelProvider: modelProvider.value,
    hadModelCatalogJson: modelCatalog.had,
    modelCatalogJson: modelCatalog.value,
    hadOpenAIBaseUrl: openAIBaseUrl.had,
    openAIBaseUrl: openAIBaseUrl.value,
    hadModelReasoningEffort: reasoning.had,
    modelReasoningEffort: reasoning.value,
    hadModelContextWindow: contextWindow.had,
    modelContextWindow: contextWindow.value,
    hadModelAutoCompactTokenLimit: autoCompact.had,
    modelAutoCompactTokenLimit: autoCompact.value,
    managedModelContext: false,
    hadMultiAgentV2: multiAgentV2,
    multiAgentV2: features.multi_agent_v2
  };
}
function isAppManagedConfig(text7) {
  const config = parseCodexConfig(text7);
  const mp = rootString(config, "model_provider");
  if (mp.had && mp.value === CODEX_APP_PROVIDER_ID) return true;
  const baseUrl = rootString(config, "openai_base_url");
  const catalog = rootString(config, "model_catalog_json");
  return mp.value === "openai" && (/^http:\/\/127\.0\.0\.1:\d+\/v1$/.test(baseUrl.value) || /^http:\/\/127\.0\.0\.1:\d+\/_relay-codex\/[A-Za-z0-9_-]{43}\/v1$/.test(baseUrl.value)) && /(?:^|[\\/])app-models-[^\\/]+\.json$/.test(catalog.value);
}
function mergeAppConfig(existing, spec) {
  const patch = buildCodexAppRootConfig(spec);
  const out = { ...existing };
  delete out.profile;
  out.model = patch.model;
  out.model_provider = patch.model_provider;
  out.openai_base_url = patch.openai_base_url;
  out.model_catalog_json = patch.model_catalog_json;
  const features = asRecord(out.features);
  if (spec.multiAgentV2Enabled) {
    const existingV2 = features.multi_agent_v2;
    if (existingV2 !== void 0 && !isMultiAgentV2Enabled(existingV2)) {
      throw new Error("Codex config explicitly disables multi_agent_v2; remove that override before using Codex Sub-agents");
    }
    features.multi_agent_v2 = existingV2 ?? patch.features?.["multi_agent_v2"];
  }
  if (Object.keys(features).length === 0) delete out.features;
  else out.features = features;
  const providers = asRecord(out.model_providers);
  delete providers[CODEX_APP_PROVIDER_ID];
  const profiles = asRecord(out.profiles);
  delete profiles[CODEX_APP_PROVIDER_ID];
  if (Object.keys(profiles).length === 0) {
    delete out.profiles;
  } else {
    out.profiles = profiles;
  }
  if (Object.keys(providers).length === 0) {
    delete out.model_providers;
  } else {
    out.model_providers = providers;
  }
  const existingEffort = typeof out.model_reasoning_effort === "string" ? out.model_reasoning_effort : void 0;
  if (existingEffort !== void 0) {
    const caps = getReasoningCapabilities(spec.route.npm, spec.route.modelId, {
      providerId: spec.route.providerId,
      apiBaseUrl: spec.route.baseURL,
      supportedParameters: spec.route.supportedParameters,
      reasoning: spec.route.reasoning,
      interleavedReasoningField: spec.route.interleavedReasoningField,
      reasoningEffortLevels: spec.route.reasoningEffortLevels,
      reasoningEffortConflict: spec.route.reasoningEffortConflict,
      upstreamModelId: spec.route.upstreamModelId
    });
    if (caps.levels.length === 0 || !caps.levels.includes(existingEffort)) {
      if (caps.levels.length > 0 && caps.defaultLevel) {
        out.model_reasoning_effort = caps.defaultLevel;
      } else {
        delete out.model_reasoning_effort;
      }
    }
  }
  return out;
}
function validateAppConfigText(text7, spec) {
  const config = parseCodexConfig(text7);
  if ("profile" in config) {
    throw new Error("Generated config still contains legacy root profile key");
  }
  const profiles = asRecord(config.profiles);
  if (profiles[CODEX_APP_PROVIDER_ID]) {
    throw new Error("Generated config still contains legacy profiles table");
  }
  const mp = rootString(config, "model_provider");
  if (mp.value !== "openai") {
    throw new Error("Generated config must keep the built-in OpenAI model_provider");
  }
  const baseUrl = rootString(config, "openai_base_url");
  const expectedBaseUrl = spec.proxyBaseUrl ?? `http://127.0.0.1:${spec.proxyPort}/v1`;
  if (baseUrl.value !== expectedBaseUrl) {
    throw new Error("Generated config openai_base_url mismatch");
  }
  const catalog = rootString(config, "model_catalog_json");
  if (catalog.value !== spec.catalogPath) {
    throw new Error("Generated config model_catalog_json mismatch");
  }
  if (spec.multiAgentV2Enabled && !isMultiAgentV2Enabled(asRecord(config.features).multi_agent_v2)) {
    throw new Error("Generated config is missing multi_agent_v2 support");
  }
}
function applyAppConfigPatch(spec, configPath = getCodexConfigPath()) {
  const existingText = readCodexConfigText(configPath);
  let existing;
  try {
    existing = parseCodexConfig(existingText);
  } catch (err) {
    throw new Error(`Invalid existing Codex config at ${configPath}: ${err instanceof Error ? err.message : err}`);
  }
  const merged = mergeAppConfig(existing, spec);
  const text7 = `${stringify(merged)}
`;
  validateAppConfigText(text7, spec);
  mkdirSync6(dirname5(configPath), { recursive: true });
  atomicWriteFile(configPath, text7);
  const written = readCodexConfigText(configPath);
  if (written !== text7) {
    throw new Error(`Codex config readback mismatch at ${configPath}`);
  }
  validateAppConfigText(written, spec);
  return text7;
}
function applyRestoreKey(config, key, had, value) {
  if (had && value !== void 0) {
    config[key] = value;
  } else {
    delete config[key];
  }
}
function restoreConfigFromState(state, configPath = getCodexConfigPath()) {
  const existingText = readCodexConfigText(configPath);
  const config = parseCodexConfig(existingText);
  const providers = asRecord(config.model_providers);
  delete providers[CODEX_APP_PROVIDER_ID];
  if (Object.keys(providers).length === 0) {
    delete config.model_providers;
  } else {
    config.model_providers = providers;
  }
  const features = asRecord(config.features);
  if (state.hadMultiAgentV2 && "multiAgentV2" in state) {
    features.multi_agent_v2 = state.multiAgentV2;
  } else {
    delete features.multi_agent_v2;
  }
  if (Object.keys(features).length === 0) delete config.features;
  else config.features = features;
  if (state.hadProfile && state.profile) {
    config.profile = state.profile;
  } else {
    delete config.profile;
  }
  applyRestoreKey(config, "model", state.hadModel, state.model);
  applyRestoreKey(config, "model_provider", state.hadModelProvider, state.modelProvider);
  applyRestoreKey(config, "model_catalog_json", state.hadModelCatalogJson, state.modelCatalogJson);
  if ("hadOpenAIBaseUrl" in state) {
    applyRestoreKey(config, "openai_base_url", Boolean(state.hadOpenAIBaseUrl), state.openAIBaseUrl);
  }
  applyRestoreKey(config, "model_reasoning_effort", state.hadModelReasoningEffort, state.modelReasoningEffort);
  if (state.managedModelContext !== false) {
    applyRestoreNumber(config, "model_context_window", state.hadModelContextWindow ?? false, state.modelContextWindow);
    applyRestoreNumber(config, "model_auto_compact_token_limit", state.hadModelAutoCompactTokenLimit ?? false, state.modelAutoCompactTokenLimit);
  }
  if (state.hadThreadUnloadDelaySecs !== void 0) {
    applyRestoreNumber(config, "thread_unload_delay_secs", state.hadThreadUnloadDelaySecs, state.threadUnloadDelaySecs);
  }
  const sidecar = getCodexAppSidecarProfilePath();
  if (existsSync11(sidecar)) {
    try {
      rmSync5(sidecar, { force: true });
    } catch {
    }
  }
  const hadFile = existsSync11(configPath);
  const empty = Object.keys(config).length === 0 || Object.keys(config).length === 1 && "model_providers" in config && Object.keys(asRecord(config.model_providers)).length === 0;
  if (!hadFile && empty) return false;
  if (empty) {
    rmSync5(configPath, { force: true });
    return true;
  }
  writeFileSync7(configPath, `${stringify(config)}
`, "utf8");
  return true;
}
function previewAppConfigToml(spec) {
  const text7 = `${stringify(buildCodexAppRootConfig(spec))}
`;
  validateAppConfigText(text7, spec);
  return text7;
}

// src/codex/app-readiness.ts
import { readFileSync as readFileSync9 } from "fs";
function proxyRoot(spec) {
  const base = spec.proxyBaseUrl ?? `http://127.0.0.1:${spec.proxyPort}/v1`;
  if (!base.endsWith("/v1")) throw new Error("Codex App proxy base URL must end in /v1");
  return base.slice(0, -3);
}
async function checkedJson(url, fetchImpl) {
  const response = await fetchImpl(url);
  if (!response.ok) throw new Error(`Relay readiness check failed: GET ${url} returned HTTP ${response.status}`);
  return response.json();
}
async function verifyCodexAppReadiness(spec, options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const root = proxyRoot(spec);
  const health = await checkedJson(`${root}/health`, fetchImpl);
  if (health.ok !== true) throw new Error("Relay proxy health check did not report ready");
  const catalog = JSON.parse(readFileSync9(spec.catalogPath, "utf8"));
  if (!Array.isArray(catalog.models) || catalog.models.length === 0) {
    throw new Error("Relay Codex model catalog is empty or invalid");
  }
  const catalogIds = catalog.models.map((model) => model?.slug).filter((id) => typeof id === "string" && id.length > 0);
  if (catalogIds.length !== catalog.models.length) throw new Error("Relay Codex model catalog contains an invalid model slug");
  if (!catalogIds.includes(spec.route.modelId)) {
    throw new Error(`Relay Codex model catalog is missing selected model ${spec.route.modelId}`);
  }
  const advertised = await checkedJson(`${root}/v1/models`, fetchImpl);
  const advertisedIds = new Set((advertised.data ?? []).map((model) => model.id).filter((id) => typeof id === "string"));
  for (const id of catalogIds) {
    if (!advertisedIds.has(id)) throw new Error(`Relay proxy does not advertise catalog model ${id}`);
  }
  validateAppConfigText(readCodexConfigText(options.configPath), spec);
}

// src/codex/app-session.ts
import {
  copyFileSync as copyFileSync3,
  existsSync as existsSync12,
  mkdirSync as mkdirSync7,
  readdirSync as readdirSync2,
  readFileSync as readFileSync10,
  rmSync as rmSync6,
  statSync as statSync2
} from "fs";
import { basename as basename2, join as join17 } from "path";
import { createHash as createHash6 } from "crypto";
function getAppSessionLockPath(env = process.env) {
  return join17(getRelayAiCodexDir(env), "session-app.json");
}
function getAppRestoreStatePath(env = process.env) {
  return join17(getRelayAiCodexDir(env), "app-restore-state.json");
}
function getAppCatalogPath(providerId, env = process.env) {
  return join17(getRelayAiCodexDir(env), `app-models-${providerId}.json`);
}
function fileSha2562(path3) {
  return createHash6("sha256").update(readFileSync10(path3)).digest("hex");
}
function readAppSessionLock(env = process.env) {
  const path3 = getAppSessionLockPath(env);
  if (!existsSync12(path3)) return null;
  try {
    const parsed = JSON.parse(readFileSync10(path3, "utf8"));
    if (typeof parsed.pid === "number" && typeof parsed.startedAt === "string") return parsed;
  } catch {
  }
  return null;
}
function writeAppSessionLock(lock, env = process.env) {
  atomicWriteFile(getAppSessionLockPath(env), `${JSON.stringify(lock, null, 2)}
`);
}
function clearAppSessionLock(env = process.env) {
  const path3 = getAppSessionLockPath(env);
  if (existsSync12(path3)) rmSync6(path3, { force: true });
}
function readAppRestoreState(env = process.env) {
  const path3 = getAppRestoreStatePath(env);
  if (!existsSync12(path3)) return null;
  try {
    return JSON.parse(readFileSync10(path3, "utf8"));
  } catch {
    return null;
  }
}
function writeAppRestoreState(state, env = process.env) {
  rotateBackups(getAppRestoreStatePath(env), env);
  atomicWriteFile(getAppRestoreStatePath(env), `${JSON.stringify(state, null, 2)}
`);
}
function clearAppRestoreState(env = process.env) {
  const path3 = getAppRestoreStatePath(env);
  if (existsSync12(path3)) rmSync6(path3, { force: true });
}
function backupConfigToml(env = process.env) {
  const configPath = getCodexConfigPath();
  if (!existsSync12(configPath)) return void 0;
  rotateBackups(configPath, env);
  const backupsDir = getBackupsDir(env);
  mkdirSync7(backupsDir, { recursive: true });
  const base = basename2(configPath);
  const backupPath = join17(backupsDir, `${base}.${Date.now()}.bak`);
  copyFileSync3(configPath, backupPath);
  return backupPath;
}
function saveAppRestoreStateBeforePatch(env = process.env) {
  const text7 = readCodexConfigText();
  const existing = readAppRestoreState(env);
  if (existing && isAppManagedConfig(text7)) {
    return existing;
  }
  const state = captureRestoreState(text7);
  writeAppRestoreState(state, env);
  return state;
}
function ownedAppCatalogPaths(env = process.env) {
  const codexDir = getRelayAiCodexDir(env);
  if (!existsSync12(codexDir)) return [];
  return readdirSync2(codexDir).filter((n) => n.startsWith("app-models-") && n.endsWith(".json")).map((n) => join17(codexDir, n));
}
function removeAppCatalogs(env = process.env) {
  const removed = [];
  for (const path3 of ownedAppCatalogPaths(env)) {
    try {
      rmSync6(path3, { force: true });
      removed.push(path3);
    } catch {
    }
  }
  return removed;
}
function newestConfigBackup(env = process.env) {
  const backupDir = getBackupsDir(env);
  if (!existsSync12(backupDir)) return null;
  const configBase = basename2(getCodexConfigPath());
  const candidates = readdirSync2(backupDir).filter((name) => name.startsWith(`${configBase}.`) && name.endsWith(".bak")).map((name) => {
    const path3 = join17(backupDir, name);
    try {
      return { path: path3, mtimeMs: statSync2(path3).mtimeMs };
    } catch {
      return null;
    }
  }).filter((entry) => entry !== null).sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.path ?? null;
}
function restoreCodexAppOverlay(env = process.env) {
  const lock = readAppSessionLock(env);
  if (lock && lock.pid !== process.pid && isConcurrentSession(lock)) {
    return {
      restored: false,
      liveSession: true,
      message: `Another relay-ai codex-app session is running (pid ${lock.pid}). Ctrl+C it first, then run --restore.`
    };
  }
  const text7 = readCodexConfigText();
  const managed = isAppManagedConfig(text7);
  const restoreState = readAppRestoreState(env);
  if (!managed && !restoreState && !lock) {
    removeAppCatalogs(env);
    clearAppSessionLock(env);
    return { restored: false, message: "Nothing to restore." };
  }
  const exactBackupIsSafe = Boolean(
    managed && lock?.backupPath && existsSync12(lock.backupPath) && lock.patchedConfigSha256 && lock.originalConfigSha256 && fileSha2562(getCodexConfigPath()) === lock.patchedConfigSha256 && fileSha2562(lock.backupPath) === lock.originalConfigSha256
  );
  if (exactBackupIsSafe) {
    copyFileSync3(lock.backupPath, getCodexConfigPath());
  } else if (restoreState) {
    restoreConfigFromState(restoreState);
  } else if (lock?.backupPath && existsSync12(lock.backupPath)) {
    copyFileSync3(lock.backupPath, getCodexConfigPath());
  } else if (managed) {
    const backupPath = newestConfigBackup(env);
    if (backupPath) copyFileSync3(backupPath, getCodexConfigPath());
  }
  removeAppCatalogs(env);
  clearAppRestoreState(env);
  clearAppSessionLock(env);
  return { restored: true, message: "Restored Codex App config and removed relay-ai app files." };
}
function recoverInterruptedCodexAppSession(env = process.env) {
  const lock = readAppSessionLock(env);
  const managed = isAppManagedConfig(readCodexConfigText());
  if (!lock && !managed) return { recovered: false };
  if (lock && lock.pid !== process.pid && isConcurrentSession(lock)) {
    return { recovered: false };
  }
  restoreCodexAppOverlay(env);
  return { recovered: true };
}
function checkAppSessionLock(isTty, env = process.env) {
  if (!isTty) return { ok: false, reason: "non_tty" };
  const lock = readAppSessionLock(env);
  if (lock && lock.pid !== process.pid && isConcurrentSession(lock)) {
    return { ok: false, reason: "concurrent", lock };
  }
  return { ok: true };
}
function waitForShutdown2() {
  return new Promise((resolve2) => {
    const cleanup = () => {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
      process.removeListener("SIGHUP", onSighup);
    };
    const onSigint = () => {
      cleanup();
      resolve2("sigint");
    };
    const onSigterm = () => {
      cleanup();
      resolve2("sigterm");
    };
    const onSighup = () => {
      cleanup();
      resolve2("sighup");
    };
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
    process.once("SIGHUP", onSighup);
  });
}

// src/codex/usage-unlock.ts
import { spawn as spawn7 } from "child_process";
import { existsSync as existsSync13 } from "fs";
var BINDING = "__relayUsageNote";
var RESET_TICK_MS = 5e3;
var READY_TIMEOUT_MS = 1e4;
function usageUnlockSupported(platform = process.platform) {
  return platform === "darwin" || platform === "win32" || platform === "linux";
}
function installUsageHook(binding, tickMs) {
  const scope = globalThis;
  if (scope.location?.protocol !== "app:" || scope.__relayUsageHook) return;
  scope.__relayUsageHook = true;
  const RETRY_MS = 6e4;
  const RESET_GRACE_MS = 5e3;
  const parse3 = JSON.parse;
  let last;
  let timer;
  let nextCheckAt = 0;
  let lastCheckAt = 0;
  const note = (state) => {
    if (state === last) return;
    last = state;
    try {
      scope[binding]?.(state);
    } catch {
    }
  };
  const stopWatching = () => {
    if (timer !== void 0) scope.clearInterval(timer);
    timer = void 0;
  };
  const watchReset = (resetAtMs) => {
    nextCheckAt = Math.max(resetAtMs + RESET_GRACE_MS, lastCheckAt + RETRY_MS);
    if (timer !== void 0) return;
    timer = scope.setInterval(() => {
      const now = Date.now();
      if (now < nextCheckAt) return;
      lastCheckAt = now;
      nextCheckAt = now + RETRY_MS;
      scope.dispatchEvent(new scope.Event("visibilitychange"));
    }, tickMs);
  };
  const edit = (usage) => {
    const limit = usage.rate_limit;
    if (limit.allowed && limit.limit_reached !== true) {
      stopWatching();
      note("available");
      return;
    }
    let resetAtMs = 0;
    for (const window of [limit.primary_window, limit.secondary_window]) {
      if (!(window?.used_percent >= 100)) continue;
      window.used_percent = 99;
      if (typeof window.reset_at === "number") resetAtMs = Math.max(resetAtMs, window.reset_at * 1e3);
    }
    limit.allowed = true;
    limit.limit_reached = false;
    if ("rate_limit_reached_type" in usage) usage.rate_limit_reached_type = null;
    if ("rate_limit_upsell" in usage) usage.rate_limit_upsell = null;
    if (resetAtMs > 0) watchReset(resetAtMs);
    note("exhausted");
  };
  const visit = (value, depth) => {
    if (!value || typeof value !== "object" || depth > 8) return;
    const isUsage = "rate_limit" in value && "plan_type" in value && "user_id" in value;
    if (isUsage && typeof value.rate_limit?.allowed === "boolean") edit(value);
    else if (isUsage && value.rate_limit === null) note("available");
    else for (const child of Object.values(value)) visit(child, depth + 1);
  };
  JSON.parse = function(text7, reviver) {
    const value = parse3(text7, reviver);
    if (typeof text7 === "string" && text7.includes('"rate_limit"') && text7.includes('"plan_type"')) visit(value, 0);
    return value;
  };
}
function openCodexAppWithUsageUnlock(appPath, options = {}) {
  let candidates = [appPath];
  if (process.platform === "win32") candidates = windowsMainExecutableCandidates(appPath);
  if (process.platform === "darwin") candidates = darwinMainExecutableCandidates(appPath);
  const executable = candidates.find((candidate) => existsSync13(candidate));
  if (!executable) throw new Error(`Could not find the ChatGPT program inside ${appPath}.`);
  const app = spawn7(executable, ["--remote-debugging-pipe", ...options.args ?? []], {
    env: process.platform === "linux" ? linuxLaunchEnv(options.env) : options.env ?? process.env,
    detached: true,
    stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"]
  });
  const toApp = app.stdio[3];
  const fromApp = app.stdio[4];
  const source = `(${installUsageHook.toString()})(${JSON.stringify(BINDING)}, ${options.tickMs ?? RESET_TICK_MS})`;
  const waiting = /* @__PURE__ */ new Map();
  let closed = false;
  let nextId = 0;
  let buffer = Buffer.alloc(0);
  let settleReady = () => {
  };
  const ready = new Promise((resolve2) => {
    settleReady = resolve2;
  });
  setTimeout(() => settleReady(true), READY_TIMEOUT_MS).unref();
  const send = (method, params = {}, sessionId) => new Promise((resolve2, reject2) => {
    if (closed) return reject2(new Error("ChatGPT closed"));
    const id = ++nextId;
    waiting.set(id, { resolve: resolve2, reject: reject2 });
    toApp.write(`${JSON.stringify({ id, method, params, ...sessionId ? { sessionId } : {} })}\0`);
  });
  const problem = (error) => {
    if (!closed) options.onProblem?.(error instanceof Error ? error.message : String(error));
  };
  const prepareWindow = async (sessionId) => {
    await Promise.all([
      send("Page.enable", {}, sessionId),
      send("Runtime.enable", {}, sessionId),
      send("Runtime.addBinding", { name: BINDING }, sessionId),
      send("Page.addScriptToEvaluateOnNewDocument", { source }, sessionId),
      send("Runtime.evaluate", { expression: source }, sessionId),
      send("Runtime.runIfWaitingForDebugger", {}, sessionId)
    ]);
    settleReady(true);
    options.onWindow?.(sessionId);
  };
  const receive = (message) => {
    if (message.id) {
      const pending = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) pending?.reject(new Error(message.error.message));
      else pending?.resolve(message.result);
    } else if (message.method === "Target.attachedToTarget") {
      prepareWindow(message.params.sessionId).catch(problem);
    } else if (message.method === "Runtime.bindingCalled" && message.params.name === BINDING) {
      options.onState?.(message.params.payload);
    }
  };
  fromApp.on("data", (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    for (let end = buffer.indexOf(0); end >= 0; end = buffer.indexOf(0)) {
      const text7 = buffer.subarray(0, end).toString("utf8");
      buffer = buffer.subarray(end + 1);
      receive(JSON.parse(text7));
    }
  });
  const finish = () => {
    closed = true;
    settleReady(false);
    for (const { reject: reject2 } of waiting.values()) reject2(new Error("ChatGPT closed"));
    waiting.clear();
  };
  toApp.on("error", () => {
  });
  fromApp.on("error", () => {
  });
  app.once("exit", finish);
  app.once("error", (error) => {
    problem(error);
    finish();
  });
  send("Target.setAutoAttach", {
    autoAttach: true,
    waitForDebuggerOnStart: true,
    flatten: true,
    filter: [{ type: "page" }]
  }).catch(problem);
  return { app, ready, send };
}

// src/codex/app-shutdown.ts
async function shutdownCodexAppSession(dependencies) {
  if (dependencies.isAppRunning()) {
    dependencies.quitApp();
    let exited = await dependencies.waitForAppExit();
    if (!exited && dependencies.forceQuitApp) {
      dependencies.forceQuitApp();
      exited = await dependencies.waitForAppExit();
    }
    if (!exited) {
      throw new Error(
        "ChatGPT Desktop did not exit after graceful shutdown or force-quit; refusing to restore config until Desktop exits. Close Desktop, then run relay-ai codex-app --restore."
      );
    }
  }
  const result = dependencies.restoreOverlay();
  if (result.liveSession) throw new Error(result.message);
  dependencies.closeResources();
  return result;
}

// src/codex-app.ts
function codexProxyRouteToCodexRoute(route, fallbackProviderId) {
  return {
    tier: "proxy",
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
    refreshToken: route.refreshToken
  };
}
function codexAppUsesExplicitSelection(configOnly, launchProvider, launchModel) {
  void configOnly;
  return Boolean(launchProvider && launchModel);
}
async function waitForShutdownWithConfirm(assumeYes = false) {
  while (true) {
    const signal = await waitForShutdown2();
    if (signal !== "sigint") return signal;
    if (assumeYes) return signal;
    console.log("");
    const choice = await p14.select({
      message: "Close ChatGPT Desktop and restore your Codex config?",
      options: [
        { value: "yes", label: "Yes, close ChatGPT Desktop and restore config" },
        { value: "no", label: "No, keep session running" }
      ]
    });
    if (p14.isCancel(choice) || choice === "yes") return signal;
  }
}
var USAGE_CHECK_DELAY_MS = 12e4;
function signedInWithChatGpt() {
  try {
    return JSON.parse(readFileSync11(join18(dirname6(getCodexConfigPath()), "auth.json"), "utf8")).auth_mode === "chatgpt";
  } catch {
    return false;
  }
}
async function launchCodexAppKeepingSend(assumeYes = false) {
  const unavailable = "If your ChatGPT plan runs out of usage, the app may block Send for Relay models too.";
  let session;
  let openedNormally = false;
  let shown;
  const onState = (state) => {
    const before = shown;
    shown = state;
    if (state === before) return;
    if (state === "exhausted") console.log(pc9.yellow("\nChatGPT plan is out of usage: keeping Send available for Relay models. ChatGPT's own models stop until it resets."));
    else if (before === "exhausted") console.log(pc9.green("\nChatGPT plan has usage available again."));
  };
  await launchOrRestartCodexApp(void 0, assumeYes, (appPath) => {
    try {
      session = openCodexAppWithUsageUnlock(appPath, {
        onState,
        onProblem: (message) => console.log(pc9.yellow(`
Relay may not be able to keep Send available: ${message}`))
      });
    } catch {
      openedNormally = true;
      openCodexApp();
    }
  });
  if (session && !await session.ready) {
    openedNormally = true;
    if (!isCodexAppRunning()) openCodexApp();
  }
  if (!session || openedNormally) {
    p14.log.warn(openedNormally ? `Opened ChatGPT normally. ${unavailable}` : `Relay did not start this ChatGPT window. ${unavailable}`);
    return;
  }
  p14.log.info("Relay models stay usable if your ChatGPT plan runs out of usage. Keep this terminal open: closing it closes ChatGPT.");
  const { app } = session;
  setTimeout(() => {
    if (shown || app.exitCode !== null || app.signalCode !== null || !signedInWithChatGpt()) return;
    console.log(pc9.yellow(`
Relay hasn't been able to read ChatGPT's usage; a ChatGPT update may have changed it. ${unavailable}`));
  }, USAGE_CHECK_DELAY_MS).unref();
}
function codexAppHelpText() {
  return `${pc9.bold("relay-ai codex-app")} \u2014 launch the ChatGPT desktop app (Codex mode) with your registry providers
${pc9.dim('(OpenAI merged the Codex app into ChatGPT desktop on 2026-07-09; "chatgpt" is an alias for this command)')}

${pc9.bold("Usage:")}
  relay-ai codex-app [options]
  relay-ai chatgpt [options]
  relay-ai codex-app --vertex
  relay-ai codex-app --restore
  relay-ai codex-app --config
  relay-ai codex-app --help
  relay-ai codex-app --version

${pc9.bold("Options:")}
  --vertex     Use Claude on Google Vertex AI (with the Vertex provider added, works with
               --with-native, favorites and --yes: relay-ai providers add vertex-anthropic)
  --with-native Load native Codex models beside Relay models for this launch. On macOS, Windows
               and Linux, keep Send available for Relay models if your ChatGPT plan runs out (see docs/CODEX.md)
  --relay-only Keep the current Relay-only launch behavior
  --pool       Launch the shared free-model pool (requires relay-ai pool verify)
  --yes, -y     Approve a fully specified launch and skip restart prompts
  --restore    Restore Codex config after an interrupted app session
  --config     Preview the generated Codex app configuration without launching
  --trace      Write proxy debug logs to ~/.relay-ai/logs/ and show errors on exit
  --help       Show this command help
  --version    Show version

${pc9.bold("Description:")}
  Picks a provider and model from ~/.relay-ai/providers.json, patches ~/.codex/config.toml
  (with backup + restore on Ctrl+C), starts a local Responses proxy, and opens the
  ChatGPT desktop app in Codex mode. Keep this terminal open while using Codex.
  Codex controls when idle threads unload. Relay leaves your delay setting alone.

${pc9.bold("Platforms:")}
  macOS, Windows, and Linux (ChatGPT desktop app preview).

${pc9.bold("Cleanup:")}
  Ctrl+C closes ChatGPT Desktop, restores your previous Codex config, and stops the proxy.
  After crash: relay-ai codex-app --restore

${pc9.bold("Preview (no writes):")}
  relay-ai codex-app --config

  See docs/CODEX.md for CLI vs app, files touched, and restore.

${pc9.bold("Examples:")}
  relay-ai codex-app
  relay-ai codex-app --vertex
  relay-ai codex-app --provider antigravity --model gemini-3.1-pro-high --with-native --yes
  relay-ai codex-app --config
  relay-ai codex-app --restore
  
${pc9.bold("Favorites:")}
  When you have saved favorites via ${pc9.cyan("relay-ai models")}, the Codex App
  picker will show your starting model + favorites for mid-session switching.
  Zen/Go favorites are included when an OpenCode API key is available.`;
}
function providerForCodexPicker(provider) {
  return { ...provider, models: routableModelsForProvider(provider, "codex-app") };
}
function vertexEntryToLocalModel2(entry) {
  return {
    id: entry.id,
    name: entry.display_name,
    family: "claude",
    brand: "Anthropic",
    modelFormat: "openai",
    upstreamModelId: entry.upstream_id ?? entry.id,
    baseUrl: "",
    npm: VERTEX_ANTHROPIC_NPM,
    contextWindow: resolveContextWindow(entry.id)
  };
}
async function runCodexAppVertexLaunch(configOnly, trace = false) {
  if (!hasApplicationDefaultCredentials()) {
    p14.log.error("Google Application Default Credentials not found.");
    p14.log.info("Run: gcloud auth application-default login");
    return 1;
  }
  const config = buildVertexRuntimeConfig();
  if (!config) {
    p14.log.error("ANTHROPIC_VERTEX_PROJECT_ID (or GOOGLE_CLOUD_PROJECT) is not set.");
    p14.log.info("Set your project: export ANTHROPIC_VERTEX_PROJECT_ID=your-project-id");
    return 1;
  }
  let selectedEntry;
  if (config.models.length === 1) {
    selectedEntry = config.models[0];
  } else {
    const choice = await p14.select({
      message: "Select a starting Vertex AI model:",
      options: config.models.map((m) => ({ value: m, label: m.display_name, hint: m.id }))
    });
    if (p14.isCancel(choice)) {
      p14.cancel("Cancelled.");
      return 0;
    }
    selectedEntry = choice;
  }
  process.env["ANTHROPIC_VERTEX_PROJECT_ID"] = config.project;
  process.env["GOOGLE_CLOUD_LOCATION"] = config.location;
  const vertexConfig = { project: config.project, location: config.location };
  const vertexModels = config.models.map(vertexEntryToLocalModel2);
  const catalogPath = getAppCatalogPath("vertex");
  const route = {
    tier: "proxy",
    modelId: selectedEntry.id,
    upstreamModelId: selectedEntry.upstream_id ?? selectedEntry.id,
    npm: VERTEX_ANTHROPIC_NPM,
    apiKey: "",
    providerId: "vertex",
    contextWindow: resolveContextWindow(selectedEntry.id)
  };
  if (configOnly) {
    const home = process.env["HOME"] ?? "";
    const shortenPath = (fp) => home ? fp.replace(home, "~") : fp;
    console.log("");
    console.log(pc9.bold(pc9.cyan("  CONFIG PREVIEW \u2014 relay-ai codex-app --vertex")));
    console.log("");
    console.log(`  ${pc9.bold("Mode:")}     Vertex AI`);
    console.log(`  ${pc9.bold("Project:")} ${config.project}`);
    console.log(`  ${pc9.bold("Location:")} ${config.location}`);
    console.log(`  ${pc9.bold("Model:")}    ${selectedEntry.display_name}`);
    console.log(`  ${pc9.bold("Catalog:")} ${vertexModels.length} model${vertexModels.length !== 1 ? "s" : ""} available`);
    console.log("");
    console.log(`  ${pc9.bold("Catalog file:")}`);
    console.log(`    ${pc9.dim(shortenPath(catalogPath))}`);
    console.log("");
    console.log(pc9.dim("  No app was launched."));
    console.log(pc9.dim("  Run ") + pc9.cyan("relay-ai codex-app --vertex") + pc9.dim(" to launch."));
    console.log("");
    return 0;
  }
  let proxyHandle = null;
  let sessionActive = false;
  let shutdownFailed = false;
  let resourcesClosed = false;
  const closeResources = () => {
    if (resourcesClosed) return;
    resourcesClosed = true;
    proxyHandle?.close();
  };
  const restoreOverlay = () => {
    const result = restoreCodexAppOverlay();
    if (!result.liveSession) sessionActive = false;
    return result;
  };
  const restoreOverlaySafely = () => {
    try {
      restoreOverlay();
    } catch (err) {
      p14.log.error(String(err instanceof Error ? err.message : err));
    }
  };
  try {
    proxyHandle = await startCodexProxy(
      vertexModels.map((m) => ({
        modelId: m.id,
        upstreamModelId: m.upstreamModelId,
        npm: VERTEX_ANTHROPIC_NPM,
        apiKey: "",
        providerId: "vertex",
        vertex: vertexConfig,
        contextWindow: m.contextWindow
      })),
      { requireAuth: false, debug: trace }
    );
    const proxyPort = proxyHandle.port;
    const catalogFile = buildAppCatalogFile(vertexModels, "Vertex AI", selectedEntry.id);
    writeOverlayFile(catalogPath, serializeCatalog(catalogFile));
    const spec = {
      route,
      proxyPort,
      catalogPath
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
      patchedConfigSha256: fileSha2562(getCodexConfigPath()),
      ...backupPath ? { originalConfigSha256: fileSha2562(backupPath) } : {}
    });
    p14.log.info(`Vertex AI \xB7 ${selectedEntry.display_name} \u2014 project: ${config.project} / location: ${config.location}`);
    logProxy(proxyPort);
    logActiveModel(selectedEntry.display_name, selectedEntry.id);
    try {
      await launchOrRestartCodexApp();
    } catch (err) {
      p14.log.warn(String(err instanceof Error ? err.message : err));
      p14.log.info(codexAppInstallHint());
      throw err;
    }
    printCodexAppSessionPanel({
      modelLabel: selectedEntry.display_name,
      modelId: selectedEntry.id,
      providerName: "Vertex AI",
      restoreCommand: "relay-ai codex-app --restore"
    });
    codexAppOutro(selectedEntry.display_name);
    printUiUrlLast();
    await waitForShutdownWithConfirm();
    console.log("");
    try {
      const result = await shutdownCodexAppSession({
        isAppRunning: isCodexAppRunning,
        quitApp: quitCodexAppGracefully,
        waitForAppExit: () => waitForCodexAppQuit(),
        ...process.platform === "win32" ? { forceQuitApp: forceQuitCodexApp } : {},
        restoreOverlay,
        closeResources
      });
      p14.log.success(result.message);
      return 0;
    } catch (err) {
      shutdownFailed = true;
      p14.log.error(String(err instanceof Error ? err.message : err));
      return 1;
    }
  } finally {
    if (sessionActive && !isCodexAppRunning()) restoreOverlaySafely();
    closeResources();
    if (sessionActive && !shutdownFailed) {
      p14.log.error("ChatGPT Desktop is still running; config restoration was skipped. Close Desktop, then run relay-ai codex-app --restore.");
    }
  }
}
async function runCodexAppCommand(args, opts = {}) {
  if (args.includes("--help") || args.includes("-h")) {
    console.log(codexAppHelpText());
    return 0;
  }
  if (args.includes("--restore")) {
    const result = restoreCodexAppOverlay();
    console.log(result.message);
    return result.liveSession ? 1 : 0;
  }
  const configOnly = args.includes("--config");
  const vertexProviderAdded = Boolean(opts.vertex) && isVertexAnthropicRegistered();
  const legacyVertex = Boolean(opts.vertex) && !vertexProviderAdded;
  const launchProvider = vertexProviderAdded ? opts.launchProvider ?? VERTEX_ANTHROPIC_PROVIDER_ID : opts.launchProvider;
  if (legacyVertex && opts.codexLaunchMode === "mixed") {
    console.error(pc9.red("--vertex --with-native needs the Vertex provider. Add it once with: relay-ai providers add vertex-anthropic"));
    return 1;
  }
  if (opts.assumeYes && !configOnly) {
    if (legacyVertex || !launchProvider || !opts.launchModel || !opts.codexLaunchMode) {
      console.error(pc9.red("--yes requires --provider, --model, and either --with-native or --relay-only."));
      return 1;
    }
  }
  try {
    codexAppSupported();
  } catch (err) {
    console.error(pc9.red(String(err instanceof Error ? err.message : err)));
    return 1;
  }
  const interrupted = recoverInterruptedCodexAppSession();
  const trace = args.includes("--trace");
  const debugLogPath = getCodexProxyDebugLogPath();
  if (trace && !configOnly) {
    p14.log.info(`Debug log: ${debugLogPath}`);
  }
  const isTty = Boolean(process.stdin.isTTY);
  if (!configOnly) {
    const sessionCheck = checkAppSessionLock(isTty || Boolean(opts.assumeYes));
    if (!sessionCheck.ok) {
      if (sessionCheck.reason === "non_tty") {
        console.error(pc9.red("relay-ai codex-app requires an interactive terminal."));
        return 1;
      }
      console.error(pc9.yellow(`Another relay-ai codex-app session may be running (pid ${sessionCheck.lock.pid}).`));
      console.error("Stop it with Ctrl+C in that terminal, or run relay-ai codex-app --restore after it exits.");
      return 1;
    }
  }
  if (!configOnly) {
    codexAppIntro();
    if (interrupted.recovered) {
      p14.log.warn("Recovered from an interrupted codex-app session (restored Codex config).");
    }
  }
  if (legacyVertex) {
    return runCodexAppVertexLaunch(configOnly, trace);
  }
  const catalogSpinner = p14.spinner();
  catalogSpinner.start("Loading your providers...");
  let catalog;
  try {
    catalog = await fetchProviderCatalog({ agent: "codex-app" });
  } catch (err) {
    catalogSpinner.stop("");
    console.error(pc9.red(String(err instanceof Error ? err.message : err)));
    return 1;
  }
  catalogSpinner.stop("");
  const compatible = codexCompatibleProviders(providersForPicker(catalog), "codex-app");
  if (compatible.length === 0) {
    if (!configOnly) {
      p14.log.warn("No Codex-compatible providers in your registry.");
      p14.log.info("Add a provider with relay-ai providers add.");
    }
    return 0;
  }
  const prefs = loadPreferences();
  const explicitPool = opts.pool === true || launchProvider === "relay-free-pool" && opts.launchModel === "relay-free-pool";
  const additivePool = additivePoolPreferences(prefs, { force: explicitPool });
  const appAdditive = additivePool ? createAdditivePoolRuntime(additivePool, providersForPicker(catalog), { appCatalog: true }) : void 0;
  if (appAdditive && additivePool) await warnDisabledPoolMembers(providersForPicker(catalog), additivePool);
  const additivePoolRuntime = appAdditive?.runtime;
  const additivePoolModel = appAdditive?.catalog;
  if (additivePool && !appAdditive && !configOnly) {
    p14.log.warn("Relay Free Pool is enabled but has no verified member. Run: relay-ai pool verify");
  }
  let favorites = prefs.favoriteModels ?? [];
  let mixedMode = opts.codexLaunchMode === "mixed";
  if (!configOnly && isTty && !explicitPool && !(launchProvider && opts.launchModel) && opts.codexLaunchMode === void 0) {
    const selectedLaunchMode = await pickCodexLaunchMode("ChatGPT");
    if (!selectedLaunchMode) return 0;
    mixedMode = selectedLaunchMode === "mixed";
  }
  let favoritesActive = favorites.length > 0 && !mixedMode;
  const favoritesPickable = favorites.length > 0;
  let startOnPool = false;
  let activeProvider = providerForCodexPicker(
    compatible.find((lp) => lp.id === prefs.lastCodexProvider) ?? compatible[0]
  );
  let selectedModel = activeProvider.models.find((m) => m.id === prefs.lastCodexModel) ?? activeProvider.models[0];
  if (explicitPool) {
    startOnPool = true;
  } else if (codexAppUsesExplicitSelection(configOnly, launchProvider, opts.launchModel)) {
    const bootSelection = resolveBootSelection(
      compatible,
      launchProvider,
      opts.launchModel,
      providerForCodexPicker
    );
    if ("error" in bootSelection) {
      p14.log.error(bootSelection.error);
      return 1;
    }
    activeProvider = bootSelection.provider;
    selectedModel = bootSelection.model;
  } else if (vertexProviderAdded) {
    const vertexProvider = compatible.find((lp) => lp.id === launchProvider);
    if (!vertexProvider) {
      p14.log.error(`Provider '${launchProvider}' has no models available for the ChatGPT app.`);
      return 1;
    }
    activeProvider = providerForCodexPicker(vertexProvider);
    selectedModel = activeProvider.models[0];
    if (!configOnly) {
      const picked = await pickCodexModel(activeProvider, prefs);
      if (!picked || picked === "back") return 0;
      selectedModel = picked;
    }
  } else if (!configOnly) {
    let currentInitialProvider = prefs.lastCodexProvider && compatible.some((o) => o.id === prefs.lastCodexProvider) ? prefs.lastCodexProvider : compatible[0].id;
    while (true) {
      const pickedProvider = await pickCodexProvider(compatible, prefs, favoritesPickable, currentInitialProvider, Boolean(appAdditive));
      if (!pickedProvider) return 0;
      if (pickedProvider === "__pool__") {
        startOnPool = true;
        break;
      }
      if (pickedProvider === "__favorites__") {
        const favoriteStart = await pickFavoriteStartModel(
          compatible,
          favorites,
          "codex-app",
          prefs,
          async () => {
            const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: "codex-app" })), "codex-app");
            for (const lp of compatible) {
              const loaded = fresh.find((f) => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          },
          providerForCodexPicker
        );
        if (favoriteStart === "back") {
          currentInitialProvider = "__favorites__";
          continue;
        }
        if (!favoriteStart) {
          p14.log.warn("No saved Codex App favorites are currently available.");
          return 0;
        }
        activeProvider = favoriteStart.provider;
        selectedModel = favoriteStart.model;
        break;
      } else {
        activeProvider = providerForCodexPicker(pickedProvider);
        const pickerProvider = activeProvider;
        const pickedModelResult = await pickCodexModel(activeProvider, prefs, pickerRefresh(pickerProvider, async () => {
          const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: "codex-app" })), "codex-app").find((lp) => lp.id === pickerProvider.id);
          return fresh && providerForCodexPicker(fresh);
        }));
        if (pickedModelResult === "back") {
          currentInitialProvider = activeProvider.id;
          continue;
        }
        if (!pickedModelResult) return 0;
        selectedModel = pickedModelResult;
        break;
      }
    }
  }
  const poolStart = startOnPool ? additivePoolModel : void 0;
  if (startOnPool && !poolStart) {
    console.error(pc9.red("No verified free pool member can be advertised yet. Run: relay-ai pool verify"));
    return 1;
  }
  const poolRoute = {
    tier: "proxy",
    modelId: FREE_POOL_MODEL_ID,
    providerId: FREE_POOL_PROVIDER_ID,
    npm: "@ai-sdk/openai-compatible",
    upstreamModelId: FREE_POOL_MODEL_ID,
    apiKey: ""
  };
  if (!startOnPool && activeProvider.launchAllModels) {
    favorites = activeProvider.models.map((model) => ({ providerId: activeProvider.id, modelId: model.id }));
    favoritesActive = !mixedMode;
  }
  if (favoritesActive && !configOnly) {
    if (activeProvider.launchAllModels) {
      p14.log.info(
        `All provider models mode active \u2014 Codex App picker will show up to ${Math.min(favorites.length, MAX_MODEL_CATALOG)} models; saved favorites are not used.`
      );
    } else {
      p14.log.info(
        `Favorites mode active \u2014 Codex App picker will show ${favorites.length + 1} models (1 starting + ${favorites.length} favorites).`
      );
      p14.log.info("Edit with `relay-ai models`.");
    }
  }
  const apiKey = startOnPool ? "" : await resolveLocalProviderApiKey(activeProvider) ?? "";
  if (!apiKey && !startOnPool) {
    if (!configOnly) {
      p14.log.error(`No credential for ${activeProvider.name}. Run relay-ai providers auth ${activeProvider.id}.`);
    }
    return 1;
  }
  if (!startOnPool) activeProvider.apiKey = apiKey;
  let cloudCodeBackend = null;
  let cloudCodeBackendFav = null;
  const appProviderRoutes = mixedMode || favoritesActive || startOnPool ? null : await buildCodexAppProviderCatalogRoutes({ ...activeProvider, models: launchModelsForProvider(activeProvider, selectedModel) }, apiKey, selectedModel.id, trace);
  cloudCodeBackend = appProviderRoutes?.backend ?? null;
  const route = startOnPool ? poolRoute : appProviderRoutes ? codexProxyRouteToCodexRoute(appProviderRoutes.selectedRoute, activeProvider.id) : resolveCodexRoute(activeProvider, selectedModel, apiKey);
  const appRoute = { ...route, tier: "proxy" };
  const routable = startOnPool ? [] : appProviderRoutes?.routable ?? routableModelsForProvider(activeProvider, "codex-app");
  const catalogModels = appProviderRoutes?.catalogModels ?? routable;
  let resolvedFavorites = [];
  let providersById = /* @__PURE__ */ new Map();
  if (favoritesActive) {
    const res = await resolveCodexFavorites(
      startOnPool ? void 0 : activeProvider,
      startOnPool ? void 0 : selectedModel,
      compatible,
      favorites,
      "codex-app",
      !startOnPool && activeProvider.launchAllModels ? MAX_MODEL_CATALOG : void 0
    );
    resolvedFavorites = res.resolvedFavorites;
    providersById = res.providersById;
  }
  let mixedPlan = null;
  if (mixedMode) {
    try {
      const embeddedBinary = findEmbeddedCodexBinary();
      if (!embeddedBinary) throw new Error("Embedded ChatGPT/Codex runtime was not found; mixed Desktop mode is unavailable on this installation");
      const version = runCodexCommandSync(embeddedBinary, ["--version"]).stdout.trim();
      const mixedModels = await resolveCodexMixedModels({
        activeProvider,
        selectedModel: startOnPool ? void 0 : selectedModel,
        compatible,
        generalFavorites: favorites,
        allProviderModels: !startOnPool && activeProvider.launchAllModels,
        subagentFavorites: prefs.codexSubagentModels ?? []
      });
      if (mixedModels.capacitySkipped.length > 0) {
        p14.log.warn(
          `Skipped ${mixedModels.capacitySkipped.length} favorite(s) because the mixed catalog is full: ` + mixedModels.capacitySkipped.map((f) => `${f.providerId}:${f.modelId}`).join(", ")
        );
      }
      assertConfiguredCodexSubagentsResolved(prefs.codexSubagentModels ?? [], mixedModels);
      const multiAgentV2Supported = mixedModels.subagents.length === 0 || supportsMultiAgentV2(embeddedBinary);
      if (!multiAgentV2Supported) {
        throw new Error("This ChatGPT/Codex runtime does not support multi_agent_v2, which is required for the configured Codex SubAgent");
      }
      const nativeCatalog = await captureNativeCodexCatalog({ target: "app", binaryPath: embeddedBinary, codexVersion: version });
      const preparedRoutes = await prepareCodexMixedRelayRoutes(mixedModels, trace);
      cloudCodeBackendFav = preparedRoutes.cloudCodeBackend;
      mixedPlan = buildCodexMixedLaunchPlan({
        nativeCatalog,
        models: mixedModels,
        relayRoutes: preparedRoutes.routes,
        multiAgentV2Supported,
        startSlug: startOnPool ? FREE_POOL_MODEL_ID : void 0
      });
    } catch (err) {
      cloudCodeBackendFav?.handle.close();
      cloudCodeBackendFav = null;
      console.error(pc9.red(`
Mixed Codex App mode is unavailable: ${err instanceof Error ? err.message : err}`));
      console.error("Use relay-ai codex-app --relay-only to continue with Relay models.");
      return 1;
    }
  }
  let proxyHandle = null;
  let sessionActive = false;
  let shutdownFailed = false;
  let resourcesClosed = false;
  const closeResources = () => {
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
  const restoreOverlaySafely = () => {
    try {
      restoreOverlay();
    } catch (err) {
      p14.log.error(String(err instanceof Error ? err.message : err));
    }
  };
  try {
    const catalogPath = mixedPlan ? join18(getRelayAiCodexDir(), "app-models-mixed.json") : favoritesActive && resolvedFavorites.length > 0 ? getFavoritesAppCatalogPath() : getAppCatalogPath(route.providerId);
    const activeRoute = mixedPlan ? {
      tier: "proxy",
      modelId: mixedPlan.selectedSlug,
      providerId: poolStart ? FREE_POOL_PROVIDER_ID : activeProvider.id,
      npm: "",
      upstreamModelId: "",
      apiKey: "",
      contextWindow: poolStart ? poolStart.context_window : selectedModel.contextWindow
    } : favoritesActive && resolvedFavorites.length > 0 ? {
      tier: "proxy",
      modelId: poolStart ? FREE_POOL_MODEL_ID : codexCliFavoritesSlug(activeProvider.id, selectedModel.id),
      providerId: poolStart ? FREE_POOL_PROVIDER_ID : activeProvider.id,
      npm: "",
      upstreamModelId: "",
      apiKey: "",
      contextWindow: poolStart ? poolStart.context_window : selectedModel.contextWindow
    } : appRoute;
    const specBase = { route: activeRoute, catalogPath };
    if (configOnly) {
      const home = process.env["HOME"] ?? "";
      const shortenPath = (fp) => home ? fp.replace(home, "~") : fp;
      console.log("");
      console.log(pc9.bold(pc9.cyan("  CONFIG PREVIEW \u2014 relay-ai codex-app")));
      console.log("");
      if (mixedPlan) {
        console.log(`  ${pc9.bold("Mode:")}     Native + Relay mixed catalog`);
        console.log(`  ${pc9.bold("Native:")}   ${mixedPlan.nativeModelIds.size} native Codex models`);
        console.log(`  ${pc9.bold("Relay:")}    ${mixedPlan.relayRoutes.length} Relay routes (${mixedPlan.subagentModelCount} Codex SubAgent model)`);
      } else if (favoritesActive) {
        console.log(`  ${pc9.bold("Mode:")}     Favorites Catalog (${resolvedFavorites.length} model${resolvedFavorites.length !== 1 ? "s" : ""})`);
        console.log("");
        console.log(`  ${pc9.bold("Models:")}`);
        for (const r of resolvedFavorites) {
          console.log(`    ${pc9.cyan(r.model.id)}  ${pc9.dim(`(${r.providerName})`)}`);
        }
      } else if (poolStart) {
        console.log(`  ${pc9.bold("Mode:")}     Relay Free Pool`);
        console.log(`  ${pc9.bold("Model:")}    ${poolStart.display_name} (${FREE_POOL_MODEL_ID})`);
      } else {
        console.log(`  ${pc9.bold("Mode:")}     Single model`);
        console.log(`  ${pc9.bold("Provider:")} ${activeProvider.name}`);
        console.log(`  ${pc9.bold("Model:")}    ${formatCodexModelLabel(selectedModel)}`);
        console.log(`  ${pc9.bold("Catalog:")}  ${routable.length} model${routable.length !== 1 ? "s" : ""} available`);
      }
      console.log("");
      console.log(`  ${pc9.bold("config.toml patch preview:")}`);
      const tomlPreview = previewAppConfigToml({
        ...specBase,
        proxyPort: PREVIEW_PROXY_PORT,
        ...mixedPlan?.multiAgentV2Enabled ? { multiAgentV2Enabled: true } : {},
        ...mixedPlan ? { proxyBaseUrl: `${mixedProxyBaseUrl(PREVIEW_PROXY_PORT, mixedPlan.capability)}/v1` } : {}
      });
      for (const line of tomlPreview.split("\n")) {
        console.log(`    ${pc9.dim(line)}`);
      }
      console.log("");
      console.log(`  ${pc9.bold("Catalog file:")}`);
      console.log(`    ${pc9.dim(shortenPath(catalogPath))}`);
      console.log("");
      console.log(pc9.dim("  No app was launched."));
      console.log(pc9.dim("  Run ") + pc9.cyan("relay-ai codex-app") + pc9.dim(" to launch."));
      console.log("");
      return 0;
    }
    let proxyPort;
    const routeAuditPath = mixedPlan ? prepareCodexRouteAuditLog() : void 0;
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
          nativePayloadRelayModel: mixedPlan.nativePayloadRelayModel
        }
      });
      proxyPort = proxyHandle.port;
      p14.log.info(`Route audit (metadata only): ${routeAuditPath}`);
    } else if (favoritesActive && resolvedFavorites.length > 0) {
      const needsBackend = (r) => {
        const m = r.model;
        const prov = providersById.get(r.providerId);
        return m.modelFormat === "cloud-code" || m.modelFormat === "anthropic" && prov?.authType === "oauth";
      };
      const backendResolved = resolvedFavorites.filter(needsBackend);
      const regularResolved = resolvedFavorites.filter((r) => !needsBackend(r));
      let backendCodexRoutes = [];
      if (backendResolved.length > 0) {
        const backendRoutes = backendResolved.map((r) => {
          const provider = providersById.get(r.providerId);
          const providerData = provider?.providerData ?? {};
          const m = r.model;
          const route2 = m.modelFormat === "cloud-code" ? buildCloudCodeProxyRoute(m, r.apiKey, providerData, r.providerId) : buildOAuthAnthropicProxyRoute(m, r.apiKey, r.providerId, providerData);
          return { ...route2, oauthAccountId: provider?.oauthAccountId, providerData };
        });
        const startingAlias = backendRoutes[0].aliasId;
        cloudCodeBackendFav = await startCloudCodeCatalogBackend(backendRoutes, startingAlias, trace);
        backendCodexRoutes = backendRoutes.map((cr, i) => ({
          // Same slug buildFavoritesAppCatalog lists; cr.aliasId is only the backend's name for it.
          modelId: codexCliFavoritesSlug(backendResolved[i].providerId, backendResolved[i].model.id),
          npm: "@ai-sdk/anthropic",
          apiKey: cloudCodeBackendFav.token,
          baseURL: `http://127.0.0.1:${cloudCodeBackendFav.port}`,
          upstreamModelId: cr.aliasId,
          providerId: cr.providerId ?? backendResolved[i].providerId,
          authType: "oauth",
          oauthAccountId: cr.oauthAccountId,
          providerData: cr.providerData,
          contextWindow: cr.contextWindow
        }));
      }
      const regularRoutes = buildCodexProxyRoutesFromResolved(regularResolved, providersById);
      proxyHandle = await startCodexProxy(
        [...backendCodexRoutes, ...regularRoutes],
        { requireAuth: false, debug: trace, pool: additivePoolRuntime }
      );
      proxyPort = proxyHandle.port;
    } else if (startOnPool) {
      proxyHandle = await startCodexProxy([], { requireAuth: false, debug: trace, pool: additivePoolRuntime });
      proxyPort = proxyHandle.port;
    } else {
      if (!appProviderRoutes) {
        throw new Error("Codex App provider routes were not initialized");
      }
      proxyHandle = await startCodexProxy(
        appProviderRoutes.routes,
        { requireAuth: false, debug: trace, pool: additivePoolRuntime }
      );
      proxyPort = proxyHandle.port;
    }
    const modelLabel = poolStart ? poolStart.display_name : formatCodexModelLabel(selectedModel);
    const launchModelId = poolStart ? FREE_POOL_MODEL_ID : selectedModel.id;
    const launchProviderName = poolStart ? "Relay Free Pool" : activeProvider.name;
    const catalogFile = mixedPlan ? mixedPlan.catalog : favoritesActive && resolvedFavorites.length > 0 ? buildFavoritesAppCatalog(resolvedFavorites) : startOnPool ? { models: [] } : buildAppCatalogFile(catalogModels, activeProvider.name, appRoute.modelId);
    if (additivePoolModel) catalogFile.models.push(additivePoolModel);
    writeOverlayFile(catalogPath, serializeCatalog(catalogFile));
    const spec = {
      route: activeRoute,
      proxyPort,
      catalogPath,
      ...mixedPlan?.multiAgentV2Enabled ? { multiAgentV2Enabled: true } : {},
      ...mixedPlan ? { proxyBaseUrl: `${mixedProxyBaseUrl(proxyPort, mixedPlan.capability)}/v1` } : {}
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
      patchedConfigSha256: fileSha2562(getCodexConfigPath()),
      ...backupPath ? { originalConfigSha256: fileSha2562(backupPath) } : {}
    });
    if (!startOnPool) {
      const prevRecent = prefs.recentModelsByProvider?.[activeProvider.id] ?? [];
      const updatedRecent = [selectedModel.id, ...prevRecent.filter((id) => id !== selectedModel.id)].slice(0, 3);
      savePreferences({
        lastCodexProvider: activeProvider.id,
        lastCodexModel: selectedModel.id,
        recentModelsByProvider: { ...prefs.recentModelsByProvider, [activeProvider.id]: updatedRecent }
      });
    }
    logProxy(proxyPort);
    logActiveModel(modelLabel, launchModelId);
    try {
      if (mixedPlan && usageUnlockSupported()) await launchCodexAppKeepingSend(opts.assumeYes);
      else await launchOrRestartCodexApp(void 0, opts.assumeYes);
    } catch (err) {
      p14.log.warn(String(err instanceof Error ? err.message : err));
      p14.log.info(codexAppInstallHint());
      throw err;
    }
    printCodexAppSessionPanel({
      modelLabel,
      modelId: launchModelId,
      providerName: launchProviderName,
      restoreCommand: "relay-ai codex-app --restore"
    });
    codexAppOutro(modelLabel);
    printUiUrlLast();
    await waitForShutdownWithConfirm(opts.assumeYes);
    if (trace) printTraceLog(debugLogPath);
    console.log("");
    try {
      const result = await shutdownCodexAppSession({
        isAppRunning: isCodexAppRunning,
        quitApp: quitCodexAppGracefully,
        waitForAppExit: () => waitForCodexAppQuit(),
        ...process.platform === "win32" ? { forceQuitApp: forceQuitCodexApp } : {},
        restoreOverlay,
        closeResources
      });
      p14.log.success(result.message);
      return 0;
    } catch (err) {
      shutdownFailed = true;
      p14.log.error(String(err instanceof Error ? err.message : err));
      return 1;
    }
  } finally {
    if (sessionActive && !isCodexAppRunning()) restoreOverlaySafely();
    closeResources();
    if (sessionActive && !shutdownFailed) {
      p14.log.error("ChatGPT Desktop is still running; config restoration was skipped. Close Desktop, then run relay-ai codex-app --restore.");
    }
  }
}

// src/claude-app.ts
import pc10 from "picocolors";
import * as p15 from "@clack/prompts";

// src/claude-desktop/app-config.ts
import { existsSync as existsSync14, readFileSync as readFileSync12, writeFileSync as writeFileSync8, mkdirSync as mkdirSync8 } from "fs";
import { homedir as homedir12 } from "os";
import { join as join19, dirname as dirname7 } from "path";
import { randomUUID as randomUUID6 } from "crypto";
function getClaudeDesktopHome() {
  if (process.platform === "win32") {
    return join19(process.env.LOCALAPPDATA || join19(homedir12(), "AppData", "Local"), "Claude-3p");
  }
  if (process.platform === "linux") {
    return join19(process.env.XDG_CONFIG_HOME || join19(homedir12(), ".config"), "Claude-3p");
  }
  return join19(homedir12(), "Library", "Application Support", "Claude-3p");
}
function getConfigLibraryPath() {
  return join19(getClaudeDesktopHome(), "configLibrary");
}
function getMetaJsonPath() {
  return join19(getConfigLibraryPath(), "_meta.json");
}
function getClaudeDesktopConfigJsonPath() {
  return join19(getClaudeDesktopHome(), "claude_desktop_config.json");
}
function readDesktopConfigJson() {
  const path3 = getClaudeDesktopConfigJsonPath();
  if (!existsSync14(path3)) return {};
  try {
    const parsed = JSON.parse(readFileSync12(path3, "utf8"));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}
function writeDesktopConfigJson(config) {
  const path3 = getClaudeDesktopConfigJsonPath();
  mkdirSync8(dirname7(path3), { recursive: true });
  writeFileSync8(path3, `${JSON.stringify(config, null, 2)}
`, "utf8");
}
function readDeploymentMode() {
  const mode = readDesktopConfigJson()["deploymentMode"];
  return mode === "3p" || mode === "1p" ? mode : null;
}
function applyDeploymentMode3p() {
  const config = readDesktopConfigJson();
  const previous = readDeploymentMode();
  if (previous === "3p") return void 0;
  config["deploymentMode"] = "3p";
  writeDesktopConfigJson(config);
  return { previous };
}
function restoreDeploymentMode(previous) {
  const config = readDesktopConfigJson();
  if (previous === null) delete config["deploymentMode"];
  else config["deploymentMode"] = previous;
  writeDesktopConfigJson(config);
}
function readMetaJson() {
  const metaPath = getMetaJsonPath();
  if (!existsSync14(metaPath)) return null;
  try {
    return JSON.parse(readFileSync12(metaPath, "utf8"));
  } catch {
    return null;
  }
}
function writeMetaJson(meta) {
  const metaPath = getMetaJsonPath();
  mkdirSync8(dirname7(metaPath), { recursive: true });
  writeFileSync8(metaPath, `${JSON.stringify(meta, null, 2)}
`, "utf8");
}
function buildRelayAiConfig(proxyPort) {
  return {
    inferenceProvider: "gateway",
    inferenceGatewayBaseUrl: `http://127.0.0.1:${proxyPort}/anthropic`,
    inferenceGatewayApiKey: "dummy",
    inferenceGatewayAuthScheme: "bearer",
    coworkEgressAllowedHosts: ["*"]
  };
}
function writeRelayAiConfig(proxyPort) {
  const uuid = randomUUID6();
  const configPath = join19(getConfigLibraryPath(), `${uuid}.json`);
  const config = buildRelayAiConfig(proxyPort);
  mkdirSync8(dirname7(configPath), { recursive: true });
  writeFileSync8(configPath, `${JSON.stringify(config, null, 2)}
`, "utf8");
  const meta = readMetaJson() || { appliedId: "", entries: [] };
  meta.appliedId = uuid;
  if (!meta.entries.some((e) => e.id === uuid)) {
    meta.entries.push({ id: uuid, name: "Relay AI Gateway" });
  }
  writeMetaJson(meta);
  return uuid;
}

// src/claude-desktop/model-catalog.ts
async function resolveClaudeAppCatalog(selectedProvider, selectedModel, compatibleProviders, favorites, max = MAX_MODEL_CATALOG) {
  const providersById = new Map(
    compatibleProviders.map((provider) => [provider.id, provider])
  );
  const context = {
    agent: "codex-app",
    localProviders: compatibleProviders,
    findLocalModel: (providerId, modelId) => {
      const provider = providersById.get(providerId);
      const model = provider?.models.find((candidate) => candidate.id === modelId);
      return provider && model ? { provider, model } : void 0;
    }
  };
  const starting = selectedProvider && selectedModel ? await resolveFavorite({ providerId: selectedProvider.id, modelId: selectedModel.id }, context) : void 0;
  if (selectedProvider && selectedModel && !starting) {
    return {
      ok: false,
      error: `Model ${selectedModel.id} is no longer available on ${selectedProvider.name}.`
    };
  }
  if (selectedProvider && starting && !starting.apiKey.trim()) {
    return {
      ok: false,
      error: `No credential for ${selectedProvider.name}. Run relay-ai providers auth ${selectedProvider.id}.`
    };
  }
  const {
    resolved,
    droppedFavorites,
    capacitySkippedFavorites
  } = await buildFavoritesList(starting, favorites, context, max, {
    dropEmptyApiKey: true,
    trackCapacitySkipped: true
  });
  return {
    ok: true,
    entries: resolved,
    providersById,
    droppedFavorites,
    capacitySkippedFavorites
  };
}
function modelToServerModelInfo(model, provider, overrides = {}) {
  return {
    id: model.id,
    name: model.customDisplayName ?? model.name,
    isFree: model.isFree ?? false,
    freeStatus: model.freeStatus,
    brand: model.brand ?? "",
    providerLabel: provider.name,
    providerId: provider.id,
    sourceBackend: provider.id,
    modelFormat: model.modelFormat,
    upstreamModelId: model.upstreamModelId,
    cost: model.cost,
    baseUrl: model.baseUrl,
    completionsUrl: model.completionsUrl,
    npm: model.npm,
    apiBaseUrl: model.apiBaseUrl,
    apiKey: provider.apiKey,
    authType: provider.authType,
    oauthAccountId: provider.oauthAccountId,
    contextWindow: model.contextWindow,
    supportedParameters: model.supportedParameters,
    reasoning: model.reasoning,
    interleavedReasoningField: model.interleavedReasoningField,
    reasoningEffortLevels: model.reasoningEffortLevels,
    reasoningEffortConflict: model.reasoningEffortConflict,
    useResponsesLite: model.useResponsesLite,
    preferWebSockets: model.preferWebSockets,
    headers: provider.headers,
    providerData: provider.providerData,
    ...overrides
  };
}
function entryKey(entry) {
  return `${entry.providerId}::${entry.model.id}`;
}
async function buildClaudeAppServerCatalog(entries, providersById, trace) {
  const convertedByKey = /* @__PURE__ */ new Map();
  const cloudCodeEntries = entries.filter((entry) => entry.model.modelFormat === "cloud-code");
  const regularEntries = entries.filter((entry) => entry.model.modelFormat !== "cloud-code");
  for (const entry of regularEntries) {
    const provider = providersById.get(entry.providerId);
    if (!provider) {
      throw new Error(`Internal error: provider ${entry.providerId} is missing from the Claude App catalog.`);
    }
    const resolvedProvider = { ...provider, apiKey: entry.apiKey };
    convertedByKey.set(
      entryKey(entry),
      modelToServerModelInfo(entry.model, resolvedProvider)
    );
  }
  const { backendItems, backend } = await partitionAndStartCloudCodeBackend(
    cloudCodeEntries.map((entry) => ({
      providerId: entry.providerId,
      model: entry.model,
      apiKey: entry.apiKey,
      providerData: entry.providerData,
      entry
    })),
    (proxyRoute, cloudCodeBackend, original) => {
      const provider = providersById.get(original.providerId);
      if (!provider) {
        throw new Error(`Internal error: provider ${original.providerId} is missing from the Claude App catalog.`);
      }
      const converted = modelToServerModelInfo(original.model, {
        ...provider,
        apiKey: original.apiKey
      }, {
        modelFormat: "anthropic",
        upstreamModelId: proxyRoute.aliasId,
        baseUrl: `http://127.0.0.1:${cloudCodeBackend.port}`,
        completionsUrl: void 0,
        npm: void 0,
        apiBaseUrl: void 0,
        apiKey: cloudCodeBackend.token,
        authType: void 0,
        oauthAccountId: void 0,
        headers: void 0
      });
      return { key: entryKey(original.entry), converted };
    },
    trace
  );
  for (const item of backendItems) {
    convertedByKey.set(item.key, item.converted);
  }
  const serverModels = entries.map((entry) => {
    const converted = convertedByKey.get(entryKey(entry));
    if (!converted) {
      throw new Error(`Internal error: model ${entry.providerId}/${entry.model.id} was not converted for Claude App.`);
    }
    return converted;
  });
  return { serverModels, backend };
}
function expandClaudeAppEffortVariants(models, max = MAX_MODEL_CATALOG) {
  const out = models.flatMap((model, index) => {
    if (model.modelFormat !== "openai" || !model.npm) return [model];
    const caps = getReasoningCapabilities(model.npm, upstreamModelId(model), {
      providerId: model.providerId,
      apiBaseUrl: model.apiBaseUrl,
      supportedParameters: model.supportedParameters,
      reasoning: model.reasoning,
      interleavedReasoningField: model.interleavedReasoningField,
      reasoningEffortLevels: model.reasoningEffortLevels,
      reasoningEffortConflict: model.reasoningEffortConflict
    });
    if (caps.mode !== "controllable" || caps.levels.length < 2) return [model];
    const rank = (level) => {
      const at = EFFORT_RANK.indexOf(level);
      return at < 0 ? EFFORT_RANK.length : at;
    };
    const ordered = [...caps.levels].sort((a, b) => rank(a) - rank(b));
    const levels = index === 0 ? ordered : favoriteEffortLevels(ordered, caps.defaultLevel);
    return levels.map((level) => ({
      ...model,
      id: `${model.id}-effort-${level}`,
      name: `${model.name} ${effortLabel(level)}`,
      upstreamModelId: model.upstreamModelId ?? model.id,
      fixedEffort: level
    }));
  });
  return out.slice(0, max);
}

// src/claude-desktop/app-session.ts
import {
  copyFileSync as copyFileSync4,
  existsSync as existsSync15,
  mkdirSync as mkdirSync9,
  readFileSync as readFileSync13,
  renameSync as renameSync3,
  rmSync as rmSync7,
  unlinkSync as unlinkSync4,
  writeFileSync as writeFileSync9
} from "fs";
import { dirname as dirname8, join as join20 } from "path";
function getSessionLockPath2() {
  return join20(getClaudeDesktopHome(), ".relay-ai.lock");
}
function inspectSessionLock() {
  const path3 = getSessionLockPath2();
  if (!existsSync15(path3)) return { status: "missing" };
  try {
    const parsed = JSON.parse(readFileSync13(path3, "utf8"));
    if (typeof parsed.pid === "number" && typeof parsed.startedAt === "string" && typeof parsed.uuid === "string" && typeof parsed.proxyPort === "number") {
      return { status: "valid", lock: parsed };
    }
  } catch {
  }
  return { status: "unreadable" };
}
function writeSessionLock2(lock) {
  const path3 = getSessionLockPath2();
  const tempPath = `${path3}.tmp.${process.pid}`;
  mkdirSync9(dirname8(path3), { recursive: true });
  try {
    writeFileSync9(tempPath, `${JSON.stringify(lock, null, 2)}
`, "utf8");
    renameSync3(tempPath, path3);
  } finally {
    try {
      rmSync7(tempPath, { force: true });
    } catch {
    }
  }
}
function isProcessAlive3(pid) {
  if (pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}
function backupMetaJson() {
  const metaPath = getMetaJsonPath();
  const backupPath = `${metaPath}.bak`;
  if (existsSync15(metaPath) && !existsSync15(backupPath)) {
    copyFileSync4(metaPath, backupPath);
  }
}
function restoreMetaJson() {
  const metaPath = getMetaJsonPath();
  const backupPath = `${metaPath}.bak`;
  if (existsSync15(backupPath)) {
    copyFileSync4(backupPath, metaPath);
    unlinkSync4(backupPath);
  }
}
function restoreDeploymentModeFromLock(lock) {
  if (!lock || !("previousDeploymentMode" in lock)) return;
  restoreDeploymentMode(lock.previousDeploymentMode ?? null);
}
function safeCleanupStep(label, fn) {
  try {
    fn();
  } catch (err) {
    console.error(`[claude-app] ${label} failed: ${err instanceof Error ? err.message : String(err)}`);
  }
}
function removeRelayAiConfig(uuid) {
  const configPath = join20(getConfigLibraryPath(), `${uuid}.json`);
  if (existsSync15(configPath)) {
    try {
      rmSync7(configPath, { force: true });
    } catch {
    }
  }
}
function hasStaleSession() {
  const state = inspectSessionLock();
  if (state.status === "unreadable") return true;
  return state.status === "valid" && !isProcessAlive3(state.lock.pid);
}
function isConcurrentLiveSession() {
  const state = inspectSessionLock();
  return state.status === "valid" && isProcessAlive3(state.lock.pid);
}
function lockHeldByAnotherLiveProcess(lock) {
  return lock !== null && lock.pid !== process.pid && isProcessAlive3(lock.pid);
}
function recoverSession() {
  const state = inspectSessionLock();
  if (state.status === "unreadable") {
    safeCleanupStep("restore _meta.json", restoreMetaJson);
    try {
      rmSync7(getSessionLockPath2(), { force: true });
    } catch {
    }
    return { recovered: true, message: "Cleared a corrupt claude-app session lock and restored shared config." };
  }
  const lock = state.status === "valid" ? state.lock : null;
  if (lockHeldByAnotherLiveProcess(lock)) {
    return {
      recovered: false,
      blocked: true,
      liveSession: true,
      message: `Another relay-ai claude-app session is running (pid ${lock.pid}). Ctrl+C it first, then run --restore.`
    };
  }
  if (lock) {
    safeCleanupStep("restore _meta.json", restoreMetaJson);
    safeCleanupStep("restore deploymentMode", () => restoreDeploymentModeFromLock(lock));
    removeRelayAiConfig(lock.uuid);
    try {
      rmSync7(getSessionLockPath2(), { force: true });
    } catch {
    }
  } else {
    safeCleanupStep("restore _meta.json", restoreMetaJson);
  }
  return { recovered: true, message: "Restored Claude Desktop relay-ai config." };
}
function waitForShutdown3() {
  return new Promise((resolve2) => {
    const cleanup = () => {
      process.removeListener("SIGINT", onSigint);
      process.removeListener("SIGTERM", onSigterm);
    };
    const onSigint = () => {
      cleanup();
      resolve2("sigint");
    };
    const onSigterm = () => {
      cleanup();
      resolve2("sigterm");
    };
    process.once("SIGINT", onSigint);
    process.once("SIGTERM", onSigterm);
  });
}
function cleanupSession(uuid) {
  const state = inspectSessionLock();
  const lock = state.status === "valid" ? state.lock : null;
  const sharedStateIsOwnedElsewhere = lockHeldByAnotherLiveProcess(lock);
  if (!sharedStateIsOwnedElsewhere) {
    safeCleanupStep("restore _meta.json", restoreMetaJson);
    safeCleanupStep("restore deploymentMode", () => restoreDeploymentModeFromLock(lock));
    try {
      rmSync7(getSessionLockPath2(), { force: true });
    } catch {
    }
  }
  const meta = readMetaJson();
  const configIsReferenced = meta === null ? existsSync15(getMetaJsonPath()) : meta.appliedId === uuid || meta.entries.some((entry) => entry.id === uuid);
  if (!sharedStateIsOwnedElsewhere || !configIsReferenced) {
    removeRelayAiConfig(uuid);
  }
}
function setupExitCleanup(uuid) {
  process.on("exit", () => {
    try {
      cleanupSession(uuid);
    } catch (err) {
      console.error(`[claude-app] cleanup failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  });
}

// src/claude-app.ts
function claudePoolServerModel(pool) {
  return {
    id: CLAUDE_POOL_MODEL_ID,
    name: pool.displayName,
    isFree: true,
    brand: "Relay",
    providerLabel: "Relay",
    providerId: "relay-pool",
    sourceBackend: "relay-pool",
    modelFormat: "unsupported",
    contextWindow: pool.contextWindow
  };
}
var CLAUDE_APP_GATEWAY_OPTIONS = {
  maskGatewayIds: true,
  longContextDisplay: "single-1m"
};
function claudeAppHelpText() {
  return `${pc10.bold("relay-ai claude-app")} \u2014 launch Claude Desktop app in 3P mode with your registry providers

${pc10.bold("Usage:")}
  relay-ai claude-app [options]
  relay-ai claude-app --trace
  relay-ai claude-app --restore
  relay-ai claude-app --help
  relay-ai claude-app --version

${pc10.bold("Options:")}
  --trace      Write proxy debug logs to ~/.relay-ai/logs/
  --pool       Launch the shared free-model pool (requires relay-ai pool verify)
  --restore    Restore Claude Desktop config after an interrupted app session
  --help       Show this command help
  --version    Show version

${pc10.bold("Description:")}
  Picks a provider and model from ~/.relay-ai/providers.json, combines the selected model
  with your available saved favorites, patches Claude Desktop config (with backup + restore
  on Ctrl+C), starts a local Responses proxy, and opens the Claude Desktop app.
  Keep this terminal open while using Claude.

${pc10.bold("Platforms:")}
  macOS, Windows, and Linux.

${pc10.bold("Cleanup:")}
  Ctrl+C stops the proxy and restores your previous Claude config.
  After a crash: relay-ai claude-app --restore
`;
}
function providerForClaudePicker(provider) {
  return { ...provider, models: routableModelsForProvider(provider, "claude-app") };
}
async function runClaudeAppCommand(args, boot) {
  if (args.includes("--help") || args.includes("-h")) {
    console.log(claudeAppHelpText());
    return 0;
  }
  if (args.includes("--restore")) {
    const result = recoverSession();
    console.log(result.message);
    return result.blocked || result.liveSession ? 1 : 0;
  }
  const trace = args.includes("--trace");
  const debugLogPath = trace ? getProxyDebugLogPath() : void 0;
  if (trace) console.log(`Debug log: ${debugLogPath}`);
  try {
    claudeAppSupported();
  } catch (err) {
    console.error(pc10.red(String(err instanceof Error ? err.message : err)));
    return 1;
  }
  const isTty = Boolean(process.stdin.isTTY);
  if (!isTty) {
    console.error(pc10.red("relay-ai claude-app requires an interactive terminal."));
    return 1;
  }
  if (isConcurrentLiveSession()) {
    console.error(pc10.yellow(`Another relay-ai claude-app session may be running.`));
    console.error("Stop it with Ctrl+C in that terminal.");
    return 1;
  }
  if (hasStaleSession()) {
    p15.log.warn("Recovered from an interrupted claude-app session.");
    recoverSession();
  }
  const catalogSpinner = p15.spinner();
  catalogSpinner.start("Loading your providers...");
  let catalog;
  try {
    catalog = await fetchProviderCatalog({ agent: "codex-app" });
  } catch (err) {
    catalogSpinner.stop("");
    console.error(pc10.red(String(err instanceof Error ? err.message : err)));
    return 1;
  }
  catalogSpinner.stop("");
  const compatible = codexCompatibleProviders(providersForPicker(catalog), "claude-app");
  if (compatible.length === 0) {
    p15.log.warn("No compatible providers in your registry.");
    return 0;
  }
  const prefs = loadPreferences();
  const favorites = prefs.favoriteModels ?? [];
  const hasFavorites = favorites.length > 0;
  let activeProvider = null;
  let selectedModel = null;
  let useFavorites = false;
  let startOnPool = false;
  const explicitPool = boot?.pool === true || boot?.launchProvider === "relay-free-pool" && boot?.launchModel === "relay-free-pool";
  let autoPool;
  if (prefs.freePool?.enabled === true || explicitPool) {
    try {
      const poolProviders = await fetchProviderCatalog();
      autoPool = prepareClaudeAutoPool(prefs, poolProviders, Date.now(), { force: explicitPool });
      if (autoPool) await warnDisabledPoolMembers(poolProviders, autoPool.pool);
    } catch (err) {
      p15.log.warn(`Relay Free Pool is enabled but could not be prepared: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  if (explicitPool) {
    if (!autoPool) {
      p15.log.error("Relay Free Pool is not ready for Claude Desktop. Add a verified member with relay-ai pool verify or relay-ai ui (Free Pool).");
      return 1;
    }
    startOnPool = true;
  } else if (boot?.launchProvider && boot?.launchModel) {
    const bootSelection = resolveBootSelection(
      compatible,
      boot.launchProvider,
      boot.launchModel,
      providerForClaudePicker
    );
    if ("error" in bootSelection) {
      p15.log.error(bootSelection.error);
      return 1;
    }
    activeProvider = bootSelection.provider;
    selectedModel = bootSelection.model;
  } else {
    providerPick: while (true) {
      const pickedProvider = await pickCodexProvider(compatible, prefs, hasFavorites, void 0, Boolean(autoPool));
      if (!pickedProvider) return 0;
      if (pickedProvider === "__pool__") {
        startOnPool = true;
        break providerPick;
      }
      if (pickedProvider === "__favorites__") {
        const favoriteStart = await pickFavoriteStartModel(
          compatible,
          favorites,
          "codex-app",
          prefs,
          async () => {
            const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: "codex-app" })), "claude-app");
            for (const lp of compatible) {
              const loaded = fresh.find((f) => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          },
          providerForClaudePicker
        );
        if (favoriteStart === "back") continue providerPick;
        if (!favoriteStart) {
          p15.log.warn("No saved Claude App favorites are currently available.");
          return 0;
        }
        useFavorites = true;
        activeProvider = favoriteStart.provider;
        selectedModel = favoriteStart.model;
        break providerPick;
      } else {
        activeProvider = providerForClaudePicker(pickedProvider);
        const pickerProvider = activeProvider;
        const pickedModel = await pickCodexModel(activeProvider, prefs, pickerRefresh(pickerProvider, async () => {
          const fresh = codexCompatibleProviders(providersForPicker(await fetchProviderCatalog({ agent: "codex-app" })), "claude-app").find((lp) => lp.id === pickerProvider.id);
          return fresh && providerForClaudePicker(fresh);
        }));
        if (pickedModel === "back") continue providerPick;
        if (!pickedModel) return 0;
        selectedModel = pickedModel;
        break providerPick;
      }
    }
  }
  if (!startOnPool && (!activeProvider || !selectedModel)) {
    p15.log.error("No Claude App launch model was selected.");
    return 1;
  }
  const catalogLimit = MAX_MODEL_CATALOG - (autoPool ? 1 : 0);
  const catalogResolution = await resolveClaudeAppCatalog(
    startOnPool ? void 0 : activeProvider ?? void 0,
    startOnPool ? void 0 : selectedModel ?? void 0,
    compatible,
    favorites,
    catalogLimit
  );
  if (!catalogResolution.ok) {
    p15.log.error(catalogResolution.error);
    return 1;
  }
  if (catalogResolution.droppedFavorites.length > 0) {
    const skipped = catalogResolution.droppedFavorites.map((favorite) => `${favorite.providerId}/${favorite.modelId}`).join(", ");
    p15.log.warn(`Skipped unavailable or unauthorized favorite(s): ${skipped}`);
  }
  if (catalogResolution.capacitySkippedFavorites.length > 0) {
    const skipped = catalogResolution.capacitySkippedFavorites.map((favorite) => `${favorite.providerId}/${favorite.modelId}`).join(", ");
    p15.log.warn(`Skipped favorite(s) beyond the ${MAX_MODEL_CATALOG}-model catalog limit: ${skipped}`);
  }
  let cloudCodeBackend = null;
  let proxyHandle = null;
  let sessionActive = false;
  let uuid = "";
  try {
    const builtCatalog = await buildClaudeAppServerCatalog(
      catalogResolution.entries,
      catalogResolution.providersById,
      trace
    );
    const serverModels = expandClaudeAppEffortVariants(builtCatalog.serverModels, catalogLimit);
    if (autoPool) {
      if (startOnPool) serverModels.unshift(claudePoolServerModel(autoPool));
      else serverModels.push(claudePoolServerModel(autoPool));
    }
    cloudCodeBackend = builtCatalog.backend;
    backupMetaJson();
    proxyHandle = await startServer({
      host: "127.0.0.1",
      port: 0,
      // random port
      apiKey: "dummy",
      serverPassword: null,
      catalog: createGatewayModelCatalog(serverModels, CLAUDE_APP_GATEWAY_OPTIONS),
      backends: BACKENDS,
      gateway: CLAUDE_APP_GATEWAY_OPTIONS,
      pool: autoPool ? { runtime: autoPool.runtime, displayName: autoPool.displayName } : void 0,
      debugLogPath
    });
    uuid = writeRelayAiConfig(proxyHandle.port);
    const deploymentModeChange = applyDeploymentMode3p();
    writeSessionLock2({
      pid: process.pid,
      startedAt: localIsoTimestamp(),
      uuid,
      proxyPort: proxyHandle.port,
      ...deploymentModeChange ? { previousDeploymentMode: deploymentModeChange.previous } : {}
    });
    sessionActive = true;
    setupExitCleanup(uuid);
    if (!startOnPool && activeProvider && selectedModel) {
      const prevRecent = prefs.recentModelsByProvider?.[activeProvider.id] ?? [];
      const updatedRecent = [selectedModel.id, ...prevRecent.filter((id) => id !== selectedModel.id)].slice(0, 3);
      savePreferences({
        lastClaudeAppProvider: activeProvider.id,
        lastClaudeAppModel: selectedModel.id,
        recentModelsByProvider: { ...prefs.recentModelsByProvider, [activeProvider.id]: updatedRecent }
      });
    }
    console.log(`
${pc10.green("\u2714")} Proxy started on port ${proxyHandle.port}`);
    if (deploymentModeChange?.previous === "1p") {
      p15.log.info("Claude Desktop was pinned to first-party mode; switched it to third-party for this session.");
    }
    try {
      await launchOrRestartClaudeApp();
    } catch (err) {
      p15.log.warn(String(err instanceof Error ? err.message : err));
    }
    console.log(`
${pc10.bold("Claude Desktop 3P Mode Active")}`);
    if (startOnPool && autoPool) {
      console.log(`${pc10.dim("Model:")}    ${autoPool.displayName}`);
      console.log(`${pc10.dim("Provider:")} Relay Free Pool`);
    } else if (activeProvider && selectedModel) {
      console.log(`${pc10.dim("Model:")}    ${selectedModel.id}`);
      console.log(`${pc10.dim("Provider:")} ${activeProvider.name}`);
    }
    if (serverModels.length > 1) {
      const parts = ["selected"];
      if (hasFavorites) parts.push("favorites");
      if (autoPool) parts.push(autoPool.displayName);
      console.log(`${pc10.dim("Catalog:")}  ${serverModels.length} models (${parts.join(" + ")})`);
    }
    console.log(`${pc10.cyan("Press Ctrl+C to stop and restore config.")}`);
    printUiUrlLast();
    await waitForShutdown3();
    console.log("");
    cleanupSession(uuid);
    sessionActive = false;
    if (cloudCodeBackend) cloudCodeBackend.handle.close();
    if (isClaudeAppRunning()) {
      const shouldClose = await p15.confirm({ message: "Claude Desktop is still running. Close it?" });
      if (shouldClose && !p15.isCancel(shouldClose)) {
        quitClaudeAppGracefully();
      }
    }
    return 0;
  } catch (err) {
    if (proxyHandle) await proxyHandle.close();
    if (sessionActive && uuid) {
      cleanupSession(uuid);
    }
    if (cloudCodeBackend) cloudCodeBackend.handle.close();
    p15.log.error(String(err instanceof Error ? err.message : err));
    return 1;
  }
}

// src/ai-doc.ts
import { existsSync as existsSync16, mkdirSync as mkdirSync10, readFileSync as readFileSync14, writeFileSync as writeFileSync10 } from "fs";
import { homedir as homedir13 } from "os";
import { join as join21 } from "path";
var SKILL_DIR_NAME = "relay-ai-cli";
var SKILL_INSTALL_DIRS = [
  join21(getAppHome(), "skills"),
  join21(homedir13(), ".claude", "skills"),
  join21(homedir13(), ".agents", "skills"),
  join21(homedir13(), ".codex", "skills"),
  join21(homedir13(), ".cursor", "skills"),
  join21(homedir13(), ".cursor", "skills-cursor")
];
function parseSkillVersion(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  for (const line of match[1].split("\n")) {
    const trimmed = line.trim();
    if (!trimmed.startsWith("version:")) continue;
    const raw = trimmed.slice("version:".length).trim();
    return raw.replace(/^["']|["']$/g, "");
  }
  return null;
}
function readInstalledSkillVersion(skillDir) {
  const skillPath = join21(skillDir, "SKILL.md");
  if (!existsSync16(skillPath)) return null;
  try {
    const head = readFileSync14(skillPath, "utf-8").slice(0, 1024);
    return parseSkillVersion(head.includes("---", 4) ? head : `${head}
---
`);
  } catch {
    return null;
  }
}
function skillInstallTargets() {
  return SKILL_INSTALL_DIRS.map((dir) => {
    const skillDir = join21(dir, SKILL_DIR_NAME);
    return { skillDir, skillPath: join21(skillDir, "SKILL.md") };
  });
}
function formatProviderModels(provider) {
  const models = getProviderModels(provider);
  if (models.length === 0) return `  (no cached models \u2014 run: relay-ai providers refresh-models ${provider.id})`;
  const lines = models.slice(0, 40).map((m) => `    ${m.id}${m.name !== m.id ? `  (${m.name})` : ""}`);
  if (models.length > 40) lines.push(`    ... and ${models.length - 40} more`);
  return lines.join("\n");
}
function buildLiveStateSection() {
  const prefs = loadPreferences();
  const registry = loadRegistry();
  const enabled = registry.providers.filter((p17) => p17.enabled);
  const prefLines = [];
  if (prefs.lastProvider || prefs.lastModel) {
    prefLines.push(`  Claude last launch: provider=${prefs.lastProvider ?? "(none)"} model=${prefs.lastModel ?? "(none)"}`);
  }
  if (prefs.lastCodexProvider || prefs.lastCodexModel) {
    prefLines.push(`  Codex last launch:  provider=${prefs.lastCodexProvider ?? "(none)"} model=${prefs.lastCodexModel ?? "(none)"}`);
  }
  if (prefs.lastGeminiProvider || prefs.lastGeminiModel) {
    prefLines.push(`  Gemini last launch: provider=${prefs.lastGeminiProvider ?? "(none)"} model=${prefs.lastGeminiModel ?? "(none)"}`);
  }
  if (prefs.favoriteModels?.length) {
    prefLines.push(`  Favorites (${prefs.favoriteModels.length}/${MAX_MODEL_CATALOG}):`);
    for (const f of prefs.favoriteModels) {
      prefLines.push(`    ${f.providerId} / ${f.modelId}`);
    }
  }
  const providerBlocks = enabled.length === 0 ? ["  No registry providers configured. Built-in cloud: zen, go (OpenCode Zen/Go)."] : enabled.map((p17) => [
    `  ${p17.name} (${p17.id}) \u2014 ${getProviderModels(p17).length} model(s)`,
    formatProviderModels(p17)
  ].join("\n"));
  return `
================================================================================
CURRENT LOCAL STATE (from disk \u2014 no network)
================================================================================

Config:     ${getConfigPath()}
Providers:  ${getProvidersPath()}

Saved preferences:
${prefLines.length ? prefLines.join("\n") : "  (none \u2014 run an interactive launch first or pass --provider / --model)"}

Registry providers (enabled):
${providerBlocks.join("\n\n")}

Built-in cloud providers (always available when OPENCODE_API_KEY is set):
  zen  \u2014 OpenCode Zen (free + paid models)
  go   \u2014 OpenCode Go (paid models)

To refresh model lists after adding providers:
  relay-ai providers refresh-models
  relay-ai providers refresh-models <provider-id>

Zen/Go model IDs are fetched live at launch; run relay-ai claude --dry-run or
relay-ai codex --config to preview without starting a session.
`.trimEnd();
}
var cachedStaticAiDocBody = null;
function staticAiDocBody() {
  if (cachedStaticAiDocBody?.version === VERSION) return cachedStaticAiDocBody.body;
  const body = `
================================================================================
RELAY-AI \u2014 AI AGENT REFERENCE (v${VERSION})
================================================================================

relay-ai launches Claude Code, OpenAI Codex, Google Gemini CLI, and desktop apps
against YOUR provider registry (Groq, Mistral, OpenAI, Zen/Go, Ollama, custom endpoints, \u2026).
It handles API translation, local proxies, env isolation, and model routing.

Binary aliases: relay and relayai run the same CLI (e.g. relay claude --provider groq --model <model-id> -p "<prompt>").

SKILL VERSIONING
  The installed skill version matches relay-ai --version (currently v${VERSION}).
  After upgrading relay-ai, run:
    relay-ai --ai --install
  Installs are skipped when the skill is already at the current version.
  Use --force to rewrite anyway (e.g. after editing providers without a release).

WHEN UNSURE: run \`relay-ai --ai\` before exploring or guessing commands.

================================================================================
QUICK START FOR AI AGENTS
================================================================================

1. Discover providers and model IDs (see DISCOVERY section below).
2. Launch non-interactively with boot flags \u2014 skip all wizards:
     relay-ai claude --provider <id> --model <model-id> -p "<prompt>"
     relay-ai codex --provider <id> --model <model-id> exec "<prompt>"
3. To query many models/tools in a loop, call relay-ai once per model with -p
   (Claude) or exec (Codex). Each invocation is a separate one-shot session.
4. For a persistent HTTP gateway (scripts, other tools): relay-ai server

================================================================================
DISCOVERY \u2014 PROVIDERS AND MODELS
================================================================================

LIST CONFIGURED PROVIDERS (human-readable):
  relay-ai providers list

MACHINE-READABLE MODEL CATALOG (recommended for agents):
  Read ~/.relay-ai/providers.json
    \u2192 providers[].id          provider id for --provider
    \u2192 providers[].modelsCache.models[].id   model id for --model
    \u2192 providers[].enabled     skip if false

REFRESH STALE MODEL LISTS:
  relay-ai providers refresh-models
  relay-ai providers refresh-models groq

BUILT-IN CLOUD PROVIDERS (not in providers.json):
  Provider id: zen   (OpenCode Zen \u2014 requires OPENCODE_API_KEY)
  Provider id: go    (OpenCode Go \u2014 requires OPENCODE_API_KEY)

PREVIEW LAUNCH WITHOUT STARTING A SESSION:
  relay-ai claude --dry-run --provider groq --model <model-id>
  relay-ai codex --config --provider zen --model <model-id>

INTERACTIVE BROWSE (requires TTY \u2014 avoid in agent scripts):
  relay-ai claude          provider + model wizard
  relay-ai codex           provider + model wizard
  relay-ai gemini          provider + model wizard
  relay-ai providers       provider management hub

================================================================================
AGENT PLATFORM PATTERNS \u2014 MULTI-MODEL / ONE-SHOT QUERIES
================================================================================

relay-ai is designed so agents can use Claude Code, Codex, or Gemini CLI as a PLATFORM:
run many models sequentially or in parallel shell jobs, each with a focused
prompt, without interactive wizards.

CLAUDE CODE \u2014 PRINT MODE (-p / --print)
  Skips the provider/model wizard when:
    \u2022 Both --provider and --model are set, OR
    \u2022 Print mode (-p / --print) and saved preferences exist from a prior launch

  Examples:
    relay-ai claude --provider groq --model llama-3.3-70b-versatile -p "Summarize README.md"
    relay-ai claude --provider zen --model deepseek-v4-flash-free -p "Review this diff"
    relay-ai claude -p "quick question"    # uses lastProvider + lastModel from config

  Pass additional Claude Code flags after relay-ai flags:
    relay-ai claude --provider groq --model llama-3.3-70b-versatile -p "task" --output-format json

  Machine-readable stdout (relay-ai stays silent on stdout \u2014 boot UI goes to stderr):
    relay-ai claude --provider zen --model deepseek-v4-flash-free -p "task" --output-format stream-json
    relay-ai codex --provider zen --model deepseek-v4-flash-free exec --json "task"

  Triggers clean stdout:
    Claude: -p/--print + (--output-format stream-json|json OR --input-format stream-json)
    Codex:  exec subcommand + --json

  relay-ai auto-adds --verbose when Claude uses stream-json without it.
  Interactive TTY launches (no stream-json / exec --json) still show normal human UI.

  Boot flags (relay-ai \u2014 NOT passed to Claude):
    --provider <id>     Provider id (from providers list or providers.json)
    --model <id>        Model id, or slug form: provider__model-id

OPENAI CODEX \u2014 NON-INTERACTIVE (exec / positional prompt)
  Skips the provider/model wizard when:
    \u2022 Both --provider and --model are set, OR
    \u2022 Non-interactive args (exec subcommand or positional prompt) and saved prefs exist

  Examples:
    relay-ai codex --provider zen --model deepseek-v4-flash-free exec "fix the failing test"
    relay-ai codex --model zen__deepseek-v4-flash-free exec "fix the bug"
    relay-ai codex --provider openai --model gpt-5.4 exec "implement feature X"

  Codex does NOT use -p for print \u2014 relay-ai blocks -p (Codex uses it for --profile).

  Boot flags (relay-ai \u2014 NOT passed to Codex):
    --provider <id>
    --model <id>        or provider__model-id slug

GOOGLE GEMINI CLI \u2014 NON-INTERACTIVE (-p / --prompt)
  Skips the provider/model wizard when:
    \u2022 Both --provider and --model are set, OR
    \u2022 Non-interactive args (-p / --prompt, -i / --prompt-interactive, or positional query)
      and saved preferences exist

  Examples:
    relay-ai gemini --provider google --model gemini-2.5-flash -p "Review this file"
    relay-ai gemini -p "What is the capital of France?"

  Machine-readable stdout:
    relay-ai gemini --provider google --model gemini-2.5-flash -p "task" -o json
    relay-ai gemini --provider google --model gemini-2.5-flash -p "task" -o stream-json

  Boot flags (relay-ai \u2014 NOT passed to Gemini):
    --provider <id>
    --model <id>        or provider__model-id slug

MULTI-MODEL LOOP (shell pattern):
  for model in llama-3.3-70b-versatile mixtral-8x7b-32768; do
    relay-ai claude --provider groq --model "$model" -p "Same prompt for all models"
  done

  for model in deepseek-v4-flash-free qwen3.6-plus-free; do
    relay-ai codex --provider zen --model "$model" exec "Same task"
  done

  for model in gemini-2.5-flash gemini-2.5-pro; do
    relay-ai gemini --provider google --model "$model" -p "Same task"
  done

FAVORITES / MID-SESSION SWITCHING:
  relay-ai models              interactive favorites manager (max ${MAX_MODEL_CATALOG})
  When favorites exist, interactive claude/codex/gemini launches expose /model switching.
  Boot flags (--provider + --model) or print/exec/-p mode use SINGLE-MODEL launch
  (favorites catalog is skipped \u2014 better for agent one-shots).
  Exception: Claude --http-proxy combines the selected compatible model with
  compatible saved favorites while keeping native Anthropic models available.

CODEX SUBAGENT / MIXED NATIVE MODE:
  relay-ai subagents          manage the separate one-model Codex SubAgent catalog
  The catalog starts empty and never imports or synchronizes with General Favorites.
  In mixed mode, Codex decides when to launch a sub-agent and Relay routes every
  Codex-marked child to the configured Codex SubAgent model.
  Enable native models alongside Relay with --with-native on codex/codex-app, or
  use the same option in the Relay UI launch card. Use --relay-only to opt out.
  On macOS, Windows and Linux, codex-app --with-native keeps Send available for Relay models while the
  signed-in ChatGPT plan is out of usage. The old --codex-usage-unlock flag is ignored.

================================================================================
COMMANDS
================================================================================

ROOT
  relay-ai --ai              Print this reference (stdout)
  relay-ai --ai --install    Install or upgrade SKILL.md when relay-ai version changed
  relay-ai --ai --install --force  Reinstall skill even if version already matches
  relay-ai --help            Short human help
  relay-ai --version         Version string

CLAUDE CODE
  relay-ai claude [relay-options] [claude-flags]

  Relay options:
    --provider <id>    Boot provider (skip wizard with --model)
    --model <id>       Boot model id or provider__model slug
    --http-proxy      Keep native Anthropic auth/models and add selected/favorite Relay models
    --dry-run          Preview launch, do not start Claude
    --trace            Debug logs in ~/.relay-ai/logs/
    --setup            Hint to use relay-ai providers

  Common Claude flags (passed through):
    -p, --print         One-shot print mode (agent-friendly)
    -c                  Continue previous session
    --resume <id>       Resume session
    --model <id>        Claude's own model flag (overridden by relay-ai at launch)

  Examples:
    relay-ai claude
    relay-ai claude --provider anthropic --model claude-sonnet-4-6 -p "review file.ts"
    relay-ai claude --http-proxy --provider moonshot --model kimi-k3 -p "review file.ts"
    relay-ai claude --dry-run --provider groq --model llama-3.3-70b-versatile

GOOGLE GEMINI CLI
  relay-ai gemini [relay-options] [gemini-flags]

  Relay options:
    --provider <id>    Boot provider (skip wizard with --model)
    --model <id>       Boot model id or provider__model slug
    --trace            Debug logs in ~/.relay-ai/logs/

  Examples:
    relay-ai gemini
    relay-ai gemini --provider google --model gemini-2.5-flash -p "What is the capital of France?"

OPENAI CODEX CLI
  relay-ai codex [relay-options] [codex-flags]

  Relay options:
    --provider <id>
    --model <id>
    --trace
    --restore          Remove leftover overlay files after crash
    --config           Write profile/catalog files and exit (no Codex process)

  relay-ai manages: --profile, -m, -p (profile), --provider, --model
  Sandbox defaults to danger-full-access (profile + -s flag) for network shell tools.
  Override with -s workspace-write or pass --dangerously-bypass-approvals-and-sandbox.

  Examples:
    relay-ai codex
    relay-ai codex --provider zen --model deepseek-v4-flash-free exec "fix bug"
    relay-ai codex --provider zen --model deepseek-v4-flash-free exec --json "fix bug"
    relay-ai codex -s workspace-write exec "locked down"
    relay-ai codex --trace
    relay-ai codex --restore

PROVIDERS REGISTRY
  relay-ai providers              interactive hub
  relay-ai providers add          add Groq, Mistral, OpenAI, custom URL, \u2026
  relay-ai providers import       optional one-time import from OpenCode CLI
  relay-ai providers list         show provider ids and model counts
  relay-ai providers remove <id>
  relay-ai providers rename <id> <new name>   change the display name only (ids/keys unchanged)
  relay-ai providers refresh-models [id]
  relay-ai providers auth <id>    OAuth (OpenAI ChatGPT, xAI, Claude Code, Antigravity, \u2026); add --new for a second account
  \u26A0 Claude Code (Anthropic) and Antigravity (Google) sign-ins use a paid subscription outside the vendor's app:
    the account can be suspended or banned. Relay asks the user to confirm first; never run these without that consent.
  In relay-ai ui: Ollama / LM Studio cards have "Edit server address"; configured providers stay in the
  available list as "Add another account"; the Intelligence page adds an optional Artificial Analysis score column.

MODELS / FAVORITES
  relay-ai models                 manage favoriteModels in config (alias: favorites)
  Used for mid-session /model switching in interactive Claude/Codex/Gemini sessions.
  relay-ai subagents              manage the separate one-model Codex SubAgent catalog.

API GATEWAY (for tools that speak Anthropic/OpenAI HTTP)
  relay-ai server                 foreground gateway on port 17645
  relay-ai server --vertex        Vertex AI gateway (gcloud ADC)

RELAY FREE POOL (EXPERIMENTAL)
  One virtual model, "Relay Free Pool", backed by several zero-price models you add. Relay tries
  them strictly in your priority order and moves to the next only when one fails BEFORE any output
  reached the client (rate limit, timeout, error). No load balancing; free models differ in quality.
  Where: every supported tool accepts --pool (claude, claude-app, codex, codex-app/chatgpt, gemini,
  agy, antigravity, antigravity-ide), plus embedded apps through Relay Core.
  Setup (nothing here sends a request unless it says so):
    relay-ai pool candidates [--search text]   free models available to add
    relay-ai pool add <provider> <model>       save a member (no test)
    relay-ai pool test <provider> <model>      1 small request + a tool call; saves the result
    relay-ai pool verify [--all] [--reasoning] bulk check pool members (--all retests Ready too)
    relay-ai pool clean [--disabled] [--unavailable] [--dry-run]  remove disabled/unavailable members
    relay-ai pool move <provider> <model> <up|down>   change priority
    relay-ai pool enable | disable             add/remove the pool in launched catalogs
    relay-ai pool status | list                readiness, context sizes, saved Test results
  A model is used only with a saved Test result ("receipt"). It does not expire with time; it stays
  valid until the endpoint changes or the member is removed.
  Watching and testing failover:
    relay-ai pool log [-f] [-v]                current model and every failover
    relay-ai pool force-fail <provider/model>... [--minutes N] | off   simulate failure, no request sent
  Disabled: a member the provider says is gone (retired, promotion ended, not in plan) is shown
  Disabled and skipped until a passing Test. Rate limits, 5xx and timeouts only cool it down.
  Context: the pool advertises its LARGEST member's window minus a 10% reserve; a request too big for
  a member skips that member for that request. If none fits: "No eligible free pool members".
  Limits: 15 s to first content, 20 s idle, 90 s total (with SSE/WS keepalives during failover),
  at most 8 attempts, 128 tools per member.
  Relay Core (embedding apps such as alef): listRelayModels() lists "Relay Free Pool" with route id
  relay-free-pool::relay-free-pool; createRelayModel(routeId, { sessionId }) returns a LanguageModel
  that fails over across members. Pass sessionId to pin a conversation to the member that last
  answered. Cooldowns and the activity log are shared with the CLI launchers (docs/CORE.md).
  Full guide: docs/FREE_POOL.md.

DESKTOP APPS
  relay-ai codex-app              ChatGPT desktop, Codex mode (macOS/Windows/Linux); alias: chatgpt
  relay-ai claude-app             Claude desktop (macOS/Windows/Linux)
  Linux desktop launches resolve the X11/RDP display from the terminal WINDOWID.

================================================================================
CONFIGURATION PATHS
================================================================================

  ~/.relay-ai/config.json         preferences (lastProvider, lastModel, favorites, \u2026)
  ~/.relay-ai/providers.json      provider registry + cached model lists (no secrets)
  ~/.relay-ai/logs/               trace/debug logs when --trace is used
  OPENCODE_API_KEY                required for zen/go cloud providers
  RELAY_AI_HOME                   override ~/.relay-ai

Credentials live in OS keychain (macOS/Windows/Linux Secret Service), not in
providers.json. Use relay-ai providers auth or add flows to configure keys.

================================================================================
AGENT RULES OF THUMB
================================================================================

DO:
  \u2022 Run relay-ai --ai when unsure about commands or model ids
  \u2022 Use --provider + --model for every non-interactive agent invocation
  \u2022 Use Claude -p / Codex exec for one-shot tasks that must exit
  \u2022 Read providers.json for authoritative model id lists
  \u2022 Run relay-ai providers refresh-models after adding providers

DO NOT:
  \u2022 Rely on interactive wizards in CI, scripts, or headless agent loops
  \u2022 Pass --provider / --model to Claude, Codex, or Gemini directly \u2014 relay-ai consumes them
  \u2022 Use Codex -p expecting print mode (it means --profile in Codex)
  \u2022 Assume favorites catalog in print/exec/-p mode \u2014 use explicit boot flags
  \u2022 Mutate settings files (e.g. ~/.claude/settings.json, ~/.codex/config.toml, ~/.gemini/config/config.json) \u2014 relay-ai uses env +
    temporary overlay profiles only

NON-TTY:
  relay-ai codex requires --provider + --model (or saved prefs) when stdin is not
  a TTY. relay-ai claude print mode (-p) skips wizard with prefs or boot flags.

================================================================================
TROUBLESHOOTING
================================================================================

  relay-ai codex --restore         clean stale overlay after crash
  relay-ai claude --trace          proxy + Claude debug logs
  relay-ai codex --trace           proxy debug log on exit
  relay-ai gemini --trace          proxy debug log on exit
  relay-ai providers list          verify provider ids
  relay-ai providers refresh-models  repopulate model cache

Common errors:
  "Provider/model not found"       wrong id \u2014 check providers.json or providers list
  "Print mode requires \u2026"          set --provider and --model, or run interactive once
  "requires an interactive terminal"  add --provider and --model for codex in CI
  JSON parse error on stdout line 1  missing stream-json (Claude) or exec --json (Codex)
  404 unknown model (Codex favs)   ensure zen/go routes \u2014 use --provider zen explicitly
  DeepSeek tool loop 400           update relay-ai \u2014 reasoning round-trip in Codex proxy
  Codex shell network blocked      default is danger-full-access; check relay-ai codex --config
  "prompt is too long" (Codex)     relay auto-summarizes and retries once; see CODEX CONTEXT MANAGEMENT
  "image exceeds 10 MB maximum"    relay shrinks oversized images (optional sharp); update relay-ai
  "Invalid JSON body" with images  gateway body-size cap; relay shrinks images and retries once
  "not a multimodal model"         text-only model; relay removes images and retries once

CODEX CONTEXT MANAGEMENT (relay routes in codex / codex-app)
  \u2022 Auto-summarize: at ~85% of the model window, or after a model-vendor switch
    (e.g. GPT -> Claude) with history above 50%, relay summarizes the oldest
    history with the same model, keeps recent turns, tool-call pairs, AGENTS.md /
    environment context, and history-only tool definitions. The summary is reused
    byte-for-byte on later turns (prompt cache stays warm).
  \u2022 Switch: RELAY_AI_AUTO_SUMMARIZE=off|overflow|all (default all).
  \u2022 Provider "prompt too long" -> one summarize-and-retry, then Codex receives
    context_length_exceeded (no 5x retry loop).
  \u2022 Images over Claude's 10 MB base64 cap are shrunk (long edge 2576/1568 px);
    without the optional sharp package they become a short text note.
  \u2022 Other models: images over 3 MB shrink to 2048 px, all images in one request
    stay under 7 MB; "Invalid JSON body" / 413 / "too large" -> one smaller retry.
  \u2022 Live Claude thinking streams into the app on anthropic / claude-code /
    vertex-anthropic routes; --trace logs usage=in out cacheRead cacheWrite.

Human-readable guide: docs/AI-AGENTS.md in the relay-ai repo.

================================================================================
ALEF AGENT INTEGRATION
================================================================================

alef-agent shells out to relay-ai to run Claude Code, Codex, or Gemini CLI against any
provider in ~/.relay-ai/providers.json. relay-ai is a launcher + proxy; the
child CLI owns NDJSON/JSONL on stdout.

WHEN TO USE RELAY-AI AS THE EXECUTABLE
  Instead of spawning claude or codex directly, spawn relay-ai with boot flags
  prepended. alef parses stdout as JSONL; relay-ai must not pollute stdout.

STDOUT / STDERR CONTRACT
  Machine-readable mode (Claude stream-json/json, Codex exec --json):
    stdout \u2192 child JSON only (every non-empty line must parse as JSON)
    stderr \u2192 relay-ai boot messages and errors (log or discard; do not parse)
    exit code \u2192 relay-ai launch failure OR child exit code

  Human interactive mode (relay-ai claude with no -p):
    stdout \u2192 normal TUI (do not parse as JSON)

RECOMMENDED SPAWN \u2014 CLAUDE BACKEND (NDJSON)
  relay-ai claude \\
    --provider <provider-id> \\
    --model <model-id> \\
    -p "<prompt>" \\
    --output-format stream-json \\
    [--verbose] \\
    [--max-turns N] \\
    [--permission-mode bypassPermissions] \\
    [--allow-dangerously-skip-permissions] \\
    [--allowed-tools tool1,tool2]

  Slug alternative:
    relay-ai claude --model zen__deepseek-v4-flash-free -p "..." --output-format stream-json

  relay-ai injects --verbose automatically when stream-json is used without it.

RECOMMENDED SPAWN \u2014 CODEX BACKEND (JSONL)
  relay-ai codex \\
    --provider <provider-id> \\
    --model <model-id> \\
    exec --json "<prompt>"

  Slug alternative:
    relay-ai codex --model zen__deepseek-v4-flash-free exec --json "..."

  Do NOT use -p for Codex print \u2014 Codex -p means --profile (relay-ai blocks it).

PROVIDER / MODEL DISCOVERY FOR ALEF CONFIG
  1. relay-ai providers list
  2. Read ~/.relay-ai/providers.json \u2192 providers[].id, modelsCache.models[].id
  3. relay-ai providers refresh-models  (after adding providers)
  4. Built-ins: zen, go (require OPENCODE_API_KEY in env or keychain)
  5. relay-ai --ai  (includes live state section at bottom of output)

ALEF CHECKLIST
  \u25A1 relay-ai on PATH (npm install -g @jacobbd/relay-ai; dev: npm link after builds)
  \u25A1 Always pass --provider + --model (or provider__model slug) \u2014 never rely on wizard
  \u25A1 Claude: --output-format stream-json (or json) with -p
  \u25A1 Codex: exec --json (not bare codex exec without --json if parsing stdout)
  \u25A1 Gemini: -o json (or stream-json) with -p
  \u25A1 Parse stdout only; ignore stderr for JSONL/NDJSON stream
  \u25A1 Zen/Go: --provider zen explicitly + OPENCODE_API_KEY available
  \u25A1 Codex network: default danger-full-access \u2014 no extra -s needed for nlm/curl/npm
  \u25A1 MCP (Claude): --allowed-tools mcp__server__tool on claude args after relay-ai flags
  \u25A1 MCP (Codex): configure in ~/.codex/config.toml (relay-ai does not inject MCP list)
  \u25A1 Install skill for agents: relay-ai --ai --install

VERIFY CLEAN STDOUT (run before wiring alef backend)
  relay-ai claude --provider zen --model deepseek-v4-flash-free \\
    -p "PONG" --output-format stream-json 2>/dev/null \\
    | node -e "process.stdin.on('data',d=>d.toString().split('\\\\n').filter(Boolean).forEach(l=>JSON.parse(l))); console.log('claude ok')"

  relay-ai codex --provider zen --model deepseek-v4-flash-free \\
    exec --json "PONG" 2>/dev/null \\
    | node -e "process.stdin.on('data',d=>d.toString().split('\\\\n').filter(Boolean).forEach(l=>JSON.parse(l))); console.log('codex ok')"

MULTI-MODEL ALEF LOOPS
  Each relay-ai invocation is one session. Loop in alef/shell with different --model values.
  Favorites catalog is NOT used in print/exec mode \u2014 always explicit boot flags.

TOOL CALLING EXAMPLE (Claude + MCP)
  relay-ai claude --provider google --model gemini-2.5-flash \\
    -p "How many notebooks?" \\
    --output-format stream-json \\
    --allowed-tools mcp__notebooklm-mcp__notebook_list

RELATED DOCS
  docs/AI-AGENTS.md     human-readable agent guide (this repo)
  docs/CODEX.md         Codex CLI, sandbox, restore, routing
  docs/FREE_POOL.md     Relay Free Pool: routing, failover, Test results, Core
  docs/INTELLIGENCE.md  optional Artificial Analysis intelligence score (own key)
  docs/CORE.md          embedding relay-ai in your own app (listRelayModels / createRelayModel)
  relay-ai --ai         full reference + live provider state
`.trimEnd();
  cachedStaticAiDocBody = { version: VERSION, body };
  return body;
}
function generateAiDoc() {
  const frontmatter = `---
name: relay-ai-cli
description: "Launch Claude Code and OpenAI Codex against your AI provider registry. Use for alef-agent, multi-model agent workflows, NDJSON stream-json, and non-interactive codex exec --json."
version: "${VERSION}"
type: tool
status: approved
---

# relay-ai CLI Reference (v${VERSION})

`;
  return frontmatter + staticAiDocBody() + "\n\n" + buildLiveStateSection() + "\n";
}
function installAiDoc(opts = {}) {
  const version = VERSION;
  const result = {
    version,
    installed: [],
    updated: [],
    skipped: [],
    failed: []
  };
  const targets = skillInstallTargets();
  if (!opts.force && targets.every(({ skillDir }) => readInstalledSkillVersion(skillDir) === version)) {
    result.skipped.push(...targets.map((t) => t.skillPath));
    return result;
  }
  const doc = generateAiDoc();
  for (const { skillDir, skillPath } of targets) {
    try {
      const previous = readInstalledSkillVersion(skillDir);
      if (!opts.force && previous === version) {
        result.skipped.push(skillPath);
        continue;
      }
      mkdirSync10(skillDir, { recursive: true });
      writeFileSync10(skillPath, doc, "utf-8");
      if (previous) {
        result.updated.push({ path: skillPath, fromVersion: previous });
      } else {
        result.installed.push(skillPath);
      }
    } catch {
      result.failed.push(skillPath);
    }
  }
  return result;
}
function printAiInstallResult(result) {
  console.error(`relay-ai agent skill target version: v${result.version}`);
  if (result.installed.length > 0) {
    console.error(`Installed ${result.installed.length} new skill(s):`);
    for (const path3 of result.installed) console.error(`  \u2713 ${path3}`);
  }
  if (result.updated.length > 0) {
    console.error(`Updated ${result.updated.length} skill(s):`);
    for (const { path: path3, fromVersion } of result.updated) {
      const from = fromVersion ? `v${fromVersion}` : "unknown";
      console.error(`  \u2713 ${path3} (${from} \u2192 v${result.version})`);
    }
  }
  if (result.skipped.length > 0) {
    console.error(`Skipped ${result.skipped.length} (already v${result.version}):`);
    for (const path3 of result.skipped) console.error(`  \xB7 ${path3}`);
  }
  if (result.failed.length > 0) {
    console.error(`Failed ${result.failed.length}:`);
    for (const path3 of result.failed) console.error(`  \u2717 ${path3}`);
  }
  return result.failed.length > 0 ? 1 : 0;
}

// src/http-proxy/discovery-cache.ts
import * as fs2 from "fs";
import * as path2 from "path";
import * as os from "os";

// src/http-proxy/anthropic-host.ts
var ANTHROPIC_UPSTREAM_HOST = "api.anthropic.com";
var RELAY_SENTINEL_HOST = "api.anthropic.com.relay.invalid";
var RELAY_BASE_URL = `https://${RELAY_SENTINEL_HOST}`;

// src/http-proxy/discovery-cache.ts
var GATEWAY_DISCOVERY_BASE_URL = RELAY_BASE_URL;
var CACHE_FILE = "gateway-models.json";
function cachePath(baseEnv) {
  const claudeDir = baseEnv["CLAUDE_CONFIG_DIR"]?.trim() || path2.join(os.homedir(), ".claude");
  return path2.join(claudeDir, "cache", CACHE_FILE);
}
function writeGatewayDiscoveryCache(baseEnv, routes, pool) {
  try {
    const models = routes.filter((route) => Boolean(route.gatewayAliasId)).map((route) => formatAnthropicModelEntry(
      route.gatewayAliasId,
      route.displayName,
      route.contextWindow
    ));
    if (pool) models.push(formatAnthropicModelEntry(CLAUDE_POOL_MODEL_ID, pool.displayName, pool.contextWindow));
    const file = cachePath(baseEnv);
    fs2.mkdirSync(path2.dirname(file), { recursive: true });
    fs2.writeFileSync(
      file,
      JSON.stringify({ baseUrl: GATEWAY_DISCOVERY_BASE_URL, fetchedAt: Date.now(), models }),
      { encoding: "utf8", mode: 384 }
    );
  } catch {
  }
}

// src/http-proxy/env.ts
var PROXY_ENV_NAMES = [
  "HTTPS_PROXY",
  "https_proxy",
  "HTTP_PROXY",
  "http_proxy",
  "ALL_PROXY",
  "all_proxy"
];
var ANTHROPIC_PROXY_HOST = "api.anthropic.com";
function unsupportedInheritedProxyError(proxy) {
  return new Error(
    `An existing ${proxy.name} network proxy was detected. Chaining Relay AI through an existing network proxy is not yet supported.`
  );
}
function noProxyEntryBypassesAnthropic(rawEntry) {
  let entry = rawEntry.trim().toLowerCase();
  if (!entry) return false;
  if (entry === "*") return true;
  if (entry.includes("://")) {
    try {
      entry = new URL(entry).hostname;
    } catch {
      return false;
    }
  } else if (entry.startsWith("[")) {
    entry = entry.slice(1, entry.indexOf("]") === -1 ? void 0 : entry.indexOf("]"));
  } else {
    entry = entry.replace(/:\d+$/, "");
  }
  if (entry.startsWith("*")) return ANTHROPIC_PROXY_HOST.endsWith(entry.slice(1));
  if (entry.startsWith(".")) return ANTHROPIC_PROXY_HOST.endsWith(entry);
  return entry === ANTHROPIC_PROXY_HOST || ANTHROPIC_PROXY_HOST.endsWith(`.${entry}`);
}
function sanitizeNoProxy(value) {
  if (value === void 0) return void 0;
  const safeEntries = value.split(",").map((entry) => entry.trim()).filter((entry) => entry && !noProxyEntryBypassesAnthropic(entry));
  return safeEntries.length > 0 ? safeEntries.join(",") : void 0;
}
function isLoopbackHost(hostname) {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  return normalized === "localhost" || normalized === "::1" || /^127(?:\.\d{1,3}){3}$/.test(normalized);
}
function findUnsupportedInheritedProxy(env) {
  for (const name of PROXY_ENV_NAMES) {
    const value = env[name]?.trim();
    if (!value) continue;
    try {
      const parsed = new URL(value);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:" || !isLoopbackHost(parsed.hostname)) {
        return { name, value };
      }
    } catch {
      return { name, value };
    }
  }
  return void 0;
}
function buildHttpProxyChildEnv(baseEnv, proxyUrl, caCertPath) {
  const unsupported = findUnsupportedInheritedProxy(baseEnv);
  if (unsupported) {
    throw unsupportedInheritedProxyError(unsupported);
  }
  const env = { ...baseEnv };
  env["HTTPS_PROXY"] = proxyUrl;
  env["HTTP_PROXY"] = proxyUrl;
  env["https_proxy"] = proxyUrl;
  env["http_proxy"] = proxyUrl;
  delete env["ALL_PROXY"];
  delete env["all_proxy"];
  const noProxy = sanitizeNoProxy(env["NO_PROXY"]);
  const lowerNoProxy = sanitizeNoProxy(env["no_proxy"]);
  if (noProxy) env["NO_PROXY"] = noProxy;
  else delete env["NO_PROXY"];
  if (lowerNoProxy) env["no_proxy"] = lowerNoProxy;
  else delete env["no_proxy"];
  env["NODE_EXTRA_CA_CERTS"] = caCertPath;
  for (const name of CONFLICTING_ENV_VARS) {
    if (name === "ANTHROPIC_API_KEY" || name === "ANTHROPIC_AUTH_TOKEN") continue;
    delete env[name];
  }
  env["ANTHROPIC_BASE_URL"] = RELAY_BASE_URL;
  env["CLAUDE_CODE_ENABLE_GATEWAY_MODEL_DISCOVERY"] = "1";
  return env;
}

// src/http-proxy/ca.ts
import { randomBytes as randomBytes3, randomUUID as randomUUID7 } from "crypto";
import {
  chmodSync as chmodSync3,
  existsSync as existsSync17,
  mkdirSync as mkdirSync12,
  readFileSync as readFileSync15,
  readdirSync as readdirSync3,
  rmSync as rmSync8,
  statSync as statSync3,
  writeFileSync as writeFileSync12
} from "fs";
import { dirname as dirname10, join as join23, resolve } from "path";
import forge from "node-forge";
var SESSION_ROOT = "http-proxy-sessions";
var OWNER_FILE = "owner.pid";
var MID_CREATION_GRACE_MS = 3e4;
function serialNumber() {
  const bytes = randomBytes3(16);
  bytes[0] &= 127;
  return bytes.toString("hex");
}
function processIsRunning(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}
function cleanupStaleHttpProxySessions(appHome = getAppHome()) {
  const root = join23(appHome, SESSION_ROOT);
  if (!existsSync17(root)) return;
  const now = Date.now();
  for (const name of readdirSync3(root)) {
    const sessionDir = join23(root, name);
    try {
      const stat = statSync3(sessionDir);
      if (!stat.isDirectory()) continue;
      const ownerPath = join23(sessionDir, OWNER_FILE);
      if (!existsSync17(ownerPath)) {
        if (now - stat.mtimeMs > MID_CREATION_GRACE_MS) {
          rmSync8(sessionDir, { recursive: true, force: true });
        }
        continue;
      }
      const pid = Number(readFileSync15(ownerPath, "utf8").trim());
      if (!Number.isSafeInteger(pid) || pid <= 0) {
        const ownerStat = statSync3(ownerPath);
        const newestMtimeMs = Math.max(stat.mtimeMs, ownerStat.mtimeMs);
        if (now - newestMtimeMs > MID_CREATION_GRACE_MS) {
          rmSync8(sessionDir, { recursive: true, force: true });
        }
        continue;
      }
      if (!processIsRunning(pid)) rmSync8(sessionDir, { recursive: true, force: true });
    } catch {
    }
  }
}
function createHttpProxyCertificates(appHome = getAppHome()) {
  cleanupStaleHttpProxySessions(appHome);
  const root = join23(appHome, SESSION_ROOT);
  mkdirSync12(root, { recursive: true, mode: 448 });
  chmodSync3(root, 448);
  const sessionDir = join23(root, randomUUID7());
  mkdirSync12(sessionDir, { mode: 448 });
  chmodSync3(sessionDir, 448);
  writeFileSync12(join23(sessionDir, OWNER_FILE), `${process.pid}
`, { mode: 384 });
  try {
    const caKeys = forge.pki.rsa.generateKeyPair(2048);
    const ca = forge.pki.createCertificate();
    ca.publicKey = caKeys.publicKey;
    ca.serialNumber = serialNumber();
    ca.validity.notBefore = new Date(Date.now() - 6e4);
    ca.validity.notAfter = new Date(Date.now() + 48 * 60 * 60 * 1e3);
    const issuer = [{ name: "commonName", value: `Relay AI session ${process.pid}` }];
    ca.setSubject(issuer);
    ca.setIssuer(issuer);
    ca.setExtensions([
      { name: "basicConstraints", cA: true, critical: true },
      { name: "keyUsage", keyCertSign: true, cRLSign: true, digitalSignature: true, critical: true },
      { name: "subjectKeyIdentifier" }
    ]);
    ca.sign(caKeys.privateKey, forge.md.sha256.create());
    const serverKeys = forge.pki.rsa.generateKeyPair(2048);
    const server = forge.pki.createCertificate();
    server.publicKey = serverKeys.publicKey;
    server.serialNumber = serialNumber();
    server.validity.notBefore = new Date(Date.now() - 6e4);
    server.validity.notAfter = new Date(Date.now() + 48 * 60 * 60 * 1e3);
    server.setSubject([{ name: "commonName", value: RELAY_SENTINEL_HOST }]);
    server.setIssuer(ca.subject.attributes);
    server.setExtensions([
      { name: "basicConstraints", cA: false, critical: true },
      { name: "keyUsage", digitalSignature: true, keyEncipherment: true, critical: true },
      { name: "extKeyUsage", serverAuth: true },
      { name: "subjectAltName", altNames: [{ type: 2, value: RELAY_SENTINEL_HOST }] },
      { name: "subjectKeyIdentifier" }
    ]);
    server.sign(caKeys.privateKey, forge.md.sha256.create());
    const caCert = forge.pki.certificateToPem(ca);
    const caCertPath = join23(sessionDir, "relay-ai-ca.pem");
    writeFileSync12(caCertPath, caCert, { encoding: "utf8", mode: 384 });
    chmodSync3(caCertPath, 384);
    let cleaned = false;
    const cleanupOnExit = () => {
      if (cleaned) return;
      cleaned = true;
      rmSync8(sessionDir, { recursive: true, force: true });
    };
    const cleanupOnSighup = () => {
      cleanupOnExit();
      process.off("SIGHUP", cleanupOnSighup);
      try {
        process.kill(process.pid, "SIGHUP");
      } catch {
        process.exit(129);
      }
    };
    const cleanup = () => {
      process.off("exit", cleanupOnExit);
      process.off("SIGHUP", cleanupOnSighup);
      cleanupOnExit();
    };
    process.once("exit", cleanupOnExit);
    process.once("SIGHUP", cleanupOnSighup);
    return {
      sessionDir,
      caCertPath,
      caCert,
      serverCert: forge.pki.certificateToPem(server),
      serverKey: forge.pki.privateKeyToPem(serverKeys.privateKey),
      cleanup
    };
  } catch (error) {
    rmSync8(sessionDir, { recursive: true, force: true });
    throw error;
  }
}
function createHttpProxyCaBundle(relayCaCertPath, additionalCaCertPath) {
  if (!additionalCaCertPath?.trim()) return relayCaCertPath;
  if (resolve(additionalCaCertPath) === resolve(relayCaCertPath)) {
    return relayCaCertPath;
  }
  const relayCa = readFileSync15(relayCaCertPath, "utf8").trimEnd();
  const additionalCa = readFileSync15(additionalCaCertPath, "utf8").trim();
  if (!additionalCa) return relayCaCertPath;
  const combinedPath = join23(dirname10(relayCaCertPath), "combined-ca.pem");
  writeFileSync12(
    combinedPath,
    `${relayCa}
${additionalCa}
`,
    { encoding: "utf8", mode: 384 }
  );
  chmodSync3(combinedPath, 384);
  return combinedPath;
}

// src/http-proxy/server.ts
import * as http2 from "http";
import * as https from "https";
import * as net from "net";
import { randomBytes as randomBytes4, timingSafeEqual } from "crypto";
import { URL as URL2 } from "url";
var ANTHROPIC_HOST = RELAY_SENTINEL_HOST;
var MAX_BODY_BYTES = 50 * 1024 * 1024;
var PROXY_USERNAME = "relay-ai";
function authorityParts(authority) {
  const match = authority.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
  if (!match) return null;
  const host = match[1].replace(/^\[|\]$/g, "");
  const port = Number(match[2] ?? 443);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65535) return null;
  return { host, port };
}
function shouldInterceptConnect(authority) {
  const target = authorityParts(authority);
  return Boolean(
    target && target.port === 443 && target.host.replace(/\.$/, "").toLowerCase() === ANTHROPIC_HOST
  );
}
function secureEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}
function isAuthorized(req, expected) {
  const header = req.headers["proxy-authorization"];
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === "string" && secureEqual(value, expected);
}
function rejectProxyRequest(res) {
  res.writeHead(407, {
    "Content-Type": "text/plain",
    "Proxy-Authenticate": 'Basic realm="Relay AI"',
    Connection: "close"
  });
  res.end("Proxy authentication required");
}
function rejectProxyConnect(socket) {
  socket.end([
    "HTTP/1.1 407 Proxy Authentication Required",
    'Proxy-Authenticate: Basic realm="Relay AI"',
    "Connection: close",
    "Content-Length: 0",
    "",
    ""
  ].join("\r\n"));
}
function readRawBody(req) {
  return new Promise((resolve2, reject2) => {
    const chunks = [];
    let size = 0;
    let settled = false;
    const fail = (error) => {
      if (settled) return;
      settled = true;
      reject2(error);
    };
    req.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        fail(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(Buffer.from(chunk));
    });
    req.once("end", () => {
      if (settled) return;
      settled = true;
      resolve2(Buffer.concat(chunks));
    });
    req.once("aborted", () => fail(new Error("Client disconnected")));
    req.once("error", fail);
  });
}
function requestHeadersWithoutProxyHeaders(req, hostOverride) {
  const headers = [];
  for (let index = 0; index < req.rawHeaders.length; index += 2) {
    const name = req.rawHeaders[index];
    if (/^proxy-(authorization|connection)$/i.test(name)) continue;
    if (hostOverride && /^host$/i.test(name)) {
      headers.push(name, hostOverride);
      continue;
    }
    headers.push(name, req.rawHeaders[index + 1] ?? "");
  }
  return headers;
}
function restoreBillingCch(headers) {
  for (let index = 0; index < headers.length; index += 2) {
    if (!/^x-anthropic-billing-header$/i.test(headers[index])) continue;
    const value = headers[index + 1] ?? "";
    if (/(?:^|;)\s*cch=/.test(value)) break;
    headers[index + 1] = `${value.replace(/;?\s*$/, "")}; cch=00000;`;
    break;
  }
  return headers;
}
function copyResponse(upstream, res) {
  res.writeHead(upstream.statusCode ?? 502, upstream.statusMessage, upstream.rawHeaders);
  upstream.once("error", (error) => res.destroy(error));
  upstream.pipe(res);
}
function forwardRawRequest(req, res, rawBody, origin, rejectUnauthorized) {
  return new Promise((resolve2) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve2();
    };
    const transport = origin.protocol === "https:" ? https : http2;
    const upstream = transport.request({
      protocol: origin.protocol,
      hostname: origin.hostname,
      port: origin.port || void 0,
      method: req.method,
      path: req.url,
      headers: restoreBillingCch(requestHeadersWithoutProxyHeaders(req, ANTHROPIC_UPSTREAM_HOST)),
      ...origin.protocol === "https:" ? { rejectUnauthorized } : {}
    }, (upstreamRes) => {
      copyResponse(upstreamRes, res);
      upstreamRes.once("end", done);
      upstreamRes.once("error", done);
    });
    res.once("close", () => {
      if (!res.writableFinished) upstream.destroy(new Error("Client disconnected"));
      done();
    });
    upstream.once("error", (error) => {
      if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
      if (!res.writableEnded) res.end(`Anthropic upstream unreachable: ${error.message}`);
      done();
    });
    upstream.end(rawBody);
  });
}
function forwardToAdapter(req, res, rawBody, adapter) {
  return new Promise((resolve2) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve2();
    };
    const sessionId = req.headers["x-claude-code-session-id"];
    const opencodeSession = req.headers[OPENCODE_SESSION_HEADER];
    const upstream = http2.request({
      hostname: "127.0.0.1",
      port: adapter.port,
      method: "POST",
      path: req.url,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(rawBody.length),
        "x-api-key": adapter.token,
        ...typeof sessionId === "string" ? { "x-claude-code-session-id": sessionId } : Array.isArray(sessionId) && sessionId[0] ? { "x-claude-code-session-id": sessionId[0] } : {},
        ...typeof opencodeSession === "string" ? { [OPENCODE_SESSION_HEADER]: opencodeSession } : Array.isArray(opencodeSession) && opencodeSession[0] ? { [OPENCODE_SESSION_HEADER]: opencodeSession[0] } : {}
      }
    }, (upstreamRes) => {
      copyResponse(upstreamRes, res);
      upstreamRes.once("end", done);
      upstreamRes.once("error", done);
    });
    res.once("close", () => {
      if (!res.writableFinished) upstream.destroy(new Error("Client disconnected"));
      done();
    });
    upstream.once("error", (error) => {
      if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
      if (!res.writableEnded) res.end(`Relay adapter unreachable: ${error.message}`);
      done();
    });
    upstream.end(rawBody);
  });
}
function fetchUpstreamModelsList(req, origin, rejectUnauthorized) {
  return new Promise((resolve2) => {
    const transport = origin.protocol === "https:" ? https : http2;
    const rawHeaders = requestHeadersWithoutProxyHeaders(req, ANTHROPIC_UPSTREAM_HOST);
    const headers = ["accept-encoding", "identity"];
    for (let i = 0; i < rawHeaders.length; i += 2) {
      const name = rawHeaders[i];
      if (/^accept-encoding$/i.test(name)) continue;
      headers.push(name, rawHeaders[i + 1] ?? "");
    }
    const upstream = transport.request({
      protocol: origin.protocol,
      hostname: origin.hostname,
      port: origin.port || void 0,
      method: "GET",
      path: req.url,
      headers,
      ...origin.protocol === "https:" ? { rejectUnauthorized } : {}
    }, (upstreamRes) => {
      const chunks = [];
      upstreamRes.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      upstreamRes.once("end", () => {
        resolve2({
          statusCode: upstreamRes.statusCode ?? 500,
          headers: upstreamRes.headers,
          body: Buffer.concat(chunks)
        });
      });
      upstreamRes.once("error", () => resolve2(null));
    });
    upstream.once("error", () => resolve2(null));
    upstream.end();
  });
}
function forwardPlainHttp(req, res) {
  let target;
  try {
    target = new URL2(req.url ?? "");
  } catch {
    res.writeHead(400, { "Content-Type": "text/plain" });
    res.end("HTTP proxy requests must use an absolute HTTP or HTTPS URL");
    return;
  }
  if (target.protocol !== "http:" && target.protocol !== "https:") {
    res.writeHead(400, { "Content-Type": "text/plain" });
    res.end("HTTP proxy requests must use an HTTP or HTTPS URL");
    return;
  }
  const transport = target.protocol === "https:" ? https : http2;
  const upstream = transport.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port || void 0,
    method: req.method,
    path: `${target.pathname}${target.search}`,
    headers: requestHeadersWithoutProxyHeaders(req)
  }, (upstreamRes) => copyResponse(upstreamRes, res));
  res.once("close", () => {
    if (!res.writableFinished) upstream.destroy(new Error("Client disconnected"));
  });
  upstream.once("error", (error) => {
    if (!res.headersSent) res.writeHead(502, { "Content-Type": "text/plain" });
    if (!res.writableEnded) res.end(`Proxy upstream unreachable: ${error.message}`);
  });
  req.pipe(upstream);
}
async function startHttpProxy(options) {
  const host = "127.0.0.1";
  const certificates = createHttpProxyCertificates();
  const routesById = /* @__PURE__ */ new Map();
  for (const route of options.routes) {
    for (const id of routeLookupIds(route.aliasId)) routesById.set(id, route);
    if (route.gatewayAliasId) {
      for (const id of routeLookupIds(route.gatewayAliasId)) routesById.set(id, route);
    }
  }
  const anthropicOrigin = new URL2(options.anthropicOrigin ?? "https://api.anthropic.com");
  if (anthropicOrigin.protocol !== "http:" && anthropicOrigin.protocol !== "https:") {
    certificates.cleanup();
    throw new Error("Anthropic origin must use HTTP or HTTPS");
  }
  let adapter = options.adapterHandle ?? null;
  try {
    if ((options.routes.length > 0 || options.pool) && !adapter) {
      adapter = await startProxyCatalog(
        options.routes,
        options.routes[0]?.aliasId ?? CLAUDE_POOL_MODEL_ID,
        options.debug,
        options.pool ? { pool: options.pool } : {}
      );
    }
  } catch (error) {
    certificates.cleanup();
    throw error;
  }
  const mitmServer = https.createServer({
    key: certificates.serverKey,
    cert: certificates.serverCert,
    minVersion: "TLSv1.2"
  }, async (req, res) => {
    let rawBody;
    try {
      rawBody = await readRawBody(req);
    } catch (error) {
      if (!res.headersSent && !res.writableEnded) {
        res.writeHead(413, { "Content-Type": "text/plain" });
        res.end(error instanceof Error ? error.message : String(error));
      }
      return;
    }
    const modelsEndpoint = anthropicModelsEndpoint(req.url);
    const hasCatalog = options.routes.length > 0 || Boolean(options.pool);
    if (req.method === "GET" && modelsEndpoint && hasCatalog) {
      if (modelsEndpoint === "list") {
        const upstreamResult = await fetchUpstreamModelsList(
          req,
          anthropicOrigin,
          options.anthropicRejectUnauthorized ?? true
        );
        const relayEntries = options.routes.filter((r) => Boolean(r.gatewayAliasId)).map((r) => formatAnthropicModelEntry(
          r.gatewayAliasId,
          r.displayName,
          r.contextWindow
        ));
        const poolDisplay = options.pool ? { id: CLAUDE_POOL_MODEL_ID, name: options.pool.displayName, contextWindow: options.pool.contextWindow } : void 0;
        const poolEntry = poolDisplay ? formatAnthropicModelEntry(poolDisplay.id, poolDisplay.name, poolDisplay.contextWindow) : void 0;
        if (poolEntry) relayEntries.push(poolEntry);
        if (upstreamResult && upstreamResult.statusCode === 200) {
          try {
            const parsed = JSON.parse(upstreamResult.body.toString("utf8"));
            if (Array.isArray(parsed.data)) {
              const existingIds = new Set(parsed.data.map((m) => String(m.id ?? "")));
              for (const entry of relayEntries) {
                if (!existingIds.has(entry.id)) {
                  parsed.data.push(entry);
                }
              }
              const responseBuffer = Buffer.from(JSON.stringify(parsed));
              const headers = { ...upstreamResult.headers };
              delete headers["content-length"];
              delete headers["content-encoding"];
              headers["content-type"] = "application/json";
              headers["content-length"] = String(responseBuffer.length);
              res.writeHead(200, headers);
              res.end(responseBuffer);
              return;
            }
          } catch {
          }
        }
        const fallbackList = formatAnthropicModelList(
          [
            ...options.routes.map((r) => ({
              id: r.gatewayAliasId ?? r.aliasId,
              name: r.displayName,
              contextWindow: r.contextWindow
            })),
            ...poolDisplay ? [poolDisplay] : []
          ]
        );
        const buffer = Buffer.from(JSON.stringify(fallbackList));
        res.writeHead(200, {
          "content-type": "application/json",
          "content-length": String(buffer.length)
        });
        res.end(buffer);
        return;
      }
      if (typeof modelsEndpoint === "object" && modelsEndpoint.id) {
        const matched = routesById.get(modelsEndpoint.id);
        if (matched) {
          const entry = formatAnthropicModelEntry(
            matched.gatewayAliasId ?? matched.aliasId,
            matched.displayName,
            matched.contextWindow
          );
          const buffer = Buffer.from(JSON.stringify(entry));
          res.writeHead(200, {
            "content-type": "application/json",
            "content-length": String(buffer.length)
          });
          res.end(buffer);
          return;
        }
        if (options.pool && routeLookupIds(modelsEndpoint.id).includes(CLAUDE_POOL_MODEL_ID)) {
          const entry = formatAnthropicModelEntry(
            CLAUDE_POOL_MODEL_ID,
            options.pool.displayName,
            options.pool.contextWindow
          );
          const buffer = Buffer.from(JSON.stringify(entry));
          res.writeHead(200, {
            "content-type": "application/json",
            "content-length": String(buffer.length)
          });
          res.end(buffer);
          return;
        }
      }
    }
    const endpoint = anthropicMessagesEndpoint(req.url);
    if (req.method === "POST" && endpoint) {
      let parsed = null;
      let route;
      try {
        parsed = JSON.parse(rawBody.toString("utf8"));
        if (typeof parsed.model === "string") route = routesById.get(parsed.model);
      } catch {
      }
      const poolModel = Boolean(options.pool && parsed && typeof parsed.model === "string" && routeLookupIds(parsed.model).includes(CLAUDE_POOL_MODEL_ID));
      if (poolModel && adapter && parsed) {
        if (endpoint === "count_tokens") {
          res.writeHead(200, {
            "Content-Type": "application/json",
            "x-relay-token-count-source": "local-estimate"
          });
          res.end(JSON.stringify({ input_tokens: estimateAnthropicInputTokens(parsed) }));
          return;
        }
        await forwardToAdapter(
          req,
          res,
          Buffer.from(JSON.stringify({ ...parsed, model: CLAUDE_POOL_MODEL_ID })),
          adapter
        );
        return;
      }
      if (route && adapter && parsed) {
        if (endpoint === "count_tokens") {
          res.writeHead(200, {
            "Content-Type": "application/json",
            "x-relay-token-count-source": "local-estimate"
          });
          res.end(JSON.stringify({ input_tokens: estimateAnthropicInputTokens(parsed) }));
          return;
        }
        const adapterBody = parsed.model === route.aliasId ? rawBody : Buffer.from(JSON.stringify({ ...parsed, model: route.aliasId }));
        await forwardToAdapter(req, res, adapterBody, adapter);
        return;
      }
    }
    await forwardRawRequest(
      req,
      res,
      rawBody,
      anthropicOrigin,
      options.anthropicRejectUnauthorized ?? true
    );
  });
  mitmServer.on("tlsClientError", () => {
  });
  const password3 = randomBytes4(32).toString("base64url");
  const expectedAuthorization = `Basic ${Buffer.from(`${PROXY_USERNAME}:${password3}`).toString("base64")}`;
  const sockets = /* @__PURE__ */ new Set();
  const proxyServer = http2.createServer((req, res) => {
    if (!isAuthorized(req, expectedAuthorization)) {
      rejectProxyRequest(res);
      return;
    }
    forwardPlainHttp(req, res);
  });
  proxyServer.on("connection", (socket) => {
    sockets.add(socket);
    socket.once("close", () => sockets.delete(socket));
  });
  proxyServer.on("connect", (req, clientSocket, head) => {
    clientSocket.on("error", () => clientSocket.destroy());
    if (!isAuthorized(req, expectedAuthorization)) {
      rejectProxyConnect(clientSocket);
      return;
    }
    if (shouldInterceptConnect(req.url ?? "")) {
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length > 0) clientSocket.unshift(head);
      mitmServer.emit("connection", clientSocket);
      return;
    }
    const target = authorityParts(req.url ?? "");
    if (!target) {
      clientSocket.end("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
      return;
    }
    const upstream = net.connect(target.port, target.host);
    let established = false;
    sockets.add(upstream);
    clientSocket.once("close", () => {
      if (!upstream.destroyed) upstream.destroy();
    });
    upstream.once("close", () => {
      sockets.delete(upstream);
      if (established && !clientSocket.destroyed) clientSocket.destroy();
    });
    upstream.once("connect", () => {
      established = true;
      clientSocket.write("HTTP/1.1 200 Connection Established\r\n\r\n");
      if (head.length > 0) upstream.write(head);
      clientSocket.pipe(upstream);
      upstream.pipe(clientSocket);
    });
    upstream.once("error", () => {
      if (clientSocket.destroyed) return;
      if (established) clientSocket.destroy();
      else clientSocket.end("HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n");
    });
  });
  try {
    await new Promise((resolve2, reject2) => {
      proxyServer.once("error", reject2);
      proxyServer.listen(0, host, () => {
        proxyServer.off("error", reject2);
        resolve2();
      });
    });
  } catch (error) {
    adapter?.close();
    certificates.cleanup();
    throw error;
  }
  const address = proxyServer.address();
  if (!address || typeof address === "string") {
    adapter?.close();
    certificates.cleanup();
    throw new Error("HTTP proxy did not bind to a TCP port");
  }
  let closed = false;
  return {
    host,
    port: address.port,
    proxyUrl: `http://${PROXY_USERNAME}:${encodeURIComponent(password3)}@${host}:${address.port}`,
    caCertPath: certificates.caCertPath,
    modelIds: [
      ...options.routes.map((route) => route.aliasId),
      ...options.pool ? [CLAUDE_POOL_MODEL_ID] : []
    ],
    close: async () => {
      if (closed) return;
      closed = true;
      for (const socket of sockets) socket.destroy();
      await new Promise((resolve2) => proxyServer.close(() => resolve2()));
      try {
        mitmServer.close();
      } catch {
      }
      adapter?.close();
      certificates.cleanup();
    }
  };
}

// src/http-proxy/index.ts
async function resolveHttpProxyRoutes(providers, favorites, selected, resolveCredential = resolveLocalProviderApiKey) {
  const requestedProviderIds = /* @__PURE__ */ new Set();
  if (selected) requestedProviderIds.add(selected.providerId);
  for (const favorite of favorites) requestedProviderIds.add(favorite.providerId);
  const allowedProviders = [];
  for (const providerId of requestedProviderIds) {
    const provider = providers.find((candidate) => candidate.id === providerId);
    if (!provider) continue;
    allowedProviders.push({
      ...provider,
      apiKey: await resolveCredential(provider) ?? ""
    });
  }
  return buildHttpProxyRoutes(allowedProviders, favorites, selected);
}
async function startConfiguredHttpProxy(options) {
  const loaded = await resolveHttpProxyRoutes(
    options.providers,
    options.favorites,
    options.selected
  );
  const handle = await startHttpProxy({ routes: loaded.routes, debug: options.debug, pool: options.pool });
  try {
    handle.caCertPath = createHttpProxyCaBundle(
      handle.caCertPath,
      options.additionalCaCertPath
    );
  } catch (error) {
    await handle.close();
    throw error;
  }
  let startingModel;
  if (options.selected) {
    const selectedModel = options.providers.find((provider) => provider.id === options.selected.providerId)?.models.find((model) => model.id === options.selected.modelId);
    const expectedId = selectedModel ? claudeCodeClientModelId(
      httpProxyModelId(options.selected.providerId, options.selected.modelId),
      claudeCodeContextWindow(selectedModel)
    ) : void 0;
    startingModel = loaded.routes.find((route) => route.aliasId === expectedId)?.aliasId;
  }
  return { handle, loaded, startingModel };
}

// src/http-proxy/launch.ts
var defaultDependencies = {
  start: startConfiguredHttpProxy,
  launch: launchClaude
};
async function launchClaudeWithHttpProxy(options, dependencies = defaultDependencies) {
  const inheritedProxy = findUnsupportedInheritedProxy(options.baseEnv);
  if (inheritedProxy) {
    throw unsupportedInheritedProxyError(inheritedProxy);
  }
  const proxy = await dependencies.start({
    providers: options.providers,
    favorites: options.favorites,
    selected: options.selected,
    debug: options.debug,
    additionalCaCertPath: options.baseEnv["NODE_EXTRA_CA_CERTS"],
    pool: options.pool
  });
  try {
    if (options.selected && !proxy.startingModel) {
      throw new Error(
        "The selected Relay model is unavailable, unsupported, or missing its provider credential."
      );
    }
    options.onProxyReady?.(proxy);
    const childEnv = buildHttpProxyChildEnv(
      options.baseEnv,
      proxy.handle.proxyUrl,
      proxy.handle.caCertPath
    );
    writeGatewayDiscoveryCache(options.baseEnv, proxy.loaded.routes, options.pool);
    const startingModel = options.startOnPool && options.pool ? claudeCodeClientModelId(CLAUDE_POOL_MODEL_ID, options.pool.contextWindow) : proxy.startingModel;
    const exitCode = await dependencies.launch(
      childEnv,
      startingModel,
      options.claudeArgs
    );
    return { exitCode, proxy };
  } finally {
    await proxy.handle.close();
  }
}

// src/cli.ts
var STARTER_CLAUDE_FLAGS = /* @__PURE__ */ new Set(["--dry-run", "--setup", "--trace", "--http-proxy", "--pool", "--with-native", "--relay-only", "--help", "-h", "--version", "-v"]);
var RELAY_LAUNCH_FLAGS = /* @__PURE__ */ new Set(["--provider", "--model"]);
function parseRelayLaunchFlag(arg, rest, index, parsed) {
  if (arg === "--provider" || arg === "--model") {
    const value = rest[index + 1];
    if (!value || value.startsWith("-")) {
      parsed.error = `Missing value for ${arg}`;
      return "error";
    }
    if (arg === "--provider") parsed.launchProvider = value;
    else parsed.launchModel = value;
    return index + 1;
  }
  if (arg.startsWith("--provider=")) {
    parsed.launchProvider = arg.slice("--provider=".length);
    return index;
  }
  if (arg.startsWith("--model=")) {
    parsed.launchModel = arg.slice("--model=".length);
    return index;
  }
  return index;
}
function tryConsumeRelayLaunchFlag(arg, rest, index, parsed) {
  if (!RELAY_LAUNCH_FLAGS.has(arg) && !arg.startsWith("--provider=") && !arg.startsWith("--model=")) {
    return null;
  }
  const next = parseRelayLaunchFlag(arg, rest, index, parsed);
  if (next === "error") return { error: true };
  return { next };
}
function consumeServerOptionValue(arg, rest, index, flag, parsed) {
  if (arg.startsWith(`${flag}=`)) {
    return { value: arg.slice(flag.length + 1), next: index };
  }
  if (arg !== flag) return null;
  const value = rest[index + 1];
  if (!value || value.startsWith("--")) {
    parsed.error = `Missing value for ${flag}`;
    return null;
  }
  return { value, next: index + 1 };
}
function applyServerProvidersOption(value, parsed) {
  const trimmed = value.trim();
  if (trimmed === "all") {
    parsed.serverProvidersMode = "all";
    parsed.serverProviderIds = void 0;
    return;
  }
  if (trimmed === "favorites") {
    parsed.serverProvidersMode = "favorites";
    parsed.serverProviderIds = void 0;
    return;
  }
  const ids = trimmed.split(",").map((id) => id.trim()).filter(Boolean);
  if (ids.length === 0) {
    parsed.error = "Missing provider ids for --providers";
    return;
  }
  parsed.serverProvidersMode = "specific";
  parsed.serverProviderIds = ids;
}
function emptyParsed(command) {
  return {
    command,
    showHelp: false,
    showVersion: false,
    dryRun: false,
    setup: false,
    trace: false,
    vertex: false,
    claudeArgs: []
  };
}
function parseArgs(args) {
  if (args.includes("--ai")) {
    return {
      ...emptyParsed("root"),
      showAi: true,
      aiInstall: args.includes("--install"),
      aiInstallForce: args.includes("--force")
    };
  }
  if (args.length === 0) return { ...emptyParsed("root"), showHelp: true };
  const [first, ...rest] = args;
  if (first === "--help" || first === "-h") {
    return { ...emptyParsed("root"), showHelp: true };
  }
  if (first === "--version" || first === "-v") {
    return { ...emptyParsed("root"), showVersion: true };
  }
  if (first === "server") {
    const parsed2 = emptyParsed("server");
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--help" || arg === "-h") parsed2.showHelp = true;
      else if (arg === "--version" || arg === "-v") parsed2.showVersion = true;
      else if (arg === "--vertex") parsed2.vertex = true;
      else if (arg === "--quick" || arg === "--saved") parsed2.serverQuick = true;
      else if (arg === "--free-only") parsed2.serverFreeOnly = true;
      else if (arg === "--no-free-only") parsed2.serverFreeOnly = false;
      else if (arg === "--mask-gateway-ids") parsed2.serverMaskGatewayIds = true;
      else if (arg === "--no-mask-gateway-ids") parsed2.serverMaskGatewayIds = false;
      else if (arg === "--listen" || arg.startsWith("--listen=")) {
        const consumed = consumeServerOptionValue(arg, rest, i, "--listen", parsed2);
        if (!consumed) return parsed2;
        if (consumed.value !== "local" && consumed.value !== "network") {
          parsed2.error = '--listen must be "local" or "network"';
          return parsed2;
        }
        parsed2.serverListenMode = consumed.value;
        i = consumed.next;
      } else if (arg === "--providers" || arg.startsWith("--providers=")) {
        const consumed = consumeServerOptionValue(arg, rest, i, "--providers", parsed2);
        if (!consumed) return parsed2;
        applyServerProvidersOption(consumed.value, parsed2);
        if (parsed2.error) return parsed2;
        i = consumed.next;
      } else if (arg === "--password" || arg.startsWith("--password=")) {
        const consumed = consumeServerOptionValue(arg, rest, i, "--password", parsed2);
        if (!consumed) return parsed2;
        parsed2.serverPassword = consumed.value;
        i = consumed.next;
      } else if (arg === "--trace") parsed2.trace = true;
      else if (!parsed2.error) parsed2.error = `Unknown server option: ${arg}`;
    }
    return parsed2;
  }
  if (first === "subagents") {
    const parsed2 = emptyParsed("models");
    parsed2.modelCatalogScope = "codex-subagents";
    for (const arg of rest) {
      if (arg === "--help" || arg === "-h") parsed2.showHelp = true;
      else if (arg === "--version" || arg === "-v") parsed2.showVersion = true;
      else if (!parsed2.error) parsed2.error = "subagents does not accept model catalog flags";
    }
    return parsed2;
  }
  if (first === "pool") {
    const parsed2 = emptyParsed("pool");
    parsed2.showHelp = rest.includes("--help") || rest.includes("-h");
    parsed2.claudeArgs = rest;
    return parsed2;
  }
  if (first === "models" || first === "favorites") {
    const parsed2 = emptyParsed("models");
    parsed2.modelCatalogScope = "global";
    for (const arg of rest) {
      if (arg === "--help" || arg === "-h") parsed2.showHelp = true;
      else if (arg === "--version" || arg === "-v") parsed2.showVersion = true;
      else if (arg === "--agy") parsed2.favoritesAgy = true;
      else if (!parsed2.error) parsed2.error = `Unknown models option: ${arg}`;
    }
    return parsed2;
  }
  if (first === "providers") {
    const parsed2 = emptyParsed("providers");
    parsed2.claudeArgs = [];
    for (const arg of rest) {
      if (arg === "--trace") parsed2.trace = true;
      else if (arg === "--help" || arg === "-h") parsed2.showHelp = true;
      else if (arg === "--version" || arg === "-v") parsed2.showVersion = true;
      else parsed2.claudeArgs.push(arg);
    }
    return parsed2;
  }
  if (first === "ui") {
    const parsed2 = emptyParsed("ui");
    for (const arg of rest) {
      if (arg === "stop" || arg === "close" || arg === "--stop") parsed2.uiAction = "stop";
      else if (arg === "--trace") parsed2.trace = true;
      else if (arg === "--server") parsed2.uiServerMode = true;
      else if (arg === "--background") parsed2.uiBackground = true;
      else if (arg === "--help" || arg === "-h") parsed2.showHelp = true;
      else if (arg === "--version" || arg === "-v") parsed2.showVersion = true;
      else if (!parsed2.error) parsed2.error = `Unknown ui option: ${arg}`;
    }
    return parsed2;
  }
  if (first === "codex-app" || first === "chatgpt") {
    const parsed2 = emptyParsed("codex-app");
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--help" || arg === "-h") {
        parsed2.showHelp = true;
        continue;
      }
      if (arg === "--version" || arg === "-v") {
        parsed2.showVersion = true;
        continue;
      }
      if (arg === "--vertex") {
        parsed2.vertex = true;
        continue;
      }
      if (arg === "--yes" || arg === "-y") {
        parsed2.assumeYes = true;
        continue;
      }
      if (arg === "--codex-usage-unlock") {
        parsed2.codexUsageUnlock = true;
        continue;
      }
      if (arg === "--with-native") {
        if (parsed2.codexLaunchMode === "relay-only") parsed2.error = "--with-native and --relay-only cannot be used together";
        parsed2.codexLaunchMode = "mixed";
        continue;
      }
      if (arg === "--pool") {
        parsed2.pool = true;
        continue;
      }
      if (arg === "--relay-only") {
        if (parsed2.codexLaunchMode === "mixed") parsed2.error = "--with-native and --relay-only cannot be used together";
        parsed2.codexLaunchMode = "relay-only";
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed2);
      if (consumed !== null) {
        if ("error" in consumed) return parsed2;
        i = consumed.next;
        continue;
      }
      parsed2.claudeArgs.push(arg);
    }
    return parsed2;
  }
  if (first === "claude-app") {
    const parsed2 = emptyParsed("claude-app");
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--help" || arg === "-h") {
        parsed2.showHelp = true;
        continue;
      }
      if (arg === "--version" || arg === "-v") {
        parsed2.showVersion = true;
        continue;
      }
      if (arg === "--pool") {
        parsed2.pool = true;
        continue;
      }
      if (arg === "--http-proxy") {
        parsed2.error = "--http-proxy is available only for relay-ai claude";
        return parsed2;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed2);
      if (consumed !== null) {
        if ("error" in consumed) return parsed2;
        i = consumed.next;
        continue;
      }
      parsed2.claudeArgs.push(arg);
    }
    return parsed2;
  }
  if (first === "codex") {
    const parsed2 = emptyParsed("codex");
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--trace") {
        parsed2.trace = true;
        continue;
      }
      if (arg === "--vertex") {
        parsed2.vertex = true;
        continue;
      }
      if (arg === "--with-native") {
        if (parsed2.codexLaunchMode === "relay-only") parsed2.error = "--with-native and --relay-only cannot be used together";
        parsed2.codexLaunchMode = "mixed";
        continue;
      }
      if (arg === "--relay-only") {
        if (parsed2.codexLaunchMode === "mixed") parsed2.error = "--with-native and --relay-only cannot be used together";
        parsed2.codexLaunchMode = "relay-only";
        continue;
      }
      if (arg === "--pool") {
        parsed2.codexPool = true;
        parsed2.pool = true;
        continue;
      }
      if (arg === "--help" || arg === "-h") {
        parsed2.showHelp = true;
        continue;
      }
      if (arg === "--version" || arg === "-v") {
        parsed2.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed2);
      if (consumed !== null) {
        if ("error" in consumed) return parsed2;
        i = consumed.next;
        continue;
      }
      parsed2.claudeArgs.push(arg);
    }
    return parsed2;
  }
  if (first === "gemini") {
    const parsed2 = emptyParsed("gemini");
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--trace") {
        parsed2.trace = true;
        continue;
      }
      if (arg === "--pool") {
        parsed2.pool = true;
        continue;
      }
      if (arg === "--help" || arg === "-h") {
        parsed2.showHelp = true;
        continue;
      }
      if (arg === "--version" || arg === "-v") {
        parsed2.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed2);
      if (consumed !== null) {
        if ("error" in consumed) return parsed2;
        i = consumed.next;
        continue;
      }
      parsed2.claudeArgs.push(arg);
    }
    return parsed2;
  }
  if (first === "agy") {
    const parsed2 = emptyParsed("agy");
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--") {
        parsed2.claudeArgs.push(...rest.slice(i + 1));
        break;
      }
      if (arg === "--trace") {
        parsed2.trace = true;
        continue;
      }
      if (arg === "--pool") {
        parsed2.pool = true;
        continue;
      }
      if (arg === "--help" || arg === "-h") {
        parsed2.showHelp = true;
        continue;
      }
      if (arg === "--version" || arg === "-v") {
        parsed2.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed2);
      if (consumed !== null) {
        if ("error" in consumed) return parsed2;
        i = consumed.next;
        continue;
      }
      parsed2.claudeArgs.push(arg);
    }
    return parsed2;
  }
  if (first === "antigravity" || first === "antigravity-ide") {
    const parsed2 = emptyParsed(first);
    for (let i = 0; i < rest.length; i += 1) {
      const arg = rest[i];
      if (arg === "--") {
        parsed2.claudeArgs.push(...rest.slice(i + 1));
        break;
      }
      if (first === "antigravity-ide" && arg === "--use-existing-profile") {
        parsed2.useExistingProfile = true;
        continue;
      }
      if (first === "antigravity-ide" && arg === "--restore") {
        parsed2.restore = true;
        continue;
      }
      if (arg === "--trace") {
        parsed2.trace = true;
        continue;
      }
      if (arg === "--pool") {
        parsed2.pool = true;
        continue;
      }
      if (arg === "--help" || arg === "-h") {
        parsed2.showHelp = true;
        continue;
      }
      if (arg === "--version" || arg === "-v") {
        parsed2.showVersion = true;
        continue;
      }
      const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed2);
      if (consumed !== null) {
        if ("error" in consumed) return parsed2;
        i = consumed.next;
        continue;
      }
      parsed2.claudeArgs.push(arg);
    }
    if (parsed2.useExistingProfile) {
      const conflicting = parsed2.claudeArgs.find(
        (a) => a === "--user-data-dir" || a.startsWith("--user-data-dir=") || a === "--extensions-dir" || a.startsWith("--extensions-dir=") || a === "--profile" || a.startsWith("--profile=")
      );
      if (conflicting) {
        parsed2.error = "--use-existing-profile cannot be combined with " + conflicting.split("=")[0];
        return parsed2;
      }
    }
    return parsed2;
  }
  if (first !== "claude") {
    return {
      ...emptyParsed("root"),
      error: first.startsWith("-") ? `Unknown root option: ${first}` : `Unknown command: ${first}`
    };
  }
  const parsed = emptyParsed("claude");
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--") {
      parsed.claudeArgs.push(...rest.slice(i + 1));
      break;
    }
    const consumed = tryConsumeRelayLaunchFlag(arg, rest, i, parsed);
    if (consumed !== null) {
      if ("error" in consumed) return parsed;
      i = consumed.next;
      continue;
    }
    if (!STARTER_CLAUDE_FLAGS.has(arg)) {
      parsed.claudeArgs.push(arg);
      continue;
    }
    if (arg === "--dry-run") parsed.dryRun = true;
    if (arg === "--setup") parsed.setup = true;
    if (arg === "--trace") parsed.trace = true;
    if (arg === "--http-proxy") parsed.httpProxy = true;
    if (arg === "--with-native" || arg === "--relay-only") {
      const mode = arg === "--with-native" ? "mixed" : "relay-only";
      if (parsed.codexLaunchMode && parsed.codexLaunchMode !== mode) parsed.error = "--with-native and --relay-only cannot be used together";
      parsed.codexLaunchMode = mode;
    }
    if (arg === "--pool") {
      parsed.claudePool = true;
      parsed.pool = true;
    }
    if (arg === "--help" || arg === "-h") parsed.showHelp = true;
    if (arg === "--version" || arg === "-v") parsed.showVersion = true;
  }
  return parsed;
}
function rootHelpText() {
  return `${pc11.bold("relay-ai")} v${VERSION}
Launch AI coding tools with OpenCode Zen / Go or local providers (Groq, Mistral,
OpenAI, Gemini, Ollama, and more).

${pc11.bold("Usage:")}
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

${pc11.bold("Root options:")}
  -h, --help       Show this help
  -v, --version    Show version
  --ai             Print the full reference for AI agents
  --ai --install   Install or upgrade the relay-ai agent skill
  --force          Reinstall the agent skill when used with --ai --install

${pc11.bold("Commands:")}
  claude      Launch Claude Code \u2014 pick a provider from your registry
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

${pc11.bold("Binary aliases:")}
  relay       Same CLI as relay-ai (shortest)
  relayai     Same CLI as relay-ai (shorter to type)

${pc11.bold("Favorites:")}
  agy, antigravity, and antigravity-ide list the selected launch model at every
  effort level it supports, then your favorites (relay-ai favorites) at three
  effort levels each: medium and the two above it. Up to ${MAX_MODEL_CATALOG} entries.

${pc11.bold("Migration:")}
  Bare relay-ai prints this help instead of launching Claude Code.
  Use relay-ai claude for the wizard and launcher.

${pc11.bold("Examples:")}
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
function claudeHelpText() {
  return `${pc11.bold("relay-ai claude")} v${VERSION}
Launch Claude Code with OpenCode Zen, Go, or local providers as the API backend.

${pc11.bold("Usage:")}
  relay-ai claude [options] [claude-flags]
  relay-ai claude --help
  relay-ai claude --version

${pc11.bold("Options:")}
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

${pc11.bold("Providers:")}
  Cloud (Zen/Go)  Requires OPENCODE_API_KEY \u2014 get one at https://opencode.ai/auth
  Registry        Configure with relay-ai providers add or import (Groq, Mistral,
                  Nvidia, DeepSeek, OpenAI, custom endpoints, etc.).

${pc11.bold("Model switching:")}
  Run relay-ai models to save favorites (max ${MAX_MODEL_CATALOG}).
  When favorites exist, launch starts a multi-route proxy and Claude Code /model
  lists your starting model plus favorites for live switching.
  With no favorites, launch uses a single model as before.

${pc11.bold("Anthropic + Relay mode:")}
  --http-proxy keeps your normal Anthropic login and models available, then adds
  only the selected model and compatible favorites. The terminal prints the exact
  /model commands for switching; Relay models are not added to Claude's built-in picker.

${pc11.bold("Note:")}
  Claude Code may save the launched model to ~/.claude/settings.json.
  Bare claude later can still show that model \u2014 reset with claude --model sonnet.

${pc11.bold("Examples:")}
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
function serverHelpText() {
  return `${pc11.bold("relay-ai server")} v${VERSION}
Run a foreground API gateway for registry providers, Zen/Go, or Vertex AI.

${pc11.bold("Usage:")}
  relay-ai server
  relay-ai server --quick
  relay-ai server --listen network --password <password>
  relay-ai server --vertex
  relay-ai server --help
  relay-ai server --version

${pc11.bold("Options:")}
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

${pc11.bold("Behavior:")}
  Default: interactive wizard for exposed providers, discovery id masking (for
  Claude Desktop / Cowork), optional favorites-only catalog, then listen mode.
  Quick mode skips prompts and uses saved settings. Any one-run option also
  starts without prompts. Non-interactive stdin uses quick mode automatically.
  Network quick mode needs --password, RELAY_AI_SERVER_PASSWORD, or a saved password.
  --vertex: Anthropic-compatible gateway to Claude on Google Vertex AI using
  local gcloud Application Default Credentials (no OpenCode API key).
  Binds to port 17645. Network mode asks for a server password.

${pc11.bold("Container / env:")}
  RELAY_AI_HOME               Config + providers directory (default: ~/.relay-ai)
  RELAY_AI_SERVER_PASSWORD    Network-mode gateway password (same as --password)
  OPENCODE_API_KEY            Zen/Go upstream key when those providers are exposed
  RELAY_AI_KEY_<PROVIDER>     Per-provider key override (e.g. RELAY_AI_KEY_GROQ)
  See docs/DOCKER.md for Docker Compose.

${pc11.bold("Vertex env:")}
  ANTHROPIC_VERTEX_PROJECT_ID or GOOGLE_CLOUD_PROJECT \u2014 your GCP project
  GOOGLE_CLOUD_LOCATION or CLOUD_ML_REGION \u2014 region (default: global)
  Optional catalog: ~/.relay-ai/vertex-models.json (see assets/vertex-models.example.json)

${pc11.bold("Endpoints:")}
  Anthropic-compatible:  ANTHROPIC_BASE_URL=http://127.0.0.1:17645/anthropic
  OpenAI-compatible:     OPENAI_BASE_URL=http://127.0.0.1:17645/openai/v1
  API key: use anything locally; use the server password in network mode.`;
}
function modelsHelpText(scope = "global") {
  if (scope === "codex-subagents") {
    return `${pc11.bold("relay-ai subagents")} v${VERSION}
Manage the separate Codex SubAgent model catalog.

${pc11.bold("Usage:")}
  relay-ai subagents
  relay-ai subagents --help
  relay-ai subagents --version

${pc11.bold("Behavior:")}
  Starts empty and is managed independently from General Favorites.
  Search all models at once or browse models by provider.
  Select one model that Codex uses for every SubAgent in mixed mode.
  The Codex SubAgent is saved to ~/.relay-ai/config.json (max ${CODEX_SUBAGENT_MODEL_CAP}).`;
  }
  return `${pc11.bold("relay-ai favorites")} v${VERSION}
Manage favorite models for mid-session switching.

${pc11.bold("Usage:")}
  relay-ai favorites
  relay-ai models
  relay-ai favorites --help
  relay-ai favorites --version
  relay-ai subagents

${pc11.bold("Behavior:")}
  Opens an interactive manager to add or remove favorites.
  Search all providers at once (paginated results) or browse one provider at a time.
  Pick from Zen, Go, or any provider in your registry.
  Global favorites are saved to ~/.relay-ai/config.json (max ${MAX_MODEL_CATALOG}).
  relay-ai subagents manages the Codex SubAgent (starts empty; does not sync with General Favorites).

${pc11.bold("How it works:")}
  Claude/Codex/Gemini/server use the global favorites list. The Codex SubAgent is a
  separate model-only catalog used when Codex mixed mode is enabled.
  Favorites appear in supported /model switch menus.
  relay-ai agy, antigravity, and antigravity-ide use the same favorites. Antigravity
  has no effort control, so each model is listed once per effort level: every level
  for the launch model, three (medium and the two above it) for favorites.

${pc11.bold("Examples:")}
  relay-ai favorites
  relay-ai claude    # switch menu active when favorites are set`;
}
function antigravityCliHelpText() {
  return `${pc11.bold("relay-ai agy")} v${VERSION}
Launch Antigravity CLI with Relay AI provider registry.

${pc11.bold("Usage:")}
  relay-ai agy [options] [agy-flags]
  relay-ai agy --help
  relay-ai agy --version

${pc11.bold("Relay options:")}
  --provider <id>    Use a specific provider (skip picker)
  --model <id>       Use a specific model (skip picker)
  --pool             Launch the shared free-model pool (requires relay-ai pool verify)
  --trace            Write debug log to ~/.relay-ai/logs/antigravity-agy-debug.log
  -h, --help         Show this help
  -v, --version      Show version

${pc11.bold("How it works:")}
  Starts a local Cloud Code gateway, points agy at it via CLOUD_CODE_URL,
  and injects Relay AI models into Antigravity's native model picker.
  All Cloud Code traffic routes through Relay \u2014 no Google Cloud Code upstream.

${pc11.bold("Examples:")}
  relay-ai agy
  relay-ai agy --provider zen --model deepseek-v4-flash-free
  relay-ai agy -p "fix this bug"`;
}
function antigravityIdeHelpText() {
  return `${pc11.bold("relay-ai antigravity-ide")} v${VERSION}
Launch Antigravity IDE with Relay AI provider registry.

${pc11.bold("Usage:")}
  relay-ai antigravity-ide [options]
  relay-ai antigravity-ide --help
  relay-ai antigravity-ide --version

${pc11.bold("Relay options:")}
  --provider <id>    Use a specific provider (skip picker)
  --model <id>       Use a specific model (skip picker)
  --pool             Launch the shared free-model pool (requires relay-ai pool verify)
  --use-existing-profile Use existing profile instead of isolated Relay profile
  --restore          Restore normal configuration if previous session crashed
  --trace            Write debug log to ~/.relay-ai/logs/antigravity-ide-debug.log
  -h, --help         Show this help
  -v, --version      Show version

${pc11.bold("How it works:")}
  Creates an isolated Relay-managed IDE profile, starts a local Cloud Code
  gateway, and injects Relay AI models into Antigravity's native picker.
  By default, the normal IDE profile is never modified. With --use-existing-profile,
  Relay temporarily applies its catalog to your normal profile and restores on exit.

${pc11.bold("Platform:")}
  macOS (Apple Silicon) \u2014 other platforms coming after testing.

${pc11.bold("Examples:")}
  relay-ai antigravity-ide
  relay-ai antigravity-ide --provider zen --model deepseek-v4-flash-free`;
}
function antigravityAppHelpText() {
  return `${pc11.bold("relay-ai antigravity")} v${VERSION}
Launch Antigravity with Relay AI provider registry.

${pc11.bold("Usage:")}
  relay-ai antigravity [options]
  relay-ai antigravity --help
  relay-ai antigravity --version

${pc11.bold("Relay options:")}
  --provider <id>    Use a specific provider (skip picker)
  --model <id>       Use a specific model (skip picker)
  --pool             Launch the shared free-model pool (requires relay-ai pool verify)
  --trace            Write debug log to ~/.relay-ai/logs/antigravity-app-debug.log
  -h, --help         Show this help
  -v, --version      Show version

${pc11.bold("How it works:")}
  Creates an isolated Relay-managed Antigravity profile, starts a local Cloud
  Code gateway, and injects Relay AI models into Antigravity's native picker.
  The normal Antigravity profile is never modified.

${pc11.bold("Favorites:")}
  Lists the selected launch model at every effort level it supports, then your
  favorites (relay-ai favorites) at three effort levels each. Up to ${MAX_MODEL_CATALOG} entries.

${pc11.bold("Platform:")}
  macOS (Apple Silicon) \u2014 other platforms coming after testing.

${pc11.bold("Examples:")}
  relay-ai antigravity
  relay-ai antigravity --provider zen --model deepseek-v4-flash-free`;
}
function printHelp(text7) {
  console.log(`
${text7}
`);
}
async function launchClaudeViaCatalog(catalogRoutes, startingRoute, contextWindow, trace, claudeArgs, autoPool) {
  let proxyHandle;
  try {
    proxyHandle = await startProxyCatalog(
      catalogRoutes,
      startingRoute.aliasId,
      trace,
      autoPool ? { pool: { runtime: autoPool.runtime, displayName: autoPool.displayName, contextWindow: autoPool.contextWindow } } : {}
    );
    const catalogSize = catalogRoutes.length + (autoPool ? 1 : 0);
    p16.log.info(
      `Switch menu active \u2014 proxy on port ${proxyHandle.port} ` + pc11.dim(`(${catalogSize} model${catalogSize !== 1 ? "s" : ""} in /model)`)
    );
  } catch (err) {
    p16.log.error(`Failed to start proxy: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
  const childEnv = buildChildEnv(
    `http://127.0.0.1:${proxyHandle.port}`,
    startingRoute.aliasId,
    proxyHandle.token,
    proxyHandle.port,
    contextWindow,
    true
  );
  const debugLogPath = prepareClaudeTraceLog();
  const traceArgs = trace ? ["--debug-file", debugLogPath] : [];
  if (trace) p16.log.info(`Debug log: ${debugLogPath}`);
  const exitCode = await launchClaude(
    childEnv,
    claudeCodeClientModelId(startingRoute.aliasId, contextWindow),
    [...traceArgs, ...claudeArgs]
  );
  proxyHandle.close();
  if (trace) printTraceLog(debugLogPath);
  return exitCode;
}
async function runModelsCommand(opts = {}) {
  const scope = opts.scope ?? "global";
  const maxFavorites = scope === "codex-subagents" ? CODEX_SUBAGENT_MODEL_CAP : MAX_MODEL_CATALOG;
  const scopeName = scope === "codex-subagents" ? "Codex SubAgent" : "Favorite Models";
  const subagentScope = scope === "codex-subagents";
  const listLabel = subagentScope ? "Codex SubAgent" : "favorites";
  const listItemLabel = subagentScope ? "Codex SubAgent model" : "favorite";
  const configKey = scope === "codex-subagents" ? "codexSubagentModels" : "favoriteModels";
  relayIntro(scopeName);
  const spinner11 = p16.spinner();
  spinner11.start("Loading providers...");
  const catalog = await fetchProviderCatalog();
  spinner11.stop("");
  const pickedProviders = providersForPicker(catalog);
  const allProviders = scope === "codex-subagents" ? providersForCodexSubagents(pickedProviders) : pickedProviders;
  const favoriteProviders = allProviders.map((provider) => ({
    ...provider,
    name: favoriteProviderDisplayName(provider)
  }));
  if (favoriteProviders.length === 0) {
    p16.log.warn("No providers found.");
    p16.log.info(`${pc11.dim("OpenCode Zen/Go is always available. Add providers with ")}${pc11.cyan("relay-ai providers")}${pc11.dim(".")}`);
    relayOutro("Done");
    return 0;
  }
  const modelLookup = /* @__PURE__ */ new Map();
  for (const ap of favoriteProviders) {
    for (const m of ap.models) {
      modelLookup.set(`${ap.id}:${m.id}`, { modelName: m.name || m.id, providerName: ap.name });
    }
  }
  const prefs = loadPreferences();
  let favorites = scope === "codex-subagents" ? prefs.codexSubagentModels ?? [] : prefs.favoriteModels ?? [];
  let favoritesDirty = false;
  while (true) {
    const options = [];
    for (let i = 0; i < favorites.length; i++) {
      const fav = favorites[i];
      const entry = modelLookup.get(`${fav.providerId}:${fav.modelId}`);
      const label = entry ? `${fmtEnabledStar(true)} ${fmtModel(entry.modelName)} ${pc11.dim(`(${entry.providerName})`)}` : pc11.dim(`\u2605 ${fav.modelId} \u2014 provider gone`);
      options.push({ value: `fav-${i}`, label, hint: "select to remove" });
    }
    const atCap = favorites.length >= maxFavorites;
    options.push({
      value: "__add__",
      label: atCap ? pc11.dim(`+ Add a model \u2192 (limit of ${maxFavorites} reached)`) : pc11.cyan("+ Add a model \u2192"),
      hint: atCap ? `Remove a ${listItemLabel} first to make room` : `${allProviders.length} provider${allProviders.length !== 1 ? "s" : ""} available`
    });
    options.push({ value: "__done__", label: "Done", hint: "" });
    const header = favorites.length === 0 ? `${scopeName} (0/${maxFavorites})` : `${scopeName} (${favorites.length}/${maxFavorites}) \u2014 select to remove`;
    const choice = await p16.select({
      message: header,
      options,
      initialValue: "__done__"
    });
    if (p16.isCancel(choice) || choice === "__done__") break;
    if (choice === "__add__") {
      if (atCap) {
        p16.log.warn(`Limit of ${maxFavorites} ${subagentScope ? "Codex SubAgent" : "favorites"} reached \u2014 remove one first.`);
        continue;
      }
      const globalCount = buildGlobalFavoriteIndex(favoriteProviders).length;
      const addPath = await p16.select({
        message: subagentScope ? "Add a Codex SubAgent model" : "Add a favorite",
        options: [
          {
            value: "global",
            label: pc11.cyan(subagentScope ? "Search all models" : "Search all providers"),
            hint: `${globalCount} models \xB7 ${favoriteProviders.length} provider${favoriteProviders.length !== 1 ? "s" : ""}`
          },
          {
            value: "free",
            label: pc11.cyan("Search free models"),
            hint: `${buildGlobalFavoriteIndex(favoriteProviders).filter((e) => e.model.isFree || e.model.freeStatus === "verified_free" || e.model.freeStatus === "free_provider").length} free/free-access models`
          },
          {
            value: "provider",
            label: pc11.cyan("Browse by provider \u2192"),
            hint: "Pick one provider first"
          }
        ]
      });
      if (p16.isCancel(addPath)) continue;
      let provider;
      let browsedMultiple = [];
      if (addPath === "global") {
        const globalPick = await pickGlobalFavoriteModel(favoriteProviders, favorites, { listLabel });
        if (globalPick === null) continue;
        if (globalPick !== ADD_BY_PROVIDER) {
          provider = favoriteProviders.find((ap) => ap.id === globalPick.providerId);
          browsedMultiple = [globalPick.model];
        }
      }
      if (addPath === "free") {
        const globalPick = await pickGlobalFavoriteModel(favoriteProviders, favorites, { freeOnly: true, listLabel });
        if (globalPick === null) continue;
        if (globalPick !== ADD_BY_PROVIDER) {
          provider = favoriteProviders.find((ap) => ap.id === globalPick.providerId);
          browsedMultiple = [globalPick.model];
        }
      }
      if (browsedMultiple.length === 0) {
        let currentInitialProvider = void 0;
        while (true) {
          const providerOptions = favoriteProviders.map((ap) => providerSelectOption(ap));
          const pickedProviderId = await p16.select({
            message: "Which provider?",
            options: providerOptions,
            initialValue: currentInitialProvider
          });
          if (p16.isCancel(pickedProviderId)) break;
          provider = favoriteProviders.find((ap) => ap.id === pickedProviderId);
          let modelsToPick = provider.models;
          if (provider.models.length > MODEL_SEARCH_THRESHOLD) {
            const searchInput = await p16.text({
              message: `Search ${provider.name} models (${provider.models.length} available):`,
              placeholder: "e.g. flash 3.6, claude, llama"
            });
            if (p16.isCancel(searchInput)) {
              currentInitialProvider = provider.id;
              continue;
            }
            modelsToPick = filterModelsBySearch(provider.models, String(searchInput));
            if (modelsToPick.length === 0) {
              p16.log.warn("No models match \u2014 try a different search");
              currentInitialProvider = provider.id;
              continue;
            }
          }
          const options2 = modelsToPick.map((m) => {
            const favorited = isFavorite(favorites, { providerId: provider.id, modelId: m.id });
            const label = formatCodexModelLabel(m);
            return {
              value: m.id,
              label: fmtModel(label, m.id),
              hint: favorited ? pc11.yellow(`\u2605 already in ${listLabel}`) : ""
            };
          });
          const pickedModelIds = await p16.multiselect({
            message: `Select models to add from ${provider.name} ${pc11.dim("(Space to select, Enter to confirm)")}`,
            options: options2,
            required: false
          });
          if (p16.isCancel(pickedModelIds)) {
            currentInitialProvider = provider.id;
            continue;
          }
          if (pickedModelIds.length === 0) {
            currentInitialProvider = provider.id;
            continue;
          }
          browsedMultiple = modelsToPick.filter((m) => pickedModelIds.includes(m.id));
          break;
        }
        if (browsedMultiple.length === 0) continue;
      }
      const addedModels = [];
      let duplicateCount = 0;
      let limitReached = false;
      for (const model of browsedMultiple) {
        const fav = { providerId: provider.id, modelId: model.id };
        const result = addFavorite(favorites, fav, maxFavorites);
        if (!result.ok) {
          if (result.reason === "duplicate") {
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
          p16.log.success(`Added ${modelName} (${provider.name}) to ${listLabel}.`);
        } else {
          p16.log.success(`Added ${addedModels.length} models from ${provider.name} to ${listLabel}.`);
        }
      }
      if (duplicateCount > 0) {
        p16.log.warn(`${duplicateCount} selected model(s) were already in ${listLabel}.`);
      }
      if (limitReached) {
        p16.log.warn(`Limit of ${maxFavorites} ${subagentScope ? "Codex SubAgent" : "favorites"} reached \u2014 some selected models could not be added.`);
      }
    } else if (choice.startsWith("fav-")) {
      const idx = parseInt(choice.slice(4), 10);
      const fav = favorites[idx];
      const entry = modelLookup.get(`${fav.providerId}:${fav.modelId}`);
      const label = entry ? `${entry.modelName} (${entry.providerName})` : fav.modelId;
      const confirmed = await p16.confirm({ message: `Remove ${label} from ${listLabel}?` });
      if (p16.isCancel(confirmed) || !confirmed) continue;
      favorites = removeFavorite(favorites, fav);
      favoritesDirty = true;
      p16.log.success(`Removed ${label} from ${listLabel}.`);
    }
  }
  if (favoritesDirty) {
    savePreferences({ [configKey]: favorites });
  }
  const summary = subagentScope ? favorites.length === 0 ? "No Codex SubAgent configured" : `${favorites.length} Codex SubAgent model${favorites.length !== 1 ? "s" : ""} saved` : favorites.length === 0 ? "No favorites saved" : `${favorites.length} favorite${favorites.length !== 1 ? "s" : ""} saved`;
  relayOutro(
    summary,
    favorites.length === 0 ? pc11.dim("Launch uses single-model mode") : subagentScope ? pc11.cyan("Codex will use this model for every Relay SubAgent") : pc11.cyan("/model menu ready on next launch")
  );
  return 0;
}
async function runClaudeCommand(parsed) {
  const { dryRun, setup, trace, httpProxy, launchProvider, launchModel, codexLaunchMode } = parsed;
  const claudeArgs = normalizeClaudeAgentArgs(parsed.claudeArgs);
  const agentStdout = wantsCleanAgentStdout("claude", claudeArgs);
  setAgentStdoutMode(agentStdout);
  const claudePath = findClaudeBinary();
  if (!claudePath) {
    console.error(pc11.red("\nError: claude binary not found on PATH.\n"));
    console.error("Install Claude Code:");
    console.error("  npm install -g @anthropic-ai/claude-code\n");
    return 1;
  }
  const claudePoolWithNative = Boolean(parsed.claudePool && (httpProxy || codexLaunchMode === "mixed"));
  if (parsed.claudePool && !claudePoolWithNative) {
    const pool = parseFreePool(loadPreferences().freePool);
    if (pool.members.length === 0) {
      console.error(pc11.red("No free pool members. Add one with: relay-ai pool add <provider-account> <model>"));
      return 1;
    }
    const fresh = pool.receipts.filter((receipt) => receiptInForce(receipt, Date.now()));
    if (fresh.length === 0) {
      console.error(pc11.red("No verified free pool members. Run: relay-ai pool verify"));
      return 1;
    }
    const entry = poolCatalogEntry(pool, pool.receipts, "claude");
    if (!entry) {
      console.error(pc11.red("No verified free pool member is currently Claude-compatible. Run: relay-ai pool verify"));
      return 1;
    }
    if (dryRun) {
      console.log("Free pool mode: " + pool.members.length + " member(s), " + fresh.length + " verified receipt(s).");
      console.log("Would launch Claude Code against " + entry.id + " with a " + entry.context_window + "-token window.");
      return 0;
    }
    let poolSession;
    try {
      poolSession = acquireClaudePoolSessionLock();
    } catch (err) {
      console.error(pc11.red("Could not reserve this Claude pool session: " + (err instanceof Error ? err.message : String(err))));
      return 1;
    }
    if (!poolSession.ok) {
      if (poolSession.reason === "unreadable") {
        console.error(pc11.red("The Claude pool session lock is unreadable. Remove " + getClaudePoolSessionLockPath() + " and retry."));
      } else {
        console.error(pc11.yellow("Another relay-ai claude --pool session is running (pid " + poolSession.pid + ")."));
      }
      return 1;
    }
    try {
      let providers;
      try {
        providers = await fetchProviderCatalog();
      } catch (err) {
        console.error(pc11.red(String(err instanceof Error ? err.message : err)));
        return 1;
      }
      const health = new PoolHealthStore();
      await warnDisabledPoolMembers(providers, pool, health);
      const runtime = new ClaudePoolRuntime(pool, (body, signal, sessionId, onSkip) => prepareClaudePoolRoutes({
        pool,
        providers,
        receipts: pool.receipts,
        body,
        signal,
        sessionId,
        health,
        onSkip
      }));
      let handle;
      try {
        handle = await startProxyCatalog([], CLAUDE_POOL_MODEL_ID, trace, {
          pool: { runtime, displayName: entry.display_name, contextWindow: entry.context_window }
        });
      } catch (err) {
        p16.log.error("Failed to start free pool proxy: " + (err instanceof Error ? err.message : String(err)));
        return 1;
      }
      try {
        const childEnv2 = buildChildEnv(
          "http://127.0.0.1:" + handle.port,
          CLAUDE_POOL_MODEL_ID,
          handle.token,
          handle.port,
          entry.context_window,
          true
        );
        const debugLogPath2 = prepareClaudeTraceLog();
        const traceArgs2 = trace ? ["--debug-file", debugLogPath2] : [];
        if (trace) p16.log.info("Debug log: " + debugLogPath2);
        if (!agentStdout) {
          p16.log.info("Free pool mode - " + pool.members.length + " member(s), " + fresh.length + " verified receipt(s).");
          p16.log.info("Proxy on port " + handle.port);
        }
        const exitCode2 = await launchClaude(
          childEnv2,
          claudeCodeClientModelId(CLAUDE_POOL_MODEL_ID, entry.context_window),
          [...traceArgs2, ...claudeArgs]
        );
        if (trace) printTraceLog(debugLogPath2);
        return exitCode2;
      } finally {
        handle.close();
      }
    } finally {
      poolSession.release();
    }
  }
  const prefs = dryRun ? {} : loadPreferences();
  const conflicts = detectConflicts();
  let favorites = dryRun ? [] : prefs.favoriteModels ?? [];
  const httpProxyOnly = Boolean(httpProxy && !launchProvider && !launchModel || claudePoolWithNative);
  const launchPlan = httpProxyOnly ? { skip: true, target: null } : planLaunchWizard({
    explicit: { providerId: launchProvider, modelId: launchModel },
    childArgs: claudeArgs,
    agent: "claude",
    prefs
  });
  if (launchPlan.error) {
    console.error(pc11.red(`
Error: ${launchPlan.error}
`));
    return 1;
  }
  let switchMenuActive = favorites.length > 0 && !launchPlan.skip;
  if (!launchAllowsNonTty(launchPlan, httpProxyOnly) && !process.stdin.isTTY) {
    console.error(
      pc11.red(
        "relay-ai claude requires an interactive terminal (or use --provider and --model for non-interactive launch)."
      )
    );
    return 1;
  }
  if (!agentStdout) relayIntro("Claude Code");
  if (setup && !dryRun && !agentStdout) {
    p16.log.info("Provider setup now lives in relay-ai providers \u2014 opening that next is recommended.");
  }
  if (!httpProxyOnly && !dryRun && await needsFirstRunSetup()) {
    const firstRun = await runFirstRunWizard(trace);
    if (firstRun === "cancel") return 0;
  }
  let catalog;
  if (agentStdout) {
    try {
      catalog = await fetchProviderCatalog();
    } catch (err) {
      console.error(pc11.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
  } else {
    const catalogSpinner = p16.spinner();
    catalogSpinner.start("Loading your providers...");
    try {
      catalog = await fetchProviderCatalog();
    } catch (err) {
      catalogSpinner.stop("");
      console.error(pc11.red(String(err instanceof Error ? err.message : err)));
      return 1;
    }
    catalogSpinner.stop("");
  }
  const allProviders = providersForTarget(providersForPicker(catalog), "claude");
  if (allProviders.length === 0 && !httpProxyOnly) {
    p16.log.warn("No providers available.");
    p16.log.info(pc11.dim("Run relay-ai providers add or import to get started."));
    return 0;
  }
  const autoPool = dryRun || parsed.claudePool && !claudePoolWithNative ? void 0 : prepareClaudeAutoPool(prefs, catalog, Date.now(), { force: claudePoolWithNative });
  if (autoPool) await warnDisabledPoolMembers(catalog, autoPool.pool);
  if (autoPool) switchMenuActive = true;
  const runTransparentProxy = async (selected, startOnPool = false) => {
    if (startOnPool && !autoPool) {
      console.error(pc11.red("No verified free pool member is currently Claude-compatible. Run: relay-ai pool verify"));
      return 1;
    }
    if (dryRun) {
      console.log("");
      console.log(pc11.bold(pc11.cyan("  DRY RUN \u2014 would keep Anthropic and add Relay models:")));
      console.log("");
      console.log(`  ${pc11.bold("Anthropic:")} normal Claude Code login and models`);
      console.log(`  ${pc11.bold("Selected:")}  ${startOnPool ? autoPool.displayName : selected ? `${selected.providerId} / ${selected.modelId}` : "(none)"}`);
      console.log(`  ${pc11.bold("Favorites:")} ${favorites.length} saved`);
      console.log("");
      console.log(pc11.dim("  (dry run complete \u2014 Claude Code was NOT launched)"));
      console.log("");
      return 0;
    }
    const debugLogPath2 = prepareClaudeTraceLog();
    const traceArgs2 = trace ? ["--debug-file", debugLogPath2] : [];
    if (trace && !agentStdout) p16.log.info(`Debug log: ${debugLogPath2}`);
    try {
      const result = await launchClaudeWithHttpProxy({
        providers: catalog,
        favorites,
        selected,
        baseEnv: process.env,
        claudeArgs: [...traceArgs2, ...claudeArgs],
        debug: trace,
        pool: autoPool ? { runtime: autoPool.runtime, displayName: autoPool.displayName, contextWindow: autoPool.contextWindow } : void 0,
        startOnPool,
        onProxyReady: (proxy) => {
          if (agentStdout) return;
          const count = proxy.handle.modelIds.length;
          p16.log.info(
            count === 0 ? "Secure Anthropic passthrough ready; no compatible Relay models were added." : `Secure Anthropic passthrough ready with ${count} Relay model${count === 1 ? "" : "s"}.`
          );
          for (const modelId of proxy.handle.modelIds) p16.log.message(pc11.dim(`  /model ${modelId}`));
        }
      });
      if (!agentStdout && result.proxy.loaded.unavailable.length > 0) {
        p16.log.warn(
          `${result.proxy.loaded.unavailable.length} favorite${result.proxy.loaded.unavailable.length === 1 ? "" : "s"} unavailable or missing credentials.`
        );
      }
      if (!agentStdout && result.proxy.loaded.unsupported.length > 0) {
        p16.log.warn(
          `${result.proxy.loaded.unsupported.length} incompatible favorite${result.proxy.loaded.unsupported.length === 1 ? "" : "s"} skipped.`
        );
      }
      if (trace) printTraceLog(debugLogPath2);
      return result.exitCode;
    } catch (error) {
      p16.log.error(
        `Could not start secure Anthropic + Relay mode: ${error instanceof Error ? error.message : String(error)}`
      );
      return 1;
    }
  };
  if (httpProxyOnly) return runTransparentProxy(void 0, claudePoolWithNative);
  let launchMode = httpProxy ? "mixed" : codexLaunchMode ?? "relay-only";
  if (!httpProxy && !launchPlan.skip && codexLaunchMode === void 0) {
    const picked = await pickLaunchMode("Claude");
    if (!picked) return 0;
    launchMode = picked;
    if (!dryRun) savePreferences({ lastClaudeTransparentMode: picked === "mixed" });
  }
  const providerOptions = allProviders.map((lp) => providerSelectOption(lp));
  if (favorites.length > 0) {
    providerOptions.unshift({
      value: "__favorites__",
      label: "\u2B50 Favorites Catalog",
      hint: `${favorites.length} saved favorites`
    });
  }
  if (autoPool) {
    providerOptions.splice(favorites.length > 0 ? 1 : 0, 0, {
      value: "__pool__",
      label: "\u{1F3CA} Relay Free Pool",
      hint: "experimental \xB7 starts on the pool, falls back across your free models"
    });
  }
  const initialProvider = prefs.lastProvider && providerOptions.some((o) => o.value === prefs.lastProvider) ? prefs.lastProvider : providerOptions[0].value;
  let activeProvider;
  let selectedModel;
  if (launchPlan.skip && launchPlan.target) {
    const resolved = findProviderAndModel(allProviders, launchPlan.target);
    if (!resolved) {
      p16.log.error(
        `Provider/model not found: ${launchPlan.target.providerId} / ${launchPlan.target.modelId}`
      );
      return 1;
    }
    activeProvider = resolved.provider;
    selectedModel = resolved.model;
    if (!agentStdout) {
      p16.log.step(`Using ${selectedModel.customDisplayName || selectedModel.name || selectedModel.id} (${activeProvider.name})`);
    }
    if (!dryRun) recordLaunchSelection("claude", activeProvider.id, selectedModel.id, prefs);
  } else {
    let currentInitialProvider = initialProvider;
    while (true) {
      const chosen = await p16.select({
        message: "Which provider?",
        options: providerOptions,
        initialValue: currentInitialProvider
      });
      if (p16.isCancel(chosen)) {
        p16.cancel("Cancelled.");
        return 0;
      }
      const providerChoice = chosen;
      if (providerChoice === "__pool__" && autoPool) {
        if (launchMode === "mixed") {
          return runTransparentProxy(void 0, true);
        }
        const resolvePoolFavorite = makeRouteResolver(catalog.length > 0 ? catalog : null);
        const favoriteRoutes = favorites.map((fav) => resolvePoolFavorite(fav.providerId, fav.modelId)).filter((route) => route !== void 0).slice(0, MAX_MODEL_CATALOG - 1);
        if (dryRun) {
          console.log("");
          console.log(pc11.bold(pc11.cyan("  DRY RUN \u2014 would execute (Relay Free Pool start):")));
          console.log("");
          console.log(`  ${pc11.bold("Starting model:")} ${autoPool.displayName}`);
          console.log(`  ${pc11.bold("/model catalog:")} ${favoriteRoutes.length + 1} model(s)`);
          console.log("");
          console.log(pc11.dim("  (dry run complete \u2014 Claude Code was NOT launched)"));
          console.log("");
          return 0;
        }
        return launchClaudeViaCatalog(
          favoriteRoutes,
          { aliasId: CLAUDE_POOL_MODEL_ID },
          autoPool.contextWindow,
          trace,
          claudeArgs,
          autoPool
        );
      }
      if (providerChoice === "__favorites__") {
        const favStart = await pickFavoriteStartModel(
          allProviders,
          favorites,
          "claude",
          prefs,
          async () => {
            const fresh = providersForTarget(providersForPicker(await fetchProviderCatalog()), "claude");
            for (const lp of allProviders) {
              const loaded = fresh.find((f) => f.id === lp.id);
              if (loaded) lp.models = loaded.models;
            }
          }
        );
        if (favStart === "back") {
          currentInitialProvider = "__favorites__";
          continue;
        }
        if (!favStart) {
          p16.log.warn("No saved favorites are currently available.");
          return 0;
        }
        activeProvider = favStart.provider;
        selectedModel = favStart.model;
        if (!dryRun) recordLaunchSelection("claude", activeProvider.id, selectedModel.id, prefs);
        break;
      } else {
        activeProvider = allProviders.find((lp) => lp.id === providerChoice);
        const pickerProvider = activeProvider;
        const pickedModelResult = await pickLocalModel(activeProvider, conflicts, prefs, pickerRefresh(pickerProvider, async () => providersForTarget(providersForPicker(await fetchProviderCatalog()), "claude").find((lp) => lp.id === pickerProvider.id)));
        if (pickedModelResult === "back") {
          currentInitialProvider = activeProvider.id;
          continue;
        }
        if (!pickedModelResult) return 0;
        selectedModel = pickedModelResult;
        if (!dryRun) recordLaunchSelection("claude", activeProvider.id, selectedModel.id, prefs);
        break;
      }
    }
  }
  if (activeProvider.launchAllModels) {
    favorites = activeProvider.models.map((model) => ({ providerId: activeProvider.id, modelId: model.id }));
    switchMenuActive = true;
  }
  let useHttpProxy = Boolean(httpProxy);
  if (!httpProxy && launchMode === "mixed") {
    if (supportsClaudeTransparentMode(selectedModel)) {
      useHttpProxy = true;
    } else {
      p16.log.info(`${selectedModel.customDisplayName || selectedModel.name || selectedModel.id} can't run alongside your normal Claude models, so this launch uses Relay models only.`);
    }
  }
  if (useHttpProxy) {
    return runTransparentProxy({
      providerId: activeProvider.id,
      modelId: selectedModel.id
    });
  }
  const claudeContextWindow = claudeCodeContextWindow(selectedModel);
  const localProviders = catalog.length > 0 ? catalog : null;
  if (switchMenuActive) {
    const resolveRoute = makeRouteResolver(
      localProviders
    );
    const startingRoute = resolveRoute(activeProvider.id, selectedModel.id) ?? null;
    if (!startingRoute) {
      p16.log.error("Could not resolve a proxy route for the selected model.");
      return 1;
    }
    const { routes: catalogRoutes, droppedFavorites } = buildCatalogRoutes(startingRoute, favorites, resolveRoute);
    if (droppedFavorites.length > 0) {
      p16.log.warn(
        `Skipping ${droppedFavorites.length} favorite${droppedFavorites.length === 1 ? "" : "s"} that are no longer available in /model`
      );
    }
    if (dryRun) {
      const endpoint = selectedModel.baseUrl ?? selectedModel.completionsUrl ?? "(unknown)";
      console.log("");
      console.log(pc11.bold(pc11.cyan("  DRY RUN \u2014 would execute (switch-menu mode):")));
      console.log("");
      console.log(`  ${pc11.bold("Provider:")}      ${activeProvider.name}`);
      console.log(`  ${pc11.bold("Starting model:")} ${selectedModel.id}`);
      console.log(`  ${pc11.bold("Endpoint:")}      ${endpoint}`);
      console.log(`  ${pc11.bold("/model catalog:")} ${catalogRoutes.length} model(s)`);
      catalogRoutes.forEach((r) => console.log(`    ${pc11.dim(r.displayName)}`));
      console.log("");
      console.log(pc11.dim("  (dry run complete \u2014 Claude Code was NOT launched)"));
      console.log("");
      return 0;
    }
    return launchClaudeViaCatalog(
      catalogRoutes,
      startingRoute,
      claudeContextWindow,
      trace,
      claudeArgs,
      autoPool
    );
  }
  if (dryRun) {
    const formatDesc = selectedModel.modelFormat === "anthropic" ? "direct passthrough" : "via SDK adapter proxy";
    const endpoint = selectedModel.modelFormat === "anthropic" ? selectedModel.baseUrl ?? "(unknown)" : selectedModel.npm ?? "SDK";
    console.log("");
    console.log(pc11.bold(pc11.cyan("  DRY RUN \u2014 would execute:")));
    console.log("");
    console.log(`  ${pc11.bold("Provider:")}  ${activeProvider.name}`);
    console.log(`  ${pc11.bold("Model:")}     ${selectedModel.id}`);
    console.log(`  ${pc11.bold("Format:")}    ${selectedModel.modelFormat} (${formatDesc})`);
    console.log(`  ${pc11.bold(selectedModel.modelFormat === "anthropic" ? "Endpoint:" : "SDK npm:")} ${endpoint}`);
    console.log(`  ${pc11.bold("Key:")}       ${activeProvider.name} provider key`);
    console.log("");
    console.log(pc11.dim("  (dry run complete \u2014 Claude Code was NOT launched)"));
    console.log("");
    return 0;
  }
  const launchApiKey = await resolveLocalProviderApiKey(activeProvider);
  if (!launchApiKey?.trim()) {
    p16.log.error(
      `No credential found for ${activeProvider.name}. Add a key with relay-ai providers or set OPENCODE_API_KEY.`
    );
    return 1;
  }
  let proxyHandle = null;
  let childEnv;
  let launchClaudeModelId = claudeCodeClientModelId(selectedModel.id, claudeContextWindow);
  const isAntigravityOAuth = isProviderKind(activeProvider.id, "antigravity") && activeProvider.authType === "oauth";
  const isOAuthAnthropic = selectedModel.modelFormat === "anthropic" && activeProvider.authType === "oauth" && !isAntigravityOAuth;
  const poolStartRoute = autoPool ? localModelToRoute(activeProvider, selectedModel) : null;
  if (autoPool && !poolStartRoute) {
    p16.log.warn("Relay Free Pool skipped for this launch: the selected model has no proxy route.");
  }
  if (autoPool && poolStartRoute) {
    try {
      proxyHandle = await startProxyCatalog([poolStartRoute], poolStartRoute.aliasId, trace, {
        pool: { runtime: autoPool.runtime, displayName: autoPool.displayName, contextWindow: autoPool.contextWindow }
      });
      if (!isAgentStdoutMode()) {
        p16.log.info(`Relay Free Pool added to the catalog (proxy port ${proxyHandle.port}).`);
      }
    } catch (err) {
      p16.log.error(`Failed to start catalog proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    launchClaudeModelId = poolStartRoute.aliasId;
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      poolStartRoute.aliasId,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow,
      true
    );
  } else if (isAntigravityOAuth) {
    try {
      proxyHandle = await startProxy(
        ANTIGRAVITY_BASE_URLS[0],
        selectedModel.id,
        trace,
        claudeContextWindow,
        {
          providerId: activeProvider.id,
          authType: "oauth",
          providerData: activeProvider.providerData,
          modelFormat: "cloud-code"
        },
        launchApiKey
      );
      if (!isAgentStdoutMode()) p16.log.info(`Cloud Code proxy started on port ${proxyHandle.port}`);
    } catch (err) {
      p16.log.error(`Failed to start Cloud Code proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow
    );
  } else if (isOAuthAnthropic) {
    try {
      proxyHandle = await startProxy(
        selectedModel.baseUrl ?? "https://api.anthropic.com",
        selectedModel.id,
        trace,
        claudeContextWindow,
        {
          providerId: activeProvider.id,
          authType: "oauth",
          oauthAccountId: activeProvider.oauthAccountId,
          providerData: activeProvider.providerData,
          modelFormat: "anthropic"
        },
        launchApiKey
      );
      if (!isAgentStdoutMode()) p16.log.info(`OAuth proxy started on port ${proxyHandle.port}`);
    } catch (err) {
      p16.log.error(`Failed to start OAuth proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow
    );
  } else if (selectedModel.modelFormat === "anthropic" && activeProvider.id.startsWith("custom-")) {
    try {
      proxyHandle = await startProxy(
        selectedModel.baseUrl,
        selectedModel.id,
        trace,
        claudeContextWindow,
        {
          providerId: activeProvider.id,
          authType: "api",
          modelFormat: "anthropic",
          upstreamModelId: selectedModel.upstreamModelId,
          headers: activeProvider.headers
        },
        launchApiKey
      );
      if (!isAgentStdoutMode()) p16.log.info(`Relay proxy started on port ${proxyHandle.port}`);
    } catch (err) {
      p16.log.error(`Failed to start proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow
    );
  } else if (selectedModel.modelFormat === "anthropic") {
    childEnv = buildChildEnv(
      selectedModel.baseUrl,
      selectedModel.id,
      launchApiKey,
      void 0,
      claudeContextWindow
    );
  } else {
    try {
      proxyHandle = await startProxy(
        selectedModel.completionsUrl ?? "",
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
          headers: activeProvider.headers
        },
        launchApiKey
      );
      if (!isAgentStdoutMode()) {
        p16.log.info(
          `SDK adapter proxy started on port ${proxyHandle.port}` + (selectedModel.npm ? pc11.dim(` (${selectedModel.npm})`) : "")
        );
      }
    } catch (err) {
      p16.log.error(`Failed to start SDK adapter proxy: ${err instanceof Error ? err.message : String(err)}`);
      return 1;
    }
    childEnv = buildChildEnv(
      `http://127.0.0.1:${proxyHandle.port}`,
      selectedModel.id,
      proxyHandle.token,
      proxyHandle.port,
      claudeContextWindow
    );
  }
  if (selectedModel.modelFormat === "anthropic" && !isOAuthAnthropic) {
    childEnv["CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS"] = "1";
  }
  const debugLogPath = prepareClaudeTraceLog();
  const traceArgs = trace ? ["--debug-file", debugLogPath] : [];
  if (trace) p16.log.info(`Debug log: ${debugLogPath}`);
  const exitCode = await launchClaude(
    childEnv,
    launchClaudeModelId,
    [...traceArgs, ...claudeArgs]
  );
  proxyHandle?.close();
  if (trace) printTraceLog(debugLogPath);
  return exitCode;
}
async function main(args = process.argv.slice(2)) {
  const parsed = parseArgs(args);
  if (getTrustSystemCertificates() && !parsed.dryRun) applySystemCaTrust();
  if (process.stdout.isTTY) {
    const update = await checkForUpdates();
    if (update.updateAvailable && update.latestVersion) {
      console.log(`
${formatUpdateNotification(update.currentVersion, update.latestVersion)}
`);
    }
  }
  if (parsed.error) {
    console.error(pc11.red(`
Error: ${parsed.error}
`));
    printHelp(rootHelpText());
    return 1;
  }
  if (shouldRefreshModelsDev(parsed) && !parsed.dryRun && isModelsDevCacheStale(loadModelsDevCache())) {
    refreshModelsDevCacheAsync();
  }
  if (parsed.command === "root") {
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
  if (parsed.command === "server") {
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
      trace: parsed.trace
    });
  }
  if (parsed.command === "ui") {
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
    if (parsed.uiAction === "stop") {
      const { stopUiServer } = await import("./ui-command-U25UEWZ4.js");
      const result = await stopUiServer();
      if (result.stopped) {
        console.log(`
  ${pc11.green("\u2713")} ${result.message}
`);
        return 0;
      }
      console.log(`
  ${pc11.dim(result.message)}
`);
      return 0;
    }
    const { runUiCommand } = await import("./ui-command-U25UEWZ4.js");
    return runUiCommand({ trace: parsed.trace, serverMode: parsed.uiServerMode, background: parsed.uiBackground });
  }
  if (parsed.command === "pool") {
    const { poolHelpText, runPoolCommand } = await import("./command-Z7AL22MA.js");
    if (parsed.showHelp) {
      printHelp(poolHelpText);
      return 0;
    }
    return await runPoolCommand(parsed.claudeArgs);
  }
  if (parsed.command === "models") {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      printHelp(modelsHelpText(parsed.modelCatalogScope === "codex-subagents" ? "codex-subagents" : "global"));
      return 0;
    }
    if (parsed.favoritesAgy) {
      p16.log.info("Antigravity now uses your general favorites \u2014 `--agy` is no longer needed.");
    }
    return runModelsCommand({ scope: parsed.modelCatalogScope ?? "global" });
  }
  if (parsed.command === "providers") {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      printHelp(providersHelpText());
      return 0;
    }
    if (parsed.trace) {
      process.env.RELAY_AI_TRACE = "1";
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
    const { announceBackgroundUi, shouldEnsureBackgroundUi } = await import("./ui-background-QC2VFK67.js");
    if (shouldEnsureBackgroundUi({ dryRun: parsed.dryRun })) await announceBackgroundUi();
  }
  if (parsed.command === "codex-app") {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(codexAppHelpText());
      return 0;
    }
    if (parsed.codexUsageUnlock) {
      console.error(pc11.yellow("--codex-usage-unlock is no longer needed and is ignored. On macOS, Windows and Linux, Native + Relay (--with-native) keeps Relay models usable automatically when your ChatGPT plan runs out."));
    }
    return runCodexAppCommand(parsed.claudeArgs, { vertex: parsed.vertex, launchProvider: parsed.launchProvider, launchModel: parsed.launchModel, codexLaunchMode: parsed.codexLaunchMode, assumeYes: parsed.assumeYes, pool: parsed.pool });
  }
  if (parsed.command === "claude-app") {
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
  if (parsed.command === "codex") {
    if (parsed.showVersion) {
      console.log(VERSION);
      return 0;
    }
    if (parsed.showHelp) {
      console.log(codexHelpText());
      return 0;
    }
    return runCodexCommand2(parsed.claudeArgs, parsed.trace, {
      launchProvider: parsed.launchProvider,
      launchModel: parsed.launchModel,
      vertex: parsed.vertex,
      codexLaunchMode: parsed.codexLaunchMode,
      pool: parsed.codexPool
    });
  }
  if (parsed.command === "gemini") {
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
      pool: parsed.pool
    });
  }
  if (parsed.command === "agy") {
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
      pool: parsed.pool
    });
  }
  if (parsed.command === "antigravity") {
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
      pool: parsed.pool
    });
  }
  if (parsed.command === "antigravity-ide") {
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
      restore: parsed.restore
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
var TOOL_LAUNCH_COMMANDS = /* @__PURE__ */ new Set([
  "claude",
  "claude-app",
  "codex",
  "codex-app",
  "gemini",
  "agy",
  "antigravity",
  "antigravity-ide"
]);
function isToolLaunch(parsed) {
  return TOOL_LAUNCH_COMMANDS.has(parsed.command) && !parsed.showHelp && !parsed.showVersion && !parsed.claudeArgs.includes("--restore") && !parsed.restore;
}
function shouldRefreshModelsDev(parsed) {
  return !parsed.showVersion && !parsed.showAi && !parsed.showHelp && !parsed.claudeArgs.includes("--restore");
}
function isCliEntryPoint() {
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
  }).catch((err) => {
    if (err === /* @__PURE__ */ Symbol.for("clack:cancel")) {
      gracefulExit(0);
      return;
    }
    console.error(pc11.red("\nUnexpected error:"), err);
    gracefulExit(1);
  });
}
function gracefulExit(code) {
  process.exitCode = code;
  setTimeout(() => process.exit(code), 500).unref();
}
export {
  antigravityAppHelpText,
  antigravityCliHelpText,
  antigravityIdeHelpText,
  claudeHelpText,
  isToolLaunch,
  main,
  modelsHelpText,
  parseArgs,
  rootHelpText,
  runClaudeCommand,
  runModelsCommand,
  serverHelpText,
  shouldRefreshModelsDev
};
//# sourceMappingURL=cli.js.map