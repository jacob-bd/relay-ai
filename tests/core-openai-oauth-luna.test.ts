// tests/core-openai-oauth-luna.test.ts — createRelayModel('openai-oauth::gpt-5.6-luna')
// consumed by the installed AI SDK streamText(), with a fake Responses-Lite WebSocket.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { generateText, isStepCount, streamText, tool } from 'ai';
import { z } from 'zod';

const ACCESS_CANARY = 'sk-canary-openai-oauth-zzz';
const ACCOUNT_CANARY = 'acct-chatgpt-canary';

const { fakeSockets } = vi.hoisted(() => ({ fakeSockets: [] as FakeWebSocket[] }));

class FakeWebSocket extends EventEmitter {
  url: string;
  options: { headers?: Record<string, string> };
  send = vi.fn();
  close = vi.fn();
  constructor(url: string, options: { headers?: Record<string, string> }) {
    super();
    this.url = url;
    this.options = options;
    fakeSockets.push(this);
  }
}

vi.mock('ws', () => ({ WebSocket: FakeWebSocket, default: FakeWebSocket }));

vi.mock('@napi-rs/keyring', () => ({
  Entry: class {
    constructor() { throw new Error('keyring unavailable in test'); }
  },
}));

const { refreshMock } = vi.hoisted(() => ({ refreshMock: vi.fn() }));
vi.mock('../src/oauth/refresh.js', async importOriginal => {
  const original = await importOriginal<typeof import('../src/oauth/refresh.js')>();
  return { ...original, refreshStoredOAuthCredential: refreshMock };
});

const { createRelayModel } = await import('../src/core/model.js');
const { isRelayCoreError } = await import('../src/core/errors.js');

function lastSocket(): FakeWebSocket {
  return fakeSockets[fakeSockets.length - 1]!;
}

function usageBlock() {
  return { input_tokens: 24, output_tokens: 6, output_tokens_details: { reasoning_tokens: 2 } };
}

/** Frames that match production: usage arrives, required SDK fields are missing. */
function productionLikeTextFrames(text: string) {
  return [
    { type: 'response.created', response: { id: 'resp_prod', created_at: 1, model: 'gpt-5.6-luna' } },
    { type: 'response.output_text.delta', delta: text },
    { type: 'response.completed', response: { usage: usageBlock(), service_tier: 'priority' } },
  ];
}

function sdkValidTextFrames(text: string) {
  return [
    { type: 'response.created', response: { id: 'resp_ok', created_at: 1, model: 'gpt-5.6-luna' } },
    { type: 'response.output_item.added', output_index: 0, item: { type: 'message', id: 'msg_1' } },
    { type: 'response.output_text.delta', item_id: 'msg_1', delta: text },
    { type: 'response.output_item.done', output_index: 0, item: { type: 'message', id: 'msg_1' } },
    { type: 'response.completed', response: { usage: usageBlock() } },
  ];
}

function completedOnlyTextFrames(text: string) {
  return [
    { type: 'response.created', response: { id: 'resp_buf', created_at: 1, model: 'gpt-5.6-luna' } },
    {
      type: 'response.completed',
      response: {
        usage: usageBlock(),
        output: [{
          type: 'message',
          id: 'msg_buf',
          role: 'assistant',
          content: [{ type: 'output_text', text }],
        }],
      },
    },
  ];
}

function productionLikeToolFrames() {
  return [
    { type: 'response.created', response: { id: 'resp_tool', created_at: 1, model: 'gpt-5.6-luna' } },
    {
      type: 'response.output_item.added',
      output_index: 0,
      item: { type: 'function_call', name: 'getWeather', call_id: 'call_weather' },
    },
    { type: 'response.function_call_arguments.delta', delta: '{"city":"NYC"}' },
    {
      type: 'response.completed',
      response: {
        usage: usageBlock(),
        output: [{
          type: 'function_call',
          id: 'fc_1',
          call_id: 'call_weather',
          name: 'getWeather',
          arguments: '{"city":"NYC"}',
        }],
      },
    },
  ];
}

/**
 * Synthetic fixture reproducing the reported production symptom — the exact
 * production frame bytes were never captured. `added` carries no `id` and no
 * `arguments`; the delta carries no `item_id`/`output_index`; `done` repeats
 * the same incomplete item with no `arguments` and no `status`; only
 * `response.completed.output` is authoritative.
 */
function incompleteToolFrames() {
  return [
    { type: 'response.created', response: { id: 'resp_tool_incomplete', created_at: 1, model: 'gpt-5.6-luna' } },
    {
      type: 'response.output_item.added',
      output_index: 0,
      item: { type: 'function_call', name: 'getWeather', call_id: 'call_weather' },
    },
    { type: 'response.function_call_arguments.delta', delta: '{"city":"NYC"}' },
    {
      type: 'response.output_item.done',
      output_index: 0,
      item: { type: 'function_call', name: 'getWeather', call_id: 'call_weather' },
    },
    {
      type: 'response.completed',
      response: {
        usage: usageBlock(),
        output: [{
          type: 'function_call',
          id: 'fc_upstream',
          call_id: 'call_weather',
          name: 'getWeather',
          status: 'completed',
          arguments: '{"city":"NYC"}',
        }],
      },
    },
  ];
}

/**
 * Same malformed sequence, but `response.completed` carries no authoritative
 * output — the accumulated argument deltas are the only possible source.
 */
function incompleteToolFramesWithoutRecovery() {
  return [
    { type: 'response.created', response: { id: 'resp_tool_no_recovery', created_at: 1, model: 'gpt-5.6-luna' } },
    {
      type: 'response.output_item.added',
      output_index: 0,
      item: { type: 'function_call', name: 'getWeather', call_id: 'call_weather' },
    },
    { type: 'response.function_call_arguments.delta', delta: '{"city":' },
    { type: 'response.function_call_arguments.delta', delta: '"NYC"}' },
    {
      type: 'response.output_item.done',
      output_index: 0,
      item: { type: 'function_call', name: 'getWeather', call_id: 'call_weather' },
    },
    { type: 'response.completed', response: { usage: usageBlock() } },
  ];
}

