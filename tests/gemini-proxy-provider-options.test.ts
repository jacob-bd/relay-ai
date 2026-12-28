import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateText, streamText } from 'ai';
import { createLanguageModel } from '../src/provider-factory.js';
import { createRelayPoolModel } from '../src/core/pool-model.js';
import { startGeminiProxy } from '../src/gemini-proxy.js';
import * as trace from '../src/trace-log.js';
import type { ProxyHandle, ProxyRoute } from '../src/proxy.js';

vi.mock('ai', () => ({
  streamText: vi.fn().mockImplementation(() => ({
    stream: (async function* () {
      yield { type: 'text-delta', textDelta: 'ok' };
      yield { type: 'finish', finishReason: 'stop', totalUsage: { inputTokens: 1, outputTokens: 1 } };
    })(),
  })),
  generateText: vi.fn(),
  jsonSchema: vi.fn(schema => schema),
  tool: vi.fn(def => def),
}));

vi.mock('../src/core/pool-model.js', async importOriginal => ({
  ...await importOriginal<object>(), createRelayPoolModel: vi.fn(() => ({})),
}));

vi.mock('../src/provider-factory.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/provider-factory.js')>();
  return {
    ...actual,
    createLanguageModel: vi.fn().mockResolvedValue({}),
  };
});

