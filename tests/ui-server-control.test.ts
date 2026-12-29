import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';

const { catalog, handle, key, load, listen, password, close } = vi.hoisted(() => {
  const catalog = {
    models: [{ id: 'test', name: 'Test', sourceBackend: 'zen', modelFormat: 'openai' }],
    providers: [],
  };
  const close = vi.fn(async (): Promise<void> => {});
  const handle = { port: 12345, server: { listening: true }, close };
  return {
    catalog, handle, close,
    key: vi.fn(async () => 'test-key'),
    load: vi.fn(async () => catalog),
    listen: vi.fn(async () => handle),
    password: vi.fn(async () => null),
  };
});

vi.mock('../src/server/router.js', () => ({ startServer: listen }));
vi.mock('node:os', async original => ({
  ...await original<object>(),
  networkInterfaces: () => { throw new Error('interface enumeration unavailable'); },
}));
vi.mock('../src/server/index.js', () => ({
  loadServerCatalog: load,
  resolveServerUpstreamApiKey: key,
}));
vi.mock('../src/server/pool.js', () => ({ prepareServerPool: () => undefined }));
vi.mock('../src/proxy.js', () => ({ aliasModelId: (id: string) => id }));
vi.mock('../src/trace-log.js', () => ({ getServerDebugLogPath: () => undefined }));
vi.mock('../src/config.js', () => ({
  getSavedServerPassword: password,
  getEnvServerPassword: () => null,
  getServerFavoritesOnly: () => false,
  getServerFreeModelsOnly: () => false,
  getServerExposedProviders: () => null,
  getServerMaskGatewayIds: () => false,
  getServerListenMode: () => 'local',
  resolveServerAutostart: () => false,
  setServerFavoritesOnly: vi.fn(),
  setServerFreeModelsOnly: vi.fn(),
  setServerExposedProviders: vi.fn(),
  setServerMaskGatewayIds: vi.fn(),
  setServerListenMode: vi.fn(),
}));

function pauseOnce<T>(mock: Mock<() => Promise<T>>) {
  const entered = Promise.withResolvers<void>();
  const pending = Promise.withResolvers<T>();
  mock.mockImplementationOnce(() => {
    entered.resolve();
    return pending.promise;
  });
  return { entered: entered.promise, resolve: pending.resolve, reject: pending.reject };
}

const request = {
  listenMode: 'local' as const, favoritesOnly: false, freeModelsOnly: false,
  exposedProviders: null, maskGatewayIds: false,
};

