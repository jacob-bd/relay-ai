import { expect, it, vi } from 'vitest';
import { MockLanguageModelV4 } from 'ai/test';
import { streamAnthropicResponse } from '../src/sdk-adapter.js';
import { streamResponsesResponse } from '../src/codex-responses-adapter.js';

// Inspect Relay's reads on the installed SDK, leaving its own methods and
// cancellation untouched. Each lazy result getter tees the response again.
const reads = vi.hoisted(() => vi.fn());
vi.mock('ai', async original => {
  const sdk = await original<typeof import('ai')>();
  return { ...sdk, streamText: (options: Parameters<typeof sdk.streamText>[0]) => {
    const result = sdk.streamText(options);
    return new Proxy(result, {
      get(target, key) {
        if (['text', 'toolCalls', 'toolResults', 'finishReason', 'usage', 'response'].includes(String(key))) reads(key);
        return Reflect.get(target, key, target);
      },
    });
  } };
});

it.each(['claude', 'codex'])('consumes only the event stream and reports SDK failures on %s', async route => {
  reads.mockClear();
  const model = new MockLanguageModelV4({
    doStream: async () => { throw new Error('provider unavailable'); },
  });
  const chunks: string[] = [];
  const write = (s: string) => chunks.push(s);
  const params = { messages: [{ role: 'user' as const, content: 'hi' }] };
  if (route === 'claude') await streamAnthropicResponse(model, params, 'mock', write);
  else await streamResponsesResponse(model, params, 'mock', write);
  await new Promise(resolve => setImmediate(resolve));
  expect(chunks.join('')).toContain('provider unavailable');
  expect(reads).not.toHaveBeenCalled();
});
