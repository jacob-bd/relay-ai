import { CLAUDE_POOL_MODEL_ID, type ClaudePoolRuntime } from './pool/claude-runtime.js';
import { ANTHROPIC_SSE_PING, startPoolSseKeepalive } from './pool/keepalive.js';
// src/proxy.ts — Local Anthropic-to-OpenAI translation proxy
// Adapted from cucoleadan/opencode-cowork-proxy (MIT)
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { appendFileSync, openSync, writeSync, closeSync } from 'node:fs';
import { readBody, extractApiKey, responseAbortSignal, sendJson } from './http-utils.js';
import { formatAnthropicModelEntry, formatAnthropicModelList } from './server/models.js';
import { anthropicMessagesEndpoint, anthropicModelsEndpoint, estimateAnthropicInputTokens } from './anthropic-endpoints.js';
import { claudeCodeClientModelId, routeLookupIds, stripOneMContextSuffix } from './context-model-id.js';
import {getProxyDebugLogPath, redactTraceLine, resetTraceLog, localTimestamp } from './trace-log.js';
import { fetchWithOAuthRetry, relayAnthropicMessages, routeTokenRefresh, UpstreamUnreachableError } from './upstream-forward.js';
import {
  CLAUDE_CODE_CLI_VERSION,
  injectClaudeCodeBillingSystemLine,
  injectClaudeIdentity,
  selectBetaFlags,
} from './oauth/claude-identity.js';
import { anthropicToCloudCode } from './antigravity/anthropic-to-cloudcode.js';
import { ANTIGRAVITY_USER_AGENT } from './oauth/antigravity-oauth.js';
import { streamCloudCodeToAnthropic, collectCloudCodeToAnthropic } from './antigravity/cloudcode-to-anthropic.js';
import { createLanguageModel, isSdkMigratedNpm, maxToolsForNpm } from './provider-factory.js';
import { randomUUID } from 'node:crypto';
import {
  translateRequest as sdkTranslateRequest,
  streamAnthropicResponse,
  generateAnthropicResponse,
  silenceSdkWarnings,
} from './sdk-adapter.js';
import { anthropicErrorType, upstreamHttpStatus } from './codex/upstream-error.js';
import {
  claudeModelFamily,
  type SubagentModelRouting,
} from './subagent-model-routing.js';
import {
  extractClaudeSessionId,
  SubagentRouteRegistry,
} from './subagent-route-registry.js';
import {
  extractConversationId,
  openCodeGoHeaders,
} from './opencode-session.js';
import { isProviderKind, providerKind } from './registry/provider-kind.js';

type ProxyLog = (message: string | (() => string)) => void;

function appendSecureLog(logPath: string, line: string): void {
  const redacted = redactTraceLine(line);
  try {
    const fd = openSync(logPath, 'a', 0o600);
    try {
      writeSync(fd, `${localTimestamp()} ${redacted}\n`);
    } finally {
      closeSync(fd);
    }
  } catch {
    try {
      appendFileSync(logPath, `${localTimestamp()} ${redacted}\n`);
    } catch { /* ignore */ }
  }
}

function makeProxyLog(debug: boolean, logPath?: string): ProxyLog {
  if (!debug) return () => {};
  const path = logPath ?? getProxyDebugLogPath();
  resetTraceLog(path);
  return (message) => {
    const line = typeof message === 'function' ? message() : message;
    appendSecureLog(path, line);
  };
}

// ── HTTP server ─────────────────────────────────────────────────────

function anthropicError(res: ServerResponse, status: number, message: string) {
  sendJson(res, status, {
    type: 'error',
    error: { type: anthropicErrorType(status), message },
  });
}

export interface ProxyHandle {
  port: number;
  token: string;
  close: () => void;
}

