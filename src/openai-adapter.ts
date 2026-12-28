import { tool, jsonSchema } from 'ai';
import type { LanguageModel, ModelMessage } from 'ai';
import { isToolInput, isTruncated, parseToolArguments, isProviderTool, streamFinishError, withoutToolCalls, type FullStreamPart } from './proxy-shared.js';
import type { SdkCallParams } from './sdk-adapter.js';
import { formatUpstreamError } from './codex/upstream-error.js';
import { generateTextStreamingIfRequired, openSdkStream } from './stream-only-model.js';

// ── OpenAI request shapes ───────────────────────────────────────────────────

export interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content?: string | null | Array<any>;
  name?: string;
  tool_calls?: Array<{
    id: string;
    type: 'function';
    function: { name: string; arguments: string };
  }>;
  tool_call_id?: string;
}

export interface OpenAiRequest {
  model: string;
  messages: OpenAiMessage[];
  tools?: Array<{
    type: 'function';
    function: { name: string; description?: string; parameters?: Record<string, unknown> };
  }>;
  tool_choice?: 'auto' | 'none' | 'required' | { type: 'function'; function: { name: string } };
  temperature?: number;
  max_tokens?: number;
  max_completion_tokens?: number;
  stream?: boolean;
}

// ── Translation: OpenAI Request → SDK Call Params ───────────────────────────

export function translateOpenAiRequest(
  body: OpenAiRequest,
  requestHeaders?: Record<string, string>,
): SdkCallParams {
  // Keep the pre-scan as a fallback for results recorded before their call.
  const toolNameById = new Map<string, string>();
  for (const msg of body.messages) {
    if (msg.role === 'assistant' && msg.tool_calls) {
      for (const tc of msg.tool_calls) toolNameById.set(tc.id, tc.function.name);
    }
  }

  let system: string | undefined;
  const messages: ModelMessage[] = [];

  for (const msg of body.messages) {
    switch (msg.role) {
      case 'system':
        system = typeof msg.content === 'string' ? msg.content : undefined;
        break;

      case 'user':
        messages.push({ role: 'user', content: msg.content as any } as ModelMessage);
        break;

      case 'assistant': {
        const parts: any[] = [];
        // Some clients (e.g. Cursor) send assistant history turns with content as an array of
        // parts, same as user messages — not just a plain string. Extracting text only from the
        // string case silently dropped that text, leaving a message with empty content and no
        // tool_calls, which strict upstreams (Alibaba/qwen) reject as "content field is required".
        const assistantText = typeof msg.content === 'string'
          ? msg.content
          : Array.isArray(msg.content)
            ? msg.content.filter((p: any) => p?.type === 'text' && typeof p.text === 'string').map((p: any) => p.text).join('')
            : '';
        if (assistantText) {
          parts.push({ type: 'text', text: assistantText });
        }
        for (const tc of msg.tool_calls ?? []) {
          // A later turn may reuse the same ID for a different tool.
          toolNameById.set(tc.id, tc.function.name);
          parts.push({
            type: 'tool-call',
            toolCallId: tc.id,
            toolName: tc.function.name,
            input: parseToolArguments(tc.function.arguments),
          });
        }
        messages.push({ role: 'assistant', content: parts.length > 0 ? parts : '' } as ModelMessage);
        break;
      }

      case 'tool': {
        const resultPart = {
          type: 'tool-result',
          toolCallId: msg.tool_call_id ?? '',
          toolName: toolNameById.get(msg.tool_call_id ?? '') ?? 'unknown',
          output: {
            type: 'text',
            value: typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content ?? ''),
          },
        };
        const lastMsg = messages[messages.length - 1];
        if (lastMsg?.role === 'tool' && Array.isArray(lastMsg.content)) {
          lastMsg.content.push(resultPart as any);
        } else {
          messages.push({ role: 'tool', content: [resultPart] } as unknown as ModelMessage);
        }
        break;
      }
    }
  }

  let sdkToolChoice: SdkCallParams['toolChoice'];
  if (body.tool_choice === 'auto' || body.tool_choice === 'required' || body.tool_choice === 'none') {
    sdkToolChoice = body.tool_choice;
  } else if (typeof body.tool_choice === 'object' && body.tool_choice?.type === 'function') {
    sdkToolChoice = { type: 'tool', toolName: body.tool_choice.function.name };
  }

  let tools: SdkCallParams['tools'];
  if (sdkToolChoice !== 'none' && body.tools?.length) {
    tools = {} as any;
    for (const t of body.tools) {
      if (t.type === 'function' && t.function.name) {
        const schema = t.function.parameters ? jsonSchema(t.function.parameters) : undefined;
        (tools as any)[t.function.name] = tool({
          description: t.function.description ?? '',
          inputSchema: (schema ?? jsonSchema({ type: 'object', properties: {} })) as any,
        });
      }
    }
  }

  return {
    instructions: system,
    messages,
    tools,
    toolChoice: sdkToolChoice,
    temperature: body.temperature,
    maxOutputTokens: body.max_completion_tokens ?? body.max_tokens,
    headers: requestHeaders,
  };
}

