#!/usr/bin/env node
import {
  buildIntelligenceLookup,
  loadIntelligenceCache
} from "./chunk-FAQHKHJR.js";
import {
  clearDisabledPoolMember,
  clearPoolMemberHealth,
  disabledMessage,
  disabledPoolMembers,
  memberEndpointRevision,
  recordTestPoolFailure
} from "./chunk-JNMLH6EO.js";
import {
  modelTestGuard
} from "./chunk-5YTFZ3KO.js";
import {
  recordModelTestResult
} from "./chunk-RMJZPCNV.js";
import {
  fetchPoolCatalog,
  groupPoolActivity,
  meetsContextFloor,
  poolDiagnostic,
  poolMembershipProblem,
  poolRoutingProblem,
  readPoolActivity,
  summarizePoolEvents,
  verifyConfiguredPoolMember
} from "./chunk-RTLCILI3.js";
import {
  addFreePoolMember,
  currentPoolReceipt,
  loadPreferences,
  memberUnchanged,
  moveFreePoolMemberTo,
  parseFreePool,
  poolModelRevision,
  removeFreePoolMember,
  savePreferences
} from "./chunk-L273YAVI.js";
import {
  classifyFreeStatus,
  guessModelKindFromName,
  loadRegistry,
  modelsDevModelKind,
  nameKindOutranksChatTest,
  readBody,
  responseAbortSignal,
  sendJson
} from "./chunk-EDC36NET.js";