/**
 * A single entry in a proxy catalog.
 * aliasId: the id advertised in /v1/models (must start with 'claude-' or 'anthropic-')
 * realModelId: the actual model id sent to the upstream provider
 * upstreamUrl: full chat-completions URL (openai) or base URL without /v1 (anthropic)
 * apiKey: per-route upstream key. SDK routes may intentionally be empty for
 * anonymous free providers; passthrough and Cloud Code routes still require it.
 */
export interface ProxyRoute {
  aliasId: string;
  gatewayAliasId?: string;
  realModelId: string;
  displayName: string;
  upstreamUrl: string;
  apiKey: string;
  modelFormat: 'anthropic' | 'openai' | 'cloud-code';
  contextWindow?: number;
  npm?: string;      // OpenCode api.npm — when SDK-migrated, routes via the adapter
  baseURL?: string;  // base URL for openai-compatible / openrouter SDK providers
  providerId?: string;
  authType?: 'api' | 'oauth' | 'none';
  oauthAccountId?: string;
  providerData?: Record<string, unknown>;
  /** Called once on upstream HTTP 401 to get a refreshed OAuth token. Retry happens only if token differs from current apiKey. */
  refreshToken?: (rejectedToken?: string) => Promise<string | null>;
  supportedParameters?: string[];
  reasoning?: boolean;
  interleavedReasoningField?: string;
  reasoningEffortLevels?: string[];
  reasoningEffortConflict?: boolean;
  /** Backend capability: model requires the Responses-Lite request shape (x-openai-internal-codex-responses-lite). */
  useResponsesLite?: boolean;
  /** Backend capability: model must use the WebSocket Responses transport instead of HTTP. */
  preferWebSockets?: boolean;
  /** Static headers sent on every upstream request (e.g. a plan/auth-tracking header a custom endpoint requires). */
  headers?: Record<string, string>;
}

/**
 * Produce a gateway-discovery-safe alias for a model id.
 * Claude Code's gateway discovery only shows ids starting with 'claude' or 'anthropic'.
 * Unique claude-* ids stay bare. Other ids get an 'anthropic-{providerId}__' prefix.
 * Uses stable provider id (slug), not display name — renaming a provider does not break aliases.
 */
export function aliasModelId(realId: string, providerId: string, forceScoped = false): string {
  const sanitized = providerId.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  // Custom backends and these providers can serve the same claude-* IDs as
  // Anthropic. Scope them so the switcher keeps each account's route and key.
  // Numbered accounts also need their own alias, even for a direct subscription.
  const isNumberedAccount = providerKind(sanitized) !== sanitized;
  const sharesClaudeIds = sanitized.startsWith('custom-')
    || ['vertex-anthropic', 'aigrow', 'straitly', 'aiapi-network'].includes(sanitized);
  if (!forceScoped && realId.startsWith('claude-') && !sharesClaudeIds && !isNumberedAccount) return realId;
  return `anthropic-${sanitized}__${realId}`;
}

export function buildProxySubagentModelRouting(
  routes: ProxyRoute[],
  parentRoute: ProxyRoute,
): SubagentModelRouting {
  const publicId = (route: ProxyRoute) => route.gatewayAliasId ?? route.aliasId;
  return {
    parentModelId: publicId(parentRoute),
    models: routes.map(route => ({
      id: publicId(route),
      compatibilityIds: [...new Set([
        ...routeLookupIds(route.aliasId),
        ...(route.gatewayAliasId ? routeLookupIds(route.gatewayAliasId) : []),
      ])],
      displayName: route.displayName,
      family: route.modelFormat === 'anthropic'
        ? claudeModelFamily(route.realModelId)
        : undefined,
    })),
  };
}

/** Resolve catalog alias when Claude Code or legacy registry ids differ by prefix/suffix. */
function lookupRoute(byAlias: Map<string, ProxyRoute>, id: string): ProxyRoute | undefined {
  for (const key of routeLookupIds(id)) {
    const route = byAlias.get(key);
    if (route) return route;
  }
  return undefined;
}

