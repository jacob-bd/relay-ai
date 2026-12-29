import { passedToolChoice } from './helpers/passed-tool-choice.js';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { generateText, streamText } from 'ai';
import { createLanguageModel } from '../src/provider-factory.js';
import {
  startCloudCodeGateway,
  parsePseudoToolCall,
  type CloudCodeGatewayHandle,
} from '../src/antigravity/cloud-code-gateway.js';
import type { AntigravityRoute } from '../src/antigravity/types.js';
import { ANTIGRAVITY_USER_AGENT } from '../src/oauth/antigravity-oauth.js';

vi.mock('ai', () => {
  return {
    streamText: vi.fn().mockImplementation(() => ({
      stream: (async function* () {
        yield { type: 'text-delta', textDelta: 'Mocked ' };
        yield { type: 'text-delta', textDelta: 'response' };
        yield { type: 'finish', finishReason: 'stop', totalUsage: { inputTokens: 10, outputTokens: 20 } };
      })(),
    })),
    generateText: vi.fn().mockResolvedValue({
      text: 'Mocked unary response',
      toolCalls: [],
      finishReason: 'stop',
      usage: { inputTokens: 5, outputTokens: 10 },
    }),
    jsonSchema: vi.fn(schema => schema),
    tool: vi.fn(def => def),
  };
});

vi.mock('../src/provider-factory.js', () => {
  return {
    createLanguageModel: vi.fn().mockResolvedValue({}),
    deepMergeProviderOptions: vi.fn((a, b) => {
      if (!a && !b) return undefined;
      if (!a) return b;
      if (!b) return a;
      const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
      const out: Record<string, Record<string, unknown>> = {};
      for (const key of keys) {
        out[key] = { ...(a[key] ?? {}), ...(b[key] ?? {}) };
      }
      return out;
    }),
    effortProviderOptions: vi.fn().mockReturnValue(undefined),
    maxToolsForNpm: vi.fn().mockReturnValue(undefined),
    thinkingProviderOptions: vi.fn((npm: string) => npm === '@ai-sdk/openai'
      ? { openai: { store: false, include: ['reasoning.encrypted_content'] } }
      : undefined),
  };
});

const testRoutes: AntigravityRoute[] = [
  {
    catalogId: 'relay-ai__zen__deepseek-v4-flash-free',
    providerId: 'zen',
    providerName: 'OpenCode Zen',
    modelId: 'deepseek-v4-flash-free',
    upstreamModelId: 'deepseek-v4-flash-free',
    displayName: 'DeepSeek V4 Flash (Relay)',
    npm: '@ai-sdk/openai-compatible',
    apiKey: 'test-key',
    baseURL: 'https://api.example.com',
    contextWindow: 128000,
  },
  {
    catalogId: 'relay-ai__groq__llama-3.3-70b',
    providerId: 'groq',
    providerName: 'Groq',
    modelId: 'llama-3.3-70b',
    upstreamModelId: 'llama-3.3-70b',
    displayName: 'Llama 3.3 70B (Relay)',
    npm: '@ai-sdk/openai-compatible',
    apiKey: 'groq-key',
    authType: 'api',
    baseURL: 'https://api.groq.com',
    contextWindow: 32768,
  },
];

async function fetchGateway(handle: CloudCodeGatewayHandle, path: string, opts: RequestInit = {}): Promise<Response> {
  return fetch(`http://127.0.0.1:${handle.port}${path}`, opts);
}

