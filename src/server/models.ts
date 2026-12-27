// src/server/models.ts
import { resolveContextWindow } from '../context-window.js';
import { hasOneMContextSuffix, stripOneMContextSuffix } from '../context-model-id.js';
import { aliasModelId } from '../proxy.js';
import { maskGatewayModelId } from './vendor-mask.js';
import type { FreeStatus } from '../free-models.js';
import {
  claudeModelFamily,
  type SubagentModelRouting,
} from '../subagent-model-routing.js';

export interface GatewayModelOptions {
  maskGatewayIds?: boolean;
  longContextDisplay?: 'variants' | 'single-1m';
}

export type ServerModelFormat = 'anthropic' | 'openai' | 'cloud-code' | 'unsupported';
export type ServerBackendId = 'zen' | 'go';
export type ServerModelSource = ServerBackendId | 'vertex' | (string & {});

export interface ServerModelInfo {
  id: string;
  name: string;
  isFree: boolean;
  freeStatus?: FreeStatus;
  brand: string;
  sourceBackend: ServerModelSource;
  modelFormat: ServerModelFormat;
  /** Wire id sent to the upstream API; may differ from catalog id. */
  upstreamModelId?: string;
  cost?: {
    input: number;
    output: number;
    cache_read?: number;
    cache_write?: number;
  };
  baseUrl?: string;        // anthropic-format: direct Anthropic-protocol URL (without /v1)
  completionsUrl?: string; // openai-format: full chat completions endpoint URL
  npm?: string;            // OpenCode api.npm — openai-format models route through the SDK adapter
  apiBaseUrl?: string;     // base URL for openai-compatible / openrouter SDK providers
  apiKey?: string;         // model-specific API key; overrides server-level apiKey if set; never returned in API responses
  authType?: 'api' | 'oauth' | 'none';
  oauthAccountId?: string;
  supportedParameters?: string[];
  reasoning?: boolean;
  interleavedReasoningField?: string;
  reasoningEffortLevels?: string[];
  reasoningEffortConflict?: boolean;
  /** Backend capability: model requires the Responses-Lite request shape (x-openai-internal-codex-responses-lite). */
  useResponsesLite?: boolean;
  /** Backend capability: model must use the WebSocket Responses transport instead of HTTP. */
  preferWebSockets?: boolean;
  /** Fallback reasoning effort when the client omits output_config.effort. */
  defaultEffort?: string;
  /** Effort forced on every request, for effort-variant catalog entries. */
  fixedEffort?: string;
  contextWindow?: number;
  /** Picker label for gateway aliases, e.g. "OpenCode Go" or local provider name. */
  providerLabel?: string;
  /** Provider id for filtering: `zen`, `go`, or a local OpenCode provider id. */
  providerId?: string;
  /** Static headers sent on every upstream request (e.g. a plan/auth-tracking header a custom endpoint requires). */
  headers?: Record<string, string>;
  /** OAuth provider identity data (e.g. Claude Code's cliUserID/accountUUID) needed to fingerprint requests. */
  providerData?: Record<string, unknown>;
}

export interface ModelCatalog {
  get: (id: string) => ServerModelInfo | undefined;
  list: () => ServerModelInfo[];
}

const CREATED_AT_ISO = '2025-01-01T00:00:00Z';
const CREATED_AT_UNIX = 1735689600;

export function formatAnthropicModelEntry(
  id: string,
  displayName: string,
  contextWindow?: number,
  options?: { supportsOneM?: boolean },
) {
  const maxInput = resolveContextWindow(id, contextWindow);
  return {
    id,
    type: 'model' as const,
    display_name: displayName,
    created_at: CREATED_AT_ISO,
    context_window: maxInput,
    max_input_tokens: maxInput,
    ...(options?.supportsOneM !== undefined ? { supports_1m: options.supportsOneM } : {}),
  };
}

export function createModelCatalog(models: ServerModelInfo[]): ModelCatalog {
  const byId = new Map<string, ServerModelInfo>();
  const collisions = openAiIdCollisions(models);
  for (const model of models) {
    if (!byId.has(model.id)) byId.set(model.id, model); // bare id: first-wins on collision
    const scopedId = openAiExposedId(model, collisions);
    if (scopedId !== model.id) byId.set(scopedId, model);
  }

  return {
    get: (id: string) => byId.get(id),
    list: () => [...models],
  };
}

export interface ModelDisplayEntry {
  id: string;
  name: string;
  contextWindow?: number;
  supportsOneM?: boolean;
}

export function formatAnthropicModelList(entries: ModelDisplayEntry[]) {
  return {
    data: entries.map(entry => formatAnthropicModelEntry(
      entry.id,
      entry.name,
      entry.contextWindow,
      { supportsOneM: entry.supportsOneM },
    )),
    has_more: false,
    first_id: entries[0]?.id ?? null,
    last_id: entries.at(-1)?.id ?? null,
  };
}