/** Multi-model proxy: routes each request by body.model to the correct upstream. */
export function startProxyCatalog(
  routes: ProxyRoute[],
  defaultAliasId: string,
  debug = false,
  options: { pool?: { runtime: ClaudePoolRuntime; displayName: string; contextWindow: number } } = {},
): Promise<ProxyHandle> {
  const proxyToken = randomUUID();
  silenceSdkWarnings();

  if (routes.length === 0 && !options.pool) {
    return Promise.reject(new Error('Proxy catalog requires at least one route'));
  }

  const byAlias = new Map(routes.map(r => [r.aliasId, r]));
  const defaultRoute = byAlias.get(defaultAliasId) ?? routes[0]!;
  const subagentRouteRegistry = new SubagentRouteRegistry();

  const plog = makeProxyLog(debug);

  const onRejection = (reason: unknown) => {
    plog(() => `Unhandled Rejection: ${reason instanceof Error ? reason.stack || reason.message : String(reason)}`);
  };
  const onException = (error: Error) => {
    plog(() => `Uncaught Exception: ${error.stack || error.message}`);
  };
  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);

  const catalogEntries = routes.map(r => ({ id: r.aliasId, name: r.displayName, contextWindow: r.contextWindow }));
  if (options.pool) catalogEntries.push({
    id: CLAUDE_POOL_MODEL_ID, name: options.pool.displayName, contextWindow: options.pool.contextWindow,
  });
  const modelsPayload = JSON.stringify(formatAnthropicModelList(catalogEntries));

  const handleRequest = async (req: IncomingMessage, res: ServerResponse) => {
    plog(() => `${req.method} ${req.url}`);

    // HEAD / — health check ping from Claude Code
    if (req.method === 'HEAD') {
      res.writeHead(200);
      res.end();
      return;
    }

    // GET /v1/models — Claude Code validates the model on startup and populates /model picker
    const modelsEndpoint = req.method === 'GET' && anthropicModelsEndpoint(req.url);
    if (modelsEndpoint) {
      if (modelsEndpoint !== 'list') {
        const { id } = modelsEndpoint;
        if (options.pool && routeLookupIds(id).includes(CLAUDE_POOL_MODEL_ID)) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(formatAnthropicModelEntry(CLAUDE_POOL_MODEL_ID, options.pool.displayName, options.pool.contextWindow)));
          return;
        }
        const route = lookupRoute(byAlias, id);
        if (route) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(formatAnthropicModelEntry(route.aliasId, route.displayName, route.contextWindow)));
        } else {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: { type: 'not_found_error', message: `Model '${id}' not found` } }));
        }
      } else {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(modelsPayload);
      }
      return;
    }

    // POST /v1/messages — the main translation path (Claude Code appends ?beta=true or similar)
    const endpoint = req.method === 'POST' && anthropicMessagesEndpoint(req.url);
    if (endpoint) {
      const inboundKey = extractApiKey(req);
      if (inboundKey !== proxyToken) {
        anthropicError(res, 401, 'Invalid proxy token');
        return;
      }

      let anthropicBody: any;
      try {
        const raw = await readBody(req);
        anthropicBody = JSON.parse(raw);
      } catch {
        anthropicError(res, 400, 'Invalid JSON body');
        return;
      }

      if (!anthropicBody || typeof anthropicBody.model !== 'string') {
        anthropicError(res, 400, 'Request body must include a model string');
        return;
      }
      // Counting must not consume a pending subagent marker or spend provider quota.
      if (endpoint === 'count_tokens') {
        res.setHeader('x-relay-token-count-source', 'local-estimate');
        sendJson(res, 200, { input_tokens: estimateAnthropicInputTokens(anthropicBody) });
        return;
      }

      const correlatedSubagent = subagentRouteRegistry.consume(req.headers, anthropicBody);
      if (correlatedSubagent) anthropicBody = correlatedSubagent.body;
      const originalModel = anthropicBody.model;
      const clientWantsStream = Boolean(anthropicBody.stream);

      // Per-request route resolution: look up the alias, fall back to default
      if (options.pool && (originalModel === CLAUDE_POOL_MODEL_ID
        || routeLookupIds(String(originalModel)).includes(CLAUDE_POOL_MODEL_ID))) {
        const signal = responseAbortSignal(res);
        const keepalive = clientWantsStream
          ? startPoolSseKeepalive(res, { frame: ANTHROPIC_SSE_PING })
          : undefined;
        try {
          const sessionId = extractConversationId(req.headers, anthropicBody);
          const result = await options.pool.runtime.serve(anthropicBody, chunk => {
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
          }, signal, sessionId, line => plog(() => line));
          keepalive?.stop();
          if (result.ok) {
            if (result.message) sendJson(res, 200, result.message);
            else res.end();
          } else if (result.committed) {
            if (!res.writableEnded) res.end();
          } else if (res.headersSent) {
            // Keepalive already sent 200 SSE headers before all pool members failed:
            // emit a spec-compliant Anthropic SSE error event so the SDK surfaces it cleanly.
            if (!res.destroyed && !res.writableEnded) {
              res.write(`event: error\ndata: ${JSON.stringify({ type: 'error', error: result.error })}\n\n`);
              res.end();
            }
          } else {
            anthropicError(res, result.status, result.error.message);
          }
        } catch (error) {
          keepalive?.stop();
          const message = error instanceof Error ? error.message : String(error);
          if (!res.headersSent) anthropicError(res, 502, message);
          else if (!res.destroyed && !res.writableEnded) {
            res.write(`event: error\ndata: ${JSON.stringify({ type: 'error', error: { type: 'api_error', message } })}\n\n`);
            res.end();
          }
        } finally {
          keepalive?.stop();
        }
        return;
      }

      const correlatedRoute = correlatedSubagent
        ? routes.find(candidate => (
          (candidate.gatewayAliasId ?? candidate.aliasId) === correlatedSubagent.modelId
        ))
        : undefined;
      const route = correlatedRoute ?? lookupRoute(byAlias, originalModel) ?? defaultRoute;
      if (!route) {
        anthropicError(res, 404, 'Model not found');
        return;
      }
      const apiKey = route.apiKey;
      const upstreamUrl = route.upstreamUrl;

      plog(() =>
        `POST /v1/messages - alias=${originalModel} route=${route.realModelId} format=${route.modelFormat} key=${apiKey ? `len:${apiKey.length}` : 'MISSING'}`,
      );

      const usesSdkAdapter = isSdkMigratedNpm(route.npm);
      if (!apiKey && !usesSdkAdapter) {
        anthropicError(res, 401, 'Missing API key');
        return;
      }

      // ── Anthropic passthrough ───────────────────────────────────────
      // Forward raw Anthropic body (with real model id) directly to the upstream.
      // No translation needed — the upstream speaks Anthropic natively.
      if (route.modelFormat === 'anthropic') {
        const betaHeaderRaw = req.headers['anthropic-beta'];
        const inboundBeta = Array.isArray(betaHeaderRaw) ? betaHeaderRaw.join(',') : betaHeaderRaw;
        const forwardBody = { ...anthropicBody, model: route.realModelId };
        const targetUrl = `${upstreamUrl}/v1/messages`;
        const isOAuth = route.authType === 'oauth';
        const upstreamHeaders = openCodeGoHeaders(
          route.providerId,
          route.baseURL ?? upstreamUrl,
          extractConversationId(req.headers, anthropicBody),
          route.headers,
        ) ?? route.headers;

        let effectiveBeta = inboundBeta;
        let claudeCodeSessionId: string | undefined;
        if (isOAuth) {
          // Identity injection and beta selection for Claude Code OAuth.
          const seed = route.providerId ?? route.realModelId;
          const identity = injectClaudeIdentity(forwardBody, route.providerData, seed);
          if (route.providerId && isProviderKind(route.providerId, 'claude-code')) injectClaudeCodeBillingSystemLine(forwardBody);
          claudeCodeSessionId = identity.sessionId;
          effectiveBeta = selectBetaFlags(forwardBody, route.realModelId, inboundBeta);
          plog(() => `anthropic-oauth: model=${route.realModelId}, beta=${effectiveBeta}`);
          plog(() => `anthropic-oauth headers: user-agent=claude-cli/${CLAUDE_CODE_CLI_VERSION} x-app=cli session-header=${claudeCodeSessionId ? 'set' : 'missing'}`);
        } else {
          plog(() => `anthropic-passthrough: model=${route.realModelId}, stream=${clientWantsStream}`);
        }

        try {
          await relayAnthropicMessages(
            res, targetUrl, forwardBody, apiKey, clientWantsStream, effectiveBeta,
            isOAuth ? 'oauth' : 'api',
            message => plog(message),
            claudeCodeSessionId,
            upstreamHeaders,
            routeTokenRefresh(route, route.refreshToken),
            undefined,
            'retry-empty',
          );
        } catch (err) {
          const message = err instanceof UpstreamUnreachableError ? err.message : String(err);
          plog(() => `anthropic-passthrough error: ${message}`);
          anthropicError(res, 502, message);
        }
        return;
      }

      // ── SDK-backed providers (Vercel AI SDK) ────────────────────────
      // OpenCode-assigned npm packages route through the SDK, which owns wire
      // format, endpoint selection, and provider quirks.
      if (usesSdkAdapter) {
        const openAiOAuth = route.npm === '@ai-sdk/openai' && route.authType === 'oauth';
        const subagentRouting = buildProxySubagentModelRouting(routes, route);
        const sessionId = extractClaudeSessionId(req.headers, anthropicBody);
        const requestHeaders = openCodeGoHeaders(
          route.providerId,
          route.baseURL ?? upstreamUrl,
          extractConversationId(req.headers, anthropicBody),
          route.headers,
        );
        if (sessionId) {
          subagentRouting.registerSubagentRoute = modelId => (
            subagentRouteRegistry.register(sessionId, modelId)
          );
        }
        const params = sdkTranslateRequest(anthropicBody, route.npm!, {
          openAiOAuth,
          maxTools: maxToolsForNpm(route.npm),
          onDebug: (msg) => plog(() => msg),
          subagentRouting,
          ...(requestHeaders ? { requestHeaders } : {}),
          reasoningMetadata: {
            providerId: route.providerId,
            apiBaseUrl: route.baseURL,
            supportedParameters: route.supportedParameters,
            reasoning: route.reasoning,
            interleavedReasoningField: route.interleavedReasoningField,
            reasoningEffortLevels: route.reasoningEffortLevels,
            reasoningEffortConflict: route.reasoningEffortConflict,
            upstreamModelId: route.realModelId,
          },
        });
        params.abortSignal = responseAbortSignal(res);
        plog(() =>
          `sdk: npm=${route.npm} model=${route.realModelId}, stream=${clientWantsStream}, ` +
          `tools=${anthropicBody.tools?.length ?? 0}, msgs=${params.messages.length}`,
        );
        try {
          const model = await createLanguageModel({
            npm: route.npm!,
            modelId: route.realModelId,
            apiKey,
            baseURL: route.baseURL,
            providerId: route.providerId ?? route.aliasId,
            authType: route.authType,
            oauthAccountId: route.oauthAccountId,
            providerData: route.providerData,
            headers: route.headers,
            sessionId,
            refreshToken: route.refreshToken,
            onTokenRefreshed: refreshed => { route.apiKey = refreshed; },
            useResponsesLite: route.useResponsesLite,
            preferWebSockets: route.preferWebSockets,
            onDebug: (msg: string) => plog(() => msg),
          });
          if (params.abortSignal.aborted) return;
          if (clientWantsStream) {
            res.writeHead(200, {
              'Content-Type': 'text/event-stream',
              'Cache-Control': 'no-cache',
              'Connection': 'keep-alive',
            });
            await streamAnthropicResponse(
              model, params, originalModel, (c) => res.write(c), plog,
              estimateAnthropicInputTokens(anthropicBody),
            );
            res.end();
          } else {
            // ChatGPT's Codex backend (OpenAI OAuth) rejects non-streaming requests
            // outright ("Stream must be set to true"), so always stream internally
            // for it and collect the result, regardless of what the client asked for.
            const anthropicResponse = await generateAnthropicResponse(
              model, params, originalModel, { forceStream: openAiOAuth, log: plog },
            );
            sendJson(res, 200, anthropicResponse);
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const body = err && typeof err === 'object' && 'responseBody' in err
            ? (err as { responseBody?: string }).responseBody
            : undefined;
          plog(() => `sdk error: ${message}${body ? ` — body: ${body}` : ''}`);
          if (!res.headersSent) {
            const status = upstreamHttpStatus(err, message);
            anthropicError(res, status === 500 ? 502 : status, message);
          } else {
            const errorType = anthropicErrorType(upstreamHttpStatus(err, message));
            res.write(`event: error\ndata: ${JSON.stringify({ type: 'error', error: { type: errorType, message } })}\n\n`);
            res.end();
          }
        }
        return;
      }

      // ── Cloud Code Assist ─────────────────────────────────────────────
      if (route.modelFormat === 'cloud-code') {
        const projectId = (route.providerData?.projectId as string | undefined) ?? '';
        if (!projectId) {
          anthropicError(res, 500, 'Antigravity provider missing projectId — re-authenticate with relay-ai providers auth antigravity');
          return;
        }
        const envelope = anthropicToCloudCode(anthropicBody, route.realModelId, projectId);
        const toolsDisabled = anthropicBody.tool_choice?.type === 'none';
        const cloudContents = (envelope.request.contents as Array<{ role?: string; parts?: unknown[] }> | undefined) ?? [];
        const cloudToolResults = cloudContents.reduce((count, msg) => (
          count + ((msg.parts ?? []) as Array<Record<string, unknown>>).filter(p => p.functionResponse).length
        ), 0);
        const cloudToolCalls = cloudContents.reduce((count, msg) => (
          count + ((msg.parts ?? []) as Array<Record<string, unknown>>).filter(p => p.functionCall).length
        ), 0);
        const cloudTools = (envelope.request.tools as unknown[] | undefined)?.length ?? 0;
        const cloudMaxOutput = (envelope.request.generationConfig as Record<string, unknown> | undefined)?.maxOutputTokens;
        const baseUrl = upstreamUrl.replace(/\/+$/, '');
        const cloudCodeUrl = `${baseUrl}/v1internal:streamGenerateContent?alt=sse`;
        plog(() => `cloud-code: model=${route.realModelId}, project=${projectId.slice(0, 8)}… msgs=${cloudContents.length} toolCalls=${cloudToolCalls} toolResults=${cloudToolResults} tools=${cloudTools} maxOutput=${cloudMaxOutput ?? 'unset'} stream=${clientWantsStream}`);
        const signal = responseAbortSignal(res);
        const fetchCloudCode = (token: string) =>
          fetch(cloudCodeUrl, {
            signal,
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              'User-Agent': ANTIGRAVITY_USER_AGENT,
            },
            body: JSON.stringify(envelope),
          });

        try {
          const { response: upstream } = await fetchWithOAuthRetry(
            apiKey, fetchCloudCode, routeTokenRefresh(route, route.refreshToken), signal,
          );

          if (!upstream.ok) {
            const errBody = await upstream.text();
            plog(() => `cloud-code error ${upstream.status}: ${errBody}`);
            anthropicError(res, upstream.status >= 500 ? 502 : upstream.status, errBody);
            return;
          }
          if (clientWantsStream) {
            await streamCloudCodeToAnthropic(res, upstream, route.realModelId, signal, plog, toolsDisabled);
          } else {
            const response = await collectCloudCodeToAnthropic(upstream, route.realModelId, plog, signal, toolsDisabled);
            sendJson(res, 200, response);
          }
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          plog(() => `cloud-code fetch error: ${message}`);
          if (signal.aborted || res.destroyed || res.writableEnded) return;
          if (!res.headersSent) anthropicError(res, 502, message);
          else res.end(`event: error\ndata: ${JSON.stringify({ type: 'error', error: { type: 'api_error', message } })}\n\n`);
        }
        return;
      }

      // Non-anthropic route without a registered SDK npm — misconfigured route.
      anthropicError(res, 500, `No SDK provider configured for model ${originalModel} (npm=${route.npm ?? 'none'})`);
      return;
    }

    // Everything else → 404
    anthropicError(res, 404, `Unknown endpoint: ${req.method} ${req.url}`);
  };

  const server = createServer((req, res) => {
    void handleRequest(req, res).catch(error => {
      plog(() => `Request failed: ${String(error)}`);
      if (res.destroyed || res.writableEnded) return;
      if (res.headersSent) res.destroy();
      else if (error instanceof TypeError) anthropicError(res, 400, 'Invalid request body');
      else anthropicError(res, 500, 'Request failed');
    });
  });
  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        reject(new Error('Failed to bind proxy'));
        return;
      }
      plog(() => `started on port ${addr.port}, catalog=${routes.length} model(s), default=${defaultRoute?.aliasId ?? defaultAliasId}`);
      resolve({
        port: addr.port,
        token: proxyToken,
        close: () => {
          process.off('unhandledRejection', onRejection);
          process.off('uncaughtException', onException);
          server.close();
          server.closeAllConnections();
        },
      });
    });
  });
}

