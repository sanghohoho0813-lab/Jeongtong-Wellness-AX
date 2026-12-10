/**
 * 제품 연구 — 개선 제안 (규칙 · AI READY) 과 승인 후 반영
 * =====================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 화면에는 「AI 제안」 이라고 적지만, 지금 이 제안을 만드는 것은 아래의
 * **규칙**이다. 언어모델이 붙어 있지 않다. 그래서 제안마다 「무엇을 몇 건
 * 보고 이렇게 말하는지」 를 숫자로 함께 낸다 (AiReadyNote 와 같은 원칙).
 *
 * 제안은 저절로 반영되지 않는다
 * -----------------------------
 * 담당자가 「승인」 해야 실행업무가 생긴다.
 *   제품 쪽 제안  → 개선 시험 기록(진행 중)이 하나 생긴다
 *   고객 쪽 제안  → 고객마다 후속 업무가 하나씩 생긴다 (판단근거 · 실행업무)
 *   표본 부족     → 방문 기록 창에 「이 버전 반응을 꼭 적어 주세요」 알림
 * 「보류」 하면 아무것도 생기지 않고 결정만 남는다.
 *
 * 하지 않는 말
 * ------------
 * 의학적 진단 · 치료효과 판단은 하지 않는다. MEDICAL_TERMS 의 말이 제안
 * 문장에 섞이지 않는지 단위 시험이 매번 확인한다.
 */

import type { Visit } from "@/lib/types";
import { diffDays, formatDateShort } from "@/lib/utils/date";
import {
  JoinResult,
  MEANINGFUL_DIFF,
  MIN_SAMPLE,
  ReactionRow,
  changeLine,
  compareStats,
  conditionSummaries,
  diffVersions,
  hasReaction,
  sameCustomerPairs,
  statsForVersion,
} from "./analysis";
import {
  DISCOMFORT_CODES,
  DISCOMFORT_LABELS,
  DiscomfortCode,
  ProductVersion,
  RndFollowup,
  RndProduct,
  RndSuggestion,
  RndTrial,
  SATISFACTION_LABELS,
  SuggestionDecision,
} from "./types";

/** 반복 불편을 보는 기간 (일) */
export const RECENT_DAYS = 60;
/** 같은 불편이 이만큼 이상 나와야 「반복」 */
export const REPEAT_MIN_COUNT = 3;
/** …그리고 반응이 적힌 기록 중 이 비율 이상이어야 「반복」 */
export const REPEAT_MIN_SHARE = 0.2;
/** 고객 후속을 찾는 기간 (일) */
export const FOLLOWUP_DAYS = 30;
/** 만족도가 이 점수 이하면 후속 확인 대상 */
export const LOW_SATISFACTION = 2;

/** 제안 문장에 들어가면 안 되는 말 — 의학적 판단으로 읽힐 수 있는 것 */
export const MEDICAL_TERMS = [
  "치료",
  "진단",
  "처방",
  "효능",
  "질환",
  "질병",
  "완치",
  "의학",
  "병원",
  "증상",
  "통증",
];

/** 불편마다 「무엇을 시험해 볼 만한가」 — 원인을 단정하지 않고 확인할 후보만 */
export const CHECK_CANDIDATES: Record<DiscomfortCode, string> = {
  too_hot: "반죽 두께나 쑥 양을 줄인 시험품을 만들어 온열감을 같은 방법으로 비교",
  weak_heat: "쑥 양 · 반죽 두께를 늘린 시험품을 만들어 온열감 비교",
  cools_fast: "반죽 수분 · 두께 조건을 바꾼 시험품으로 온기가 이어지는 시간 비교",
  smell: "쑥 건조 · 숙성 기간을 바꾼 시험품으로 냄새 반응 비교",
  smoke: "쑥 건조 기간 · 다지는 정도를 바꾼 시험품으로 연기 반응 비교",
  heavy: "규격(무게 · 크기)을 줄인 시험품으로 무게감 반응 비교",
  residue: "반죽 수분 · 발효 조건을 바꾼 시험품으로 묻어남 비교",
  sting: "거즈 겹 수 · 올려 두는 시간을 점검하고, 재료 조건을 바꾼 시험품과 비교",
  other: "고객 의견 원문을 모아 읽고 시험할 항목 정하기",
};

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** 짧고 늘 같은 id — 같은 근거면 같은 제안으로 묶인다 */
export function shortHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export interface SuggestInput {
  products: RndProduct[];
  versions: ProductVersion[];
  join: JoinResult;
  asOf: string;
  /** 이미 업무가 만들어진 방문 — 같은 방문으로 두 번 제안하지 않는다 */
  followups: RndFollowup[];
}

