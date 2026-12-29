import { once } from 'node:events';
import { connect } from 'node:net';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import { MAX_CODEX_REQUEST_BYTES, startCodexProxy, type CodexProxyHandle } from '../src/codex-proxy.js';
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

it('rejects an oversized continuation from the header without waiting for its body', async () => {
  const closed = once(client, 'close', timeout());
  client.send('x', { fin: false });
  const header = Buffer.alloc(14);
  header[0] = 0x80;
  header[1] = 0xff;
  header.writeBigUInt64BE(BigInt(MAX_CODEX_REQUEST_BYTES), 2);
  (client as unknown as { _socket: import('node:net').Socket })._socket.write(header);
  expect((await closed)[0]).toBe(1009);
  expect(respond).not.toHaveBeenCalled();
});

it('keeps Unicode across empty continuations, split headers and interleaved pings', async () => {
  const input = '🦉' + 'x'.repeat(130_000);
  const message = Buffer.from(JSON.stringify({ model: FREE_POOL_MODEL_ID, input }));
  const split = message.indexOf('🦉') + 2;
  const ping = Buffer.from([0xff, 0xc2, 0]);
  const pong = once(client, 'pong', timeout());
  const reply = once(client, 'message', timeout());
  respond.mockResolvedValueOnce({ id: 'utf8' });
  client.send('', { fin: false });
  client.send(message.subarray(0, split), { fin: false });
  client.ping(ping);
  for (let i = 0; i < 32; i++) client.send('', { fin: false });
  const rest = message.subarray(split);
  const mask = Buffer.from([1, 2, 3, 4]);
  const header = Buffer.from([0, 0xff, 0, 0, 0, 0, 0, 0, 0, 0, ...mask]);
  header.writeBigUInt64BE(BigInt(rest.length), 2);
  const socket = (client as unknown as { _socket: import('node:net').Socket })._socket;
  for (const byte of header) {
    socket.write(Buffer.from([byte]));
    await new Promise<void>(resolve => setImmediate(resolve));
  }
  socket.write(Buffer.from(rest.map((b, i) => b ^ mask[i % 4]!)));
  client.send('', { fin: true });
  expect((await pong)[0]).toEqual(ping);
  expect(JSON.parse((await reply)[0].toString()).response.id).toBe('utf8');
  expect(respond).toHaveBeenCalledTimes(1);
  expect(respond.mock.calls[0]![1].input).toBe(input);
});

it('accepts exactly the byte limit in fragments with an intervening control frame', async () => {
  const prefix = JSON.stringify({ model: FREE_POOL_MODEL_ID, input: '' }).slice(0, -2);
  const length = MAX_CODEX_REQUEST_BYTES - Buffer.byteLength(prefix) - 2;
  const response = once(client, 'message', { signal: AbortSignal.timeout(10_000) });
  respond.mockResolvedValueOnce({ id: 'maximum' });
  client.send(prefix, { fin: false });
  client.send('x'.repeat(length), { fin: false });
  client.ping('hi');
  client.send('"}');
  expect(JSON.parse((await response)[0].toString()).response.id).toBe('maximum');
  expect(respond.mock.calls[0]![1].input).toHaveLength(length);
}, 15_000);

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
