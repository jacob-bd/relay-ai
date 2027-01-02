#!/usr/bin/env node
import {
  CLAUDE_CODE_BILLING_HEADER_PREFIX,
  CLAUDE_CODE_USER_AGENT,
  CODEX_RESPONSES_LITE_VERSION,
  CODEX_RESPONSES_LITE_WS_URL,
  CODEX_RESPONSES_WEBSOCKETS_BETA,
  CODEX_SUBAGENT_MODEL_CAP,
  EFFORT_RANK,
  MAX_MODEL_CATALOG,
  MIN_CONTEXT_WINDOW,
  VERSION,
  VERTEX_ANTHROPIC_NPM,
  activityFetch,
  buildClaudeCodeBillingSystemLine,
  createClinePassOAuthFetch,
  createOAuthRetryFetch,
  deriveBrand,
  extractOpenAiAccountId,
  formatClineRuntimeCredential,
  injectClaudeIdentity,
  isClinePassOAuth,
  isProviderKind,
  providerKind,
  resolveContextWindow,
  selectBetaFlags,
  shouldHideModel,
  streamActivity,
  streamFinishError,
  writePrivateFileAtomically
} from "./chunk-HZXNOZMR.js";
import {
  getTemplateById
} from "./chunk-SRPJ7MGC.js";
import {
  getAppHome,
  getConfigPath,
  getLegacyAppHome,
  getLegacyConfPath
} from "./chunk-XEH2JMTL.js";

// src/pool/capabilities.ts
import { createHash } from "crypto";

// src/providers.ts
function resolveEndpoint(npm, apiUrl) {
  if (!npm) return null;
  if (npm === "@ai-sdk/anthropic") {
    return {
      format: "anthropic",
      baseUrl: (apiUrl || "https://api.anthropic.com").replace(/\/v1\/?$/, "")
    };
  }
  if (npm === "@ai-sdk/openai-compatible") {
    if (!apiUrl) return null;
    return {
      format: "openai",
      completionsUrl: apiUrl.replace(/\/$/, "") + "/chat/completions"
    };
  }
  return { format: "openai" };
}
function normalizeProviders(raw, opts) {
  const agent = opts?.agent ?? "claude";
  const result = [];
  for (const provider of raw) {
    const hasKey = !!provider.key?.trim();
    if (!hasKey && !opts?.includeOAuthPlaceholders) continue;
    const models = [];
    for (const model of Object.values(provider.models ?? {})) {
      if (shouldHideModel({ providerId: provider.id, modelId: model.id, agent })) continue;
      const endpoint = resolveEndpoint(model.api?.npm ?? "", model.api?.url ?? "");
      if (endpoint === null) continue;
      models.push({
        id: model.id,
        name: model.name ?? model.id,
        family: model.family ?? "",
        brand: deriveBrand(model.family ?? ""),
        modelFormat: endpoint.format,
        upstreamModelId: model.api?.id ?? model.id,
        baseUrl: endpoint.baseUrl,
        completionsUrl: endpoint.completionsUrl,
        npm: model.api?.npm,
        apiBaseUrl: model.api?.url,
        cost: model.cost,
        contextWindow: resolveContextWindow(model.id, model.limit?.context),
        supportedParameters: model.supportedParameters ?? model.supported_parameters,
        reasoning: model.reasoning,
        interleavedReasoningField: model.interleaved?.field
      });
    }
    if (models.length === 0) continue;
    result.push({
      id: provider.id,
      name: provider.name,
      apiKey: provider.key?.trim() ?? "",
      models
    });
  }
  return result;
}

// src/pool/capabilities.ts
function poolMemberModel(provider, modelId) {
  const model = provider?.models.find((item) => item.id === modelId);
  if (!provider || model?.npm !== "@ai-sdk/anthropic" || !isProviderKind(provider.id, "a2agent")) return model;
  const npm = "@ai-sdk/openai-compatible";
  const endpoint = resolveEndpoint(npm, model.apiBaseUrl ?? "");
  if (!endpoint) return void 0;
  return { ...model, npm, modelFormat: endpoint.format, baseUrl: endpoint.baseUrl, completionsUrl: endpoint.completionsUrl };
}
var NO_RECEIPT_EXPIRY = Number.MAX_SAFE_INTEGER;
function poolEndpointRevision(config) {
  const headers = Object.entries(config.headers ?? {}).sort(([a], [b]) => a.localeCompare(b));
  return createHash("sha256").update(JSON.stringify([
    config.providerId,
    config.authRef,
    config.npm,
    config.baseURL,
    config.upstreamModelId,
    headers,
    // Preserve existing revisions on every route still using ordinary HTTP.
    ...config.preferWebSockets || config.useResponsesLite ? [!!config.preferWebSockets, !!config.useResponsesLite] : []
  ])).digest("hex");
}
function poolModelRevision(provider, model) {
  const oauth = model.npm === "@ai-sdk/openai" && provider.authType === "oauth";
  return poolEndpointRevision({
    providerId: provider.id,
    authRef: provider.authRef,
    npm: model.npm,
    baseURL: model.apiBaseUrl,
    upstreamModelId: model.upstreamModelId,
    headers: provider.headers,
    preferWebSockets: oauth && model.preferWebSockets,
    useResponsesLite: oauth && model.useResponsesLite
  });
}
function receiptInForce(receipt, now) {
  return Number.isFinite(receipt.verifiedAt) && receipt.verifiedAt <= now;
}
function currentPoolReceipt(receipts, member, revision, now, model) {
  const matching = receipts.filter((receipt2) => receipt2.member.providerId === member.providerId && receipt2.member.modelId === member.modelId && receipt2.endpointRevision === revision && receiptInForce(receipt2, now));
  if (matching.length !== 1) return void 0;
  const receipt = matching[0];
  if (!Number.isSafeInteger(receipt.maxOutputTokens) || receipt.maxOutputTokens <= 0 || !Number.isSafeInteger(receipt.contextWindow) || receipt.contextWindow <= 0 || !Array.isArray(receipt.effortLevels) || receipt.contextSource !== "attested" && receipt.contextSource !== "observed" && receipt.contextSource !== "provider") return void 0;
  if (new Set(receipt.effortLevels).size !== receipt.effortLevels.length || receipt.effortLevels.some((level) => typeof level !== "string" || !level || level !== level.trim())) return void 0;
  if (receipt.defaultEffort !== void 0 && (typeof receipt.defaultEffort !== "string" || !receipt.defaultEffort.trim() || receipt.defaultEffort !== receipt.defaultEffort.trim())) return void 0;
  if (model?.contextWindowEstimated) return void 0;
  if (model?.contextWindow !== void 0) {
    const window = model.contextWindow;
    if (!Number.isSafeInteger(window) || Math.min(window, receipt.contextWindow) < MIN_CONTEXT_WINDOW) return void 0;
    if (window < receipt.contextWindow) return { ...receipt, contextWindow: window };
  }
  return receipt;
}
function parsePoolReceipt(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return void 0;
  const r = value;
  const member = r.member;
  if (!member || typeof member.providerId !== "string" || !member.providerId || typeof member.modelId !== "string" || !member.modelId) return void 0;
  const revision = r.endpointRevision;
  if (typeof revision !== "string" || !/^[0-9a-f]{64}$/.test(revision)) return void 0;
  const int = (v) => typeof v === "number" && Number.isSafeInteger(v);
  if (!int(r.verifiedAt) || !int(r.expiresAt)) return void 0;
  if (!Array.isArray(r.targets) || r.targets.length === 0) return void 0;
  const targets = r.targets.filter((t) => t === "codex" || t === "claude" || t === "antigravity" || t === "core");
  if (targets.length !== r.targets.length || new Set(targets).size !== targets.length) return void 0;
  if (typeof r.tools !== "boolean") return void 0;
  if (!int(r.maxOutputTokens) || r.maxOutputTokens <= 0) return void 0;
  if (!int(r.contextWindow) || r.contextWindow <= 0) return void 0;
  if (r.contextSource !== "attested" && r.contextSource !== "observed" && r.contextSource !== "provider") return void 0;
  if (r.reasoningAccounting !== "inside-output" && r.reasoningAccounting !== "separate") return void 0;
  if (r.defaultEffort !== void 0 && (typeof r.defaultEffort !== "string" || !r.defaultEffort.trim())) return void 0;
  if (!Array.isArray(r.effortLevels)) return void 0;
  const levels = r.effortLevels.filter((l) => typeof l === "string" && l.length > 0 && l === l.trim());
  if (levels.length !== r.effortLevels.length || new Set(levels).size !== levels.length) return void 0;
  if (typeof r.billingSafe !== "boolean") return void 0;
  return {
    member: { providerId: member.providerId, modelId: member.modelId },
    endpointRevision: revision,
    verifiedAt: r.verifiedAt,
    expiresAt: NO_RECEIPT_EXPIRY,
    // A member that passed the text and tool Test can serve every target (Antigravity's Auto row needs
    // nothing more), so saved receipts from before that target existed stay usable without a re-test.
    // Surfaces added after a Test was saved need no re-test: the request path they use is the same SDK one.
    targets: ["antigravity", "core"].reduce((all, extra) => all.includes(extra) ? all : [...all, extra], targets),
    tools: r.tools,
    maxOutputTokens: r.maxOutputTokens,
    contextWindow: r.contextWindow,
    contextSource: r.contextSource,
    reasoningAccounting: r.reasoningAccounting,
    ...r.defaultEffort === void 0 ? {} : { defaultEffort: r.defaultEffort },
    effortLevels: levels,
    billingSafe: r.billingSafe
  };
}

// src/pool/membership.ts
import { isDeepStrictEqual } from "util";
function sameMember(a, b) {
  return a.providerId === b.providerId && a.modelId === b.modelId;
}
function memberUnchanged(member, initial, current) {
  if (initial?.members.some((item) => sameMember(item, member)) && !current?.members.some((item) => sameMember(item, member))) return false;
  const matches = (receipt) => sameMember(receipt.member, member);
  return isDeepStrictEqual(initial?.receipts.filter(matches) ?? [], current?.receipts.filter(matches) ?? []);
}
function parseFreePool(value) {
  if (value === void 0) return { members: [], effort: "auto", receipts: [] };
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid free pool configuration");
  const { members, effort, receipts, enabled } = value;
  if (enabled !== void 0 && typeof enabled !== "boolean") throw new Error("Invalid free pool enabled setting");
  if (!Array.isArray(members) || !["auto", "low", "medium", "high"].includes(String(effort))) {
    throw new Error("Invalid free pool members or effort");
  }
  const result = [];
  const seen = /* @__PURE__ */ new Set();
  for (const member of members) {
    if (!member || typeof member !== "object" || Array.isArray(member)) throw new Error("Invalid free pool member");
    const { providerId, modelId } = member;
    if (typeof providerId !== "string" || !providerId.trim() || providerId !== providerId.trim() || typeof modelId !== "string" || !modelId.trim() || modelId !== modelId.trim()) {
      throw new Error("Free pool members require a provider account and model");
    }
    const key = JSON.stringify([providerId, modelId]);
    if (seen.has(key)) throw new Error("Duplicate free pool member");
    seen.add(key);
    result.push({ providerId, modelId });
  }
  const parsedReceipts = [];
  if (receipts !== void 0) {
    if (!Array.isArray(receipts)) throw new Error("Invalid free pool receipts");
    const seenReceipts = /* @__PURE__ */ new Set();
    for (const raw of receipts) {
      const receipt = parsePoolReceipt(raw);
      if (!receipt) throw new Error("Invalid free pool receipt");
      const key = JSON.stringify([receipt.member.providerId, receipt.member.modelId, receipt.endpointRevision]);
      if (seenReceipts.has(key)) throw new Error("Duplicate free pool receipt");
      seenReceipts.add(key);
      parsedReceipts.push(receipt);
    }
  }
  return { ...enabled === void 0 ? {} : { enabled }, members: result, effort, receipts: parsedReceipts };
}
function addFreePoolMember(pool, member) {
  return parseFreePool({ ...pool, members: [...pool.members, member] });
}
function removeFreePoolMember(pool, member) {
  return parseFreePool({
    ...pool,
    members: pool.members.filter((item) => item.providerId !== member.providerId || item.modelId !== member.modelId),
    receipts: pool.receipts.filter((item) => item.member.providerId !== member.providerId || item.member.modelId !== member.modelId)
  });
}
function moveFreePoolMemberTo(pool, member, toIndex) {
  const from = pool.members.findIndex((item2) => item2.providerId === member.providerId && item2.modelId === member.modelId);
  if (from < 0) throw new Error("Model is not in the pool");
  if (!Number.isInteger(toIndex) || toIndex < 0 || toIndex >= pool.members.length) throw new Error("Invalid priority change");
  if (from === toIndex) return pool;
  const members = [...pool.members];
  const [item] = members.splice(from, 1);
  members.splice(toIndex, 0, item);
  return parseFreePool({ ...pool, members });
}

