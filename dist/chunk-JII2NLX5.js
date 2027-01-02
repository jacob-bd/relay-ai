#!/usr/bin/env node
import {
  NO_RECEIPT_EXPIRY,
  createLanguageModel,
  effortProviderOptions,
  formatUpstreamError,
  getReasoningCapabilities,
  loadPreferences,
  mergeHeaders,
  modelPrefersResponsesApi,
  normalizeProviders,
  openCodeGoHeaders,
  openSdkStream,
  poolModelRevision,
  resolveCodexClientVersion,
  resolveEndpoint,
  savePreferences,
  upstreamHttpStatus,
  validateCustomEndpointUrl,
  wireApiKey
} from "./chunk-QXYTEFRT.js";
import {
  ANTIGRAVITY_BASE_URLS,
  ANTIGRAVITY_USER_AGENT,
  BACKENDS,
  CLINE_PASS_CATALOG_URL,
  CLINE_PASS_HOST,
  CLINE_PASS_LEGACY_DEFAULT_CONTEXT_WINDOW,
  CLINE_PASS_SDK_BASE_URL,
  CLINE_PASS_VALIDATION_URL,
  EFFORT_RANK,
  MAX_CONTEXT_WINDOW_OVERRIDE,
  MAX_MODEL_CATALOG,
  MIN_CONTEXT_WINDOW,
  MIN_CONTEXT_WINDOW_OVERRIDE,
  MODEL_DISPLAY_NAME_MAX_LENGTH,
  MODEL_KINDS,
  VERTEX_ANTHROPIC_NPM,
  VERTEX_ANTHROPIC_PROVIDER_ID,
  applyModelsDevContextWindows,
  buildPricingIndex,
  classifyFreeStatus,
  classifyModelFormat,
  copilotPlanTier,
  customProviderId,
  deleteProviderCredential,
  deriveBrand,
  enrichGithubCopilotOAuthProviderData,
  enrichModelsForProviderPricing,
  enrichPricingAsync,
  fetchClaudeCodeModels,
  fetchModelsDevCache,
  filterCachedCopilotModels,
  findModelsDevModel,
  findProviderNameConflict,
  forceRefreshProviderCredential,
  formatClineRuntimeCredential,
  getAgentProviderModels,
  getModelDisplayNameOverride,
  getModels,
  getProviderDebugLogPath,
  getProviderModels,
  isAntigravityCloudCodeHelperSlot,
  isFreeCopilotModel,
  isFreeStatus,
  isOpencodeApi,
  isOpencodeOAuth,
  isPaidCost,
  isProviderKind,
  isToolInput,
  isValidContextWindow,
  isValidProviderId,
  loadModelsDevCache,
  loadPricingCache,
  loadRegistry,
  localIsoTimestamp,
  localTimestamp,
  makeTraceLogger,
  modelIdError,
  modelsDevCrossVendorContextWindow,
  normalizeCopilotModels,
  normalizeGoogleDisplayName,
  normalizeGoogleModelId,
  normalizeModelDisplayName,
  normalizeProviderName,
  parseAuthRef,
  poolFreeStatus,
  providerKind,
  providerModelsById,
  readGlobalOpencodeCredential,
  readStoredProviderCredential,
  resolveContextWindow,
  resolveModelReasoningMetadata,
  resolveProviderCredential,
  resolveProviderOAuthAccountId,
  resolveProviderOAuthProviderData,
  sameProviderTarget,
  saveProviderCredential,
  saveRegistry,
  saveToCredentialStore,
  shouldHideModel,
  slugifyProviderId,
  streamFinishError,
  uniqueProviderName,
  validateProviderName,
  vertexAnthropicCachedModels,
  vertexAnthropicSetupError,
  writeSecureLogLine
} from "./chunk-HZXNOZMR.js";
import {
  getTemplateById
} from "./chunk-SRPJ7MGC.js";
import {
  DEFAULT_VERTEX_MODELS,
  loadVertexModelEntries,
  resolveVertexProject,
  saveVertexModelEntries
} from "./chunk-MOCB2MGN.js";
import {
  getAppHome,
  getLogsPath
} from "./chunk-XEH2JMTL.js";

