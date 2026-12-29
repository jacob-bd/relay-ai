import { describe, expect, it, vi } from 'vitest';
import { simulateReadableStream } from 'ai';
import { MockLanguageModelV4 } from 'ai/test';
import type { LanguageModelV4StreamPart } from '@ai-sdk/provider';
import {
  translateResponsesInput,
  translateResponsesRequest,
  translateResponsesTools,
  responsesErrorBody,
  buildCompactionResponseBody,
  appendCompactionInstruction,
  decodeCompactionContent,
  COMPACTION_SUMMARY_INSTRUCTION,
} from '../src/codex-responses-adapter.js';

describe('translateResponsesRequest max_output_tokens', () => {
  const body = { model: 'meta/muse-spark-1.3-contributor', input: 'whats ur name?', max_output_tokens: 65536 };

  it('avoids the Anthropic SDK 4096-token fallback for bridged Gemini workers', () => {
    const metadata = { providerId: 'antigravity', upstreamModelId: 'anthropic-antigravity__gemini-3.8-flash-medium[1m]' };
    const request = { model: 'gpt-6-luna', input: 'implement the fix' };
    expect(translateResponsesRequest(request, '@ai-sdk/anthropic', metadata).maxOutputTokens).toBe(65536);
    expect(translateResponsesRequest({ ...request, max_output_tokens: 12000 }, '@ai-sdk/anthropic', metadata).maxOutputTokens).toBe(12000);
    expect(translateResponsesRequest(request, '@ai-sdk/openai-compatible', { providerId: 'deepseek' }).maxOutputTokens).toBeUndefined();
    expect(translateResponsesRequest(request, '@ai-sdk/anthropic', { providerId: 'claude-code' }).maxOutputTokens).toBeUndefined();
  });

  it('drops the cap on OpenRouter, whose credit pre-check 402s on a blind 65536 (issue #72)', () => {
    expect(translateResponsesRequest(body, '@openrouter/ai-sdk-provider', {
      providerId: 'openrouter',
    }).maxOutputTokens).toBeUndefined();
  });

  it('drops the cap for a custom endpoint pointed at OpenRouter', () => {
    expect(translateResponsesRequest(body, '@ai-sdk/openai-compatible', {
      providerId: 'custom-openai-1',
      apiBaseUrl: 'https://openrouter.ai/api/v1',
    }).maxOutputTokens).toBeUndefined();
  });

  it('keeps the cap for every other provider', () => {
    expect(translateResponsesRequest(body, '@ai-sdk/google', {
      providerId: 'google',
    }).maxOutputTokens).toBe(65536);
    expect(translateResponsesRequest(body, '@ai-sdk/anthropic').maxOutputTokens).toBe(65536);
  });
});

describe('translateResponsesRequest', () => {
  it('pairs results with the preceding tool when later turns reuse a call id', () => {
    const params = translateResponsesInput([
      { type: 'function_call', call_id: 'same::ts::first', namespace: 'mcp__repo', name: 'read', arguments: '{}' },
      { type: 'function_call_output', call_id: 'same', output: 'contents' },
      { type: 'custom_tool_call', call_id: 'same', name: 'exec', input: 'read()' },
      { type: 'custom_tool_call_output', call_id: 'same', output: 'result' },
      { type: 'function_call', call_id: 'same', name: 'save', arguments: '{}' },
      { type: 'function_call_output', call_id: 'same', output: 'ok' },
    ], undefined, '@ai-sdk/google');
    const names = params.messages.flatMap(m => m.role === 'tool'
      ? m.content.flatMap(part => part.type === 'tool-result' ? [part.toolName] : []) : []);
    expect(names).toEqual(['mcp__repo__read', 'exec', 'save']);
  });

  it('preserves the fallback for results recorded before their call', () => {
    const params = translateResponsesInput([
      { type: 'function_call_output', call_id: 'later', output: 'ok' },
      { type: 'function_call', call_id: 'later', name: 'save', arguments: '{}' },
    ], undefined, '@ai-sdk/google');
    expect(params.messages[0]).toMatchObject({ role: 'tool', content: [{ toolName: 'save' }] });
  });

  it.each(['custom_tool_call', 'tool_search_call'] as const)('preserves a signed %s on Google replay', type => {
    const params = translateResponsesInput([
      { type, call_id: 'google_replay::ts::original-signature', name: 'exec', input: 'read()', arguments: { query: 'read' } } as any,
    ], undefined, '@ai-sdk/google');
    const part = (params.messages.find(message => message.role === 'assistant')!.content as any[])[0];
    expect(part.toolCallId).toBe('google_replay');
    expect(part.providerOptions).toEqual({ google: { thoughtSignature: 'original-signature' } });
  });
  it('maps string input to user message', () => {
    const params = translateResponsesRequest({
      model: 'claude-sonnet-4-6',
      input: 'hello',
      instructions: 'be helpful',
    }, '@ai-sdk/anthropic');
    expect(params.instructions).toBe('be helpful');
    expect(params.messages).toEqual([{ role: 'user', content: [{ type: 'text', text: 'hello' }] }]);
  });

  it('merges developer role and instructions into system', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        { role: 'developer', content: 'dev rules' },
        { role: 'user', content: 'hi' },
      ],
      instructions: 'extra',
    }, '@ai-sdk/anthropic');
    expect(params.instructions).toBe('dev rules\nextra');
    expect(params.messages).toHaveLength(1);
    expect(params.messages[0]!.role).toBe('user');
  });

  it('preserves input images alongside text when translating a user message', () => {
    const params = translateResponsesRequest({
      model: 'gemini-3.1-pro',
      input: [{
        role: 'user',
        content: [
          { type: 'input_text', text: 'Describe this image' },
          { type: 'input_image', image_url: 'data:image/png;base64,aGVsbG8=' },
        ],
      }],
    }, '@ai-sdk/google');

    expect(params.messages).toEqual([{
      role: 'user',
      content: [
        { type: 'text', text: 'Describe this image' },
        { type: 'image', image: 'data:image/png;base64,aGVsbG8=' },
      ],
    }]);
  });

  it('prepends user placeholder when first message is assistant', () => {
    const params = translateResponsesInput([
      { role: 'assistant', content: 'prior' },
    ], undefined, '@ai-sdk/anthropic');
    expect(params.messages[0]!.role).toBe('user');
    expect(params.messages[1]!.role).toBe('assistant');
  });

  it('maps function_call and function_call_output for tool round-trip', () => {
    const params = translateResponsesInput([
      { type: 'function_call', id: 'fc_1', call_id: 'call_1', name: 'Read', arguments: '{"path":"a"}' },
      { type: 'function_call_output', call_id: 'call_1', output: 'file body' },
    ], undefined, '@ai-sdk/xai');
    expect(params.messages).toHaveLength(3);
    expect(params.messages[0]!.role).toBe('user');
    const assistant = params.messages[1] as { role: string; content: unknown[] };
    expect(assistant.role).toBe('assistant');
    expect(assistant.content[0]).toMatchObject({ type: 'tool-call', toolCallId: 'call_1', toolName: 'Read' });
    const toolMsg = params.messages[2] as { role: string; content: unknown[] };
    expect(toolMsg.role).toBe('tool');
    expect(toolMsg.content[0]).toMatchObject({ type: 'tool-result', toolCallId: 'call_1' });
  });

  it('decodes thought signature from call_id for Google', () => {
    const params = translateResponsesInput([
      { type: 'function_call_output', call_id: 'call_1__ts__U0lH', output: 'ok' },
    ], undefined, '@ai-sdk/google');
    // name unknown without prior call — still parses call_id
    expect(params.messages[0]).toMatchObject({ role: 'tool' });
  });

  it('maps reasoning item before function_call for DeepSeek round-trip', () => {
    const params = translateResponsesInput([
      {
        type: 'reasoning',
        id: 'rs_1',
        summary: [{ type: 'summary_text', text: 'planning tool use' }],
      },
      { type: 'function_call', id: 'fc_1', call_id: 'call_1', name: 'Read', arguments: '{}' },
      { type: 'function_call_output', call_id: 'call_1', output: 'ok' },
    ], undefined, '@ai-sdk/openai-compatible');
    const assistant = params.messages[1] as { role: string; content: unknown[] };
    expect(assistant.role).toBe('assistant');
    expect(assistant.content[0]).toMatchObject({ type: 'reasoning', text: 'planning tool use' });
    expect(assistant.content[1]).toMatchObject({ type: 'tool-call', toolCallId: 'call_1' });
  });

  it('maps reasoning item before custom_tool_call for DeepSeek round-trip', () => {
    const params = translateResponsesInput([
      {
        type: 'reasoning',
        id: 'rs_1',
        summary: [{ type: 'summary_text', text: 'planning the exec call' }],
      },
      { type: 'custom_tool_call', id: 'ctc_1', call_id: 'call_1', name: 'exec', input: 'console.log(1)' },
      { type: 'custom_tool_call_output', call_id: 'call_1', output: 'ok' },
    ], undefined, '@ai-sdk/openai-compatible');
    const assistant = params.messages[1] as { role: string; content: unknown[] };
    expect(assistant.role).toBe('assistant');
    expect(assistant.content[0]).toMatchObject({ type: 'reasoning', text: 'planning the exec call' });
    expect(assistant.content[1]).toMatchObject({ type: 'tool-call', toolCallId: 'call_1', toolName: 'exec' });
  });

  it('maps reasoning item before tool_search_call for DeepSeek round-trip', () => {
    const params = translateResponsesInput([
      {
        type: 'reasoning',
        id: 'rs_1',
        summary: [{ type: 'summary_text', text: 'searching for a tool' }],
      },
      { type: 'tool_search_call', id: 'ts_1', call_id: 'call_1', arguments: '{"query":"docs"}' },
    ], undefined, '@ai-sdk/openai-compatible');
    const assistant = params.messages[1] as { role: string; content: unknown[] };
    expect(assistant.role).toBe('assistant');
    expect(assistant.content[0]).toMatchObject({ type: 'reasoning', text: 'searching for a tool' });
    expect(assistant.content[1]).toMatchObject({ type: 'tool-call', toolCallId: 'call_1' });
  });

  it('forwards max_output_tokens', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: 'x',
      max_output_tokens: 8192,
    }, '@ai-sdk/anthropic');
    expect(params.maxOutputTokens).toBe(8192);
  });

  it('carries request-scoped headers into the SDK call', () => {
    const params = translateResponsesRequest({
      model: 'deepseek-v4-flash',
      input: 'hello',
    }, '@ai-sdk/openai-compatible', undefined, {
      requestHeaders: { 'x-opencode-session': 'conversation-1' },
    });
    expect(params.headers).toEqual({ 'x-opencode-session': 'conversation-1' });
  });

  it('limits translated Codex tools when maxTools is set', () => {
    const tools = Array.from({ length: 130 }, (_, i) => ({
      type: 'function' as const,
      name: `tool_${i}`,
      parameters: { type: 'object', properties: {} },
    }));

    const params = translateResponsesRequest(
      { model: 'm', input: 'hi', tools },
      '@ai-sdk/groq',
      undefined,
      { maxTools: 128 },
    );

    expect(Object.keys(params.tools ?? {})).toHaveLength(128);
    expect(params.tools?.tool_127).toBeDefined();
    expect(params.tools?.tool_128).toBeUndefined();
  });

  it('merges OpenAI effort with encrypted reasoning options', () => {
    const params = translateResponsesRequest({
      model: 'gpt-5.5',
      input: 'x',
      reasoning: { effort: 'high' },
    }, '@ai-sdk/openai');
    expect(params.providerOptions?.openai).toMatchObject({
      store: false,
      include: ['reasoning.encrypted_content'],
      reasoningEffort: 'high',
    });
  });

  it('merges Google effort with includeThoughts', () => {
    const params = translateResponsesRequest({
      model: 'gemini-2.5-pro',
      input: 'x',
      reasoning: { effort: 'high' },
    }, '@ai-sdk/google');
    expect(params.providerOptions?.google?.thinkingConfig).toMatchObject({
      includeThoughts: true,
      thinkingBudget: 8192,
    });
  });

  it('maps OpenRouter effort through provider metadata', () => {
    const params = translateResponsesRequest({
      model: 'z-ai/glm-5.2',
      input: 'x',
      reasoning: { effort: 'high' },
    }, '@openrouter/ai-sdk-provider', {
      providerId: 'openrouter',
      supportedParameters: ['reasoning'],
    });
    expect(params.providerOptions?.openrouter).toEqual({
      reasoning: {
        effort: 'high',
        exclude: false,
      },
    });
  });

  it('applies reasoning effort using upstreamModelId, not the gateway/catalog slug in body.model', () => {
    const params = translateResponsesRequest({
      model: 'xai-oauth__grok-4.5',
      input: 'x',
      reasoning: { effort: 'high' },
    }, '@ai-sdk/xai', { upstreamModelId: 'grok-4.5' });
    expect(params.providerOptions?.xai).toMatchObject({ reasoningEffort: 'high' });
  });

  it('does not apply reasoning effort when only the prefixed slug is available (regression guard)', () => {
    const params = translateResponsesRequest({
      model: 'xai-oauth__grok-4.5',
      input: 'x',
      reasoning: { effort: 'high' },
    }, '@ai-sdk/xai');
    expect(params.providerOptions?.xai).toBeUndefined();
  });

  it('leaves providerOptions unchanged when reasoning is absent', () => {
    const params = translateResponsesRequest({
      model: 'gpt-5.5',
      input: 'x',
    }, '@ai-sdk/openai');
    expect(params.providerOptions).toEqual({
      openai: { store: false, include: ['reasoning.encrypted_content'] },
    });
  });

  it('builds tools from Responses format', () => {
    const tools = translateResponsesTools([
      { type: 'function', name: 'Bash', description: 'run', parameters: { type: 'object', properties: {} } },
    ]);
    expect(tools && Object.keys(tools)).toEqual(['Bash']);
  });

  it('flattens Codex App\'s proprietary namespace-wrapped MCP tools into callable function tools', () => {
    // Codex App wraps MCP server tools in a non-standard {type:"namespace", tools:[...]}
    // envelope. Only the real ChatGPT backend unwraps this server-side; custom Responses
    // API providers must flatten it themselves or the model never sees a callable tool.
    const tools = translateResponsesTools([
      {
        type: 'namespace',
        name: 'mcp__context7',
        description: 'Use this server to fetch current documentation...',
        tools: [
          { type: 'function', name: 'resolve_library_id', description: 'Resolves a library id', parameters: { type: 'object', properties: {} } },
          { type: 'function', name: 'query_docs', description: 'Query docs', parameters: { type: 'object', properties: { libraryId: { type: 'string' } } } },
        ],
      },
      { type: 'function', name: 'Bash', description: 'run', parameters: { type: 'object', properties: {} } },
    ]);
    expect(tools && Object.keys(tools)).toEqual([
      'mcp__context7__resolve_library_id',
      'mcp__context7__query_docs',
      'Bash',
    ]);
  });

  it('aliases oversized namespace tool names without losing their original identity', () => {
    const namespace = 'mcp__codex_apps__codex_document_control';
    const name = '_get_document_tool_schemas';
    const tools = translateResponsesTools([
      {
        type: 'namespace',
        name: namespace,
        tools: [{ type: 'function', name, description: 'inspect schemas', parameters: { type: 'object', properties: {} } }],
      },
    ]);

    const alias = Object.keys(tools ?? {})[0];
    expect(alias).toBeDefined();
    expect(alias!.length).toBeLessThanOrEqual(64);
    expect(alias).not.toBe(`${namespace}__${name}`);

    const params = translateResponsesRequest({
      model: 'meta/muse-spark-1.3-contributor',
      input: 'hi',
      tools: [{
        type: 'namespace',
        name: namespace,
        tools: [{ type: 'function', name, description: 'inspect schemas', parameters: { type: 'object', properties: {} } }],
      }],
    }, '@openrouter/ai-sdk-provider', { providerId: 'openrouter' });
    expect(params.toolContext?.namespaceByFlatName.get(alias!)).toMatchObject({ namespace, name });
  });
});