// ── Translation: SDK Response → OpenAI JSON / SSE ───────────────────────────

/**
 * The Vercel AI SDK's finishReason values (LanguageModelV2FinishReason) use hyphens
 * ('tool-calls', 'content-filter') and include 'error' / 'other' / 'unknown', none of
 * which are valid OpenAI wire values. A strict OpenAI client (e.g. Cursor) that
 * validates finish_reason against the real enum ('stop' | 'length' | 'tool_calls' |
 * 'content_filter' | 'function_call') can reject or mishandle the response otherwise —
 * this reproduced as Cursor's "Empty provider response" on every tool-calling turn.
 */
interface SdkUsage {
  inputTokens?: number;
  promptTokens?: number;
  outputTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  inputTokenDetails?: { cacheReadTokens?: number; cacheWriteTokens?: number };
}

function toOpenAiUsage(usage: SdkUsage | undefined) {
  const prompt = usage?.inputTokens ?? usage?.promptTokens ?? 0;
  const completion = usage?.outputTokens ?? usage?.completionTokens ?? 0;
  return {
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: usage?.totalTokens ?? prompt + completion,
    ...(usage?.inputTokenDetails?.cacheReadTokens
      ? { prompt_tokens_details: { cached_tokens: usage.inputTokenDetails.cacheReadTokens } }
      : {}),
  };
}

function toOpenAiFinishReason(reason: string | undefined | null): string {
  switch (reason) {
    case 'tool-calls': return 'tool_calls';
    case 'content-filter': return 'content_filter';
    case 'length': return 'length';
    case 'stop': return 'stop';
    default: return 'stop'; // 'error' | 'other' | 'unknown' | undefined — no OpenAI equivalent
  }
}

type ChatTool = Pick<FullStreamPart, 'toolCallId' | 'toolName' | 'providerExecuted' | 'invalid' | 'input'> & { args?: unknown };

function formatChatTool(call: ChatTool, seen: Set<string>) {
  const { toolCallId: id, toolName: name } = call;
  // Older SDKs use .args. Never replace broken JSON with an empty command.
  const input = call.input === undefined ? call.args : call.input;
  if (!id?.trim() || seen.has(id) || !name?.trim() || input == null) {
    throw new Error('Invalid or incomplete tool call');
  }
  seen.add(id);
  return { id, type: 'function', function: { name, arguments: typeof input === 'string' ? input : JSON.stringify(input) } };
}

// A consolidated part can correct earlier partial arguments or identify a
// provider-executed tool. Some older SDKs only supply argument fragments.
class ChatToolBatch {
  private readonly pending = new Map<string, { name?: string; json: string; call?: ChatTool; invalid?: boolean }>();
  readonly hosted = new Set<string>();

  add(part: FullStreamPart & { argsTextDelta?: string }) {
    const id = (part.type === 'tool-call' ? part.toolCallId ?? part.id : part.id ?? part.toolCallId) ?? '';
    if (isProviderTool(this.hosted, id, part)) {
      this.pending.delete(id);
      return;
    }
    const entry = this.pending.get(id) ?? { json: '' };
    if (entry.name && part.toolName && entry.name !== part.toolName) entry.invalid = true;
    entry.name ??= part.toolName;
    if (part.type === 'tool-call') {
      if (entry.call) entry.invalid = true;
      entry.call = part;
    } else if (part.type.endsWith('-delta')) {
      entry.json += part.delta ?? part.text ?? part.argsTextDelta ?? '';
    }
    this.pending.set(id, entry);
  }

  finish(truncated: boolean) {
    const seen = new Set<string>();
    // A reply that hit its limit may end in a cut-off call. Keep only the whole ones.
    const entries = [...this.pending].filter(([, entry]) => !truncated || (!entry.invalid && isToolInput(entry.call?.input)));
    return entries.map(([id, entry]) => {
      if (entry.invalid) throw new Error('Conflicting tool calls');
      return formatChatTool(entry.call ?? {
        toolCallId: id, toolName: entry.name, input: JSON.parse(entry.json),
      }, seen);
    });
  }
}

export async function generateOpenAiResponse(
  model: LanguageModel,
  params: SdkCallParams,
  responseModelId: string,
) {
  const result: any = await generateTextStreamingIfRequired({ model, ...(params as any) });
  const message: Record<string, any> = { role: 'assistant', content: result.text || null };
  // Reasoning models can spend their entire turn on reasoning with little/no final text
  // (e.g. a very long system prompt leaves no budget for a visible answer). Surface it via
  // the widely-adopted reasoning_content field so the client sees something rather than an
  // effectively empty message — this reproduced live as Cursor's "Empty provider response".
  const reasoning = result.reasoningText ?? result.reasoning;
  // An empty array is truthy. Only add the field when there is reasoning to show,
  // or clients receive `reasoning_content: []` on every plain answer.
  const hasReasoning = typeof reasoning === 'string'
    ? reasoning.length > 0
    : Array.isArray(reasoning) ? reasoning.length > 0 : Boolean(reasoning);
  if (hasReasoning) message.reasoning_content = reasoning;

  let reason = toOpenAiFinishReason(result.finishReason);
  if (params.toolChoice === 'none') {
    if (reason === 'tool_calls') reason = 'stop';
  } else if (result.toolCalls?.length && result.finishReason !== 'error') {
    const seen = new Set<string>();
    const calls: ChatTool[] = result.toolCalls.filter((tc: ChatTool) =>
      !tc.providerExecuted && (!isTruncated(result.finishReason) || isToolInput(tc.input ?? tc.args)));
    if (calls.length) message.tool_calls = calls.map(tc => formatChatTool(tc, seen));
    else if (reason === 'tool_calls') reason = 'stop';
  }

  return {
    id: `chatcmpl-${Date.now()}`,
    object: 'chat.completion',
    created: Math.floor(Date.now() / 1000),
    model: responseModelId,
    choices: [{ index: 0, message, finish_reason: reason }],
    usage: toOpenAiUsage(result.usage),
  };
}

