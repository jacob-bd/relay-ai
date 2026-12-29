// tests/proxy.test.ts
import { describe, it, expect, vi, afterEach } from 'vitest';
import http from 'node:http';
import { readFileSync } from 'node:fs';
import {
  aliasModelId,
  buildProxySubagentModelRouting,
  startProxyCatalog,
  type ProxyRoute,
} from '../src/proxy.js';
import { CLAUDE_POOL_MODEL_ID } from '../src/pool/claude-runtime.js';
import { estimateAnthropicInputTokens } from '../src/anthropic-endpoints.js';
import { getProxyDebugLogPath } from '../src/trace-log.js';
import { translateRequest } from '../src/sdk-adapter.js';
import { appendSubagentRouteMarker } from '../src/subagent-route-registry.js';

vi.mock('../src/sdk-adapter.js', async importOriginal => {
  const actual = await importOriginal<typeof import('../src/sdk-adapter.js')>();
  return {
    ...actual,
    translateRequest: vi.fn(actual.translateRequest),
  };
});

/** POST JSON to a local proxy via node:http (avoids vi.stubGlobal('fetch') interception). */
function postToProxy(
  port: number,
  token: string,
  body: unknown,
  extraHeaders: Record<string, string> = {},
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body);
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: '/v1/messages',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
          'anthropic-version': '2023-06-01',
          'Content-Length': Buffer.byteLength(payload),
          ...extraHeaders,
        },
      },
      (res) => {
        let data = '';
        res.on('data', (chunk) => { data += chunk; });
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: data }));
      },
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

describe('Claude request boundaries', () => {
  const route: ProxyRoute = {
    aliasId: 'claude-local', realModelId: 'local', displayName: 'Local',
    apiKey: 'fake', upstreamUrl: '', modelFormat: 'openai', npm: '@ai-sdk/openai-compatible',
  };

  it('authenticates counts and estimates them without starting generation on a route or the pool', async () => {
    const client = fetch;
    const upstream = vi.fn(async () => Response.json({}));
    const serve = vi.fn(async () => ({ ok: true, message: {} }));
    const proxy = await startProxyCatalog([{ ...route, modelFormat: 'anthropic' }], route.aliasId, false, {
      pool: { runtime: { serve } as never, displayName: 'Pool', contextWindow: 128000 },
    });
    vi.stubGlobal('fetch', upstream);
    try {
      for (const model of [route.aliasId, CLAUDE_POOL_MODEL_ID]) {
        const body = { model, messages: [{ role: 'user', content: 'Hello' }] };
        const post = (token: string, suffix = '/count_tokens?beta=true') => client(
          `http://127.0.0.1:${proxy.port}/v1/messages${suffix}`,
          { method: 'POST', headers: { 'x-api-key': token }, body: JSON.stringify(body) },
        );
        expect((await post('wrong')).status).toBe(401);
        const count = await post(proxy.token);
        expect(count.headers.get('x-relay-token-count-source')).toBe('local-estimate');
        expect(await count.json()).toEqual({ input_tokens: estimateAnthropicInputTokens(body) });
        expect((await post(proxy.token, '/unknown')).status).toBe(404);
      }
      expect(upstream).not.toHaveBeenCalled();
      expect(serve).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllGlobals();
      proxy.close();
    }
  });

  it.each([
    ['bad escape', undefined],
    ['null body', null],
    ['missing model', { messages: [] }],
    ['invalid image URL', { model: route.aliasId, messages: [{ role: 'user', content: [
      { type: 'image', source: { type: 'url', url: 'bad-url' } },
    ] }] }],
  ])('finishes a malformed request (%s) and remains usable', async (_, body) => {
    const handle = await startProxyCatalog([route], route.aliasId);
    const base = `http://127.0.0.1:${handle.port}/v1/`;
    try {
      const res = await fetch(base + (body === undefined ? 'models/%ZZ' : 'messages'), {
        method: body === undefined ? 'GET' : 'POST', headers: { 'x-api-key': handle.token },
        body: JSON.stringify(body), signal: AbortSignal.timeout(1000),
      });
      expect(res.status).toBe(body === undefined ? 404 : 400);
      expect((await fetch(base + 'models')).status).toBe(200);
    } finally {
      handle.close();
    }
  });
});

