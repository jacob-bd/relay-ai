import { randomUUID } from 'node:crypto';
import { generateText, streamText } from 'ai';
import { streamFinishError } from './proxy-shared.js';

// Some upstreams reject non-streaming requests outright. ChatGPT login
// (chatgpt.com/backend-api/codex) answers {"detail":"Stream must be set to true"}
// with HTTP 400, so any generateText call on an openai-oauth model fails.
// provider-factory marks those models; non-streaming call sites use
// generateTextStreamingIfRequired() so they stream for marked models and keep
// calling generateText for everything else.

const streamOnlyModels = new WeakSet<object>();

/** Mark a model whose upstream only accepts streaming requests. Returns the model. */
export function markStreamOnlyModel<T>(model: T): T {
  if (typeof model === 'object' && model !== null) streamOnlyModels.add(model);
  return model;
}

export function isStreamOnlyModel(model: unknown): boolean {
  return typeof model === 'object' && model !== null && streamOnlyModels.has(model);
}

/**
 * Older implementations expose eager promises that reject independently on
 * abort. The current SDK uses getters instead. Reading one starts another
 * consumer of the response, even if nobody needs its value.
 */
function guardEagerStreamPromises(result: object): void {
  for (const key of ['text', 'toolCalls', 'toolResults', 'finishReason', 'usage', 'response']) {
    const field = Object.getOwnPropertyDescriptor(result, key);
    if (field && 'value' in field) Promise.resolve(field.value).catch(() => {});
  }
}

// The SDK keeps a second branch of the stream for result getters. Cancelling
// our iterator alone can leave the fetch open indefinitely. Abort the attempt
// before awaiting iterator cleanup, without cancelling the parent request.
export function openSdkStream(options: Parameters<typeof streamText>[0]) {
  const attempt = new AbortController();
  const abortSignal = options.abortSignal ? AbortSignal.any([options.abortSignal, attempt.signal]) : attempt.signal;
  // Adapters handle error events. The SDK default also dumps the raw
  // provider error (including response data) to the terminal.
  const result = streamText({ onError: () => {}, ...options, ...passToolChoice(options), abortSignal });
  guardEagerStreamPromises(result);
  return { result, stream: cancelOnReturn(repairToolCalls(result.stream), attempt) };
}

type ToolPart = { type: string; id?: string; toolCallId?: string; toolName?: string; input?: unknown };

/** Some servers send blank ids, reuse one id for two calls, or send `null` arguments.
 * The client answers each call by id, so every call needs its own. A blank or already
 * answered id cannot route input fragments; the completed call repeats their content. */
function toolCallRepair() {
  const calls = new Map<string, ToolPart>();
  return <T extends { type: string }>(value: T): T | undefined => {
    if (!value.type.startsWith('tool-')) return value;
    const part = value as T & ToolPart;
    if (part.type.startsWith('tool-input-')) return part.id === '' || calls.has(part.id ?? '') ? undefined : value;
    if (part.type !== 'tool-call' || typeof part.toolCallId !== 'string') return value;
    const previous = calls.get(part.toolCallId);
    if (previous && previous.toolName === part.toolName && JSON.stringify(previous.input) === JSON.stringify(part.input)) return undefined;
    const input = part.input === null || part.input === 'null' ? (part.input === null ? {} : '{}') : part.input;
    const toolCallId = !part.toolCallId.trim() || previous ? `call_${randomUUID().replaceAll('-', '')}` : part.toolCallId;
    calls.set(toolCallId, part);
    return toolCallId === part.toolCallId && input === part.input ? value : { ...value, toolCallId, input };
  };
}

function repairToolCalls<T extends { type: string }>(stream: AsyncIterable<T>): AsyncIterable<T> {
  return {
    [Symbol.asyncIterator]() {
      const iterator = stream[Symbol.asyncIterator]();
      const repair = toolCallRepair();
      return {
        async next() {
          for (;;) {
            const next = await iterator.next();
            if (next.done) return next;
            const value = repair(next.value);
            if (value) return { done: false as const, value };
          }
        },
        return: () => iterator.return?.() ?? Promise.resolve({ done: true as const, value: undefined }),
      };
    },
  };
}

