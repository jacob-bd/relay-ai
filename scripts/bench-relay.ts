// Run from the repo root after npm ci and npm run build, with no other jobs running:
// node_modules/.bin/esbuild scripts/bench-relay.ts --bundle --packages=external --platform=node --format=esm --outfile=node_modules/.bench.mjs
// node --expose-gc node_modules/.bench.mjs [timing|stress|smoke|inline] [optional comma-separated route names]
// inline runs only the Gemini proxy with a 256 KiB synthetic file. Other modes accept a route filter.
// JSON lines on stdout. One process = one trial. See STABILITY.md for the measurement protocol.
import { createServer } from 'node:http';
import { once } from 'node:events';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setImmediate as tick, setTimeout as pause } from 'node:timers/promises';
import assert from 'node:assert/strict';

const home = mkdtempSync(join(tmpdir(), 'relay-bench-'));
delete process.env.OPENCODE_STARTER_HOME;
Object.assign(process.env, { HOME: home, USERPROFILE: home, RELAY_AI_HOME: home, RELAY_AI_NO_UI: '1' });
const mode = process.argv[2] ?? 'timing';
const select = mode === 'inline' ? ['gemini'] : process.argv[3]?.split(',');
const report = (data: object) => console.log(JSON.stringify(data));
const round = (n: number) => +n.toFixed(3);
const now = () => performance.now();
const host = '127.0.0.1';
const model = 'anthropic-bench';
const chat = '/v1/chat/completions';
const handles: { close(): void | Promise<void> }[] = [];
const errors: unknown[] = [];
process.on('unhandledRejection', e => errors.push(e));
process.on('uncaughtExceptionMonitor', e => errors.push(e));

const frame = (delta: object, finish_reason: string | null = null) =>
  'data: ' + JSON.stringify({ id: 'a', object: 'chat.completion.chunk', model, created: 1,
    choices: [{ index: 0, delta, finish_reason }] }) + '\n\n';
const first = frame({ role: 'assistant', content: '~first~' });
const more = frame({ content: '~x~' });
const last = frame({}, 'stop') + 'data: [DONE]\n\n';
let chunks = 12, captured = '', stall = false, cancelled = 0, outstanding = 0;
const mock = createServer((req, res) => {
  assert.equal(req.url, chat);
  let raw = '';
  req.setEncoding('utf8').on('data', s => { raw += s; });
  req.on('end', async () => {
    captured = raw; // Replay exactly what the SDK sent as the direct control.
    outstanding++;
    res.once('close', () => { outstanding--; if (!res.writableFinished) cancelled++; });
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write(first);
    if (stall) {
      const fallback = setTimeout(() => res.end(last), 500);
      res.once('close', () => clearTimeout(fallback));
      return;
    }
    for (let i = 1; i < chunks; ++i) {
      if (i % 16 === 1) await tick();
      if (!res.write(more)) await once(res, 'drain');
    }
    res.end(last);
  });
});

type Target = { name: string; url: string; headers?: Record<string, string>; terminal: string };
async function start() {
  const { startCodexProxy } = await import('../src/codex-proxy.js');
  const { startProxyCatalog } = await import('../src/proxy.js');
  const { startServer } = await import('../src/server/router.js');
  const { createModelCatalog } = await import('../src/server/models.js');
  const { startGeminiProxy } = await import('../src/gemini-proxy.js');
  const { startCloudCodeGateway } = await import('../src/antigravity/cloud-code-gateway.js');
  mock.listen(0, host);
  await once(mock, 'listening');
  const endpoint = (s: { port: number }) => 'http://' + host + ':' + s.port;
  const url = endpoint(mock.address() as { port: number });
  const baseURL = url + '/v1', completionsUrl = url + chat, apiKey = 'fake';
  const route = { apiKey, modelId: model, upstreamModelId: model, providerId: 'bench', baseURL,
    npm: '@ai-sdk/openai-compatible', contextWindow: 1_000_000, displayName: model, modelFormat: 'openai' as const };
  const alias = { ...route, aliasId: model, realModelId: model, upstreamUrl: completionsUrl };
  const info = { ...route, id: model, name: model, apiBaseUrl: baseURL, sourceBackend: 'bench', brand: 'test', isFree: false };
  const codex = await startCodexProxy([route]);
  const claude = await startProxyCatalog([alias], model);
  const api = await startServer({ host, port: 0, serverPassword: null, apiKey,
    catalog: createModelCatalog([info, { ...info, id: 'raw', completionsUrl }]),
    backends: { zen: { baseUrl: url }, go: { baseUrl: url } } });
  const gemini = await startGeminiProxy([alias]);
  const agy = await startCloudCodeGateway([{ ...route, catalogId: model, providerName: 'Bench' }]);
  handles.push(codex, claude, api, gemini, agy);
  const targets: Target[] = [
    { name: 'codex', url: endpoint(codex) + '/v1/responses', headers: { authorization: 'Bearer proxy-local' }, terminal: 'response.completed' },
    { name: 'claude', url: endpoint(claude) + '/v1/messages', headers: { 'x-api-key': claude.token }, terminal: 'message_stop' },
    { name: 'api', url: api.url + '/openai' + chat, terminal: '[DONE]' },
    { name: 'raw', url: api.url + '/openai' + chat, terminal: '[DONE]' },
    { name: 'gemini', url: endpoint(gemini) + '/v1beta/models/' + model + ':streamGenerateContent?alt=sse',
      headers: { 'x-goog-api-key': gemini.token }, terminal: 'finishReason' },
    { name: 'agy', url: endpoint(agy) + '/v1internal:streamGenerateContent', terminal: 'finishReason' },
  ];
  return { targets: targets.filter(t => !select || select.includes(t.name)),
    direct: { name: 'direct', url: completionsUrl, terminal: '[DONE]' } };
}

