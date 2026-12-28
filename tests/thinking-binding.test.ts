import { afterEach, describe, expect, it, vi } from 'vitest';
import { generateText, type ModelMessage } from 'ai';
import { createLanguageModel } from '../src/provider-factory.js';

const BETA = 'thinking-binding-controls-2026-08-01';
const REFUSED = 'thinking.adaptive.block_binding: Extra inputs are not permitted';
const MISMATCH = 'messages.1.content.0: Invalid `signature` in `thinking` block. The block is bound to a different conversation.';

const refuse = (message: string) => Response.json(
  { type: 'error', error: { type: 'invalid_request_error', message } }, { status: 400 });
const reply = () => Response.json({
  id: 'm', type: 'message', role: 'assistant', model: 'claude-sonnet-5-6',
  content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

type Sent = { body: any; beta: string; auth: string | null };
/** Runs the real SDK. Like the Claude sign-in, the server refuses block_binding. */
async function run(spec: Record<string, unknown>, opts: { messages?: ModelMessage[]; mismatch?: 'once' | 'always'; accepts?: boolean } = {}) {
  const sent: Sent[] = [];
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const body = await request.json() as any;
    sent.push({ body, beta: request.headers.get('anthropic-beta') ?? '', auth: request.headers.get('authorization') });
    if (body.thinking?.block_binding && !opts.accepts) return refuse(REFUSED);
    const hasThinking = JSON.stringify(body.messages).includes('"type":"thinking"');
    if (opts.mismatch === 'always' || (opts.mismatch && hasThinking)) return refuse(MISMATCH);
    return reply();
  }));
  const model = await createLanguageModel({
    npm: '@ai-sdk/anthropic', modelId: 'claude-sonnet-5-6', apiKey: 'test-token', ...spec,
  } as Parameters<typeof createLanguageModel>[0]);
  const result = generateText({
    model, maxRetries: 0, messages: opts.messages ?? [{ role: 'user', content: 'hi' }],
    providerOptions: { anthropic: { effort: 'high' } },
  }).then(r => r.text);
  return { sent, result };
}

const signIn = { providerId: 'claude-code-2', authType: 'oauth', refreshToken: async () => null };
const history: ModelMessage[] = [
  { role: 'user', content: 'first' },
  { role: 'assistant', content: [
    { type: 'reasoning', text: 'old', providerOptions: { anthropic: { signature: 'sig' } } },
    { type: 'text', text: 'answer' },
  ] },
  { role: 'user', content: 'next' },
];

afterEach(() => { vi.unstubAllGlobals(); });

describe('thinking block binding', () => {
  it.each(['claude-sonnet-5-6', 'claude-opus-5-6'])('is left out for %s on the Claude sign-in', async modelId => {
    const { sent, result } = await run({ ...signIn, modelId });
    expect(await result).toBe('ok');
    expect(sent).toHaveLength(1);
    expect(sent[0].body.thinking).toEqual({ type: 'adaptive' });
    expect(sent[0].body.output_config).toEqual({ effort: 'high' });
    expect(sent[0].beta).not.toContain(BETA);
    expect(sent[0].beta).toContain('oauth-2025-04-20');
    expect(sent[0].auth).toBe('Bearer test-token');
  });

  it('is left out for gateways', async () => {
    const { sent, result } = await run({ providerId: 'custom-gw', baseURL: 'https://gw.example.com' });
    expect(await result).toBe('ok');
    expect(sent[0].body.thinking).toEqual({ type: 'adaptive' });
    expect(sent[0].beta).toBe('');
  });

  it('is kept with its flag for an Anthropic API key', async () => {
    const { sent, result } = await run({ providerId: 'anthropic' }, { accepts: true });
    expect(await result).toBe('ok');
    expect(sent[0].body.thinking.block_binding).toEqual({ prefix_mismatch_behavior: 'drop_block' });
    expect(sent[0].beta).toContain(BETA);
  });

  it('resends once without old thinking when the conversation changed', async () => {
    const { sent, result } = await run(signIn, { messages: history, mismatch: 'once' });
    expect(await result).toBe('ok');
    expect(sent).toHaveLength(2);
    expect(sent[0].body.messages[1].content.map((c: any) => c.type)).toEqual(['thinking', 'text']);
    expect(sent[1].body.messages[1].content.map((c: any) => c.type)).toEqual(['text']);
    expect(sent[1].auth).toBe('Bearer test-token');
  });

  it('shows the error if the second try is refused too', async () => {
    const { sent, result } = await run(signIn, { messages: history, mismatch: 'always' });
    await expect(result).rejects.toThrow('different conversation');
    expect(sent).toHaveLength(2);
  });
});
