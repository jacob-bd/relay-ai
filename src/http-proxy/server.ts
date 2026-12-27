import * as http from 'node:http';
import * as https from 'node:https';
import * as net from 'node:net';
import type { Socket } from 'node:net';
import type { Duplex } from 'node:stream';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { URL } from 'node:url';
import {
  anthropicMessagesEndpoint,
  anthropicModelsEndpoint,
  estimateAnthropicInputTokens,
} from '../anthropic-endpoints.js';
import { routeLookupIds } from '../context-model-id.js';
import { formatAnthropicModelEntry, formatAnthropicModelList } from '../server/models.js';
import { startProxyCatalog, type ProxyHandle, type ProxyRoute } from '../proxy.js';
import { CLAUDE_POOL_MODEL_ID, type ClaudePoolRuntime } from '../pool/claude-runtime.js';
import { createHttpProxyCertificates } from './ca.js';
import { ANTHROPIC_UPSTREAM_HOST, RELAY_SENTINEL_HOST } from './anthropic-host.js';
import { OPENCODE_SESSION_HEADER } from '../opencode-session.js';

const ANTHROPIC_HOST = RELAY_SENTINEL_HOST;
const MAX_BODY_BYTES = 50 * 1024 * 1024;
const PROXY_USERNAME = 'relay-ai';

export interface HttpProxyOptions {
  routes: ProxyRoute[];
  /** Opt-in Relay Free Pool exposed beside the native and Relay models. */
  pool?: { runtime: ClaudePoolRuntime; displayName: string; contextWindow: number };
  debug?: boolean;
  /** Test hook; production always uses https://api.anthropic.com. */
  anthropicOrigin?: string;
  /** Test hook for a self-signed Anthropic origin. */
  anthropicRejectUnauthorized?: boolean;
  /** Test hook for observing route isolation without calling a provider. */
  adapterHandle?: ProxyHandle;
}

export interface HttpProxyHandle {
  host: string;
  port: number;
  /** Credential-bearing URL. Never print or write this value to logs. */
  proxyUrl: string;
  caCertPath: string;
  modelIds: string[];
  close: () => Promise<void>;
}

function authorityParts(authority: string): { host: string; port: number } | null {
  const match = authority.match(/^(\[[^\]]+\]|[^:]+)(?::(\d+))?$/);
  if (!match) return null;
  const host = match[1]!.replace(/^\[|\]$/g, '');
  const port = Number(match[2] ?? 443);
  if (!host || !Number.isInteger(port) || port < 1 || port > 65_535) return null;
  return { host, port };
}

export function shouldInterceptConnect(authority: string): boolean {
  const target = authorityParts(authority);
  return Boolean(
    target
    && target.port === 443
    && target.host.replace(/\.$/, '').toLowerCase() === ANTHROPIC_HOST,
  );
}

function secureEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function isAuthorized(req: http.IncomingMessage, expected: string): boolean {
  const header = req.headers['proxy-authorization'];
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === 'string' && secureEqual(value, expected);
}

function rejectProxyRequest(res: http.ServerResponse): void {
  res.writeHead(407, {
    'Content-Type': 'text/plain',
    'Proxy-Authenticate': 'Basic realm="Relay AI"',
    Connection: 'close',
  });
  res.end('Proxy authentication required');
}

function rejectProxyConnect(socket: Duplex): void {
  socket.end([
    'HTTP/1.1 407 Proxy Authentication Required',
    'Proxy-Authenticate: Basic realm="Relay AI"',
    'Connection: close',
    'Content-Length: 0',
    '',
    '',
  ].join('\r\n'));
}

function readRawBody(req: http.IncomingMessage): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    let settled = false;
    const fail = (error: Error) => {
      if (settled) return;
      settled = true;
      reject(error);
    };
    req.on('data', (chunk: Buffer) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        fail(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(Buffer.from(chunk));
    });
    req.once('end', () => {
      if (settled) return;
      settled = true;
      resolve(Buffer.concat(chunks));
    });
    req.once('aborted', () => fail(new Error('Client disconnected')));
    req.once('error', fail);
  });
}

function requestHeadersWithoutProxyHeaders(
  req: http.IncomingMessage,
  hostOverride?: string,
): string[] {
  const headers: string[] = [];
  for (let index = 0; index < req.rawHeaders.length; index += 2) {
    const name = req.rawHeaders[index]!;
    if (/^proxy-(authorization|connection)$/i.test(name)) continue;
    if (hostOverride && /^host$/i.test(name)) {
      headers.push(name, hostOverride);
      continue;
    }
    headers.push(name, req.rawHeaders[index + 1] ?? '');
  }
  return headers;
}

