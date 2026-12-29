const BINDING_BETA = 'thinking-binding-controls-2026-08-01';
const MISMATCH = 'bound to a different conversation';

type Body = {
  thinking?: Record<string, unknown>;
  messages?: { role: string; content: unknown }[];
};

/** Remove every thinking block. Removing only some can leave the rest invalid. */
function withoutThinkingBlocks(body: Body): Body {
  return {
    ...body,
    messages: body.messages?.flatMap(message => {
      if (message.role !== 'assistant' || !Array.isArray(message.content)) return [message];
      const content = message.content.filter(block => block?.type !== 'thinking' && block?.type !== 'redacted_thinking');
      return content.length ? [{ ...message, content }] : [];
    }),
  };
}

/**
 * The Anthropic SDK adds `thinking.block_binding` and its beta flag for newer
 * Claude models. The Claude subscription sign-in ignores that flag and answers
 * 400 "Extra inputs are not permitted"; gateways may drop it too. Leave the
 * setting out there, and do what it was for ourselves: if earlier thinking no
 * longer matches the conversation, resend once without it.
 */
export function withoutThinkingBinding(
  upstream: typeof globalThis.fetch = (...args) => globalThis.fetch(...args),
): typeof globalThis.fetch {
  return async (input, init) => {
    if (typeof init?.body !== 'string') return upstream(input, init);
    let body: Body;
    try { body = JSON.parse(init.body) as Body; } catch { return upstream(input, init); }

    const headers = new Headers(init.headers);
    let sent = init;
    if (body.thinking && 'block_binding' in body.thinking) {
      const { block_binding: _, ...thinking } = body.thinking;
      body = { ...body, thinking };
      const betas = (headers.get('anthropic-beta') ?? '').split(',').map(b => b.trim()).filter(b => b && b !== BINDING_BETA);
      if (betas.length) headers.set('anthropic-beta', betas.join(','));
      else headers.delete('anthropic-beta');
      sent = { ...init, headers, body: JSON.stringify(body) };
    }

    const response = await upstream(input, sent);
    if (response.status !== 400 || !(await response.clone().text()).includes(MISMATCH)) return response;
    return upstream(input, { ...sent, body: JSON.stringify(withoutThinkingBlocks(body)) });
  };
}