/** generateText matches calls by id, so repair the reply before it loses one. */
function repairGeneratedCalls<T>(model: T): T {
  const source = model as { doGenerate?: (options: unknown) => PromiseLike<{ content: ToolPart[] }> } | string;
  if (typeof source !== 'object' || typeof source?.doGenerate !== 'function') return model;
  return new Proxy(source, {
    get(target, key) {
      const value = Reflect.get(target, key, target);
      if (key !== 'doGenerate') return typeof value === 'function' ? value.bind(target) : value;
      return async (options: unknown) => {
        const result = await target.doGenerate!(options);
        const repair = toolCallRepair();
        return { ...result, content: result.content.flatMap(part => repair(part) ?? []) };
      };
    },
  }) as T;
}

/** Claude and Bedrock SDKs drop the tool list for 'none', and Bedrock then drops earlier tool
 * results too. Send the list without a choice. The adapters already discard unwanted calls. */
function dropsToolsForNone(model: unknown): boolean {
  const provider = (model as { provider?: unknown } | undefined)?.provider;
  return typeof provider === 'string' && /anthropic|bedrock/i.test(provider);
}

/** Give the tool choice to the provider but not to the SDK, which since 7.1 fails the whole reply
 * when the model ignores it. The adapters drop unwanted calls and keep the text. */
function passToolChoice<M>({ model, toolChoice }: { model: M; toolChoice?: unknown }): { model: M; toolChoice?: undefined } {
  if (!toolChoice || toolChoice === 'auto' || typeof model !== 'object' || !model) return { model };
  if (toolChoice === 'none' && dropsToolsForNone(model)) return { model, toolChoice: undefined };
  const choice = typeof toolChoice === 'string' ? { type: toolChoice } : toolChoice;
  return {
    toolChoice: undefined,
    model: new Proxy(model, {
      get(target, key) {
        const value = Reflect.get(target, key, target);
        if (typeof value !== 'function') return value;
        if (key !== 'doGenerate' && key !== 'doStream') return value.bind(target);
        return (options: { tools?: unknown[] }) => value.call(target, options.tools?.length ? { ...options, toolChoice: choice } : options);
      },
    }),
  };
}

function cancelOnReturn<T>(stream: AsyncIterable<T>, attempt: AbortController): AsyncIterable<T> {
  return {
    [Symbol.asyncIterator]() {
      const iterator = stream[Symbol.asyncIterator]();
      return {
        next: () => iterator.next(),
        return() {
          attempt.abort();
          return iterator.return?.() ?? Promise.resolve({ done: true as const, value: undefined });
        },
      };
    },
  };
}

type GenerateTextArgs = Parameters<typeof generateText>[0];
type GenerateTextOutput = Awaited<ReturnType<typeof generateText>>;

/** The generateText result fields Relay's non-streaming call sites read. */
export type GeneratedText = Pick<
  GenerateTextOutput,
  'text' | 'reasoning' | 'reasoningText' | 'toolCalls' | 'finishReason' | 'usage'
> & Partial<Pick<GenerateTextOutput, 'content' | 'steps'>>;

function reasoningOutputText(reasoning: unknown): string {
  if (typeof reasoning === 'string') return reasoning;
  if (Array.isArray(reasoning)) {
    return reasoning.map(item => {
      if (typeof item === 'string') return item;
      if (item && typeof item === 'object' && 'text' in item) {
        return String((item as { text?: unknown }).text ?? '');
      }
      return '';
    }).filter(Boolean).join('');
  }
  if (reasoning && typeof reasoning === 'object' && 'text' in reasoning) {
    return String((reasoning as { text?: unknown }).text ?? '');
  }
  return '';
}

type ReplyPart = { type: 'text'; text: string } | { type: 'reasoning'; text: string } | GeneratedText['toolCalls'][number];

