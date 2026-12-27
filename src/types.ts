// src/types.ts

import type { FreeStatus } from './free-models.js';

export type ModelFormat = 'anthropic' | 'openai' | 'unsupported';

export type StarterCommand = 'root' | 'claude' | 'claude-app' | 'codex' | 'codex-app' | 'server' | 'models' | 'pool' | 'providers' | 'gemini' | 'agy' | 'antigravity' | 'antigravity-ide' | 'ui';

export interface BackendConfig {
  id: 'zen' | 'go';
  name: string;
  baseUrl: string;
}

export interface ModelCost {
  input: number;
  output: number;
  cache_read?: number;
  cache_write?: number;
}

export interface ReferencePrice {
  cost: ModelCost;
  provider: string;
  source: 'models.dev' | 'pricing-feed';
}

export interface ModelInfo {
  id: string;
  name: string;
  isFree: boolean;
  freeStatus?: FreeStatus;
  brand: string;
  sourceBackend: 'zen' | 'go';
  modelFormat: ModelFormat;
  cost?: ModelCost;
  referencePrice?: ReferencePrice;
  contextWindow?: number;
  /** Broad model metadata: model can produce reasoning/thinking output. */
  reasoning?: boolean;
  /** Streaming/interleaved reasoning field name from metadata, e.g. reasoning_content. */
  interleavedReasoningField?: string;
}

export interface LocalProviderModel {
  id: string;
  name: string;
  family: string;
  brand: string;
  modelFormat: 'anthropic' | 'openai' | 'cloud-code';
  /** Optional user label; name remains the original model name. */
  customDisplayName?: string;
  /** Original registry id if this presentation model uses a normalized id. */
  registryModelId?: string;
  /** Wire id sent to the upstream API (OpenCode api.id); may differ from catalog id, e.g. gpt-5.5-fast → gpt-5.5. */
  upstreamModelId: string;
  baseUrl?: string;        // set for anthropic-format models
  completionsUrl?: string; // set for openai-format models
  npm?: string;            // OpenCode api.npm package, e.g. @ai-sdk/xai (SDK routing)
  apiBaseUrl?: string;     // raw api.url, for openai-compatible/openrouter SDK base URL
  cost?: ModelCost;
  referencePrice?: ReferencePrice;
  contextWindow?: number;
  /** True when contextWindow is a guess (custom endpoint, not reported/typed/measured); Claude Code caps it at 200K. */
  contextWindowEstimated?: boolean;
  /** The user declared this model free; outranks a listed price. */
  userMarkedFree?: boolean;
  /** Served from the user's own machine or network (not a hosted cloud model). */
  localEndpoint?: boolean;
  /** Provider-reported request parameters, e.g. OpenRouter supported_parameters. */
  supportedParameters?: string[];
  /** Broad model metadata: model can produce reasoning/thinking output. */
  reasoning?: boolean;
  /** Streaming/interleaved reasoning field name from metadata, e.g. reasoning_content. */
  interleavedReasoningField?: string;
  /** Declared reasoning-effort levels from models.dev (cross-bucket, canonically ordered). */
  reasoningEffortLevels?: string[];
  /** models.dev buckets declared disjoint effort sets — suppress the effort control. */
  reasoningEffortConflict?: boolean;
  /** Backend capability: model requires the Responses-Lite request shape (x-openai-internal-codex-responses-lite). */
  useResponsesLite?: boolean;
  /** Backend capability: model must use the WebSocket Responses transport instead of HTTP. */
  preferWebSockets?: boolean;
  /** Set only when a caller asked for hidden models too (the Providers page); never set on launch catalogs. */
  hidden?: boolean;
  /** OpenCode Zen free-tier models only. */
  isFree?: boolean;
  freeStatus?: FreeStatus;
  modalities?: ('text' | 'image')[];
}

export interface LocalProvider {
  /** Transient CLI choice; never persisted in preferences. */
  launchAllModels?: boolean;
  id: string;
  name: string;
  /** Set when the user renamed the provider; pickers must not decorate the name. */
  nameCustomized?: boolean;
  apiKey: string;
  /** Registry credential reference used for OAuth refresh callbacks. */
  authRef?: string;
  authType?: 'api' | 'oauth' | 'none';
  oauthAccountId?: string;
  providerData?: Record<string, unknown>;
  /** Static headers sent on every upstream request (e.g. a plan/auth-tracking header a custom endpoint requires). */
  headers?: Record<string, string>;
  models: LocalProviderModel[];
}

export interface FavoriteModel {
  providerId: string;
  modelId: string;
}

export interface PoolCapabilityReceipt {
  member: FavoriteModel;
  /** Hash of account + endpoint + model; stale receipts never match a new config. */
  endpointRevision: string;
  verifiedAt: number;
  expiresAt: number;
  targets: ('codex' | 'claude' | 'antigravity' | 'core')[];
  tools: boolean;
  maxOutputTokens: number;
  contextWindow: number;
  /** Where the window came from: measured, probed, or provider-reported. */
  contextSource: 'attested' | 'observed' | 'provider';
  reasoningAccounting: 'inside-output' | 'separate';
  /** Diagnostic only. Auto never depends on a named default rung. */
  defaultEffort?: string;
  effortLevels: string[];
  billingSafe: boolean;
}

export interface FreePoolPreferences {
  /** Opt in to adding Relay Free Pool alongside normal launch models. */
  enabled?: boolean;
  members: FavoriteModel[];
  effort: 'auto' | 'low' | 'medium' | 'high';
  receipts: PoolCapabilityReceipt[];
}

