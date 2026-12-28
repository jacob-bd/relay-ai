import { AsyncLocalStorage } from 'node:async_hooks';

// Request-local: model instances and fetch functions can be shared by concurrent turns.
export const streamActivity = new AsyncLocalStorage<() => void>();

// OpenAI-compatible SDK streams discard [DONE] and wait for EOF to emit finish.
// Only one data field is allowed. The longest meaningful line, "event: message"
// plus an optional initial BOM, fits in 17 bytes. No payload buffering.
function chatDoneScanner() {
  const line = Buffer.allocUnsafe(18);
  let size = 0;
  let first = true;
  let cr = false;
  let named = false;
  let event: 'empty' | 'done' | 'other' = 'empty';
  return (bytes: Uint8Array): boolean => {
    let i = 0;
    // A packet often contains many complete JSON events. At an event boundary
    // skip through the last blank line before any possible marker, retaining
    // partial lines (including a split marker) for the state machine below.
    if (size === 0 && !cr && !named && event === 'empty' && bytes.length > line.length) {
      const view = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const marker = view.indexOf('[DONE]');
      const limit = marker < 0 ? view.length : marker;
      const lf = view.lastIndexOf('\n\n', limit);
      if (lf !== -1) i = lf + 2;
      else {
        const crlf = view.lastIndexOf('\r\n\r\n', limit);
        if (crlf !== -1) i = crlf + 4;
      }
      if (i) first = false;
    }
    for (; i < bytes.length; i++) {
      const byte = bytes[i];
      if (cr && byte === 10) { cr = false; continue; }
      cr = byte === 13;
      if (!cr && byte !== 10) {
        if (size < line.length) line[size++] = byte;
        continue;
      }
      const start = first && size >= 3 && line[0] === 0xef && line[1] === 0xbb && line[2] === 0xbf ? 3 : 0;
      first = false;
      if (size === start) {
        if (event === 'done' && !named) return true;
        named = false;
        event = 'empty';
      } else if (line[start] !== 58 && event !== 'other') { // Ignore SSE comments.
        // id and retry affect reconnection only. Check their field names even
        // when their values exceed the retained prefix. Skip large JSON lines.
        const field = size === line.length && line[start] === 100 ? '' : line.toString('latin1', start, size);
        if (field === 'data: [DONE]' || field === 'data:[DONE]') {
          event = event === 'empty' ? 'done' : 'other';
        } else if (field === 'event' || field.startsWith('event:')) {
          named = !/^event(?:: ?(?:message)?)?$/.test(field);
        } else if (!/^(?:id|retry)(?::|$)/.test(field)) {
          event = 'other';
        }
      }
      size = 0;
    }
    return false;
  };
}

export function isEventStream(response: Response): boolean {
  return response.ok && /^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('content-type')?.trim() ?? '');
}

/** Give normal EOF a chance to return the socket to the pool. Keepalives
 * after [DONE] must not extend the grace period or count as activity. */
export function chatCompletionGuard(reader: ReadableStreamDefaultReader<Uint8Array>) {
  const scan = chatDoneScanner();
  let deadline: NodeJS.Timeout | undefined;
  return {
    observe(value: Uint8Array) {
      if (deadline) return false;
      if (scan(value)) deadline = setTimeout(() => { void reader.cancel().catch(() => {}); }, 150).unref();
      return true;
    },
    stop() { clearTimeout(deadline); },
  };
}

export function activityFetch(
  upstream: typeof globalThis.fetch = (...args) => globalThis.fetch(...args),
  options?: { chatCompletions?: boolean },
): typeof globalThis.fetch {
  return async (input, init) => {
    const activity = streamActivity.getStore();
    const response = await upstream(input, init);
    const chat = options?.chatCompletions && isEventStream(response);
    if ((!activity && !chat) || !response.body) return response;
    const reader = response.body.getReader();
    const guard = chat ? chatCompletionGuard(reader) : undefined;
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) { guard?.stop(); controller.close(); return; }
          if (value.byteLength && guard?.observe(value) !== false) activity?.();
          controller.enqueue(value);
        } catch (error) { guard?.stop(); controller.error(error); }
      },
      cancel(reason) { guard?.stop(); return reader.cancel(reason); },
    });
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
}