describe('Codex MCP namespace tool round-trip (relay-ai/relay-ai#21)', () => {
  const NAMESPACE_TOOLS = [
    {
      type: 'namespace' as const,
      name: 'mcp__context7',
      description: 'docs server',
      tools: [
        { type: 'function' as const, name: 'resolve_library_id', description: 'resolve', parameters: { type: 'object', properties: {} } },
      ],
    },
  ];

  it('splits a flattened namespace tool call back into {namespace, name} for Codex', async () => {
    const { writeResponsesStream, translateResponsesRequest } = await import('../src/codex-responses-adapter.js');
    const params = translateResponsesRequest({ model: 'm', input: 'hi', tools: NAMESPACE_TOOLS }, '@ai-sdk/anthropic');

    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);
    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_1', toolName: 'mcp__context7__resolve_library_id' };
      yield { type: 'tool-input-delta', delta: '{"libraryName":"react"}' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', write, undefined, undefined, { toolContext: params.toolContext });
    const events = parseSseEvents(chunks.join(''));
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    expect(events.find(e => e.event === 'response.output_item.added')!.data.item).toMatchObject({
      type: 'function_call', namespace: 'mcp__context7', name: 'resolve_library_id', id: completed.output[0].id,
    });
    expect(completed.output).toEqual([
      expect.objectContaining({
        type: 'function_call',
        namespace: 'mcp__context7',
        name: 'resolve_library_id',
        arguments: JSON.stringify({ libraryName: 'react' }),
      }),
    ]);
  });

  it('re-joins a replayed {namespace, name} function_call from Codex history into the flat SDK toolName', () => {
    const toolContext = undefined; // built internally by translateResponsesRequest below
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        { type: 'function_call', id: 'fc_1', call_id: 'call_1', name: 'resolve_library_id', namespace: 'mcp__context7', arguments: '{}' },
        { type: 'function_call_output', call_id: 'call_1', output: 'ok' },
      ],
      tools: NAMESPACE_TOOLS,
    }, '@ai-sdk/anthropic');
    void toolContext;

    const assistant = params.messages.find(m => m.role === 'assistant') as { content: Array<{ toolName?: string }> };
    expect(assistant.content[0]).toMatchObject({ type: 'tool-call', toolName: 'mcp__context7__resolve_library_id' });
    const toolResult = params.messages.find(m => m.role === 'tool') as { content: Array<{ toolName?: string }> };
    expect(toolResult.content[0]).toMatchObject({ type: 'tool-result', toolName: 'mcp__context7__resolve_library_id' });
  });

  it('generateResponsesResponse also splits namespace tool calls back into {namespace, name}', async () => {
    vi.resetModules();
    vi.doMock('ai', () => ({
      generateText: vi.fn(async () => ({
        text: '',
        reasoningText: '',
        toolCalls: [{ toolCallId: 'call_1', toolName: 'mcp__context7__resolve_library_id', input: { libraryName: 'react' } }],
        usage: { inputTokens: 1, outputTokens: 2 },
      })),
      streamText: vi.fn(),
      tool: vi.fn((spec: unknown) => spec),
      jsonSchema: vi.fn((schema: unknown) => schema),
    }));
    const { generateResponsesResponse, translateResponsesRequest } = await import('../src/codex-responses-adapter.js');
    const params = translateResponsesRequest({ model: 'm', input: 'hi', tools: NAMESPACE_TOOLS }, '@ai-sdk/anthropic');
    const body = await generateResponsesResponse({} as never, params, 'm');
    const call = (body.output as any[]).find(item => item.type === 'function_call');
    expect(call).toMatchObject({ namespace: 'mcp__context7', name: 'resolve_library_id' });

    vi.doUnmock('ai');
    vi.resetModules();
  });
});

describe('Codex sub-agent tool argument normalization', () => {
  it('removes empty optional fields and keeps structured items when both forms are emitted', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_agent', toolName: 'spawn_agent' };
      yield {
        type: 'tool-input-delta',
        delta: JSON.stringify({
          fork_context: false,
          items: [{ type: 'text', text: 'Summarize the README.' }],
          message: '',
          model: '',
          reasoning_effort: '',
          service_tier: '',
        }),
      };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', chunk => chunks.push(chunk));
    const completed = parseSseEvents(chunks.join('')).find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output).toEqual([
      expect.objectContaining({
        type: 'function_call',
        name: 'spawn_agent',
        arguments: JSON.stringify({
          fork_context: false,
          items: [{ type: 'text', text: 'Summarize the README.' }],
        }),
      }),
    ]);
  });

  it('keeps the plain message when the model emits an empty items array', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_agent', toolName: 'spawn_agent' };
      yield {
        type: 'tool-input-delta',
        delta: JSON.stringify({ items: [], message: 'Read the README.' }),
      };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', chunk => chunks.push(chunk));
    const completed = parseSseEvents(chunks.join('')).find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output[0].arguments).toBe(JSON.stringify({ message: 'Read the README.' }));
  });

  it('normalizes namespace-qualified collaboration spawn_agent calls', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_agent', toolName: 'collaboration__spawn_agent' };
      yield {
        type: 'tool-input-delta',
        delta: JSON.stringify({
          agent_type: 'worker',
          message: 'Summarize the README.',
          model: '',
          reasoning_effort: '',
          task_name: 'README summary',
        }),
      };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', chunk => chunks.push(chunk));
    const completed = parseSseEvents(chunks.join('')).find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output[0].arguments).toBe(JSON.stringify({
      agent_type: 'worker',
      message: 'Summarize the README.',
      task_name: 'README summary',
    }));
  });
});