export interface UserPreferences {
  lastBackend?: 'zen' | 'go';
  lastModel?: string;
  lastProvider?: string;
  lastCodexProvider?: string;
  lastCodexModel?: string;
  codexAppThreadUnloadDelaySecs?: number;
  lastGeminiProvider?: string;
  lastGeminiModel?: string;
  /** Last Antigravity provider/model launched, used to preselect pickers. */
  lastAntigravityProvider?: string;
  lastAntigravityModel?: string;
  /** Last Gemini auth tier observed in Antigravity gateway traffic (policy guardrail). */
  antigravityAuthTier?: string;
  antigravityAuthProject?: string;
  /** Last model used by the Claude Desktop app, kept separate from Codex tools. */
  lastClaudeAppProvider?: string;
  lastClaudeAppModel?: string;
  /** Last interactive answer for keeping native Anthropic models in Claude Code. */
  lastClaudeTransparentMode?: boolean;
  recentModelsByProvider?: Record<string, string[]>;
  favoriteModels?: FavoriteModel[];
  freePool?: FreePoolPreferences;
  /** Independent, initially empty list containing at most one Codex Sub-agent model. */
  codexSubagentModels?: FavoriteModel[];
  appPathOverrides?: Record<string, string>;
  recentLaunchFolders?: string[];
  /** Opt-in: also trust the operating system's certificate store (corporate/VPN endpoints). */
  trustSystemCertificates?: boolean;
  server?: {
    savedPassword?: string;
    /** Provider ids exposed by `relay-ai server` (zen, go, or local OpenCode provider ids). */
    exposedProviders?: string[];
    /** Reverse gateway ids for Claude Desktop / Cowork model discovery. */
    maskGatewayIds?: boolean;
    /** Expose only models saved via `relay-ai models`. */
    favoritesOnly?: boolean;
    /** Expose only verified-free or free-provider-access models. */
    freeModelsOnly?: boolean;
    /** Saved listen mode for one-step `relay-ai server --quick` launches. */
    listenMode?: 'local' | 'network';
    /** Automatically start API Gateway (port 17645) when relay-ai boots. */
    autostart?: boolean;
  };
}

export interface ParsedArgs {
  command: StarterCommand;
  showHelp: boolean;
  showVersion: boolean;
  dryRun: boolean;
  setup: boolean;
  trace: boolean;
  /** Keep Claude Code's native Anthropic login while adding allowlisted Relay models. */
  httpProxy?: boolean;
  vertex: boolean;
  claudeArgs: string[];
  /** relay-ai boot provider (claude/codex); not passed to child CLI */
  launchProvider?: string;
  /** relay-ai boot model (claude/codex); not passed to child CLI */
  launchModel?: string;
  /** Approve a fully specified Codex App launch without interactive prompts. */
  assumeYes?: boolean;
  /** Print comprehensive AI agent reference (relay-ai --ai) */
  showAi?: boolean;
  /** Install --ai SKILL.md to agent skill directories */
  aiInstall?: boolean;
  /** Reinstall skill even when version already matches */
  aiInstallForce?: boolean;
  /** Manage the AGY-specific favorites list instead of global favorites. */
  favoritesAgy?: boolean;
  /** Which model catalog the models command manages. */
  modelCatalogScope?: 'global' | 'codex-subagents';
  /** Whether Codex should expose native models beside Relay routes for this launch. */
  codexLaunchMode?: 'mixed' | 'relay-only';
  /** One launch only. The separate setter saves or clears the preference and exits. */
  codexAppThreadUnloadDelaySecs?: number;
  setCodexAppThreadUnloadDelaySecs?: number | 'default';
  /** The retired --codex-usage-unlock flag was passed: accepted, but only prints a notice. */
  codexUsageUnlock?: boolean;
  /** Launch the shared free-model pool instead of a concrete model. */
  pool?: boolean;
  /** Launch the shared free-model pool instead of a concrete model (Codex CLI alias). */
  codexPool?: boolean;
  /** Launch the shared free-model pool through Claude Code (Claude CLI alias). */
  claudePool?: boolean;
  /** Start `relay-ai server` from saved/default settings without prompts. */
  serverQuick?: boolean;
  /** One-run listen override for `relay-ai server`. */
  serverListenMode?: 'local' | 'network';
  /** Use existing Antigravity IDE profile instead of isolated relay profile. */
  useExistingProfile?: boolean;
  /** Restore modified existing profile after crash or interruption. */
  restore?: boolean;
  /** One-run provider exposure mode for `relay-ai server`. */
  serverProvidersMode?: 'all' | 'favorites' | 'specific';
  /** One-run provider ids when serverProvidersMode is `specific`. */
  serverProviderIds?: string[];
  /** One-run free/free-access model filter override. */
  serverFreeOnly?: boolean;
  /** One-run discovery id masking override. */
  serverMaskGatewayIds?: boolean;
  /** One-run network password for `relay-ai server`. */
  serverPassword?: string;
  uiServerMode?: boolean;
  /** UI command action: start the UI or stop an existing running UI server. */
  uiAction?: 'start' | 'stop';
  /** Internal: detached UI started by a tool launch (no browser, no prompts). */
  uiBackground?: boolean;
  error?: string;
}

export interface ConflictInfo {
  name: string;
  value: string;
}
