/**
 * 독립 검증 시나리오 실행기
 * =========================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 하는 일 — 실제 화면이 쓰는 계산 함수를 **그대로** 불러, 시험용 가상
 * 데이터(fixture.ts)로 아래 흐름을 끝까지 돌리고, 시험마다
 * 입력값 · 예상값 · 실제값 · 결과를 남긴다.
 *
 *   ① 제조조건 기록 → ② 고객 이용 → ③ 반응 수집 → ④ 개선 필요사항 분석
 *   → ⑤ 실행업무 생성(승인) → ⑥ 제품 개선 → ⑦ 전후 비교
 *
 * 그리고 같은 자료 위에서
 *   - 기존 방식 vs 개선 방식 비교시험 (C)
 *   - 핵심 계산로직 시험 (K)
 *   - 예외상황 시험 (E)
 * 를 함께 돈다.
 *
 * 예상값은 구현에서 가져오지 않는다. fixture.ts 의 표만 보고 손으로 센
 * 값을 그대로 적었고, 옆에 계산식을 달았다. 그래서 구현이 틀리면 여기서
 * 걸린다.
 *
 * 화면(/rnd/verify) · 단위 시험(vitest) · 보고서 파일이 모두 이 한 함수를
 * 부른다. 매장 저장소나 서버에는 아무것도 쓰지 않는다 (순수 함수).
 */

import type { BriefingTask, CareRuleSettings, Visit } from "@/lib/types";
import { DEFAULT_CARE_RULES } from "@/lib/types";
import { deriveCustomer, generateDailyBriefing, CustomerFacts } from "@/lib/scoring/priority";
import {
  compareStats,
  diffVersions,
  changeLine,
  joinReactions,
  linkOutcomesToReactions,
  sameCustomerPairs,
  statsForVersion,
  summarize,
} from "../analysis";
import {
  CHECK_CANDIDATES,
  buildSuggestions,
  followupReactions,
  medicalTermsIn,
  planDecision,
} from "../suggest";
import { changeEntryFor, nextVersionLabel, sanitizeRnd } from "../state";
import { RND_MODULE, ProductVersion, RndFollowup, RndSuggestion, VisitFeedback } from "../types";
import {
  ALL_VISITS,
  T,
  TEST_BRANCH,
  TEST_LABEL,
  TEST_PREFIX,
  V1_PERIOD,
  testCustomers,
  testFeedback,
  testProduct,
  testV1,
  testV2Input,
  testVisit,
  truthTooHot,
  truthVersion,
  vid,
} from "./fixture";

export type CheckGroup = "scenario" | "comparison" | "core" | "exception";

export const CHECK_GROUP_LABELS: Record<CheckGroup, string> = {
  scenario: "시나리오 단계",
  comparison: "기존 방식 vs 개선 방식",
  core: "핵심 계산로직",
  exception: "예외상황",
};

export interface CheckRecord {
  id: string;
  group: CheckGroup;
  /** 시나리오 단계 번호 (1~7) — 시나리오 점검만 */
  step?: number;
  title: string;
  /** 사람이 읽는 입력 설명 */
  input: string;
  expected: unknown;
  actual: unknown;
  pass: boolean;
  /** 예상값을 어떻게 셌는가 */
  basis?: string;
}

export interface StepRecord {
  no: number;
  name: string;
  /** 이 단계에서 실제로 일어난 일 한 줄 */
  summary: string;
}

export interface VerificationReport {
  module: typeof RND_MODULE;
  runAt: string;
  dataset: {
    label: string;
    customers: number;
    visits: number;
    versions: number;
    idPrefix: string;
  };
  steps: StepRecord[];
  records: CheckRecord[];
  passed: number;
  failed: number;
}

