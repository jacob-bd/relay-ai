// From a built worktree, run separately from tests and other benchmarks.
// node_modules/.bin/esbuild scripts/bench-boundaries.ts --bundle --packages=external --platform=node --format=esm --outfile=node_modules/.boundaries.mjs
// node --expose-gc node_modules/.boundaries.mjs [catalog|files|ws]
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import type { CodexPoolRuntime } from '../src/pool/codex-runtime.js';

const home = mkdtempSync(join(tmpdir(), 'relay-boundaries-'));
Object.assign(process.env, { HOME: home, USERPROFILE: home, RELAY_AI_HOME: home, RELAY_AI_NO_UI: '1' });
const mode = process.argv[2];
const host = '127.0.0.1';
const stats = (ms: number[]) => {
  ms.sort((a, b) => a - b);
  return [0.5, 0.95].map(p => +ms[Math.ceil(p * ms.length) - 1]!.toFixed(4));
};
function measure(label: string, n: number, run: () => void) {
  for (let j = 0; j < 4; j++) run();
  const ms = Array.from({ length: n }, () => {
    const start = performance.now();
    run();
    return performance.now() - start;
  });
  console.log(JSON.stringify({ label, n, ms: stats(ms), max: +Math.max(...ms).toFixed(4) }));
}

async function catalogs() {
  const { buildServerSubagentModelRouting, createGatewayModelCatalog } = await import('../src/server/models.js');
  const options = { maskGatewayIds: true, longContextDisplay: 'single-1m' as const };
  for (const count of [10, 100, 1000]) {
    const models = Array.from({ length: count }, (_, i) => ({
      id: 'model-' + Math.floor(i / 2), name: 'Model ' + i, providerId: 'account-' + i % 2,
      modelFormat: 'openai' as const, contextWindow: i % 3 ? 128000 : 1000000,
      sourceBackend: 'local' as const, brand: 'mock', isFree: false,
    }));
    const n = count === 1000 ? 12 : 100;
    measure('routing-' + count, n, () => {
      assert.equal(buildServerSubagentModelRouting(models, models[0]!, options).models.length, count);
    });
    measure('catalog-' + count, n, () => {
      assert.equal(createGatewayModelCatalog(models, options).get('account-0/model-0'), models[0]);
    });
  }
}

async function files() {
  const { recordPoolActivity } = await import('../src/pool/activity.js');
  const { acquireClaudePoolSessionLock } = await import('../src/pool/claude-session.js');
  measure('pool-activity', 5000, () => recordPoolActivity({
    event: 'served', target: 'claude', requestId: 'mock', providerId: 'mock', modelId: 'mock', ms: 1,
  }));
  measure('session-lock', 200, () => {
    const lock = acquireClaudePoolSessionLock();
    assert(lock.ok);
    lock.release();
  });
}

async function sockets() {
  const { startCodexProxy } = await import('../src/codex-proxy.js');
  const { FREE_POOL_MODEL_ID } = await import('../src/pool/codex-runtime.js');
  const respond = async (_: unknown, body: { input: string }) => ({ size: body.input.length });
  const proxy = await startCodexProxy([], { requireAuth: false, pool: { respond } as unknown as CodexPoolRuntime });
  const mock = new WebSocketServer({ host, port: 0 });
  mock.on('connection', ws => ws.on('message', async frame => {
    ws.send(JSON.stringify({ type: 'response.completed', response: await respond(null, JSON.parse(frame.toString())) }));
  }));
  await once(mock, 'listening');
  const clients = [(mock.address() as { port: number }).port, proxy.port].map(port =>
    new WebSocket('ws://' + host + ':' + port + '/v1/responses'));
  try {
    await Promise.all(clients.map(client => once(client, 'open')));
    for (const size of [1024, 1024 ** 2, 6 * 1024 ** 2, 12 * 1024 ** 2]) {
      const text = JSON.stringify({ model: FREE_POOL_MODEL_ID, input: 'x'.repeat(size) });
      const samples: number[][] = [[], []];
      for (let j = -2; j < 10; j++) for (const i of j % 2 ? [0, 1] : [1, 0]) {
        const client = clients[i]!;
        const event = once(client, 'message', { signal: AbortSignal.timeout(10000) });
        const start = performance.now();
        client.send(text);
        const [reply] = await event;
        if (j >= 0) samples[i]!.push(performance.now() - start);
        assert.equal(JSON.parse(reply.toString()).response.size, size);
      }
      global.gc!();
      console.log(JSON.stringify({ label: 'ws-' + size, direct: stats(samples[0]!), relay: stats(samples[1]!),
        arrayMiB: +(process.memoryUsage().arrayBuffers / 2 ** 20).toFixed(2) }));
    }
  } finally {
    for (const client of clients) client.terminate();
    mock.close();
    await proxy.close();
  }
}

try {
  if (!mode || mode === 'catalog') await catalogs();
  if (!mode || mode === 'files') await files();
  if (!mode || mode === 'ws') await sockets();
} finally {
  rmSync(home, { recursive: true, force: true });
}
