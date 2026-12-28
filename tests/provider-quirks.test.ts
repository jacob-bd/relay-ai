import { afterEach, expect, it, vi } from 'vitest';
import { streamResponsesResponse } from '../src/codex-responses-adapter.js';
import { streamOpenAiResponse, translateOpenAiRequest } from '../src/openai-adapter.js';
import { createLanguageModel } from '../src/provider-factory.js';
import { streamAnthropicResponse, translateRequest } from '../src/sdk-adapter.js';

// Real SDK, mocked server. These replies are unusual but usable: the coding
// tool must get them instead of a failed turn.
afterEach(() => { vi.unstubAllGlobals(); });

const npm = '@ai-sdk/openai-compatible';
const schema = { type: 'object', properties: {} };
const call = (id = 'c1', name = 'Read') => ({ tool_calls: [{ index: 0, id, type: 'function', function: { name, arguments: '{"a":1}' } }] });
const quirks = {
  'a tool outside the request': [call('c1', 'NotLoaded'), 'tool_calls'],
  'a blank tool id': [call(''), 'tool_calls'],
  'a blank finish reason': [call(), ''],
  'an Anthropic finish reason': [call(), 'tool_use'],
  'text with a blank finish reason': [{ content: 'HELLO' }, ''],
} as const;

async function reply(client: string, delta: object, finish: string) {
  const frames = [{ delta, finish_reason: null }, { delta: {}, finish_reason: finish }].map(choice =>
    `data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'm', choices: [{ index: 0, ...choice }] })}\n\n`);
  vi.stubGlobal('fetch', async () => new Response(frames.join('') + 'data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } }));
  const model = await createLanguageModel({ npm, modelId: 'm', apiKey: 'k', baseURL: 'http://127.0.0.1/v1', providerId: 'local' });
  let wire = '';
  const write = (chunk: string) => { wire += chunk; };
  const claude = translateRequest({ messages: [{ role: 'user', content: 'x' }], tools: [{ name: 'Read', description: 'r', input_schema: schema }] } as never, npm);
  if (client === 'Claude') await streamAnthropicResponse(model, claude, 'm', write);
  else if (client === 'Codex') await streamResponsesResponse(model, claude, 'm', write);
  else await streamOpenAiResponse(model, translateOpenAiRequest({ model: 'm', messages: [{ role: 'user', content: 'x' }],
    tools: [{ type: 'function', function: { name: 'Read', parameters: schema } }] } as never), 'm', write);
  return wire;
}

for (const client of ['Claude', 'Codex', 'Chat Completions']) {
  it.each(Object.entries(quirks))(`${client} receives %s`, async (_label, [delta, finish]) => {
    const wire = await reply(client, delta, finish);
    expect(wire).not.toMatch(/event: error|response\.failed|upstream error/);
    if ('content' in delta) return expect(wire).toContain('HELLO');
    expect(wire).toContain(`"name":"${delta.tool_calls[0]!.function.name}"`);
    expect(wire).not.toMatch(/"(?:id|call_id)":""/);
  });
}
