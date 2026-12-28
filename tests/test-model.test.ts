import { passedToolChoice } from './helpers/passed-tool-choice.js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ create: vi.fn(), stream: vi.fn() }));
vi.mock('../src/core/model.js', () => ({ createRelayModel: mocks.create, createRegistryModel: mocks.create }));
vi.mock('ai', async original => ({ ...await original<typeof import('ai')>(), streamText: mocks.stream }));
vi.mock('../src/registry/io.js', () => ({ loadRegistry: () => ({ providers: [{
  id: 'groq-2', enabled: true, api: {}, modelsCache: { models: [{ id: 'test', cost: { input: 0, output: 0 } }] },
}] }) }));
import { probeModel, testModel } from '../src/test-model.js';
import { probePoolEffort, probePoolModel } from '../src/pool/probe.js';
const parts = (...events: any[]) => ({ stream: (async function* () { yield* events; })() });
beforeEach(() => { vi.clearAllMocks(); mocks.create.mockResolvedValue({}); });
describe('context probe early stop', () => {
 it('does not start extra consumers by reading lazy stream results', async () => {
  const getter = vi.fn(() => { throw new Error('unexpected lazy result read'); });
  const result = Object.create({ get response() { return getter(); } });
  Object.defineProperty(result, 'text', { get: getter });
  result.stream = parts({ type: 'text-delta', text: 'OK' }).stream;
  mocks.stream.mockReturnValue(result);
  expect(await probeModel('groq-2', 'test', AbortSignal.timeout(5_000))).toEqual({ chat: true });
  expect(getter).not.toHaveBeenCalled();
 });
 it('does not crash the process when aborting after the first text token', async () => {
  const aborted = new DOMException('This operation was aborted', 'AbortError');
  const reject = () => Promise.reject(aborted);
  mocks.stream.mockReturnValue({
   stream: (async function* () { yield { type: 'text-delta', text: 'OK' }; })(),
   text: reject(), toolCalls: reject(), toolResults: reject(), finishReason: reject(), usage: reject(), response: reject(),
  });
  const seen: unknown[] = [];
  const onUnhandled = (reason: unknown) => { seen.push(reason); };
  process.on('unhandledRejection', onUnhandled);
  try {
   expect(await probeModel('groq-2', 'test', AbortSignal.timeout(5_000))).toEqual({ chat: true });
   await new Promise<void>(resolve => setImmediate(resolve));
   expect(seen).toEqual([]);
  } finally {
   process.off('unhandledRejection', onUnhandled);
  }
 });
});
describe('model reachability test', () => {
 it.each([
  { type: 'abort' },
  { type: 'error', error: new DOMException('canceled', 'AbortError') },
  { type: 'error', error: { code: 'ABORT_ERR' } },
 ])('reports provider cancellation during an effort probe ($type)', async part => {
  mocks.stream.mockReturnValue(parts({ type: 'text-delta', text: 'partial' }, part));
  expect(await probePoolEffort({} as never, {}, new AbortController().signal)).toBe('canceled');
 });
 it('distinguishes thrown provider aborts from an unsupported effort or a local deadline', async () => {
  const run = () => probePoolEffort({} as never, {}, new AbortController().signal, 10);
  mocks.stream.mockImplementationOnce(() => { throw new DOMException('provider abort', 'AbortError'); });
  expect.soft(await run()).toBe('canceled');
  mocks.stream.mockReturnValueOnce(parts({ type: 'error', error: { statusCode: 400 } }));
  expect(await run()).toBe(false);
  mocks.stream.mockImplementationOnce(({ abortSignal }: { abortSignal: AbortSignal }) => ({
   stream: (async function* () {
    if (!abortSignal.aborted) await new Promise(resolve => abortSignal.addEventListener('abort', resolve, { once: true }));
    yield { type: 'abort' };
   })(),
  }));
  expect(await run()).toBe(false);
 });
 it('does not count a hosted input start as client tool support', async () => {
  mocks.stream.mockImplementation(() => parts(
   { type: 'tool-input-start', id: 'c', toolName: 'relay_pool_probe', providerExecuted: true },
   { type: 'tool-call', toolCallId: 'c', toolName: 'relay_pool_probe', input: { value: 'ok' } },
   { type: 'finish', finishReason: 'tool-calls' },
  ));
  expect.soft((await testModel('groq-2', 'test')).ok).toBe(false);
  expect((await probePoolModel({} as never, new AbortController().signal)).tools).toBe('failed');
 });
 it.each([
  { type: 'abort' },
  { type: 'error', error: new DOMException('tool_choice was canceled', 'AbortError') },
 ])('distinguishes a provider cancellation from a failed check ($type)', async event => {
  const signal = new AbortController().signal;
  mocks.stream.mockImplementation(() => parts({ type: 'text-delta', text: 'partial' }, event));
  expect.soft(await probePoolModel({} as never, signal)).toMatchObject({ poolFailure: { kind: 'canceled' } });
  expect.soft(await testModel('groq-2', 'test', signal)).toMatchObject({ ok: false, poolFailure: { kind: 'canceled' } });
  expect(mocks.stream).toHaveBeenCalledTimes(2);
  expect(signal.aborted).toBe(false);
 });
 it.each(['error', 'other', 'content-filter'])('rejects partial text with an unconfirmed %s finish', async finishReason => {
  mocks.stream.mockReturnValue(parts({ type: 'text-delta', text: 'partial' }, { type: 'finish', finishReason }));
  expect((await testModel('groq-2', 'test')).ok).toBe(false);
 });
 it('does not accept a filtered tool call as a successful test', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'ok' } },
   { type: 'finish', finishReason: 'content-filter' }));
  expect((await testModel('groq-2', 'test')).ok).toBe(false);
 });
 it.each(['first', 'last', 'extra'])('rejects probe batches with invalid input (%s)', async position => {
  const good = { type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'ok' } };
  const bad = { ...good, input: { value: 'wrong' } };
  const calls = position === 'extra' ? [{ ...good, input: { value: 'ok', extra: true } }]
   : position === 'first' ? [bad, good] : [good, bad];
  mocks.stream.mockImplementation(() => parts(...calls, { type: 'finish', finishReason: 'tool-calls' }));
  expect(await probePoolModel({} as never, new AbortController().signal)).toMatchObject({ tools: 'failed' });
  expect((await testModel('groq-2', 'test')).ok).toBe(false);
 });
 it('keeps timeouts transient when the SDK emits abort and closes normally', async () => {
  mocks.stream.mockImplementation(({ abortSignal }: { abortSignal: AbortSignal }) => ({
   stream: (async function* () {
    if (!abortSignal.aborted) await new Promise(resolve => abortSignal.addEventListener('abort', resolve, { once: true }));
    yield { type: 'abort' };
   })(),
  }));
  const controller = new AbortController();
  expect(await probePoolModel({} as never, controller.signal, 5))
   .toMatchObject({ failure: 'timeout', poolFailure: { kind: 'transient' } });
 });
 it('propagates caller cancellation when the SDK closes after abort', async () => {
  const controller = new AbortController();
  const reason = new Error('cancelled verification');
  mocks.stream.mockReturnValue({ stream: (async function* () {
   controller.abort(reason);
   yield { type: 'abort' };
  })() });
  await expect(probePoolModel({} as never, controller.signal)).rejects.toBe(reason);
 });
 it('keeps a confirmed provider-specific finish', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'text-delta', text: 'OK' },
   { type: 'finish', finishReason: 'other', rawFinishReason: 'vendor_done' }));
  expect((await testModel('groq-2', 'test')).ok).toBe(true);
 });
 it('does not reuse a provider-specific finish as pool tool evidence', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'text-delta', text: 'OK' },
   { type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'ok' } },
   { type: 'finish', finishReason: 'other', rawFinishReason: 'vendor_done' }));
  expect(await testModel('groq-2', 'test')).toMatchObject({ ok: true, toolsPassed: false });
 });
 it('treats EOF before the provider finish as a transient failure', async () => {
  mocks.stream.mockImplementation(() => parts({ type: 'text-delta', text: 'partial' }, { type: 'finish', finishReason: 'other' }));
  expect(await testModel('groq-2', 'test')).toMatchObject({ ok: false, transient: true });
  expect(await probePoolModel({} as never, new AbortController().signal))
   .toMatchObject({ tools: 'failed', poolFailure: { kind: 'transient' } });
 });
 it.each(['invalid', 'providerExecuted'])('does not mark %s tool calls as capability evidence', async flag => {
  mocks.stream.mockReturnValue(parts({ type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'ok' }, [flag]: true },
   { type: 'finish', finishReason: 'tool-calls' }));
  expect((await testModel('groq-2', 'test')).ok).toBe(false);
 });
 it.each(['invalid', 'providerExecuted'])('does not enroll a model on the basis of a %s call', async flag => {
  mocks.stream.mockReturnValue(parts({ type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'ok' }, [flag]: true },
   { type: 'finish', finishReason: 'tool-calls' }));
  expect(await probePoolModel({} as never, new AbortController().signal)).toMatchObject({ tools: 'failed' });
 });
 it('uses the exact account/model through the runtime and requires text and completion', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'text-delta', text: 'OK' }, { type: 'finish' }));
  expect(await testModel('groq-2', 'test')).toMatchObject({ ok: true, latencyMs: expect.any(Number), notChat: false });
  // A session id is always sent: OpenCode Go rejects requests without one (MissingSessionID).
  expect(mocks.create).toHaveBeenCalledWith('groq-2::test', { sessionId: expect.stringMatching(/^relay-test-/) });
  expect(mocks.stream).toHaveBeenCalledWith(expect.objectContaining({ maxRetries: 0, abortSignal: expect.any(AbortSignal), maxOutputTokens: 1024, tools: expect.any(Object) }));
 });
 it('uses one request without an implicit context probe and reports tool evidence', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'ok' } }, { type: 'finish', finishReason: 'tool-calls' }));
  expect(await testModel('groq-2', 'test')).toMatchObject({ ok: true, toolsPassed: true });
  expect(mocks.stream).toHaveBeenCalledTimes(1);
  expect(passedToolChoice(mocks.stream.mock.calls[0]![0])).toEqual({ type: 'required' });
 });
 it('falls back to auto tool choice if a server rejects tool_choice=required', async () => {
  mocks.stream
   .mockReturnValueOnce(parts({ type: 'error', error: { statusCode: 400, responseBody: 'tool_choice=required is not supported' } }))
   .mockReturnValueOnce(parts({ type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'ok' } }, { type: 'finish', finishReason: 'tool-calls' }));
  expect(await testModel('groq-2', 'test')).toMatchObject({ ok: true, toolsPassed: true });
  expect(mocks.stream).toHaveBeenCalledTimes(2);
  expect(mocks.stream.mock.calls[1]![0].toolChoice).toBeUndefined();
 });
 it('does not pass truncated output or malformed tool arguments', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'text-delta', text: 'OK' }, { type: 'finish', finishReason: 'length' }));
  expect((await testModel('groq-2', 'test')).ok).toBe(false);
  mocks.stream.mockReturnValue(parts({ type: 'tool-call', toolName: 'relay_pool_probe', input: { value: 'wrong' } }, { type: 'finish', finishReason: 'tool-calls' }));
  expect((await testModel('groq-2', 'test')).ok).toBe(false);
 });
 it.each([{events:[]}, {events:[{ type: 'finish' }]}, {events:[{ type: 'text-delta', text: 'partial' }]}])('does not pass an incomplete/empty stream', async ({events}) => {
  mocks.stream.mockReturnValue(parts(...events));
  expect((await testModel('groq-2', 'test')).ok).toBe(false);
 });
 it.each([401,403,429,402,500])('sanitizes upstream error %s including in-stream errors', async statusCode => {
  mocks.stream.mockReturnValue(parts({ type: 'error', error: { statusCode, message: 'secret-key', responseBody: 'secret-key' } }));
  const r=await testModel('groq-2', 'test'); expect(r.ok).toBe(false); expect(JSON.stringify(r)).not.toContain('secret-key');
 });
 it('explains a non-chat model instead of a generic failure', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'error', error: { statusCode: 404, responseBody: '{"detail":"Not Found"}' } }));
  const r = await testModel('groq-2', 'test');
  expect(r).toMatchObject({ ok: false, notChat: true });
  expect(r.error).toMatch(/not a chat model/);
 });
 it('explains an endpoint that does not serve the model (gateway unsupported_path)', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'error', error: { statusCode: 404, message: 'secret-key',
   responseBody: '{"error": "unsupported_path", "message": "/m/v1/messages is not an OpenAI surface this broker proxies"}' } }));
  const r = await testModel('groq-2', 'test');
  expect(r).toMatchObject({ ok: false });
  expect(r).not.toHaveProperty('notChat');
  expect(r.error).toMatch(/endpoint doesn't serve this model/);
  expect(JSON.stringify(r)).not.toContain('secret-key');
 });
 it('says the plan excludes the model instead of a generic access error', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'error', error: { statusCode: 403, message: 'secret-key',
   responseBody: 'subscription personal does not include model tenant/claude' } }));
  const r = await testModel('groq-2', 'test');
  expect(r.error).toBe("Your plan doesn't include this model.");
  expect(JSON.stringify(r)).not.toContain('secret-key');
 });
 it('keeps the generic access message for other 403s', async () => {
  mocks.stream.mockReturnValue(parts({ type: 'error', error: { statusCode: 403, responseBody: 'forbidden' } }));
  expect((await testModel('groq-2', 'test')).error).toMatch(/Access denied/);
 });
 it('does not call a missing/disabled provider or missing model', async () => {
  expect((await testModel('missing', 'test')).ok).toBe(false);
  expect((await testModel('groq-2', 'removed')).ok).toBe(false);
  expect(mocks.create).not.toHaveBeenCalled();
 });
 it('does not start inference when cancelled', async () => {
  expect((await testModel('groq-2','test',AbortSignal.abort())).ok).toBe(false);
  expect(mocks.stream).not.toHaveBeenCalled();
 });
});
