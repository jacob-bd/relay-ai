import { describe, expect, it } from 'vitest';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModelV4, LanguageModelV4StreamPart } from '@ai-sdk/provider';
import {
  generateTextStreamingIfRequired,
  isStreamOnlyModel,
  markStreamOnlyModel,
} from '../src/stream-only-model.js';
import { createLanguageModel } from '../src/provider-factory.js';
import { generateOpenAiResponse } from '../src/openai-adapter.js';
import { generateResponsesResponse } from '../src/codex-responses-adapter.js';
import { withPortableToolSchemas } from '../src/core/model.js';

// ChatGPT login (chatgpt.com/backend-api/codex) answers non-streaming requests with
// HTTP 400 {"detail":"Stream must be set to true"}. These models must never reach
// doGenerate; everything else must keep using it.
const STREAM_ONLY_REJECTION = Object.assign(new Error('Bad Request'), {
  statusCode: 400,
  responseBody: '{"detail":"Stream must be set to true"}',
});

const finish: LanguageModelV4StreamPart = {
  type: 'finish',
  finishReason: { unified: 'stop', raw: 'stop' },
  usage: { inputTokens: { total: 3, noCache: 3, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 2, text: 2, reasoning: 0 } },
};

function streamOnlyModel(chunks: LanguageModelV4StreamPart[]) {
  return markStreamOnlyModel(new MockLanguageModelV4({
    doGenerate: async () => { throw STREAM_ONLY_REJECTION; },
    doStream: { stream: simulateReadableStream({ chunks, initialDelayInMs: null, chunkDelayInMs: null }) },
  }));
}

const textChunks = (text: string): LanguageModelV4StreamPart[] => [
  { type: 'stream-start', warnings: [] },
  { type: 'text-start', id: 't' },
  { type: 'text-delta', id: 't', delta: text },
  { type: 'text-end', id: 't' },
  finish,
];

const messages = [{ role: 'user' as const, content: 'hi' }];

describe('Core stream-only generate', () => {
  it('cancels upstream before waiting on cleanup of an open error stream', async () => {
    const caller = new AbortController();
    const error = Object.assign(new Error('failed'), { statusCode: 502 });
    const model = markStreamOnlyModel(new MockLanguageModelV4({
      doStream: async ({ abortSignal }) => ({
        stream: new ReadableStream<LanguageModelV4StreamPart>({
          start(out) { out.enqueue({ type: 'error', error }); },
          cancel() {
            if (abortSignal?.aborted) return;
            return new Promise<void>(resolve => abortSignal?.addEventListener('abort', () => resolve(), { once: true }));
          },
        }),
      }),
    }));
    const core = await withPortableToolSchemas(model, model.provider) as LanguageModelV4;
    const timer = setTimeout(() => caller.abort(), 750);
    try {
      await expect(core.doGenerate({ prompt: [], abortSignal: caller.signal })).rejects.toBe(error);
      expect(caller.signal.aborted).toBe(false);
    } finally { clearTimeout(timer); }
  });

  it('keeps hosted tool ownership, end metadata and interleaved content', async () => {
    const metadata = { openai: { reasoningEncryptedContent: 'opaque' } };
    const core = await withPortableToolSchemas(streamOnlyModel([
      { type: 'reasoning-start', id: 'r' },
      { type: 'tool-input-start', id: 't', toolName: 'read', providerExecuted: true },
      { type: 'tool-call', toolCallId: 't', toolName: 'read', input: '{}' },
      { type: 'reasoning-end', id: 'r', providerMetadata: metadata },
      ...textChunks('ok'),
    ]), '@ai-sdk/openai') as LanguageModelV4;
    const result = await core.doGenerate({ prompt: [] });
    expect(result.content).toMatchObject([
      { type: 'reasoning', providerMetadata: metadata },
      { type: 'tool-call', providerExecuted: true, toolCallId: 't' },
      { type: 'text', text: 'ok' },
    ]);
  });
});

