// src/antigravity/cloudcode-to-anthropic.ts — Translate Cloud Code Assist SSE stream
// into Anthropic /v1/messages SSE format for the Claude Code client.

import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import type { ServerResponse } from 'node:http';
import { encodeToolUseId, isToolInput } from '../proxy-shared.js';

type JsonRecord = Record<string, unknown>;
type LogFn = (message: string | (() => string)) => void;

function writeEvent(res: ServerResponse, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

function parseCloudCodeChunk(line: string): JsonRecord | null {
  const text = line.startsWith('data:') ? line.slice(5).trim() : line.trim();
  if (!text || text === '[DONE]') return null;
  // Ignore SSE metadata and comments, but never silently skip a broken data event.
  if (!line.startsWith('data:') && !text.startsWith('{')) return null;
  let chunk: JsonRecord;
  try { chunk = JSON.parse(text) as JsonRecord; }
  catch { throw new Error('Invalid Cloud Code stream event'); }
  const error = (chunk?.error ?? (chunk?.response as JsonRecord | undefined)?.error) as JsonRecord | undefined;
  if (error) throw new Error(typeof error.message === 'string' ? error.message : 'Cloud Code stream failed');
  return chunk;
}

// Both client modes consume the same SSE transport. A provider can leave the
// socket open after its terminal event, so release the reader on early return.
async function* readCloudCodeChunks(body: ReadableStream<Uint8Array>, signal?: AbortSignal) {
  const reader = body.getReader();
  const cancel = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', cancel, { once: true });
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    while (true) {
      signal?.throwIfAborted();
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const lines = buffer.split('\n');
      buffer = done ? '' : lines.pop() ?? '';
      for (const line of lines) {
        signal?.throwIfAborted();
        const chunk = parseCloudCodeChunk(line);
        if (chunk) yield chunk;
      }
      if (done) return;
    }
  } finally {
    signal?.removeEventListener('abort', cancel);
    cancel();
    reader.releaseLock();
  }
}

function getCandidate(chunk: JsonRecord): JsonRecord | null {
  const resp = chunk.response as JsonRecord | undefined;
  if (!resp) return null;
  const candidates = resp.candidates as JsonRecord[] | undefined;
  return candidates?.[0] ?? null;
}

function getParts(candidate: JsonRecord): JsonRecord[] {
  const content = candidate.content as JsonRecord | undefined;
  const parts = content?.parts as JsonRecord[] | undefined;
  return parts ?? [];
}

function readFunctionCall(value: unknown) {
  if (!isToolInput(value) || typeof value.name !== 'string' || !value.name.trim()) {
    throw new Error('Invalid Cloud Code function call');
  }
  const args = value.args === undefined ? {} : value.args;
  if (!isToolInput(args)) throw new Error('Invalid Cloud Code function arguments');
  return { name: value.name, args };
}

function getFinishReason(candidate: JsonRecord): string | null {
  const r = candidate.finishReason;
  if (r == null) return null;
  if (typeof r !== 'string' || !r.trim()) throw new Error('Invalid Cloud Code finishReason');
  if (r === 'MALFORMED_FUNCTION_CALL' || r === 'UNEXPECTED_TOOL_CALL') throw new Error('Cloud Code failed: ' + r);
  return r;
}

function getUsage(chunk: JsonRecord): { input: number; output: number } | null {
  const resp = chunk.response as JsonRecord | undefined;
  const u = resp?.usageMetadata as JsonRecord | undefined;
  if (!u) return null;
  return {
    input: (u.promptTokenCount as number | undefined) ?? 0,
    output: (u.candidatesTokenCount as number | undefined) ?? 0,
  };
}

function partThoughtSignature(part: JsonRecord): string | undefined {
  const sig = part.thoughtSignature ?? part.thought_signature;
  if (typeof sig === 'string' && sig.length > 0) return sig;
  const fc = part.functionCall as JsonRecord | undefined;
  const nested = fc?.thoughtSignature ?? fc?.thought_signature;
  return typeof nested === 'string' && nested.length > 0 ? nested : undefined;
}

function mapStopReason(finishReason: string, hasTools: boolean): string {
  if (hasTools) {
    if (finishReason !== 'STOP') throw new Error('Incomplete Cloud Code tool call: ' + finishReason);
    return 'tool_use';
  }
  if (finishReason === 'STOP') return 'end_turn';
  if (finishReason === 'MAX_TOKENS') return 'max_tokens';
  if (finishReason === 'SAFETY') return 'stop_sequence';
  return 'end_turn';
}

