/**
 * 제품 연구 자료 바꾸기 — 순수 함수 (스토어가 setState 안에서 부른다)
 * =================================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 기록은 지우지 않는다
 * --------------------
 * 제조 버전 · 시험 · 결정은 연구개발 이력이다. 잘못 만든 버전도 지우지
 * 않고 「사용 종료」 로 두고, 고친 내용은 변경 이력에 한 줄씩 쌓는다.
 * 지울 수 있는 것은 사진 한 장 · 반응 기록(방문을 고칠 때) 정도다.
 */

import { changeEntryFor, nextVersionLabel } from "./state";
import type { ApprovalPlan } from "./suggest";
import {
  FollowupStatus,
  ProductVersion,
  RndProduct,
  RndState,
  RndTrial,
  VisitFeedback,
} from "./types";
import { hasReaction } from "./analysis";

export interface Ctx {
  branchId: string;
  now: string;
  staffId?: string;
  newId: () => string;
}

export function addProduct(
  r: RndState,
  input: { name: string; note?: string },
  ctx: Ctx,
): { rnd: RndState; product: RndProduct } {
  const product: RndProduct = {
    id: ctx.newId(),
    branchId: ctx.branchId,
    name: input.name.trim(),
    note: input.note?.trim() || undefined,
    createdAt: ctx.now,
    active: true,
  };
  return { rnd: { ...r, products: [...r.products, product] }, product };
}

export type NewVersionInput = Omit<
  ProductVersion,
  "id" | "branchId" | "createdAt" | "createdByStaffId" | "changeLog" | "updatedAt" | "label"
> & { label?: string };

export function addVersion(
  r: RndState,
  input: NewVersionInput,
  ctx: Ctx,
): { rnd: RndState; version: ProductVersion } {
  const version: ProductVersion = {
    ...input,
    id: ctx.newId(),
    branchId: ctx.branchId,
    label: input.label?.trim() || nextVersionLabel(r.versions, input.productId),
    createdAt: ctx.now,
    createdByStaffId: ctx.staffId,
    updatedAt: ctx.now,
    changeLog: [{ at: ctx.now, staffId: ctx.staffId, fields: ["새 버전 등록"] }],
  };
  return { rnd: { ...r, versions: [...r.versions, version] }, version };
}

/** 버전 고치기 — 바뀐 것이 있을 때만 이력이 쌓인다 */
export function updateVersion(
  r: RndState,
  id: string,
  patch: Partial<Omit<ProductVersion, "id" | "branchId" | "createdAt" | "changeLog">>,
  ctx: Ctx,
  note?: string,
): RndState {
  return {
    ...r,
    versions: r.versions.map((v) => {
      if (v.id !== id) return v;
      const next: ProductVersion = { ...v, ...patch };
      const entry = changeEntryFor(v, next, ctx.now, ctx.staffId, note);
      if (!entry) return v;
      return { ...next, updatedAt: ctx.now, changeLog: [...v.changeLog, entry] };
    }),
  };
}

export function addTrial(
  r: RndState,
  input: Omit<RndTrial, "id" | "branchId" | "createdAt" | "updatedAt">,
  ctx: Ctx,
): { rnd: RndState; trial: RndTrial } {
  const trial: RndTrial = {
    ...input,
    id: ctx.newId(),
    branchId: ctx.branchId,
    staffId: input.staffId ?? ctx.staffId,
    createdAt: ctx.now,
    updatedAt: ctx.now,
  };
  return { rnd: { ...r, trials: [...r.trials, trial] }, trial };
}

export function updateTrial(
  r: RndState,
  id: string,
  patch: Partial<Omit<RndTrial, "id" | "branchId" | "createdAt">>,
  ctx: Ctx,
): RndState {
  return {
    ...r,
    trials: r.trials.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, ...patch, updatedAt: ctx.now };
      // 끝난 결과(채택 · 채택 안 함)를 고르면 끝난 날을 함께 적는다
      if (
        (next.outcome === "adopted" || next.outcome === "dropped") &&
        !next.endedAt
      )
        next.endedAt = ctx.now.slice(0, 10);
      if (next.outcome === "running") next.endedAt = undefined;
      return next;
    }),
  };
}

/**
 * 방문 한 건의 제품 · 반응 기록 — 넣기 · 바꾸기 · 지우기.
 * 버전도 반응도 없으면 기록을 남기지 않는다 (빈 줄을 쌓지 않는다).
 */
export function setFeedback(
  r: RndState,
  visitId: string,
  input: Omit<VisitFeedback, "visitId" | "recordedAt"> | undefined,
  ctx: Ctx,
): RndState {
  const others = r.feedback.filter((f) => f.visitId !== visitId);
  if (!input) return { ...r, feedback: others };
  const f: VisitFeedback = {
    ...input,
    visitId,
    discomforts: [...new Set(input.discomforts ?? [])],
    comment: input.comment?.trim() || undefined,
    productVersionId: input.productVersionId || undefined,
    recordedAt: ctx.now,
    staffId: input.staffId ?? ctx.staffId,
  };
  if (!f.productVersionId && !hasReaction(f)) return { ...r, feedback: others };
  return { ...r, feedback: [...others, f] };
}

/** 담당자 결정 반영 — 승인이면 시험 · 후속 업무가 함께 들어온다 */
export function applyDecision(r: RndState, plan: ApprovalPlan): RndState {
  if (r.decisions.some((d) => d.suggestionId === plan.decision.suggestionId)) return r;
  return {
    ...r,
    decisions: [...r.decisions, plan.decision],
    trials: plan.trial ? [...r.trials, plan.trial] : r.trials,
    followups: [...r.followups, ...plan.followups],
  };
}

/**
 * 결정 되돌리기 — 방금 잘못 누른 경우.
 * 그 결정으로 생긴 것 중 **아직 손대지 않은 것**만 함께 거둔다.
 * (결과를 적은 시험 · 처리한 후속 업무는 남긴다 — 이미 일어난 일이다)
 */
export function undoDecision(r: RndState, suggestionId: string): RndState {
  const d = r.decisions.find((x) => x.suggestionId === suggestionId);
  if (!d) return r;
  const followIds = new Set(d.createdFollowupIds ?? []);
  return {
    ...r,
    decisions: r.decisions.filter((x) => x.suggestionId !== suggestionId),
    trials: r.trials.filter(
      (t) =>
        !(t.id === d.createdTrialId && t.outcome === "running" && !t.result && t.measurements.length === 0),
    ),
    followups: r.followups.filter((f) => !(followIds.has(f.id) && f.status === "open")),
  };
}

export function setFollowupStatus(
  r: RndState,
  id: string,
  status: FollowupStatus,
  ctx: Ctx,
  resultNote?: string,
): RndState {
  return {
    ...r,
    followups: r.followups.map((f) =>
      f.id === id
        ? {
            ...f,
            status,
            doneAt: status === "done" ? ctx.now : undefined,
            doneByStaffId: status === "done" ? ctx.staffId : undefined,
            resultNote: resultNote?.trim() || (status === "open" ? undefined : f.resultNote),
            updatedAt: ctx.now,
          }
        : f,
    ),
  };
}

/** 실제 운영 시작 — 견본 방문에 붙은 반응 · 결정 · 후속은 비우고, 제조 기록은 남긴다 */
export function clearForFreshStart(r: RndState): RndState {
  return { ...r, feedback: [], decisions: [], followups: [] };
}