// src/tls-trust.ts
import tls from "tls";
var UNTRUSTED_CERTIFICATE_CODE = "untrusted-certificate";
var UNTRUSTED_ISSUER_CODES = /* @__PURE__ */ new Set([
  "UNABLE_TO_GET_ISSUER_CERT",
  "UNABLE_TO_GET_ISSUER_CERT_LOCALLY",
  "UNABLE_TO_VERIFY_LEAF_SIGNATURE",
  "SELF_SIGNED_CERT_IN_CHAIN",
  "DEPTH_ZERO_SELF_SIGNED_CERT",
  "CERT_UNTRUSTED"
]);
var caApi = tls;
var originalCertificates;
var applied = false;
function isSystemCaSupported() {
  return typeof caApi.setDefaultCACertificates === "function" && typeof caApi.getCACertificates === "function";
}
function isSystemCaActive() {
  return applied || process.env.NODE_USE_SYSTEM_CA === "1";
}
function applySystemCaTrust() {
  if (applied || process.env.NODE_USE_SYSTEM_CA === "1") return { ok: true };
  if (!isSystemCaSupported()) {
    return {
      ok: false,
      reason: `This Node version (${process.version}) cannot do this at runtime. Update Node to 22.19 or newer, or start Relay with NODE_USE_SYSTEM_CA=1.`
    };
  }
  try {
    const current = caApi.getCACertificates("default");
    const system = caApi.getCACertificates("system");
    originalCertificates = current;
    caApi.setDefaultCACertificates([...current, ...system]);
    applied = true;
    return { ok: true };
  } catch (err) {
    return { ok: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
function revertSystemCaTrust() {
  if (!applied || !originalCertificates) return;
  caApi.setDefaultCACertificates(originalCertificates);
  originalCertificates = void 0;
  applied = false;
}
function isUntrustedCertificateError(err) {
  let current = err;
  for (let depth = 0; depth < 4 && current && typeof current === "object"; depth++) {
    const code = current.code;
    if (typeof code === "string" && UNTRUSTED_ISSUER_CODES.has(code)) return true;
    current = current.cause;
  }
  return false;
}
function untrustedCertificateMessage() {
  const error = "Relay doesn't trust this server's security certificate.";
  if (isSystemCaActive()) {
    return {
      error,
      hint: "Relay already trusts this computer's certificates, so this computer doesn't trust it either. Ask your IT team for the company CA certificate and install it in Keychain Access."
    };
  }
  return {
    error,
    hint: `Your computer may trust it (browsers do) but Relay doesn't. Turn on "Trust this computer's certificates" and try again. CLI: relay-ai providers trust-certs on`
  };
}
var TRUST_SYSTEM_CERTS_NOTICE = "Relay will trust every certificate authority your computer trusts (the same list your browser uses), including company ones added by your employer or IT tools. Only turn this on if you trust this computer's setup.";

// src/registry/model-protocol.ts
function reconcileCachedModelProtocol(model, provider, metadata = loadModelsDevCache()) {
  if (model.source === "manual") return model;
  const kind = providerKind(provider.id);
  const isZenGo = kind === "zen" || kind === "go" || provider.templateId === "zen" || provider.templateId === "go";
  if (!isZenGo) return model;
  const metadataNpm = findModelsDevModel(provider.id, model.id, metadata)?.provider?.npm;
  if (!metadataNpm) return model;
  const format = classifyModelFormat(model.id, metadataNpm);
  if (format === "unsupported") return model;
  const backendId = kind === "go" || provider.templateId === "go" ? "go" : "zen";
  const apiUrl = model.apiUrl ?? provider.api.url ?? BACKENDS[backendId].baseUrl;
  return {
    ...model,
    modelFormat: format,
    npm: metadataNpm,
    apiUrl
  };
}

// src/registry/materialize.ts
function cachedModelToLocal(cached, provider, metadata = loadModelsDevCache(), agent = "claude") {
  const reconciled = reconcileCachedModelProtocol(cached, provider, metadata);
  cached = reconciled;
  const freeStatus = classifyFreeStatus({
    model: cached,
    providerId: provider.id,
    templateId: provider.templateId
  });
  const customDisplayName = getModelDisplayNameOverride(provider, cached.id);
  const presentation = (id2) => ({
    ...customDisplayName ? { customDisplayName } : {},
    ...id2 !== cached.id ? { registryModelId: cached.id } : {}
  });
  if (cached.modelFormat === "cloud-code") {
    const { id: id2 } = normalizeGoogleModelId(cached.id, "");
    return {
      id: id2,
      name: cached.name,
      ...presentation(id2),
      family: cached.family ?? "",
      brand: cached.brand ?? deriveBrand(cached.family ?? ""),
      modelFormat: "cloud-code",
      upstreamModelId: cached.upstreamModelId ?? cached.id,
      contextWindow: cached.contextWindow ?? resolveContextWindow(id2),
      isFree: isFreeStatus(freeStatus),
      freeStatus,
      reasoning: cached.reasoning,
      interleavedReasoningField: cached.interleavedReasoningField
    };
  }
  const modelsDev = findModelsDevModel(provider.id, cached.id, metadata);
  const kind = providerKind(provider.id);
  const isZenGo = kind === "zen" || kind === "go" || provider.templateId === "zen" || provider.templateId === "go";
  const metadataNpm = !cached.source && isZenGo ? modelsDev?.provider?.npm : void 0;
  const preferAnthropic = kind === "a2agent" && agent === "claude";
  const npm = preferAnthropic ? "@ai-sdk/anthropic" : cached.npm ?? provider.api.npm ?? "";
  const apiUrl = cached.apiUrl ?? provider.api.url ?? (isZenGo ? BACKENDS[kind === "go" || provider.templateId === "go" ? "go" : "zen"].baseUrl : "");
  const endpoint = resolveEndpoint(npm, apiUrl);
  if (endpoint === null) return null;
  const { id, upstreamModelId } = normalizeGoogleModelId(cached.id, npm);
  const normalizedUpstream = normalizeGoogleModelId(cached.upstreamModelId ?? cached.id, npm).upstreamModelId;
  const family = npm === "@ai-sdk/google" ? id.split(/[-/:]/)[0] ?? id : cached.family ?? "";
  const classifiedFormat = classifyModelFormat(cached.id, npm);
  const resolvedFormat = classifiedFormat === "anthropic" ? classifiedFormat : "openai";
  return {
    id,
    name: npm === "@ai-sdk/google" ? normalizeGoogleDisplayName(cached.name, id) : cached.name,
    ...presentation(id),
    family,
    brand: npm === "@ai-sdk/google" ? deriveBrand(family) : cached.brand ?? deriveBrand(cached.family ?? ""),
    modelFormat: preferAnthropic ? "anthropic" : metadataNpm ? resolvedFormat : cached.modelFormat ?? endpoint.format,
    upstreamModelId: normalizedUpstream,
    baseUrl: endpoint.baseUrl,
    completionsUrl: endpoint.completionsUrl,
    npm: npm || void 0,
    apiBaseUrl: apiUrl || void 0,
    cost: cached.cost,
    referencePrice: cached.referencePrice,
    isFree: isFreeStatus(freeStatus),
    freeStatus,
    ...cached.userMarkedFree ? { userMarkedFree: true } : {},
    ...cached.localEndpoint ? { localEndpoint: true } : {},
    // ClinePass's catalog reports no per-model context limits, so a missing size is
    // estimated from what models.dev lists for the same model on other vendors
    // (flagged `contextWindowEstimated` below). The old made-up default is dropped.
    contextWindow: cached.source === "manual" ? cached.contextWindow : kind === "cline-pass" && cached.contextWindow === CLINE_PASS_LEGACY_DEFAULT_CONTEXT_WINDOW && cached.contextWindowSource === void 0 ? clinePassEstimatedWindow(cached.id) : cached.contextWindow ?? (kind === "cline-pass" ? clinePassEstimatedWindow(cached.id) : resolveContextWindow(id)),
    // Custom endpoints: a size that was not reported, typed or measured is a guess (the UI's "estimate").
    ...(provider.templateId === "custom-openai" || provider.templateId === "custom-anthropic") && (cached.contextWindowSource === void 0 || cached.contextWindowSource === "models.dev") ? { contextWindowEstimated: true } : {},
    ...kind === "cline-pass" && cached.source !== "manual" && cached.contextWindowSource !== "provider" && clinePassEstimatedWindow(cached.id) !== void 0 && (cached.contextWindow === void 0 || cached.contextWindow === CLINE_PASS_LEGACY_DEFAULT_CONTEXT_WINDOW) ? { contextWindowEstimated: true } : {},
    supportedParameters: cached.supportedParameters,
    ...resolveModelReasoningMetadata(
      provider.id,
      cached.id,
      {
        // ChatGPT-login models that aren't in the seed list were saved with a name-based
        // reasoning guess; models.dev (OpenAI's own entry) is the better source.
        reasoning: kind === "openai-oauth" ? findModelsDevModel(provider.id, cached.id, metadata)?.reasoning ?? cached.reasoning : cached.reasoning,
        interleavedField: cached.interleavedReasoningField
      },
      metadata
    ),
    useResponsesLite: cached.useResponsesLite,
    preferWebSockets: cached.preferWebSockets
  };
}
function providerAllowsAnonymousFreeModels(provider) {
  const template = getTemplateById(provider.templateId) ?? getTemplateById(provider.id);
  return template?.anonymousFreeModels === true;
}
function materializeOne(provider, resolveCredential, agent, pricingIndex, metadata, includeHidden = false) {
  if (!provider.enabled) return null;
  if (!isValidProviderId(provider.id)) return null;
  const freeOnly = provider.subscriptionFilter === "free";
  const apiKey = resolveCredential(provider) ?? "";
  const anonymousFreeOnly = !apiKey.trim() && providerAllowsAnonymousFreeModels(provider);
  const models = [];
  const hiddenIds = new Set(provider.hiddenModelIds ?? []);
  for (const cached of enrichModelsForProviderPricing(getProviderModels(provider), pricingIndex, provider.templateId, provider.id, metadata)) {
    const freeStatus = classifyFreeStatus({
      model: cached,
      providerId: provider.id,
      templateId: provider.templateId
    });
    if ((freeOnly || anonymousFreeOnly) && !isFreeStatus(freeStatus)) continue;
    const userHidden = hiddenIds.has(cached.id);
    if (userHidden && !includeHidden) continue;
    const model = cachedModelToLocal(cached, provider, metadata, agent);
    if (!model) continue;
    if (shouldHideModel({ providerId: provider.id, modelId: model.id, agent })) continue;
    models.push(userHidden ? { ...model, hidden: true } : model);
  }
  if (models.length === 0) return null;
  if (!apiKey.trim() && !anonymousFreeOnly) return null;
  return {
    id: provider.id,
    name: provider.name,
    ...provider.nameCustomized ? { nameCustomized: true } : {},
    apiKey,
    authRef: provider.authRef,
    authType: provider.authType,
    headers: provider.api.headers,
    models
  };
}
function materializeRegistry(registry, resolveCredential, opts) {
  const agent = opts?.agent ?? "claude";
  const pricingIndex = buildPricingIndex(loadPricingCache());
  const metadata = loadModelsDevCache();
  const result = [];
  for (const provider of registry.providers) {
    const local = materializeOne(provider, resolveCredential, agent, pricingIndex, metadata, opts?.includeHidden === true);
    if (local) result.push(local);
  }
  return result;
}
function clinePassEstimatedWindow(modelId) {
  return modelsDevCrossVendorContextWindow(modelId.replace(/^cline-pass\//, ""));
}

// src/registry/refresh-credentials.ts
var PLACEHOLDER_KEYS = /* @__PURE__ */ new Set([
  "anything",
  "local",
  "ollama",
  "none",
  "n/a",
  "na",
  "placeholder",
  "test",
  "no-key"
]);
var ENV_FALLBACK_BY_PROVIDER = {
  anthropic: ["ANTHROPIC_API_KEY"],
  openai: ["OPENAI_API_KEY"]
};
function isPlaceholderProviderKey(key) {
  if (!key?.trim()) return true;
  return PLACEHOLDER_KEYS.has(key.trim().toLowerCase());
}
function isLikelyPlaceholderKey(key) {
  if (isPlaceholderProviderKey(key)) return true;
  const trimmed = key?.trim() ?? "";
  if (trimmed.length <= 2) return true;
  return false;
}
function cachedModelCount(provider) {
  return getProviderModels(provider).length;
}
function skipWithCachedModels(provider, reason) {
  const count = getAgentProviderModels(provider).length;
  return {
    id: provider.id,
    name: provider.name,
    ok: true,
    skipped: true,
    modelCount: count > 0 ? count : void 0,
    reason
  };
}
async function resolveRefreshCredential(provider, resolveKey) {
  let key;
  try {
    key = await resolveKey(provider);
  } catch {
    key = null;
  }
  if (!isLikelyPlaceholderKey(key)) return key;
  for (const envVar of ENV_FALLBACK_BY_PROVIDER[provider.id] ?? []) {
    const fromEnv = process.env[envVar]?.trim();
    if (fromEnv && !isLikelyPlaceholderKey(fromEnv)) return fromEnv;
  }
  return key;
}

// src/registry/import-build.ts
function oauthAuthRef(providerId) {
  return `keyring:oauth:provider:${providerId}`;
}
function toOAuthRegistryId(id) {
  if (id === "openai") return "openai-oauth";
  if (id === "xai") return "xai-oauth";
  return id;
}
function normalizeImportProviderIdentity(provider) {
  if (provider.id === "opencode") {
    return { ...provider, id: "zen", name: "OpenCode Zen" };
  }
  if (provider.id === "opencode-go") {
    return { ...provider, id: "go", name: "OpenCode Go" };
  }
  return provider;
}
function buildImportProviderList(raw, authEntries) {
  const oauthByProviderId = /* @__PURE__ */ new Map();
  const covered = /* @__PURE__ */ new Set();
  const merged = [];
  const rawWithLegacyKeys = raw.map((provider) => {
    const authEntry = authEntries[provider.id];
    if (provider.key?.trim() || !isOpencodeApi(authEntry)) return provider;
    return { ...provider, key: authEntry.key };
  });
  for (const provider of normalizeProviders(rawWithLegacyKeys)) {
    const normalized = normalizeImportProviderIdentity(provider);
    if (covered.has(normalized.id)) continue;
    merged.push(normalized);
    covered.add(normalized.id);
  }
  for (const provider of raw) {
    if (provider.id === "opencode" || provider.id === "opencode-go") continue;
    if (covered.has(provider.id)) continue;
    const authEntry = authEntries[provider.id];
    if (!isOpencodeOAuth(authEntry)) continue;
    const oauthProviders = normalizeProviders(
      [{ ...provider, key: authEntry.access }],
      { includeOAuthPlaceholders: true }
    );
    if (oauthProviders.length === 0) continue;
    const registryId = toOAuthRegistryId(provider.id);
    oauthByProviderId.set(registryId, authEntry);
    merged.push({ ...oauthProviders[0], id: registryId, apiKey: "" });
    covered.add(registryId);
    covered.add(provider.id);
  }
  return { providers: merged, oauth: { oauthByProviderId } };
}
function isOAuthImportProvider(providerId, oauth) {
  return oauth.oauthByProviderId.has(providerId);
}
var OPENCODE_OAUTH_PROVIDER_IDS = /* @__PURE__ */ new Set([
  "xai",
  "openai",
  "github",
  "gitlab",
  "kimi",
  "moonshot"
]);
var OPENCODE_MANUAL_ONLY_IDS = /* @__PURE__ */ new Set([
  "google-vertex",
  "vertex",
  "bedrock",
  "azure"
]);
function classifyOpencodeCredentialGap(providerId) {
  if (OPENCODE_MANUAL_ONLY_IDS.has(providerId)) return "manual-only";
  if (OPENCODE_OAUTH_PROVIDER_IDS.has(providerId)) return "oauth-no-token";
  return "no-api-key";
}
function listCredentialSkippedProviders(raw, authEntries, importedIds, alreadyReportedIds = /* @__PURE__ */ new Set(), registryProviderIds = /* @__PURE__ */ new Set()) {
  const skipped = [];
  for (const provider of raw) {
    if (provider.id === "opencode" || provider.id === "opencode-go") continue;
    if (importedIds.has(provider.id)) continue;
    if (alreadyReportedIds.has(provider.id)) continue;
    const hasApiKey = !!provider.key?.trim() && !isLikelyPlaceholderKey(provider.key);
    if (hasApiKey) continue;
    if (isOpencodeOAuth(authEntries[provider.id])) continue;
    if (!provider.models || Object.keys(provider.models).length === 0) continue;
    const reason = classifyOpencodeCredentialGap(provider.id);
    if (reason !== "oauth-no-token" && !provider.configured && !registryProviderIds.has(provider.id)) continue;
    skipped.push({ id: provider.id, name: provider.name, reason });
  }
  return skipped;
}

// src/registry/load.ts
async function loadRegistryProviders(diag, opts) {
  const registry = loadRegistry();
  const keys = /* @__PURE__ */ new Map();
  const oauthAccountIds = /* @__PURE__ */ new Map();
  const oauthProviderData = /* @__PURE__ */ new Map();
  await Promise.all(registry.providers.map(async (provider) => {
    if (!provider.enabled) return;
    try {
      const key = await resolveProviderCredential(provider.id, provider.authRef, diag);
      if (key) keys.set(provider.id, key);
    } catch (err) {
      diag?.(`${provider.id}: credential unavailable \u2014 ${err instanceof Error ? err.message : String(err)}`);
    }
    if (provider.authType === "oauth") {
      try {
        const accountId = await resolveProviderOAuthAccountId(provider.authRef, diag);
        if (accountId) oauthAccountIds.set(provider.id, accountId);
        const pd = await resolveProviderOAuthProviderData(provider.authRef, diag);
        if (pd) oauthProviderData.set(provider.id, pd);
      } catch {
      }
    }
  }));
  const runtimeRegistry = {
    ...registry,
    providers: registry.providers.map((provider) => {
      if (providerKind(provider.id) !== "github-copilot" || !provider.modelsCache) return provider;
      return {
        ...provider,
        modelsCache: {
          ...provider.modelsCache,
          models: filterCachedCopilotModels(
            provider.modelsCache.models,
            copilotPlanTier(oauthProviderData.get(provider.id))
          )
        }
      };
    })
  };
  return materializeRegistry(runtimeRegistry, (provider) => keys.get(provider.id) ?? null, opts).map((provider) => ({
    ...provider,
    oauthAccountId: oauthAccountIds.get(provider.id),
    providerData: oauthProviderData.get(provider.id)
  }));
}

// src/provider-catalog.ts
async function fetchProviderCatalog(opts) {
  return loadRegistryProviders(void 0, opts);
}
function launchModelsForProvider(provider, selectedModel) {
  return provider.launchAllModels ? provider.models : [selectedModel];
}
function providersForPicker(providers) {
  for (const p of providers) {
    p.models.sort((a, b) => {
      const nameA = a.name || a.id;
      const nameB = b.name || b.id;
      return nameA.localeCompare(nameB, void 0, { sensitivity: "base", numeric: true });
    });
  }
  return providers.sort((a, b) => a.name.localeCompare(b.name, void 0, { sensitivity: "base", numeric: true }));
}
async function resolveLocalProviderApiKey(provider) {
  const direct = provider.apiKey?.trim();
  if (direct) return direct;
  if (provider.authType === "none") return "anonymous";
  const template = getTemplateById(providerKind(provider.id));
  if (template?.apiKeyOptional || template?.anonymousFreeModels) {
    return "anonymous";
  }
  const reg = loadRegistry().providers.find((p) => p.id === provider.id);
  const authRef = reg?.authRef ?? (provider.id === "zen" || provider.id === "go" ? "keyring:global:opencode" : oauthAuthRef(provider.id));
  return resolveProviderCredential(provider.id, authRef);
}
function formatRegistryAuthLabel(provider) {
  if (provider.authType === "oauth" || provider.authRef.includes("oauth:provider:")) {
    return "keychain (OAuth)";
  }
  if (provider.authRef.startsWith("keyring:global:opencode")) {
    return "keychain (OpenCode API key)";
  }
  if (provider.authType === "none") {
    return "gcloud / manual credentials";
  }
  if (provider.authRef.startsWith("keyring:")) {
    return "keychain (API key)";
  }
  if (provider.authRef.startsWith("env:")) {
    return provider.authRef;
  }
  return provider.authRef;
}
async function resolveProvidersForDisplay() {
  const reg = loadRegistry();
  const entries2 = [];
  for (const provider of reg.providers) {
    entries2.push({
      id: provider.id,
      name: provider.name,
      modelCount: getAgentProviderModels(provider).length,
      enabled: provider.enabled,
      authLabel: formatRegistryAuthLabel(provider),
      inRegistry: true
    });
  }
  return entries2.sort((a, b) => a.name.localeCompare(b.name));
}
function localProvidersToServerModels(localProviders) {
  return localProviders.flatMap(
    (provider) => provider.models.map((model) => ({
      id: model.id,
      name: model.customDisplayName ?? model.name,
      isFree: model.isFree ?? false,
      freeStatus: model.freeStatus,
      brand: model.brand,
      providerLabel: provider.name,
      providerId: provider.id,
      sourceBackend: provider.id,
      modelFormat: model.modelFormat,
      upstreamModelId: model.upstreamModelId,
      cost: model.cost,
      baseUrl: model.baseUrl,
      completionsUrl: model.completionsUrl,
      npm: model.modelFormat === "openai" ? model.npm || "@ai-sdk/openai-compatible" : model.npm,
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
      providerData: provider.providerData
    }))
  );
}

// src/registry/builtins.ts
function zenRegistryStub(subscriptionFilter, account) {
  return {
    id: account?.id ?? "zen",
    templateId: "zen",
    name: account?.name ?? "OpenCode Zen",
    ...account?.nameCustomized ? { nameCustomized: true } : {},
    enabled: true,
    authRef: account?.authRef ?? "keyring:global:opencode",
    api: {},
    ...subscriptionFilter ? { subscriptionFilter } : {},
    addedAt: localIsoTimestamp()
  };
}
function goRegistryStub(account) {
  return {
    id: account?.id ?? "go",
    templateId: "go",
    name: account?.name ?? "OpenCode Go",
    ...account?.nameCustomized ? { nameCustomized: true } : {},
    enabled: true,
    authRef: account?.authRef ?? "keyring:global:opencode",
    api: {},
    addedAt: localIsoTimestamp()
  };
}

// src/registry/endpoint-timeout.ts
import ipaddr from "ipaddr.js";
function clampModelTimeoutMs(value, fallback) {
  return Number.isFinite(value) ? Math.min(12e4, Math.max(1e3, Math.round(value))) : fallback;
}
function isLocalEndpoint(baseUrl) {
  try {
    const hostname = new URL(baseUrl).hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
    if (hostname === "localhost" || hostname.endsWith(".localhost")) return true;
    const range = ipaddr.process(hostname).range();
    return range === "loopback" || range === "private" || range === "uniqueLocal";
  } catch {
    return false;
  }
}
function endpointModelTimeoutMs(templateId, baseUrl) {
  const slowEndpoint = templateId.startsWith("custom-") || templateId === "ollama" || templateId === "lmstudio" || isLocalEndpoint(baseUrl);
  if (!slowEndpoint) return 1e4;
  const configured = process.env.RELAY_AI_CUSTOM_ENDPOINT_MODEL_TIMEOUT_MS?.trim();
  return configured ? clampModelTimeoutMs(Number(configured), 3e4) : 3e4;
}

// src/registry/fetch-anthropic-models.ts
var MAX_MODEL_PAGES = 50;
function parsePage(rawBodyText) {
  try {
    if (rawBodyText.trim()) return JSON.parse(rawBodyText);
  } catch {
  }
  return {};
}
async function fetchAnthropicModels(baseUrl, apiKey, extraHeaders, timeoutMs) {
  const root = baseUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "");
  const modelsUrl2 = `${root}/v1/models`;
  const defaultTimeoutMs = endpointModelTimeoutMs("anthropic", root);
  const effectiveTimeoutMs = clampModelTimeoutMs(timeoutMs ?? defaultTimeoutMs, defaultTimeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
  let logTrace;
  if (process.env.RELAY_AI_TRACE === "1") {
    logTrace = makeTraceLogger(getProviderDebugLogPath());
  }
  const requestPage = (url) => fetch(url, {
    method: "GET",
    headers: {
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
      Accept: "application/json",
      ...extraHeaders
    },
    redirect: "manual",
    signal: controller.signal
  });
  try {
    let url = modelsUrl2;
    let response = await requestPage(url);
    const models = [];
    const seenIds = /* @__PURE__ */ new Set();
    const seenCursors = /* @__PURE__ */ new Set();
    let incomplete;
    for (let page = 1; ; page++) {
      const rawBodyText = response.ok ? await response.text() : await response.text().catch(() => "");
      if (logTrace) {
        logTrace(`[fetchAnthropicModels] HTTP ${response.status} from ${url} (page ${page})`);
        logTrace(`[fetchAnthropicModels] Body: ${rawBodyText}`);
      }
      if (!response.ok) {
        if (page === 1) break;
        incomplete = `Page ${page} failed (HTTP ${response.status}); the model list may be missing later models.`;
        break;
      }
      const json = parsePage(rawBodyText);
      for (const row of json.data ?? []) {
        const id = row.id?.trim();
        if (!id || seenIds.has(id)) continue;
        seenIds.add(id);
        models.push({
          id,
          name: row.name?.trim() || id,
          upstreamModelId: id,
          family: id.split("-")[0] ?? id,
          brand: deriveBrand(id),
          contextWindow: resolveContextWindow(id),
          modelFormat: "anthropic",
          npm: "@ai-sdk/anthropic",
          apiUrl: root
        });
      }
      const cursor = typeof json.last_id === "string" ? json.last_id.trim() : "";
      if (json.has_more !== true) break;
      if (!cursor) {
        incomplete = "Server reported more models but gave no cursor; the model list may be incomplete.";
        break;
      }
      if (seenCursors.has(cursor)) {
        incomplete = "Server repeated a pagination cursor; the model list may be incomplete.";
        break;
      }
      if (page >= MAX_MODEL_PAGES) {
        incomplete = `Stopped after ${MAX_MODEL_PAGES} pages; the model list may be incomplete.`;
        break;
      }
      seenCursors.add(cursor);
      url = `${modelsUrl2}?after_id=${encodeURIComponent(cursor)}`;
      try {
        response = await requestPage(url);
      } catch {
        incomplete = `Page ${page + 1} could not be fetched${controller.signal.aborted ? " (timed out)" : ""}; the model list may be missing later models.`;
        break;
      }
    }
    if (models.length > 0) {
      if (incomplete && logTrace) logTrace(`[fetchAnthropicModels] incomplete: ${incomplete}`);
      return { models, baseUrl: root, ...incomplete ? { incomplete } : {} };
    }
    if (response.status === 401 || response.status === 403) {
      return { models: [], baseUrl: root, error: "API key was rejected.", hint: "Check your Anthropic-compatible API key." };
    }
    return {
      models: [],
      baseUrl: root,
      error: `Could not list models (HTTP ${response.status}).`,
      hint: "Verify the base URL supports Anthropic-compatible /v1/models or try the OpenAI-compatible option instead."
    };
  } catch (err) {
    if (isUntrustedCertificateError(err)) {
      return { models: [], baseUrl: root, ...untrustedCertificateMessage(), code: UNTRUSTED_CERTIFICATE_CODE };
    }
    const timedOut = controller.signal.aborted;
    return {
      models: [],
      baseUrl: root,
      error: timedOut ? `Connection timed out after ${Math.round(effectiveTimeoutMs / 1e3)} seconds.` : "Could not reach the Anthropic-compatible server.",
      hint: timedOut ? "Check your network or try again." : "Check the base URL and that the server is running."
    };
  } finally {
    clearTimeout(timer);
  }
}

// src/registry/fetch-template-models.ts
function modelFormatForNpm(npm) {
  return npm === "@ai-sdk/anthropic" ? "anthropic" : "openai";
}
function modelsUrl(baseUrl, template) {
  let trimmed = baseUrl.replace(/\/$/, "");
  if (template.modelsPath) {
    if (trimmed.endsWith("/v1") && (template.modelsPath.startsWith("/models") || template.modelsPath.startsWith("/ai/models"))) {
      trimmed = trimmed.slice(0, -3);
    }
    const path = template.modelsPath.startsWith("/") ? template.modelsPath : `/${template.modelsPath}`;
    return `${trimmed}${path}`;
  }
  if (/\/(v\d+[a-z]*|openai|beta)$/.test(trimmed)) {
    return `${trimmed}/models`;
  }
  return `${trimmed}/v1/models`;
}
function toNumber(value) {
  if (typeof value !== "number" && !(typeof value === "string" && value.trim())) return void 0;
  const num = typeof value === "number" ? value : Number(value);
  return Number.isFinite(num) && num >= 0 ? num : void 0;
}
function perMillion(value) {
  if (value === void 0) return void 0;
  return Number((value * 1e6).toPrecision(12));
}
function parseNativePricing(pricing) {
  if (pricing == null) return void 0;
  if (typeof pricing !== "object" || Array.isArray(pricing)) return null;
  const price = (perToken, perMillionFields) => {
    let fallback;
    let unpublished = false;
    for (const fields of [perToken, perMillionFields]) {
      for (const raw of fields) {
        if (raw === void 0) continue;
        if (raw === null) {
          unpublished = true;
          continue;
        }
        const value = fields === perToken ? perMillion(toNumber(raw)) : toNumber(raw);
        if (value && Number.isFinite(value)) return value;
        if (value !== 0) fallback = null;
        else if (fallback === void 0) fallback = 0;
      }
    }
    return fallback === void 0 && unpublished ? null : fallback;
  };
  const input = price(
    [pricing.prompt, pricing.input, pricing.input_cost_per_token, pricing.inputCostPerToken],
    [pricing.input_per_1m_tokens, pricing.input_per_million, pricing.inputPer1MTokens]
  );
  const output = price(
    [pricing.completion, pricing.output, pricing.output_cost_per_token, pricing.outputCostPerToken],
    [pricing.output_per_1m_tokens, pricing.output_per_million, pricing.outputPer1MTokens]
  );
  const listed = (...values) => values.filter((value) => value !== null);
  const cacheRead = price(listed(pricing.input_cache_read, pricing.cache_read), listed(pricing.cache_read_input_per_million));
  const cacheWrite = price(listed(pricing.input_cache_write, pricing.cache_write), listed(pricing.cache_write_input_per_million));
  const cost = {
    input: input ?? 0,
    output: output ?? 0,
    ...cacheRead != null ? { cache_read: cacheRead } : {},
    ...cacheWrite != null ? { cache_write: cacheWrite } : {}
  };
  if (isPaidCost(cost)) return cost;
  if ([input, output, cacheRead, cacheWrite].includes(null)) return null;
  if (input === void 0 && output === void 0) return void 0;
  return cost;
}
function parseCloudflarePricing(priceValue) {
  if (!Array.isArray(priceValue)) return void 0;
  let input;
  let output;
  for (const item of priceValue) {
    if (typeof item !== "object" || !item) continue;
    const row = item;
    const unit = String(row.unit || "").toLowerCase();
    const price = toNumber(row.price);
    if (price === void 0) {
      if (unit.includes("input") || unit.includes("output")) return void 0;
      continue;
    }
    if (unit.includes("input")) input = price;
    else if (unit.includes("output")) output = price;
  }
  if (input === void 0 && output === void 0) return void 0;
  return { input: input ?? 0, output: output ?? 0 };
}
var LEGACY_NON_TOOL_MODELS = /* @__PURE__ */ new Set([
  "@cf/google/gemma-2b-it-lora",
  "@cf/google/gemma-7b-it-lora",
  "@cf/meta-llama/llama-2-7b-chat-hf-lora",
  "@cf/mistral/mistral-7b-instruct-v0.2-lora"
]);
function parseModelList(body, template) {
  const { npm } = template;
  const rows = body?.data ?? body?.models ?? body?.result;
  if (!Array.isArray(rows)) return [];
  const format = modelFormatForNpm(npm);
  const models = [];
  for (const row of rows) {
    const name = typeof row?.name === "string" ? row.name : void 0;
    const idField = name?.startsWith("@cf/") || name?.startsWith("@hf/") ? name : row?.id;
    const rawId = typeof idField === "string" ? idField.trim() : "";
    if (!rawId) continue;
    let contextWindowFromProps;
    let isFreeFromProps;
    let costFromProps;
    if (template.id === "cloudflare" && Array.isArray(row.properties)) {
      if (LEGACY_NON_TOOL_MODELS.has(rawId)) continue;
      const cwProp = row.properties.find((p) => p?.property_id === "context_window");
      if (cwProp?.value) contextWindowFromProps = toNumber(cwProp.value);
      const priceProp = row.properties.find((p) => p?.property_id === "price");
      const isRestrictedPaidPlan = rawId.includes("/glm-") || rawId.includes("/kimi-");
      if (isRestrictedPaidPlan) {
        costFromProps = parseCloudflarePricing(priceProp?.value);
        isFreeFromProps = false;
      } else {
        isFreeFromProps = true;
        if (priceProp?.value) {
          costFromProps = parseCloudflarePricing(priceProp.value);
        }
      }
    }
    const { id, upstreamModelId } = normalizeGoogleModelId(rawId, npm);
    const family = id.replace(/^@[a-z0-9_-]+\//i, "").split(/[-/:]/)[0] ?? id;
    const parsedCost = costFromProps ?? parseNativePricing(row.pricing);
    const conditionalFree = row.free_offer != null || row.launch_offer?.regular_pricing != null;
    const cost = conditionalFree ? [parsedCost, parseNativePricing(row.free_offer?.then_pricing), parseNativePricing(row.launch_offer?.regular_pricing)].find((rate) => rate && isPaidCost(rate)) ?? void 0 : parsedCost ?? void 0;
    const freeStatus = classifyFreeStatus({
      model: { cost, isFree: isFreeFromProps ?? (!conditionalFree && parsedCost !== null && row.isFree) },
      // Cloudflare standard models carry a list price but are covered by the free
      // daily Neuron allowance, so free access is a provider rule, not a price.
      freeAccess: isFreeFromProps === true
    });
    const reportedWindow = contextWindowFromProps ?? row.context_length ?? row.contextWindow ?? row.context_window;
    const contextWindow2 = reportedWindow ?? resolveContextWindow(id);
    models.push({
      id,
      name: normalizeGoogleDisplayName(name, id),
      upstreamModelId,
      family,
      brand: deriveBrand(family),
      contextWindow: contextWindow2,
      // Marks a size the provider stated, so a guessed one can be labelled as an estimate.
      ...reportedWindow !== void 0 ? { contextWindowSource: "provider" } : {},
      cost,
      ...cost ? { costSource: "provider" } : {},
      ...conditionalFree || freeStatus === "verified_free" ? { conditionalFree } : {},
      isFree: isFreeStatus(freeStatus),
      freeStatus,
      modelFormat: format,
      npm,
      supportedParameters: Array.isArray(row.supported_parameters) ? row.supported_parameters : void 0,
      useResponsesLite: typeof row.use_responses_lite === "boolean" ? row.use_responses_lite : void 0,
      preferWebSockets: typeof row.prefer_websockets === "boolean" ? row.prefer_websockets : void 0
    });
  }
  return models;
}
async function fetchTemplateModels(template, apiKey, baseUrlOverride, extraHeaders, timeoutMs) {
  const trimmedOverride = baseUrlOverride?.trim();
  const baseUrl = (trimmedOverride || template.defaultBaseUrl)?.replace(/\/$/, "");
  if (!baseUrl) {
    return {
      models: [],
      baseUrl: "",
      error: "This provider needs a base URL.",
      hint: template.urlPrompt ? "Enter the API base URL when adding this provider." : "This template is missing a default base URL \u2014 report a bug."
    };
  }
  if (template.modelSource === "static-seed") {
    const models = (template.staticModels || []).map((sm) => {
      const family = sm.id.split(/[-/:]/)[0] ?? sm.id;
      return {
        id: sm.id,
        name: sm.name,
        upstreamModelId: sm.id,
        family,
        brand: deriveBrand(family),
        contextWindow: resolveContextWindow(sm.id),
        modelFormat: modelFormatForNpm(template.npm),
        npm: template.npm
      };
    });
    return { models, baseUrl };
  }
  const catalogUrl = modelsUrl(baseUrl, template);
  const url = template.id === "cheaper-inference" ? `${catalogUrl}?type=text&streaming=true&feature=tool-use` : catalogUrl;
  const defaultTimeoutMs = endpointModelTimeoutMs(template.id, baseUrl);
  const effectiveTimeoutMs = clampModelTimeoutMs(timeoutMs ?? defaultTimeoutMs, defaultTimeoutMs);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), effectiveTimeoutMs);
  const headers = { Accept: "application/json" };
  const trimmedApiKey = wireApiKey(apiKey);
  if (template.npm === "@ai-sdk/anthropic") {
    if (trimmedApiKey) headers["x-api-key"] = trimmedApiKey;
    headers["anthropic-version"] = "2023-06-01";
  } else if (trimmedApiKey) {
    headers["Authorization"] = `Bearer ${trimmedApiKey}`;
  }
  Object.assign(headers, mergeHeaders(template.headers, extraHeaders));
  try {
    const response = await fetch(url, {
      method: "GET",
      headers,
      redirect: "manual",
      signal: controller.signal
    });
    if (response.status >= 300 && response.status < 400) {
      return {
        models: [],
        baseUrl,
        error: "Provider redirected the connection test.",
        hint: "Check the base URL \u2014 redirects are blocked for security."
      };
    }
    let logTrace;
    if (process.env.RELAY_AI_TRACE === "1") {
      logTrace = makeTraceLogger(getProviderDebugLogPath());
    }
    if (!response.ok) {
      const body = await response.text().catch(() => "");
      if (logTrace) {
        logTrace(`[fetchTemplateModels] HTTP ${response.status} from ${url}`);
        logTrace(`[fetchTemplateModels] Body: ${body}`);
      }
      const detail = body.slice(0, 200).trim();
      if (response.status === 401 || response.status === 403) {
        return {
          models: [],
          baseUrl,
          error: "API key was rejected.",
          hint: template.signupUrl ? `Get or verify your key at ${template.signupUrl}` : "Double-check the key you pasted."
        };
      }
      return {
        models: [],
        baseUrl,
        error: `Provider returned HTTP ${response.status}.`,
        hint: detail || "Check your API key and try again."
      };
    }
    const rawBodyText = await response.text();
    if (logTrace) {
      logTrace(`[fetchTemplateModels] HTTP ${response.status} from ${url}`);
      logTrace(`[fetchTemplateModels] Body: ${rawBodyText}`);
    }
    let json = {};
    try {
      if (rawBodyText.trim()) {
        json = JSON.parse(rawBodyText);
      }
    } catch {
    }
    if (template.id === "cheaper-inference") {
      const chat = "/v1/chat/completions";
      const data = json.data?.filter((row) => Array.isArray(row?.supported_endpoints) && row.supported_endpoints.includes(chat)).map((row) => ({
        ...row,
        supported_parameters: Array.isArray(row.supported_parameters) ? row.supported_parameters : row.supported_parameters?.[chat]
      }));
      json = { data };
    }
    const models = parseModelList(json, template);
    if (models.length === 0) {
      return {
        models: [],
        baseUrl,
        error: "Connected but no models were returned.",
        hint: "The API key may be valid but model listing is unavailable for this provider."
      };
    }
    return { models, baseUrl };
  } catch (err) {
    if (isUntrustedCertificateError(err)) {
      return { models: [], baseUrl, ...untrustedCertificateMessage(), code: UNTRUSTED_CERTIFICATE_CODE };
    }
    const timedOut = controller.signal.aborted;
    return {
      models: [],
      baseUrl,
      error: timedOut ? `Connection timed out after ${Math.round(effectiveTimeoutMs / 1e3)} seconds.` : "Could not reach the provider.",
      hint: timedOut ? "Check your network or try again." : "Verify the provider is online and your API key is correct."
    };
  } finally {
    clearTimeout(timer);
  }
}

// src/registry/custom-endpoint.ts
function npmForKind(kind) {
  return kind === "anthropic" ? "@ai-sdk/anthropic" : "@ai-sdk/openai-compatible";
}
function modelFormatForKind(kind) {
  return kind === "anthropic" ? "anthropic" : "openai";
}
function customEndpointKind(provider) {
  if (provider.templateId === "custom-anthropic") return "anthropic";
  if (provider.templateId === "custom-openai") return "openai";
  return null;
}
function sameHeaders(a, b) {
  const norm = (h) => JSON.stringify(Object.entries(h ?? {}).sort(([x], [y]) => x.localeCompare(y)));
  return norm(a) === norm(b);
}
function compareableUrl(url) {
  return url.replace(/\/v1\/?$/, "").replace(/\/$/, "");
}
async function findDuplicateCustomProvider(registry, normalizedUrl, apiKey, headers) {
  const target = compareableUrl(normalizedUrl);
  for (const existing of registry.providers) {
    if (!customEndpointKind(existing)) continue;
    if (compareableUrl(existing.api.url ?? "") !== target) continue;
    if (!sameHeaders(existing.api.headers, headers)) continue;
    const storedKey = await readStoredProviderCredential(existing.authRef);
    if ((storedKey ?? "") === apiKey) return existing.id;
  }
  return null;
}
function uniqueProviderId(displayName, registry) {
  let base = customProviderId(displayName);
  if (!base.startsWith("custom-")) base = `custom-${slugifyProviderId(displayName)}`;
  if (!isValidProviderId(base)) base = "custom-provider";
  if (!registry.providers.some((p) => p.id === base)) return base;
  for (let i = 2; i < 100; i++) {
    const candidate = `${base}-${i}`;
    if (isValidProviderId(candidate) && !registry.providers.some((p) => p.id === candidate)) {
      return candidate;
    }
  }
  return `${base}-${Date.now()}`;
}
async function fetchCustomEndpointModels(input) {
  const timeoutMs = endpointModelTimeoutMs(`custom-${input.kind}`, input.normalizedBaseUrl);
  const withReference = (fetched) => ({ ...fetched, models: applyModelsDevContextWindows(fetched.models) });
  if (input.kind === "anthropic") {
    return withReference(await fetchAnthropicModels(input.normalizedBaseUrl, input.apiKey, input.headers, timeoutMs));
  }
  return withReference(await fetchTemplateModels(
    {
      id: input.providerId,
      name: input.displayName,
      authType: input.apiKey === "local" ? "none" : "api",
      npm: npmForKind(input.kind),
      defaultBaseUrl: input.normalizedBaseUrl,
      modelSource: "api-list",
      supported: true
    },
    input.apiKey,
    input.normalizedBaseUrl,
    input.headers,
    timeoutMs
  ));
}
async function addCustomEndpointProvider(input) {
  const urlCheck = await validateCustomEndpointUrl(input.baseUrl, {
    allowInsecureLocal: input.allowInsecureLocal
  });
  if (!urlCheck.ok || !urlCheck.normalizedUrl) {
    return { added: false, error: urlCheck.error, hint: urlCheck.hint };
  }
  const registry = loadRegistry();
  const nameClash = findProviderNameConflict(registry.providers, input.displayName);
  if (nameClash) {
    return {
      added: false,
      error: `A provider named "${nameClash.name}" already exists.`,
      hint: "Pick a different name."
    };
  }
  const apiKey = input.apiKey.trim() || "local";
  const headers = input.headers && Object.keys(input.headers).length > 0 ? input.headers : void 0;
  if (!input.confirmDuplicate) {
    const duplicateOf = await findDuplicateCustomProvider(
      registry,
      urlCheck.normalizedUrl,
      apiKey,
      headers
    );
    if (duplicateOf) {
      return {
        added: false,
        duplicateOf,
        error: `A backend with the same URL, key and headers already exists (${duplicateOf}).`,
        hint: "Add it anyway to keep both, or cancel."
      };
    }
  }
  const providerId = uniqueProviderId(input.displayName.trim(), registry);
  const npm = npmForKind(input.kind);
  const fetched = await fetchCustomEndpointModels({
    providerId,
    displayName: input.displayName,
    kind: input.kind,
    normalizedBaseUrl: urlCheck.normalizedUrl,
    apiKey,
    headers
  });
  if (fetched.error || fetched.models.length === 0) {
    return {
      added: false,
      error: fetched.error ?? "No models returned.",
      hint: fetched.hint,
      ...fetched.code ? { code: fetched.code } : {}
    };
  }
  if (apiKey !== "local") {
    const saved = await saveProviderCredential(`keyring:provider:${providerId}`, apiKey);
    if (!saved) {
      return { added: false, error: "Could not save API key to credential store.", hint: "Grant Keychain access, or ensure RELAY_AI_HOME is writable (file fallback)." };
    }
  }
  const now = localIsoTimestamp();
  const entry = {
    id: providerId,
    templateId: input.kind === "anthropic" ? "custom-anthropic" : "custom-openai",
    name: input.displayName.trim(),
    enabled: true,
    authRef: apiKey === "local" ? `keyring:provider:${providerId}` : `keyring:provider:${providerId}`,
    api: { npm, url: fetched.baseUrl, ...headers ? { headers } : {} },
    addedAt: now,
    refreshedAt: now,
    modelsCache: {
      fetchedAt: now,
      models: fetched.models.map((m) => ({
        ...m,
        modelFormat: modelFormatForKind(input.kind),
        npm,
        apiUrl: fetched.baseUrl
      }))
    }
  };
  if (apiKey === "local") {
    await saveProviderCredential(entry.authRef, "local");
  }
  registry.providers.push(entry);
  saveRegistry(registry);
  return {
    added: true,
    provider: entry,
    modelCount: fetched.models.length,
    ...fetched.incomplete ? { incomplete: fetched.incomplete } : {}
  };
}
async function updateCustomEndpointProvider(input) {
  const registry = loadRegistry();
  const provider = registry.providers.find((pr) => pr.id === input.providerId);
  if (!provider) {
    return { updated: false, error: `Provider not found: ${input.providerId}` };
  }
  const kind = customEndpointKind(provider);
  if (!kind) {
    return {
      updated: false,
      error: "Edit is only available for custom backends.",
      hint: "Template providers can only change their API key."
    };
  }
  const nextName = input.displayName?.trim();
  let nextBaseUrl = provider.api.url ?? "";
  let urlChanged = false;
  const requestedUrl = input.baseUrl?.trim();
  if (requestedUrl) {
    const urlCheck = await validateCustomEndpointUrl(requestedUrl, {
      allowInsecureLocal: input.allowInsecureLocal
    });
    if (!urlCheck.ok || !urlCheck.normalizedUrl) {
      return { updated: false, error: urlCheck.error, hint: urlCheck.hint };
    }
    urlChanged = urlCheck.normalizedUrl !== nextBaseUrl;
    nextBaseUrl = urlCheck.normalizedUrl;
  }
  const newKey = input.apiKey?.trim();
  const headersChanged = input.headers !== void 0 && !sameHeaders(input.headers, provider.api.headers);
  const nextHeaders = input.headers !== void 0 ? Object.keys(input.headers).length > 0 ? input.headers : void 0 : provider.api.headers;
  const nameChanged = Boolean(nextName) && nextName !== provider.name;
  const nameClash = nameChanged ? findProviderNameConflict(registry.providers, nextName, provider.id) : void 0;
  if (nameClash) {
    return {
      updated: false,
      error: `A provider named "${nameClash.name}" already exists.`,
      hint: "Pick a different name."
    };
  }
  const needsTest = urlChanged || Boolean(newKey) || headersChanged;
  if (!needsTest) {
    if (!nameChanged) return { updated: false, error: "Nothing to change." };
    provider.name = nextName;
    saveRegistry(registry);
    return {
      updated: true,
      provider,
      modelCount: provider.modelsCache?.models.length ?? 0
    };
  }
  const apiKey = newKey || await readStoredProviderCredential(provider.authRef) || "";
  if (!apiKey) {
    return {
      updated: false,
      error: "No stored API key was found for this backend.",
      hint: "Enter an API key to continue."
    };
  }
  const fetched = await fetchCustomEndpointModels({
    providerId: provider.id,
    displayName: nextName || provider.name,
    kind,
    normalizedBaseUrl: nextBaseUrl,
    apiKey,
    headers: nextHeaders
  });
  const testFailed = Boolean(fetched.error) || fetched.models.length === 0;
  if (testFailed && !input.saveAnyway) {
    return {
      updated: false,
      error: fetched.error ?? "No models returned.",
      hint: fetched.hint,
      ...fetched.code ? { code: fetched.code } : {},
      canSaveAnyway: true
    };
  }
  if (newKey) {
    const saved = await saveProviderCredential(provider.authRef, newKey);
    if (!saved) {
      return {
        updated: false,
        error: "Could not save API key to credential store.",
        hint: "Grant Keychain access, or ensure RELAY_AI_HOME is writable (file fallback)."
      };
    }
  }
  const now = localIsoTimestamp();
  if (nameChanged) provider.name = nextName;
  const storedBaseUrl = kind === "anthropic" ? nextBaseUrl.replace(/\/v1\/?$/, "").replace(/\/$/, "") : nextBaseUrl;
  provider.api.url = testFailed ? storedBaseUrl : fetched.baseUrl || storedBaseUrl;
  if (nextHeaders) provider.api.headers = nextHeaders;
  else delete provider.api.headers;
  if (!testFailed) {
    provider.modelsCache = {
      fetchedAt: now,
      models: fetched.models.map((m) => ({
        ...m,
        modelFormat: modelFormatForKind(kind),
        npm: npmForKind(kind),
        apiUrl: fetched.baseUrl || storedBaseUrl
      }))
    };
    provider.refreshedAt = now;
  } else if (provider.modelsCache) {
    provider.modelsCache = {
      ...provider.modelsCache,
      models: provider.modelsCache.models.map((m) => ({ ...m, apiUrl: storedBaseUrl }))
    };
  }
  const latestProviders = new Map(loadRegistry().providers.map((entry) => [entry.id, entry]));
  for (const entry of registry.providers) {
    const latest = latestProviders.get(entry.id);
    if (!latest) continue;
    if (latest.modelDisplayNameOverrides) entry.modelDisplayNameOverrides = latest.modelDisplayNameOverrides;
    else delete entry.modelDisplayNameOverrides;
  }
  saveRegistry(registry);
  return {
    updated: true,
    provider,
    modelCount: provider.modelsCache?.models.length ?? 0,
    ...testFailed ? { modelsStale: true } : {},
    ...!testFailed && fetched.incomplete ? { incomplete: fetched.incomplete } : {}
  };
}

// src/registry/probe-models.ts
var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function filterModelsByAvailability(models, spec) {
  const targets = [];
  models.forEach((model, index) => {
    if (!spec.select || spec.select(model)) targets.push({ model, index });
  });
  if (targets.length === 0) return { models, removedIds: [], aborted: false };
  const concurrency = Math.max(1, Math.min(spec.concurrency ?? 1, targets.length));
  const gapMs = Math.max(0, spec.gapMs ?? 0);
  const removedIndexes = /* @__PURE__ */ new Set();
  let next = 0;
  let started = 0;
  let aborted = false;
  let abortDetail;
  const run = async () => {
    while (!aborted) {
      const slot = targets[next++];
      if (!slot) return;
      if (gapMs > 0 && started++ > 0) await sleep(gapMs);
      let classification;
      let status = 0;
      try {
        const response = await spec.probe(slot.model);
        status = response.status;
        classification = spec.classify(response.status, response.body);
      } catch {
        classification = "unknown";
      }
      const verdict = typeof classification === "string" ? classification : classification.verdict;
      const detail = typeof classification === "string" ? void 0 : classification.detail;
      spec.trace?.(`[probe:${spec.label}] ${slot.model.id} -> ${verdict} (HTTP ${status})${detail ? ` ${detail}` : ""}`);
      if (verdict === "abort") {
        aborted = true;
        abortDetail = detail ?? `account-level rejection on ${slot.model.id}`;
        return;
      }
      if (verdict === "unavailable") removedIndexes.add(slot.index);
    }
  };
  await Promise.all(Array.from({ length: concurrency }, run));
  if (aborted) {
    spec.trace?.(`[probe:${spec.label}] aborted (${abortDetail}) \u2014 catalog kept unchanged`);
    return { models, removedIds: [], aborted: true, abortDetail };
  }
  const removedIds = [...removedIndexes].sort((a, b) => a - b).map((index) => models[index].id);
  if (removedIds.length > 0) {
    spec.trace?.(`[probe:${spec.label}] removed ${removedIds.length} of ${targets.length}: ${removedIds.join(", ")}`);
  }
  return {
    models: models.filter((_, index) => !removedIndexes.has(index)),
    removedIds,
    aborted: false
  };
}

// src/registry/fetch-cline-pass-models.ts
var REQUEST_TIMEOUT_MS = 1e4;
var PROBE_TIMEOUT_MS = 2e4;
var PROBE_GAP_MS = 400;
var CLINE_PRODUCT_SURFACES_MARKER = "only available via cline product surfaces";
function trace(message) {
  if (process.env.RELAY_AI_TRACE !== "1") return;
  writeSecureLogLine(
    getProviderDebugLogPath(),
    `${localTimestamp()} ${message}`
  );
}
async function responseBodyPreview(response) {
  try {
    const clone = typeof response.clone === "function" ? response.clone() : response;
    if (typeof clone.text !== "function") return "";
    return (await clone.text()).slice(0, 500).trim();
  } catch {
    return "";
  }
}
function entries(value) {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => Boolean(entry && typeof entry === "object"));
}
function positiveNumber(value) {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : void 0;
  return typeof number === "number" && Number.isFinite(number) && number > 0 ? number : void 0;
}
function contextWindow(entry) {
  return [
    entry.context_window,
    entry.contextWindow,
    entry.context_length,
    entry.max_input_tokens,
    entry.limit?.context
  ].map(positiveNumber).find((value) => value !== void 0);
}
function toCachedModel(entry, isFree) {
  const id = typeof entry.id === "string" ? entry.id.trim() : "";
  if (!id) return null;
  const name = typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : id;
  const reportedContextWindow = contextWindow(entry);
  const cost = isFree ? { input: 0, output: 0 } : void 0;
  const freeStatus = classifyFreeStatus({ model: { cost, isFree } });
  const family = id.split("/").pop()?.split(/[-:]/)[0] ?? id;
  return {
    id,
    name,
    upstreamModelId: id,
    family,
    brand: deriveBrand(family),
    contextWindow: reportedContextWindow,
    contextWindowSource: reportedContextWindow === void 0 ? void 0 : "provider",
    cost,
    isFree: isFreeStatus(freeStatus),
    freeStatus,
    modelFormat: "openai",
    npm: "@ai-sdk/openai-compatible"
  };
}
function parseClinePassModels(payload) {
  if (!payload || typeof payload !== "object") return [];
  const body = payload;
  const byId = /* @__PURE__ */ new Map();
  for (const entry of entries(body.clinePass)) {
    const model = toCachedModel(entry, false);
    if (model) byId.set(model.id, model);
  }
  for (const entry of entries(body.free)) {
    const model = toCachedModel(entry, true);
    if (model && !byId.has(model.id)) byId.set(model.id, model);
  }
  return [...byId.values()];
}
async function fetchJson(url, headers) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  trace(`ClinePass GET ${url} authorization=${headers?.Authorization ? "present" : "absent"}`);
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json", ...headers },
      redirect: "manual",
      signal: controller.signal
    });
    trace(`ClinePass response status=${response.status} url=${url}`);
    return response;
  } catch (err) {
    trace(`ClinePass request failed url=${url} error=${err instanceof Error ? err.message : String(err)}`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
function bodyErrorText(body) {
  if (typeof body === "string") return body;
  if (!body || typeof body !== "object") return "";
  const error = body.error;
  if (typeof error === "string") return error;
  if (error && typeof error === "object") {
    const nested = error.message;
    if (typeof nested === "string") return nested;
  }
  const message = body.message;
  return typeof message === "string" ? message : "";
}
function classifyClineProbeResponse(status, body) {
  const message = bodyErrorText(body).toLowerCase();
  if (status === 403 && message.includes(CLINE_PRODUCT_SURFACES_MARKER)) return "unavailable";
  if (status === 401 || status === 402) return "abort";
  if (status === 403 && message.includes("subscription")) return "abort";
  if (status === 403 || status === 429) return "unknown";
  if (status < 200 || status >= 500) return "unknown";
  return "available";
}
function buildClineFreeProbe(options) {
  const runtimeCredential = formatClineRuntimeCredential(
    "cline-pass",
    options.authType,
    options.credential.trim()
  );
  return {
    label: "cline-free",
    select: (model) => model.isFree === true,
    concurrency: 1,
    gapMs: PROBE_GAP_MS,
    trace,
    classify: classifyClineProbeResponse,
    probe: async (model) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
      try {
        const response = await fetch(`${CLINE_PASS_SDK_BASE_URL}/chat/completions`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            // Same identification headers the provider template sends on inference.
            "HTTP-Referer": "https://cline.bot",
            "X-Title": "Cline",
            Authorization: `Bearer ${runtimeCredential}`
          },
          body: JSON.stringify({
            model: model.upstreamModelId,
            max_tokens: 1,
            messages: [{ role: "user", content: "hi" }]
          }),
          signal: controller.signal
        });
        const body = await response.json().catch(() => null);
        return { status: response.status, body };
      } catch {
        return { status: 0, body: null };
      } finally {
        clearTimeout(timer);
      }
    }
  };
}
var CLINE_FULL_CATALOG_URL = `${CLINE_PASS_HOST}/api/v1/ai/cline/models`;
function clineModelKey(id) {
  const lower = id.toLowerCase();
  return lower.replace(/^.*\//, "").replace(/(:free|-free)$/, "") + (/(:free|-free)$/.test(lower) ? ":free" : "");
}
function applyClineCatalogContextWindows(models, payload) {
  const rows = payload && typeof payload === "object" ? payload.data : void 0;
  if (!Array.isArray(rows)) return models;
  const sizes = /* @__PURE__ */ new Map();
  for (const row of rows) {
    if (!row || typeof row.id !== "string") continue;
    const size = positiveNumber(row.context_length);
    if (size === void 0) continue;
    const key = clineModelKey(row.id);
    const previous = sizes.get(key);
    if (previous === void 0 || size < previous) sizes.set(key, size);
  }
  return models.map((model) => {
    if (model.contextWindow !== void 0) return model;
    const size = sizes.get(clineModelKey(model.id));
    return size === void 0 ? model : { ...model, contextWindow: size };
  });
}
async function withClineCatalogContext(models) {
  try {
    const response = await fetchJson(CLINE_FULL_CATALOG_URL);
    if (!response.ok) return models;
    return applyClineCatalogContextWindows(models, await response.json().catch(() => null));
  } catch {
    return models;
  }
}
async function fetchClinePassModels(probe) {
  const response = await fetchJson(CLINE_PASS_CATALOG_URL);
  if (!response.ok) {
    const body = await responseBodyPreview(response);
    if (body) trace(`ClinePass catalog body=${body}`);
    throw new Error(`ClinePass catalog returned HTTP ${response.status}.`);
  }
  const payload = await response.json().catch(() => null);
  const models = await withClineCatalogContext(parseClinePassModels(payload));
  trace(`ClinePass catalog parsed models=${models.length}`);
  if (models.length === 0) throw new Error("ClinePass catalog returned no usable models.");
  if (!probe?.credential.trim()) {
    trace("ClinePass free probe skipped \u2014 no credential available");
    return models;
  }
  const outcome = await filterModelsByAvailability(models, buildClineFreeProbe(probe));
  if (outcome.aborted) {
    trace(`ClinePass free probe paused (${outcome.abortDetail ?? "account-level rejection"}) \u2014 no models removed.`);
  }
  return outcome.models.length > 0 ? outcome.models : models;
}
async function validateClinePassApiKey(apiKey) {
  const response = await fetchJson(CLINE_PASS_VALIDATION_URL, {
    Authorization: `Bearer ${apiKey.trim()}`
  });
  const body = await responseBodyPreview(response);
  if (body) trace(`ClinePass validation body=${body}`);
  if (response.status === 401 || response.status === 403) {
    throw new Error("API key was rejected.");
  }
  if (!response.ok) {
    throw new Error(`ClinePass API key validation returned HTTP ${response.status}.`);
  }
}

// src/registry/fetch-commandcode-models.ts
var COMMANDCODE_BASE_URL = "https://api.commandcode.ai/provider/v1";
var REQUEST_TIMEOUT_MS2 = 1e4;
var PROBE_TIMEOUT_MS2 = 25e3;
var PROBE_CONCURRENCY = 6;
function isAnthropicSchemaModel(id) {
  return id.startsWith("claude-");
}
function positiveNumber2(value) {
  const number = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : void 0;
  return typeof number === "number" && Number.isFinite(number) && number > 0 ? number : void 0;
}
function toCachedModel2(entry, baseUrl) {
  const id = typeof entry.id === "string" ? entry.id.trim() : "";
  if (!id) return null;
  const anthropicSchema = isAnthropicSchemaModel(id);
  const displayName = typeof entry.name === "string" && entry.name.trim() ? entry.name.trim() : id;
  const contextWindow2 = positiveNumber2(entry.context_length);
  const family = id.split("/").pop()?.split(/[-:]/)[0] ?? id;
  return {
    id,
    name: displayName,
    upstreamModelId: id,
    family,
    brand: deriveBrand(family),
    contextWindow: contextWindow2,
    contextWindowSource: contextWindow2 === void 0 ? void 0 : "provider",
    modelFormat: anthropicSchema ? "anthropic" : "openai",
    npm: anthropicSchema ? "@ai-sdk/anthropic" : "@ai-sdk/openai-compatible",
    apiUrl: baseUrl
  };
}
function parseCommandCodeModels(payload, baseUrl) {
  if (!payload || typeof payload !== "object") return [];
  const rows = payload.data;
  if (!Array.isArray(rows)) return [];
  const models = [];
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const model = toCachedModel2(row, baseUrl);
    if (model) models.push(model);
  }
  return models;
}
function classifyProbeResponse(status, body) {
  const message = typeof body === "object" && body !== null ? String(body.error?.message ?? "") : "";
  if (status === 403 && message.includes("MODEL_NOT_IN_PLAN")) return "not-in-plan";
  if (status >= 500) return "unknown";
  if (status === 429) return "unknown";
  if (status === 401 || status === 403) return "unknown";
  if (status >= 200 && status < 500) return "available";
  return "unknown";
}
async function probeModel(model, baseUrl, apiKey) {
  const anthropicSchema = model.modelFormat === "anthropic";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS2);
  try {
    const response = await fetch(`${baseUrl}/${anthropicSchema ? "messages" : "chat/completions"}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...anthropicSchema ? { "x-api-key": apiKey, "anthropic-version": "2023-06-01" } : { Authorization: `Bearer ${apiKey}` }
      },
      body: JSON.stringify({
        model: model.upstreamModelId,
        max_tokens: 1,
        messages: [{ role: "user", content: "hi" }]
      }),
      signal: controller.signal
    });
    const payload = await response.json().catch(() => null);
    return { status: response.status, body: payload };
  } catch {
    return { status: 0, body: null };
  } finally {
    clearTimeout(timer);
  }
}
async function filterModelsByPlan(models, baseUrl, apiKey) {
  if (!apiKey.trim()) return models;
  const outcome = await filterModelsByAvailability(models, {
    label: "commandcode-plan",
    concurrency: PROBE_CONCURRENCY,
    classify: (status, body) => {
      const result = classifyProbeResponse(status, body);
      return result === "not-in-plan" ? "unavailable" : result;
    },
    probe: (model) => probeModel(model, baseUrl, apiKey)
  });
  return outcome.models;
}
async function fetchCommandCodeModels(baseUrl = COMMANDCODE_BASE_URL, apiKey) {
  const normalizedBaseUrl = baseUrl.replace(/\/$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS2);
  let response;
  try {
    response = await fetch(`${normalizedBaseUrl}/models`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        ...apiKey?.trim() ? { Authorization: `Bearer ${apiKey.trim()}` } : {}
      },
      redirect: "manual",
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
  if (response.status === 401 || response.status === 403) {
    throw new Error("Command Code rejected the API key.");
  }
  if (!response.ok) {
    throw new Error(`Command Code model list returned HTTP ${response.status}.`);
  }
  const payload = await response.json().catch(() => null);
  const models = parseCommandCodeModels(payload, normalizedBaseUrl);
  if (models.length === 0) throw new Error("Command Code returned no usable models.");
  if (!apiKey?.trim()) return models;
  const available = await filterModelsByPlan(models, normalizedBaseUrl, apiKey);
  return available.length > 0 ? available : models;
}

// src/registry/resolve-template.ts
var TEMPLATE_ID_ALIASES = {
  "google-vertex": "vertex"
};
var NPM_DEFAULT_BASE_URL = {
  "@ai-sdk/anthropic": "https://api.anthropic.com"
};
function resolveProviderTemplate(provider) {
  const candidates = [
    TEMPLATE_ID_ALIASES[provider.templateId],
    provider.templateId,
    TEMPLATE_ID_ALIASES[provider.id],
    provider.id
  ].filter(Boolean);
  for (const id of candidates) {
    const template = getTemplateById(id);
    if (template) return template;
  }
  return void 0;
}
function effectiveProviderBaseUrl(provider, template) {
  const fromRegistry = provider.api.url?.trim();
  if (fromRegistry) return fromRegistry;
  if (template?.defaultBaseUrl?.trim()) return template.defaultBaseUrl.trim();
  const npm = provider.api.npm?.trim();
  if (npm && NPM_DEFAULT_BASE_URL[npm]) return NPM_DEFAULT_BASE_URL[npm];
  return void 0;
}
function syntheticTemplate(provider, baseUrl) {
  const npm = provider.api.npm ?? "@ai-sdk/openai-compatible";
  return {
    id: provider.id,
    name: provider.name,
    authType: "api",
    npm,
    defaultBaseUrl: baseUrl,
    modelSource: "api-list",
    supported: true
  };
}

// src/registry/model-source.ts
var MANUAL_ONLY_TEMPLATE_IDS = /* @__PURE__ */ new Set(["vertex", "bedrock", "azure"]);
var MANUAL_ONLY_PROVIDER_IDS = /* @__PURE__ */ new Set(["google-vertex", "vertex", "bedrock", "azure"]);
var MANUAL_ONLY_NPMS = /* @__PURE__ */ new Set([
  "@ai-sdk/google-vertex",
  "@ai-sdk/amazon-bedrock",
  "@ai-sdk/azure"
]);
function resolveModelSource(provider) {
  const kind = providerKind(provider.id);
  if (kind === "zen" || kind === "go" || provider.templateId === "zen" || provider.templateId === "go") {
    return "zen-go-api";
  }
  if (MANUAL_ONLY_PROVIDER_IDS.has(kind) || MANUAL_ONLY_PROVIDER_IDS.has(provider.templateId) || MANUAL_ONLY_TEMPLATE_IDS.has(provider.templateId) || provider.api.npm && MANUAL_ONLY_NPMS.has(provider.api.npm)) {
    return "manual-only";
  }
  const template = resolveProviderTemplate(provider) ?? getTemplateById(provider.templateId);
  if (template) return template.modelSource;
  if (provider.templateId === "custom-openai" || provider.templateId === "custom-anthropic") {
    return "api-list";
  }
  return "api-list";
}

// src/data/openai-oauth-models.ts
var CHATGPT_CODEX_UNSUPPORTED_MODELS = /* @__PURE__ */ new Set([
  "gpt-5.5-fast"
  // confirmed: rejected by chatgpt.com/backend-api/codex
]);
var OPENAI_OAUTH_MODEL_SEEDS = [
  // GPT-5.6 family (Sol / Terra / Luna)
  { id: "gpt-5.6-sol", name: "GPT-5.6 Sol", reasoning: true },
  { id: "gpt-5.6-terra", name: "GPT-5.6 Terra", reasoning: true },
  { id: "gpt-5.6-luna", name: "GPT-5.6 Luna", reasoning: true, useResponsesLite: true, preferWebSockets: true },
  // GPT-5.5 family (Pro)
  { id: "gpt-5.5", name: "GPT-5.5", reasoning: true },
  // GPT-5.4 family
  { id: "gpt-5.4", name: "GPT-5.4" },
  { id: "gpt-5.4-mini", name: "GPT-5.4 Mini" },
  // GPT-5 base (Pro / Plus)
  { id: "gpt-5", name: "GPT-5", reasoning: true },
  // o-series reasoning (Plus+)
  { id: "o4-mini", name: "o4 Mini", reasoning: true },
  { id: "o3", name: "o3", reasoning: true },
  { id: "o3-mini", name: "o3 Mini", reasoning: true },
  { id: "o1", name: "o1", reasoning: true },
  { id: "o1-mini", name: "o1 Mini", reasoning: true }
];
function buildOpenAiOAuthModels() {
  return OPENAI_OAUTH_MODEL_SEEDS.map((seed) => {
    const prefix = seed.id.split("-")[0] ?? seed.id;
    return {
      id: seed.id,
      name: seed.name,
      upstreamModelId: seed.id,
      family: prefix,
      brand: deriveBrand(prefix),
      contextWindow: resolveContextWindow(seed.id),
      modelFormat: "openai",
      npm: "@ai-sdk/openai",
      reasoning: seed.reasoning,
      useResponsesLite: seed.useResponsesLite,
      preferWebSockets: seed.preferWebSockets
    };
  });
}

// src/data/xai-oauth-models.ts
var XAI_OAUTH_MODEL_SEEDS = [
  // Grok 4 family
  { id: "grok-4", name: "Grok 4", reasoning: true },
  { id: "grok-4-fast", name: "Grok 4 Fast", reasoning: true },
  // Grok 3 family
  { id: "grok-3", name: "Grok 3", reasoning: true },
  { id: "grok-3-fast", name: "Grok 3 Fast" },
  { id: "grok-3-mini", name: "Grok 3 Mini", reasoning: true },
  { id: "grok-3-mini-fast", name: "Grok 3 Mini Fast", reasoning: true }
];
function buildXaiOAuthModels() {
  return XAI_OAUTH_MODEL_SEEDS.map((seed) => {
    const prefix = seed.id.split("-")[0] ?? seed.id;
    return {
      id: seed.id,
      name: seed.name,
      upstreamModelId: seed.id,
      family: prefix,
      brand: deriveBrand(prefix),
      contextWindow: resolveContextWindow(seed.id),
      modelFormat: "openai",
      npm: "@ai-sdk/xai",
      reasoning: seed.reasoning
    };
  });
}

// src/registry/vertex-model-check.ts
import { generateText } from "ai";
function errorStatus(err) {
  const rec = err;
  return rec?.statusCode ?? rec?.lastError?.statusCode ?? 0;
}
async function checkVertexModelAccess(modelId) {
  try {
    const model = await createLanguageModel({
      npm: VERTEX_ANTHROPIC_NPM,
      modelId,
      apiKey: "",
      providerId: VERTEX_ANTHROPIC_PROVIDER_ID
    });
    await generateText({
      model,
      prompt: "Reply with exactly OK.",
      maxOutputTokens: 16,
      maxRetries: 0,
      abortSignal: AbortSignal.timeout(6e4)
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, status: errorStatus(err), error: formatUpstreamError(err) };
  }
}
function classifyVertexAccess(status, message) {
  if (status === 200) return "available";
  if (status === 404) return { verdict: "unavailable", detail: "not found or not enabled for your project" };
  if (status === 400 && /allowedModels|Organization Policy/i.test(message)) {
    return { verdict: "unavailable", detail: "blocked by your organization's model policy" };
  }
  if (status === 401 || status === 403) return { verdict: "abort", detail: message };
  return "unknown";
}
async function filterVertexModelsByAccess(entries2, check = checkVertexModelAccess) {
  const reasons = /* @__PURE__ */ new Map();
  const confirmed = /* @__PURE__ */ new Set();
  const candidates = entries2.map((entry) => ({
    id: entry.id,
    name: entry.display_name,
    upstreamModelId: entry.upstream_id ?? entry.id,
    modelFormat: "openai"
  }));
  const outcome = await filterModelsByAvailability(candidates, {
    label: "vertex-access",
    concurrency: 4,
    probe: async (model) => {
      const access = await check(model.upstreamModelId);
      const status = access.ok ? 200 : access.status ?? 0;
      if (access.ok) confirmed.add(model.id);
      const verdict = classifyVertexAccess(status, access.error ?? "");
      if (typeof verdict === "object" && verdict.verdict === "unavailable" && verdict.detail) reasons.set(model.id, verdict.detail);
      return { status, body: access.error ?? "" };
    },
    classify: (status, body) => classifyVertexAccess(status, String(body))
  });
  if (outcome.aborted) return { allowed: entries2, removed: [], confirmedIds: [], aborted: true, abortDetail: outcome.abortDetail };
  const removedIds = new Set(outcome.removedIds);
  return {
    allowed: entries2.filter((entry) => !removedIds.has(entry.id)),
    removed: entries2.filter((entry) => removedIds.has(entry.id)).map((entry) => ({ entry, reason: reasons.get(entry.id) ?? "not available to your project" })),
    confirmedIds: entries2.filter((entry) => confirmed.has(entry.id)).map((entry) => entry.id),
    aborted: false
  };
}
function insertInDefaultOrder(kept, added) {
  const rank = new Map(DEFAULT_VERTEX_MODELS.map((m, i) => [m.id, i]));
  const next = [...kept];
  for (const entry of added) {
    const entryRank = rank.get(entry.id) ?? Number.POSITIVE_INFINITY;
    const insertAt = next.findIndex((item) => (rank.get(item.id) ?? Number.POSITIVE_INFINITY) > entryRank);
    if (insertAt >= 0) next.splice(insertAt, 0, entry);
    else next.push(entry);
  }
  return next;
}
async function refreshVertexModels(check = checkVertexModelAccess) {
  const setupError = vertexAnthropicSetupError();
  if (setupError) {
    return {
      ok: false,
      error: `${setupError.error} ${setupError.hint}`,
      added: [],
      removed: [],
      unchecked: []
    };
  }
  const current = loadVertexModelEntries();
  const extras = DEFAULT_VERTEX_MODELS.filter((d) => !current.some((c) => c.id === d.id));
  const outcome = await filterVertexModelsByAccess([...current, ...extras], check);
  if (outcome.aborted) {
    return {
      ok: false,
      error: outcome.abortDetail ?? "Vertex AI rejected the request.",
      added: [],
      removed: [],
      unchecked: []
    };
  }
  const currentIds = new Set(current.map((c) => c.id));
  const removed = outcome.removed.filter((r) => currentIds.has(r.entry.id));
  const removedIds = new Set(removed.map((r) => r.entry.id));
  const kept = current.filter((c) => !removedIds.has(c.id));
  const confirmedIds = new Set(outcome.confirmedIds);
  const added = extras.filter((e) => confirmedIds.has(e.id));
  const unchecked = kept.filter((m) => !confirmedIds.has(m.id));
  const next = insertInDefaultOrder(kept, added);
  if (next.length === 0) {
    return {
      ok: false,
      error: `None of the ${current.length + extras.length} Claude models are available to project ${resolveVertexProject() ?? "(not set)"}.`,
      added: [],
      removed,
      unchecked: []
    };
  }
  if (added.length > 0 || removed.length > 0) {
    saveVertexModelEntries(next);
  }
  const noticeParts = [];
  if (added.length > 0) {
    noticeParts.push(`Added ${added.map((m) => m.display_name).join(", ")}.`);
  }
  if (removed.length > 0) {
    noticeParts.push(`Removed ${removed.map((r) => `${r.entry.display_name} (${r.reason})`).join(", ")}.`);
  }
  const warning = unchecked.length > 0 ? `Couldn't confirm ${unchecked.map((m) => m.display_name).join(", ")} right now (rate limit or outage) \u2014 kept in your list.` : void 0;
  return {
    ok: true,
    added,
    removed,
    unchecked,
    ...noticeParts.length > 0 ? { notice: noticeParts.join(" ") } : {},
    ...warning ? { warning } : {}
  };
}

// src/registry/refresh-models.ts
function modelInfoToCached(m, npm, apiUrl) {
  const freeStatus = classifyFreeStatus({ model: m });
  return {
    id: m.id,
    name: m.name,
    upstreamModelId: m.id,
    family: m.brand,
    brand: m.brand,
    contextWindow: m.contextWindow,
    cost: m.cost,
    isFree: m.isFree,
    freeStatus,
    modelFormat: m.modelFormat === "anthropic" ? "anthropic" : "openai",
    sourceBackend: m.sourceBackend,
    npm,
    apiUrl
  };
}
async function refreshZenGoProvider(provider) {
  const backendId = providerKind(provider.id) === "go" || provider.templateId === "go" ? "go" : "zen";
  await fetchModelsDevCache();
  const result = await getModels(BACKENDS[backendId]);
  return result.models.filter((m) => m.modelFormat !== "unsupported").map((m) => {
    const isAnthropic = m.modelFormat === "anthropic";
    const npm = isAnthropic ? "@ai-sdk/anthropic" : "@ai-sdk/openai-compatible";
    const apiUrl = isAnthropic ? BACKENDS[backendId].baseUrl : `${BACKENDS[backendId].baseUrl}/v1`;
    return modelInfoToCached(m, npm, apiUrl);
  });
}
async function refreshClaudeCodeOAuthModels(accessToken) {
  const entries2 = await fetchClaudeCodeModels(accessToken);
  const models = entries2.map((entry) => ({
    id: entry.id,
    name: entry.displayName,
    upstreamModelId: entry.id,
    family: "claude",
    brand: "Anthropic",
    contextWindow: entry.maxInputTokens ?? resolveContextWindow(entry.id),
    modelFormat: "anthropic",
    npm: "@ai-sdk/anthropic",
    apiUrl: "https://api.anthropic.com"
  }));
  return { models, source: "live" };
}
async function refreshAntigravityOAuthModels(accessToken) {
  const merged = /* @__PURE__ */ new Map();
  for (const base of ANTIGRAVITY_BASE_URLS) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 1e4);
      const res = await fetch(`${base}/v1internal:fetchAvailableModels`, {
        method: "POST",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${accessToken}`,
          "User-Agent": ANTIGRAVITY_USER_AGENT,
          "Content-Type": "application/json"
        },
        signal: controller.signal
      }).finally(() => clearTimeout(timer));
      if (!res.ok) continue;
      const body = await res.json();
      const deprecatedModelIds = body.deprecatedModelIds && typeof body.deprecatedModelIds === "object" && !Array.isArray(body.deprecatedModelIds) ? body.deprecatedModelIds : {};
      const resolveUpstreamModelId = (id) => {
        let current = id;
        const seen = /* @__PURE__ */ new Set();
        while (!seen.has(current)) {
          seen.add(current);
          const alias = deprecatedModelIds[current];
          if (!alias || typeof alias !== "object" || Array.isArray(alias)) break;
          const next = alias.newModelId;
          if (typeof next !== "string" || next.length === 0) break;
          current = next;
        }
        return current;
      };
      const raw = body.models && typeof body.models === "object" && !Array.isArray(body.models) ? Object.entries(body.models).map(([id, model]) => ({ id, ...model })) : Array.isArray(body.models) ? body.models.filter((m) => typeof m.id === "string" && m.id.length > 0) : [];
      for (const m of raw) {
        if (typeof m.id !== "string" || m.id.length === 0 || isAntigravityCloudCodeHelperSlot(m.id)) continue;
        const id = m.id;
        const name = m.displayName ?? m.name ?? id;
        const isGemini = id.startsWith("gemini");
        const isClaude = id.startsWith("claude");
        const isOpenAi = id.startsWith("gpt") || id.startsWith("o");
        const maxTokens = typeof m.maxTokens === "number" ? m.maxTokens : void 0;
        const isReasoning = m.supportsThinking === true || id.includes("thinking") || id.includes("pro") || id.includes("argon");
        const existing = merged.get(id);
        if (!existing || !existing.reasoning && isReasoning || name !== id && existing.name === id) {
          merged.set(id, {
            id,
            name,
            upstreamModelId: resolveUpstreamModelId(id),
            family: isGemini ? "gemini" : id.split("-")[0] ?? id,
            brand: isGemini ? "Google" : isClaude ? "Anthropic" : isOpenAi ? "OpenAI" : "Other",
            contextWindow: maxTokens ?? existing?.contextWindow ?? resolveContextWindow(id),
            modelFormat: "cloud-code",
            reasoning: isReasoning
          });
        }
      }
    } catch {
    }
  }
  if (merged.size > 0) {
    return { models: Array.from(merged.values()), source: "live" };
  }
  throw new Error("Antigravity live model refresh failed \u2014 Cloud Code returned no usable models");
}
function buildCopilotFreeFallback() {
  return normalizeCopilotModels([
    {
      id: "gpt-4.1",
      supported_endpoints: ["/chat/completions"],
      billing: { multiplier: 0 },
      capabilities: { limits: { max_context_window_tokens: 128e3 } }
    },
    {
      id: "gpt-4o",
      supported_endpoints: ["/chat/completions"],
      billing: { multiplier: 0 },
      capabilities: { limits: { max_context_window_tokens: 128e3 } }
    }
  ], "free");
}
async function refreshGithubCopilotOAuthModels(accessToken, tier) {
  const result = await fetchJsonWithAuth(
    "https://api.githubcopilot.com/models",
    accessToken,
    1e4,
    { "Editor-Version": "vscode/1.85.1" }
  );
  const body = result.body;
  const rows = Array.isArray(body) ? body : body && typeof body === "object" ? Array.isArray(body["data"]) ? body["data"] : Array.isArray(body["models"]) ? body["models"] : [] : [];
  const models = normalizeCopilotModels(rows, tier);
  if (models.length > 0) return { models, source: "live" };
  return {
    models: buildCopilotFreeFallback(),
    source: "seed",
    failureReason: result.error ?? "GitHub Copilot returned no usable chat models",
    replaceCacheOnFallback: tier !== "paid"
  };
}
async function refreshOAuthProvider(provider, accessToken) {
  const tpl = provider.templateId ?? provider.id;
  if (tpl === "openai" || tpl === "openai-oauth") return refreshOpenAiOAuthModels(accessToken);
  if (tpl === "xai" || tpl === "xai-oauth") return refreshXaiOAuthModels(accessToken);
  if (tpl === "github-copilot") {
    let providerData = await resolveProviderOAuthProviderData(provider.authRef);
    if (copilotPlanTier(providerData) === "unknown") {
      providerData = await enrichGithubCopilotOAuthProviderData(provider.authRef) ?? providerData;
    }
    return refreshGithubCopilotOAuthModels(accessToken, copilotPlanTier(providerData));
  }
  if (tpl === "claude-code") return refreshClaudeCodeOAuthModels(accessToken);
  if (tpl === "antigravity") return refreshAntigravityOAuthModels(accessToken);
  throw new Error(`refreshOAuthProvider: unsupported template "${tpl}"`);
}
function readCapabilityFlags(m) {
  const bool = (v) => typeof v === "boolean" ? v : void 0;
  return {
    useResponsesLite: bool(m["use_responses_lite"]),
    preferWebSockets: bool(m["prefer_websockets"])
  };
}
function parseOpenAiModelEntries(body) {
  if (!body || typeof body !== "object") return [];
  const b = body;
  if (Array.isArray(b.models)) {
    return b.models.map((m) => ({
      id: m.slug ?? "",
      name: m.title ?? m.name ?? m.slug ?? "",
      context_window: m.context_window,
      ...readCapabilityFlags(m)
    })).filter((m) => m.id.length > 0);
  }
  if (Array.isArray(b.data)) {
    return b.data.map((m) => ({
      id: m.id ?? "",
      name: m.name ?? m.id ?? "",
      context_window: m.context_window,
      ...readCapabilityFlags(m)
    })).filter((m) => m.id.length > 0);
  }
  return [];
}
function buildDynamicOAuthModel(entry, seedById) {
  const seed = seedById.get(entry.id);
  if (seed) {
    return {
      ...seed,
      useResponsesLite: entry.useResponsesLite ?? seed.useResponsesLite,
      preferWebSockets: entry.preferWebSockets ?? seed.preferWebSockets
    };
  }
  const { id } = entry;
  const prefix = id.split("-")[0] ?? id;
  return {
    id,
    name: entry.name,
    upstreamModelId: id,
    family: prefix,
    brand: deriveBrand(prefix),
    contextWindow: entry.context_window ?? resolveContextWindow(id),
    modelFormat: "openai",
    npm: "@ai-sdk/openai",
    reasoning: findModelsDevModel("openai-oauth", id)?.reasoning ?? modelPrefersResponsesApi(id),
    useResponsesLite: entry.useResponsesLite,
    preferWebSockets: entry.preferWebSockets
  };
}
async function fetchJsonWithAuth(url, accessToken, timeoutMs, extraHeaders = {}) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${accessToken}`,
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
        ...extraHeaders
      },
      signal: controller.signal
    }).finally(() => clearTimeout(timer));
    if (!response.ok) {
      const detail = await response.text().then((t) => t.slice(0, 200)).catch(() => "");
      return { body: null, error: `HTTP ${response.status}${detail ? `: ${detail}` : ""}` };
    }
    return { body: await response.json() };
  } catch (err) {
    return { body: null, error: err instanceof Error ? err.message : String(err) };
  }
}
async function refreshOpenAiOAuthModels(accessToken) {
  const TIMEOUT_MS = 1e4;
  const seedById = new Map(buildOpenAiOAuthModels().map((m) => [m.id, m]));
  const toModels = (entries2) => entries2.map((entry) => buildDynamicOAuthModel(entry, seedById));
  const codexVersion = await resolveCodexClientVersion();
  const codexResult = await fetchJsonWithAuth(
    `https://chatgpt.com/backend-api/codex/models?client_version=${codexVersion}`,
    accessToken,
    TIMEOUT_MS
  );
  const codexEntries = parseOpenAiModelEntries(codexResult.body);
  if (codexEntries.length > 0) {
    return { models: toModels(codexEntries), source: "live" };
  }
  const chatGptResult = await fetchJsonWithAuth(
    "https://chatgpt.com/backend-api/models",
    accessToken,
    TIMEOUT_MS
  );
  const chatGptEntries = parseOpenAiModelEntries(chatGptResult.body).filter(({ id }) => !CHATGPT_CODEX_UNSUPPORTED_MODELS.has(id));
  if (chatGptEntries.length > 0) {
    return { models: toModels(chatGptEntries), source: "live" };
  }
  return {
    models: [...seedById.values()],
    source: "seed",
    failureReason: chatGptResult.error ?? codexResult.error
  };
}
async function refreshXaiOAuthModels(accessToken) {
  const seed = buildXaiOAuthModels();
  const seedById = new Map(seed.map((m) => [m.id, m]));
  const result = await fetchJsonWithAuth("https://api.x.ai/v1/models", accessToken, 8e3);
  if (result.body) {
    const entries2 = (result.body.data ?? []).filter((m) => !!m.id);
    if (entries2.length > 0) {
      const live = entries2.map(({ id, context_length }) => {
        const cached = seedById.get(id);
        if (cached) return cached;
        const prefix = id.split("-")[0] ?? id;
        return { id, name: id, upstreamModelId: id, family: prefix, brand: deriveBrand(prefix), contextWindow: resolveContextWindow(id, context_length), modelFormat: "openai", npm: "@ai-sdk/xai", reasoning: modelPrefersResponsesApi(id) };
      });
      return { models: live, source: "live" };
    }
  }
  return { models: seed, source: "seed", failureReason: result.error };
}
async function refreshApiListProvider(provider, apiKey) {
  const npm = provider.api.npm ?? "@ai-sdk/openai-compatible";
  const catalogTemplate = resolveProviderTemplate(provider);
  const baseUrl = effectiveProviderBaseUrl(provider, catalogTemplate);
  if (!baseUrl) {
    return { models: [], error: "Provider has no API base URL configured." };
  }
  let safeBaseUrl = baseUrl;
  const configuredUrl = provider.api.url?.trim();
  const templateDefault = catalogTemplate?.defaultBaseUrl?.trim();
  if (configuredUrl && configuredUrl !== templateDefault) {
    const urlCheck = await validateCustomEndpointUrl(baseUrl, {
      allowInsecureLocal: catalogTemplate?.apiKeyOptional === true || customEndpointKind(provider) !== null
    });
    if (!urlCheck.ok || !urlCheck.normalizedUrl) {
      return { models: [], error: `${urlCheck.error ?? "Invalid API base URL."} ${urlCheck.hint ?? ""}`.trim() };
    }
    safeBaseUrl = urlCheck.normalizedUrl;
  }
  const template = catalogTemplate ?? syntheticTemplate(provider, safeBaseUrl);
  const timeoutMs = endpointModelTimeoutMs(catalogTemplate?.id ?? "custom-openai", safeBaseUrl);
  const extraHeaders = provider.api.headers && Object.keys(provider.api.headers).length > 0 ? provider.api.headers : void 0;
  if (npm === "@ai-sdk/anthropic") {
    const fetched2 = await fetchAnthropicModels(safeBaseUrl, apiKey, extraHeaders, timeoutMs);
    if (fetched2.error || fetched2.models.length === 0) {
      return { models: [], error: fetched2.error ?? "No models returned.", baseUrl: fetched2.baseUrl };
    }
    const anthropicModels = customEndpointKind(provider) ? applyModelsDevContextWindows(fetched2.models) : fetched2.models;
    return {
      models: anthropicModels.map((m) => ({ ...m, apiUrl: fetched2.baseUrl })),
      baseUrl: fetched2.baseUrl,
      ...fetched2.incomplete ? { incomplete: fetched2.incomplete } : {}
    };
  }
  const fetched = await fetchTemplateModels(template, apiKey, safeBaseUrl, extraHeaders, timeoutMs);
  if (fetched.error || fetched.models.length === 0) {
    return { models: [], error: fetched.error ?? "No models returned." };
  }
  const usableModels = !apiKey.trim() && template.anonymousFreeModels ? fetched.models.filter((model) => isFreeStatus(classifyFreeStatus({
    model,
    providerId: provider.id,
    templateId: provider.templateId
  }))) : fetched.models;
  if (usableModels.length === 0) {
    return { models: [], error: "No free models were returned for anonymous access." };
  }
  const referencedModels = customEndpointKind(provider) ? applyModelsDevContextWindows(usableModels) : usableModels;
  return {
    models: referencedModels.map((m) => ({
      ...m,
      apiUrl: fetched.baseUrl
    })),
    baseUrl: fetched.baseUrl
  };
}
function saveProviderCache(provider, models, baseUrl) {
  const current = loadRegistry(void 0, { persist: false });
  const idx = current.providers.findIndex((p) => p.id === provider.id);
  const existing = current.providers[idx];
  if (!existing || !sameProviderTarget(existing, provider)) return void 0;
  const now = localIsoTimestamp();
  const updated = {
    ...existing,
    refreshedAt: now,
    api: baseUrl ? { ...existing.api, url: baseUrl } : existing.api,
    modelsCache: {
      fetchedAt: now,
      models
    }
  };
  current.providers[idx] = updated;
  saveRegistry(current);
  return updated;
}
function compatibleCachedModels(provider, models) {
  if (providerKind(provider.id) !== "antigravity") return models;
  return models.filter((model) => !shouldHideModel({
    providerId: provider.id,
    modelId: model.id,
    agent: "claude"
  }));
}
async function refreshProviderModels(providerId, apiKey, registry = loadRegistry(), serverUrl) {
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) {
    return { id: providerId, name: providerId, ok: false, reason: "Provider not found." };
  }
  const source = resolveModelSource(provider);
  if (source === "manual-only") {
    const hint = provider.templateId === "google-vertex" || provider.id === "google-vertex" || provider.api.npm === "@ai-sdk/google-vertex" ? "Vertex uses gcloud credentials \u2014 use relay-ai server --vertex, or refresh after configuring ADC." : "Manual-only provider \u2014 model list is not refreshed automatically.";
    return {
      id: provider.id,
      name: provider.name,
      ok: true,
      skipped: true,
      reason: hint
    };
  }
  try {
    const previousModelCount = getAgentProviderModels(provider).length;
    let models = [];
    let baseUrl;
    let oauthFallbackReason;
    let incompleteReason;
    let refreshNotice;
    if (source === "zen-go-api") {
      models = await refreshZenGoProvider(provider);
    } else if (source === "vertex-models-file") {
      const refreshed = await refreshVertexModels();
      if (!refreshed.ok) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: refreshed.error ?? "Vertex AI model refresh failed."
        };
      }
      models = vertexAnthropicCachedModels();
      refreshNotice = refreshed.notice;
      incompleteReason = refreshed.warning;
    } else if (source === "commandcode") {
      const ccBaseUrl = (provider.api.url ?? COMMANDCODE_BASE_URL).replace(/\/$/, "");
      try {
        models = await fetchCommandCodeModels(ccBaseUrl, apiKey ?? void 0);
        baseUrl = ccBaseUrl;
      } catch (err) {
        if (cachedModelCount(provider) > 0) {
          return skipWithCachedModels(
            provider,
            `Command Code catalog refresh failed: ${err instanceof Error ? err.message : String(err)} Kept the existing cached model list; try again later.`
          );
        }
        throw err;
      }
    } else if (source === "cline-recommended") {
      try {
        models = await fetchClinePassModels(
          apiKey?.trim() ? { credential: apiKey.trim(), authType: provider.authType === "oauth" ? "oauth" : "api" } : void 0
        );
        baseUrl = provider.api.url ?? "https://api.cline.bot/api/v1";
      } catch (err) {
        if (cachedModelCount(provider) > 0) {
          return skipWithCachedModels(
            provider,
            `ClinePass catalog refresh failed: ${err instanceof Error ? err.message : String(err)} Kept the existing cached model list; try again later.`
          );
        }
        throw err;
      }
    } else if (provider.authType === "oauth" && (["openai", "xai", "xai-oauth", "github-copilot", "claude-code", "antigravity"].includes(provider.templateId ?? provider.id) || providerKind(provider.id) === "openai-oauth" || providerKind(provider.id) === "xai-oauth")) {
      if (!apiKey) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: "OAuth token not available \u2014 try signing in again with relay-ai providers auth."
        };
      }
      const oauthResult = await refreshOAuthProvider(provider, apiKey);
      const failureDetail = oauthResult.failureReason ? ` (${oauthResult.failureReason})` : "";
      if (oauthResult.source === "seed" && cachedModelCount(provider) > 0 && !oauthResult.replaceCacheOnFallback) {
        return skipWithCachedModels(
          provider,
          `Live model discovery failed${failureDetail} \u2014 kept your existing cached model list instead of overwriting it with relay-ai's built-in fallback list. Try refreshing again later.`
        );
      }
      if (oauthResult.source === "seed") {
        oauthFallbackReason = `Live model discovery failed${failureDetail} \u2014 showing relay-ai's built-in fallback model list, which may not include the newest models yet. Try refreshing again later.`;
      }
      models = oauthResult.models;
      if (models.length === 0) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: "No models available for this OAuth provider \u2014 try signing in again."
        };
      }
    } else {
      const template = resolveProviderTemplate(provider);
      const keyOptional = template?.apiKeyOptional === true;
      const effectiveKey = keyOptional && isLikelyPlaceholderKey(apiKey) ? "" : apiKey;
      if (!keyOptional && isLikelyPlaceholderKey(effectiveKey)) {
        if (cachedModelCount(provider) > 0) {
          return skipWithCachedModels(
            provider,
            "OpenCode imported a placeholder API key \u2014 kept cached model list. Add this provider again via relay-ai providers add with a real key to refresh live."
          );
        }
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: "No usable API key \u2014 add the provider via relay-ai providers add with a real key."
        };
      }
      if (!keyOptional && !effectiveKey) {
        return {
          id: provider.id,
          name: provider.name,
          ok: false,
          reason: "API key not available \u2014 cannot refresh models."
        };
      }
      const target = serverUrl ? { ...provider, api: { ...provider.api, url: serverUrl } } : provider;
      const fetched = await refreshApiListProvider(target, effectiveKey ?? "");
      if (fetched.error) {
        if ((fetched.error.includes("rejected") || fetched.error.includes("401") || fetched.error.includes("403")) && cachedModelCount(provider) > 0) {
          return skipWithCachedModels(
            provider,
            `${fetched.error} Kept ${cachedModelCount(provider)} cached model${cachedModelCount(provider) === 1 ? "" : "s"} from import. Update your API key via relay-ai providers add if you need a live refresh.`
          );
        }
        return { id: provider.id, name: provider.name, ok: false, reason: fetched.error };
      }
      models = fetched.models;
      baseUrl = fetched.baseUrl;
      incompleteReason = fetched.incomplete;
    }
    const pricingCache = loadPricingCache();
    const enriched = compatibleCachedModels(
      provider,
      enrichModelsForProviderPricing(
        models,
        buildPricingIndex(pricingCache),
        provider.templateId,
        provider.id
      )
    );
    if (providerKind(provider.id) === "antigravity" && enriched.length === 0) {
      return {
        id: provider.id,
        name: provider.name,
        ok: false,
        reason: "Cloud Code returned no usable Antigravity models \u2014 kept the existing model cache."
      };
    }
    const updated = saveProviderCache(provider, enriched, baseUrl);
    if (!updated) {
      return { id: provider.id, name: provider.name, ok: false, reason: "Provider was removed or changed during refresh. Try again." };
    }
    const idx = registry.providers.indexOf(provider);
    if (idx >= 0) registry.providers[idx] = updated;
    enrichPricingAsync();
    return {
      id: provider.id,
      name: updated.name,
      ok: true,
      modelCount: getAgentProviderModels(updated).length,
      previousModelCount: provider.refreshedAt ? previousModelCount : void 0,
      reason: [oauthFallbackReason, incompleteReason].filter(Boolean).join(" ") || void 0,
      ...refreshNotice ? { notice: refreshNotice } : {}
    };
  } catch (err) {
    return {
      id: provider.id,
      name: provider.name,
      ok: false,
      reason: err instanceof Error ? err.message : String(err)
    };
  }
}
async function refreshProviderModelsBatch(providers, resolveKey, registry) {
  const keys = [];
  for (const provider of providers) keys.push(await resolveRefreshCredential(provider, resolveKey));
  const refreshed = new Array(providers.length);
  let next = 0;
  const worker = async () => {
    while (next < providers.length) {
      const index = next++;
      refreshed[index] = await refreshProviderModels(providers[index].id, keys[index], registry);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, providers.length) }, worker));
  return { refreshed };
}
async function refreshAllProviderModels(resolveKey) {
  const opencodeKey = await readGlobalOpencodeCredential();
  const registry = loadRegistry();
  if (opencodeKey) {
    let changed = false;
    if (!registry.providers.some((p) => p.id === "zen")) {
      registry.providers.push({
        id: "zen",
        templateId: "zen",
        name: "OpenCode Zen",
        enabled: true,
        authRef: "keyring:global:opencode",
        authType: "none",
        subscriptionFilter: "free",
        api: {},
        addedAt: localIsoTimestamp()
      });
      changed = true;
    }
    if (!registry.providers.some((p) => p.id === "go")) {
      registry.providers.push({
        id: "go",
        templateId: "go",
        name: "OpenCode Go",
        enabled: true,
        authRef: "keyring:global:opencode",
        authType: "none",
        subscriptionFilter: "go",
        api: {},
        addedAt: localIsoTimestamp()
      });
      changed = true;
    }
    if (changed) {
      saveRegistry(registry);
    }
  }
  const enabledProviders = registry.providers.filter((p) => p.enabled);
  return refreshProviderModelsBatch(enabledProviders, resolveKey, registry);
}

