import { WebSocket } from 'ws';
import { once } from 'node:events';
import { createServer, type ServerResponse } from 'node:http';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { startProxyCatalog } from '../src/proxy.js';
import { startCodexProxy } from '../src/codex-proxy.js';
import { startGeminiProxy } from '../src/gemini-proxy.js';
import { startCloudCodeGateway } from '../src/antigravity/cloud-code-gateway.js';
import { startServer } from '../src/server/router.js';
import { createModelCatalog } from '../src/server/models.js';

// Exercise real SDK fetches. In both cases the client has finished sending the request.
const host = '127.0.0.1';
const model = 'anthropic-test';
const messages = [{ role: 'user', content: 'hello' }];
const contents = [{ role: 'user', parts: [{ text: 'hello' }] }];
type Handle = { close(): void | Promise<void> };
type Target = { url: string; headers?: Record<string, string>; body: object };
const handles: Handle[] = [];
const upstream = createServer(req => req.resume());
const targets = new Map<string, Target>();

beforeAll(async () => {
  upstream.listen(0, host);
  await once(upstream, 'listening');
  await startTargets(handles, targets);
});

async function startTargets(handles: Handle[], targets: Map<string, Target>) {
  const origin = (s: { port: number }) => 'http://' + host + ':' + s.port;
  const baseURL = origin(upstream.address() as { port: number }) + '/v1';
  const completionsUrl = baseURL + '/chat/completions';
  const route = {
    apiKey: 'test', modelId: model, upstreamModelId: model, providerId: 'local', baseURL,
    npm: '@ai-sdk/openai-compatible', contextWindow: 8192, displayName: model, modelFormat: 'openai' as const,
  };
  const alias = { ...route, aliasId: model, realModelId: model, upstreamUrl: completionsUrl };
  const info = { ...route, id: model, name: model, apiBaseUrl: baseURL, sourceBackend: 'local', brand: 'test', isFree: false };
  const codex = await startCodexProxy([route]);
  const claude = await startProxyCatalog([alias], model);
  const gemini = await startGeminiProxy([alias]);
  const agy = await startCloudCodeGateway([{ ...route, catalogId: model, providerName: 'Local' }]);
  const server = await startServer({
    host, port: 0, serverPassword: null, apiKey: route.apiKey,
    catalog: createModelCatalog([info, { ...info, id: 'raw', completionsUrl }]),
    backends: { go: { baseUrl: baseURL }, zen: { baseUrl: baseURL } },
  });
  handles.push(codex, claude, gemini, agy, server);
  targets.set('Codex', { url: origin(codex) + '/v1/responses', headers: { authorization: 'Bearer proxy-local' }, body: { model, input: messages } });
  targets.set('Claude', { url: origin(claude) + '/v1/messages', headers: { 'x-api-key': claude.token }, body: { model, messages, max_tokens: 100 } });
  targets.set('Gemini', { url: origin(gemini) + '/v1beta/models/' + model + ':', headers: { 'x-goog-api-key': gemini.token }, body: { contents } });
  targets.set('Antigravity', { url: origin(agy) + '/v1internal:', body: { model, request: { contents } } });
  targets.set('Messages API', { url: server.url + '/anthropic/v1/messages', body: { model, messages, max_tokens: 100 } });
  targets.set('Chat API', { url: server.url + '/openai/v1/chat/completions', body: { model, messages } });
  targets.set('Raw API', { url: server.url + '/openai/v1/chat/completions', body: { model: 'raw', messages } });
  return { Codex: codex, Claude: claude, Gemini: gemini, Antigravity: agy, 'Chat API': server };
}

afterAll(async () => {
  upstream.closeAllConnections();
  upstream.close();
  await Promise.all(handles.map(h => h.close()));
});

async function readFirstMarker(res: ServerResponse, client: Promise<Response>) {
  res.writeHead(200, { 'content-type': 'text/event-stream' });
  const delta = { role: 'assistant', content: 'first-marker' };
  res.write('data: ' + JSON.stringify({ id: 'x', model, created: 1, object: 'chat.completion.chunk',
    choices: [{ index: 0, delta, finish_reason: null }] }) + '\n\n');
  const reply = await client;
  expect(reply.status).toBe(200);
  const reader = reply.body!.getReader();
  let text = '';
  while (!text.includes('first-marker')) {
    const next = await reader.read();
    expect(next.done).toBe(false);
    text += Buffer.from(next.value!).toString();
  }
  reader.releaseLock();
}