export function formatAnthropicModels(models: ServerModelInfo[]) {
  return formatAnthropicModelList(
    models.map(model => ({ id: model.id, name: model.name, contextWindow: model.contextWindow })),
  );
}

export function gatewayProviderLabel(model: ServerModelInfo): string {
  return model.providerLabel ?? (model.sourceBackend === 'go' ? 'OpenCode Go' : 'OpenCode Zen');
}

/** Stable slug for gateway alias ids — provider id when set, else zen/go backend id. */
export function gatewayProviderId(model: ServerModelInfo): string {
  return model.providerId ?? model.sourceBackend;
}

/** Gateway-discovery-safe id — Claude clients only surface claude-* and anthropic-* ids. */
export function gatewayAliasId(model: ServerModelInfo): string {
  return aliasModelId(model.id, gatewayProviderId(model));
}

/** Build once per catalog snapshot, not once per row on every request. */
function indexModelIds(models: ServerModelInfo[], opts?: GatewayModelOptions) {
  const first = new Map<string, ServerModelInfo>();
  const collisions = new Set<string>();
  for (const model of models) {
    if (first.has(model.id)) collisions.add(model.id);
    else first.set(model.id, model);
  }
  // Reserve exact ids first. A bare 1M compatibility alias belongs to the
  // first eligible entry only when no account actually registered that id.
  if (opts?.longContextDisplay === 'single-1m') {
    for (const model of models) {
      if (!model.id.startsWith('claude-') && !hasOneMContextSuffix(model.id)) continue;
      if (!usesSingleOneMEntry(model, opts)) continue;
      const bare = stripOneMContextSuffix(model.id);
      if (!first.has(bare)) first.set(bare, model);
      const tagged = bare + '[1m]';
      if (bare.startsWith('claude-') && !first.has(tagged) && gatewayAliasId({ ...model, id: bare }) === bare) {
        first.set(tagged, model);
      }
    }
  }
  return { first, collisions };
}

/** Bare model ids that more than one exposed model shares (cross-provider collisions). */
export function openAiIdCollisions(models: ServerModelInfo[]): Set<string> {
  return indexModelIds(models).collisions;
}

/**
 * OpenAI-format model id: bare id when unique across all exposed models, else
 * `{providerId}/{id}` so `GET /openai/v1/models` never emits duplicate ids and
 * every provider's model remains individually addressable. Exact-string lookup
 * means ids that already contain a `/` (e.g. an OpenRouter-style id) are still
 * unambiguous once scoped — no parsing is required to resolve them back.
 */
export function openAiExposedId(model: ServerModelInfo, collisions: Set<string>): string {
  return collisions.has(model.id) ? `${gatewayProviderId(model)}/${model.id}` : model.id;
}

export function exposedGatewayAliasId(model: ServerModelInfo, opts?: GatewayModelOptions): string {
  const singleOneM = usesSingleOneMEntry(model, opts);
  const alias = gatewayAliasId(singleOneM
    ? { ...model, id: stripOneMContextSuffix(model.id) }
    : model);
  const exposed = opts?.maskGatewayIds ? maskGatewayModelId(alias) : alias;
  return singleOneM ? `${stripOneMContextSuffix(exposed)}[1m]` : exposed;
}

export interface GatewayModelIdentity {
  publicId: string;
  compatibilityIds: string[];
}

/**
 * Public and compatibility ids for one gateway model. These are the same keys
 * registered by createGatewayModelCatalog, including collision and 1M aliases.
 */
export function gatewayModelIdentity(
  model: ServerModelInfo,
  models: ServerModelInfo[],
  opts?: GatewayModelOptions,
): GatewayModelIdentity {
  return indexedIdentity(model, indexModelIds(models, opts), opts, !models.includes(model));
}

function indexedIdentity(
  model: ServerModelInfo, { first, collisions }: ReturnType<typeof indexModelIds>,
  opts?: GatewayModelOptions, standalone = false,
): GatewayModelIdentity {
  const ids: string[] = [];
  if (standalone || first.get(model.id) === model) ids.push(model.id);

  const scopedId = openAiExposedId(model, collisions);
  if (scopedId !== model.id) ids.push(scopedId);

  const publicId = exposedGatewayAliasId(model, opts);
  if (publicId !== model.id) ids.push(publicId);

  const singleOneM = usesSingleOneMEntry(model, opts);
  const bare = singleOneM ? stripOneMContextSuffix(model.id) : model.id;
  if (singleOneM) {
    const bareModel = { ...model, id: bare };
    const rawBareAlias = gatewayAliasId(bareModel);
    const exposedBareAlias = opts?.maskGatewayIds
      ? maskGatewayModelId(rawBareAlias)
      : rawBareAlias;
    ids.push(
      bare,
      rawBareAlias,
      `${rawBareAlias}[1m]`,
      exposedBareAlias,
      `${exposedBareAlias}[1m]`,
    );
  }

  if (opts?.maskGatewayIds) {
    const rawAlias = gatewayAliasId(singleOneM
      ? { ...model, id: bare }
      : model);
    if (rawAlias !== publicId) ids.push(rawAlias);
  }

  const compatible = new Set(ids);
  if (singleOneM && !standalone) {
    // For an unscoped Claude route the raw and exposed aliases can also be bare.
    if (first.get(bare) !== model) compatible.delete(bare);
    if (bare.startsWith('claude-') && first.get(bare + '[1m]') !== model) compatible.delete(bare + '[1m]');
  }
  return { publicId, compatibilityIds: [...compatible] };
}

