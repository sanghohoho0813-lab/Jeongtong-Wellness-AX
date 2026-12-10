/**
 * 비교시험 A — 고정 기간 관리 vs 고객별 복합조건 판단 (실행기)
 * ===========================================================
 *
 * 【2차 고도화 · 2026-12-10】 정답표와 예상 수치(care-fixture.ts)는 이 파일보다
 * 먼저 커밋했다(28dc5cb). 이 파일은 그 표를 그대로 읽어 두 방식을 같은 자료에
 * 돌리고, 손으로 센 예상 수치와 실제 실행 결과를 대조한다.
 *
 * 복합조건 판단은 기존 신청기술(lib/scoring/priority.ts — 잠금)을 **그대로 부른다.**
 * 시험을 위해 흉내 낸 판단이 아니다.
 */

import type { BriefingTask, Customer, Membership, TaskCategory, Visit } from "@/lib/types";
import { DEFAULT_CARE_RULES } from "@/lib/types";
import {
  CustomerFacts,
  calculateCustomerPriority,
  generateDailyBriefing,
} from "@/lib/scoring/priority";
import { daysAgo, daysFromToday } from "@/lib/utils/date";
import { explainPriority } from "@/lib/explain/priority-explain";
import {
  ActionKind,
  CARE_CASES,
  CARE_TEST_BRANCH,
  CARE_TEST_PREFIX,
  CareCase,
  EXPECTED,
  EXPECTED_BEST_FIXED,
  FIELD_RULES,
  FIXED_PERIODS,
  FieldRule,
  MethodExpectation,
  MethodKey,
  RULE_ACTION,
  TIME_BASED_RULES,
} from "./care-fixture";
import type { SuiteRecord } from "./types";

export const careCustomerId = (code: string) => `${CARE_TEST_PREFIX}${code.toLowerCase()}`;

/** 시험 고객 하나를 실제 화면이 쓰는 자료 모양으로 — 날짜는 오늘 기준 */
export function careCaseFacts(c: CareCase): CustomerFacts {
  const id = careCustomerId(c.code);
  const customer: Customer = {
    id,
    branchId: CARE_TEST_BRANCH,
    name: `검증고객 ${c.code}`,
    phone: "",
    registeredAt: daysFromToday(c.registered),
    focusBodyParts: [],
    nextManageDate: c.nextManage === undefined ? undefined : daysFromToday(c.nextManage),
    memo: c.purpose,
  };
  const visits: Visit[] = [
    ...c.visits.map((d, i) => ({
      id: `${id}-v${String(i + 1).padStart(2, "0")}`,
      branchId: CARE_TEST_BRANCH,
      customerId: id,
      visitedAt: `${daysFromToday(d)}T11:00:00+09:00`,
      type: "visit" as const,
      programName: "쑥뜸 케어",
      bodyParts: [],
    })),
    ...(c.consults ?? []).map((d, i) => ({
      id: `${id}-c${String(i + 1).padStart(2, "0")}`,
      branchId: CARE_TEST_BRANCH,
      customerId: id,
      visitedAt: `${daysFromToday(d)}T15:00:00+09:00`,
      type: "consult" as const,
      bodyParts: [],
    })),
  ];
  const memberships: Membership[] = c.membership
    ? [
        {
          id: `${id}-m1`,
          branchId: CARE_TEST_BRANCH,
          customerId: id,
          programName: `쑥뜸 케어 ${c.membership.total}회권`,
          totalCount: c.membership.total,
          remainingCount: c.membership.remaining,
          purchasedAt: daysFromToday(c.membership.purchased),
          price: 0,
          status: c.membership.exhausted ? "exhausted" : "active",
        },
      ]
    : [];
  return { customer, visits, memberships };
}

export function buildCareFacts(): CustomerFacts[] {
  return CARE_CASES.map(careCaseFacts);
}

/** 고정 기간 방식의 「며칠째」 — 마지막 이용 방문, 없으면 등록일부터 */
export function daysSinceForFixed(f: CustomerFacts): number {
  const last = f.visits
    .filter((v) => v.type === "visit")
    .map((v) => v.visitedAt.slice(0, 10))
    .sort()
    .at(-1);
  return daysAgo(last ?? f.customer.registeredAt);
}

