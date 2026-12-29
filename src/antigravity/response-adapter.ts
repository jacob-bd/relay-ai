import { grabRoundTripSignature, isProviderTool, isToolInput, wrapToolInput, type FullStreamPart } from '../proxy-shared.js';

export type GeminiCall = { name: string; args: Record<string, unknown> };
/** Gemini rejects the next turn unless the client returns this signature beside the call. */
type GeminiCallPart = { functionCall: GeminiCall; thoughtSignature?: string };

export interface CloudCodeChunkOptions {
  text?: string;
  thought?: string;
  functionCall?: GeminiCall;
  thoughtSignature?: string;
  modelVersion: string;
  responseId: string;
  finishReason?: 'STOP' | 'MAX_TOKENS' | 'OTHER' | string;
  usage?: {
    promptTokens: number;
    completionTokens: number;
  };
}

/**
 * Some non-Gemini models stringify nested object/array values in tool-call
 * arguments instead of emitting real JSON — observed with Antigravity's generic
 * `call_mcp_tool` wrapper, whose `Arguments` field has no fixed schema (it has
 * to accept any MCP tool's parameters). Google's own Gemini reliably fills it
 * with a real object; third-party models often stringify it instead, which
 * Antigravity's MCP execution rejects. Un-stringify anything that's valid JSON
 * and parses to an object/array so Antigravity receives the shape it expects.
 */
export function normalizeFunctionCallArgs(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    if (typeof value === 'string') {
      try {
        const parsed = JSON.parse(value);
        if (parsed && typeof parsed === 'object') {
          out[key] = parsed;
          continue;
        }
      } catch { /* not JSON — keep as string */ }
    }
    out[key] = value;
  }
  return out;
}

/**
 * Map SDK finish reasons to Cloud Code format.
 */
export function mapFinishReason(reason: string): string {
  if (reason === 'stop' || reason === 'tool-calls') return 'STOP';
  if (reason === 'length') return 'MAX_TOKENS';
  if (reason === 'content-filter') return 'SAFETY';
  return 'OTHER';
}

type ToolPart = Pick<FullStreamPart, 'id' | 'toolCallId' | 'toolName' | 'input' | 'invalid' | 'delta' | 'providerExecuted' | 'providerMetadata'>;
export type GeminiPart = { text: string; thought?: true } | GeminiCallPart;

function googleSignature(part: ToolPart): string | undefined {
  return part.providerMetadata?.google ? grabRoundTripSignature(part as FullStreamPart) : undefined;
}

/** Both Gemini surfaces receive SDK v7 input fragments by id and completed
 * calls by toolCallId. Publish a batch only after a successful finish. */
export class GeminiToolCalls {
  private readonly inputs = new Map<string, { name?: string; json: string; signature?: string }>();
  private readonly hosted = new Set<string>();
  private readonly seen = new Set<string>();
  private readonly calls: GeminiCall[] = [];
  private readonly cutOff = new Set<GeminiCall>();
  private pending: GeminiPart[] = [];
  private invalid?: string;
  /** The client turned tools off, so a call the model makes anyway is dropped. */
  private readonly off: boolean;

  constructor(private readonly send?: (part: GeminiPart) => void, private readonly allowed?: ReadonlySet<string>) {
    this.off = allowed?.size === 0;
  }

  /** Stream the prefix immediately. Hold only prose following a completed
   * call, so its position survives the final batch validation. */
  text(text: string, thought = false) {
    if (!text) return;
    const last = this.pending.at(-1);
    if (last && 'text' in last && !!last.thought === thought) {
      last.text += text;
      return;
    }
    const part: GeminiPart = thought ? { text, thought: true } : { text };
    if (last) this.pending.push(part);
    else this.send?.(part);
  }

  flush(keep: (call: GeminiCall) => boolean = () => false) {
    const parts = this.pending;
    this.pending = [];
    for (const part of parts) {
      if ('text' in part || keep(part.functionCall)) this.send?.(part);
    }
  }

