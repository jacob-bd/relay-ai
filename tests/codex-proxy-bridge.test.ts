import { once } from 'node:events';
import { connect } from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { startCodexProxy, type CodexProxyHandle } from '../src/codex-proxy.js';
import { FREE_POOL_MODEL_ID, type CodexPoolRuntime } from '../src/pool/codex-runtime.js';

const capability = 'B'.repeat(43);
const turn = JSON.stringify({ type: 'response.create', model: 'native', input: 'hi' });
const completed = JSON.stringify({ type: 'response.completed', response: { status: 'completed' } });
const respond = vi.fn<CodexPoolRuntime['respond']>();
let upstream: WebSocketServer;
let proxy: CodexProxyHandle;
let client: WebSocket;
const timeout = () => ({ signal: AbortSignal.timeout(2_000) });

beforeEach(async () => {
  upstream = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  await once(upstream, 'listening');
  const { port } = upstream.address() as { port: number };
  respond.mockReset();
  proxy = await startCodexProxy([], {
    requireAuth: false, pool: { respond } as unknown as CodexPoolRuntime,
    mixedNative: { nativeModelIds: new Set(['native']), capability, nativeBaseUrl: `http://127.0.0.1:${port}` },
  });
  client = new WebSocket(`ws://127.0.0.1:${proxy.port}/_relay-codex/${capability}/v1/responses`);
  await once(client, 'open');
});

afterEach(async () => {
  client.terminate();
  proxy.close();
  for (const socket of upstream.clients) socket.terminate();
  await new Promise<void>(resolve => upstream.close(() => resolve()));
});

async function startTurn(): Promise<WebSocket> {
  const connected = once(upstream, 'connection', timeout());
  client.send(turn);
  const [socket] = await connected;
  await once(socket, 'message', timeout());
  return socket;
}

it('rejects a malformed mixed upgrade target without throwing', async () => {
  const raw = connect(proxy.port, '127.0.0.1');
  try {
    raw.write('GET // HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n');
    const [data] = await once(raw, 'data', timeout());
    expect(data.toString()).toMatch(/^HTTP\/1\.1 4\d\d /);
  } finally { raw.destroy(); }
});

it('echoes opaque bytes in a WebSocket ping', async () => {
  const payload = Buffer.from([0xff, 0x00, 0xc2]);
  client.ping(payload);
  const [pong] = await once(client, 'pong', timeout());
  expect(pong).toEqual(payload);
});

it('forwards a native error once and allows a later turn on the same bridge', async () => {
  const socket = await startTurn();
  socket.send(JSON.stringify({ type: 'error', error: { message: 'slow down' } }));
  const [error] = await once(client, 'message', timeout());
  expect(JSON.parse(error.toString()).error.message).toBe('slow down');
  client.send(turn);
  await once(socket, 'message', timeout());
  socket.send(completed);
  const [response] = await once(client, 'message', timeout());
  expect(response.toString()).toBe(completed);
});

it('closes normally on a completed native turn even when the provider omits a close code', async () => {
  const socket = await startTurn();
  const closed = once(client, 'close', timeout());
  socket.send(completed);
  socket.close();
  expect((await closed)[0]).toBe(1000);
});

it('rejects a second turn during native connect instead of dropping it', async () => {
  const closed = once(client, 'close', timeout());
  client.send(turn);
  client.send(turn);
  expect((await closed)[0]).toBe(1008);
});

it('does not overlap a pending native turn with another provider', async () => {
  const socket = await startTurn();
  const closed = once(client, 'close', timeout());
  client.send(JSON.stringify({ model: FREE_POOL_MODEL_ID }));
  expect((await closed)[0]).toBe(1008);
  expect(respond).not.toHaveBeenCalled();
  await vi.waitFor(() => expect(socket.readyState).toBe(WebSocket.CLOSED));
});

it('keeps a new pool turn alive when the previous native connection closes', async () => {
  const socket = await startTurn();
  socket.send(completed);
  await once(client, 'message', timeout());
  respond.mockImplementationOnce(async () => {
    if (socket.readyState === WebSocket.OPEN) socket.close();
    await vi.waitFor(() => expect(socket.readyState).toBe(WebSocket.CLOSED));
    return { id: 'pool' };
  });
  const messages: string[] = [];
  client.on('message', data => messages.push(data.toString()));
  client.send(JSON.stringify({ model: FREE_POOL_MODEL_ID }));
  await vi.waitFor(() => expect(messages).toHaveLength(1));
  expect(JSON.parse(messages[0]!)).toMatchObject({ type: 'response.completed', response: { id: 'pool' } });
  expect(client.readyState).toBe(WebSocket.OPEN);
});

it('shuts down both sides of an active native WebSocket with the proxy', async () => {
  const socket = await startTurn();
  proxy.close();
  await vi.waitFor(() => {
    expect(client.readyState).toBe(WebSocket.CLOSED);
    expect(socket.readyState).toBe(WebSocket.CLOSED);
  });
});

it('aborts pool work when the proxy closes an upgraded socket', async () => {
  respond.mockImplementationOnce(async (_, __, signal) => {
    await once(signal, 'abort');
    throw signal.reason;
  });
  client.send(JSON.stringify({ model: FREE_POOL_MODEL_ID }));
  await vi.waitFor(() => expect(respond).toHaveBeenCalledOnce());
  proxy.close();
  await vi.waitFor(() => expect(respond.mock.calls[0]![2].aborted).toBe(true));
});
