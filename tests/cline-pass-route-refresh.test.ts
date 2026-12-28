import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, onTestFinished, vi } from 'vitest';
import { startCloudCodeGateway } from '../src/antigravity/cloud-code-gateway.js';
import { streamText } from 'ai';
import * as env from '../src/env.js';
import { createLanguageModel } from '../src/provider-factory.js';
import { geminiModelRoute } from '../src/gemini/backend-routes.js';
import { startGeminiProxy } from '../src/gemini-proxy.js';
import { buildAntigravityPoolRoutes } from '../src/pool/antigravity.js';
import { poolModelRevision } from '../src/pool/capabilities.js';
import type { LocalProvider, PoolCapabilityReceipt } from '../src/types.js';

const account: LocalProvider = {
  id: 'cline-pass-2', name: 'Second', authType: 'oauth', apiKey: 'old',
  // Distinct from the generated default so dropping the registry reference fails the test.
  authRef: 'keyring:oauth:provider:fixture-account',
  models: [{
    id: 'cline-free/example', upstreamModelId: 'cline-free/example', name: 'Example', family: '', brand: '',
    modelFormat: 'openai', npm: '@ai-sdk/openai-compatible', contextWindow: 200_000,
    reasoning: true, reasoningEffortLevels: ['medium', 'high'], cost: { input: 0, output: 0 },
  }],
};

function poolRow(provider: LocalProvider, effortLevels: string[]) {
  const model = provider.models[0]!;
  const member = { providerId: provider.id, modelId: model.id };
  const receipts: PoolCapabilityReceipt[] = [{
    member, endpointRevision: poolModelRevision(provider, model), verifiedAt: 0, expiresAt: 100,
    targets: ['antigravity'], tools: true, maxOutputTokens: 4096, contextWindow: model.contextWindow!,
    contextSource: 'provider', reasoningAccounting: 'inside-output', effortLevels, billingSafe: true,
  }];
  return buildAntigravityPoolRoutes({
    pool: { members: [member], effort: 'auto', receipts }, providers: [provider], receipts,
    apiKeys: new Map([[provider.id, provider.apiKey]]), effortMode: 'rows', maxRows: 3,
  })[0]!;
}

async function startMockCline() {
  const auth: string[] = [];
  const bodies: string[] = [];
  const upstream = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    bodies.push(body);
    auth.push(req.headers.authorization ?? '');
    if (req.headers.authorization !== 'Bearer workos:new') {
      res.writeHead(401, { 'content-type': 'application/json' }).end('{"error":{"message":"expired"}}');
      return;
    }
    const chunk = { choices: [{ index: 0, delta: { content: 'refreshed reply' }, finish_reason: 'stop' }] };
    res.writeHead(200, { 'content-type': 'text/event-stream' }).end('data: ' + JSON.stringify(chunk) + '\n\ndata: [DONE]\n\n');
  });
  await once(upstream.listen(0, '127.0.0.1'), 'listening');
  onTestFinished(async () => {
    upstream.close();
    await once(upstream, 'close');
  });
  const address = upstream.address();
  if (!address || typeof address === 'string') throw new Error('Missing mock port');
  const model = { ...account.models[0]!, apiBaseUrl: 'http://127.0.0.1:' + address.port + '/v1' };
  return { auth, bodies, provider: { ...account, models: [model] } };
}

async function startRoute(surface: string, provider: LocalProvider) {
  const contents = [{ role: 'user', parts: [{ text: 'hello' }] }];
  if (surface.startsWith('Antigravity')) {
    const home = mkdtempSync(join(tmpdir(), 'relay-cline-routes-'));
    vi.stubEnv('RELAY_AI_HOME', home);
    onTestFinished(() => {
      vi.unstubAllEnvs();
      rmSync(home, { recursive: true, force: true, maxRetries: 5 });
    });
    const high = surface === 'Antigravity high';
    const row = poolRow(provider, high ? ['high'] : []);
    expect(row.catalogId).toBe(high ? 'relay-free-pool-high' : 'relay-free-pool-auto');
    expect(row.refreshToken).toBeUndefined();
    const proxy = await startCloudCodeGateway([row]);
    return { proxy, route: row.poolMembers![0]!, path: '/v1internal', body: { model: row.catalogId, request: { contents } } };
  }

  const model = provider.models[0]!;
  const route = geminiModelRoute(provider, model, provider.apiKey);
  const routes = [route];
  if (surface === 'Gemini favorite') {
    const other = { ...model, id: 'other', upstreamModelId: 'other' };
    routes.unshift(geminiModelRoute({ ...provider, id: 'cline-pass', authRef: undefined }, other, 'other'));
  }
  const proxy = await startGeminiProxy(routes);
  return { proxy, route, path: '/v1beta/models/' + model.id, body: { contents } };
}

it.each([
  ['Gemini launch', 'new'], ['Gemini favorite', 'new'],
  ['Antigravity Auto', 'new'], ['Antigravity high', 'new'],
  ['Gemini launch', 'old'], ['Antigravity Auto', 'old'],
] as const)(
  '%s retries only with a different ClinePass token (refresh returns %s)', async (surface, token) => {
    const { auth, bodies, provider } = await startMockCline();
    const refresh = vi.spyOn(env, 'forceRefreshProviderCredential').mockResolvedValue(token);
    onTestFinished(() => refresh.mockRestore());
    const { proxy, route, path, body } = await startRoute(surface, provider);
    onTestFinished(() => proxy.close());

    const url = 'http://127.0.0.1:' + proxy.port + path + ':streamGenerateContent?alt=sse';
    const response = await fetch(url, {
      method: 'POST', headers: { 'content-type': 'application/json' }, signal: AbortSignal.timeout(3000),
      body: JSON.stringify(body),
    });
    const reply = await response.text();
    expect(auth).toEqual(token === 'new' ? ['Bearer workos:old', 'Bearer workos:new'] : ['Bearer workos:old']);
    expect(refresh.mock.calls).toEqual([[provider.id, provider.authRef, undefined, 'old']]);
    expect(route.apiKey).toBe(token);
    if (token === 'new') {
      expect(bodies[1]).toBe(bodies[0]);
      expect(reply).toContain('refreshed reply');
    }
  },
);

it.each(['old', 'workos:old'])('reports the rejected ClinePass token exactly as stored (%s)', async stored => {
  const { auth, provider } = await startMockCline();
  const refreshToken = vi.fn(async () => 'new');
  const model = await createLanguageModel({
    npm: '@ai-sdk/openai-compatible', modelId: 'example', apiKey: stored, baseURL: provider.models[0]!.apiBaseUrl,
    providerId: provider.id, authType: 'oauth', refreshToken,
  });
  expect(await streamText({ model, prompt: 'hello', maxRetries: 0 }).text).toBe('refreshed reply');
  expect(refreshToken.mock.calls).toEqual([[stored]]);
  expect(auth).toEqual(['Bearer workos:old', 'Bearer workos:new']);
});

it.each([{ id: 'cline-pass-2', authType: 'api' }, { id: 'openai-oauth-2', authType: 'oauth' }] as const)(
  'leaves $id $authType refresh behavior unchanged', overrides => {
    const provider = { ...account, ...overrides };
    expect(geminiModelRoute(provider, provider.models[0]!, provider.apiKey).refreshToken).toBeUndefined();
    expect(poolRow(provider, []).poolMembers![0]!.refreshToken).toBeUndefined();
  },
);
