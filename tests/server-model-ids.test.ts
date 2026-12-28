import { describe, expect, it } from 'vitest';
import {
  buildDedupedModelRows,
  buildServerSubagentModelRouting,
  createGatewayModelCatalog,
  createModelCatalog,
  formatGatewayAnthropicModels,
  formatOpenAIModels,
  gatewayModelIdentity,
  openAiExposedId,
  openAiIdCollisions,
  type ServerModelInfo,
} from '../src/server/models.js';

// Mirrors a real collision observed on the live server: the same OpenAI-format
// model id ("grok-4.5") offered by three distinct providers, plus one unique
// id that must stay bare.
const collidingModels: ServerModelInfo[] = [
  {
    id: 'grok-4.5',
    name: 'Grok 4.5 (xAI)',
    isFree: false,
    brand: 'xAI',
    providerLabel: 'xAI',
    providerId: 'xai',
    sourceBackend: 'xai',
    modelFormat: 'openai',
    npm: '@ai-sdk/xai',
  },
  {
    id: 'grok-4.5',
    name: 'Grok 4.5 (Groq)',
    isFree: false,
    brand: 'xAI',
    providerLabel: 'Groq',
    providerId: 'groq',
    sourceBackend: 'groq',
    modelFormat: 'openai',
    npm: '@ai-sdk/groq',
  },
  {
    id: 'grok-4.5',
    name: 'Grok 4.5 (OpenRouter)',
    isFree: false,
    brand: 'xAI',
    providerLabel: 'OpenRouter',
    providerId: 'openrouter',
    sourceBackend: 'openrouter',
    modelFormat: 'openai',
    npm: '@openrouter/ai-sdk-provider',
  },
  {
    id: 'qwen3.8-max-preview',
    name: 'Qwen3.8 Max Preview',
    isFree: false,
    brand: 'Qwen',
    providerLabel: 'Qwen Cloud',
    providerId: 'qwen-cloud-token-plan',
    sourceBackend: 'qwen-cloud-token-plan',
    modelFormat: 'openai',
    npm: '@ai-sdk/alibaba',
  },
];

describe('openAiIdCollisions / openAiExposedId', () => {
  it('flags only ids shared by more than one model', () => {
    const collisions = openAiIdCollisions(collidingModels);
    expect(collisions.has('grok-4.5')).toBe(true);
    expect(collisions.has('qwen3.8-max-preview')).toBe(false);
  });

  it('scopes colliding ids as provider/model, leaves unique ids bare', () => {
    const collisions = openAiIdCollisions(collidingModels);
    expect(openAiExposedId(collidingModels[0]!, collisions)).toBe('xai/grok-4.5');
    expect(openAiExposedId(collidingModels[1]!, collisions)).toBe('groq/grok-4.5');
    expect(openAiExposedId(collidingModels[2]!, collisions)).toBe('openrouter/grok-4.5');
    expect(openAiExposedId(collidingModels[3]!, collisions)).toBe('qwen3.8-max-preview');
  });

  it('disambiguates ids that already contain a slash', () => {
    const slashModels: ServerModelInfo[] = [
      {
        id: 'poolside/laguna-xs-2.1:free',
        name: 'Laguna XS (Kilo)',
        isFree: true,
        brand: 'Poolside',
        providerId: 'kilo',
        sourceBackend: 'kilo',
        modelFormat: 'openai',
      },
      {
        id: 'poolside/laguna-xs-2.1:free',
        name: 'Laguna XS (OpenRouter)',
        isFree: true,
        brand: 'Poolside',
        providerId: 'openrouter',
        sourceBackend: 'openrouter',
        modelFormat: 'openai',
      },
    ];
    const collisions = openAiIdCollisions(slashModels);
    expect(openAiExposedId(slashModels[0]!, collisions)).toBe('kilo/poolside/laguna-xs-2.1:free');
    expect(openAiExposedId(slashModels[1]!, collisions)).toBe('openrouter/poolside/laguna-xs-2.1:free');
  });
});

describe('formatOpenAIModels with collisions', () => {
  it('keeps an exact provider/model id distinct from a generated scoped id', () => {
    const literal = { ...collidingModels[2]!, id: 'xai/grok-4.5' };
    const shared = collidingModels.slice(0, 2);
    for (const models of [[literal, ...shared], [...shared, literal]]) {
      const listed = formatOpenAIModels(models).data;
      const rows = buildDedupedModelRows(models);
      expect(new Set(listed.map(item => item.id)).size).toBe(models.length);
      for (const catalog of [createModelCatalog(models), createGatewayModelCatalog(models)]) {
        expect(catalog.get(literal.id)).toBe(literal);
        for (const [i, model] of models.entries()) {
          const id = listed[i]!.id;
          expect(catalog.get(id)).toBe(model);
          expect(rows.find(row => row.name === model.name)?.openaiId).toBe(id);
          expect(gatewayModelIdentity(model, models).compatibilityIds).toContain(id);
        }
      }
    }
  });

  it('emits unique ids for every model, scoping only the collisions', () => {
    const result = formatOpenAIModels(collidingModels);
    const ids = result.data.map(m => m.id);
    expect(new Set(ids).size).toBe(ids.length); // no duplicates
    expect(ids).toEqual(['xai/grok-4.5', 'groq/grok-4.5', 'openrouter/grok-4.5', 'qwen3.8-max-preview']);
  });
});

