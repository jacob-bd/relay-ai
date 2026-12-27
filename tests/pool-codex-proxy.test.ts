import { describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { once } from 'node:events';
import { startCodexProxy } from '../src/codex-proxy.js';
import { CodexPoolRuntime, FREE_POOL_MODEL_ID, type CodexPoolRoute } from '../src/pool/codex-runtime.js';
const member = { providerId: 'account', modelId: 'm' };
const route: CodexPoolRoute = {
  member, revision: 'rev', identity: { account: 'account', endpointRevision: 'rev', model: 'm' },
  freeStatus: 'verified_free', catalogVerified: true, accessVerified: true, billingSafe: true,
  targets: ['codex'], toolsVerified: true, defaultEffortVerified: true, effortLevels: ['high'], contextFits: true, contextVerified: true,
  async open() { return (async function* () {
    yield { type: 'text-start', id: 't' }; yield { type: 'text-delta', id: 't', text: 'OK' };
    yield { type: 'text-end', id: 't' }; yield { type: 'finish', finishReason: 'stop' };
  })(); },
};
describe('Codex proxy pool integration', () => {
  it('preserves the incomplete event on a collected WebSocket turn', async () => {
    const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [{
      ...route,
      async open() { return (async function* () {
        yield { type: 'text-delta', id: 't', text: 'partial' };
        yield { type: 'finish', finishReason: 'length' };
      })(); },
    }]);
    const proxy = await startCodexProxy([], { requireAuth: false, pool: runtime });
    const ws = new WebSocket('ws://127.0.0.1:' + proxy.port + '/v1/responses');
    try {
      await once(ws, 'open');
      ws.send(JSON.stringify({ model: FREE_POOL_MODEL_ID, input: 'hi',
        client_metadata: { session_id: 's', thread_id: 't', turn_id: '1' } }));
      const [raw] = await once(ws, 'message', { signal: AbortSignal.timeout(2000) });
      expect(JSON.parse(raw.toString())).toMatchObject({ type: 'response.incomplete', response: { status: 'incomplete' } });
    } finally { ws.terminate(); proxy.close(); }
  });
  it.each(['http', 'ws'])('fails the original %s pool response when a member drops mid-answer', async protocol => {
    const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [{
      ...route,
      async open() { return (async function* () {
        yield { type: 'text-delta', id: 't', text: 'partial' };
        throw new Error('upstream failed');
      })(); },
    }]);
    const proxy = await startCodexProxy([], { requireAuth: false, pool: runtime });
    const url = protocol + '://127.0.0.1:' + proxy.port + '/v1/responses';
    const body = JSON.stringify({
      model: FREE_POOL_MODEL_ID, input: 'hi', stream: true,
      client_metadata: { session_id: 's', thread_id: 'thread', turn_id: '1' },
    });
    const events: Array<{ type: string; response?: { id: string } }> = [];
    let client: WebSocket | undefined;
    try {
      if (protocol === 'ws') {
        client = new WebSocket(url);
        client.on('message', data => {
          const event = JSON.parse(data.toString());
          events.push(event);
          if (event.type === 'response.failed') client!.close();
        });
        await once(client, 'open');
        client.send(body);
        await once(client, 'close', { signal: AbortSignal.timeout(3000) });
      } else {
        const response = await fetch(url, { method: 'POST', body, signal: AbortSignal.timeout(3000) });
        for (const line of (await response.text()).split('\n')) {
          if (line.startsWith('data: ')) events.push(JSON.parse(line.slice(6)));
        }
      }
      expect(events[0]?.type).toBe('response.created');
      expect(events.some(e => e.type === 'response.output_text.delta')).toBe(true);
      expect(events.at(-1)?.type).toBe('response.failed');
      expect(events.at(-1)?.response?.id).toBe(events[0]?.response?.id);
    } finally { client?.terminate(); proxy.close(); }
  });
  it('serves explicit authenticated pool HTTP requests through production runtime', async () => {
    const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [route]);
    const proxy = await startCodexProxy([], { requireAuth: true, pool: runtime });
    try {
      const response = await fetch('http://127.0.0.1:' + proxy.port + '/v1/responses', {
        method: 'POST', headers: { authorization: 'Bearer proxy-local', 'content-type': 'application/json',
          'x-codex-turn-metadata': JSON.stringify({ session_id: 's', thread_id: 't', turn_id: '1' }) },
        body: JSON.stringify({ model: FREE_POOL_MODEL_ID, input: 'hi', stream: false }),
      });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ model: FREE_POOL_MODEL_ID, status: 'completed', output: [{ content: [{ text: 'OK' }] }] });
    } finally { proxy.close(); }
  });
  it('never substitutes a concrete route when the pool runtime is absent', async () => {
    const proxy = await startCodexProxy([], { requireAuth: true });
    try {
      const response = await fetch('http://127.0.0.1:' + proxy.port + '/v1/responses', {
        method: 'POST', headers: { authorization: 'Bearer proxy-local', 'content-type': 'application/json' },
        body: JSON.stringify({ model: FREE_POOL_MODEL_ID, input: 'hi' }),
      });
      expect(response.status).toBe(400);
    } finally { proxy.close(); }
  });
  it('does not treat an unknown model as a pool fallback', async () => {
    const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [route]);
    const proxy = await startCodexProxy([], { requireAuth: true, pool: runtime });
    try {
      const response = await fetch('http://127.0.0.1:' + proxy.port + '/v1/responses', {
        method: 'POST', headers: { authorization: 'Bearer proxy-local', 'content-type': 'application/json' },
        body: JSON.stringify({ model: 'not-the-pool', input: 'hi' }),
      });
      expect(response.status).toBe(404);
    } finally { proxy.close(); }
  });
});