it.each(['Codex', 'Claude', 'Gemini', 'Antigravity', 'Chat API'] as const)(
  '%s shutdown closes active requests even if the client stays connected', async name => {
    const owned: typeof handles = [];
    const local: typeof targets = new Map();
    const selected = (await startTargets(owned, local))[name];
    const { url, headers, body } = local.get(name)!;
    const abort = new AbortController();
    const signal = AbortSignal.any([abort.signal, AbortSignal.timeout(4000)]);
    const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
    const client = fetch(url + (url.endsWith(':') ? 'streamGenerateContent?alt=sse' : ''), {
      method: 'POST', signal,
      headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ ...body, stream: true }),
    });
    let stopping: Promise<void> | undefined;
    try {
      const [, res] = await request as [unknown, ServerResponse];
      await readFirstMarker(res, client);
      const closed = once(res, 'close', { signal: AbortSignal.timeout(900) });
      const reader = (await client).body!.getReader();
      const interrupted = (async () => {
        while (!(await reader.read()).done) { /* drain any final buffered frames */ }
      })().then(() => false, () => true);
      stopping = Promise.resolve(selected.close());
      await Promise.all([closed, stopping]);
      expect(res.writableFinished).toBe(false);
      expect(await interrupted).toBe(true);
      expect(signal.aborted).toBe(false);
    } finally {
      abort.abort();
      await client.catch(() => {});
      upstream.closeAllConnections();
      await Promise.all(owned.map(h => h === selected && stopping ? stopping : h.close()));
    }
  },
);

it.each(['Chat API', 'Messages API'])('%s reports a provider reset after the first text', async name => {
  const { url, body, headers } = targets.get(name)!;
  const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
  const client = fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(4000),
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ ...body, stream: true }),
  });
  const [, res] = await request as [unknown, ServerResponse];
  await readFirstMarker(res, client);
  res.destroy();
  const reader = (await client).body!.getReader();
  let tail = '';
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      tail += Buffer.from(value).toString();
    }
  } catch (error) {
    expect(error).not.toMatchObject({ name: 'TimeoutError' });
    return;
  }
  expect(tail).toMatch(/event: error|relay-ai upstream error/);
});

it('flushes withheld prose and a single error to a slow Messages client after a reset', async () => {
  const owned: Handle[] = [];
  const local = new Map<string, Target>();
  const gateway = (await startTargets(owned, local))['Chat API'];
  const { url, body } = local.get('Messages API')!;
  const accepted = once(gateway.server, 'request');
  const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
  const client = fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(4000), headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ ...body, stream: true, tools: [{ name: 'read', input_schema: { type: 'object' } }] }),
  });
  try {
    const [, res] = await request as [unknown, ServerResponse];
    await readFirstMarker(res, client);
    const [, downstream] = await accepted as [unknown, ServerResponse];
    downstream.cork(); // hold any tail writes until end(), as with a backed-up socket
    const chunk = (delta: object) => 'data: ' + JSON.stringify({
      id: 'x', model, created: 1, object: 'chat.completion.chunk', choices: [{ index: 0, delta, finish_reason: null }],
    }) + '\n\n';
    const tool = { index: 0, id: 't1', type: 'function', function: { name: 'read', arguments: '{}' } };
    res.write(chunk({ tool_calls: [tool] }) + chunk({ content: 'prose-after-tool' }), () => res.destroy());
    const reader = (await client).body!.getReader();
    let tail = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      tail += Buffer.from(value).toString();
    }
    expect(tail).toContain('prose-after-tool');
    expect(tail.match(/event: error/g)).toHaveLength(1);
    expect(tail).not.toMatch(/message_stop|tool_use/);
  } finally {
    await Promise.all(owned.map(handle => handle.close()));
  }
});