/** Two function calls, every frame incomplete, deltas carrying no identity at all. */
function incompleteMultiToolFrames() {
  return [
    { type: 'response.created', response: { id: 'resp_multi_incomplete', created_at: 1, model: 'gpt-5.6-luna' } },
    { type: 'response.output_item.added', output_index: 0, item: { type: 'function_call', name: 'alpha', call_id: 'call_a' } },
    { type: 'response.function_call_arguments.delta', delta: '{"n":1}' },
    { type: 'response.output_item.done', output_index: 0, item: { type: 'function_call', name: 'alpha', call_id: 'call_a' } },
    { type: 'response.output_item.added', output_index: 1, item: { type: 'function_call', name: 'beta', call_id: 'call_b' } },
    { type: 'response.function_call_arguments.delta', delta: '{"n":2}' },
    { type: 'response.output_item.done', output_index: 1, item: { type: 'function_call', name: 'beta', call_id: 'call_b' } },
    {
      type: 'response.completed',
      response: {
        usage: usageBlock(),
        output: [
          { type: 'function_call', id: 'fc_a', call_id: 'call_a', name: 'alpha', status: 'completed', arguments: '{"n":1}' },
          { type: 'function_call', id: 'fc_b', call_id: 'call_b', name: 'beta', status: 'completed', arguments: '{"n":2}' },
        ],
      },
    },
  ];
}

function sdkValidToolFrames() {
  return [
    { type: 'response.created', response: { id: 'resp_tool_ok', created_at: 1, model: 'gpt-5.6-luna' } },
    {
      type: 'response.output_item.added',
      output_index: 0,
      item: {
        type: 'function_call',
        id: 'fc_1',
        call_id: 'call_weather',
        name: 'getWeather',
        arguments: '',
      },
    },
    {
      type: 'response.function_call_arguments.delta',
      item_id: 'fc_1',
      output_index: 0,
      delta: '{"city":"NYC"}',
    },
    {
      type: 'response.output_item.done',
      output_index: 0,
      item: {
        type: 'function_call',
        id: 'fc_1',
        call_id: 'call_weather',
        name: 'getWeather',
        arguments: '{"city":"NYC"}',
        status: 'completed',
      },
    },
    { type: 'response.completed', response: { usage: usageBlock() } },
  ];
}

function weatherTools() {
  const execute = vi.fn(async ({ city }: { city?: string }) => city ?? 'unknown');
  const onInputAvailable = vi.fn();
  return { execute, onInputAvailable, tools: { getWeather: tool({ inputSchema: z.object({ city: z.string().optional() }), execute, onInputAvailable }) } };
}

function brokenBatch(kind: string) {
  const frames = sdkValidToolFrames();
  const first = frames.slice(0, -1);
  const last = frames.at(-1);
  const second = { type: 'function_call', id: 'fc_2', name: 'getWeather', call_id: 'call_2', arguments: '' };
  const added = { type: 'response.output_item.added', output_index: 1, item: second };
  const delta = { type: 'response.function_call_arguments.delta', output_index: 1, item_id: 'fc_2', delta: '{"city":' };
  const done = { type: 'response.output_item.done', output_index: 1, item: {
    ...second, status: 'completed', arguments: kind === 'blank' ? '' : '{"city":',
  } };
  const ready = { ...second, arguments: '{"city":"NYC"}' };
  if (kind === 'merged-id') return [...first,
    { ...added, item: { ...second, call_id: undefined } },
    { ...done, item: { ...ready, call_id: undefined } },
    { type: 'response.completed', response: { usage: usageBlock(), output: [{ ...ready, call_id: 'call_weather' }] } }];
  if (kind === 'split-id') return [frames[0],
    { ...done, item: { ...ready, call_id: undefined } },
    { ...done, item: { ...ready, id: undefined } },
    { type: 'response.completed', response: { usage: usageBlock(), output: [ready] } }];
  if (kind === 'anonymous-done') return [...first,
    { ...done, output_index: 0, item: { ...ready, id: undefined, call_id: undefined } }, last];
  if (kind === 'arguments-changed') return [...first, { type: 'response.function_call_arguments.done',
    output_index: 0, item_id: 'fc_1', arguments: '{"city":"LA"}' }, last];
  if (kind === 'failed-status') return [...first, added, { ...done, item: { ...ready, status: 'failed' } }, last];
  if (kind === 'truncated-item') return [...first, added, { ...done, item: { ...ready, status: 'incomplete' } },
    { type: 'response.incomplete', response: { usage: usageBlock(), incomplete_details: { reason: 'max_output_tokens' } } }];
  if (kind === 'deferred-incomplete') return [frames[0],
    { ...done, item: { ...ready, call_id: undefined, status: 'incomplete' } },
    { type: 'response.completed', response: { usage: usageBlock(), output: [ready] } }];
  if (kind === 'conflicting-id' || kind === 'conflicting-arguments' || kind === 'late-incomplete') {
    const item: Record<string, unknown> = { ...frames[3]!.item };
    if (kind === 'conflicting-id') item.call_id = 'different';
    if (kind === 'conflicting-arguments') item.arguments = '{"city":"LA"}';
    if (kind === 'late-incomplete') item.status = 'incomplete';
    return [...first, { type: 'response.completed', response: { usage: usageBlock(), output: [item] } }];
  }
  if (kind === 'no-reason') return [...first, { type: 'response.incomplete', response: { usage: usageBlock() } }];
  if (kind === 'renamed') return [...first, { ...added, item: { ...second, name: 'other' } },
    { ...done, item: { ...done.item, arguments: '{}' } }, last];
  if (kind === 'incomplete' || kind === 'null') return [...first, added, { ...done, item: { ...done.item,
    status: kind === 'incomplete' ? 'incomplete' : 'completed', arguments: kind === 'null' ? 'null' : '{}' } }, last];
  if (kind === 'added-only') return [...first, added, last];
  if (kind === 'unfinished') return [...first, added, delta, last];
  if (kind === 'partial') return [frames[0], added, delta, last];
  if (kind === 'error') return [...first, { type: 'error', error: { message: 'provider refused' } }];
  if (kind === 'truncated' || kind === 'unknown') return [...first, {
    type: 'response.incomplete', response: { usage: usageBlock(), incomplete_details: { reason: kind === 'unknown' ? 'unexpected_limit' : 'max_output_tokens' } },
  }];
  return [...first, added, done, last];
}