async function postJson(handle: CloudCodeGatewayHandle, path: string, body: unknown, headers?: Record<string, string>): Promise<Response> {
  return fetchGateway(handle, path, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

describe('cloud-code-gateway', () => {
  let handles: CloudCodeGatewayHandle[] = [];

  afterEach(async () => {
    await Promise.all(handles.map(h => h.close()));
    handles = [];
  });

  async function start(
    routes: AntigravityRoute[] = testRoutes,
    opts: { trackActiveRoute?: boolean } = {},
  ): Promise<CloudCodeGatewayHandle> {
    const handle = await startCloudCodeGateway(routes, {
      templateKey: 'gemini-3.5-flash-low',
      ...opts,
    });
    handles.push(handle);
    return handle;
  }

  it('binds to 127.0.0.1 on a random port', async () => {
    const handle = await start();
    expect(handle.port).toBeGreaterThan(0);
    expect(handle.url).toBe(`http://127.0.0.1:${handle.port}`);
  });

  it.each([
    ['generateContent', '@ai-sdk/google'],
    ['streamGenerateContent', '@ai-sdk/google'],
    ['generateContent', '@ai-sdk/openai'],
    ['streamGenerateContent', '@ai-sdk/openai'],
  ])('normalizes tool schemas using the route npm for %s on %s', async (endpoint, npm) => {
    const route = { ...testRoutes[0]!, npm };
    const handle = await start([route]);
    const res = await postJson(handle, `/v1internal:${endpoint}`, {
      model: route.catalogId,
      request: {
        contents: [{ role: 'user', parts: [{ text: 'hey' }] }],
        tools: [{ functionDeclarations: [{ name: 'list_resources', parameters: {
          type: 'OBJECT', properties: {
            ServerName: { type: 'STRING', minLength: '1' },
            values: { type: ['ARRAY', 'NULL'], items: { type: 'STRING' } },
          },
        } }] }],
      },
    });
    expect(res.status).toBe(200);
    await res.text();
    const mock = endpoint === 'generateContent' ? vi.mocked(generateText) : vi.mocked(streamText);
    const schema = (mock.mock.calls.at(-1)![0] as any).tools.list_resources.inputSchema;
    expect(schema.properties.ServerName).toEqual({ type: 'string', minLength: 1 });
    expect(schema.properties.values).toEqual(npm === '@ai-sdk/google'
      ? { type: 'array', nullable: true, items: { type: 'string' } }
      : { type: ['array', 'null'], items: { type: 'string' } });
  });

  // --- loadCodeAssist ---

  it('serves loadCodeAssist from the local fixture (REST path)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:loadCodeAssist', { metadata: {} });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.cloudaicompanionProject).toBeDefined();
    expect(data.currentTier).toBeDefined();
    expect(data.currentTier.privacyNotice.showNotice).toBe(false);
    expect(data).not.toHaveProperty('cascadeModelConfigData');
  });

  it('serves loadCodeAssist from Connect-style path (capital L)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/google.internal.cloud.code.v1internal.CloudCode/LoadCodeAssist', {});
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.cloudaicompanionProject).toBeDefined();
  });

  // --- fetchAvailableModels ---

  it('serves fetchAvailableModels with injected relay models', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:fetchAvailableModels', {});
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.models['relay-ai__zen__deepseek-v4-flash-free']).toBeDefined();
    expect(data.models['relay-ai__groq__llama-3.3-70b']).toBeDefined();
    expect(data.models['relay-ai__zen__deepseek-v4-flash-free'].displayName).toBe('DeepSeek V4 Flash (Relay)');
    expect(data.defaultAgentModelId).toBe('gemini-3.5-flash-low');
    expect(data.models[data.defaultAgentModelId].displayName).toBe('DeepSeek V4 Flash (Relay)');
    expect(data.models['gemini-3.5-flash-extra-low'].displayName).toBe('Llama 3.3 70B (Relay)');
    expect(data.agentModelSorts[0].groups[0].modelIds).toEqual([
      'gemini-3.5-flash-low',
      'gemini-3.5-flash-extra-low',
    ]);
  });

  it('serves FetchAvailableModels from Connect-style path', async () => {
    const handle = await start();
    const res = await postJson(handle, '/google.internal.cloud.code.v1internal.PredictionService/FetchAvailableModels', {});
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.models['relay-ai__zen__deepseek-v4-flash-free']).toBeDefined();
  });

  it('serves GetAvailableModels from LanguageServerService path', async () => {
    const handle = await start();
    const res = await postJson(handle, '/exa.language_server_pb.LanguageServerService/GetAvailableModels', {});
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.models['relay-ai__zen__deepseek-v4-flash-free']).toBeDefined();
  });

  // --- listModelConfigs ---

  it('returns 200 for listModelConfigs with native picker slot ids', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:listModelConfigs', { domain: 'DOMAIN_AGENT' });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.defaultAgentModelConfig.requestedModelId).toBe('gemini-3.5-flash-low');
    expect(data.defaultAgentModelConfig.planModel).toBe('MODEL_PLACEHOLDER_M132');
    expect(data.allowedModelConfigs[0].requestedModelId).toBe('gemini-3.5-flash-low');
    expect(data.allowedModelConfigs[1].requestedModelId).toBe('gemini-3.5-flash-extra-low');
    expect(data.clientModelConfigs.map((config: any) => config.label)).toEqual([
      'DeepSeek V4 Flash (Relay)',
      'Llama 3.3 70B (Relay)',
    ]);
    expect(data.clientModelConfigs[1].modelOrAlias.alias).toBe('gemini-3.5-flash-extra-low');
    expect(data.clientModelSorts[0].groups[0].modelLabels).toEqual([
      'DeepSeek V4 Flash (Relay)',
      'Llama 3.3 70B (Relay)',
    ]);
  });

  it('matches GetCascadeModelConfigs path', async () => {
    const handle = await start();
    const res = await postJson(handle, '/exa.language_server_pb.LanguageServerService/GetCascadeModelConfigs', {});
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.defaultAgentModelConfig).toBeDefined();
  });

  // --- listExperiments ---

  it('returns listExperiments with numeric experimentIds', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:listExperiments', {});
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).not.toHaveProperty('experiments');
    expect(data.experimentIds.length).toBeGreaterThan(50);
    expect(data.experimentIds.every((id: unknown) => Number.isInteger(id))).toBe(true);
    expect(data.experimentIds).toContain(105979552);
    expect(data.experimentIds).toContain(106121604);
    const flags = data.flags as Array<{ name: string; boolValue: boolean }>;
    expect(flags).toEqual(expect.arrayContaining([
      { name: 'Chat__enable_mcp_server_ij', boolValue: true },
      { name: 'DatacloudMcp__enable_stdio_mcp_proxy', boolValue: true },
      { name: 'enable-customization-kind-mcp', boolValue: true },
      { name: 'enable-mcp-non-blocking-turn-load', boolValue: true },
    ]));
  });

  // --- Other endpoints ---

  it('returns 200 for fetchAdminControls (empty, matching Google)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:fetchAdminControls', {});
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({});
  });

  it('returns 200 for retrieveUserQuotaSummary (unlimited)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:retrieveUserQuotaSummary', {});
    expect(res.status).toBe(200);
  });

  it('returns 200 for fetchUserInfo (minimal)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:fetchUserInfo', {});
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.userSettings).toEqual({
      telemetryEnabled: false,
      userDataCollectionForceDisabled: true,
      marketingEmailsEnabled: false,
    });
    expect(data.regionCode).toBe('US');
  });

  it('returns 200 for setUserSettings (accepted)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:setUserSettings', { userSettings: {} });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.userSettings).toEqual({
      telemetryEnabled: false,
      userDataCollectionForceDisabled: true,
      marketingEmailsEnabled: false,
    });
  });

  it('returns 200 for onboardUser (success)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:onboardUser', { tierId: 'free-tier' });
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.name).toBe('operations/cmpf.DONE_OPERATION');
    expect(data.done).toBe(true);
    expect(data.response['@type']).toBe('type.googleapis.com/google.internal.cloud.code.v1internal.OnboardUserResponse');
    expect(data.response.cloudaicompanionProject.id).toBe('relay-ai-local-project');
    expect(data.response.status.statusCode).toBe('NOTICE');
  });

  it('returns 200 for recordCodeAssistMetrics (discarded)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:recordCodeAssistMetrics', {});
    expect(res.status).toBe(200);
  });

  it('returns cascadeNuxes in the shape Antigravity expects', async () => {
    const handle = await start();
    const res = await fetchGateway(handle, '/v1internal/cascadeNuxes');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toEqual({ cascadeNuxes: [] });
  });

  it('returns 200 for unknown endpoints (permissive)', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:somethingNew', {});
    expect(res.status).toBe(200);
  });

  // --- Streaming GenerateContent ---

  it('rejects generation for non-relay models with 403', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'unrecognized-google-model',
      request: { contents: [{ role: 'user', parts: [{ text: 'hello' }] }] },
    });
    expect(res.status).toBe(403);
    expect(createLanguageModel).not.toHaveBeenCalled();
  });

  it('does not disable SDK retries on concrete routes', async () => {
    const request = { request: { contents: [{ role: 'user', parts: [{ text: 'unbounded retries' }] }] } };
    vi.mocked(streamText).mockClear();
    const concrete = await start([testRoutes[0]!]);
    await (await postJson(concrete, '/v1internal:streamGenerateContent?alt=sse', {
      ...request, model: testRoutes[0]!.catalogId,
    })).text();
    expect((vi.mocked(streamText).mock.calls.at(-1)![0] as any).maxRetries).toBeUndefined();
    vi.mocked(generateText).mockClear();
    await (await postJson(concrete, '/v1internal:generateContent', {
      ...request, model: testRoutes[0]!.catalogId,
    })).json();
    expect((vi.mocked(generateText).mock.calls.at(-1)![0] as any).maxRetries).toBeUndefined();
  });

  it('completes a streaming audio turn locally without calling a provider', async () => {
    vi.mocked(createLanguageModel).mockClear();
    vi.mocked(streamText).mockClear();
    const logs: string[] = [];
    const handle = await startCloudCodeGateway(testRoutes, {
      templateKey: 'gemini-3.5-flash-low',
      trace: true,
      logFn: line => logs.push(line),
    });
    handles.push(handle);

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-low',
      request: {
        contents: [{
          role: 'user',
          parts: [{
            inlineData: {
              mimeType: 'audio/webm;codecs=opus',
              data: 'private-audio-base64',
            },
          }],
        }],
      },
    });
    const text = await res.text();

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    expect(text).toContain('Voice transcription isn’t supported by Relay AI yet.');
    expect(text).toContain('"finishReason":"STOP"');
    expect(createLanguageModel).not.toHaveBeenCalled();
    expect(streamText).not.toHaveBeenCalled();
    expect(logs.join('\n')).not.toContain('private-audio-base64');
  });

  it('completes a unary audio turn locally without calling a provider', async () => {
    vi.mocked(createLanguageModel).mockClear();
    vi.mocked(generateText).mockClear();
    const handle = await start();

    const res = await postJson(handle, '/v1internal:generateContent', {
      model: 'gemini-3.5-flash-low',
      request: {
        contents: [{
          role: 'user',
          parts: [{
            inlineData: {
              mimeType: 'audio/webm;codecs=opus',
              data: 'private-audio-base64',
            },
          }],
        }],
      },
    });
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.response.candidates[0].content.parts[0].text)
      .toContain('Voice transcription isn’t supported by Relay AI yet.');
    expect(body.response.candidates[0].finishReason).toBe('STOP');
    expect(createLanguageModel).not.toHaveBeenCalled();
    expect(generateText).not.toHaveBeenCalled();
  });

  it('continues a later text turn after omitting historical audio', async () => {
    vi.mocked(streamText).mockImplementationOnce((options: any) => {
      expect(JSON.stringify(options.messages)).not.toContain('historical-audio-base64');
      expect(JSON.stringify(options.messages)).not.toContain('"type":"image"');
      return {
        stream: (async function* () {
          yield { type: 'text-delta', id: 'text-1', text: 'Session recovered' };
          yield { type: 'finish', finishReason: 'stop', totalUsage: {} };
        })(),
      } as any;
    });
    const handle = await start();

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-low',
      request: {
        contents: [
          {
            role: 'user',
            parts: [{
              inlineData: {
                mimeType: 'audio/webm;codecs=opus',
                data: 'historical-audio-base64',
              },
            }],
          },
          {
            role: 'model',
            parts: [{ text: 'Voice transcription is not supported.' }],
          },
          {
            role: 'user',
            parts: [{ text: 'hello?' }],
          },
        ],
      },
    });

    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Session recovered');
  });

  it('routes the hidden Flash Lite planner model through the launch route', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-2.5-flash-lite',
      request: { contents: [{ role: 'user', parts: [{ text: 'plan this task' }] }] },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('Mocked ');
    expect(text).toContain('response');
  });

  it('routes the hidden Flash intent model through the launch route', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:generateContent', {
      model: 'gemini-2.5-flash',
      request: { contents: [{ role: 'user', parts: [{ text: 'classify this request' }] }] },
    });
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Mocked unary response');
  });

  it('routes the hidden Flash agent model through the launch route', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3-flash-agent',
      request: { contents: [{ role: 'user', parts: [{ text: 'plan this task' }] }] },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('Mocked ');
    expect(text).toContain('response');
  });

  it('routes the checkpoint helper model through the launch route', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.1-flash-lite',
      request: { contents: [{ role: 'user', parts: [{ text: 'checkpoint this task' }] }] },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('Mocked ');
    expect(text).toContain('response');
  });

  it('rejects command-only native models instead of silently using launch route', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3-flash',
      request: { contents: [{ role: 'user', parts: [{ text: 'slash command' }] }] },
    });
    expect(res.status).toBe(403);
    expect(createLanguageModel).not.toHaveBeenCalled();
  });

  it('routes the hidden Flash low anchor through the launch route', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-low',
      request: { contents: [{ role: 'user', parts: [{ text: 'continue this task' }] }] },
    });
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).toContain('Mocked ');
    expect(text).toContain('response');
  });

  it('handles relay model streaming requests via the SDK event stream', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'say ORBIT' }] }] },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    const text = await res.text();
    expect(text).toContain('data: ');
    expect(text).toContain('finishReason');
    expect(text).toContain('Mocked');
    expect(text).toContain('response');
  });

  it('routes switched model requests through the selected catalog route', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-extra-low',
      request: { contents: [{ role: 'user', parts: [{ text: 'say SWITCHED' }] }] },
    });

    const text = await res.text();
    expect(res.status, text).toBe(200);
    expect(createLanguageModel).toHaveBeenCalledWith({
      npm: '@ai-sdk/openai-compatible',
      modelId: 'llama-3.3-70b',
      apiKey: 'groq-key',
      baseURL: 'https://api.groq.com',
      providerId: 'groq',
      authType: 'api',
      oauthAccountId: undefined,
    });
  });

  it('keeps relay catalog ids routable for compatibility', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__groq__llama-3.3-70b',
      request: { contents: [{ role: 'user', parts: [{ text: 'say DIRECT' }] }] },
    });

    const text = await res.text();
    expect(res.status, text).toBe(200);
    expect(createLanguageModel).toHaveBeenCalledWith({
      npm: '@ai-sdk/openai-compatible',
      modelId: 'llama-3.3-70b',
      apiKey: 'groq-key',
      baseURL: 'https://api.groq.com',
      providerId: 'groq',
      authType: 'api',
      oauthAccountId: undefined,
    });
  });

  it('passes provider auth identity into createLanguageModel', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const handle = await start([
      {
        ...testRoutes[0]!,
        providerId: 'xai-oauth',
        providerName: 'xAI SuperGrok',
        upstreamModelId: 'grok-4.3',
        npm: '@ai-sdk/xai',
        apiKey: 'oauth-token',
        authType: 'oauth',
        oauthAccountId: 'acct-123',
      },
    ]);
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-low',
      request: { contents: [{ role: 'user', parts: [{ text: 'say AUTH' }] }] },
    });

    expect(res.status).toBe(200);
    await res.text();
    expect(createLanguageModel).toHaveBeenCalledWith({
      npm: '@ai-sdk/xai',
      modelId: 'grok-4.3',
      apiKey: 'oauth-token',
      baseURL: 'https://api.example.com',
      providerId: 'xai-oauth',
      authType: 'oauth',
      oauthAccountId: 'acct-123',
    });
  });

  it('sets store false for OpenAI OAuth Responses routes', async () => {
    vi.mocked(createLanguageModel).mockClear();
    vi.mocked(streamText).mockClear();
    const handle = await start([
      {
        ...testRoutes[0]!,
        providerId: 'openai-oauth',
        providerName: 'OpenAI OAuth',
        modelId: 'gpt-5.4-mini',
        upstreamModelId: 'gpt-5.4-mini',
        displayName: 'GPT-5.4 Mini (Relay)',
        npm: '@ai-sdk/openai',
        apiKey: 'oauth-token',
        authType: 'oauth',
        oauthAccountId: 'acct-openai',
      },
    ]);
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-low',
      request: { contents: [{ role: 'user', parts: [{ text: 'say OAUTH' }] }] },
    });

    expect(res.status, await res.text()).toBe(200);
    const streamCall = vi.mocked(streamText).mock.calls.at(-1)![0] as any;
    expect(streamCall.providerOptions?.openai).toMatchObject({
      store: false,
      include: ['reasoning.encrypted_content'],
    });
  });

  it('adds Claude Code OAuth attribution and metadata for Anthropic SDK routes', async () => {
    vi.mocked(createLanguageModel).mockClear();
    vi.mocked(streamText).mockClear();
    const cliUserID = 'a'.repeat(64);
    const accountUUID = '22222222-2222-4222-8222-222222222222';
    const handle = await start([
      {
        catalogId: 'relay-ai__claude-code__claude-sonnet-4-6',
        providerId: 'claude-code',
        providerName: 'Claude Code OAuth',
        modelId: 'claude-sonnet-4-6',
        upstreamModelId: 'claude-sonnet-4-6',
        displayName: 'Claude Sonnet 4.6 (Relay)',
        npm: '@ai-sdk/anthropic',
        apiKey: 'oauth-token',
        authType: 'oauth',
        oauthAccountId: '11111111-1111-4111-8111-111111111111',
        providerData: { cliUserID, accountUUID },
      },
    ]);

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-low',
      request: {
        systemInstruction: { parts: [{ text: 'You are helpful.' }] },
        tools: [{ functionDeclarations: [{ name: 'read_file', parameters: { type: 'OBJECT' } }] }],
        contents: [{ role: 'user', parts: [{ text: 'say AUTH' }] }],
      },
    });

    const text = await res.text();
    expect(res.status, text).toBe(200);
    expect(createLanguageModel).toHaveBeenCalledWith({
      npm: '@ai-sdk/anthropic',
      modelId: 'claude-sonnet-4-6',
      apiKey: 'oauth-token',
      baseURL: undefined,
      providerId: 'claude-code',
      authType: 'oauth',
      oauthAccountId: '11111111-1111-4111-8111-111111111111',
      providerData: { cliUserID, accountUUID },
    });

    const streamCall = vi.mocked(streamText).mock.calls.at(-1)![0] as any;
    expect(streamCall.instructions).toContain('x-anthropic-billing-header: cc_version=2.1.312.0; cc_entrypoint=cli;');
    expect(streamCall.instructions).toContain('You are helpful.');
    expect(streamCall.providerOptions?.anthropic?.metadata?.userId).toContain(`"device_id":"${cliUserID}"`);
    expect(streamCall.providerOptions?.anthropic?.metadata?.userId).toContain(`"account_uuid":"${accountUUID}"`);
    expect(streamCall.providerOptions?.anthropic?.anthropicBeta).toContain('oauth-2025-04-20');
    expect(streamCall.providerOptions?.anthropic?.anthropicBeta).toContain('claude-code-20250219');
  });

  it('sends the OpenCode Go session header on streaming SDK calls', async () => {
    vi.mocked(streamText).mockClear();
    const handle = await start([
      {
        ...testRoutes[0]!,
        catalogId: 'relay-ai__go__deepseek-v4',
        providerId: 'go',
        providerName: 'OpenCode Go',
        modelId: 'deepseek-v4',
        upstreamModelId: 'deepseek-v4',
        baseURL: 'https://opencode.ai/zen/go',
      },
    ]);
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__go__deepseek-v4',
      requestId: 'agent/session-xyz/turn-1',
      request: { contents: [{ role: 'user', parts: [{ text: 'hello' }] }] },
    });
    expect(res.status, await res.text()).toBe(200);
    const streamCall = vi.mocked(streamText).mock.calls.at(-1)![0] as any;
    expect(streamCall.headers).toMatchObject({
      'x-opencode-session': 'agent/session-xyz',
      'User-Agent': expect.stringMatching(/^relay-ai\//),
    });
  });

  it('sends the OpenCode Go session header on unary SDK calls', async () => {
    vi.mocked(generateText).mockClear();
    const handle = await start([
      {
        ...testRoutes[0]!,
        catalogId: 'relay-ai__go__deepseek-v4',
        providerId: 'go',
        providerName: 'OpenCode Go',
        modelId: 'deepseek-v4',
        upstreamModelId: 'deepseek-v4',
        baseURL: 'https://opencode.ai/zen/go',
      },
    ]);
    const res = await postJson(handle, '/v1internal:generateContent', {
      model: 'relay-ai__go__deepseek-v4',
      requestId: 'agent/session-abc/turn-1',
      request: { contents: [{ role: 'user', parts: [{ text: 'hi' }] }] },
    });
    expect(res.status, await res.text()).toBe(200);
    const genCall = vi.mocked(generateText).mock.calls.at(-1)![0] as any;
    expect(genCall.headers).toMatchObject({
      'x-opencode-session': 'agent/session-abc',
      'User-Agent': expect.stringMatching(/^relay-ai\//),
    });
  });

  function cloudRoute(): AntigravityRoute {
    return {
      ...testRoutes[0]!, catalogId: 'relay-ai__antigravity__cloud', providerId: 'antigravity',
      apiKey: 'old-token', authType: 'oauth', providerData: { projectId: 'project' },
      baseURL: 'https://cloud.invalid', modelFormat: 'cloud-code',
      refreshToken: vi.fn().mockResolvedValue('new-token'),
    };
  }

  it.each(['generateContent', 'streamGenerateContent'])('refreshes an expired Cloud Code token once for %s', async endpoint => {
    const route = cloudRoute();
    const handle = await start([route]);
    const original = globalThis.fetch;
    const discarded = vi.fn();
    const auth: string[] = [];
    const mock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).startsWith(handle.url)) return original(url, init);
      auth.push(new Headers(init?.headers).get('authorization')!);
      return auth.length === 1
        ? new Response(new ReadableStream({ start(c) { c.enqueue(Buffer.from('expired')); c.close(); }, cancel: discarded }), { status: 401 })
        : new Response('ok');
    });
    try {
      for (let i = 0; i < 2; i++) {
        const res = await postJson(handle, `/v1internal:${endpoint}`, { model: route.catalogId, request: {} });
        expect(res.status, await res.text()).toBe(200);
      }
      expect(route.refreshToken).toHaveBeenCalledOnce();
      expect(discarded).toHaveBeenCalledOnce();
      expect(auth).toEqual(['Bearer old-token', 'Bearer new-token', 'Bearer new-token']);
    } finally { mock.mockRestore(); }
  });

  it('cancels the raw Cloud Code stream when the client leaves', async () => {
    const route = cloudRoute();
    const handle = await start([route]);
    const original = globalThis.fetch;
    let signal: AbortSignal | null | undefined;
    const cancelled = vi.fn();
    const upstream = new ReadableStream<Uint8Array>({
      start(c) { c.enqueue(Buffer.from('data: first\n\n')); },
      cancel: cancelled,
    });
    const mock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).startsWith(handle.url)) return original(url, init);
      signal = init?.signal;
      return new Response(upstream);
    });
    try {
      const res = await postJson(handle, '/v1internal:streamGenerateContent', { model: route.catalogId, request: {} });
      const reader = res.body!.getReader();
      expect(new TextDecoder().decode((await reader.read()).value)).toBe('data: first\n\n');
      await reader.cancel();
      await vi.waitFor(() => {
        expect(signal?.aborted).toBe(true);
        expect(cancelled).toHaveBeenCalledOnce();
      });
    } finally { mock.mockRestore(); }
  });

  it.each(['pending', 'complete'])('reuses a newer Cloud Code token when a concurrent 401 arrives and retry headers are %s', async timing => {
    const route = cloudRoute();
    route.refreshToken = vi.fn().mockResolvedValueOnce('rotated').mockResolvedValueOnce('again');
    const handle = await start([route]);
    const original = globalThis.fetch;
    const started = Promise.withResolvers<void>();
    const late = Promise.withResolvers<Response>();
    const headers = Promise.withResolvers<Response>();
    const retried = Promise.withResolvers<void>();
    const auth: string[] = [];
    const mock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      if (String(url).startsWith(handle.url)) return original(url, init);
      auth.push(new Headers(init?.headers).get('authorization')!);
      if (auth.length === 1) { started.resolve(); return late.promise; }
      if (auth.length === 3) { retried.resolve(); return headers.promise; }
      return auth.length === 2 ? new Response('expired', { status: 401 }) : new Response('ok');
    });
    const post = async () => (await postJson(handle, '/v1internal:generateContent', { model: route.catalogId, request: {} })).text();
    try {
      const slower = post();
      await started.promise;
      const retry = post();
      await retried.promise;
      if (timing === 'complete') {
        headers.resolve(new Response('ok'));
        expect(await retry).toBe('ok');
      }
      late.resolve(new Response('expired', { status: 401 }));
      expect(await slower).toBe('ok');
      if (timing === 'pending') {
        headers.resolve(new Response('ok'));
        expect(await retry).toBe('ok');
      }
      expect(await post()).toBe('ok');
      expect(route.refreshToken).toHaveBeenCalledOnce();
      expect(auth).toEqual(['Bearer old-token', 'Bearer old-token', 'Bearer rotated', 'Bearer rotated', 'Bearer rotated']);
    } finally {
      late.resolve(new Response('cancelled', { status: 500 }));
      headers.resolve(new Response('cancelled', { status: 500 }));
      mock.mockRestore();
    }
  });

  it('forwards Cloud Code Assist Cloud Code routes without the OpenAI-compatible SDK', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const originalFetch = globalThis.fetch;
    const upstreamBodies: any[] = [];
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('cloudcode-pa.googleapis.com')) {
        upstreamBodies.push(JSON.parse(String(init?.body ?? '{}')));
        expect(init?.headers).toMatchObject({
          Authorization: 'Bearer cloud-code-token',
          'User-Agent': ANTIGRAVITY_USER_AGENT,
        });
        return new Response('data: {"response":{"candidates":[{"content":{"parts":[{"text":"ok"}]}}]}}\n\n', {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        });
      }
      return originalFetch(input, init);
    });

    try {
      const handle = await start([
        {
          catalogId: 'relay-ai__antigravity__gemini-3.5-flash-extra-low',
          providerId: 'antigravity',
          providerName: 'Cloud Code Assist',
          modelId: 'gemini-3.5-flash-extra-low',
          upstreamModelId: 'gemini-3.5-flash-extra-low',
          displayName: 'Gemini 3.5 Flash (Low) (Relay)',
          modelFormat: 'cloud-code',
          npm: '@ai-sdk/openai-compatible',
          apiKey: 'cloud-code-token',
          authType: 'oauth',
          providerData: { projectId: 'cloud-project-123' },
        },
      ]);

      const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
        model: 'gemini-3.5-flash-low',
        project: 'relay-ai-local-project',
        request: { contents: [{ role: 'user', parts: [{ text: 'say CLOUD' }] }] },
      });

      expect(res.status, await res.text()).toBe(200);
      expect(createLanguageModel).not.toHaveBeenCalled();
      expect(upstreamBodies).toHaveLength(1);
      expect(upstreamBodies[0]).toMatchObject({
        project: 'cloud-project-123',
        model: 'gemini-3.5-flash-extra-low',
      });
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('keeps intent helper requests on launch route when active-route tracking is disabled', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const handle = await start();
    await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-extra-low',
      requestId: 'agent/turn-1',
      request: { contents: [{ role: 'user', parts: [{ text: 'switch to route two' }] }] },
    }).then(res => res.text());

    const helperRes = await postJson(handle, '/v1internal:generateContent', {
      model: 'gemini-2.5-flash',
      requestId: 'title/turn-1',
      request: { contents: [{ role: 'user', parts: [{ text: 'title' }] }] },
    });

    expect(helperRes.status).toBe(200);
    await helperRes.text();
    const lastCall = vi.mocked(createLanguageModel).mock.calls.at(-1)![0] as any;
    expect(lastCall.modelId).toBe('deepseek-v4-flash-free');
  });

  it('routes intent helpers to the active route only after tracked user-turn slot requests', async () => {
    vi.mocked(createLanguageModel).mockClear();
    const handle = await start(testRoutes, { trackActiveRoute: true });

    const beforeActive = await postJson(handle, '/v1internal:generateContent', {
      model: 'gemini-2.5-flash',
      requestId: 'title/before',
      request: { contents: [{ role: 'user', parts: [{ text: 'title' }] }] },
    });
    expect(beforeActive.status).toBe(200);
    await beforeActive.text();
    expect((vi.mocked(createLanguageModel).mock.calls.at(-1)![0] as any).modelId)
      .toBe('deepseek-v4-flash-free');

    await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-extra-low',
      requestId: 'agent/turn-2',
      request: { contents: [{ role: 'user', parts: [{ text: 'route two user turn' }] }] },
    }).then(res => res.text());

    const afterActive = await postJson(handle, '/v1internal:generateContent', {
      model: 'gemini-2.5-flash',
      requestId: 'title/after',
      request: { contents: [{ role: 'user', parts: [{ text: 'title' }] }] },
    });
    expect(afterActive.status).toBe(200);
    await afterActive.text();
    expect((vi.mocked(createLanguageModel).mock.calls.at(-1)![0] as any).modelId)
      .toBe('llama-3.3-70b');
  });

  it('forwards current AI SDK text-delta fields', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        yield { type: 'text-start', id: 'text-1' };
        yield { type: 'text-delta', id: 'text-1', text: 'actual output' };
        yield { type: 'finish', finishReason: 'stop', totalUsage: {} };
      })(),
    }) as any);
    const handle = await start();

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });

    expect(await res.text()).toContain('actual output');
  });

  it('flushes buffered JSON-shaped text when the provider errors mid-stream', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        yield { type: 'text-delta', id: 'text-1', text: '{"answer": "partial' };
        yield { type: 'error', error: new Error('upstream disconnected') };
      })(),
    }) as any);
    const handle = await start();

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });
    const text = await res.text();

    expect(text).toContain('partial');
    expect(text).toContain('upstream disconnected');
  });

  it('keeps a JSON answer as text when no matching tool was offered', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        yield { type: 'text-delta', id: 'text-1', text: '{"name": "Alice", "age": 30}' };
        yield { type: 'finish', finishReason: 'stop', totalUsage: {} };
      })(),
    }) as any);
    const handle = await start();

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });
    const text = await res.text();

    expect(text).toContain('Alice');
    expect(text).not.toContain('functionCall');
  });

  const requestBody = {
    model: testRoutes[0]!.catalogId,
    request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
  };

  async function readCandidates(parts: AsyncIterable<unknown>, request: Record<string, unknown> = requestBody.request) {
    vi.mocked(streamText).mockReturnValueOnce({ stream: parts } as never);
    const res = await postJson(await start(), '/v1internal:streamGenerateContent?alt=sse', { ...requestBody, request });
    expect(res.status).toBe(200);
    return (await res.text()).split('\n').filter(l => l.startsWith('data: '))
      .map(l => JSON.parse(l.slice(6)).response.candidates[0]);
  }

  const readTool = { type: 'tool-call', toolCallId: 'a', toolName: 'read', input: { path: 'ok' } };
  it('ignores unmarked deltas following a provider-executed input start', async () => {
    const candidates = await readCandidates((async function* () {
      yield { type: 'tool-input-start', id: 'h', toolName: 'lookup', providerExecuted: true };
      yield { type: 'tool-input-delta', id: 'h', delta: '{"secret":"internal"}' };
      yield { type: 'tool-call', toolCallId: 'h', toolName: 'lookup', input: {} };
      yield readTool;
      yield { type: 'finish', finishReason: 'tool-calls' };
    })(), { ...requestBody.request, tools: [{ functionDeclarations: [{ name: 'read' }] }] });
    expect(candidates.at(-1).finishReason).toBe('STOP');
    expect(candidates.flatMap(c => c.content?.parts ?? [])).toEqual([{ functionCall: { name: 'read', args: { path: 'ok' } } }]);
  });

  it('does not recover plain JSON as a call outside allowedFunctionNames', async () => {
    const text = '{"name":"write","arguments":{}}';
    const candidates = await readCandidates((async function* () {
      yield { type: 'text-delta', text };
      yield { type: 'finish', finishReason: 'stop' };
    })(), {
      ...requestBody.request, tools: [{ functionDeclarations: [{ name: 'write' }, { name: 'read' }] }],
      toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['read'] } },
    });
    expect(candidates[0].content.parts).toEqual([{ text }]);
    expect(Object.keys(vi.mocked(streamText).mock.calls.at(-1)![0].tools!)).toEqual(['read']);
  });

  it('drops a structured call when the caller turned tools off', async () => {
    const candidates = await readCandidates((async function* () {
      yield { type: 'text-delta', text: 'prefix' };
      yield readTool;
      yield { type: 'finish', finishReason: 'tool-calls' };
    })(), {
      ...requestBody.request, tools: [{ functionDeclarations: [{ name: 'read' }] }],
      toolConfig: { functionCallingConfig: { mode: 'NONE' } },
    });
    expect(candidates.at(-1).finishReason).toBe('STOP');
    expect(JSON.stringify(candidates)).toContain('prefix');
    expect(JSON.stringify(candidates)).not.toContain('"functionCall"');
  });
  it('recognizes a JSON tool call after a leading blank delta', async () => {
    const candidates = await readCandidates((async function* () {
      yield { type: 'text-delta', text: '\n' };
      yield { type: 'text-delta', text: '{"name":"read","arguments":{"path":"a"}}' };
      yield { type: 'finish', finishReason: 'stop' };
    })(), { ...requestBody.request, tools: [{ functionDeclarations: [{ name: 'read' }] }] });
    expect(JSON.stringify(candidates)).toContain('"functionCall":{"name":"read"');
  });
  it.each(['tool-calls', 'length', 'error'])('keeps text and thoughts between structured calls on %s', async ending => {
    const json = '{"name":"read","arguments":{}}';
    const candidates = await readCandidates((async function* () {
      yield { type: 'text-delta', text: json };
      yield readTool;
      yield { type: 'text-delta', text: 'middle' };
      yield { type: 'reasoning-delta', text: 'plan' };
      yield { ...readTool, toolCallId: 'b', toolName: 'write' };
      yield { type: 'text-delta', text: 'end' };
      if (ending === 'error') yield { type: 'error', error: new Error('reset') };
      else yield { type: 'finish', finishReason: ending };
    })(), { ...requestBody.request, tools: [{ functionDeclarations: [{ name: 'read' }, { name: 'write' }] }] });
    const parts = candidates.flatMap(c => c.content?.parts ?? []);
    const call = (name: string) => ending === 'error' ? [] : [name];
    expect(parts.map(p => p.functionCall?.name ?? p.text).filter(t => !t.includes('⚠')))
      .toEqual([json, ...call('read'), 'middle', 'plan', ...call('write'), 'end']);
    expect(parts.filter(p => p.thought)).toEqual([{ thought: true, text: 'plan' }]);
    expect(candidates.at(-1).finishReason).toBe(ending === 'tool-calls' ? 'STOP' : ending === 'length' ? 'MAX_TOKENS' : 'OTHER');
  });
  it('keeps JSON text as prose when the caller disabled function calling', async () => {
    const text = '{"name":"read","arguments":{"path":"sample"}}';
    const candidates = await readCandidates((async function* () {
      yield { type: 'text-delta', text };
      yield { type: 'finish', finishReason: 'stop' };
    })(), {
      ...requestBody.request, tools: [{ functionDeclarations: [{ name: 'read' }] }],
      toolConfig: { functionCallingConfig: { mode: 'NONE' } },
    });
    expect(candidates[0].content.parts).toEqual([{ text }]);
    const sent = vi.mocked(streamText).mock.calls.at(-1)![0];
    expect(sent.tools).toMatchObject({ read: {} });
    expect(passedToolChoice(sent)).toEqual({ type: 'none' });
  });
  it.each(['empty', 'throw'])('keeps HTTP error status for a pre-stream %s failure', async mode => {
    vi.mocked(streamText).mockReturnValueOnce({ stream: (async function* () {
      if (mode === 'throw') throw new Error('setup failed');
    })() } as never);
    const res = await postJson(await start(), '/v1internal:streamGenerateContent?alt=sse', requestBody);
    expect(res.status).toBe(500);
    expect((await res.json()).error.code).toBe(500);
  });

  it('refuses a tool start that changes the name of a pending call', async () => {
    const candidates = await readCandidates((async function* () {
      yield { type: 'text-delta', text: 'working' };
      yield { type: 'tool-input-start', id: 'a', toolName: 'write' };
      yield { type: 'tool-input-start', id: 'a', toolName: 'read' };
      yield readTool;
      yield { type: 'finish', finishReason: 'tool-calls' };
    })());
    expect(JSON.stringify(candidates)).not.toContain('functionCall');
    expect(candidates.at(-1).finishReason).toBe('OTHER');
  });
  it.each(['error', 'throw', 'abort', 'eof', 'other', 'malformed', 'unfinished'])(
    'never releases an unconfirmed tool and emits one terminal event after text (%s)', async ending => {
      const candidates = await readCandidates((async function* () {
        yield { type: 'text-delta', text: 'working' };
        yield readTool;
        if (ending === 'throw') throw new Error('reset');
        if (ending === 'abort' || ending === 'error') yield { type: ending, error: new Error('stalled') };
        if (ending === 'eof') return;
        if (ending === 'malformed') yield { ...readTool, toolCallId: 'b', input: undefined };
        if (ending === 'unfinished') yield { type: 'tool-input-start', id: 'b', toolName: 'Read' };
        yield { type: 'finish', finishReason: ending === 'other' ? ending : 'tool-calls' };
      })());
      expect(candidates.flatMap(c => c.content?.parts ?? []).some(p => p.functionCall)).toBe(false);
      expect(candidates.map(c => c.finishReason).filter(Boolean)).toEqual(['OTHER']);
      expect(JSON.stringify(candidates)).toContain('⚠');
    },
  );

  it.each(['ok', 'example', 'prefix', 'truncated', 'malformed', 'structured'])(
    'recovers only a complete standalone offered JSON tool call (%s)', async mode => {
      const json = JSON.stringify({ name: 'read', arguments: mode === 'malformed' ? 'invalid' : { path: 'x' } });
      const candidates = await readCandidates((async function* () {
        if (mode === 'prefix') yield { type: 'text-delta', text: 'Example: ' };
        yield { type: 'text-delta', text: json };
        if (mode === 'example') yield { type: 'text-delta', text: ' is a tool call.' };
        if (mode === 'structured') yield readTool;
        yield { type: 'finish', finishReason: mode === 'truncated' ? 'length' : 'stop' };
      })(), { ...requestBody.request, tools: [{ functionDeclarations: [{ name: 'read', parameters: { type: 'OBJECT' } }] }] });
      const parts = candidates.flatMap(c => c.content?.parts ?? []);
      const calls = parts.map(p => p.functionCall).filter(Boolean);
      expect(calls).toEqual(mode === 'ok' ? [{ name: 'read', args: { path: 'x' } }]
        : mode === 'structured' ? [{ name: 'read', args: readTool.input }] : []);
      if (mode !== 'ok') expect(parts.map(p => p.text).join('')).toContain(json);
    },
  );

  it.each(['length', 'error', 'invalid'])('checks the unary tool batch and finish (%s)', async reason => {
    vi.mocked(generateText).mockResolvedValueOnce({
      text: 'reply', finishReason: reason === 'invalid' ? 'stop' : reason,
      toolCalls: [reason === 'invalid' ? { ...readTool, input: undefined } : reason === 'length' ? { ...readTool, input: '{"cut":', invalid: true } : readTool],
    } as never);
    const res = await postJson(await start(), '/v1internal:generateContent', requestBody);
    expect(res.status).toBe(reason === 'length' ? 200 : 500);
    expect(await res.text()).not.toContain('functionCall');
  });

  it.each([
    { deltas: ['<think>why</think>answer'], thought: 'why', text: 'answer' },
    { deltas: [' \n', '<thi', 'nk>why</th', 'ink>', '\nanswer'], thought: 'why', text: 'answer' },
    { deltas: ['<think>why</th'], thought: 'why</th', text: '' },
    { deltas: ['<thi'], thought: '', text: '<thi' },
    { deltas: ['Use <think>literally</think> here.'], thought: '', text: 'Use <think>literally</think> here.' },
  ])('keeps inline reasoning separate from the answer across chunks (#%#)', async ({ deltas, thought, text }) => {
    const candidates = await readCandidates((async function* () {
      for (const delta of deltas) yield { type: 'text-delta', text: delta };
      yield { type: 'finish', finishReason: 'stop' };
    })());
    const parts = candidates.flatMap(c => c.content?.parts ?? []);
    expect(parts.filter(p => p.thought).map(p => p.text).join('')).toBe(thought);
    expect(parts.filter(p => !p.thought).map(p => p.text).join('')).toBe(text);
  });

  it('applies the same inline reasoning filter to a unary answer', async () => {
    vi.mocked(generateText).mockResolvedValueOnce({
      text: '<think>why</think>\nanswer', finishReason: 'stop', toolCalls: [],
    } as never);
    const res = await postJson(await start(), '/v1internal:generateContent', requestBody);
    expect((await res.json()).response.candidates[0].content.parts).toEqual([
      { text: 'why', thought: true }, { text: 'answer' },
    ]);
  });

  it('separates streaming reasoning from visible response text', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        yield { type: 'reasoning-start', id: 'reasoning-1' };
        yield { type: 'reasoning-delta', id: 'reasoning-1', text: 'hidden plan' };
        yield { type: 'reasoning-end', id: 'reasoning-1' };
        yield { type: 'text-delta', id: 'text-1', text: 'visible answer' };
        yield { type: 'finish', finishReason: 'stop', totalUsage: {} };
      })(),
    }) as any);
    const handle = await start();

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });
    const text = await res.text();

    expect(text).not.toContain('<thinking>');
    expect(text).not.toContain('</thinking>');
    expect(text).toContain('"thought":true');
    expect(text).toContain('hidden plan');
    expect(text).toContain('visible answer');
  });

  it('buffers current AI SDK incremental tool input by id', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        yield { type: 'tool-input-start', id: 'call-1', toolName: 'readFile' };
        yield { type: 'tool-input-delta', id: 'call-1', delta: '{"path":"a.ts"}' };
        yield { type: 'tool-call', toolCallId: 'call-1', toolName: 'readFile', input: {} };
        yield { type: 'finish', finishReason: 'tool-calls', totalUsage: {} };
      })(),
    }) as any);
    const handle = await start();

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });
    const text = await res.text();

    expect(text).toContain('"name":"readFile"');
    expect(text).toContain('"path":"a.ts"');
  });

  it('traces the resolved route and content-free SDK tool-loop structure', async () => {
    const logs: string[] = [];
    const handle = await startCloudCodeGateway(testRoutes, {
      templateKey: 'gemini-3.5-flash-low',
      trace: true,
      logFn: line => logs.push(line),
    });
    handles.push(handle);

    await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'gemini-3.5-flash-low',
      request: {
        contents: [
          { role: 'user', parts: [{ text: 'private prompt' }] },
          {
            role: 'model',
            parts: [{
              functionCall: {
                name: 'list_dir',
                args: { DirectoryPath: 'C:\\private' },
              },
            }],
          },
          {
            role: 'user',
            parts: [{
              functionResponse: {
                name: 'list_dir',
                response: { content: 'private directory listing' },
              },
            }],
          },
        ],
      },
    });

    expect(logs).toContain(
      '[gateway]   resolved route: relay-ai__zen__deepseek-v4-flash-free'
      + ' (zen/deepseek-v4-flash-free via gemini-3.5-flash-low)',
    );
    const requestLog = logs.find(line => line.startsWith('[gateway]   sdk request:'));
    expect(requestLog).toContain('"role":"assistant"');
    expect(requestLog).toContain('"type":"tool-call"');
    expect(requestLog).toContain('"type":"tool-result"');
    expect(requestLog).toContain('"toolName":"list_dir"');
    expect(requestLog).not.toContain('private');
    expect(requestLog).not.toContain('DirectoryPath');
  });

  it('returns provider stream errors instead of an empty successful response', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        yield { type: 'error', error: new Error('provider rejected request') };
      })(),
    }) as any);
    const logs: string[] = [];
    const handle = await startCloudCodeGateway(testRoutes, {
      templateKey: 'gemini-3.5-flash-low',
      trace: true,
      logFn: line => logs.push(line),
    });
    handles.push(handle);

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
    expect(await res.text()).toContain('provider rejected request');
    expect(logs.some(line => line.includes('provider rejected request'))).toBe(true);
  });

  it('sanitizes provider stream errors before sending them to the IDE', async () => {
    vi.mocked(streamText).mockImplementationOnce(() => ({
      stream: (async function* () {
        yield {
          type: 'error',
          error: {
            message: 'APICallError [AI_APICallError]: Error from provider\n    at file:///secret/node_modules/ai/dist/index.mjs:1:1',
            statusCode: 400,
            data: { error: { message: 'DeepSeek requires reasoning_content' } },
          },
        };
      })(),
    }) as any);
    const handle = await start();

    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });
    const text = await res.text();

    expect(text).toContain('DeepSeek requires reasoning_content (HTTP 400)');
    expect(text).not.toContain('APICallError');
    expect(text).not.toContain('file://');
    expect(text).not.toContain('node_modules');
  });

  it('isolates reasoning by conversation, including nested sessions, and drops old entries', async () => {
    const handle = await start();
    const replay = [
      { role: 'model', parts: [{ functionCall: { name: 'Read', args: {} } }] },
      { role: 'user', parts: [{ functionResponse: { name: 'Read', response: { content: 'ok' } } }] },
    ];
    async function turn(session?: string, thought?: string, requestId?: string, client?: string, header?: string) {
      if (thought) vi.mocked(streamText).mockImplementationOnce(() => ({
        stream: (async function* () {
          yield { type: 'reasoning-delta', id: 'r', text: thought };
          yield { type: 'tool-call', toolCallId: 't', toolName: 'Read', input: {} };
          yield { type: 'finish', finishReason: 'tool-calls', totalUsage: {} };
        })(),
      }) as any);
      const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
        model: testRoutes[0]!.catalogId, requestId, session_id: client,
        request: { session_id: session, contents: thought ? [{ role: 'user', parts: [{ text: 'go' }] }] : replay },
      }, header ? { 'x-session-id': header } : undefined);
      expect(res.status, await res.text()).toBe(200);
      return JSON.stringify(vi.mocked(streamText).mock.calls.at(-1)![0].messages);
    }
    await turn('first', 'private plan');
    expect(await turn('first')).toContain('private plan');
    expect(await turn('other')).not.toContain('private plan');
    await turn(undefined, 'unscoped plan');
    expect(await turn()).not.toContain('unscoped plan');
    await turn(undefined, 'local only', 'agent/thread-one/turn-1', 'shared');
    expect(await turn(undefined, undefined, 'agent/thread-two/turn-2', 'shared')).not.toContain('local only');
    await turn('one', 'private to one', undefined, 'shared');
    expect(await turn('one', undefined, undefined, 'shared')).toContain('private to one');
    expect(await turn('two', undefined, undefined, 'shared')).not.toContain('private to one');
    expect(await turn(undefined, undefined, undefined, 'agent/thread-one')).not.toContain('local only');
    expect(await turn('one', undefined, undefined, 'different')).not.toContain('private to one');
    await turn(undefined, 'outer one only', undefined, 'outer-1', 'shared-header');
    expect(await turn(undefined, undefined, undefined, 'outer-1', 'shared-header')).toContain('outer one only');
    expect(await turn(undefined, undefined, undefined, 'outer-2', 'shared-header')).not.toContain('outer one only');
    for (let i = 0; i < 64; i++) await turn(`session-${i}`, `plan ${i}`);
    expect(await turn('first')).not.toContain('private plan');
    expect(await turn('session-63')).toContain('plan 63');
  });

  it('echoes DeepSeek reasoning back when Antigravity replays a tool-call turn without thought parts', async () => {
    let secondRequestArgs: any;
    vi.mocked(streamText)
      .mockImplementationOnce(() => ({
        stream: (async function* () {
          yield { type: 'reasoning-start', id: 'reasoning-1' };
          yield { type: 'reasoning-delta', id: 'reasoning-1', text: 'hidden DeepSeek plan' };
          yield { type: 'reasoning-end', id: 'reasoning-1' };
          yield { type: 'tool-call', toolCallId: 'call-1', toolName: 'Read', input: { path: 'package.json' } };
          yield { type: 'finish', finishReason: 'tool-calls', totalUsage: {} };
        })(),
      }) as any)
      .mockImplementationOnce((args: any) => {
        secondRequestArgs = args;
        return {
          stream: (async function* () {
            yield { type: 'text-delta', id: 'text-1', text: 'done' };
            yield { type: 'finish', finishReason: 'stop', totalUsage: {} };
          })(),
        } as any;
      });
    const handle = await start();

    await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      requestId: 'agent/session-1/turn-1',
      request: { contents: [{ role: 'user', parts: [{ text: 'read package' }] }] },
    }).then(res => res.text());

    await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      requestId: 'agent/session-1/turn-2',
      request: {
        contents: [
          { role: 'model', parts: [{ functionCall: { name: 'Read', args: { path: 'package.json' } } }] },
          { role: 'user', parts: [{ functionResponse: { name: 'Read', response: { content: '{}' } } }] },
          { role: 'user', parts: [{ text: 'continue' }] },
        ],
      },
    }).then(res => res.text());

    const assistantWithToolCall = secondRequestArgs.messages.find((msg: any) => {
      return msg.role === 'assistant' && Array.isArray(msg.content)
        && msg.content.some((part: any) => part.type === 'tool-call');
    });
    expect(assistantWithToolCall.content[0]).toEqual({
      type: 'reasoning',
      text: 'hidden DeepSeek plan',
    });
  });

  it('echoes Big Pickle reasoning back when Antigravity replays a tool-call turn without thought parts', async () => {
    const bigPickleRoute: AntigravityRoute = {
      catalogId: 'relay-ai__zen__big-pickle',
      providerId: 'zen',
      providerName: 'OpenCode Zen',
      modelId: 'big-pickle',
      upstreamModelId: 'big-pickle',
      displayName: 'Big Pickle (Relay)',
      npm: '@ai-sdk/openai-compatible',
      apiKey: 'test-key',
      baseURL: 'https://opencode.ai/zen/v1',
      contextWindow: 200_000,
    };
    let secondRequestArgs: any;
    vi.mocked(streamText)
      .mockImplementationOnce(() => ({
        stream: (async function* () {
          yield { type: 'reasoning-start', id: 'reasoning-1' };
          yield { type: 'reasoning-delta', id: 'reasoning-1', text: 'hidden Big Pickle plan' };
          yield { type: 'reasoning-end', id: 'reasoning-1' };
          yield { type: 'tool-call', toolCallId: 'call-1', toolName: 'grep_search', input: { Query: 'NotebookLM' } };
          yield { type: 'finish', finishReason: 'tool-calls', totalUsage: {} };
        })(),
      }) as any)
      .mockImplementationOnce((args: any) => {
        secondRequestArgs = args;
        return {
          stream: (async function* () {
            yield { type: 'text-delta', id: 'text-1', text: 'done' };
            yield { type: 'finish', finishReason: 'stop', totalUsage: {} };
          })(),
        } as any;
      });
    const handle = await start([bigPickleRoute]);

    await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__big-pickle',
      requestId: 'agent/session-1/turn-1',
      request: { contents: [{ role: 'user', parts: [{ text: 'find NotebookLM' }] }] },
    }).then(res => res.text());

    await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__big-pickle',
      requestId: 'agent/session-1/turn-2',
      request: {
        contents: [
          {
            role: 'model',
            parts: [{
              functionCall: { name: 'grep_search', args: { Query: 'NotebookLM' } },
            }],
          },
          {
            role: 'user',
            parts: [{
              functionResponse: {
                name: 'grep_search',
                response: { content: 'No results found' },
              },
            }],
          },
        ],
      },
    }).then(res => res.text());

    const assistantWithToolCall = secondRequestArgs.messages.find((msg: any) => {
      return msg.role === 'assistant' && Array.isArray(msg.content)
        && msg.content.some((part: any) => part.type === 'tool-call');
    });
    expect(assistantWithToolCall.content[0]).toEqual({
      type: 'reasoning',
      text: 'hidden Big Pickle plan',
    });
  });

  it('handles Connect-style StreamGenerateContent path', async () => {
    const handle = await start();
    const res = await postJson(handle, '/google.internal.cloud.code.v1internal.PredictionService/StreamGenerateContent', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'test' }] }] },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/event-stream');
  });

  // --- Unary GenerateContent ---

  it('handles unary (non-streaming) GenerateContent', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:generateContent', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'hello' }] }] },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/json');
    const data = await res.json();
    expect(data.response.candidates[0].content.parts[0].text).toBe('Mocked unary response');
    expect(data.response.candidates[0].finishReason).toBe('STOP');
  });

  it.each(['  ', '<thi'])('keeps an inline thought private across a native reasoning boundary (%s)', async prefix => {
    const suffix = prefix.trim() ? 'nk>extra</think>answer' : '<think>extra</think>answer';
    vi.mocked(generateText).mockResolvedValueOnce({
      content: [{ type: 'text', text: prefix }, { type: 'reasoning', text: 'why' }, { type: 'text', text: suffix }],
      text: prefix + suffix, reasoning: [{ type: 'reasoning', text: 'why' }], toolCalls: [], finishReason: 'stop',
    } as never);
    const res = await postJson(await start(), '/v1internal:generateContent', requestBody);
    const parts = (await res.json()).response.candidates[0].content.parts;
    expect(parts.filter((p: any) => !p.thought)).toEqual([{ text: 'answer' }]);
    expect(parts.filter((p: any) => p.thought).map((p: any) => p.text).join('')).toBe('whyextra');
  });

  it('filters leading inline thoughts even when native reasoning came first', async () => {
    const text = '<think>extra</think>answer';
    vi.mocked(generateText).mockResolvedValueOnce({
      content: [{ type: 'reasoning', text: 'why' }, { type: 'text', text }],
      text, reasoning: [{ type: 'reasoning', text: 'why' }], toolCalls: [], finishReason: 'stop',
    } as never);
    const res = await postJson(await start(), '/v1internal:generateContent', requestBody);
    const parts = (await res.json()).response.candidates[0].content.parts;
    expect(parts.filter((p: any) => p.thought).map((p: any) => p.text).join('')).toBe('whyextra');
    expect(parts.filter((p: any) => !p.thought)).toEqual([{ text: 'answer' }]);
  });

  it('preserves the order of collected Cloud Code tools, thoughts and text', async () => {
    const prefix = '<think>why</think>start';
    vi.mocked(generateText).mockResolvedValueOnce({
      content: [{ type: 'text', text: prefix }, readTool, { type: 'reasoning', text: 'plan' }, { type: 'text', text: 'end' }],
      text: prefix + 'end', reasoning: [{ type: 'reasoning', text: 'plan' }], toolCalls: [readTool], finishReason: 'tool-calls',
    } as never);
    const res = await postJson(await start(), '/v1internal:generateContent', requestBody);
    expect((await res.json()).response.candidates[0].content.parts).toEqual([
      { text: 'why', thought: true }, { text: 'start' }, { functionCall: { name: 'read', args: readTool.input } },
      { text: 'plan', thought: true }, { text: 'end' },
    ]);
  });

  it('separates unary reasoning from visible response text', async () => {
    vi.mocked(generateText).mockResolvedValueOnce({
      reasoning: 'hidden plan',
      text: 'visible answer',
      toolCalls: [],
      finishReason: 'stop',
      usage: { inputTokens: 5, outputTokens: 10 },
    } as any);
    const handle = await start();

    const res = await postJson(handle, '/v1internal:generateContent', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [{ role: 'user', parts: [{ text: 'hello' }] }] },
    });

    expect(res.status).toBe(200);
    const data = await res.json();
    const parts = data.response.candidates[0].content.parts;
    expect(JSON.stringify(parts)).not.toContain('<thinking>');
    expect(parts).toEqual([
      { text: 'hidden plan', thought: true },
      { text: 'visible answer' },
    ]);
  });

  it('preserves alt=sse query parameter', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent?alt=sse', {
      model: 'relay-ai__zen__deepseek-v4-flash-free',
      request: { contents: [] },
    });
    expect(res.status).toBe(200);
  });

  // --- Connect protocol headers ---

  it('includes grpc-status header on success', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:loadCodeAssist', {});
    expect(res.headers.get('grpc-status')).toBe('0');
  });

  it('includes grpc-status header on error', async () => {
    const handle = await start();
    const res = await postJson(handle, '/v1internal:streamGenerateContent', {
      model: 'nonexistent-model',
      request: { contents: [] },
    });
    expect(res.status).toBe(403);
    expect(res.headers.get('grpc-status')).toBe('13');
  });

  // --- Protobuf rejection ---

  it('rejects protobuf content-type with 415', async () => {
    const handle = await start();
    const res = await fetchGateway(handle, '/v1internal:loadCodeAssist', {
      method: 'POST',
      headers: { 'content-type': 'application/connect+proto' },
      body: Buffer.from([0, 0, 0, 0, 10]),
    });
    expect(res.status).toBe(415);
  });

  // --- Pseudo tool calls in text ---

  it.each([
    { name: 'read', arguments: null },
    { name: 'read', parameters: null, args: {} },
    { type: 'function', function: { name: 'read', parameters: null } },
  ])('keeps explicit null arguments as text (#%#)', value => {
    expect(parsePseudoToolCall(JSON.stringify(value), new Set(['read']))).toBeNull();
  });

  it('only treats JSON text as a tool call when the tool was offered', () => {
    const declared = new Set(['call_mcp_tool']);
    const asToolCall = JSON.stringify({ name: 'call_mcp_tool', arguments: { ServerName: 'x' } });
    expect(parsePseudoToolCall(asToolCall, declared)).toEqual({
      name: 'call_mcp_tool',
      args: { ServerName: 'x' },
    });

    // A model answering with plain JSON must stay text, not become a tool named "Alice".
    expect(parsePseudoToolCall(JSON.stringify({ name: 'Alice', age: 30 }), declared)).toBeNull();
    expect(parsePseudoToolCall(asToolCall, new Set())).toBeNull();
  });

  // --- Health & Close ---

  it('serves GET health check', async () => {
    const handle = await start();
    const res = await fetchGateway(handle, '/');
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.status).toBe('ok');
  });

  it('closes cleanly', async () => {
    const handle = await start();
    await handle.close();
    await expect(
      fetchGateway(handle, '/').catch(() => { throw new Error('connection refused'); })
    ).rejects.toThrow();
  });
});