describe('catalog lookup with collisions', () => {
  it.each([true, false])('resolves a literal 1M discovery id when a client strips its suffix (masked %s)', maskGatewayIds => {
    const tagged = { ...collidingModels[0]!, id: 'claude-test[1m]', providerId: 'anthropic', contextWindow: 1_000_000 };
    const plain = { ...collidingModels[1]!, id: 'claude-test', providerId: 'other' };
    for (const models of [[plain, tagged], [tagged, plain], [tagged]]) {
      const options = { maskGatewayIds };
      const catalog = createGatewayModelCatalog(models, options);
      const listed = formatGatewayAnthropicModels(models, options).data[models.indexOf(tagged)]!.id;
      expect(listed).toMatch(/\[1m\]$/);
      expect(catalog.get(listed)).toBe(tagged);
      expect(catalog.get(listed.slice(0, -4))).toBe(tagged);
      if (models.includes(plain)) expect(catalog.get(plain.id)).toBe(plain);
    }
  });

  describe.each([true, false])('1M aliases (masked %s)', maskGatewayIds => {
    const options = { maskGatewayIds, longContextDisplay: 'single-1m' as const };
    const one = { ...collidingModels[0]!, contextWindow: 1_000_000 };
    const two = { ...collidingModels[1]!, contextWindow: 1_000_000 };

    it.each([
      ['claude-test', 'custom-acme', 'claude-test[1m]'],
      ['claude-test[1m]', 'custom-acme', 'claude-test'],
      ['claude-test', 'other', 'claude-test'],
      ['claude-test', 'custom-acme', 'claude-test'],
    ])('routes listed and parent ids to their own accounts for %s and %s/%s', (nativeId, providerId, id) => {
      const native = { ...one, providerId: 'anthropic', id: nativeId };
      const partner = { ...two, providerId, id };
      for (const models of [[native, partner], [partner, native]]) {
        const catalog = createGatewayModelCatalog(models, options);
        const listing = formatGatewayAnthropicModels(models, options).data;
        const rows = buildDedupedModelRows(models, options);
        for (const [i, model] of models.entries()) {
          const routing = buildServerSubagentModelRouting(models, model, options);
          const listed = listing[i]!.id;
          expect(catalog.get(listed)).toBe(model);
          expect(catalog.get(listed.replace(/\[1m\]$/, ''))).toBe(model);
          expect(routing.parentModelId).toBe(listed);
          expect(routing.models[i]!.id).toBe(listed);
          expect(gatewayModelIdentity(model, models, options).publicId).toBe(listed);
          expect(rows.find(row => row.name === model.name)?.anthropicId).toBe(listed);
          for (const key of routing.models[i]!.compatibilityIds) expect(catalog.get(key)).toBe(model);
        }
      }
    });

    it('reserves a third account’s literal id even when it resembles a generated alias', () => {
      const first = { ...one, providerId: 'anthropic', id: 'claude-test' };
      const second = { ...two, providerId: 'other', id: first.id };
      const shadow = { ...two, providerId: 'partner', id: 'anthropic-other__claude-test' };
      const models = [first, second, shadow];
      const catalog = createGatewayModelCatalog(models, options);
      expect(catalog.get(shadow.id)).toBe(shadow);
      const listing = formatGatewayAnthropicModels(models, options).data;
      for (const [i, model] of models.entries()) {
        expect(catalog.get(listing[i]!.id)).toBe(model);
        expect(catalog.get(listing[i]!.id.replace(/\[1m\]$/, ''))).toBe(model);
      }
    });

    it.each([128_000, 1_000_000])('does not replace the first account at %i tokens', contextWindow => {
      const first = { ...one, contextWindow };
      const models = [first, two];
      const catalog = createGatewayModelCatalog(models, options);
      const routing = buildServerSubagentModelRouting(models, first, options);
      expect(catalog.get(first.id)).toBe(first);
      expect(routing.models[1]!.compatibilityIds).not.toContain(first.id);
      for (const [i, model] of models.entries()) {
        for (const id of routing.models[i]!.compatibilityIds) expect(catalog.get(id)).toBe(model);
      }
      expect(gatewayModelIdentity({ ...two }, models, options).compatibilityIds).toContain(two.id);
    });

    it('prefers an exact bare id to a derived alias in either registration order', () => {
      const tagged = { ...two, id: two.id + '[1m]' };
      for (const models of [[one, tagged], [tagged, one]]) {
        const catalog = createGatewayModelCatalog(models, options);
        expect(catalog.get(one.id)).toBe(one);
        expect(catalog.get(tagged.id)).toBe(tagged);
        expect(gatewayModelIdentity(tagged, models, options).compatibilityIds).not.toContain(one.id);
      }
      const models = [tagged, { ...one, id: tagged.id }];
      expect(createGatewayModelCatalog(models, options).get(one.id)).toBe(tagged);
    });

    it('keeps unscoped Claude ids on the first account and numbered aliases distinct', () => {
      const first = { ...one, providerId: 'anthropic', id: 'claude-test' };
      const second = { ...first, providerId: 'anthropic-2' };
      const models = [first, second];
      const catalog = createGatewayModelCatalog(models, options);
      expect(catalog.get(first.id)).toBe(first);
      expect(catalog.get(first.id + '[1m]')).toBe(first);
      expect(catalog.get(gatewayModelIdentity(second, models, options).publicId)).toBe(second);
      expect(catalog.get('anthropic-2/claude-test')).toBe(second);
      const shared = createGatewayModelCatalog([first, { ...first, providerId: 'other' }], options);
      expect(shared.get(first.id)).toBe(first);
      expect(shared.get(first.id + '[1m]')).toBe(first);
    });
  });

  it('createGatewayModelCatalog resolves each provider-scoped id to the correct model', () => {
    const catalog = createGatewayModelCatalog(collidingModels);
    expect(catalog.get('xai/grok-4.5')).toMatchObject({ providerId: 'xai' });
    expect(catalog.get('groq/grok-4.5')).toMatchObject({ providerId: 'groq' });
    expect(catalog.get('openrouter/grok-4.5')).toMatchObject({ providerId: 'openrouter' });
  });

  it('createGatewayModelCatalog resolves the unique bare id directly', () => {
    const catalog = createGatewayModelCatalog(collidingModels);
    expect(catalog.get('qwen3.8-max-preview')).toMatchObject({ providerId: 'qwen-cloud-token-plan' });
  });

  it('createGatewayModelCatalog resolves the colliding bare id deterministically (first-registered wins)', () => {
    const catalog = createGatewayModelCatalog(collidingModels);
    expect(catalog.get('grok-4.5')).toMatchObject({ providerId: 'xai' });
  });

  it('createModelCatalog applies the same scoped + bare-first-wins resolution', () => {
    const catalog = createModelCatalog(collidingModels);
    expect(catalog.get('groq/grok-4.5')).toMatchObject({ providerId: 'groq' });
    expect(catalog.get('grok-4.5')).toMatchObject({ providerId: 'xai' });
    expect(catalog.get('qwen3.8-max-preview')).toMatchObject({ providerId: 'qwen-cloud-token-plan' });
  });

  it('does not disturb Anthropic gateway alias resolution, which was already unique', () => {
    const catalog = createGatewayModelCatalog(collidingModels);
    expect(catalog.get('anthropic-xai__grok-4.5')).toMatchObject({ providerId: 'xai' });
    expect(catalog.get('anthropic-groq__grok-4.5')).toMatchObject({ providerId: 'groq' });
    expect(catalog.get('anthropic-openrouter__grok-4.5')).toMatchObject({ providerId: 'openrouter' });
  });
});