export function buildServerSubagentModelRouting(
  models: ServerModelInfo[],
  parentModel: ServerModelInfo,
  opts?: GatewayModelOptions,
): SubagentModelRouting {
  const index = indexModelIds(models, opts);

  return {
    parentModelId: exposedGatewayAliasId(parentModel, opts),
    models: models.map(model => {
      const { publicId, compatibilityIds } = indexedIdentity(model, index, opts);
      return {
        id: publicId,
        compatibilityIds,
        displayName: gatewayDisplayName(model, opts),
        family: model.modelFormat === 'anthropic'
          ? claudeModelFamily(model.upstreamModelId ?? model.id)
          : undefined,
      };
    }),
  };
}

/** Readable picker label — discovery ids may be masked; names stay real. */
export function gatewayDisplayName(model: ServerModelInfo, opts?: GatewayModelOptions): string {
  const name = opts?.maskGatewayIds
    ? `${model.name} (${gatewayProviderLabel(model)})`
    : model.name;
  return usesSingleOneMEntry(model, opts) && !/\b1m$/i.test(name)
    ? `${name} 1M`
    : name;
}

export function formatGatewayAnthropicModels(models: ServerModelInfo[], opts?: GatewayModelOptions) {
  return formatAnthropicModelList(
    models.map(model => ({
      id: exposedGatewayAliasId(model, opts),
      name: gatewayDisplayName(model, opts),
      contextWindow: model.contextWindow,
      supportsOneM: usesSingleOneMEntry(model, opts) ? false : undefined,
    })),
  );
}

function usesSingleOneMEntry(model: ServerModelInfo, opts?: GatewayModelOptions): boolean {
  return opts?.longContextDisplay === 'single-1m'
    && resolveContextWindow(stripOneMContextSuffix(model.id), model.contextWindow) >= 1_000_000;
}

/** Catalog with alias → model lookup for gateway clients (Claude Desktop, Claude Code). */
export function createGatewayModelCatalog(models: ServerModelInfo[], opts?: GatewayModelOptions): ModelCatalog {
  const byId = new Map<string, ServerModelInfo>();
  const index = indexModelIds(models, opts);
  for (const model of models) {
    const identity = indexedIdentity(model, index, opts);
    for (const compatibleId of identity.compatibilityIds) {
      byId.set(compatibleId, model);
    }
  }

  return {
    get: (id: string) => byId.get(id),
    list: () => [...models],
  };
}

/** Model id to send upstream (OpenCode / provider API), not the gateway alias. */
export function upstreamModelId(model: ServerModelInfo): string {
  const id = model.upstreamModelId ?? model.id;
  // Claude Code uses a [1m] suffix for 1M context with third-party APIs; Vertex ids omit it.
  return id.replace(/\[1m\]$/i, '');
}

export interface ModelCatalogRow {
  name: string;
  anthropicId: string;
  openaiId: string;
}

/**
 * Dedupe by (name, anthropicId, openaiId) — same model can appear twice in a provider's raw list.
 * Pass `collisions` when `models` is a subset (e.g. one provider's group) of a larger exposed
 * catalog — collisions must be computed across the *full* catalog, not just this subset, or a
 * cross-provider id clash (the whole reason to scope it) will never be detected.
 */
export function buildDedupedModelRows(
  models: ServerModelInfo[],
  opts?: GatewayModelOptions,
  collisions: Set<string> = openAiIdCollisions(models),
): ModelCatalogRow[] {
  const seen = new Set<string>();
  const rows: ModelCatalogRow[] = [];
  for (const model of [...models].sort((a, b) => a.name.localeCompare(b.name))) {
    const row: ModelCatalogRow = {
      name: model.name,
      anthropicId: exposedGatewayAliasId(model, opts),
      openaiId: openAiExposedId(model, collisions),
    };
    const key = `${row.name}\u0000${row.anthropicId}\u0000${row.openaiId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return rows;
}

export function supportsDirectOpenAIChatCompletions(model: ServerModelInfo): boolean {
  return model.modelFormat === 'openai'
    && (
      !!model.completionsUrl
      || model.sourceBackend === 'zen'
      || model.sourceBackend === 'go'
    );
}

export function formatOpenAIModels(models: ServerModelInfo[]) {
  const collisions = openAiIdCollisions(models);
  return {
    object: 'list',
    data: models.map(model => ({
      id: openAiExposedId(model, collisions),
      object: 'model',
      created: CREATED_AT_UNIX,
      owned_by: model.sourceBackend,
    })),
  };
}
