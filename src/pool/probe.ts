import { openSdkStream } from '../stream-only-model.js';
import { isToolInput, streamFinishError } from '../proxy-shared.js';
import { tool, jsonSchema, type LanguageModel } from 'ai';
import { poolFailure, type PoolFailure } from './errors.js';

/** Test and pool-verify output budget. Reasoning models spend part of it before answering; 256 failed them. */
export const TEST_MAX_OUTPUT_TOKENS = 1024;

export function isValidProbeCall(part: {
  toolName: string; input: unknown; invalid?: boolean; providerExecuted?: boolean;
}): boolean {
  return !part.invalid && !part.providerExecuted && part.toolName === 'relay_pool_probe'
    && isToolInput(part.input) && part.input.value === 'ok' && Object.keys(part.input).length === 1;
}

export interface PoolProbeResult {
  text: 'passed' | 'failed';
  tools: 'passed' | 'failed';
  failure?: 'timeout' | 'truncated' | 'invalid-output' | 'provider';
  /** Sanitized classification of the provider error (never raw upstream text or headers). */
  poolFailure?: PoolFailure;
}
/** Explicit enrollment probe only. One bounded call, no tool execution or retry loop. */
export async function probePoolModel(
  model: LanguageModel,
  signal: AbortSignal,
  timeoutMs = 20_000,
  onError?: (error: unknown) => void,
): Promise<PoolProbeResult> {
  const result: PoolProbeResult = { text: 'failed', tools: 'failed' };
  const timeout = AbortSignal.timeout(timeoutMs);
  const call = async () => {
    const abortSignal = AbortSignal.any([signal, timeout]);
    abortSignal.throwIfAborted();
    const { stream } = openSdkStream({ model, abortSignal, maxRetries: 0, maxOutputTokens: TEST_MAX_OUTPUT_TOKENS,
      prompt: 'Call relay_pool_probe with value "ok". Do not perform any other action.',
      toolChoice: { type: 'tool' as const, toolName: 'relay_pool_probe' }, tools: {
        relay_pool_probe: tool({ description: 'Harmless enrollment capability probe; it is never executed.',
          inputSchema: jsonSchema<{ value: string }>({ type: 'object', properties: { value: { type: 'string', enum: ['ok'] } }, required: ['value'], additionalProperties: false }),
        }),
      },
    });
    let validTool: boolean | undefined;
    let finish = '';
    for await (const part of stream) {
      if (part.type === 'error') throw part.error;
      if (part.type === 'abort') throw new DOMException('Provider canceled the probe', 'AbortError');
      if (part.type === 'tool-input-start' && part.providerExecuted) validTool = false;
      if (part.type === 'tool-call') validTool = validTool !== false && isValidProbeCall(part);
      if (part.type === 'finish') {
        if (streamFinishError(part.finishReason, part.rawFinishReason)) throw new Error('invalid-finish');
        finish = part.finishReason;
      }
    }
    // The SDK can end normally after an abort event. An elapsed deadline is
    // transient, so verify --all must not remove an existing Ready receipt.
    abortSignal.throwIfAborted();
    if (!finish) throw new Error('missing-valid-finish');
    if (finish === 'length') return 'truncated' as const;
    return validTool && finish === 'tool-calls';
  };
  try {
    const outcome = await call();
    if (outcome !== true) return { ...result, failure: outcome === 'truncated' ? 'truncated' : 'invalid-output' };
    result.text = 'passed';
    result.tools = 'passed';
    return result;
  } catch (error) {
    if (signal.aborted) throw signal.reason;
    onError?.(error);
    const isTimeout = timeout.aborted || (error as { name?: string })?.name === 'TimeoutError';
    const classified = isTimeout ? { kind: 'transient' as const } : poolFailure(error);
    return {
      ...result,
      failure: isTimeout ? 'timeout' : 'provider',
      poolFailure: classified,
    };
  }
}

/** One bounded call per effort rung. Only observed success is recorded. */
export async function probePoolEffort(
  model: LanguageModel,
  providerOptions: Record<string, Record<string, unknown>>,
  signal: AbortSignal,
  timeoutMs = 20_000,
  onError?: (error: unknown) => void,
): Promise<boolean | 'canceled'> {
  const timeout = AbortSignal.timeout(timeoutMs);
  try {
    const abortSignal = AbortSignal.any([signal, timeout]);
    abortSignal.throwIfAborted();
    const { stream } = openSdkStream({
      model, abortSignal, maxRetries: 0, maxOutputTokens: 32,
      prompt: 'Reply with exactly OK.', providerOptions: providerOptions as never,
    });
    let text = '';
    let finish = '';
    for await (const part of stream) {
      if (part.type === 'error') throw part.error;
      if (part.type === 'abort') throw new DOMException('Provider canceled the effort check', 'AbortError');
      if (part.type === 'text-delta') text += part.text;
      if (part.type === 'finish') finish = part.finishReason;
    }
    return !abortSignal.aborted && finish === 'stop' && text.trim().length > 0;
  } catch (error) {
    onError?.(error);
    return !timeout.aborted && poolFailure(error).kind === 'canceled' ? 'canceled' : false;
  }
}