describe('aliasModelId', () => {
  it('returns claude-* ids unchanged for built-in providers', () => {
    expect(aliasModelId('claude-sonnet-4', 'Anthropic')).toBe('claude-sonnet-4');
    expect(aliasModelId('claude-sonnet-4', 'claude-code')).toBe('claude-sonnet-4');
  });

  it('prefixes non-claude ids with anthropic-{providerId}__', () => {
    expect(aliasModelId('grok-4.3', 'xai')).toBe('anthropic-xai__grok-4.3');
  });

  it('uses stable provider id slug in alias', () => {
    expect(aliasModelId('deepseek-v4', 'go')).toBe('anthropic-go__deepseek-v4');
  });

  it('scopes claude-* ids for a numbered account so two Claude accounts never collide', () => {
    expect(aliasModelId('claude-sonnet-4', 'claude-code')).toBe('claude-sonnet-4');
    expect(aliasModelId('claude-sonnet-4', 'claude-code-2')).toBe('anthropic-claude-code-2__claude-sonnet-4');
    expect(aliasModelId('claude-sonnet-4', 'anthropic-2')).toBe('anthropic-anthropic-2__claude-sonnet-4');
  });

  it('scopes claude-* ids for custom providers so two instances never collide', () => {
    expect(aliasModelId('claude-sonnet-4', 'custom-acme-work'))
      .toBe('anthropic-custom-acme-work__claude-sonnet-4');
    expect(aliasModelId('claude-sonnet-4', 'custom-acme-personal'))
      .toBe('anthropic-custom-acme-personal__claude-sonnet-4');
    expect(aliasModelId('claude-sonnet-4', 'custom-acme-work'))
      .not.toBe(aliasModelId('claude-sonnet-4', 'custom-acme-personal'));
  });
});

describe('buildProxySubagentModelRouting', () => {
  it('uses the transparent public gateway id instead of an internal relay alias', () => {
    const partner: ProxyRoute = {
      aliasId: 'relay:qwen:3',
      gatewayAliasId: 'anthropic-relay__qwen-3',
      realModelId: 'qwen-3',
      displayName: 'Qwen 3',
      upstreamUrl: '',
      apiKey: 'key',
      modelFormat: 'openai',
      providerId: 'relay',
    };
    const native: ProxyRoute = {
      aliasId: 'claude-sonnet-4-6',
      realModelId: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet 4.6',
      upstreamUrl: '',
      apiKey: 'key',
      modelFormat: 'anthropic',
      providerId: 'claude',
    };

    const result = buildProxySubagentModelRouting([partner, native], partner);

    expect(result.parentModelId).toBe('anthropic-relay__qwen-3');
    expect(result.parentModelId).not.toContain('relay:');
    expect(result.models[0]?.compatibilityIds).toContain('relay:qwen:3');
    expect(result.models[0]?.compatibilityIds).toContain('anthropic-relay__qwen-3[1m]');
    expect(result.models.map(option => option.family)).toEqual([undefined, 'sonnet']);
  });

  it('falls back to aliasId when no transparent gateway id exists', () => {
    const route: ProxyRoute = {
      aliasId: 'anthropic-go__grok-4',
      realModelId: 'grok-4',
      displayName: 'Grok 4',
      upstreamUrl: '',
      apiKey: 'key',
      modelFormat: 'openai',
      providerId: 'go',
    };
    expect(buildProxySubagentModelRouting([route], route).parentModelId).toBe(route.aliasId);
  });
});

