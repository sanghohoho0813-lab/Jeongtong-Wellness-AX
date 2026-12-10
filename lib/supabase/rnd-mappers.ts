/**
 * 제품 연구 자료 ↔ Supabase 행 — 순수 변환 · 두 기기 합치기
 * =========================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】 supabase/rnd.sql 과 짝.
 *
 * id 는 서버에 올릴 때 uuid 로 바꾼다(toUuid). 이미 uuid 면 그대로다.
 * 고객 · 방문 · 직원 id 도 기존 동기화(mappers.ts)와 같은 규칙으로 바꾼다 —
 * 그래야 서버에서 같은 방문 · 같은 고객을 가리킨다.
 */

import { toUuid, toUuidOpt } from "./ids";
import { fromTimestamptz, toTimestamptz } from "./mappers";
import type {
  ProductVersion,
  RndFollowup,
  RndProduct,
  RndState,
  RndTrial,
  SuggestionDecision,
  VisitFeedback,
} from "@/lib/rnd/types";
import { sanitizeRnd } from "@/lib/rnd/state";

type Row = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const d = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 10) : undefined);

// ---------- 앱 → 행 ----------

export function productToRow(p: RndProduct, branchId: string): Row {
  return {
    id: toUuid(p.id),
    branch_id: toUuid(branchId),
    name: p.name,
    note: p.note ?? null,
    active: p.active,
    created_at: toTimestamptz(p.createdAt),
  };
}

export function versionToRow(v: ProductVersion, branchId: string): Row {
  return {
    id: toUuid(v.id),
    branch_id: toUuid(branchId),
    product_id: toUuid(v.productId),
    label: v.label,
    status: v.status,
    made_at: v.madeAt ?? null,
    batch_code: v.batchCode ?? null,
    ingredients: v.ingredients,
    spec: v.spec,
    conditions: v.conditions,
    method: v.method ?? null,
    parent_version_id: toUuidOpt(v.parentVersionId),
    purpose: v.purpose ?? null,
    photos: v.photos,
    from_suggestion_id: v.fromSuggestionId ?? null,
    created_at: toTimestamptz(v.createdAt),
    created_by_staff_id: toUuidOpt(v.createdByStaffId),
    updated_at: toTimestamptz(v.updatedAt),
    change_log: v.changeLog,
  };
}

export function trialToRow(t: RndTrial, branchId: string): Row {
  return {
    id: toUuid(t.id),
    branch_id: toUuid(branchId),
    version_id: toUuid(t.versionId),
    baseline_version_id: toUuidOpt(t.baselineVersionId),
    title: t.title,
    purpose: t.purpose,
    conditions: t.conditions,
    measurements: t.measurements,
    result: t.result ?? null,
    outcome: t.outcome,
    started_at: t.startedAt.slice(0, 10),
    ended_at: t.endedAt ?? null,
    from_suggestion_id: t.fromSuggestionId ?? null,
    staff_id: toUuidOpt(t.staffId),
    created_at: toTimestamptz(t.createdAt),
    updated_at: toTimestamptz(t.updatedAt),
  };
}

export function feedbackToRow(f: VisitFeedback, branchId: string): Row {
  return {
    visit_id: toUuid(f.visitId),
    branch_id: toUuid(branchId),
    product_version_id: toUuidOpt(f.productVersionId),
    warmth: f.warmth ?? null,
    satisfaction: f.satisfaction ?? null,
    discomforts: f.discomforts,
    comment: f.comment ?? null,
    recorded_at: toTimestamptz(f.recordedAt),
    staff_id: toUuidOpt(f.staffId),
  };
}

export function decisionToRow(x: SuggestionDecision, branchId: string): Row {
  return {
    branch_id: toUuid(branchId),
    suggestion_id: x.suggestionId,
    status: x.status,
    decided_at: toTimestamptz(x.decidedAt),
    decided_by_staff_id: toUuidOpt(x.decidedByStaffId),
    note: x.note ?? null,
    snapshot: x.snapshot,
    created_trial_id: toUuidOpt(x.createdTrialId),
    created_followup_ids: (x.createdFollowupIds ?? []).map(toUuid),
  };
}

