import { afterEach, describe, expect, it, vi } from 'vitest';
import { startCloudCodeGateway } from '../src/antigravity/cloud-code-gateway.js';
import { streamResponsesResponse } from '../src/codex-responses-adapter.js';
import { streamOpenAiResponse } from '../src/openai-adapter.js';
import { createLanguageModel } from '../src/provider-factory.js';
import { streamAnthropicResponse } from '../src/sdk-adapter.js';

// Real SDK, mocked server that closes mid-answer. The SDK reports this as an
// "interrupted" finish, which must never look like a completed answer.
afterEach(() => { vi.unstubAllGlobals(); });

const sse = (...events: unknown[]) => events.map(event => `data: ${JSON.stringify(event)}\n\n`).join('');
const chat = sse({ id: 'c', object: 'chat.completion.chunk', created: 1, model: 'm', choices: [{ index: 0, delta: { role: 'assistant', content: 'half' }, finish_reason: null }] });
const providers = [
  ['@ai-sdk/openai', 'gpt-6-luna', sse(
    { type: 'response.created', response: { id: 'r', created_at: 1, model: 'm' } },
    { type: 'response.output_item.added', output_index: 0, item: { type: 'message', id: 'm1' } },
    { type: 'response.output_text.delta', item_id: 'm1', delta: 'half' })],
  ['@ai-sdk/openai-compatible', 'm', chat],
  ['@ai-sdk/google', 'gemini-2.5-flash', sse({ candidates: [{ content: { role: 'model', parts: [{ text: 'half' }] } }] })],
  ['@ai-sdk/mistral', 'mistral-small-latest', chat],
  ['@ai-sdk/groq', 'm', chat],
] as const;

describe.each(providers)('a dropped connection from %s (%s)', (npm, modelId, partial) => {
  const params = { messages: [{ role: 'user', content: 'x' }], maxRetries: 0 } as never;
  const stub = () => vi.stubGlobal('fetch', async () => new Response(partial, { headers: { 'content-type': 'text/event-stream' } }));
  const model = () => createLanguageModel({ npm, modelId, apiKey: 'k', baseURL: 'https://example.com/v1', providerId: 'p' });

  it.each([
    ['Claude', streamAnthropicResponse, /"type":"error"/, /message_stop|end_turn/],
    ['Codex', streamResponsesResponse, /response\.failed/, /response\.completed/],
    ['Chat Completions', streamOpenAiResponse, /\[relay-ai upstream error: /, /response\.completed/],
  ] as const)('is an error in %s', async (_name, stream, failed, finished) => {
    stub();
    let wire = '';
    await Promise.resolve(stream(await model(), params, 'm', chunk => { wire += chunk; })).catch(error => { wire += JSON.stringify({ error: String(error) }); });
    expect(wire).toContain('half');
    expect(wire).toMatch(failed);
    expect(wire).not.toMatch(finished);
  });

  it('is an error in Antigravity', async () => {
    const realFetch = globalThis.fetch;
    stub();
    const route = { npm, apiKey: 'k', baseURL: 'https://example.com/v1', providerId: 'p', upstreamModelId: modelId, realModelId: 'm', modelId: 'm',
      catalogId: 'm', displayName: 'm', providerName: 'P', modelFormat: 'openai' };
    const gateway = await startCloudCodeGateway([route] as never);
    try {
      const wire = await (await realFetch(`http://127.0.0.1:${gateway.port}/v1internal:streamGenerateContent?alt=sse`,
        { method: 'POST', body: JSON.stringify({ model: 'm', request: { contents: [{ role: 'user', parts: [{ text: 'x' }] }] } }) })).text();
      expect(wire).toContain('half');
      expect(wire).toContain('"finishReason":"OTHER"');
      expect(wire).not.toContain('"finishReason":"STOP"');
    } finally { await gateway.close(); }
  });
});
