// tests/upstream-forward.test.ts
import { EventEmitter } from 'node:events';
import { setImmediate as tick } from 'node:timers/promises';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { anthropicUpstreamHeaders, createOAuthRetryFetch, fetchWithOAuthRetry, relayAnthropicMessages } from '../src/upstream-forward.js';
import { createClinePassOAuthFetch } from '../src/cline-pass.js';

describe('anthropicUpstreamHeaders', () => {
  it('includes bearer and x-api-key', () => {
    expect(anthropicUpstreamHeaders('secret-key')).toMatchObject({
      Authorization: 'Bearer secret-key',
      'x-api-key': 'secret-key',
      'anthropic-version': '2023-06-01',
    });
  });

  it('adds stream accept header when requested', () => {
    expect(anthropicUpstreamHeaders('secret-key', true).Accept).toBe('text/event-stream');
  });

  it('adds Claude Code session header for OAuth requests', () => {
    expect(anthropicUpstreamHeaders(
      'oauth-token',
      true,
      'oauth-2025-04-20',
      'oauth',
      'session-123',
    )).toMatchObject({
      Authorization: 'Bearer oauth-token',
      'User-Agent': 'claude-cli/2.1.312 (external, cli)',
      'x-app': 'cli',
      'X-Claude-Code-Session-Id': 'session-123',
    });
  });

  it('preserves OpenCode Go session and Relay user-agent headers for API requests', () => {
    expect(anthropicUpstreamHeaders(
      'go-key',
      false,
      undefined,
      'api',
      undefined,
      {
        'x-opencode-session': 'conversation-1',
        'User-Agent': 'relay-ai/0.0.0-test',
      },
    )).toMatchObject({
      'x-opencode-session': 'conversation-1',
      'User-Agent': 'relay-ai/0.0.0-test',
      'x-api-key': 'go-key',
    });
  });
});

