/**
 * 제품 연구 — 고객 반응 집계 · 버전 비교 · 제조조건별 차이
 * ======================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 전부 순수 함수다. 같은 입력이면 언제나 같은 답이 나오고, 화면 · 단위
 * 시험 · 독립 검증 시나리오가 이 한 벌을 같이 쓴다.
 *
 * 읽는 법 — 숫자 옆에는 늘 세 가지를 함께 낸다
 * ---------------------------------------------
 *   표본(n)    반응이 실제로 적힌 기록 수. 방문 수가 아니다.
 *   기간       첫 기록 ~ 마지막 기록
 *   누락       그 버전으로 방문했는데 반응이 비어 있는 기록 수
 *
 * 표본이 MIN_SAMPLE(5건)보다 적으면 평균을 내더라도 「판단 보류」 로
 * 표시한다. 세 명이 매긴 평균으로 제품을 바꾸면 안 된다.
 *
 * 하지 않는 것
 * ------------
 * - 의학적 판단: 반응은 고객이 「느낀 것」 이다. 몸 상태를 판정하지 않는다.
 * - 통계적 유의성 주장: 작은 매장 표본으로 p값을 내면 오히려 오해를 산다.
 *   대신 기준(차이 0.5점 · 15%p · 표본 5건)을 화면에 그대로 적는다.
 */

import type { BriefingTask, Visit } from "@/lib/types";
import { diffDays, isAfter, localDateOf, toTimestamp } from "@/lib/utils/date";
import {
  DISCOMFORT_CODES,
  DiscomfortCode,
  ProductVersion,
  RndParam,
  Satisfaction,
  VisitFeedback,
  Warmth,
} from "./types";

/** 버전 하나를 판단하려면 반응이 이만큼은 있어야 한다 */
export const MIN_SAMPLE = 5;
/** 만족도 평균 차이가 이만큼(5점 척도) 나야 「차이 있음」 */
export const MEANINGFUL_DIFF = 0.5;
/** 불편 비율 · 재방문율 차이가 이만큼(비율) 나야 「차이 있음」 */
export const MEANINGFUL_RATE_DIFF = 0.15;
/** 「다시 오셨나」 를 보는 기간 (일) */
export const REVISIT_WINDOW_DAYS = 30;

// ---------- 입력 정리 ----------

const inRange = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= lo && v <= hi;

/**
 * 저장소에서 읽은 반응 한 건을 믿을 수 있는 모양으로 고친다.
 * 범위를 벗어난 값(예: 만족도 7)은 지우고, 모르는 불편 코드는 버린다.
 * 지운 값은 「누락」 으로 세어진다 — 틀린 값을 평균에 넣지 않는다.
 */
export function cleanFeedback(f: VisitFeedback): VisitFeedback {
  const discomforts = Array.isArray(f.discomforts)
    ? [...new Set(f.discomforts.filter((d) => DISCOMFORT_CODES.includes(d)))]
    : [];
  return {
    ...f,
    warmth: inRange(f.warmth, 1, 5) ? (f.warmth as Warmth) : undefined,
    satisfaction: inRange(f.satisfaction, 1, 5)
      ? (f.satisfaction as Satisfaction)
      : undefined,
    discomforts,
    comment: typeof f.comment === "string" && f.comment.trim() ? f.comment.trim() : undefined,
    productVersionId: f.productVersionId || undefined,
  };
}

/** 반응이 하나라도 적혀 있는가 (버전만 고르고 반응은 비운 기록은 아니다) */
export function hasReaction(f: VisitFeedback | undefined): boolean {
  if (!f) return false;
  return (
    f.warmth !== undefined ||
    f.satisfaction !== undefined ||
    f.discomforts.length > 0 ||
    !!f.comment
  );
}

/** 방문 한 건 + 그 방문의 반응 */
export interface ReactionRow {
  visit: Visit;
  date: string;
  customerId: string;
  feedback?: VisitFeedback;
  versionId?: string;
}