describe('Codex additional_tools input lifting (relay-ai/relay-ai#21)', () => {
  it('lifts an additional_tools input item into the top-level tool set', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        { type: 'additional_tools', role: 'developer', tools: [
          { type: 'function', name: 'turn_local_tool', description: 'x', parameters: { type: 'object', properties: {} } },
        ] } as never,
        { role: 'user', content: 'hi' },
      ],
    }, '@ai-sdk/anthropic');
    expect(Object.keys(params.tools ?? {})).toContain('turn_local_tool');
  });
});

describe('Codex custom tool (apply_patch) round-trip (relay-ai/relay-ai#21)', () => {
  it('preserves code-mode exec from additional namespace tools through call and history replay', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const code = 'text(await tools.exec_command({cmd:"pwd"}));';
    const tools = [{ type: 'namespace' as const, name: 'functions', tools: [
      { type: 'custom' as const, name: 'exec', description: 'Run JavaScript code' },
      { type: 'function' as const, name: 'wait', parameters: { type: 'object', properties: {} } },
    ] }];
    const params = translateResponsesRequest({ model: 'm', input: [
      { type: 'additional_tools', tools },
      { role: 'user', content: 'Run pwd' },
    ] }, '@ai-sdk/anthropic');
    expect(Object.keys(params.tools ?? {})).toEqual(['exec', 'functions__wait']);
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'tool-input-start', id: 'call_exec', toolName: 'exec' };
      yield { type: 'tool-input-delta', delta: JSON.stringify({ input: code }) };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }
    await writeResponsesStream(stream(), 'm', c => chunks.push(c), undefined, undefined, { toolContext: params.toolContext });
    const completed = parseSseEvents(chunks.join('')).find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output[0]).toMatchObject({ type: 'custom_tool_call', name: 'exec', input: code });
    expect(completed.output[0].id).toMatch(/^ctc_/);
    const events = parseSseEvents(chunks.join(''));
    expect(events.find(e => e.event === 'response.output_item.added')!.data.item).toMatchObject({
      type: 'custom_tool_call', name: 'exec', input: '', id: completed.output[0].id,
    });
    expect(events.filter(e => e.event === 'response.custom_tool_call_input.delta').map(e => e.data.delta).join('')).toBe(code);
    expect(events.find(e => e.event === 'response.custom_tool_call_input.done')!.data.input).toBe(code);
    expect(events.some(e => e.event.startsWith('response.function_call_arguments.'))).toBe(false);
    const replay = translateResponsesRequest({ model: 'm', tools, input: [
      completed.output[0],
      { type: 'custom_tool_call_output', call_id: 'call_exec', output: '/workspace' },
    ] }, '@ai-sdk/anthropic');
    expect(replay.messages.filter(m => m.role === 'assistant' || m.role === 'tool').map(m => m.content)).toEqual([
      [expect.objectContaining({ type: 'tool-call', toolName: 'exec', input: { input: code } })],
      [expect.objectContaining({ type: 'tool-result', toolName: 'exec' })],
    ]);
  });

  const CUSTOM_TOOLS = [{ type: 'custom' as const, name: 'apply_patch', description: 'apply a patch' }];

  it('exposes a custom tool as a callable SDK tool', () => {
    const params = translateResponsesRequest({ model: 'm', input: 'hi', tools: CUSTOM_TOOLS }, '@ai-sdk/anthropic');
    expect(Object.keys(params.tools ?? {})).toContain('apply_patch');
  });

  it('emits a custom_tool_call (not function_call) when the model calls apply_patch, unwrapping the raw patch text', async () => {
    const { writeResponsesStream, translateResponsesRequest } = await import('../src/codex-responses-adapter.js');
    const params = translateResponsesRequest({ model: 'm', input: 'hi', tools: CUSTOM_TOOLS }, '@ai-sdk/anthropic');

    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);
    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_1', toolName: 'apply_patch' };
      yield { type: 'tool-input-delta', delta: '{"input":"*** Begin Patch\\n*** End Patch"}' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', write, undefined, undefined, { toolContext: params.toolContext });
    const events = parseSseEvents(chunks.join(''));
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output).toEqual([
      expect.objectContaining({ type: 'custom_tool_call', name: 'apply_patch', input: '*** Begin Patch\n*** End Patch' }),
    ]);
    // Native Codex validates item id prefixes when history is replayed — ctc_ for custom calls.
    expect(completed.output[0].id).toMatch(/^ctc_/);
  });

  it('re-joins a replayed custom_tool_call from Codex history into an SDK tool-call', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        { type: 'custom_tool_call', id: 'fc_1', call_id: 'call_1', name: 'apply_patch', input: '*** Begin Patch\n*** End Patch' } as never,
        { type: 'custom_tool_call_output', call_id: 'call_1', output: 'applied' } as never,
      ],
      tools: CUSTOM_TOOLS,
    }, '@ai-sdk/anthropic');
    const assistant = params.messages.find(m => m.role === 'assistant') as { content: Array<{ toolName?: string }> };
    expect(assistant.content[0]).toMatchObject({ type: 'tool-call', toolName: 'apply_patch' });
    const toolResult = params.messages.find(m => m.role === 'tool') as { content: Array<{ toolName?: string }> };
    expect(toolResult.content[0]).toMatchObject({ type: 'tool-result', toolName: 'apply_patch' });
  });
});

describe('tool output images', () => {
  const VIEW_IMAGE_TOOLS = [{ type: 'function' as const, name: 'view_image', description: 'view an image', parameters: { type: 'object', properties: {} } }];

  it('moves images out of the tool result into a follow-up user message', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        { type: 'function_call', call_id: 'call_1', name: 'view_image', arguments: '{}' },
        {
          type: 'function_call_output',
          call_id: 'call_1',
          output: [{ type: 'input_image', image_url: 'data:image/png;base64,AAAA' }],
        },
      ],
      tools: VIEW_IMAGE_TOOLS,
    } as never, '@ai-sdk/openai-compatible');

    const toolMessage = params.messages.find(m => m.role === 'tool');
    const toolText = JSON.stringify(toolMessage);
    expect(toolText).toContain('image attached');
    expect(toolText).not.toContain('base64,AAAA');

    const imageMessage = params.messages.find(
      m => m.role === 'user' && Array.isArray(m.content)
        && m.content.some(p => (p as { type?: string }).type === 'image'),
    );
    expect(JSON.stringify(imageMessage)).toContain('data:image/png;base64,AAAA');
  });

  it('moves images out of a custom tool result into a follow-up user message', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        { type: 'custom_tool_call', call_id: 'call_1', name: 'exec', input: '{}' },
        {
          type: 'custom_tool_call_output',
          call_id: 'call_1',
          output: [
            { type: 'input_text', text: 'Script completed' },
            { type: 'input_image', image_url: 'data:image/png;base64,AAAA' },
          ],
        },
      ],
      tools: [{ type: 'custom', name: 'exec', description: 'run a command' }],
    } as never, '@ai-sdk/openai-compatible');

    const toolMessage = params.messages.find(m => m.role === 'tool');
    const toolText = JSON.stringify(toolMessage);
    expect(toolText).toContain('Script completed');
    expect(toolText).not.toContain('base64,AAAA');

    const imageMessage = params.messages.find(
      m => m.role === 'user' && Array.isArray(m.content)
        && m.content.some(p => (p as { type?: string }).type === 'image'),
    );
    expect(JSON.stringify(imageMessage)).toContain('data:image/png;base64,AAAA');
  });

  it('leaves tool outputs without images unchanged', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        { type: 'function_call', call_id: 'call_1', name: 'Read', arguments: '{}' },
        { type: 'function_call_output', call_id: 'call_1', output: 'file contents' },
      ],
    } as never, '@ai-sdk/openai-compatible');

    const toolMessage = params.messages.find(m => m.role === 'tool');
    expect(JSON.stringify(toolMessage)).toContain('file contents');
    expect(params.messages.some(
      m => m.role === 'user' && Array.isArray(m.content)
        && m.content.some(p => (p as { type?: string }).type === 'image'),
    )).toBe(false);
  });
});

describe('Codex native tool_search round-trip (relay-ai/relay-ai#21, defensive/unverified live)', () => {
  it('converts a native tool_search managed tool into a callable SDK function tool', () => {
    const params = translateResponsesRequest({ model: 'm', input: 'hi', tools: [{ type: 'tool_search' } as never] }, '@ai-sdk/anthropic');
    expect(Object.keys(params.tools ?? {})).toContain('tool_search');
  });

  it('emits a tool_search_call (not function_call) when the model calls tool_search', async () => {
    const { writeResponsesStream, translateResponsesRequest } = await import('../src/codex-responses-adapter.js');
    const params = translateResponsesRequest({ model: 'm', input: 'hi', tools: [{ type: 'tool_search' } as never] }, '@ai-sdk/anthropic');

    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);
    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_1', toolName: 'tool_search' };
      yield { type: 'tool-input-delta', delta: '{"query":"browser","limit":"5"}' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', write, undefined, undefined, { toolContext: params.toolContext });
    const events = parseSseEvents(chunks.join(''));
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output).toEqual([
      expect.objectContaining({ type: 'tool_search_call', execution: 'client', arguments: { query: 'browser', limit: 5 } }),
    ]);
    // Native Codex validates item id prefixes when history is replayed — tsc_ for tool searches.
    expect(completed.output[0].id).toMatch(/^tsc_/);
    expect(events.find(e => e.event === 'response.output_item.added')!.data.item).toMatchObject({
      type: 'tool_search_call', execution: 'client', id: completed.output[0].id,
    });
    expect(events.some(e => e.event.startsWith('response.function_call_arguments.'))).toBe(false);
  });

  it('ingests deferred namespaced tools surfaced by a tool_search_output history item so they become callable', () => {
    const params = translateResponsesRequest({
      model: 'm',
      input: [
        {
          type: 'tool_search_output',
          call_id: 'call_1',
          tools: [
            {
              type: 'namespace', name: 'mcp__storefront_builder',
              tools: [{ type: 'function', name: 'list_sessions', description: 'x', parameters: { type: 'object', properties: {} } }],
            },
          ],
        } as never,
      ],
    }, '@ai-sdk/anthropic');
    expect(Object.keys(params.tools ?? {})).toContain('mcp__storefront_builder__list_sessions');
  });
});