describe('fetchWithOAuthRetry', () => {
  it.each([createOAuthRetryFetch, createClinePassOAuthFetch])('retries late 401s with the new token even while retry headers are pending (#%#)', async create => {
    const prefix = create === createClinePassOAuthFetch ? 'workos:' : '';
    const refresh = vi.fn().mockResolvedValueOnce('new').mockResolvedValueOnce('extra');
    const publish = vi.fn();
    const auth: string[] = [];
    const first = Promise.withResolvers<Response>();
    const retry = Promise.withResolvers<Response>();
    const pending = Promise.withResolvers<void>();
    const request = create(prefix + 'old', refresh, publish, async (_, init) => {
      auth.push(new Headers(init?.headers).get('authorization')!);
      if (auth.length === 1) return first.promise;
      if (auth.length === 2) return new Response('expired', { status: 401 });
      if (auth.length === 3) { pending.resolve(); return retry.promise; }
      return new Response('ok');
    });
    const a = request('http://localhost/');
    const b = request('http://localhost/');
    await pending.promise;
    first.resolve(new Response('expired', { status: 401 }));
    const response = await a;
    retry.reject(new Error('socket closed before headers'));
    await expect(b).rejects.toThrow('socket closed');
    await request('http://localhost/');
    expect(response.status).toBe(200);
    expect(refresh).toHaveBeenCalledOnce();
    expect(publish.mock.calls).toEqual([['new']]);
    expect(auth).toEqual(['old', 'old', 'new', 'new', 'new'].map(t => 'Bearer ' + prefix + t));
  });

  it.each([createOAuthRetryFetch, createClinePassOAuthFetch])('does not retry if the client leaves during refresh (#%#)', async create => {
    const abort = new AbortController();
    const cancel = vi.fn();
    const send = vi.fn(async () => new Response(new ReadableStream({ cancel }), { status: 401 }));
    const request = create('old', async () => { abort.abort(); return 'new'; }, undefined, send);
    await expect(request('http://localhost/', { signal: abort.signal })).rejects.toMatchObject({ name: 'AbortError' });
    expect(send).toHaveBeenCalledOnce();
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('preserves the original 401 response if refresh fails', async () => {
    const request = vi.fn(async () => new Response('expired', { status: 401 }));
    const result = await fetchWithOAuthRetry('old', request, async () => null);
    expect(await result.response.text()).toBe('expired');
    expect(request).toHaveBeenCalledOnce();
  });

  it('refreshes once on 401 and retries with the refreshed token', async () => {
    const refreshToken = vi.fn(async () => 'new-token');
    const request = vi.fn()
      .mockResolvedValueOnce({ status: 401 })
      .mockResolvedValueOnce({ status: 200 });

    const result = await fetchWithOAuthRetry('old-token', request, refreshToken);

    expect(result.response.status).toBe(200);
    expect(result.apiKey).toBe('new-token');
    expect(result.refreshed).toBe(true);
    expect(request).toHaveBeenNthCalledWith(1, 'old-token');
    expect(request).toHaveBeenNthCalledWith(2, 'new-token');
  });
});

describe('createClinePassOAuthFetch', () => {
  it('retries once with a runtime-prefixed refreshed token and preserves headers', async () => {
    const refreshToken = vi.fn(async () => 'new-token');
    const onTokenRefreshed = vi.fn();
    const request = vi.fn()
      .mockResolvedValueOnce(new Response('expired', { status: 401 }))
      .mockResolvedValueOnce(new Response('{}', { status: 200 }));
    const fetch = createClinePassOAuthFetch(
      'workos:old-token',
      refreshToken,
      onTokenRefreshed,
      request,
    );

    const response = await fetch('https://api.cline.bot/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'X-Request-Id': 'req-123' },
      body: '{}',
    });

    expect(response.status).toBe(200);
    expect(refreshToken).toHaveBeenCalledOnce();
    expect(onTokenRefreshed).toHaveBeenCalledWith('new-token');
    expect(request).toHaveBeenCalledTimes(2);
    const firstHeaders = request.mock.calls[0]?.[1]?.headers as Headers;
    const secondHeaders = request.mock.calls[1]?.[1]?.headers as Headers;
    expect(firstHeaders).toBeInstanceOf(Headers);
    expect(firstHeaders.get('Authorization')).toBe('Bearer workos:old-token');
    expect(firstHeaders.get('X-Request-Id')).toBe('req-123');
    expect(secondHeaders.get('Authorization')).toBe('Bearer workos:new-token');
    expect(secondHeaders.get('X-Request-Id')).toBe('req-123');
  });

  it('does not loop when the refreshed request is also unauthorized', async () => {
    const refreshToken = vi.fn(async () => 'new-token');
    const request = vi.fn()
      .mockResolvedValueOnce(new Response('expired', { status: 401 }))
      .mockResolvedValueOnce(new Response('still expired', { status: 401 }));
    const fetch = createClinePassOAuthFetch('workos:old-token', refreshToken, undefined, request);

    const response = await fetch('https://api.cline.bot/api/v1/chat/completions');

    expect(response.status).toBe(401);
    expect(refreshToken).toHaveBeenCalledOnce();
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe('relayAnthropicMessages empty-stream recovery', () => {
  afterEach(() => vi.unstubAllGlobals());
  function fakeRes() {
    const chunks: string[] = [];
    return Object.assign(new EventEmitter(), {
      chunks,
      status: 0,
      headers: {} as Record<string, string>,
      writeHead(status: number, headers: Record<string, string>) { this.status = status; this.headers = headers; },
      write(chunk: string | Uint8Array): boolean { chunks.push(Buffer.from(chunk).toString()); return true; },
      end(chunk?: unknown) { if (chunk !== undefined) chunks.push(String(chunk)); },
      destroy() { /* no-op */ },
    });
  }

  const message = {
    id: 'msg_1',
    type: 'message',
    role: 'assistant',
    model: 'union-alpha',
    content: [
      { type: 'text', text: 'PONG' },
      { type: 'tool_use', id: 'tu_1', name: 'get_time', input: { tz: 'UTC' } },
    ],
    stop_reason: 'tool_use',
    usage: { input_tokens: 5, output_tokens: 7 },
  };

  function sseStream(text: string) {
    return new ReadableStream<Uint8Array>({
      start(controller) { controller.enqueue(new TextEncoder().encode(text)); controller.close(); },
    });
  }

  function forward(res: ReturnType<typeof fakeRes>, refresh?: () => Promise<string>) {
    return relayAnthropicMessages(res as never, 'http://localhost/messages', { stream: true }, 'old', true,
      undefined, 'oauth', undefined, undefined, undefined, refresh, undefined, 'retry-empty');
  }

  it.each([['data: [DONE]\n\n'], ['data: [DO', 'NE]\r', '\n\r\n']] as string[][])(
    'ends a completed Chat stream even if drain stalls, including a marker on the very first write (%s)', async (...parts) => {
      const cancel = vi.fn();
      const response = new Response(new ReadableStream({
        start(controller) { for (const part of parts) controller.enqueue(Buffer.from(part)); }, cancel,
      }), { headers: { 'content-type': 'text/event-stream' } });
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(response));
      const res = fakeRes();
      const write = res.write;
      res.write = data => { write.call(res, data); return res.chunks.length < parts.length; };
      const end = vi.spyOn(res, 'end');
      const pending = relayAnthropicMessages(res as never, 'http://localhost/custom', { stream: true }, 'fake', true,
        undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'chat');
      try {
        await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce(), { timeout: 750 });
        expect(res.chunks.join('')).toBe(parts.join(''));
        expect(end).not.toHaveBeenCalled();
        res.emit('drain');
        await pending;
        expect(end).toHaveBeenCalledOnce();
      } finally {
        res.emit('close');
        await pending;
      }
    });

  it('uses the refreshed token for empty-stream recovery and releases the 401 body', async () => {
    const cancel = vi.fn();
    const send = vi.fn()
      .mockResolvedValueOnce(new Response(new ReadableStream({ cancel }), { status: 401 }))
      .mockResolvedValueOnce(new Response(''))
      .mockResolvedValueOnce(Response.json(message));
    vi.stubGlobal('fetch', send);
    await forward(fakeRes(), async () => 'new');
    expect(send.mock.calls.map(([, init]) => init.headers.Authorization)).toEqual(['Bearer old', 'Bearer new', 'Bearer new']);
    expect(cancel).toHaveBeenCalledOnce();
  });

  it('never replays a generation after an interrupted first read', async () => {
    const send = vi.fn(async () => new Response(new ReadableStream({
      start(controller) { controller.error(new Error('connection reset')); },
    })));
    vi.stubGlobal('fetch', send);
    const res = fakeRes();
    await expect(forward(res)).rejects.toThrow('connection reset');
    expect(send).toHaveBeenCalledOnce();
    expect(res.status).toBe(0);
  });

  it.each([1, 2])('honors backpressure on write %i and exits if the client closes before drain', async blockAt => {
    const cancel = vi.fn();
    const response = new Response(new ReadableStream({
      pull(c) { c.enqueue(Buffer.from('part')); }, cancel,
    }));
    const send = vi.fn().mockResolvedValue(response);
    vi.stubGlobal('fetch', send);
    const res = fakeRes();
    let writes = 0;
    res.write = () => ++writes < blockAt;
    const pending = forward(res);
    await tick();
    const waiting = res.listenerCount('drain');
    res.emit('close');
    await tick();
    const stuck = res.listenerCount('drain');
    if (stuck) res.emit('error', new Error('test cleanup'));
    await pending;
    expect({ waiting, writes, stuck }).toEqual({ waiting: 1, writes: blockAt, stuck: 0 });
    expect(cancel).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][1].signal.aborted).toBe(true);
  });

  it('retries without streaming when the gateway returns an empty stream', async () => {
    const bodies: Array<Record<string, unknown>> = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      if (bodies.length === 1) {
        return new Response(new ReadableStream({ start: c => c.close() }), {
          status: 200, headers: { 'content-type': 'text/event-stream' },
        });
      }
      return new Response(JSON.stringify(message), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
    const res = fakeRes();
    const { relayAnthropicMessages } = await import('../src/upstream-forward.js');
    await relayAnthropicMessages(
      res as never, 'https://opencode.ai/zen/go/v1/messages',
      { model: 'union-alpha', stream: true }, 'key', true,
      undefined, 'api', undefined, undefined, undefined, undefined, undefined, 'retry-empty',
    );
    vi.unstubAllGlobals();

    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatchObject({ stream: false });
    const out = res.chunks.join('');
    expect(res.headers['Content-Type']).toBe('text/event-stream');
    expect(out).toContain('event: message_start');
    expect(out).toContain('"text_delta"');
    expect(out).toContain('PONG');
    expect(out).toContain('"input_json_delta"');
    expect(out).toContain('{\\"tz\\":\\"UTC\\"}');
    expect(out).toContain('event: message_stop');
  });

  it('passes a working stream straight through without a second request', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(String(url));
      return new Response(sseStream('event: message_start\ndata: {}\n\nevent: message_stop\ndata: {}\n\n'), {
        status: 200, headers: { 'content-type': 'text/event-stream' },
      });
    }));
    const res = fakeRes();
    const { relayAnthropicMessages } = await import('../src/upstream-forward.js');
    await relayAnthropicMessages(
      res as never, 'https://opencode.ai/zen/go/v1/messages',
      { model: 'union-alpha', stream: true }, 'key', true,
      undefined, 'api', undefined, undefined, undefined, undefined, undefined, 'retry-empty',
    );
    vi.unstubAllGlobals();

    expect(calls).toHaveLength(1);
    expect(res.chunks.join('')).toContain('event: message_start');
    expect(res.chunks.join('')).toContain('event: message_stop');
  });

  it('leaves an empty stream alone when recovery is not requested', async () => {
    const calls: string[] = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      calls.push(String(url));
      return new Response(new ReadableStream({ start: c => c.close() }), {
        status: 200, headers: { 'content-type': 'text/event-stream' },
      });
    }));
    const res = fakeRes();
    const { relayAnthropicMessages } = await import('../src/upstream-forward.js');
    await relayAnthropicMessages(
      res as never, 'https://opencode.ai/zen/go/v1/messages',
      { model: 'union-alpha', stream: true }, 'key', true,
    );
    vi.unstubAllGlobals();
    expect(calls).toHaveLength(1);
  });
});
