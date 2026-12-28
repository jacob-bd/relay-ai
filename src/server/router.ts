import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { isAuthorized } from './auth.js';
import { ModelCache } from '../session-cache.js';
import {
  formatGatewayAnthropicModels,
  formatOpenAIModels,
  buildServerSubagentModelRouting,
  gatewayDisplayName,
  isPoolCatalogEntry,
  supportsDirectOpenAIChatCompletions,
  type GatewayModelOptions,
  type ModelCatalog,
  type ServerBackendId,
  type ServerModelInfo,
  upstreamModelId,
} from './models.js';
import {
  translateOpenAiRequest,
  generateOpenAiResponse,
  streamOpenAiResponse,
  chatStreamError,
  type OpenAiRequest,
} from '../openai-adapter.js';
import { sendJson, readBody, responseAbortSignal } from '../http-utils.js';
import { ANTHROPIC_SSE_PING, GENERIC_SSE_KEEPALIVE, startPoolSseKeepalive } from '../pool/keepalive.js';
import { relayAnthropicMessages, routeTokenRefresh } from '../upstream-forward.js';
import { providerRefreshToken } from '../provider-runtime.js';
import { formatClineRuntimeCredential, isClinePassOAuth } from '../cline-pass.js';
import {
  injectClaudeCodeBillingSystemLine,
  injectClaudeIdentity,
  selectBetaFlags,
} from '../oauth/claude-identity.js';
import { writeSecureLogLine, resetTraceLog } from '../trace-log.js';
import type { LanguageModel } from 'ai';
import { createLanguageModel, isSdkMigratedNpm, maxToolsForNpm } from '../provider-factory.js';
import { anthropicErrorType, formatUpstreamError, upstreamHttpStatus } from '../codex/upstream-error.js';
import { estimateAnthropicInputTokens } from '../anthropic-endpoints.js';
import {
  translateRequest as sdkTranslateRequest,
  streamAnthropicResponse,
  generateAnthropicResponse,
  silenceSdkWarnings,
  anthropicEffortFromRequest,
  type AnthropicRequest,
} from '../sdk-adapter.js';
import {
  extractClaudeSessionId,
  SubagentRouteRegistry,
} from '../subagent-route-registry.js';
import {
  extractConversationId,
  openCodeGoHeaders,
} from '../opencode-session.js';
import { isProviderKind } from '../registry/provider-kind.js';
import { CLAUDE_POOL_MODEL_ID, type ClaudePoolRuntime } from '../pool/claude-runtime.js';

export interface ServerBackend {
  baseUrl: string;
}

export interface VertexServerConfig {
  project: string;
  location: string;
}

export interface ServerOptions {
  host: string;
  port: number;
  apiKey: string;
  serverPassword: string | null;
  catalog: ModelCatalog;
  backends: Record<ServerBackendId, ServerBackend>;
  gateway?: GatewayModelOptions;
  /**
   * Opt-in shared free pool. Only Claude Desktop sets this; `relay-ai server`
   * leaves it undefined so the synthetic pool model never appears there.
   */
  pool?: ServerPoolOptions;
  vertex?: VertexServerConfig;
  /** When set, append structured debug lines to this file path. */
  debugLogPath?: string;
}

export interface ServerPoolOptions {
  runtime: ClaudePoolRuntime;
  /** Discovery label for the synthetic pool entry. */
  displayName: string;
  /** Catalog id the gateway advertises. Defaults to Claude Desktop's id. */
  modelId?: string;
}

export interface ServerHandle {
  host: string;
  port: number;
  url: string;
  server: Server;
  close: () => Promise<void>;
}

type JsonBody = Record<string, any>;

type PLog = (msg: string | (() => string)) => void;

function makeServerLog(debugLogPath: string | undefined): PLog {
  if (!debugLogPath) return () => {};
  resetTraceLog(debugLogPath);
  return (msg) => writeSecureLogLine(debugLogPath, typeof msg === 'function' ? msg() : msg);
}

/** Catalog id for the synthetic pool model; Claude Desktop keeps its own id. */
function poolCatalogId(options: ServerOptions): string {
  return options.pool?.modelId ?? CLAUDE_POOL_MODEL_ID;
}

