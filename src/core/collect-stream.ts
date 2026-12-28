import type {
  LanguageModelV4, LanguageModelV4CallOptions, LanguageModelV4GenerateResult,
  LanguageModelV4StreamPart as Part, LanguageModelV4StreamResult,
} from '@ai-sdk/provider';
import { streamFinishError } from '../proxy-shared.js';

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
export async function generateViaStream({ model, params }: { model: LanguageModelV4; params: LanguageModelV4CallOptions }) {
  const controller = new AbortController();
  const abortSignal = params.abortSignal ? AbortSignal.any([controller.signal, params.abortSignal]) : controller.signal;
  abortSignal.throwIfAborted();
  let upstream: LanguageModelV4StreamResult | undefined;
  try {
    upstream = await model.doStream({ ...params, abortSignal });
    // A cancel hook may wait for the transport to abort. Leave cancellation to the catch below.
    const result = await generateFromStream(upstream.stream.values({ preventCancel: true }), upstream);
    abortSignal.throwIfAborted();
    return result;
  } catch (error) {
    // The SDK may keep draining a second branch of an error stream.
    controller.abort();
    void upstream?.stream.cancel().catch(() => {});
    params.abortSignal?.throwIfAborted();
    throw error;
  }
}