export interface JoinResult {
  rows: ReactionRow[];
  /** 방문 기록이 지워져 짝이 없는 반응 (되돌리기를 위해 지우지 않고 둔다) */
  orphanFeedback: number;
  /** 등록되지 않은 버전을 가리키는 반응 */
  unknownVersion: number;
  /** 같은 방문에 반응이 두 번 적힌 경우 — 나중 것을 쓴다 */
  duplicateFeedback: number;
  /** 기준일보다 뒤의 방문 (계산에서 뺀다) */
  futureVisits: number;
}

/**
 * 방문 기록과 반응을 잇는다.
 *
 * - 상담(consult)은 제품을 쓰지 않았으므로 뺀다.
 * - 기준일(asOf) 뒤의 방문은 뺀다 — 잘못 적힌 날짜가 기간을 늘리지 않게.
 * - 등록되지 않은 버전을 가리키면 버전을 「모름」 으로 둔다.
 */
export function joinReactions(
  visits: Visit[],
  feedback: VisitFeedback[],
  versions: ProductVersion[],
  asOf: string,
): JoinResult {
  const known = new Set(versions.map((v) => v.id));
  const byVisit = new Map<string, VisitFeedback>();
  let duplicateFeedback = 0;
  for (const raw of feedback) {
    if (!raw || typeof raw.visitId !== "string") continue;
    const f = cleanFeedback(raw);
    const prev = byVisit.get(f.visitId);
    if (prev) {
      duplicateFeedback++;
      if ((f.recordedAt ?? "") < (prev.recordedAt ?? "")) continue;
    }
    byVisit.set(f.visitId, f);
  }

  const visitIds = new Set(visits.map((v) => v.id));
  let orphanFeedback = 0;
  for (const id of byVisit.keys()) if (!visitIds.has(id)) orphanFeedback++;

  let unknownVersion = 0;
  let futureVisits = 0;
  const rows: ReactionRow[] = [];
  for (const visit of visits) {
    if (visit.type !== "visit") continue;
    const date = localDateOf(visit.visitedAt);
    if (date > asOf) {
      futureVisits++;
      continue;
    }
    const f = byVisit.get(visit.id);
    let versionId = f?.productVersionId;
    if (versionId && !known.has(versionId)) {
      unknownVersion++;
      versionId = undefined;
    }
    rows.push({ visit, date, customerId: visit.customerId, feedback: f, versionId });
  }
  rows.sort((a, b) => toTimestamp(a.visit.visitedAt) - toTimestamp(b.visit.visitedAt));
  return { rows, orphanFeedback, unknownVersion, duplicateFeedback, futureVisits };
}

// ---------- 버전별 집계 ----------

export interface RevisitStat {
  /** 30일이 지나 판정이 끝난 방문 + 30일 안에 이미 다시 오신 방문 */
  eligible: number;
  returned: number;
  /** 아직 30일이 안 지나 판정 전인 방문 */
  pending: number;
  rate?: number;
}

export interface ReactionStats {
  /** 이 묶음에 든 방문 수 */
  visits: number;
  customers: number;
  /** 반응이 하나라도 적힌 방문 */
  withReaction: number;
  /** 만족도가 적힌 방문 — 판단 표본 */
  rated: number;
  warmthRated: number;
  missing: {
    /** 반응이 전혀 없는 방문 */
    any: number;
    satisfaction: number;
    warmth: number;
  };
  satisfactionMean?: number;
  /** [1점, 2점, 3점, 4점, 5점] 건수 */
  satisfactionDist: [number, number, number, number, number];
  warmthMean?: number;
  warmthDist: [number, number, number, number, number];
  /** 온열감이 「알맞음」 인 비율 */
  warmthRightShare?: number;
  /** 불편 코드별 건수 */
  discomfort: Record<DiscomfortCode, number>;
  /** 불편이 하나라도 있는 방문 수 */
  discomfortVisits: number;
  /** 불편 비율 = 불편 있는 방문 / 반응이 적힌 방문 */
  discomfortRate?: number;
  revisit: RevisitStat;
  from?: string;
  to?: string;
  /** 표본이 기준(MIN_SAMPLE) 이상인가 */
  sufficient: boolean;
  visitIds: string[];
}