it('cancels a pool request when the HTTP caller disconnects', async () => {
  let aborted = false;
  const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [{
    ...route,
    async open(signal) {
      return (async function* () {
        yield { type: 'text-delta', text: 'first' };
        await new Promise<void>(resolve => {
          if (signal.aborted) { aborted = true; resolve(); }
          else signal.addEventListener('abort', () => { aborted = true; resolve(); }, { once: true });
        });
      })();
    },
  }]);
  const proxy = await startCodexProxy([], { requireAuth: true, pool: runtime });
  try {
    const response = await fetch('http://127.0.0.1:' + proxy.port + '/v1/responses', {
      method: 'POST', headers: { authorization: 'Bearer proxy-local', 'content-type': 'application/json',
        'x-codex-turn-metadata': JSON.stringify({ session_id: 's', thread_id: 'cancel', turn_id: '1' }) },
      body: JSON.stringify({ model: FREE_POOL_MODEL_ID, input: 'hi', stream: true }),
    });
    const reader = response.body!.getReader();
    await reader.read();
    await reader.cancel();
    for (let i = 0; i < 50 && !aborted; i++) await new Promise(resolve => setTimeout(resolve, 10));
    expect(aborted).toBe(true);
  } finally { proxy.close(); }
});

it('lists the single pool model only when a pool runtime is configured', async () => {
  const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [route]);
  const withPool = await startCodexProxy([], { requireAuth: true, pool: runtime });
  try {
    const body = await (await fetch('http://127.0.0.1:' + withPool.port + '/v1/models')).json() as { data: Array<{ id: string }> };
    expect(body.data.map(model => model.id)).toEqual(['relay-free-pool']);
  } finally { withPool.close(); }
  const withoutPool = await startCodexProxy([], { requireAuth: true });
  try {
    const body = await (await fetch('http://127.0.0.1:' + withoutPool.port + '/v1/models')).json() as { data: Array<{ id: string }> };
    expect(body.data).toEqual([]);
  } finally { withoutPool.close(); }
});