/**
 * Claude Code only appends the `cch=00000;` billing-attribution segment to
 * `x-anthropic-billing-header` when it thinks it's talking to api.anthropic.com
 * directly. Since we point it at a sentinel host instead (see anthropic-host.ts),
 * restore that segment here so real Anthropic sees the same header it always has.
 */
function restoreBillingCch(headers: string[]): string[] {
  for (let index = 0; index < headers.length; index += 2) {
    if (!/^x-anthropic-billing-header$/i.test(headers[index]!)) continue;
    const value = headers[index + 1] ?? '';
    if (/(?:^|;)\s*cch=/.test(value)) break;
    headers[index + 1] = `${value.replace(/;?\s*$/, '')}; cch=00000;`;
    break;
  }
  return headers;
}

function copyResponse(upstream: http.IncomingMessage, res: http.ServerResponse): void {
  res.writeHead(upstream.statusCode ?? 502, upstream.statusMessage, upstream.rawHeaders);
  upstream.once('error', error => res.destroy(error));
  upstream.pipe(res);
}

function forwardRawRequest(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  rawBody: Buffer,
  origin: URL,
  rejectUnauthorized: boolean,
): Promise<void> {
  return new Promise(resolve => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const transport = origin.protocol === 'https:' ? https : http;
    const upstream = transport.request({
      protocol: origin.protocol,
      hostname: origin.hostname,
      port: origin.port || undefined,
      method: req.method,
      path: req.url,
      headers: restoreBillingCch(requestHeadersWithoutProxyHeaders(req, ANTHROPIC_UPSTREAM_HOST)),
      ...(origin.protocol === 'https:' ? { rejectUnauthorized } : {}),
    }, upstreamRes => {
      copyResponse(upstreamRes, res);
      upstreamRes.once('end', done);
      upstreamRes.once('error', done);
    });
    res.once('close', () => {
      if (!res.writableFinished) upstream.destroy(new Error('Client disconnected'));
      done();
    });
    upstream.once('error', error => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
      if (!res.writableEnded) res.end(`Anthropic upstream unreachable: ${error.message}`);
      done();
    });
    upstream.end(rawBody);
  });
}

function forwardToAdapter(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  rawBody: Buffer,
  adapter: ProxyHandle,
): Promise<void> {
  return new Promise(resolve => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    const sessionId = req.headers['x-claude-code-session-id'];
    const opencodeSession = req.headers[OPENCODE_SESSION_HEADER];
    const upstream = http.request({
      hostname: '127.0.0.1',
      port: adapter.port,
      method: 'POST',
      path: req.url,
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': String(rawBody.length),
        'x-api-key': adapter.token,
        ...(typeof sessionId === 'string'
          ? { 'x-claude-code-session-id': sessionId }
          : Array.isArray(sessionId) && sessionId[0]
            ? { 'x-claude-code-session-id': sessionId[0] }
            : {}),
        ...(typeof opencodeSession === 'string'
          ? { [OPENCODE_SESSION_HEADER]: opencodeSession }
          : Array.isArray(opencodeSession) && opencodeSession[0]
            ? { [OPENCODE_SESSION_HEADER]: opencodeSession[0] }
            : {}),
      },
    }, upstreamRes => {
      copyResponse(upstreamRes, res);
      upstreamRes.once('end', done);
      upstreamRes.once('error', done);
    });
    res.once('close', () => {
      if (!res.writableFinished) upstream.destroy(new Error('Client disconnected'));
      done();
    });
    upstream.once('error', error => {
      if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
      if (!res.writableEnded) res.end(`Relay adapter unreachable: ${error.message}`);
      done();
    });
    upstream.end(rawBody);
  });
}