describe('cloud-code handler 401 retry', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  async function cloudReply(upstream: Response, stream = true, extra: Record<string, unknown> = {}) {
    const route: ProxyRoute = {
      aliasId: 'claude-cloud', realModelId: 'cloud', displayName: 'Cloud', apiKey: 'test',
      upstreamUrl: 'https://cloud.invalid', modelFormat: 'cloud-code', providerId: 'antigravity',
      authType: 'oauth', providerData: { projectId: 'project' },
    };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(upstream));
    const proxy = await startProxyCatalog([route], route.aliasId, false);
    try {
      return await postToProxy(proxy.port, proxy.token, {
        model: route.aliasId, max_tokens: 100, messages: [{ role: 'user', content: 'hi' }], stream, ...extra,
      });
    } finally { proxy.close(); }
  }
  const incomplete = 'data: {"response":{"candidates":[{"content":{"parts":[{"text":"partial"},{"functionCall":{"name":"write"}}]}}]}}\n\n';

  it.each([true, false])('keeps Claude tool_choice none across the Cloud Code bridge (stream=%s)', async stream => {
    const end = 'data: {"response":{"candidates":[{"finishReason":"STOP"}]}}\n\n';
    const reply = await cloudReply(new Response(incomplete + end), stream, {
      tools: [{ name: 'write', input_schema: { type: 'object' } }], tool_choice: { type: 'none' },
    });
    const { request } = JSON.parse(vi.mocked(fetch).mock.calls[0]![1]!.body as string);
    expect.soft(request.tools).toBeDefined();
    expect.soft(request.toolConfig?.functionCallingConfig?.mode).toBe('NONE');
    expect(reply.status).toBe(200);
    expect(reply.body).toContain('partial');
    expect(reply.body).not.toMatch(/tool_use|input_json_delta/);
    expect(reply.body).toContain('end_turn');
  });

  it.each(['eof', 'reset', 'error frame', 'malformed frame'])('fails a broken Cloud Code stream once on %s', async failure => {
    const upstream = new ReadableStream({
      start(c) { c.enqueue(Buffer.from(incomplete)); },
      pull(c) {
        if (failure === 'reset') return c.error(new Error('reset'));
        if (failure === 'error frame') c.enqueue(Buffer.from('data: {"error":{"message":"provider failed"}}\n\n'));
        if (failure === 'malformed frame') c.enqueue(Buffer.from('data: {bad\n\ndata: {"response":{"candidates":[{"finishReason":"STOP"}]}}\n\n'));
        c.close();
      },
    });
    const reply = await cloudReply(new Response(upstream));
    expect(reply.body).toContain('partial');
    expect(reply.body.match(/^event: error$/gm)).toHaveLength(1);
    expect(reply.body).not.toMatch(/message_stop|tool_use/);
    if (failure === 'error frame') expect(reply.body).toContain('provider failed');
  });

  it('rejects incomplete Cloud Code tool calls on a collected request', async () => {
    const reply = await cloudReply(new Response(incomplete), false);
    expect(reply.status).toBe(502);
    expect(reply.body).not.toContain('tool_use');
  });

  it.each([true, false])('does not release Cloud Code tools after a failed finish (stream=%s)', async stream => {
    for (const finishReason of [true, 'MALFORMED_FUNCTION_CALL']) {
      const end = JSON.stringify({ response: { candidates: [{ finishReason }] } });
      const reply = await cloudReply(new Response(incomplete + 'data: ' + end + '\n\n'), stream);
      if (stream) expect(reply.body.match(/^event: error$/gm)).toHaveLength(1);
      else expect(reply.status).toBe(502);
      expect(reply.body).not.toMatch(/tool_use|message_stop/);
    }
    const limited = 'data: {"response":{"candidates":[{"finishReason":"MAX_TOKENS"}]}}\n\n';
    expect((await cloudReply(new Response(incomplete + limited), stream)).body).toContain('"stop_reason":"tool_use"');
    const text = 'data: {"response":{"candidates":[{"content":{"parts":[{"text":"ok"}]},"finishReason":"MAX_TOKENS"}]}}';
    expect((await cloudReply(new Response(text), stream)).body).toContain('"stop_reason":"max_tokens"');
  });

  it('returns a collected response at STOP without waiting for upstream EOF', async () => {
    const cancel = vi.fn();
    let timer: ReturnType<typeof setTimeout>;
    const upstream = new ReadableStream({
      start(c) {
        c.enqueue(Buffer.from(incomplete + 'data: {"response":{"candidates":[{"finishReason":"STOP"}]}}\n\n'));
        timer = setTimeout(() => c.error(new Error('waited for EOF')), 500);
      },
      cancel,
    });
    try {
      const reply = await cloudReply(new Response(upstream), false);
      expect(reply.status).toBe(200);
      expect(JSON.parse(reply.body).stop_reason).toBe('tool_use');
      expect(cancel).toHaveBeenCalledOnce();
    } finally { clearTimeout(timer!); }
  });

  it.each([true, false])('checks Cloud Code tool names and hands unreadable arguments back to the client (stream=%s)', async stream => {
    const response = (functionCall: unknown) => new Response('data: ' + JSON.stringify({
      response: { candidates: [{ content: { parts: [{ functionCall }] }, finishReason: 'STOP' }] },
    }) + '\n\n');
    for (const args of ['{"file":', []]) {
      expect((await cloudReply(response({ name: 'Read', args }), stream)).body).toContain('INVALID_JSON');
    }
    for (const bad of [{ args: {} }]) {
      const result = await cloudReply(response(bad), stream);
      if (stream) expect(result.body.match(/^event: error$/gm)).toHaveLength(1);
      else expect(result.status).toBe(502);
      expect(result.body).not.toMatch(/tool_use|message_stop/);
    }
    const ok = await cloudReply(response({ name: 'NoArgs', args: null }), stream);
    expect(ok.body).toContain('NoArgs');
    expect(ok.body).toContain('tool_use');
  });

  it('reads the final Cloud Code event without a trailing newline', async () => {
    const reply = await cloudReply(new Response('data:{"response":{"candidates":[{"content":{"parts":[{"text":"complete"}]},"finishReason":"STOP"}]}}'));
    expect(reply.body).toContain('complete');
    expect(reply.body.match(/^event: message_stop$/gm)).toHaveLength(1);
  });

  it('releases an upstream that remains open after the Cloud Code finish event', async () => {
    const cancel = vi.fn();
    const reply = await cloudReply(new Response(new ReadableStream({
      start(c) { c.enqueue(Buffer.from('data: {"response":{"candidates":[{"finishReason":"STOP"}]}}\n\n')); },
      cancel,
    })));
    expect(reply.body).toContain('message_stop');
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('keeps the new Cloud Code token even if the retry fails before headers', async () => {
    const route: ProxyRoute = {
      aliasId: 'claude-cloud', realModelId: 'cloud', displayName: 'Cloud', apiKey: 'old',
      upstreamUrl: 'https://cloud.invalid', modelFormat: 'cloud-code', providerId: 'antigravity',
      authType: 'oauth', providerData: { projectId: 'project' }, refreshToken: async () => 'new',
    };
    const auth: string[] = [];
    vi.stubGlobal('fetch', async (_: unknown, opts: RequestInit) => {
      auth.push(new Headers(opts.headers).get('authorization')!);
      if (auth.length === 1) return new Response('expired', { status: 401 });
      if (auth.length === 2) throw new Error('reset');
      return new Response('data: {"response":{"candidates":[{"finishReason":"STOP"}]}}\n\n');
    });
    const proxy = await startProxyCatalog([route], route.aliasId, false);
    const send = () => postToProxy(proxy.port, proxy.token, {
      model: route.aliasId, max_tokens: 100, messages: [{ role: 'user', content: 'hi' }], stream: false,
    });
    try {
      expect((await send()).status).toBe(502);
      expect((await send()).status).toBe(200);
      expect(auth).toEqual(['Bearer old', 'Bearer new', 'Bearer new']);
    } finally { proxy.close(); }
  });

  it('retries with refreshed token on upstream 401 and succeeds', async () => {
    const refreshToken = vi.fn().mockResolvedValue('refreshed-token');
    const route: ProxyRoute = {
      aliasId: 'claude-sonnet-4-6',
      realModelId: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet',
      upstreamUrl: 'https://cloudcode.googleapis.com',
      apiKey: 'original-token',
      modelFormat: 'cloud-code',
      providerId: 'antigravity',
      authType: 'oauth',
      providerData: { projectId: 'proj-123' },
      refreshToken,
    };

    let callCount = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async (_url: string, opts: RequestInit) => {
      callCount++;
      const auth = (opts.headers as Record<string, string>)['Authorization'];
      if (auth === 'Bearer original-token') {
        return { ok: false, status: 401, text: async () => 'token expired' };
      }
      // second call with refreshed token
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'text/event-stream' },
        body: { getReader: () => ({ read: vi.fn().mockResolvedValue({ done: true }) }) },
      };
    }));

    const handle = await startProxyCatalog([route], route.aliasId, false);
    const res = await postToProxy(handle.port, handle.token, {
      model: 'claude-sonnet-4-6',
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
    });

    handle.close();
    expect(refreshToken).toHaveBeenCalledOnce();
    expect(callCount).toBe(2); // original + retry
    expect(res.status).not.toBe(401);
  });

  it('does not retry when refreshToken is not set', async () => {
    const route: ProxyRoute = {
      aliasId: 'claude-sonnet-4-6',
      realModelId: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet',
      upstreamUrl: 'https://cloudcode.googleapis.com',
      apiKey: 'original-token',
      modelFormat: 'cloud-code',
      providerId: 'antigravity',
      authType: 'oauth',
      providerData: { projectId: 'proj-123' },
      // no refreshToken
    };

    let callCount = 0;
    vi.stubGlobal('fetch', vi.fn().mockImplementation(async () => {
      callCount++;
      return { ok: false, status: 401, text: async () => 'token expired' };
    }));

    const handle = await startProxyCatalog([route], route.aliasId, false);
    await postToProxy(handle.port, handle.token, {
      model: 'claude-sonnet-4-6',
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
    });

    handle.close();
    expect(callCount).toBe(1); // no retry
  });
});