function vName(v: ProductVersion, products: RndProduct[]): string {
  const p = products.find((x) => x.id === v.productId);
  return p ? `${p.name} ${v.label}` : v.label;
}

function within(row: ReactionRow, asOf: string, days: number) {
  const d = diffDays(asOf, row.date);
  return d >= 0 && d < days;
}

/** 지금 자료로 낼 수 있는 제안 전부 (결정 여부와 무관) */
export function buildSuggestions(input: SuggestInput): RndSuggestion[] {
  const { products, versions, join, asOf } = input;
  const out: RndSuggestion[] = [];

  // 1) 반복되는 불편 — 버전마다
  for (const v of versions) {
    if (v.status === "retired") continue;
    const rows = join.rows.filter(
      (r) => r.versionId === v.id && within(r, asOf, RECENT_DAYS),
    );
    const reacted = rows.filter((r) => hasReaction(r.feedback));
    if (reacted.length === 0) continue;
    for (const code of DISCOMFORT_CODES) {
      const hit = reacted.filter((r) => r.feedback!.discomforts.includes(code));
      const share = hit.length / reacted.length;
      if (hit.length < REPEAT_MIN_COUNT || share < REPEAT_MIN_SHARE) continue;
      const people = new Set(hit.map((r) => r.customerId)).size;
      const missing = rows.length - reacted.length;
      const dates = hit.map((r) => r.date).sort();
      out.push({
        id: `repeat:${v.id}:${code}`,
        kind: "repeat_discomfort",
        title: `「${DISCOMFORT_LABELS[code]}」 반응이 반복됩니다 · ${vName(v, products)}`,
        reasons: [
          `최근 ${RECENT_DAYS}일 이 버전 반응 ${reacted.length}건 중 ${hit.length}건(${pct(share)})에서 「${DISCOMFORT_LABELS[code]}」`,
          `말씀하신 고객 ${people}명`,
          ...(missing > 0 ? [`같은 기간 반응이 빠진 방문 ${missing}건 — 실제 비율은 다를 수 있습니다`] : []),
        ],
        action: CHECK_CANDIDATES[code],
        target: "product",
        versionId: v.id,
        discomfort: code,
        evidence: {
          visitIds: hit.map((r) => r.visit.id),
          n: reacted.length,
          missing,
          from: dates[0],
          to: dates[dates.length - 1],
        },
        caution: "고객이 느낀 것을 센 것입니다. 원인은 시험으로 확인해야 정해집니다.",
      });
    }
  }

  // 2) 개선 전 → 개선 후 (버전 계보마다)
  for (const v of versions) {
    if (!v.parentVersionId) continue;
    const p = versions.find((x) => x.id === v.parentVersionId);
    if (!p) continue;
    const a = statsForVersion(p.id, join, asOf);
    const b = statsForVersion(v.id, join, asOf);
    const cmp = compareStats(a, b);
    const changes = diffVersions(p, v).map(changeLine);
    const nameA = vName(p, products);
    const nameB = vName(v, products);
    const evidence = {
      visitIds: [...a.visitIds, ...b.visitIds],
      n: a.rated + b.rated,
      missing: a.missing.satisfaction + b.missing.satisfaction,
      from: [a.from, b.from].filter(Boolean).sort()[0],
      to: [a.to, b.to].filter(Boolean).sort().reverse()[0],
    };
    if (cmp.verdict === "insufficient") {
      if (v.status === "retired") continue;
      out.push({
        id: `sample:${v.id}`,
        kind: "need_sample",
        title: `${nameB} 반응 기록이 더 필요합니다`,
        reasons: [
          `만족도 기록 ${nameB} ${b.rated}/${MIN_SAMPLE}건 · ${nameA} ${a.rated}/${MIN_SAMPLE}건`,
          ...(b.missing.satisfaction > 0
            ? [`${nameB} 로 방문했는데 만족도가 빠진 기록 ${b.missing.satisfaction}건`]
            : []),
        ],
        action: `방문 기록 때 ${nameB} 의 온열감 · 만족도를 빠짐없이 적기 (승인하면 기록 창에 알림이 뜹니다)`,
        target: "product",
        versionId: v.id,
        compareVersionId: p.id,
        evidence,
      });
      continue;
    }
    if (cmp.verdict === "similar") continue;
    const pairs = sameCustomerPairs(join.rows, p.id, v.id);
    const pairLine = pairs.pairs.length
      ? [`두 버전을 모두 써 보신 ${pairs.pairs.length}명 — 좋아짐 ${pairs.improved} · 같음 ${pairs.same} · 나빠짐 ${pairs.worse}`]
      : [];
    const title =
      cmp.verdict === "better"
        ? `${nameB} 반응이 ${nameA} 보다 좋습니다`
        : cmp.verdict === "worse"
          ? `${nameB} 반응이 ${nameA} 보다 낮습니다`
          : `${nameB} 반응이 항목마다 엇갈립니다`;
    const action =
      cmp.verdict === "better"
        ? `같은 조건으로 한 번 더 만들어 결과가 유지되는지 확인한 뒤 「현재 사용」 전환 검토`
        : cmp.verdict === "worse"
          ? `바뀐 조건을 하나씩 되돌린 시험품으로 원인 확인`
          : `나빠진 항목만 따로 줄이는 시험 설계`;
    out.push({
      id: `gap:${p.id}>${v.id}:${cmp.verdict}`,
      kind: "version_gap",
      title,
      reasons: [
        ...cmp.reasons,
        ...pairLine,
        ...(changes.length ? [`바뀐 것: ${changes.slice(0, 4).join(" · ")}${changes.length > 4 ? ` 외 ${changes.length - 4}건` : ""}`] : []),
      ],
      action,
      target: "product",
      versionId: v.id,
      compareVersionId: p.id,
      evidence,
      caution:
        changes.length > 1
          ? "두 버전 사이에 여러 조건이 함께 바뀌어, 어느 조건 때문인지는 아직 모릅니다."
          : undefined,
    });
  }

  // 3) 제조조건별 차이
  for (const cs of conditionSummaries(versions, join, asOf)) {
    if (cs.spread === undefined || cs.spread < MEANINGFUL_DIFF) continue;
    const ok = cs.groups.filter((g) => g.stats.sufficient);
    const best = [...ok].sort(
      (x, y) => (y.stats.satisfactionMean ?? 0) - (x.stats.satisfactionMean ?? 0),
    )[0];
    const label = (ids: string[]) =>
      ids.map((id) => versions.find((v) => v.id === id)?.label ?? "?").join("·");
    const latest = [...best.versionIds]
      .map((id) => versions.find((v) => v.id === id)!)
      .sort((x, y) => y.createdAt.localeCompare(x.createdAt))[0];
    out.push({
      id: `cond:${shortHash(`${cs.group}|${cs.label}|${cs.groups.map((g) => g.value).join(",")}`)}`,
      kind: "condition_gap",
      title: `${cs.group} 「${cs.label}」 값에 따라 반응이 다릅니다`,
      reasons: cs.groups.map((g) =>
        g.stats.sufficient
          ? `${g.value}${g.unit ?? ""} (${label(g.versionIds)}) — 만족도 ${g.stats.satisfactionMean?.toFixed(1)} · 표본 ${g.stats.rated}건`
          : `${g.value}${g.unit ?? ""} (${label(g.versionIds)}) — 표본 ${g.stats.rated}건, 판단 보류`,
      ),
      action: `만족도가 높았던 「${cs.label} ${best.value}${best.unit ?? ""}」 만 바꾼 시험품을 만들어 다시 비교`,
      target: "product",
      versionId: latest?.id,
      conditionLabel: cs.label,
      evidence: {
        visitIds: cs.groups.flatMap((g) => g.stats.visitIds),
        n: cs.groups.reduce((s, g) => s + g.stats.rated, 0),
        missing: cs.groups.reduce((s, g) => s + g.stats.missing.satisfaction, 0),
        from: cs.groups.map((g) => g.stats.from).filter(Boolean).sort()[0],
        to: cs.groups.map((g) => g.stats.to).filter(Boolean).sort().reverse()[0],
      },
      caution: cs.confounded
        ? "이 버전들 사이에 다른 조건도 함께 바뀌어, 이 조건 하나 때문이라고 단정할 수 없습니다."
        : undefined,
    });
  }

  // 4) 고객 후속 — 최근 마지막 방문에서 불편 · 낮은 만족도를 말씀하신 분
  const handled = new Set(input.followups.map((f) => f.visitId).filter(Boolean));
  const lastByCustomer = new Map<string, ReactionRow>();
  for (const r of join.rows) lastByCustomer.set(r.customerId, r); // rows 는 시간순
  const items: NonNullable<RndSuggestion["items"]> = [];
  const codeCount = new Map<DiscomfortCode, number>();
  let low = 0;
  let withDiscomfort = 0;
  for (const r of lastByCustomer.values()) {
    if (!within(r, asOf, FOLLOWUP_DAYS) || handled.has(r.visit.id)) continue;
    const f = r.feedback;
    if (!f) continue;
    const isLow = f.satisfaction !== undefined && f.satisfaction <= LOW_SATISFACTION;
    if (!isLow && f.discomforts.length === 0) continue;
    if (isLow) low++;
    if (f.discomforts.length > 0) withDiscomfort++;
    for (const c of f.discomforts) codeCount.set(c, (codeCount.get(c) ?? 0) + 1);
    const parts = [
      f.satisfaction !== undefined ? `만족도 ${f.satisfaction}점(${SATISFACTION_LABELS[f.satisfaction]})` : "",
      f.discomforts.length ? `불편: ${f.discomforts.map((c) => DISCOMFORT_LABELS[c]).join(", ")}` : "",
    ].filter(Boolean);
    items.push({
      customerId: r.customerId,
      visitId: r.visit.id,
      reason: `마지막 방문(${formatDateShort(r.date)}) 반응 — ${parts.join(" · ")}`,
    });
  }
  if (items.length > 0) {
    const top = [...codeCount.entries()].sort((a, b) => b[1] - a[1])[0];
    const ids = items.map((i) => i.visitId).sort();
    out.push({
      id: `followup:${shortHash(ids.join(","))}`,
      kind: "customer_followup",
      title: `불편을 말씀하신 고객 ${items.length}명 — 다음 방문 전에 확인`,
      reasons: [
        `최근 ${FOLLOWUP_DAYS}일 마지막 방문 기준 · 만족도 ${LOW_SATISFACTION}점 이하 ${low}명 · 불편을 말씀하신 분 ${withDiscomfort}명`,
        ...(top ? [`가장 많이 나온 불편: 「${DISCOMFORT_LABELS[top[0]]}」 ${top[1]}명`] : []),
      ],
      action: "안부 연락으로 불편했던 점을 여쭙고, 다음 이용 때 온도 · 강도 선호를 케어 선호에 적어 두기",
      target: "customer",
      customerIds: items.map((i) => i.customerId),
      items,
      evidence: {
        visitIds: ids,
        n: items.length,
        missing: 0,
        from: undefined,
        to: undefined,
      },
    });
  }

  return out;
}

