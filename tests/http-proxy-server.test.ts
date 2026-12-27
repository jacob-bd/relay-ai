import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import * as http from 'node:http';
import * as net from 'node:net';
import * as tls from 'node:tls';
import { startHttpProxy, type HttpProxyHandle } from '../src/http-proxy/server.js';
import { RELAY_SENTINEL_HOST } from '../src/http-proxy/anthropic-host.js';

const testHome = mkdtempSync(join(tmpdir(), 'relay-ai-http-proxy-'));
const previousRelayHome = process.env['RELAY_AI_HOME'];

async function listen(server: http.Server): Promise<number> {
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('test server did not bind');
  return address.port;
}

function proxyAuthorization(proxy: HttpProxyHandle): string {
  const parsed = new URL(proxy.proxyUrl);
  return `Basic ${Buffer.from(`${decodeURIComponent(parsed.username)}:${decodeURIComponent(parsed.password)}`).toString('base64')}`;
}

async function rawConnect(proxy: HttpProxyHandle, authorized: boolean): Promise<{
  socket: net.Socket;
  response: Buffer;
}> {
  const socket = net.connect(proxy.port, proxy.host);
  await once(socket, 'connect');
  socket.write([
    `CONNECT ${RELAY_SENTINEL_HOST}:443 HTTP/1.1`,
    `Host: ${RELAY_SENTINEL_HOST}:443`,
    ...(authorized ? [`Proxy-Authorization: ${proxyAuthorization(proxy)}`] : []),
    '',
    '',
  ].join('\r\n'));
  let response = Buffer.alloc(0);
  while (!response.includes(Buffer.from('\r\n\r\n'))) {
    const [chunk] = await once(socket, 'data') as [Buffer];
    response = Buffer.concat([response, chunk]);
  }
  return { socket, response };
}

async function connectMitm(proxy: HttpProxyHandle): Promise<tls.TLSSocket> {
  const { socket, response } = await rawConnect(proxy, true);
  const boundary = response.indexOf('\r\n\r\n') + 4;
  expect(response.subarray(0, boundary).toString()).toContain('200 Connection Established');
  const remainder = response.subarray(boundary);
  if (remainder.length > 0) socket.unshift(remainder);
  const secure = tls.connect({
    socket,
    servername: RELAY_SENTINEL_HOST,
    ca: readFileSync(proxy.caCertPath, 'utf8'),
  });
  await once(secure, 'secureConnect');
  return secure;
}

beforeAll(() => {
  process.env['RELAY_AI_HOME'] = testHome;
});

afterAll(() => {
  if (previousRelayHome === undefined) delete process.env['RELAY_AI_HOME'];
  else process.env['RELAY_AI_HOME'] = previousRelayHome;
  rmSync(testHome, { recursive: true, force: true });
});

