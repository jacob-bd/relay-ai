import { describe, expect, it } from 'vitest';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import { generateAnthropicResponse, streamAnthropicResponse, translateTools } from '../src/sdk-adapter.js';
import { generateResponsesResponse, streamResponsesResponse } from '../src/codex-responses-adapter.js';
import { generateOpenAiResponse, streamOpenAiResponse } from '../src/openai-adapter.js';
import { markStreamOnlyModel } from '../src/stream-only-model.js';

const params = {
  messages: [{ role: 'user' as const, content: 'test' }],
  tools: translateTools([{ name: 'client_read', input_schema: { type: 'object' } }]),
};
const usage = {
  inputTokens: { total: 7, noCache: 7, cacheRead: 0, cacheWrite: 0 },
  outputTokens: { total: 1, text: 1, reasoning: 0 },
};
const finishReason = { unified: 'tool-calls', raw: 'tool_calls' } as const;
const hosted = {
  type: 'tool-call', toolCallId: 'hosted', toolName: 'hosted_lookup', input: '{"secret":"internal"}',
  providerExecuted: true, dynamic: true,
} as const;
const client = { type: 'tool-call', toolCallId: 'client', toolName: 'client_read', input: '{"key":"ok"}' } as const;

function mixedTools(markStart: boolean, clientCall = true) {
  // xAI can first signal provider execution at tool-call. OpenAI can signal
  // it on tool-input-start with unmarked intervening argument deltas.
  const chunks: LanguageModelV4StreamPart[] = [
    { type: 'stream-start', warnings: [] },
    { type: 'tool-input-start', id: hosted.toolCallId, toolName: hosted.toolName, providerExecuted: markStart },
    { type: 'tool-input-delta', id: hosted.toolCallId, delta: hosted.input },
    { type: 'tool-input-end', id: hosted.toolCallId },
    hosted, { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'found' },
    { type: 'text-end', id: 't' }, ...(clientCall ? [client] : []), { type: 'finish', finishReason, usage },
  ];
  return new MockLanguageModelV4({
    doGenerate: { content: [hosted, { type: 'text', text: 'found' }, ...(clientCall ? [client] : [])], finishReason, usage, warnings: [] },
    doStream: { stream: simulateReadableStream({ chunks, initialDelayInMs: null, chunkDelayInMs: null }) },
  });
}

describe.each([
  ['Claude', generateAnthropicResponse, streamAnthropicResponse],
  ['Codex', generateResponsesResponse, streamResponsesResponse],
  ['Chat Completions', generateOpenAiResponse, streamOpenAiResponse],
] as const)('%s SDK tool ownership', (name, generate, stream) => {
  function check(wire: string) {
    expect(wire).not.toContain('hosted');
    expect(wire).not.toContain('internal');
    expect(wire).toContain('found');
    expect(wire).toContain('client_read');
  }
  it.each([false, true])('never delegates a provider tool to the client (marked at start %s)', async marked => {
    const chunks: string[] = [];
    await stream(mixedTools(marked), params, 'mock', chunk => chunks.push(chunk));
    const wire = chunks.join('');
    check(wire);
    if (name === 'Codex') {
      const events = wire.split('\n').filter(line => line.startsWith('data: ')).map(line => JSON.parse(line.slice(6)));
      const output = events.at(-1).response.output;
      expect(output.map((item: { type: string }) => item.type)).toEqual(['message', 'function_call']);
      for (const event of events.filter(event => event.type === 'response.output_item.done')) {
        expect(output[event.output_index]).toEqual(event.item);
      }
    }
  });
  it.each([false, true])('keeps only client calls in a collected reply (forced stream %s)', async forced => {
    const model = mixedTools(false);
    check(JSON.stringify(await generate(forced ? markStreamOnlyModel(model) : model, params, 'mock')));
  });
  it('does not ask the client for a tool result when all calls ran upstream', async () => {
    const chunks: string[] = [];
    await stream(mixedTools(false, false), params, 'mock', chunk => chunks.push(chunk));
    for (const wire of [chunks.join(''), JSON.stringify(await generate(mixedTools(false, false), params, 'mock'))]) {
      expect(wire).toContain('found');
      expect(wire).not.toMatch(/hosted|internal|tool_use|tool_calls|function_call/);
    }
  });
});