/** 아직 결정하지 않은 제안 / 결정한 제안 */
export function splitByDecision(
  all: RndSuggestion[],
  decisions: SuggestionDecision[],
): { open: RndSuggestion[]; decided: SuggestionDecision[] } {
  const done = new Set(decisions.map((d) => d.suggestionId));
  return {
    open: all.filter((s) => !done.has(s.id)),
    decided: [...decisions].sort((a, b) => b.decidedAt.localeCompare(a.decidedAt)),
  };
}

/** 승인하면 무엇이 생기는가 — 저장은 스토어가 하고, 여기서는 만들기만 한다 */
export interface ApprovalPlan {
  decision: SuggestionDecision;
  trial?: RndTrial;
  followups: RndFollowup[];
}

export function planDecision(
  s: RndSuggestion,
  status: "approved" | "rejected",
  ctx: {
    branchId: string;
    now: string;
    staffId?: string;
    note?: string;
    newId: () => string;
  },
): ApprovalPlan {
  const decision: SuggestionDecision = {
    suggestionId: s.id,
    status,
    decidedAt: ctx.now,
    decidedByStaffId: ctx.staffId,
    note: ctx.note?.trim() || undefined,
    snapshot: s,
  };
  if (status === "rejected") return { decision, followups: [] };

  if (s.target === "customer") {
    const followups: RndFollowup[] = (s.items ?? []).map((it) => ({
      id: ctx.newId(),
      branchId: ctx.branchId,
      customerId: it.customerId,
      visitId: it.visitId,
      suggestionId: s.id,
      reason: it.reason,
      action: s.action,
      status: "open",
      createdAt: ctx.now,
    }));
    decision.createdFollowupIds = followups.map((f) => f.id);
    return { decision, followups };
  }

  // 표본 부족은 기록 창 알림만 — 시험을 만들 일이 아니다
  if (s.kind === "need_sample" || !s.versionId) return { decision, followups: [] };

  const trial: RndTrial = {
    id: ctx.newId(),
    branchId: ctx.branchId,
    versionId: s.versionId,
    baselineVersionId: s.compareVersionId,
    title: s.title,
    purpose: s.action,
    conditions: s.caution ?? "",
    measurements: [],
    outcome: "running",
    startedAt: ctx.now.slice(0, 10),
    fromSuggestionId: s.id,
    staffId: ctx.staffId,
    createdAt: ctx.now,
  };
  decision.createdTrialId = trial.id;
  return { decision, trial, followups: [] };
}