it.each(['Chat API', 'Codex', 'Raw API'])('%s completes a finished Chat SSE turn when the provider keeps the socket open', async name => {
  const { url, body, headers } = targets.get(name)!;
  const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
  const client = fetch(url, {
    method: 'POST', signal: AbortSignal.timeout(4000), headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ ...body, stream: true }),
  });
  const [, res] = await request as [unknown, ServerResponse];
  await readFirstMarker(res, client);
  const closed = once(res, 'close', { signal: AbortSignal.timeout(1200) });
  const reader = (await client).body!.getReader();
  const finish = {
    id: 'x', model, created: 1, object: 'chat.completion.chunk',
    choices: [{ index: 0, delta: {}, finish_reason: 'stop' }],
    usage: { prompt_tokens: 23, completion_tokens: 17, total_tokens: 40 },
  };
  const marker = name === 'Chat API' ? 'id: 42\r\ndata: [DONE]\r\nretry: 3000' : 'data: [DONE]';
  res.write('data: ' + JSON.stringify(finish) + '\r\n\r\n' + marker + '\r\n\r\n');
  const keepalive = setInterval(() => res.write(': keepalive\n\n'), 25);
  try {
    await closed;
    let tail = '';
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      tail += Buffer.from(value).toString();
    }
    expect(tail).toContain(name === 'Codex' ? 'response.completed' : '[DONE]');
    expect(tail).toContain(name === 'Codex' ? '"output_tokens":17' : '"completion_tokens":17');
    if (name === 'Raw API') expect(tail).toContain('data: ' + JSON.stringify(finish) + '\r\n\r\ndata: [DONE]\r\n\r\n');
  } finally {
    clearInterval(keepalive);
    if (!res.destroyed) res.destroy();
    await reader.cancel().catch(() => {});
  }
});

it('allows simultaneous API stop requests', async () => {
  const owned: Handle[] = [];
  const gateway = (await startTargets(owned, new Map()))['Chat API'];
  try {
    await Promise.all([gateway.close(), gateway.close()]);
  } finally {
    await Promise.all(owned.filter(h => h !== gateway).map(h => h.close()));
  }
});

for (const name of ['Codex', 'Claude', 'Gemini', 'Antigravity', 'Messages API', 'Chat API', 'Raw API']) {
  it.each([false, true])(name + ' cancels an abandoned generation (stream=%s)', async stream => {
    const { url, body, headers } = targets.get(name)!;
    const abort = new AbortController();
    const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
    const method = url.endsWith(':') ? (stream ? 'streamGenerateContent?alt=sse' : 'generateContent') : '';
    const client = fetch(url + method, {
      method: 'POST', signal: AbortSignal.any([abort.signal, AbortSignal.timeout(4000)]),
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify({ ...body, stream }),
    });
    try {
      const [, res] = await request as [unknown, ServerResponse];
      if (stream) await readFirstMarker(res, client);
      const closed = once(res, 'close', { signal: AbortSignal.timeout(750) });
      abort.abort();
      await client.catch(() => {});
      await closed;
      expect(res.writableFinished).toBe(false);
    } finally {
      abort.abort();
      await client.catch(() => {});
      upstream.closeAllConnections();
    }
  });
}