function fetchUpstreamModelsList(
  req: http.IncomingMessage,
  res: http.ServerResponse,
  origin: URL,
  rejectUnauthorized: boolean,
): Promise<{ statusCode: number; headers: http.IncomingHttpHeaders; body: Buffer } | null> {
  return new Promise(resolve => {
    const transport = origin.protocol === 'https:' ? https : http;
    const rawHeaders = requestHeadersWithoutProxyHeaders(req, ANTHROPIC_UPSTREAM_HOST);
    const headers: string[] = ['accept-encoding', 'identity'];
    for (let i = 0; i < rawHeaders.length; i += 2) {
      const name = rawHeaders[i]!;
      if (/^accept-encoding$/i.test(name)) continue;
      headers.push(name, rawHeaders[i + 1] ?? '');
    }

    const upstream = transport.request({
      protocol: origin.protocol,
      hostname: origin.hostname,
      port: origin.port || undefined,
      method: 'GET',
      path: req.url,
      headers,
      ...(origin.protocol === 'https:' ? { rejectUnauthorized } : {}),
    }, upstreamRes => {
      const chunks: Buffer[] = [];
      upstreamRes.on('data', chunk => chunks.push(Buffer.from(chunk)));
      upstreamRes.once('end', () => {
        resolve({
          statusCode: upstreamRes.statusCode ?? 500,
          headers: upstreamRes.headers,
          body: Buffer.concat(chunks),
        });
      });
      upstreamRes.once('error', () => resolve(null));
    });
    const cancel = () => {
      upstream.destroy();
      resolve(null);
    };
    res.once('close', cancel);
    upstream.once('close', () => res.off('close', cancel));
    upstream.once('error', () => resolve(null));
    upstream.end();
  });
}

function forwardPlainHttp(req: http.IncomingMessage, res: http.ServerResponse): void {
  let target: URL;
  try {
    target = new URL(req.url ?? '');
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('HTTP proxy requests must use an absolute HTTP or HTTPS URL');
    return;
  }
  if (target.protocol !== 'http:' && target.protocol !== 'https:') {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    res.end('HTTP proxy requests must use an HTTP or HTTPS URL');
    return;
  }

  const transport = target.protocol === 'https:' ? https : http;
  const upstream = transport.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port || undefined,
    method: req.method,
    path: `${target.pathname}${target.search}`,
    headers: requestHeadersWithoutProxyHeaders(req),
  }, upstreamRes => copyResponse(upstreamRes, res));
  res.once('close', () => {
    if (!res.writableFinished) upstream.destroy(new Error('Client disconnected'));
  });
  upstream.once('error', error => {
    if (!res.headersSent) res.writeHead(502, { 'Content-Type': 'text/plain' });
    if (!res.writableEnded) res.end(`Proxy upstream unreachable: ${error.message}`);
  });
  req.pipe(upstream);
}