export async function startServer(options: ServerOptions): Promise<ServerHandle> {
  silenceSdkWarnings();
  const languageModelCache = new ModelCache();
  const plog = makeServerLog(options.debugLogPath);
  const subagentRouteRegistry = new SubagentRouteRegistry();

  const server = createServer((req, res) => {
    void routeRequest(req, res, options, languageModelCache, plog, subagentRouteRegistry);
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, options.host, () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Server did not bind to a TCP port');
  }

  let stopping: Promise<void> | undefined;
  return {
    host: options.host,
    port: address.port,
    url: `http://${options.host}:${address.port}`,
    server,
    close: () => stopping ??= new Promise<void>((resolve, reject) => {
      server.close(err => (err ? reject(err) : resolve()));
      // Explicit Stop must also cancel unfinished responses, which can otherwise
      // keep the close callback waiting on an upstream that never replies.
      server.closeAllConnections();
    }),
  };
}

async function routeRequest(
  req: IncomingMessage,
  res: ServerResponse,
  options: ServerOptions,
  modelCache: ModelCache,
  plog: PLog,
  subagentRouteRegistry: SubagentRouteRegistry,
): Promise<void> {
  try {
    const pathname = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`).pathname;
    plog(`${req.method} ${pathname}`);

    if (req.method === 'GET' && pathname === '/health') {
      sendJson(res, 200, { ok: true });
      return;
    }

    if (!isAuthorized(toRequest(req), options.serverPassword)) {
      sendJson(res, 401, { error: { message: 'Unauthorized' } });
      return;
    }

    if (req.method === 'GET' && pathname === '/models') {
      sendJson(res, 200, { models: options.catalog.list().map(({ apiKey: _apiKey, headers: _headers, ...rest }) => rest) });
      return;
    }

    if (req.method === 'GET' && pathname === '/anthropic/v1/models') {
      const models = options.catalog.list();
      const payload = formatGatewayAnthropicModels(models, options.gateway);
      // The masked-discovery display name appends the provider label; the pool is
      // a product name, so keep it exactly as configured.
      if (options.pool) {
        const poolIndex = models.findIndex(model => model.id === poolCatalogId(options) && isPoolCatalogEntry(model));
        if (poolIndex >= 0) payload.data[poolIndex]!.display_name = options.pool.displayName;
      }
      sendJson(res, 200, payload);
      return;
    }

    if (req.method === 'GET' && pathname === '/openai/v1/models') {
      sendJson(res, 200, formatOpenAIModels(options.catalog.list()));
      return;
    }

    if (req.method === 'POST' && pathname === '/anthropic/v1/messages') {
      await handleAnthropicMessages(req, res, options, modelCache, plog, subagentRouteRegistry);
      return;
    }

    if (req.method === 'POST' && pathname === '/openai/v1/chat/completions') {
      await handleOpenAIChatCompletions(req, res, options, modelCache, plog);
      return;
    }

    sendJson(res, 404, { error: { message: 'Not found' } });
  } catch (err) {
    sendJson(res, 500, { error: { message: err instanceof Error ? err.message : String(err) } });
  }
}

async function handleAnthropicMessages(
  req: IncomingMessage,
  res: ServerResponse,
  options: ServerOptions,
  modelCache: ModelCache,
  plog: PLog,
  subagentRouteRegistry: SubagentRouteRegistry,
): Promise<void> {
  let body = await readJson(req);
  if (!body) {
    sendJson(res, 400, { error: { message: 'Invalid JSON body' } });
    return;
  }

  const correlatedSubagent = subagentRouteRegistry.consume(req.headers, body);
  if (correlatedSubagent) body = correlatedSubagent.body;
  const requestedModelId = correlatedSubagent?.modelId ?? body.model;
  const model = lookupModel(res, options.catalog, requestedModelId);
  if (!model) {
    plog(`model not found: ${body.model}`);
    return;
  }

  if (options.pool && model.id === poolCatalogId(options) && isPoolCatalogEntry(model)) {
    // Resolve through the catalog first: Claude Desktop may send the masked,
    // scoped, or bare id. Only the resolved synthetic entry reaches the pool,
    // and a pool failure never falls through to a provider route.
    plog(`anthropic-messages pool=${model.id} stream=${body.stream === true}`);
    await serveAnthropicPool(req, res, options, body, plog);
    return;
  }

  plog(() => `anthropic-messages model=${body.model} format=${model.modelFormat} npm=${model.npm ?? 'none'} stream=${body.stream}`);

  if (model.modelFormat === 'anthropic') {
    if (model.baseUrl && !/^https?:\/\//i.test(model.baseUrl)) {
      sendJson(res, 400, { error: { message: `Invalid provider baseUrl: must be http:// or https://` } });
      return;
    }
    const messagesUrl = model.baseUrl
      ? `${model.baseUrl}/v1/messages`
      : `${backendFor(options, model).baseUrl}/v1/messages`;
    const apiKey = model.apiKey ?? options.apiKey;
    const betaHeaderRaw = req.headers['anthropic-beta'];
    const inboundBeta = Array.isArray(betaHeaderRaw) ? betaHeaderRaw.join(',') : betaHeaderRaw;
    const clientWantsStream = Boolean(body.stream);
    const forwardBody: Record<string, unknown> = { ...body, model: upstreamModelId(model) };
    const isOAuth = model.authType === 'oauth';
    const upstreamHeaders = openCodeGoHeaders(
      model.providerId ?? model.sourceBackend,
      model.baseUrl ?? messagesUrl,
      extractConversationId(req.headers, body),
      model.headers,
    ) ?? model.headers;

    let effectiveBeta = inboundBeta;
    let claudeCodeSessionId: string | undefined;
    if (isOAuth) {
      const seed = model.providerId ?? upstreamModelId(model);
      const identity = injectClaudeIdentity(forwardBody, model.providerData, seed);
      if (model.providerId && isProviderKind(model.providerId, 'claude-code')) injectClaudeCodeBillingSystemLine(forwardBody);
      claudeCodeSessionId = identity.sessionId;
      effectiveBeta = selectBetaFlags(forwardBody, upstreamModelId(model), inboundBeta);
    }

    const refreshToken = providerRefreshToken(model.providerId, model.authType);

    plog(() => `anthropic-passthrough → ${messagesUrl} oauth=${isOAuth} stream=${clientWantsStream}`);
    await relayAnthropicMessages(
      res, messagesUrl, forwardBody, apiKey, clientWantsStream, effectiveBeta,
      isOAuth ? 'oauth' : 'api',
      message => plog(message),
      claudeCodeSessionId,
      upstreamHeaders,
      routeTokenRefresh(model, refreshToken),
    );
    return;
  }

  if (model.modelFormat === 'openai') {
    if (!isSdkMigratedNpm(model.npm)) {
      sendJson(res, 400, { error: { message: `No SDK provider for model: ${model.id}` } });
      return;
    }
    const apiKey = model.apiKey ?? options.apiKey;
    const sessionId = extractClaudeSessionId(req.headers, body);
    const signal = responseAbortSignal(res);
    const languageModel = await getOrInitLanguageModel(
      modelCache,
      model,
      model.npm!,
      model.apiBaseUrl,
      apiKey,
      options.vertex,
      providerRefreshToken(model.providerId, model.authType),
      sessionId,
    );
    const npmMaxTools = maxToolsForNpm(model.npm);
    const toolCount = Array.isArray((body as Record<string, unknown>).tools) ? ((body as Record<string, unknown>).tools as unknown[]).length : 0;
    if (npmMaxTools !== undefined && toolCount > npmMaxTools) {
      plog(`tools truncated: ${toolCount} → ${npmMaxTools} (provider limit)`);
    }
    const subagentRouting = buildServerSubagentModelRouting(
      options.catalog.list(),
      model,
      options.gateway,
    );
    if (sessionId) {
      subagentRouting.registerSubagentRoute = modelId => (
        subagentRouteRegistry.register(sessionId, modelId)
      );
    }
    if (signal.aborted) return;
    const params = sdkTranslateRequest(body as unknown as AnthropicRequest, model.npm!, {
      defaultEffort: anthropicEffortFromRequest(body as AnthropicRequest) ? undefined : model.defaultEffort,
      fixedEffort: model.fixedEffort,
      openAiOAuth: model.npm === '@ai-sdk/openai' && model.authType === 'oauth',
      onDebug: plog,
      subagentRouting,
      reasoningMetadata: {
        providerId: model.providerId,
        apiBaseUrl: model.apiBaseUrl,
        supportedParameters: model.supportedParameters,
        reasoning: model.reasoning,
        interleavedReasoningField: model.interleavedReasoningField,
        reasoningEffortLevels: model.reasoningEffortLevels,
        reasoningEffortConflict: model.reasoningEffortConflict,
        upstreamModelId: upstreamModelId(model),
      },
      maxTools: npmMaxTools,
      ...(() => {
        const requestHeaders = openCodeGoHeaders(
          model.providerId ?? model.sourceBackend,
          model.apiBaseUrl ?? model.baseUrl,
          extractConversationId(req.headers, body),
          model.headers,
        );
        return requestHeaders ? { requestHeaders } : {};
      })(),
    });
    const clientWantsStream = Boolean(body.stream);
    params.abortSignal = signal;
    // Use the display name in the response model field when masking is on — Claude
    // Desktop shows the response model field in its status bar chip, so this surfaces
    // human-readable names ("Grok 4.3 (xAI)") instead of the reversed gateway IDs.
    const responseModelId = getResponseModelId(body.model, model, options);

    plog(() => `sdk npm=${model.npm} upstream=${upstreamModelId(model)} responseModel=${responseModelId} stream=${clientWantsStream}`);

    try {
      if (clientWantsStream) {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        });
        await streamAnthropicResponse(
          languageModel, params, responseModelId, chunk => res.write(chunk), plog,
          estimateAnthropicInputTokens(body),
        );
        res.end();
      } else {
        // ChatGPT's login backend rejects non-streaming requests (Claude Desktop's
        // startup probe is one): stream upstream and collect, as proxy.ts does.
        const anthropicResponse = await generateAnthropicResponse(
          languageModel,
          params,
          responseModelId,
          { forceStream: model.npm === '@ai-sdk/openai' && model.authType === 'oauth', log: plog },
        );
        sendJson(res, 200, anthropicResponse);
      }
    } catch (err) {
      const message = formatUpstreamError(err);
      plog(`sdk error npm=${model.npm} upstream=${upstreamModelId(model)}: ${message}`);
      if (!res.headersSent) {
        const status = upstreamHttpStatus(err, message);
        sendJson(res, status === 500 ? 502 : status, { error: { message } });
      } else if (!res.destroyed && !res.writableEnded) {
        // Flush any text held behind an uncommitted tool before the terminal error.
        const error = { type: anthropicErrorType(upstreamHttpStatus(err, message)), message: 'Upstream stream interrupted.' };
        res.end(`event: error\ndata: ${JSON.stringify({ type: 'error', error })}\n\n`);
      }
    }
    return;
  }

  sendJson(res, 400, { error: { message: `Unsupported model format: ${model.modelFormat}` } });
}