describe('Codex remote compaction v2 synthesis (relay-ai/relay-ai#21 follow-up)', () => {
  it('builds a response with exactly one output item of type "compaction" carrying the summary', async () => {
    const { buildCompactionResponseBody, decodeCompactionContent } = await import('../src/codex-responses-adapter.js');
    const body = buildCompactionResponseBody('the running summary', 'deepseek-v4-pro');
    expect(body.status).toBe('completed');
    const output = body.output as Array<Record<string, unknown>>;
    expect(output).toHaveLength(1);
    expect(output[0]!.type).toBe('compaction');
    expect(typeof output[0]!.encrypted_content).toBe('string');
    expect(decodeCompactionContent(output[0]!.encrypted_content as string)).toBe('the running summary');
    // Must NOT contain reasoning/message items — that is exactly what Codex rejects.
    expect(output.some(it => it.type === 'reasoning' || it.type === 'message')).toBe(false);
  });

  it('emits an SSE stream whose only output item is a compaction item + response.completed', async () => {
    const { writeCompactionSse } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    writeCompactionSse('summary text', 'm', c => chunks.push(c));
    const events = parseSseEvents(chunks.join(''));
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output).toHaveLength(1);
    expect(completed.output[0].type).toBe('compaction');
    const doneItems = events
      .filter(e => e.event === 'response.output_item.done')
      .map(e => e.data.item);
    expect(doneItems).toHaveLength(1);
    expect(doneItems[0].type).toBe('compaction');
    expect(chunks.join('')).not.toContain('"type":"message"');
    expect(chunks.join('')).not.toContain('"type":"reasoning"');
  });

  it('decodes a replayed compaction input item back into a readable summary message for the model', () => {
    const encrypted = (buildCompactionResponseBody('earlier work: fixed the parser', 'm').output as Array<Record<string, unknown>>)[0]!.encrypted_content as string;
    const params = translateResponsesInput([
      { type: 'compaction', encrypted_content: encrypted } as never,
      { role: 'user', content: 'continue' },
    ], undefined, '@ai-sdk/anthropic');
    const joined = JSON.stringify(params.messages);
    expect(joined).toContain('earlier work: fixed the parser');
  });

  it('appendCompactionInstruction adds a trailing user message instructing the model to summarize', () => {
    const out = appendCompactionInstruction({ messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] as never });
    const last = out.messages[out.messages.length - 1] as { role: string; content: Array<{ text?: string }> };
    expect(last.role).toBe('user');
    expect(last.content[0]!.text).toBe(COMPACTION_SUMMARY_INSTRUCTION);
  });

  it('tolerates an undecodable encrypted_content without throwing (foreign/real-backend item)', () => {
    expect(decodeCompactionContent('not-our-base64-json')).toBeNull();
    expect(decodeCompactionContent(
      Buffer.from(JSON.stringify({ summary: 'foreign summary without Relay version marker' })).toString('base64'),
    )).toBeNull();
  });
});

describe('Codex remote compaction v2 against a stream-only upstream (ChatGPT login)', () => {
  // chatgpt.com/backend-api/codex answers non-streaming requests with
  // {"detail":"Stream must be set to true"} (HTTP 400). Compaction used generateText,
  // so every compaction on an OAuth route failed and the thread could never shrink.
  const compactionParams = { messages: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'history' }] }] } as never;

  function streamOnlyModel(text: string) {
    return new MockLanguageModelV4({
      doGenerate: async () => {
        throw Object.assign(new Error('Bad Request'), { statusCode: 400, responseBody: '{"detail":"Stream must be set to true"}' });
      },
      doStream: {
        stream: simulateReadableStream({
          chunks: [
            { type: 'stream-start', warnings: [] },
            { type: 'text-start', id: 't1' },
            { type: 'text-delta', id: 't1', delta: text },
            { type: 'text-end', id: 't1' },
            { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } } },
          ] as LanguageModelV4StreamPart[],
          initialDelayInMs: null,
          chunkDelayInMs: null,
        }),
      },
    });
  }

  it('streamCompactionResponse summarizes through a real stream, not a non-streaming call', async () => {
    const { streamCompactionResponse, decodeCompactionContent } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    await streamCompactionResponse(streamOnlyModel('the summary'), compactionParams, 'm', c => chunks.push(c));
    const events = parseSseEvents(chunks.join(''));
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output).toHaveLength(1);
    expect(completed.output[0].type).toBe('compaction');
    expect(decodeCompactionContent(completed.output[0].encrypted_content)).toBe('the summary');
  });

  it('never replaces history with an empty compaction placeholder in either mode', async () => {
    const { generateCompactionResponse, streamCompactionResponse } = await import('../src/codex-responses-adapter.js');
    const write = vi.fn();
    await expect(streamCompactionResponse(streamOnlyModel('  '), compactionParams, 'm', write)).rejects.toThrow(/empty summary/);
    expect(write).not.toHaveBeenCalled();
    await expect(generateCompactionResponse(streamOnlyModel(''), compactionParams, 'm')).rejects.toThrow(/empty summary/);
  });

  it('generateCompactionResponse also streams', async () => {
    const { generateCompactionResponse, decodeCompactionContent } = await import('../src/codex-responses-adapter.js');
    const body = await generateCompactionResponse(streamOnlyModel('summary two'), compactionParams, 'm');
    const output = body.output as Array<Record<string, unknown>>;
    expect(output).toHaveLength(1);
    expect(decodeCompactionContent(output[0]!.encrypted_content as string)).toBe('summary two');
  });

  it('keeps the original upstream error (status and message) when the stream fails', async () => {
    const { streamCompactionResponse } = await import('../src/codex-responses-adapter.js');
    const upstream = Object.assign(new Error('rate limited'), { statusCode: 429 });
    const model = new MockLanguageModelV4({
      doStream: { stream: simulateReadableStream({ chunks: [{ type: 'stream-start', warnings: [] }, { type: 'error', error: upstream }] as LanguageModelV4StreamPart[], initialDelayInMs: null, chunkDelayInMs: null }) },
    });
    await expect(streamCompactionResponse(model, compactionParams, 'm', () => {})).rejects.toBe(upstream);
    await new Promise<void>(resolve => setImmediate(resolve));
  });
});

describe('responsesErrorBody', () => {
  it('returns failed status with error field', () => {
    const body = responsesErrorBody('m', 'Unauthorized', 401);
    expect(body.status).toBe('failed');
    expect(body.created_at).toEqual(expect.any(Number));
    expect(body.error).toMatchObject({ message: 'Unauthorized' });
  });
});