describe('generateTextStreamingIfRequired', () => {
  it('aborts a failed provider that leaves the collected stream open, without aborting the caller', async () => {
    const error = Object.assign(new Error('provider failed'), { statusCode: 429 });
    const deadline = AbortSignal.timeout(1500);
    let provider: AbortSignal | undefined;
    const model = markStreamOnlyModel(new MockLanguageModelV4({
      doStream: async ({ abortSignal }) => {
        provider = abortSignal;
        return { stream: new ReadableStream<LanguageModelV4StreamPart>({
          start(controller) {
            controller.enqueue({ type: 'stream-start', warnings: [] });
            controller.enqueue({ type: 'error', error });
          },
        }) };
      },
    }));
    await expect(generateTextStreamingIfRequired({ model, messages, abortSignal: deadline })).rejects.toBe(error);
    expect(provider?.aborted).toBe(true);
    expect(deadline.aborted).toBe(false);
  });
  it('streams for a stream-only model and returns the generateText fields', async () => {
    const model = streamOnlyModel(textChunks('hello'));
    const r = await generateTextStreamingIfRequired({ model, messages });
    expect(r.text).toBe('hello');
    expect(r.finishReason).toBe('stop');
    expect(r.usage.inputTokens).toBe(3);
    expect(r.toolCalls).toEqual([]);
  });

  it('collects tool calls from the stream', async () => {
    const model = streamOnlyModel([
      { type: 'stream-start', warnings: [] },
      { type: 'tool-call', toolCallId: 'c1', toolName: 'read', input: '{"path":"a"}' },
      { ...finish, finishReason: { unified: 'tool-calls', raw: 'tool_calls' } } as LanguageModelV4StreamPart,
    ]);
    const r = await generateTextStreamingIfRequired({ model, messages });
    expect(r.toolCalls.map(tc => [tc.toolCallId, tc.toolName, tc.input])).toEqual([['c1', 'read', { path: 'a' }]]);
  });

  it('keeps calling generateText for other models', async () => {
    let streamed = false;
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: 'text', text: 'plain' }],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage: finish.usage,
        warnings: [],
      }),
      doStream: async () => { streamed = true; throw new Error('should not stream'); },
    });
    const r = await generateTextStreamingIfRequired({ model, messages });
    expect(r.text).toBe('plain');
    expect(streamed).toBe(false);
  });

  it('rethrows the original upstream error when the stream fails', async () => {
    const upstream = Object.assign(new Error('limit'), { statusCode: 429 });
    const model = streamOnlyModel([{ type: 'stream-start', warnings: [] }, { type: 'error', error: upstream }]);
    await expect(generateTextStreamingIfRequired({ model, messages })).rejects.toBe(upstream);
    await new Promise<void>(resolve => setImmediate(resolve));
  });
});

describe('createLanguageModel marks ChatGPT-login models as stream-only', () => {
  it('marks @ai-sdk/openai with OAuth auth', async () => {
    const model = await createLanguageModel({ npm: '@ai-sdk/openai', modelId: 'gpt-6.1-sol', apiKey: 'x', providerId: 'openai-oauth-2', authType: 'oauth' });
    expect(isStreamOnlyModel(model)).toBe(true);
  });

  it('does not mark an OpenAI API-key model', async () => {
    const model = await createLanguageModel({ npm: '@ai-sdk/openai', modelId: 'gpt-6.1-sol', apiKey: 'sk-x', providerId: 'openai', authType: 'api' });
    expect(isStreamOnlyModel(model)).toBe(false);
  });
});

describe('non-streaming call sites stream for a stream-only model', () => {
  it('server OpenAI-compatible generateOpenAiResponse', async () => {
    const body = await generateOpenAiResponse(streamOnlyModel(textChunks('from server')), { messages } as never, 'm');
    expect((body.choices[0]!.message as { content: string }).content).toBe('from server');
  });

  it('Codex generateResponsesResponse (stream: false requests)', async () => {
    const body = await generateResponsesResponse(streamOnlyModel(textChunks('from codex')), { messages } as never, 'm');
    expect(JSON.stringify(body.output)).toContain('from codex');
  });
});
