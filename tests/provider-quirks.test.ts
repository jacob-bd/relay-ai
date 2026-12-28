import { afterEach, expect, it, vi } from 'vitest';
import { startCloudCodeGateway } from '../src/antigravity/cloud-code-gateway.js';
import { generateResponsesResponse, streamResponsesResponse } from '../src/codex-responses-adapter.js';
import { startGeminiProxy } from '../src/gemini-proxy.js';
import { generateOpenAiResponse, streamOpenAiResponse, translateOpenAiRequest } from '../src/openai-adapter.js';
import { createLanguageModel } from '../src/provider-factory.js';
import { generateAnthropicResponse, streamAnthropicResponse, translateRequest } from '../src/sdk-adapter.js';

// Real SDK, mocked server. These replies are unusual but usable: the coding
// tool must get them instead of a failed turn.
afterEach(() => { vi.unstubAllGlobals(); });

const npm = '@ai-sdk/openai-compatible';
const schema = { type: 'object', properties: {} };
type Call = { id?: string; name?: string; args?: string };
const calls = (...list: Call[]) => ({ tool_calls: list.map(({ id = 'c1', name = 'Read', args = '{"a":1}' }, index) =>
  ({ index, id, type: 'function', function: { name, arguments: args } })) });

const model = () => createLanguageModel({ npm, modelId: 'm', apiKey: 'k', baseURL: 'http://127.0.0.1/v1', providerId: 'local' });
const route = { npm, apiKey: 'k', baseURL: 'http://127.0.0.1/v1', providerId: 'local', upstreamModelId: 'm', realModelId: 'm', modelId: 'm',
  aliasId: 'm', catalogId: 'm', displayName: 'm', providerName: 'Local', upstreamUrl: '', modelFormat: 'openai' as const };
const gemini = { contents: [{ role: 'user', parts: [{ text: 'x' }] }], tools: [{ functionDeclarations: [{ name: 'Read', parameters: schema }] }] };
const claude = () => translateRequest({ messages: [{ role: 'user', content: 'x' }], tools: [{ name: 'Read', description: 'r', input_schema: schema }] } as never, npm);
const realFetch = globalThis.fetch;

/** One reply through the real SDK, streamed or whole. Returns what the client reads. */
const clients: Record<string, (stream: boolean) => Promise<string>> = {
  Claude: async stream => {
    let wire = '';
    if (stream) await streamAnthropicResponse(await model(), claude(), 'm', chunk => { wire += chunk; });
    return stream ? wire : JSON.stringify(await generateAnthropicResponse(await model(), claude(), 'm'));
  },
  Codex: async stream => {
    let wire = '';
    if (stream) await streamResponsesResponse(await model(), claude(), 'm', chunk => { wire += chunk; });
    return stream ? wire : JSON.stringify(await generateResponsesResponse(await model(), claude(), 'm'));
  },
  'Chat Completions': async stream => {
    const params = () => translateOpenAiRequest({ model: 'm', messages: [{ role: 'user', content: 'x' }],
      tools: [{ type: 'function', function: { name: 'Read', parameters: schema } }] } as never);
    let wire = '';
    if (stream) await streamOpenAiResponse(await model(), params(), 'm', chunk => { wire += chunk; });
    return stream ? wire : JSON.stringify(await generateOpenAiResponse(await model(), params(), 'm'));
  },
  Gemini: async stream => {
    const proxy = await startGeminiProxy([route] as never);
    try {
      return await (await realFetch(`http://127.0.0.1:${proxy.port}/v1beta/models/m:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
        { method: 'POST', headers: { 'x-goog-api-key': proxy.token }, body: JSON.stringify(gemini) })).text();
    } finally { proxy.close(); }
  },
  Antigravity: async stream => {
    const gateway = await startCloudCodeGateway([route] as never);
    try {
      return await (await realFetch(`http://127.0.0.1:${gateway.port}/v1internal:${stream ? 'streamGenerateContent?alt=sse' : 'generateContent'}`,
        { method: 'POST', body: JSON.stringify({ model: 'm', request: gemini }) })).text();
    } finally { await gateway.close(); }
  },
};

