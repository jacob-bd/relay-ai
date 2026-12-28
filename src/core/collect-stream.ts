import type {
  LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4GenerateResult,
  LanguageModelV4StreamPart as Part, LanguageModelV4StreamResult,
} from '@ai-sdk/provider';
import { isProviderTool, isToolInput, streamFinishError } from '../proxy-shared.js';

type OAuthCall = { model: LanguageModelV4; params: LanguageModelV4CallOptions };

// The SDK drops item status and maps incomplete responses with no reason
// to a successful stop. Read that evidence before exposing executable calls.
function incompleteToolFrame(frame: unknown): boolean {
  if (!isToolInput(frame)) return false;
  if (frame.type === 'response.incomplete' || frame.type === 'response.failed') return true;
  if (frame.type !== 'response.output_item.done' || !isToolInput(frame.item)) return false;
  const { type, status } = frame.item;
  return (type === 'function_call' || type === 'custom_tool_call') && status != null && status !== 'completed';
}

// The host SDK calls onInputAvailable as soon as it sees a tool-call and
// treats blank input as {}. Hold the first executable call and subsequent
// parts in order until its siblings and the turn have finished.
export async function streamOAuth({ model, params }: OAuthCall, attempt = new AbortController()) {
  const abortSignal = params.abortSignal ? AbortSignal.any([attempt.signal, params.abortSignal]) : attempt.signal;
  abortSignal.throwIfAborted();
  const result = await model.doStream({ ...params, abortSignal, includeRawChunks: params.includeRawChunks || !!params.tools?.length });
  const pending = new Map<string, string>();
  const completed = new Set<string>();
  const hosted = new Set<string>();
  const held: Part[] = [];
  let malformed = false;
  let incomplete = false;
  const stream = result.stream.pipeThrough(new TransformStream<Part, Part>({
    transform(part, out) {
      // A successful finish may already be queued when the host cancels.
      abortSignal.throwIfAborted();
      if (part.type === 'raw') {
        incomplete ||= incompleteToolFrame(part.rawValue);
        if (!params.includeRawChunks) return;
      }
      if (part.type === 'tool-input-start' && !isProviderTool(hosted, part.id, part)) {
        if (pending.has(part.id)) malformed = true;
        pending.set(part.id, part.toolName);
      } else if (part.type === 'tool-call') {
        const { toolCallId: id, toolName } = part;
        const name = pending.get(id);
        pending.delete(id);
        if (isProviderTool(hosted, id, part)) {
          part = { ...part, providerExecuted: true };
        } else {
          if (!id.trim() || !toolName.trim() || completed.has(id) || (name && name !== toolName)) malformed = true;
          completed.add(id);
          const custom = params.tools?.some(t => t.name === toolName && t.type === 'provider' && t.id === 'openai.custom');
          try {
            const input: unknown = JSON.parse(part.input);
            if (custom ? typeof input !== 'string' : !isToolInput(input)) malformed = true;
          } catch { malformed = true; }
        }
      }
      if (part.type === 'error' || part.type === 'finish') {
        const reason = part.type === 'finish' ? part.finishReason : undefined;
        const truncated = reason?.unified === 'length' || reason?.unified === 'content-filter';
        const complete = !incomplete && (reason?.unified === 'stop' || reason?.unified === 'tool-calls')
          && (!reason.raw || ['stop', 'tool_calls', 'function_call'].includes(reason.raw));
        const invalid = malformed || pending.size > 0 || (completed.size > 0 && !complete);
        for (const item of held) {
          if (!invalid || item.type !== 'tool-call' || item.providerExecuted) out.enqueue(item);
        }
        held.length = 0;
        if (part.type === 'error') {
          // A provider can send an error and keep the connection open.
          out.enqueue(part);
          out.terminate();
          attempt.abort();
          return;
        }
        if (invalid && !truncated) {
          out.enqueue({ type: 'error', error: new Error('Incomplete upstream tool call') });
          part = { ...part, finishReason: { unified: 'error', raw: reason?.raw } };
        }
        out.enqueue(part);
      } else if (held.length || (part.type === 'tool-call' && !part.providerExecuted)) {
        held.push(part);
      } else out.enqueue(part);
    },
  }), { signal: params.abortSignal });
  return { ...result, stream };
}