/** Chat Completions has no midstream error event, so show the message as text and finish. */
export function chatStreamError(message: string, write: (chunk: string) => void, base: object = { id: `chatcmpl-${Date.now()}`, object: 'chat.completion.chunk' }): void {
  const frame = (delta: object, finish_reason: string | null) =>
    write(`data: ${JSON.stringify({ ...base, choices: [{ index: 0, delta, finish_reason }] })}\n\n`);
  frame({ role: 'assistant', content: `\n\n[relay-ai upstream error: ${message}]` }, null);
  frame({}, 'stop');
  write('data: [DONE]\n\n');
}

export async function streamOpenAiResponse(
  model: LanguageModel,
  params: SdkCallParams,
  responseModelId: string,
  onChunk: (chunk: string) => void,
  log?: (msg: () => string) => void,
): Promise<void> {
  const { stream } = openSdkStream({ model, ...(params as any) });
  const baseData = {
    id: `chatcmpl-${Date.now()}`,
    object: 'chat.completion.chunk',
    created: Math.floor(Date.now() / 1000),
    model: responseModelId,
  };

  const send = (delta: Record<string, any>, finish_reason: string | null = null) =>
    onChunk(`data: ${JSON.stringify({ ...baseData, choices: [{ index: 0, delta, finish_reason }] })}\n\n`);

  const batch = new ChatToolBatch();
  const seenPartTypes = new Set<string>();
  let finishUsage: SdkUsage | undefined;
  let finished = false;

  // Chat Completions has no midstream error event. Preserve the visible
  // error message for Cursor instead of silently closing an empty response.
  const fail = (error: unknown) => {
    const errMsg = typeof error === 'string' ? error : formatUpstreamError(error);
    log?.(() => `openai stream error parts=[${[...seenPartTypes].join(',')}]: ${errMsg}`);
    log?.(() => {
      try {
        return `openai stream error raw: ${JSON.stringify(error, Object.getOwnPropertyNames(error ?? {})).slice(0, 3000)}`;
      } catch {
        return `openai stream error raw: (unserializable) ${String(error)}`;
      }
    });
    chatStreamError(errMsg, onChunk, baseData);
  };

  for await (const part of params.toolChoice === 'none' ? withoutToolCalls(stream) : stream) {
    const p = part as any;
    seenPartTypes.add(p.type);
    switch (p.type) {
      case 'text-delta':
        send({ role: 'assistant', content: p.textDelta ?? p.text ?? '' });
        break;
      case 'reasoning-delta':
        // See generateOpenAiResponse: forward reasoning so a reasoning-heavy turn with
        // little/no final text still produces visible content instead of appearing empty.
        send({ role: 'assistant', reasoning_content: p.text ?? p.delta ?? '' });
        break;
      case 'tool-input-start':
      case 'tool-call-streaming-start':
      case 'tool-input-delta':
      case 'tool-call-delta':
      case 'tool-call':
        batch.add(p);
        break;
      case 'error': return fail(p.error);
      case 'abort': return fail(p.reason || 'Upstream stream aborted');
      case 'finish': {
        const failure = streamFinishError(p.finishReason, p.rawFinishReason);
        if (failure) return fail(failure);
        let calls;
        try {
          calls = batch.finish(isTruncated(p.finishReason));
        } catch {
          return fail('Invalid or incomplete tool call');
        }
        for (const [index, call] of calls.entries()) {
          send({ role: 'assistant', tool_calls: [{ index, ...call }] });
        }
        finishUsage = p.totalUsage;
        log?.(() => `openai stream parts=[${[...seenPartTypes].join(',')}] toolCallChunks=${calls.length} finishReason=${p.finishReason}`);
        const hostedOnly = p.finishReason === 'tool-calls' && batch.hosted.size && !calls.length;
        send({}, hostedOnly ? 'stop' : toOpenAiFinishReason(p.finishReason));
        finished = true;
        break;
      }
    }
    if (finished) break;
  }
  if (!finished) return fail('Upstream stream ended without a finish event');

  if (finishUsage) {
    onChunk(`data: ${JSON.stringify({ ...baseData, choices: [], usage: toOpenAiUsage(finishUsage) })}\n\n`);
  }
  onChunk('data: [DONE]\n\n');
}