// src/registry/crud.ts
function credentialStillReferenced(authRef, remaining) {
  return remaining.some((p) => p.authRef === authRef);
}
async function removeProviderFromRegistry(id, opts) {
  const registry = loadRegistry();
  const index = registry.providers.findIndex((p) => p.id === id);
  if (index < 0) {
    return { removed: false, id, credentialDeleted: false, error: `Provider not found: ${id}` };
  }
  const { freePool } = loadPreferences();
  const receipts = freePool?.receipts.filter((receipt) => receipt.member.providerId !== id);
  if (freePool && receipts && receipts.length !== freePool.receipts.length) {
    savePreferences({ freePool: { ...freePool, receipts } });
  }
  const [removedProvider] = registry.providers.splice(index, 1);
  saveRegistry(registry);
  let credentialDeleted = false;
  try {
    const favorites = loadPreferences().favoriteModels ?? [];
    const remainingFavorites = favorites.filter((favorite) => favorite.providerId !== id);
    if (remainingFavorites.length !== favorites.length) savePreferences({ favoriteModels: remainingFavorites });
  } finally {
    if (opts?.deleteCredential !== false) {
      const parsed = parseAuthRef(removedProvider.authRef);
      const shouldDelete = !credentialStillReferenced(removedProvider.authRef, registry.providers);
      if (shouldDelete && parsed?.kind === "keyring") {
        credentialDeleted = await deleteProviderCredential(removedProvider.authRef);
      }
    }
  }
  return {
    removed: true,
    id,
    name: removedProvider.name,
    credentialDeleted
  };
}
function renameProvider(id, newName) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === id);
  if (!provider) return { renamed: false, id, error: `Provider not found: ${id}` };
  const invalid = validateProviderName(newName);
  if (invalid) return { renamed: false, id, error: invalid };
  const name = normalizeProviderName(newName);
  if (name === provider.name) return { renamed: false, id, error: "Nothing to change." };
  const clash = findProviderNameConflict(registry.providers, name, id);
  if (clash) {
    return { renamed: false, id, error: `The name "${clash.name}" is already used by another provider.` };
  }
  provider.name = name;
  provider.nameCustomized = true;
  saveRegistry(registry);
  return { renamed: true, id, name };
}
function setModelHidden(providerId, modelId, hidden) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return { ok: false, error: `Provider not found: ${providerId}` };
  const model = providerModelsById(provider).get(modelId);
  if (!model) return { ok: false, error: `Model not found: ${modelId}` };
  modelId = model.id;
  const ids = new Set(provider.hiddenModelIds ?? []);
  if (hidden) ids.add(modelId);
  else ids.delete(modelId);
  if (ids.size > 0) provider.hiddenModelIds = [...ids];
  else delete provider.hiddenModelIds;
  saveRegistry(registry);
  return { ok: true, hidden };
}
var MAX_TEST_RESULTS_PER_PROVIDER = 500;
function recordModelTestResult(providerId, modelId, result) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return;
  const results = { ...provider.modelTestResults ?? {}, [modelId]: { ...result, at: result.at ?? (/* @__PURE__ */ new Date()).toISOString() } };
  const entries2 = Object.entries(results);
  if (entries2.length > MAX_TEST_RESULTS_PER_PROVIDER) {
    entries2.sort((a, b) => b[1].at.localeCompare(a[1].at));
    provider.modelTestResults = Object.fromEntries(entries2.slice(0, MAX_TEST_RESULTS_PER_PROVIDER));
  } else provider.modelTestResults = results;
  saveRegistry(registry);
}
function setModelMarkedFree(providerId, modelId, free) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return { ok: false, error: `Provider not found: ${providerId}` };
  const model = providerModelsById(provider).get(modelId);
  if (!model) return { ok: false, error: `Model not found: ${modelId}` };
  modelId = model.id;
  const ids = new Set(provider.freeModelIds ?? []);
  if (free) ids.add(modelId);
  else ids.delete(modelId);
  if (ids.size > 0) provider.freeModelIds = [...ids];
  else delete provider.freeModelIds;
  saveRegistry(registry);
  return { ok: true, free };
}
function setModelsHidden(providerId, modelIds, hidden) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return { ok: false, error: `Provider not found: ${providerId}` };
  const known = providerModelsById(provider);
  const ids = new Set(provider.hiddenModelIds ?? []);
  let changed = 0;
  for (const modelId of modelIds) {
    const id = known.get(modelId)?.id;
    if (!id || ids.has(id) === hidden) continue;
    if (hidden) ids.add(id);
    else ids.delete(id);
    changed++;
  }
  if (changed === 0) return { ok: true, changed };
  if (ids.size > 0) provider.hiddenModelIds = [...ids];
  else delete provider.hiddenModelIds;
  saveRegistry(registry);
  return { ok: true, changed };
}
function setModelNotChat(providerId, modelId, notChat) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return;
  const nonChat = new Set(provider.nonChatModelIds ?? []);
  const chat = new Set(provider.chatModelIds ?? []);
  if (nonChat.has(modelId) === notChat && chat.has(modelId) === !notChat) return;
  if (notChat) {
    nonChat.add(modelId);
    chat.delete(modelId);
  } else {
    nonChat.delete(modelId);
    chat.add(modelId);
  }
  if (nonChat.size > 0) provider.nonChatModelIds = [...nonChat];
  else delete provider.nonChatModelIds;
  if (chat.size > 0) provider.chatModelIds = [...chat];
  else delete provider.chatModelIds;
  saveRegistry(registry);
}
function setModelKindOverride(providerId, modelId, kind) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return { ok: false, error: `Provider not found: ${providerId}` };
  if (!providerModelsById(provider).has(modelId)) return { ok: false, error: `Model not found: ${modelId}` };
  if (kind !== null && !MODEL_KINDS.includes(kind)) return { ok: false, error: `Unknown model type: ${kind}` };
  const kinds = { ...provider.modelKindOverrides ?? {} };
  if (kind === null) delete kinds[modelId];
  else kinds[modelId] = kind;
  if (Object.keys(kinds).length > 0) provider.modelKindOverrides = kinds;
  else delete provider.modelKindOverrides;
  saveRegistry(registry);
  return { ok: true };
}
function setContextWindowOverride(providerId, modelId, contextWindow2, source = "user") {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return { ok: false, error: `Provider not found: ${providerId}` };
  const model = providerModelsById(provider).get(modelId);
  if (!model) return { ok: false, error: `Model not found: ${modelId}` };
  modelId = model.id;
  const overrides = { ...provider.contextWindowOverrides ?? {} };
  if (contextWindow2 === null) {
    delete overrides[modelId];
  } else {
    if (!isValidContextWindow(contextWindow2)) {
      return { ok: false, error: `Context size must be a whole number between ${MIN_CONTEXT_WINDOW_OVERRIDE.toLocaleString("en-US")} and ${MAX_CONTEXT_WINDOW_OVERRIDE.toLocaleString("en-US")} tokens.` };
    }
    if (source === "measured" && overrides[modelId]?.source === "user") {
      return { ok: true, contextWindow: overrides[modelId].contextWindow, source: "user" };
    }
    overrides[modelId] = { contextWindow: contextWindow2, source };
  }
  if (Object.keys(overrides).length > 0) provider.contextWindowOverrides = overrides;
  else delete provider.contextWindowOverrides;
  saveRegistry(registry);
  return contextWindow2 === null ? { ok: true, contextWindow: null } : { ok: true, contextWindow: contextWindow2, source };
}
function setModelDisplayNameOverride(providerId, modelId, value) {
  const idError = modelIdError(modelId);
  if (idError || modelId !== modelId.trim()) return { ok: false, error: idError ?? "Use the exact model ID." };
  const name = value === null ? null : normalizeModelDisplayName(value);
  if (name === void 0) {
    return { ok: false, error: `Enter a display name of 1\u2013${MODEL_DISPLAY_NAME_MAX_LENGTH} characters without line breaks or control characters.` };
  }
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === providerId);
  if (!provider) return { ok: false, error: `Provider not found: ${providerId}` };
  const previous = getModelDisplayNameOverride(provider, modelId);
  if (!(name === null && previous !== void 0) && !getProviderModels(provider).some((m) => m.id === modelId)) {
    return { ok: false, error: `Model not found: ${modelId}` };
  }
  if ((previous ?? null) !== name) {
    const names = Object.assign(/* @__PURE__ */ Object.create(null), provider.modelDisplayNameOverrides);
    if (name === null) delete names[modelId];
    else names[modelId] = name;
    if (Object.keys(names).length) provider.modelDisplayNameOverrides = names;
    else delete provider.modelDisplayNameOverrides;
    saveRegistry(registry);
  }
  return { ok: true, customDisplayName: name };
}
function addZenRegistryStub(opts) {
  const registry = loadRegistry();
  if (registry.providers.some((p) => p.id === "zen")) {
    return { added: false, reason: "OpenCode Zen is already configured." };
  }
  registry.providers.push(zenRegistryStub(opts?.subscriptionFilter));
  saveRegistry(registry);
  return { added: true };
}
function addGoRegistryStub() {
  const registry = loadRegistry();
  if (registry.providers.some((p) => p.id === "go")) {
    return { added: false, reason: "OpenCode Go is already configured." };
  }
  registry.providers.push(goRegistryStub());
  saveRegistry(registry);
  return { added: true };
}
async function ensureOpencodeCloudProviders(hasOpencodeKey) {
  const hasKey = hasOpencodeKey ? await hasOpencodeKey() : Boolean(await readGlobalOpencodeCredential());
  if (!hasKey) return { seeded: false, refreshed: [] };
  const zenAdded = addZenRegistryStub({ subscriptionFilter: "free" }).added;
  const goAdded = addGoRegistryStub().added;
  const seeded = zenAdded || goAdded;
  const refreshed = [];
  for (const id of ["zen", "go"]) {
    const registry = loadRegistry();
    const provider = registry.providers.find((p) => p.id === id);
    if (!provider || (provider.modelsCache?.models.length ?? 0) > 0) continue;
    const key = await resolveProviderCredential(provider.id, provider.authRef);
    const result = await refreshProviderModels(provider.id, key, registry);
    if (result.ok && !result.skipped) refreshed.push(id);
  }
  return { seeded, refreshed };
}
async function addOpencodeCloudFromApiKey(apiKey, opts) {
  const trimmed = apiKey.trim();
  if (!trimmed) {
    return { added: false, error: "API key cannot be empty." };
  }
  if (opts?.addAccount) return addOpencodeCloudAccount(trimmed);
  const saved = await saveToCredentialStore(trimmed);
  if (!saved) {
    return {
      added: false,
      error: "Could not save API key.",
      hint: "Ensure RELAY_AI_HOME is writable (Docker uses secrets.json when no OS keyring)."
    };
  }
  process.env["OPENCODE_API_KEY"] = trimmed;
  const zenStub = addZenRegistryStub();
  const goStub = addGoRegistryStub();
  if (!zenStub.added && !goStub.added) {
    return {
      added: false,
      error: "OpenCode Zen / Go is already configured.",
      hint: "Remove zen or go first, or use Refresh on the provider cards."
    };
  }
  const registry = loadRegistry();
  const refreshResults = [
    await refreshProviderModels("zen", trimmed, registry),
    await refreshProviderModels("go", trimmed, registry)
  ];
  const modelCount = refreshResults.reduce((total, result) => total + (result.modelCount ?? 0), 0);
  const failed = refreshResults.filter((result) => !result.ok);
  return {
    added: true,
    modelCount,
    ...failed.length > 0 ? {
      hint: `Providers added, but ${failed.length} catalog refresh${failed.length === 1 ? "" : "es"} failed \u2014 try Refresh on the provider card.`
    } : {}
  };
}
async function addOpencodeCloudAccount(key) {
  const registry = loadRegistry();
  for (const other of registry.providers) {
    const kind = providerKind(other.id);
    if (kind !== "zen" && kind !== "go") continue;
    if (await resolveProviderCredential(other.id, other.authRef) === key) {
      return {
        added: false,
        error: `This key is already saved as "${other.name}".`,
        hint: 'Use "Change API key" on that provider, or add a different key.'
      };
    }
  }
  const taken = new Set(registry.providers.map((p) => p.id));
  let n = 2;
  while (taken.has(`zen-${n}`) || taken.has(`go-${n}`)) n++;
  const authRef = `keyring:provider:opencode-${n}`;
  const zenName = uniqueProviderName(registry.providers, "OpenCode Zen");
  const goName = uniqueProviderName(registry.providers, "OpenCode Go");
  if (!await saveProviderCredential(authRef, key)) {
    return {
      added: false,
      error: "Could not save API key.",
      hint: "Ensure RELAY_AI_HOME is writable (Docker uses secrets.json when no OS keyring)."
    };
  }
  registry.providers.push(
    zenRegistryStub(void 0, { id: `zen-${n}`, name: zenName, authRef, nameCustomized: true }),
    goRegistryStub({ id: `go-${n}`, name: goName, authRef, nameCustomized: true })
  );
  saveRegistry(registry);
  const fresh = loadRegistry();
  const refreshResults = [
    await refreshProviderModels(`zen-${n}`, key, fresh),
    await refreshProviderModels(`go-${n}`, key, fresh)
  ];
  const failed = refreshResults.filter((result) => !result.ok);
  return {
    added: true,
    modelCount: refreshResults.reduce((total, result) => total + (result.modelCount ?? 0), 0),
    addedNames: [zenName, goName],
    ...failed.length > 0 ? {
      hint: `Accounts added, but ${failed.length} catalog refresh${failed.length === 1 ? "" : "es"} failed \u2014 try Refresh on the provider card.`
    } : {}
  };
}
function toggleProviderEnabled(id) {
  const registry = loadRegistry();
  const provider = registry.providers.find((p) => p.id === id);
  if (!provider) return { toggled: false, error: `Provider not found: ${id}` };
  provider.enabled = !provider.enabled;
  saveRegistry(registry);
  return { toggled: true, enabled: provider.enabled };
}