/** Collect a single V4 turn. The host SDK still owns tool execution and the step loop. */
export async function generateFromStream(
  parts: AsyncIterable<Part>, upstream?: LanguageModelV4StreamResult,
): Promise<LanguageModelV4GenerateResult> {
  const content: LanguageModelV4GenerateResult['content'] = [];
  type Block = Extract<typeof content[number], { type: 'text' | 'reasoning' }>;
  const active = { text: new Map<string, Block>(), reasoning: new Map<string, Block>() };
  let warnings: LanguageModelV4GenerateResult['warnings'] = [];
  const hosted = new Set<string>();
  let response: LanguageModelV4GenerateResult['response'] = upstream?.response;
  let finish: Extract<Part, { type: 'finish' }> | undefined;
  // Drain the coordinator fully so it records success. Only direct models expose upstream metadata.
  for await (const part of parts) {
    switch (part.type) {
      case 'stream-start': warnings = part.warnings; break;
      case 'response-metadata': {
        if (upstream) {
          const { type: _, ...metadata } = part;
          response = { ...response, ...metadata };
        }
        break;
      }
      case 'error':
        throw part.error instanceof Error ? part.error : new Error('Upstream stream failed', { cause: part.error });
      case 'text-start': case 'text-delta': case 'text-end':
      case 'reasoning-start': case 'reasoning-delta': case 'reasoning-end': {
        const type = part.type.startsWith('text-') ? 'text' : 'reasoning';
        const ending = part.type === 'text-end' || part.type === 'reasoning-end';
        const existing = active[type].get(part.id);
        if (!existing && ending && !part.providerMetadata) break;
        const block: Block = existing ?? { type, text: '' };
        if (!existing) {
          // Reserve the first position even when the provider omits the start or interleaves other parts.
          content.push(block);
          active[type].set(part.id, block);
        }
        if ('delta' in part) block.text += part.delta ?? '';
        if (part.providerMetadata) block.providerMetadata = part.providerMetadata;
        if (ending) active[type].delete(part.id);
        break;
      }
      case 'tool-result':
        if (!part.preliminary) content.push(part);
        break;
      case 'tool-input-start':
        if (part.providerExecuted) hosted.add(part.id);
        break;
      case 'tool-call':
        content.push(hosted.has(part.toolCallId) ? { ...part, providerExecuted: true } : part);
        break;
      case 'tool-approval-request': case 'custom':
      case 'file': case 'reasoning-file': case 'source':
        content.push(part);
        break;
      case 'finish': finish = part; break;
      default: break;
    }
  }
  if (!finish) throw new Error('Upstream stream ended without a finish');
  const { finishReason, usage, providerMetadata } = finish;
  const error = streamFinishError(finishReason.unified, finishReason.raw);
  if (error) throw new Error(error);
  return {
    content, finishReason, usage, warnings,
    ...(upstream?.request ? { request: upstream.request } : {}),
    ...(response ? { response } : {}),
    ...(providerMetadata ? { providerMetadata } : {}),
  };
}

/** ChatGPT OAuth accepts only streams, including when an external host calls generateText. */
export async function generateViaStream({ model, params }: OAuthCall) {
  const controller = new AbortController();
  let upstream: LanguageModelV4StreamResult | undefined;
  try {
    upstream = await streamOAuth({ model, params }, controller);
    // A cancel hook may wait for the transport to abort. Leave cancellation to the catch below.
    const result = await generateFromStream(upstream.stream.values({ preventCancel: true }), upstream);
    params.abortSignal?.throwIfAborted();
    return result;
  } catch (error) {
    // The SDK may keep draining a second branch of an error stream.
    controller.abort();
    void upstream?.stream.cancel().catch(() => {});
    params.abortSignal?.throwIfAborted();
    throw error;
  }
}