describe('SDK anonymous route handling', () => {
  it('does not reject empty upstream keys before SDK routing', async () => {
    const route: ProxyRoute = {
      aliasId: 'anthropic-kilo__tencent/hy3:free',
      realModelId: 'tencent/hy3:free',
      displayName: 'Tencent Hy3',
      upstreamUrl: '',
      apiKey: '',
      modelFormat: 'openai',
      npm: 'missing-sdk-provider-for-test',
      baseURL: 'https://api.kilo.ai/api/gateway',
      providerId: 'kilo',
    };

    const handle = await startProxyCatalog([route], route.aliasId, false);
    const res = await postToProxy(handle.port, handle.token, {
      model: route.aliasId,
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
    });

    handle.close();
    expect(res.status).toBe(502);
    expect(res.body).not.toContain('Missing API key');
  });

  it('passes routing for the route actually selected by the request', async () => {
    vi.mocked(translateRequest).mockClear();
    const qwen: ProxyRoute = {
      aliasId: 'relay:qwen',
      gatewayAliasId: 'anthropic-relay__qwen-3',
      realModelId: 'qwen-3',
      displayName: 'Qwen 3',
      upstreamUrl: '',
      apiKey: '',
      modelFormat: 'openai',
      npm: 'missing-sdk-provider-for-test',
      providerId: 'relay',
    };
    const grok: ProxyRoute = {
      aliasId: 'relay:grok',
      gatewayAliasId: 'anthropic-relay__grok-4',
      realModelId: 'grok-4',
      displayName: 'Grok 4',
      upstreamUrl: '',
      apiKey: '',
      modelFormat: 'openai',
      npm: 'missing-sdk-provider-for-test',
      providerId: 'relay',
    };
    const handle = await startProxyCatalog([qwen, grok], qwen.aliasId, false);

    await postToProxy(handle.port, handle.token, {
      model: grok.aliasId,
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      tools: [claudeAgentDefinition()],
      stream: false,
    }, {
      'x-claude-code-session-id': 'session-grok',
    });
    handle.close();

    const options = vi.mocked(translateRequest).mock.calls.at(-1)?.[2] as any;
    expect(options.subagentRouting.parentModelId).toBe(grok.gatewayAliasId);
    expect(options.subagentRouting.models.map((item: any) => item.id)).toEqual([
      qwen.gatewayAliasId,
      grok.gatewayAliasId,
    ]);
    expect(options.subagentRouting.registerSubagentRoute).toBeTypeOf('function');
  });

  it('passes the client conversation identity to OpenCode Go SDK calls', async () => {
    vi.mocked(translateRequest).mockClear();
    const route: ProxyRoute = {
      aliasId: 'anthropic-go__deepseek-v4-flash',
      realModelId: 'deepseek-v4-flash',
      displayName: 'DeepSeek V4 Flash',
      upstreamUrl: 'https://opencode.ai/zen/go/v1/chat/completions',
      baseURL: 'https://opencode.ai/zen/go',
      apiKey: 'go-key',
      modelFormat: 'openai',
      npm: 'missing-sdk-provider-for-test',
      providerId: 'go',
    };
    const handle = await startProxyCatalog([route], route.aliasId, false);

    await postToProxy(handle.port, handle.token, {
      model: route.aliasId,
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
    }, {
      'x-opencode-session': 'conversation-go-1',
    });
    handle.close();

    const options = vi.mocked(translateRequest).mock.calls.at(-1)?.[2] as any;
    expect(options.requestHeaders).toMatchObject({
      'x-opencode-session': 'conversation-go-1',
      'User-Agent': expect.stringMatching(/^relay-ai\//),
    });
  });

  it('fabricates a session for OpenCode Go SDK calls that arrive without one', async () => {
    vi.mocked(translateRequest).mockClear();
    const route: ProxyRoute = {
      aliasId: 'anthropic-go__deepseek-v4-flash',
      realModelId: 'deepseek-v4-flash',
      displayName: 'DeepSeek V4 Flash',
      upstreamUrl: 'https://opencode.ai/zen/go/v1/chat/completions',
      baseURL: 'https://opencode.ai/zen/go',
      apiKey: 'go-key',
      modelFormat: 'openai',
      npm: 'missing-sdk-provider-for-test',
      providerId: 'go',
    };
    const handle = await startProxyCatalog([route], route.aliasId, false);

    // No x-opencode-session header — mirrors a client availability probe. Go
    // would reject this without a fabricated id.
    await postToProxy(handle.port, handle.token, {
      model: route.aliasId,
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
    });
    handle.close();

    const options = vi.mocked(translateRequest).mock.calls.at(-1)?.[2] as any;
    expect(options.requestHeaders['x-opencode-session']).toMatch(/^relay-/);
    expect(options.requestHeaders['User-Agent']).toMatch(/^relay-ai\//);
  });

  it('correlates Claude 2.1.220 family-model children to the registered exact route', async () => {
    vi.mocked(translateRequest).mockClear();
    const qwen: ProxyRoute = {
      aliasId: 'anthropic-probe__qwen-3',
      realModelId: 'qwen-3',
      displayName: 'Qwen 3',
      upstreamUrl: '',
      apiKey: '',
      modelFormat: 'openai',
      npm: 'missing-sdk-provider-for-test',
      providerId: 'probe',
    };
    const grok: ProxyRoute = {
      aliasId: 'anthropic-probe__grok-4',
      realModelId: 'grok-4',
      displayName: 'Grok 4',
      upstreamUrl: '',
      apiKey: '',
      modelFormat: 'openai',
      npm: 'missing-sdk-provider-for-test',
      providerId: 'probe',
    };
    const handle = await startProxyCatalog([qwen, grok], qwen.aliasId, false);
    const sessionHeaders = { 'x-claude-code-session-id': 'session-a' };

    await postToProxy(handle.port, handle.token, {
      model: qwen.aliasId,
      messages: [{ role: 'user', content: 'parent' }],
      tools: [claudeAgentDefinition()],
    }, sessionHeaders);
    const parentRouting = (vi.mocked(translateRequest).mock.calls.at(-1)?.[2] as any).subagentRouting;
    const token = parentRouting.registerSubagentRoute(grok.aliasId);
    const markedPrompt = appendSubagentRouteMarker('Inspect.', token);

    await postToProxy(handle.port, handle.token, {
      model: 'claude-sonnet-5',
      messages: [{
        role: 'user',
        content: [{ type: 'text', text: markedPrompt }],
      }],
      tools: [claudeAgentDefinition()],
    }, {
      ...sessionHeaders,
      'x-claude-code-agent-id': 'agent-grok',
    });
    handle.close();

    const childCall = vi.mocked(translateRequest).mock.calls.at(-1)!;
    expect((childCall[2] as any).subagentRouting.parentModelId).toBe(grok.aliasId);
    expect((childCall[0].messages[0].content as any[])[0].text).toBe('Inspect.');
  });
});

function claudeAgentDefinition() {
  return {
    name: 'Agent',
    description: 'Launch an agent',
    input_schema: {
      type: 'object',
      properties: {
        description: { type: 'string' },
        prompt: { type: 'string' },
        subagent_type: { type: 'string' },
        model: { type: 'string' },
      },
    },
  };
}

describe('anthropic passthrough debug logging', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('keeps raw passthrough for Anthropic models on a dual-protocol gateway', async () => {
    const route: ProxyRoute = {
      aliasId: 'claude-opus-5',
      realModelId: 'claude-opus-5',
      displayName: 'Claude Opus 5 (OpenCode Zen)',
      upstreamUrl: 'https://opencode.ai/zen',
      apiKey: 'zen-key',
      modelFormat: 'anthropic',
      npm: '@ai-sdk/anthropic',
      baseURL: 'https://opencode.ai/zen',
      providerId: 'zen',
    };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      id: 'msg_zen',
      type: 'message',
      role: 'assistant',
      model: 'claude-opus-5',
      content: [{ type: 'text', text: 'ok' }],
      stop_reason: 'end_turn',
      usage: { input_tokens: 1, output_tokens: 1 },
    }), { status: 200, headers: { 'content-type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(translateRequest).mockClear();

    const handle = await startProxyCatalog([route], route.aliasId, false);
    const res = await postToProxy(handle.port, handle.token, {
      model: 'claude-opus-5',
      max_tokens: 100,
      system: [{ type: 'text', text: 'sys', cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: 'hi' }],
    }, { 'anthropic-beta': 'context-1m-2025-08-07' });
    handle.close();

    expect(res.status).toBe(200);
    expect(translateRequest).not.toHaveBeenCalled();
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://opencode.ai/zen/v1/messages');
    expect(JSON.parse(String(init.body))).toMatchObject({
      system: [{ cache_control: { type: 'ephemeral' } }],
    });
    expect(new Headers(init.headers).get('anthropic-beta')).toContain('context-1m-2025-08-07');
  });

  it('logs upstream non-OK status and body', async () => {
    const route: ProxyRoute = {
      aliasId: 'claude-sonnet-4-6',
      realModelId: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet',
      upstreamUrl: 'https://api.anthropic.com',
      apiKey: 'oauth-token',
      modelFormat: 'anthropic',
      providerId: 'claude-code',
      authType: 'oauth',
      providerData: {},
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { type: 'rate_limit_error', message: 'rate limit exceeded' } }),
    }));

    const handle = await startProxyCatalog([route], route.aliasId, true);
    const res = await postToProxy(handle.port, handle.token, {
      model: 'claude-sonnet-4-6',
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      stream: true,
    });

    handle.close();
    expect(res.status).toBe(429);
    const log = readFileSync(getProxyDebugLogPath(), 'utf8');
    expect(log).toContain('anthropic upstream 429');
    expect(log).toContain('rate limit exceeded');
  });

  it('forwards matching Claude Code OAuth session id in body metadata and header', async () => {
    const route: ProxyRoute = {
      aliasId: 'claude-sonnet-4-6',
      realModelId: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet',
      upstreamUrl: 'https://api.anthropic.com',
      apiKey: 'oauth-token',
      modelFormat: 'anthropic',
      providerId: 'claude-code',
      authType: 'oauth',
      providerData: {
        cliUserID: 'a'.repeat(64),
        accountUUID: '11111111-1111-4111-8111-111111111111',
      },
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: false,
      status: 429,
      headers: { get: () => 'application/json' },
      text: async () => JSON.stringify({ error: { type: 'rate_limit_error', message: 'rate limit exceeded' } }),
    }));

    const handle = await startProxyCatalog([route], route.aliasId, true);
    await postToProxy(handle.port, handle.token, {
      model: 'claude-sonnet-4-6',
      max_tokens: 100,
      messages: [{ role: 'user', content: 'hi' }],
      stream: true,
    });

    handle.close();
    const [, init] = vi.mocked(fetch).mock.calls[0]!;
    const headers = init?.headers as Record<string, string>;
    const body = JSON.parse(String(init?.body)) as { metadata?: { user_id?: string } };
    const userId = JSON.parse(body.metadata!.user_id!) as { session_id: string };
    expect(headers['X-Claude-Code-Session-Id']).toBe(userId.session_id);
  });

  it('prepends Claude Code OAuth billing line to upstream system prompt', async () => {
    const route: ProxyRoute = {
      aliasId: 'claude-sonnet-4-6',
      realModelId: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet',
      upstreamUrl: 'https://api.anthropic.com',
      apiKey: 'oauth-token',
      modelFormat: 'anthropic',
      providerId: 'claude-code',
      authType: 'oauth',
      providerData: {
        cliUserID: 'a'.repeat(64),
        accountUUID: '11111111-1111-4111-8111-111111111111',
      },
    };

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => 'application/json' },
      json: async () => ({ type: 'message', content: [] }),
      text: async () => JSON.stringify({ type: 'message', content: [] }),
    }));

    const handle = await startProxyCatalog([route], route.aliasId, false);
    await postToProxy(handle.port, handle.token, {
      model: 'claude-sonnet-4-6',
      max_tokens: 100,
      system: [{ type: 'text', text: 'You are helpful.' }],
      messages: [{ role: 'user', content: 'hi' }],
      stream: false,
    });

    handle.close();
    const [, init] = vi.mocked(fetch).mock.calls[0]!;
    const body = JSON.parse(String(init?.body)) as { system?: Array<{ type: string; text: string }> };
    expect(body.system?.[0]?.text).toBe('x-anthropic-billing-header: cc_version=2.1.312.0; cc_entrypoint=cli;');
    expect(body.system?.[1]?.text).toBe('You are helpful.');
  });
});