/**
 * Streams or collects one Relay Free Pool request. Dispatch, retries, cooldowns
 * and Anthropic SSE formatting all live in the shared Claude pool runtime; this
 * adapter only owns the HTTP response and the client-disconnect abort.
 */
async function serveAnthropicPool(
  req: IncomingMessage,
  res: ServerResponse,
  options: ServerOptions,
  body: JsonBody,
  plog: PLog,
): Promise<void> {
  const pool = options.pool;
  if (!pool) return;

  const signal = responseAbortSignal(res);
  const keepalive = body.stream === true
    ? startPoolSseKeepalive(res, { frame: ANTHROPIC_SSE_PING })
    : undefined;

  try {
    const sessionId = extractConversationId(req.headers, body);
    const result = await pool.runtime.serve(body, chunk => {
      keepalive?.stop();
      if (res.destroyed) throw new Error('Client disconnected');
      if (!res.headersSent) {
        res.writeHead(200, {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          Connection: 'keep-alive',
        });
      }
      res.write(chunk);
    }, signal, sessionId);
    keepalive?.stop();

    if (result.ok) {
      if (result.message) sendJson(res, 200, result.message);
      else res.end();
      return;
    }

    plog(`pool error status=${result.status} committed=${result.committed}: ${result.error.message}`);
    if (result.committed) {
      if (!res.writableEnded) res.end();
      return;
    }
    if (res.headersSent) {
      if (!res.destroyed && !res.writableEnded) {
        res.write(`event: error\ndata: ${JSON.stringify({ type: 'error', error: result.error })}\n\n`);
        res.end();
      }
      return;
    }
    if (!res.destroyed) {
      sendJson(res, result.status, { type: 'error', error: result.error });
    }
  } catch (error) {
    keepalive?.stop();
    const message = error instanceof Error ? error.message : String(error);
    plog(`pool failure: ${message}`);
    if (res.destroyed || res.writableEnded) return;
    if (!res.headersSent) {
      sendJson(res, 502, { type: 'error', error: { type: anthropicErrorType(502), message } });
    } else {
      res.write(`event: error\ndata: ${JSON.stringify({ type: 'error', error: { type: anthropicErrorType(502), message } })}\n\n`);
      res.end();
    }
  } finally {
    keepalive?.stop();
  }
}