describe('UI gateway lifecycle', () => {
  let gateway: typeof import('../src/ui/server-control.js');

  beforeEach(async () => {
    vi.resetAllMocks();
    vi.resetModules();
    gateway = await import('../src/ui/server-control.js');
  });

  it('does not bind a listener it cannot track when building the model table fails', async () => {
    const row = catalog.models[0];
    load.mockResolvedValueOnce({ ...catalog, models: [row, { ...row, id: 'missing-name', name: undefined as never }] });
    const result = await gateway.startGatewayServer(request);
    expect(result.ok).toBe(false);
    expect(listen).not.toHaveBeenCalled();
    expect((await gateway.getServerStatus()).running).toBe(false);
    expect((await gateway.startGatewayServer(request)).ok).toBe(true);
    expect((await gateway.stopGatewayServer()).stopped).toBe(true);
  });

  it('keeps network mode usable and stoppable when address discovery fails', async () => {
    vi.stubEnv('RELAY_AI_ADVERTISE_HOSTS', '');
    try {
      const started = await gateway.startGatewayServer({ ...request, listenMode: 'network', password: 'fake' });
      expect(started).toMatchObject({ ok: true, status: { running: true, networkUrls: [] } });
      expect(await gateway.getServerStatus()).toMatchObject({ running: true, networkUrls: [] });
      expect((await gateway.stopGatewayServer()).stopped).toBe(true);
      expect(close).toHaveBeenCalledOnce();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('can stop and restart before the first catalog loads without binding the stale catalog', async () => {
    const loading = pauseOnce(load);
    const start = gateway.startGatewayServer(request);
    await loading.entered;
    expect(await gateway.stopGatewayServer()).toEqual({ ok: true, stopped: false });
    expect((await gateway.getServerStatus()).running).toBe(false);
    expect(listen).not.toHaveBeenCalled();

    const replacement = gateway.startGatewayServer(request);
    expect(replacement).not.toBe(start);
    expect((await replacement).ok).toBe(true);
    loading.resolve(catalog);
    expect(await start).toMatchObject({ ok: false });
    expect(listen).toHaveBeenCalledOnce();
    expect((await gateway.getServerStatus()).running).toBe(true);
  });

  it('keeps concurrent starts coalesced when a canceled startup finishes during a retry', async () => {
    const checking = pauseOnce(key);
    const first = gateway.startGatewayServer(request);
    await checking.entered;
    await gateway.stopGatewayServer();

    const loading = pauseOnce(load);
    const retry = gateway.startGatewayServer(request);
    expect(retry).not.toBe(first);
    await loading.entered;
    checking.resolve('old-key');
    expect(await first).toMatchObject({ ok: false });
    expect(load).toHaveBeenCalledOnce();
    expect(gateway.startGatewayServer(request)).toBe(retry);
    loading.resolve(catalog);
    expect(await retry).toMatchObject({ ok: true, status: { running: true } });
    expect(listen).toHaveBeenCalledOnce();
  });

  it('closes a late listener before reporting Stop and never reports a successful Start', async () => {
    const binding = pauseOnce(listen);
    const start = gateway.startGatewayServer(request);
    await binding.entered;
    const events: string[] = [];
    close.mockImplementationOnce(async () => {
      await Promise.resolve();
      events.push('closed');
    });
    const stop = gateway.stopGatewayServer().then(result => {
      events.push('stopped');
      return result;
    });
    const duplicate = gateway.stopGatewayServer();
    const earlyRestart = gateway.startGatewayServer(request);
    binding.resolve(handle);

    const [started, stopped] = await Promise.all([start, stop]);
    expect(started).toMatchObject({ ok: false });
    expect(await earlyRestart).toMatchObject({ ok: false });
    expect(await duplicate).toEqual({ ok: true, stopped: false });
    expect(listen).toHaveBeenCalledOnce();
    expect(stopped).toEqual({ ok: true, stopped: true });
    expect(events).toEqual(['closed', 'stopped']);
    expect((await gateway.getServerStatus()).running).toBe(false);
    expect((await gateway.startGatewayServer(request)).ok).toBe(true);
  });

  it('closes a live listener and restarts while the old status check is still blocked', async () => {
    const reading = pauseOnce(password);
    const start = gateway.startGatewayServer(request);
    await reading.entered;
    expect(await gateway.stopGatewayServer()).toEqual({ ok: true, stopped: true });
    expect(close).toHaveBeenCalledOnce();

    const replacement = gateway.startGatewayServer(request);
    expect(replacement).not.toBe(start);
    expect((await replacement).ok).toBe(true);
    reading.resolve(null);
    expect(await start).toMatchObject({ ok: false });
    expect((await gateway.getServerStatus()).running).toBe(true);
    expect(close).toHaveBeenCalledOnce();
  });

  it('waits for one close and reports only one stopped event across overlapping Stops', async () => {
    await gateway.startGatewayServer(request);
    const closing = pauseOnce(close);
    const first = gateway.stopGatewayServer();
    await closing.entered;
    const second = gateway.stopGatewayServer();
    expect((await gateway.startGatewayServer(request)).ok).toBe(false);
    closing.resolve();

    const results = await Promise.all([first, second]);
    expect(close).toHaveBeenCalledOnce();
    expect(results).toEqual([{ ok: true, stopped: true }, { ok: true, stopped: false }]);
    expect((await gateway.startGatewayServer(request)).ok).toBe(true);
  });

  it('allows a fresh Start after a pending listen fails during Stop', async () => {
    const binding = pauseOnce(listen);
    const start = gateway.startGatewayServer(request);
    await binding.entered;
    const stop = gateway.stopGatewayServer();
    binding.reject(new Error('listen failed'));

    expect(await start).toMatchObject({ ok: false, error: expect.stringContaining('listen failed') });
    expect(await stop).toEqual({ ok: true, stopped: false });
    expect(close).not.toHaveBeenCalled();
    expect((await gateway.startGatewayServer(request)).ok).toBe(true);
  });

  it('shares a failed close and lets Stop retry the still-running handle', async () => {
    await gateway.startGatewayServer(request);
    close.mockRejectedValueOnce(new Error('close failed'));
    const results = await Promise.allSettled([gateway.stopGatewayServer(), gateway.stopGatewayServer()]);
    expect(results.map(r => r.status)).toEqual(['rejected', 'rejected']);
    expect(close).toHaveBeenCalledOnce();
    expect((await gateway.getServerStatus()).running).toBe(true);
    expect((await gateway.stopGatewayServer()).stopped).toBe(true);
    expect((await gateway.startGatewayServer(request)).ok).toBe(true);
  });

  it('releases the handle after a failed close if the server is no longer listening', async () => {
    listen.mockResolvedValueOnce({ ...handle, server: { listening: false } });
    await gateway.startGatewayServer(request);
    close.mockRejectedValueOnce(new Error('already closed'));

    await expect(gateway.stopGatewayServer()).rejects.toThrow('already closed');
    expect((await gateway.getServerStatus()).running).toBe(false);
    expect((await gateway.startGatewayServer(request)).ok).toBe(true);
  });
});