/** Names of the calls the client can act on, whatever its protocol. */
function toolNames(client: string, wire: string): string[] {
  const pattern = { Claude: /"type":"tool_use","id":"[^"]+","name":"(\w+)"/g, Codex: /"call_id":"[^"]+","name":"(\w+)"/g,
    'Chat Completions': /"id":"[^"]+","type":"function","function":\{"name":"(\w+)"/g }[client] ?? /"functionCall":\{"name":"(\w+)"/g;
  // Codex acts on a call when its item is done, not when it is announced.
  if (client === 'Codex') wire = wire.split('\n').filter(line => !/"response\.(?:output_item\.added|incomplete|completed)"/.test(line)).join('\n');
  return [...new Set([...wire.matchAll(pattern)].map(match => match[1]!))];
}

const failed = /event: error|response\.failed|upstream error|⚠|"error":\{/;
const quirks: Record<string, { delta: object; finish: string; tools: string[]; codexTools?: string[] }> = {
  'a tool outside the request': { delta: calls({ name: 'NotLoaded' }), finish: 'tool_calls', tools: ['NotLoaded'] },
  'blank tool ids': { delta: calls({ id: '' }, { id: '', name: 'Write' }), finish: 'tool_calls', tools: ['Read', 'Write'] },
  'null arguments': { delta: calls({ args: 'null' }), finish: 'tool_calls', tools: ['Read'] },
  'unreadable arguments': { delta: calls({ args: '{"a":' }), finish: 'tool_calls', tools: ['Read'] },
  'a blank finish reason': { delta: calls({}), finish: '', tools: ['Read'] },
  'an Anthropic finish reason': { delta: calls({}), finish: 'tool_use', tools: ['Read'] },
  // Codex treats the whole reply as incomplete and asks again.
  'a whole call and a cut-off one at the length limit': { delta: calls({}, { id: 'c2', name: 'Write', args: '{"a":' }), finish: 'length', tools: ['Read'], codexTools: [] },
  'text with a blank finish reason': { delta: { content: 'HELLO' }, finish: '', tools: [] },
};

for (const client of Object.keys(clients)) for (const stream of [true, false]) {
  it.each(Object.entries(quirks))(`${client} ${stream ? 'streams' : 'collects'} %s`, async (_label, { delta, finish, tools, codexTools }) => {
    const reply = (choice: object) => JSON.stringify({ id: 'x', object: 'chat.completion.chunk', created: 1, model: 'm', choices: [{ index: 0, ...choice }] });
    vi.stubGlobal('fetch', async () => stream
      ? new Response([{ delta, finish_reason: null }, { delta: {}, finish_reason: finish }].map(c => `data: ${reply(c)}\n\n`).join('') + 'data: [DONE]\n\n',
        { headers: { 'content-type': 'text/event-stream' } })
      : new Response(reply({ message: { role: 'assistant', content: null, ...delta }, finish_reason: finish }), { headers: { 'content-type': 'application/json' } }));
    const wire = await clients[client]!(stream);
    expect(wire).not.toMatch(failed);
    expect(toolNames(client, wire)).toEqual(client === 'Codex' && codexTools ? codexTools : tools);
    if (!tools.length) expect(wire).toContain('HELLO');
    expect(wire).not.toMatch(/"(?:id|call_id)":""/);
  });
}

// Claude rejects earlier tool results without a tool list, and Bedrock's SDK drops them.
it.each(['@ai-sdk/anthropic', '@ai-sdk/openai-compatible'])('keeps tools and tool history on the wire when tools are turned off (%s)', async provider => {
  let sent = '';
  vi.stubGlobal('fetch', async (_url: unknown, init: RequestInit) => { sent = String(init.body); return new Response('{}', { status: 400 }); });
  const params = translateRequest({ tool_choice: { type: 'none' }, tools: [{ name: 'Read', description: 'r', input_schema: schema }], messages: [
    { role: 'user', content: 'x' }, { role: 'assistant', content: [{ type: 'tool_use', id: 't', name: 'Read', input: {} }] },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't', content: 'FILE' }] },
  ] } as never, provider);
  const model = await createLanguageModel({ npm: provider, modelId: 'm', apiKey: 'k', baseURL: 'http://127.0.0.1/v1', providerId: 'local' });
  await generateAnthropicResponse(model, params, 'm').catch(() => {});
  const body = JSON.parse(sent);
  expect(body.tools).toHaveLength(1);
  expect(sent).toContain('FILE');
  expect(body.tool_choice).toEqual(provider === '@ai-sdk/anthropic' ? { type: 'auto' } : 'none');
});
