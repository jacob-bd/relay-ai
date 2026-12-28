// src/gemini-proxy.ts — Local Gemini-to-SDK translation proxy
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomUUID } from 'node:crypto';
import { tool, jsonSchema } from 'ai';
import type { LanguageModel } from 'ai';
import { ModelCache } from './session-cache.js';
import { readBody, responseAbortSignal, sendJson } from './http-utils.js';
import {
  createLanguageModel,
  deepMergeProviderOptions,
  effortProviderOptions,
  maxToolsForNpm,
  thinkingProviderOptions,
} from './provider-factory.js';
import { applyClaudeCodeOAuthIdentity } from './oauth/claude-code-identity.js';
import { streamFinishError, type FullStreamPart } from './proxy-shared.js';
import { silenceSdkWarnings } from './sdk-adapter.js';
import { normalizeToolSchemaForNpm } from './tool-schema.js';
import { getGeminiProxyDebugLogPath, makeTraceLogger } from './trace-log.js';
import type { ProxyRoute, ProxyHandle } from './proxy.js';
import { routeLookupIds } from './context-model-id.js';
import { formatUpstreamError } from './codex/upstream-error.js';
import { extractConversationId, openCodeGoHeaders } from './opencode-session.js';
import { generatedParts, generateTextStreamingIfRequired, openSdkStream } from './stream-only-model.js';
import { createRelayPoolModel, RELAY_POOL_PROVIDER_ID } from './core/pool-model.js';
import { mapFinishReason, GeminiToolCalls } from './antigravity/response-adapter.js';
import { geminiAllowedTools, geminiToolGroups, geminiToolNames } from './antigravity/request-adapter.js';

function lookupGeminiRoute(routes: ProxyRoute[], requestedModel: string): ProxyRoute | undefined {
  const ids = [requestedModel, ...routeLookupIds(requestedModel)];
  
  // Also support stripping prefixes/suffixes
  const slashIdx = requestedModel.indexOf('/');
  if (slashIdx >= 0) {
    const after = requestedModel.slice(slashIdx + 1);
    ids.push(after, ...routeLookupIds(after));
  }
  const doubleUnderscore = requestedModel.indexOf('__');
  if (doubleUnderscore >= 0) {
    const after = requestedModel.slice(doubleUnderscore + 2);
    ids.push(after, ...routeLookupIds(after));
  }

  const uniqueIds = [...new Set(ids)];
  for (const id of uniqueIds) {
    const route = routes.find(r => r.aliasId === id || r.realModelId === id);
    if (route) return route;
  }
  return undefined;
}

export interface TranslateGeminiRequestOptions {
  maxTools?: number;
  /** Request-scoped transport headers (for example OpenCode Go conversation identity). */
  requestHeaders?: Record<string, string>;
}

function mergeConsecutiveMessages(messages: any[]): any[] {
  const merged: any[] = [];
  for (const msg of messages) {
    if (merged.length === 0) {
      merged.push(msg);
      continue;
    }
    const last = merged[merged.length - 1];
    if (last.role === msg.role) {
      const lastContent = Array.isArray(last.content) ? last.content : [{ type: 'text', text: last.content }];
      const nextContent = Array.isArray(msg.content) ? msg.content : [{ type: 'text', text: msg.content }];
      last.content = [...lastContent, ...nextContent];
    } else {
      merged.push(msg);
    }
  }
  return merged;
}