describe('writeResponsesStream', () => {
  it('emits full text SSE sequence', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield { type: 'text-start' };
      yield { type: 'text-delta', text: 'Hello' };
      yield { type: 'text-delta', text: ' world' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', write);
    const joined = chunks.join('');
    expect(joined).toContain('response.created');
    expect(joined).toContain('response.output_text.delta');
    expect(joined).toContain('response.output_text.done');
    expect(joined).toContain('response.content_part.done');
    expect(joined).toContain('response.output_item.done');
    expect(joined).toContain('response.completed');
    expect(joined).toContain('Hello world');
  });

  it('emits function call SSE sequence with arguments.done', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_1', toolName: 'Bash' };
      yield { type: 'tool-input-delta', delta: '{"cmd":' };
      yield { type: 'tool-input-delta', delta: '"ls"}' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', write);
    const joined = chunks.join('');
    expect(joined).toContain('response.function_call_arguments.delta');
    expect(joined).toContain('response.function_call_arguments.done');
    expect(joined).toContain('function_call');
    expect(joined).toContain('\\"cmd\\":\\"ls\\"');
  });

  it('reports periodic progress during a long-running stream, so a stuck/looping generation is visible before it finishes', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    vi.useFakeTimers();
    vi.setSystemTime(0);
    try {
      const chunks: string[] = [];
      const write = (c: string) => chunks.push(c);
      const progressCalls: Array<{ elapsedMs: number; reasoningChars: number; reasoningTail: string }> = [];

      async function* stream() {
        yield { type: 'reasoning-start' };
        yield { type: 'reasoning-delta', text: 'thinking one ' };
        vi.setSystemTime(3500);
        yield { type: 'reasoning-delta', text: 'thinking two ' };
        vi.setSystemTime(7000);
        yield { type: 'reasoning-delta', text: 'thinking three ' };
        yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
      }

      await writeResponsesStream(stream(), 'test-model', write, undefined, p => progressCalls.push(p));

      expect(progressCalls).toHaveLength(2);
      expect(progressCalls[0]!.elapsedMs).toBe(3500);
      expect(progressCalls[1]!.elapsedMs).toBe(7000);
      expect(progressCalls[1]!.reasoningChars).toBe('thinking one thinking two thinking three '.length);
      expect(progressCalls[1]!.reasoningTail).toContain('thinking three');
    } finally {
      vi.useRealTimers();
    }
  });

  it('detects a stuck text-repetition loop and stops the generation instead of streaming forever', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    vi.useFakeTimers();
    vi.setSystemTime(0);
    try {
      const chunks: string[] = [];
      const write = (c: string) => chunks.push(c);
      let yielded = 0;
      // > REPEAT_TAIL_CHARS (200) so each repeat produces an identical trailing tail.
      const repeatedBlock = `The user wants me to summarize this. ${'x'.repeat(180)}`;

      async function* stream() {
        yield { type: 'text-start' };
        for (let i = 0; i < 20; i++) {
          yielded++;
          vi.setSystemTime((i + 1) * 3000);
          yield { type: 'text-delta', text: repeatedBlock };
        }
        yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
      }

      const summaries: Array<{ loopDetected?: string }> = [];
      const forceStops: string[] = [];
      await writeResponsesStream(stream(), 'test-model', write, s => summaries.push(s), undefined, {
        onForceStop: reason => forceStops.push(reason),
      });

      expect(summaries[0]?.loopDetected).toBe('text');
      expect(yielded).toBeLessThan(20);
      expect(chunks.join('')).toContain('generation stopped after detecting a repetition loop');
      // Breaking out of fullStream does NOT cancel the SDK's upstream request (it
      // keeps consuming internally to settle its promises) — the caller must abort.
      expect(forceStops).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('does not execute queued tools after forcibly stopping a repetition loop', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    vi.useFakeTimers();
    vi.setSystemTime(0);
    try {
      const chunks: string[] = [];
      async function* stream() {
        yield { type: 'tool-call', toolCallId: 'c', toolName: 'write', input: {} };
        for (let i = 1; i <= 10; i++) {
          vi.setSystemTime(i * 3000);
          yield { type: 'text-delta', text: 'A'.repeat(250) };
        }
      }
      await writeResponsesStream(stream(), 'm', c => chunks.push(c));
      const events = parseSseEvents(chunks.join(''));
      expect(chunks.join('')).toContain('generation stopped after detecting a repetition loop');
      expect(events.some(e => e.event === 'response.function_call_arguments.done')).toBe(false);
      expect(events.some(e => e.event === 'response.output_item.done' && e.data.item.type === 'function_call')).toBe(false);
      expect(events.at(-1)?.data.response.output.some((item: any) => item.type === 'function_call')).toBe(false);
    } finally { vi.useRealTimers(); }
  });

  it('does not flag naturally short, non-repeating output as a loop', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield { type: 'text-start' };
      yield { type: 'text-delta', text: 'A short, normal, non-repeating summary of the changes.' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    const summaries: Array<{ loopDetected?: string }> = [];
    const forceStops: string[] = [];
    await writeResponsesStream(stream(), 'test-model', write, s => summaries.push(s), undefined, {
      onForceStop: reason => forceStops.push(reason),
    });

    expect(summaries[0]?.loopDetected).toBeUndefined();
    expect(chunks.join('')).not.toContain('generation stopped after detecting a repetition loop');
    expect(forceStops).toHaveLength(0);
  });

  it('recovers leaked DeepSeek DSML tool-call markup into real function_call output', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield { type: 'text-start' };
      yield {
        type: 'text-delta',
        text: '<｜DSML｜tool_calls><｜DSML｜invoke name="exec_command">'
          + '<｜DSML｜parameter name="cmd" string="true">cat src/foo.ts | sed -n \'1,10p\'</｜DSML｜parameter>'
          + '</｜DSML｜invoke></｜DSML｜tool_calls>',
      };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    const summaries: Array<{ dsmlToolCallsRecovered?: number }> = [];
    await writeResponsesStream(stream(), 'test-model', write, s => summaries.push(s));

    expect(summaries[0]?.dsmlToolCallsRecovered).toBe(1);

    // A markup-only answer has one real function call and no provisional text item.
    const events = parseSseEvents(chunks.join(''));
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output).toEqual([
      expect.objectContaining({
        type: 'function_call',
        name: 'exec_command',
        arguments: JSON.stringify({ cmd: "cat src/foo.ts | sed -n '1,10p'" }),
      }),
    ]);
    expect(completed.output.some((item: { type: string }) => item.type === 'message')).toBe(false);
    expect(events.filter(e => e.event === 'response.output_item.added')).toHaveLength(1);
    expect(events.find(e => e.event === 'response.output_item.done')?.data.output_index).toBe(0);
  });

  it.each(['ok', 'none', 'capped', 'quoted', 'unfinished'] as const)('handles a divided DSML marker with the active tool list (%s)', async mode => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const params = translateResponsesRequest({
      model: 'm', input: 'hi', tools: [{ type: 'function', name: 'read' }],
      tool_choice: mode === 'none' ? 'none' : 'auto',
    }, '@ai-sdk/anthropic', undefined, { maxTools: mode === 'capped' ? 0 : 20 });
    const markup = '< | DSML | tool_calls>< | DSML | invoke name="read"></ | DSML | invoke>'
      + (mode === 'unfinished' ? '' : '</ | DSML | tool_calls>');
    const text = mode === 'quoted' ? '```xml\n' + markup + '\n```' : markup;
    async function* stream() {
      yield { type: 'text-start' };
      for (const delta of text) yield { type: 'text-delta', text: delta };
      yield { type: 'finish', finishReason: 'stop' };
    }
    await writeResponsesStream(stream(), 'm', c => chunks.push(c), undefined, undefined, { toolContext: params.toolContext });
    const events = parseSseEvents(chunks.join(''));
    const output = events.at(-1)!.data.response.output;
    const deltas = events.filter(e => e.event === 'response.output_text.delta').map(e => e.data.delta).join('');
    if (mode === 'ok') {
      expect(output).toMatchObject([{ type: 'function_call', name: 'read' }]);
      expect(deltas).toBe('');
    } else {
      expect(output).toMatchObject([{ type: 'message', content: [{ text }] }]);
      expect(deltas).toBe(text);
    }
  });

  it.each(['plan\n', '  plan\n', '\n'.repeat(65)])('keeps DSML prose and indices consistent across a split after %j', async prose => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'text-delta', text: prose };
      yield { type: 'text-delta', text: '<｜DSML｜tool_calls><｜DSML｜invoke name="read"></｜DSML｜invoke></｜DSML｜tool_calls>' };
      yield { type: 'finish', finishReason: 'stop' };
    }
    await writeResponsesStream(stream(), 'm', c => chunks.push(c));
    const events = parseSseEvents(chunks.join(''));
    const output = events.at(-1)!.data.response.output;
    const text = events.filter(e => e.event === 'response.output_text.delta').map(e => e.data.delta).join('');
    expect(text).toBe(prose.trimEnd());
    expect(output.find((item: any) => item.type === 'message')?.content[0].text ?? '').toBe(text);
    expect(output.at(-1)).toMatchObject({ type: 'function_call', name: 'read' });
    for (const { data } of events.filter(e => e.event === 'response.output_item.added')) {
      expect(output[data.output_index]?.id).toBe(data.item.id);
    }
  });

  it('streams ordinary less-than signs and prose before the terminal event', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      for (const text of ['Start ', '<', 'div> and 1 < 2']) yield { type: 'text-delta', text };
      const deltas = parseSseEvents(chunks.join('')).filter(e => e.event === 'response.output_text.delta');
      expect(deltas.map(e => e.data.delta).join('')).toBe('Start <div> and 1 < 2');
      yield { type: 'finish', finishReason: 'stop' };
    }
    await writeResponsesStream(stream(), 'm', c => chunks.push(c));
  });

  it('routes recovered DSML through the same namespace and custom tool mapping as structured calls', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'text-delta', text: 'plan\n<｜DSML｜tool_calls>'
        + '<｜DSML｜invoke name="mcp__server__read"></｜DSML｜invoke>'
        + '<｜DSML｜invoke name="exec"><｜DSML｜parameter name="input" string="true">code</｜DSML｜parameter></｜DSML｜invoke>'
        + '</｜DSML｜tool_calls>' };
      yield { type: 'finish', finishReason: 'stop' };
    }
    await writeResponsesStream(stream(), 'm', chunk => chunks.push(chunk), undefined, undefined, { toolContext: {
      namespaceByFlatName: new Map([['mcp__server__read', { namespace: 'mcp__server', name: 'read' }]]),
      customToolNames: new Set(['exec']),
    } });
    const events = parseSseEvents(chunks.join(''));
    expect(events.filter(e => e.event === 'response.output_text.delta').map(e => e.data.delta).join('')).toBe('plan');
    expect(events.at(-1)?.data.response.output).toMatchObject([
      { type: 'message', content: [{ text: 'plan' }] },
      { type: 'function_call', id: expect.stringMatching(/^fc_/), namespace: 'mcp__server', name: 'read' },
      { type: 'custom_tool_call', id: expect.stringMatching(/^ctc_/), input: 'code' },
    ]);
  });

  it('keeps streaming Responses item id and call_id native-safe when provider signatures exist', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield {
        type: 'tool-input-start',
        id: 'call_1',
        toolName: 'Read',
        providerMetadata: { google: { thoughtSignature: 'SIG' } },
      };
      yield { type: 'tool-input-delta', id: 'call_1', delta: '{"path":"a"}' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'gemini-2.5-pro', write);
    const toolCall = parseSseEvents(chunks.join(''))
      .map(event => event.data.item)
      .find(item => item?.type === 'function_call');

    expect(toolCall.id).toMatch(/^fc_/);
    expect(toolCall.id).not.toBe(toolCall.call_id);
    expect(toolCall.call_id).toBe('call_1');
    expect(toolCall.call_id.length).toBeLessThanOrEqual(64);
  });

  it('retains a signature first supplied by a repeated tool start', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const { splitToolUseId } = await import('../src/proxy-shared.js');
    const start = { type: 'tool-input-start', id: 'sig-repeat', toolName: 'Read' };
    async function* stream() {
      yield start;
      yield { ...start, providerMetadata: { google: { thoughtSignature: 'REPEAT' } } };
      yield { type: 'tool-call', toolCallId: start.id, toolName: start.toolName, input: {} };
      yield { type: 'finish', finishReason: 'tool-calls' };
    }
    await writeResponsesStream(stream(), 'm', () => {});
    expect(splitToolUseId(start.id).thoughtSignature).toBe('REPEAT');
  });

  it('keeps late provider signatures only for confirmed calls', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const { splitToolUseId } = await import('../src/proxy-shared.js');
    const metadata = { google: { thoughtSignature: 'LATE' } };
    async function* stream(id: string, complete: boolean) {
      yield { type: 'tool-input-start', id, toolName: 'Read', providerMetadata: complete ? undefined : metadata };
      yield { type: 'tool-call', toolCallId: id, toolName: 'Read', input: {}, providerMetadata: metadata };
      yield { type: 'finish', finishReason: complete ? 'tool-calls' : 'error' };
    }
    await writeResponsesStream(stream('sig-incomplete', false), 'm', () => {});
    await writeResponsesStream(stream('sig-complete', true), 'm', () => {});
    expect(splitToolUseId('sig-incomplete').thoughtSignature).toBeUndefined();
    expect(splitToolUseId('sig-complete').thoughtSignature).toBe('LATE');
  });

  it('emits each parallel function call instead of overwriting the first one', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield { type: 'tool-input-start', id: 'fc_1', toolName: 'Read' };
      yield { type: 'tool-input-delta', id: 'fc_1', delta: '{"path":"a"}' };
      yield { type: 'tool-input-start', id: 'fc_2', toolName: 'Grep' };
      yield { type: 'tool-input-delta', id: 'fc_2', delta: '{"pattern":"x"}' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'test-model', write);
    const outputDone = parseSseEvents(chunks.join(''))
      .filter(event => event.event === 'response.output_item.done')
      .map(event => event.data.item);

    expect(outputDone).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'function_call', id: 'fc_1', name: 'Read', arguments: '{"path":"a"}' }),
      expect.objectContaining({ type: 'function_call', id: 'fc_2', name: 'Grep', arguments: '{"pattern":"x"}' }),
    ]));
  });

  it('emits reasoning output item for tool-loop round-trip', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield { type: 'reasoning-start', id: 'r1' };
      yield { type: 'reasoning-delta', id: 'r1', text: 'think step' };
      yield { type: 'tool-input-start', id: 'fc_1', toolName: 'Bash' };
      yield { type: 'tool-input-delta', delta: '{}' };
      yield { type: 'finish', totalUsage: { inputTokens: 1, outputTokens: 2 } };
    }

    await writeResponsesStream(stream(), 'deepseek-v4-flash-free', write);
    const joined = chunks.join('');
    expect(joined).toContain('"type":"reasoning"');
    expect(joined).toContain('think step');
    expect(joined).toContain('function_call');
  });

  it('reports stream errors through onDone so they reach the trace log', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);
    const summaries: any[] = [];

    async function* stream() {
      yield { type: 'reasoning-delta', text: 'thinking' };
      yield { type: 'error', error: new Error('personal-team-blocked:spending-limit (HTTP 403)') };
    }

    await writeResponsesStream(stream(), 'grok-4.5', write, s => summaries.push(s));
    expect(summaries).toHaveLength(1);
    expect(summaries[0].errorMessage).toContain('spending-limit');
    expect(summaries[0].reasoningChars).toBe(8);
  });

  it('keeps the upstream status code so the route audit can record it (issue #72)', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const summaries: any[] = [];

    // Shape observed live from OpenRouter's credit pre-check via @openrouter/ai-sdk-provider.
    async function* stream() {
      yield {
        type: 'error',
        error: Object.assign(new Error('This request requires more credits, or fewer max_tokens.'), { statusCode: 402 }),
      };
    }

    await writeResponsesStream(stream(), 'openrouter__meta/muse-spark-1.3-contributor', () => {}, s => summaries.push(s));
    expect(summaries[0].errorStatus).toBe(402);
  });

  it('emits response.failed so provider capability errors are visible in Codex', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield {
        type: 'error',
        error: new Error('No endpoints found that support image input (HTTP 404)'),
      };
    }

    await writeResponsesStream(stream(), 'nvidia/nemotron-3.5-lightning:free', write);

    const events = parseSseEvents(chunks.join(''));
    const failed = events.find(event => event.event === 'response.failed');
    expect(failed?.data.response).toMatchObject({
      status: 'failed',
      error: { message: 'No endpoints found that support image input (HTTP 404)' },
    });
    expect(events.some(event => event.event === 'response.completed')).toBe(false);
  });

  it('emits response.failed when the stream is aborted (idle timeout)', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    async function* stream() {
      yield { type: 'start' };
      yield { type: 'abort', reason: 'The operation was aborted due to timeout' };
    }

    await writeResponsesStream(stream(), 'test-model', write);
    const completed = parseSseEvents(chunks.join(''))
      .filter(event => event.event === 'response.failed')
      .map(event => event.data.response);
    expect(completed).toHaveLength(1);
    expect(completed[0].status).toBe('failed');
    expect(completed[0].error.message).toContain('abort');
  });
});