describe('buildDedupedModelRows with collisions', () => {
  it('surfaces the scoped OpenAI id in the openaiId column', () => {
    const rows = buildDedupedModelRows(collidingModels);
    const byName = new Map(rows.map(r => [r.name, r]));
    expect(byName.get('Grok 4.5 (xAI)')?.openaiId).toBe('xai/grok-4.5');
    expect(byName.get('Grok 4.5 (Groq)')?.openaiId).toBe('groq/grok-4.5');
    expect(byName.get('Grok 4.5 (OpenRouter)')?.openaiId).toBe('openrouter/grok-4.5');
    expect(byName.get('Qwen3.8 Max Preview')?.openaiId).toBe('qwen3.8-max-preview');
  });

  it('regression: a per-provider-group caller must pass precomputed collisions, or cross-provider clashes go undetected', () => {
    // This mirrors how src/ui/server-control.ts and src/server/index.ts group models by
    // provider label before calling buildDedupedModelRows once per group. If each group call
    // computes collisions from only its own (single-provider) subset, a cross-provider id
    // clash can never be seen — every group sees exactly one model per id.
    const xaiGroup = [collidingModels[0]!];
    const groqGroup = [collidingModels[1]!];

    const wrongXai = buildDedupedModelRows(xaiGroup); // no external collisions passed — bug reproduced
    const wrongGroq = buildDedupedModelRows(groqGroup);
    expect(wrongXai[0]?.openaiId).toBe('grok-4.5'); // wrongly left bare
    expect(wrongGroq[0]?.openaiId).toBe('grok-4.5'); // both providers show the same unscoped id

    const collisions = openAiIdCollisions(collidingModels); // computed over the FULL catalog
    const rightXai = buildDedupedModelRows(xaiGroup, undefined, collisions);
    const rightGroq = buildDedupedModelRows(groqGroup, undefined, collisions);
    expect(rightXai[0]?.openaiId).toBe('xai/grok-4.5');
    expect(rightGroq[0]?.openaiId).toBe('groq/grok-4.5');
  });
});