it('serves pool turns over WebSocket using per-frame client metadata', async () => {
  const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [route]);
  const proxy = await startCodexProxy([], { pool: runtime, requireAuth: false });
  try {
    const events = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const client = new WebSocket('ws://127.0.0.1:' + proxy.port + '/v1/responses');
      const seen: Array<Record<string, unknown>> = [];
      const timer = setTimeout(() => { client.terminate(); reject(new Error('WS pool timeout')); }, 3000);
      client.on('open', () => client.send(JSON.stringify({
        model: FREE_POOL_MODEL_ID,
        input: 'hi',
        stream: true,
        client_metadata: { session_id: 's', thread_id: 'ws-thread', turn_id: 'turn-1' },
      })));
      client.on('message', data => {
        const event = JSON.parse(data.toString()) as Record<string, unknown>;
        seen.push(event);
        if (['response.completed', 'response.failed', 'error'].includes(String(event.type))) client.close();
      });
      client.on('close', () => { clearTimeout(timer); resolve(seen); });
      client.on('error', reject);
    });
    const completed = events.find(event => event.type === 'response.completed') as
      { response?: { model?: string; output?: Array<{ content?: Array<{ text?: string }> }> } } | undefined;
    expect(completed?.response?.model).toBe(FREE_POOL_MODEL_ID);
    expect(completed?.response?.output?.[0]?.content?.[0]?.text).toBe('OK');
  } finally { proxy.close(); }
});

it('keeps the pool unavailable on WebSocket when no runtime is configured', async () => {
  const proxy = await startCodexProxy([], { requireAuth: false });
  try {
    const events = await new Promise<Array<Record<string, unknown>>>((resolve, reject) => {
      const client = new WebSocket('ws://127.0.0.1:' + proxy.port + '/v1/responses');
      const seen: Array<Record<string, unknown>> = [];
      const timer = setTimeout(() => { client.terminate(); reject(new Error('WS pool timeout')); }, 3000);
      client.on('open', () => client.send(JSON.stringify({ model: FREE_POOL_MODEL_ID, input: 'hi', stream: true })));
      client.on('message', data => {
        const event = JSON.parse(data.toString()) as Record<string, unknown>;
        seen.push(event);
        if (['response.completed', 'response.failed', 'error'].includes(String(event.type))) client.close();
      });
      client.on('close', () => { clearTimeout(timer); resolve(seen); });
      client.on('error', reject);
    });
    expect(JSON.stringify(events)).toContain('Free pool is not configured for this proxy');
  } finally { proxy.close(); }
});

it('serves the pool on an unauthenticated loopback proxy only when explicitly configured', async () => {
  const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [route]);
  const proxy = await startCodexProxy([], { pool: runtime, requireAuth: false });
  try {
    const response = await fetch('http://127.0.0.1:' + proxy.port + '/v1/responses', {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://127.0.0.1:5173' },
      body: JSON.stringify({
        model: FREE_POOL_MODEL_ID,
        input: 'hi',
        stream: false,
        client_metadata: { session_id: 's', thread_id: 'desktop', turn_id: '1' },
      }),
    });
    expect(response.status).toBe(200);
  } finally { proxy.close(); }
});

it('lists and serves the pool alongside a concrete route', async () => {
  const runtime = new CodexPoolRuntime({ members: [member], effort: 'auto', receipts: [] }, async () => [route]);
  const concrete = {
    modelId: 'concrete-model',
    upstreamModelId: 'concrete-model',
    providerId: 'account',
    npm: '@ai-sdk/openai-compatible',
    apiKey: 'fake',
    baseURL: 'http://127.0.0.1:1/v1',
  };
  const proxy = await startCodexProxy([concrete], { requireAuth: true, pool: runtime });
  try {
    const models = await (await fetch('http://127.0.0.1:' + proxy.port + '/v1/models')).json() as { data: Array<{ id: string }> };
    expect(models.data.map(item => item.id)).toEqual(expect.arrayContaining(['concrete-model', 'relay-free-pool']));
    const response = await fetch('http://127.0.0.1:' + proxy.port + '/v1/responses', {
      method: 'POST',
      headers: {
        authorization: 'Bearer proxy-local',
        'content-type': 'application/json',
        'x-codex-turn-metadata': JSON.stringify({ session_id: 's', thread_id: 'together', turn_id: '1' }),
      },
      body: JSON.stringify({ model: FREE_POOL_MODEL_ID, input: 'hi', stream: false }),
    });
    expect(response.status).toBe(200);
    expect((await response.json()).model).toBe(FREE_POOL_MODEL_ID);
  } finally { proxy.close(); }
});