// src/ui/pool-api.ts
var verifying = /* @__PURE__ */ new Set();
var memberKey = (member) => JSON.stringify([member.providerId, member.modelId]);
function candidateKind(providerId, modelId) {
  const provider = loadRegistry().providers.find((item) => item.id === providerId);
  if (!provider) return {};
  const manual = provider.modelKindOverrides?.[modelId];
  if (manual) return { kind: manual, kindSource: "manual" };
  if (provider.nonChatModelIds?.includes(modelId)) return { kind: "not-chat", kindSource: "test" };
  const guessed = guessModelKindFromName(modelId);
  if (provider.chatModelIds?.includes(modelId)) {
    return nameKindOutranksChatTest(guessed) ? { kind: guessed, kindSource: "name" } : { kind: "chat", kindSource: "test" };
  }
  const known = modelsDevModelKind(provider.id, modelId);
  if (known) return { kind: known, kindSource: "models.dev" };
  return guessed ? { kind: guessed, kindSource: "name" } : {};
}
function isFreeListEntry(model) {
  return Boolean(model.isFree || model.freeStatus === "verified_free" || model.freeStatus === "free_provider" || model.cost && model.cost.input === 0 && model.cost.output === 0);
}
function contextSourceFor(providerId, model) {
  const override = loadRegistry().providers.find((item) => item.id === providerId)?.contextWindowOverrides?.[model.registryModelId ?? model.id];
  if (override?.source === "user") return "set";
  if (override?.source === "measured") return "measured";
  return model.contextWindowEstimated === true ? "estimate" : void 0;
}
function modelMetadata(provider, model, intelligenceFor) {
  const intelligence = intelligenceFor?.(model.id);
  const freeStatus = classifyFreeStatus({ model, providerId: provider.id });
  return {
    providerId: provider.id,
    providerName: provider.name,
    modelId: model.id,
    name: model.customDisplayName ?? model.name ?? model.id,
    family: model.family,
    brand: model.brand,
    reasoningTestRequests: model.reasoning ? 1 + Math.min(4, new Set((model.reasoningEffortLevels ?? []).filter((level) => ["low", "medium", "high", "xhigh", "max"].includes(level))).size || 1) : 1,
    contextWindow: model.contextWindow,
    contextWindowEstimated: model.contextWindowEstimated === true,
    contextSource: contextSourceFor(provider.id, model),
    cost: model.cost,
    freeStatus,
    ...candidateKind(provider.id, model.id),
    ...intelligence ? { intelligence: { score: intelligence.score, name: intelligence.name } } : {}
  };
}
function failedTestProblem(providerId, modelId) {
  const result = loadRegistry().providers.find((item) => item.id === providerId)?.modelTestResults?.[modelId];
  if (!result) return void 0;
  if (!result.ok && !result.transient) return "Failed its last test. Run Test again; it can be added once a test passes.";
  if (result.ok && result.toolsPassed === false) return "Tool calling was not confirmed in the last test. The Relay Free Pool requires tool calling for coding tools.";
  return void 0;
}
function testResultFor(providerId, modelId) {
  return loadRegistry().providers.find((item) => item.id === providerId)?.modelTestResults?.[modelId];
}
function poolMember(pool, member) {
  return pool.members.some((item) => item.providerId === member.providerId && item.modelId === member.modelId);
}
async function beginVerification(member, providers, signal, initial, startedAt, sameTest, alreadyTested = false) {
  const revision = memberEndpointRevision(providers, member);
  const disabled = (await disabledPoolMembers(providers, { members: [member] })).get(member.providerId + "/" + member.modelId);
  signal.throwIfAborted();
  if (alreadyTested && disabled && disabled.since >= startedAt) throw new Error("Pool member changed during Test");
  const unchanged = (guard) => (pool = loadPreferences().freePool) => !signal.aborted && memberUnchanged(member, initial, pool) && guard(revision);
  const current = unchanged(sameTest.canVerify);
  const canRecord = unchanged(sameTest.canRecord);
  function save(receipt) {
    const pool = parseFreePool(loadPreferences().freePool);
    signal.throwIfAborted();
    const unchanged2 = receipt ? current(pool) : canRecord(pool);
    if (!unchanged2) throw new Error("Pool member changed during verification");
    const receipts = pool.receipts.filter((item) => item.member.providerId !== member.providerId || item.member.modelId !== member.modelId);
    if (receipt) receipts.push(receipt);
    savePreferences({ freePool: parseFreePool({ ...pool, receipts }) });
  }
  return {
    current,
    canRecord,
    invalidate: () => save(),
    confirm: async (receipt) => {
      const accepted = await clearDisabledPoolMember(member, receipt.endpointRevision, void 0, {
        signal,
        disabled,
        startedAt,
        beforeClear: () => save(receipt)
      });
      if (!accepted) throw new Error("Pool health changed or the receipt could not be saved");
    }
  };
}
function invalidateUiPoolMember(providerId, modelId) {
  try {
    const current = parseFreePool(loadPreferences().freePool);
    const receipts = current.receipts.filter((item) => item.member.providerId !== providerId || item.member.modelId !== modelId);
    if (receipts.length === current.receipts.length) return false;
    savePreferences({ freePool: parseFreePool({ ...current, receipts }) });
    return true;
  } catch {
    return false;
  }
}
async function verifyUiPoolMember(providerId, modelId, signal, options = {}) {
  try {
    const startedAt = options.startedAt ?? Date.now();
    const initial = options.initial ?? parseFreePool(loadPreferences().freePool);
    const sameTest = modelTestGuard({ providerId, modelId });
    const providers = options.providers ?? await fetchPoolCatalog().catch((error) => {
      if (options.evidence?.tools === "failed") return [];
      throw error;
    });
    const provider = providers.find((item) => item.id === providerId);
    const model = provider?.models.find((item) => item.id === modelId);
    const member = { providerId, modelId };
    if (options.evidence?.tools === "failed") {
      signal.throwIfAborted();
      if (!memberUnchanged(member, initial, loadPreferences().freePool) || !sameTest.canRetire(provider && model?.npm ? poolModelRevision(provider, model) : void 0)) {
        return { ok: false, status: "skipped", reason: "pool-member-changed" };
      }
      invalidateUiPoolMember(providerId, modelId);
    }
    if (!provider || !model || poolMembershipProblem(provider, model)) return void 0;
    if (poolRoutingProblem(provider, model)) return { ok: false, status: "skipped", reason: "unverified-context-window" };
    if (options.evidence?.tools === "failed") return { ok: false, status: "skipped", reason: "probe-failed" };
    const key = memberKey(member);
    if (verifying.has(key)) return { ok: false, status: "skipped", reason: "verification-in-progress" };
    verifying.add(key);
    try {
      signal.throwIfAborted();
      const check = await beginVerification(member, providers, signal, initial, startedAt, sameTest, !!options.evidence);
      if (!check.current()) return { ok: false, status: "skipped", reason: "pool-member-changed" };
      const result = await verifyConfiguredPoolMember(member, providers, signal, {
        evidence: options.evidence,
        reasoning: options.reasoning,
        current: check.current
      });
      signal.throwIfAborted();
      if (result.status !== "verified") {
        if (result.poolFailure?.kind === "canceled") return { ok: false, status: "skipped", reason: "verification-canceled" };
        if (result.reason === "pool-member-changed") return { ok: false, status: "skipped", reason: result.reason };
        if (result.poolFailure && (result.poolFailure.kind === "disabled" || result.poolFailure.kind === "missing")) {
          try {
            const currentPool = parseFreePool(loadPreferences().freePool);
            if (poolMember(currentPool, member)) {
              await recordTestPoolFailure(member, providers, result.poolFailure, void 0, check.current);
            }
          } catch {
          }
        }
        try {
          check.invalidate();
        } catch (error) {
          return { ok: false, status: "skipped", reason: "receipt-save-failed", diagnostic: poolDiagnostic(error) };
        }
        return {
          ok: false,
          status: "skipped",
          reason: result.reason,
          ...result.diagnostic ? { diagnostic: result.diagnostic } : {}
        };
      }
      try {
        await check.confirm(result.receipt);
      } catch (error) {
        return { ok: false, status: "skipped", reason: "receipt-save-failed", diagnostic: poolDiagnostic(error) };
      }
      return { ok: true, status: "verified", receipt: result.receipt };
    } finally {
      verifying.delete(key);
    }
  } catch (error) {
    if (signal.aborted) {
      return { ok: false, status: "skipped", reason: signal.reason?.name === "TimeoutError" ? "probe-timeout" : "verification-canceled" };
    }
    return { ok: false, status: "skipped", reason: "pool-verification-failed", diagnostic: poolDiagnostic(error) };
  }
}
async function recordUiPoolTestFailure(providerId, modelId, failure, signal) {
  if (!failure || failure.kind !== "disabled" && failure.kind !== "missing") {
    return { disabled: false };
  }
  try {
    const pool = parseFreePool(loadPreferences().freePool);
    const member = { providerId, modelId };
    if (!poolMember(pool, member)) return { disabled: false };
    const sameTest = modelTestGuard(member);
    const providers = await fetchPoolCatalog();
    return await recordTestPoolFailure(
      member,
      providers,
      failure,
      void 0,
      () => !signal?.aborted && memberUnchanged(member, pool, loadPreferences().freePool) && sameTest.canRecord(memberEndpointRevision(providers, member))
    );
  } catch {
    return { disabled: false };
  }
}
async function checkUiPoolMember(providerId, modelId, signal, options = {}) {
  const started = Date.now();
  try {
    const initial = parseFreePool(loadPreferences().freePool);
    const sameTest = modelTestGuard({ providerId, modelId });
    const providers = options.providers ?? await fetchPoolCatalog();
    const provider = providers.find((item) => item.id === providerId);
    const model = provider?.models.find((item) => item.id === modelId);
    const member = { providerId, modelId };
    if (!provider || !model) {
      return { ok: false, status: "unavailable", reason: "Model is unavailable or hidden" };
    }
    const membershipProblem = poolMembershipProblem(provider, model);
    if (membershipProblem) {
      return { ok: false, status: "unavailable", reason: membershipProblem };
    }
    const routingProblem = poolRoutingProblem(provider, model);
    if (routingProblem) {
      return { ok: false, status: "failed", reason: routingProblem };
    }
    const key = memberKey(member);
    if (verifying.has(key)) {
      return { ok: false, status: "transient", transient: true, reason: "Verification already in progress" };
    }
    verifying.add(key);
    try {
      signal.throwIfAborted();
      const check = await beginVerification(member, providers, signal, initial, started, sameTest);
      if (!check.current()) return { ok: false, status: "unavailable", reason: "Pool member changed during verification" };
      const result = await verifyConfiguredPoolMember(member, providers, signal, { current: check.current });
      signal.throwIfAborted();
      const latencyMs = Date.now() - started;
      if (result.status === "verified") {
        try {
          await check.confirm(result.receipt);
        } catch (error) {
          return { ok: false, status: "failed", reason: "receipt-save-failed", diagnostic: poolDiagnostic(error), latencyMs };
        }
        try {
          if (!signal.aborted && sameTest.canVerify()) {
            const prev = testResultFor(provider.id, model.id);
            const ctxConfirmed = prev?.contextConfirmed === true || contextSourceFor(provider.id, model) === "measured" || contextSourceFor(provider.id, model) === "set";
            recordModelTestResult(provider.id, model.id, {
              ok: true,
              latencyMs,
              toolsPassed: true,
              ...ctxConfirmed ? { contextConfirmed: true } : {},
              ...result.receipt.contextWindow ? { contextWindow: result.receipt.contextWindow } : {}
            });
          }
        } catch {
        }
        return { ok: true, status: "verified", latencyMs };
      }
      const failure = result.poolFailure;
      if (failure?.kind === "canceled") {
        return { ok: false, status: "transient", transient: true, reason: "Verification canceled", latencyMs };
      }
      const rateLimited = failure?.kind === "rate-limit" || failure?.kind === "quota";
      const isTransient = rateLimited || failure?.kind === "transient" || result.reason === "probe-timeout";
      let disabled = false;
      let disabledNote;
      if (failure?.kind === "disabled" || failure?.kind === "missing") {
        const currentPool = parseFreePool(loadPreferences().freePool);
        if (poolMember(currentPool, member)) {
          const recorded = await recordTestPoolFailure(member, providers, failure, void 0, check.current);
          disabled = recorded.disabled;
          disabledNote = recorded.note ?? failure.note;
        }
      }
      if (result.reason === "pool-member-changed" || !check.canRecord()) {
        return { ok: false, status: "unavailable", reason: "Pool member changed during verification" };
      }
      if (!isTransient || !options.preserveReceiptOnTransient) {
        try {
          check.invalidate();
        } catch {
        }
      }
      if (disabled) {
        const msg = disabledMessage(disabledNote ?? "model no longer available");
        try {
          recordModelTestResult(provider.id, model.id, { ok: false, error: msg });
        } catch {
        }
        return {
          ok: false,
          status: "disabled",
          permanent: true,
          disabledNote: disabledNote ?? "model no longer available",
          reason: msg,
          ...result.diagnostic ? { diagnostic: result.diagnostic } : {},
          latencyMs
        };
      }
      if (rateLimited) {
        const msg = failure?.kind === "quota" ? "Provider quota or credits exhausted" : "Provider rate limit reached (429)";
        try {
          recordModelTestResult(provider.id, model.id, { ok: false, error: msg, transient: true });
        } catch {
        }
        return {
          ok: false,
          status: "rate-limited",
          transient: true,
          rateLimited: true,
          reason: msg,
          latencyMs
        };
      }
      if (failure?.kind === "missing") {
        const msg = "Not found (404) \u2014 run Test again to confirm, or remove from pool";
        try {
          recordModelTestResult(provider.id, model.id, { ok: false, error: msg });
        } catch {
        }
        return {
          ok: false,
          status: "failed",
          reason: msg,
          ...result.diagnostic ? { diagnostic: result.diagnostic } : {},
          latencyMs
        };
      }
      if (isTransient) {
        const msg = result.reason === "probe-timeout" ? "Timed out waiting for response" : "Temporary provider error";
        try {
          recordModelTestResult(provider.id, model.id, { ok: false, error: msg, transient: true });
        } catch {
        }
        return {
          ok: false,
          status: "transient",
          transient: true,
          reason: msg,
          ...result.diagnostic ? { diagnostic: result.diagnostic } : {},
          latencyMs
        };
      }
      const failMsg = result.reason === "probe-invalid-output" ? "Tool calling was not confirmed (model did not return a valid tool call)" : result.reason === "probe-truncated" ? "Response truncated before completing the tool call" : result.reason;
      try {
        recordModelTestResult(provider.id, model.id, { ok: false, error: failMsg });
      } catch {
      }
      return {
        ok: false,
        status: "failed",
        reason: failMsg,
        ...result.diagnostic ? { diagnostic: result.diagnostic } : {},
        latencyMs
      };
    } finally {
      verifying.delete(key);
    }
  } catch (error) {
    if (signal.aborted) {
      const reason = signal.reason?.name === "TimeoutError" ? "Timed out waiting for response" : "Verification canceled";
      return { ok: false, status: "transient", transient: true, reason, latencyMs: Date.now() - started };
    }
    return {
      ok: false,
      status: "transient",
      transient: true,
      reason: "pool-verification-failed",
      diagnostic: poolDiagnostic(error),
      latencyMs: Date.now() - started
    };
  }
}
async function handlePoolApi(req, res) {
  try {
    let catalog;
    const loadCatalog = async () => catalog ??= await fetchPoolCatalog();
    const readPool = () => parseFreePool(loadPreferences().freePool);
    if (req.method === "POST") {
      const body = JSON.parse(await readBody(req));
      if ("receipts" in body) throw new Error("Capability receipts are created only by verification");
      let pool2 = readPool();
      if (body.action === "effort") pool2 = parseFreePool({ ...pool2, effort: body.effort });
      else if (body.action === "enabled") {
        if (typeof body.enabled !== "boolean") throw new Error("enabled must be true or false");
        pool2 = parseFreePool({ ...pool2, enabled: body.enabled });
      } else if (body.action === "remove" || body.action === "remove-batch") {
        const batch = body.action === "remove-batch";
        const members = batch ? body.members : [body];
        if (!Array.isArray(members) || members.length === 0) {
          throw new Error("Provide a non-empty list of members to remove");
        }
        const targets = [];
        for (const item of members) {
          if (!item || typeof item.providerId !== "string" || typeof item.modelId !== "string") {
            throw new Error(batch ? "Each member to remove must specify providerId and modelId" : "Choose a provider account and model");
          }
          targets.push({ providerId: item.providerId, modelId: item.modelId });
        }
        const providers2 = await loadCatalog().catch(() => []);
        let latest = readPool();
        const oldReceipts = latest.receipts;
        let removed = 0;
        for (const target of targets) {
          const before = latest.members.length;
          latest = removeFreePoolMember(latest, target);
          if (latest.members.length < before) removed += 1;
        }
        savePreferences({ freePool: latest });
        for (const target of targets) await clearPoolMemberHealth(target, providers2, oldReceipts);
        if (!res.destroyed) sendJson(res, 200, batch ? { ok: true, removed } : { ok: true });
        return;
      } else {
        const member = { providerId: body.providerId, modelId: body.modelId };
        if (typeof member.providerId !== "string" || typeof member.modelId !== "string") throw new Error("Choose a provider account and model");
        const index = pool2.members.findIndex((item) => item.providerId === member.providerId && item.modelId === member.modelId);
        if (body.action === "add") {
          const provider = (await loadCatalog()).find((item) => item.id === member.providerId);
          const model = provider?.models.find((item) => item.id === member.modelId);
          if (!provider || !model) throw new Error("Model is unavailable or hidden");
          const reason = poolMembershipProblem(provider, model) ?? failedTestProblem(member.providerId, member.modelId);
          if (reason) throw new Error(reason);
          pool2 = addFreePoolMember(readPool(), member);
        } else if (body.action === "move") {
          if (index < 0) throw new Error("Invalid priority change");
          if (Number.isInteger(body.toIndex)) {
            pool2 = moveFreePoolMemberTo(pool2, member, body.toIndex);
          } else if ([-1, 1].includes(body.direction)) {
            const next = index + body.direction;
            if (next >= 0 && next < pool2.members.length) pool2 = moveFreePoolMemberTo(pool2, member, next);
          } else throw new Error("Invalid priority change");
        } else if (body.action === "check") {
          if (index < 0) throw new Error("Add the model to the pool first");
          const controller = new AbortController();
          const cancel = () => {
            if (!res.writableEnded) controller.abort();
          };
          res.once("close", cancel);
          try {
            const timeout = AbortSignal.timeout(25e3);
            const result = await checkUiPoolMember(
              member.providerId,
              member.modelId,
              AbortSignal.any([controller.signal, timeout]),
              { preserveReceiptOnTransient: body.preserveReceiptOnTransient === true }
            );
            if (!res.destroyed) sendJson(res, 200, result);
          } finally {
            res.removeListener("close", cancel);
          }
          return;
        } else if (body.action === "verify") {
          if (index < 0) throw new Error("Add the model to the pool first");
          const disconnected = responseAbortSignal(res);
          if (disconnected.aborted) return;
          const sameTest = modelTestGuard(member);
          const provider = (await loadCatalog()).find((item) => item.id === member.providerId);
          if (res.destroyed || disconnected.aborted) return;
          const model = provider?.models.find((item) => item.id === member.modelId);
          if (!provider || !model) throw new Error("Model is unavailable or hidden");
          if (!sameTest.canVerify(poolModelRevision(provider, model))) throw new Error("Pool member changed during verification");
          const reasoning = body.reasoning === true;
          const signal = AbortSignal.any([disconnected, AbortSignal.timeout(reasoning ? 1e5 : 2e4)]);
          const result = await verifyUiPoolMember(member.providerId, member.modelId, signal, { reasoning, initial: pool2, providers: catalog });
          if (res.destroyed || disconnected.aborted) return;
          if (!result) throw new Error("Model is not eligible for the free pool");
          if (!result.ok) throw new Error(result.reason ?? "Verification failed");
          sendJson(res, 200, { ok: true });
          return;
        } else throw new Error("Unknown pool action");
      }
      savePreferences({ freePool: pool2 });
      if (!res.destroyed) sendJson(res, 200, { ok: true });
      return;
    }
    const pool = readPool();
    const providers = await loadCatalog();
    sendJson(res, 200, { ...poolView(providers, pool, await disabledPoolMembers(providers, pool)), activity: poolActivityView() });
  } catch (error) {
    if (!res.destroyed) sendJson(res, 400, { error: error instanceof Error ? error.message : "Unable to update the free pool" });
  }
}
function poolActivityView() {
  const requests = groupPoolActivity([...readPoolActivity(400)].reverse());
  const state = summarizePoolEvents(requests);
  return {
    current: state.current,
    since: state.since,
    quiet: state.quiet,
    events: state.events.slice(-12).reverse(),
    recent: requests.slice(-30).reverse()
  };
}
function poolView(providers, pool, disabled = /* @__PURE__ */ new Map()) {
  const intelligenceFor = buildIntelligenceLookup(loadIntelligenceCache());
  const members = pool.members.map((raw) => {
    const provider = providers.find((item) => item.id === raw.providerId);
    const model = provider?.models.find((item) => item.id === raw.modelId);
    if (!provider || !model) return {
      ...raw,
      name: raw.modelId,
      providerName: raw.providerId,
      status: "Unavailable",
      reason: "Model is unavailable or hidden",
      targets: [],
      effortLevels: []
    };
    const membershipProblem = poolMembershipProblem(provider, model);
    const routingProblem = poolRoutingProblem(provider, model);
    const receipt = routingProblem ? void 0 : currentPoolReceipt(pool.receipts, raw, poolModelRevision(provider, model), Date.now(), model);
    const off = membershipProblem ? void 0 : disabled.get(raw.providerId + "/" + raw.modelId);
    const lastTest = testResultFor(provider.id, model.id);
    const noToolsNote = !receipt && lastTest?.ok && lastTest.toolsPassed === false ? "Tool calling was not confirmed in the last test (required for the Relay Free Pool)." : void 0;
    return {
      ...modelMetadata(provider, model, intelligenceFor),
      ...raw,
      status: membershipProblem ? "Unavailable" : off ? "Disabled" : routingProblem ? "Needs test" : receipt ? "Ready" : "Needs test",
      reason: membershipProblem ?? (off ? disabledMessage(off.note) : routingProblem ?? noToolsNote),
      // A higher limit still needs a new Test.
      routingContextWindow: receipt?.contextWindow,
      ...lastTest ? { testResult: lastTest } : {},
      targets: receipt?.targets ?? [],
      effortLevels: receipt?.effortLevels ?? []
    };
  });
  const candidates = providers.flatMap((provider) => provider.models.filter((model) => !model.hidden && isFreeListEntry(model) && meetsContextFloor("claude", model.contextWindow)).map((model) => {
    const alreadyAdded = poolMember(pool, { providerId: provider.id, modelId: model.id });
    const membershipProblem = poolMembershipProblem(provider, model) ?? (alreadyAdded ? void 0 : failedTestProblem(provider.id, model.id));
    const testResult = testResultFor(provider.id, model.id);
    return {
      ...modelMetadata(provider, model, intelligenceFor),
      alreadyAdded,
      ...testResult ? { testResult } : {},
      canAdd: !membershipProblem,
      addReason: membershipProblem,
      canRouteUntilTested: poolRoutingProblem(provider, model) === void 0
    };
  }));
  return {
    enabled: pool.enabled === true,
    members,
    candidates,
    effort: pool.effort,
    // Shown as banners so disabled or catalog-missing members are never easy to miss, wherever they sit in priority order.
    disabled: members.filter((member) => member.status === "Disabled").map((member) => ({ providerId: member.providerId, modelId: member.modelId, reason: member.reason })),
    unavailable: members.filter((member) => member.status === "Unavailable").map((member) => ({ providerId: member.providerId, modelId: member.modelId, reason: member.reason }))
  };
}

export {
  invalidateUiPoolMember,
  verifyUiPoolMember,
  recordUiPoolTestFailure,
  handlePoolApi,
  poolView
};
//# sourceMappingURL=chunk-HJJ5HYM3.js.map