/** 표본을 모으자고 승인한 버전들 — 방문 기록 창이 알림을 띄운다 */
export function collectingVersionIds(decisions: SuggestionDecision[]): Set<string> {
  return new Set(
    decisions
      .filter((d) => d.status === "approved" && d.snapshot.kind === "need_sample")
      .map((d) => d.snapshot.versionId)
      .filter((x): x is string => !!x),
  );
}

// ---------- 후속 업무 → 그 뒤 반응 ----------

export interface FollowupReaction {
  followup: RndFollowup;
  before?: { satisfaction?: number; discomforts: DiscomfortCode[] };
  after?: { visitId: string; date: string; satisfaction?: number; discomforts: DiscomfortCode[] };
}

/** 후속 업무를 처리한 뒤 첫 방문의 반응 — 처리결과와 고객 반응을 잇는다 */
export function followupReactions(
  followups: RndFollowup[],
  join: JoinResult,
  visits: Visit[],
): FollowupReaction[] {
  return followups.map((f) => {
    const src = join.rows.find((r) => r.visit.id === f.visitId);
    const srcVisit = visits.find((v) => v.id === f.visitId);
    const after =
      f.status === "done" && f.doneAt
        ? join.rows.find(
            (r) =>
              r.customerId === f.customerId &&
              r.visit.id !== f.visitId &&
              new Date(r.visit.visitedAt).getTime() > new Date(f.doneAt!).getTime(),
          )
        : undefined;
    return {
      followup: f,
      before: src?.feedback
        ? { satisfaction: src.feedback.satisfaction, discomforts: src.feedback.discomforts }
        : srcVisit
          ? { discomforts: [] }
          : undefined,
      after: after
        ? {
            visitId: after.visit.id,
            date: after.date,
            satisfaction: after.feedback?.satisfaction,
            discomforts: after.feedback?.discomforts ?? [],
          }
        : undefined,
    };
  });
}

/** 문장에 의학적 판단으로 읽힐 말이 있는가 */
export function medicalTermsIn(text: string): string[] {
  return MEDICAL_TERMS.filter((t) => text.includes(t));
}