describe('createRelayModel openai-oauth Luna via streamText', () => {
  let home: string;
  let prevHome: string | undefined;

  beforeEach(() => {
    fakeSockets.length = 0;
    home = mkdtempSync(join(tmpdir(), 'relay-core-luna-'));
    prevHome = process.env.RELAY_AI_HOME;
    process.env.RELAY_AI_HOME = home;
    refreshMock.mockReset();
    writeFileSync(join(home, 'providers.json'), JSON.stringify({
      schemaVersion: 1,
      providers: [{
        id: 'openai-oauth',
        templateId: 'openai',
        name: 'OpenAI (ChatGPT)',
        enabled: true,
        authRef: 'keyring:oauth:provider:openai-oauth',
        authType: 'oauth',
        api: { npm: '@ai-sdk/openai', url: 'https://api.openai.com/v1' },
        modelsCache: {
          fetchedAt: '2026-08-13T00:00:00Z',
          models: [
            {
              id: 'gpt-5.6-luna', name: 'GPT-5.6 Luna', upstreamModelId: 'gpt-5.6-luna',
              modelFormat: 'openai', reasoning: true, useResponsesLite: true, preferWebSockets: true,
            },
            {
              id: 'gpt-5.6-sol', name: 'GPT-5.6 Sol', upstreamModelId: 'gpt-5.6-sol',
              modelFormat: 'openai', reasoning: true,
            },
            {
              id: 'text-only-model', name: 'Text Only', upstreamModelId: 'text-only-model',
              modelFormat: 'openai', reasoning: false,
            },
          ],
        },
        addedAt: '2026-08-13T00:00:00Z',
      }],
    }));
    writeFileSync(join(home, 'secrets.json'), JSON.stringify({
      version: 1,
      accounts: {
        'oauth:provider:openai-oauth': JSON.stringify({
          type: 'oauth',
          access: ACCESS_CANARY,
          refresh: 'refresh-openai',
          expires: Date.now() + 3_600_000,
          accountId: ACCOUNT_CANARY,
        }),
      },
    }));
  });

  afterEach(() => {
    if (prevHome === undefined) delete process.env.RELAY_AI_HOME;
    else process.env.RELAY_AI_HOME = prevHome;
    rmSync(home, { recursive: true, force: true });
  });

  async function runLuna(
    frames: unknown[],
    extra: Pick<Parameters<typeof streamText>[0], 'tools' | 'providerOptions' | 'stopWhen'> & { prompt?: string } = {},
    coreOptions: Omit<Parameters<typeof createRelayModel>[1] & object, 'onDebug'> = {},
  ) {
    const debugLines: string[] = [];
    const model = await createRelayModel('openai-oauth::gpt-5.6-luna', {
      ...coreOptions,
      onDebug: msg => { debugLines.push(msg); },
    });
    if (typeof model === 'string') throw new Error('Expected a Core model');
    expect(model.provider).toContain('openai');
    const errors: unknown[] = [];
    const result = streamText({
      model,
      prompt: 'hey',
      maxRetries: 0,
      onError: ({ error }) => { errors.push(error); },
      ...extra,
    });
    const textPromise = result.text;
    await vi.waitFor(() => expect(fakeSockets.length).toBe(1));
    const socket = lastSocket();
    socket.emit('open');
    for (const frame of frames) {
      socket.emit('message', Buffer.from(JSON.stringify(frame)));
    }
    let text = '';
    try {
      text = await textPromise;
    } catch (err) {
      errors.push(err);
    }
    let finishReason: unknown;
    let usage: unknown;
    let toolCalls: unknown[] = [];
    try {
      finishReason = await result.finishReason;
      usage = await result.usage;
      toolCalls = (await result.steps).flatMap(step => step.toolCalls);
    } catch (err) {
      errors.push(err);
    }
    const snapshot = JSON.stringify({
      text,
      finishReason,
      usage,
      toolCalls,
      errors: errors.map(err => err instanceof Error ? err.message : String(err)),
      debug: debugLines,
    });
    expect(snapshot).not.toContain(ACCESS_CANARY);
    expect(snapshot).not.toContain(ACCOUNT_CANARY);
    expect(debugLines.join('\n')).not.toContain('hey');
    return { text, result, socket, errors, snapshot, debugLines, toolCalls, usage };
  }

  it('does not treat usage-only completed frames as success when text deltas lack SDK fields', async () => {
    const { text, result, socket } = await runLuna(productionLikeTextFrames('hello-luna'));
    expect(socket.send).toHaveBeenCalled();
    const sent = JSON.parse(socket.send.mock.calls[0]![0] as string);
    expect(sent.type).toBe('response.create');
    expect(sent.model).toBe('gpt-5.6-luna');
    expect(sent.store).toBe(false);
    const usage = await result.usage;
    expect((usage.inputTokens ?? 0) + (usage.outputTokens ?? 0)).toBeGreaterThan(0);
    expect(text).toBe('hello-luna');
  });

  it('maps Alef xhigh reasoning onto the outbound Responses-Lite request', async () => {
    const { text, socket } = await runLuna(productionLikeTextFrames('xhigh-ok'), {
      prompt: 'hey',
      providerOptions: { openai: { reasoningEffort: 'xhigh' } },
    });
    const sent = JSON.parse(socket.send.mock.calls[0]![0] as string);
    expect(sent.reasoning).toMatchObject({ effort: 'xhigh', context: 'all_turns' });
    expect(text).toBe('xhigh-ok');
  });

  // The contract Alef actually uses: a provider-neutral level handed to Core,
  // with the OpenAI-specific request shape resolved inside Relay Core.
  it('turns a Core reasoning level of xhigh into the Responses-Lite request shape', async () => {
    const { text, socket } = await runLuna(
      productionLikeTextFrames('core-xhigh-ok'),
      { prompt: 'hey' },
      { reasoning: 'xhigh' },
    );
    const sent = JSON.parse(socket.send.mock.calls[0]![0] as string);
    expect(sent.reasoning.effort).toBe('xhigh');
    expect(sent.reasoning.context).toBe('all_turns');
    expect(text).toBe('core-xhigh-ok');
  });

  it.each(['low', 'medium', 'high', 'xhigh'] as const)(
    'passes Core reasoning level %s through without collapsing it',
    async level => {
      const { socket } = await runLuna(
        productionLikeTextFrames('ok'),
        { prompt: 'hey' },
        { reasoning: level },
      );
      const sent = JSON.parse(socket.send.mock.calls[0]![0] as string);
      expect(sent.reasoning.effort).toBe(level);
    },
  );

  it('stays backward compatible when no reasoning level is given', async () => {
    const { socket } = await runLuna(productionLikeTextFrames('ok'));
    const sent = JSON.parse(socket.send.mock.calls[0]![0] as string);
    expect(sent.reasoning.effort).toBeUndefined();
    // The transport-owned Responses-Lite field is still applied.
    expect(sent.reasoning.context).toBe('all_turns');
  });

  it('lets a per-call providerOptions override win over the Core reasoning level', async () => {
    const { socket } = await runLuna(
      productionLikeTextFrames('ok'),
      { prompt: 'hey', providerOptions: { openai: { reasoningEffort: 'low' } } },
      { reasoning: 'xhigh' },
    );
    const sent = JSON.parse(socket.send.mock.calls[0]![0] as string);
    expect(sent.reasoning.effort).toBe('low');
  });

  it('fails clearly rather than misrepresenting an unsupported reasoning level', async () => {
    let caught: unknown;
    try {
      await createRelayModel('openai-oauth::gpt-5.6-luna', {
        reasoning: 'banana' as never,
      });
    } catch (err) {
      caught = err;
    }
    expect(isRelayCoreError(caught)).toBe(true);
    expect((caught as { code: string }).code).toBe('UNSUPPORTED_REASONING_LEVEL');
    expect((caught as Error).message).toContain('banana');
    expect(JSON.stringify(caught)).not.toContain(ACCESS_CANARY);
  });

  it('fails clearly when the route cannot control reasoning at all', async () => {
    let caught: unknown;
    try {
      await createRelayModel('openai-oauth::text-only-model', { reasoning: 'high' });
    } catch (err) {
      caught = err;
    }
    expect(isRelayCoreError(caught)).toBe(true);
    expect((caught as { code: string }).code).toBe('UNSUPPORTED_REASONING_LEVEL');
    expect(JSON.stringify(caught)).not.toContain(ACCESS_CANARY);
  });

  it('does not fabricate assistant text from usage-only completed frames', async () => {
    const { text } = await runLuna([
      { type: 'response.created', response: { id: 'resp_empty', created_at: 1, model: 'gpt-5.6-luna' } },
      { type: 'response.completed', response: { usage: usageBlock() } },
    ]);
    expect(text).toBe('');
  });

  it('emits text from a fully SDK-valid Responses stream', async () => {
    const { text } = await runLuna(sdkValidTextFrames('sdk-valid-text'));
    expect(text).toBe('sdk-valid-text');
  });

  it('recovers assistant text buffered only on response.completed', async () => {
    const { text } = await runLuna(completedOnlyTextFrames('buffered-final'));
    expect(text).toBe('buffered-final');
  });

  it.each(['usage', 'echo', 'shift', 'shift-closed', 'repeat', 'suffix'])(
    'keeps an anonymous answer after progress exactly once (%s)', async mode => {
      const progress = { type: 'message', id: 'first', text: 'progress' };
      const answer = { type: 'message', id: 'late', text: mode === 'repeat' ? 'progress' : 'answer' };
      const shifted = mode.startsWith('shift');
      const output = mode === 'usage' ? [] : shifted ? [answer] : [progress, answer];
      const frames: unknown[] = [sdkValidTextFrames('')[0],
        { type: 'response.output_item.done', output_index: 0, item: progress },
        { type: 'response.output_text.delta', output_index: shifted ? 1 : undefined,
          delta: mode === 'suffix' ? 'ans' : answer.text }];
      if (mode === 'shift-closed') frames.push({ type: 'response.output_item.done', output_index: 1,
        item: { type: 'message', text: answer.text } });
      frames.push({ type: 'response.completed', response: { output, usage: usageBlock() } });
      const { errors, text, result } = await runLuna(frames);
      expect(errors).toEqual([]);
      expect.soft(text).toBe(progress.text + answer.text);
      expect((await result.steps).flatMap(step => step.content).filter(part => part.type === 'text')
        .map(part => part.text)).toEqual([progress.text, answer.text]);
    });

  it.each(['buffered', 'progress', 'no-id', 'empty', 'partial', 'repeated', 'done'])(
    'preserves each assistant message once with %s frames', async mode => {
      const first = mode === 'repeated' ? 'answer' : 'progress';
      const message = (id: string, text: string) => ({ type: 'message', id, content: [{ type: 'output_text', text }] });
      const items = [message('progress', first), message('final', 'answer')];
      const frames: unknown[] = [sdkValidTextFrames('')[0]];
      if (mode === 'done') {
        frames.push({ type: 'response.output_item.done', output_index: 0, item: items[0] });
        items.shift();
      } else if (mode !== 'buffered') {
        frames.push({ type: 'response.output_text.delta', output_index: 0, item_id: mode === 'no-id' ? undefined : 'progress',
          delta: mode === 'empty' ? '' : mode === 'partial' ? 'pro' : first });
      }
      frames.push({ type: 'response.completed', response: { usage: usageBlock(), output: items } });
      const { text, errors, result } = await runLuna(frames);
      expect.soft(errors).toEqual([]);
      expect.soft(text).toBe(first + 'answer');
      expect((await result.steps).flatMap(step => step.content).filter(part => part.type === 'text')
        .map(part => part.text)).toEqual([first, 'answer']);
    });

  it('recovers a final answer after a completed progress message for generateText', async () => {
    const model = await createRelayModel('openai-oauth::gpt-5.6-luna');
    const reply = generateText({ model, prompt: 'test', maxRetries: 0 });
    void reply.catch(() => {});
    await vi.waitFor(() => expect(fakeSockets).toHaveLength(1));
    const socket = lastSocket();
    socket.emit('open');
    for (const frame of [...sdkValidTextFrames('progress').slice(0, -1), completedOnlyTextFrames('answer').at(-1)]) {
      socket.emit('message', Buffer.from(JSON.stringify(frame)));
    }
    expect((await reply).text).toBe('progressanswer');
  });

  it.each(['anonymous', 'empty-done', 'partial-done'])('reconciles a final snapshot after %s', async stage => {
    const id = stage === 'anonymous' ? undefined : 'item';
    const message = { type: 'message', id };
    const { text, errors } = await runLuna([
      sdkValidTextFrames('')[0],
      { type: 'response.output_item.added', output_index: 0, item: message },
      { type: 'response.output_text.delta', item_id: id, delta: stage === 'anonymous' ? 'answer' : 'a' },
      { type: 'response.output_item.done', output_index: 0, item: { ...message, text: stage === 'partial-done' ? 'ans' : undefined } },
      { type: 'response.completed', response: { usage: usageBlock(), output: [{ ...message, text: 'answer' }] } },
    ]);
    expect(errors).toEqual([]);
    expect(text).toBe('answer');
  });

  it.each(['text', 'tool'])('collects an authenticated WebSocket %s turn for external generateText', async kind => {
    const model = await createRelayModel('openai-oauth::gpt-5.6-luna', { reasoning: 'high', sessionId: 'one' });
    const result = generateText({
      model, prompt: 'weather?', maxRetries: 0,
      tools: { getWeather: tool({ inputSchema: z.object({ city: z.string() }) }) },
    });
    // A JSON-only consumer can reject as soon as it sees an SSE frame.
    void result.catch(() => {});
    await vi.waitFor(() => expect(fakeSockets).toHaveLength(1));
    const socket = lastSocket();
    socket.emit('open');
    for (const frame of kind === 'tool' ? productionLikeToolFrames() : productionLikeTextFrames('hello')) {
      socket.emit('message', Buffer.from(JSON.stringify(frame)));
    }
    const reply = await result;
    expect(JSON.parse(socket.send.mock.calls[0]![0])).toMatchObject({ stream: true, reasoning: { effort: 'high' } });
    expect(reply.usage).toMatchObject({ inputTokens: 24, outputTokens: 6 });
    if (kind === 'text') {
      expect(reply.text).toBe('hello');
      expect(reply.response.id).toBe('resp_prod');
    } else {
      expect(reply.toolCalls).toMatchObject([{ toolName: 'getWeather', toolCallId: 'call_weather', input: { city: 'NYC' } }]);
    }
  });

  it('maps a Responses-Lite function call into an AI SDK tool call', async () => {
    const { result } = await runLuna(productionLikeToolFrames(), {
      prompt: 'weather?',
      stopWhen: isStepCount(1),
      tools: {
        getWeather: tool({
          description: 'Get weather',
          inputSchema: z.object({ city: z.string() }),
        }),
      },
    });
    const toolCalls = (await result.steps).flatMap(step => step.toolCalls);
    expect(toolCalls).toHaveLength(1);
    expect(toolCalls[0]).toMatchObject({
      toolName: 'getWeather',
      toolCallId: 'call_weather',
      input: { city: 'NYC' },
    });
  });

  it('completes a tool call when added, delta and done frames are all incomplete', async () => {
    const { result, toolCalls } = await runLuna(incompleteToolFrames(), {
      prompt: 'weather?',
      stopWhen: isStepCount(1),
      tools: {
        getWeather: tool({
          description: 'Get weather',
          inputSchema: z.object({ city: z.string() }),
        }),
      },
    });
    expect(toolCalls).toHaveLength(1);
    expect(toolCalls[0]).toMatchObject({
      toolName: 'getWeather',
      toolCallId: 'call_weather',
      input: { city: 'NYC' },
    });
    // No fabricated empty-argument call, and no duplicate from the recovery path.
    const raw = (await result.steps).flatMap(step => step.content)
      .filter(part => part.type === 'tool-call');
    expect(raw).toHaveLength(1);
    expect(JSON.stringify(raw[0]!.input)).not.toBe('""');
  });

  it('completes a tool call from accumulated deltas when completed carries no output', async () => {
    const { toolCalls } = await runLuna(incompleteToolFramesWithoutRecovery(), {
      prompt: 'weather?',
      stopWhen: isStepCount(1),
      tools: {
        getWeather: tool({
          description: 'Get weather',
          inputSchema: z.object({ city: z.string() }),
        }),
      },
    });
    expect(toolCalls).toHaveLength(1);
    expect(toolCalls[0]).toMatchObject({
      toolName: 'getWeather',
      toolCallId: 'call_weather',
      input: { city: 'NYC' },
    });
  });

  it('keeps two incomplete tool calls from leaking identity or arguments into each other', async () => {
    const { toolCalls } = await runLuna(incompleteMultiToolFrames(), {
      prompt: 'multi',
      stopWhen: isStepCount(1),
      tools: {
        alpha: tool({ description: 'A', inputSchema: z.object({ n: z.number() }) }),
        beta: tool({ description: 'B', inputSchema: z.object({ n: z.number() }) }),
      },
    });
    expect(toolCalls.map(call => [
      (call as { toolName: string }).toolName,
      (call as { toolCallId: string }).toolCallId,
      (call as { input: unknown }).input,
    ])).toEqual([
      ['alpha', 'call_a', { n: 1 }],
      ['beta', 'call_b', { n: 2 }],
    ]);
  });

  it('keeps multiple tool-call boundaries intact on a valid stream', async () => {
    const frames = [
      { type: 'response.created', response: { id: 'resp_multi', created_at: 1, model: 'gpt-5.6-luna' } },
      {
        type: 'response.output_item.added',
        output_index: 0,
        item: { type: 'function_call', id: 'fc_a', call_id: 'call_a', name: 'alpha', arguments: '' },
      },
      { type: 'response.function_call_arguments.delta', item_id: 'fc_a', output_index: 0, delta: '{"n":1}' },
      {
        type: 'response.output_item.done',
        output_index: 0,
        item: { type: 'function_call', id: 'fc_a', call_id: 'call_a', name: 'alpha', arguments: '{"n":1}', status: 'completed' },
      },
      {
        type: 'response.output_item.added',
        output_index: 1,
        item: { type: 'function_call', id: 'fc_b', call_id: 'call_b', name: 'beta', arguments: '' },
      },
      { type: 'response.function_call_arguments.delta', item_id: 'fc_b', output_index: 1, delta: '{"n":2}' },
      {
        type: 'response.output_item.done',
        output_index: 1,
        item: { type: 'function_call', id: 'fc_b', call_id: 'call_b', name: 'beta', arguments: '{"n":2}', status: 'completed' },
      },
      { type: 'response.completed', response: { usage: usageBlock() } },
    ];
    const { result } = await runLuna(frames, {
      prompt: 'multi',
      stopWhen: isStepCount(1),
      tools: {
        alpha: tool({ description: 'A', inputSchema: z.object({ n: z.number() }) }),
        beta: tool({ description: 'B', inputSchema: z.object({ n: z.number() }) }),
      },
    });
    const toolCalls = (await result.steps).flatMap(step => step.toolCalls);
    expect(toolCalls.map(call => [call.toolName, call.toolCallId, call.input])).toEqual([
      ['alpha', 'call_a', { n: 1 }],
      ['beta', 'call_b', { n: 2 }],
    ]);
  });

  it('propagates provider errors without leaking credentials', async () => {
    const { errors, snapshot } = await runLuna([
      { type: 'error', error: { message: 'upstream refused' } },
    ]);
    expect(errors.length).toBeGreaterThan(0);
    expect(errors.join(' ') + snapshot).toMatch(/upstream refused|error/i);
    expect(snapshot).not.toContain(ACCESS_CANARY);
    expect(lastSocket().close).toHaveBeenCalled();
  });

  for (const api of ['streamText', 'generateText']) {
    it.each(['late-id', 'late-item', 'blank', 'partial', 'arguments-done', 'sparse', 'status-on-added', 'same-input',
      'shifted-id', 'shifted-item'])(
      api + ' executes one recovered weather call with %s', async mode => {
        const { execute, onInputAvailable, tools } = weatherTools();
        const call = { type: 'function_call', name: 'getWeather', call_id: 'call_weather' };
        const item = mode === 'late-id' || mode === 'shifted-id' ? { ...call, call_id: undefined } : call;
        const index = mode.startsWith('shifted') ? 1 : 0;
        const args = '{"city":"NYC"}';
        const frames: unknown[] = [productionLikeToolFrames()[0],
          { type: 'response.output_item.added', output_index: index,
            item: mode === 'status-on-added' ? { ...item, status: 'in_progress' } : item }];
        if (mode === 'arguments-done') frames.push({ type: 'response.function_call_arguments.done',
          item_id: 'real-id', output_index: 0, arguments: args });
        else if (mode !== 'blank') frames.push({ type: 'response.function_call_arguments.delta',
          delta: mode === 'partial' ? '{"city":' : args });
        frames.push({ type: 'response.output_item.done', output_index: index,
          item: { ...item, arguments: mode === 'blank' ? '' : undefined } });
        frames.push({ type: 'response.completed', response: { usage: usageBlock(),
          output: mode === 'arguments-done' ? [] : [{ ...call, id: 'real-id', arguments: mode === 'same-input' ? '{ "city": "NYC" }' : args,
            call_id: mode === 'late-item' || mode === 'shifted-item' || mode === 'sparse' ? undefined : call.call_id,
            name: mode === 'sparse' ? undefined : call.name }] } });
        if (api === 'streamText') {
          const { errors, toolCalls } = await runLuna(frames, { tools, stopWhen: isStepCount(1) });
          expect.soft(errors).toEqual([]);
          expect.soft(toolCalls).toMatchObject([{ toolCallId: call.call_id, input: { city: 'NYC' } }]);
        } else {
          const model = await createRelayModel('openai-oauth::gpt-5.6-luna');
          const reply = generateText({ model, tools, prompt: 'weather?', maxRetries: 0, stopWhen: isStepCount(1) });
          void reply.catch(() => {});
          await vi.waitFor(() => expect(fakeSockets).toHaveLength(1));
          const socket = lastSocket();
          socket.emit('open');
          for (const frame of frames) socket.emit('message', Buffer.from(JSON.stringify(frame)));
          expect((await reply).toolCalls).toMatchObject([{ toolCallId: call.call_id, input: { city: 'NYC' } }]);
        }
        expect(onInputAvailable).toHaveBeenCalledOnce();
        expect(execute.mock.calls.map(([input]) => input)).toEqual([{ city: 'NYC' }]);
      });

    it.each(['incomplete', 'no-reason', 'null', 'renamed', 'added-only', 'unfinished', 'partial', 'malformed', 'blank', 'unknown', 'error', 'truncated',
      'conflicting-id', 'conflicting-arguments', 'late-incomplete', 'merged-id', 'split-id', 'anonymous-done',
      'arguments-changed', 'failed-status', 'deferred-incomplete', 'truncated-item'])(
      api + ' never executes any member of a broken WS batch (%s)', async kind => {
        const { tools, execute, onInputAvailable } = weatherTools();
        const frames = brokenBatch(kind);
        if (api === 'streamText') {
          const { errors, result } = await runLuna(frames, { tools, stopWhen: isStepCount(1) });
          if (kind === 'truncated' || kind === 'truncated-item') expect(await result.finishReason).toBe('length');
          else expect.soft(errors.length).toBeGreaterThan(0);
        } else {
          const model = await createRelayModel('openai-oauth::gpt-5.6-luna');
          const reply = generateText({ model, tools, prompt: 'weather?', maxRetries: 0, stopWhen: isStepCount(1) });
          void reply.catch(() => {});
          await vi.waitFor(() => expect(fakeSockets).toHaveLength(1));
          const socket = lastSocket();
          socket.emit('open');
          for (const frame of frames) socket.emit('message', Buffer.from(JSON.stringify(frame)));
          if (kind === 'truncated' || kind === 'truncated-item') expect((await reply).finishReason).toBe('length');
          else await expect.soft(reply).rejects.toThrow();
        }
        expect.soft(onInputAvailable).not.toHaveBeenCalled();
        expect(execute).not.toHaveBeenCalled();
      });
  }

  it('forwards AbortSignal by closing the socket', async () => {
    const abort = new AbortController();
    const model = await createRelayModel('openai-oauth::gpt-5.6-luna');
    const pending = streamText({ model, prompt: 'hey', maxRetries: 0, abortSignal: abort.signal }).text;
    await vi.waitFor(() => expect(fakeSockets.length).toBe(1));
    abort.abort();
    await Promise.resolve(pending).catch(() => undefined);
    expect(lastSocket().close).toHaveBeenCalled();
  });
});

