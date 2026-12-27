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
  const result = streamText({ onError: () => {}, ...options, abortSignal });
  guardEagerStreamPromises(result);
  return { result, stream: cancelOnReturn(result.stream, attempt) };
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
>;

/**
 * generateText, except a stream-only model gets a real streamed request that is
 * collected into the same fields. Other models are unchanged.
 */
export async function generateTextStreamingIfRequired(args: GenerateTextArgs, forceStream = false): Promise<GeneratedText> {
  if (!forceStream && !isStreamOnlyModel(args.model)) return generateText(args);

  const attempt = new AbortController();
  const abortSignal = args.abortSignal ? AbortSignal.any([args.abortSignal, attempt.signal]) : attempt.signal;
  let firstStreamError: { error: unknown } | undefined;
  const result = streamText({
    ...(args as Parameters<typeof streamText>[0]),
    abortSignal,
    onError: event => {
      firstStreamError ??= event;
      attempt.abort();
    },
  });
  guardEagerStreamPromises(result);

  let collected: GeneratedText;
  try {
    const [text, reasoning, reasoningText, toolCalls, finishReason, usage] = await Promise.all([
      result.text,
      result.reasoning,
      result.reasoningText,
      result.toolCalls,
      result.finishReason,
      result.usage,
    ]);
    collected = { text, reasoning, reasoningText, toolCalls, finishReason, usage } as GeneratedText;
  } catch (error) {
    // The SDK can replace the upstream failure with NoOutputGeneratedError;
    // keep the original so the HTTP status and message survive.
    throw firstStreamError ? firstStreamError.error : error;
  }
  // A failed stream can still resolve its promises with empty values.
  if (firstStreamError) throw firstStreamError.error;
  const failure = streamFinishError(collected.finishReason, collected.finishReason === 'other' ? await result.rawFinishReason : undefined);
  if (failure) throw new Error(failure);
  return collected;
}