/** 값이 같은가 — 순서까지 본다 (숫자는 이미 반올림된 값을 비교) */
export function same(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * @param runAt 보고서에 적을 실행 시각 (생략하면 지금). 계산에는 쓰지 않는다 —
 *              시나리오 안의 날짜는 전부 fixture 의 고정 날짜다.
 */
export function runVerification(runAt: string = new Date().toISOString()): VerificationReport {
  const records: CheckRecord[] = [];
  const steps: StepRecord[] = [];
  let seq = 0;
  const newId = () => `test-gen-${++seq}`;
  const check = (r: Omit<CheckRecord, "pass">) =>
    records.push({ ...r, pass: same(r.expected, r.actual) });

  // ══════════ ① 제조조건 기록 ══════════
  const v1 = testV1;
  check({
    id: "S1-1", group: "scenario", step: 1,
    title: "개선 전 버전(v1)의 배합 · 규격 · 제조조건이 칸별로 남는다",
    input: "v1 — 쑥 40g · 특제 반죽 300g / 무게 340g · 크기 20cm / 발효 7일 · 건조 10일 · 제조일 2026-09-01",
    expected: { ingredients: 2, spec: 2, conditions: 2, madeAt: "2026-09-01" },
    actual: { ingredients: v1.ingredients.length, spec: v1.spec.length, conditions: v1.conditions.length, madeAt: v1.madeAt },
  });
  check({
    id: "S1-2", group: "scenario", step: 1,
    title: "다음 버전 이름은 v2 로 매겨진다",
    input: "같은 제품에 v1 하나",
    expected: "v2",
    actual: nextVersionLabel([v1], testProduct.id),
  });
  steps.push({ no: 1, name: "제조조건 기록", summary: "v1 — 원료 2 · 규격 2 · 제조조건 2개 칸, 제조일 2026-09-01" });

  // ══════════ ② 고객 이용 · ③ 반응 수집 (v1 기간) ══════════
  const v1Visits: Visit[] = V1_PERIOD.map(testVisit);
  const v1Feedback: VisitFeedback[] = V1_PERIOD.map((n) => testFeedback(n, "test-ver-2"));
  const join1 = joinReactions(v1Visits, v1Feedback, [v1], T.analyze);
  const s1 = statsForVersion(v1.id, join1, T.analyze);
  check({
    id: "S2-1", group: "scenario", step: 2,
    title: "방문 기록마다 사용 제품 버전이 이어진다",
    input: "1~10번 방문 (고객 6명) — 전부 v1",
    expected: { visits: 10, customers: 6, linkedToV1: 10 },
    actual: { visits: join1.rows.length, customers: s1.customers, linkedToV1: join1.rows.filter((r) => r.versionId === v1.id).length },
    basis: "표 1~10번 · 고객 1~6",
  });
  check({
    id: "S3-1", group: "scenario", step: 3,
    title: "반응 수집 — 표본 · 누락이 따로 세어진다",
    input: "1~10번 중 6번은 버전만 적고 반응은 비움",
    expected: { withReaction: 9, rated: 9, missingAny: 1 },
    actual: { withReaction: s1.withReaction, rated: s1.rated, missingAny: s1.missing.any },
  });
  check({
    id: "S3-2", group: "scenario", step: 3,
    title: "만족도 평균 · 알맞음 비율 · 불편 비율",
    input: "만족도 3,3,2,4,2,3,4,3,4 · 온열감 5,4,5,3,5,4,3,4,3 · 「너무 뜨거움」 1·3·5·7번",
    expected: { satisfactionMean: 3.11, warmthRightShare: 0.3333, discomfortRate: 0.4444, tooHot: 4 },
    actual: {
      satisfactionMean: s1.satisfactionMean,
      warmthRightShare: s1.warmthRightShare,
      discomfortRate: s1.discomfortRate,
      tooHot: s1.discomfort.too_hot,
    },
    basis: "28÷9=3.11 · 알맞음(3) 3건÷9=0.3333 · 불편 있는 방문 4÷반응 9=0.4444",
  });
  steps.push({ no: 2, name: "고객 이용", summary: "10건 방문이 v1 에 연결 (고객 6명)" });
  steps.push({ no: 3, name: "반응 수집", summary: `반응 9건 · 누락 1건 · 만족도 평균 ${s1.satisfactionMean}` });

  // ══════════ ④ 개선 필요사항 분석 ══════════
  const sug1 = buildSuggestions({
    products: [testProduct], versions: [v1], join: join1, asOf: T.analyze, followups: [],
  });
  const repeat = sug1.find((s) => s.kind === "repeat_discomfort");
  const follow = sug1.find((s) => s.kind === "customer_followup");
  check({
    id: "S4-1", group: "scenario", step: 4,
    title: "반복되는 불편 — 「너무 뜨거움」 하나만 후보로 뽑힌다",
    input: "분석일 2026-10-06 · 최근 60일 · 기준 3건 이상 + 20% 이상",
    expected: { kinds: ["repeat_discomfort", "customer_followup"], repeatId: "repeat:test-ver-1:too_hot", hit: 4, n: 9, missing: 1 },
    actual: {
      kinds: sug1.map((s) => s.kind),
      repeatId: repeat?.id,
      hit: repeat?.evidence.visitIds.length,
      n: repeat?.evidence.n,
      missing: repeat?.evidence.missing,
    },
    basis: "너무 뜨거움 4/9=44% ≥ 20% · 냄새 1건 < 3건",
  });
  check({
    id: "S4-2", group: "scenario", step: 4,
    title: "고객 후속 — 최근 30일 마지막 방문에 불편을 말씀하신 분만",
    input: "고객별 마지막 방문: 1(9.20 뜨거움) · 2(9.25) · 3(10.1) · 4(10.5) · 5(9.12 만족 2·뜨거움) · 6(9.15 반응 없음)",
    expected: { customers: ["test-cus-1", "test-cus-5"], visits: [vid(7), vid(5)] },
    actual: { customers: follow?.customerIds, visits: follow?.items?.map((i) => i.visitId) },
  });
  check({
    id: "S4-3", group: "scenario", step: 4,
    title: "제안 문장에 의학적 판단 표현이 없다",
    input: "④단계 제안 2건의 제목 · 근거 · 실행 · 주의 문장",
    expected: [],
    actual: sug1.flatMap((s) => medicalTermsIn([s.title, ...s.reasons, s.action, s.caution ?? ""].join(" "))),
  });
  steps.push({ no: 4, name: "개선 필요사항 분석", summary: `제안 ${sug1.length}건 — ${sug1.map((s) => s.title).join(" / ")}` });

  // ══════════ ⑤ 실행업무 생성 (담당자 승인) ══════════
  const ctx = { branchId: TEST_BRANCH, now: T.approve, staffId: "test-staff", newId };
  const planA = planDecision(repeat!, "approved", ctx);
  const planB = planDecision(follow!, "approved", ctx);
  check({
    id: "S5-1", group: "scenario", step: 5,
    title: "제품 제안을 승인하면 개선 시험 기록이 생긴다",
    input: "「너무 뜨거움」 반복 제안 → 승인",
    expected: { versionId: v1.id, outcome: "running", purpose: CHECK_CANDIDATES.too_hot, linked: true },
    actual: {
      versionId: planA.trial?.versionId,
      outcome: planA.trial?.outcome,
      purpose: planA.trial?.purpose,
      linked: planA.decision.createdTrialId === planA.trial?.id && planA.trial?.fromSuggestionId === repeat!.id,
    },
  });
  check({
    id: "S5-2", group: "scenario", step: 5,
    title: "고객 제안을 승인하면 고객마다 후속 업무(판단근거 · 실행업무)가 생긴다",
    input: "후속 확인 제안 → 승인",
    expected: { count: 2, customers: ["test-cus-1", "test-cus-5"], status: ["open", "open"], hasReason: true },
    actual: {
      count: planB.followups.length,
      customers: planB.followups.map((f) => f.customerId),
      status: planB.followups.map((f) => f.status),
      hasReason: planB.followups.every((f) => f.reason.includes("마지막 방문") && f.action.length > 0),
    },
  });
  const followups: RndFollowup[] = planB.followups.map((f) =>
    f.customerId === "test-cus-1"
      ? { ...f, status: "done", doneAt: T.followupDoneC1, resultNote: "연락 완료" }
      : { ...f, status: "done", doneAt: T.followupDoneC5, resultNote: "연락 완료" },
  );
  check({
    id: "S5-3", group: "scenario", step: 5,
    title: "승인 전에는 아무것도 반영되지 않는다 (결정 기록만 남는 보류와 구분)",
    input: "같은 제안을 「보류」",
    expected: { trial: false, followups: 0, status: "rejected" },
    actual: (() => {
      const p = planDecision(repeat!, "rejected", { ...ctx, note: "이번 달은 보류" });
      return { trial: !!p.trial, followups: p.followups.length, status: p.decision.status };
    })(),
  });
  steps.push({ no: 5, name: "실행업무 생성", summary: `승인 2건 → 개선 시험 1건 · 고객 후속 ${planB.followups.length}건 (처리완료로 마감)` });

  // ══════════ ⑥ 제품 개선 ══════════
  const v2: ProductVersion = {
    ...testV2Input,
    id: "test-ver-2",
    label: nextVersionLabel([v1], testProduct.id),
    fromSuggestionId: repeat!.id,
    createdAt: `${T.v2Made}T09:00:00+09:00`,
    changeLog: [],
  };
  const v1Retired: ProductVersion = { ...v1, status: "retired" };
  check({
    id: "S6-1", group: "scenario", step: 6,
    title: "개선 전 → 개선 후 바뀐 조건이 자동으로 대조된다",
    input: "v2 = v1 에서 쑥 40→35g · 발효 기간 7→10일만 변경",
    expected: ["쑥 40g → 35g", "발효 기간 7일 → 10일"],
    actual: diffVersions(v1, v2).map(changeLine),
  });
  const log = changeEntryFor(v1, v1Retired, `${T.v2Made}T09:30:00+09:00`, "test-staff");
  check({
    id: "S6-2", group: "scenario", step: 6,
    title: "v1 을 「사용 종료」 로 바꾸면 변경 이력이 한 줄 쌓인다",
    input: "v1 상태 현재 사용 → 사용 종료",
    expected: { fields: ["상태"], details: ["상태 현재 사용 → 사용 종료"] },
    actual: { fields: log?.fields, details: log?.details },
  });
  steps.push({ no: 6, name: "제품 개선", summary: `v2 제조(${T.v2Made}) — ${diffVersions(v1, v2).map(changeLine).join(" · ")}` });

  // ══════════ ⑦ 전후 비교 ══════════
  const allVisits = ALL_VISITS.map(testVisit);
  const allFeedback = ALL_VISITS.map((n) => testFeedback(n, v2.id));
  const versions = [v1Retired, v2];
  const join2 = joinReactions(allVisits, allFeedback, versions, T.compare);
  const a = statsForVersion(v1.id, join2, T.compare);
  const b = statsForVersion(v2.id, join2, T.compare);
  const cmp = compareStats(a, b);
  check({
    id: "S7-1", group: "scenario", step: 7,
    title: "버전별 표본 · 기간 · 누락",
    input: "1~22번 전체 · 비교일 2026-12-01",
    expected: {
      v1: { visits: 12, rated: 11, missing: 1, from: "2026-09-05", to: "2026-10-13" },
      v2: { visits: 10, rated: 9, missing: 1, from: "2026-10-12", to: "2026-11-20" },
    },
    actual: {
      v1: { visits: a.visits, rated: a.rated, missing: a.missing.any, from: a.from, to: a.to },
      v2: { visits: b.visits, rated: b.rated, missing: b.missing.any, from: b.from, to: b.to },
    },
    basis: "v1 = 1~10 + 21 · 22번(재고) / v2 = 11~20번 · 누락 6번 · 17번",
  });
  check({
    id: "S7-2", group: "scenario", step: 7,
    title: "전후 비교 판정 — 개선 후가 더 좋음",
    input: "v1 만족도 33/11 · 불편 5/11 · v2 만족도 39/9 · 불편 1/9",
    expected: { a: 3, b: 4.33, satisfactionDiff: 1.33, discomfortRateDiff: -0.3434, verdict: "better" },
    actual: {
      a: a.satisfactionMean, b: b.satisfactionMean,
      satisfactionDiff: cmp.satisfactionDiff, discomfortRateDiff: cmp.discomfortRateDiff, verdict: cmp.verdict,
    },
    basis: "3.00 → 4.33 (+1.33 ≥ 0.5) · 45% → 11% (−34%p ≥ 15%p)",
  });
  const pairs = sameCustomerPairs(join2.rows, v1.id, v2.id);
  check({
    id: "S7-3", group: "scenario", step: 7,
    title: "같은 고객의 반응 변화 — 두 버전을 모두 쓴 5명",
    input: "고객 1~5 (6 · 8번 고객은 한쪽 만족도가 없어 제외)",
    expected: { pairs: 5, improved: 5, same: 0, worse: 0, meanDiff: 1.3, diffs: [1, 0.5, 2, 1, 2] },
    actual: {
      pairs: pairs.pairs.length, improved: pairs.improved, same: pairs.same, worse: pairs.worse,
      meanDiff: pairs.meanDiff, diffs: pairs.pairs.map((p) => p.diff),
    },
    basis: "1: 3→4 · 2: 3.5→4 · 3: 2.5→4.5 · 4: 4→5 · 5: 2→4 → 평균 6.5÷5=1.3",
  });
  const fr = followupReactions(followups, join2, allVisits);
  check({
    id: "S7-4", group: "scenario", step: 7,
    title: "후속 업무 처리결과 → 그 뒤 방문 반응이 이어진다",
    input: "고객1 후속 10.7 처리 · 고객5 후속 10.8 처리",
    expected: [
      { customer: "test-cus-1", before: 3, after: 4, afterVisit: vid(11) },
      { customer: "test-cus-5", before: 2, after: 4, afterVisit: vid(14) },
    ],
    actual: fr.map((x) => ({
      customer: x.followup.customerId,
      before: x.before?.satisfaction,
      after: x.after?.satisfaction,
      afterVisit: x.after?.visitId,
    })),
  });
  const sug2 = buildSuggestions({ products: [testProduct], versions, join: join2, asOf: T.compare, followups });
  check({
    id: "S7-5", group: "scenario", step: 7,
    title: "비교일의 제안 — 버전 차이 1건 + 제조조건별 차이 2건(원인 단정 금지 주의 포함)",
    input: "v1(사용 종료) · v2 · 비교일 2026-12-01",
    expected: {
      kinds: ["version_gap", "condition_gap", "condition_gap"],
      gapId: "gap:test-ver-1>test-ver-2:better",
      conditionLabels: ["발효 기간", "쑥"],
      confoundedCaution: 2,
    },
    actual: {
      kinds: sug2.map((s) => s.kind),
      gapId: sug2.find((s) => s.kind === "version_gap")?.id,
      conditionLabels: sug2.filter((s) => s.kind === "condition_gap").map((s) => s.conditionLabel),
      confoundedCaution: sug2.filter((s) => s.kind === "condition_gap" && s.caution?.includes("단정할 수 없습니다")).length,
    },
    basis: "사용 종료 버전은 반복 불편 제안에서 빠짐 · v2 너무 뜨거움 1건 < 3건 · 특제 반죽은 값이 같아 제외",
  });
  steps.push({
    no: 7,
    name: "전후 비교",
    summary: `v1 ${a.satisfactionMean} → v2 ${b.satisfactionMean} (${cmp.verdict === "better" ? "개선 후가 더 좋음" : cmp.verdict}) · 같은 고객 ${pairs.pairs.length}명 중 ${pairs.improved}명 좋아짐`,
  });

  // ══════════ C. 기존 방식 vs 개선 방식 (같은 자료) ══════════
  /*
    기존 방식 = 이번 개발 이전 시스템. 방문 기록에 제품 버전 칸이 없고,
    반응은 자유 메모(Visit.reaction) 한 칸뿐이다. 그 상태에서 대표님이
    할 수 있는 일을 그대로 흉내 낸다:
      - 버전은 제조일로 짐작한다 (새 버전 제조일 이후 방문 = 새 버전)
      - 불편은 메모에서 낱말로 찾는다 (「뜨겁」 「뜨거」)
  */
  const legacyVersion = (v: Visit) => (v.visitedAt.slice(0, 10) >= v2.madeAt! ? 2 : 1);
  const legacyCorrect = allVisits.filter((v, i) => legacyVersion(v) === truthVersion(ALL_VISITS[i])).length;
  const newCorrect = join2.rows.filter((r) => {
    const no = Number(r.visit.id.slice(-2));
    return r.versionId === (truthVersion(no) === 1 ? v1.id : v2.id);
  }).length;
  check({
    id: "C1", group: "comparison",
    title: "버전 귀속 정확도 — 제조일로 짐작(기존) vs 방문 때 버전 기록(개선)",
    input: "22건 · v2 제조(10.10) 뒤에도 v1 재고를 쓴 방문 2건(21 · 22번)",
    expected: { legacy: "20/22", improved: "22/22" },
    actual: { legacy: `${legacyCorrect}/22`, improved: `${newCorrect}/22` },
    basis: "기존 방식은 재고가 겹친 2건을 v2 로 잘못 넣는다",
  });
  // 귀속 오류가 비교를 얼마나 흐리는가 — 반응 값은 그대로, 버전 연결만 바꾼다
  const legacyJoin = joinReactions(
    allVisits,
    ALL_VISITS.map((n) => ({
      ...testFeedback(n, v2.id),
      productVersionId: legacyVersion(testVisit(n)) === 1 ? v1.id : v2.id,
    })),
    versions,
    T.compare,
  );
  const legacyCmp = compareStats(
    statsForVersion(v1.id, legacyJoin, T.compare),
    statsForVersion(v2.id, legacyJoin, T.compare),
  );
  check({
    id: "C2", group: "comparison",
    title: "귀속 오류가 전후 차이를 흐린다 — 반응 값은 같고 버전 연결만 다르게",
    input: "같은 22건 · 같은 반응 값",
    expected: { legacyDiff: 0.89, improvedDiff: 1.33 },
    actual: { legacyDiff: legacyCmp.satisfactionDiff, improvedDiff: cmp.satisfactionDiff },
    basis: "기존: v1 28/9=3.11 · v2 44/11=4.00 → +0.89 / 개선: 3.00 → 4.33 → +1.33",
  });
  const KEYWORDS = ["뜨겁", "뜨거"];
  const memoHit = (v: Visit) => KEYWORDS.some((k) => (v.reaction ?? "").includes(k));
  let tp = 0, fp = 0, fn = 0;
  let tp2 = 0, fp2 = 0, fn2 = 0;
  for (const v of allVisits) {
    const no = Number(v.id.slice(-2));
    const truth = truthTooHot(no);
    const legacy = memoHit(v);
    const structured = !!join2.rows.find((r) => r.visit.id === v.id)?.feedback?.discomforts.includes("too_hot");
    if (legacy && truth) tp++; else if (legacy && !truth) fp++; else if (!legacy && truth) fn++;
    if (structured && truth) tp2++; else if (structured && !truth) fp2++; else if (!structured && truth) fn2++;
  }
  check({
    id: "C3", group: "comparison",
    title: "「너무 뜨거움」 찾기 — 메모 낱말 검색(기존) vs 불편 칸(개선)",
    input: "실제 「너무 뜨거움」 6건 · 메모 표현 6가지 중 「뜨겁/뜨거」 가 든 것 3가지 · 「뜨거운 차」 메모 1건",
    expected: { legacy: { found: 3, wrong: 1, missed: 3 }, improved: { found: 6, wrong: 0, missed: 0 } },
    actual: { legacy: { found: tp, wrong: fp, missed: fn }, improved: { found: tp2, wrong: fp2, missed: fn2 } },
    basis: "이 표의 메모 문구에서 나온 값이다 — 현장 성과가 아니라, 자유 메모만으로는 표현이 달라지면 놓친다는 것을 보이는 시험",
  });
  check({
    id: "C4", group: "comparison",
    title: "반응 누락을 셀 수 있는가",
    input: "반응을 묻지 않은 방문 2건(6 · 17번)",
    expected: { legacy: "구분 불가 — 빈 메모는 「문제 없음」 과 「안 물어봄」 이 같다", improved: { v1: 1, v2: 1 } },
    actual: {
      legacy: "구분 불가 — 빈 메모는 「문제 없음」 과 「안 물어봄」 이 같다",
      improved: { v1: a.missing.any, v2: b.missing.any },
    },
  });
  check({
    id: "C5", group: "comparison",
    title: "같은 고객의 전후 비교가 가능한가",
    input: "고객 1~5",
    expected: { legacyPairs: 0, improvedPairs: 5 },
    actual: {
      // 기존 방문 기록에는 버전 칸이 없어 고객별로 버전을 나눌 수 없다
      legacyPairs: allVisits.filter((v) => "productVersionId" in v).length,
      improvedPairs: pairs.pairs.length,
    },
  });
  // 핵심기술 보존 — 제품 연구 자료가 있든 없든 우선순위 · 과제가 같아야 한다
  const facts = (visits: Visit[]): CustomerFacts[] =>
    testCustomers.map((c) => ({
      customer: c,
      visits: visits.filter((v) => v.customerId === c.id),
      memberships: [],
    }));
  const rules: CareRuleSettings = DEFAULT_CARE_RULES;
  const before = JSON.stringify({
    tasks: generateDailyBriefing(facts(allVisits), rules, []),
    derived: facts(allVisits).map((f) => deriveCustomer(f, rules)),
  });
  // 반응 · 버전 연결을 다 붙인 뒤에도 방문 기록 자체는 그대로여야 한다
  const visitsAfter = allVisits.map((v) => ({ ...v }));
  void joinReactions(visitsAfter, allFeedback, versions, T.compare);
  const after = JSON.stringify({
    tasks: generateDailyBriefing(facts(visitsAfter), rules, []),
    derived: facts(visitsAfter).map((f) => deriveCustomer(f, rules)),
  });
  check({
    id: "C6", group: "comparison",
    title: "기존 신청기술 보존 — 이용주기 · 우선순위 · 과제가 제품 연구 자료와 무관하게 같다",
    input: "같은 고객 8명 · 방문 22건, 반응 · 버전 연결 전과 후",
    expected: { identical: true, visitsUntouched: true },
    actual: { identical: before === after, visitsUntouched: same(allVisits, visitsAfter) },
  });
  // 업무 처리결과(기존 엔진의 과제) → 그 뒤 반응
  const doneTasks: BriefingTask[] = [
    {
      id: "test-task-1", branchId: TEST_BRANCH, customerId: "test-cus-4", date: "2026-10-18",
      category: "revisit_due", priorityScore: 60, reason: "시험", suggestedAction: "시험",
      status: "done", statusChangedAt: "2026-10-18T10:00:00+09:00",
      outcome: { contactResult: "reserved", revisitPlanned: true },
    },
    {
      id: "test-task-2", branchId: TEST_BRANCH, customerId: "test-cus-6", date: "2026-10-20",
      category: "dormant", priorityScore: 70, reason: "시험", suggestedAction: "시험",
      status: "done", statusChangedAt: "2026-10-20T10:00:00+09:00",
      outcome: { contactResult: "no_answer", revisitPlanned: false },
    },
  ];
  const link = linkOutcomesToReactions(doneTasks, join2);
  check({
    id: "C7", group: "comparison",
    title: "기존 과제 처리결과 → 다시 오심 → 반응 (기존엔 끊겨 있던 고리)",
    input: "고객4 재방문 예약(10.18) · 고객6 부재(10.20)",
    expected: { handled: 2, revisited: 1, withReaction: 1, satisfactionMean: 5, daysToVisit: [2, null] },
    actual: {
      handled: link.handled, revisited: link.revisited, withReaction: link.withReaction,
      satisfactionMean: link.satisfactionMean,
      daysToVisit: link.rows.map((r) => r.daysToVisit ?? null),
    },
    basis: "고객4 다음 방문 10.20(16번, 만족 5) · 고객6 은 10.20 뒤 방문 없음",
  });

  // ══════════ K. 핵심 계산로직 ══════════
  check({
    id: "K1", group: "core",
    title: "30일 재방문 — 판정 전(30일 안 지남)은 「안 오심」 으로 세지 않는다",
    input: "비교일 12.1 · v2 방문 10건 중 19번(11.5) · 20번(11.20)은 아직 30일 전",
    expected: { v1: { eligible: 12, returned: 10, pending: 0, rate: 0.8333 }, v2: { eligible: 8, returned: 2, pending: 2, rate: 0.25 } },
    actual: { v1: a.revisit, v2: b.revisit },
    basis: "v1 안 오심: 5번(34일 뒤) · 21번 / v2 돌아옴: 11→18번 · 13→19번",
  });
  check({
    id: "K2", group: "core",
    title: "판정 기준 경계 — 만족도 표본 4건이면 판단 보류, 5건부터 판정",
    input: "만족도 5점 4건 vs 3점 5건 / 5점 5건 vs 3점 5건",
    expected: ["insufficient", "better"],
    actual: (() => {
      const mk = (n: number, sat: 3 | 5, ver: string, off: number) =>
        Array.from({ length: n }, (_, i) => ({
          v: { ...testVisit(1), id: `test-k2-${ver}-${i}`, customerId: `test-k2-${off + i}` } as Visit,
          f: { visitId: `test-k2-${ver}-${i}`, productVersionId: ver, satisfaction: sat, discomforts: [], recordedAt: "2026-09-05" } as VisitFeedback,
        }));
      const run = (nB: number) => {
        const xs = [...mk(5, 3, "test-ver-1", 0), ...mk(nB, 5, "test-ver-2", 100)];
        const j = joinReactions(xs.map((x) => x.v), xs.map((x) => x.f), [v1, v2], T.compare);
        return compareStats(statsForVersion("test-ver-1", j, T.compare), statsForVersion("test-ver-2", j, T.compare)).verdict;
      };
      return [run(4), run(5)];
    })(),
  });
  check({
    id: "K3", group: "core",
    title: "반복 불편 경계 — 2건은 아님 · 3건이라도 20% 미만이면 아님 · 3건 20% 이상이면 후보",
    input: "반응 10건 중 2건 / 반응 16건 중 3건(18.75%) / 반응 15건 중 3건(20%)",
    expected: [false, false, true],
    actual: [[10, 2], [16, 3], [15, 3]].map(([total, hits]) => {
      const vis = Array.from({ length: total }, (_, i) => ({
        ...testVisit(1),
        id: `test-k3-${total}-${i}`,
        customerId: `test-k3-c${i}`,
        visitedAt: "2026-09-20T11:00:00+09:00",
      }));
      const fb: VisitFeedback[] = vis.map((v, i) => ({
        visitId: v.id, productVersionId: v1.id, satisfaction: 4, discomforts: i < hits ? ["smell"] : [], recordedAt: "2026-09-20",
      }));
      return buildSuggestions({
        products: [testProduct], versions: [v1], join: joinReactions(vis, fb, [v1], T.analyze), asOf: T.analyze, followups: [],
      }).some((s) => s.kind === "repeat_discomfort");
    }),
  });
  check({
    id: "K4", group: "core",
    title: "엇갈림 판정 — 만족도는 올랐는데 불편도 늘면 「엇갈림」",
    input: "개선 전 만족 3점 5건·불편 0 / 개선 후 만족 4점 5건·불편 5건",
    expected: "mixed",
    actual: (() => {
      const mk = (ver: string, sat: 3 | 4, dis: boolean, off: number) =>
        Array.from({ length: 5 }, (_, i) => ({
          v: { ...testVisit(1), id: `test-k4-${ver}-${i}`, customerId: `test-k4-${off + i}` } as Visit,
          f: { visitId: `test-k4-${ver}-${i}`, productVersionId: ver, satisfaction: sat, discomforts: dis ? ["heavy"] : [], recordedAt: "2026-09-05" } as VisitFeedback,
        }));
      const xs = [...mk("test-ver-1", 3, false, 0), ...mk("test-ver-2", 4, true, 100)];
      const j = joinReactions(xs.map((x) => x.v), xs.map((x) => x.f), [v1, v2], T.compare);
      return compareStats(statsForVersion("test-ver-1", j, T.compare), statsForVersion("test-ver-2", j, T.compare)).verdict;
    })(),
  });
  check({
    id: "K5", group: "core",
    title: "같은 날 두 번 오신 것은 「다시 오심」 이 아니다",
    input: "같은 고객 · 같은 날 오전/오후 두 건 · 그 뒤 방문 없음 · 60일 경과",
    expected: { returned: 0, eligible: 2 },
    actual: (() => {
      const vs: Visit[] = [
        { ...testVisit(1), id: "test-k5-1", customerId: "test-k5", visitedAt: "2026-09-01T10:00:00+09:00" },
        { ...testVisit(1), id: "test-k5-2", customerId: "test-k5", visitedAt: "2026-09-01T16:00:00+09:00" },
      ];
      const j = joinReactions(vs, [], [], "2026-11-01");
      const s = summarize(j.rows, j.rows, "2026-11-01");
      return { returned: s.revisit.returned, eligible: s.revisit.eligible };
    })(),
  });

  // ══════════ E. 예외상황 ══════════
  check({
    id: "E1", group: "exception",
    title: "제품도 반응도 하나 없는 첫날 — 멈추지 않고 빈 결과",
    input: "버전 0 · 방문 0 · 반응 0",
    expected: { suggestions: 0, visits: 0, mean: null },
    actual: (() => {
      const j = joinReactions([], [], [], T.compare);
      const s = summarize(j.rows, j.rows, T.compare);
      return {
        suggestions: buildSuggestions({ products: [], versions: [], join: j, asOf: T.compare, followups: [] }).length,
        visits: s.visits,
        mean: s.satisfactionMean ?? null,
      };
    })(),
  });
  check({
    id: "E2", group: "exception",
    title: "지워진 방문에 남은 반응 — 계산에서 빼고 따로 센다 (되돌리기를 위해 지우지 않음)",
    input: "반응 2건 중 1건의 방문이 삭제됨",
    expected: { rows: 1, orphan: 1 },
    actual: (() => {
      const j = joinReactions([testVisit(1)], [testFeedback(1, v2.id), testFeedback(2, v2.id)], [v1], T.compare);
      return { rows: j.rows.length, orphan: j.orphanFeedback };
    })(),
  });
  check({
    id: "E3", group: "exception",
    title: "등록되지 않은 버전을 가리키는 반응 — 버전 「모름」 으로 두고 센다",
    input: "반응의 버전 id = 'test-ver-없음'",
    expected: { versionId: null, unknown: 1 },
    actual: (() => {
      const j = joinReactions([testVisit(1)], [{ ...testFeedback(1, v2.id), productVersionId: "test-ver-없음" }], [v1], T.compare);
      return { versionId: j.rows[0].versionId ?? null, unknown: j.unknownVersion };
    })(),
  });
  check({
    id: "E4", group: "exception",
    title: "범위 밖 값(만족도 7 · 온열감 0)은 평균에 넣지 않고 누락으로 센다",
    input: "만족도 7 · 온열감 0 · 모르는 불편 코드 'bad'",
    expected: { rated: 0, warmthRated: 0, discomforts: 0, missingSatisfaction: 1 },
    actual: (() => {
      const bad = { ...testFeedback(1, v2.id), satisfaction: 7, warmth: 0, discomforts: ["bad"] } as unknown as VisitFeedback;
      const j = joinReactions([testVisit(1)], [bad], [v1], T.compare);
      const s = statsForVersion(v1.id, j, T.compare);
      return { rated: s.rated, warmthRated: s.warmthRated, discomforts: s.discomfortVisits, missingSatisfaction: s.missing.satisfaction };
    })(),
  });
  check({
    id: "E5", group: "exception",
    title: "상담 기록 · 앞날짜 방문은 제품 반응 계산에서 뺀다",
    input: "상담 1건(반응 있음) · 비교일 뒤 날짜의 방문 1건",
    expected: { rows: 0, future: 1 },
    actual: (() => {
      const consult: Visit = { ...testVisit(1), type: "consult" };
      const future: Visit = { ...testVisit(2), visitedAt: "2027-01-05T11:00:00+09:00" };
      const j = joinReactions([consult, future], [testFeedback(1, v2.id), testFeedback(2, v2.id)], [v1], T.compare);
      return { rows: j.rows.length, future: j.futureVisits };
    })(),
  });
  check({
    id: "E6", group: "exception",
    title: "같은 방문에 반응이 두 번 적히면 나중 것을 쓴다",
    input: "1번 방문 — 12:00 만족 3, 13:00 만족 5",
    expected: { satisfaction: 5, duplicate: 1 },
    actual: (() => {
      const f1 = { ...testFeedback(1, v2.id), satisfaction: 3 as const, recordedAt: "2026-09-05T12:00:00+09:00" };
      const f2 = { ...testFeedback(1, v2.id), satisfaction: 5 as const, recordedAt: "2026-09-05T13:00:00+09:00" };
      const j = joinReactions([testVisit(1)], [f2, f1], [v1], T.compare);
      return { satisfaction: j.rows[0].feedback?.satisfaction, duplicate: j.duplicateFeedback };
    })(),
  });
  check({
    id: "E7", group: "exception",
    title: "반응이 0건인 새 버전과 비교 — 판단 보류",
    input: "v1(반응 11건) vs 방문 0건인 v3",
    expected: { verdict: "insufficient", reason: "만족도 표본 개선 전 11건 · 개선 후 0건 — 각각 5건 이상이어야 판정합니다" },
    actual: (() => {
      const c = compareStats(a, statsForVersion("test-ver-3", join2, T.compare));
      return { verdict: c.verdict, reason: c.reasons[0] };
    })(),
  });
  check({
    id: "E8", group: "exception",
    title: "깨진 저장 자료를 읽어도 멈추지 않는다",
    input: "versions 에 id 없는 줄 · feedback 이 문자열 · decisions 가 null",
    expected: { versions: 1, feedback: 0, decisions: 0, products: 0 },
    actual: (() => {
      const r = sanitizeRnd({
        versions: [{ label: "x" }, { ...v1, ingredients: [{ label: "쑥", value: "많이" }] }],
        feedback: "x",
        decisions: null,
        products: [{}],
      });
      return { versions: r.versions.length, feedback: r.feedback.length, decisions: r.decisions.length, products: r.products.length };
    })(),
  });
  check({
    id: "E9", group: "exception",
    title: "이미 후속 업무가 만들어진 방문으로는 다시 제안하지 않는다",
    input: "④단계와 같은 자료 + 그때 만든 후속 업무 2건",
    expected: false,
    actual: buildSuggestions({
      products: [testProduct], versions: [v1], join: join1, asOf: T.analyze, followups,
    }).some((s) => s.kind === "customer_followup"),
  });
  const allTexts = [...sug1, ...sug2].flatMap((s: RndSuggestion) => [s.title, ...s.reasons, s.action, s.caution ?? "", ...(s.items ?? []).map((i) => i.reason)]);
  check({
    id: "E10", group: "exception",
    title: "모든 제안 문장에 의학적 판단 표현이 없다",
    input: `제안 문장 ${allTexts.length}줄 · 금지어 ${["치료", "진단", "효능", "…"].join(" ")}`,
    expected: [],
    actual: allTexts.flatMap(medicalTermsIn),
  });
  check({
    id: "E11", group: "exception",
    title: "시험용 가상 데이터는 표시가 붙어 있고 실행해도 같은 결과 (실제 자료와 분리)",
    input: "시험 자료의 모든 id · 두 번 실행",
    expected: { allPrefixed: true },
    actual: {
      allPrefixed: [
        ...testCustomers.map((c) => c.id),
        ...allVisits.map((v) => v.id),
        ...versions.map((v) => v.id),
        testProduct.id,
        TEST_BRANCH,
      ].every((id) => id.startsWith(TEST_PREFIX)),
    },
  });

  const passed = records.filter((r) => r.pass).length;
  return {
    module: RND_MODULE,
    runAt,
    dataset: {
      label: TEST_LABEL,
      customers: testCustomers.length,
      visits: ALL_VISITS.length,
      versions: 2,
      idPrefix: TEST_PREFIX,
    },
    steps,
    records,
    passed,
    failed: records.length - passed,
  };
}

/** 보고서 → 사람이 읽는 표 (Markdown) */
export function reportMarkdown(r: VerificationReport): string {
  const esc = (v: unknown) =>
    (typeof v === "string" ? v : JSON.stringify(v)).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const lines: string[] = [
    `# 제품 연구 연계 ${r.module.version} — 독립 검증 결과`,
    "",
    `- 실행 시각: ${r.runAt}`,
    `- 모듈: ${r.module.name} ${r.module.version} (개발 시작 ${r.module.since})`,
    `- 자료: **${r.dataset.label}** — 고객 ${r.dataset.customers}명 · 방문 ${r.dataset.visits}건 · 버전 ${r.dataset.versions}개 · id 접두어 \`${r.dataset.idPrefix}\``,
    `- 결과: **${r.passed}건 통과 / ${r.failed}건 실패** (총 ${r.records.length}건)`,
    "",
    "> 이 숫자들은 시험용 가상 데이터로 「계산이 맞게 되는가」 를 확인한 것이다. 매장 성과가 아니다.",
    "",
    "## 시나리오 흐름",
    "",
    "| 단계 | 이름 | 실제로 일어난 일 |",
    "|---|---|---|",
    ...r.steps.map((s) => `| ${s.no} | ${s.name} | ${esc(s.summary)} |`),
    "",
  ];
  for (const g of Object.keys(CHECK_GROUP_LABELS) as CheckGroup[]) {
    const rows = r.records.filter((x) => x.group === g);
    if (!rows.length) continue;
    lines.push(`## ${CHECK_GROUP_LABELS[g]}`, "", "| ID | 시험 | 입력값 | 예상값 | 실제값 | 결과 | 계산 근거 |", "|---|---|---|---|---|---|---|");
    for (const x of rows)
      lines.push(
        `| ${x.id} | ${esc(x.title)} | ${esc(x.input)} | ${esc(x.expected)} | ${esc(x.actual)} | ${x.pass ? "PASS" : "**FAIL**"} | ${esc(x.basis ?? "")} |`,
      );
    lines.push("");
  }
  return lines.join("\n");
}