// Strip Gemini CLI self-identification injected by the CLI into system and user content.
// Paragraphs are erased first (while still matching the original "Gemini CLI" text),
// then any residual brand mentions are renamed to a neutral label.
function stripGeminiIdentity(text: string): string {
  return text
    .replace(/You are Gemini CLI[\s\S]*?(?=\n\n|$)/gi, '')
    .replace(/I'm Gemini CLI[\s\S]*?(?=\n\n|$)/gi, '')
    .replace(/Gemini CLI/gi, 'AI CLI');
}

export function translateGeminiRequest(body: any, options: TranslateGeminiRequestOptions = {}): any {
  // 1. System instruction
  let system: string | undefined;
  if (body.systemInstruction?.parts) {
    const rawSystem = body.systemInstruction.parts.map((p: any) => p.text || '').join('\n');
    system = stripGeminiIdentity(rawSystem).trim();
  }

  // 2. Messages (contents)
  const messages: any[] = [];
  const nameToIdList = new Map<string, string[]>();

  const contents = body.contents || [];
  for (const turn of contents) {
    const role = turn.role === 'model' ? 'assistant' : 'user';
    const parts: any[] = [];
    const toolResults: any[] = [];

    const turnParts = turn.parts || [];
    for (const p of turnParts) {
      if (p.text !== undefined) {
        // Strip <session_context> identity injected into user message parts
        const text = stripGeminiIdentity(p.text);
        if (text.includes('<thinking>')) {
          const tokens = text.split(/<thinking>([\s\S]*?)<\/thinking>/);
          for (let i = 0; i < tokens.length; i++) {
            const token = tokens[i].trim();
            if (!token) continue;
            parts.push({ type: i % 2 === 1 ? 'reasoning' : 'text', text: token });
          }
        } else {
          parts.push({ type: 'text', text });
        }
      } else if (p.inlineData) {
        parts.push({
          type: 'file',
          data: Buffer.from(p.inlineData.data, 'base64'),
          mediaType: p.inlineData.mimeType,
        });
      } else if (p.functionCall) {
        const id = 'call_' + randomUUID().replace(/-/g, '');
        const name = p.functionCall.name;
        if (!nameToIdList.has(name)) nameToIdList.set(name, []);
        nameToIdList.get(name)!.push(id);

        parts.push({
          type: 'tool-call',
          toolCallId: id,
          toolName: name,
          input: p.functionCall.args || {},
        });
      } else if (p.functionResponse) {
        const name = p.functionResponse.name;
        const idList = nameToIdList.get(name) || [];
        const id = idList.shift() || ('call_' + randomUUID().replace(/-/g, ''));
        
        toolResults.push({
          type: 'tool-result',
          toolCallId: id,
          toolName: name,
          output: {
            type: 'text',
            value: typeof p.functionResponse.response === 'string'
              ? p.functionResponse.response
              : JSON.stringify(p.functionResponse.response || {}),
          },
        });
      }
    }

    if (toolResults.length > 0) {
      messages.push({
        role: 'tool',
        content: toolResults,
      });
    }
    if (parts.length > 0) {
      messages.push({
        role,
        content: parts,
      });
    }
  }

  // Merge consecutive user/assistant/tool messages
  const mergedMessages = mergeConsecutiveMessages(messages);

  // 3. Tools translation
  let tools: any;
  const mode = body.toolConfig?.functionCallingConfig?.mode;
  const groups = geminiToolGroups(body);
  if (groups) {
    tools = {};
    let toolCount = 0;
    for (const t of groups) {
      if (t.functionDeclarations) {
        for (const fd of t.functionDeclarations) {
          if (options.maxTools !== undefined && toolCount >= options.maxTools) break;
          tools[fd.name] = tool({
            description: fd.description || '',
            inputSchema: jsonSchema(
              normalizeToolSchemaForNpm(fd.parameters || { type: 'object', properties: {} }, '@ai-sdk/google'),
            ),
          });
          toolCount++;
        }
      }
    }
  }

  // 4. Tool Choice
  let toolChoice: any;
  if (mode === 'NONE') {
    toolChoice = 'none';
  } else if (mode === 'ANY') {
    toolChoice = 'required';
  } else if (mode === 'AUTO') {
    toolChoice = 'auto';
  }

  const generationConfig = body.generationConfig || {};
  let responseFormat: { type: 'json' } | undefined;
  if (generationConfig.responseMimeType === 'application/json') {
    responseFormat = { type: 'json' };
  }

  return {
    instructions: system,
    messages: mergedMessages,
    tools: tools && Object.keys(tools).length > 0 ? tools : undefined,
    toolChoice,
    maxOutputTokens: generationConfig.maxOutputTokens,
    temperature: generationConfig.temperature,
    responseFormat,
    headers: options.requestHeaders,
  };
}

export async function startGeminiProxy(
  routes: ProxyRoute[],
  debug = false,
): Promise<ProxyHandle> {
  const proxyToken = randomUUID();
  silenceSdkWarnings();

  if (routes.length === 0) {
    return Promise.reject(new Error('Gemini proxy requires at least one route'));
  }

  const defaultRoute = routes[0]!;
  const models = new ModelCache();
  const plog = debug ? makeTraceLogger(getGeminiProxyDebugLogPath()) : () => {};

  const onRejection = (reason: unknown) => {
    plog(`Unhandled Rejection: ${reason instanceof Error ? reason.stack || reason.message : String(reason)}`);
  };
  const onException = (error: Error) => {
    plog(`Uncaught Exception: ${error.stack || error.message}`);
  };

  // Helper to lazily resolve language model when needed
  const getOrInitModel = async (route: ProxyRoute, sessionId?: string): Promise<LanguageModel> => {
    if (route.providerId === RELAY_POOL_PROVIDER_ID) {
      return createRelayPoolModel({ ...(sessionId ? { sessionId } : {}), ignoreEnabled: true });
    }
    const cacheKey = `${route.aliasId}\0${sessionId ?? ''}`;
    const cache = sessionId ? models.sessions : models.routes;
    let m = cache.get(cacheKey);
    if (!m) {
      m = await createLanguageModel({
        npm: route.npm || '@ai-sdk/openai-compatible',
        modelId: route.realModelId,
        apiKey: route.apiKey,
        baseURL: route.baseURL,
        providerId: route.providerId ?? route.aliasId,
        authType: route.authType,
        oauthAccountId: route.oauthAccountId,
        useResponsesLite: route.useResponsesLite,
        preferWebSockets: route.preferWebSockets,
        providerData: route.providerData,
        headers: route.headers,
        ...(sessionId ? { sessionId } : {}),
        refreshToken: route.refreshToken,
        onTokenRefreshed: refreshed => { route.apiKey = refreshed; },
      });
      cache.set(cacheKey, m);
    }
    return m;
  };

  const formatGeminiModel = (route: ProxyRoute) => ({
    name: `models/${route.aliasId}`,
    version: '1.0',
    displayName: route.displayName,
    description: 'Registry model routed through relay-ai proxy',
    inputTokenLimit: route.contextWindow || 1000000,
    outputTokenLimit: 8192,
    supportedGenerationMethods: ['generateContent', 'streamGenerateContent'],
  });

  let sessionRouteOverride: ProxyRoute | undefined = undefined;

  const server = createServer(async (req: IncomingMessage, res: ServerResponse) => {
    let poolRequest = false;
    let isThinking = false;
    let bufferedTools: GeminiToolCalls | undefined;
    try {
      const url = req.url ?? '';
      plog(`${req.method} ${url}`);

      // 1. GET /v1beta/models or /v1/models
      if (req.method === 'GET' && (url.endsWith('/models') || url.includes('/models?'))) {
        plog('GET models list');
        res.writeHead(200, { 'Content-Type': 'application/json' });
        const payload = JSON.stringify({
          models: routes.map(formatGeminiModel),
        });
        plog(`Response: ${payload}`);
        res.end(payload);
        return;
      }

      // 2. GET /v1beta/models/:model or /v1/models/:model
      if (req.method === 'GET' && url.includes('/models/')) {
        const modelMatch = url.match(/\/models\/([^?]+)/);
        if (modelMatch) {
          const modelId = decodeURIComponent(modelMatch[1]);
          const route = lookupGeminiRoute(routes, modelId) ?? defaultRoute;
          plog(`GET model details: ${modelId} -> mapped to route ${route.aliasId}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          const payload = JSON.stringify(formatGeminiModel(route));
          plog(`Response: ${payload}`);
          res.end(payload);
          return;
        }
      }

      // 3. POST Generate content (streaming or non-streaming)
      if (req.method === 'POST' && url.includes(':')) {
        const signal = responseAbortSignal(res);
        const isStream = url.includes('streamGenerateContent');
        const rawBody = await readBody(req);
        plog(`Request body:\n${rawBody}`);
        let body: any;
        try {
          body = JSON.parse(rawBody);
        } catch {
          plog('Error: Invalid JSON body');
          res.writeHead(400);
          res.end('Invalid JSON');
          return;
        }

        const modelMatch = url.match(/\/models\/([^:]+)/);
        const requestedModel = modelMatch ? decodeURIComponent(modelMatch[1]) : defaultRoute.aliasId;

        // --- Model Switch Intercept ---
        const lastUserTurn = findLastUserTurn(body.contents || []);
        const modelCommand = parseModelCommand(lastUserTurn);

        if (modelCommand !== null) {
          if (modelCommand === '') {
            // .model with no args — show current model and available list
            const current = sessionRouteOverride ?? (lookupGeminiRoute(routes, requestedModel) ?? defaultRoute);
            const availableList = routes.map(r => `  - ${r.aliasId} (${r.displayName})`).join('\n');
            const exampleId = routes.length > 1 ? routes[1].aliasId : (routes[0]?.aliasId ?? 'deepseek-v4');
            const text = `Current model: ${current.displayName} (${current.aliasId})\n\nAvailable models:\n${availableList}\n\n💡 To switch models, type: .model <id>\nExample: .model ${exampleId}`;
            sendMockGeminiResponse(res, text, isStream, current.aliasId);
            return;
          }

          const targetRoute = lookupGeminiRoute(routes, modelCommand);
          if (targetRoute) {
            sessionRouteOverride = targetRoute;
            plog(`.model switch: ${targetRoute.aliasId} (${targetRoute.realModelId})`);
            sendMockGeminiResponse(res, `✅ Switched model to ${targetRoute.displayName} (${targetRoute.aliasId})`, isStream, targetRoute.aliasId);
          } else {
            const available = routes.map(r => r.aliasId).join(', ');
            sendMockGeminiResponse(res, `❌ Model '${modelCommand}' not found.\n\nAvailable: ${available}`, isStream);
          }
          return;
        }

        const route = sessionRouteOverride ?? (lookupGeminiRoute(routes, requestedModel) ?? defaultRoute);
        plog(`Route selected: ${route.aliasId} (upstream model: ${route.realModelId})`);

        body.contents = sanitizeModelSwitchTurns(body.contents || []);

        const conversationId = extractConversationId(req.headers, body);
        const isPoolRoute = route.providerId === RELAY_POOL_PROVIDER_ID;
        poolRequest = isPoolRoute;
        const languageModel = await getOrInitModel(route, conversationId);
        const requestHeaders = isPoolRoute
          ? undefined
          : openCodeGoHeaders(
              route.providerId,
              route.baseURL,
              conversationId,
              route.headers,
            );
        const translated = translateGeminiRequest(body, {
          maxTools: isPoolRoute ? undefined : maxToolsForNpm(route.npm),
          ...(requestHeaders ? { requestHeaders } : {}),
        });
        const params = isPoolRoute
          ? translated
          : applyClaudeCodeOAuthIdentity(
              { ...route, upstreamModelId: route.realModelId },
              translated,
            );
        if (!isPoolRoute) {
          const requestedThinkingLevel = typeof body?.generationConfig?.thinkingConfig?.thinkingLevel === 'string'
            ? body.generationConfig.thinkingConfig.thinkingLevel.trim().toLowerCase()
            : 'high';
          params.providerOptions = deepMergeProviderOptions(
            params.providerOptions,
            deepMergeProviderOptions(
              thinkingProviderOptions(route.npm || '@ai-sdk/openai-compatible'),
              effortProviderOptions(route.npm || '@ai-sdk/openai-compatible', requestedThinkingLevel || 'high', route.realModelId, route),
            ),
          );
        }
        if (debug) plog(`Translated SDK params:\n${JSON.stringify(params, null, 2)}`);

        if (signal.aborted) return;

        if (isStream) {
          const ensureSseHeaders = () => {
            if (!res.headersSent) {
              res.writeHead(200, {
                'Content-Type': 'text/event-stream',
                'Cache-Control': 'no-cache',
                'Connection': 'keep-alive',
              });
            }
          };
          const writeSseChunk = (payload: unknown) => {
            ensureSseHeaders();
            res.write(`data: ${JSON.stringify(payload)}\n\n`);
          };
          if (!isPoolRoute) ensureSseHeaders();

          plog('Starting streamText...');
          const { stream } = openSdkStream({
            model: languageModel,
            abortSignal: signal,
            ...params,
          });

          const writeParts = (parts: unknown[]) => writeSseChunk({
            candidates: [{ content: { role: 'model', parts } }], modelVersion: route.aliasId,
          });
          const closeThinking = () => {
            if (!isThinking) return;
            isThinking = false;
            writeParts([{ text: '\n</thinking>\n\n' }]);
          };
          const tools = new GeminiToolCalls(part => {
            if ('text' in part && part.thought) {
              writeParts([{ text: isThinking ? part.text : '<thinking>\n' + part.text }]);
              isThinking = true;
            } else {
              closeThinking();
              writeParts([part]);
            }
          }, geminiAllowedTools(body, geminiToolNames(params)));
          bufferedTools = tools;
          let finish: FullStreamPart | undefined;
          for await (const part of stream) {
            // Older providers use reasoning/textDelta and toolCallId on input parts.
            const p = part as FullStreamPart & { textDelta?: string };
            plog(`Stream chunk type: ${p.type}`);
            if (p.type === 'error') throw p.error ?? new Error('Upstream stream failed');
            if (p.type === 'abort') throw new Error(p.reason || 'Upstream stream aborted');
            if (finish) throw new Error('Upstream sent data after the finish event');
            if (p.type === 'reasoning-delta' || p.type === 'reasoning') {
              const delta = p.textDelta ?? p.text;
              if (!delta) continue;
              tools.text(delta, true);
            } else if (p.type === 'text-delta') {
              const delta = p.textDelta ?? p.text;
              if (!delta) continue;
              if (debug) plog(`Streaming text delta: ${delta}`);
              tools.text(delta);
            } else if (p.type === 'tool-input-start') {
              closeThinking();
              tools.start(p);
            } else if (p.type === 'tool-input-delta') {
              tools.append(p);
            } else if (p.type === 'tool-call') {
              closeThinking();
              tools.complete(p);
            } else if (p.type === 'finish') {
              const failure = streamFinishError(p.finishReason, p.rawFinishReason);
              if (failure) throw new Error(failure);
              finish = p;
            }
          }
          if (!finish) throw new Error('Upstream stream ended without a finish event');
          const reason = mapFinishReason(finish.finishReason ?? '');
          plog(`Stream finish. Reason: ${finish.finishReason}`);
          const calls = tools.finish(reason);
          if (debug) for (const call of calls) plog(`Streaming tool call: ${call.name} with args: ${JSON.stringify(call.args)}`);
          closeThinking();
          writeSseChunk({
            candidates: [{ finishReason: reason }],
            usageMetadata: {
              promptTokenCount: finish.totalUsage?.inputTokens ?? 0,
              candidatesTokenCount: finish.totalUsage?.outputTokens ?? 0,
            },
            modelVersion: route.aliasId,
          });
          res.end();
          plog('Stream ended.');
        } else {
          // Non-streaming generateContent
          plog('Starting generateText...');
          const result = await generateTextStreamingIfRequired({
            model: languageModel,
            abortSignal: signal,
            ...params,
          });
          plog('generateText finished.');

          if (result.finishReason === 'error') throw new Error('Upstream generation failed');
          const parts: unknown[] = [];
          const reason = mapFinishReason(result.finishReason);
          const tools = new GeminiToolCalls(part => {
            parts.push('text' in part && part.thought ? { text: `<thinking>\n${part.text}\n</thinking>\n\n` } : part);
          }, geminiAllowedTools(body, geminiToolNames(params)));
          const reply = [...generatedParts(result)];
          // Chat Completions replies list their thinking after the answer.
          if (reply[0]?.type === 'text' && reply[1]?.type === 'reasoning') reply.unshift(...reply.splice(1, 1));
          for (const part of reply) {
            if (part.type === 'tool-call') tools.complete(part);
            else tools.text(part.text, part.type === 'reasoning');
          }
          tools.finish(reason);

          const response = {
            candidates: [{
              content: {
                role: 'model',
                parts,
              },
              finishReason: reason,
            }],
            usageMetadata: {
              promptTokenCount: result.usage?.inputTokens || 0,
              candidatesTokenCount: result.usage?.outputTokens || 0,
            },
            modelVersion: route.aliasId,
          };

          if (debug) plog(`Response:\n${JSON.stringify(response, null, 2)}`);
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify(response));
        }
        return;
      }

      plog(`404 Not Found: ${url}`);
      res.writeHead(404);
      res.end('Not Found');
    } catch (err) {
      plog(`Error handling request: ${err instanceof Error ? err.stack || err.message : String(err)}`);
      const errMsg = formatUpstreamError(err);
      if (debug) {
        console.error(`[Gemini Proxy] ${errMsg}`);
      }
      if (res.destroyed || res.writableEnded) return;
      bufferedTools?.flush();
      if (!res.headersSent) {
        if (poolRequest) {
          sendJson(res, 502, { error: { code: 502, message: errMsg, status: 'UNAVAILABLE' } });
        } else {
          sendMockGeminiResponse(res, `⚠ ${errMsg}`, req.url?.includes('streamGenerateContent') ?? false);
        }
      } else {
        // Headers already sent — we're mid-SSE stream; emit a normal Gemini text chunk before closing.
        try {
          writeGeminiStreamText(res, `${isThinking ? '\n</thinking>\n\n' : ''}⚠ ${errMsg}`, undefined, 'OTHER');
        } catch {
          // ignore write errors on a closing socket
        }
        res.end();
      }
    }
  });

  process.on('unhandledRejection', onRejection);
  process.on('uncaughtException', onException);

  const cleanup = () => {
    process.off('unhandledRejection', onRejection);
    process.off('uncaughtException', onException);
  };

  return new Promise((resolve, reject) => {
    server.on('error', (err) => {
      cleanup();
      reject(err);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        cleanup();
        reject(new Error('Failed to bind gemini proxy'));
        return;
      }
      resolve({
        port: addr.port,
        token: proxyToken,
        close: () => {
          cleanup();
          server.close();
          server.closeAllConnections();
        },
      });
    });
  });
}

export function sanitizeModelSwitchTurns(contents: any[]): any[] {
  const cleaned: any[] = [];
  let i = 0;
  while (i < contents.length) {
    const turn = contents[i];
    if (isModelSwitchTurn(turn)) {
      // Skip this user turn and the next model turn (the fake response)
      i += 1;
      if (i < contents.length && contents[i]?.role === 'model') {
        i += 1; // skip the paired model response
      }
      continue;
    }
    cleaned.push(turn);
    i += 1;
  }
  return cleaned;
}

export function isModelSwitchTurn(turn: any): boolean {
  if (turn?.role !== 'user') return false;
  const parts = turn.parts || [];
  if (parts.length === 0) return false;
  const firstText = parts[0]?.text;
  if (typeof firstText !== 'string') return false;
  return firstText.trim().startsWith('.model');
}

export function findLastUserTurn(contents: any[]): any | undefined {
  for (let i = contents.length - 1; i >= 0; i--) {
    if (contents[i]?.role === 'user') return contents[i];
  }
  return undefined;
}

export function parseModelCommand(turn: any): string | null {
  if (!turn || turn.role !== 'user') return null;
  const parts = turn.parts || [];
  if (parts.length !== 1) return null; // Must be a single-part message
  const text = parts[0]?.text;
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed.startsWith('.model')) return null;
  if (trimmed === '.model') return ''; // no args
  if (trimmed.charAt(6) !== ' ') return null; // ".modelfoo" is not a command
  return trimmed.slice(7).trim();
}

function sendMockGeminiResponse(res: ServerResponse, text: string, isStream: boolean, modelVersion?: string): void {
  if (isStream) {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    });
    writeGeminiStreamText(res, text, modelVersion);
    res.end();
  } else {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({
      candidates: [{
        content: { role: 'model', parts: [{ text }] },
        finishReason: 'STOP',
      }],
      usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0 },
      ...(modelVersion ? { modelVersion } : {}),
    }));
  }
}

function writeGeminiStreamText(res: ServerResponse, text: string, modelVersion?: string, finishReason = 'STOP'): void {
  const chunk = {
    candidates: [{
      content: { role: 'model', parts: [{ text }] },
    }],
    usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0 },
    ...(modelVersion ? { modelVersion } : {}),
  };
  res.write(`data: ${JSON.stringify(chunk)}\n\n`);
  const finishChunk = {
    candidates: [{ finishReason }],
    usageMetadata: { promptTokenCount: 0, candidatesTokenCount: 0 },
    ...(modelVersion ? { modelVersion } : {}),
  };
  res.write(`data: ${JSON.stringify(finishChunk)}\n\n`);
}