describe('streamResponsesResponse idle timeout', () => {
  it('aborts a stream whose upstream never sends a single part', async () => {
    const { streamResponsesResponse } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const write = (c: string) => chunks.push(c);

    // Fake LanguageModel whose doStream hangs forever unless aborted —
    // simulates an upstream gateway silently dropping the connection before
    // sending a single byte (observed live with OpenCode Zen).
    const hangingModel = {
      specificationVersion: 'v4' as const,
      provider: 'test',
      modelId: 'test-model',
      supportedUrls: {},
      async doStream(options: { abortSignal?: AbortSignal }) {
        return new Promise((_resolve, reject) => {
          options.abortSignal?.addEventListener('abort', () => {
            reject(new DOMException('Aborted', 'AbortError'));
          });
        });
      },
      async doGenerate(): Promise<never> {
        throw new Error('not used');
      },
    };

    await streamResponsesResponse(
      hangingModel as never,
      { messages: [{ role: 'user', content: [{ type: 'text', text: 'hi' }] }] as never },
      'test-model',
      write,
      undefined,
      undefined,
      { idleTimeoutMs: 100 },
    );

    const completed = parseSseEvents(chunks.join(''))
      .filter(event => event.event === 'response.failed')
      .map(event => event.data.response);
    expect(completed).toHaveLength(1);
    expect(completed[0].status).toBe('failed');
  }, 10_000);
});

describe('Responses incomplete finishes', () => {
  async function toolEvents(parts: import('../src/proxy-shared.js').FullStreamPart[]) {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() { yield* parts; yield { type: 'finish', finishReason: 'tool-calls' }; }
    await writeResponsesStream(stream(), 'm', chunk => chunks.push(chunk));
    return parseSseEvents(chunks.join(''));
  }

  it.each(['', '  ', undefined])('never executes a streamed tool when its id is blank (#%#)', async id => {
    const events = await toolEvents([
      { type: 'tool-input-start', id, toolName: 'Write' },
      { type: 'tool-input-delta', id, delta: '{}' },
      { type: 'tool-input-end', id },
      { type: 'tool-call', toolCallId: id, toolName: 'Write', input: {} },
    ]);
    expect(events.filter(e => e.event === 'response.output_item.done')).toHaveLength(0);
    expect(events.at(-1)?.event).toBe('response.failed');
  });

  it('deduplicates input starts and prefers the completed call to partial and late argument deltas', async () => {
    const start = { type: 'tool-input-start', id: 'a', toolName: 'Read' };
    const events = await toolEvents([
      start, start,
      { type: 'tool-input-delta', id: 'a', delta: '{"path":' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'Read', input: { path: 'a' } },
      { type: 'tool-input-delta', id: 'a', delta: 'late' },
    ]);
    expect(events.filter(e => e.event === 'response.output_item.added')).toHaveLength(1);
    expect(events.filter(e => e.event === 'response.output_item.done')).toHaveLength(1);
    expect(events.at(-1)!.data.response.output).toMatchObject([{ arguments: '{"path":"a"}' }]);
  });

  it('never mixes an unknown explicit id into the current tool', async () => {
    const events = await toolEvents([
      { type: 'tool-input-start', id: 'a', toolName: 'Read' },
      { type: 'tool-input-delta', id: 'other', delta: '{"wrong":true}' },
      { type: 'tool-input-delta', id: 'a', delta: '{"path":"a"}' },
      { type: 'tool-input-end', id: 'a' },
      { type: 'tool-input-delta', id: 'a', delta: 'late' },
    ]);
    expect(events.at(-1)!.data.response.output).toMatchObject([{ arguments: '{"path":"a"}' }]);
  });

  it.each([
    { type: 'tool-input-delta', id: 'b', delta: '{"cmd":' },
    { type: 'tool-input-delta', id: 'b', delta: '[]' },
    { type: 'tool-call', toolCallId: 'b', toolName: 'Bash', input: undefined },
  ])('validates the entire tool batch before completing even the first call (#%#)', async bad => {
    const events = await toolEvents([
      { type: 'tool-call', toolCallId: 'a', toolName: 'Write', input: { file: 'a' } },
      { type: 'tool-input-start', id: 'b', toolName: 'Bash' },
      bad,
    ]);
    expect(events.at(-1)?.event).toBe('response.failed');
    expect(events.some(e => e.event.endsWith('.done'))).toBe(false);
  });

  it('orders terminal items by the indices actually streamed', async () => {
    const events = await toolEvents([
      { type: 'text-delta', text: 'Checking...' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'Read', input: {} },
      { type: 'reasoning-delta', text: 'think' }, { type: 'reasoning-end' },
    ]);
    const output = events.at(-1)!.data.response.output;
    for (const { data } of events.filter(e => e.event === 'response.output_item.done')) {
      expect(output[data.output_index]).toEqual(data.item);
    }
  });

  it('does not invent a name for a malformed tool', async () => {
    const events = await toolEvents([{ type: 'tool-call', toolCallId: 'a', input: {} }]);
    expect(events.at(-1)?.event).toBe('response.failed');
    expect(events.some(e => e.event === 'response.output_item.done')).toBe(false);
  });

  it.each(['error', 'unterminated'])('fails an %s turn without releasing a tool', async ending => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'tool-input-start', id: 'call', toolName: 'write' };
      yield { type: 'tool-input-delta', id: 'call', delta: '{"name":' };
      if (ending === 'error') yield { type: 'finish', finishReason: 'error' };
    }
    await writeResponsesStream(stream(), 'm', chunk => chunks.push(chunk));
    const events = parseSseEvents(chunks.join(''));
    expect(events.filter(e => e.event === 'response.failed')).toHaveLength(1);
    expect(events.some(e => /\.done$|response\.completed/.test(e.event))).toBe(false);
  });

  it('keeps earlier text in the terminal response after another text-start', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      for (const text of ['first ', 'second']) {
        yield { type: 'text-start', id: text };
        yield { type: 'text-delta', id: text, text };
        yield { type: 'text-end', id: text };
      }
      yield { type: 'finish', finishReason: 'stop' };
    }
    const done = vi.fn();
    await writeResponsesStream(stream(), 'm', chunk => chunks.push(chunk), done);
    const events = parseSseEvents(chunks.join(''));
    expect(events.find(e => e.event === 'response.output_text.done')!.data.text).toBe('first second');
    expect(events.at(-1)!.data.response.output[0].content[0].text).toBe('first second');
    expect(done.mock.calls[0][0].textChars).toBe(12);
  });

  it.each(['function', 'custom'] as const)('does not execute a truncated %s tool call', async kind => {
    const { writeResponsesStream, translateResponsesRequest } = await import('../src/codex-responses-adapter.js');
    const params = translateResponsesRequest({
      model: 'gemini-worker', input: 'implement', tools: kind === 'custom'
        ? [{ type: 'custom', name: 'exec', format: { type: 'text' } }]
        : [{ type: 'function', name: 'exec', parameters: { type: 'object' } }],
    }, '@ai-sdk/anthropic');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'tool-input-start', id: 'call_cutoff', toolName: 'exec' };
      yield { type: 'tool-input-delta', id: 'call_cutoff', delta: '{"input":"unfinished code' };
      yield { type: 'finish', finishReason: 'length' };
    }
    await writeResponsesStream(stream(), 'gemini-worker', chunk => chunks.push(chunk), undefined, undefined, { toolContext: params.toolContext });
    const events = parseSseEvents(chunks.join(''));
    expect(events.some(event => event.event === 'response.function_call_arguments.done')).toBe(false);
    expect(events.some(event => event.event === 'response.output_item.done')).toBe(false);
    expect(events.at(-1)).toMatchObject({ event: 'response.incomplete', data: { response: { output: [] } } });
  });
  it('reports prompt-cache hits as input_tokens_details.cached_tokens', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() {
      yield { type: 'text-delta', text: 'OK' };
      yield { type: 'finish', finishReason: 'stop', totalUsage: { inputTokens: 6813, outputTokens: 2, inputTokenDetails: { cacheReadTokens: 6809 } } };
    }
    await writeResponsesStream(stream(), 'claude-opus-5-5', chunk => chunks.push(chunk));
    const usage = parseSseEvents(chunks.join('')).find(event => event.event === 'response.completed')?.data.response.usage;
    expect(usage).toEqual({ input_tokens: 6813, output_tokens: 2, total_tokens: 6815, input_tokens_details: { cached_tokens: 6809 } });
  });
  it.each([
    ['length', 'max_output_tokens'],
    ['content-filter', 'content_filter'],
  ])('reports %s as incomplete instead of completing the worker', async (finishReason, reason) => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    const summaries: any[] = [];
    async function* stream() {
      yield { type: 'text-delta', text: 'if (typeof' };
      yield { type: 'finish', finishReason, totalUsage: { inputTokens: 10, outputTokens: 161 } };
    }
    await writeResponsesStream(stream(), 'gemini-worker', chunk => chunks.push(chunk), summary => summaries.push(summary));
    const events = parseSseEvents(chunks.join(''));
    expect(events.some(event => event.event === 'response.completed')).toBe(false);
    const response = events.find(event => event.event === 'response.incomplete')?.data.response;
    expect(response).toMatchObject({
      status: 'incomplete', incomplete_details: { reason },
      output: [expect.objectContaining({ status: 'incomplete', content: [{ type: 'output_text', text: 'if (typeof' }] })],
      usage: { input_tokens: 10, output_tokens: 161, total_tokens: 171 },
    });
    expect(summaries[0]).toMatchObject({ finishReason, incompleteReason: reason });
  });

  it('preserves an empty token-limited response without fabricating a successful answer', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() { yield { type: 'finish', finishReason: 'length' }; }
    await writeResponsesStream(stream(), 'gemini-worker', chunk => chunks.push(chunk));
    const response = parseSseEvents(chunks.join('')).find(event => event.event === 'response.incomplete')?.data.response;
    expect(response).toMatchObject({ status: 'incomplete', output: [], incomplete_details: { reason: 'max_output_tokens' } });
  });
});