// src/registry/test-state.ts
import { isDeepStrictEqual } from "util";
function currentFreeStatus(provider, cached) {
  if (cached.userMarkedFree || cached.localEndpoint) return "verified_free";
  const [model] = enrichModelsForProviderPricing([cached], buildPricingIndex(loadPricingCache()), provider.templateId, provider.id);
  return poolFreeStatus({ model, providerId: provider.id, templateId: provider.templateId });
}
function recordCompletedTest(member, result, context) {
  const measured = context?.measured && context.measured > 0 ? context.measured : void 0;
  try {
    recordModelTestResult(member.providerId, member.modelId, result.ok ? {
      ok: true,
      latencyMs: result.latencyMs,
      toolsPassed: result.toolsPassed,
      ...context ? { contextConfirmed: measured !== void 0 } : {},
      ...measured ? { contextWindow: measured } : {}
    } : {
      ok: false,
      ...result.error ? { error: result.error } : {},
      ...result.transient ? { transient: true } : {}
    });
  } catch {
  }
}
function readModelState({ providerId, modelId }, providers = loadRegistry(void 0, { persist: false }).providers) {
  const provider = providers.find((p) => p.id === providerId);
  if (!provider) return;
  const cached = providerModelsById(provider).get(modelId);
  const model = cached && cachedModelToLocal(cached, provider, void 0, "codex");
  const revision = model?.npm ? poolModelRevision({
    id: providerId,
    authRef: provider.authRef,
    authType: provider.authType,
    headers: provider.api.headers
  }, model) : void 0;
  return {
    provider,
    row: cached?.id,
    revision,
    result: provider.modelTestResults?.[modelId],
    eligibility: {
      enabled: provider.enabled,
      free: cached && currentFreeStatus(provider, cached),
      legacyCopilot: cached?.freeStatus === void 0 && cached?.isFree === void 0 && isFreeCopilotModel(providerId, modelId),
      marked: model?.userMarkedFree === true,
      hidden: cached && provider.hiddenModelIds?.includes(cached.id) === true
    },
    window: model?.contextWindow,
    estimated: model?.contextWindowEstimated === true
  };
}
function verifiedForPool(state) {
  return state.eligibility.free === "verified_free" || state.eligibility.free === "unknown" && state.eligibility.legacyCopilot;
}
function stillFreeForPool(member, revision) {
  const state = readModelState(member);
  return !!state && state.revision === revision && state.eligibility.enabled && !state.eligibility.hidden && verifiedForPool(state);
}
function modelTestGuard(member, initial) {
  const before = readModelState(member, initial);
  const matches = (scope) => (revision, latest) => {
    if (scope !== "retire" && before?.provider.enabled === false) return false;
    if (revision && before?.revision && revision !== before.revision) return false;
    const after = readModelState(member, latest);
    if (!before || !after) return before === after;
    if (!sameProviderTarget(before.provider, after.provider) || before.row !== after.row) return false;
    if (before.revision !== after.revision || !isDeepStrictEqual(before.result, after.result)) return false;
    if (scope === "result" || scope === "retire") return true;
    if (!isDeepStrictEqual(before.eligibility, after.eligibility)) return false;
    if (scope === "pool" && revision && after.revision && !verifiedForPool(after)) return false;
    return scope === "probe" || before.window === after.window && before.estimated === after.estimated;
  };
  const canVerify = matches("pool");
  const measureAllowed = !!before?.row && (!!customEndpointKind(before.provider) || isFreeStatus(before.eligibility.free));
  return {
    canRecord: matches("result"),
    canRetire: matches("retire"),
    canProbe: matches("probe"),
    canVerify,
    measureAllowed,
    canMeasure: () => measureAllowed && canVerify()
  };
}

