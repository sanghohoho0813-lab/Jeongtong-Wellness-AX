/**
 * 제조조건 시험 설계 — 한 가지만 바꿨나, 여럿을 함께 바꿨나 · 판단하기 어려운 점
 * ===========================================================================
 *
 * 【3차 고도화 · 2026-12-10】
 *
 * 개선 전후를 비교할 때 두 가지 질문을 따로 답한다.
 *   1) 나아졌나?        — 고객 반응 비교 (analysis.ts compareStats, 기준은 그대로)
 *   2) 무엇 때문인가?   — 바뀐 조건이 하나일 때만 「그 조건과 이어 볼 수 있다」 고 말한다.
 *                          여럿이면 「가릴 수 없다」 고 말한다. 하나여도 단정하지 않는다.
 *
 * 바뀐 조건은 다섯 종류로 나눈다 (사장님이 쓰는 말 그대로):
 *   원료 배합 · 반죽 두께 · 제조방법 · 제품 규격 · 기타 제조조건
 *
 * 판단하기 어려운 점은 숨기지 않고 늘 보인다 — 표본 부족 · 반응 누락 · 비교 기간이 떨어짐 ·
 * 비교 기간 길이가 다름 · 여러 조건 동시 변경. 「걸리는 것 없음」 도 확인한 항목과 함께 보인다.
 *
 * 몸 상태나 효과는 판단하지 않는다. 고객이 말한 느낌을 센 값을 비교할 뿐이다.
 */

import { diffDays } from "@/lib/utils/date";
import { MIN_SAMPLE, ParamChange, ReactionStats, changeLine, diffVersions } from "./analysis";
import type { ProductVersion } from "./types";

export type ChangeKind = "ingredients" | "thickness" | "method" | "spec" | "condition";

export const CHANGE_KIND_LABELS: Record<ChangeKind, string> = {
  ingredients: "원료 배합",
  thickness: "반죽 두께",
  method: "제조방법",
  spec: "제품 규격",
  condition: "기타 제조조건",
};

export const CHANGE_KIND_ORDER: ChangeKind[] = ["ingredients", "thickness", "method", "spec", "condition"];

export interface DesignChange {
  kind: ChangeKind;
  label: string;
  before?: string;
  after?: string;
  /** 「쑥 40g → 35g」 */
  line: string;
}

export type DesignType = "none" | "single" | "multi";

export interface TrialDesign {
  changes: DesignChange[];
  count: number;
  kinds: ChangeKind[];
  type: DesignType;
  /** 「한 가지 조건만 바꾼 시험」 */
  title: string;
  /** 이 설계로 무엇을 말할 수 있나 */
  meaning: string;
}

/** 바뀐 칸 하나의 종류 — 두께는 어느 칸에 적었든 「반죽 두께」 */
export function kindOf(c: Pick<ParamChange, "group" | "label">): ChangeKind {
  if (/두께/.test(c.label)) return "thickness";
  if (c.group === "원료 배합") return "ingredients";
  if (c.group === "규격") return "spec";
  return "condition";
}

type VersionLike = Pick<ProductVersion, "ingredients" | "spec" | "conditions" | "method">;

/** 개선 전 → 개선 후 시험 설계 */
export function designOf(before: VersionLike, after: VersionLike): TrialDesign {
  const changes: DesignChange[] = diffVersions(before, after).map((c) => ({
    kind: kindOf(c),
    label: c.label,
    before: c.before,
    after: c.after,
    line: changeLine(c),
  }));
  const mb = (before.method ?? "").trim();
  const ma = (after.method ?? "").trim();
  if (mb !== ma) {
    changes.push({
      kind: "method",
      label: "제조방법",
      before: mb || undefined,
      after: ma || undefined,
      line: !mb ? "제조방법 새로 적음" : !ma ? "제조방법 지움" : "제조방법 바뀜",
    });
  }
  changes.sort((x, y) => CHANGE_KIND_ORDER.indexOf(x.kind) - CHANGE_KIND_ORDER.indexOf(y.kind));
  const kinds = CHANGE_KIND_ORDER.filter((k) => changes.some((c) => c.kind === k));
  const count = changes.length;
  const type: DesignType = count === 0 ? "none" : count === 1 ? "single" : "multi";
  const title =
    type === "none"
      ? "바뀐 조건 없음"
      : type === "single"
        ? `한 가지 조건만 바꾼 시험 — ${CHANGE_KIND_LABELS[changes[0].kind]}`
        : `여러 조건을 함께 바꾼 시험 — ${count}가지`;
  const meaning =
    type === "none"
      ? "배합 · 규격 · 조건이 같습니다. 같은 방법으로 만든 다른 묶음끼리의 비교입니다."
      : type === "single"
        ? `바뀐 것은 「${changes[0].line}」 하나입니다. 반응이 달라지면 이 조건과 이어 볼 수 있습니다 — 그래도 기간 · 손님 차이가 남아 있어 단정하지 않고, 같은 조건으로 한 번 더 확인합니다.`
        : `${changes.length}가지(${kinds.map((k) => CHANGE_KIND_LABELS[k]).join(" · ")})가 함께 바뀌었습니다. 반응이 달라져도 어느 것 때문인지 가릴 수 없습니다 — 한 가지씩 바꾼 시험으로 나눠 확인합니다.`;
  return { changes, count, kinds, type, title, meaning };
}

// ---------- 판단하기 어려운 점 ----------