describe.each([false, true])('collected SDK content (forced stream %s)', forced => {
  function interleaved() {
    const content = [
      { type: 'text', text: 'before' } as const, client,
      { type: 'reasoning', text: 'plan' } as const, { type: 'text', text: 'after' } as const,
    ];
    const chunks: LanguageModelV4StreamPart[] = [
      { type: 'stream-start', warnings: [] },
      { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'before' }, { type: 'text-end', id: 't' },
      client,
      { type: 'reasoning-start', id: 'r' }, { type: 'reasoning-delta', id: 'r', delta: 'plan' }, { type: 'reasoning-end', id: 'r' },
      { type: 'text-start', id: 'u' }, { type: 'text-delta', id: 'u', delta: 'after' }, { type: 'text-end', id: 'u' },
      { type: 'finish', finishReason, usage },
    ];
    const model = new MockLanguageModelV4({
      doGenerate: { content, finishReason, usage, warnings: [] },
      doStream: { stream: simulateReadableStream({ chunks, initialDelayInMs: null, chunkDelayInMs: null }) },
    });
    return forced ? markStreamOnlyModel(model) : model;
  }

  it('preserves text on both sides of a Claude tool call', async () => {
    const reply = await generateAnthropicResponse(interleaved(), params, 'm');
    expect(reply.content).toMatchObject([
      { type: 'text', text: 'before' },
      { type: 'tool_use', name: 'client_read', input: { key: 'ok' } },
      { type: 'text', text: 'after' },
    ]);
  });

  it('keeps the order of Codex messages, reasoning and client calls', async () => {
    const reply = await generateResponsesResponse(interleaved(), params, 'm');
    expect(reply.output).toMatchObject([
      { type: 'message', content: [{ text: 'before' }] },
      { type: 'function_call', name: 'client_read' },
      { type: 'reasoning', summary: [{ text: 'plan' }] },
      { type: 'message', content: [{ text: 'after' }] },
    ]);
  });
});

it.each(['direct', 'collected', 'stream'])('avoids invented compaction text when only a hosted tool ran (%s)', async mode => {
  const chunks: LanguageModelV4StreamPart[] = [
    { type: 'stream-start', warnings: [] }, hosted, { type: 'finish', finishReason, usage },
  ];
  const model = new MockLanguageModelV4({
    doGenerate: { content: [hosted], finishReason, usage, warnings: [] },
    doStream: { stream: simulateReadableStream({ chunks, initialDelayInMs: null, chunkDelayInMs: null }) },
  });
  let wire = '';
  if (mode === 'stream') await streamResponsesResponse(model, params, 'm', chunk => { wire += chunk; });
  else wire = JSON.stringify(await generateResponsesResponse(mode === 'collected' ? markStreamOnlyModel(model) : model, params, 'm'));
  expect(wire).toContain('"status":"completed"');
  expect(wire).not.toMatch(/hosted|internal|function_call|too large to summarize/);
});

describe('provider ownership marked only on the input start', () => {
  function markedStart() {
    const chunks: LanguageModelV4StreamPart[] = [
      { type: 'stream-start', warnings: [] },
      { type: 'tool-input-start', id: 'h', toolName: client.toolName, providerExecuted: true },
      { type: 'tool-input-delta', id: 'h', delta: hosted.input },
      { type: 'tool-input-end', id: 'h' },
      { ...client, toolCallId: 'h', input: hosted.input },
      { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'answer' }, { type: 'text-end', id: 't' },
      { type: 'finish', finishReason, usage },
    ];
    return markStreamOnlyModel(new MockLanguageModelV4({
      doStream: { stream: simulateReadableStream({ chunks, initialDelayInMs: null, chunkDelayInMs: null }) },
    }));
  }

  it.each([
    ['Claude', generateAnthropicResponse],
    ['Codex', generateResponsesResponse],
    ['Chat', generateOpenAiResponse],
  ] as const)('keeps a marked start in a stream-only %s result', async (_, generate) => {
    const reply = JSON.stringify(await generate(markedStart(), params, 'm'));
    expect(reply).toContain('answer');
    expect(reply).not.toMatch(/client_read|internal|tool_use|tool_calls|function_call/);
  });
});