// src/pool/errors.ts
var GONE_PATTERN = new RegExp([
  String.raw`model[_ -]?not[_ -]?found`,
  String.raw`model\b[^.\n]{0,60}\b(?:does not exist|doesn't exist|no longer (?:available|supported|exists?)|has been (?:deprecated|retired|removed|discontinued|decommissioned|shut down)|is (?:deprecated|decommissioned|discontinued|retired))`,
  String.raw`\b(?:deprecated|decommissioned|discontinued|retired|sunset)\b[^.\n]{0,20}\bmodel\b`,
  String.raw`\bthis model (?:was|has been|is) (?:deprecated|decommissioned|discontinued|retired|removed|shut down)`,
  String.raw`\bunknown model\b`,
  String.raw`\bnot a valid model id\b`,
  String.raw`\bmodel id is not valid\b`
].join("|"), "i");
var PROMO_PATTERN = new RegExp([
  // The model's own free access ended. "free trial expired" is account-wide and is a quota matter, not a verdict on one model.
  String.raw`\bmodel\b[^.\n]{0,60}\b(?:free|promo(?:tion(?:al)?)?)\b[^.\n]{0,40}\b(?:ended|expired|is over|no longer)`,
  String.raw`\b(?:free|promo(?:tion(?:al)?)?)\b[^.\n]{0,40}\b(?:access|period|offer|pricing)\b[^.\n]{0,40}\b(?:ended|expired|is over)`,
  String.raw`\bpromo(?:tion(?:al)?)?\b[^.\n]{0,50}\b(?:ended|expired|is over|no longer)`,
  String.raw`\bno longer (?:free|available for free)`,
  String.raw`\bnot (?:included )?in (?:your|the) (?:current )?(?:plan|tier|subscription)`,
  String.raw`MODEL_NOT_IN_PLAN`
].join("|"), "i");
var VERDICT_STATUSES = /* @__PURE__ */ new Set([400, 402, 403, 404, 410]);
var DISABLED_GONE_NOTE = "model no longer available";
var DISABLED_PROMO_NOTE = "free access ended or not included in the plan";
function disablingNote(status, text) {
  if (status === void 0 || !VERDICT_STATUSES.has(status) || !text) return void 0;
  if (PROMO_PATTERN.test(text)) return DISABLED_PROMO_NOTE;
  if (GONE_PATTERN.test(text)) return DISABLED_GONE_NOTE;
  return void 0;
}
function poolFailure(error, now = Date.now()) {
  const value = error;
  if (value?.name === "AbortError" || value?.code === "ABORT_ERR") return { kind: "canceled" };
  const status = value?.statusCode;
  const text = ((value?.message ?? "") + " " + (typeof value?.responseBody === "string" ? value.responseBody.slice(0, 2e3) : "")).trim();
  if (status !== 429) {
    const note = disablingNote(status, text);
    if (note) return { kind: "disabled", status, note };
  }
  if (status === 429) {
    const raw = Object.entries(value?.responseHeaders ?? {}).find(([key]) => key.toLowerCase() === "retry-after")?.[1];
    let retryAt;
    if (raw?.trim()) {
      const seconds = Number(raw);
      if (Number.isFinite(seconds) && seconds >= 0) retryAt = now + Math.ceil(seconds * 1e3);
      else {
        const parsed = Date.parse(raw);
        if (Number.isFinite(parsed)) retryAt = Math.max(now, parsed);
      }
    }
    return { kind: "rate-limit", status, retryAt };
  }
  if (status === 402) return { kind: "quota", status };
  if (status === 404 || status === 410) return { kind: "missing", status };
  if ([401, 403, 404].includes(status ?? 0)) return { kind: "access", status };
  if (status === 400 && /context.{0,20}(?:length|window|exceed)|maximum context|prompt.{0,20}too long|too many tokens|token limit|request too large/i.test(text)) return { kind: "context", status };
  if (status === 400 || status === 422) return { kind: "invalid", status };
  if (status !== void 0 && status >= 500 || /ECONNRESET|ETIMEDOUT|ENOTFOUND|first-content-timeout|idle-or-total-timeout|provisional-buffer-limit|missing-valid-finish|invalid-finish|stream-error|Pool route entered cooldown/.test(value?.message ?? "")) return { kind: "transient", status };
  return { kind: "unknown", status };
}
function retryPoolFailure(error) {
  return poolFailure(error).kind !== "canceled";
}

// src/provider-runtime.ts
function providerRefreshToken(providerId, authType, authRef) {
  if (authType !== "oauth" || !providerId) return void 0;
  return (rejectedToken) => forceRefreshProviderCredential(providerId, authRef ?? oauthAuthRef(providerId), void 0, rejectedToken);
}

// src/pool/provider-model.ts
import { randomUUID } from "crypto";

// src/pool/session-id.ts
function poolProviderHeaders(provider, model, sessionId) {
  return openCodeGoHeaders(provider.id, model.apiBaseUrl, sessionId, provider.headers) ?? provider.headers;
}

// src/pool/provider-model.ts
function createPoolLanguageModel(provider, model, apiKey, sessionId) {
  return createLanguageModel({
    npm: model.npm,
    modelId: model.upstreamModelId,
    apiKey,
    baseURL: model.apiBaseUrl,
    providerId: provider.id,
    authType: provider.authType,
    oauthAccountId: provider.oauthAccountId,
    providerData: provider.providerData,
    useResponsesLite: model.useResponsesLite,
    preferWebSockets: model.preferWebSockets,
    sessionId,
    headers: poolProviderHeaders(provider, model, sessionId),
    refreshToken: providerRefreshToken(provider.id, provider.authType, provider.authRef)
  });
}
function createPoolProbeModel(provider, model, apiKey) {
  return createPoolLanguageModel(provider, model, apiKey, `relay-pool-verify-${randomUUID()}`);
}

// src/pool/health.ts
import { createHash, randomUUID as randomUUID2 } from "crypto";
import { mkdir, open, readFile, rename, unlink, writeFile } from "fs/promises";
import { join } from "path";

// src/pool/process-alive.ts
function processAlive(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return error.code === "EPERM";
  }
}