describe('generateResponsesResponse', () => {
  it.each([
    { toolCallId: 'signed-1' }, { toolCallId: '  ' }, { toolCallId: undefined },
    { toolCallId: 'bad', input: undefined },
  ])('validates the entire collected batch before retaining signatures (%j)', async extra => {
    vi.resetModules();
    const toolCalls = [
      { toolCallId: 'signed-1', toolName: 'Read', input: {}, providerMetadata: { google: { thoughtSignature: 'DO_NOT_CACHE' } } },
      { toolName: 'Write', input: {}, ...extra },
    ];
    vi.doMock('ai', () => ({
      generateText: async () => ({ toolCalls, finishReason: 'tool-calls' }),
      streamText: vi.fn(), tool: (spec: unknown) => spec, jsonSchema: (schema: unknown) => schema,
    }));
    try {
      const { generateResponsesResponse } = await import('../src/codex-responses-adapter.js');
      const { splitToolUseId } = await import('../src/proxy-shared.js');
      await expect(generateResponsesResponse({} as never, { messages: [] }, 'm')).rejects.toThrow(/invalid tool/i);
      expect(splitToolUseId('signed-1').thoughtSignature).toBeUndefined();
    } finally { vi.doUnmock('ai'); vi.resetModules(); }
  });
  it('passes a call to a tool outside the request to Codex, which rejects it itself', async () => {
    const { generateResponsesResponse } = await import('../src/codex-responses-adapter.js');
    const model = new MockLanguageModelV4({ doGenerate: {
      content: [{ type: 'tool-call', toolCallId: 'call', toolName: 'unavailable', input: '{}' }],
      finishReason: { unified: 'tool-calls', raw: 'tool_calls' },
      usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
      warnings: [],
    } });
    expect((await generateResponsesResponse(model, { messages: [{ role: 'user', content: 'hi' }] }, 'test')).output)
      .toMatchObject([{ type: 'function_call', name: 'unavailable', arguments: '{}' }]);
  });
  it('preserves a unary token-limit finish', async () => {
    vi.resetModules();
    vi.doMock('ai', () => ({
      generateText: async () => ({
        text: 'partial answer',
        toolCalls: [{ toolCallId: 'unfinished_batch', toolName: 'exec', input: { input: 'code' } }],
        finishReason: 'length', usage: { inputTokens: 10, outputTokens: 20 },
      }),
      streamText: vi.fn(), tool: (spec: unknown) => spec, jsonSchema: (schema: unknown) => schema,
    }));
    try {
      const { generateResponsesResponse } = await import('../src/codex-responses-adapter.js');
      const response = await generateResponsesResponse({} as never, { messages: [] }, 'gemini-worker');
      expect(response).toMatchObject({
        status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' },
        output: [expect.objectContaining({ status: 'incomplete', content: [{ type: 'output_text', text: 'partial answer' }] })],
      });
      expect(response.output).toHaveLength(1);
    } finally { vi.doUnmock('ai'); vi.resetModules(); }
  });
  it('keeps Responses item id and call_id native-safe while preserving Gemini signatures in memory', async () => {
    vi.resetModules();
    vi.doMock('ai', () => ({
      generateText: vi.fn(async () => ({
        text: '',
        reasoningText: '',
        toolCalls: [{
          toolCallId: 'call_1',
          toolName: 'Read',
          input: { path: 'a' },
          providerMetadata: { google: { thoughtSignature: 'SIG' } },
        }],
        usage: { inputTokens: 1, outputTokens: 2 },
      })),
      streamText: vi.fn(),
      tool: vi.fn((spec: unknown) => spec),
      jsonSchema: vi.fn((schema: unknown) => schema),
    }));

    const { generateResponsesResponse } = await import('../src/codex-responses-adapter.js');
    const body = await generateResponsesResponse({} as never, { messages: [] }, 'gemini-2.5-pro');
    const toolCall = (body.output as any[]).find(item => item.type === 'function_call');
    expect(toolCall.id).toMatch(/^fc_/);
    expect(toolCall.id).not.toBe(toolCall.call_id);
    expect(toolCall.call_id).toBe('call_1');
    expect(toolCall.call_id.length).toBeLessThanOrEqual(64);

    const { translateResponsesInput } = await import('../src/codex-responses-adapter.js');
    const params = translateResponsesInput([
      { type: 'function_call', id: 'fc_1', call_id: 'call_1', name: 'Read', arguments: '{}' },
    ], undefined, '@ai-sdk/google');
    const assistant = params.messages[1] as { role: string; content: Array<{ providerOptions?: unknown }> };
    expect(assistant.content[0]?.providerOptions).toEqual({ google: { thoughtSignature: 'SIG' } });

    vi.doUnmock('ai');
    vi.resetModules();
  });
});

function parseSseEvents(raw: string): Array<{ event: string; data: any }> {
  return raw.split('\n\n').filter(Boolean).map(block => {
    const lines = block.split('\n');
    const event = lines.find(line => line.startsWith('event: '))?.slice('event: '.length) ?? '';
    const data = lines.find(line => line.startsWith('data: '))?.slice('data: '.length) ?? '{}';
    return { event, data: JSON.parse(data) };
  });
}

describe('translateResponsesRequest app-injected function_call_output', () => {
  it('does not throw on outputs without call_id and keeps them as user context', () => {
    // Shape sent by newer Codex desktop builds (codex_apps_open_page): id/name/namespace, no call_id.
    const body = {
      model: 'm',
      input: [
        { type: 'function_call_output', id: 'fco_1', name: 'codex_apps_open_page', namespace: 'agent', output: '{"page_id":null}' },
        { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'hello' }] },
      ],
    } as never;
    const out = translateResponsesRequest(body, '@ai-sdk/anthropic');
    const texts = JSON.stringify(out.messages);
    expect(texts).toContain('agent.codex_apps_open_page');
    expect(texts).toContain('hello');
    expect(out.messages.some(m => m.role === 'tool')).toBe(false);
  });
});

describe('relay usage reporting (#92)', () => {
  it('writeResponsesStream reports usage incl. cache read/write in onDone', async () => {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    async function* stream() {
      yield { type: 'text-start', id: 't1' };
      yield { type: 'text-delta', id: 't1', text: 'hi' };
      yield { type: 'text-end', id: 't1' };
      yield {
        type: 'finish',
        finishReason: 'stop',
        totalUsage: { inputTokens: 1000, outputTokens: 50, inputTokenDetails: { cacheReadTokens: 900, cacheWriteTokens: 80 } },
      };
    }
    let summary: { usage?: unknown } | undefined;
    await writeResponsesStream(stream() as never, 'test-model', () => {}, s => { summary = s; });
    expect(summary?.usage).toEqual({ inputTokens: 1000, outputTokens: 50, cacheReadTokens: 900, cacheWriteTokens: 80 });
  });

  it('generateResponsesResponse calls onUsage', async () => {
    const { generateResponsesResponse } = await import('../src/codex-responses-adapter.js');
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: 'text', text: 'ok' }],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage: { inputTokens: { total: 500, noCache: 100, cacheRead: 300, cacheWrite: 100 }, outputTokens: { total: 7, text: 7, reasoning: 0 } },
        warnings: [],
      }),
    });
    let usage: unknown;
    await generateResponsesResponse(model, { messages: [{ role: 'user', content: [{ type: 'text', text: 'q' }] }] } as never, 'm', u => { usage = u; });
    expect(usage).toEqual({ inputTokens: 500, outputTokens: 7, cacheReadTokens: 300, cacheWriteTokens: 100 });
  });
});

describe('live reasoning summaries (#93)', () => {
  async function run(parts: Array<Record<string, unknown>>) {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    async function* stream() { for (const p of parts) yield p; }
    await writeResponsesStream(stream() as never, 'test-model', c => chunks.push(c));
    return parseSseEvents(chunks.join(''));
  }
  const finish = { type: 'finish', finishReason: 'stop', totalUsage: { inputTokens: 1, outputTokens: 1 } };

  it('streams reasoning summary deltas as they arrive', async () => {
    const events = await run([
      { type: 'reasoning-start', id: 'r1' },
      { type: 'reasoning-delta', id: 'r1', text: 'Let me ' },
      { type: 'reasoning-delta', id: 'r1', text: 'think' },
      { type: 'reasoning-end', id: 'r1' },
      { type: 'text-start', id: 't1' },
      { type: 'text-delta', id: 't1', text: 'answer' },
      { type: 'text-end', id: 't1' },
      finish,
    ]);
    const names = events.map(e => e.event);
    const deltas = events.filter(e => e.event === 'response.reasoning_summary_text.delta').map(e => e.data.delta);
    expect(deltas).toEqual(['Let me ', 'think']);
    expect(names.indexOf('response.reasoning_summary_part.added')).toBeGreaterThan(-1);
    expect(names.indexOf('response.reasoning_summary_text.delta')).toBeLessThan(names.indexOf('response.output_text.delta'));
    const reasoningDone = events.findIndex(e => e.event === 'response.output_item.done' && e.data.item.type === 'reasoning');
    expect(reasoningDone).toBeLessThan(names.indexOf('response.output_text.delta'));
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    expect(completed.output[0]).toEqual(expect.objectContaining({ type: 'reasoning', summary: [{ type: 'summary_text', text: 'Let me think' }] }));
  });

  it('two reasoning blocks produce two closed reasoning items', async () => {
    const events = await run([
      { type: 'reasoning-start', id: 'a' },
      { type: 'reasoning-delta', id: 'a', text: 'first' },
      { type: 'reasoning-end', id: 'a' },
      { type: 'reasoning-start', id: 'b' },
      { type: 'reasoning-delta', id: 'b', text: 'second' },
      { type: 'reasoning-end', id: 'b' },
      { type: 'text-start', id: 't1' },
      { type: 'text-delta', id: 't1', text: 'ok' },
      { type: 'text-end', id: 't1' },
      finish,
    ]);
    const added = events.filter(e => e.event === 'response.output_item.added' && e.data.item.type === 'reasoning').map(e => e.data.item.id);
    const done = events.filter(e => e.event === 'response.output_item.done' && e.data.item.type === 'reasoning').map(e => e.data.item.id);
    expect(added).toHaveLength(2);
    expect(new Set(added).size).toBe(2);
    expect(done).toEqual(added);
    const completed = events.find(e => e.event === 'response.completed')!.data.response;
    const texts = completed.output.filter((o: { type: string }) => o.type === 'reasoning').map((o: { summary: Array<{ text: string }> }) => o.summary[0]?.text);
    expect(texts).toEqual(['first', 'second']);
  });

  it('closes a reasoning block left open at stream end', async () => {
    const events = await run([
      { type: 'reasoning-start', id: 'r1' },
      { type: 'reasoning-delta', id: 'r1', text: 'dangling' },
      finish,
    ]);
    const names = events.map(e => e.event);
    expect(names).toContain('response.reasoning_summary_text.done');
    expect(names).toContain('response.reasoning_summary_part.done');
    expect(events.some(e => e.event === 'response.output_item.done' && e.data.item.type === 'reasoning')).toBe(true);
  });
});

