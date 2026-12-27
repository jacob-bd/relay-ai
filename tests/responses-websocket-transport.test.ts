import { getEventListeners, once } from 'node:events';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { type WebSocket, WebSocketServer } from 'ws';
import { createResponsesWebSocketFetch } from '../src/oauth/responses-websocket.js';

async function readEvents(server: Server | WebSocketServer) {
  const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/responses`;
  const log: string[] = [];
  const wsFetch = createResponsesWebSocketFetch(url, msg => log.push(msg));
  const controller = new AbortController();
  // A failed upgrade used to hang until the caller cancelled.
  const timer = setTimeout(() => controller.abort(), 2_000);
  try {
    const res = await wsFetch(url, {
      method: 'POST', body: '{}', signal: controller.signal,
      headers: { Authorization: 'Bearer private-token' },
    });
    const text = await res.text();
    expect(controller.signal.aborted, 'response stalled until caller cancellation').toBe(false);
    expect(text + log.join('\n')).not.toContain('private-');
    expect.soft(getEventListeners(controller.signal, 'abort')).toHaveLength(0);
    return text.split('\n\n').filter(Boolean).map(line => JSON.parse(line.slice('data: '.length)));
  } finally {
    clearTimeout(timer);
  }
}

async function readSocketEvents(reply: (socket: WebSocket) => void) {
  const server = new WebSocketServer({ port: 0, host: '127.0.0.1' });
  onTestFinished(async () => {
    for (const socket of server.clients) socket.terminate();
    await new Promise<void>(resolve => server.close(() => resolve()));
  });
  await once(server, 'listening');
  server.on('connection', socket => socket.once('message', () => reply(socket)));
  return readEvents(server);
}

describe('Responses WebSocket transport', () => {
  it.each([401, 429])('fails once on HTTP %i and closes the rejected connection', async status => {
    let disconnected = false;
    const server = createServer((req, res) => {
      req.socket.once('close', () => { disconnected = true; });
      res.writeHead(status, { 'x-detail': 'private-header' });
      if (status === 401) res.end('private-body');
      else res.write('private-stalled-body'); // never end this rejection
    });
    onTestFinished(async () => {
      server.closeAllConnections();
      await new Promise<void>(resolve => server.close(() => resolve()));
    });
    await once(server.listen(0, '127.0.0.1'), 'listening');

    expect(await readEvents(server)).toEqual([
      expect.objectContaining({
        type: 'error', sequence_number: 0,
        error: { type: 'server_error', code: 'unknown', message: expect.stringContaining(String(status)) },
      }),
    ]);
    await vi.waitFor(() => expect(disconnected).toBe(true));
  });

  it.each([1000, 1005])('reports a close (%i) before a terminal frame after partial output', async code => {
    const events = await readSocketEvents(socket => {
      socket.send(JSON.stringify({ type: 'response.output_text.delta', delta: 'partial' }));
      socket.send(JSON.stringify({ type: 'response.function_call_arguments.delta', delta: '{"key":' }));
      if (code === 1000) socket.close(1000, 'private-reason');
      else socket.close(); // ws reports a close frame without a status as 1005
    });
    expect(events.map(event => event.type)).toEqual([
      'response.output_item.added', 'response.output_text.delta', 'response.function_call_arguments.delta', 'error',
    ]);
    expect(events.at(-1).error.message).toContain(String(code));
  });

  it.each(['response.completed', 'response.failed', 'response.incomplete', 'error'])(
    'does not append a transport error after %s', async type => {
      const events = await readSocketEvents(socket => {
        socket.send(JSON.stringify({ type }));
        socket.close(1000);
      });
      expect(events.map(event => event.type)).toEqual([type]);
    },
  );
});