describe('createRelayModel openai-oauth Sol HTTP control', () => {
  let home: string;
  let prevHome: string | undefined;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    fakeSockets.length = 0;
    home = mkdtempSync(join(tmpdir(), 'relay-core-sol-'));
    prevHome = process.env.RELAY_AI_HOME;
    process.env.RELAY_AI_HOME = home;
    writeFileSync(join(home, 'providers.json'), JSON.stringify({
      schemaVersion: 1,
      providers: [{
        id: 'openai-oauth',
        templateId: 'openai',
        name: 'OpenAI (ChatGPT)',
        enabled: true,
        authRef: 'keyring:oauth:provider:openai-oauth',
        authType: 'oauth',
        api: { npm: '@ai-sdk/openai', url: 'https://api.openai.com/v1' },
        modelsCache: {
          fetchedAt: '2026-08-13T00:00:00Z',
          models: [{
            id: 'gpt-5.6-sol', name: 'GPT-5.6 Sol', upstreamModelId: 'gpt-5.6-sol',
            modelFormat: 'openai', reasoning: true,
          }],
        },
        addedAt: '2026-08-13T00:00:00Z',
      }],
    }));
    writeFileSync(join(home, 'secrets.json'), JSON.stringify({
      version: 1,
      accounts: {
        'oauth:provider:openai-oauth': JSON.stringify({
          type: 'oauth',
          access: ACCESS_CANARY,
          refresh: 'refresh-openai',
          expires: Date.now() + 3_600_000,
          accountId: ACCOUNT_CANARY,
        }),
      },
    }));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (prevHome === undefined) delete process.env.RELAY_AI_HOME;
    else process.env.RELAY_AI_HOME = prevHome;
    rmSync(home, { recursive: true, force: true });
  });

  it('uses the ordinary HTTP Responses path and still emits text', async () => {
    const fetchMock = vi.fn(async (_input: unknown) => {
      const sse = [
        `data: ${JSON.stringify({ type: 'response.created', response: { id: 'resp_sol', created_at: 1, model: 'gpt-5.6-sol' } })}`,
        `data: ${JSON.stringify({ type: 'response.output_item.added', output_index: 0, item: { type: 'message', id: 'msg_sol' } })}`,
        `data: ${JSON.stringify({ type: 'response.output_text.delta', item_id: 'msg_sol', delta: 'sol-ok' })}`,
        `data: ${JSON.stringify({ type: 'response.output_item.done', output_index: 0, item: { type: 'message', id: 'msg_sol' } })}`,
        `data: ${JSON.stringify({ type: 'response.completed', response: { usage: { input_tokens: 3, output_tokens: 2 } } })}`,
      ].join('\n\n') + '\n\n';
      return new Response(sse, { status: 200, headers: { 'Content-Type': 'text/event-stream' } });
    });
    globalThis.fetch = fetchMock as typeof fetch;
    const model = await createRelayModel('openai-oauth::gpt-5.6-sol');
    const text = await streamText({ model, prompt: 'hey', maxRetries: 0 }).text;
    expect(text).toBe('sol-ok');
    expect(fetchMock).toHaveBeenCalled();
    const url = String(fetchMock.mock.calls[0]![0]);
    expect(url).toContain('/responses');
    expect(url).not.toContain('wss://');
    expect(fakeSockets).toHaveLength(0);
  });

  for (const api of ['streamText', 'generateText']) {
    it.each(['incomplete', 'no-reason', 'null', 'renamed', 'added-only', 'unfinished', 'partial', 'malformed', 'blank', 'unknown', 'truncated', 'valid'])(
      api + ' requires complete OAuth HTTP tools before execution (%s)', async kind => {
        const frames = kind === 'valid' ? sdkValidToolFrames() : brokenBatch(kind);
        globalThis.fetch = vi.fn(async () => new Response(frames.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join(''),
          { headers: { 'content-type': 'text/event-stream' } }));
        const model = await createRelayModel('openai-oauth::gpt-5.6-sol');
        const { tools, execute, onInputAvailable } = weatherTools();
        const options = { model, tools, prompt: 'weather?', maxRetries: 0, stopWhen: isStepCount(1) };
        const errors: unknown[] = [];
        const result = api === 'generateText' ? generateText(options).then(r => r.finishReason)
          : streamText({ ...options, onError: e => { errors.push(e.error); } }).finishReason;
        const finish = await Promise.resolve(result).catch(e => { errors.push(e); });
        if (kind === 'valid') {
          expect(errors).toEqual([]);
          expect(execute).toHaveBeenCalledOnce();
          expect(execute.mock.calls[0][0]).toEqual({ city: 'NYC' });
        } else {
          if (kind === 'truncated') expect(finish).toBe('length');
          else expect.soft(errors.length).toBeGreaterThan(0);
          expect.soft(onInputAvailable).not.toHaveBeenCalled();
          expect(execute).not.toHaveBeenCalled();
        }
      });
  }

  it('settles streamText and aborts the request if an HTTP error follows a call without EOF', async () => {
    const caller = new AbortController();
    let attempt: AbortSignal | null | undefined;
    let canceled = false;
    const errors: unknown[] = [];
    const { tools, execute, onInputAvailable } = weatherTools();
    globalThis.fetch = vi.fn(async (_input, init?: RequestInit) => {
      attempt = init?.signal;
      return new Response(new ReadableStream({
        start(out) {
          const events = [...sdkValidToolFrames().slice(0, -1),
            { type: 'error', code: 'failed', message: 'upstream error', param: null, sequence_number: 5 }];
          out.enqueue(new TextEncoder().encode(events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('')));
          attempt?.addEventListener('abort', () => out.error(attempt!.reason), { once: true });
        },
        cancel() { canceled = true; },
      }), { headers: { 'content-type': 'text/event-stream' } });
    });
    const model = await createRelayModel('openai-oauth::gpt-5.6-sol');
    const timer = setTimeout(() => caller.abort(), 750);
    try {
      const request = streamText({ model, prompt: 'test', tools, abortSignal: caller.signal, maxRetries: 0,
        onError: e => { errors.push(e.error); } });
      await Promise.resolve(request.finishReason).catch(() => {});
      expect(errors.length).toBeGreaterThan(0);
      expect.soft(caller.signal.aborted).toBe(false);
      expect(attempt?.aborted || canceled).toBe(true);
      expect(execute).not.toHaveBeenCalled();
      expect(onInputAvailable).not.toHaveBeenCalled();
    } finally { clearTimeout(timer); }
  });

  it.each(['complete', 'truncated', 'error', 'abort'])('handles OAuth HTTP stream outcome %s in external generateText', async mode => {
    const controller = new AbortController();
    let requestSignal: AbortSignal | null | undefined;
    const mock = vi.fn(async (_input: unknown, init?: RequestInit) => {
      requestSignal = init?.signal;
      if (!JSON.parse(String(init?.body)).stream) {
        return Response.json({ detail: 'Stream must be set to true' }, { status: 400 });
      }
      const events: unknown[] = sdkValidTextFrames('answer');
      if (mode !== 'complete') events.pop();
      if (mode === 'error') events.push({ type: 'error', code: 'failed', message: 'upstream error', param: null, sequence_number: 3 });
      const body = new ReadableStream<Uint8Array>({
        start(out) {
          out.enqueue(new TextEncoder().encode(events.map(e => 'data: ' + JSON.stringify(e) + '\n\n').join('')));
          if (mode === 'error' || mode === 'abort') {
            requestSignal?.addEventListener('abort', () => out.error(requestSignal!.reason), { once: true });
            if (mode === 'abort') queueMicrotask(() => controller.abort());
          } else out.close();
        },
      });
      return new Response(body, { headers: { 'content-type': 'text/event-stream', 'x-test': 'received' } });
    });
    globalThis.fetch = mock;
    const model = await createRelayModel('openai-oauth::gpt-5.6-sol');
    const result = generateText({ model, prompt: 'hey', maxRetries: 0, abortSignal: controller.signal });
    if (mode === 'complete') {
      const reply = await result;
      expect(reply.text).toBe('answer');
      expect(reply.response.id).toBe('resp_ok');
      expect(reply.response.headers?.['x-test']).toBe('received');
      expect(reply.usage.inputTokens).toBe(24);
    } else if (mode === 'abort') {
      await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    } else {
      await expect(result).rejects.toThrow();
      expect(requestSignal?.aborted).toBe(true);
      expect(controller.signal.aborted).toBe(false);
    }
    expect(mock).toHaveBeenCalledOnce();
    expect(JSON.parse(String(mock.mock.calls[0]![1]!.body)).stream).toBe(true);
    expect(fakeSockets).toHaveLength(0);
  });
});