// src/pool/health.ts
var PoolHealthLockTimeoutError = class extends Error {
  ownerPid;
  ownerSince;
  constructor(lockPath, owner) {
    const holder = owner?.pid ? "pid " + owner.pid + (owner.createdAt ? " since " + new Date(owner.createdAt).toISOString() : "") : "an unreadable owner file";
    super("Pool health lock is held by " + holder + " (" + lockPath + "); it is not taken over automatically. If that process is gone, a human can clear it with PoolHealthStore.clear(scopes, { forceUnlock: true }).");
    this.name = "PoolHealthLockTimeoutError";
    this.ownerPid = owner?.pid;
    this.ownerSince = owner?.createdAt;
  }
};
var PoolHealthStateCorruptError = class extends Error {
  constructor(path) {
    super("Pool health state is unreadable (" + path + "); refusing to route without cooldown knowledge");
    this.name = "PoolHealthStateCorruptError";
  }
};
var PoolHealthForceUnlockRefusedError = class extends Error {
  ownerPid;
  constructor(lockPath, reason, ownerPid) {
    super("Refusing to force-unlock the pool health lock (" + lockPath + "): " + reason);
    this.name = "PoolHealthForceUnlockRefusedError";
    this.ownerPid = ownerPid;
  }
};
var FAILURE_COOLDOWN_BASE_MS = { transient: 6e4, access: 3e5, unknown: 3e4 };
var FAILURE_COOLDOWN_MAX_MS = 6e5;
var UNKNOWN_RATE_LIMIT_LADDER_MS = [12e4, 6e5, 36e5, 216e5, 864e5];
var MAX_ENTRIES = 512;
var MAX_LABEL_CHARS = 200;
var RETENTION_MS = 864e5;
var LOCK_POLL_MS = 10;
var DEFAULT_LOCK_TIMEOUT_MS = 5e3;
function poolAccountScope(providerId) {
  return "account:" + providerId;
}
function poolEndpointScope(providerId, endpointRevision, modelId) {
  return "endpoint:" + providerId + "/" + endpointRevision + "/" + modelId;
}
function hashScope(scope) {
  return createHash("sha256").update(scope).digest("hex");
}
var SECRET_PART = /^(?:sk|gsk|xai|nvapi|AIza|hf|ghp)[-_A-Za-z0-9]*$/;
function sanitizePoolScopeLabel(scope) {
  const label = scope.split(/([:/])/).map((part) => {
    if (part === ":" || part === "/") return part;
    if (SECRET_PART.test(part) || part.length >= 32) return "<redacted:" + hashScope(part).slice(0, 10) + ">";
    return part.replace(/[^A-Za-z0-9._-]/g, "_");
  }).join("");
  return label.length > MAX_LABEL_CHARS ? label.slice(0, MAX_LABEL_CHARS) + "~" : label;
}
function disabledVerdict(entry) {
  return entry?.reason === "disabled" ? { note: entry.note ?? "disabled after an error", since: entry.updatedAt } : void 0;
}
var DISABLED_FOR_MS = 100 * 365 * 864e5;
var MISSING_NOTE = "missing";
var MAX_NOTE_CHARS = 120;
function emptyStore() {
  return { version: 1, entries: {} };
}
function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
function normalizeEntry(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid entry");
  const value = raw;
  const label = value["label"];
  const failures = value["failures"];
  const until = value["until"];
  const reason = value["reason"];
  const updatedAt = value["updatedAt"];
  if (typeof label !== "string" || !label || label.length > MAX_LABEL_CHARS + 1) throw new Error("invalid label");
  if (typeof failures !== "number" || !Number.isSafeInteger(failures) || failures < 1 || failures > 100) throw new Error("invalid failures");
  if (typeof until !== "number" || !Number.isFinite(until)) throw new Error("invalid until");
  if (reason !== "rate-limit" && reason !== "quota" && reason !== "disabled" && !(typeof reason === "string" && reason in FAILURE_COOLDOWN_BASE_MS)) throw new Error("unsupported reason");
  const note = value["note"];
  if (note !== void 0 && (typeof note !== "string" || note.length > MAX_NOTE_CHARS)) throw new Error("invalid note");
  if (typeof updatedAt !== "number" || !Number.isFinite(updatedAt)) throw new Error("invalid updatedAt");
  let recovery;
  const rawClaim = value["recovery"];
  if (rawClaim !== void 0) {
    if (!rawClaim || typeof rawClaim !== "object" || Array.isArray(rawClaim)) throw new Error("invalid claim");
    const claim = rawClaim;
    if (typeof claim["token"] !== "string" || claim["token"].length < 16) throw new Error("invalid claim token");
    if (typeof claim["pid"] !== "number" || !Number.isSafeInteger(claim["pid"])) throw new Error("invalid claim pid");
    if (typeof claim["startedAt"] !== "number" || !Number.isFinite(claim["startedAt"])) throw new Error("invalid claim start");
    if (claim["superseded"] !== void 0 && typeof claim["superseded"] !== "boolean") throw new Error("invalid claim superseded");
    recovery = { token: claim["token"], pid: claim["pid"], startedAt: claim["startedAt"], ...claim["superseded"] === true ? { superseded: true } : {} };
  }
  return {
    label,
    failures,
    until,
    reason,
    updatedAt,
    ...typeof note === "string" ? { note } : {},
    ...recovery ? { recovery } : {}
  };
}
function normalizeStore(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("invalid root");
  const value = raw;
  if (value["version"] !== 1) throw new Error("unsupported version");
  const entries2 = value["entries"];
  if (!entries2 || typeof entries2 !== "object" || Array.isArray(entries2)) throw new Error("invalid entries");
  const state = emptyStore();
  for (const [key, entry] of Object.entries(entries2)) {
    if (!/^[0-9a-f]{64}$/.test(key)) throw new Error("invalid scope key");
    state.entries[key] = normalizeEntry(entry);
  }
  return state;
}
function parseOwner(raw) {
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return void 0;
    const value = parsed;
    const token = value["token"];
    const pid = value["pid"];
    const createdAt = value["createdAt"];
    if (typeof token !== "string" || !token) return void 0;
    if (typeof pid !== "number" || !Number.isSafeInteger(pid)) return void 0;
    return { token, pid, createdAt: typeof createdAt === "number" ? createdAt : 0 };
  } catch {
    return void 0;
  }
}
async function readOwner(lockPath) {
  try {
    return parseOwner(await readFile(lockPath, "utf8"));
  } catch {
    return void 0;
  }
}
async function removeOwnerIfContentMatches(lockPath, expected) {
  let handle;
  try {
    handle = await open(lockPath, "r");
    const content = await handle.readFile("utf8");
    if (content !== expected) return false;
    await unlink(lockPath);
    return true;
  } catch {
    return true;
  } finally {
    await handle?.close().catch(() => {
    });
  }
}
async function acquireLock(lockPath, timeoutMs) {
  const token = randomUUID2();
  const payload = JSON.stringify({ token, pid: process.pid, createdAt: Date.now() });
  await mkdir(join(lockPath, ".."), { recursive: true, mode: 448 });
  const deadline = Date.now() + Math.max(1, timeoutMs);
  for (; ; ) {
    try {
      await writeFile(lockPath, payload, { flag: "wx", mode: 384 });
      return { token, payload };
    } catch (error) {
      const code = error.code;
      if (code !== "EEXIST") throw error;
    }
    if (Date.now() >= deadline) throw await lockTimeout(lockPath);
    await delay(LOCK_POLL_MS + Math.floor(Math.random() * LOCK_POLL_MS));
  }
}
async function releaseLock(lockPath, payload) {
  await removeOwnerIfContentMatches(lockPath, payload);
}
async function lockTimeout(lockPath) {
  const owner = await readOwner(lockPath).catch(() => void 0);
  return new PoolHealthLockTimeoutError(lockPath, owner);
}
function prune(state, now) {
  for (const [key, entry] of Object.entries(state.entries)) {
    if (!entry.recovery && entry.until <= now - RETENTION_MS) delete state.entries[key];
  }
  const keys = Object.keys(state.entries);
  if (keys.length <= MAX_ENTRIES) return;
  keys.sort((a, b) => (state.entries[a]?.until ?? 0) - (state.entries[b]?.until ?? 0));
  for (const key of keys) {
    if (Object.keys(state.entries).length <= MAX_ENTRIES) break;
    if (!state.entries[key]?.recovery) delete state.entries[key];
  }
}
var PoolHealthStore = class {
  root;
  now;
  ladder;
  lockTimeoutMs;
  constructor(options = {}) {
    this.root = options.root ?? join(getAppHome(), "pool");
    this.now = options.now ?? Date.now;
    this.ladder = options.ladderMs ?? UNKNOWN_RATE_LIMIT_LADDER_MS;
    this.lockTimeoutMs = options.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
    if (!this.ladder.length || this.ladder.some((step) => !Number.isSafeInteger(step) || step <= 0)) {
      throw new Error("Invalid rate-limit ladder");
    }
  }
  get statePath() {
    return join(this.root, "health.json");
  }
  get lockPath() {
    return join(this.root, "health.lock");
  }
  /** Throws PoolHealthStateCorruptError; the file is left exactly as found. */
  async readState() {
    let raw;
    try {
      raw = await readFile(this.statePath, "utf8");
    } catch (error) {
      if (error.code === "ENOENT") return emptyStore();
      throw new PoolHealthStateCorruptError(this.statePath);
    }
    try {
      return normalizeStore(JSON.parse(raw));
    } catch {
      throw new PoolHealthStateCorruptError(this.statePath);
    }
  }
  async writeState(state) {
    await mkdir(this.root, { recursive: true, mode: 448 });
    const temp = this.statePath + ".tmp-" + randomUUID2();
    await writeFile(temp, JSON.stringify(state), { mode: 384 });
    await rename(temp, this.statePath);
  }
  async mutate(work) {
    await mkdir(this.root, { recursive: true, mode: 448 });
    const { payload } = await acquireLock(this.lockPath, this.lockTimeoutMs);
    try {
      const state = await this.readState();
      let dirty = false;
      const result = await work(state, () => {
        dirty = true;
      });
      if (dirty) await this.writeState(state);
      return result;
    } finally {
      await releaseLock(this.lockPath, payload);
    }
  }
  /** A claim is live while its owner pid exists. Age alone never releases it. */
  claimLive(claim) {
    if (!claim) return false;
    return claim.pid === process.pid || processAlive(claim.pid);
  }
  /**
   * Persist a provider failure. Rate limits use the long ladder; transient, access and unknown failures get a
   * short escalating cooldown (FAILURE_COOLDOWN_BASE_MS); cancellation, context and invalid failures are never written.
   * Throws PoolHealthLockTimeoutError when a live process holds the lock.
   */
  async record(scopes, failure, ifCurrent) {
    const cooled = failure.kind === "missing" ? "access" : failure.kind;
    const shortBase = cooled in FAILURE_COOLDOWN_BASE_MS ? FAILURE_COOLDOWN_BASE_MS[cooled] : void 0;
    if (failure.kind !== "rate-limit" && failure.kind !== "quota" && failure.kind !== "disabled" && shortBase === void 0) return { recorded: false, reason: failure.kind };
    const unique = [...new Set(scopes.filter((scope) => typeof scope === "string" && scope.trim().length > 0))];
    if (!unique.length) return { recorded: false, reason: "no-scopes" };
    const now = this.now();
    return this.mutate((state, touch) => {
      if (ifCurrent && !ifCurrent()) return { recorded: false, reason: "superseded" };
      let until = 0;
      let disabledNote;
      for (const scope of unique) {
        const key = hashScope(scope);
        const previous = state.entries[key];
        if (previous?.reason === "disabled") {
          if (failure.kind === "disabled") previous.updatedAt = Math.max(previous.updatedAt + 1, now);
          until = Math.max(until, previous.until);
          disabledNote = previous.note;
          continue;
        }
        const confirmedMissing = failure.kind === "missing" && previous?.note === MISSING_NOTE && previous.until <= now;
        if (failure.kind === "disabled" || confirmedMissing) {
          const note = failure.kind === "disabled" ? failure.note ?? "disabled after an error" : "model not found (404)";
          state.entries[key] = {
            label: sanitizePoolScopeLabel(scope),
            failures: Math.min((previous?.failures ?? 0) + 1, 100),
            until: now + DISABLED_FOR_MS,
            reason: "disabled",
            updatedAt: now,
            note: note.slice(0, MAX_NOTE_CHARS)
          };
          until = Math.max(until, now + DISABLED_FOR_MS);
          disabledNote = state.entries[key].note;
          continue;
        }
        const failures = Math.min((previous?.failures ?? 0) + 1, 100);
        const step = shortBase !== void 0 ? Math.min(shortBase * 2 ** Math.min(failures - 1, 10), FAILURE_COOLDOWN_MAX_MS) : this.ladder[Math.min(failures - 1, this.ladder.length - 1)];
        const proposedUntil = failure.retryAt !== void 0 ? Math.max(failure.retryAt, now) : now + step;
        const entryUntil = previous && previous.until > now ? Math.max(previous.until, proposedUntil) : proposedUntil;
        state.entries[key] = {
          // A rate-limit can arrive while this process's recovery is in flight.
          // Keep the claim so another process cannot start a second provider call.
          ...previous?.recovery ? { recovery: { ...previous.recovery, superseded: true } } : {},
          label: sanitizePoolScopeLabel(scope),
          failures,
          until: entryUntil,
          reason: cooled,
          updatedAt: now,
          ...failure.kind === "missing" ? { note: MISSING_NOTE } : {}
        };
        until = Math.max(until, entryUntil);
      }
      prune(state, now);
      touch();
      return { recorded: true, until, ...disabledNote ? { disabled: true, note: disabledNote } : {} };
    });
  }
  /** Forget a route's failure history after a genuine success (resets the ladder). */
  async markHealthy(scopes) {
    const unique = [...new Set(scopes.filter((scope) => typeof scope === "string" && scope.trim().length > 0))];
    if (!unique.length) return;
    await this.mutate((state, touch) => {
      for (const scope of unique) {
        const key = hashScope(scope);
        if (state.entries[key] && state.entries[key].reason !== "disabled") {
          delete state.entries[key];
          touch();
        }
      }
    });
  }
  /**
   * Explicit human escape hatch. forceUnlock removes the lock only when its owner pid
   * is provably dead. A live or unreadable owner is refused so a live process's lock
   * is never taken over. Nothing in this module reaps locks on its own.
   */
  async clear(scopes, options = {}) {
    const unique = [...new Set(scopes.filter((scope) => typeof scope === "string" && scope.trim().length > 0))];
    if (options.forceUnlock) {
      let raw;
      try {
        raw = await readFile(this.lockPath, "utf8");
      } catch (error) {
        if (error.code !== "ENOENT") {
          throw new PoolHealthForceUnlockRefusedError(this.lockPath, "the owner file is unreadable");
        }
      }
      if (raw !== void 0) {
        const owner = parseOwner(raw);
        if (!owner) throw new PoolHealthForceUnlockRefusedError(this.lockPath, "the owner file is unreadable");
        if (processAlive(owner.pid)) {
          throw new PoolHealthForceUnlockRefusedError(this.lockPath, "owner pid " + owner.pid + " is still alive", owner.pid);
        }
        if (!await removeOwnerIfContentMatches(this.lockPath, raw)) {
          throw new PoolHealthForceUnlockRefusedError(this.lockPath, "the lock changed while it was being cleared", owner.pid);
        }
      }
    }
    if (!unique.length) return 0;
    return this.mutate((state, touch) => {
      if (options.ifCurrent && !options.ifCurrent()) return 0;
      let removed = 0;
      for (const scope of unique) {
        const key = hashScope(scope);
        if (options.verification) {
          const { signal, disabled } = options.verification;
          signal.throwIfAborted();
          const current = disabledVerdict(state.entries[key]);
          if (current?.since !== disabled?.since || current?.note !== disabled?.note) {
            throw new Error("Pool member status changed during verification");
          }
          options.verification.beforeClear();
          const entry = state.entries[key];
          if (entry?.recovery || entry && !current && entry.updatedAt >= options.verification.startedAt) continue;
        }
        if (state.entries[key]) {
          delete state.entries[key];
          removed += 1;
          touch();
        }
      }
      return removed;
    });
  }
  /** Why a member is disabled, if it is. Cleared only by a passing Test. */
  async disabledFor(scopes) {
    const state = await this.readState();
    for (const scope of scopes) {
      const verdict = disabledVerdict(state.entries[hashScope(scope)]);
      if (verdict) return verdict;
    }
    return void 0;
  }
  /** Highest active cooldown for a route, if any (does not claim recovery). */
  async cooldownFor(route) {
    const now = this.now();
    const state = await this.readState();
    const active = route.scopes.map((scope) => state.entries[hashScope(scope)]).filter((entry) => Boolean(entry) && entry.until > now);
    return active.length ? Math.max(...active.map((entry) => entry.until)) : void 0;
  }
  /**
   * Decide whether this route may be attempted. A cooled-down or already-recovering
   * route is blocked; an expired cooldown grants exactly one cross-process recovery.
   */
  async acquire(route) {
    const now = this.now();
    const scopes = [...new Set(route.scopes.filter((scope) => typeof scope === "string" && scope.trim().length > 0))];
    const outcome = await this.mutate((state, touch) => {
      const relevant = scopes.map((scope) => [scope, state.entries[hashScope(scope)]]).filter((entry) => Boolean(entry[1]));
      const active = relevant.filter(([, entry]) => entry.until > now);
      if (active.length) {
        return {
          blocked: {
            ok: false,
            reason: "cooldown",
            retryAt: Math.max(...active.map(([, entry]) => entry.until)),
            details: active.map(([, entry]) => entry.label + ": " + entry.reason)
          }
        };
      }
      const inFlight = relevant.filter(([, entry]) => this.claimLive(entry.recovery));
      if (inFlight.length) {
        return {
          blocked: {
            ok: false,
            reason: "recovery-in-flight",
            details: inFlight.map(([, entry]) => entry.label + ": recovery-in-flight (pid " + entry.recovery.pid + ")")
          }
        };
      }
      const stale = relevant.filter(([, entry]) => entry.recovery);
      const expiredCooldown = relevant.filter(([, entry]) => entry.until <= now);
      if (!stale.length && !expiredCooldown.length) return {};
      const token2 = randomUUID2();
      for (const [scope] of relevant) {
        const entry = state.entries[hashScope(scope)];
        if (!entry) continue;
        entry.recovery = { token: token2, pid: process.pid, startedAt: now };
        touch();
      }
      return { token: token2 };
    });
    if (outcome.blocked) return outcome.blocked;
    if (!outcome.token) {
      return { ok: true, mode: "normal", settle: async () => {
      }, release: async () => {
      } };
    }
    const token = outcome.token;
    let settled = false;
    const settleClaim = async (success) => {
      const at = this.now();
      await this.mutate((state, touch) => {
        for (const scope of scopes) {
          const key = hashScope(scope);
          const entry = state.entries[key];
          if (!entry?.recovery || entry.recovery.token !== token) continue;
          if (success && entry.recovery.superseded) {
            delete entry.recovery;
          } else if (success) {
            delete state.entries[key];
          } else {
            const failures = Math.min(entry.failures + 1, 100);
            const step = this.ladder[Math.min(failures - 1, this.ladder.length - 1)];
            const { recovery: _consumed, ...rest } = entry;
            state.entries[key] = { ...rest, failures, until: Math.max(entry.until, at + step), updatedAt: at };
          }
          touch();
        }
      });
    };
    return {
      ok: true,
      mode: "recovery",
      settle: async (success) => {
        if (settled) return;
        settled = true;
        await settleClaim(success);
      },
      release: async () => {
        if (settled) return;
        settled = true;
        await this.mutate((state, touch) => {
          for (const scope of scopes) {
            const key = hashScope(scope);
            const entry = state.entries[key];
            if (!entry?.recovery || entry.recovery.token !== token) continue;
            delete entry.recovery;
            touch();
          }
        });
      }
    };
  }
  /** Sanitized view for diagnostics and the UI; contains no prompts or credentials. */
  async inspect(route) {
    const state = await this.readState();
    return route.scopes.flatMap((scope) => {
      const entry = state.entries[hashScope(scope)];
      if (!entry) return [];
      return [{
        scope: entry.label,
        reason: entry.reason,
        until: entry.until,
        failures: entry.failures,
        recovering: this.claimLive(entry.recovery),
        ...entry.recovery ? { claimPid: entry.recovery.pid } : {}
      }];
    });
  }
  /** Retained entry count; bounded by MAX_ENTRIES. */
  async size() {
    return Object.keys((await this.readState()).entries).length;
  }
};