  start(part: ToolPart) {
    if (this.off) return;
    const id = part.id ?? part.toolCallId ?? '';
    if (isProviderTool(this.hosted, id, part)) return;
    const existing = this.inputs.get(id);
    if (existing) {
      if (existing.name && part.toolName && existing.name !== part.toolName) this.invalid = 'Conflicting tool names';
      existing.name ??= part.toolName;
      existing.signature ??= googleSignature(part);
    } else this.inputs.set(id, { name: part.toolName, json: '', signature: googleSignature(part) });
  }

  append(part: ToolPart) {
    if (this.off) return;
    const id = part.id ?? part.toolCallId ?? '';
    if (isProviderTool(this.hosted, id, part)) return;
    const buffer = this.inputs.get(id);
    if (buffer) buffer.json += part.delta ?? '';
    else this.invalid = 'Unmatched tool arguments';
  }

  complete(part: ToolPart) {
    if (this.off) return;
    const id = part.toolCallId ?? part.id ?? '';
    const buffer = this.inputs.get(id);
    this.inputs.delete(id);
    if (isProviderTool(this.hosted, id, part)) return;
    const name = part.toolName ?? buffer?.name;
    if (!name?.trim() || !id.trim() || this.seen.has(id) || (buffer?.name && buffer.name !== name)
        || (this.allowed && !this.allowed.has(name))) {
      this.invalid = 'Invalid or duplicate tool call';
      return;
    }
    this.seen.add(id);
    // Some providers put the actual input only in fragments, then send {}.
    let args = part.input;
    if (buffer?.json.trim() && (args === undefined || (isToolInput(args) && !Object.keys(args).length))) {
      try { args = JSON.parse(buffer.json); }
      catch { args = buffer.json; }
      args ??= {};
    }
    if (args == null) { this.invalid = 'Invalid tool arguments'; return; }
    const call = { name, args: wrapToolInput(args) };
    if (!isToolInput(args)) this.cutOff.add(call);
    this.calls.push(call);
    const thoughtSignature = googleSignature(part) ?? buffer?.signature;
    if (this.send) this.pending.push({ functionCall: call, ...(thoughtSignature ? { thoughtSignature } : {}) });
  }

  finish(reason: string) {
    // A reply that hit its limit may end in a cut-off call. Keep only the whole ones.
    if (reason === 'MAX_TOKENS' || reason === 'SAFETY') {
      const whole = (call: GeminiCall) => !this.cutOff.has(call);
      this.flush(whole);
      return this.calls.filter(whole);
    }
    if (this.invalid) throw new Error(this.invalid);
    if (this.inputs.size) throw new Error('Incomplete tool arguments');
    this.flush(() => true);
    return this.calls;
  }
}

/**
 * Format a text delta, function call, stop reason, and usage stats
 * into the Cloud Code SSE shape.
 */
export function formatCloudCodeChunk(opts: CloudCodeChunkOptions): Record<string, any> {
  const parts: any[] = [];

  if (opts.thought !== undefined && opts.thought !== '') {
    parts.push({ text: opts.thought, thought: true });
  }
  if (opts.text !== undefined && opts.text !== '') {
    parts.push({ text: opts.text });
  }
  if (opts.functionCall) {
    parts.push({
      functionCall: opts.functionCall,
      ...(opts.thoughtSignature ? { thoughtSignature: opts.thoughtSignature } : {}),
    });
  }
  if (parts.length === 0 && !opts.finishReason) {
    parts.push({ text: '' });
  }

  const candidate: Record<string, any> = {};

  if (parts.length > 0) {
    candidate.content = {
      role: 'model',
      parts,
    };
  }

  if (opts.finishReason) {
    candidate.finishReason = opts.finishReason;
  }

  const response: Record<string, any> = {
    candidates: [candidate],
    modelVersion: opts.modelVersion,
    responseId: opts.responseId,
  };

  if (opts.usage) {
    response.usageMetadata = {
      promptTokenCount: opts.usage.promptTokens,
      candidatesTokenCount: opts.usage.completionTokens,
      totalTokenCount: opts.usage.promptTokens + opts.usage.completionTokens,
    };
  }

  return {
    response,
    traceId: 'relay-trace',
    metadata: {},
  };
}