export function followupToRow(f: RndFollowup, branchId: string): Row {
  return {
    id: toUuid(f.id),
    branch_id: toUuid(branchId),
    customer_id: toUuid(f.customerId),
    visit_id: toUuidOpt(f.visitId),
    suggestion_id: f.suggestionId,
    reason: f.reason,
    action: f.action,
    status: f.status,
    created_at: toTimestamptz(f.createdAt),
    done_at: toTimestamptz(f.doneAt),
    done_by_staff_id: toUuidOpt(f.doneByStaffId),
    result_note: f.resultNote ?? null,
    updated_at: toTimestamptz(f.updatedAt),
  };
}

// ---------- 행 → 앱 ----------

export function rowsToRnd(t: {
  products: Row[];
  versions: Row[];
  trials: Row[];
  feedback: Row[];
  decisions: Row[];
  followups: Row[];
}): RndState {
  return sanitizeRnd({
    products: t.products.map((r) => ({
      id: String(r.id),
      branchId: String(r.branch_id),
      name: String(r.name ?? ""),
      note: s(r.note),
      active: r.active !== false,
      createdAt: fromTimestamptz(r.created_at as string),
    })),
    versions: t.versions.map((r) => ({
      id: String(r.id),
      branchId: String(r.branch_id),
      productId: String(r.product_id),
      label: String(r.label ?? ""),
      status: r.status,
      madeAt: d(r.made_at),
      batchCode: s(r.batch_code),
      ingredients: r.ingredients,
      spec: r.spec,
      conditions: r.conditions,
      method: s(r.method),
      parentVersionId: s(r.parent_version_id),
      purpose: s(r.purpose),
      photos: r.photos,
      fromSuggestionId: s(r.from_suggestion_id),
      createdAt: fromTimestamptz(r.created_at as string),
      createdByStaffId: s(r.created_by_staff_id),
      updatedAt: r.updated_at ? fromTimestamptz(r.updated_at as string) : undefined,
      changeLog: r.change_log,
    })),
    trials: t.trials.map((r) => ({
      id: String(r.id),
      branchId: String(r.branch_id),
      versionId: String(r.version_id),
      baselineVersionId: s(r.baseline_version_id),
      title: String(r.title ?? ""),
      purpose: String(r.purpose ?? ""),
      conditions: String(r.conditions ?? ""),
      measurements: r.measurements,
      result: s(r.result),
      outcome: r.outcome,
      startedAt: d(r.started_at) ?? "",
      endedAt: d(r.ended_at),
      fromSuggestionId: s(r.from_suggestion_id),
      staffId: s(r.staff_id),
      createdAt: fromTimestamptz(r.created_at as string),
      updatedAt: r.updated_at ? fromTimestamptz(r.updated_at as string) : undefined,
    })),
    feedback: t.feedback.map((r) => ({
      visitId: String(r.visit_id),
      productVersionId: s(r.product_version_id),
      warmth: typeof r.warmth === "number" ? r.warmth : undefined,
      satisfaction: typeof r.satisfaction === "number" ? r.satisfaction : undefined,
      discomforts: Array.isArray(r.discomforts) ? r.discomforts : [],
      comment: s(r.comment),
      recordedAt: fromTimestamptz(r.recorded_at as string),
      staffId: s(r.staff_id),
    })),
    decisions: t.decisions.map((r) => ({
      suggestionId: String(r.suggestion_id),
      status: r.status,
      decidedAt: fromTimestamptz(r.decided_at as string),
      decidedByStaffId: s(r.decided_by_staff_id),
      note: s(r.note),
      snapshot: r.snapshot,
      createdTrialId: s(r.created_trial_id),
      createdFollowupIds: Array.isArray(r.created_followup_ids) ? r.created_followup_ids : [],
    })),
    followups: t.followups.map((r) => ({
      id: String(r.id),
      branchId: String(r.branch_id),
      customerId: String(r.customer_id),
      visitId: s(r.visit_id),
      suggestionId: String(r.suggestion_id ?? ""),
      reason: String(r.reason ?? ""),
      action: String(r.action ?? ""),
      status: r.status,
      createdAt: fromTimestamptz(r.created_at as string),
      doneAt: r.done_at ? fromTimestamptz(r.done_at as string) : undefined,
      doneByStaffId: s(r.done_by_staff_id),
      resultNote: s(r.result_note),
      updatedAt: r.updated_at ? fromTimestamptz(r.updated_at as string) : undefined,
    })),
  });
}