// src/pool/force-fail.ts
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { dirname, join as join2 } from "path";
var FORCE_FAIL_ENV = "RELAY_POOL_FORCE_FAIL";
var DEFAULT_FORCE_FAIL_MINUTES = 10;
var MAX_FORCE_FAIL_MINUTES = 60;
function forceFailPath() {
  return join2(getAppHome(), "pool-force-fail.json");
}
function readForceFailState(now = Date.now()) {
  try {
    const path = forceFailPath();
    if (!existsSync(path)) return void 0;
    const raw = JSON.parse(readFileSync(path, "utf8"));
    if (!Array.isArray(raw.members) || typeof raw.expiresAt !== "number" || raw.expiresAt <= now) return void 0;
    const members = raw.members.filter((item) => typeof item === "string" && item.length > 0);
    return members.length > 0 ? { members, expiresAt: raw.expiresAt } : void 0;
  } catch {
    return void 0;
  }
}
function setForceFail(members, minutes = DEFAULT_FORCE_FAIL_MINUTES, now = Date.now()) {
  const clamped = Math.min(MAX_FORCE_FAIL_MINUTES, Math.max(1, Math.round(minutes) || DEFAULT_FORCE_FAIL_MINUTES));
  const state = { members: [...new Set(members.map((item) => item.trim()).filter(Boolean))], expiresAt: now + clamped * 6e4 };
  const path = forceFailPath();
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(state) + "\n");
  return state;
}
function clearForceFail() {
  try {
    rmSync(forceFailPath(), { force: true });
  } catch {
  }
}
function forcedFailures(env = process.env, now = Date.now()) {
  const fromEnv = (env[FORCE_FAIL_ENV] ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  return /* @__PURE__ */ new Set([...fromEnv, ...readForceFailState(now)?.members ?? []]);
}

// src/pool/activity.ts
import { appendFileSync, closeSync, existsSync as existsSync2, mkdirSync as mkdirSync2, openSync, readFileSync as readFileSync2, readSync, statSync, writeFileSync as writeFileSync2 } from "fs";
import { join as join3 } from "path";
import pc from "picocolors";
var MAX_BYTES = 256 * 1024;
var KEEP_LINES = 500;
function poolActivityPath() {
  return join3(getLogsPath(), "pool-activity.jsonl");
}
function poolRouteMember(routeId) {
  try {
    const parsed = JSON.parse(routeId);
    if (Array.isArray(parsed) && typeof parsed[0] === "string" && typeof parsed[2] === "string") {
      return { providerId: parsed[0], modelId: parsed[2] };
    }
  } catch {
  }
  return void 0;
}
function describePoolFailure(error) {
  const raw = error instanceof Error ? error.message : "";
  const verdict = poolFailure(error);
  if (verdict.kind === "disabled") return "DISABLED: " + (verdict.note ?? "disabled after an error") + " (run Test to re-enable)";
  if (raw.includes("Simulated failure (RELAY_POOL_FORCE_FAIL)")) return "simulated failure (test switch)";
  if (raw.includes("Pool route entered cooldown")) return "skipped: recovering from an earlier failure";
  const carried = error;
  const explicit = [carried?.statusCode, carried?.status, carried?.response?.status].find((value) => typeof value === "number");
  const status = explicit ?? (/\b(4\d\d|5\d\d)\b/.test(raw) ? upstreamHttpStatus(error, raw) : void 0);
  if (status === 429) return "rate limit (429)";
  if (status === 401 || status === 403) return `access denied (${status})`;
  if (status === 402) return "quota or credits exhausted (402)";
  if (status === 404) return "model not found (404)";
  if (status === 400) return "request rejected (400)";
  if (typeof status === "number" && status >= 500) return `provider error (${status})`;
  if (/timeout|timed out|ETIMEDOUT|abort/i.test(raw)) return "timeout";
  if (/ECONNRESET|ENOTFOUND|fetch failed/i.test(raw)) return "network error";
  return "failed";
}
function recordPoolActivity(entry) {
  try {
    const path = poolActivityPath();
    mkdirSync2(getLogsPath(), { recursive: true });
    appendFileSync(path, JSON.stringify({ at: (/* @__PURE__ */ new Date()).toISOString(), ...entry }) + "\n");
    if (statSync(path).size > MAX_BYTES) {
      const lines = readFileSync2(path, "utf8").split("\n").filter(Boolean);
      writeFileSync2(path, lines.slice(-KEEP_LINES).join("\n") + "\n");
    }
  } catch {
  }
}
function clearPoolActivity() {
  try {
    const path = poolActivityPath();
    if (existsSync2(path)) writeFileSync2(path, "");
  } catch {
  }
}
function readPoolActivity(limit = 50) {
  try {
    const lines = readFileSync2(poolActivityPath(), "utf8").split("\n").filter(Boolean);
    const entries2 = [];
    for (const line of lines.slice(-Math.max(limit, 1) * 2)) {
      try {
        const e = JSON.parse(line);
        if (e && typeof e.at === "string" && typeof e.providerId === "string" && typeof e.modelId === "string" && (e.event === "served" || e.event === "failed" || e.event === "gave-up")) entries2.push(e);
      } catch {
      }
    }
    return entries2.slice(-limit).reverse();
  } catch {
    return [];
  }
}
function parseActivityLine(line) {
  try {
    const e = JSON.parse(line);
    return e && typeof e.at === "string" && typeof e.providerId === "string" && typeof e.modelId === "string" && (e.event === "served" || e.event === "failed" || e.event === "gave-up") ? e : void 0;
  } catch {
    return void 0;
  }
}
async function followPoolActivity(onEntry, signal, pollMs = 400) {
  const path = poolActivityPath();
  let offset = existsSync2(path) ? statSync(path).size : 0;
  let partial = "";
  while (!signal.aborted) {
    await new Promise((resolve) => {
      const finish = () => {
        clearTimeout(timer);
        signal.removeEventListener("abort", finish);
        resolve();
      };
      const timer = setTimeout(finish, pollMs);
      signal.addEventListener("abort", finish, { once: true });
    });
    if (signal.aborted) return;
    try {
      if (!existsSync2(path)) {
        offset = 0;
        partial = "";
        continue;
      }
      const size = statSync(path).size;
      if (size < offset) {
        offset = 0;
        partial = "";
      }
      if (size === offset) continue;
      const fd = openSync(path, "r");
      try {
        const buffer = Buffer.alloc(size - offset);
        readSync(fd, buffer, 0, buffer.length, offset);
        offset = size;
        const lines = (partial + buffer.toString("utf8")).split("\n");
        partial = lines.pop() ?? "";
        for (const line of lines) {
          const entry = line ? parseActivityLine(line) : void 0;
          if (entry) onEntry(entry);
        }
      } finally {
        closeSync(fd);
      }
    } catch {
    }
  }
}
function attemptOf(e) {
  return { providerId: e.providerId, modelId: e.modelId, ...e.reason ? { reason: e.reason } : {}, ...e.detail ? { detail: e.detail } : {} };
}
var PoolRequestGrouper = class {
  open = /* @__PURE__ */ new Map();
  /** Returns the finished request this entry completes, if any. */
  add(e) {
    if (!e.requestId) {
      if (e.event === "served") return { at: e.at, outcome: "answered", answeredBy: { providerId: e.providerId, modelId: e.modelId }, ms: e.ms, tried: [] };
      return void 0;
    }
    const summary = this.open.get(e.requestId) ?? { at: e.at, outcome: "failed", tried: [] };
    this.open.set(e.requestId, summary);
    if (e.event === "failed") {
      summary.tried.push(attemptOf(e));
      return void 0;
    }
    this.open.delete(e.requestId);
    summary.at = e.at;
    summary.ms = e.ms;
    if (e.event === "served") {
      summary.outcome = "answered";
      summary.answeredBy = { providerId: e.providerId, modelId: e.modelId };
    }
    return summary;
  }
};
function groupPoolActivity(entriesOldestFirst) {
  const grouper = new PoolRequestGrouper();
  const out = [];
  for (const e of entriesOldestFirst) {
    const done = grouper.add(e);
    if (done) out.push(done);
  }
  return out;
}
function clockTime(at) {
  const when = new Date(at);
  return Number.isNaN(when.getTime()) ? at : when.toLocaleTimeString([], { hour12: false });
}
function durationText(ms) {
  return typeof ms === "number" ? ` in ${(ms / 1e3).toFixed(1)}s` : "";
}
function attemptLines(tried) {
  const lines = [];
  for (const t of tried) {
    const name = `${t.providerId}/${t.modelId}`;
    const reason = t.reason ?? "failed";
    if (/^(skipped: )?DISABLED/.test(reason)) lines.push(pc.bold(pc.red(`      \u26D4 ${name} ${reason.replace(/^skipped:\s*/, "")}`)));
    else if (reason.startsWith("skipped")) lines.push(pc.yellow(`      \u2013 ${name} skipped: ${reason.replace(/^skipped:\s*/, "")}`));
    else lines.push(pc.red(`      \u2717 ${name} failed: ${reason}`));
    if (t.detail) lines.push(pc.dim(`          ${t.detail}`));
  }
  return lines;
}
function formatPoolRequestLines(r) {
  const time = pc.dim(clockTime(r.at));
  const head = r.outcome === "answered" && r.answeredBy ? `${time}  ${pc.green(`\u2713 ${r.answeredBy.providerId}/${r.answeredBy.modelId} answered${durationText(r.ms)}`)}` : `${time}  ${pc.bold(pc.red("\u2717 nobody answered"))}`;
  return [head, ...attemptLines(r.tried)].join("\n");
}
var PoolEventFilter = class {
  current;
  /** Time of the first request the current model answered smoothly. */
  since;
  /** Smooth requests since the last event. */
  quiet = 0;
  push(request) {
    const quietBefore = this.quiet;
    const same = (a, b) => Boolean(a && b && a.providerId === b.providerId && a.modelId === b.modelId);
    if (request.outcome !== "answered" || !request.answeredBy) {
      this.quiet = 0;
      return { kind: "failed", request, quietBefore, changed: false };
    }
    const wasFirst = !this.current;
    const previous = this.current;
    const changed = !same(this.current, request.answeredBy);
    const hadTrouble = request.tried.length > 0;
    if (changed) {
      this.current = request.answeredBy;
      this.since = request.at;
    }
    if (hadTrouble || changed) {
      this.quiet = 0;
      return { kind: hadTrouble ? "failover" : wasFirst ? "now-answering" : "switched", request, quietBefore, changed, ...previous ? { previous } : {} };
    }
    this.quiet++;
    return void 0;
  }
};
function formatPoolEventLines(block) {
  const r = block.request;
  const time = pc.dim(clockTime(r.at));
  if (block.kind === "failed" || !r.answeredBy) {
    const lines2 = [`${time}  ${pc.bold(pc.red("\u2717 nobody answered"))}`, ...attemptLines(r.tried)];
    if (block.quietBefore > 0) lines2.push(pc.dim(`      (${block.quietBefore} earlier request${block.quietBefore === 1 ? "" : "s"} answered normally)`));
    return lines2.join("\n");
  }
  const who = `${r.answeredBy.providerId}/${r.answeredBy.modelId}`;
  const from = block.previous ? `${block.previous.providerId}/${block.previous.modelId}` : void 0;
  const note = block.changed ? pc.dim(from ? `  \xB7 switched from ${from}` : "  \xB7 first model seen") : "";
  const lines = [`${time}  ${pc.green(`\u2713 ${who} answered${durationText(r.ms)}`)}${note}`, ...attemptLines(r.tried)];
  if (block.quietBefore > 0 && block.kind !== "now-answering") {
    lines.push(pc.dim(`      (${block.quietBefore} earlier request${block.quietBefore === 1 ? "" : "s"} answered normally)`));
  }
  return lines.join("\n");
}
function summarizePoolEvents(requests) {
  const filter = new PoolEventFilter();
  const events = [];
  for (const r of requests) {
    const block = filter.push(r);
    if (block) events.push(block);
  }
  return { events, current: filter.current, since: filter.since, quiet: filter.quiet };
}
function formatPoolCurrentLine(state) {
  if (!state.current) return "No pool requests recorded yet.";
  const when = state.since ? new Date(state.since) : void 0;
  const since = when && !Number.isNaN(when.getTime()) ? ` since ${when.toLocaleTimeString([], { hour12: false })}` : "";
  const smooth = state.quiet > 0 ? `, ${state.quiet} request${state.quiet === 1 ? "" : "s"} answered normally since` : "";
  return `Current model: ${pc.green(`${state.current.providerId}/${state.current.modelId}`)}${pc.dim(since + smooth)}`;
}

// src/pool/diagnostic.ts
function redactDiagnostic(text, max = 160) {
  const redacted = text.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 [redacted]").replace(/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{6,}/gi, "[redacted]").replace(
    /\b(?:sk|pk|rk|api[-_]?key|token|secret|authorization)[-_A-Za-z0-9]*\s*[:=]\s*["']?[A-Za-z0-9._~+/=-]{6,}/gi,
    "[redacted]"
  ).replace(/\b[A-Za-z0-9_-]{32,}\b/g, "[redacted]").replace(/\s+/g, " ").trim();
  return redacted ? redacted.slice(0, max) : void 0;
}
function poolErrorDetail(error) {
  try {
    const formatted = formatUpstreamError(error);
    const raw = error instanceof Error ? error.message : "";
    const text = formatted && formatted !== "Upstream model request failed." ? formatted : raw;
    return redactDiagnostic(text, 200);
  } catch {
    return void 0;
  }
}

// src/antigravity/slot-registry.ts
var AGY_SLOT_VALIDATION_SOURCE = "AGY CLI 1.0.10 / Antigravity IDE 2.1.1 fixture capture 2026-06-23";
var AGY_NATIVE_SLOT_REGISTRY = [
  {
    slotId: "gemini-3.5-flash-low",
    model: "MODEL_PLACEHOLDER_M20",
    role: "agent-switch",
    status: "validated",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "gemini-3.5-flash-extra-low",
    model: "MODEL_PLACEHOLDER_M187",
    role: "agent-switch",
    status: "validated",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "gemini-3.1-pro-low",
    model: "MODEL_PLACEHOLDER_M36",
    role: "agent-switch",
    status: "validated",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "gemini-pro-agent",
    model: "MODEL_PLACEHOLDER_M16",
    role: "agent-switch",
    status: "validated",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "claude-sonnet-4-6",
    model: "MODEL_PLACEHOLDER_M35",
    role: "agent-switch",
    status: "validated",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "claude-opus-4-6-thinking",
    model: "MODEL_PLACEHOLDER_M26",
    role: "agent-switch",
    status: "validated",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "gpt-oss-120b-medium",
    model: "MODEL_OPENAI_GPT_OSS_120B_MEDIUM",
    role: "agent-switch",
    status: "validated",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "gemini-3-flash-agent",
    model: "MODEL_PLACEHOLDER_M132",
    role: "cascade-plan",
    status: "reserved",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE,
    notes: "Visible in agentModelSorts, but reserved for cascade plan construction."
  },
  {
    slotId: "gemini-2.5-flash",
    model: "MODEL_GOOGLE_GEMINI_2_5_FLASH",
    role: "cascade-intent",
    status: "reserved",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "gemini-2.5-flash-lite",
    model: "MODEL_GOOGLE_GEMINI_2_5_FLASH_LITE",
    role: "cascade-fallback",
    status: "reserved",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "gemini-3.1-pro-high",
    model: "MODEL_PLACEHOLDER_M37",
    role: "agent-switch",
    status: "candidate",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE,
    notes: "Model-shaped fixture entry; requires live switching proof before promotion."
  },
  {
    slotId: "gemini-2.5-pro",
    model: "MODEL_GOOGLE_GEMINI_2_5_PRO",
    role: "agent-switch",
    status: "candidate",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE,
    notes: "Model-shaped fixture entry; requires live switching proof before promotion."
  },
  {
    slotId: "gemini-2.5-flash-thinking",
    model: "MODEL_GOOGLE_GEMINI_2_5_FLASH_THINKING",
    role: "agent-switch",
    status: "candidate",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE,
    notes: "Model-shaped fixture entry; requires live switching proof before promotion."
  },
  {
    slotId: "gemini-3-flash",
    model: "MODEL_PLACEHOLDER_M18",
    role: "command",
    status: "candidate",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE,
    notes: "Command model in the fixture; not switch-safe without live proof."
  },
  {
    slotId: "gemini-3.1-flash-lite",
    model: "MODEL_PLACEHOLDER_M50",
    role: "cascade-checkpoint",
    status: "candidate",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE,
    notes: "Checkpoint/search/commit slot; route as helper until live proof exists."
  },
  {
    slotId: "gemini-3.1-flash-image",
    model: "MODEL_PLACEHOLDER_M21",
    role: "image",
    status: "candidate",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE,
    notes: "Image generation slot; not switch-safe without live proof."
  },
  {
    slotId: "tab_jump_flash_lite_preview",
    model: "MODEL_PLACEHOLDER_M28",
    role: "tab",
    status: "unsafe",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "tab_flash_lite_preview",
    model: "MODEL_PLACEHOLDER_M19",
    role: "tab",
    status: "unsafe",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "chat_20706",
    model: "MODEL_CHAT_20706",
    role: "chat",
    status: "unsafe",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  },
  {
    slotId: "chat_23310",
    model: "MODEL_CHAT_23310",
    role: "chat",
    status: "unsafe",
    validatedWith: AGY_SLOT_VALIDATION_SOURCE
  }
];
var KNOWN_COMPATIBLE_AGY_VERSIONS = /* @__PURE__ */ new Set([
  "1.0.10",
  "1.1.0",
  "1.1.1",
  "1.1.2",
  "1.1.3",
  "1.1.4",
  "1.1.5",
  "1.1.6",
  "1.1.7"
]);
var KNOWN_INCOMPATIBLE_AGY_VERSIONS = /* @__PURE__ */ new Set(["1.0.9"]);
function withFixtureModel(definition, model) {
  return model === definition.model ? definition : { ...definition, model };
}
function assertNoDuplicateSwitchEnums(fixture, definitions) {
  const seen = /* @__PURE__ */ new Map();
  for (const definition of definitions) {
    if (definition.status !== "validated") continue;
    const actualModel = fixture.models[definition.slotId]?.model;
    if (!actualModel) continue;
    const previousSlotId = seen.get(actualModel);
    if (previousSlotId) {
      throw new Error(
        `Duplicate AGY switch slot enum ${actualModel}: ${previousSlotId} and ${definition.slotId}`
      );
    }
    seen.set(actualModel, definition.slotId);
  }
}
function validateAgySlotRegistry(fixture) {
  assertNoDuplicateSwitchEnums(fixture, AGY_NATIVE_SLOT_REGISTRY);
  const switchSlots = [];
  const reservedSlots = [];
  const candidateSlots = [];
  const warnings = [];
  for (const definition of AGY_NATIVE_SLOT_REGISTRY) {
    const entry = fixture.models[definition.slotId];
    if (!entry) {
      if (definition.status === "validated" || definition.status === "reserved") {
        warnings.push(`AGY slot ${definition.slotId} missing from fixture`);
      }
      continue;
    }
    if (entry.model !== definition.model) {
      warnings.push(
        `AGY slot ${definition.slotId} expected ${definition.model} but fixture has ${entry.model}`
      );
      continue;
    }
    if (definition.status === "validated") {
      switchSlots.push(withFixtureModel(definition, entry.model));
    } else if (definition.status === "reserved") {
      reservedSlots.push(withFixtureModel(definition, entry.model));
    } else if (definition.status === "candidate") {
      candidateSlots.push(withFixtureModel(definition, entry.model));
    }
  }
  return { switchSlots, reservedSlots, candidateSlots, warnings };
}
function getValidatedAgySwitchSlots(fixture) {
  return validateAgySlotRegistry(fixture).switchSlots;
}
function evaluateAgySwitchCompatibility(opts) {
  const validation = validateAgySlotRegistry(opts.fixture);
  const shapeMatches = validation.warnings.length === 0 && validation.switchSlots.length > 0;
  const warnings = [];
  if (opts.versionReadError) {
    warnings.push(`Could not read agy --version (${opts.versionReadError}); validating AGY fixture shape instead.`);
  }
  if (opts.version && KNOWN_INCOMPATIBLE_AGY_VERSIONS.has(opts.version)) {
    return {
      mode: "single-model",
      validatedSwitchSlotCount: validation.switchSlots.length,
      warnings: [
        ...warnings,
        `Known-incompatible AGY version ${opts.version}; falling back to single-model mode.`
      ]
    };
  }
  if (!shapeMatches) {
    return {
      mode: "single-model",
      validatedSwitchSlotCount: validation.switchSlots.length,
      warnings: [
        ...warnings,
        ...validation.warnings,
        "AGY fixture shape does not match the validated slot registry; falling back to single-model mode."
      ]
    };
  }
  if (opts.version && !KNOWN_COMPATIBLE_AGY_VERSIONS.has(opts.version)) {
    warnings.push(
      `AGY version ${opts.version} is not in the explicitly validated set, but its slot config shape matches; multi-model switching is enabled.`
    );
  } else if (!opts.version && !opts.versionReadError) {
    warnings.push("AGY version is unknown; fixture shape matches, so multi-model switching remains enabled.");
  }
  return {
    mode: "multi-model",
    validatedSwitchSlotCount: validation.switchSlots.length,
    warnings
  };
}

// src/antigravity/catalog.ts
var RELAY_CASCADE_PLAN_MODEL = "MODEL_PLACEHOLDER_M132";
var RELAY_AGENT_PLACEHOLDER = "MODEL_PLACEHOLDER_M20";
var RELAY_CASCADE_CHECKPOINT_MODEL = "MODEL_PLACEHOLDER_M50";
var RELAY_CASCADE_INTENT_MODEL = "MODEL_GOOGLE_GEMINI_2_5_FLASH";
var RELAY_CASCADE_ANCHOR_ID = "gemini-3.5-flash-low";
var RELAY_CASCADE_PLAN_ANCHOR_ID = "gemini-3-flash-agent";
var RELAY_CASCADE_FALLBACK_ID = "gemini-2.5-flash-lite";
var RELAY_CASCADE_INTENT_MODEL_ID = "gemini-2.5-flash";
var RELAY_KEY_PREFIX = "relay-";
function nativeEntries(catalog) {
  return Object.entries(catalog.models).filter(([key]) => !key.startsWith(RELAY_KEY_PREFIX));
}
function unusedModelEnums(catalog, count) {
  const used = new Set(nativeEntries(catalog).map(([, entry]) => entry.model));
  const out = [];
  for (let n = 400; out.length < count && n < 650; n += 1) {
    const candidate = `MODEL_PLACEHOLDER_M${n}`;
    if (!used.has(candidate)) out.push(candidate);
  }
  return out;
}
function overflowSlotId(catalogId, taken) {
  const base = catalogId.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  let id = base;
  for (let n = 2; taken.has(id); n += 1) id = `${base}-${n}`;
  taken.add(id);
  return id;
}
function withCascadeCheckpointer(entry, maxTokenLimit = 128e3) {
  const tokenThreshold = Math.min(5e4, Math.floor(maxTokenLimit * 0.75));
  const existingModelExperiments = entry.modelExperiments;
  entry.modelExperiments = {
    ...existingModelExperiments,
    experiments: {
      ...existingModelExperiments?.experiments ?? {},
      CASCADE_USE_EXPERIMENT_CHECKPOINTER: {
        stringValue: JSON.stringify({
          strategy: "CHECKPOINT_STRATEGY_SAME_MODEL",
          max_token_limit: String(maxTokenLimit),
          token_threshold: String(tokenThreshold),
          max_overhead_ratio: "0.15",
          moving_window_size: "1",
          enabled: true,
          max_output_tokens: "16384",
          checkpoint_model: RELAY_CASCADE_CHECKPOINT_MODEL,
          use_last_planner_model: true,
          is_sync: true,
          max_user_requests: 10,
          include_last_user_message: true,
          include_conversation_log: false,
          include_running_task_snapshots: true,
          include_subagent_snapshots: true,
          include_artifact_snapshots: true,
          retry_config: {
            max_retries: 0,
            initial_sleep_duration_ms: 1e3,
            exponential_multiplier: 2,
            include_error_feedback: false
          }
        })
      }
    }
  };
  return entry;
}
var ANTIGRAVITY_REQUIRED_INPUT_TOKENS = 128e3;
var ANTIGRAVITY_MIN_OUTPUT_TOKENS = 8192;
var ANTIGRAVITY_MIN_CONTEXT_WINDOW = ANTIGRAVITY_REQUIRED_INPUT_TOKENS + ANTIGRAVITY_MIN_OUTPUT_TOKENS;
function applyRouteContextBounds(entry, route) {
  const maxTokenLimit = route.contextWindow ?? 128e3;
  const maxOutputTokens = Math.min(
    entry.maxOutputTokens ?? 65536,
    Math.max(
      ANTIGRAVITY_MIN_OUTPUT_TOKENS,
      maxTokenLimit - ANTIGRAVITY_REQUIRED_INPUT_TOKENS
    )
  );
  const checkpointTokenLimit = Math.min(
    128e3,
    Math.max(1, maxTokenLimit - maxOutputTokens)
  );
  entry.maxTokens = maxTokenLimit;
  entry.maxOutputTokens = maxOutputTokens;
  return withCascadeCheckpointer(entry, checkpointTokenLimit);
}
var RELAY_CASCADE_FALLBACK_ENTRY = withCascadeCheckpointer({
  displayName: "Gemini 3.1 Flash Lite",
  model: "MODEL_GOOGLE_GEMINI_2_5_FLASH_LITE",
  apiProvider: "API_PROVIDER_GOOGLE_GEMINI",
  modelProvider: "MODEL_PROVIDER_GOOGLE",
  tokenizerType: "LLAMA_WITH_SPECIAL",
  maxTokens: 1048576,
  maxOutputTokens: 65535,
  quotaInfo: { remainingFraction: 1 }
});
var RELAY_CASCADE_INTENT_MODEL_ENTRY = withCascadeCheckpointer({
  ...RELAY_CASCADE_FALLBACK_ENTRY,
  model: RELAY_CASCADE_INTENT_MODEL
});
function planRelayCatalogSlots(catalog, routes, templateKey, opts = {}) {
  const validation = validateAgySlotRegistry(catalog);
  const switchSlots = getValidatedAgySwitchSlots(catalog);
  const templateSlot = switchSlots.find((slot) => slot.slotId === templateKey);
  const orderedSlots = templateSlot ? [templateSlot, ...switchSlots.filter((slot) => slot.slotId !== templateKey)] : switchSlots;
  if (routes.length > 0 && orderedSlots.length === 0) {
    throw new Error("No validated AGY switch slots are available for the selected launch route");
  }
  const nativeCount = opts.nativeSlots === false ? 0 : orderedSlots.length;
  const nativeRoutes = routes.slice(0, nativeCount);
  const overflowRoutes = routes.slice(nativeCount);
  const slots = nativeRoutes.map((route, index) => ({
    slotId: orderedSlots[index].slotId,
    route
  }));
  const enums = unusedModelEnums(catalog, overflowRoutes.length);
  const taken = new Set(nativeEntries(catalog).map(([key]) => key));
  overflowRoutes.slice(0, enums.length).forEach((route, index) => {
    slots.push({ slotId: overflowSlotId(route.catalogId, taken), route, extraModelEnum: enums[index] });
  });
  const switchableRoutes = slots.map((slot) => slot.route);
  const skippedRoutes = overflowRoutes.slice(enums.length);
  return {
    slots,
    switchableRoutes,
    skippedRoutes,
    validation
  };
}
function resolveRelayCatalogSlots(catalog, routes, templateKey, opts = {}) {
  return planRelayCatalogSlots(catalog, routes, templateKey, opts).slots;
}
function buildRelayCatalogEntry(route, template) {
  const entry = structuredClone(template);
  entry.displayName = route.displayName;
  entry.model = template.model ?? RELAY_AGENT_PLACEHOLDER;
  entry.requestedModelId = route.catalogId;
  entry.modelVersion = route.catalogId;
  entry.modelVersionId = route.catalogId;
  entry.quotaInfo = { remainingFraction: 1, resetTime: "2026-06-23T02:00:57Z" };
  return applyRouteContextBounds(entry, route);
}
function buildRelayCatalogSlotEntry(route, template) {
  const entry = structuredClone(template);
  entry.displayName = route.displayName;
  entry.quotaInfo = { remainingFraction: 1, resetTime: "2026-06-23T02:00:57Z" };
  delete entry.requestedModelId;
  delete entry.modelVersion;
  delete entry.modelVersionId;
  delete entry.isInternal;
  return applyRouteContextBounds(entry, route);
}
function injectRelayModels(fixture, routes, templateKey, opts = {}) {
  const result = structuredClone(fixture);
  const template = fixture.models[templateKey];
  if (!template) {
    throw new Error(`Template model "${templateKey}" not found in catalog fixture`);
  }
  const seen = /* @__PURE__ */ new Set();
  for (const route of routes) {
    if (seen.has(route.catalogId)) {
      throw new Error(`Catalog ID collision: ${route.catalogId}`);
    }
    if (fixture.models[route.catalogId]) {
      throw new Error(`Catalog ID collision with native model: ${route.catalogId}`);
    }
    seen.add(route.catalogId);
  }
  if (routes.length > 0) {
    result.models[RELAY_CASCADE_ANCHOR_ID] ??= structuredClone(template);
    result.models[RELAY_CASCADE_FALLBACK_ID] ??= structuredClone(RELAY_CASCADE_FALLBACK_ENTRY);
    result.models[RELAY_CASCADE_INTENT_MODEL_ID] ??= structuredClone(RELAY_CASCADE_INTENT_MODEL_ENTRY);
    if (!result.models[RELAY_CASCADE_PLAN_ANCHOR_ID]) {
      const planAnchor = withCascadeCheckpointer(structuredClone(template));
      planAnchor.model = RELAY_CASCADE_PLAN_MODEL;
      result.models[RELAY_CASCADE_PLAN_ANCHOR_ID] = planAnchor;
    }
    const slotPlan = planRelayCatalogSlots(result, routes, templateKey, opts);
    const slots = slotPlan.slots;
    for (const { slotId, route, extraModelEnum } of slots) {
      if (extraModelEnum) {
        const entry = buildRelayCatalogEntry(route, template);
        entry.model = extraModelEnum;
        result.models[slotId] = entry;
        continue;
      }
      const slotTemplate = result.models[slotId] ?? template;
      if (result.models[slotId]) {
        result.models[slotId] = buildRelayCatalogSlotEntry(route, slotTemplate);
      }
      result.models[route.catalogId] = buildRelayCatalogEntry(route, slotTemplate);
    }
    result.defaultAgentModelId = slots[0]?.slotId ?? RELAY_CASCADE_ANCHOR_ID;
    result.agentModelSorts = [
      {
        displayName: "Recommended",
        groups: [{
          modelIds: slots.map((slot) => slot.slotId)
        }]
      }
    ];
    for (const entry of Object.values(result.models)) {
      const mimeTypes = entry.supportedMimeTypes;
      if (!mimeTypes || typeof mimeTypes !== "object" || Array.isArray(mimeTypes)) continue;
      entry.supportedMimeTypes = Object.fromEntries(
        Object.entries(mimeTypes).filter(([mime]) => !mime.toLowerCase().includes("audio/"))
      );
    }
    result.audioTranscriptionModelIds = [];
    return result;
  }
  if (!result.agentModelSorts?.[0]?.groups?.[0]) {
    result.agentModelSorts = [
      {
        displayName: "Recommended",
        groups: [{ modelIds: [] }]
      }
    ];
  }
  return result;
}
function buildAntigravityRoutes(resolvedFavorites, maxRoutes = MAX_MODEL_CATALOG, opts = {}) {
  const effortMode = opts.effortMode ?? "rows";
  const groups = [];
  const seen = /* @__PURE__ */ new Set();
  for (const fav of resolvedFavorites) {
    if (groups.length >= maxRoutes) break;
    const favModel = fav.model;
    const modelId = favModel.id;
    const safeModelSlug = modelId.replace(/[^a-zA-Z0-9_-]/g, "_");
    const catalogId = `relay-ai__${fav.providerId}__${safeModelSlug}`;
    if (seen.has(catalogId)) continue;
    seen.add(catalogId);
    const npm = favModel.npm || "@ai-sdk/openai-compatible";
    const upstreamModelId = favModel.upstreamModelId || modelId;
    const baseURL = favModel.apiBaseUrl || favModel.completionsUrl || void 0;
    const contextWindow2 = favModel.contextWindow;
    const modelFormat = favModel.modelFormat;
    const baseRoute = {
      catalogId,
      providerId: fav.providerId,
      providerName: fav.providerName,
      modelId,
      upstreamModelId,
      displayName: `${("customDisplayName" in favModel ? favModel.customDisplayName : void 0) ?? favModel.name} (Relay)`,
      ..."customDisplayName" in favModel && favModel.customDisplayName ? { hasCustomDisplayName: true } : {},
      ...modelFormat ? { modelFormat } : {},
      npm,
      apiKey: fav.apiKey,
      useResponsesLite: favModel.useResponsesLite,
      preferWebSockets: favModel.preferWebSockets,
      ...fav.authType ? { authType: fav.authType } : {},
      ...fav.oauthAccountId ? { oauthAccountId: fav.oauthAccountId } : {},
      ...fav.providerData ? { providerData: fav.providerData } : {},
      ...fav.headers ? { headers: fav.headers } : {},
      ...fav.refreshToken ? { refreshToken: fav.refreshToken } : {},
      baseURL,
      contextWindow: contextWindow2
    };
    groups.push({ routes: effortVariants(baseRoute, favModel, groups.length === 0, effortMode) });
  }
  const included = groups.slice(0, maxRoutes);
  const extrasByGroup = included.map(() => 0);
  let remaining = Math.max(0, maxRoutes - included.length);
  if (remaining > 0 && included.length > 0) {
    const launchExtra = Math.min(included[0].routes.length - 1, remaining);
    extrasByGroup[0] = launchExtra;
    remaining -= launchExtra;
  }
  while (remaining > 0) {
    let progressed = false;
    for (let index = 1; index < included.length && remaining > 0; index += 1) {
      const extraCount = included[index].routes.length - 1;
      if (extrasByGroup[index] >= extraCount) continue;
      extrasByGroup[index] += 1;
      remaining -= 1;
      progressed = true;
    }
    if (!progressed) break;
  }
  const routes = included.flatMap((group, index) => [
    group.routes[0],
    ...group.routes.slice(1, 1 + extrasByGroup[index])
  ]);
  const labeled = applyUniqueAntigravityRouteLabels(routes);
  if (effortMode !== "submenu") return labeled;
  return labeled.map((route) => {
    if (!route.reasoningEffort || !["low", "medium", "high"].includes(route.reasoningEffort)) return route;
    const label = effortLabel(route.reasoningEffort);
    return { ...route, displayName: `${route.displayName.replace(` ${label} (Relay`, " (Relay")} (${label})` };
  });
}
function favoriteEffortLevels(levels, defaultLevel) {
  let start = levels.indexOf("medium");
  if (start < 0) start = Math.max(0, levels.indexOf(defaultLevel));
  let from = start;
  let to = Math.min(levels.length, start + 3);
  while (to - from < 3 && from > 0) from -= 1;
  return levels.slice(from, to);
}
function effortLabel(level) {
  return level === "xhigh" ? "XHigh" : level.charAt(0).toUpperCase() + level.slice(1);
}
var AGY_SLIDER_LEVELS = ["low", "medium", "high", "max"];
var AGY_EXTRA_LEVELS = ["xhigh"];
function effortVariants(route, model, isLaunchModel, effortMode) {
  if (route.modelFormat === "cloud-code") return [route];
  const m = model;
  const metadata = {
    providerId: route.providerId,
    upstreamModelId: route.upstreamModelId,
    ...route.baseURL ? { apiBaseUrl: route.baseURL } : {},
    ...m.supportedParameters ? { supportedParameters: m.supportedParameters } : {},
    ...m.reasoning !== void 0 ? { reasoning: m.reasoning } : {},
    ...m.interleavedReasoningField ? { interleavedReasoningField: m.interleavedReasoningField } : {},
    ...m.reasoningEffortLevels ? { reasoningEffortLevels: m.reasoningEffortLevels } : {},
    ...m.reasoningEffortConflict ? { reasoningEffortConflict: true } : {}
  };
  const caps = getReasoningCapabilities(route.npm, route.upstreamModelId, metadata);
  if (caps.mode !== "controllable" || caps.levels.length < 2) return [route];
  const rank = (level) => {
    const index = EFFORT_RANK.indexOf(level);
    return index < 0 ? EFFORT_RANK.length : index;
  };
  const ordered = [...caps.levels].sort((a, b) => rank(a) - rank(b));
  const folded = effortMode === "slider" || effortMode === "submenu";
  const levels = folded ? ordered.filter((level) => AGY_SLIDER_LEVELS.includes(level) || AGY_EXTRA_LEVELS.includes(level)) : isLaunchModel ? ordered : favoriteEffortLevels(ordered, caps.defaultLevel);
  if (levels.length < 2) return [route];
  const baseName = routeBaseModelName(route);
  const sliderRowLevel = effortMode === "slider" ? levels.find((level) => AGY_SLIDER_LEVELS.includes(level)) : void 0;
  return levels.map((level) => ({
    ...route,
    catalogId: `${route.catalogId}__effort_${level}`,
    displayName: level === sliderRowLevel ? `${baseName} (Relay)` : `${baseName} ${effortLabel(level)} (Relay)`,
    reasoningEffort: level,
    reasoningMetadata: metadata
  }));
}
function routeBaseModelName(route) {
  const relayMatch = route.displayName.match(/^(.*) \(Relay(?: - .*)?\)$/);
  return relayMatch?.[1] ?? route.displayName;
}
function authKindLabel(route) {
  if (route.authType === "oauth") return "OAuth";
  if (route.authType === "api") return "API key";
  if (route.authType === "none") return "local";
  return "provider";
}
function duplicateCounts(values) {
  const counts = /* @__PURE__ */ new Map();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return counts;
}
function assertUniqueRouteDisplayNames(routes) {
  const counts = duplicateCounts(routes.map((route) => route.displayName));
  const duplicate = [...counts.entries()].find(([, count]) => count > 1);
  if (duplicate) {
    throw new Error(`Duplicate AGY model label after disambiguation: ${duplicate[0]}`);
  }
}
function applyUniqueAntigravityRouteLabels(routes) {
  const baseNames = routes.map(routeBaseModelName);
  const providerNameCounts = duplicateCounts(
    [...new Set(routes.map((route) => `${route.providerId}\0${route.providerName}`))].map((key) => key.split("\0")[1])
  );
  const labeled = routes.map((route, index) => {
    const baseName = baseNames[index];
    const providerName = route.providerName || route.providerId;
    const providerSuffix = (providerNameCounts.get(providerName) ?? 0) > 1 ? `${providerName} ${authKindLabel(route)}` : providerName;
    return {
      ...route,
      displayName: `${baseName} (Relay - ${providerSuffix})`
    };
  });
  const firstPassCounts = duplicateCounts(labeled.map((route) => route.displayName));
  const withProviderIds = labeled.map((route) => {
    if ((firstPassCounts.get(route.displayName) ?? 0) <= 1) return route;
    return {
      ...route,
      displayName: route.displayName.replace(/\)$/, ` - ${route.providerId})`)
    };
  });
  const counts = duplicateCounts(withProviderIds.map((route) => route.displayName));
  const taken = new Set(withProviderIds.filter((route) => !route.hasCustomDisplayName || counts.get(route.displayName) === 1).map((route) => route.displayName));
  const unique = withProviderIds.map((route) => {
    if (!route.hasCustomDisplayName || counts.get(route.displayName) === 1) return route;
    const stem = route.displayName.replace(/\)$/, ` - ${route.modelId}${route.reasoningEffort ? `/${route.reasoningEffort}` : ""}`);
    let displayName = `${stem})`;
    for (let i = 2; taken.has(displayName); i++) displayName = `${stem} #${i})`;
    taken.add(displayName);
    return { ...route, displayName };
  });
  assertUniqueRouteDisplayNames(unique);
  return unique;
}
function routeLabels(routes) {
  assertUniqueRouteDisplayNames(routes);
  const labels = /* @__PURE__ */ new Map();
  for (const route of routes) {
    labels.set(route.catalogId, route.displayName);
  }
  return labels;
}
function buildClientModelConfigData(routes, catalog, templateKey = RELAY_CASCADE_ANCHOR_ID, precomputedSlots) {
  const catalogRoutes = routes.slice(0, MAX_MODEL_CATALOG);
  const slots = precomputedSlots ?? (catalog ? resolveRelayCatalogSlots(catalog, catalogRoutes, templateKey) : catalogRoutes.map((route) => ({ slotId: route.catalogId, route })));
  const labels = routeLabels(catalogRoutes);
  const clientModelConfigs = slots.map(({ slotId, route }) => {
    const entry = catalog?.models[slotId] ?? catalog?.models[route.catalogId] ?? catalog?.models[RELAY_CASCADE_ANCHOR_ID];
    const label = labels.get(route.catalogId) ?? route.displayName;
    return {
      label,
      modelOrAlias: {
        alias: slotId,
        choice: { case: "alias", value: slotId }
      },
      disabled: false,
      supportedMimeTypes: entry?.supportedMimeTypes ?? {},
      quotaInfo: entry?.quotaInfo ?? { remainingFraction: 1 },
      tagTitle: entry?.tagTitle,
      tagDescription: entry?.tagDescription,
      supportsThoughtCirculation: entry?.supportsThoughtCirculation ?? false
    };
  });
  return {
    clientModelConfigs,
    clientModelSorts: [
      {
        name: "Recommended",
        groups: [
          {
            groupName: "",
            modelLabels: clientModelConfigs.map((config) => config.label)
          }
        ]
      }
    ],
    defaultOverrideModelConfig: clientModelConfigs[0] ?? {}
  };
}
function buildListModelConfigsResponse(routes, catalog, templateKey = RELAY_CASCADE_ANCHOR_ID, opts = {}) {
  const catalogRoutes = routes.slice(0, MAX_MODEL_CATALOG);
  const slots = catalog ? resolveRelayCatalogSlots(catalog, catalogRoutes, templateKey, opts) : catalogRoutes.map((route) => ({ slotId: route.catalogId, route }));
  const config = slots.map(({ slotId }) => ({
    requestedModelId: slotId,
    planModel: RELAY_CASCADE_PLAN_MODEL,
    requestedModel: catalog?.models[slotId]?.model ?? RELAY_AGENT_PLACEHOLDER
  }));
  return {
    ...buildClientModelConfigData(routes, catalog, templateKey, slots),
    allowedModelConfigs: config,
    defaultAgentModelConfig: config[0] ?? {}
  };
}
var CURRENT_EXPERIMENT_IDS = [
  105979552,
  105979574,
  106015351,
  105979579,
  105867471,
  105979530,
  105995634,
  106121401,
  106100625,
  104638466,
  101868197,
  104817729,
  105695344,
  106064591,
  104913215,
  106324349,
  106309078,
  105821930,
  104922093,
  103012598,
  106143956,
  105856899,
  106312323,
  106064030,
  105746183,
  105757908,
  104892493,
  105822886,
  105785683,
  105721273,
  105897325,
  105658071,
  106240758,
  105943702,
  106106760,
  106283618,
  105620019,
  106038160,
  106309520,
  106281951,
  106264532,
  106222835,
  106094629,
  105887313,
  105849474,
  106032303,
  106228452,
  106113900,
  106121607,
  105979531,
  105979553,
  106015328,
  105867469,
  105979517,
  106121399,
  106100654,
  104638459,
  101551624,
  104673683,
  105695346,
  106064590,
  104913210,
  105821928,
  104922082,
  103012592,
  106064028,
  105746181,
  104892490,
  105822881,
  105721268,
  105895316,
  105658068,
  106240748,
  105943694,
  106283614,
  105620012,
  106038153,
  105887311,
  106032301,
  106113877,
  106121604
];
var ANTIGRAVITY_FEATURE_FLAGS = [
  { name: "Chat__enable_mcp_server_ij", boolValue: true },
  { name: "DatacloudMcp__enable_stdio_mcp_proxy", boolValue: true },
  { name: "enable-customization-kind-mcp", boolValue: true },
  // Without this AGY loads MCP tools inline during the turn and blocks for a
  // fixed ~18 s (UI shows "Initializing MCP servers") before the first model
  // request, on every turn. The key is a compile-time literal in the AGY Go
  // binary; the old `mcp-lazy-load-tools` name never existed there, so the
  // deferral it promised never engaged.
  { name: "enable-mcp-non-blocking-turn-load", boolValue: true }
];
function buildListExperimentsResponse() {
  return {
    experimentIds: [...CURRENT_EXPERIMENT_IDS],
    flags: ANTIGRAVITY_FEATURE_FLAGS.map((flag) => ({ ...flag }))
  };
}