function payload(name: string, large = false) {
  if (mode === 'inline') {
    const inlineData = { mimeType: 'image/png', data: Buffer.alloc(256 * 1024, 120).toString('base64') };
    return JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hi' }, { inlineData }] }] });
  }
  const history = Array.from({ length: large ? 80 : 1 }, (_, i) => ({
    role: i % 2 ? 'assistant' : 'user', content: large ? 'h'.repeat(1024) : 'hi',
  }));
  const tools = Array.from({ length: large ? 96 : 0 }, (_, i) => ({
    name: 'read_' + i, description: 'Read a file', parameters: { type: 'object', properties: { path: { type: 'string' } } },
  }));
  const result = 'r'.repeat(large ? 262144 : 0);
  const base = { model, stream: true };
  const fn = { name: 'read_0', arguments: '{}' };
  const call = { type: 'function', id: 'call_a', function: fn };
  if (name === 'codex') return JSON.stringify({ ...base, input: [...history, ...large ? [
    { type: 'function_call', call_id: call.id, ...fn },
    { type: 'function_call_output', call_id: call.id, output: result },
  ] : []], tools: tools.map(t => ({ type: 'function', ...t })) });
  if (name === 'claude') return JSON.stringify({ ...base, max_tokens: 2048, messages: [...history, ...large ? [
    { role: 'assistant', content: [{ type: 'tool_use', id: call.id, name: fn.name, input: {} }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: call.id, content: result }] },
  ] : []], tools: tools.map(({ parameters, ...t }) => ({ ...t, input_schema: parameters })) });
  if (name === 'gemini' || name === 'agy') {
    const contents = history.map(m => ({ role: m.role === 'user' ? 'user' : 'model', parts: [{ text: m.content }] }));
    const request = { contents: [...contents, ...large ? [
      { role: 'model', parts: [{ functionCall: { name: fn.name, args: {} } }] },
      { role: 'user', parts: [{ functionResponse: { name: fn.name, response: { result } } }] },
    ] : []], tools: large ? [{ functionDeclarations: tools }] : [] };
    return JSON.stringify(name === 'agy' ? { model, request } : request);
  }
  return JSON.stringify({ ...base, model: name === 'raw' ? 'raw' : model, messages: [...history, ...large ? [
    { role: 'assistant', content: '', tool_calls: [call] },
    { role: 'tool', tool_call_id: call.id, content: result },
  ] : []], tools: tools.map(t => ({ type: 'function', function: t })) });
}

async function request(target: Target, body: string, session = 'steady') {
  const start = now();
  const response = await fetch(target.url, { method: 'POST', body, signal: AbortSignal.timeout(15_000),
    headers: { 'content-type': 'application/json', 'x-session-id': session, ...target.headers } });
  if (!response.ok) throw Error(target.name + ' ' + response.status + ' ' + await response.text());
  let text = '', firstMs = 0;
  for await (const bytes of response.body!) {
    text += Buffer.from(bytes).toString();
    if (!firstMs && text.includes('~first~')) {
      firstMs = now() - start;
      if (stall) break; // Cancels the client body, even though upload finished.
    }
  }
  const totalMs = now() - start;
  assert(firstMs && (stall || text.includes(target.terminal)), target.name + ' incomplete: ' + text.slice(-400));
  if (!stall) {
    const count = text.split('~x~').length - 1;
    // Codex repeats the accumulated answer on its item and response completion events.
    assert.equal(count, (chunks - 1) * (target.name === 'codex' ? text.split('~first~').length - 1 : 1), target.name);
  }
  return { firstMs, totalMs };
}

