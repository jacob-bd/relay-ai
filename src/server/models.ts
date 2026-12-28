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
  const { first: byId } = indexModelIds(models);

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

/** Only the synthetic entries created by the API server and Claude Desktop
 * have this combination. A provider can also serve a model named after the pool. */
export function isPoolCatalogEntry(model: ServerModelInfo): boolean {
  return model.modelFormat === 'unsupported'
    && (model.providerId === 'relay-pool' || model.providerId === 'relay-free-pool');
}

/** Build once per catalog snapshot, not once per row on every request. */
function indexModelIds(models: ServerModelInfo[], opts?: GatewayModelOptions) {
  const first = new Map<string, ServerModelInfo>();
  const collisions = new Set<string>();
  for (const model of models) {
    if (first.has(model.id)) {
      collisions.add(model.id);
      // A documented pool id must never fall through to a paid account.
      if (!isPoolCatalogEntry(model)) continue;
    }
    first.set(model.id, model);
  }
  // A literal "provider/model" can already be registered by a different
  // provider. Reserve the OpenAI spellings before deriving gateway aliases.
  if (collisions.size) {
    for (const model of models) {
      if (collisions.has(model.id)) first.set(openAiExposedId(model, collisions, first), model);
    }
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
      if (first.get(bare) === model && bare.startsWith('claude-') && !first.has(tagged)
          && gatewayAliasId({ ...model, id: bare }) === bare) {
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
export function openAiExposedId(
  model: ServerModelInfo, collisions: Set<string>, owners?: ReadonlyMap<string, ServerModelInfo>,
): string {
  if (!collisions.has(model.id)) return model.id;
  const prefix = gatewayProviderId(model) + '/';
  let id = prefix + model.id;
  while (isOtherRoute(owners?.get(id), model)) id = prefix + id;
  return id;
}

function isOtherRoute(owner: ServerModelInfo | undefined, model: ServerModelInfo): boolean {
  return !!owner && owner !== model && (owner.id !== model.id || gatewayProviderId(owner) !== gatewayProviderId(model)
    || isPoolCatalogEntry(owner) !== isPoolCatalogEntry(model));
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
  const index = indexGatewayModels(models, opts);
  // A standalone model may be a preview, not one of the registered objects.
  return index.identities.get(model) ?? assignIdentity(model, new Map(), index.collisions, opts);
}

/** Assign aliases once across all providers, before grouping or sorting the rows. */
export function indexGatewayModels(models: ServerModelInfo[], opts?: GatewayModelOptions) {
  const { first, collisions } = indexModelIds(models, opts);
  const identities = new Map<ServerModelInfo, GatewayModelIdentity>();
  for (const model of models) {
    identities.set(model, assignIdentity(model, first, collisions, opts));
  }
  return { identities, collisions, byId: first };
}

function assignIdentity(
  model: ServerModelInfo, owners: Map<string, ServerModelInfo>, collisions: Set<string>, opts?: GatewayModelOptions,
): GatewayModelIdentity {
  let suffix = usesSingleOneMEntry(model, opts) ? '[1m]' : '';
  // The default server may already advertise a literal suffix. Masked
  // provider aliases reverse the whole model name, so keep their spelling.
  if (!suffix && hasOneMContextSuffix(model.id) && (!opts?.maskGatewayIds || gatewayAliasId(model) === model.id)) {
    suffix = model.id.slice(-4);
  }
  const bare = suffix ? stripOneMContextSuffix(model.id) : model.id;
  const provider = gatewayProviderId(model);
  const taken = (id: string) => isOtherRoute(owners.get(id), model);

  // Claude may drop [1m] on a child request. Both spellings of an advertised
  // alias must reach the same account, even when a literal id looks like an alias.
  for (let attempt = 0; ; attempt++) {
    const slug = attempt < 2 ? provider : provider + '-scope-' + attempt;
    const raw = aliasModelId(bare, slug, attempt > 0);
    const exposed = opts?.maskGatewayIds ? maskGatewayModelId(raw) : raw;
    const publicId = exposed + suffix;
    const aliases = suffix ? [raw, raw + suffix, exposed, publicId] : [raw, exposed];
    if (aliases.some(taken)) continue;

    const ids = new Set([model.id, openAiExposedId(model, collisions, owners), publicId]);
    if (suffix) {
      ids.add(bare);
      if (owners.get(bare + suffix) === model) ids.add(bare + suffix);
    }
    for (const id of aliases) ids.add(id);
    const compatibilityIds = [...ids].filter(id => !taken(id));
    for (const id of compatibilityIds) owners.set(id, model);
    return { publicId, compatibilityIds };
  }
}

export function buildServerSubagentModelRouting(
  models: ServerModelInfo[],
  parentModel: ServerModelInfo,
  opts?: GatewayModelOptions,
): SubagentModelRouting {
  const { identities, collisions } = indexGatewayModels(models, opts);
  const parent = identities.get(parentModel) ?? assignIdentity(parentModel, new Map(), collisions, opts);
  return {
    parentModelId: parent.publicId,
    models: models.map(model => {
      const { publicId, compatibilityIds } = identities.get(model)!;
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
  const { identities } = indexGatewayModels(models, opts);
  return formatAnthropicModelList(
    models.map(model => ({
      id: identities.get(model)!.publicId,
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
  const { byId } = indexGatewayModels(models, opts);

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
 * Keep one row per (name, anthropicId, openaiId). Grouped views must supply the
 * full index so all groups use the same aliases. An OpenAI collision set alone
 * is also accepted for callers that only know which bare IDs are shared.
 */
export function buildDedupedModelRows(
  models: ServerModelInfo[],
  opts?: GatewayModelOptions,
  catalog?: Set<string> | ReturnType<typeof indexGatewayModels>,
): ModelCatalogRow[] {
  const index = !catalog || catalog instanceof Set ? indexGatewayModels(models, opts) : catalog;
  const collisions = catalog instanceof Set ? catalog : index.collisions;
  const seen = new Set<string>();
  const rows: ModelCatalogRow[] = [];
  for (const model of [...models].sort((a, b) => a.name.localeCompare(b.name))) {
    const row: ModelCatalogRow = {
      name: model.name,
      anthropicId: index.identities.get(model)!.publicId,
      openaiId: openAiExposedId(model, collisions, index.byId),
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
  const { first, collisions } = indexModelIds(models);
  return {
    object: 'list',
    data: models.map(model => ({
      id: openAiExposedId(model, collisions, first),
      object: 'model',
      created: CREATED_AT_UNIX,
      owned_by: model.sourceBackend,
    })),
  };
}
