import { createServer } from 'node:http';
import { once } from 'node:events';
import { it, expect, vi } from 'vitest';
import * as env from '../src/env.js';
import { localProvidersToServerModels } from '../src/provider-catalog.js';
import { createGatewayModelCatalog } from '../src/server/models.js';
import { startServer } from '../src/server/router.js';

it.each(['oauth', 'api'] as const)('uses the ClinePass %s wire credential through the Chat Completions gateway', async authType => {
  const auth: string[] = [];
  const bodies: unknown[] = [];
  const upstream = createServer(async (req, res) => {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    bodies.push(JSON.parse(raw));
    auth.push(req.headers.authorization ?? '');
    if (authType === 'oauth' && auth.length === 1) {
      res.writeHead(401).end('expired');
      return;
    }
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({
      id: 'r', created: 1, object: 'chat.completion', model: 'example',
      choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: 'ok' } }],
    }));
  });
  upstream.listen(0, '127.0.0.1');
  await once(upstream, 'listening');
  const address = upstream.address();
  if (!address || typeof address === 'string') throw new Error('Missing mock port');
  const apiBaseUrl = 'http://127.0.0.1:' + address.port + '/v1';
  const catalog = createGatewayModelCatalog(localProvidersToServerModels([{
    id: 'cline-pass-2', name: 'ClinePass', apiKey: 'old', authType,
    models: [{ id: 'example', name: 'Example', brand: 'Example', family: 'example', modelFormat: 'openai',
      apiBaseUrl, completionsUrl: apiBaseUrl + '/chat/completions', npm: '@ai-sdk/openai-compatible' }],
  }]));
  const refresh = vi.spyOn(env, 'forceRefreshProviderCredential').mockResolvedValue('new');
  const server = await startServer({ host: '127.0.0.1', port: 0, serverPassword: null, catalog, apiKey: 'test',
    backends: { zen: { baseUrl: apiBaseUrl }, go: { baseUrl: apiBaseUrl } } });
  const body = {
    model: 'example', tool_choice: 'none',
    tools: [{ type: 'function', function: { name: 'read', parameters: { type: 'object' } } }],
    messages: [{ role: 'developer', content: 'plain text only' }, { role: 'user', content: 'hi' }],
  };
  try {
    for (let i = 0; i < 2; i++) {
      const response = await fetch(server.url + '/openai/v1/chat/completions', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      expect(response.status).toBe(200);
      expect((await response.json()).choices[0].message.content).toBe('ok');
    }
    expect(auth).toEqual(authType === 'oauth'
      ? ['Bearer workos:old', 'Bearer workos:new', 'Bearer workos:new'] : ['Bearer old', 'Bearer old']);
    expect(refresh).toHaveBeenCalledTimes(authType === 'oauth' ? 1 : 0);
    expect(bodies).toEqual(auth.map(() => body));
  } finally {
    refresh.mockRestore();
    await server.close();
    upstream.close();
    await once(upstream, 'close');
  }
});