export type DifficultyKey = "sample" | "missing" | "period_gap" | "period_length" | "multi";

export interface DifficultyCheck {
  key: DifficultyKey;
  /** 확인한 항목 이름 — 걸리지 않아도 보인다 */
  label: string;
  /** 걸렸나 */
  hit: boolean;
  /** 걸리면 판정 자체를 하지 않는가 (표본 부족) */
  blocks: boolean;
  /** 지금 값 — 「개선 전 11건 · 후 9건」 */
  value: string;
  /** 걸렸을 때 사람이 읽는 뜻 */
  why?: string;
}

/** 반응이 빠진 방문 비율이 이보다 크면 「누락 많음」 */
export const MISSING_LIMIT = 0.2;
/** 개선 전 마지막 기록과 개선 후 첫 기록 사이가 이보다 길면 「기간이 떨어짐」 */
export const PERIOD_GAP_DAYS = 30;
/** 두 기간 길이가 이 배수 이상 다르고 차이가 MIN 일 이상이면 「길이가 다름」 */
export const PERIOD_RATIO = 2;
export const PERIOD_DIFF_MIN_DAYS = 14;

const pctText = (x: number) => `${Math.round(x * 100)}%`;
const spanDays = (s: ReactionStats) => (s.from && s.to ? diffDays(s.to, s.from) + 1 : 0);

export function difficultiesOf(a: ReactionStats, b: ReactionStats, design: TrialDesign): DifficultyCheck[] {
  const out: DifficultyCheck[] = [];

  const sampleHit = !a.sufficient || !b.sufficient;
  out.push({
    key: "sample",
    label: `두 버전 모두 만족도 기록 ${MIN_SAMPLE}건 이상`,
    hit: sampleHit,
    blocks: sampleHit,
    value: `개선 전 ${a.rated}건 · 후 ${b.rated}건`,
    why: sampleHit ? `표본이 모자라 판정하지 않습니다 — 각각 ${MIN_SAMPLE}건까지 더 모읍니다` : undefined,
  });

  const missRate = (s: ReactionStats) => (s.visits ? s.missing.any / s.visits : 0);
  const missHit = missRate(a) > MISSING_LIMIT || missRate(b) > MISSING_LIMIT;
  out.push({
    key: "missing",
    label: `반응을 적지 않은 방문 ${pctText(MISSING_LIMIT)} 이하`,
    hit: missHit,
    blocks: false,
    value: `개선 전 ${a.missing.any}/${a.visits}건 · 후 ${b.missing.any}/${b.visits}건`,
    why: missHit ? "반응이 빠진 방문이 많아, 적힌 반응만으로 전체를 대표한다고 보기 어렵습니다" : undefined,
  });

  let gap: number | undefined;
  if (a.to && b.from) gap = diffDays(b.from, a.to);
  const gapHit = gap !== undefined && gap > PERIOD_GAP_DAYS;
  out.push({
    key: "period_gap",
    label: `두 기간 사이 ${PERIOD_GAP_DAYS}일 이내`,
    hit: gapHit,
    blocks: false,
    value: gap === undefined ? "기록 없음" : gap <= 0 ? "기간이 겹침" : `${gap}일 떨어짐`,
    why: gapHit ? "계절 · 손님 구성이 달라졌을 수 있어, 차이를 제품 때문이라고 보기 어렵습니다" : undefined,
  });

  const sa = spanDays(a);
  const sb = spanDays(b);
  const lenHit =
    sa > 0 && sb > 0 && Math.max(sa, sb) >= PERIOD_RATIO * Math.min(sa, sb) && Math.abs(sa - sb) >= PERIOD_DIFF_MIN_DAYS;
  out.push({
    key: "period_length",
    label: "두 기간 길이가 비슷함",
    hit: lenHit,
    blocks: false,
    value: sa && sb ? `개선 전 ${sa}일 · 후 ${sb}일` : "기록 없음",
    why: lenHit ? "한쪽 기간이 훨씬 짧아, 그 기간의 특별한 사정이 결과를 흔들 수 있습니다" : undefined,
  });

  out.push({
    key: "multi",
    label: "바뀐 조건이 하나",
    hit: design.type === "multi",
    blocks: false,
    value: design.type === "none" ? "바뀐 조건 없음" : `${design.count}가지`,
    why: design.type === "multi" ? "여러 조건이 함께 바뀌어 원인을 하나로 가릴 수 없습니다" : undefined,
  });

  return out;
}

/** 두 질문에 대한 한 줄 답 */
export function twoAnswers(
  design: TrialDesign,
  verdictLabel: string,
  checks: DifficultyCheck[],
): { improved: string; cause: string; cautions: number } {
  const blocked = checks.some((c) => c.hit && c.blocks);
  const cautions = checks.filter((c) => c.hit && !c.blocks).length;
  const improved = blocked
    ? "판단 보류 — 표본이 모자랍니다"
    : `${verdictLabel}${cautions ? ` (주의할 점 ${cautions}가지)` : ""}`;
  const cause =
    design.type === "none"
      ? "바뀐 조건이 없어 원인을 따질 것이 없습니다"
      : design.type === "single"
        ? `「${CHANGE_KIND_LABELS[design.changes[0].kind]}」 하나만 바뀌었습니다 — 이 조건과 이어 볼 수 있지만 단정하지 않습니다`
        : `${design.count}가지가 함께 바뀌어 어느 것 때문인지 가릴 수 없습니다`;
  return { improved, cause, cautions };
}