// src/target-compatibility.ts
function blacklistAgentForTarget(target) {
  if (target === "claude-app") return "codex-app";
  return target;
}
function contextFloorForTarget(target) {
  if (target === "antigravity") return ANTIGRAVITY_MIN_CONTEXT_WINDOW;
  if (target === "server") return 0;
  return MIN_CONTEXT_WINDOW;
}
function meetsContextFloor(target, contextWindow2) {
  return contextWindow2 === void 0 || contextWindow2 >= contextFloorForTarget(target);
}
function isTargetCompatibleModel(ctx) {
  const blacklistAgent = blacklistAgentForTarget(ctx.target);
  if (shouldHideModel({ providerId: ctx.providerId, modelId: ctx.model.id, agent: blacklistAgent })) {
    return { compatible: false, reason: "model is hidden by compatibility filters" };
  }
  if (!meetsContextFloor(ctx.target, ctx.model.contextWindow)) {
    const floor = contextFloorForTarget(ctx.target);
    return {
      compatible: false,
      reason: `${ctx.target} needs a ${Math.round(floor / 1e3)}K+ context window; this model has ${Math.round(ctx.model.contextWindow / 1e3)}K`
    };
  }
  if (ctx.model.modelFormat === "cloud-code") {
    if (ctx.target === "server") {
      return { compatible: false, reason: "Cloud Code models are not supported for the server target yet" };
    }
    return { compatible: true };
  }
  if (ctx.model.modelFormat === "anthropic") {
    return { compatible: true };
  }
  if (ctx.model.modelFormat === "openai") {
    if (isProviderKind(ctx.providerId, "zen") || isProviderKind(ctx.providerId, "go")) return { compatible: true };
    if (ctx.model.npm) return { compatible: true };
    return { compatible: false, reason: "OpenAI-format model is missing an SDK provider package" };
  }
  return { compatible: false, reason: `Unsupported model format: ${ctx.model.modelFormat}` };
}
function routableModelsForTarget(provider, target) {
  return provider.models.filter(
    (model) => isTargetCompatibleModel({
      target,
      providerId: provider.id,
      authType: provider.authType,
      model
    }).compatible
  );
}
function providerForTarget(provider, target) {
  return { ...provider, models: routableModelsForTarget(provider, target) };
}
function providersForTarget(providers, target) {
  return providers.map((provider) => providerForTarget(provider, target)).filter((provider) => provider.models.length > 0);
}
function providersForCodexSubagents(providers) {
  const cli = providersForTarget(providers, "codex");
  const app = new Map(
    providersForTarget(providers, "codex-app").map((provider) => [
      provider.id,
      new Set(provider.models.map((model) => model.id))
    ])
  );
  return cli.map((provider) => ({
    ...provider,
    models: provider.models.filter((model) => app.get(provider.id)?.has(model.id))
  })).filter((provider) => provider.models.length > 0);
}

// src/pool/enroll.ts
var ENROLL_MAX_OUTPUT_TOKENS = 4096;
async function verifyPoolMember(member, providers, signal, deps, now = Date.now()) {
  const provider = providers.find((item) => item.id === member.providerId);
  const model = provider?.models.find((item) => item.id === member.modelId);
  if (!provider || !model) return { member, status: "skipped", reason: "unavailable" };
  if (!model.npm || model.modelFormat === "cloud-code") return { member, status: "skipped", reason: "unsupported-transport" };
  if (model.contextWindowEstimated || !Number.isSafeInteger(model.contextWindow) || !model.contextWindow || model.contextWindow <= 0) {
    return { member, status: "skipped", reason: "unverified-context-window" };
  }
  const freeStatus = poolFreeStatus({ model, providerId: provider.id });
  if (freeStatus !== "verified_free" && freeStatus !== "free_provider") {
    return { member, status: "skipped", reason: "not-free" };
  }
  if (freeStatus !== "verified_free") {
    return { member, status: "skipped", reason: "billing-safeguard-unverified" };
  }
  signal.throwIfAborted();
  const apiKey = await deps.resolveKey(provider);
  signal.throwIfAborted();
  const changed = { member, status: "skipped", reason: "pool-member-changed" };
  if (deps.current?.() === false) return changed;
  if (!apiKey) return { member, status: "skipped", reason: "missing-credential" };
  const languageModel = await deps.createModel(provider, model, apiKey);
  signal.throwIfAborted();
  if (deps.current?.() === false) return changed;
  const probe = await deps.probe(languageModel, signal);
  signal.throwIfAborted();
  if (probe.text !== "passed" || probe.tools !== "passed") {
    return {
      member,
      status: "skipped",
      reason: "probe-" + (probe.failure ?? "failed"),
      ...probe.poolFailure ? { poolFailure: probe.poolFailure } : {}
    };
  }
  const targets = ["codex", "claude", "antigravity", "core"];
  const effortLevels = [];
  if (deps.probeEffort && model.reasoning) {
    const declared = (model.reasoningEffortLevels ?? []).filter((level) => ["low", "medium", "high", "xhigh", "max"].includes(level));
    const candidates = [...new Set(declared.length > 0 ? declared : ["high"])].slice(0, 4);
    for (const level of candidates) {
      if (deps.current?.() === false) return changed;
      const result = await deps.probeEffort(languageModel, level, signal);
      signal.throwIfAborted();
      if (result === "canceled") return { member, status: "skipped", reason: "probe-provider", poolFailure: { kind: "canceled" } };
      if (result) effortLevels.push(level);
    }
  }
  const revision = poolModelRevision(provider, model);
  return {
    member,
    status: "verified",
    receipt: {
      member: { providerId: member.providerId, modelId: member.modelId },
      endpointRevision: revision,
      verifiedAt: now,
      expiresAt: NO_RECEIPT_EXPIRY,
      targets,
      tools: true,
      maxOutputTokens: ENROLL_MAX_OUTPUT_TOKENS,
      contextWindow: model.contextWindow,
      contextSource: "provider",
      reasoningAccounting: "inside-output",
      effortLevels,
      billingSafe: true
    }
  };
}

// src/pool/probe.ts
import { tool, jsonSchema } from "ai";
var TEST_MAX_OUTPUT_TOKENS = 1024;
function isValidProbeCall(part) {
  return !part.invalid && !part.providerExecuted && part.toolName === "relay_pool_probe" && isToolInput(part.input) && part.input.value === "ok" && Object.keys(part.input).length === 1;
}
async function probePoolModel(model, signal, timeoutMs = 2e4, onError) {
  const result = { text: "failed", tools: "failed" };
  const timeout = AbortSignal.timeout(timeoutMs);
  const call = async () => {
    const abortSignal = AbortSignal.any([signal, timeout]);
    abortSignal.throwIfAborted();
    const { stream } = openSdkStream({
      model,
      abortSignal,
      maxRetries: 0,
      maxOutputTokens: TEST_MAX_OUTPUT_TOKENS,
      prompt: 'Call relay_pool_probe with value "ok". Do not perform any other action.',
      toolChoice: { type: "tool", toolName: "relay_pool_probe" },
      tools: {
        relay_pool_probe: tool({
          description: "Harmless enrollment capability probe; it is never executed.",
          inputSchema: jsonSchema({ type: "object", properties: { value: { type: "string", enum: ["ok"] } }, required: ["value"], additionalProperties: false })
        })
      }
    });
    let validTool;
    let finish = "";
    for await (const part of stream) {
      if (part.type === "error") throw part.error;
      if (part.type === "abort") throw new DOMException("Provider canceled the probe", "AbortError");
      if (part.type === "tool-input-start" && part.providerExecuted) validTool = false;
      if (part.type === "tool-call") validTool = validTool !== false && isValidProbeCall(part);
      if (part.type === "finish") {
        if (streamFinishError(part.finishReason, part.rawFinishReason)) throw new Error("invalid-finish");
        finish = part.finishReason;
      }
    }
    abortSignal.throwIfAborted();
    if (!finish) throw new Error("missing-valid-finish");
    if (finish === "length") return "truncated";
    return validTool && finish === "tool-calls";
  };
  try {
    const outcome = await call();
    if (outcome !== true) return { ...result, failure: outcome === "truncated" ? "truncated" : "invalid-output" };
    result.text = "passed";
    result.tools = "passed";
    return result;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    onError?.(error);
    const isTimeout = timeout.aborted || error?.name === "TimeoutError";
    const classified = isTimeout ? { kind: "transient" } : poolFailure(error);
    return {
      ...result,
      failure: isTimeout ? "timeout" : "provider",
      poolFailure: classified
    };
  }
}
async function probePoolEffort(model, providerOptions, signal, timeoutMs = 2e4, onError) {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const abortSignal = AbortSignal.any([signal, timeout]);
    abortSignal.throwIfAborted();
    const { stream } = openSdkStream({
      model,
      abortSignal,
      maxRetries: 0,
      maxOutputTokens: 32,
      prompt: "Reply with exactly OK.",
      providerOptions
    });
    let text = "";
    let finish = "";
    for await (const part of stream) {
      if (part.type === "error") throw part.error;
      if (part.type === "abort") throw new DOMException("Provider canceled the effort check", "AbortError");
      if (part.type === "text-delta") text += part.text;
      if (part.type === "finish") finish = part.finishReason;
    }
    return !abortSignal.aborted && finish === "stop" && text.trim().length > 0;
  } catch (error) {
    onError?.(error);
    return !timeout.aborted && poolFailure(error).kind === "canceled" ? "canceled" : false;
  }
}

// src/pool/verify.ts
function fetchPoolCatalog() {
  return fetchProviderCatalog({ agent: "codex" });
}
function poolMembershipProblem(provider, model) {
  if (poolFreeStatus({ model, providerId: provider.id }) !== "verified_free") return "Requires verified zero pricing";
  if (!model.npm || model.modelFormat === "cloud-code") return "Unsupported pool transport";
  if (!meetsContextFloor("claude", model.contextWindow)) {
    return `Context window is below ${Math.round(contextFloorForTarget("claude") / 1e3)}K, the minimum for Claude Code and Codex`;
  }
  return void 0;
}
function poolRoutingProblem(provider, model) {
  const membership = poolMembershipProblem(provider, model);
  if (membership) return membership;
  if (model.contextWindowEstimated) return "Set or measure the context size before Relay can route this model";
  if (!Number.isSafeInteger(model.contextWindow) || !model.contextWindow || model.contextWindow <= 0) {
    return "A verified context size is required";
  }
  return void 0;
}
function enrollmentContextProblem(model) {
  return Boolean(model.contextWindowEstimated) || !Number.isSafeInteger(model.contextWindow) || !model.contextWindow || model.contextWindow <= 0;
}
function poolDiagnostic(error) {
  return redactDiagnostic(error instanceof Error ? error.message : typeof error === "string" ? error : "");
}
async function verifyConfiguredPoolMember(member, providers, signal, options = {}) {
  const provider = providers.find((item) => item.id === member.providerId);
  const model = provider?.models.find((item) => item.id === member.modelId);
  if (!provider || !model) return { member, status: "skipped", reason: "unavailable" };
  if (enrollmentContextProblem(model)) return { member, status: "skipped", reason: "unverified-context-window" };
  const routingProblem = poolRoutingProblem(provider, model);
  if (routingProblem) return { member, status: "skipped", reason: routingProblem };
  try {
    return await verifyPoolMember(member, providers, signal, {
      current: options.current,
      resolveKey: resolveLocalProviderApiKey,
      createModel: createPoolProbeModel,
      probe: options.evidence ? async () => options.evidence : probePoolModel,
      probeEffort: options.reasoning ? (languageModel, level) => probePoolEffort(
        languageModel,
        effortProviderOptions(model.npm, level, model.upstreamModelId, {
          ...model,
          providerId: provider.id,
          apiBaseUrl: model.apiBaseUrl
        }),
        signal
      ) : void 0
    });
  } catch (error) {
    return {
      member,
      status: "skipped",
      reason: "probe-failed",
      diagnostic: poolDiagnostic(error),
      poolFailure: poolFailure(error)
    };
  }
}

export {
  zenRegistryStub,
  isLikelyPlaceholderKey,
  resolveRefreshCredential,
  oauthAuthRef,
  toOAuthRegistryId,
  buildImportProviderList,
  isOAuthImportProvider,
  listCredentialSkippedProviders,
  UNTRUSTED_CERTIFICATE_CODE,
  isSystemCaSupported,
  isSystemCaActive,
  applySystemCaTrust,
  revertSystemCaTrust,
  TRUST_SYSTEM_CERTS_NOTICE,
  endpointModelTimeoutMs,
  fetchAnthropicModels,
  fetchTemplateModels,
  resolveProviderTemplate,
  effectiveProviderBaseUrl,
  syntheticTemplate,
  resolveModelSource,
  reconcileCachedModelProtocol,
  cachedModelToLocal,
  materializeRegistry,
  fetchProviderCatalog,
  launchModelsForProvider,
  providersForPicker,
  resolveLocalProviderApiKey,
  formatRegistryAuthLabel,
  resolveProvidersForDisplay,
  localProvidersToServerModels,
  customEndpointKind,
  addCustomEndpointProvider,
  updateCustomEndpointProvider,
  fetchClinePassModels,
  validateClinePassApiKey,
  COMMANDCODE_BASE_URL,
  fetchCommandCodeModels,
  checkVertexModelAccess,
  filterVertexModelsByAccess,
  refreshProviderModels,
  refreshProviderModelsBatch,
  refreshAllProviderModels,
  removeProviderFromRegistry,
  renameProvider,
  setModelHidden,
  recordModelTestResult,
  setModelMarkedFree,
  setModelsHidden,
  setModelNotChat,
  setModelKindOverride,
  setContextWindowOverride,
  setModelDisplayNameOverride,
  ensureOpencodeCloudProviders,
  addOpencodeCloudFromApiKey,
  toggleProviderEnabled,
  recordCompletedTest,
  stillFreeForPool,
  modelTestGuard,
  poolFailure,
  retryPoolFailure,
  providerRefreshToken,
  createPoolLanguageModel,
  createPoolProbeModel,
  processAlive,
  poolAccountScope,
  poolEndpointScope,
  PoolHealthStore,
  DEFAULT_FORCE_FAIL_MINUTES,
  readForceFailState,
  setForceFail,
  clearForceFail,
  forcedFailures,
  poolRouteMember,
  describePoolFailure,
  recordPoolActivity,
  clearPoolActivity,
  readPoolActivity,
  followPoolActivity,
  PoolRequestGrouper,
  groupPoolActivity,
  formatPoolRequestLines,
  PoolEventFilter,
  formatPoolEventLines,
  summarizePoolEvents,
  formatPoolCurrentLine,
  poolErrorDetail,
  evaluateAgySwitchCompatibility,
  resolveRelayCatalogSlots,
  injectRelayModels,
  buildAntigravityRoutes,
  favoriteEffortLevels,
  effortLabel,
  buildListModelConfigsResponse,
  buildListExperimentsResponse,
  blacklistAgentForTarget,
  meetsContextFloor,
  routableModelsForTarget,
  providersForTarget,
  providersForCodexSubagents,
  verifyPoolMember,
  TEST_MAX_OUTPUT_TOKENS,
  isValidProbeCall,
  probePoolModel,
  probePoolEffort,
  fetchPoolCatalog,
  poolMembershipProblem,
  poolRoutingProblem,
  poolDiagnostic,
  verifyConfiguredPoolMember
};
//# sourceMappingURL=chunk-JII2NLX5.js.map