const round = (x: number, d = 2) => Math.round(x * 10 ** d) / 10 ** d;

function emptyDiscomfort(): Record<DiscomfortCode, number> {
  return Object.fromEntries(DISCOMFORT_CODES.map((c) => [c, 0])) as Record<
    DiscomfortCode,
    number
  >;
}

/**
 * 「다시 오셨나」 — 방문 한 건마다 같은 고객의 다음 방문이 30일 안에 있었는지.
 *
 * 30일이 아직 안 지났고 다음 방문도 없으면 **판정 전**이다. 이것을
 * 「안 오셨다」 로 세면 최근 버전일수록 재방문율이 낮게 나온다 —
 * 새 버전이 늘 손해를 보는 비교가 된다.
 */
export function revisitOf(
  row: ReactionRow,
  allRows: ReactionRow[],
  asOf: string,
  windowDays = REVISIT_WINDOW_DAYS,
): "returned" | "not_returned" | "pending" {
  const next = allRows.find(
    (r) =>
      r.customerId === row.customerId &&
      r.visit.id !== row.visit.id &&
      isAfter(r.visit.visitedAt, row.visit.visitedAt) &&
      r.date !== row.date,
  );
  if (next && diffDays(next.date, row.date) <= windowDays) return "returned";
  if (diffDays(asOf, row.date) < windowDays) return "pending";
  return "not_returned";
}

export function summarize(
  rows: ReactionRow[],
  allRows: ReactionRow[],
  asOf: string,
): ReactionStats {
  const satisfactionDist: ReactionStats["satisfactionDist"] = [0, 0, 0, 0, 0];
  const warmthDist: ReactionStats["warmthDist"] = [0, 0, 0, 0, 0];
  const discomfort = emptyDiscomfort();
  let withReaction = 0;
  let rated = 0;
  let warmthRated = 0;
  let satSum = 0;
  let warmSum = 0;
  let discomfortVisits = 0;
  const revisit: RevisitStat = { eligible: 0, returned: 0, pending: 0 };

  for (const r of rows) {
    const f = r.feedback;
    if (hasReaction(f)) withReaction++;
    if (f?.satisfaction !== undefined) {
      rated++;
      satSum += f.satisfaction;
      satisfactionDist[f.satisfaction - 1]++;
    }
    if (f?.warmth !== undefined) {
      warmthRated++;
      warmSum += f.warmth;
      warmthDist[f.warmth - 1]++;
    }
    if (f && f.discomforts.length > 0) {
      discomfortVisits++;
      for (const c of f.discomforts) discomfort[c]++;
    }
    const rv = revisitOf(r, allRows, asOf);
    if (rv === "pending") revisit.pending++;
    else {
      revisit.eligible++;
      if (rv === "returned") revisit.returned++;
    }
  }
  if (revisit.eligible > 0) revisit.rate = round(revisit.returned / revisit.eligible, 4);

  const dates = rows.map((r) => r.date).sort();
  return {
    visits: rows.length,
    customers: new Set(rows.map((r) => r.customerId)).size,
    withReaction,
    rated,
    warmthRated,
    missing: {
      any: rows.length - withReaction,
      satisfaction: rows.length - rated,
      warmth: rows.length - warmthRated,
    },
    satisfactionMean: rated > 0 ? round(satSum / rated) : undefined,
    satisfactionDist,
    warmthMean: warmthRated > 0 ? round(warmSum / warmthRated) : undefined,
    warmthDist,
    warmthRightShare: warmthRated > 0 ? round(warmthDist[2] / warmthRated, 4) : undefined,
    discomfort,
    discomfortVisits,
    discomfortRate: withReaction > 0 ? round(discomfortVisits / withReaction, 4) : undefined,
    revisit,
    from: dates[0],
    to: dates[dates.length - 1],
    sufficient: rated >= MIN_SAMPLE,
    visitIds: rows.map((r) => r.visit.id),
  };
}

