import { once } from 'node:events';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getCodexProxyDebugLogPath } from '../src/trace-log.js';
import { WebSocket } from 'ws';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createLanguageModel } from '../src/provider-factory.js';
import { translateResponsesRequest, writeResponsesErrorStream } from '../src/codex-responses-adapter.js';
import { createOverflowGate, startCodexProxy, type CodexProxyHandle } from '../src/codex-proxy.js';

vi.mock('../src/provider-factory.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/provider-factory.js')>();
  return { ...actual, createLanguageModel: vi.fn().mockResolvedValue({}) };
});
vi.mock('../src/codex-responses-adapter.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/codex-responses-adapter.js')>();
  return { ...actual, translateResponsesRequest: vi.fn(() => { throw new Error('translate exploded'); }) };
});

describe('stream path errors after headers (review fix)', () => {
  let handle: CodexProxyHandle | undefined;
  afterEach(() => { handle?.close(); handle = undefined; vi.mocked(translateResponsesRequest).mockClear(); });

  it('ends the stream with response.failed when building the request throws', async () => {
    handle = await startCodexProxy([{ modelId: 'm', npm: '@ai-sdk/anthropic', apiKey: 'x', upstreamModelId: 'claude-opus-5-5', providerId: 'anthropic' } as never], { requireAuth: false });
    const res = await fetch(`http://127.0.0.1:${handle.port}/v1/responses`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'm', input: 'hi', stream: true }),
      signal: AbortSignal.timeout(4_000),
    });
    const text = await res.text();
    expect(text).toContain('event: response.failed');
    expect(text).toContain('translate exploded');
    const events = text.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)));
    expect(events.map(e => e.type)).toEqual(['response.created', 'response.failed']);
    expect(events[1].response.id).toBe(events[0].response.id);
  }, 10_000);
});

const routes = [{ modelId: 'm', npm: '@ai-sdk/anthropic', apiKey: 'x', upstreamModelId: 'claude-opus-5-5', providerId: 'anthropic' }];
const request = { model: 'm', input: 'hi', stream: true };

it('keeps rejected request contents, headers and mixed capabilities out of Codex diagnostics', async () => {
  const home = mkdtempSync(join(tmpdir(), 'codex-bad-request-'));
  vi.stubEnv('RELAY_AI_HOME', home);
  const capability = 'C'.repeat(43);
  let handle: CodexProxyHandle | undefined;
  let ws: WebSocket | undefined;
  try {
    handle = await startCodexProxy(routes, {
      debug: true, requireAuth: false, mixedNative: { nativeModelIds: new Set(['native']), capability },
    });
    const url = 'http://127.0.0.1:' + handle.port + '/_relay-codex/' + capability + '/v1/responses';
    const headers = { cookie: 'marker-cookie', 'chatgpt-account-id': 'marker-account' };
    for (const body of ['marker-malformed', '["marker-wrong-shape"]']) {
      const response = await fetch(url, { method: 'POST', headers, body });
      expect(response.status).toBe(400);
      await response.text();
    }
    ws = new WebSocket(url.replace('http:', 'ws:'), { headers });
    await once(ws, 'open');
    ws.send('marker-websocket');
    await once(ws, 'message', { signal: AbortSignal.timeout(2000) });
    const trace = readFileSync(getCodexProxyDebugLogPath(), 'utf8');
    expect(trace.match(/Invalid JSON body/g)).toHaveLength(3);
    expect(trace).not.toContain('marker-');
    expect(trace).not.toContain(capability);
  } finally {
    ws?.terminate();
    await handle?.close();
    vi.unstubAllEnvs();
    rmSync(home, { force: true, recursive: true });
  }
});

describe('Codex request failures', () => {
  let handle: CodexProxyHandle;
  let client: WebSocket | undefined;
  beforeEach(async () => { handle = await startCodexProxy(routes, { requireAuth: false }); });
  afterEach(() => { client?.terminate(); client = undefined; handle.close(); });

  const post = (body: unknown) => fetch(`http://127.0.0.1:${handle.port}/v1/responses`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', session_id: 'http' },
    body: JSON.stringify(body), signal: AbortSignal.timeout(2_000),
  });

  async function connect() {
    client = new WebSocket(`ws://127.0.0.1:${handle.port}/v1/responses`, { headers: { session_id: 'ws' } });
    await once(client, 'open');
    return client;
  }

  it.each([{ body: null }, { body: [] }, { body: 'bad' }])('rejects non-object HTTP body $body', async ({ body }) => {
    expect((await post(body)).status).toBe(400);
  });

  it('rejects JSON null on a WebSocket', async () => {
    const ws = await connect();
    ws.send('null');
    const [data] = await once(ws, 'message', { signal: AbortSignal.timeout(2_000) });
    expect(JSON.parse(data.toString()).error.type).toBe('invalid_request_error');
  });

  it('reports HTTP session model failures before sending stream headers and recovers', async () => {
    vi.mocked(createLanguageModel).mockRejectedValueOnce(new Error('session model unavailable'));
    const res = await post(request);
    expect(res.status).toBe(500);
    expect((await res.json()).error.message).toContain('session model unavailable');
    expect(await (await post(request)).text()).toContain('translate exploded');
  });

  it('clears the busy flag on session failure and reuses the socket', async () => {
    const ws = await connect();
    vi.mocked(createLanguageModel).mockRejectedValueOnce(new Error('session model unavailable'));
    const events: { type: string; response?: { id: string; error?: { message: string } } }[] = [];
    ws.on('message', data => events.push(JSON.parse(data.toString())));
    ws.send(JSON.stringify(request));
    await vi.waitFor(() => expect(events[0]?.response?.error?.message).toContain('session model unavailable'));
    ws.send(JSON.stringify(request));
    await vi.waitFor(() => expect(events.at(-1)?.response?.error?.message).toContain('translate exploded'));
    expect(events.map(e => e.type)).toEqual(['response.failed', 'response.created', 'response.failed']);
    expect(events[2]?.response?.id).toBe(events[1]?.response?.id);
  });
});

describe('Codex attempt boundaries', () => {
  it('keeps the retry invisible even if cleanup throws after the provider overflows', () => {
    const write = vi.fn();
    const gate = createOverflowGate(write, true);
    writeResponsesErrorStream('m', 'prompt is too long: 30000 tokens > 20000 maximum', gate.write, 400);
    expect(gate.held()?.kind).toBe('context');
    writeResponsesErrorStream('m', 'cleanup failed', gate.write, 500);
    expect(write).not.toHaveBeenCalled();
  });

  it.each(['completed', 'incomplete', 'failed'])('stops at response.%s even when retry is disabled', terminal => {
    const write = vi.fn();
    const gate = createOverflowGate(write, false);
    gate.write(`event: response.${terminal}\ndata: {}\n\n`);
    writeResponsesErrorStream('m', 'cleanup failed', gate.write, 500);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('never retries an overflow after output', () => {
    const write = vi.fn();
    const gate = createOverflowGate(write, true);
    gate.write('event: response.output_item.added\ndata: {}\n\n');
    writeResponsesErrorStream('m', 'prompt is too long: 30000 tokens > 20000 maximum', gate.write, 400);
    expect(write).toHaveBeenCalledTimes(2);
    expect(gate.held()).toBeUndefined();
  });
});