/** Single-model proxy — backward-compatible wrapper around startProxyCatalog. */
export function startProxy(
  completionsUrl: string,
  modelId: string,
  debug = false,
  contextWindow?: number,
  sdk?: {
    npm?: string;
    baseURL?: string;
    upstreamModelId?: string;
    providerId?: string;
    authType?: 'api' | 'oauth' | 'none';
    oauthAccountId?: string;
    providerData?: Record<string, unknown>;
    modelFormat?: 'anthropic' | 'openai' | 'cloud-code';
    supportedParameters?: string[];
    reasoning?: boolean;
    interleavedReasoningField?: string;
    reasoningEffortLevels?: string[];
    reasoningEffortConflict?: boolean;
    useResponsesLite?: boolean;
    preferWebSockets?: boolean;
    refreshToken?: () => Promise<string | null>;
    headers?: Record<string, string>;
  },
  apiKey?: string,
): Promise<ProxyHandle> {
  const bareModelId = stripOneMContextSuffix(modelId);
  const clientModelId = claudeCodeClientModelId(modelId, contextWindow);
  return startProxyCatalog([{
    aliasId: clientModelId,
    realModelId: sdk?.upstreamModelId ?? bareModelId,
    displayName: bareModelId,
    upstreamUrl: completionsUrl,
    apiKey: apiKey ?? '',
    modelFormat: sdk?.modelFormat ?? 'openai',
    contextWindow,
    npm: sdk?.npm,
    baseURL: sdk?.baseURL,
    providerId: sdk?.providerId,
    authType: sdk?.authType,
    oauthAccountId: sdk?.oauthAccountId,
    providerData: sdk?.providerData,
    refreshToken: sdk?.refreshToken,
    headers: sdk?.headers,
    supportedParameters: sdk?.supportedParameters,
    reasoning: sdk?.reasoning,
    interleavedReasoningField: sdk?.interleavedReasoningField,
    reasoningEffortLevels: sdk?.reasoningEffortLevels,
    reasoningEffortConflict: sdk?.reasoningEffortConflict,
    useResponsesLite: sdk?.useResponsesLite,
    preferWebSockets: sdk?.preferWebSockets,
  }], clientModelId, debug);
}
