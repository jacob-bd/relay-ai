import { describe, expect, it, vi } from 'vitest';
import { jsonSchema, simulateReadableStream, streamText, tool } from 'ai';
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
  it.each(['finish', 'open'])('does not release a held tool after caller cancellation (%s)', async behavior => {
    const caller = new AbortController();
    let upstream!: ReadableStreamDefaultController<LanguageModelV4StreamPart>;
    const model = markStreamOnlyModel(new MockLanguageModelV4({
      doStream: { stream: new ReadableStream({ start(out) { upstream = out; } }) },
    }));
    const core = await withPortableToolSchemas(model, '@ai-sdk/openai') as LanguageModelV4;
    const reader = (await core.doStream({ prompt: [], abortSignal: caller.signal })).stream.getReader();
    upstream.enqueue({ type: 'tool-call', toolCallId: 'one', toolName: 'write', input: '{}' });
    const pending = reader.read();
    await new Promise<void>(resolve => setImmediate(resolve));
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      // Node 22 handles a chunk inside enqueue(), so a finish queued first would complete the turn
      // before the cancel. The host-level test below covers that order.
      if (behavior === 'finish') queueMicrotask(() => { try { upstream.enqueue(finish); } catch { /* already cancelled */ } });
      caller.abort();
      const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('reader remained open')), 750);
      });
      await expect(Promise.race([pending, deadline])).rejects.toBe(caller.signal.reason);
    } finally {
      clearTimeout(timer);
      await reader.cancel().catch(() => {});
    }
  });

  it.each(['finish first', 'cancel first', 'no cancel'])('starts a tool only if the caller has not cancelled (%s)', async order => {
    const caller = new AbortController();
    let upstream!: ReadableStreamDefaultController<LanguageModelV4StreamPart>;
    const model = await withPortableToolSchemas(markStreamOnlyModel(new MockLanguageModelV4({
      doStream: { stream: new ReadableStream({ start(out) { upstream = out; } }) },
    })), '@ai-sdk/openai');
    const execute = vi.fn(async () => 'done');
    const started = vi.fn();
    const result = streamText({
      model, prompt: 'x', abortSignal: caller.signal, onError: () => {},
      tools: { write: tool({ inputSchema: jsonSchema({ type: 'object' }), execute }) },
    });
    const drained = (async () => {
      try { for await (const part of result.stream) started(part.type); } catch { /* cancelled */ }
    })();
    await vi.waitFor(() => expect(started).toHaveBeenCalled());
    upstream.enqueue({ type: 'tool-call', toolCallId: 'one', toolName: 'write', input: '{}' });
    await new Promise<void>(resolve => setImmediate(resolve));
    const complete = () => { try { upstream.enqueue(finish); } catch { /* already cancelled */ } };
    if (order === 'cancel first') caller.abort();
    complete();
    if (order === 'finish first') caller.abort();
    if (order === 'no cancel') upstream.close();
    await drained;
    await new Promise<void>(resolve => setTimeout(resolve, 20));
    expect(execute).toHaveBeenCalledTimes(order === 'no cancel' ? 1 : 0);
  });

  it('streams early text immediately but keeps executable calls in order until the finish', async () => {
    let source!: ReadableStreamDefaultController<LanguageModelV4StreamPart>;
    const model = markStreamOnlyModel(new MockLanguageModelV4({
      doStream: { stream: new ReadableStream({ start(out) { source = out; } }) },
    }));
    const core = await withPortableToolSchemas(model, '@ai-sdk/openai') as LanguageModelV4;
    const reader = (await core.doStream({ prompt: [] })).stream.getReader();
    const text = textChunks('intro')[2]!;
    source.enqueue(text);
    expect((await reader.read()).value).toEqual(text);
    const call = { type: 'tool-call', toolCallId: 'a', toolName: 'lookup', input: '{}' } as const;
    source.enqueue(call);
    source.enqueue(text);
    let released = false;
    const pending = reader.read().then(chunk => { released = true; return chunk; });
    await new Promise<void>(resolve => setImmediate(resolve));
    expect.soft(released).toBe(false);
    source.enqueue(finish);
    source.close();
    expect((await pending).value).toEqual(call);
    expect((await reader.read()).value).toEqual(text);
    expect((await reader.read()).value).toEqual(finish);
    expect((await reader.read()).done).toBe(true);
  });

  it('keeps start-only hosted ownership in the streamed model', async () => {
    const core = await withPortableToolSchemas(streamOnlyModel([
      { type: 'tool-input-start', id: 'h', toolName: 'host', providerExecuted: true },
      { type: 'tool-call', toolCallId: 'h', toolName: 'host', input: '{}' },
      finish,
    ]), '@ai-sdk/openai') as LanguageModelV4;
    const { stream } = await core.doStream({ prompt: [] });
    const parts = [];
    for await (const part of stream) parts.push(part);
    expect(parts[1]).toMatchObject({ type: 'tool-call', providerExecuted: true });
  });

  it('preserves provider-specific strings and late hosted ownership without leaking internal raw events', async () => {
    const core = await withPortableToolSchemas(streamOnlyModel([
      { type: 'raw', rawValue: { type: 'response.created' } },
      { type: 'tool-input-start', id: 'h', toolName: 'computer' },
      { type: 'tool-call', toolCallId: 'h', toolName: 'computer_use', input: '', providerExecuted: true },
      { type: 'tool-call', toolCallId: 'p', toolName: 'patch', input: '"hello"' },
      finish,
    ]), '@ai-sdk/openai') as LanguageModelV4;
    const { stream } = await core.doStream({ prompt: [], tools: [{ type: 'provider', id: 'openai.custom', name: 'patch', args: {} }] });
    const parts = [];
    for await (const part of stream) parts.push(part);
    expect(parts).toMatchObject([
      { type: 'tool-input-start', id: 'h' },
      { type: 'tool-call', providerExecuted: true },
      { type: 'tool-call', toolCallId: 'p', input: '"hello"' },
      finish,
    ]);
  });

  it('keeps requested raw frames for callers that ask for them', async () => {
    const raw = { type: 'raw', rawValue: { type: 'response.created' } } as const;
    const core = await withPortableToolSchemas(streamOnlyModel([raw, finish]), '@ai-sdk/openai') as LanguageModelV4;
    const { stream } = await core.doStream({ prompt: [], includeRawChunks: true });
    expect((await stream.getReader().read()).value).toEqual(raw);
  });

  it.each(['duplicate', 'blank-id', 'blank-name'])('rejects an ambiguous %s collected client tool', async kind => {
    const call = { type: 'tool-call', toolCallId: 'a', toolName: 'lookup', input: '{}' } as const;
    const core = await withPortableToolSchemas(streamOnlyModel([
      call, { ...call, toolCallId: kind === 'blank-id' ? ' ' : kind === 'duplicate' ? 'a' : 'b',
        toolName: kind === 'blank-name' ? ' ' : 'lookup' }, finish,
    ]), '@ai-sdk/openai') as LanguageModelV4;
    await expect(core.doGenerate({ prompt: [] })).rejects.toThrow();
  });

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