/** Serves the synthetic pool id on the Chat Completions wire through the Core pool model. */
async function serveOpenAiPool(
  req: IncomingMessage,
  res: ServerResponse,
  options: ServerOptions,
  body: JsonBody,
  plog: PLog,
): Promise<void> {
  const pool = options.pool;
  if (!pool) return;
  const sessionId = extractConversationId(req.headers, body);
  const responseModelId = String(body.model ?? poolCatalogId(options));
  const isStream = body.stream === true;
  plog(() => `openai-chat-completions pool stream=${isStream}`);
  const signal = responseAbortSignal(res);
  const keepalive = isStream
    ? startPoolSseKeepalive(res, { frame: GENERIC_SSE_KEEPALIVE })
    : undefined;
  let contentCommitted = false;
  try {
    // Loaded lazily: the ordinary server catalog must not pull in Core transports.
    const [{ createRelayModel }, { RELAY_POOL_ROUTE_ID }] = await Promise.all([
      import('../core/model.js'),
      import('../core/pool-model.js'),
    ]);
    const languageModel = await createRelayModel(RELAY_POOL_ROUTE_ID, { sessionId, onDebug: plog });
    if (signal.aborted) return;
    const params = translateOpenAiRequest(body as unknown as OpenAiRequest);
    params.abortSignal = signal;
    if (isStream) {
      await streamOpenAiResponse(languageModel, params, responseModelId, chunk => {
        keepalive?.stop();
        contentCommitted = true;
        if (res.destroyed) throw new Error('Client disconnected');
        if (!res.headersSent) {
          res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
          });
        }
        res.write(chunk);
      }, plog);
      keepalive?.stop();
      if (!res.writableEnded) res.end();
    } else {
      const response = await generateOpenAiResponse(languageModel, params, responseModelId);
      sendJson(res, 200, response);
    }
  } catch (err) {
    keepalive?.stop();
    const message = formatUpstreamError(err);
    plog(`openai pool error: ${message}`);
    if (res.destroyed || res.writableEnded) return;
    if (!res.headersSent) {
      const status = upstreamHttpStatus(err, message);
      sendJson(res, status === 500 ? 502 : status, { error: { message } });
    } else if (!contentCommitted) {
      res.end(`data: ${JSON.stringify({ error: { message, type: 'server_error' } })}\n\ndata: [DONE]\n\n`);
    } else res.destroy(); // An interrupted Chat stream has no successful terminal event.
  } finally {
    keepalive?.stop();
  }
}