describe('startGeminiProxy provider options', () => {
  const handles: ProxyHandle[] = [];

  afterEach(async () => {
    vi.mocked(streamText).mockClear();
    vi.mocked(createLanguageModel).mockClear();
    await Promise.all(handles.map(handle => handle.close()));
    handles.length = 0;
  });

  async function request(parts: object[], providerId = 'test', prompt = 'hi', unary?: object, debug = false, extra = {}) {
    const handle = await startGeminiProxy([{
      aliasId: 'test', realModelId: 'test', displayName: 'Test', apiKey: 'fake', providerId,
      modelFormat: 'openai', npm: '@ai-sdk/openai-compatible', upstreamUrl: 'http://127.0.0.1',
    }], debug);
    handles.push(handle);
    if (unary) vi.mocked(generateText).mockResolvedValueOnce(unary as never);
    else if (prompt === 'hi') vi.mocked(streamText).mockReturnValueOnce({ stream: (async function* () { yield* parts; })() } as never);
    const method = unary ? 'generateContent' : 'streamGenerateContent?alt=sse';
    const res = await fetch(`http://127.0.0.1:${handle.port}/v1beta/models/test:${method}`, {
      method: 'POST', headers: { 'x-goog-api-key': handle.token },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], ...extra }),
      signal: AbortSignal.timeout(3_000),
    });
    const raw = await res.text();
    const candidates = raw.split('\n').filter(l => l.startsWith('data: ')).map(l => JSON.parse(l.slice(6)).candidates[0]);
    const output = candidates.flatMap(c => c.content?.parts ?? []);
    return { raw, status: res.status, output, text: output.map(p => p.text).join(''), finishes: candidates.flatMap(c => c.finishReason ?? []) };
  }

  it.each([true, false])('keeps provider-owned calls out of Gemini replies (stream=%s)', async stream => {
    const hosted = { type: 'tool-call', toolName: 'lookup', toolCallId: 'a', input: 'internal', invalid: true, providerExecuted: true };
    const client = { type: 'tool-call', toolName: 'read', toolCallId: 'b', input: {} };
    const { raw } = await request([
      { type: 'tool-input-start', id: 'a', toolName: 'lookup' },
      { type: 'tool-input-delta', id: 'a', delta: 'internal' },
      hosted, client, { type: 'finish', finishReason: 'tool-calls' },
    ], 'test', 'hi', stream ? undefined : { toolCalls: [hosted, client], finishReason: 'tool-calls' },
    false, { tools: [{ functionDeclarations: [{ name: 'read' }] }] });
    expect(raw).toContain('"functionCall":{"name":"read"');
    expect(raw).not.toContain('internal');
    expect(raw).not.toContain('⚠');
  });

  it.each([true, false])('does not return a restricted Gemini function call (stream=%s)', async stream => {
    const call = { type: 'tool-call', toolName: 'write', toolCallId: 'a', input: {} };
    const { raw } = await request([call, { type: 'finish', finishReason: 'tool-calls' }], 'test', 'hi',
      stream ? undefined : { toolCalls: [call], finishReason: 'tool-calls' }, false, {
        tools: [{ functionDeclarations: [{ name: 'write' }, { name: 'read' }] }],
        toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['read'] } },
      });
    expect(raw).not.toContain('"functionCall"');
    expect(raw).toContain('⚠');
  });

  it.each([false, true])('only formats request and response trace data when enabled (debug=%s)', async debug => {
    const log = vi.fn();
    const logger = vi.spyOn(trace, 'makeTraceLogger').mockReturnValue(log);
    const stringify = vi.spyOn(JSON, 'stringify');
    try {
      const { raw } = await request([], 'test', 'hi', { text: 'reply', finishReason: 'stop' }, debug);
      expect(JSON.parse(raw).candidates[0].content.parts).toEqual([{ text: 'reply' }]);
      const formatted = stringify.mock.calls.filter(([v, , spaces]) =>
        spaces === 2 && v && typeof v === 'object' && ('messages' in v || 'candidates' in v));
      expect(formatted).toHaveLength(debug ? 2 : 0);
      if (debug) expect(log).toHaveBeenCalledWith(expect.stringContaining('Translated SDK params'));
    } finally {
      stringify.mockRestore();
      logger.mockRestore();
    }
  });

  it.each(['tool-calls', 'length', 'error'])('keeps interleaved Gemini parts in order on %s', async ending => {
    const tool = { type: 'tool-call', toolName: 'read', input: {} };
    const { output, finishes } = await request([
      { type: 'text-delta', text: 'start' }, { ...tool, toolCallId: 'a' },
      { type: 'text-delta', text: 'middle' }, { type: 'reasoning-delta', text: 'plan' },
      { ...tool, toolCallId: 'b', toolName: 'write' }, { type: 'text-delta', text: 'end' },
      ending === 'error' ? { type: 'error', error: new Error('reset') } : { type: 'finish', finishReason: ending },
    ]);
    const call = (name: string) => ending === 'tool-calls' ? [name] : [];
    expect(output.map(p => p.functionCall?.name ?? p.text).filter(t => !t.includes('⚠')).join('|'))
      .toBe(['start', ...call('read'), 'middle', '<thinking>\nplan', '\n</thinking>\n\n', ...call('write'), 'end'].join('|'));
    expect(finishes).toEqual([ending === 'tool-calls' ? 'STOP' : ending === 'length' ? 'MAX_TOKENS' : 'OTHER']);
  });

  it('does not publish a tool after a terminal finish', async () => {
    const { output, finishes } = await request([
      { type: 'finish', finishReason: 'stop' },
      { type: 'tool-call', toolCallId: 'late', toolName: 'write', input: {} },
    ]);
    expect(output.some(p => p.functionCall)).toBe(false);
    expect(finishes).toEqual(['OTHER']);
  });

  it('preserves reasoning and both parallel Gemini calls, preferring final inputs over fragments', async () => {
    const { output, text, finishes } = await request([
      { type: 'reasoning-delta', text: '' }, { type: 'reasoning-delta', text: 'plan' },
      { type: 'tool-input-start', id: 'a', toolName: 'one' }, { type: 'tool-input-start', id: 'b', toolName: 'two' },
      { type: 'tool-input-delta', id: 'a', delta: '{"a":1}' }, { type: 'tool-input-delta', id: 'b', delta: '{"b":' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'one' }, { type: 'tool-call', toolCallId: 'b', toolName: 'two', input: { b: 2 } },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    expect(text).toBe('<thinking>\nplan\n</thinking>\n\n');
    expect(output.filter(p => p.functionCall)).toEqual([
      { functionCall: { name: 'one', args: { a: 1 } } }, { functionCall: { name: 'two', args: { b: 2 } } },
    ]);
    expect(finishes).toEqual(['STOP']);
  });

  it('keeps the pre-header pool failure status when the SDK yields an error', async () => {
    const { raw, status } = await request([{ type: 'error', error: new Error('no free routes') }], 'relay-free-pool');
    expect(status).toBe(502);
    expect(JSON.parse(raw).error.message).toContain('no free routes');
  });

  it('keeps the pre-header pool failure status when the model cannot be created', async () => {
    vi.mocked(createRelayPoolModel).mockImplementationOnce(() => { throw new Error('pool unavailable'); });
    const { raw, status } = await request([], 'relay-free-pool', 'test setup');
    expect(status).toBe(502);
    expect(JSON.parse(raw).error.message).toContain('pool unavailable');
  });

  it.each([
    { type: 'error', error: new Error('interrupted') }, { type: 'abort', reason: 'cancelled' },
    { type: 'text-end' }, { type: 'finish', finishReason: 'other' },
    { type: 'tool-call', toolCallId: 'b', toolName: 'bad', input: '{"cut":', invalid: true },
  ])('ends a broken Gemini turn with one warning and no tool on $type', async last => {
    const result = await request([
      { type: 'reasoning', text: 'why' }, { type: 'tool-call', toolCallId: 'a', toolName: 'read', input: {} },
      last, ...(last.type === 'tool-call' ? [{ type: 'finish', finishReason: 'tool-calls' }] : []),
    ]);
    expect(result.text).toContain('<thinking>\nwhy\n</thinking>\n\n⚠');
    expect(result.output.some(p => p.functionCall)).toBe(false);
    expect(result.finishes).toEqual(['OTHER']);
  });

  it('terminates .model responses exactly once', async () => {
    const { finishes } = await request([], 'test', '.model');
    expect(finishes).toEqual(['STOP']);
  });

  it('closes open reasoning on a provider failure', async () => {
    const { text, finishes } = await request([
      { type: 'reasoning-delta', text: 'why' }, { type: 'error', error: new Error('reset') },
    ]);
    expect(text).toContain('why\n</thinking>\n\n⚠ reset');
    expect(finishes).toEqual(['OTHER']);
  });

  it('never publishes duplicate Gemini tool ids', async () => {
    const call = { type: 'tool-call', toolCallId: 'same', toolName: 'write', input: {} };
    const { output, finishes } = await request([call, call, { type: 'finish', finishReason: 'tool-calls' }]);
    expect(output.some(p => p.functionCall)).toBe(false);
    expect(finishes).toEqual(['OTHER']);
    const { raw } = await request([], 'test', 'hi', { toolCalls: [call, call], finishReason: 'tool-calls' });
    expect(raw).not.toContain('functionCall');
  });

  it('accepts whitespace-only deltas for a confirmed no-argument tool', async () => {
    const { output } = await request([
      { type: 'tool-input-start', id: 'a', toolName: 'list' },
      { type: 'tool-input-delta', id: 'a', delta: '  \n' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'list', input: {} },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    expect(output).toEqual([{ functionCall: { name: 'list', args: {} } }]);
  });

  it('uses incremental input if the final Gemini tool object is empty', async () => {
    const { output } = await request([
      { type: 'tool-input-start', id: 'a', toolName: 'read' },
      { type: 'tool-input-delta', id: 'a', delta: '{"path":"a.ts"}' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'read', input: {} },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    expect(output).toEqual([{ functionCall: { name: 'read', args: { path: 'a.ts' } } }]);
  });

  it.each(['length', 'content-filter'])('keeps a %s finish even when the SDK marks the last tool invalid', async finishReason => {
    const { text, output, finishes } = await request([
      { type: 'text-delta', text: 'partial' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'write', input: '{"path":', invalid: true },
      { type: 'finish', finishReason },
    ]);
    expect(text).toBe('partial');
    expect(output.some(p => p.functionCall)).toBe(false);
    expect(finishes).toEqual([finishReason === 'length' ? 'MAX_TOKENS' : 'SAFETY']);
  });

  it.each([
    { type: 'tool-call', toolCallId: ' ', toolName: 'one', input: {} },
    { type: 'tool-call', toolName: 'one', input: {} },
    { type: 'tool-input-delta', id: 'unknown', delta: '{"x":' },
  ])('rejects a tool batch with an unpaired event (#%#)', async part => {
    const { output, finishes } = await request([
      part, { type: 'tool-call', toolCallId: 'b', toolName: 'two', input: {} },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    expect(output.some(p => p.functionCall)).toBe(false);
    expect(finishes).toEqual(['OTHER']);
  });

  it('keeps partial Gemini text on length but skips tools', async () => {
    const { text, output, finishes } = await request([
      { type: 'text-delta', text: 'partial' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'write', input: {} },
      { type: 'finish', finishReason: 'length' },
    ]);
    expect(text).toBe('partial');
    expect(output.some(p => p.functionCall)).toBe(false);
    expect(finishes).toEqual(['MAX_TOKENS']);
  });

  it('keeps text and thoughts on their original sides of a collected Gemini call', async () => {
    const client = { type: 'tool-call', toolCallId: 'b', toolName: 'read', input: {} };
    const { raw } = await request([], 'test', 'hi', {
      content: [{ type: 'text', text: 'start' }, client, { type: 'reasoning', text: 'plan' }, { type: 'text', text: 'end' }],
      text: 'startend', reasoningText: 'plan', toolCalls: [client], finishReason: 'tool-calls',
    });
    expect(JSON.parse(raw).candidates[0].content.parts).toEqual([
      { text: 'start' }, { functionCall: { name: 'read', args: {} } },
      { text: '<thinking>\nplan\n</thinking>\n\n' }, { text: 'end' },
    ]);
  });

  it.each([true, false])('formats Gemini unary SDK reasoning arrays (with reasoning %s)', async withReasoning => {
    const { raw } = await request([], 'test', 'hi', {
      reasoning: withReasoning ? [{ type: 'reasoning', text: 'plan' }] : [], text: 'answer', finishReason: 'stop',
    });
    expect(JSON.parse(raw).candidates[0].content.parts).toEqual([
      ...(withReasoning ? [{ text: '<thinking>\nplan\n</thinking>\n\n' }] : []), { text: 'answer' },
    ]);
  });

  it('evicts old sessions while retaining the active conversation and default model', async () => {
    const handle = await startGeminiProxy([{
      aliasId: 'test', realModelId: 'test', displayName: 'Test', apiKey: 'fake',
      modelFormat: 'openai', npm: '@ai-sdk/openai-compatible', upstreamUrl: 'http://127.0.0.1',
    }]);
    handles.push(handle);
    async function send(session?: string) {
      const res = await fetch(`http://127.0.0.1:${handle.port}/v1beta/models/test:streamGenerateContent?alt=sse`, {
        method: 'POST',
        headers: { 'x-goog-api-key': handle.token, ...(session && { 'x-session-id': session }) },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: 'hello' }] }] }),
      });
      expect(res.status, await res.text()).toBe(200);
    }
    await send();
    for (let i = 0; i < 64; i++) await send(`s${i}`);
    await send('s0');
    await send('s64');
    await send('s0');
    await send();
    expect(createLanguageModel).toHaveBeenCalledTimes(66);
    await send('s1');
    expect(createLanguageModel).toHaveBeenCalledTimes(67);
  });

  it('adds Claude Code OAuth identity to Anthropic SDK requests', async () => {
    const cliUserID = 'a'.repeat(64);
    const accountUUID = '22222222-2222-4222-8222-222222222222';
    const route: ProxyRoute = {
      aliasId: 'anthropic-claude-code__claude-sonnet-4-6',
      realModelId: 'claude-sonnet-4-6',
      displayName: 'Claude Sonnet',
      upstreamUrl: 'https://api.anthropic.com',
      apiKey: 'oauth-token',
      modelFormat: 'anthropic',
      npm: '@ai-sdk/anthropic',
      providerId: 'claude-code',
      authType: 'oauth',
      oauthAccountId: '11111111-1111-4111-8111-111111111111',
      providerData: { cliUserID, accountUUID },
    };
    const handle = await startGeminiProxy([route]);
    handles.push(handle);

    const res = await fetch(`http://127.0.0.1:${handle.port}/v1beta/models/${route.aliasId}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': handle.token,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: 'You are helpful.' }] },
        tools: [{
          functionDeclarations: [{
            name: 'read_file',
            description: 'Read a file',
            parameters: { type: 'OBJECT', properties: { path: { type: 'STRING' } } },
          }],
        }],
        contents: [{ role: 'user', parts: [{ text: 'hey' }] }],
      }),
    });

    const text = await res.text();
    expect(res.status, text).toBe(200);
    expect(createLanguageModel).toHaveBeenCalledWith(expect.objectContaining({
      providerId: 'claude-code',
    }));
    const streamCall = vi.mocked(streamText).mock.calls.at(-1)![0] as any;
    expect(streamCall.instructions).toContain('x-anthropic-billing-header:');
    expect(streamCall.instructions).toContain('You are helpful.');
    expect(streamCall.providerOptions?.anthropic?.metadata?.userId).toContain(`"device_id":"${cliUserID}"`);
    expect(streamCall.providerOptions?.anthropic?.metadata?.userId).toContain(`"account_uuid":"${accountUUID}"`);
    expect(streamCall.providerOptions?.anthropic?.anthropicBeta).toContain('oauth-2025-04-20');
    // Model-specific betas require upstreamModelId (ProxyRoute.realModelId), not the gateway alias.
    expect(streamCall.providerOptions?.anthropic?.anthropicBeta).toContain('advanced-tool-use-2025-11-20');
    expect(streamCall.providerOptions?.anthropic?.anthropicBeta).toContain('effort-2025-11-24');
  });

  it('sets store false for OpenAI OAuth Responses routes', async () => {
    const route: ProxyRoute = {
      aliasId: 'openai-oauth__gpt-5.4-mini',
      realModelId: 'gpt-5.4-mini',
      displayName: 'GPT-5.4 Mini',
      upstreamUrl: 'https://chatgpt.com/backend-api/codex',
      apiKey: 'oauth-token',
      modelFormat: 'openai',
      npm: '@ai-sdk/openai',
      authType: 'oauth',
      oauthAccountId: 'acct-openai',
    };
    const handle = await startGeminiProxy([route]);
    handles.push(handle);

    const res = await fetch(`http://127.0.0.1:${handle.port}/v1beta/models/${route.aliasId}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': handle.token,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'hey' }] }],
      }),
    });

    const text = await res.text();
    expect(res.status, text).toBe(200);
    expect(text).toContain('"modelVersion":"openai-oauth__gpt-5.4-mini"');
    const streamCall = vi.mocked(streamText).mock.calls.at(-1)![0] as any;
    expect(streamCall.providerOptions?.openai).toMatchObject({
      store: false,
      include: ['reasoning.encrypted_content'],
    });
  });

  it('streams concise upstream errors instead of SDK dumps', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        const err = new Error('Third-party apps now draw from your extra usage, not your plan limits. Add more at claude.ai/settings/usage and keep going.') as Error & {
          statusCode?: number;
          responseBody?: string;
        };
        err.statusCode = 400;
        err.responseBody = JSON.stringify({
          type: 'error',
          error: {
            type: 'invalid_request_error',
            message: 'Third-party apps now draw from your extra usage, not your plan limits. Add more at claude.ai/settings/usage and keep going.',
          },
        });
        throw err;
        yield { type: 'finish' };
      })(),
    }) as any);

    const route: ProxyRoute = {
      aliasId: 'claude-sonnet-5',
      realModelId: 'claude-sonnet-5',
      displayName: 'Claude Sonnet 5',
      upstreamUrl: 'http://127.0.0.1:12345',
      apiKey: 'oauth-token',
      modelFormat: 'anthropic',
      npm: '@ai-sdk/anthropic',
      authType: 'oauth',
      oauthAccountId: 'acct-claude',
    };
    const handle = await startGeminiProxy([route]);
    handles.push(handle);

    const res = await fetch(`http://127.0.0.1:${handle.port}/v1beta/models/${route.aliasId}:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': handle.token,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'hey' }] }],
      }),
    });

    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).toContain('Third-party apps now draw from your extra usage');
    expect(text).toContain('HTTP 400');
    expect(text).not.toContain('APICallError');
    expect(text).not.toContain('requestBodyValues');
  });

  it('returns the switched model as modelVersion', async () => {
    const routes: ProxyRoute[] = [
      {
        aliasId: 'deepseek-v4-pro',
        realModelId: 'deepseek-v4-pro',
        displayName: 'DeepSeek V4 Pro',
        upstreamUrl: 'https://api.deepseek.com',
        apiKey: 'deepseek-key',
        modelFormat: 'openai',
        npm: '@ai-sdk/openai-compatible',
      },
      {
        aliasId: 'grok-build-0.1',
        realModelId: 'grok-build-0.1',
        displayName: 'grok-build-0.1',
        upstreamUrl: 'https://api.x.ai',
        apiKey: 'xai-key',
        modelFormat: 'openai',
        npm: '@ai-sdk/xai',
      },
    ];
    const handle = await startGeminiProxy(routes);
    handles.push(handle);

    const switchRes = await fetch(`http://127.0.0.1:${handle.port}/v1beta/models/deepseek-v4-pro:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': handle.token,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: '.model grok-build-0.1' }] }],
      }),
    });

    const switchText = await switchRes.text();
    expect(switchRes.status, switchText).toBe(200);
    expect(switchText).toContain('Switched model to grok-build-0.1');
    expect(switchText).toContain('"modelVersion":"grok-build-0.1"');

    const promptRes = await fetch(`http://127.0.0.1:${handle.port}/v1beta/models/deepseek-v4-pro:streamGenerateContent?alt=sse`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-goog-api-key': handle.token,
      },
      body: JSON.stringify({
        contents: [{ role: 'user', parts: [{ text: 'hey' }] }],
      }),
    });

    const promptText = await promptRes.text();
    expect(promptRes.status, promptText).toBe(200);
    expect(promptText).toContain('"modelVersion":"grok-build-0.1"');
  });
});
