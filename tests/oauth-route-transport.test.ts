import { EventEmitter } from 'node:events';
import { afterEach, expect, it, vi } from 'vitest';
import type { LocalProvider, LocalProviderModel } from '../src/types.js';
import { buildCodexAppProviderCatalogRoutes } from '../src/codex/app-provider-routes.js';
import { buildCodexProxyRoutesForProvider, resolveCodexRoute } from '../src/codex/routing.js';
import { buildCodexProxyRoutesFromResolved } from '../src/codex/favorites-launch.js';
import { startCodexProxy } from '../src/codex-proxy.js';
import { geminiModelRoute } from '../src/gemini/backend-routes.js';
import { startGeminiProxy } from '../src/gemini-proxy.js';
import { buildAntigravityRoutes } from '../src/antigravity/catalog.js';
import { startCloudCodeGateway } from '../src/antigravity/cloud-code-gateway.js';

const { sends } = vi.hoisted(() => ({ sends: vi.fn() }));
vi.mock('ws', () => ({
  WebSocket: class extends EventEmitter {
    constructor(_url: string, private opts: { headers: Record<string, string> }) {
      super();
      queueMicrotask(() => this.emit('open'));
    }
    close() {}
    send(data: string) {
      const request = JSON.parse(data);
      sends(new Headers(this.opts.headers), request);
      const response = { id: 'resp_1', model: request.model, created_at: 1 };
      for (const frame of [
        { type: 'response.created', response },
        { type: 'response.output_text.delta', delta: 'socket reply' },
        { type: 'response.completed', response: { ...response, usage: { input_tokens: 2, output_tokens: 4 } } },
      ]) this.emit('message', Buffer.from(JSON.stringify(frame)));
    }
  },
}));

const model: LocalProviderModel = {
  id: 'gpt-5.6-dynamic', upstreamModelId: 'gpt-5.6-wire', name: 'Test', family: 'gpt', brand: 'OpenAI',
  modelFormat: 'openai', npm: '@ai-sdk/openai', preferWebSockets: true, useResponsesLite: true,
};
const provider: LocalProvider = {
  id: 'openai-oauth', name: 'Account', authType: 'oauth', oauthAccountId: 'test-account', apiKey: 'fake', models: [model],
};
const favorite = { providerId: provider.id, providerName: provider.name, model, apiKey: provider.apiKey,
  authType: provider.authType, oauthAccountId: provider.oauthAccountId };
const localFetch = globalThis.fetch;
afterEach(() => { vi.restoreAllMocks(); sends.mockClear(); });

it.each(['api', 'oauth'] as const)('keeps the HTTP transport for %s when no WebSocket is required', async authType => {
  const http = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('fixture', { status: 404 }));
  const m = { ...model, preferWebSockets: authType === 'api' };
  const handle = await startCodexProxy(buildCodexProxyRoutesForProvider({ ...provider, authType, models: [m] }, 'fake'));
  try {
    const res = await localFetch('http://127.0.0.1:' + handle.port + '/v1/responses', {
      method: 'POST', headers: { authorization: 'Bearer proxy-local', 'content-type': 'application/json' },
      body: JSON.stringify({ model: m.id, input: 'hello', stream: true }), signal: AbortSignal.timeout(3000),
    });
    await res.text();
    expect(sends).not.toHaveBeenCalled();
    expect(http).toHaveBeenCalledOnce();
    const [url, init] = http.mock.calls[0]!;
    expect(String(url)).toContain(authType === 'api' ? 'api.openai.com/v1/responses' : 'chatgpt.com/backend-api/codex/responses');
    expect(new Headers(init?.headers).get('x-openai-internal-codex-responses-lite')).toBe(authType === 'api' ? null : 'true');
  } finally { await handle.close(); }
});

it.each([[true, true], [false, true], [true, false], [false, false]])(
  'forwards independent catalog flags for CLI, desktop, favorites and effort variants (WS %s, Lite %s)',
  async (preferWebSockets, useResponsesLite) => {
    const flags = { preferWebSockets, useResponsesLite };
    const m = { ...model, ...flags, reasoning: true, reasoningEffortLevels: ['low', 'high'] };
    const p = { ...provider, models: [m] };
    const fav = { ...favorite, model: m };
    const app = await buildCodexAppProviderCatalogRoutes(p, p.apiKey, m.id);
    const routes = [resolveCodexRoute(p, m, p.apiKey), ...buildCodexProxyRoutesForProvider(p, p.apiKey),
      app.selectedRoute, geminiModelRoute(p, m, p.apiKey), ...buildCodexProxyRoutesFromResolved([fav], new Map([[p.id, p]])),
      ...buildAntigravityRoutes([fav])];
    expect(routes.length).toBeGreaterThanOrEqual(6);
    for (const route of routes) expect.soft(route).toMatchObject(flags);
  },
);

it.each(['Codex', 'Gemini', 'Antigravity'])('sends unary and streaming %s turns over the selected OAuth transport', async surface => {
  // A lost flag would route to HTTP. Never let a failed assertion reach a real provider.
  const http = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('wrong transport', { status: 404 }));
  const [route] = buildAntigravityRoutes([favorite]);
  const handle = surface === 'Codex' ? await startCodexProxy(buildCodexProxyRoutesForProvider(provider, provider.apiKey))
    : surface === 'Antigravity' ? await startCloudCodeGateway([route!])
    : await startGeminiProxy([geminiModelRoute(provider, model, provider.apiKey)]);
  try {
    const contents = [{ role: 'user', parts: [{ text: 'hello' }] }];
    for (const stream of [false, true]) {
      const method = stream ? 'streamGenerateContent?alt=sse' : 'generateContent';
      const path = surface === 'Codex' ? '/v1/responses'
        : surface === 'Antigravity' ? '/v1internal:' + method : '/v1beta/models/' + model.id + ':' + method;
      const body = surface === 'Codex' ? { model: model.id, input: 'hello', stream }
        : surface === 'Antigravity' ? { model: route!.catalogId, request: { contents } } : { contents };
      const res = await localFetch('http://127.0.0.1:' + handle.port + path, {
        method: 'POST', body: JSON.stringify(body), signal: AbortSignal.timeout(3000),
        headers: { authorization: 'Bearer proxy-local', 'content-type': 'application/json',
          ...('token' in handle && typeof handle.token === 'string' ? { 'x-goog-api-key': handle.token } : {}),
          ...(stream ? { 'x-opencode-session': 'other-thread' } : {}) },
      });
      expect(await res.text()).toContain('socket reply');
    }
    expect(http).not.toHaveBeenCalled();
    expect(sends).toHaveBeenCalledTimes(2);
    for (const [headers, request] of sends.mock.calls) {
      expect(headers.get('chatgpt-account-id')).toBe('test-account');
      expect(headers.get('x-openai-internal-codex-responses-lite')).toBe('true');
      expect(headers.get('version')).toBeTruthy();
      expect(request).toMatchObject({ type: 'response.create', model: model.upstreamModelId, store: false,
        reasoning: { context: 'all_turns' }, parallel_tool_calls: false });
    }
  } finally { await handle.close(); }
});