async function handleOpenAIChatCompletions(
  req: IncomingMessage,
  res: ServerResponse,
  options: ServerOptions,
  modelCache: ModelCache,
  plog: PLog,
): Promise<void> {
  const body = await readJson(req);
  if (!body) {
    sendJson(res, 400, { error: { message: 'Invalid JSON body' } });
    return;
  }

  plog(() => `openai-chat-completions raw body: ${JSON.stringify(body).slice(0, 6000)}`);
  // The raw-body dump above truncates at 6000 chars, and a large system prompt (e.g. Cursor's)
  // can consume that whole budget before the messages array is ever reached — hiding exactly the
  // structure needed to diagnose upstream "content field is a required field"-style rejections.
  // This summary is size-independent: it reports shape (role, content presence/type, tool call
  // count) for every message regardless of body size.
  plog(() => {
    const messages = Array.isArray((body as Record<string, unknown>).messages) ? (body as Record<string, unknown>).messages as unknown[] : [];
    const summary = messages.map((m, i) => {
      const msg = m as Record<string, unknown>;
      const contentType = msg.content === null ? 'null' : Array.isArray(msg.content) ? 'array' : typeof msg.content;
      let partShapes = '';
      if (Array.isArray(msg.content)) {
        partShapes = ' parts=[' + msg.content.map((p: unknown) => {
          const part = p as Record<string, unknown>;
          const keys = Object.keys(part).join(',');
          const textLen = typeof part.text === 'string' ? part.text.length : undefined;
          return `{type=${part.type} keys=${keys}${textLen !== undefined ? ` textLen=${textLen}` : ''}}`;
        }).join(',') + ']';
      }
      return `#${i} role=${msg.role} hasContent=${'content' in msg} contentType=${contentType} toolCalls=${Array.isArray(msg.tool_calls) ? msg.tool_calls.length : 0}${partShapes}`;
    });
    return `openai-chat-completions message shapes: [${summary.join(' | ')}]`;
  });

  const model = lookupModel(res, options.catalog, body.model);
  if (!model) return;

  if (options.pool && model.id === poolCatalogId(options) && isPoolCatalogEntry(model)) {
    // Relay Free Pool on the Chat Completions wire. The Core pool model already
    // owns per-member failover, cooldowns, tools and conversation pinning.
    await serveOpenAiPool(req, res, options, body, plog);
    return;
  }

  if (supportsDirectOpenAIChatCompletions(model)) {
    if (model.completionsUrl && !/^https?:\/\//i.test(model.completionsUrl)) {
      sendJson(res, 400, { error: { message: `Invalid provider completionsUrl: must be http:// or https://` } });
      return;
    }
    const completionsUrl = model.completionsUrl
      ? model.completionsUrl
      : `${backendFor(options, model).baseUrl}/v1/chat/completions`;
    const apiKey = model.apiKey ?? options.apiKey;
    // body.model is whatever the client sent (bare, scoped, or an alias) — rewrite to the
    // real upstream id before forwarding, or a scoped/alias id leaks to the upstream API.
    const forwardBody = { ...body, model: upstreamModelId(model) };
    const upstreamHeaders = openCodeGoHeaders(
      model.providerId ?? model.sourceBackend,
      model.completionsUrl ?? model.apiBaseUrl,
      extractConversationId(req.headers, body),
      model.headers,
    ) ?? model.headers;
    plog(() => `openai-direct-passthrough → ${completionsUrl} model=${forwardBody.model} stream=${Boolean(body.stream)}`);
    // Preserve OpenAI-specific fields (including developer and tool_choice)
    // verbatim while using the same WorkOS bearer as SDK-driven clients.
    const cline = isClinePassOAuth(model.providerId, model.authType);
    await relayAnthropicMessages(
      res, completionsUrl, forwardBody, apiKey, Boolean(body.stream), undefined,
      cline ? { bearer: key => formatClineRuntimeCredential(model.providerId, model.authType, key) } : undefined,
      message => plog(message), undefined, upstreamHeaders,
      cline ? routeTokenRefresh(model, providerRefreshToken(model.providerId, model.authType)) : undefined,
      undefined, 'chat',
    );
    return;
  }

  // SDK Translation Path
  const npm = model.npm || (model.modelFormat === 'anthropic' ? '@ai-sdk/anthropic' : undefined);
  if (!npm) {
    sendJson(res, 400, { error: { message: `No SDK provider for model: ${model.id}` } });
    return;
  }

  const apiKey = model.apiKey ?? options.apiKey;
  const baseURL = model.modelFormat === 'anthropic' ? model.baseUrl : model.apiBaseUrl;
  const conversationId = extractConversationId(req.headers, body);
  const signal = responseAbortSignal(res);
  const languageModel = await getOrInitLanguageModel(
    modelCache,
    model,
    npm,
    baseURL,
    apiKey,
    options.vertex,
    providerRefreshToken(model.providerId, model.authType),
    conversationId,
  );
  const requestHeaders = openCodeGoHeaders(
    model.providerId ?? model.sourceBackend,
    baseURL,
    conversationId,
    model.headers,
  );
  if (signal.aborted) return;
  const params = translateOpenAiRequest(body as unknown as OpenAiRequest, requestHeaders);
  params.abortSignal = signal;
  const clientWantsStream = Boolean(body.stream);
  const responseModelId = getResponseModelId(body.model, model, options);

  plog(() => `sdk-openai npm=${npm} upstream=${upstreamModelId(model)} responseModel=${responseModelId} stream=${clientWantsStream}`);

  try {
    if (clientWantsStream) {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        'Connection': 'keep-alive',
      });
      await streamOpenAiResponse(languageModel, params, responseModelId, chunk => res.write(chunk), plog);
      res.end();
    } else {
      const response = await generateOpenAiResponse(languageModel, params, responseModelId);
      sendJson(res, 200, response);
    }
  } catch (err) {
    const message = formatUpstreamError(err);
    plog(`sdk error npm=${model.npm} upstream=${upstreamModelId(model)}: ${message}`);
    if (!res.headersSent) {
      const status = upstreamHttpStatus(err, message);
      sendJson(res, status === 500 ? 502 : status, { error: { message } });
    } else if (!res.destroyed && !res.writableEnded) {
      chatStreamError(message, chunk => res.write(chunk)); // Never pass a broken reply off as finished.
      res.end();
    }
  }
}

