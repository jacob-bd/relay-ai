import { describe, it, expect, vi } from 'vitest';
import { generateText } from 'ai';
import { createOpenAI } from '@ai-sdk/openai';
import {
  annotateToolNames,
  anthropicEffortFromRequest,
  translateMessages,
  translateTools,
  translateToolChoice,
  translateRequest,
  writeAnthropicStream,
} from '../src/sdk-adapter.js';
import { MAX_MODEL_CATALOG } from '../src/constants.js';
import type { SubagentModelRouting } from '../src/subagent-model-routing.js';

const subagentRouting: SubagentModelRouting = {
  parentModelId: 'anthropic-relay__qwen-3',
  models: [
    {
      id: 'anthropic-relay__qwen-3',
      compatibilityIds: ['relay:qwen'],
      displayName: 'Qwen 3',
    },
    {
      id: 'anthropic-relay__grok-4',
      compatibilityIds: ['relay:grok'],
      displayName: 'Grok 4',
    },
  ],
};

const correlatedSubagentRouting: SubagentModelRouting = {
  ...subagentRouting,
  registerSubagentRoute: () => '11111111-1111-4111-8111-111111111111',
};

function claudeAgentTool() {
  return {
    name: 'Agent',
    description: 'Launch an agent',
    input_schema: {
      type: 'object',
      properties: {
        description: { type: 'string' },
        prompt: { type: 'string' },
        subagent_type: { type: 'string' },
        model: { type: 'string', enum: ['sonnet', 'opus', 'haiku', 'fable'] },
      },
    },
  };
}

describe('translateTools', () => {
  it('builds client-side tools (no execute) keyed by name', () => {
    const tools = translateTools([
      { name: 'Read', description: 'read a file', input_schema: { type: 'object', properties: { path: { type: 'string' } } } },
    ]);
    expect(tools && Object.keys(tools)).toEqual(['Read']);
    expect(tools!.Read.execute).toBeUndefined();
  });
  it('returns undefined for empty/missing tools', () => {
    expect(translateTools(undefined)).toBeUndefined();
    expect(translateTools([])).toBeUndefined();
  });
});

describe('annotateToolNames', () => {
  it('matches the preceding name across reused raw ids while retaining out-of-order results', () => {
    const messages = [
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'future', content: 'out of order' }] },
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'same__ts__U0lH', name: 'Read', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'same', content: 'a' }] },
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'same', name: 'Write', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'same', content: 'b' }] },
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'future', name: 'Search', input: {} }] },
    ];
    annotateToolNames(messages);
    expect(messages[0].content).toMatchObject([{ _name: 'Search' }]);
    expect(messages[2].content).toMatchObject([{ _name: 'Read' }]);
    expect(messages[4].content).toMatchObject([{ _name: 'Write' }]);
  });
  it('resolves tool_result names from prior tool_use ids', () => {
    const messages = [
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'call_1', name: 'Read', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'call_1', content: 'hi' }] },
    ];
    annotateToolNames(messages);
    expect((messages[1].content as any[])[0]._name).toBe('Read');
  });
  it('resolves names even when the id carries an encoded thought signature', () => {
    const messages = [
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'call_1__ts__U0lH', name: 'Read', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'call_1__ts__U0lH', content: 'hi' }] },
    ];
    annotateToolNames(messages);
    expect((messages[1].content as any[])[0]._name).toBe('Read');
  });
});