export async function startHttpProxy(options: HttpProxyOptions): Promise<HttpProxyHandle> {
  const host = '127.0.0.1';
  const certificates = createHttpProxyCertificates();
  const routesById = new Map<string, ProxyRoute>();
  for (const route of options.routes) {
    for (const id of routeLookupIds(route.aliasId)) routesById.set(id, route);
    if (route.gatewayAliasId) {
      for (const id of routeLookupIds(route.gatewayAliasId)) routesById.set(id, route);
    }
  }
  const anthropicOrigin = new URL(options.anthropicOrigin ?? 'https://api.anthropic.com');
  if (anthropicOrigin.protocol !== 'http:' && anthropicOrigin.protocol !== 'https:') {
    certificates.cleanup();
    throw new Error('Anthropic origin must use HTTP or HTTPS');
  }

  let adapter = options.adapterHandle ?? null;
  try {
    if ((options.routes.length > 0 || options.pool) && !adapter) {
      adapter = await startProxyCatalog(
        options.routes,
        options.routes[0]?.aliasId ?? CLAUDE_POOL_MODEL_ID,
        options.debug,
        options.pool ? { pool: options.pool } : {},
      );
    }
  } catch (error) {
    certificates.cleanup();
    throw error;
  }

  const mitmServer = https.createServer({
    key: certificates.serverKey,
    cert: certificates.serverCert,
    minVersion: 'TLSv1.2',
  }, async (req, res) => {
    let rawBody: Buffer;
    try {
      rawBody = await readRawBody(req);
    } catch (error) {
      if (!res.headersSent && !res.writableEnded) {
        res.writeHead(413, { 'Content-Type': 'text/plain' });
        res.end(error instanceof Error ? error.message : String(error));
      }
      return;
    }

    const modelsEndpoint = anthropicModelsEndpoint(req.url);
    const hasCatalog = options.routes.length > 0 || Boolean(options.pool);
    if (req.method === 'GET' && modelsEndpoint && hasCatalog) {
      if (modelsEndpoint === 'list') {
        if (res.destroyed) return;
        const upstreamResult = await fetchUpstreamModelsList(
          req,
          res,
          anthropicOrigin,
          options.anthropicRejectUnauthorized ?? true,
        );
        if (res.destroyed) return;
        const relayEntries = options.routes
          .filter(r => Boolean(r.gatewayAliasId))
          .map(r => formatAnthropicModelEntry(
            r.gatewayAliasId!,
            r.displayName,
            r.contextWindow,
          ));
        const poolDisplay = options.pool
          ? { id: CLAUDE_POOL_MODEL_ID, name: options.pool.displayName, contextWindow: options.pool.contextWindow }
          : undefined;
        const poolEntry = poolDisplay
          ? formatAnthropicModelEntry(poolDisplay.id, poolDisplay.name, poolDisplay.contextWindow)
          : undefined;
        if (poolEntry) relayEntries.push(poolEntry);

        if (upstreamResult && upstreamResult.statusCode === 200) {
          try {
            const parsed = JSON.parse(upstreamResult.body.toString('utf8')) as { data?: Array<Record<string, unknown>> };
            if (Array.isArray(parsed.data)) {
              const existingIds = new Set(parsed.data.map(m => String(m.id ?? '')));
              for (const entry of relayEntries) {
                if (!existingIds.has(entry.id)) {
                  parsed.data.push(entry);
                }
              }
              const responseBuffer = Buffer.from(JSON.stringify(parsed));
              const headers = { ...upstreamResult.headers };
              // The merged JSON has its own length and no longer matches the origin's validators.
              delete headers['transfer-encoding'];
              delete headers.trailer;
              delete headers['content-encoding'];
              delete headers.etag;
              delete headers['last-modified'];
              headers['content-type'] = 'application/json';
              headers['content-length'] = String(responseBuffer.length);
              res.writeHead(200, headers);
              res.end(responseBuffer);
              return;
            }
          } catch {
            // Fallthrough to fallback catalog if upstream response parsing fails
          }
        }

        const fallbackList = formatAnthropicModelList(
          [
            ...options.routes.map(r => ({
              id: r.gatewayAliasId ?? r.aliasId,
              name: r.displayName,
              contextWindow: r.contextWindow,
            })),
            ...(poolDisplay ? [poolDisplay] : []),
          ],
        );
        const buffer = Buffer.from(JSON.stringify(fallbackList));
        res.writeHead(200, {
          'content-type': 'application/json',
          'content-length': String(buffer.length),
        });
        res.end(buffer);
        return;
      }

      if (typeof modelsEndpoint === 'object' && modelsEndpoint.id) {
        const matched = routesById.get(modelsEndpoint.id);
        if (matched) {
          const entry = formatAnthropicModelEntry(
            matched.gatewayAliasId ?? matched.aliasId,
            matched.displayName,
            matched.contextWindow,
          );
          const buffer = Buffer.from(JSON.stringify(entry));
          res.writeHead(200, {
            'content-type': 'application/json',
            'content-length': String(buffer.length),
          });
          res.end(buffer);
          return;
        }
        if (options.pool && routeLookupIds(modelsEndpoint.id).includes(CLAUDE_POOL_MODEL_ID)) {
          const entry = formatAnthropicModelEntry(
            CLAUDE_POOL_MODEL_ID,
            options.pool.displayName,
            options.pool.contextWindow,
          );
          const buffer = Buffer.from(JSON.stringify(entry));
          res.writeHead(200, {
            'content-type': 'application/json',
            'content-length': String(buffer.length),
          });
          res.end(buffer);
          return;
        }
      }
    }

    const endpoint = anthropicMessagesEndpoint(req.url);
    if (req.method === 'POST' && endpoint) {
      let parsed: Record<string, unknown> | null = null;
      let route: ProxyRoute | undefined;
      try {
        parsed = JSON.parse(rawBody.toString('utf8')) as Record<string, unknown>;
        if (typeof parsed.model === 'string') route = routesById.get(parsed.model);
      } catch {
        // Fail closed to Anthropic passthrough when a body cannot be inspected.
      }

      const poolModel = Boolean(options.pool && parsed && typeof parsed.model === 'string'
        && routeLookupIds(parsed.model).includes(CLAUDE_POOL_MODEL_ID));
      if (poolModel && adapter && parsed) {
        if (endpoint === 'count_tokens') {
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'x-relay-token-count-source': 'local-estimate',
          });
          res.end(JSON.stringify({ input_tokens: estimateAnthropicInputTokens(parsed) }));
          return;
        }
        await forwardToAdapter(
          req,
          res,
          Buffer.from(JSON.stringify({ ...parsed, model: CLAUDE_POOL_MODEL_ID })),
          adapter,
        );
        return;
      }

      if (route && adapter && parsed) {
        if (endpoint === 'count_tokens') {
          res.writeHead(200, {
            'Content-Type': 'application/json',
            'x-relay-token-count-source': 'local-estimate',
          });
          res.end(JSON.stringify({ input_tokens: estimateAnthropicInputTokens(parsed) }));
          return;
        }
        const adapterBody = parsed.model === route.aliasId
          ? rawBody
          : Buffer.from(JSON.stringify({ ...parsed, model: route.aliasId }));
        await forwardToAdapter(req, res, adapterBody, adapter);
        return;
      }
    }

    await forwardRawRequest(
      req,
      res,
      rawBody,
      anthropicOrigin,
      options.anthropicRejectUnauthorized ?? true,
    );
  });
  mitmServer.on('tlsClientError', () => {
    // The outer proxy owns error reporting for aborted/invalid CONNECT clients.
  });

  const password = randomBytes(32).toString('base64url');
  const expectedAuthorization = `Basic ${Buffer.from(`${PROXY_USERNAME}:${password}`).toString('base64')}`;
  const sockets = new Set<Socket>();
  const proxyServer = http.createServer((req, res) => {
    if (!isAuthorized(req, expectedAuthorization)) {
      rejectProxyRequest(res);
      return;
    }
    forwardPlainHttp(req, res);
  });
  proxyServer.on('connection', socket => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
  });
  proxyServer.on('connect', (req, clientSocket, head) => {
    clientSocket.on('error', () => clientSocket.destroy());
    if (!isAuthorized(req, expectedAuthorization)) {
      rejectProxyConnect(clientSocket);
      return;
    }

    if (shouldInterceptConnect(req.url ?? '')) {
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length > 0) clientSocket.unshift(head);
      mitmServer.emit('connection', clientSocket);
      return;
    }

    const target = authorityParts(req.url ?? '');
    if (!target) {
      clientSocket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
      return;
    }
    const upstream = net.connect(target.port, target.host);
    let established = false;
    sockets.add(upstream);
    clientSocket.once('close', () => {
      if (!upstream.destroyed) upstream.destroy();
    });
    upstream.once('close', () => {
      sockets.delete(upstream);
      if (established && !clientSocket.destroyed) clientSocket.destroy();
    });
    upstream.once('connect', () => {
      established = true;
      clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length > 0) upstream.write(head);
      clientSocket.pipe(upstream);
      upstream.pipe(clientSocket);
    });
    upstream.once('error', () => {
      if (clientSocket.destroyed) return;
      if (established) clientSocket.destroy();
      else clientSocket.end('HTTP/1.1 502 Bad Gateway\r\nConnection: close\r\n\r\n');
    });
  });

  try {
    await new Promise<void>((resolve, reject) => {
      proxyServer.once('error', reject);
      proxyServer.listen(0, host, () => {
        proxyServer.off('error', reject);
        resolve();
      });
    });
  } catch (error) {
    adapter?.close();
    certificates.cleanup();
    throw error;
  }

  const address = proxyServer.address();
  if (!address || typeof address === 'string') {
    adapter?.close();
    certificates.cleanup();
    throw new Error('HTTP proxy did not bind to a TCP port');
  }

  let closed = false;
  return {
    host,
    port: address.port,
    proxyUrl: `http://${PROXY_USERNAME}:${encodeURIComponent(password)}@${host}:${address.port}`,
    caCertPath: certificates.caCertPath,
    modelIds: [
      ...options.routes.map(route => route.aliasId),
      ...(options.pool ? [CLAUDE_POOL_MODEL_ID] : []),
    ],
    close: async () => {
      if (closed) return;
      closed = true;
      for (const socket of sockets) socket.destroy();
      await new Promise<void>(resolve => proxyServer.close(() => resolve()));
      try {
        mitmServer.close();
      } catch {
        // The MITM server receives authenticated sockets but never listens itself.
      }
      adapter?.close();
      certificates.cleanup();
    },
  };
}
