#!/usr/bin/env node
import {
  PoolHealthStore,
  poolEndpointScope
} from "./chunk-3GULIITV.js";
import {
  loadPreferences,
  poolMemberModel,
  poolModelRevision,
  sameMember
} from "./chunk-Y3IOKZOP.js";

// src/pool/disabled.ts
import pc from "picocolors";
function disabledMessage(note) {
  return "Disabled after an error: " + note + ". Remove from the pool, or Test it again to re-enable.";
}
function revisionFor(provider, modelId) {
  const model = poolMemberModel(provider, modelId);
  if (!model?.npm) return void 0;
  return poolModelRevision(provider, model);
}
function memberEndpointRevision(providers, member) {
  const provider = providers.find((item) => item.id === member.providerId);
  return provider ? revisionFor(provider, member.modelId) : void 0;
}
async function recordTestPoolFailure(member, providers, failure, store = new PoolHealthStore(), ifCurrent) {
  if (!failure || failure.kind !== "disabled" && failure.kind !== "missing") {
    return { disabled: false };
  }
  const revision = memberEndpointRevision(providers, member);
  if (!revision) return { disabled: false };
  try {
    const res = await store.record([poolEndpointScope(member.providerId, revision, member.modelId)], failure, ifCurrent);
    return { disabled: res.disabled === true, ...res.note ? { note: res.note } : {} };
  } catch {
    return { disabled: false };
  }
}
async function clearPoolMemberHealth(member, providers, receipts = [], store = new PoolHealthStore()) {
  const revisions = /* @__PURE__ */ new Set();
  const current = memberEndpointRevision(providers, member);
  if (current) revisions.add(current);
  for (const receipt of receipts) {
    if (receipt.member.providerId === member.providerId && receipt.member.modelId === member.modelId) {
      revisions.add(receipt.endpointRevision);
    }
  }
  if (revisions.size === 0) return;
  try {
    await store.clear([...revisions].map((rev) => poolEndpointScope(member.providerId, rev, member.modelId)), {
      ifCurrent: () => !loadPreferences().freePool?.members.some((item) => sameMember(item, member))
    });
  } catch {
  }
}
async function disabledPoolMembers(providers, pool, store = new PoolHealthStore()) {
  const disabled = /* @__PURE__ */ new Map();
  for (const member of pool.members) {
    const provider = providers.find((item) => item.id === member.providerId);
    const revision = provider ? revisionFor(provider, member.modelId) : void 0;
    if (!revision) continue;
    try {
      const found = await store.disabledFor([poolEndpointScope(member.providerId, revision, member.modelId)]);
      if (found) disabled.set(member.providerId + "/" + member.modelId, found);
    } catch {
    }
  }
  return disabled;
}
async function clearDisabledPoolMember(member, endpointRevision, store = new PoolHealthStore(), verification) {
  try {
    await store.clear([poolEndpointScope(member.providerId, endpointRevision, member.modelId)], { verification });
    return true;
  } catch {
    return false;
  }
}
async function warnDisabledPoolMembers(providers, pool, store, write = (line) => console.error(line)) {
  const disabled = await disabledPoolMembers(providers, pool, store);
  for (const [name, info] of disabled) {
    write(pc.bold(pc.red("\u26D4 Free pool member disabled: " + name)) + pc.red(" - " + info.note + ". Test it again (relay-ai ui > Free Pool) to re-enable."));
  }
  return disabled.size;
}

export {
  disabledMessage,
  memberEndpointRevision,
  recordTestPoolFailure,
  clearPoolMemberHealth,
  disabledPoolMembers,
  clearDisabledPoolMember,
  warnDisabledPoolMembers
};
//# sourceMappingURL=chunk-SB7YDKOD.js.map