// A provider can send a terminal SDK error and then leave its HTTP body open.
// A normally completed downstream response must release that connection too.
it.each(['Codex', 'Claude', 'Gemini', 'Antigravity', 'Messages API', 'Chat API', 'Codex WS'])(
  '%s stops the upstream after a terminal error without EOF', async name => {
    const { url, headers, body } = targets.get(name === 'Codex WS' ? 'Codex' : name)!;
    const client = name === 'Codex WS' ? new WebSocket(url.replace('http:', 'ws:'), { headers }) : undefined;
    const sdkLog = vi.spyOn(console, 'error');
    const abort = new AbortController();
    try {
      if (client) await once(client, 'open');
      const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
      const data = JSON.stringify({ ...body, stream: true });
      const method = url.endsWith(':') ? 'streamGenerateContent?alt=sse' : '';
      const output = client ? new Promise<string>(resolve => {
        client.on('message', message => { if (message.toString().includes('response.failed')) resolve(message.toString()); });
        client.send(data);
      }) : fetch(url + method, {
        method: 'POST', signal: abort.signal, headers: { 'content-type': 'application/json', ...headers }, body: data,
      }).then(reply => reply.text());
      const [, res] = await request;
      const closed = once(res, 'close', { signal: AbortSignal.timeout(1200) });
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      res.write('data: {"id":"test","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{"content":"hi"},"finish_reason":null}]}\n\n');
      res.write('data: {"error":{"message":"upstream-crash","type":"server_error"}}\n\n');
      const [response] = await Promise.all([output, closed]);
      expect(response).toContain('upstream-crash');
      expect(sdkLog).not.toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ message: 'upstream-crash' }) }));
      expect(res.writableFinished).toBe(false);
      if (client) {
        const next = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
        const completed = new Promise<string>(resolve => {
          client.on('message', message => { if (message.toString().includes('response.completed')) resolve(message.toString()); });
        });
        client.send(data);
        const [, retry] = await next;
        retry.writeHead(200, { 'content-type': 'text/event-stream' });
        retry.end('data: {"id":"next","object":"chat.completion.chunk","created":1,"model":"m","choices":[{"index":0,"delta":{"content":"second-turn"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n');
        expect(await completed).toContain('second-turn');
      }
    } finally {
      abort.abort();
      sdkLog.mockRestore();
      client?.terminate();
      upstream.closeAllConnections();
    }
  },
);

it.each(['http', 'ws'])('cancels pending Codex collaboration requests on %s disconnect', async protocol => {
  const nativeBaseUrl = 'http://' + host + ':' + (upstream.address() as { port: number }).port;
  const capability = 'E'.repeat(43);
  const handle = await startCodexProxy([{
    modelId: 'provider__child', npm: '@ai-sdk/openai-compatible', apiKey: 'test',
    baseURL: nativeBaseUrl + '/v1', upstreamModelId: 'child', providerId: 'provider',
  }], {
    requireAuth: false,
    mixedNative: {
      nativeModelIds: new Set(['gpt-5.6-luna']), subagentRouteModelId: 'provider__child',
      capability, nativeBaseUrl, nativePayloadRelayModel: 'gpt-5.6-luna',
    },
  });
  const headers = { authorization: 'Bearer native', 'chatgpt-account-id': 'acct' };
  const url = protocol + '://' + host + ':' + handle.port + '/_relay-codex/' + capability + '/v1/responses';
  const body = JSON.stringify({
    model: 'gpt-5.6-luna', stream: true, client_metadata: { 'x-openai-subagent': true },
    input: [{ type: 'agent_message', content: [
      { type: 'input_text', text: 'Message Type: NEW_TASK\nTask name: /root/probe\nSender: /root\nPayload:' },
      { type: 'encrypted_content', encrypted_content: 'gAAAAA' + 'A'.repeat(40) },
    ] }],
  });
  const abort = new AbortController();
  const socket = protocol === 'ws' ? new WebSocket(url, { headers }) : undefined;
  try {
    if (socket) await once(socket, 'open');
    const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
    if (socket) socket.send(body);
    else void fetch(url, { method: 'POST', headers, body, signal: abort.signal }).catch(() => {});
    const [req, res] = await request;
    expect(req.url).toBe('/responses');
    if (socket) res.write('data: ');
    const closed = once(res, 'close', { signal: AbortSignal.timeout(750) });
    socket?.close();
    abort.abort();
    await closed;
    expect(res.writableFinished).toBe(false);
  } finally {
    abort.abort();
    socket?.terminate();
    upstream.closeAllConnections();
    await handle.close();
  }
});

it.each(['close', 'terminate'] as const)('cancels a Codex stream after a WebSocket %s', async action => {
  const { url, headers, body } = targets.get('Codex')!;
  const socket = new WebSocket(url.replace('http:', 'ws:'), { headers });
  try {
    await once(socket, 'open');
    const request = once(upstream, 'request', { signal: AbortSignal.timeout(3000) });
    socket.send(JSON.stringify({ type: 'response.create', ...body }));
    const [, res] = await request as [unknown, ServerResponse];
    const closed = once(res, 'close', { signal: AbortSignal.timeout(750) });
    socket[action]();
    await closed;
    expect(res.writableFinished).toBe(false);
  } finally {
    socket.terminate();
    upstream.closeAllConnections();
  }
});