function summarizeParts(parts: JsonRecord[]): string {
  let textParts = 0;
  let textChars = 0;
  let thoughtParts = 0;
  let thoughtChars = 0;
  let functionCalls = 0;
  for (const part of parts) {
    if (part.thought === true && typeof part.text === 'string') {
      thoughtParts++;
      thoughtChars += part.text.length;
    } else if (typeof part.text === 'string') {
      textParts++;
      textChars += part.text.length;
    } else if (part.functionCall && typeof part.functionCall === 'object') {
      functionCalls++;
    }
  }
  return `textParts=${textParts} textChars=${textChars} thoughtParts=${thoughtParts} thoughtChars=${thoughtChars} functionCalls=${functionCalls}`;
}

interface StreamState {
  messageId: string;
  model: string;
  blockIdx: number;
  textBlockOpen: boolean;
  pendingThoughtSignature?: string;
  toolCalls: Array<{ name: string; args: JsonRecord; signature?: string }>;
  usage: { input: number; output: number };
  emittedTextChars: number;
  suppressedThoughtChars: number;
}

function openTextBlock(res: ServerResponse, state: StreamState): void {
  writeEvent(res, 'content_block_start', {
    type: 'content_block_start',
    index: state.blockIdx,
    content_block: { type: 'text', text: '' },
  });
  state.textBlockOpen = true;
}

function closeBlock(res: ServerResponse, state: StreamState): void {
  writeEvent(res, 'content_block_stop', {
    type: 'content_block_stop',
    index: state.blockIdx,
  });
  state.blockIdx++;
  state.textBlockOpen = false;
}

/**
 * Stream a Cloud Code Assist SSE response to the client as Anthropic SSE.
 * Handles text and tool calls (tool calls are accumulated and emitted at finish).
 * Cloud Code thought text is intentionally not forwarded to Claude Code because it
 * can otherwise appear as assistant-visible reasoning.
 */