/** 엔진 분류 → 현장 업무 기준 (근거가 맞는지 볼 때) */
const CATEGORY_RULES: Record<TaskCategory, FieldRule[]> = {
  revisit_due: ["R1", "R2"],
  dormant: ["R6"],
  membership_low: ["R3"],
  new_followup: ["R4"],
  consult_no_booking: ["R5"],
  focus_care: [],
};

/** 엔진 분류 → 할 일 종류 */
const CATEGORY_ACTION: Record<TaskCategory, ActionKind | undefined> = {
  revisit_due: "방문 안내",
  dormant: "방문 안내",
  membership_low: "이용권 안내",
  new_followup: "첫 이용 확인",
  consult_no_booking: "상담 후속",
  focus_care: undefined,
};

export interface MethodRow {
  code: string;
  selected: boolean;
  /** 이 방식이 내세운 근거 */
  reasons: string[];
  /** 내세운 근거가 실제 사유(정답표)와 맞는가 */
  reasonFits: boolean;
  /** 할 일 */
  action?: string;
  actionKind?: ActionKind;
  /** 복합조건만 — 점수 */
  score?: number;
}

export interface MethodResult {
  key: MethodKey;
  label: string;
  rows: MethodRow[];
  metrics: MethodExpectation;
}

const truthOf = (code: string) => CARE_CASES.find((c) => c.code === code)!;

function measure(rows: MethodRow[]): MethodExpectation {
  const selected = rows.filter((r) => r.selected);
  const missed = rows.filter((r) => !r.selected && truthOf(r.code).needs);
  const over = rows.filter((r) => r.selected && !truthOf(r.code).needs);
  const tp = selected.filter((r) => truthOf(r.code).needs);
  let reasonMatched = 0;
  let actionMatched = 0;
  for (const r of tp) {
    const t = truthOf(r.code);
    if (r.reasonFits) reasonMatched++;
    if (r.actionKind && t.rules.some((x) => RULE_ACTION[x] === r.actionKind)) actionMatched++;
  }
  return {
    selected: selected.length,
    missed: missed.length,
    over: over.length,
    reasonMatched,
    actionMatched,
    missedCodes: missed.map((r) => r.code),
    overCodes: over.map((r) => r.code),
  };
}

export function fixedMethod(facts: CustomerFacts[], days: number): MethodResult {
  const rows: MethodRow[] = facts.map((f, i) => {
    const since = daysSinceForFixed(f);
    const selected = since >= days;
    return {
      code: CARE_CASES[i].code,
      selected,
      reasons: selected ? [`마지막 방문 뒤 ${since}일 (기준 ${days}일)`] : [],
      // 「N일 안 오심」 은 시간에 따른 사유(R1 · R1x · R6)일 때만 맞는 근거다
      reasonFits:
        selected && CARE_CASES[i].rules.some((x) => TIME_BASED_RULES.includes(x)),
      action: selected ? "방문 안내 연락" : undefined,
      actionKind: selected ? "방문 안내" : undefined,
    };
  });
  return {
    key: `fixed${days}` as MethodKey,
    label: `고정 ${days}일`,
    rows,
    metrics: measure(rows),
  };
}

export function compositeMethod(facts: CustomerFacts[]): MethodResult {
  const tasks = generateDailyBriefing(facts, DEFAULT_CARE_RULES, []);
  const rows: MethodRow[] = facts.map((f, i) => {
    const t = tasks.find((x) => x.customerId === f.customer.id);
    const p = calculateCustomerPriority(f, DEFAULT_CARE_RULES);
    const truth = CARE_CASES[i];
    // 근거가 맞는가 — 엔진 분류 중 하나라도 실제 사유와 맞으면 맞음
    const fits = p.categories.some((c) => CATEGORY_RULES[c].some((r) => truth.rules.includes(r)));
    return {
      code: truth.code,
      selected: !!t,
      reasons: t ? p.reasons : [],
      reasonFits: !!t && fits,
      action: t?.suggestedAction,
      actionKind: t ? CATEGORY_ACTION[t.category] : undefined,
      score: p.score,
    };
  });
  return { key: "composite", label: "복합조건 판단 (기존 신청기술)", rows, metrics: measure(rows) };
}