describe('translateMessages', () => {
  it('sends tool-returned image bytes as native OpenAI Responses input', async () => {
    let requestBody: any;
    const provider = createOpenAI({
      apiKey: 'test-key',
      fetch: async (_url, init) => {
        requestBody = JSON.parse(init!.body as string);
        return Response.json({ error: { message: 'fixture stop', type: 'invalid_request_error' } }, { status: 400 });
      },
    });
    const messages = [
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'call_image', name: 'Read', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'call_image', content: [
        { type: 'text', text: 'Rendered page' },
        { type: 'image', source: { type: 'base64' as const, media_type: 'image/png', data: 'AAH+/w==' } },
      ] }] },
    ];
    annotateToolNames(messages);
    await expect(generateText({
      model: provider.responses('gpt-5.5'),
      messages: translateMessages(messages, '@ai-sdk/openai'),
      maxRetries: 0,
    })).rejects.toThrow('fixture stop');
    expect(requestBody.input).toContainEqual({
      type: 'function_call_output',
      call_id: 'call_image',
      output: [
        { type: 'input_text', text: 'Rendered page' },
        { type: 'input_image', image_url: 'data:image/png;base64,AAH+/w==' },
      ],
    });
  });

  it('maps user text and assistant text', () => {
    const out = translateMessages([
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: [{ type: 'text', text: 'hi there' }] },
    ], '@ai-sdk/xai');
    expect(out).toEqual([
      { role: 'user', content: [{ type: 'text', text: 'hello' }] },
      { role: 'assistant', content: [{ type: 'text', text: 'hi there' }] },
    ]);
  });

  it('maps tool_use → tool-call and tool_result → tool message', () => {
    const messages = [
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'call_1', name: 'Read', input: { path: 'a' } }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'call_1', content: 'file body' }] },
    ];
    annotateToolNames(messages);
    const out = translateMessages(messages, '@ai-sdk/xai') as any[];
    expect(out[0]).toEqual({ role: 'assistant', content: [{ type: 'tool-call', toolCallId: 'call_1', toolName: 'Read', input: { path: 'a' } }] });
    expect(out[1]).toEqual({ role: 'tool', content: [{ type: 'tool-result', toolCallId: 'call_1', toolName: 'Read', output: { type: 'text', value: 'file body' } }] });
  });

  it('preserves mixed text and image tool output with its original call identity and bytes', () => {
    const messages = [
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'call_image', name: 'Read', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'call_image', content: [
        { type: 'text', text: 'Page 1' },
        { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAH+/w==' } },
        { type: 'text', text: 'End of page' },
      ] }] },
    ];
    annotateToolNames(messages);
    const out = translateMessages(messages, '@ai-sdk/openai') as any[];
    expect(out[1].content[0]).toMatchObject({ type: 'tool-result', toolCallId: 'call_image', toolName: 'Read' });
    expect(out[1].content[0].output).toEqual({ type: 'content', value: [
      { type: 'text', text: 'Page 1' },
      { type: 'file', mediaType: 'image/png', data: { type: 'data', data: Buffer.from([0, 1, 254, 255]) } },
      { type: 'text', text: 'End of page' },
    ] });
    expect(messages[1].content[0].content![1]).toEqual({ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'AAH+/w==' } });
  });

  it('preserves URL images returned by tools as native file parts', () => {
    const out = translateMessages([{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_image', content: [
      { type: 'image', source: { type: 'url', url: 'https://example.com/page.png', media_type: 'image/png' } },
    ] }] }], '@ai-sdk/google') as any[];
    expect(out[0].content[0].output).toEqual({ type: 'content', value: [
      { type: 'file', mediaType: 'image/png', data: { type: 'url', url: new URL('https://example.com/page.png') } },
    ] });
  });

  it.each(['plain text', undefined, [{ type: 'text', text: 'Only text' }]])('keeps text-only tool output unchanged: %j', content => {
    const out = translateMessages([{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_1', content }] }], '@ai-sdk/openai') as any[];
    expect(out[0].content[0].output).toEqual({ type: 'text', value: content === undefined ? '' : typeof content === 'string' ? content : JSON.stringify(content) });
  });

  it('decodes thought_signature into providerOptions for Google only', () => {
    const msg = [{ role: 'assistant' as const, content: [
      { type: 'thinking', thinking: 'hmm', signature: 'SIG' },
      { type: 'tool_use', id: 'call_1__ts__VFNJRw', name: 'Read', input: {} },
    ] }];
    const google = translateMessages(msg, '@ai-sdk/google') as any[];
    expect(google[0].content[0].providerOptions).toEqual({ google: { thoughtSignature: 'SIG' } });
    expect(google[0].content[1].providerOptions).toEqual({ google: { thoughtSignature: 'TSIG' } });
    // xAI: thinking is kept as a reasoning part; tool id suffix stripped
    const xai = translateMessages(msg, '@ai-sdk/xai') as any[];
    expect(xai[0].content).toHaveLength(2);
    expect(xai[0].content[0]).toEqual({ type: 'reasoning', text: 'hmm' });
    expect(xai[0].content[1]).toEqual({ type: 'tool-call', toolCallId: 'call_1', toolName: 'Read', input: {} });
  });

  it('round-trips OpenAI reasoningEncryptedContent via thinking.signature', () => {
    const msg = [{ role: 'assistant' as const, content: [
      { type: 'thinking', thinking: 'chain...', signature: 'enc_blob_abc' },
    ] }];
    const openai = translateMessages(msg, '@ai-sdk/openai') as any[];
    expect(openai[0].content[0]).toEqual({
      type: 'reasoning',
      text: 'chain...',
      providerOptions: { openai: { reasoningEncryptedContent: 'enc_blob_abc' } },
    });
  });

  it('drops empty OpenAI thinking blocks without encrypted content', () => {
    const msg = [{ role: 'assistant' as const, content: [
      { type: 'thinking', thinking: '', signature: '' },
      { type: 'text', text: 'hello' },
    ] }];
    const openai = translateMessages(msg, '@ai-sdk/openai') as any[];
    expect(openai[0].content).toEqual([{ type: 'text', text: 'hello' }]);
  });

  it('maps base64 image blocks to SDK file parts', () => {
    const out = translateMessages([
      { role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'aGk=' } }] },
    ], '@ai-sdk/google') as any[];
    expect(out[0].content[0].type).toBe('file');
    expect(out[0].content[0].mediaType).toBe('image/png');
    expect(Buffer.isBuffer(out[0].content[0].data)).toBe(true);
  });

  it('logs via onDebug when a user turn has only unrecognized block types (would otherwise silently vanish)', () => {
    const onDebug = vi.fn();
    const out = translateMessages([
      { role: 'user', content: [{ type: 'redacted_thinking' } as any] },
    ], '@ai-sdk/xai', onDebug);
    expect(out).toEqual([]);
    expect(onDebug).toHaveBeenCalledWith(
      expect.stringContaining('dropped user turn with unrecognized block types'),
    );
    expect(onDebug).toHaveBeenCalledWith(expect.stringContaining('redacted_thinking'));
  });

  it('does not log when a user turn has real content or tool results', () => {
    const onDebug = vi.fn();
    translateMessages([{ role: 'user', content: 'hello' }], '@ai-sdk/xai', onDebug);
    translateMessages([
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'call_1', content: 'ok' }] },
    ], '@ai-sdk/xai', onDebug);
    expect(onDebug).not.toHaveBeenCalled();
  });

  it('preserves a trailing tool result for the shared model middleware', () => {
    const messages = [
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'call_1', name: 'Read', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'call_1', content: 'file body' }] },
    ];
    annotateToolNames(messages);
    const out = translateMessages(messages, '@ai-sdk/alibaba') as any[];
    expect(out).toHaveLength(2);
    expect(out[1].role).toBe('tool');
  });

  it('does NOT append the nudge for non-alibaba providers ending on a tool result', () => {
    const messages = [
      { role: 'assistant' as const, content: [{ type: 'tool_use', id: 'call_1', name: 'Read', input: {} }] },
      { role: 'user' as const, content: [{ type: 'tool_result', tool_use_id: 'call_1', content: 'file body' }] },
    ];
    annotateToolNames(messages);
    const out = translateMessages(messages, '@ai-sdk/xai') as any[];
    expect(out).toHaveLength(2);
    expect(out[out.length - 1].role).toBe('tool');
  });

  it('does NOT append the nudge for alibaba when the conversation ends on a normal turn', () => {
    const out = translateMessages([
      { role: 'user', content: 'hello' },
      { role: 'assistant', content: [{ type: 'text', text: 'hi' }] },
    ], '@ai-sdk/alibaba') as any[];
    expect(out).toHaveLength(2);
    expect(out[out.length - 1].role).toBe('assistant');
  });
});

