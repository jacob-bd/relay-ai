import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateText } from 'ai';
import { startCloudCodeGateway } from '../src/antigravity/cloud-code-gateway.js';
import { translateRequest } from '../src/antigravity/request-adapter.js';
import { createLanguageModel } from '../src/provider-factory.js';

// Real SDK, mocked provider. Antigravity CLI replays its own tool calls, and some
// providers refuse the next turn unless hidden reasoning data comes back with them.
afterEach(() => { vi.unstubAllGlobals(); });

const tools = [{ functionDeclarations: [{ name: 'Read', parameters: { type: 'object', properties: {} } }] }];
const encodedPlaceholder = Buffer.from('skip_thought_signature_validator').toString('base64');
const user = (text: string) => ({ role: 'user' as const, parts: [{ text }] });
const call = (thoughtSignature?: string) => ({ role: 'model' as const, parts: [{ functionCall: { name: 'Read', args: {} }, thoughtSignature }] });
const result = { role: 'user' as const, parts: [{ functionResponse: { name: 'Read', response: { output: 'x' } } }] };
const translate = (contents: unknown[], options = {}) =>
  translateRequest({ model: 'm', request: { contents, tools } } as never, options);
const assistants = (request: { messages: unknown[] }) =>
  (request.messages as Array<{ role: string; content: any[] }>).filter(message => message.role === 'assistant');

describe('Gemini thought signatures', () => {
  it.each([true, false])('gives Antigravity the signature of a tool call (stream = %s)', async stream => {
    const realFetch = globalThis.fetch;
    const reply = { candidates: [{ content: { role: 'model', parts: [{ functionCall: { name: 'Read', args: { a: 1 } }, thoughtSignature: 'c2ln' }] },
      finishReason: 'STOP' }], usageMetadata: { promptTokenCount: 1, candidatesTokenCount: 1, totalTokenCount: 2 } };
    vi.stubGlobal('fetch', async (url: unknown) => (String((url as Request).url ?? url).includes('stream')
      ? new Response(`data: ${JSON.stringify(reply)}\n\n`, { headers: { 'content-type': 'text/event-stream' } })
      : Response.json(reply)));
    const route = { npm: '@ai-sdk/google', apiKey: 'k', providerId: 'google', upstreamModelId: 'gemini-2.5-flash', realModelId: 'm', modelId: 'm',
      catalogId: 'm', displayName: 'm', providerName: 'Google', modelFormat: 'openai' };
    const gateway = await startCloudCodeGateway([route] as never);
    try {
      const wire = await (await realFetch(`http://127.0.0.1:${gateway.port}/v1internal:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
        { method: 'POST', body: JSON.stringify({ model: 'm', request: { contents: [user('x')], tools } }) })).text();
      expect(wire).toContain('{"functionCall":{"name":"Read","args":{"a":1}},"thoughtSignature":"c2ln"}');
    } finally { await gateway.close(); }
  });

  it.each([['c2ln', 'c2ln'], [encodedPlaceholder, 'skip_thought_signature_validator']])('returns %s to Google as %s', (sent, expected) => {
    const [reply] = assistants(translate([user('x'), call(sent), result], { npm: '@ai-sdk/google' }));
    expect(reply!.content[0].providerOptions).toEqual({ google: { thoughtSignature: expected } });
  });

  it('does not send signatures to other providers', () => {
    const [reply] = assistants(translate([user('x'), call('c2ln'), result], { npm: '@ai-sdk/openai-compatible' }));
    expect(reply!.content[0]).not.toHaveProperty('providerOptions');
  });
});

describe('DeepSeek reasoning', () => {
  it('matches remembered reasoning to the latest replies, not the first ones', () => {
    const contents = [user('x'), call(), result, call(), result, call(), result];
    const replies = assistants(translate(contents, { fallbackAssistantReasoning: ['', 'third'] }));
    expect(replies.map(reply => reply.content.find(part => part.type === 'reasoning')?.text)).toEqual([undefined, undefined, 'third']);
  });

  it.each([
    ['deepseek-flash', 'https://api.deepseek.com', undefined, ''],
    ['deepseek-v4.1-flash', 'https://example.com/v1', undefined, ''],
    ['deepseek-flash', 'https://api.deepseek.com', 'why', 'why'],
    ['other-model', 'https://example.com/v1', undefined, undefined],
  ])('%s at %s with reasoning %s sends %j', async (modelId, baseURL, reasoning, expected) => {
    let body: any;
    vi.stubGlobal('fetch', async (_url: unknown, init: RequestInit) => {
      body = JSON.parse(String(init.body));
      return Response.json({ id: 'r', created: 1, model: 'm', choices: [{ index: 0, message: { role: 'assistant', content: 'ok' }, finish_reason: 'stop' }] });
    });
    const model = await createLanguageModel({ npm: '@ai-sdk/openai-compatible', modelId, apiKey: 'k', baseURL, providerId: 'p' });
    await generateText({ model, messages: [
      { role: 'user', content: 'x' },
      { role: 'assistant', content: [...(reasoning ? [{ type: 'reasoning' as const, text: reasoning }] : []),
        { type: 'tool-call', toolCallId: 'c', toolName: 'Read', input: {} }] },
      { role: 'tool', content: [{ type: 'tool-result', toolCallId: 'c', toolName: 'Read', output: { type: 'text', value: 'x' } }] },
    ] });
    expect(body.messages[1].tool_calls).toHaveLength(1);
    expect(body.messages[1].reasoning_content).toBe(expected);
  });
});