describe('transparent HTTP proxy server', () => {
  it('requires the random per-session password for CONNECT and plain HTTP', async () => {
    const proxy = await startHttpProxy({ routes: [] });
    try {
      const unauthorizedConnect = await rawConnect(proxy, false);
      expect(unauthorizedConnect.response.toString()).toContain('407 Proxy Authentication Required');
      unauthorizedConnect.socket.destroy();

      const status = await new Promise<number | undefined>((resolve, reject) => {
        const req = http.request({
          host: proxy.host,
          port: proxy.port,
          method: 'GET',
          path: 'http://example.com/',
        }, res => {
          res.resume();
          res.once('end', () => resolve(res.statusCode));
        });
        req.once('error', reject);
        req.end();
      });
      expect(status).toBe(407);
      expect(new URL(proxy.proxyUrl).password.length).toBeGreaterThanOrEqual(32);
    } finally {
      await proxy.close();
    }
  });

  it('rejects unsupported absolute-URL protocols without crashing', async () => {
    const proxy = await startHttpProxy({ routes: [] });
    try {
      const response = await new Promise<{ status?: number; body: string }>((resolve, reject) => {
        const req = http.request({
          host: proxy.host,
          port: proxy.port,
          method: 'GET',
          path: 'ftp://example.com/private',
          headers: { 'Proxy-Authorization': proxyAuthorization(proxy) },
        }, res => {
          const chunks: Buffer[] = [];
          res.on('data', chunk => chunks.push(Buffer.from(chunk)));
          res.once('end', () => resolve({ status: res.statusCode, body: Buffer.concat(chunks).toString() }));
        });
        req.once('error', reject);
        req.end();
      });
      expect(response.status).toBe(400);
      expect(response.body).toMatch(/http or https/i);
    } finally {
      await proxy.close();
    }
  });

  it('exposes Relay Free Pool beside native models and routes it to the pool adapter', async () => {
    let seenModel: string | undefined;
    const adapter = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(Buffer.from(chunk)));
      await once(req, 'end');
      seenModel = (JSON.parse(Buffer.concat(chunks).toString('utf8')) as { model?: string }).model;
      res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end(JSON.stringify({ type: 'message', role: 'assistant', content: [{ type: 'text', text: 'POOL_OK' }] }));
    });
    const adapterPort = await listen(adapter);
    const proxy = await startHttpProxy({
      routes: [],
      pool: { runtime: {} as never, displayName: 'Relay Free Pool', contextWindow: 128000 },
      adapterHandle: { port: adapterPort, token: 'adapter-local-token', close: () => adapter.close() },
      anthropicOrigin: 'http://127.0.0.1:1',
    });
    try {
      expect(proxy.modelIds).toEqual(['claude-pool']);
      const listSocket = await connectMitm(proxy);
      let list = '';
      listSocket.on('data', chunk => { list += chunk.toString(); });
      listSocket.write([
        'GET /v1/models HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Authorization: Bearer native-anthropic-login',
        'Connection: close',
        '',
        '',
      ].join('\r\n'));
      await once(listSocket, 'close');
      expect(list).toContain('claude-pool');
      expect(list).toContain('Relay Free Pool');

      const body = JSON.stringify({ model: 'claude-pool', max_tokens: 64, messages: [{ role: 'user', content: 'hi' }] });
      const messageSocket = await connectMitm(proxy);
      let response = '';
      messageSocket.on('data', chunk => { response += chunk.toString(); });
      messageSocket.write([
        'POST /v1/messages HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Authorization: Bearer native-anthropic-login',
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n') + body);
      await once(messageSocket, 'close');
      expect(seenModel).toBe('claude-pool');
      expect(response).toContain('POOL_OK');
    } finally {
      await proxy.close();
    }
  });

  it('forwards native Anthropic request bytes and auth unchanged', async () => {
    let receivedBody = Buffer.alloc(0);
    let receivedAuth: string | undefined;
    let receivedHost: string | undefined;
    let receivedBilling: string | undefined;
    const origin = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(Buffer.from(chunk)));
      await once(req, 'end');
      receivedBody = Buffer.concat(chunks);
      receivedAuth = req.headers.authorization;
      receivedHost = req.headers.host;
      receivedBilling = req.headers['x-anthropic-billing-header'] as string | undefined;
      res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end('{"ok":true}');
    });
    const originPort = await listen(origin);
    const proxy = await startHttpProxy({
      routes: [],
      anthropicOrigin: `http://127.0.0.1:${originPort}`,
    });
    try {
      const body = Buffer.from('{\n  "model": "claude-sonnet-4-6", "messages": []\n}\n');
      const secure = await connectMitm(proxy);
      let response = '';
      secure.on('data', chunk => { response += chunk.toString(); });
      secure.write([
        'POST /v1/messages?beta=true HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Authorization: Bearer native-anthropic-login',
        'Content-Type: application/json',
        'x-anthropic-billing-header: cc_version=claude-cli/2.1.220; cc_entrypoint=cli;',
        `Content-Length: ${body.length}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n') + body.toString());
      await once(secure, 'close');

      expect(response).toContain('200 OK');
      expect(receivedAuth).toBe('Bearer native-anthropic-login');
      expect(receivedBody.equals(body)).toBe(true);
      // The client dials the sentinel host (see anthropic-host.ts) so the
      // picker's gateway-discovery cache check passes; the proxy must rewrite
      // it back before forwarding, or real Anthropic would reject the request.
      expect(receivedHost).toBe('api.anthropic.com');
      // Claude Code only appends `cch=00000;` when it thinks it's talking to
      // api.anthropic.com directly; restore it so Anthropic sees the same
      // billing-attribution header it always has.
      expect(receivedBilling).toContain('cch=00000;');
    } finally {
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('does not emit an uncaught exception when a tunneled client resets', async () => {
    const uncaught: Error[] = [];
    const onUncaught = (error: Error) => uncaught.push(error);
    process.on('uncaughtExceptionMonitor', onUncaught);

    const origin = net.createServer(socket => {
      socket.on('error', () => {});
      socket.write('connected');
    });
    origin.listen(0, '127.0.0.1');
    await once(origin, 'listening');
    const originAddress = origin.address();
    if (!originAddress || typeof originAddress === 'string') throw new Error('test tunnel did not bind');
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    const proxy = await startHttpProxy({
      routes: [route],
    });
    try {
      const socket = net.connect(proxy.port, proxy.host);
      await once(socket, 'connect');
      socket.write([
        `CONNECT 127.0.0.1:${originAddress.port} HTTP/1.1`,
        `Host: 127.0.0.1:${originAddress.port}`,
        `Proxy-Authorization: ${proxyAuthorization(proxy)}`,
        '',
        '',
      ].join('\r\n'));
      await once(socket, 'data');
      socket.resetAndDestroy();
      await once(socket, 'close');
      await new Promise(resolve => setImmediate(resolve));

      expect(uncaught).toEqual([]);
    } finally {
      process.off('uncaughtExceptionMonitor', onUncaught);
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('routes only an exact allowlisted Relay model and strips Anthropic auth', async () => {
    let adapterBody = '';
    let adapterAuth: string | undefined;
    let adapterKey: string | undefined;
    let adapterSession: string | undefined;
    let anthropicRequests = 0;
    const origin = http.createServer((req, res) => {
      anthropicRequests += 1;
      req.resume();
      res.writeHead(200, { Connection: 'close' });
      res.end('{"native":true}');
    });
    const originPort = await listen(origin);
    const adapterServer = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(Buffer.from(chunk)));
      await once(req, 'end');
      adapterBody = Buffer.concat(chunks).toString();
      adapterAuth = req.headers.authorization;
      adapterKey = req.headers['x-api-key'] as string | undefined;
      adapterSession = req.headers['x-opencode-session'] as string | undefined;
      res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end('{"translated":true}');
    });
    const adapterPort = await listen(adapterServer);
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    const proxy = await startHttpProxy({
      routes: [route],
      adapterHandle: {
        port: adapterPort,
        token: 'adapter-local-token',
        close: () => adapterServer.close(),
      },
      anthropicOrigin: `http://127.0.0.1:${originPort}`,
    });
    try {
      const body = JSON.stringify({ model: route.aliasId, messages: [], stream: false });
      const secure = await connectMitm(proxy);
      secure.resume();
      secure.write([
        'POST /v1/messages HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Authorization: Bearer native-anthropic-login',
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        'x-opencode-session: conversation-transparent-1',
        'Connection: close',
        '',
        '',
      ].join('\r\n') + body);
      await once(secure, 'close');

      expect(anthropicRequests).toBe(0);
      expect(adapterAuth).toBeUndefined();
      expect(adapterKey).toBe('adapter-local-token');
      expect(adapterSession).toBe('conversation-transparent-1');
      expect(JSON.parse(adapterBody)).toMatchObject({ model: route.aliasId });
    } finally {
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('keeps unknown Relay-looking model names on the native Anthropic path', async () => {
    let anthropicAuth: string | undefined;
    let adapterRequests = 0;
    const origin = http.createServer((req, res) => {
      anthropicAuth = req.headers.authorization;
      req.resume();
      res.writeHead(200, { Connection: 'close' });
      res.end('{"native":true}');
    });
    const adapterServer = http.createServer((req, res) => {
      adapterRequests += 1;
      req.resume();
      res.end('{"translated":true}');
    });
    const originPort = await listen(origin);
    const adapterPort = await listen(adapterServer);
    const proxy = await startHttpProxy({
      routes: [{
        aliasId: 'relay:moonshot:kimi-k3',
        realModelId: 'kimi-k3-upstream',
        displayName: 'Kimi K3 (Moonshot)',
        upstreamUrl: '',
        apiKey: 'moonshot-secret',
        modelFormat: 'openai',
        npm: '@ai-sdk/openai-compatible',
        providerId: 'moonshot',
      }],
      adapterHandle: {
        port: adapterPort,
        token: 'adapter-local-token',
        close: () => adapterServer.close(),
      },
      anthropicOrigin: `http://127.0.0.1:${originPort}`,
    });
    try {
      const body = JSON.stringify({ model: 'relay:moonshot:not-allowlisted', messages: [] });
      const secure = await connectMitm(proxy);
      secure.resume();
      secure.write([
        'POST /v1/messages HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Authorization: Bearer native-anthropic-login',
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n') + body);
      await once(secure, 'close');

      expect(adapterRequests).toBe(0);
      expect(anthropicAuth).toBe('Bearer native-anthropic-login');
    } finally {
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('answers count_tokens locally for a Relay model without spending provider quota', async () => {
    let anthropicRequests = 0;
    let adapterRequests = 0;
    const origin = http.createServer((req, res) => {
      anthropicRequests += 1;
      req.resume();
      res.end('{"native":true}');
    });
    const adapterServer = http.createServer((req, res) => {
      adapterRequests += 1;
      req.resume();
      res.end('{"translated":true}');
    });
    const originPort = await listen(origin);
    const adapterPort = await listen(adapterServer);
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    const proxy = await startHttpProxy({
      routes: [route],
      adapterHandle: {
        port: adapterPort,
        token: 'adapter-local-token',
        close: () => adapterServer.close(),
      },
      anthropicOrigin: `http://127.0.0.1:${originPort}`,
    });
    try {
      const body = JSON.stringify({
        model: route.aliasId,
        system: 'You are helpful.',
        messages: [{ role: 'user', content: 'Count this prompt.' }],
      });
      const secure = await connectMitm(proxy);
      let response = '';
      secure.on('data', chunk => { response += chunk.toString(); });
      secure.write([
        'POST /v1/messages/count_tokens HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n') + body);
      await once(secure, 'close');

      expect(response).toContain('200 OK');
      expect(response).toContain('x-relay-token-count-source: local-estimate');
      expect(response).toMatch(/"input_tokens":\d+/);
      expect(anthropicRequests).toBe(0);
      expect(adapterRequests).toBe(0);
    } finally {
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('cancels the adapter request when Claude disconnects', async () => {
    let adapterReceivedResolve!: () => void;
    const adapterReceived = new Promise<void>(resolve => { adapterReceivedResolve = resolve; });
    let adapterClosedResolve!: () => void;
    const adapterClosed = new Promise<void>(resolve => { adapterClosedResolve = resolve; });
    const adapterServer = http.createServer(req => {
      req.resume();
      req.once('end', adapterReceivedResolve);
      req.socket.once('close', adapterClosedResolve);
    });
    const adapterPort = await listen(adapterServer);
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    const proxy = await startHttpProxy({
      routes: [route],
      adapterHandle: {
        port: adapterPort,
        token: 'adapter-local-token',
        close: () => {
          adapterServer.closeAllConnections();
          adapterServer.close();
        },
      },
    });
    try {
      const body = JSON.stringify({ model: route.aliasId, messages: [], stream: true });
      const secure = await connectMitm(proxy);
      secure.on('error', () => {});
      secure.write([
        'POST /v1/messages HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        '',
        '',
      ].join('\r\n') + body);
      await adapterReceived;
      secure.destroy();
      await Promise.race([
        adapterClosed,
        new Promise<never>((_, reject) => setTimeout(() => reject(new Error('adapter stayed open')), 1_000)),
      ]);
    } finally {
      await proxy.close();
    }
  }, 10_000);

  it('removes the session CA when the proxy closes', async () => {
    const proxy = await startHttpProxy({ routes: [] });
    const certPath = proxy.caCertPath;
    expect(existsSync(certPath)).toBe(true);
    await proxy.close();
    expect(existsSync(certPath)).toBe(false);
  });

  function startCatalogProxy(originPort: number) {
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      gatewayAliasId: 'anthropic-moonshot__kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    return startHttpProxy({
      routes: [route],
      anthropicOrigin: `http://127.0.0.1:${originPort}`,
    });
  }

  it('intercepts GET /v1/models and merges upstream Anthropic models with relay models', async () => {
    const origin = http.createServer((req, res) => {
      if (req.url === '/v1/models' && req.method === 'GET') {
        res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
        res.end(JSON.stringify({
          data: [
            { id: 'claude-3-5-sonnet-20241022', type: 'model', display_name: 'Claude 3.5 Sonnet' },
          ],
          has_more: false,
        }));
        return;
      }
      res.writeHead(404, { Connection: 'close' });
      res.end();
    });
    const originPort = await listen(origin);
    const proxy = await startCatalogProxy(originPort);
    try {
      const secure = await connectMitm(proxy);
      let response = '';
      secure.on('data', chunk => { response += chunk.toString(); });
      secure.write([
        'GET /v1/models HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n'));
      await once(secure, 'close');

      expect(response).toContain('200 OK');
      expect(response).toContain('claude-3-5-sonnet-20241022');
      expect(response).toContain('anthropic-moonshot__kimi-k3');
      expect(response).toContain('Kimi K3 (Moonshot)');
    } finally {
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('serves a parseable merged catalog when the origin uses chunked encoding', async () => {
    const origin = http.createServer((_req, res) => {
      res.writeHead(200, {
        'Transfer-Encoding': 'chunked',
        Trailer: 'X-Origin-Count',
        ETag: '"origin-only"',
        'Last-Modified': 'Wed, 21 Oct 2015 07:28:00 GMT',
        'X-Request-Id': 'catalog-request',
      });
      res.write('{"data":[');
      res.addTrailers({ 'X-Origin-Count': '1' });
      res.end('{"id":"native","display_name":"Modèle"}]}');
    });
    const proxy = await startCatalogProxy(await listen(origin));
    try {
      const secure = await connectMitm(proxy);
      // Use Node's HTTP parser so conflicting response framing fails here as it does in clients.
      const res = await new Promise<http.IncomingMessage>((resolve, reject) => {
        http.get({
          createConnection: () => secure,
          host: RELAY_SENTINEL_HOST,
          path: '/v1/models',
        }, resolve).once('error', reject);
      });
      res.setEncoding('utf8');
      let body = '';
      for await (const chunk of res) body += chunk;

      expect(res.statusCode).toBe(200);
      expect(res.headers['content-length']).toBe(String(Buffer.byteLength(body)));
      expect(res.headers['transfer-encoding']).toBeUndefined();
      expect(res.headers.trailer).toBeUndefined();
      expect(res.headers.etag).toBeUndefined();
      expect(res.headers['last-modified']).toBeUndefined();
      expect(res.headers['x-request-id']).toBe('catalog-request');
      expect(JSON.parse(body).data.map((model: { id: string }) => model.id))
        .toEqual(['native', 'anthropic-moonshot__kimi-k3']);
    } finally {
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it.each(['before headers', 'during the body'])('cancels upstream model discovery on disconnect %s', async phase => {
    const origin = http.createServer();
    const proxy = await startCatalogProxy(await listen(origin));
    try {
      const secure = await connectMitm(proxy);
      const request = once(origin, 'request');
      secure.write(`GET /v1/models HTTP/1.1\r\nHost: ${RELAY_SENTINEL_HOST}\r\n\r\n`);
      const [req, res] = await request as [http.IncomingMessage, http.ServerResponse];
      expect(req.url).toBe('/v1/models');
      if (phase === 'during the body') {
        await new Promise<void>(resolve => res.write('{"data":[', () => resolve()));
      }

      // The origin deliberately never finishes. Only the proxy can close it here.
      const closed = once(res, 'close', { signal: AbortSignal.timeout(1_000) });
      secure.destroy();
      await closed;
      expect(res.writableFinished).toBe(false);
    } finally {
      await proxy.close();
      origin.closeAllConnections();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('falls back to relay models list when upstream GET /v1/models fails', async () => {
    const origin = http.createServer((_req, res) => {
      res.writeHead(500, { Connection: 'close' });
      res.end('Internal Error');
    });
    const originPort = await listen(origin);
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      gatewayAliasId: 'anthropic-moonshot__kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    const proxy = await startHttpProxy({
      routes: [route],
      anthropicOrigin: `http://127.0.0.1:${originPort}`,
    });
    try {
      const secure = await connectMitm(proxy);
      let response = '';
      secure.on('data', chunk => { response += chunk.toString(); });
      secure.write([
        'GET /v1/models HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n'));
      await once(secure, 'close');

      expect(response).toContain('200 OK');
      expect(response).toContain('anthropic-moonshot__kimi-k3');
    } finally {
      await proxy.close();
      await new Promise<void>(resolve => origin.close(() => resolve()));
    }
  });

  it('handles GET /v1/models/{gatewayAliasId} for a known relay model', async () => {
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      gatewayAliasId: 'anthropic-moonshot__kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    const proxy = await startHttpProxy({
      routes: [route],
    });
    try {
      const secure = await connectMitm(proxy);
      let response = '';
      secure.on('data', chunk => { response += chunk.toString(); });
      secure.write([
        'GET /v1/models/anthropic-moonshot__kimi-k3 HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n'));
      await once(secure, 'close');

      expect(response).toContain('200 OK');
      expect(response).toContain('anthropic-moonshot__kimi-k3');
      expect(response).toContain('Kimi K3 (Moonshot)');
    } finally {
      await proxy.close();
    }
  });

  it('routes POST requests with gatewayAliasId to the adapter', async () => {
    let adapterBody = '';
    const adapterServer = http.createServer(async (req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', chunk => chunks.push(Buffer.from(chunk)));
      await once(req, 'end');
      adapterBody = Buffer.concat(chunks).toString();
      res.writeHead(200, { 'Content-Type': 'application/json', Connection: 'close' });
      res.end('{"translated":true}');
    });
    const adapterPort = await listen(adapterServer);
    const route = {
      aliasId: 'relay:moonshot:kimi-k3',
      gatewayAliasId: 'anthropic-moonshot__kimi-k3',
      realModelId: 'kimi-k3-upstream',
      displayName: 'Kimi K3 (Moonshot)',
      upstreamUrl: '',
      apiKey: 'moonshot-secret',
      modelFormat: 'openai' as const,
      npm: '@ai-sdk/openai-compatible',
      providerId: 'moonshot',
    };
    const proxy = await startHttpProxy({
      routes: [route],
      adapterHandle: {
        port: adapterPort,
        token: 'adapter-local-token',
        close: () => adapterServer.close(),
      },
    });
    try {
      const body = JSON.stringify({ model: 'anthropic-moonshot__kimi-k3', messages: [], stream: false });
      const secure = await connectMitm(proxy);
      secure.resume();
      secure.write([
        'POST /v1/messages HTTP/1.1',
        `Host: ${RELAY_SENTINEL_HOST}`,
        'Content-Type: application/json',
        `Content-Length: ${Buffer.byteLength(body)}`,
        'Connection: close',
        '',
        '',
      ].join('\r\n') + body);
      await once(secure, 'close');

      expect(JSON.parse(adapterBody)).toMatchObject({ model: route.aliasId });
    } finally {
      await proxy.close();
    }
  });
});