describe('context overflow error code (#95)', () => {
  async function failWith(error: unknown) {
    const { writeResponsesStream } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    let summary: { contextOverflow?: { actualTokens?: number } } | undefined;
    async function* stream() { yield { type: 'error', error }; }
    await writeResponsesStream(stream() as never, 'm', c => chunks.push(c), s => { summary = s as never; });
    const failed = parseSseEvents(chunks.join('')).find(e => e.event === 'response.failed')!.data.response.error;
    return { failed, summary };
  }

  it('maps prompt-too-long stream errors to context_length_exceeded', async () => {
    const { failed, summary } = await failWith(Object.assign(new Error('prompt is too long: 1207698 tokens > 1000000 maximum'), { statusCode: 400 }));
    expect(failed).toEqual(expect.objectContaining({ type: 'invalid_request_error', code: 'context_length_exceeded' }));
    expect(summary?.contextOverflow?.actualTokens).toBe(1207698);
  });

  it('keeps ordinary 400s as api_error without a code', async () => {
    const { failed, summary } = await failWith(Object.assign(new Error('bad tool schema'), { statusCode: 400 }));
    expect(failed.type).toBe('api_error');
    expect(failed.code).toBeUndefined();
    expect(summary?.contextOverflow).toBeUndefined();
  });

  it('responsesErrorBody maps overflow for thrown errors', () => {
    const body = responsesErrorBody('m', 'prompt is too long: 5 tokens > 4 maximum', 400);
    expect(body.error).toEqual(expect.objectContaining({ type: 'invalid_request_error', code: 'context_length_exceeded' }));
    expect(responsesErrorBody('m', 'nope', 400).error).toEqual(expect.objectContaining({ code: '400' }));
  });
});

describe('collectSummaryText (#94/#95)', () => {
  const params = { messages: [{ role: 'user' as const, content: [{ type: 'text' as const, text: 'history' }] }] } as never;
  const model = (chunks: LanguageModelV4StreamPart[]) => new MockLanguageModelV4({
    doStream: { stream: simulateReadableStream({ chunks, initialDelayInMs: null, chunkDelayInMs: null }) },
  });
  const done = { type: 'finish', finishReason: { unified: 'stop', raw: 'stop' }, usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } } } as LanguageModelV4StreamPart;

  it('returns the streamed text', async () => {
    const { collectSummaryText } = await import('../src/codex-responses-adapter.js');
    const text = await collectSummaryText(model([{ type: 'stream-start', warnings: [] }, { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'the summary' }, { type: 'text-end', id: 't' }, done]), params);
    expect(text).toBe('the summary');
  });

  it('rejects a summary that failed or broke off', async () => {
    const { generateCompactionResponse } = await import('../src/codex-responses-adapter.js');
    for (const finishReason of ['error', 'other'] as const) {
      const partial = model([
        { type: 'stream-start', warnings: [] }, { type: 'text-start', id: 't' },
        { type: 'text-delta', id: 't', delta: 'partial summary' }, { type: 'text-end', id: 't' },
        { ...done, finishReason: { unified: finishReason, raw: undefined } } as LanguageModelV4StreamPart,
      ]);
      await expect(generateCompactionResponse(partial, params, 'm')).rejects.toThrow(/summary/);
    }
  });

  it.each([['other', ''], ['other', 'eos'], ['length', 'length']] as const)('keeps a summary that finished as %s (%j)', async (unified, raw) => {
    const { collectSummaryText } = await import('../src/codex-responses-adapter.js');
    await expect(collectSummaryText(model([
      { type: 'stream-start', warnings: [] }, { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'the summary' },
      { type: 'text-end', id: 't' }, { ...done, finishReason: { unified, raw } } as LanguageModelV4StreamPart,
    ]), params)).resolves.toBe('the summary');
  });

  it('observes a caller signal carried by the request even with a separate live signal', async () => {
    const { collectSummaryText } = await import('../src/codex-responses-adapter.js');
    const ac = new AbortController();
    ac.abort(new Error('gone'));
    const m = model([{ type: 'stream-start', warnings: [] }, done]);
    await expect(collectSummaryText(m, { messages: [], abortSignal: ac.signal }, new AbortController().signal)).rejects.toThrow('gone');
    expect(m.doStreamCalls).toHaveLength(0);
  });

  it('counts incoming reasoning as activity without including it in a summary', async () => {
    const { collectSummaryText } = await import('../src/codex-responses-adapter.js');
    vi.useFakeTimers();
    try {
      const upstream = new MockLanguageModelV4({ doStream: { stream: simulateReadableStream({
        chunks: [
          { type: 'stream-start', warnings: [] }, { type: 'reasoning-start', id: 'r' },
          { type: 'reasoning-delta', id: 'r', delta: 'private' },
          { type: 'reasoning-delta', id: 'r', delta: 'still working' }, { type: 'reasoning-end', id: 'r' },
          { type: 'text-start', id: 't' }, { type: 'text-delta', id: 't', delta: 'summary' },
          { type: 'text-end', id: 't' }, done,
        ] as LanguageModelV4StreamPart[],
        initialDelayInMs: 0, chunkDelayInMs: 35_000,
      }) } });
      const reply = collectSummaryText(upstream, params).catch(error => error);
      await vi.advanceTimersByTimeAsync(360_000);
      expect(await reply).toBe('summary');
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('bounds the wait for a stalled v2 compaction request', async () => {
    const { generateCompactionResponse } = await import('../src/codex-responses-adapter.js');
    vi.useFakeTimers();
    try {
      const stalled = new MockLanguageModelV4({
        doStream: async ({ abortSignal }) => new Promise((_, reject) => {
          abortSignal!.addEventListener('abort', () => reject(abortSignal!.reason), { once: true });
        }),
      });
      const reply = generateCompactionResponse(stalled, params, 'm').catch(error => error);
      await vi.advanceTimersByTimeAsync(120_001);
      expect(await reply).toMatchObject({ message: 'summary: no data from provider for 120s' });
      expect(vi.getTimerCount()).toBe(0);
    } finally { vi.useRealTimers(); }
  });

  it('throws on an empty summary', async () => {
    const { collectSummaryText } = await import('../src/codex-responses-adapter.js');
    await expect(collectSummaryText(model([{ type: 'stream-start', warnings: [] }, done]), params)).rejects.toThrow(/empty summary/);
  });

  it('keeps the upstream error', async () => {
    const { collectSummaryText } = await import('../src/codex-responses-adapter.js');
    const upstream = Object.assign(new Error('rate limited'), { statusCode: 429 });
    await expect(collectSummaryText(model([{ type: 'stream-start', warnings: [] }, { type: 'error', error: upstream }]), params)).rejects.toBe(upstream);
  });

  it('stops when the caller aborts', async () => {
    const { collectSummaryText } = await import('../src/codex-responses-adapter.js');
    const ac = new AbortController();
    ac.abort(new Error('client gone'));
    await expect(collectSummaryText(model([{ type: 'stream-start', warnings: [] }, done]), params, ac.signal)).rejects.toThrow();
  });
});

describe('caller-owned response.created (#95 retry)', () => {
  it('uses the given response id and skips response.created', async () => {
    const { writeResponsesStream, writeResponsesCreated } = await import('../src/codex-responses-adapter.js');
    const chunks: string[] = [];
    writeResponsesCreated('m', 'resp_fixed', c => chunks.push(c));
    async function* stream() {
      yield { type: 'text-start', id: 't' };
      yield { type: 'text-delta', id: 't', text: 'x' };
      yield { type: 'text-end', id: 't' };
      yield { type: 'finish', finishReason: 'stop', totalUsage: { inputTokens: 1, outputTokens: 1 } };
    }
    await writeResponsesStream(stream() as never, 'm', c => chunks.push(c), undefined, undefined, { responseId: 'resp_fixed', skipCreated: true });
    const events = parseSseEvents(chunks.join(''));
    expect(events.filter(e => e.event === 'response.created')).toHaveLength(1);
    expect(events.find(e => e.event === 'response.created')!.data.response.id).toBe('resp_fixed');
    expect(events.find(e => e.event === 'response.completed')!.data.response.id).toBe('resp_fixed');
  });
});

describe('translateResponsesInput messages that arrive mid tool call', () => {
  // Real SDK validation: generateText rejects a prompt whose tool call is not followed by its result.
  async function sdkAccepts(messages: unknown[]): Promise<void> {
    const { generateText } = await import('ai');
    const model = new MockLanguageModelV4({
      doGenerate: async () => ({
        content: [{ type: 'text', text: 'ok' }],
        finishReason: { unified: 'stop', raw: 'stop' },
        usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
        warnings: [],
      }),
    });
    await generateText({ model, messages: messages as never });
  }

  it('moves an app note injected between a tool call and its result to after the result', async () => {
    const { messages } = translateResponsesInput([
      { role: 'user', content: 'end the voice call' },
      { type: 'custom_tool_call', call_id: 'call_end', name: 'exec', input: 'end()' },
      { role: 'user', content: [{ type: 'input_text', text: '<realtime_delegation>session ended</realtime_delegation>' }] },
      { type: 'custom_tool_call_output', call_id: 'call_end', output: '{"ended":true}' },
    ] as never, undefined, '@ai-sdk/anthropic');

    expect(messages.map(m => m.role)).toEqual(['user', 'assistant', 'tool', 'user']);
    expect(JSON.stringify(messages[3]!.content)).toContain('session ended');
    await sdkAccepts(messages);
  });

  it('keeps a tool image after every result of a parallel batch', async () => {
    const image = 'data:image/png;base64,iVBORw0KGgo=';
    const { messages } = translateResponsesInput([
      { role: 'user', content: 'look' },
      { type: 'function_call', call_id: 'call_a', name: 'view', arguments: '{}' },
      { type: 'function_call', call_id: 'call_b', name: 'view', arguments: '{}' },
      { type: 'function_call_output', call_id: 'call_a', output: [{ type: 'input_image', image_url: image }] },
      { type: 'function_call_output', call_id: 'call_b', output: 'text only' },
    ] as never, undefined, '@ai-sdk/anthropic');

    expect(messages.map(m => m.role)).toEqual(['user', 'assistant', 'tool', 'user']);
    await sdkAccepts(messages);
  });
});
