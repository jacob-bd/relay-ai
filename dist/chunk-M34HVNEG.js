#!/usr/bin/env node
import {
  customEndpointKind,
  recordModelTestResult
} from "./chunk-P7RUNSRU.js";
import {
  cachedModelToLocal
} from "./chunk-3HFV4HHD.js";
import {
  poolModelRevision
} from "./chunk-TTQFWLXZ.js";
import {
  buildPricingIndex,
  enrichModelsForProviderPricing,
  isFreeCopilotModel,
  isFreeStatus,
  loadPricingCache,
  loadRegistry,
  poolFreeStatus,
  providerModelsById,
  sameProviderTarget
} from "./chunk-6Q7XEG3O.js";

// src/registry/test-state.ts
import { isDeepStrictEqual } from "util";
function currentFreeStatus(provider, cached) {
  if (cached.userMarkedFree || cached.localEndpoint) return "verified_free";
  const [model] = enrichModelsForProviderPricing([cached], buildPricingIndex(loadPricingCache()), provider.templateId, provider.id);
  return poolFreeStatus({ model, providerId: provider.id, templateId: provider.templateId });
}
function recordCompletedTest(member, result, context) {
  const measured = context?.measured && context.measured > 0 ? context.measured : void 0;
  try {
    recordModelTestResult(member.providerId, member.modelId, result.ok ? {
      ok: true,
      latencyMs: result.latencyMs,
      toolsPassed: result.toolsPassed,
      ...context ? { contextConfirmed: measured !== void 0 } : {},
      ...measured ? { contextWindow: measured } : {}
    } : {
      ok: false,
      ...result.error ? { error: result.error } : {},
      ...result.transient ? { transient: true } : {}
    });
  } catch {
  }
}
function modelTestGuard({ providerId, modelId }, initial) {
  function read(providers = loadRegistry(void 0, { persist: false }).providers) {
    const provider = providers.find((p) => p.id === providerId);
    if (!provider) return;
    const cached = providerModelsById(provider).get(modelId);
    const model = cached && cachedModelToLocal(cached, provider, void 0, "codex");
    const revision = model?.npm ? poolModelRevision({
      id: providerId,
      authRef: provider.authRef,
      authType: provider.authType,
      headers: provider.api.headers
    }, model) : void 0;
    return {
      provider,
      row: cached?.id,
      revision,
      result: provider.modelTestResults?.[modelId],
      eligibility: {
        enabled: provider.enabled,
        free: cached && currentFreeStatus(provider, cached),
        marked: model?.userMarkedFree === true,
        hidden: cached && provider.hiddenModelIds?.includes(cached.id) === true
      },
      window: model?.contextWindow,
      estimated: model?.contextWindowEstimated === true
    };
  }
  const before = read(initial);
  const matches = (scope) => (revision, latest) => {
    if (scope !== "retire" && before?.provider.enabled === false) return false;
    if (revision && before?.revision && revision !== before.revision) return false;
    const after = read(latest);
    if (!before || !after) return before === after;
    if (!sameProviderTarget(before.provider, after.provider) || before.row !== after.row) return false;
    if (before.revision !== after.revision || !isDeepStrictEqual(before.result, after.result)) return false;
    if (scope === "result" || scope === "retire") return true;
    if (!isDeepStrictEqual(before.eligibility, after.eligibility)) return false;
    if (scope === "pool" && revision && after.revision && after.eligibility.free !== "verified_free" && !(after.eligibility.free === "unknown" && isFreeCopilotModel(after.provider.id, modelId))) return false;
    return scope === "probe" || before.window === after.window && before.estimated === after.estimated;
  };
  const canVerify = matches("pool");
  const measureAllowed = !!before?.row && (!!customEndpointKind(before.provider) || isFreeStatus(before.eligibility.free));
  return {
    canRecord: matches("result"),
    canRetire: matches("retire"),
    canProbe: matches("probe"),
    canVerify,
    measureAllowed,
    canMeasure: () => measureAllowed && canVerify()
  };
}

export {
  recordCompletedTest,
  modelTestGuard
};
//# sourceMappingURL=chunk-M34HVNEG.js.map