function stats(samples: number[]) {
  samples.sort((a, b) => a - b);
  return [0.5, 0.95].map(p => round(samples[Math.ceil(p * samples.length) - 1]!));
}

async function measure(target: Target, direct: Target, concurrency: number, batches: number, large = false) {
  const body = payload(target.name, large);
  await request(target, body);
  const wire = captured;
  if (mode === 'inline') assert(wire.includes(Buffer.alloc(256 * 1024, 120).toString('base64')), 'lost inline bytes');
  if (large) assert(wire.length > 330000 && wire.includes('read_95'), target.name + ' lost history or tools');
  const batch = (route: Target, data: string) => Promise.all(Array.from({ length: concurrency }, () => request(route, data)));
  const cpu = [0, 0];
  const samples = [[], []] as { firstMs: number; totalMs: number }[][];
  const warmup = batches === 64 ? 24 : 2;
  for (let i = -warmup; i < batches; ++i) {
    for (const index of i % 2 ? [1, 0] : [0, 1]) {
      const start = process.cpuUsage();
      const results = await (index ? batch(target, body) : batch(direct, wire));
      if (i >= 0) {
        const delta = process.cpuUsage(start);
        cpu[index] += delta.user + delta.system;
        samples[index]!.push(...results);
      }
    }
  }
  const [control, relay] = samples.map((s, i) => ({
    cpuMs: round(cpu[i]! / 1000 / s.length),
    first: stats(s.map(x => x.firstMs)), total: stats(s.map(x => x.totalMs)),
    ...(chunks > 100 ? { chunksPerSec: Math.round(1000 * chunks * s.length / s.reduce((a, x) => a + x.totalMs, 0)) } : {}),
  }));
  report({ route: target.name, concurrency, chunks, n: batches * concurrency, bytes: body.length, large, control, relay });
}

async function memory(label: string) {
  await pause(60);
  global.gc!();
  await tick();
  global.gc!();
  const { heapUsed, rss, external } = process.memoryUsage();
  const handles: Record<string, number> = {};
  for (const name of process.getActiveResourcesInfo()) handles[name] = (handles[name] ?? 0) + 1;
  report({ label, heapMiB: round(heapUsed / 2 ** 20), rssMiB: round(rss / 2 ** 20),
    externalMiB: round(external / 2 ** 20), handles, outstanding, errors: errors.length });
}

async function stress(targets: Target[]) {
  assert(global.gc, 'Use --expose-gc');
  const bodies = targets.map(t => payload(t.name));
  let n = 0;
  for (let round = 0; round < Number(process.env.BENCH_ROUNDS ?? 6); ++round) {
    for (let i = 0; i < 10; ++i) for (const [j, t] of targets.entries()) {
      await Promise.all(Array.from({ length: 10 }, () => request(t, bodies[j]!, 'turn-' + ++n)));
    }
    await memory('completed ' + n);
  }
  stall = true;
  for (const [j, t] of targets.entries()) {
    const before = cancelled;
    await Promise.all(Array.from({ length: 20 }, () => request(t, bodies[j]!)));
    await pause(150);
    report({ route: t.name, disconnects: 20, cancelled: cancelled - before, outstanding });
    if (outstanding) await pause(500);
  }
  await memory('disconnected');
}

try {
  if (mode === 'stress') await memory('initial');
  if (mode === 'timing' && !select) {
    const samples = Array.from({ length: 21 }, () => {
      const start = now();
      const output = execFileSync(process.execPath, ['dist/cli.js', '--version'], { encoding: 'utf8', timeout: 10_000 });
      assert(/\d+\.\d+\.\d+/.test(output));
      return now() - start;
    });
    report({ versionMs: stats(samples.slice(1)) });
  }
  const { targets, direct } = await start();
  assert(targets.length && ['timing', 'smoke', 'stress', 'inline'].includes(mode));
  if (mode === 'stress') await stress(targets);
  else if (mode === 'inline') await measure(targets[0]!, direct, 1, 32);
  else for (const target of targets) {
    chunks = 12;
    const quick = mode === 'smoke';
    await measure(target, direct, 1, quick ? 1 : 64);
    if (!quick) {
      await measure(target, direct, 10, 12);
      await measure(target, direct, 50, 6);
    }
    await measure(target, direct, 1, quick ? 1 : 32, true);
    chunks = 512;
    await measure(target, direct, 1, quick ? 1 : 12);
  }
} finally {
  await Promise.all(handles.map(h => h.close()));
  mock.close();
  if (mode === 'stress') {
    await memory('closed');
    // A cancelled fetch may immediately open a replacement idle TCP connection.
    await pause(5500);
    await memory('settled');
  }
  rmSync(home, { recursive: true, force: true });
}
assert.deepEqual(errors, []);
assert.equal(outstanding, 0);
