// Shared helpers for Anthropic ↔ upstream translation proxies.

export type FullStreamPart = {
  type: string;
  id?: string;
  text?: string;
  delta?: string;
  toolName?: string;
  toolCallId?: string;
  /** Allocate an opaque pool id only after the entire tool batch is validated. */
  getToolUseId?: () => string;
  input?: unknown;
  invalid?: boolean;
  providerExecuted?: boolean;
  finishReason?: string;
  rawFinishReason?: string;
  totalUsage?: {
    inputTokens?: number;
    outputTokens?: number;
    inputTokenDetails?: {
      noCacheTokens?: number;
      cacheReadTokens?: number;
      cacheWriteTokens?: number;
    };
  };
  providerMetadata?: {
    google?: { thoughtSignature?: string; thought_signature?: string };
    openai?: { reasoningEncryptedContent?: string | null };
  };
  error?: unknown;
  reason?: string;
};

// The SDK can return truncated JSON as a string on an invalid call. Object.entries
// would turn it into a dictionary of character offsets. Check this instead of
// `invalid`, which the SDK also sets when a model names a tool outside the request.
// The client must receive that call: it answers "no such tool" and the model recovers.
export function isToolInput(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

/** Arguments the model got wrong. Claude and Gemini only accept an object, so wrap the
 * text: the client refuses it, tells the model, and the model corrects itself. */
export function wrapToolInput(input: unknown): Record<string, unknown> {
  return isToolInput(input) ? input : { INVALID_JSON: typeof input === 'string' ? input : JSON.stringify(input) };
}

// OpenAI can mark the input start and leave its deltas unmarked. xAI may
// not mark anything until the completed call. Keep this set per response.
export function isProviderTool(ids: Set<string>, id: string, part: { providerExecuted?: boolean }): boolean {
  if (part.providerExecuted && id) ids.add(id);
  return !!part.providerExecuted || ids.has(id);
}

/** Only on an explicit opt-out. Missing tool declarations alone do not imply one. */
export async function* withoutToolCalls<T extends { type: string; finishReason?: unknown }>(stream: AsyncIterable<T>) {
  for await (const part of stream) {
    if (part.type.startsWith('tool-')) continue;
    yield part.type === 'finish' && part.finishReason === 'tool-calls' ? { ...part, finishReason: 'stop' as const } : part;
  }
}

/** The provider stopped early, so its last tool call may be cut off. */
export function isTruncated(reason?: string): boolean {
  return reason === 'length' || reason === 'content-filter';
}

/** AI SDK emits 'other' without a raw reason when a stream ends before the provider's finish. */
export function streamFinishError(reason?: string, rawReason?: string): string | undefined {
  if (reason === 'error') return 'Upstream stream failed';
  // Only undefined means the provider never finished. Some servers finish with "".
  if ((reason === 'other' || reason === 'interrupted') && rawReason == null) return 'Upstream stream ended without a provider finish';
  return undefined;
}

export function grabRoundTripSignature(part: FullStreamPart): string | undefined {
  const md = part.providerMetadata;
  return md?.google?.thoughtSignature
    ?? md?.google?.thought_signature
    ?? md?.openai?.reasoningEncryptedContent
    ?? undefined;
}

let sdkWarningsSilenced = false;

export function silenceSdkWarnings(): void {
  if (sdkWarningsSilenced) return;
  sdkWarningsSilenced = true;
  (globalThis as { AI_SDK_LOG_WARNINGS?: false }).AI_SDK_LOG_WARNINGS = false;
}

const TOOL_USE_SIG_SEP = '__ts__';
const MAX_INLINE_TOOL_SIGNATURE_BYTES = 256;
const MAX_STORED_TOOL_SIGNATURES = 1000;
const toolSignatureRegistry = new Map<string, string>();

function rememberToolSignature(rawId: string, thoughtSignature: string): void {
  toolSignatureRegistry.set(rawId, thoughtSignature);
  if (toolSignatureRegistry.size <= MAX_STORED_TOOL_SIGNATURES) return;
  const oldest = toolSignatureRegistry.keys().next().value as string | undefined;
  if (oldest) toolSignatureRegistry.delete(oldest);
}

export function parseToolArguments(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) return {};
  if (typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  if (typeof value === 'string') {
    if (!value) return {};
    try {
      const parsed = JSON.parse(value);
      if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch { /* fall through */ }
  }
  return {};
}

export function sseChunk(eventType: string, data: unknown): string {
  return `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`;
}

/**
 * DeepSeek V4's "DSML" tool-calling protocol: an XML-style block using the fullwidth
 * pipe `｜` as a marker character, e.g. `<｜DSML｜tool_calls><｜DSML｜invoke name="x">
 * <｜DSML｜parameter name="y" string="true">value</｜DSML｜parameter></｜DSML｜invoke>
 * </｜DSML｜tool_calls>`. Not officially documented by DeepSeek, but widely reported
 * (vLLM issue #41240, Cherry Studio issue #14714) as leaking into plain assistant text
 * instead of firing real tool calls when a serving backend's tool-call parser doesn't
 * fully handle it — observed live via OpenCode Zen's free deepseek-v4-flash-free.
 * The marker is also observed rendered with stray ASCII pipes/whitespace instead of the
 * clean fullwidth character, so matching tolerates either.
 */
const DSML_NOISE = '[|｜\\s]*';
const DSML_BLOCK_RE = new RegExp(`<${DSML_NOISE}DSML${DSML_NOISE}tool_calls>([\\s\\S]*?)<\\/${DSML_NOISE}DSML${DSML_NOISE}tool_calls>`, 'i');
const DSML_INVOKE_RE = new RegExp(`<${DSML_NOISE}DSML${DSML_NOISE}invoke\\s+name="([^"<>]+)"\\s*>([\\s\\S]*?)<\\/${DSML_NOISE}DSML${DSML_NOISE}invoke>`, 'gi');
const DSML_PARAM_RE = new RegExp(`<${DSML_NOISE}DSML${DSML_NOISE}parameter\\s+name="([^"<>]+)"(?:\\s+string="(true|false)")?\\s*>([\\s\\S]*?)<\\/${DSML_NOISE}DSML${DSML_NOISE}parameter>`, 'gi');

export interface DsmlToolCall {
  name: string;
  args: Record<string, unknown>;
}

export interface DsmlParseResult {
  /** Any text before the <DSML tool_calls> block (usually empty). */
  leadingText: string;
  calls: DsmlToolCall[];
}

/** Returns null when no complete DSML tool_calls block is present (including a
 *  truncated/unclosed one — safer to leave a partial block as visible text than
 *  guess at incomplete arguments). */
export function parseDsmlToolCalls(text: string): DsmlParseResult | null {
  const outer = DSML_BLOCK_RE.exec(text);
  if (!outer || text.slice(outer.index + outer[0].length).trim()) return null;
  // Recover one terminal batch. Quoted examples and broken siblings stay prose.
  const prefix = text.slice(0, outer.index);
  const line = prefix.slice(prefix.lastIndexOf('\n') + 1);
  if (/^(?: {4}| *\t| *(?:(?:[-+*]|\d+[.)])[ \t]+)*>)/.test(line)
    || (prefix.match(/^[ \t]*(?:`{3,}|~{3,})/gm)?.length ?? 0) % 2) return null;

  const calls: DsmlToolCall[] = [];
  let end = 0;
  for (const invokeMatch of outer[1]!.matchAll(DSML_INVOKE_RE)) {
    if (outer[1]!.slice(end, invokeMatch.index).trim()) return null;
    end = invokeMatch.index! + invokeMatch[0].length;
    const name = invokeMatch[1]!;
    const body = invokeMatch[2]!;
    const args: Record<string, unknown> = Object.create(null);
    let paramEnd = 0;
    for (const paramMatch of body.matchAll(DSML_PARAM_RE)) {
      if (body.slice(paramEnd, paramMatch.index).trim()) return null;
      paramEnd = paramMatch.index! + paramMatch[0].length;
      const paramName = paramMatch[1]!;
      if (Object.hasOwn(args, paramName)) return null;
      const isJson = paramMatch[2] === 'false';
      const rawValue = paramMatch[3] ?? '';
      if (isJson) {
        try {
          args[paramName] = JSON.parse(rawValue.trim());
        } catch {
          args[paramName] = rawValue;
        }
      } else {
        args[paramName] = rawValue;
      }
    }
    if (body.slice(paramEnd).trim() || !name.trim()) return null;
    calls.push({ name, args });
  }
  if (!calls.length || outer[1]!.slice(end).trim()) return null;

  return { leadingText: prefix.trim(), calls };
}

/** Parse one SSE line into a JSON payload string, or null if not a data line. */
export function extractSseDataPayload(line: string): string | null {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith(':')) return null;
  if (trimmed.startsWith('data:')) {
    const payload = trimmed.slice(5).trimStart();
    if (!payload || payload === '[DONE]') return null;
    return payload;
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return trimmed;
  return null;
}

export function splitToolUseId(
  id: string,
  registry: Pick<ReadonlyMap<string, string>, 'get'> | null = toolSignatureRegistry,
): { rawId: string; thoughtSignature?: string } {
  if (typeof id !== 'string') return { rawId: '' };
  let sep = id.lastIndexOf(TOOL_USE_SIG_SEP);
  if (sep !== -1) {
    return {
      rawId: id.slice(0, sep),
      thoughtSignature: Buffer.from(id.slice(sep + TOOL_USE_SIG_SEP.length), 'base64url').toString('utf8'),
    };
  }

  // Legacy fallback for active sessions that used ::ts:: before the restart
  sep = id.lastIndexOf('::ts::');
  if (sep !== -1) {
    return {
      rawId: id.slice(0, sep),
      thoughtSignature: id.slice(sep + 6),
    };
  }

  return { rawId: id, thoughtSignature: registry?.get(id) };
}

export function encodeToolUseId(rawId: string, thoughtSignature?: string, inline = true): string {
  if (!thoughtSignature) return rawId;
  rememberToolSignature(rawId, thoughtSignature);
  if (!inline) return rawId;
  if (Buffer.byteLength(thoughtSignature, 'utf8') > MAX_INLINE_TOOL_SIGNATURE_BYTES) {
    return rawId;
  }
  const encoded = Buffer.from(thoughtSignature, 'utf8').toString('base64url');
  return `${rawId}${TOOL_USE_SIG_SEP}${encoded}`;
}

export function stripToolUseIdSuffix(toolUseId: string): string {
  return splitToolUseId(toolUseId).rawId;
}

export function serializeToolResultContent(content: unknown): string {
  if (typeof content === 'string') return content;
  // JSON.stringify(undefined) returns the JS value `undefined`, not a string — guard
  // explicitly so a missing tool_result content field can never ship an empty/malformed
  // tool-result payload upstream.
  if (content === undefined) return '';
  return JSON.stringify(content);
}

/** Incrementally read SSE lines from an upstream stream without re-splitting the full buffer. */
export function attachSseLineReader(
  upstream: NodeJS.ReadableStream,
  onLine: (line: string) => void,
  onDone: () => void,
): void {
  const decoder = new TextDecoder();
  let buffer = '';

  const flushRemainder = () => {
    const trimmed = buffer.trim();
    if (trimmed) onLine(trimmed);
    buffer = '';
  };

  upstream.on('data', (chunk: Buffer) => {
    buffer += decoder.decode(chunk, { stream: true });
    let newline = buffer.indexOf('\n');
    while (newline !== -1) {
      onLine(buffer.slice(0, newline));
      buffer = buffer.slice(newline + 1);
      newline = buffer.indexOf('\n');
    }
  });

  upstream.on('end', () => {
    flushRemainder();
    onDone();
  });

  upstream.on('error', () => onDone());
}
