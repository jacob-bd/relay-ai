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
  let event: 'empty' | 'done' | 'other' = 'empty';
  return (bytes: Uint8Array): boolean => {
    for (let i = 0; i < bytes.length; i++) {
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
        if (event === 'done') return true;
        event = 'empty';
      } else if (line[start] !== 58 && event !== 'other') { // Ignore SSE comments.
        // id and retry affect reconnection only. Check their field names even
        // when their values exceed the retained prefix. Skip large JSON lines.
        const field = size === line.length && line[start] === 100 ? '' : line.toString('latin1', start, size);
        if (field === 'data: [DONE]' || field === 'data:[DONE]') {
          event = event === 'empty' ? 'done' : 'other';
        } else if (!/^(?:id|retry)(?::|$)|^event: ?(?:message)?$/.test(field)) {
          event = 'other';
        }
      }
      size = 0;
    }
    return false;
  };
}

export function activityFetch(
  upstream: typeof globalThis.fetch = (...args) => globalThis.fetch(...args),
  options?: { chatCompletions?: boolean },
): typeof globalThis.fetch {
  return async (input, init) => {
    const activity = streamActivity.getStore();
    const response = await upstream(input, init);
    const scan = options?.chatCompletions && response.ok
      && /^text\/event-stream(?:\s*;|$)/i.test(response.headers.get('content-type')?.trim() ?? '')
      ? chatDoneScanner() : undefined;
    if ((!activity && !scan) || !response.body) return response;
    const reader = response.body.getReader();
    let deadline: NodeJS.Timeout | undefined;
    const body = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) { clearTimeout(deadline); controller.close(); return; }
          if (value.byteLength && !deadline) activity?.();
          controller.enqueue(value);
          if (!deadline && scan?.(value)) {
            // Give normal EOF a chance to return the socket to the pool. Keepalives
            // after [DONE] must not extend the grace period.
            deadline = setTimeout(() => { void reader.cancel().catch(() => {}); }, 150).unref();
          }
        } catch (error) { clearTimeout(deadline); controller.error(error); }
      },
      cancel(reason) { clearTimeout(deadline); return reader.cancel(reason); },
    });
    return new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers });
  };
}
