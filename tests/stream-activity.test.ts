import { describe, expect, it, vi } from 'vitest';
import { activityFetch, streamActivity } from '../src/stream-activity.js';

describe('upstream byte activity', () => {
  it('keeps activity callbacks isolated between concurrent requests and preserves responses', async () => {
    const callbacks = [vi.fn(), vi.fn()];
    const upstream = vi.fn(async () => new Response(new Uint8Array([1, 2]), {
      status: 201, headers: { 'x-test': 'preserved' },
    }));
    const fetch = activityFetch(upstream);
    const responses = await Promise.all(callbacks.map(callback => streamActivity.run(callback, () => fetch('https://test.invalid'))));
    expect(callbacks[0]).toHaveBeenCalledTimes(1);
    expect(callbacks[1]).toHaveBeenCalledTimes(1);
    expect(responses[0].status).toBe(201);
    expect(responses[0].headers.get('x-test')).toBe('preserved');
    expect([...new Uint8Array(await responses[0].arrayBuffer())]).toEqual([1, 2]);
    await responses[1].arrayBuffer();
  });

  it('forwards body cancellation and read errors', async () => {
    const cancel = vi.fn();
    const fetch = activityFetch(async () => new Response(new ReadableStream({ cancel })));
    const response = await streamActivity.run(vi.fn(), () => fetch('https://test.invalid'));
    await response.body!.cancel('client left');
    expect(cancel).toHaveBeenCalledWith('client left');
    const broken = activityFetch(async () => new Response(new ReadableStream({
      pull(controller) { controller.error(new Error('connection lost')); },
    })));
    const failed = await streamActivity.run(vi.fn(), () => broken('https://test.invalid'));
    await expect(failed.text()).rejects.toThrow('connection lost');
  });
});

describe('Chat Completions SSE terminal marker', () => {
  async function mockSse(text: string, options: { end?: boolean; status?: number; mime?: string; chat?: boolean } = {}) {
    const cancel = vi.fn();
    const upstream = async () => new Response(new ReadableStream<Uint8Array>({
      start(controller) {
        for (const byte of Buffer.from(text)) controller.enqueue(Uint8Array.of(byte));
        if (options.end) controller.close();
      },
      cancel,
    }), { status: options.status, headers: { 'content-type': options.mime ?? 'text/event-stream; charset=utf-8' } });
    const fetch = activityFetch(upstream, { chatCompletions: options.chat ?? true });
    const response = await streamActivity.run(vi.fn(), () => fetch('http://127.0.0.1/unused'));
    const reader = response.body!.getReader();
    for (const byte of Buffer.from(text)) expect((await reader.read()).value?.[0]).toBe(byte);
    return { reader, cancel };
  }

  it.each([
    'data:[DONE]\r\n\r\n', ': ping\ndata: [DONE]\n\n', '\ufeffdata: [DONE]\r: ping\r\r',
    'id: 01234567890123456789\ndata: [DONE]\n\n', 'data: [DONE]\nretry: 3000\n\n',
    'event: message\ndata: [DONE]\n\n',
    'event\ndata: [DONE]\n\n', 'event: custom\nevent: message\ndata: [DONE]\n\n',
    '\ufeffid: 12345678901234567890\r\nretry:1000\r\ndata:[DONE]\r\n\r\n',
  ])(
    'releases a stalled reader after a complete split event %j', async text => {
      const { reader, cancel } = await mockSse(text);
      try {
        await vi.waitFor(() => expect(cancel).toHaveBeenCalledOnce(), { timeout: 750 });
        expect((await reader.read()).done).toBe(true);
      } finally { await reader.cancel(); }
    });

  it('leaves healthy connections reusable and never treats payload data or another protocol as a marker', async () => {
    const end = 'data: [DONE]\n\n';
    const healthy = await mockSse(end, { end: true });
    expect((await healthy.reader.read()).done).toBe(true);
    const messages = [
      'data: [DONE]\r\ndata: {}\r\n\r\n', 'data: foo\n' + end, 'event: other\n' + end,
      'data:  [DONE]\n\n', 'data: [DONE] \n\n', 'data: {"content":"data: [DONE]"}\n\n',
      'id: 42\ndata: [DONE]\nevent: other\n\n', 'data: [DONE]\nretry: 3000\ndata:\n\n',
      'idle: x\n' + end, 'retryx: 1234\n' + end, 'id: 42\n\n',
      'event: message\nevent: custom\n' + end,
      'data: other\nevent: message\n' + end,
    ];
    const pending = await Promise.all([
      ...messages.map(message => mockSse(message)), mockSse(end, { chat: false }),
      mockSse(end, { status: 400 }), mockSse(end, { mime: 'application/json' }),
    ]);
    try {
      await new Promise(resolve => setTimeout(resolve, 290));
      expect(healthy.cancel).not.toHaveBeenCalled();
      for (const { cancel } of pending) expect(cancel).not.toHaveBeenCalled();
    } finally { await Promise.all(pending.map(({ reader }) => reader.cancel())); }
  });

  it('handles offset views, complete chunks and split markers, allowing BOM only at the start', async () => {
    const prefix = 'data: {"content":"sample"}\n\n'.repeat(50);
    const run = async (parts: string[]) => {
      const cancel = vi.fn();
      const upstream = async () => new Response(new ReadableStream({
        start(c) {
          for (const part of parts) {
            const padded = new TextEncoder().encode('PAD' + part + '!');
            c.enqueue(padded.subarray(3, -1));
          }
        }, cancel,
      }), { headers: { 'content-type': 'text/event-stream' } });
      const reply = await activityFetch(upstream, { chatCompletions: true })('http://localhost/');
      const reader = reply.body!.getReader();
      for (const part of parts) expect(new TextDecoder('utf-8', { ignoreBOM: true }).decode((await reader.read()).value)).toBe(part);
      return { reader, cancel };
    };
    const end = 'data: [DONE]\n\n';
    const crlf = prefix.replaceAll('\n', '\r\n');
    const outputs = await Promise.all([
      run([prefix + end]), run([prefix, prefix + 'data: [DO', 'NE]\n\n']),
      run([prefix, '\ufeff' + end]), run([prefix + 'event: other\n', end]),
      run([crlf + 'data: [DO', 'NE]\r\n\r\n' + crlf]), run([crlf + end + crlf]),
      run(['data: other\n', end + crlf]), run([crlf, '\ufeff' + end]),
    ]);
    try {
      await vi.waitFor(() => expect(outputs.map(o => o.cancel.mock.calls.length)).toEqual([1, 1, 0, 0, 1, 1, 0, 0]));
    } finally { await Promise.all(outputs.map(o => o.reader.cancel())); }
  });
});
