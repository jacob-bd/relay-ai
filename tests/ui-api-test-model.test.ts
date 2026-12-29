import { beforeEach, expect, it, vi } from 'vitest';
import { EventEmitter } from 'node:events';
import { createMockRequest, createMockResponse } from './helpers/ui-api-test-utils.js';
const test = vi.hoisted(() => vi.fn());
const pool = vi.hoisted(() => ({ verify: vi.fn(), invalidate: vi.fn() }));
const record = vi.hoisted(() => vi.fn());
vi.mock('../src/registry/crud.js', async load => ({ ...await load<object>(), recordModelTestResult: record }));
vi.mock('../src/ui/pool-api.js', () => ({ handlePoolApi: vi.fn(), verifyUiPoolMember: pool.verify, invalidateUiPoolMember: pool.invalidate, recordUiPoolTestFailure: vi.fn() }));
vi.mock('../src/test-model.js', () => ({ testModel: test }));
import { handleUiApiRequest } from '../src/ui/api.js';
import * as config from '../src/config.js';
beforeEach(() => { pool.verify.mockReset(); pool.invalidate.mockReset(); test.mockReset(); test.mockResolvedValue({ ok:true,latencyMs:25 }); });
function startTest(body: unknown, events = new EventEmitter()) {
 const response=createMockResponse();
 response.res.on=events.on.bind(events) as any;
 response.res.removeListener=events.removeListener.bind(events) as any;
 handleUiApiRequest(createMockRequest('POST','/api/providers/models/test',JSON.stringify(body)),response.res);
 return response;
}
async function call(body: unknown) {
 const response=startTest(body);
 await vi.waitFor(()=>expect(response.result.data).not.toBe(''));
 return {code:response.result.code,body:JSON.parse(response.result.data)};
}
it.each([null,[],{}, {providerId:4,modelId:'m'}, {providerId:'p',modelId:' '}])('rejects invalid request %j', async body=> {
 expect((await call(body)).code).toBe(400); expect(test).not.toHaveBeenCalled();
});
it('only passes selected account/model and returns result',async()=> {
 expect((await call({providerId:' groq-2 ',modelId:' m ',key:'ignored'})).body).toEqual({ok:true,latencyMs:25});
 expect(test).toHaveBeenCalledWith('groq-2','m',expect.any(AbortSignal));
});
it('never exposes unexpected backend error credentials',async()=> {
 test.mockRejectedValue(new Error('secret-key'));
 const r=await call({providerId:'groq',modelId:'m'});expect(r.code).toBe(500);expect(JSON.stringify(r.body)).not.toContain('secret-key');
});

it('reuses the same Test action to cache pool readiness', async () => {
 pool.verify.mockResolvedValue({ ok: true, status: 'verified' });
 expect((await call({ providerId:'free',modelId:'m' })).body.pool).toMatchObject({ ok:true,status:'verified' });
 expect(pool.verify).toHaveBeenCalledWith('free','m',expect.any(AbortSignal), {
  initial: { members: [], effort: 'auto', receipts: [] }, startedAt: expect.any(Number),
  evidence: { text: 'passed', tools: 'failed' },
 });
});
it('invalidates old pool readiness when the normal Test fails', async () => {
 test.mockResolvedValue({ ok:false,error:'quota' });
 await call({ providerId:'free',modelId:'m' });
 expect(pool.invalidate).toHaveBeenCalledWith('free','m');
 expect(pool.verify).not.toHaveBeenCalled();
});
it.each([true, false])('leaves a newer pool edit and its test log alone (ok=%s)', async ok => {
 const member = { providerId: 'free', modelId: 'm' };
 const prefs = config.loadPreferences();
 const initial = { members: [member], effort: 'auto' as const, receipts: [] };
 const read = vi.spyOn(config, 'loadPreferences').mockReturnValue({ ...prefs, freePool: initial });
 record.mockClear();
 test.mockImplementationOnce(async () => {
  read.mockReturnValue({ ...prefs, freePool: { ...initial, members: [] } });
  return { ok };
 });
 try {
  expect((await call(member)).body.ok).toBe(ok);
  expect(record).not.toHaveBeenCalled();
  expect(pool.verify).not.toHaveBeenCalled();
  expect(pool.invalidate).not.toHaveBeenCalled();
 } finally { read.mockRestore(); }
});
it('keeps pool readiness and the test log when only the provider cancels', async () => {
 record.mockClear();
 test.mockResolvedValueOnce({ ok:false, poolFailure:{kind:'canceled'} });
 expect((await call({providerId:'free',modelId:'m'})).body.ok).toBe(false);
 expect(pool.invalidate).not.toHaveBeenCalled();
 expect(record).not.toHaveBeenCalled();
});
it.each([false, true])('ignores a Test result after the client disconnects (ok=%s)', async ok => {
 const events = new EventEmitter();
 test.mockImplementationOnce(async () => {
  response.res.destroyed = true;
  events.emit('close');
  return ok ? { ok, toolsPassed: true } : { ok, transient: true };
 });
 const response = startTest({ providerId: 'free', modelId: 'm' }, events);
 await vi.waitFor(() => {
  expect(test.mock.calls[0]?.[2].aborted).toBe(true);
  expect(events.listenerCount('close')).toBe(0);
 });
 expect(pool.invalidate).not.toHaveBeenCalled();
 expect(pool.verify).not.toHaveBeenCalled();
});