/** 버전 하나의 집계 */
export function statsForVersion(
  versionId: string,
  join: JoinResult,
  asOf: string,
): ReactionStats {
  return summarize(
    join.rows.filter((r) => r.versionId === versionId),
    join.rows,
    asOf,
  );
}

// ---------- 두 버전 비교 ----------

export type Verdict = "insufficient" | "similar" | "better" | "worse" | "mixed";

export const VERDICT_LABELS: Record<Verdict, string> = {
  insufficient: "판단 보류 — 표본 부족",
  similar: "큰 차이 없음",
  better: "개선 후가 더 좋음",
  worse: "개선 후가 더 나쁨",
  mixed: "엇갈림 — 항목마다 다름",
};

export interface VersionComparison {
  a: ReactionStats;
  b: ReactionStats;
  /** b − a (만족도 평균) */
  satisfactionDiff?: number;
  /** b − a (불편 비율) — 음수면 불편이 줄었다 */
  discomfortRateDiff?: number;
  /** b − a (알맞음 비율) */
  warmthRightDiff?: number;
  /** b − a (30일 재방문율) */
  revisitDiff?: number;
  verdict: Verdict;
  /** 왜 그렇게 판정했는가 — 화면에 그대로 */
  reasons: string[];
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const signed = (x: number, d = 1) => `${x > 0 ? "+" : ""}${x.toFixed(d)}`;
const signedPt = (x: number) => `${x > 0 ? "+" : ""}${Math.round(x * 100)}%p`;

/**
 * 개선 전(a) → 개선 후(b) 비교.
 *
 * 판정 규칙 (화면에도 같은 문장으로 적는다):
 *  1. 두 버전 모두 만족도 표본이 5건 이상이어야 판정한다. 아니면 「판단 보류」.
 *  2. 만족도 평균 차이 0.5점 이상, 또는 불편 비율 차이 15%p 이상이면 「차이 있음」.
 *  3. 만족도와 불편이 서로 반대 방향이면 「엇갈림」.
 *  4. 그 밖에는 「큰 차이 없음」.
 * 재방문율은 판정에 넣지 않는다 — 버전 말고도 이유가 많다. 참고로만 보인다.
 */
export function compareStats(a: ReactionStats, b: ReactionStats): VersionComparison {
  const satisfactionDiff =
    a.satisfactionMean !== undefined && b.satisfactionMean !== undefined
      ? round(b.satisfactionMean - a.satisfactionMean)
      : undefined;
  const discomfortRateDiff =
    a.discomfortRate !== undefined && b.discomfortRate !== undefined
      ? round(b.discomfortRate - a.discomfortRate, 4)
      : undefined;
  const warmthRightDiff =
    a.warmthRightShare !== undefined && b.warmthRightShare !== undefined
      ? round(b.warmthRightShare - a.warmthRightShare, 4)
      : undefined;
  const revisitDiff =
    a.revisit.rate !== undefined && b.revisit.rate !== undefined
      ? round(b.revisit.rate - a.revisit.rate, 4)
      : undefined;

  const reasons: string[] = [];
  if (!a.sufficient || !b.sufficient) {
    reasons.push(
      `만족도 표본 개선 전 ${a.rated}건 · 개선 후 ${b.rated}건 — 각각 ${MIN_SAMPLE}건 이상이어야 판정합니다`,
    );
    return {
      a, b, satisfactionDiff, discomfortRateDiff, warmthRightDiff, revisitDiff,
      verdict: "insufficient",
      reasons,
    };
  }

  const satSig =
    satisfactionDiff !== undefined && Math.abs(satisfactionDiff) >= MEANINGFUL_DIFF
      ? Math.sign(satisfactionDiff)
      : 0;
  // 불편은 줄어야 좋다 — 부호를 뒤집어 「좋아짐 = +」 로 맞춘다
  const disSig =
    discomfortRateDiff !== undefined && Math.abs(discomfortRateDiff) >= MEANINGFUL_RATE_DIFF
      ? -Math.sign(discomfortRateDiff)
      : 0;

  if (satisfactionDiff !== undefined)
    reasons.push(
      `만족도 평균 ${a.satisfactionMean!.toFixed(1)} → ${b.satisfactionMean!.toFixed(1)} (${signed(satisfactionDiff)}점${satSig ? "" : ` · 기준 ${MEANINGFUL_DIFF}점 미만`})`,
    );
  if (discomfortRateDiff !== undefined)
    reasons.push(
      `불편 비율 ${pct(a.discomfortRate!)} → ${pct(b.discomfortRate!)} (${signedPt(discomfortRateDiff)}${disSig ? "" : ` · 기준 ${Math.round(MEANINGFUL_RATE_DIFF * 100)}%p 미만`})`,
    );

  let verdict: Verdict;
  if (satSig !== 0 && disSig !== 0 && satSig !== disSig) verdict = "mixed";
  else if (satSig > 0 || disSig > 0) verdict = "better";
  else if (satSig < 0 || disSig < 0) verdict = "worse";
  else verdict = "similar";

  return { a, b, satisfactionDiff, discomfortRateDiff, warmthRightDiff, revisitDiff, verdict, reasons };
}

// ---------- 같은 고객의 변화 ----------

export interface CustomerPair {
  customerId: string;
  aMean: number;
  bMean: number;
  aN: number;
  bN: number;
  diff: number;
  aVisitIds: string[];
  bVisitIds: string[];
}

export interface PairSummary {
  pairs: CustomerPair[];
  improved: number;
  same: number;
  worse: number;
  meanDiff?: number;
}

/**
 * 두 버전을 모두 써 보신 고객만 골라 그분 안에서 비교한다.
 *
 * 버전마다 오신 분이 다르면 평균 차이가 제품 때문인지 손님 구성 때문인지
 * 가릴 수 없다. 같은 분의 전후는 그 걱정이 덜하다. 차이 0.5점 미만은
 * 「같음」 으로 센다.
 */
export function sameCustomerPairs(
  rows: ReactionRow[],
  aId: string,
  bId: string,
): PairSummary {
  const by = new Map<string, { a: ReactionRow[]; b: ReactionRow[] }>();
  for (const r of rows) {
    if (r.feedback?.satisfaction === undefined) continue;
    if (r.versionId !== aId && r.versionId !== bId) continue;
    const e = by.get(r.customerId) ?? { a: [], b: [] };
    (r.versionId === aId ? e.a : e.b).push(r);
    by.set(r.customerId, e);
  }
  const mean = (xs: ReactionRow[]) =>
    round(xs.reduce((s, r) => s + (r.feedback!.satisfaction ?? 0), 0) / xs.length);
  const pairs: CustomerPair[] = [];
  for (const [customerId, e] of by) {
    if (e.a.length === 0 || e.b.length === 0) continue;
    const aMean = mean(e.a);
    const bMean = mean(e.b);
    pairs.push({
      customerId,
      aMean,
      bMean,
      aN: e.a.length,
      bN: e.b.length,
      diff: round(bMean - aMean),
      aVisitIds: e.a.map((r) => r.visit.id),
      bVisitIds: e.b.map((r) => r.visit.id),
    });
  }
  pairs.sort((x, y) => x.customerId.localeCompare(y.customerId));
  const improved = pairs.filter((p) => p.diff >= MEANINGFUL_DIFF).length;
  const worse = pairs.filter((p) => p.diff <= -MEANINGFUL_DIFF).length;
  return {
    pairs,
    improved,
    worse,
    same: pairs.length - improved - worse,
    meanDiff: pairs.length
      ? round(pairs.reduce((s, p) => s + p.diff, 0) / pairs.length)
      : undefined,
  };
}

// ---------- 버전 사이 바뀐 것 ----------

export interface ParamChange {
  group: "원료 배합" | "규격" | "제조조건";
  label: string;
  before?: string;
  after?: string;
}

export function paramText(p: RndParam | undefined): string | undefined {
  if (!p) return undefined;
  if (p.value !== undefined && Number.isFinite(p.value))
    return `${p.value}${p.unit ?? ""}`;
  if (p.text) return p.text;
  return undefined;
}

/** 개선 전 → 개선 후, 무엇이 바뀌었나 (같은 이름끼리 대조) */
export function diffVersions(
  before: Pick<ProductVersion, "ingredients" | "spec" | "conditions">,
  after: Pick<ProductVersion, "ingredients" | "spec" | "conditions">,
): ParamChange[] {
  const groups: Array<[ParamChange["group"], RndParam[], RndParam[]]> = [
    ["원료 배합", before.ingredients, after.ingredients],
    ["규격", before.spec, after.spec],
    ["제조조건", before.conditions, after.conditions],
  ];
  const out: ParamChange[] = [];
  for (const [group, xs, ys] of groups) {
    const labels = [...new Set([...xs.map((p) => p.label), ...ys.map((p) => p.label)])];
    for (const label of labels) {
      const b = paramText(xs.find((p) => p.label === label));
      const a = paramText(ys.find((p) => p.label === label));
      if (b !== a) out.push({ group, label, before: b, after: a });
    }
  }
  return out;
}

export function changeLine(c: ParamChange): string {
  if (c.before === undefined) return `${c.label} ${c.after} (새로 추가)`;
  if (c.after === undefined) return `${c.label} ${c.before} (뺌)`;
  return `${c.label} ${c.before} → ${c.after}`;
}

// ---------- 제조조건별 반응 ----------

export interface ConditionGroup {
  value: number;
  unit?: string;
  versionIds: string[];
  stats: ReactionStats;
}

export interface ConditionSummary {
  label: string;
  group: ParamChange["group"];
  groups: ConditionGroup[];
  /** 표본 기준을 넘은 묶음 사이의 만족도 평균 최대 차이 */
  spread?: number;
  /** 버전 사이에 이 조건 말고도 바뀐 조건이 있는가 — 있으면 원인을 단정하지 않는다 */
  confounded: boolean;
}

/**
 * 숫자로 적힌 제조조건(원료 양 · 규격 포함)마다, 값이 같은 버전끼리 묶어
 * 고객 반응을 비교한다. 값이 하나뿐인 조건은 비교할 것이 없어 뺀다.
 */
export function conditionSummaries(
  versions: ProductVersion[],
  join: JoinResult,
  asOf: string,
): ConditionSummary[] {
  const groupsOf: Array<[ParamChange["group"], (v: ProductVersion) => RndParam[]]> = [
    ["제조조건", (v) => v.conditions],
    ["원료 배합", (v) => v.ingredients],
    ["규격", (v) => v.spec],
  ];
  const out: ConditionSummary[] = [];
  for (const [group, pick] of groupsOf) {
    const labels = [...new Set(versions.flatMap((v) => pick(v).map((p) => p.label)))];
    for (const label of labels) {
      const byValue = new Map<number, { unit?: string; ids: string[] }>();
      for (const v of versions) {
        const p = pick(v).find((x) => x.label === label);
        if (!p || p.value === undefined || !Number.isFinite(p.value)) continue;
        const e = byValue.get(p.value) ?? { unit: p.unit, ids: [] };
        e.ids.push(v.id);
        byValue.set(p.value, e);
      }
      if (byValue.size < 2) continue;
      const groups: ConditionGroup[] = [...byValue.entries()]
        .sort((x, y) => x[0] - y[0])
        .map(([value, e]) => ({
          value,
          unit: e.unit,
          versionIds: e.ids,
          stats: summarize(
            join.rows.filter((r) => r.versionId && e.ids.includes(r.versionId)),
            join.rows,
            asOf,
          ),
        }));
      const means = groups
        .filter((g) => g.stats.sufficient && g.stats.satisfactionMean !== undefined)
        .map((g) => g.stats.satisfactionMean!);
      // 이 조건이 다른 두 버전 사이에 다른 것도 바뀌었는가
      const confounded = groups.some((g1, i) =>
        groups.slice(i + 1).some((g2) =>
          g1.versionIds.some((x) =>
            g2.versionIds.some((y) => {
              const vx = versions.find((v) => v.id === x)!;
              const vy = versions.find((v) => v.id === y)!;
              return diffVersions(vx, vy).some((c) => c.label !== label);
            }),
          ),
        ),
      );
      out.push({
        label,
        group,
        groups,
        spread: means.length >= 2 ? round(Math.max(...means) - Math.min(...means)) : undefined,
        confounded,
      });
    }
  }
  return out;
}

// ---------- 기존 신청기술과의 연결: 업무 처리결과 → 고객 반응 ----------

export interface OutcomeReaction {
  taskId: string;
  customerId: string;
  category: BriefingTask["category"];
  doneAt: string;
  contactResult?: string;
  /** 처리 뒤 첫 방문 */
  nextVisitId?: string;
  nextVisitDate?: string;
  daysToVisit?: number;
  satisfaction?: Satisfaction;
  discomforts?: DiscomfortCode[];
  versionId?: string;
}

export interface OutcomeReactionSummary {
  rows: OutcomeReaction[];
  handled: number;
  /** 처리 뒤 60일 안에 다시 오신 분 */
  revisited: number;
  /** 그 방문에 반응까지 적힌 분 */
  withReaction: number;
  satisfactionMean?: number;
}

/**
 * 기존 엔진이 만든 관리 과제(처리완료)와, 그 뒤 첫 방문의 반응을 잇는다.
 *
 * 「연락했다 → 오셨다 → 이렇게 느끼셨다」 가 한 줄로 이어져야 관리
 * 업무가 실제 서비스 품질로 이어졌는지 볼 수 있다. 과제를 만드는 규칙은
 * 손대지 않는다 — 처리 기록(taskOverrides)을 읽기만 한다.
 */
export function linkOutcomesToReactions(
  tasks: BriefingTask[],
  join: JoinResult,
  windowDays = 60,
): OutcomeReactionSummary {
  const rows: OutcomeReaction[] = [];
  for (const t of tasks) {
    if (t.status !== "done" || !t.statusChangedAt) continue;
    const doneDate = localDateOf(t.statusChangedAt);
    const next = join.rows.find(
      (r) =>
        r.customerId === t.customerId &&
        isAfter(r.visit.visitedAt, t.statusChangedAt!) &&
        diffDays(r.date, doneDate) <= windowDays,
    );
    rows.push({
      taskId: t.id,
      customerId: t.customerId,
      category: t.category,
      doneAt: t.statusChangedAt,
      contactResult: t.outcome?.contactResult,
      nextVisitId: next?.visit.id,
      nextVisitDate: next?.date,
      daysToVisit: next ? diffDays(next.date, doneDate) : undefined,
      satisfaction: next?.feedback?.satisfaction,
      discomforts: next?.feedback?.discomforts,
      versionId: next?.versionId,
    });
  }
  const rated = rows.filter((r) => r.satisfaction !== undefined);
  return {
    rows,
    handled: rows.length,
    revisited: rows.filter((r) => r.nextVisitId).length,
    withReaction: rows.filter((r) => r.nextVisitId && (r.satisfaction !== undefined || (r.discomforts?.length ?? 0) > 0)).length,
    satisfactionMean: rated.length
      ? round(rated.reduce((s, r) => s + r.satisfaction!, 0) / rated.length)
      : undefined,
  };
}

/** 지금 쓰는 버전 — 「현재 사용」 중 가장 최근에 만든 것 */
export function currentVersion(versions: ProductVersion[]): ProductVersion | undefined {
  return [...versions]
    .filter((v) => v.status === "active")
    .sort((a, b) =>
      (b.madeAt ?? b.createdAt).localeCompare(a.madeAt ?? a.createdAt) ||
      b.createdAt.localeCompare(a.createdAt),
    )[0];
}

/** 화면에 쓰는 버전 이름 — 「정통대왕쑥뜸 v2」 */
export function versionName(
  v: ProductVersion | undefined,
  productName?: string,
): string {
  if (!v) return "모름";
  return productName ? `${productName} ${v.label}` : v.label;
}