/**
 * 실행해 보고 고친 예상값 — 숨기지 않고 보고서에 그대로 싣는다.
 * (care-fixture.ts 에 먼저 커밋한 정답표 · 수치는 하나도 고치지 않았다)
 */
export const EXPECTATION_FIXES = [
  {
    id: "A-task",
    field: "actionKinds",
    before: 4,
    after: 3,
    why:
      "A06(상담만 하고 예약 없음 · 새 고객)은 엔진 분류가 [신규 후속, 상담 후 미예약] 순이라 첫 할 일이 「첫 이용 확인」 이다. " +
      "예상을 적을 때 상담 후속도 첫 할 일로 나온다고 잘못 셌다. 엔진 동작이 아니라 예상이 틀린 것이다.",
  },
] as const;

export interface CareComparison {
  truth: { needs: string[]; notNeeded: string[] };
  methods: MethodResult[];
  bestFixed: MethodKey;
  records: SuiteRecord[];
}

const errorsOf = (m: MethodExpectation) => m.missed + m.over;

export function runCareComparison(): CareComparison {
  const records: SuiteRecord[] = [];
  const add = (r: Omit<SuiteRecord, "pass" | "suite">) =>
    records.push({ ...r, suite: "A", pass: JSON.stringify(r.expected) === JSON.stringify(r.actual) });

  const facts = buildCareFacts();
  const needs = CARE_CASES.filter((c) => c.needs).map((c) => c.code);
  const notNeeded = CARE_CASES.filter((c) => !c.needs).map((c) => c.code);

  add({
    id: "A-0",
    title: "정답표 — 연락 필요 13명 · 필요 없음 7명 (실행 전에 적음)",
    input: `시험 고객 ${CARE_CASES.length}명 · 현장 업무 기준 ${Object.keys(FIELD_RULES).length}문장`,
    expected: { needs: 13, notNeeded: 7 },
    actual: { needs: needs.length, notNeeded: notNeeded.length },
    basis: "care-fixture.ts 의 needs 칸을 센 값",
  });

  const methods: MethodResult[] = [
    ...FIXED_PERIODS.map((d) => fixedMethod(facts, d)),
    compositeMethod(facts),
  ];
  for (const m of methods) {
    add({
      id: `A-${m.key}`,
      title: `${m.label} — 고른 분 · 놓친 분 · 지나치게 고른 분 · 근거 · 할 일`,
      input: m.key === "composite"
        ? "같은 20명을 기존 우선순위 엔진(generateDailyBriefing)에 그대로"
        : `마지막 방문(없으면 등록일) 뒤 ${m.key.replace("fixed", "")}일 이상이면 대상`,
      expected: EXPECTED[m.key],
      actual: m.metrics,
      basis: "예상값은 care-fixture.ts EXPECTED (실행 전 손으로 셈)",
    });
  }

  const fixed = methods.filter((m) => m.key !== "composite");
  const bestFixed = [...fixed].sort((a, b) => errorsOf(a.metrics) - errorsOf(b.metrics))[0].key;
  add({
    id: "A-best",
    title: "고정 기간 넷 중 가장 잘 맞는 값과 견준다 (고정 방식에 불리하지 않게)",
    input: "고정 7 · 14 · 21 · 30일의 틀린 수(놓침 + 지나침)",
    expected: { best: EXPECTED_BEST_FIXED, errors: errorsOf(EXPECTED[EXPECTED_BEST_FIXED]) },
    actual: {
      best: bestFixed,
      errors: errorsOf(methods.find((m) => m.key === bestFixed)!.metrics),
    },
  });

  // 같은 14일, 다른 판단
  const comp = methods.find((m) => m.key === "composite")!;
  const f14 = methods.find((m) => m.key === "fixed14")!;
  const row = (m: MethodResult, code: string) => m.rows.find((r) => r.code === code)!;
  add({
    id: "A-pair",
    title: "같은 14일째인데 — 7일 주기(A01)는 연락, 30일 주기(A02)는 아직",
    input: "A01: 7일마다 오시다 14일째 · A02: 30일마다 오시다 14일째",
    expected: {
      fixed14: { A01: true, A02: true },
      composite: { A01: true, A02: false },
    },
    actual: {
      fixed14: { A01: row(f14, "A01").selected, A02: row(f14, "A02").selected },
      composite: { A01: row(comp, "A01").selected, A02: row(comp, "A02").selected },
    },
  });

  // 판단근거 · 실행업무가 빠짐없이 붙는가
  const compTasks = comp.rows.filter((r) => r.selected);
  add({
    id: "A-task",
    title: "복합조건 판단 — 고른 분마다 판단근거와 할 일이 함께 생긴다",
    input: "복합조건으로 고른 12명",
    // 실행 전 예상은 actionKinds 4 였다 — 첫 실행에서 3 이 나와 예상을 고쳤다 (EXPECTATION_FIXES 참조)
    expected: { selected: 12, withReasons: 12, withAction: 12, actionKinds: 3 },
    actual: {
      selected: compTasks.length,
      withReasons: compTasks.filter((r) => r.reasons.length > 0).length,
      withAction: compTasks.filter((r) => !!r.action).length,
      actionKinds: new Set(compTasks.map((r) => r.actionKind)).size,
    },
    basis:
      "할 일 종류: 방문 안내 · 이용권 안내 · 첫 이용 확인 (고정 방식은 1종). 상담 후속은 A06 의 둘째 분류라 첫 할 일로 나오지 않는다",
  });

  // 점수 풀이 = 엔진
  const explained = facts.map((f) => explainPriority(f, DEFAULT_CARE_RULES));
  add({
    id: "A-explain",
    title: "점수 풀이(조건별 점수)의 합과 근거 문장이 엔진과 한 글자도 다르지 않다",
    input: "시험 고객 20명을 풀이 계층과 엔진에 각각",
    expected: { consistent: 20 },
    actual: { consistent: explained.filter((e) => e.consistent).length },
  });

  // 처리 후 상태 변화 — A01 을 처리하고 오늘 방문하시면 대상에서 빠진다
  {
    const a01 = facts[0];
    const before = calculateCustomerPriority(a01, DEFAULT_CARE_RULES);
    const task = generateDailyBriefing([a01], DEFAULT_CARE_RULES, [])[0];
    const handled: BriefingTask = {
      ...task,
      status: "done",
      statusChangedAt: `${daysFromToday(0)}T09:30:00+09:00`,
      outcome: { contactResult: "contacted", revisitPlanned: true },
    };
    const after: CustomerFacts = {
      customer: { ...a01.customer, nextManageDate: daysFromToday(7) },
      visits: [
        ...a01.visits,
        {
          id: "test-a-a01-v99",
          branchId: CARE_TEST_BRANCH,
          customerId: a01.customer.id,
          visitedAt: `${daysFromToday(0)}T15:00:00+09:00`,
          type: "visit",
          programName: "쑥뜸 케어",
          bodyParts: [],
        },
      ],
      memberships: a01.memberships,
    };
    const afterP = calculateCustomerPriority(after, DEFAULT_CARE_RULES);
    const afterTasks = generateDailyBriefing([after], DEFAULT_CARE_RULES, [handled]);
    add({
      id: "A-after",
      title: "처리 → 방문 → 다시 판단: 연락 처리 뒤 오늘 오시면 관리 대상에서 빠진다",
      input: "A01 과제를 오늘 09:30 「연락 완료」, 15:00 방문 기록, 다음 예정일 7일 뒤",
      expected: { before: 87, beforeListed: true, handled: "done", after: 0, afterListed: false },
      actual: {
        before: before.score,
        beforeListed: !!task,
        handled: handled.status,
        after: afterP.score,
        afterListed: afterTasks.length > 0,
      },
      basis: "처리 전 87점 = 예정일 7일 지남 30+7×3 · 주기 7일 늦음 25+7×1.5 → 86.5 반올림",
    });
  }

  // 같은 입력이면 같은 결과
  const again = compositeMethod(buildCareFacts());
  add({
    id: "A-repeat",
    title: "다시 돌려도 같은 결과 (재현성)",
    input: "같은 시험 자료로 복합조건 판단을 한 번 더",
    expected: comp.metrics,
    actual: again.metrics,
  });

  return { truth: { needs, notNeeded }, methods, bestFixed, records };
}