// ---------- 두 기기 합치기 ----------

/**
 * 이 기기 자료를 서버 모양(uuid)으로 맞춘다.
 * 기존 동기화가 고객 · 방문 id 를 uuid 로 바꿔 놓으면, 예전 짧은 id 로 적힌
 * 반응 · 후속 업무가 짝을 잃는다. 같은 규칙(toUuid)으로 함께 바꾼다.
 */
export function normalizeIds(r: RndState): RndState {
  return {
    products: r.products.map((p) => ({ ...p, id: toUuid(p.id) })),
    versions: r.versions.map((v) => ({
      ...v,
      id: toUuid(v.id),
      productId: toUuid(v.productId),
      parentVersionId: v.parentVersionId ? toUuid(v.parentVersionId) : undefined,
    })),
    trials: r.trials.map((t) => ({
      ...t,
      id: toUuid(t.id),
      versionId: toUuid(t.versionId),
      baselineVersionId: t.baselineVersionId ? toUuid(t.baselineVersionId) : undefined,
    })),
    feedback: r.feedback.map((f) => ({
      ...f,
      visitId: toUuid(f.visitId),
      productVersionId: f.productVersionId ? toUuid(f.productVersionId) : undefined,
    })),
    decisions: r.decisions.map((x) => ({
      ...x,
      createdTrialId: x.createdTrialId ? toUuid(x.createdTrialId) : undefined,
      createdFollowupIds: x.createdFollowupIds?.map(toUuid),
      // 결정 당시 제안이 가리키던 버전 · 고객도 같은 규칙으로 (표본 모으기 알림이 버전을 찾는다)
      snapshot: {
        ...x.snapshot,
        versionId: x.snapshot.versionId ? toUuid(x.snapshot.versionId) : undefined,
        compareVersionId: x.snapshot.compareVersionId ? toUuid(x.snapshot.compareVersionId) : undefined,
        customerIds: x.snapshot.customerIds?.map(toUuid),
        items: x.snapshot.items?.map((i) => ({ ...i, customerId: toUuid(i.customerId), visitId: toUuid(i.visitId) })),
      },
    })),
    followups: r.followups.map((f) => ({
      ...f,
      id: toUuid(f.id),
      customerId: toUuid(f.customerId),
      visitId: f.visitId ? toUuid(f.visitId) : undefined,
    })),
  };
}

const stamp = (x: { updatedAt?: string; createdAt?: string; recordedAt?: string; decidedAt?: string }) =>
  x.updatedAt ?? x.recordedAt ?? x.decidedAt ?? x.createdAt ?? "";

function unionBy<T>(local: T[], server: T[], key: (x: T) => string, time: (x: T) => string): T[] {
  const m = new Map<string, T>();
  for (const x of server) m.set(key(x), x);
  for (const x of local) {
    const prev = m.get(key(x));
    // 같은 기록이면 나중에 고친 쪽 — 같으면 이 기기 것
    if (!prev || time(x) >= time(prev)) m.set(key(x), x);
  }
  // 늘 같은 순서로 — 내용이 같으면 결과 글자도 같아야 「바뀐 게 없다」 를 알 수 있다
  return [...m.entries()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0)).map((e) => e[1]);
}

/**
 * 합치기 — 지우는 일은 없다 (기록은 지우지 않는다는 원칙, actions.ts).
 * 한쪽에만 있으면 넣고, 양쪽에 있으면 나중에 고친 것을 쓴다.
 */
export function mergeRnd(local: RndState, server: RndState): RndState {
  const L = normalizeIds(local);
  const S = normalizeIds(server);
  return {
    products: unionBy(L.products, S.products, (x) => x.id, stamp),
    versions: unionBy(L.versions, S.versions, (x) => x.id, stamp),
    trials: unionBy(L.trials, S.trials, (x) => x.id, stamp),
    feedback: unionBy(L.feedback, S.feedback, (x) => x.visitId, stamp),
    decisions: unionBy(L.decisions, S.decisions, (x) => x.suggestionId, stamp),
    followups: unionBy(L.followups, S.followups, (x) => x.id, stamp),
  };
}