// src/config.ts
import { basename, dirname, isAbsolute, join, sep } from "path";
import {
  accessSync,
  constants,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  renameSync,
  statSync
} from "fs";
function readJsonFile(path) {
  try {
    const parsed = JSON.parse(readFileSync(path, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}
function ensureAppHomeMigrated() {
  const configPath = getConfigPath();
  if (existsSync(configPath)) return;
  const legacyConfig = join(getLegacyAppHome(), "config.json");
  if (!existsSync(legacyConfig)) return;
  const data = readFileSync(legacyConfig);
  const legacyVertex = join(getLegacyAppHome(), "vertex-models.json");
  const vertexPath = join(getAppHome(), "vertex-models.json");
  if (existsSync(legacyVertex)) {
    if (!lstatSync(vertexPath, { throwIfNoEntry: false })) {
      mkdirSync(getAppHome(), { recursive: true, mode: 448 });
      writePrivateFileAtomically(vertexPath, readFileSync(legacyVertex));
    } else if (!statSync(vertexPath).isFile()) {
      throw new Error("Vertex catalog must be a regular file");
    }
  }
  writeConfigFile(data);
}
function ensureConfigMigrated() {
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
  }
}
function readConfig() {
  ensureConfigMigrated();
  return migrateAntigravityFavorites(readJsonFile(getConfigPath()) ?? {});
}
function readCorePreferences() {
  const path = [getConfigPath(), join(getLegacyAppHome(), "config.json"), getLegacyConfPath()].find(existsSync);
  if (!path) return {};
  const { favoriteModels, freePool } = migrateAntigravityFavorites(readJsonFile(path) ?? {}, { persist: false });
  return { favoriteModels, freePool };
}
function migrateAntigravityFavorites(config, { persist = true } = {}) {
  const legacy = config;
  if (!("antigravityCliFavoriteModels" in legacy) && !("antigravityCliFavoritesHintShown" in legacy)) return config;
  const merged = [...legacy.favoriteModels ?? []];
  for (const fav of legacy.antigravityCliFavoriteModels ?? []) {
    if (merged.length >= MAX_MODEL_CATALOG) break;
    if (!merged.some((m) => m.providerId === fav.providerId && m.modelId === fav.modelId)) merged.push(fav);
  }
  const { antigravityCliFavoriteModels: _models, antigravityCliFavoritesHintShown: _hint, ...rest } = legacy;
  const next = merged.length > 0 ? { ...rest, favoriteModels: merged } : rest;
  if (persist) writeConfig(next);
  return next;
}
function writeConfig(config) {
  writeConfigFile(Buffer.from(`${JSON.stringify(config, null, 2)}
`));
}
function writeConfigFile(data) {
  let path = getConfigPath();
  mkdirSync(dirname(path), { recursive: true, mode: 448 });
  const seen = /* @__PURE__ */ new Set();
  let file = lstatSync(path, { throwIfNoEntry: false });
  if (file?.isSymbolicLink()) statSync(path, { throwIfNoEntry: false });
  while (file?.isSymbolicLink()) {
    if (seen.has(path)) throw new Error("Circular preferences symlink");
    seen.add(path);
    const link = readlinkSync(path);
    if (link.endsWith(sep) || link.endsWith("/") || [".", ".."].includes(basename(link))) {
      throw new Error("Preferences must be a regular file");
    }
    const target = isAbsolute(link) ? link : `${dirname(path)}${sep}${link}`;
    path = join(realpathSync.native(dirname(target)), basename(target));
    file = lstatSync(path, { throwIfNoEntry: false });
  }
  if (file) {
    if (!file.isFile()) throw new Error("Preferences must be a regular file");
    accessSync(getConfigPath(), constants.W_OK);
  }
  writePrivateFileAtomically(path, data);
}
function parseStoredFreePool(value) {
  if (value === void 0) return void 0;
  try {
    return parseFreePool(value);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "invalid value";
    console.warn(`Ignoring invalid saved free pool configuration: ${detail}`);
    return { members: [], effort: "auto", receipts: [] };
  }
}
function loadPreferences() {
  const config = readConfig();
  const lastProvider = config.lastProvider === "opencode" ? "zen" : config.lastProvider;
  return {
    lastBackend: config.lastBackend,
    lastModel: config.lastModel,
    lastProvider,
    lastCodexProvider: config.lastCodexProvider,
    lastCodexModel: config.lastCodexModel,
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
    codexSubagentModels: Array.isArray(config.codexSubagentModels) ? config.codexSubagentModels.slice(0, CODEX_SUBAGENT_MODEL_CAP) : void 0,
    appPathOverrides: config.appPathOverrides,
    recentLaunchFolders: config.recentLaunchFolders,
    server: config.server
  };
}
function savePreferences(prefs) {
  const config = readConfig();
  if (prefs.lastBackend !== void 0) config.lastBackend = prefs.lastBackend;
  if (prefs.lastModel !== void 0) config.lastModel = prefs.lastModel;
  if (prefs.lastProvider !== void 0) config.lastProvider = prefs.lastProvider;
  if (prefs.lastCodexProvider !== void 0) config.lastCodexProvider = prefs.lastCodexProvider;
  if (prefs.lastCodexModel !== void 0) config.lastCodexModel = prefs.lastCodexModel;
  if (prefs.lastAntigravityProvider !== void 0) config.lastAntigravityProvider = prefs.lastAntigravityProvider;
  if (prefs.lastAntigravityModel !== void 0) config.lastAntigravityModel = prefs.lastAntigravityModel;
  if (prefs.antigravityAuthTier !== void 0) config.antigravityAuthTier = prefs.antigravityAuthTier;
  if (prefs.antigravityAuthProject !== void 0) config.antigravityAuthProject = prefs.antigravityAuthProject;
  if (prefs.lastClaudeAppProvider !== void 0) config.lastClaudeAppProvider = prefs.lastClaudeAppProvider;
  if (prefs.lastClaudeAppModel !== void 0) config.lastClaudeAppModel = prefs.lastClaudeAppModel;
  if (prefs.lastClaudeTransparentMode !== void 0) config.lastClaudeTransparentMode = prefs.lastClaudeTransparentMode;
  if (prefs.recentModelsByProvider !== void 0) config.recentModelsByProvider = prefs.recentModelsByProvider;
  if (prefs.favoriteModels !== void 0) config.favoriteModels = prefs.favoriteModels;
  if (prefs.freePool !== void 0) config.freePool = parseFreePool(prefs.freePool);
  if (prefs.codexSubagentModels !== void 0) {
    config.codexSubagentModels = prefs.codexSubagentModels.slice(0, CODEX_SUBAGENT_MODEL_CAP);
  }
  if (prefs.appPathOverrides !== void 0) config.appPathOverrides = prefs.appPathOverrides;
  if (prefs.recentLaunchFolders !== void 0) config.recentLaunchFolders = prefs.recentLaunchFolders;
  writeConfig(config);
}
function getAppPathOverride(appId) {
  const value = loadPreferences().appPathOverrides?.[appId];
  return typeof value === "string" && value.trim() ? value : void 0;
}
function setAppPathOverride(appId, path) {
  const config = readConfig();
  const next = { ...config.appPathOverrides ?? {} };
  const trimmed = path?.trim() ?? "";
  if (trimmed) next[appId] = trimmed;
  else delete next[appId];
  config.appPathOverrides = next;
  if (Object.keys(next).length === 0) delete config.appPathOverrides;
  writeConfig(config);
  return next;
}
var MAX_RECENT_MODELS = 3;
var MAX_RECENT_LAUNCH_FOLDERS = 6;
function recordLaunchFolder(folder) {
  const trimmed = folder.trim();
  if (!trimmed) return loadPreferences().recentLaunchFolders ?? [];
  const config = readConfig();
  const prev = config.recentLaunchFolders ?? [];
  const next = [trimmed, ...prev.filter((path) => path !== trimmed)].slice(0, MAX_RECENT_LAUNCH_FOLDERS);
  config.recentLaunchFolders = next;
  writeConfig(config);
  return next;
}
function recordLaunchSelection(agent, providerId, modelId, prefs) {
  const prevRecent = prefs.recentModelsByProvider?.[providerId] ?? [];
  const updatedRecent = [modelId, ...prevRecent.filter((id) => id !== modelId)].slice(0, MAX_RECENT_MODELS);
  savePreferences({
    ...agent === "claude" ? { lastProvider: providerId, lastModel: modelId } : { lastCodexProvider: providerId, lastCodexModel: modelId },
    recentModelsByProvider: { ...prefs.recentModelsByProvider, [providerId]: updatedRecent }
  });
}
var SERVER_PASSWORD_SERVICE = "relay-ai-server-password";
var SERVER_PASSWORD_ACCOUNT = "server-password";
async function getServerPasswordKeyring() {
  try {
    const { Entry } = await import("@napi-rs/keyring");
    return new Entry(SERVER_PASSWORD_SERVICE, SERVER_PASSWORD_ACCOUNT);
  } catch {
    return null;
  }
}
function removePasswordFallback(config) {
  if (!config.server || config.server.savedPassword === void 0) return;
  delete config.server.savedPassword;
  if (Object.keys(config.server).length === 0) delete config.server;
  writeConfig(config);
}
async function getSavedServerPassword() {
  const keyring = await getServerPasswordKeyring();
  const config = readConfig();
  if (config.server?.savedPassword) {
    const pwd = config.server.savedPassword;
    if (keyring) {
      try {
        keyring.setPassword(pwd);
        removePasswordFallback(config);
      } catch {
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
function getEnvServerPassword() {
  const value = process.env["RELAY_AI_SERVER_PASSWORD"]?.trim();
  return value || null;
}
async function setSavedServerPassword(password) {
  const keyring = await getServerPasswordKeyring();
  const config = readConfig();
  let saved = false;
  if (keyring) {
    try {
      keyring.setPassword(password);
      saved = true;
    } catch {
    }
  }
  if (saved) return removePasswordFallback(config);
  config.server = {
    ...config.server ?? {},
    savedPassword: password
  };
  writeConfig(config);
}
function getServerExposedProviders() {
  const list = readConfig().server?.exposedProviders;
  return list && list.length > 0 ? list : null;
}
function setServerExposedProviders(providerIds) {
  const config = readConfig();
  config.server = {
    ...config.server ?? {},
    exposedProviders: providerIds
  };
  writeConfig(config);
}
function getServerMaskGatewayIds() {
  return readConfig().server?.maskGatewayIds ?? true;
}
function setServerMaskGatewayIds(mask) {
  const config = readConfig();
  config.server = {
    ...config.server ?? {},
    maskGatewayIds: mask
  };
  writeConfig(config);
}
function getTrustSystemCertificates() {
  return readConfig().trustSystemCertificates === true;
}
function setTrustSystemCertificates(trust) {
  const config = readConfig();
  config.trustSystemCertificates = trust;
  writeConfig(config);
}
function getServerFavoritesOnly() {
  return readConfig().server?.favoritesOnly ?? false;
}
function setServerFavoritesOnly(favoritesOnly) {
  const config = readConfig();
  config.server = {
    ...config.server ?? {},
    favoritesOnly
  };
  writeConfig(config);
}
function getServerFreeModelsOnly() {
  return readConfig().server?.freeModelsOnly ?? false;
}
function setServerFreeModelsOnly(freeModelsOnly) {
  const config = readConfig();
  config.server = {
    ...config.server ?? {},
    freeModelsOnly
  };
  writeConfig(config);
}
function getServerListenMode() {
  return readConfig().server?.listenMode === "network" ? "network" : "local";
}
function setServerListenMode(listenMode) {
  const config = readConfig();
  config.server = {
    ...config.server ?? {},
    listenMode
  };
  writeConfig(config);
}
function getServerAutostart() {
  return readConfig().server?.autostart ?? false;
}
function setServerAutostart(autostart) {
  const config = readConfig();
  config.server = {
    ...config.server ?? {},
    autostart
  };
  writeConfig(config);
}
function resolveServerAutostart(env = process.env) {
  const envVal = env["RELAY_AI_SERVER_AUTOSTART"]?.trim().toLowerCase();
  if (envVal !== void 0 && envVal !== "") {
    return ["1", "true", "yes", "on"].includes(envVal);
  }
  return getServerAutostart();
}

// src/opencode-session.ts
import { randomUUID } from "crypto";
var OPENCODE_SESSION_HEADER = "x-opencode-session";
var MAX_OPENCODE_SESSION_LENGTH = 256;
var RELAY_USER_AGENT = `relay-ai/${VERSION}`;
var NATIVE_CONVERSATION_HEADERS = [
  "x-claude-code-session-id",
  "session_id",
  "session-id",
  "x-session-id",
  "thread_id",
  "thread-id",
  "x-thread-id",
  "conversation_id",
  "conversation-id",
  "x-conversation-id"
];
function sanitizeSessionId(value) {
  if (typeof value !== "string") return void 0;
  const normalized = value.trim();
  if (!normalized || normalized.length > MAX_OPENCODE_SESSION_LENGTH) return void 0;
  if (/[\u0000-\u001f\u007f\r\n]/.test(normalized)) return void 0;
  return normalized;
}
function headerValue(headers, name) {
  if (!headers) return void 0;
  if (headers instanceof Headers) {
    return sanitizeSessionId(headers.get(name));
  }
  const lowerName = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() !== lowerName) continue;
    const first = Array.isArray(value) ? value[0] : value;
    return sanitizeSessionId(first);
  }
  return void 0;
}
function metadataSessionId(body) {
  if (!body || typeof body !== "object") return void 0;
  const record = body;
  const metadata = record.metadata;
  if (metadata && typeof metadata === "object") {
    const metadataRecord = metadata;
    const direct = sanitizeSessionId(metadataRecord.session_id ?? metadataRecord.sessionId);
    if (direct) return direct;
    const userId = metadataRecord.user_id;
    if (typeof userId === "string") {
      try {
        const parsed = JSON.parse(userId);
        const parsedId = sanitizeSessionId(parsed.session_id ?? parsed.sessionId);
        if (parsedId) return parsedId;
      } catch {
      }
    }
  }
  const clientMetadata = record.client_metadata;
  if (clientMetadata && typeof clientMetadata === "object") {
    const client = clientMetadata;
    const id = sanitizeSessionId(client.session_id ?? client.sessionId ?? client.thread_id ?? client.threadId);
    if (id) return id;
  }
  return sanitizeSessionId(record.session_id ?? record.sessionId ?? record.thread_id ?? record.threadId);
}
function extractConversationId(headers, body) {
  const explicit = headerValue(headers, OPENCODE_SESSION_HEADER);
  if (explicit) return explicit;
  for (const name of NATIVE_CONVERSATION_HEADERS) {
    const native = headerValue(headers, name);
    if (native) return native;
  }
  return metadataSessionId(body);
}
function isOpenCodeGoEndpoint(providerId, endpoint) {
  const id = providerId?.trim().toLowerCase();
  if (id !== void 0 && (isProviderKind(id, "go") || id === "opencode-go")) return true;
  if (!endpoint) return false;
  try {
    const url = new URL(endpoint);
    if (url.hostname.toLowerCase() !== "opencode.ai") return false;
    return url.pathname.split("/").some((segment) => segment.toLowerCase() === "go");
  } catch {
    return false;
  }
}
function mergeHeaders(base, overrides) {
  const result = {};
  for (const [key, value] of Object.entries(base ?? {})) {
    if (typeof value === "string") result[key] = value;
  }
  for (const [key, value] of Object.entries(overrides ?? {})) {
    for (const existing of Object.keys(result)) {
      if (existing.toLowerCase() === key.toLowerCase()) delete result[existing];
    }
    result[key] = value;
  }
  return result;
}
function openCodeGoHeaders(providerId, endpoint, sessionId, baseHeaders, options) {
  if (!isOpenCodeGoEndpoint(providerId, endpoint)) return void 0;
  let normalizedSessionId = sanitizeSessionId(sessionId);
  if (!normalizedSessionId && (options?.generateFallbackSession ?? true)) {
    normalizedSessionId = `relay-${randomUUID()}`;
  }
  return mergeHeaders(baseHeaders, {
    "User-Agent": RELAY_USER_AGENT,
    ...normalizedSessionId ? { [OPENCODE_SESSION_HEADER]: normalizedSessionId } : {}
  });
}

// src/stream-only-model.ts
import { randomUUID as randomUUID2 } from "crypto";
import { generateText, streamText } from "ai";
var streamOnlyModels = /* @__PURE__ */ new WeakSet();
function markStreamOnlyModel(model) {
  if (typeof model === "object" && model !== null) streamOnlyModels.add(model);
  return model;
}
function isStreamOnlyModel(model) {
  return typeof model === "object" && model !== null && streamOnlyModels.has(model);
}
function guardEagerStreamPromises(result) {
  for (const key of ["text", "toolCalls", "toolResults", "finishReason", "usage", "response"]) {
    const field = Object.getOwnPropertyDescriptor(result, key);
    if (field && "value" in field) Promise.resolve(field.value).catch(() => {
    });
  }
}
function openSdkStream(options) {
  const attempt = new AbortController();
  const abortSignal = options.abortSignal ? AbortSignal.any([options.abortSignal, attempt.signal]) : attempt.signal;
  const result = streamText({ onError: () => {
  }, ...options, ...passToolChoice(options), abortSignal });
  guardEagerStreamPromises(result);
  return { result, stream: cancelOnReturn(repairToolCalls(result.stream), attempt) };
}
function toolCallRepair() {
  const calls = /* @__PURE__ */ new Map();
  return (value) => {
    if (!value.type.startsWith("tool-")) return value;
    const part = value;
    if (part.type.startsWith("tool-input-")) return part.id === "" || calls.has(part.id ?? "") ? void 0 : value;
    if (part.type !== "tool-call" || typeof part.toolCallId !== "string") return value;
    const previous = calls.get(part.toolCallId);
    if (previous && previous.toolName === part.toolName && JSON.stringify(previous.input) === JSON.stringify(part.input)) return void 0;
    const input = part.input === null || part.input === "null" ? part.input === null ? {} : "{}" : part.input;
    const toolCallId = !part.toolCallId.trim() || previous ? `call_${randomUUID2().replaceAll("-", "")}` : part.toolCallId;
    calls.set(toolCallId, part);
    return toolCallId === part.toolCallId && input === part.input ? value : { ...value, toolCallId, input };
  };
}
function repairToolCalls(stream) {
  return {
    [Symbol.asyncIterator]() {
      const iterator = stream[Symbol.asyncIterator]();
      const repair = toolCallRepair();
      return {
        async next() {
          for (; ; ) {
            const next = await iterator.next();
            if (next.done) return next;
            const value = repair(next.value);
            if (value) return { done: false, value };
          }
        },
        return: () => iterator.return?.() ?? Promise.resolve({ done: true, value: void 0 })
      };
    }
  };
}
function repairGeneratedCalls(model) {
  const source = model;
  if (typeof source !== "object" || typeof source?.doGenerate !== "function") return model;
  return new Proxy(source, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (key !== "doGenerate") return typeof value === "function" ? value.bind(target) : value;
      return async (options) => {
        const result = await target.doGenerate(options);
        const repair = toolCallRepair();
        return { ...result, content: result.content.flatMap((part) => repair(part) ?? []) };
      };
    }
  });
}
function dropsToolsForNone(model) {
  const provider = model?.provider;
  return typeof provider === "string" && /anthropic|bedrock/i.test(provider);
}
function passToolChoice({ model, toolChoice }) {
  if (!toolChoice || toolChoice === "auto" || typeof model !== "object" || !model) return { model };
  if (toolChoice === "none" && dropsToolsForNone(model)) return { model, toolChoice: void 0 };
  const choice = typeof toolChoice === "string" ? { type: toolChoice } : toolChoice;
  return {
    toolChoice: void 0,
    model: new Proxy(model, {
      get(target, key) {
        const value = Reflect.get(target, key, target);
        if (typeof value !== "function") return value;
        if (key !== "doGenerate" && key !== "doStream") return value.bind(target);
        return (options) => value.call(target, options.tools?.length ? { ...options, toolChoice: choice } : options);
      }
    })
  };
}
function cancelOnReturn(stream, attempt) {
  return {
    [Symbol.asyncIterator]() {
      const iterator = stream[Symbol.asyncIterator]();
      return {
        next: () => iterator.next(),
        return() {
          attempt.abort();
          return iterator.return?.() ?? Promise.resolve({ done: true, value: void 0 });
        }
      };
    }
  };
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
function* generatedParts(result) {
  const content = result.steps && result.steps.length > 1 ? void 0 : result.content;
  if (content?.length) {
    for (const part of content) {
      if (part.type === "text" || part.type === "reasoning" || part.type === "tool-call") yield part;
    }
    return;
  }
  const reasoning = result.reasoningText ?? reasoningOutputText(result.reasoning);
  if (reasoning) yield { type: "reasoning", text: reasoning };
  if (result.text != null) yield { type: "text", text: result.text };
  for (const tc of result.toolCalls ?? []) yield { ...tc, type: "tool-call" };
}
async function generateTextStreamingIfRequired(args, forceStream = false) {
  if (!forceStream && !isStreamOnlyModel(args.model)) {
    const passed = passToolChoice(args);
    return generateText({ ...args, ...passed, model: repairGeneratedCalls(passed.model) });
  }
  const attempt = new AbortController();
  const abortSignal = args.abortSignal ? AbortSignal.any([args.abortSignal, attempt.signal]) : attempt.signal;
  let firstStreamError;
  const hosted = /* @__PURE__ */ new Set();
  const result = streamText({
    ...args,
    ...passToolChoice(args),
    abortSignal,
    onChunk: ({ chunk }) => {
      if (chunk.type === "tool-input-start" && chunk.providerExecuted) hosted.add(chunk.id);
    },
    onError: (event) => {
      firstStreamError ??= event;
      attempt.abort();
    }
  });
  guardEagerStreamPromises(result);
  let collected;
  try {
    const stepResults = result.steps;
    if (stepResults) {
      const [steps, finishReason, usage] = await Promise.all([stepResults, result.finishReason, result.usage]);
      const last = steps.at(-1);
      if (!last) throw new Error("Upstream stream ended without a step");
      collected = {
        text: last.text,
        reasoningText: last.reasoningText,
        finishReason,
        usage,
        reasoning: last.content.filter((part) => part.type === "reasoning" || part.type === "reasoning-file"),
        toolCalls: steps.flatMap((step) => step.toolCalls),
        ...steps.length === 1 ? { content: last.content } : {}
      };
    } else {
      const [text, reasoning, reasoningText, toolCalls, finishReason, usage] = await Promise.all([
        result.text,
        result.reasoning,
        result.reasoningText,
        result.toolCalls,
        result.finishReason,
        result.usage
      ]);
      collected = { text, reasoning, reasoningText, toolCalls, finishReason, usage };
    }
  } catch (error) {
    throw firstStreamError ? firstStreamError.error : error;
  }
  if (firstStreamError) throw firstStreamError.error;
  const failure = streamFinishError(collected.finishReason, collected.finishReason === "other" ? await result.rawFinishReason : void 0);
  if (failure) throw new Error(failure);
  if (hosted.size) {
    const mark = (tc) => hosted.has(tc.toolCallId) ? { ...tc, providerExecuted: true } : tc;
    return {
      ...collected,
      toolCalls: collected.toolCalls.map(mark),
      content: collected.content?.map((part) => part.type === "tool-call" ? mark(part) : part)
    };
  }
  return collected;
}

// src/thinking-binding.ts
var BINDING_BETA = "thinking-binding-controls-2026-08-01";
var MISMATCH = "bound to a different conversation";
function withoutThinkingBlocks(body) {
  return {
    ...body,
    messages: body.messages?.flatMap((message) => {
      if (message.role !== "assistant" || !Array.isArray(message.content)) return [message];
      const content = message.content.filter((block) => block?.type !== "thinking" && block?.type !== "redacted_thinking");
      return content.length ? [{ ...message, content }] : [];
    })
  };
}
function withoutThinkingBinding(upstream = (...args) => globalThis.fetch(...args)) {
  return async (input, init) => {
    if (typeof init?.body !== "string") return upstream(input, init);
    let body;
    try {
      body = JSON.parse(init.body);
    } catch {
      return upstream(input, init);
    }
    const headers = new Headers(init.headers);
    let sent = init;
    if (body.thinking && "block_binding" in body.thinking) {
      const { block_binding: _, ...thinking } = body.thinking;
      body = { ...body, thinking };
      const betas = (headers.get("anthropic-beta") ?? "").split(",").map((b) => b.trim()).filter((b) => b && b !== BINDING_BETA);
      if (betas.length) headers.set("anthropic-beta", betas.join(","));
      else headers.delete("anthropic-beta");
      sent = { ...init, headers, body: JSON.stringify(body) };
    }
    const response = await upstream(input, sent);
    if (response.status !== 400 || !(await response.clone().text()).includes(MISMATCH)) return response;
    return upstream(input, { ...sent, body: JSON.stringify(withoutThinkingBlocks(body)) });
  };
}

// src/provider-factory.ts
import { wrapLanguageModel, extractReasoningMiddleware } from "ai";
import { createHash as createHash3 } from "crypto";

// src/codex/version.ts
import { execSync } from "child_process";
import { existsSync as existsSync2 } from "fs";
import { homedir } from "os";
import { join as join2 } from "path";

// src/codex/process.ts
import spawn from "cross-spawn";
function commandError(binaryPath, args, stdout, stderr, detail) {
  const error = new Error(`Command failed: ${binaryPath} ${args.join(" ")} (${detail})`);
  return Object.assign(error, { stdout, stderr });
}
function runCodexCommandSync(binaryPath, args, options = {}) {
  const result = spawn.sync(binaryPath, args, {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: options.env,
    timeout: options.timeout,
    maxBuffer: options.maxBuffer
  });
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  if (result.error) {
    throw Object.assign(result.error, { stdout, stderr });
  }
  if (result.status !== 0) {
    throw commandError(binaryPath, args, stdout, stderr, `exit ${result.status ?? result.signal ?? "unknown"}`);
  }
  return { stdout, stderr };
}
function runCodexCommand(binaryPath, args, options = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(binaryPath, args, {
      stdio: ["ignore", "pipe", "pipe"],
      env: options.env
    });
    const stdoutChunks = [];
    const stderrChunks = [];
    let outputBytes = 0;
    let settled = false;
    const finishError = (error) => {
      if (settled) return;
      settled = true;
      reject(Object.assign(error, {
        stdout: Buffer.concat(stdoutChunks).toString("utf8"),
        stderr: Buffer.concat(stderrChunks).toString("utf8")
      }));
    };
    const collect = (target, chunk) => {
      target.push(chunk);
      outputBytes += chunk.length;
      if (options.maxBuffer !== void 0 && outputBytes > options.maxBuffer) {
        child.kill();
        finishError(commandError(binaryPath, args, "", "", `output exceeded ${options.maxBuffer} bytes`));
      }
    };
    child.stdout?.on("data", (chunk) => collect(stdoutChunks, chunk));
    child.stderr?.on("data", (chunk) => collect(stderrChunks, chunk));
    child.on("error", finishError);
    let timer;
    if (options.timeout !== void 0) {
      timer = setTimeout(() => {
        child.kill();
        finishError(commandError(binaryPath, args, "", "", `timed out after ${options.timeout}ms`));
      }, options.timeout);
    }
    child.on("close", (code, signal) => {
      if (timer) clearTimeout(timer);
      if (settled) return;
      const stdout = Buffer.concat(stdoutChunks).toString("utf8");
      const stderr = Buffer.concat(stderrChunks).toString("utf8");
      if (code !== 0) {
        finishError(commandError(binaryPath, args, stdout, stderr, `exit ${code ?? signal ?? "unknown"}`));
        return;
      }
      settled = true;
      resolve({ stdout, stderr });
    });
  });
}

// src/codex/version.ts
var isWindows = process.platform === "win32";
var CODEX_NPM_LATEST_URL = "https://registry.npmjs.org/@openai/codex/latest";
var CODEX_VERSION_CACHE_TTL_MS = 24 * 60 * 60 * 1e3;
var NPM_FETCH_TIMEOUT_MS = 3e3;
var cached = null;
var inflight = null;
function parseCodexVersion(input) {
  const match = input.match(/(\d+)\.(\d+)\.(\d+)/);
  return match ? `${match[1]}.${match[2]}.${match[3]}` : null;
}
function versionTuple(version) {
  const match = version.match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}
function maxCodexVersion(candidates) {
  let best = null;
  let bestTuple = null;
  for (const candidate of candidates) {
    if (!candidate) continue;
    const tuple = versionTuple(candidate);
    if (!tuple) continue;
    const greater = !bestTuple || (tuple[0] !== bestTuple[0] ? tuple[0] > bestTuple[0] : tuple[1] !== bestTuple[1] ? tuple[1] > bestTuple[1] : tuple[2] > bestTuple[2]);
    if (greater) {
      best = candidate;
      bestTuple = tuple;
    }
  }
  return best ?? candidates.find((c) => !!c) ?? CODEX_RESPONSES_LITE_VERSION;
}
async function fetchNpmCodexVersion(fetchImpl = fetch, timeoutMs = NPM_FETCH_TIMEOUT_MS) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetchImpl(CODEX_NPM_LATEST_URL, {
        headers: { Accept: "application/json" },
        signal: controller.signal
      });
      if (!res.ok) return null;
      const body = await res.json();
      return typeof body.version === "string" ? parseCodexVersion(body.version) : null;
    } finally {
      clearTimeout(timer);
    }
  } catch {
    return null;
  }
}
var CODEX_VERSION_FALLBACK_PATHS = isWindows ? [
  join2(process.env["APPDATA"] ?? homedir(), "npm", "codex.cmd"),
  join2(process.env["APPDATA"] ?? homedir(), "npm", "codex")
] : [
  join2(homedir(), ".local", "bin", "codex"),
  join2(homedir(), ".npm", "bin", "codex"),
  "/usr/local/bin/codex",
  "/opt/homebrew/bin/codex"
];
function codexBinaryCandidates() {
  const override = getAppPathOverride("codex");
  if (override) return [override];
  const candidates = [];
  try {
    const result = execSync(isWindows ? "where.exe codex" : "which codex", {
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"]
    });
    candidates.push(...result.trim().split("\n").map((l) => l.trim()).filter(Boolean));
  } catch {
  }
  candidates.push(...CODEX_VERSION_FALLBACK_PATHS);
  return [...new Set(candidates)];
}
function installedCodexVersion() {
  for (const binary of codexBinaryCandidates()) {
    try {
      if (!existsSync2(binary)) continue;
      const { stdout } = runCodexCommandSync(binary, ["--version"], { timeout: 5e3 });
      const parsed = parseCodexVersion(stdout);
      if (parsed) return parsed;
    } catch {
    }
  }
  return null;
}
async function resolveCodexClientVersion(opts = {}) {
  const override = process.env["RELAY_AI_CODEX_VERSION"]?.trim();
  if (override) return parseCodexVersion(override) ?? CODEX_RESPONSES_LITE_VERSION;
  if (process.env["VITEST"] || process.env["VITEST_WORKER_ID"]) {
    return cached?.version ?? CODEX_RESPONSES_LITE_VERSION;
  }
  const now = Date.now();
  if (!opts.forceRefresh && cached && now - cached.fetchedAt < CODEX_VERSION_CACHE_TTL_MS) {
    return cached.version;
  }
  if (inflight && !opts.forceRefresh) return inflight;
  inflight = (async () => {
    try {
      const [npm, local] = await Promise.all([
        fetchNpmCodexVersion(opts.fetchImpl),
        Promise.resolve().then(() => installedCodexVersion())
      ]);
      const best = maxCodexVersion([npm, local, CODEX_RESPONSES_LITE_VERSION]);
      cached = { version: best, fetchedAt: Date.now() };
      return best;
    } catch {
      return cached?.version ?? CODEX_RESPONSES_LITE_VERSION;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

// src/oauth/responses-websocket.ts
import { isDeepStrictEqual as isDeepStrictEqual2 } from "util";
var RESPONSES_LITE_HEADER = "x-openai-internal-codex-responses-lite";
var TERMINAL_EVENT_TYPES = /* @__PURE__ */ new Set(["response.completed", "response.failed", "response.incomplete", "error"]);
function isRecord(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function recordKeys(value) {
  return isRecord(value) ? Object.keys(value).sort().join(",") : "";
}
function numericLeaves(value) {
  const out = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "number") out[key] = entry;
    else if (isRecord(entry)) {
      const nested = Object.fromEntries(Object.entries(entry).filter(([, v]) => typeof v === "number"));
      if (Object.keys(nested).length > 0) out[key] = nested;
    }
  }
  return out;
}
function summarizeResponsesLiteEvent(event) {
  if (!isRecord(event)) return `kind=${event == null ? "null" : typeof event}`;
  const parts = [`type=${typeof event.type === "string" ? event.type : "unknown"}`, `keys=${recordKeys(event)}`];
  if (typeof event.delta === "string") parts.push(`deltaChars=${event.delta.length}`);
  if (typeof event.output_index === "number") parts.push(`hasOutputIndex=1`);
  if (typeof event.item_id === "string") parts.push(`hasItemId=1`);
  if (isRecord(event.item)) {
    parts.push(`itemType=${typeof event.item.type === "string" ? event.item.type : "unknown"}`);
    parts.push(`itemKeys=${recordKeys(event.item)}`);
    if (typeof event.item.arguments === "string") parts.push(`argumentsChars=${event.item.arguments.length}`);
  }
  if (isRecord(event.response)) {
    parts.push(`responseKeys=${recordKeys(event.response)}`);
    if (Array.isArray(event.response.output)) {
      parts.push(`outputCount=${event.response.output.length}`);
      parts.push(`outputTypes=${event.response.output.map((item) => isRecord(item) && typeof item.type === "string" ? item.type : "unknown").join(",")}`);
    }
    if (isRecord(event.response.usage)) {
      parts.push(`usageKeys=${recordKeys(event.response.usage)}`);
      parts.push(`usage=${JSON.stringify(numericLeaves(event.response.usage))}`);
    }
    if (typeof event.response.status === "string") parts.push(`status=${event.response.status}`);
  }
  if (isRecord(event.error)) {
    parts.push(`errorKeys=${recordKeys(event.error)}`);
    if (typeof event.error.message === "string") parts.push(`messageChars=${event.error.message.length}`);
  }
  return parts.join(" ");
}
function createResponsesLiteNormalizeState() {
  return {
    nextId: 1,
    lastOutputIndex: 0,
    messages: [],
    functionCalls: []
  };
}
function nextId(state, prefix) {
  const id = `${prefix}_${state.nextId}`;
  state.nextId += 1;
  return id;
}
function asString(value) {
  return typeof value === "string" && value.length > 0 ? value : void 0;
}
function normalizeErrorEvent(event) {
  const raw = isRecord(event.error) ? event.error : { message: typeof event.error === "string" ? event.error : "upstream error" };
  return {
    type: "error",
    sequence_number: typeof event.sequence_number === "number" ? event.sequence_number : 0,
    error: {
      type: asString(raw.type) ?? "server_error",
      code: asString(raw.code) ?? "unknown",
      message: asString(raw.message) ?? "upstream error",
      ...raw.param == null ? {} : { param: raw.param }
    }
  };
}
function resolveFunctionCall(state, hint, phase) {
  const { callId, itemId, outputIndex } = hint;
  const calls = state.functionCalls;
  const compatible = (entry2) => !(callId && entry2.sourceCallId && entry2.sourceCallId !== callId) && !(itemId && entry2.sourceItemId && entry2.sourceItemId !== itemId);
  const byCall = callId ? calls.find((c) => c.sourceCallId === callId) : void 0;
  const byItem = itemId ? calls.find((c) => c.sourceItemId === itemId) : void 0;
  if (byCall && byItem && byCall !== byItem) return void 0;
  let match = byCall ?? byItem;
  if (match && !compatible(match)) return void 0;
  if (!match && phase !== "added") {
    if (phase === "completed") {
      const entries = calls.filter((c) => !c.inOutput && compatible(c) && (!hint.name || !c.name || c.name === hint.name));
      const indexed = entries.filter((c) => c.outputIndex === outputIndex);
      const possible = indexed.length ? indexed : entries;
      if (possible.length > 1) return void 0;
      match = possible[0];
    } else {
      const active = (c) => !c.doneSeen && compatible(c) && (outputIndex === void 0 || c.outputIndex === outputIndex);
      if (outputIndex === void 0 && state.lastFunctionCall && active(state.lastFunctionCall)) {
        match = state.lastFunctionCall;
      } else {
        for (let i = calls.length - 1; i >= 0; i--) {
          if (active(calls[i])) {
            match = calls[i];
            break;
          }
        }
      }
      if (!match && phase === "done" && calls.some((c) => c.doneSeen && compatible(c) && (outputIndex === void 0 || c.outputIndex === outputIndex))) return void 0;
    }
  }
  if (match) {
    if (callId) match.callId = match.sourceCallId = callId;
    if (itemId) match.sourceItemId = itemId;
    return match;
  }
  let id = itemId ?? nextId(state, "fc");
  while (calls.some((c) => c.itemId === id)) id = nextId(state, "fc");
  const entry = {
    itemId: id,
    sourceItemId: itemId,
    sourceCallId: callId,
    callId: hint.callId ?? hint.itemId ?? nextId(state, "call"),
    name: "",
    args: "",
    upstream: {},
    outputIndex: hint.outputIndex ?? state.lastOutputIndex,
    added: false,
    deltaForwarded: false,
    doneSeen: false,
    done: false
  };
  state.functionCalls.push(entry);
  return entry;
}
function absorbFunctionItem(entry, item, authoritative) {
  entry.upstream = { ...entry.upstream, ...item };
  const name = asString(item.name);
  if (name) entry.name = name;
  if (authoritative) entry.upstreamArgs = asString(item.arguments) ?? entry.upstreamArgs;
}
function resolveFunctionArgs(entry) {
  const args = entry.upstreamArgs || entry.args;
  if (!args) return void 0;
  try {
    return isRecord(JSON.parse(args)) ? args : void 0;
  } catch {
    return void 0;
  }
}
function functionItemPayload(entry, extra) {
  return {
    ...entry.upstream,
    type: "function_call",
    id: entry.itemId,
    call_id: entry.callId,
    name: entry.name,
    ...extra
  };
}
function functionAddedEvent(entry) {
  entry.added = true;
  return {
    type: "response.output_item.added",
    output_index: entry.outputIndex,
    item: functionItemPayload(entry, { arguments: "" })
  };
}
function functionDoneEvent(entry, args) {
  entry.done = true;
  entry.upstreamArgs = args;
  return {
    type: "response.output_item.done",
    output_index: entry.outputIndex,
    item: functionItemPayload(entry, { arguments: args, status: "completed" })
  };
}
function completeFunctionCall(entry, args, state) {
  if (entry.done) return [];
  if (!entry.sourceCallId) {
    while (state.finalCallIds?.has(entry.callId) || state.functionCalls.some((c) => c !== entry && c.callId === entry.callId)) {
      entry.callId = nextId(state, "call");
    }
  }
  const events = [];
  if (!entry.added) events.push(functionAddedEvent(entry));
  if (!entry.deltaForwarded && args.length > 0) {
    entry.deltaForwarded = true;
    events.push({
      type: "response.function_call_arguments.delta",
      item_id: entry.itemId,
      output_index: entry.outputIndex,
      delta: args
    });
  }
  events.push(functionDoneEvent(entry, args));
  return events;
}
function messageText(item) {
  if (typeof item.text === "string") return item.text;
  if (!Array.isArray(item.content)) return "";
  let out = "";
  for (const part of item.content) {
    if (isRecord(part) && typeof part.text === "string" && (part.type === "output_text" || part.type === "text")) {
      out += part.text;
    }
  }
  return out;
}
function messageEvents(state, event, item, index) {
  const added = event.type === "response.output_item.added";
  const delta = event.type === "response.output_text.delta";
  const final = event.type === void 0;
  const upstreamId = asString(delta ? event.item_id : item.id);
  let text = delta || added ? "" : messageText(item);
  let message = upstreamId ? state.messages.find((m) => m.upstreamId === upstreamId) : void 0;
  if (!message && !added) {
    const fits = (m) => !m.inOutput && (!upstreamId || !m.upstreamId) && (!text || text.startsWith(m.text)) && (!m.done || !delta && !!text);
    if (index === void 0) {
      if (state.lastMessage && fits(state.lastMessage)) message = state.lastMessage;
    } else {
      message = state.messages.find((m) => !m.done && m.index === index && fits(m)) ?? state.messages.find((m) => m.index === index && fits(m));
    }
    if (!message && final && text) message = state.messages.find((m) => !m.upstreamId && m.text && fits(m));
    if (message) message.upstreamId ??= upstreamId;
  }
  const events = [];
  if (message?.done) {
    if (final) message.inOutput = true;
    if (!text.startsWith(message.text) || text.length <= message.text.length) return [];
    text = text.slice(message.text.length);
    message.text += text;
    message = void 0;
  }
  if (!message) {
    if (!added && !delta && !text) return [];
    let id = upstreamId ?? nextId(state, "msg");
    while (state.messages.some((m) => m.id === id)) id = nextId(state, "msg");
    message = { id, upstreamId, index: index ?? state.lastOutputIndex, text: "", done: false };
    state.messages.push(message);
    events.push({
      ...added ? event : {},
      type: "response.output_item.added",
      output_index: message.index,
      item: added ? { ...item, id } : { type: "message", id }
    });
  }
  state.lastMessage = message;
  if (final) message.inOutput = true;
  state.lastOutputIndex = message.index;
  if (delta) {
    const chunk = typeof event.delta === "string" ? event.delta : "";
    message.text += chunk;
    events.push({ ...event, item_id: message.id, delta: chunk });
  } else if (!added) {
    if (text.length > message.text.length && text.startsWith(message.text)) {
      events.push({ type: "response.output_text.delta", item_id: message.id, delta: text.slice(message.text.length) });
      message.text = text;
    }
    message.done = true;
    events.push({ ...event, type: "response.output_item.done", output_index: message.index, item: { ...item, id: message.id } });
  }
  return events;
}
function incompleteCall(entry) {
  return normalizeErrorEvent({ error: {
    type: "invalid_response",
    code: "incomplete_function_call",
    message: "Incomplete or ambiguous upstream function call" + (entry ? ' "' + entry.callId + '"' : "") + "."
  } });
}
function contradictsInput(entry, input) {
  const previous = entry.upstreamArgs;
  if (!previous || typeof input !== "string" || !input || input === previous) return false;
  try {
    return !isDeepStrictEqual2(JSON.parse(input), JSON.parse(previous));
  } catch {
    return entry.done;
  }
}
function functionEvents(state, event, item, outputIndex, phase) {
  const entry = resolveFunctionCall(state, {
    itemId: asString(item.id),
    callId: asString(item.call_id),
    name: asString(item.name),
    outputIndex
  }, phase);
  if (!entry) return [incompleteCall()];
  if (phase === "completed") entry.inOutput = true;
  if (entry.name && asString(item.name) && item.name !== entry.name) return [incompleteCall(entry)];
  if (phase !== "added" && (item.status != null && item.status !== "completed" || contradictsInput(entry, item.arguments))) {
    entry.rejected = true;
    entry.doneSeen = true;
  }
  if (entry.done || entry.rejected) return [];
  absorbFunctionItem(entry, item, phase !== "added");
  state.lastFunctionCall = entry;
  state.lastOutputIndex = entry.outputIndex;
  if (phase === "added") {
    if (entry.added || !entry.sourceCallId || !entry.name) return [];
    return [{ ...event, ...functionAddedEvent(entry) }];
  }
  entry.doneSeen = true;
  if (!entry.name || !entry.sourceCallId && phase !== "completed") return [];
  const args = resolveFunctionArgs(entry);
  if (!args) return [];
  if (phase === "completed") return completeFunctionCall(entry, args, state);
  const events = [];
  if (!entry.added) events.push(functionAddedEvent(entry));
  events.push({ ...event, ...functionDoneEvent(entry, args) });
  return events;
}
function recoverFromCompletedOutput(response, state, complete) {
  const recovered = [];
  if (Array.isArray(response.output)) {
    for (const item of response.output) {
      if (isRecord(item) && typeof item.call_id === "string") (state.finalCallIds ??= /* @__PURE__ */ new Set()).add(item.call_id);
    }
    response.output.forEach((item, index) => {
      if (!isRecord(item)) return;
      if (item.type === "message") {
        recovered.push(...messageEvents(state, {}, item, index));
      } else if (complete && item.type === "function_call") {
        recovered.push(...functionEvents(state, {}, item, index, "completed"));
      }
    });
  }
  if (!complete) return recovered;
  for (const entry of state.functionCalls) {
    if (entry.rejected) return [...recovered, incompleteCall(entry)];
    if (entry.done) continue;
    const args = entry.doneSeen && entry.name && resolveFunctionArgs(entry);
    if (!args) return [...recovered, incompleteCall(entry)];
    recovered.push(...completeFunctionCall(entry, args, state));
  }
  return recovered;
}
function normalizeResponsesLiteEvent(event, state) {
  if (!isRecord(event) || typeof event.type !== "string") return [event];
  if (event.type === "error") return [normalizeErrorEvent(event)];
  if (event.type === "response.output_item.added" && isRecord(event.item)) {
    const outputIndex = typeof event.output_index === "number" ? event.output_index : state.lastOutputIndex;
    state.lastOutputIndex = outputIndex;
    if (event.item.type === "message") return messageEvents(state, event, event.item, outputIndex);
    if (event.item.type === "function_call") {
      return functionEvents(state, event, event.item, outputIndex, "added");
    }
    return [{ ...event, output_index: outputIndex }];
  }
  if (event.type === "response.output_item.done" && isRecord(event.item)) {
    const outputIndex = typeof event.output_index === "number" ? event.output_index : state.lastOutputIndex;
    if (event.item.type === "function_call") {
      return functionEvents(state, event, event.item, typeof event.output_index === "number" ? outputIndex : void 0, "done");
    }
    if (event.item.type === "message") {
      return messageEvents(state, event, event.item, typeof event.output_index === "number" ? event.output_index : void 0);
    }
    return [{ ...event, output_index: outputIndex }];
  }
  if (event.type === "response.output_text.delta") {
    return messageEvents(state, event, {}, typeof event.output_index === "number" ? event.output_index : void 0);
  }
  if (event.type === "response.function_call_arguments.delta" || event.type === "response.function_call_arguments.done") {
    const entry = resolveFunctionCall(state, {
      itemId: asString(event.item_id),
      callId: asString(event.call_id),
      outputIndex: typeof event.output_index === "number" ? event.output_index : void 0
    }, "arguments");
    if (!entry) return [incompleteCall()];
    if (event.type === "response.function_call_arguments.done" && contradictsInput(entry, event.arguments)) {
      entry.rejected = true;
      return [];
    }
    if (entry.done) return [];
    state.lastFunctionCall = entry;
    state.lastOutputIndex = entry.outputIndex;
    if (event.type === "response.function_call_arguments.done") {
      entry.upstreamArgs = asString(event.arguments) ?? entry.upstreamArgs;
      return entry.added ? [{ ...event, item_id: entry.itemId, output_index: entry.outputIndex }] : [];
    }
    const delta = typeof event.delta === "string" ? event.delta : "";
    entry.args += delta;
    if (!entry.added && state.functionCalls.some((c) => c.added && !c.done && c.outputIndex === entry.outputIndex)) return [];
    entry.deltaForwarded = true;
    return [{ ...event, item_id: entry.itemId, output_index: entry.outputIndex, delta }];
  }
  if (event.type === "response.completed" || event.type === "response.incomplete") {
    const response = isRecord(event.response) ? event.response : {};
    const recovered = recoverFromCompletedOutput(response, state, event.type === "response.completed");
    for (const message of state.messages) {
      if (message.done) continue;
      recovered.push({
        type: "response.output_item.done",
        output_index: message.index,
        item: { type: "message", id: message.id }
      });
      message.done = true;
    }
    return [...recovered, event];
  }
  return [event];
}
function toHeaderRecord(headers) {
  const out = {};
  if (!headers) return out;
  if (headers instanceof Headers) {
    headers.forEach((value, key) => {
      out[key] = value;
    });
  } else if (Array.isArray(headers)) {
    for (const [key, value] of headers) out[key] = value;
  } else {
    for (const [key, value] of Object.entries(headers)) out[key] = String(value);
  }
  return out;
}
function hasResponsesLiteHeader(headers) {
  return Object.entries(headers).some(
    ([k, v]) => k.toLowerCase() === RESPONSES_LITE_HEADER && v.toLowerCase() === "true"
  );
}
function bodyToString(body) {
  if (body == null) return "";
  if (typeof body === "string") return body;
  if (body instanceof Uint8Array) return Buffer.from(body).toString("utf8");
  if (body instanceof ArrayBuffer) return Buffer.from(new Uint8Array(body)).toString("utf8");
  return String(body);
}
function applyResponsesLiteShape(payload) {
  const reasoning = payload.reasoning && typeof payload.reasoning === "object" ? { ...payload.reasoning } : {};
  reasoning.context = "all_turns";
  return {
    ...payload,
    reasoning,
    parallel_tool_calls: false,
    store: false
  };
}
function createResponsesWebSocketFetch(wsUrl, log) {
  const debug = (msg) => {
    try {
      log?.(`ws: ${msg}`);
    } catch {
    }
  };
  return async (_input, init) => {
    const { WebSocket } = await import("ws");
    const headers = toHeaderRecord(init?.headers);
    headers["OpenAI-Beta"] = CODEX_RESPONSES_WEBSOCKETS_BETA;
    debug(`connecting ${wsUrl} headers=[${Object.keys(headers).join(", ")}]`);
    let payload = {};
    try {
      payload = JSON.parse(bodyToString(init?.body));
    } catch {
      payload = {};
    }
    if (hasResponsesLiteHeader(headers)) {
      payload = applyResponsesLiteShape(payload);
    }
    debug(
      `request type=response.create keys=${Object.keys(payload).sort().join(",")} toolCount=${Array.isArray(payload.tools) ? payload.tools.length : 0} store=${String(payload.store)} parallelToolCalls=${String(payload.parallel_tool_calls)} reasoningKeys=${recordKeys(payload.reasoning)}`
    );
    const outgoing = JSON.stringify({ type: "response.create", ...payload });
    const encoder = new TextEncoder();
    const signal = init?.signal;
    let release;
    const activity = streamActivity.getStore();
    let frameCount = 0;
    let closed = false;
    const normalizeState = createResponsesLiteNormalizeState();
    const stream = new ReadableStream({
      start(controller) {
        if (signal?.aborted) {
          controller.close();
          return;
        }
        const socket = new WebSocket(wsUrl, { headers });
        const close = () => {
          if (closed) return;
          release();
          controller.close();
        };
        release = () => {
          closed = true;
          signal?.removeEventListener("abort", close);
          try {
            socket.close();
          } catch {
          }
        };
        const fail = (message) => {
          if (closed) return;
          debug(`fail messageChars=${message.length}`);
          try {
            const [errorEvent] = normalizeResponsesLiteEvent({ type: "error", error: { message } }, normalizeState);
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(errorEvent)}

`));
          } catch {
          }
          close();
        };
        socket.on("open", () => {
          if (closed) {
            socket.close();
            return;
          }
          debug(`open \u2014 sending ${outgoing.length}B payload`);
          socket.send(outgoing);
        });
        socket.on("message", (data) => {
          if (closed) return;
          activity?.();
          const text = Array.isArray(data) ? Buffer.concat(data).toString("utf8") : data.toString("utf8");
          frameCount += 1;
          let event;
          try {
            event = JSON.parse(text);
          } catch {
            debug(`frame#${frameCount} non-json chars=${text.length}`);
            controller.enqueue(encoder.encode(`data: ${text.replace(/\r?\n/g, " ")}

`));
            return;
          }
          const frameType = isRecord(event) && typeof event.type === "string" ? event.type : void 0;
          if (frameCount <= 8 || frameType && TERMINAL_EVENT_TYPES.has(frameType)) debug(`frame#${frameCount} ${summarizeResponsesLiteEvent(event)}`);
          for (const next of normalizeResponsesLiteEvent(event, normalizeState)) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(next)}

`));
          }
          const type = isRecord(event) && typeof event.type === "string" ? event.type : void 0;
          if (type && TERMINAL_EVENT_TYPES.has(type)) {
            debug(`terminal event: ${type} (after ${frameCount} frames)`);
            close();
          }
        });
        socket.on("error", (err) => fail(err.message));
        socket.on("close", (code, reason) => {
          debug(`close code=${code} frames=${frameCount}${reason?.length ? ` reasonChars=${reason.length}` : ""}`);
          fail(`WebSocket closed before a terminal response (${code})`);
        });
        signal?.addEventListener("abort", close, { once: true });
      },
      cancel() {
        if (!closed) release();
      }
    });
    return new Response(stream, {
      status: 200,
      headers: { "content-type": "text/event-stream; charset=utf-8" }
    });
  };
}

// src/oauth/claude-code-identity.ts
function isClaudeCodeOAuthRoute(input) {
  return input.providerId !== void 0 && isProviderKind(input.providerId, "claude-code") && input.authType === "oauth";
}
function prependClaudeCodeBillingLine(system) {
  const line = buildClaudeCodeBillingSystemLine();
  if (!system?.trim()) return line;
  if (system.startsWith(line)) return system;
  return `${line}

${system}`;
}
function mergeProviderOptions(a, b) {
  if (!a && !b) return void 0;
  if (!a) return b;
  if (!b) return a;
  const keys = /* @__PURE__ */ new Set([...Object.keys(a), ...Object.keys(b)]);
  const out = {};
  for (const key of keys) {
    out[key] = { ...a[key] ?? {}, ...b[key] ?? {} };
  }
  return out;
}
function claudeCodeProviderOptions(input, sdkParams) {
  const seed = input.oauthAccountId ?? input.apiKey;
  const { userId } = injectClaudeIdentity({}, input.providerData, seed);
  const betaBody = {
    ...sdkParams.instructions ? { system: [{ type: "text", text: sdkParams.instructions }] } : {},
    ...sdkParams.tools ? { tools: Object.keys(sdkParams.tools).map((name) => ({ name })) } : {}
  };
  return {
    anthropic: {
      metadata: { userId },
      anthropicBeta: selectBetaFlags(betaBody, input.upstreamModelId).split(",").filter(Boolean)
    }
  };
}
function applyClaudeCodeOAuthIdentity(input, sdkParams) {
  if (!isClaudeCodeOAuthRoute(input)) return sdkParams;
  sdkParams.instructions = prependClaudeCodeBillingLine(sdkParams.instructions);
  sdkParams.providerOptions = mergeProviderOptions(
    sdkParams.providerOptions,
    claudeCodeProviderOptions(input, sdkParams)
  );
  return sdkParams;
}

// src/gateway-protocol.ts
import { createHash as createHash2 } from "crypto";
import { existsSync as existsSync3, mkdirSync as mkdirSync2, readFileSync as readFileSync2, renameSync as renameSync2, unlinkSync, writeFileSync } from "fs";
import { dirname as dirname2, join as join3 } from "path";
var DUAL_PROVIDER_IDS = /* @__PURE__ */ new Set([
  "zen",
  "go",
  "opencode",
  "opencode-zen",
  "opencode-go",
  "openrouter",
  "commandcode",
  "command-code"
]);
function normalizedRoot(baseURL) {
  return baseURL.replace(/\/+$/, "").replace(/\/v1$/i, "");
}
function isKnownDualHost(providerId, baseURL) {
  if (!baseURL) return false;
  let parsed;
  try {
    parsed = new URL(baseURL);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();
  const id = providerId?.trim().toLowerCase();
  if (host === "api.a2agent.me" && (path === "/" || path === "/v1" || path === "/v1/")) return true;
  if (host === "opencode.ai" && path.includes("/zen")) return true;
  if (host === "openrouter.ai" && path.includes("/api")) return true;
  if (host === "commandcode.ai" || host.endsWith(".commandcode.ai")) {
    if (path.includes("/provider")) return true;
  }
  return id !== void 0 && DUAL_PROVIDER_IDS.has(providerKind(id)) && (host === "opencode.ai" || host === "openrouter.ai" || host === "commandcode.ai");
}
function isDualProtocolGateway(providerId, baseURL) {
  return isKnownDualHost(providerId, baseURL);
}
function resolveProtocolAlternative(input) {
  if (!isDualProtocolGateway(input.providerId, input.baseURL)) return null;
  if (!input.baseURL) return null;
  const root = normalizedRoot(input.baseURL);
  if (input.modelFormat === "openai") {
    return {
      modelFormat: "anthropic",
      npm: "@ai-sdk/anthropic",
      baseURL: root,
      upstreamUrl: `${root}/v1/messages`
    };
  }
  const openaiRoot = `${root}/v1`;
  const openrouter = input.providerId?.trim().toLowerCase() === "openrouter" || input.npm === "@openrouter/ai-sdk-provider" || root.includes("openrouter.ai");
  return {
    modelFormat: "openai",
    npm: openrouter ? "@openrouter/ai-sdk-provider" : "@ai-sdk/openai-compatible",
    baseURL: openaiRoot,
    upstreamUrl: `${openaiRoot}/chat/completions`
  };
}
function errorText(value) {
  if (typeof value === "string") return value;
  if (!value || typeof value !== "object") return "";
  const record = value;
  const pieces = [record.message, record.responseBody, record.code].filter((item) => typeof item === "string");
  return pieces.join(" ");
}
function findErrorField(error, field, depth = 0) {
  if (!error || typeof error !== "object" || depth > 3) return void 0;
  const record = error;
  if (record[field] !== void 0) return record[field];
  return findErrorField(record.cause, field, depth + 1) ?? findErrorField(record.lastError, field, depth + 1);
}
function classifyProtocolFailure(error) {
  const statusValue = findErrorField(error, "statusCode") ?? findErrorField(error, "status");
  const status = typeof statusValue === "number" ? statusValue : void 0;
  const text = errorText(error) + " " + errorText(findErrorField(error, "cause")) + " " + errorText(findErrorField(error, "responseBody"));
  const lower = text.toLowerCase();
  if (lower.includes("abort") || lower.includes("cancel")) {
    return { retryable: false, status, reason: "request cancelled" };
  }
  if (lower.includes("type validation failed") && lower.includes("content_block")) {
    return { retryable: true, status, reason: "provider sent a malformed stream for the selected API format" };
  }
  if (lower.includes("not supported for format")) {
    return { retryable: true, status, reason: "provider rejected the selected API format" };
  }
  if (status === 401 || status === 403 || status === 429 || /invalid (api )?key|authentication|quota|billing|not in plan|model_not_in_plan/.test(lower)) {
    return { retryable: false, status, reason: "authentication or quota failure" };
  }
  if (/context (length|window)|too many tokens|maximum context|prompt is too long|input is too long|exceeds the maximum number of tokens|image exceeds|image too large|invalid tool|tool schema|moderation/.test(lower)) {
    return { retryable: false, status, reason: "request content was rejected" };
  }
  const explicitProtocol = status === 405 || status === 415 || status !== void 0 && [400, 404, 422].includes(status) && /endpoint|method|protocol|messages|chat\/completions|chat completions|anthropic/.test(lower);
  if (explicitProtocol) {
    return { retryable: true, status, reason: "provider rejected the selected API format" };
  }
  if (status === 500) {
    return { retryable: true, status, reason: "gateway returned an early internal error" };
  }
  return { retryable: false, status, reason: "failure is not attributable to API format" };
}
var remembered = /* @__PURE__ */ new Map();
var PREFERENCE_TTL_MS = 24 * 60 * 60 * 1e3;
var FAILURE_COOLDOWN_MS = 5 * 60 * 1e3;
var loadedPersistentPath = null;
function persistentPath() {
  return join3(getAppHome(), "protocol-cache.json");
}
function loadPersistent(now = Date.now()) {
  const path = persistentPath();
  if (loadedPersistentPath === path) return;
  remembered.clear();
  loadedPersistentPath = path;
  try {
    if (!existsSync3(path)) return;
    const raw = JSON.parse(readFileSync2(path, "utf8"));
    for (const [key, entry] of Object.entries(raw)) {
      if (!entry || entry.protocol !== void 0 && entry.protocol !== "openai" && entry.protocol !== "anthropic") continue;
      if (typeof entry.expiresAt !== "number" || entry.expiresAt <= now) continue;
      if (entry.cooldownUntil !== void 0 && typeof entry.cooldownUntil !== "number") continue;
      remembered.set(key, entry);
    }
  } catch {
  }
}
function savePersistent() {
  const path = persistentPath();
  try {
    mkdirSync2(dirname2(path), { recursive: true, mode: 448 });
    const live = {};
    const now = Date.now();
    for (const [key, entry] of remembered) {
      if (entry.expiresAt > now) live[key] = entry;
    }
    const tempPath = `${path}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`;
    writeFileSync(tempPath, `${JSON.stringify(live)}
`, { mode: 384 });
    renameSync2(tempPath, path);
  } catch {
  }
}
function protocolCacheKey(parts) {
  const credentialFingerprint = createHash2("sha256").update(parts.apiKey ?? "").update("\0").update(JSON.stringify(Object.entries(parts.headers ?? {}).sort(([a], [b]) => a.localeCompare(b)))).digest("hex");
  return createHash2("sha256").update(JSON.stringify({
    providerId: parts.providerId ?? "",
    modelId: parts.modelId,
    protocol: parts.protocol ?? "",
    baseURL: parts.baseURL ?? "",
    alternativeURL: parts.alternativeURL ?? "",
    credentialFingerprint
  })).digest("hex");
}
function rememberedProtocol(key, now = Date.now()) {
  loadPersistent(now);
  const entry = remembered.get(key);
  if (!entry) return void 0;
  if (entry.expiresAt <= now) {
    remembered.delete(key);
    savePersistent();
    return void 0;
  }
  if (entry.cooldownUntil !== void 0 && entry.cooldownUntil > now) return void 0;
  if (!entry.protocol) return void 0;
  return entry.protocol;
}
function rememberProtocol(key, protocol, now = Date.now()) {
  loadPersistent(now);
  remembered.set(key, { protocol, expiresAt: now + PREFERENCE_TTL_MS });
  savePersistent();
}
function protocolCooldownActive(key, now = Date.now()) {
  loadPersistent(now);
  const entry = remembered.get(key);
  if (!entry) return false;
  if (entry.expiresAt <= now) {
    remembered.delete(key);
    savePersistent();
    return false;
  }
  return entry.cooldownUntil !== void 0 && entry.cooldownUntil > now;
}
function rememberProtocolFailure(key, now = Date.now()) {
  loadPersistent(now);
  remembered.set(key, {
    expiresAt: now + PREFERENCE_TTL_MS,
    cooldownUntil: now + FAILURE_COOLDOWN_MS
  });
  savePersistent();
}

// src/no-key-sentinel.ts
var NO_KEY_SENTINELS = /* @__PURE__ */ new Set(["local", "anonymous"]);
function isNoKeySentinel(key) {
  return NO_KEY_SENTINELS.has((key ?? "").trim().toLowerCase());
}
function wireApiKey(key) {
  const trimmed = (key ?? "").trim();
  return isNoKeySentinel(trimmed) ? "" : trimmed;
}

// src/provider-factory.ts
var RESPONSES_ONLY_PREFIXES = [
  "gpt-5-codex",
  "gpt-5-pro",
  "gpt-5.2-pro",
  "o3",
  "o4"
];
var factoryCache = /* @__PURE__ */ new Map();
function modelPrefersResponsesApi(modelId) {
  const lower = modelId.toLowerCase();
  if (RESPONSES_ONLY_PREFIXES.some((prefix) => lower === prefix || lower.startsWith(`${prefix}-`))) {
    return true;
  }
  const gpt5Minor = lower.match(/^gpt-5\.(\d+)(?:-|$)/);
  if (gpt5Minor && Number(gpt5Minor[1]) >= 4) return true;
  if (lower.startsWith("gpt-") && lower.includes("-codex")) return true;
  if (lower.startsWith("grok-") && (lower.includes("multi-agent") || lower.includes("multiagent"))) return true;
  return false;
}
var OPENAI_CHAT_COMPLETIONS_ONLY = [
  "davinci-002",
  "babbage-002",
  "gpt-3.5-turbo-instruct"
];
function shouldUseOpenAiResponsesEndpoint(modelId) {
  return !OPENAI_CHAT_COMPLETIONS_ONLY.includes(modelId.toLowerCase());
}
function isSdkMigratedNpm(npm) {
  return !!npm && npm !== "@ai-sdk/anthropic";
}
function maxToolsForNpm(npm) {
  return npm === "@ai-sdk/groq" ? 128 : void 0;
}
function resolveProviderNpm(npm) {
  return npm === "venice-ai-sdk-provider" ? "@ai-sdk/openai-compatible" : npm;
}
var OPENROUTER_BLIND_MAX_OUTPUT_TOKENS = 65536;
function createOpenRouterFetch(fetchImpl = globalThis.fetch) {
  return async (input, init) => {
    if (!init || typeof init.body !== "string") {
      return fetchImpl(input, init);
    }
    let parsed;
    try {
      parsed = JSON.parse(init.body);
    } catch {
      return fetchImpl(input, init);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return fetchImpl(input, init);
    }
    const body = parsed;
    if (body.max_tokens !== OPENROUTER_BLIND_MAX_OUTPUT_TOKENS) {
      return fetchImpl(input, init);
    }
    const { max_tokens: _blindCap, ...withoutBlindCap } = body;
    return fetchImpl(input, {
      ...init,
      body: JSON.stringify(withoutBlindCap)
    });
  };
}
var GOOGLE_THINKING_LEVEL_HEADER = "x-relay-google-thinking-level";
function stripHeaderEntry(headers, headerName) {
  if (!headers) return { value: void 0, headers };
  const target = headerName.toLowerCase();
  if (headers instanceof Headers) {
    const value2 = headers.get(headerName) ?? void 0;
    if (!headers.has(headerName)) return { value: value2, headers };
    const next2 = new Headers(headers);
    next2.delete(headerName);
    return { value: value2, headers: next2 };
  }
  if (Array.isArray(headers)) {
    let value2;
    const next2 = [];
    for (const [k, v] of headers) {
      if (k.toLowerCase() === target) value2 = v;
      else next2.push([k, v]);
    }
    return { value: value2, headers: value2 !== void 0 ? next2 : headers };
  }
  let value;
  let found = false;
  const next = {};
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === target) {
      value = v;
      found = true;
    } else if (v !== void 0) {
      next[k] = v;
    }
  }
  return { value, headers: found ? next : headers };
}
function extractGoogleThinkingLevelHeader(init, input) {
  const fromInit = stripHeaderEntry(init?.headers, GOOGLE_THINKING_LEVEL_HEADER);
  if (fromInit.value !== void 0) {
    return {
      level: fromInit.value,
      init: { ...init, headers: fromInit.headers }
    };
  }
  if (typeof Request !== "undefined" && input instanceof Request && input.headers.has(GOOGLE_THINKING_LEVEL_HEADER)) {
    const level = input.headers.get(GOOGLE_THINKING_LEVEL_HEADER) ?? void 0;
    const headers = new Headers(init?.headers ?? input.headers);
    headers.delete(GOOGLE_THINKING_LEVEL_HEADER);
    return { level, init: { ...init, headers } };
  }
  return { level: void 0, init };
}
function applyGoogleThinkingLevelToBody(body, thinkingLevel) {
  if (!thinkingLevel || !body || typeof body !== "object" || Array.isArray(body)) return;
  const record = body;
  const rawGen = record.generationConfig;
  const gen = rawGen && typeof rawGen === "object" && !Array.isArray(rawGen) ? rawGen : {};
  const rawThinking = gen.thinkingConfig;
  const thinking = rawThinking && typeof rawThinking === "object" && !Array.isArray(rawThinking) ? rawThinking : {};
  record.generationConfig = {
    ...gen,
    thinkingConfig: { ...thinking, thinkingLevel }
  };
}
function wrapGoogleThinkingLevelFetch(fetchImpl = globalThis.fetch) {
  return async (input, init) => {
    const { level, init: cleanInit } = extractGoogleThinkingLevelHeader(init, input);
    if (!level || !cleanInit || typeof cleanInit.body !== "string") {
      return fetchImpl(input, cleanInit);
    }
    try {
      const parsed = JSON.parse(cleanInit.body);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        applyGoogleThinkingLevelToBody(parsed, level);
        return fetchImpl(input, { ...cleanInit, body: JSON.stringify(parsed) });
      }
    } catch {
    }
    return fetchImpl(input, cleanInit);
  };
}
function encodeGoogleThinkingLevelWorkaround(params) {
  const opts = params.providerOptions;
  const googleOpts = opts?.google;
  const thinkingConfig = googleOpts?.thinkingConfig;
  if (thinkingConfig?.thinkingLevel !== "xhigh") return params;
  return {
    ...params,
    headers: {
      ...params.headers,
      [GOOGLE_THINKING_LEVEL_HEADER]: "xhigh"
    },
    providerOptions: {
      ...opts,
      google: {
        ...googleOpts,
        thinkingConfig: {
          ...thinkingConfig,
          thinkingLevel: "high"
        }
      }
    }
  };
}
function findCreateFactory(mod) {
  for (const value of Object.values(mod)) {
    if (typeof value === "function" && value.name.startsWith("create")) {
      return value;
    }
  }
  throw new Error("No create* factory export found in provider package");
}
async function loadSdkProviderFactory(npm) {
  let cached2 = factoryCache.get(npm);
  if (!cached2) {
    cached2 = (async () => {
      try {
        const mod = await import(npm);
        return findCreateFactory(mod);
      } catch (err) {
        const code = err && typeof err === "object" && "code" in err ? err.code : void 0;
        if (code === "ERR_MODULE_NOT_FOUND") {
          throw new Error(`SDK provider package not installed: ${npm}. Run: npm install ${npm}`);
        }
        throw err;
      }
    })();
    factoryCache.set(npm, cached2);
    cached2.catch(() => factoryCache.delete(npm));
  }
  return cached2;
}
async function createLanguageModelSingle(spec) {
  const npm = resolveProviderNpm(spec.npm);
  const { modelId, apiKey, baseURL } = spec;
  if (npm === VERTEX_ANTHROPIC_NPM) {
    const { resolveVertexProject, resolveVertexLocation } = await import("./vertex-env-XUIFWCCD.js");
    const project = spec.vertex?.project || resolveVertexProject();
    if (!project) {
      throw new Error("Vertex project is required for @ai-sdk/google-vertex/anthropic: set ANTHROPIC_VERTEX_PROJECT_ID (or GOOGLE_CLOUD_PROJECT)");
    }
    const { createVertexAnthropic } = await import("@ai-sdk/google-vertex/anthropic");
    const vertex = createVertexAnthropic({
      fetch: activityFetch(),
      project,
      location: spec.vertex?.location || resolveVertexLocation()
    });
    return vertex(modelId);
  }
  if (npm === "@ai-sdk/openai") {
    const { createOpenAI } = await import("@ai-sdk/openai");
    const accountId = spec.authType === "oauth" ? spec.oauthAccountId ?? extractOpenAiAccountId({ access_token: apiKey }) : void 0;
    const oauthOptions = spec.authType === "oauth" ? {
      apiKey,
      baseURL: "https://chatgpt.com/backend-api/codex",
      headers: {
        ...accountId ? { "ChatGPT-Account-Id": accountId } : {},
        originator: "relay-ai",
        ...spec.sessionId ? { session_id: openAiSessionHeader(spec.sessionId) } : {},
        // Responses-Lite models (backend prefer_websockets/use_responses_lite,
        // e.g. gpt-5.6-luna) require these on the request. The version is
        // resolved at runtime (npm latest → installed CLI → bundled
        // fallback) so new model gates don't need a Relay release.
        ...spec.useResponsesLite ? { version: await resolveCodexClientVersion(), "x-openai-internal-codex-responses-lite": "true" } : {}
      },
      // Models the backend flags with prefer_websockets are only served over
      // the WebSocket Responses transport, not HTTP.
      ...spec.preferWebSockets ? { fetch: createResponsesWebSocketFetch(CODEX_RESPONSES_LITE_WS_URL, spec.onDebug) } : {}
    } : { apiKey };
    const openai = createOpenAI({ ...oauthOptions, fetch: activityFetch("fetch" in oauthOptions ? oauthOptions.fetch : void 0) });
    return shouldUseOpenAiResponsesEndpoint(modelId) ? openai.responses(modelId) : openai.chat(modelId);
  }
  if (npm === "@ai-sdk/xai") {
    const { createXai } = await import("@ai-sdk/xai");
    const xai = createXai({ apiKey, fetch: activityFetch() });
    return modelPrefersResponsesApi(modelId) ? xai.responses(modelId) : xai(modelId);
  }
  if (npm === "@ai-sdk/google") {
    const { createGoogleGenerativeAI } = await import("@ai-sdk/google");
    const google = createGoogleGenerativeAI({ apiKey, fetch: wrapGoogleThinkingLevelFetch(activityFetch()) });
    return google(modelId);
  }
  if (npm === "@ai-sdk/anthropic") {
    const { createAnthropic } = await import("@ai-sdk/anthropic");
    const root = baseURL?.replace(/\/v1\/?$/, "").replace(/\/$/, "");
    const bearerGateway = ["openrouter", "a2agent"].includes(providerKind(spec.providerId?.trim().toLowerCase() ?? "")) || root?.includes("openrouter.ai") === true || root === "https://api.a2agent.me";
    const anthropicOptions = spec.authType === "oauth" || bearerGateway ? {
      authToken: apiKey,
      ...spec.providerId && isProviderKind(spec.providerId, "claude-code") ? {
        headers: {
          "User-Agent": CLAUDE_CODE_USER_AGENT,
          "x-app": "cli",
          "X-Claude-Code-Session-Id": injectClaudeIdentity(
            {},
            spec.providerData,
            spec.oauthAccountId ?? apiKey
          ).sessionId
        }
      } : {}
    } : spec.providerId?.startsWith("custom-") ? { apiKey, headers: { Authorization: `Bearer ${apiKey}` } } : { apiKey };
    if (spec.headers) {
      anthropicOptions.headers = { ...anthropicOptions.headers, ...spec.headers };
    }
    if (spec.authType === "oauth" && spec.refreshToken) {
      anthropicOptions.fetch = createOAuthRetryFetch(apiKey, spec.refreshToken, spec.onTokenRefreshed);
    }
    const officialApi = !root || root === "https://api.anthropic.com";
    if (spec.authType === "oauth" || !officialApi) {
      anthropicOptions.fetch = withoutThinkingBinding(anthropicOptions.fetch);
    }
    anthropicOptions.fetch = activityFetch(anthropicOptions.fetch);
    if (officialApi) {
      return createAnthropic(anthropicOptions)(modelId);
    }
    const sdkBase = baseURL.endsWith("/v1") ? baseURL : `${root}/v1`;
    return createAnthropic({ ...anthropicOptions, baseURL: sdkBase })(modelId);
  }
  let model;
  if (npm === "@ai-sdk/openai-compatible") {
    const { createOpenAICompatible } = await import("@ai-sdk/openai-compatible");
    const runtimeApiKey = formatClineRuntimeCredential(spec.providerId, spec.authType, wireApiKey(apiKey));
    const options = {
      name: spec.providerId ?? "openai-compatible",
      baseURL: baseURL ?? "",
      // A2Agent only returns token/cache usage on streaming requests when asked.
      // Without this, Claude/Gemini/Core display zero cache reads even on a hit.
      ...providerKind(spec.providerId?.trim().toLowerCase() ?? "") === "a2agent" ? { includeUsage: true } : {},
      ...runtimeApiKey.trim() ? { apiKey: runtimeApiKey } : {},
      ...spec.headers ? { headers: spec.headers } : {},
      ...isClinePassOAuth(spec.providerId, spec.authType) && spec.refreshToken ? {
        fetch: createClinePassOAuthFetch(
          wireApiKey(apiKey),
          spec.refreshToken,
          spec.onTokenRefreshed
        )
      } : {}
    };
    model = createOpenAICompatible({
      ...options,
      ...isDeepSeekReasoningModel(modelId) || /^https:\/\/api\.deepseek\.com(?:\/|$)/.test(baseURL ?? "") ? { transformRequestBody: withDeepSeekReasoningField } : {},
      fetch: activityFetch("fetch" in options ? options.fetch : void 0, { chatCompletions: true })
    })(modelId);
  } else if (npm === "@openrouter/ai-sdk-provider") {
    const { createOpenRouter } = await import("@openrouter/ai-sdk-provider");
    model = createOpenRouter({
      apiKey,
      baseURL,
      fetch: activityFetch(createOpenRouterFetch()),
      ...spec.headers ? { headers: spec.headers } : {}
    })(modelId);
  } else {
    const create = await loadSdkProviderFactory(npm);
    const perplexity = npm === "@ai-sdk/perplexity" ? getTemplateById("perplexity") : void 0;
    const headers = perplexity?.headers && (!baseURL || baseURL.replace(/\/$/, "") === perplexity.defaultBaseUrl) ? mergeHeaders(perplexity.headers, spec.headers) : spec.headers;
    const provider = create({
      fetch: activityFetch(),
      apiKey,
      ...baseURL ? { baseURL } : {},
      ...headers ? { headers } : {}
    });
    model = provider(modelId);
  }
  const isReasoning = modelId.toLowerCase().match(/deepseek-r1|think|reasoning|qwq/);
  if (isReasoning) {
    return wrapLanguageModel({
      model,
      middleware: [extractReasoningMiddleware({ tagName: "think" })]
    });
  }
  return model;
}
function protocolForNpm(npm) {
  return npm === "@ai-sdk/anthropic" ? "anthropic" : "openai";
}
function isSemanticStreamPart(part) {
  if (!part || typeof part !== "object") return false;
  const type = part.type;
  return type === "text-start" || type === "text-delta" || type === "reasoning-start" || type === "reasoning-delta" || type === "tool-input-start" || type === "tool-input-delta" || type === "tool-input-end" || type === "tool-call" || type === "tool-result" || type === "tool-approval-request";
}
var MAX_PROTOCOL_PRELUDE_BYTES = 64 * 1024;
var MAX_PROTOCOL_PRELUDE_EVENTS = 256;
function streamPartBytes(part) {
  try {
    return JSON.stringify(part)?.length ?? 0;
  } catch {
    return 0;
  }
}
function createProtocolFallbackMiddleware(alternate, primaryProtocol, alternateProtocol, cacheKey, onDebug) {
  const alternateModel = alternate;
  const note = (message) => {
    onDebug?.(`[protocol-fallback] ${message}`);
  };
  const attemptOrder = (runPrimary, runAlternate) => rememberedProtocol(cacheKey) === alternateProtocol ? { first: runAlternate, second: runPrimary, firstProtocol: alternateProtocol, secondProtocol: primaryProtocol } : { first: runPrimary, second: runAlternate, firstProtocol: primaryProtocol, secondProtocol: alternateProtocol };
  const surfacedError = (firstError, secondError) => classifyProtocolFailure(secondError).retryable ? firstError : secondError;
  return {
    specificationVersion: "v4",
    wrapGenerate: async ({ doGenerate, params }) => {
      params.abortSignal?.throwIfAborted();
      if (protocolCooldownActive(cacheKey)) return doGenerate();
      const { first, second, firstProtocol, secondProtocol } = attemptOrder(
        doGenerate,
        () => alternateModel.doGenerate(params)
      );
      try {
        const result = await first();
        params.abortSignal?.throwIfAborted();
        rememberProtocol(cacheKey, firstProtocol);
        return result;
      } catch (error) {
        params.abortSignal?.throwIfAborted();
        const failure = classifyProtocolFailure(error);
        if (!failure.retryable) throw error;
        note(`${firstProtocol} failed (${failure.reason}${failure.status ? `, HTTP ${failure.status}` : ""}); retrying ${secondProtocol}`);
        let result;
        try {
          result = await second();
        } catch (alternateError) {
          params.abortSignal?.throwIfAborted();
          const alternateFailure = classifyProtocolFailure(alternateError);
          note(`${secondProtocol} failed after fallback (${alternateFailure.reason}${alternateFailure.status ? `, HTTP ${alternateFailure.status}` : ""})`);
          rememberProtocolFailure(cacheKey);
          throw surfacedError(error, alternateError);
        }
        params.abortSignal?.throwIfAborted();
        rememberProtocol(cacheKey, secondProtocol);
        return result;
      }
    },
    wrapStream: async ({ doStream, params, model }) => {
      const signal = params.abortSignal;
      signal?.throwIfAborted();
      if (protocolCooldownActive(cacheKey)) return doStream();
      const { first, second, firstProtocol, secondProtocol } = attemptOrder(
        (options) => model.doStream(options),
        (options) => alternateModel.doStream(options)
      );
      let switched = false;
      let cancelled = false;
      let retry;
      const fallback = async (cause, empty = false) => {
        signal?.throwIfAborted();
        const failure = classifyProtocolFailure(cause);
        if (cancelled || switched || !empty && !failure.retryable) throw cause;
        switched = true;
        note(`${firstProtocol} stream failed (${failure.reason}${failure.status ? `, HTTP ${failure.status}` : ""}); retrying ${secondProtocol}`);
        try {
          retry = new AbortController();
          const abortSignal = signal ? AbortSignal.any([signal, retry.signal]) : retry.signal;
          return await second({ ...params, abortSignal });
        } catch (error) {
          signal?.throwIfAborted();
          if (!cancelled) {
            const detail = classifyProtocolFailure(error);
            note(`${secondProtocol} stream failed after fallback (${detail.reason}${detail.status ? `, HTTP ${detail.status}` : ""})`);
            rememberProtocolFailure(cacheKey);
          }
          throw surfacedError(cause, error);
        }
      };
      let result;
      try {
        result = await first(params);
      } catch (error) {
        result = await fallback(error);
      }
      let reader = result.stream.getReader();
      let prelude = [];
      let bytes = 0;
      let committed = false;
      let semantic = false;
      let terminal = false;
      let onAbort;
      const stop = (reason) => {
        cancelled = true;
        signal?.removeEventListener("abort", onAbort);
        retry?.abort(reason);
        void reader.cancel(reason).catch(() => {
        });
        reader.releaseLock();
      };
      const switchReader = async (error, empty = false) => {
        void reader.cancel().catch(() => {
        });
        const next = await fallback(error, empty);
        if (cancelled) {
          void next.stream.cancel().catch(() => {
          });
          return;
        }
        reader.releaseLock();
        reader = next.stream.getReader();
        prelude = [];
        terminal = false;
      };
      const stream = new ReadableStream({
        start(controller) {
          onAbort = () => {
            stop(signal?.reason);
            controller.error(signal?.reason);
          };
          if (signal?.aborted) onAbort();
          else signal?.addEventListener("abort", onAbort, { once: true });
        },
        async pull(controller) {
          try {
            while (!cancelled) {
              let next;
              try {
                next = await reader.read();
              } catch (error) {
                if (switched && !cancelled) rememberProtocolFailure(cacheKey);
                if (committed || switched) throw error;
                await switchReader(error);
                continue;
              }
              if (cancelled) return;
              if (next.done) {
                if (!switched && !committed && terminal) {
                  await switchReader(new Error("provider returned an empty response"), true);
                  continue;
                }
                if (switched) {
                  if (semantic && terminal) rememberProtocol(cacheKey, secondProtocol);
                  else rememberProtocolFailure(cacheKey);
                }
                signal?.removeEventListener("abort", onAbort);
                reader.releaseLock();
                controller.close();
                return;
              }
              const part = next.value;
              if (!switched && !committed && part?.type === "error") {
                await switchReader(part.error ?? part);
                continue;
              }
              semantic ||= isSemanticStreamPart(part);
              terminal ||= part?.type === "finish";
              if (switched || committed) {
                controller.enqueue(part);
                return;
              }
              prelude.push(part);
              bytes += streamPartBytes(part);
              if (semantic || prelude.length >= MAX_PROTOCOL_PRELUDE_EVENTS || bytes >= MAX_PROTOCOL_PRELUDE_BYTES) {
                committed = true;
                for (const pending of prelude) controller.enqueue(pending);
                prelude = [];
                return;
              }
            }
          } catch (error) {
            if (!cancelled) {
              stop(error);
              controller.error(error);
            }
          }
        },
        cancel: stop
      });
      return { ...result, stream };
    }
  };
}
var ANTHROPIC_MAX_CACHE_BREAKPOINTS = 4;
var ANTHROPIC_CACHE_BREAKPOINT = { anthropic: { cacheControl: { type: "ephemeral" } } };
function hasAnthropicCacheControl(options) {
  const anthropic = options?.anthropic;
  return anthropic?.cacheControl != null || anthropic?.cache_control != null;
}
function withCacheBreakpoint(item) {
  const existing = item.providerOptions;
  return { ...item, providerOptions: deepMergeProviderOptions(existing, ANTHROPIC_CACHE_BREAKPOINT) };
}
function lastIndexWhere(items, match) {
  for (let i = items.length - 1; i >= 0; i--) if (match(items[i])) return i;
  return -1;
}
function applyAnthropicPromptCaching(params) {
  const callerMarked = params.prompt.some(
    (message) => hasAnthropicCacheControl(message.providerOptions) || Array.isArray(message.content) && message.content.some((part) => hasAnthropicCacheControl(part.providerOptions))
  ) || params.tools?.some((t) => hasAnthropicCacheControl(t.providerOptions));
  if (callerMarked) return params;
  let remaining = ANTHROPIC_MAX_CACHE_BREAKPOINTS;
  let tools = params.tools;
  const lastFunctionTool = tools ? lastIndexWhere(tools, (t) => t.type === "function") : -1;
  if (tools && lastFunctionTool >= 0) {
    tools = tools.map((t, i) => i === lastFunctionTool ? withCacheBreakpoint(t) : t);
    remaining--;
  }
  const prompt = [...params.prompt];
  const lastSystem = lastIndexWhere(prompt, (m) => m.role === "system");
  if (lastSystem >= 0) {
    prompt[lastSystem] = withCacheBreakpoint(prompt[lastSystem]);
    remaining--;
  }
  for (let i = prompt.length - 1; i >= 0 && remaining > 0; i--) {
    const message = prompt[i];
    if (message.role !== "user" && message.role !== "tool") continue;
    prompt[i] = withCacheBreakpoint(message);
    remaining--;
  }
  return { ...params, prompt, ...tools ? { tools } : {} };
}
function openAiSessionDigest(sessionId) {
  return createHash3("sha256").update(`relay-ai:prompt-cache:${sessionId}`).digest("hex").slice(0, 32);
}
function openAiPromptCacheOptions(npm, sessionId) {
  if (npm !== "@ai-sdk/openai" || !sessionId) return void 0;
  return { openai: { promptCacheKey: openAiSessionDigest(sessionId) } };
}
function openAiSessionHeader(sessionId) {
  const h = openAiSessionDigest(sessionId);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
function withProviderRequestDefaults(model, spec) {
  const npm = resolveProviderNpm(spec.npm);
  const defaults = deepMergeProviderOptions(thinkingProviderOptions(npm), openAiPromptCacheOptions(npm, spec.sessionId));
  const claudeOAuth = isClaudeCodeOAuthRoute(spec);
  const anthropicCaching = npm === "@ai-sdk/anthropic" || npm === VERTEX_ANTHROPIC_NPM;
  if (!defaults && !claudeOAuth && !anthropicCaching && npm !== "@ai-sdk/alibaba") return model;
  return wrapLanguageModel({
    model,
    middleware: {
      specificationVersion: "v4",
      transformParams: async ({ params }) => {
        let prompt = params.prompt;
        let providerOptions = deepMergeProviderOptions(defaults, params.providerOptions);
        if (claudeOAuth) {
          const identity = applyClaudeCodeOAuthIdentity({ ...spec, upstreamModelId: spec.modelId }, {
            instructions: prompt.filter((p) => p.role === "system").map((p) => p.content).join("\n\n"),
            tools: params.tools?.length ? Object.fromEntries(params.tools.map((t) => [t.name, {}])) : void 0
          });
          if (!prompt.some((p) => p.role === "system" && p.content.startsWith(CLAUDE_CODE_BILLING_HEADER_PREFIX))) {
            prompt = [{ role: "system", content: buildClaudeCodeBillingSystemLine() }, ...prompt];
          }
          const extraBeta = providerOptions?.anthropic?.anthropicBeta;
          providerOptions = deepMergeProviderOptions(providerOptions, identity.providerOptions);
          if (Array.isArray(extraBeta)) {
            providerOptions.anthropic.anthropicBeta = [.../* @__PURE__ */ new Set([
              ...identity.providerOptions.anthropic.anthropicBeta,
              ...extraBeta
            ])];
          }
        }
        if (npm === "@ai-sdk/alibaba" && prompt.at(-1)?.role === "tool") {
          prompt = [...prompt, { role: "user", content: [{ type: "text", text: "Continue." }] }];
        }
        const prepared = encodeGoogleThinkingLevelWorkaround({
          ...params,
          prompt,
          providerOptions
        });
        return anthropicCaching ? applyAnthropicPromptCaching(prepared) : prepared;
      }
    }
  });
}
async function createLanguageModel(spec) {
  const npm = resolveProviderNpm(spec.npm);
  const primary = withProviderRequestDefaults(await createLanguageModelSingle(spec), spec);
  if (npm === "@ai-sdk/openai" && spec.authType === "oauth") markStreamOnlyModel(primary);
  if (spec.authType === "oauth" || !spec.baseURL) return primary;
  const primaryProtocol = protocolForNpm(npm);
  const alternative = resolveProtocolAlternative({
    providerId: spec.providerId,
    modelFormat: primaryProtocol,
    npm,
    baseURL: spec.baseURL
  });
  if (!alternative || !isDualProtocolGateway(spec.providerId, spec.baseURL)) return primary;
  const cacheKey = protocolCacheKey({
    providerId: spec.providerId,
    modelId: spec.modelId,
    protocol: primaryProtocol,
    baseURL: spec.baseURL,
    alternativeURL: alternative.upstreamUrl,
    apiKey: spec.apiKey,
    headers: spec.headers
  });
  let alternate;
  try {
    const alternateSpec = {
      ...spec,
      npm: alternative.npm,
      baseURL: alternative.baseURL
    };
    alternate = withProviderRequestDefaults(await createLanguageModelSingle(alternateSpec), alternateSpec);
  } catch (error) {
    spec.onDebug?.(`[protocol-fallback] alternate SDK unavailable: ${error instanceof Error ? error.message : String(error)}`);
    return primary;
  }
  return wrapLanguageModel({
    model: primary,
    middleware: createProtocolFallbackMiddleware(
      alternate,
      primaryProtocol,
      alternative.modelFormat,
      cacheKey,
      spec.onDebug
    )
  });
}
var ANTHROPIC_EFFORT_LEVELS = ["low", "medium", "high"];
var OPENAI_EFFORT_LEVELS = ["low", "medium", "high"];
var GEMINI_EFFORT_LEVELS = ["low", "medium", "high"];
var GEMINI_HYDROGEN_EFFORT_LEVELS = ["low", "medium", "high", "xhigh"];
var MISTRAL_EFFORT_LEVELS = ["high", "none"];
var MISTRAL_5_EFFORT_LEVELS = ["low", "high", "max"];
var XAI_BASE_EFFORT_LEVELS = ["low", "medium", "high"];
var XAI_XHIGH_EFFORT_LEVELS = ["low", "medium", "high", "xhigh"];
var XAI_WIRE_EFFORT_LEVELS = /* @__PURE__ */ new Set(["low", "medium", "high", "xhigh"]);
var OPENROUTER_EFFORT_LEVELS = ["none", "minimal", "low", "medium", "high", "xhigh"];
var DEEPSEEK_EFFORT_LEVELS = ["high", "xhigh", "none"];
var DEEPSEEK_NATIVE_EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "none"];
var GLM_52_EFFORT_LEVELS = ["high", "xhigh"];
var GLM_53_EFFORT_LEVELS = ["low", "medium", "high", "xhigh"];
var GENERIC_EFFORT_VOCAB = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
var ANTHROPIC_WIRE_EFFORT_LEVELS = ["low", "medium", "high", "xhigh", "max"];
var GEMINI_DECLARED_EFFORT_LEVELS = ["minimal", "low", "medium", "high"];
var GEMINI_HYDROGEN_DECLARED_EFFORT_LEVELS = ["minimal", "low", "medium", "high", "xhigh"];
var GROQ_WIRE_EFFORT_LEVELS = ["none", "low", "medium", "high"];
var PERPLEXITY_WIRE_EFFORT_LEVELS = ["minimal", "low", "medium", "high"];
function wireVocabulary(vocab) {
  const allowed = new Set(vocab);
  return (value) => allowed.has(value) ? value : void 0;
}
var normalizeAnthropicDeclared = wireVocabulary(ANTHROPIC_WIRE_EFFORT_LEVELS);
var normalizeGeminiDeclared = wireVocabulary(GEMINI_DECLARED_EFFORT_LEVELS);
var normalizeGeminiHydrogenDeclared = wireVocabulary(GEMINI_HYDROGEN_DECLARED_EFFORT_LEVELS);
var normalizeMistralDeclared = wireVocabulary(MISTRAL_EFFORT_LEVELS);
var normalizeMistral5Declared = wireVocabulary(MISTRAL_5_EFFORT_LEVELS);
var normalizeCerebrasDeclared = wireVocabulary(GENERIC_EFFORT_VOCAB);
var normalizeGroqDeclared = wireVocabulary(GROQ_WIRE_EFFORT_LEVELS);
var normalizePerplexityDeclared = wireVocabulary(PERPLEXITY_WIRE_EFFORT_LEVELS);
function normalizeTopRungDeclared(value) {
  if (value === "max") return "xhigh";
  return EFFORT_RANK.includes(value) ? value : void 0;
}
function declaredEffortLevels(metadata, normalize) {
  if (!metadata || metadata.reasoningEffortConflict) return [];
  const declared = metadata.reasoningEffortLevels;
  if (!declared || declared.length === 0) return [];
  const labels = /* @__PURE__ */ new Set();
  for (const value of declared) {
    const label = normalize(value.trim().toLowerCase());
    if (label) labels.add(label);
  }
  return EFFORT_RANK.filter((rank) => labels.has(rank));
}
function unionEffortLevels(rule, declared, npm, modelId, metadata) {
  const base = rule ? [...rule] : [];
  const wires = /* @__PURE__ */ new Set();
  for (const level of base) {
    const mapped = effortProviderOptions(npm, level, modelId, metadata);
    if (mapped !== void 0) wires.add(JSON.stringify(mapped));
  }
  const additions = [];
  for (const level of declared) {
    if (base.includes(level) || additions.includes(level)) continue;
    const mapped = effortProviderOptions(npm, level, modelId, metadata);
    if (mapped === void 0) continue;
    const wire = JSON.stringify(mapped);
    if (wires.has(wire)) continue;
    wires.add(wire);
    additions.push(level);
  }
  if (additions.length === 0) return base;
  const merged = [...base];
  for (const level of additions) {
    const rank = EFFORT_RANK.indexOf(level);
    const index = merged.findIndex((existing) => EFFORT_RANK.indexOf(existing) > rank);
    if (index === -1) merged.push(level);
    else merged.splice(index, 0, level);
  }
  return merged;
}
var EMPTY_REASONING = {
  levels: [],
  defaultLevel: "",
  supportsSummaries: false,
  mode: "none",
  source: "none",
  confidence: "inferred"
};
var EFFORT_DESCRIPTIONS = {
  off: "Turn off extended reasoning",
  none: "No reasoning",
  minimal: "Minimal reasoning",
  low: "Light reasoning",
  medium: "Balanced reasoning",
  high: "Deep reasoning",
  xhigh: "Maximum reasoning",
  max: "Maximum effort"
};
var GEMINI_25_BUDGETS = {
  low: 1024,
  medium: 4096,
  high: 8192,
  xhigh: 16384,
  max: 16384,
  minimal: 512,
  none: 0
};
function isClaudeReasoningModel(modelId) {
  const lower = modelId.toLowerCase();
  if (!lower.startsWith("claude-")) return false;
  if (lower.includes("fable") || lower.includes("mythos")) return true;
  const m = lower.match(/claude-(?:opus|sonnet|haiku)-(\d+)(?:-(\d+))?/);
  if (!m) return false;
  const major = Number(m[1]);
  const minor = m[2] !== void 0 ? Number(m[2]) : 0;
  return major > 4 || major === 4 && minor >= 6;
}
var FIRST_PARTY_ANTHROPIC_KINDS = /* @__PURE__ */ new Set(["anthropic", "claude-code", "vertex-anthropic"]);
function withAnthropicThinkingDisplay(providerOptions, route) {
  const kind = providerKind(route.providerId?.trim().toLowerCase() ?? "");
  const firstParty = FIRST_PARTY_ANTHROPIC_KINDS.has(kind) || route.npm === VERTEX_ANTHROPIC_NPM;
  const sep2 = route.modelId.lastIndexOf("__");
  const model = route.upstreamModelId ?? (sep2 >= 0 ? route.modelId.slice(sep2 + 2) : route.modelId);
  if (!firstParty || !isClaudeReasoningModel(model)) return providerOptions;
  const anthropic = providerOptions?.anthropic ?? {};
  const thinking = anthropic.thinking ?? {};
  if (thinking.type !== void 0 && thinking.type !== "adaptive") return providerOptions;
  return {
    ...providerOptions ?? {},
    anthropic: { ...anthropic, thinking: { ...thinking, type: "adaptive", display: "summarized" } }
  };
}
function stripGeminiRoutePrefix(modelId) {
  const trimmed = modelId.toLowerCase().trim();
  const sep2 = trimmed.indexOf("__");
  const bare = sep2 >= 0 ? trimmed.slice(sep2 + 2) : trimmed;
  return bare.startsWith("models/") ? bare.slice("models/".length) : bare;
}
function isGeminiHydrogenModel(modelId) {
  const bare = stripGeminiRoutePrefix(modelId);
  return /^gemini-(?:4-(?:hydrogen|neon)|(?:4-)?helium)(?:$|-|\[)/.test(bare);
}
function isBridgedAntigravityGeminiHydrogen(npm, modelId, metadata) {
  if (npm !== "@ai-sdk/anthropic") return false;
  const candidate = metadata?.upstreamModelId ?? modelId;
  const isAntigravity = metadata?.providerId !== void 0 && isProviderKind(metadata.providerId, "antigravity") || candidate.toLowerCase().startsWith("anthropic-antigravity__") || modelId.toLowerCase().startsWith("anthropic-antigravity__");
  return isAntigravity && (isGeminiHydrogenModel(candidate) || isGeminiHydrogenModel(modelId));
}
function isGeminiReasoningModel(modelId) {
  const lower = stripGeminiRoutePrefix(modelId);
  return isGeminiHydrogenModel(modelId) || lower.startsWith("gemini-2.5-") || lower.startsWith("gemini-3") || lower.startsWith("gemini-3.") || lower.startsWith("gemini-4") || lower.startsWith("gemini-4.");
}
function isGemini3Model(modelId) {
  const lower = stripGeminiRoutePrefix(modelId);
  return lower.startsWith("gemini-3") || lower.startsWith("gemini-3.") || lower.startsWith("gemini-4") || lower.startsWith("gemini-4.");
}
function isMistral5Model(modelId) {
  return /^mistral-5-(?:flash|nano)(?:-|$)/i.test(modelId);
}
function isMistralReasoningModel(modelId) {
  const lower = modelId.toLowerCase();
  return lower.startsWith("mistral-") || lower.startsWith("magistral-") || lower.startsWith("ministral-") || lower.includes("reasoning");
}
function isXaiEffortExcludedModel(modelId) {
  const lower = modelId.toLowerCase();
  return lower.includes("non-reasoning") || lower.startsWith("grok-build") || lower.startsWith("grok-imagine");
}
function isXaiReasoningEffortModel(modelId) {
  const lower = modelId.toLowerCase();
  if (isXaiEffortExcludedModel(modelId)) return false;
  if (modelPrefersResponsesApi(modelId)) return true;
  if (lower === "grok-4.3" || lower.startsWith("grok-4.3-")) return true;
  if (lower === "grok-4.5" || lower.startsWith("grok-4.5-")) return true;
  if (lower === "grok-4.6" || lower.startsWith("grok-4.6-")) return true;
  if (lower === "grok-4.7" || lower.startsWith("grok-4.7-")) return true;
  if (lower.includes("-reasoning")) return true;
  return false;
}
function xaiFallbackEffortLevels(modelId) {
  const lower = modelId.toLowerCase();
  if (lower === "grok-4.6" || lower.startsWith("grok-4.6-")) return XAI_XHIGH_EFFORT_LEVELS;
  if (lower === "grok-4.7" || lower.startsWith("grok-4.7-")) return XAI_XHIGH_EFFORT_LEVELS;
  if (modelPrefersResponsesApi(modelId)) return XAI_XHIGH_EFFORT_LEVELS;
  if (lower === "grok-4.3" || lower.startsWith("grok-4.3-")) return XAI_BASE_EFFORT_LEVELS;
  if (lower === "grok-4.5" || lower.startsWith("grok-4.5-")) return XAI_BASE_EFFORT_LEVELS;
  if (lower.includes("-reasoning")) return ["low", "high"];
  return XAI_BASE_EFFORT_LEVELS;
}
function xaiEffortLadder(modelId, metadata) {
  if (isXaiEffortExcludedModel(modelId)) return null;
  const declared = metadata?.reasoningEffortConflict ? void 0 : metadata?.reasoningEffortLevels;
  const declaredLevels = declared?.filter((level) => XAI_WIRE_EFFORT_LEVELS.has(level));
  if (declaredLevels && declaredLevels.length > 0) {
    return { levels: declaredLevels, source: "provider-metadata" };
  }
  if (isXaiReasoningEffortModel(modelId)) {
    return { levels: [...xaiFallbackEffortLevels(modelId)], source: "provider-rule" };
  }
  return null;
}
function xaiDefaultReasoningEffort(modelId) {
  const lower = modelId.toLowerCase();
  if (/^grok-4\.(?:5|6|7)(?:-|$)/.test(lower)) return "high";
  return "low";
}
var DEEPSEEK_V4_REASONING_ID = /^(?:[a-z0-9-]+\/)?deepseek-v4(?:\.\d+)?-(?:flash|pro)(?:-|$)/;
function isDeepSeekReasoningModel(modelId) {
  const lower = modelId.toLowerCase();
  return DEEPSEEK_V4_REASONING_ID.test(lower) || lower === "deepseek-reasoner" || lower === "deepseek-chat";
}
function withDeepSeekReasoningField(body) {
  if (!Array.isArray(body.messages)) return body;
  return {
    ...body,
    messages: body.messages.map((message) => message.role === "assistant" && message.tool_calls?.length && message.reasoning_content == null ? { ...message, reasoning_content: "" } : message)
  };
}
var KIMI_REASONING_ID = /^(?:[a-z0-9-]+\/)?kimi-/;
function isKimiReasoningModel(modelId) {
  return KIMI_REASONING_ID.test(modelId.toLowerCase().trim());
}
function isGlm52ReasoningModel(modelId) {
  const lower = modelId.toLowerCase();
  return lower === "glm-5.2" || lower === "z-ai/glm-5.2" || lower === "zai/glm-5.2" || lower === "zai-org/glm-5.2" || lower === "zai-org/glm5.2" || lower === "glm5.2";
}
var GLM_53_REASONING_ID = /^(?:[a-z0-9-]+\/)?glm-?5\.3(?:-|$)/;
function isGlm53ReasoningModel(modelId) {
  return GLM_53_REASONING_ID.test(modelId.toLowerCase().trim());
}
var QWEN_REASONING_ID = /^(?:[a-z0-9-]+\/)?qwen(?:3|[4-9])(?:[.\-_]|$)/;
var QWEN_NON_THINKING_ID = /instruct|coder|embed|rerank/;
var QWEN_EFFORT_LEVELS = ["none", "low", "medium", "high"];
function isQwenReasoningModel(modelId) {
  const lower = modelId.toLowerCase().trim();
  return QWEN_REASONING_ID.test(lower) && !QWEN_NON_THINKING_ID.test(lower);
}
function qwenRuleApplies(npm, modelId, metadata) {
  return npm === "@ai-sdk/openai-compatible" && metadata?.reasoning !== false && !metadata?.reasoningEffortConflict && !(metadata?.reasoningEffortLevels && metadata.reasoningEffortLevels.length > 0) && isQwenReasoningModel(modelId);
}
function toCamelCase(str) {
  return str.replace(/[-_]([a-z])/g, (_, g) => g.toUpperCase());
}
function nearestToMediumEffort(levels) {
  if (levels.includes("medium")) return "medium";
  const mediumIdx = GENERIC_EFFORT_VOCAB.indexOf("medium");
  return levels.reduce((best, level) => {
    const bestDist = Math.abs(GENERIC_EFFORT_VOCAB.indexOf(best) - mediumIdx);
    const dist = Math.abs(GENERIC_EFFORT_VOCAB.indexOf(level) - mediumIdx);
    return dist <= bestDist ? level : best;
  }, levels[0]);
}
function hasSupportedParameter(metadata, param) {
  return (metadata?.supportedParameters ?? []).some((p) => p === param);
}
function isOpenRouterRoute(npm, metadata) {
  return npm === "@openrouter/ai-sdk-provider" || metadata?.providerId !== void 0 && isProviderKind(metadata.providerId, "openrouter") || metadata?.apiBaseUrl?.includes("openrouter.ai") === true;
}
function openRouterReasoningCapabilities(metadata) {
  if (metadata?.supportedParameters && !hasSupportedParameter(metadata, "reasoning")) {
    return {
      ...EMPTY_REASONING,
      source: "provider-metadata",
      confidence: "documented"
    };
  }
  if (hasSupportedParameter(metadata, "reasoning")) {
    return {
      levels: [...OPENROUTER_EFFORT_LEVELS],
      defaultLevel: "medium",
      supportsSummaries: false,
      mode: "controllable",
      source: "provider-metadata",
      confidence: "documented",
      wireFormat: { kind: "openrouter-reasoning" }
    };
  }
  if (metadata?.reasoning) {
    return {
      ...EMPTY_REASONING,
      mode: "internal-only",
      source: "model-metadata",
      confidence: "inferred"
    };
  }
  return EMPTY_REASONING;
}
function deepSeekAcceptsNativeEfforts(metadata) {
  const kind = providerKind(metadata?.providerId?.toLowerCase() ?? "");
  if (kind === "go" || kind === "zen" || kind === "opencode-go" || kind === "opencode" || kind === "commandcode") {
    return true;
  }
  const baseUrl = metadata?.apiBaseUrl;
  return baseUrl?.includes("opencode.ai") === true || baseUrl?.includes("commandcode.ai") === true;
}
function mapCodexEffortToDeepSeek(effort, nativeEfforts) {
  switch (effort) {
    case "off":
    case "none":
      return "off";
    case "low":
      return nativeEfforts ? "low" : "high";
    case "medium":
      return nativeEfforts ? "medium" : "high";
    case "high":
      return "high";
    case "xhigh":
    case "max":
      return "max";
    default:
      return void 0;
  }
}
function deepSeekEffortProviderOptions(effort, metadata) {
  const declared = declaredEffortLevels(metadata, normalizeTopRungDeclared);
  const mapped = declared.includes(effort) && effort !== "none" ? effort === "xhigh" ? "max" : effort : mapCodexEffortToDeepSeek(effort, deepSeekAcceptsNativeEfforts(metadata));
  if (!mapped) return void 0;
  const key = metadata?.providerId ? toCamelCase(metadata.providerId) : "openaiCompatible";
  const thinking = { type: mapped === "off" ? "disabled" : "enabled" };
  if (mapped === "off") {
    return { [key]: { thinking } };
  }
  return {
    [key]: { reasoningEffort: mapped, thinking }
  };
}
function mapCodexEffortToAnthropic(effort) {
  switch (effort) {
    case "none":
    case "minimal":
    case "low":
      return "low";
    case "medium":
      return "medium";
    case "high":
    case "xhigh":
    case "max":
      return effort === "xhigh" ? "high" : effort === "max" ? "max" : "high";
    default:
      if (ANTHROPIC_EFFORT_LEVELS.includes(effort)) {
        return effort;
      }
      return void 0;
  }
}
var OPENAI_MODEL_REASONING = {
  "gpt-5-pro": { levels: ["high"], defaultLevel: "high" },
  "gpt-5.1": { levels: ["none", "low", "medium", "high"], defaultLevel: "none" },
  "gpt-5.1-codex-max": { levels: ["low", "medium", "high", "xhigh"], defaultLevel: "medium" },
  "gpt-5.2": { levels: ["none", "low", "medium", "high", "xhigh"], defaultLevel: "none" },
  "gpt-5.2-codex": { levels: ["low", "medium", "high", "xhigh"], defaultLevel: "medium" },
  "gpt-5.2-pro": { levels: ["medium", "high", "xhigh"], defaultLevel: "medium" },
  "gpt-5.3-codex": { levels: ["low", "medium", "high", "xhigh"], defaultLevel: "medium" },
  "gpt-5.4": { levels: ["none", "low", "medium", "high", "xhigh"], defaultLevel: "none" },
  "gpt-5.4-mini": { levels: ["none", "low", "medium", "high", "xhigh"], defaultLevel: "none" },
  "gpt-5.4-nano": { levels: ["none", "low", "medium", "high", "xhigh"], defaultLevel: "none" },
  "gpt-5.4-pro": { levels: ["medium", "high", "xhigh"], defaultLevel: "medium" },
  "gpt-5.5": { levels: ["none", "low", "medium", "high", "xhigh"], defaultLevel: "medium" },
  "gpt-5.5-pro": { levels: ["medium", "high", "xhigh"], defaultLevel: "high" },
  "gpt-5.6": { levels: ["none", "low", "medium", "high", "xhigh", "max"], defaultLevel: "medium" },
  "gpt-5.6-luna": { levels: ["none", "low", "medium", "high", "xhigh", "max"], defaultLevel: "medium" },
  "gpt-5.6-sol": { levels: ["none", "low", "medium", "high", "xhigh", "max"], defaultLevel: "medium" },
  "gpt-5.6-terra": { levels: ["none", "low", "medium", "high", "xhigh", "max"], defaultLevel: "medium" }
};
var OPENAI_NON_REASONING_MODELS = /* @__PURE__ */ new Set([
  "chat-latest",
  "gpt-5-chat-latest",
  "gpt-5.1-chat-latest",
  "gpt-5.2-chat-latest",
  "gpt-5.3-chat-latest"
]);
var OPENAI_DATED_SNAPSHOT_SUFFIX = /-\d{4}-\d{2}-\d{2}$/;
function canonicalOpenAiModelId(modelId, metadata) {
  return (metadata?.upstreamModelId ?? modelId ?? "").toLowerCase();
}
function openAiReasoningProfile(modelId, metadata) {
  const id = canonicalOpenAiModelId(modelId, metadata);
  if (!id) return void 0;
  return OPENAI_MODEL_REASONING[id] ?? OPENAI_MODEL_REASONING[id.replace(OPENAI_DATED_SNAPSHOT_SUFFIX, "")];
}
function openAiModelReasons(modelId, metadata) {
  const id = canonicalOpenAiModelId(modelId, metadata);
  if (OPENAI_NON_REASONING_MODELS.has(id.replace(OPENAI_DATED_SNAPSHOT_SUFFIX, ""))) return false;
  return !!openAiReasoningProfile(modelId, metadata) || modelPrefersResponsesApi(id) || !!metadata?.reasoning;
}
function mapCodexEffortToOpenAI(effort, allowed) {
  return allowed.includes(effort) ? effort : void 0;
}
function mapCodexEffortToOpenAICompatible(effort) {
  if (effort === "xhigh") return "high";
  const allowed = ["low", "medium", "high"];
  return allowed.includes(effort) ? effort : void 0;
}
function mapCodexEffortToGlm52(effort) {
  switch (effort) {
    case "high":
      return "high";
    case "xhigh":
    case "max":
      return "max";
    default:
      return void 0;
  }
}
function mapCodexEffortToGlm53(effort) {
  switch (effort) {
    case "low":
      return "low";
    case "medium":
      return "medium";
    case "high":
      return "high";
    case "xhigh":
    case "max":
      return "max";
    default:
      return void 0;
  }
}
function mapCodexEffortToXai(effort) {
  switch (effort) {
    case "low":
    case "medium":
    case "high":
    case "xhigh":
      return effort;
    case "max":
      return "high";
    default:
      return void 0;
  }
}
function mapCodexEffortToGeminiLevel(effort) {
  switch (effort) {
    case "none":
    case "minimal":
    case "low":
      return "low";
    case "medium":
      return "medium";
    case "high":
    case "xhigh":
    case "max":
      return "high";
    default:
      return GEMINI_EFFORT_LEVELS.includes(effort) ? effort : void 0;
  }
}
function mapCodexEffortToGeminiHydrogenLevel(effort) {
  switch (effort) {
    case "none":
    case "minimal":
    case "low":
      return "low";
    case "medium":
      return "medium";
    case "high":
      return "high";
    case "xhigh":
    case "max":
      return "xhigh";
    default:
      return void 0;
  }
}
function mapCodexEffortToGeminiBudget(effort) {
  const direct = GEMINI_25_BUDGETS[effort];
  if (direct !== void 0) return direct > 0 ? direct : void 0;
  const level = mapCodexEffortToGeminiLevel(effort);
  if (!level) return void 0;
  return GEMINI_25_BUDGETS[level];
}
function withMappableLevels(caps, npm, modelId, metadata) {
  if (caps.mode !== "controllable") return caps;
  const seen = /* @__PURE__ */ new Set();
  const levels = caps.levels.filter((level) => {
    const mapped = effortProviderOptions(npm, level, modelId, metadata);
    if (mapped === void 0) return false;
    const wire = JSON.stringify(mapped);
    if (seen.has(wire)) return false;
    seen.add(wire);
    return true;
  });
  if (levels.length === caps.levels.length) return caps;
  if (levels.length === 0) {
    return { ...caps, levels: [], defaultLevel: "", mode: "internal-only" };
  }
  return {
    ...caps,
    levels,
    defaultLevel: levels.includes(caps.defaultLevel) ? caps.defaultLevel : levels[levels.length - 1]
  };
}
function openAiAllowedEffortLevels(modelId, metadata) {
  const profile = openAiReasoningProfile(modelId, metadata);
  if (profile) return profile.levels;
  const declared = metadata?.reasoningEffortConflict ? void 0 : metadata?.reasoningEffortLevels;
  return declared && declared.length > 0 ? declared : OPENAI_EFFORT_LEVELS;
}
function getReasoningCapabilities(npm, modelId, metadata) {
  return withMappableLevels(resolveRawReasoningCapabilities(npm, modelId, metadata), npm, modelId, metadata);
}
function resolveRawReasoningCapabilities(npm, modelId, metadata) {
  const id = modelId.toLowerCase();
  if (isOpenRouterRoute(npm, metadata)) {
    return openRouterReasoningCapabilities(metadata);
  }
  if (npm === "@ai-sdk/anthropic" || id.startsWith("claude-")) {
    if (isBridgedAntigravityGeminiHydrogen(npm, modelId, metadata)) {
      return {
        levels: [...GEMINI_HYDROGEN_EFFORT_LEVELS],
        defaultLevel: "medium",
        supportsSummaries: true,
        mode: "controllable",
        source: "provider-rule",
        confidence: "documented",
        wireFormat: { kind: "google-thinking-config" }
      };
    }
    const isClaude = isClaudeReasoningModel(modelId);
    const declared = declaredEffortLevels(metadata, normalizeAnthropicDeclared);
    if (isClaude || metadata?.reasoning || declared.length > 0) {
      const levels = unionEffortLevels(
        isClaude ? ANTHROPIC_EFFORT_LEVELS : null,
        declared,
        npm,
        modelId,
        metadata
      );
      if (levels.length === 0) return EMPTY_REASONING;
      return {
        levels,
        defaultLevel: levels.includes("high") ? "high" : nearestToMediumEffort(levels),
        supportsSummaries: true,
        mode: "controllable",
        source: declared.length > 0 ? "provider-metadata" : isClaude ? "provider-rule" : "model-metadata",
        confidence: declared.length > 0 || isClaude ? "documented" : "inferred",
        wireFormat: { kind: "anthropic-thinking" }
      };
    }
    return EMPTY_REASONING;
  }
  if (npm === "@ai-sdk/openai" || npm === "@ai-sdk/azure") {
    const canonicalId = canonicalOpenAiModelId(modelId, metadata);
    const profile = openAiReasoningProfile(modelId, metadata);
    const prefersResponses = modelPrefersResponsesApi(canonicalId);
    if (openAiModelReasons(modelId, metadata) && shouldUseOpenAiResponsesEndpoint(canonicalId)) {
      const levels = openAiAllowedEffortLevels(modelId, metadata);
      return {
        levels: [...levels],
        defaultLevel: profile?.defaultLevel ?? (levels.includes("medium") ? "medium" : levels[levels.length - 1]),
        supportsSummaries: true,
        source: profile || prefersResponses ? "provider-rule" : "model-metadata",
        confidence: profile || prefersResponses ? "documented" : "inferred",
        mode: "controllable",
        wireFormat: { kind: "openai-reasoning-effort" }
      };
    }
    return EMPTY_REASONING;
  }
  if (npm === "@ai-sdk/google" || id.startsWith("gemini-")) {
    const hydrogen = isGeminiHydrogenModel(modelId);
    const declared = declaredEffortLevels(
      metadata,
      hydrogen ? normalizeGeminiHydrogenDeclared : normalizeGeminiDeclared
    );
    const isGemini = isGeminiReasoningModel(modelId);
    const budgetEra = /^gemini-2[.-]5/.test(stripGeminiRoutePrefix(modelId));
    const ruleLevels = !isGemini ? null : hydrogen ? GEMINI_HYDROGEN_EFFORT_LEVELS : GEMINI_EFFORT_LEVELS;
    if (declared.length > 0 || isGemini) {
      const levels = declared.length > 0 && !budgetEra ? declared : unionEffortLevels(
        ruleLevels,
        budgetEra ? [] : declared,
        npm,
        modelId,
        metadata
      );
      if (levels.length === 0) return EMPTY_REASONING;
      return {
        levels,
        defaultLevel: levels.includes("medium") ? "medium" : nearestToMediumEffort(levels),
        supportsSummaries: true,
        mode: "controllable",
        source: declared.length > 0 && !budgetEra ? "provider-metadata" : "provider-rule",
        confidence: "documented",
        wireFormat: { kind: "google-thinking-config" }
      };
    }
    return EMPTY_REASONING;
  }
  if (npm === "@ai-sdk/mistral") {
    const graded = isMistral5Model(modelId);
    const declared = declaredEffortLevels(metadata, graded ? normalizeMistral5Declared : normalizeMistralDeclared);
    const isMistral = isMistralReasoningModel(modelId);
    if (declared.length > 0 || isMistral) {
      const levels = unionEffortLevels(
        graded ? MISTRAL_5_EFFORT_LEVELS : isMistral ? MISTRAL_EFFORT_LEVELS : null,
        declared,
        npm,
        modelId,
        metadata
      );
      if (levels.length === 0) return EMPTY_REASONING;
      return {
        levels,
        defaultLevel: levels.includes("high") ? "high" : nearestToMediumEffort(levels),
        supportsSummaries: false,
        mode: "controllable",
        source: declared.length > 0 ? "provider-metadata" : "provider-rule",
        confidence: "documented",
        wireFormat: { kind: "mistral-reasoning-effort" }
      };
    }
    return EMPTY_REASONING;
  }
  if (npm === "@ai-sdk/xai") {
    const ladder = xaiEffortLadder(modelId, metadata);
    if (!ladder) return EMPTY_REASONING;
    return {
      levels: ladder.levels,
      defaultLevel: xaiDefaultReasoningEffort(modelId),
      supportsSummaries: true,
      mode: "controllable",
      source: ladder.source,
      confidence: "documented",
      wireFormat: { kind: "openai-reasoning-effort" }
    };
  }
  if (isDeepSeekReasoningModel(modelId)) {
    const declared = declaredEffortLevels(metadata, normalizeTopRungDeclared);
    const rule = deepSeekAcceptsNativeEfforts(metadata) ? DEEPSEEK_NATIVE_EFFORT_LEVELS : DEEPSEEK_EFFORT_LEVELS;
    return {
      levels: unionEffortLevels(rule, declared, npm, modelId, metadata),
      defaultLevel: "high",
      supportsSummaries: true,
      mode: "controllable",
      source: declared.length > 0 ? "provider-metadata" : "provider-rule",
      confidence: "documented",
      wireFormat: { kind: "deepseek-thinking" }
    };
  }
  if (isKimiReasoningModel(modelId)) {
    const declared = declaredEffortLevels(metadata, normalizeTopRungDeclared);
    const levels = unionEffortLevels(OPENAI_EFFORT_LEVELS, declared, npm, modelId, metadata);
    return {
      levels,
      defaultLevel: levels.includes("high") ? "high" : nearestToMediumEffort(levels),
      supportsSummaries: false,
      mode: "controllable",
      source: declared.length > 0 ? "provider-metadata" : "provider-rule",
      confidence: "documented",
      wireFormat: { kind: "openai-reasoning-effort" }
    };
  }
  if (isGlm53ReasoningModel(modelId)) {
    const declared = declaredEffortLevels(metadata, normalizeTopRungDeclared);
    const levels = unionEffortLevels(GLM_53_EFFORT_LEVELS, declared, npm, modelId, metadata);
    return {
      levels,
      defaultLevel: levels.includes("high") ? "high" : nearestToMediumEffort(levels),
      supportsSummaries: false,
      mode: "controllable",
      source: declared.length > 0 ? "provider-metadata" : "provider-rule",
      confidence: "documented",
      wireFormat: { kind: "openai-reasoning-effort" }
    };
  }
  if (isGlm52ReasoningModel(modelId)) {
    const declared = declaredEffortLevels(metadata, normalizeTopRungDeclared);
    const levels = unionEffortLevels(GLM_52_EFFORT_LEVELS, declared, npm, modelId, metadata);
    return {
      levels,
      defaultLevel: levels.includes("high") ? "high" : nearestToMediumEffort(levels),
      supportsSummaries: false,
      mode: "controllable",
      source: declared.length > 0 ? "provider-metadata" : "provider-rule",
      confidence: "documented",
      wireFormat: { kind: "openai-reasoning-effort" }
    };
  }
  if (npm === "@ai-sdk/groq" || npm === "@ai-sdk/cerebras" || npm === "@ai-sdk/perplexity") {
    const normalize = npm === "@ai-sdk/perplexity" ? normalizePerplexityDeclared : npm === "@ai-sdk/cerebras" ? normalizeCerebrasDeclared : normalizeGroqDeclared;
    const levels = declaredEffortLevels(metadata, normalize);
    if (levels.length > 0) {
      return {
        levels,
        defaultLevel: nearestToMediumEffort(levels),
        supportsSummaries: false,
        mode: "controllable",
        source: "provider-metadata",
        confidence: "documented",
        wireFormat: { kind: "openai-reasoning-effort" }
      };
    }
  }
  if (npm === "@ai-sdk/openai-compatible") {
    if (metadata?.reasoningEffortConflict) return EMPTY_REASONING;
    const declared = metadata?.reasoningEffortLevels;
    if (declared && declared.length > 0) {
      const levels = GENERIC_EFFORT_VOCAB.filter((v) => declared.includes(v));
      if (levels.length === 0) return EMPTY_REASONING;
      return {
        levels,
        defaultLevel: nearestToMediumEffort(levels),
        supportsSummaries: false,
        mode: "controllable",
        source: "provider-metadata",
        confidence: "documented",
        wireFormat: { kind: "openai-reasoning-effort" }
      };
    }
  }
  if (qwenRuleApplies(npm, modelId, metadata)) {
    return {
      levels: [...QWEN_EFFORT_LEVELS],
      defaultLevel: "high",
      supportsSummaries: false,
      mode: "controllable",
      source: "provider-rule",
      confidence: "documented",
      wireFormat: { kind: "openai-reasoning-effort" }
    };
  }
  if (hasSupportedParameter(metadata, "reasoning_effort")) {
    return {
      levels: ["low", "medium", "high", "xhigh"],
      defaultLevel: "medium",
      supportsSummaries: false,
      mode: "controllable",
      source: "provider-metadata",
      confidence: "documented",
      wireFormat: { kind: "openai-reasoning-effort" }
    };
  }
  if (hasSupportedParameter(metadata, "reasoning")) {
    return {
      levels: [...OPENROUTER_EFFORT_LEVELS],
      defaultLevel: "medium",
      supportsSummaries: false,
      mode: "controllable",
      source: "provider-metadata",
      confidence: "documented",
      wireFormat: { kind: "openrouter-reasoning" }
    };
  }
  if (metadata?.reasoning) {
    return {
      levels: ["low", "medium", "high"],
      defaultLevel: "medium",
      supportsSummaries: false,
      mode: "controllable",
      source: "model-metadata",
      confidence: "inferred",
      wireFormat: { kind: "openai-reasoning-effort" }
    };
  }
  return EMPTY_REASONING;
}
function buildCodexReasoningLevels(capabilities) {
  return capabilities.levels.map((effort) => ({
    effort,
    description: EFFORT_DESCRIPTIONS[effort] ?? effort
  }));
}
function effortProviderOptions(npm, effort, modelId, metadata) {
  if (!effort) return void 0;
  if (isOpenRouterRoute(npm, metadata)) {
    const caps = openRouterReasoningCapabilities(metadata);
    if (caps.mode !== "controllable") return void 0;
    const allowed = new Set(OPENROUTER_EFFORT_LEVELS);
    const mapped = allowed.has(effort) ? effort : effort === "max" ? "xhigh" : void 0;
    return mapped ? { openrouter: { reasoning: { effort: mapped, exclude: false } } } : void 0;
  }
  if (npm === "@ai-sdk/openai" || npm === "@ai-sdk/azure") {
    if (!modelId || !shouldUseOpenAiResponsesEndpoint(canonicalOpenAiModelId(modelId, metadata))) return void 0;
    if (!openAiModelReasons(modelId, metadata)) return void 0;
    const reasoningEffort = mapCodexEffortToOpenAI(effort, openAiAllowedEffortLevels(modelId, metadata));
    return reasoningEffort ? { openai: { reasoningEffort } } : void 0;
  }
  if (npm === "@ai-sdk/xai") {
    if (!modelId || !xaiEffortLadder(modelId, metadata)) return void 0;
    const reasoningEffort = mapCodexEffortToXai(effort);
    return reasoningEffort ? { xai: { reasoningEffort } } : void 0;
  }
  if (npm === "@ai-sdk/groq" || npm === "@ai-sdk/cerebras") {
    const declared = declaredEffortLevels(metadata, npm === "@ai-sdk/cerebras" ? normalizeCerebrasDeclared : normalizeGroqDeclared);
    if (!declared.includes(effort)) return void 0;
    const key = npm === "@ai-sdk/groq" ? "groq" : "cerebras";
    return { [key]: { reasoningEffort: effort } };
  }
  if (npm === "@ai-sdk/perplexity") {
    const declared = declaredEffortLevels(metadata, normalizePerplexityDeclared);
    if (!declared.includes(effort)) return void 0;
    return { perplexity: { reasoning_effort: effort } };
  }
  if (npm === "@ai-sdk/anthropic" || npm === VERTEX_ANTHROPIC_NPM) {
    if (!modelId) return void 0;
    if (isBridgedAntigravityGeminiHydrogen(npm, modelId, metadata)) {
      const mapped2 = mapCodexEffortToGeminiHydrogenLevel(effort);
      return mapped2 ? { anthropic: { effort: mapped2 } } : void 0;
    }
    const declared = declaredEffortLevels(metadata, normalizeAnthropicDeclared);
    if (declared.includes(effort)) {
      return {
        anthropic: {
          effort,
          ...isClaudeReasoningModel(modelId) ? { thinking: { type: "adaptive" } } : {}
        }
      };
    }
    if (!isClaudeReasoningModel(modelId)) return void 0;
    const mapped = mapCodexEffortToAnthropic(effort);
    return mapped ? { anthropic: { effort: mapped, thinking: { type: "adaptive" } } } : void 0;
  }
  if (npm === "@ai-sdk/google") {
    const id = modelId ?? "";
    const hydrogen = isGeminiHydrogenModel(id);
    const declared = declaredEffortLevels(
      metadata,
      hydrogen ? normalizeGeminiHydrogenDeclared : normalizeGeminiDeclared
    );
    if (declared.length > 0 && !/^gemini-2[.-]5/.test(stripGeminiRoutePrefix(id))) {
      if (!declared.includes(effort)) return void 0;
      return { google: { thinkingConfig: { thinkingLevel: effort, includeThoughts: true } } };
    }
    if (hydrogen) {
      const thinkingLevel = mapCodexEffortToGeminiHydrogenLevel(effort);
      return thinkingLevel ? { google: { thinkingConfig: { thinkingLevel, includeThoughts: true } } } : void 0;
    }
    if (isGemini3Model(id)) {
      const thinkingLevel = mapCodexEffortToGeminiLevel(effort);
      return thinkingLevel ? { google: { thinkingConfig: { thinkingLevel, includeThoughts: true } } } : void 0;
    }
    const thinkingBudget = mapCodexEffortToGeminiBudget(effort);
    return thinkingBudget ? { google: { thinkingConfig: { thinkingBudget, includeThoughts: true } } } : void 0;
  }
  if (npm === "@ai-sdk/mistral") {
    if (!modelId || !isMistralReasoningModel(modelId)) return void 0;
    if (isMistral5Model(modelId)) {
      if (!normalizeMistral5Declared(effort)) return void 0;
      return { mistral: { reasoningEffort: effort } };
    }
    const reasoningEffort = effort === "off" || effort === "none" ? "none" : "high";
    return { mistral: { reasoningEffort } };
  }
  if (npm === "@ai-sdk/openai-compatible" || npm === "@ai-sdk/openai") {
    if (!modelId) return void 0;
    if (isDeepSeekReasoningModel(modelId)) {
      return deepSeekEffortProviderOptions(effort, metadata);
    }
    if (isKimiReasoningModel(modelId)) {
      const declared = declaredEffortLevels(metadata, normalizeTopRungDeclared);
      const reasoningEffort = declared.includes(effort) ? effort === "xhigh" ? "max" : effort : mapCodexEffortToOpenAICompatible(effort);
      if (reasoningEffort) {
        const key = metadata?.providerId ? toCamelCase(metadata.providerId) : "openaiCompatible";
        return { [key]: { reasoningEffort } };
      }
      return void 0;
    }
    if (isGlm53ReasoningModel(modelId)) {
      const reasoningEffort = mapCodexEffortToGlm53(effort);
      if (reasoningEffort) {
        const key = metadata?.providerId ? toCamelCase(metadata.providerId) : "openaiCompatible";
        return { [key]: { reasoningEffort } };
      }
      return void 0;
    }
    if (isGlm52ReasoningModel(modelId)) {
      const reasoningEffort = mapCodexEffortToGlm52(effort);
      if (reasoningEffort) {
        const key = metadata?.providerId ? toCamelCase(metadata.providerId) : "openaiCompatible";
        return { [key]: { reasoningEffort } };
      }
      return void 0;
    }
    if (npm === "@ai-sdk/openai-compatible") {
      if (metadata?.reasoningEffortConflict) return void 0;
      const declared = metadata?.reasoningEffortLevels;
      if (declared && declared.length > 0) {
        const accepted = new Set(GENERIC_EFFORT_VOCAB.filter((v) => declared.includes(v)));
        if (!accepted.has(effort)) return void 0;
        const key = metadata?.providerId ? toCamelCase(metadata.providerId) : "openaiCompatible";
        return { [key]: { reasoningEffort: effort } };
      }
    }
    if (qwenRuleApplies(npm, modelId, metadata)) {
      const reasoningEffort = effort === "off" ? "none" : effort;
      if (!QWEN_EFFORT_LEVELS.includes(reasoningEffort)) return void 0;
      const key = metadata?.providerId ? toCamelCase(metadata.providerId) : "openaiCompatible";
      return { [key]: { reasoningEffort } };
    }
    if (hasSupportedParameter(metadata, "reasoning_effort")) {
      const reasoningEffort = mapCodexEffortToOpenAICompatible(effort);
      return reasoningEffort ? { openai: { reasoningEffort }, openaiCompatible: { reasoningEffort } } : void 0;
    }
    if (hasSupportedParameter(metadata, "reasoning")) {
      const allowed = new Set(OPENROUTER_EFFORT_LEVELS);
      const mapped = allowed.has(effort) ? effort : effort === "max" ? "xhigh" : void 0;
      return mapped ? { openrouter: { reasoning: { effort: mapped, exclude: false } } } : void 0;
    }
    return void 0;
  }
  return void 0;
}
function deepMergeProviderOptions(a, b) {
  if (!a && !b) return void 0;
  if (!a) return b;
  if (!b) return a;
  const keys = /* @__PURE__ */ new Set([...Object.keys(a), ...Object.keys(b)]);
  const out = {};
  for (const key of keys) {
    out[key] = { ...a[key] ?? {}, ...b[key] ?? {} };
  }
  return out;
}
function thinkingProviderOptions(npm) {
  if (npm === "@ai-sdk/google") {
    return { google: { thinkingConfig: { includeThoughts: true } } };
  }
  if (npm === "@ai-sdk/openai") {
    return {
      openai: {
        store: false,
        include: ["reasoning.encrypted_content"]
      }
    };
  }
  return void 0;
}

// src/registry/url-security.ts
import { lookup } from "dns/promises";
import ipaddr from "ipaddr.js";
var BLOCKED_HOSTNAMES = /* @__PURE__ */ new Set([
  "169.254.169.254",
  "metadata.google.internal",
  "169.254.170.2",
  "fd00:ec2::254"
]);
function isBlockedIp(ipStr, allowInsecureLocal) {
  try {
    const ip = ipaddr.process(ipStr);
    const range = ip.range();
    if (allowInsecureLocal && (range === "loopback" || range === "private")) {
      return false;
    }
    if (range === "loopback") return true;
    if (range === "private") return true;
    if (range === "linkLocal") return true;
    if (range === "uniqueLocal") return true;
    if (range === "carrierGradeNat") return true;
    return false;
  } catch {
    return true;
  }
}
async function resolveHostAddresses(hostname) {
  try {
    ipaddr.parse(hostname);
    return [hostname];
  } catch {
  }
  try {
    const records = await lookup(hostname, { all: true, verbatim: true });
    return records.map((r) => r.address);
  } catch {
    return [];
  }
}
async function validateCustomEndpointUrl(rawUrl, opts = {}) {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: "Base URL is required.", hint: "Example: https://api.example.com/v1" };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid URL.", hint: "Include https:// and the full base path." };
  }
  const allowLocal = opts.allowInsecureLocal === true;
  if (parsed.protocol === "http:" && !allowLocal) {
    return {
      ok: false,
      error: "Only HTTPS URLs are allowed.",
      hint: "For local or LAN servers (Ollama, LM Studio, vLLM), allow insecure HTTP when prompted."
    };
  } else if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, error: "URL must use https:// or user-approved http:// for local/LAN servers." };
  }
  const rawHostname = parsed.hostname.toLowerCase();
  const hostname = rawHostname.replace(/^\[(.*)\]$/, "$1");
  if (BLOCKED_HOSTNAMES.has(hostname)) {
    return {
      ok: false,
      error: "This URL points to a blocked internal/metadata host.",
      hint: "Use a public API endpoint for your provider."
    };
  }
  const addresses = await resolveHostAddresses(hostname);
  if (addresses.length === 0) {
    return {
      ok: false,
      error: `Could not resolve hostname: ${hostname}`,
      hint: "Check the URL spelling and your network connection."
    };
  }
  for (const addr of addresses) {
    try {
      ipaddr.process(addr);
    } catch {
      continue;
    }
    if (isBlockedIp(addr, allowLocal)) {
      return {
        ok: false,
        error: "URL resolves to a private or restricted network address.",
        hint: "Use a public HTTPS endpoint, or explicitly allow insecure HTTP for a trusted local/LAN server."
      };
    }
  }
  if (parsed.protocol === "http:") {
    const allResolvedAddressesAreLocal = addresses.every((addr) => {
      try {
        const range = ipaddr.process(addr).range();
        return range === "loopback" || range === "private" || range === "uniqueLocal";
      } catch {
        return false;
      }
    });
    if (!allowLocal || !allResolvedAddressesAreLocal) {
      return {
        ok: false,
        error: "HTTP is only allowed for local loopback or private-network addresses.",
        hint: "Use https://, or allow insecure HTTP for a trusted local/LAN server."
      };
    }
  }
  const normalizedUrl = `${parsed.protocol}//${parsed.host}${parsed.pathname}`.replace(/\/$/, "");
  return { ok: true, normalizedUrl };
}

// src/codex/upstream-error.ts
var TRACE_FIELD_LIMIT = 4e3;
var MAX_ERROR_MESSAGE_CHARS = 2e3;
function clipTraceField(value) {
  return value.length <= TRACE_FIELD_LIMIT ? value : `${value.slice(0, TRACE_FIELD_LIMIT)}\u2026`;
}
function safeUpstreamErrorFields(err, includeCause) {
  if (!err || typeof err !== "object") {
    return { message: clipTraceField(String(err)) };
  }
  const rec = err;
  const result = {};
  if (rec.name) result.name = rec.name;
  if (rec.message) result.message = clipTraceField(rec.message);
  if (rec.statusCode !== void 0) result.statusCode = rec.statusCode;
  if (rec.responseBody) result.responseBody = clipTraceField(rec.responseBody);
  if (rec.data?.error) {
    result.data = {
      error: {
        ...rec.data.error.type ? { type: rec.data.error.type } : {},
        ...rec.data.error.message ? { message: clipTraceField(rec.data.error.message) } : {}
      }
    };
  }
  if (rec.lastError) {
    result.lastError = {
      ...rec.lastError.message ? { message: clipTraceField(rec.lastError.message) } : {},
      ...rec.lastError.statusCode !== void 0 ? { statusCode: rec.lastError.statusCode } : {}
    };
  }
  if (rec.errors?.length) {
    result.errors = rec.errors.map((item) => ({
      ...item.message ? { message: clipTraceField(item.message) } : {},
      ...item.statusCode !== void 0 ? { statusCode: item.statusCode } : {}
    }));
  }
  if (includeCause && rec.cause !== void 0) {
    result.cause = safeUpstreamErrorFields(rec.cause, false);
  }
  return result;
}
function formatUpstreamErrorTrace(err) {
  return JSON.stringify(safeUpstreamErrorFields(err, true));
}
function joinProviderMessage(message) {
  return message.split("\n").map((line) => line.trim()).filter(Boolean).join(" ");
}
function formatUpstreamError(err) {
  if (!err || typeof err !== "object") return "Upstream model request failed.";
  const rec = err;
  if (rec.data?.error?.message) {
    const short = joinProviderMessage(rec.data.error.message);
    return rec.statusCode ? `${short} (HTTP ${rec.statusCode})` : short;
  }
  if (rec.responseBody) {
    try {
      const raw = JSON.parse(rec.responseBody);
      const parsed = Array.isArray(raw) ? raw[0] : raw;
      const listed = Array.isArray(parsed?.errors) ? parsed.errors.find((e) => typeof e?.message === "string")?.message : void 0;
      const providerMessage = typeof parsed?.error === "string" ? parsed.error : parsed?.error?.message ?? listed ?? (typeof parsed?.detail === "string" ? parsed.detail : void 0);
      if (providerMessage) {
        const short = joinProviderMessage(providerMessage);
        return rec.statusCode ? `${short} (HTTP ${rec.statusCode})` : short;
      }
    } catch {
    }
  }
  const last = rec.lastError;
  if (last?.message) {
    const code = last.statusCode;
    const short = sanitizeMessage(last.message);
    return code ? `${short} (HTTP ${code})` : short;
  }
  const fromList = rec.errors?.[rec.errors.length - 1];
  if (fromList?.message) {
    const short = sanitizeMessage(fromList.message);
    return fromList.statusCode ? `${short} (HTTP ${fromList.statusCode})` : short;
  }
  if (rec.message) {
    const short = sanitizeMessage(rec.message);
    if (short && !short.includes("file://") && !short.includes("APICallError") && short.length < MAX_ERROR_MESSAGE_CHARS) {
      return rec.statusCode ? `${short} (HTTP ${rec.statusCode})` : short;
    }
  }
  return "Upstream model request failed.";
}
function upstreamHttpStatus(err, message) {
  if (err && typeof err === "object" && "statusCode" in err) {
    const code = err.statusCode;
    if (code === 400 || code === 401 || code === 403 || code === 404 || code === 429) return code;
  }
  if (message.includes("HTTP 429") || message.includes("429")) return 429;
  if (message.includes("HTTP 400")) return 400;
  return 500;
}
function anthropicErrorType(status) {
  switch (status) {
    case 400:
      return "invalid_request_error";
    case 401:
      return "authentication_error";
    case 403:
      return "permission_error";
    case 404:
      return "not_found_error";
    case 429:
      return "rate_limit_error";
    default:
      return "api_error";
  }
}
function jsonErrorMessage(text) {
  const trimmed = text.trim();
  if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return void 0;
  try {
    const parsed = JSON.parse(trimmed);
    const first = Array.isArray(parsed) ? parsed[0] : parsed;
    const msg = first?.error?.message ?? first?.message;
    if (typeof msg === "string" && msg.trim()) return joinProviderMessage(msg);
  } catch {
    const match = trimmed.match(/"message"\s*:\s*"((?:[^"\\]|\\.)+)"/);
    if (match?.[1]) return joinProviderMessage(match[1].replace(/\\"/g, '"'));
  }
  return void 0;
}
function sanitizeMessage(message) {
  const fromJson = jsonErrorMessage(message);
  if (fromJson) return fromJson;
  const line = message.split("\n")[0]?.trim() ?? message;
  if (line.startsWith("RetryError") || line.includes("AI_RetryError")) {
    return "Upstream model request failed after retries.";
  }
  return line;
}

export {
  resolveEndpoint,
  normalizeProviders,
  poolMemberModel,
  NO_RECEIPT_EXPIRY,
  poolModelRevision,
  receiptInForce,
  currentPoolReceipt,
  parsePoolReceipt,
  sameMember,
  memberUnchanged,
  parseFreePool,
  addFreePoolMember,
  removeFreePoolMember,
  moveFreePoolMemberTo,
  readCorePreferences,
  loadPreferences,
  savePreferences,
  getAppPathOverride,
  setAppPathOverride,
  recordLaunchFolder,
  recordLaunchSelection,
  getSavedServerPassword,
  getEnvServerPassword,
  setSavedServerPassword,
  getServerExposedProviders,
  setServerExposedProviders,
  getServerMaskGatewayIds,
  setServerMaskGatewayIds,
  getTrustSystemCertificates,
  setTrustSystemCertificates,
  getServerFavoritesOnly,
  setServerFavoritesOnly,
  getServerFreeModelsOnly,
  setServerFreeModelsOnly,
  getServerListenMode,
  setServerListenMode,
  setServerAutostart,
  resolveServerAutostart,
  runCodexCommandSync,
  runCodexCommand,
  resolveCodexClientVersion,
  applyClaudeCodeOAuthIdentity,
  OPENCODE_SESSION_HEADER,
  extractConversationId,
  mergeHeaders,
  openCodeGoHeaders,
  isStreamOnlyModel,
  openSdkStream,
  generatedParts,
  generateTextStreamingIfRequired,
  wireApiKey,
  modelPrefersResponsesApi,
  isSdkMigratedNpm,
  maxToolsForNpm,
  extractGoogleThinkingLevelHeader,
  applyGoogleThinkingLevelToBody,
  withProviderRequestDefaults,
  createLanguageModel,
  withAnthropicThinkingDisplay,
  isGeminiHydrogenModel,
  mapCodexEffortToGeminiHydrogenLevel,
  getReasoningCapabilities,
  buildCodexReasoningLevels,
  effortProviderOptions,
  deepMergeProviderOptions,
  thinkingProviderOptions,
  validateCustomEndpointUrl,
  formatUpstreamErrorTrace,
  formatUpstreamError,
  upstreamHttpStatus,
  anthropicErrorType
};
//# sourceMappingURL=chunk-QXYTEFRT.js.map