function lookupModel(res: ServerResponse, catalog: ModelCatalog, modelId: unknown): ServerModelInfo | null {
  if (typeof modelId !== 'string') {
    sendJson(res, 400, { error: { message: 'Request body must include a model string' } });
    return null;
  }

  const model = catalog.get(modelId);
  if (!model) {
    sendJson(res, 400, { error: { message: `Unknown model: ${modelId}` } });
    return null;
  }

  return model;
}

function backendFor(options: ServerOptions, model: ServerModelInfo): ServerBackend {
  if (model.sourceBackend === 'vertex') {
    throw new Error(`Vertex models route through the SDK adapter, not cloud backends: ${model.id}`);
  }
  if (model.sourceBackend === 'zen') return options.backends.zen;
  if (model.sourceBackend === 'go') return options.backends.go;
  throw new Error(`Provider ${model.sourceBackend} is not a cloud backend — model must set baseUrl/completionsUrl`);
}

async function getOrInitLanguageModel(
  modelCache: ModelCache,
  model: ServerModelInfo,
  npm: string,
  baseURL: string | undefined,
  apiKey: string,
  vertex: VertexServerConfig | undefined,
  refreshToken?: () => Promise<string | null>,
  sessionId?: string,
): Promise<LanguageModel> {
  const cacheKey = [
    model.providerId ?? model.sourceBackend,
    model.id,
    upstreamModelId(model),
    npm,
    baseURL ?? '',
    sessionId ?? '',
  ].join('\x1f');
  const cache = sessionId ? modelCache.sessions : modelCache.routes;
  let languageModel = cache.get(cacheKey);
  if (!languageModel) {
    languageModel = await createLanguageModel({
      npm,
      modelId: upstreamModelId(model),
      apiKey,
      baseURL,
      providerId: model.providerId ?? model.sourceBackend,
      authType: model.authType,
      oauthAccountId: model.oauthAccountId,
      vertex,
      headers: model.headers,
      ...(sessionId ? { sessionId } : {}),
      refreshToken,
      onTokenRefreshed: refreshed => { model.apiKey = refreshed; },
      useResponsesLite: model.useResponsesLite,
      preferWebSockets: model.preferWebSockets,
    });
    cache.set(cacheKey, languageModel);
  }
  return languageModel;
}

function getResponseModelId(bodyModel: unknown, model: ServerModelInfo, options: ServerOptions): string {
  return options.gateway?.maskGatewayIds
    ? gatewayDisplayName(model, options.gateway)
    : (typeof bodyModel === 'string' ? bodyModel : model.id);
}

async function readJson(req: IncomingMessage): Promise<JsonBody | null> {
  try {
    const raw = await readBody(req);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return null;
  }
}

function toRequest(req: IncomingMessage): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) {
      for (const item of value) headers.append(name, sanitizeIncomingHeaderValue(item));
    } else if (value !== undefined) {
      headers.set(name, sanitizeIncomingHeaderValue(value));
    }
  }

  return new Request('http://localhost/', { headers });
}

/** HTTP headers cannot contain CR/LF — common when a multi-line secret is pasted into a client. */
function sanitizeIncomingHeaderValue(value: string): string {
  return value.replace(/\r?\n/g, ' ').trim();
}