describe('translateRequest', () => {
  it('assembles SDK params and adds Google thinking options', () => {
    const params = translateRequest({
      model: 'gemini-3-flash-preview',
      system: 'be brief',
      messages: [{ role: 'user', content: 'hi' }],
      max_tokens: 256,
      temperature: 0.5,
    }, '@ai-sdk/google');
    expect(params.instructions).toBe('be brief');
    expect(params.maxOutputTokens).toBe(256);
    expect(params.temperature).toBe(0.5);
    expect(params.providerOptions).toEqual({ google: { thinkingConfig: { includeThoughts: true } } });
  });

  it('carries request-scoped headers through to the SDK call', () => {
    const params = translateRequest({
      model: 'deepseek-v4-flash',
      messages: [{ role: 'user', content: 'hello' }],
    }, '@ai-sdk/openai-compatible', {
      requestHeaders: {
        'x-opencode-session': 'conversation-1',
        'User-Agent': 'relay-ai/test',
      },
    });

    expect(params.headers).toEqual({
      'x-opencode-session': 'conversation-1',
      'User-Agent': 'relay-ai/test',
    });
  });

  it('requests OpenAI encrypted reasoning for Responses API round-trip', () => {
    const params = translateRequest({
      model: 'gpt-5.5',
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/openai');
    expect(params.providerOptions).toEqual({
      openai: { store: false, include: ['reasoning.encrypted_content'] },
    });
  });

  it('sends instructions via providerOptions and omits system/max_tokens for OpenAI OAuth', () => {
    const params = translateRequest({
      model: 'gpt-5.5',
      messages: [{ role: 'user', content: 'hello' }],
      max_tokens: 32000,
    }, '@ai-sdk/openai', { openAiOAuth: true });

    expect(params.instructions).toBeUndefined();
    expect(params.providerOptions?.openai?.instructions).toBe('You are a coding assistant.');
    expect(params.maxOutputTokens).toBeUndefined();
  });

  it('maps output_config.effort to Google thinking budget without dropping includeThoughts', () => {
    const params = translateRequest({
      model: 'gemini-2.5-pro',
      output_config: { effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/google');
    expect(params.providerOptions?.google?.thinkingConfig).toMatchObject({
      includeThoughts: true,
      thinkingBudget: 8192,
    });
  });

  it('maps output_config.effort to OpenAI reasoningEffort without dropping store/include', () => {
    const params = translateRequest({
      model: 'gpt-5.5',
      output_config: { effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/openai');
    expect(params.providerOptions?.openai).toMatchObject({
      store: false,
      include: ['reasoning.encrypted_content'],
      reasoningEffort: 'high',
    });
  });

  it('maps output_config.effort to OpenRouter reasoning when provider metadata allows it', () => {
    const params = translateRequest({
      model: 'z-ai/glm-5.2',
      output_config: { effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@openrouter/ai-sdk-provider', {
      reasoningMetadata: {
        providerId: 'openrouter',
        supportedParameters: ['reasoning'],
      },
    });
    expect(params.providerOptions?.openrouter).toEqual({
      reasoning: {
        effort: 'high',
        exclude: false,
      },
    });
  });

  it('uses defaultEffort when the client omits output_config.effort', () => {
    const params = translateRequest({
      model: 'gemini-2.5-pro',
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/google', { defaultEffort: 'medium' });
    expect(params.providerOptions?.google?.thinkingConfig).toMatchObject({
      thinkingBudget: 4096,
    });
  });

  it('fixedEffort wins over the client output_config.effort', () => {
    const params = translateRequest({
      model: 'anthropic-xai__grok-4.3',
      output_config: { effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/xai', { fixedEffort: 'low', reasoningMetadata: { upstreamModelId: 'grok-4.3' } });
    expect(params.providerOptions?.xai).toMatchObject({ reasoningEffort: 'low' });
  });

  it('applies reasoning effort using reasoningMetadata.upstreamModelId, not the gateway-aliased body.model', () => {
    const params = translateRequest({
      model: 'anthropic-xai__grok-4.3',
      output_config: { effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/xai', { reasoningMetadata: { upstreamModelId: 'grok-4.3' } });
    expect(params.providerOptions?.xai).toMatchObject({ reasoningEffort: 'high' });
  });

  it('does not apply reasoning effort when only the gateway-aliased model id is available (regression guard)', () => {
    const params = translateRequest({
      model: 'anthropic-xai__grok-4.3',
      output_config: { effort: 'high' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/xai');
    expect(params.providerOptions?.xai).toBeUndefined();
  });

  it('reads effort from output_config via anthropicEffortFromRequest', () => {
    expect(anthropicEffortFromRequest({ model: 'm', messages: [], output_config: { effort: 'high' } })).toBe('high');
    expect(anthropicEffortFromRequest({ model: 'm', messages: [] })).toBeUndefined();
  });

  it('maps output_config.effort to DeepSeek reasoning_effort via openai-compatible', () => {
    const params = translateRequest({
      model: 'deepseek-v4-flash',
      output_config: { effort: 'max' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/openai-compatible');
    expect(params.providerOptions?.openaiCompatible).toMatchObject({
      reasoningEffort: 'max',
      thinking: { type: 'enabled' },
    });
  });

  it('keys DeepSeek effort to the route provider id when metadata is available', () => {
    const params = translateRequest({
      model: 'deepseek-v4.1-flash',
      output_config: { effort: 'max' },
      messages: [{ role: 'user', content: 'hi' }],
    }, '@ai-sdk/openai-compatible', { reasoningMetadata: { providerId: 'go', upstreamModelId: 'deepseek-v4.1-flash' } });
    expect(params.providerOptions?.go).toMatchObject({
      reasoningEffort: 'max',
      thinking: { type: 'enabled' },
    });
  });
  it('flattens array system prompts', () => {
    const params = translateRequest({
      model: 'grok-4.3', system: [{ text: 'a' }, { text: 'b' }], messages: [],
    }, '@ai-sdk/xai');
    expect(params.instructions).toBe('a\nb');
  });

  it('folds inline role:system messages into the system prompt (skills list)', () => {
    const params = translateRequest({
      model: 'grok-4.3',
      system: 'base prompt',
      messages: [
        { role: 'user', content: 'hi' },
        // Claude Code injects the skills list / system-reminders as a system message
        { role: 'system', content: '<system-reminder>available skills: nlm-skill</system-reminder>' } as any,
      ],
    }, '@ai-sdk/xai');
    expect(params.instructions).toContain('base prompt');
    expect(params.instructions).toContain('nlm-skill');
    // the system message must NOT survive as a regular message
    expect(params.messages).toHaveLength(1);
    expect((params.messages[0] as any).role).toBe('user');
  });

  it('still produces system text when there is no top-level system, only inline', () => {
    const params = translateRequest({
      model: 'grok-4.3',
      messages: [{ role: 'system', content: 'only inline context' } as any],
    }, '@ai-sdk/xai');
    expect(params.instructions).toBe('only inline context');
  });

  it('omits defer_loading tools until referenced in messages', () => {
    const params = translateRequest({
      model: 'grok-4.3',
      messages: [{ role: 'user', content: 'hi' }],
      tools: [
        { name: 'Read', input_schema: { type: 'object' } },
        { name: 'McpTool', input_schema: { type: 'object' }, defer_loading: true },
      ],
    }, '@ai-sdk/xai');
    expect(params.tools && Object.keys(params.tools)).toEqual(['Read']);
  });

  it('augments a retained Claude Agent schema and carries request-scoped routing metadata', () => {
    const source = claudeAgentTool();
    const original = structuredClone(source);
    const params = translateRequest({
      model: subagentRouting.parentModelId,
      messages: [{ role: 'user', content: 'delegate' }],
      tools: [source],
    }, '@ai-sdk/xai', { subagentRouting } as any);
    const translated = (params.tools!.Agent as any).inputSchema.jsonSchema;

    expect(translated.properties.model.enum).toContain('anthropic-relay__grok-4');
    expect((params.tools!.Agent as any).description).toContain(`default: ${subagentRouting.parentModelId}`);
    expect((params as any).subagentRouting).toBe(subagentRouting);
    expect(source).toEqual(original);
  });

  it('does not enable normalization for an unrelated name-only Agent tool', () => {
    const params = translateRequest({
      model: subagentRouting.parentModelId,
      messages: [{ role: 'user', content: 'delegate' }],
      tools: [{
        name: 'Agent',
        description: 'Application agent',
        input_schema: { type: 'object', properties: { prompt: { type: 'string' } } },
      }],
    }, '@ai-sdk/xai', { subagentRouting } as any);

    expect((params as any).subagentRouting).toBeUndefined();
    expect((params.tools!.Agent as any).description).toBe('Application agent');
  });

  it('detects Agent only after provider maxTools truncation', () => {
    const params = translateRequest({
      model: subagentRouting.parentModelId,
      messages: [{ role: 'user', content: 'delegate' }],
      tools: [
        { name: 'Read', input_schema: { type: 'object', properties: {} } },
        claudeAgentTool(),
      ],
    }, '@ai-sdk/xai', { subagentRouting, maxTools: 1 } as any);

    expect(Object.keys(params.tools!)).toEqual(['Read']);
    expect((params as any).subagentRouting).toBeUndefined();
  });

  it('keeps large-catalog Agent guidance bounded', () => {
    const largeRouting: SubagentModelRouting = {
      parentModelId: 'model-0',
      models: Array.from({ length: MAX_MODEL_CATALOG + 1 }, (_, index) => ({
        id: `model-${index}`,
        compatibilityIds: [],
        displayName: `Model ${index}`,
      })),
    };
    const params = translateRequest({
      model: largeRouting.parentModelId,
      messages: [{ role: 'user', content: 'delegate' }],
      tools: [claudeAgentTool()],
    }, '@ai-sdk/xai', { subagentRouting: largeRouting } as any);
    const translatedTool = params.tools!.Agent as any;

    expect(translatedTool.inputSchema.jsonSchema.properties.model.enum).toBeUndefined();
    expect(translatedTool.description).toContain('default: model-0');
    expect(translatedTool.description).not.toContain('model-20');
  });
});

describe('generateAnthropicResponse', () => {
  it('encodes non-streaming tool-call provider signatures for Gemini round-trip', async () => {
    vi.resetModules();
    vi.doMock('ai', () => ({
      generateText: vi.fn(async () => ({
        text: '',
        toolCalls: [{
          toolCallId: 'call_1',
          toolName: 'Read',
          input: { path: 'a' },
          providerMetadata: { google: { thoughtSignature: 'SIG' } },
        }],
        finishReason: 'tool-calls',
        usage: { inputTokens: 1, outputTokens: 2 },
      })),
      streamText: vi.fn(),
      tool: vi.fn((spec: unknown) => spec),
      jsonSchema: vi.fn((schema: unknown) => schema),
    }));

    const { generateAnthropicResponse } = await import('../src/sdk-adapter.js');
    const body = await generateAnthropicResponse({} as never, { messages: [] }, 'gemini-2.5-pro');
    const toolUse = (body.content as any[]).find(item => item.type === 'tool_use');
    expect(toolUse.id).toBe('call_1__ts__U0lH');

    vi.doUnmock('ai');
    vi.resetModules();
  });

  it('reports cached prompt tokens using Anthropic usage fields', async () => {
    vi.resetModules();
    vi.doMock('ai', () => ({
      generateText: vi.fn(async () => ({
        text: 'hello',
        toolCalls: [],
        finishReason: 'stop',
        usage: {
          inputTokens: 17007,
          outputTokens: 8,
          inputTokenDetails: { noCacheTokens: 111, cacheReadTokens: 16896, cacheWriteTokens: 0 },
        },
      })),
      streamText: vi.fn(),
      tool: vi.fn((spec: unknown) => spec),
      jsonSchema: vi.fn((schema: unknown) => schema),
    }));

    const { generateAnthropicResponse } = await import('../src/sdk-adapter.js');
    const body = await generateAnthropicResponse({} as never, { messages: [] }, 'a2agent-model');

    expect(body.usage).toEqual({
      input_tokens: 111,
      output_tokens: 8,
      cache_read_input_tokens: 16896,
    });
    vi.doUnmock('ai');
    vi.resetModules();
  });

  it('reports max_tokens when a non-streaming answer hits the output limit', async () => {
    vi.resetModules();
    vi.doMock('ai', () => ({
      generateText: vi.fn(async () => ({
        text: 'cut off',
        toolCalls: [],
        finishReason: 'length',
        usage: { inputTokens: 3, outputTokens: 4 },
      })),
      streamText: vi.fn(),
      tool: vi.fn((spec: unknown) => spec),
      jsonSchema: vi.fn((schema: unknown) => schema),
    }));

    const { generateAnthropicResponse } = await import('../src/sdk-adapter.js');
    const body = await generateAnthropicResponse({} as never, { messages: [] }, 'qwen-3');

    expect(body.stop_reason).toBe('max_tokens');

    vi.doUnmock('ai');
    vi.resetModules();
  });

  it('forceStream collects a real stream into one response instead of calling generateText', async () => {
    vi.resetModules();
    const generateText = vi.fn();
    vi.doMock('ai', () => ({
      generateText,
      streamText: vi.fn(() => ({
        text: Promise.resolve('hello'),
        toolCalls: Promise.resolve([]),
        toolResults: Promise.resolve([]),
        finishReason: Promise.resolve('stop'),
        usage: Promise.resolve({ inputTokens: 3, outputTokens: 4 }),
      })),
      tool: vi.fn((spec: unknown) => spec),
      jsonSchema: vi.fn((schema: unknown) => schema),
    }));

    const { generateAnthropicResponse } = await import('../src/sdk-adapter.js');
    const body = await generateAnthropicResponse({} as never, { messages: [] }, 'gpt-5.6-sol', { forceStream: true });

    expect(generateText).not.toHaveBeenCalled();
    expect((body.content as any[])[0]).toEqual({ type: 'text', text: 'hello' });
    expect(body.usage).toEqual({ input_tokens: 3, output_tokens: 4 });

    vi.doUnmock('ai');
    vi.resetModules();
  });

  it.each(['length', 'content-filter'])('does not publish Claude tools after %s in collected replies', async finishReason => {
    vi.resetModules();
    vi.doMock('ai', async importOriginal => ({
      ...await importOriginal<object>(),
      generateText: vi.fn(async () => ({
        finishReason, text: 'partial', usage: {},
        toolCalls: [{ toolCallId: 'a', toolName: 'Read', input: {} }],
      })),
    }));
    try {
      const { generateAnthropicResponse } = await import('../src/sdk-adapter.js');
      const body = await generateAnthropicResponse({} as never, { messages: [] }, 'm');
      expect(body.content).toEqual([{ type: 'text', text: 'partial' }]);
    } finally { vi.doUnmock('ai'); vi.resetModules(); }
  });

  it('normalizes completed Claude Agent calls without changing unrelated tools', async () => {
    vi.resetModules();
    vi.doMock('ai', () => ({
      generateText: vi.fn(async () => ({
        text: '',
        toolCalls: [
          {
            toolCallId: 'call_agent',
            toolName: 'Agent',
            input: { prompt: 'inspect', subagent_type: 'general-purpose' },
          },
          {
            toolCallId: 'call_read',
            toolName: 'Read',
            input: { path: 'a' },
          },
        ],
        finishReason: 'tool-calls',
        usage: { inputTokens: 1, outputTokens: 2 },
      })),
      streamText: vi.fn(),
      tool: vi.fn((spec: unknown) => spec),
      jsonSchema: vi.fn((schema: unknown) => schema),
    }));

    const { generateAnthropicResponse } = await import('../src/sdk-adapter.js');
    const body = await generateAnthropicResponse({} as never, {
      messages: [],
      subagentRouting,
    }, 'qwen-3');
    const toolUses = (body.content as any[]).filter(item => item.type === 'tool_use');

    expect(toolUses[0].input.model).toBe(subagentRouting.parentModelId);
    expect(toolUses[1].input).toEqual({ path: 'a' });

    vi.doUnmock('ai');
    vi.resetModules();
  });
});

// ── streaming translation ────────────────────────────────────────────────────
async function collect(
  parts: any[],
  model = 'm',
  routing?: SubagentModelRouting,
): Promise<{ events: Array<{ event: string; data: any }>; raw: string }> {
  let raw = '';
  async function* gen() { for (const p of parts) yield p; }
  await writeAnthropicStream(gen() as any, model, (c) => { raw += c; }, undefined, 0, routing);
  const events = raw.split('\n\n').filter(Boolean).map(block => {
    const [evLine, dataLine] = block.split('\n');
    return { event: evLine.replace('event: ', ''), data: JSON.parse(dataLine.replace('data: ', '')) };
  });
  return { events, raw };
}

describe('writeAnthropicStream', () => {
  const agent = { type: 'tool-call', toolName: 'Agent', toolCallId: 'a', input: { prompt: 'inspect' } };
  it('preserves text but withholds tools if a pool iterator throws', async () => {
    async function* broken() {
      yield agent;
      yield { type: 'text-delta', text: 'received' };
      throw new Error('pool member failed');
    }
    let wire = '';
    await expect(writeAnthropicStream(broken(), 'm', chunk => { wire += chunk; })).rejects.toThrow('pool member failed');
    expect(wire).toContain('received');
    expect(wire).not.toMatch(/tool_use|message_stop/);
  });
  it('does not finish interrupted thinking with a fabricated signature during recovery', async () => {
    const { events, raw } = await collect([
      { type: 'reasoning-delta', text: 'unfinished thought' }, agent,
      { type: 'reasoning-delta', text: 'pending' },
      { type: 'text-delta', text: 'received' }, { type: 'error', error: 'reset' },
    ]);
    expect(raw).toContain('received');
    expect(raw).not.toMatch(/tool_use|signature_delta|message_stop|pending/);
    expect(events.at(-1)?.event).toBe('error');
  });

  it('never retries a broken writer when reporting a failed batch', async () => {
    const sink = vi.fn(() => { throw new Error('client gone'); });
    async function* broken() {
      yield agent;
      yield { type: 'text-delta', text: 'received' };
      yield { type: 'error', error: 'reset' };
    }
    await expect(writeAnthropicStream(broken(), 'm', sink)).rejects.toThrow('client gone');
    expect(sink).toHaveBeenCalledOnce();
  });

  it.each([
    { type: 'error', error: 'broken' },
    { type: 'abort', reason: 'provider reset' },
    { type: 'tool-call', toolName: 'Read', toolCallId: 'b', input: '{"cut":', invalid: true },
    { type: 'finish', finishReason: 'error' },
    { type: 'text-end' },
  ])('preserves text after a withheld tool on a failed stream (#%#)', async terminal => {
    const registerSubagentRoute = vi.fn(() => 'unused');
    const { events } = await collect([
      { type: 'text-delta', text: 'before' }, agent,
      { type: 'text-delta', text: 'after' }, { type: 'text-delta', text: ' the call' }, terminal,
    ], 'm', { ...subagentRouting, registerSubagentRoute });
    expect(events.flatMap(e => e.data.delta?.text ?? []).join('')).toBe('beforeafter the call');
    expect(events.some(e => e.data.content_block?.type === 'tool_use' || e.event === 'message_stop')).toBe(false);
    expect(registerSubagentRoute).not.toHaveBeenCalled();
    expect(events.filter(e => e.event === 'error')).toHaveLength(1);
    expect(events.at(-1)?.event).toBe('error');
  });

  it.each([
    { type: 'abort' },
    { type: 'error', error: 'connection reset' },
    { type: 'tool-call', toolName: 'Read', toolCallId: 'b', input: '{"cut":', invalid: true },
    { type: 'tool-call', toolName: 'Read', toolCallId: 'a', input: {} },
    { type: 'tool-call', toolName: 'Agent', toolCallId: 'b', input: { model: 'unavailable' } },
    { type: 'text-delta', text: 'EOF' },
    { type: 'finish', finishReason: 'length' },
    { type: 'finish', finishReason: 'content-filter' },
  ])('does not register or release an Agent on failed or truncated batches (#%#)', async last => {
    const registerSubagentRoute = vi.fn(() => 'unused');
    const parts = [agent, last];
    if (last.type === 'tool-call') parts.push({ type: 'finish', finishReason: 'tool-calls' });
    const { events } = await collect(parts, 'm', { ...subagentRouting, registerSubagentRoute });
    expect(events.some(e => e.data.content_block?.type === 'tool_use')).toBe(false);
    expect(registerSubagentRoute).not.toHaveBeenCalled();
    if (last.type !== 'finish') expect(events.filter(e => e.event === 'error')).toHaveLength(1);
    else expect(events.at(-1)?.event).toBe('message_stop');
  });

  it('keeps text and signed reasoning in order around verified tools', async () => {
    const { events } = await collect([
      { type: 'text-delta', text: 'before' }, agent,
      { type: 'reasoning-delta', text: 'why' },
      { type: 'reasoning-end', providerMetadata: { google: { thoughtSignature: 'proof' } } },
      { type: 'tool-call', toolName: 'Read', toolCallId: 'b', input: {} },
      { type: 'finish', finishReason: 'stop' },
    ]);
    expect(events.filter(e => e.event === 'content_block_start').map(e => e.data.content_block.type))
      .toEqual(['text', 'tool_use', 'thinking', 'tool_use']);
    expect(events.find(e => e.data.delta?.signature === 'proof')?.data.index).toBe(2);
    expect(events.find(e => e.event === 'message_delta')?.data.delta.stop_reason).toBe('tool_use');
  });
  it.each([
    { type: 'abort', reason: 'cancelled' },
    { type: 'finish', finishReason: 'error' },
    { type: 'reasoning-delta', text: 'no terminal' },
    { type: 'tool-input-start', id: 'a', toolName: 'Read' },
  ])('fails interrupted output exactly once after $type', async last => {
    const { events } = await collect([{ type: 'reasoning-start' }, last]);
    expect(events.filter(e => e.event === 'error')).toHaveLength(1);
    expect(events.some(e => ['message_stop', 'message_delta'].includes(e.event))).toBe(false);
    expect(events.some(e => e.data.delta?.type === 'signature_delta')).toBe(false);
  });

  it.each([
    { type: 'tool-call', toolName: 'Read', toolCallId: 'a', input: '{"path":', invalid: true },
    { type: 'tool-input-start', toolName: 'Read', id: 'a' },
  ])('never emits corrupt tool input as an executable object ($type)', async part => {
    const { events } = await collect([part, { type: 'finish', finishReason: 'tool-calls' }]);
    expect(events.map(e => e.event)).toEqual(['error']);
  });

  it('keeps a length stop for a cut-off tool without opening a tool block', async () => {
    const { events } = await collect([
      { type: 'tool-input-start', id: 'a', toolName: 'Read' },
      { type: 'finish', finishReason: 'length' },
    ]);
    expect(events.map(e => e.event)).toEqual(['message_start', 'message_delta', 'message_stop']);
    expect(events[1].data.delta.stop_reason).toBe('max_tokens');
  });
  it('emits a well-formed text turn', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'text-start', id: 't1' },
      { type: 'text-delta', id: 't1', text: 'Hello' },
      { type: 'text-delta', id: 't1', text: ' world' },
      { type: 'text-end', id: 't1' },
      { type: 'finish', finishReason: 'stop', totalUsage: { inputTokens: 5, outputTokens: 2 } },
    ]);
    const types = events.map(e => e.event);
    expect(types).toEqual([
      'message_start', 'content_block_start', 'content_block_delta', 'content_block_delta',
      'content_block_stop', 'message_delta', 'message_stop',
    ]);
    const delta = events.find(e => e.event === 'message_delta')!;
    expect(delta.data.delta.stop_reason).toBe('end_turn');
    expect(delta.data.usage).toEqual({ input_tokens: 5, output_tokens: 2 });
  });

  it('reports streaming cache reads without overstating uncached input', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'text-start', id: 't1' },
      { type: 'text-delta', id: 't1', text: 'Hello' },
      { type: 'text-end', id: 't1' },
      {
        type: 'finish',
        finishReason: 'stop',
        totalUsage: {
          inputTokens: 17007,
          outputTokens: 8,
          inputTokenDetails: { noCacheTokens: 111, cacheReadTokens: 16896, cacheWriteTokens: 0 },
        },
      },
    ]);
    const delta = events.find(e => e.event === 'message_delta')!;
    expect(delta.data.usage).toEqual({
      input_tokens: 111,
      output_tokens: 8,
      cache_read_input_tokens: 16896,
    });
  });

  it('maps a mid-stream 401 to a non-retryable authentication_error instead of a generic api_error', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'error', error: { statusCode: 401, message: 'Unauthorized' } },
    ]);
    const errorEvent = events.find(e => e.event === 'error')!;
    expect(errorEvent.data.error).toEqual({ type: 'authentication_error', message: 'Unauthorized' });
  });

  it('falls back to a generic api_error for an unrecognized upstream failure', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'error', error: { message: 'Something went wrong' } },
    ]);
    const errorEvent = events.find(e => e.event === 'error')!;
    expect(errorEvent.data.error).toEqual({ type: 'api_error', message: 'Something went wrong' });
  });

  it('preserves signed tool starts when the provider repeats a start without metadata', async () => {
    const start = { type: 'tool-input-start', id: 'repeat', toolName: 'Read' };
    const { events } = await collect([
      { ...start, providerMetadata: { google: { thoughtSignature: 'SIG9' } } }, start,
      { type: 'tool-call', toolCallId: 'repeat', toolName: 'Read', input: {} },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    expect(events.find(e => e.event === 'content_block_start')?.data.content_block.id).toBe('repeat__ts__U0lHOQ');
  });

  it('rejects conflicting tool names for the same start id', async () => {
    const { events } = await collect([
      { type: 'tool-input-start', id: 'conflict', toolName: 'Read' },
      { type: 'tool-input-start', id: 'conflict', toolName: 'Write' },
      { type: 'tool-call', toolCallId: 'conflict', toolName: 'Write', input: {} },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    expect(events.at(-1)?.event).toBe('error');
    expect(events.some(e => e.data.content_block?.type === 'tool_use')).toBe(false);
  });

  it('encodes thought_signature into the tool_use id and reports tool_use stop', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'tool-input-start', id: 'call_9', toolName: 'Read', providerMetadata: { google: { thoughtSignature: 'SIG9' } } },
      { type: 'tool-input-delta', id: 'call_9', delta: '{"path":"x"}' },
      { type: 'tool-input-end', id: 'call_9' },
      { type: 'tool-call', toolCallId: 'call_9', toolName: 'Read', input: { path: 'x' } },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    const start = events.find(e => e.event === 'content_block_start')!;
    expect(start.data.content_block.type).toBe('tool_use');
    expect(start.data.content_block.id).toBe('call_9__ts__U0lHOQ');
    expect(events.find(e => e.event === 'message_delta')!.data.delta.stop_reason).toBe('tool_use');
  });

  it('keeps interleaved tool arguments inside their own open blocks', async () => {
    const { events } = await collect([
      { type: 'tool-input-start', id: 'a', toolName: 'Read' },
      { type: 'tool-input-start', id: 'b', toolName: 'Read' },
      { type: 'tool-input-delta', id: 'a', delta: '{"file_path":"a"}' },
      { type: 'tool-input-delta', id: 'b', delta: '{"file_path":"b"}' },
      { type: 'tool-call', toolCallId: 'a', toolName: 'Read', input: { file_path: 'a' } },
      { type: 'tool-call', toolCallId: 'b', toolName: 'Read', input: { file_path: 'b' } },
      { type: 'finish', finishReason: 'tool-calls' },
    ]);
    const blocks = events.filter(e => e.event.startsWith('content_block_'));
    expect(blocks.map(e => e.event)).toEqual([
      'content_block_start', 'content_block_delta', 'content_block_stop',
      'content_block_start', 'content_block_delta', 'content_block_stop',
    ]);
    expect(blocks.map(e => e.data.index)).toEqual([0, 0, 0, 1, 1, 1]);
    expect(JSON.parse(blocks[1].data.delta.partial_json)).toEqual({ file_path: 'a' });
    expect(JSON.parse(blocks[4].data.delta.partial_json)).toEqual({ file_path: 'b' });
  });

  it('buffers Claude Agent input and emits one normalized JSON delta', async () => {
    const { events, raw } = await collect([
      { type: 'start' },
      { type: 'tool-input-start', id: 'call_agent', toolName: 'Agent' },
      { type: 'tool-input-delta', id: 'call_agent', delta: '{"prompt":"inspect",' },
      { type: 'tool-input-delta', id: 'call_agent', delta: '"subagent_type":"general-purpose"}' },
      { type: 'tool-input-end', id: 'call_agent' },
      {
        type: 'tool-call',
        toolCallId: 'call_agent',
        toolName: 'Agent',
        input: { prompt: 'inspect', subagent_type: 'general-purpose' },
      },
      { type: 'finish', finishReason: 'tool-calls' },
    ], 'qwen-3', correlatedSubagentRouting);
    const deltas = events.filter(event => (
      event.event === 'content_block_delta'
      && event.data.delta.type === 'input_json_delta'
    ));

    expect(deltas).toHaveLength(1);
    expect(JSON.parse(deltas[0].data.delta.partial_json)).toEqual({
      subagent_type: 'general-purpose',
      prompt: expect.stringContaining('<relay-ai-subagent-route'),
    });
    expect(raw).not.toContain('\"prompt\":\"inspect\",');
    expect(events.indexOf(deltas[0])).toBeLessThan(
      events.findIndex(event => event.event === 'content_block_stop'),
    );
  });

  it('normalizes an Agent tool-call that arrives without streamed input parts', async () => {
    const { events } = await collect([
      { type: 'start' },
      {
        type: 'tool-call',
        toolCallId: 'call_agent',
        toolName: 'Agent',
        input: { prompt: 'Inspect.', subagent_type: 'general-purpose', model: 'relay:grok' },
      },
      { type: 'finish', finishReason: 'tool-calls' },
    ], 'qwen-3', correlatedSubagentRouting);
    const delta = events.find(event => event.data?.delta?.type === 'input_json_delta')!;

    const input = JSON.parse(delta.data.delta.partial_json);
    expect(input.model).toBeUndefined();
    expect(input.prompt).toContain('<relay-ai-subagent-route');
  });

  it('discards buffered Agent input when the upstream stream errors', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'tool-input-start', id: 'call_agent', toolName: 'Agent' },
      { type: 'tool-input-delta', id: 'call_agent', delta: '{"prompt":"partial"}' },
      { type: 'error', error: { statusCode: 429, message: 'rate limited' } },
    ], 'qwen-3', subagentRouting);

    expect(events.filter(event => event.data?.delta?.type === 'input_json_delta')).toHaveLength(0);
    expect(events.filter(event => event.event === 'content_block_start')).toHaveLength(0);
    expect(events.at(-1)?.event).toBe('error');
  });

  it('reports an invalid explicit selector without opening an Agent block', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'tool-input-start', id: 'call_agent', toolName: 'Agent' },
      { type: 'tool-input-end', id: 'call_agent' },
      {
        type: 'tool-call',
        toolCallId: 'call_agent',
        toolName: 'Agent',
        input: { subagent_type: 'general-purpose', model: 'claude-sonnet-5' },
      },
    ], 'qwen-3', subagentRouting);

    expect(events.filter(event => event.event === 'content_block_start')).toHaveLength(0);
    expect(events.at(-1)?.event).toBe('error');
    expect(events.at(-1)?.data.error.type).toBe('invalid_request_error');
    expect(events.at(-1)?.data.error.message).toContain('claude-sonnet-5');
  });

  it('emits thinking block with a signature_delta close (Google SDK)', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'reasoning-start', id: 'r1' },
      { type: 'reasoning-delta', id: 'r1', text: 'thinking...' },
      { type: 'reasoning-end', id: 'r1', providerMetadata: { google: { thoughtSignature: 'RSIG' } } },
      { type: 'text-start', id: 't1' },
      { type: 'text-delta', id: 't1', text: 'done' },
      { type: 'finish', finishReason: 'stop' },
    ]);
    const thinkStart = events.find(e => e.event === 'content_block_start')!;
    expect(thinkStart.data.content_block.type).toBe('thinking');
    const sigDelta = events.find(e => e.event === 'content_block_delta' && e.data.delta.type === 'signature_delta')!;
    expect(sigDelta.data.delta.signature).toBe('RSIG');
  });

  it('emits thinking block with OpenAI reasoningEncryptedContent in signature_delta', async () => {
    const { events } = await collect([
      { type: 'start' },
      { type: 'reasoning-start', id: 'r1' },
      { type: 'reasoning-delta', id: 'r1', text: 'thinking...' },
      { type: 'reasoning-end', id: 'r1', providerMetadata: { openai: { reasoningEncryptedContent: 'enc_xyz' } } },
      { type: 'text-start', id: 't1' },
      { type: 'text-delta', id: 't1', text: 'done' },
      { type: 'finish', finishReason: 'stop' },
    ]);
    const sigDelta = events.find(e => e.event === 'content_block_delta' && e.data.delta.type === 'signature_delta')!;
    expect(sigDelta.data.delta.signature).toBe('enc_xyz');
  });
});