/** The convenience fields concatenate text across tool boundaries. Only
 * use them for older SDKs, or for multiple steps where .text intentionally
 * represents just the final step and .toolCalls covers every step. */
export function* generatedParts(result: GeneratedText): Generator<ReplyPart> {
  const content = result.steps && result.steps.length > 1 ? undefined : result.content;
  if (content?.length) {
    for (const part of content) {
      if (part.type === 'text' || part.type === 'reasoning' || part.type === 'tool-call') yield part;
    }
    return;
  }

  const reasoning = result.reasoningText ?? reasoningOutputText(result.reasoning);
  if (reasoning) yield { type: 'reasoning', text: reasoning };
  if (result.text != null) yield { type: 'text', text: result.text };
  for (const tc of result.toolCalls ?? []) yield { ...tc, type: 'tool-call' };
}

/**
 * generateText, except a stream-only model gets a real streamed request that is
 * collected into the same fields. Other models are unchanged.
 */
export async function generateTextStreamingIfRequired(args: GenerateTextArgs, forceStream = false): Promise<GeneratedText> {
  if (!forceStream && !isStreamOnlyModel(args.model)) {
    const passed = passToolChoice(args);
    return generateText({ ...args, ...passed, model: repairGeneratedCalls(passed.model) });
  }

  const attempt = new AbortController();
  const abortSignal = args.abortSignal ? AbortSignal.any([args.abortSignal, attempt.signal]) : attempt.signal;
  let firstStreamError: { error: unknown } | undefined;
  const hosted = new Set<string>();
  const result = streamText({
    ...(args as Parameters<typeof streamText>[0]),
    ...passToolChoice(args),
    abortSignal,
    onChunk: ({ chunk }) => {
      if (chunk.type === 'tool-input-start' && chunk.providerExecuted) hosted.add(chunk.id);
    },
    onError: event => {
      firstStreamError ??= event;
      attempt.abort();
    },
  });
  guardEagerStreamPromises(result);

  let collected: GeneratedText;
  try {
    // Each SDK getter starts a stream reader. Read the steps only once
    // and keep the top-level finish (including synthetic EOF) and usage.
    const stepResults = result.steps;
    if (stepResults) {
      const [steps, finishReason, usage] = await Promise.all([stepResults, result.finishReason, result.usage]);
      const last = steps.at(-1);
      if (!last) throw new Error('Upstream stream ended without a step');
      collected = {
        text: last.text, reasoningText: last.reasoningText, finishReason, usage,
        reasoning: last.content.filter(part => part.type === 'reasoning' || part.type === 'reasoning-file'),
        toolCalls: steps.flatMap(step => step.toolCalls),
        ...(steps.length === 1 ? { content: last.content } : {}),
      };
    } else {
      const [text, reasoning, reasoningText, toolCalls, finishReason, usage] = await Promise.all([
        result.text, result.reasoning, result.reasoningText, result.toolCalls, result.finishReason, result.usage,
      ]);
      collected = { text, reasoning, reasoningText, toolCalls, finishReason, usage };
    }
  } catch (error) {
    // The SDK can replace the upstream failure with NoOutputGeneratedError;
    // keep the original so the HTTP status and message survive.
    throw firstStreamError ? firstStreamError.error : error;
  }
  // A failed stream can still resolve its promises with empty values.
  if (firstStreamError) throw firstStreamError.error;
  const failure = streamFinishError(collected.finishReason, collected.finishReason === 'other' ? await result.rawFinishReason : undefined);
  if (failure) throw new Error(failure);
  // The SDK records only completed calls in step content. It does not
  // propagate ownership from the input start. Leave SDK objects untouched.
  if (hosted.size) {
    const mark = (tc: GeneratedText['toolCalls'][number]) =>
      hosted.has(tc.toolCallId) ? { ...tc, providerExecuted: true } : tc;
    return {
      ...collected,
      toolCalls: collected.toolCalls.map(mark),
      content: collected.content?.map(part => part.type === 'tool-call' ? mark(part) : part),
    };
  }
  return collected;
}