export async function streamCloudCodeToAnthropic(
  res: ServerResponse,
  upstreamRes: Response,
  model: string,
  signal: AbortSignal,
  log?: LogFn,
  toolsDisabled = false,
): Promise<void> {
  if (!upstreamRes.body) throw new Error('Cloud Code returned an empty stream');
  const state: StreamState = {
    messageId: `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`,
    model,
    blockIdx: 0,
    textBlockOpen: false,
    pendingThoughtSignature: undefined,
    toolCalls: [],
    usage: { input: 0, output: 0 },
    emittedTextChars: 0,
    suppressedThoughtChars: 0,
  };

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  writeEvent(res, 'message_start', {
    type: 'message_start',
    message: {
      id: state.messageId,
      type: 'message',
      role: 'assistant',
      content: [],
      model: state.model,
      stop_reason: null,
      stop_sequence: null,
      usage: { input_tokens: 0, output_tokens: 0 },
    },
  });
  writeEvent(res, 'ping', { type: 'ping' });

  for await (const chunk of readCloudCodeChunks(upstreamRes.body, signal)) {
    if (res.writableNeedDrain) await once(res, 'drain', { signal });
    const usage = getUsage(chunk);
    if (usage) state.usage = usage;

    const candidate = getCandidate(chunk);
    if (!candidate) continue;

    const parts = getParts(candidate);
    const finishReason = getFinishReason(candidate);

    for (const part of parts) {
      const signature = partThoughtSignature(part);
      if (signature) state.pendingThoughtSignature = signature;

      if (part.thought === true && typeof part.text === 'string') {
        state.suppressedThoughtChars += part.text.length;
        continue;
      } else if (typeof part.text === 'string' && part.text !== '') {
        // Text part
        if (!state.textBlockOpen) openTextBlock(res, state);
        state.emittedTextChars += part.text.length;
        writeEvent(res, 'content_block_delta', {
          type: 'content_block_delta',
          index: state.blockIdx,
          delta: { type: 'text_delta', text: part.text },
        });
      } else if (!toolsDisabled && part.functionCall !== undefined) {
        // Tool call — accumulate; emitted at finish
        state.toolCalls.push({
          ...readFunctionCall(part.functionCall),
          signature: signature ?? state.pendingThoughtSignature,
        });
        state.pendingThoughtSignature = undefined;
      }
    }

    if (finishReason) {
      const finalStopReason = mapStopReason(finishReason, state.toolCalls.length > 0);
      log?.(() => {
        const toolNames = state.toolCalls.map(tc => tc.name).filter(Boolean).join(',');
        return `cloud-code stream finish=${finishReason} mapped=${finalStopReason} ${summarizeParts(parts)} emittedTextChars=${state.emittedTextChars} suppressedThoughtChars=${state.suppressedThoughtChars} queuedToolCalls=${state.toolCalls.length} queuedToolNames=${toolNames || '-'} outputTokens=${state.usage.output}`;
      });

      // Close open text block
      if (state.textBlockOpen) {
        closeBlock(res, state);
      }

      // Emit accumulated tool use blocks
      for (const tc of state.toolCalls) {
        if (res.writableNeedDrain) await once(res, 'drain', { signal });
        const rawToolId = `toolu_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
        const toolId = encodeToolUseId(rawToolId, tc.signature);
        writeEvent(res, 'content_block_start', {
          type: 'content_block_start',
          index: state.blockIdx,
          content_block: { type: 'tool_use', id: toolId, name: tc.name, input: {} },
        });
        writeEvent(res, 'content_block_delta', {
          type: 'content_block_delta',
          index: state.blockIdx,
          delta: { type: 'input_json_delta', partial_json: JSON.stringify(tc.args) },
        });
        writeEvent(res, 'content_block_stop', {
          type: 'content_block_stop',
          index: state.blockIdx,
        });
        state.blockIdx++;
      }

      // If nothing was emitted yet (e.g. empty response), open and close a text block.
      if (state.blockIdx === 0) {
        openTextBlock(res, state);
        closeBlock(res, state);
      }

      writeEvent(res, 'message_delta', {
        type: 'message_delta',
        delta: { stop_reason: finalStopReason, stop_sequence: null },
        usage: { output_tokens: state.usage.output },
      });
      writeEvent(res, 'message_stop', { type: 'message_stop' });
      res.end();
      return;
    }
  }
  throw new Error('Cloud Code stream ended before finishReason');
}

/**
 * Generate a non-streaming Anthropic response from a fully accumulated Cloud Code response.
 * Used when the client did not request streaming.
 */
export async function collectCloudCodeToAnthropic(
  upstreamRes: Response,
  model: string,
  log?: LogFn,
  signal?: AbortSignal,
  toolsDisabled = false,
): Promise<JsonRecord> {
  if (!upstreamRes.body) throw new Error('Cloud Code returned an empty stream');
  const messageId = `msg_${randomUUID().replace(/-/g, '').slice(0, 24)}`;

  const content: JsonRecord[] = [];
  let stopReason: string | undefined;
  let inputTokens = 0;
  let outputTokens = 0;
  let pendingThoughtSignature: string | undefined;
  let suppressedThoughtChars = 0;

  for await (const chunk of readCloudCodeChunks(upstreamRes.body, signal)) {
    const usage = getUsage(chunk);
    if (usage) { inputTokens = usage.input; outputTokens = usage.output; }

    const candidate = getCandidate(chunk);
    if (!candidate) continue;

    for (const part of getParts(candidate)) {
      const signature = partThoughtSignature(part);
      if (signature) pendingThoughtSignature = signature;

      if (part.thought === true && typeof part.text === 'string') {
        suppressedThoughtChars += part.text.length;
        continue;
      } else if (typeof part.text === 'string' && part.text !== '') {
        const existing = content.find(b => b.type === 'text') as JsonRecord | undefined;
        if (existing) existing.text = (existing.text as string) + part.text;
        else content.push({ type: 'text', text: part.text });
      } else if (!toolsDisabled && part.functionCall !== undefined) {
        const fc = readFunctionCall(part.functionCall);
        const rawToolId = `toolu_${randomUUID().replace(/-/g, '').slice(0, 16)}`;
        content.push({
          type: 'tool_use',
          id: encodeToolUseId(rawToolId, signature ?? pendingThoughtSignature),
          name: fc.name,
          input: fc.args,
        });
        pendingThoughtSignature = undefined;
      }
    }

    const fr = getFinishReason(candidate);
    if (fr) {
      stopReason = mapStopReason(fr, content.some(b => b.type === 'tool_use'));
      log?.(() => {
        const toolNames = content
          .filter(b => b.type === 'tool_use')
          .map(b => String(b.name ?? ''))
          .filter(Boolean)
          .join(',');
        return `cloud-code collect finish=${fr} mapped=${stopReason} ${summarizeParts(getParts(candidate))} suppressedThoughtChars=${suppressedThoughtChars} contentBlocks=${content.length} toolNames=${toolNames || '-'} outputTokens=${outputTokens}`;
      });
      break;
    }
  }

  if (!stopReason) throw new Error('Cloud Code stream ended before finishReason');
  if (content.length === 0) content.push({ type: 'text', text: '' });

  return {
    id: messageId,
    type: 'message',
    role: 'assistant',
    content,
    model,
    stop_reason: stopReason,
    stop_sequence: null,
    usage: { input_tokens: inputTokens, output_tokens: outputTokens },
  };
}
