/**
 * 관리 우선순위 풀이 — 「왜 이 점수인가」 를 조건별로 펼친다
 * ==========================================================
 *
 * 【2차 고도화 · 2026-12-10 · 설명 계층】
 *
 * 우선순위 점수 엔진(lib/scoring/priority.ts — 기존 신청기술, 잠금)은 점수 하나와
 * 근거 문장 목록만 돌려준다. 화면에서 「방문주기 초과로 +35점, 예정일 경과로 +51점」
 * 처럼 **조건마다 몇 점이 붙었는지** 보여 주려면 그 내역이 필요하다.
 *
 * 엔진을 고치지 않는다. 대신 엔진과 같은 규칙으로 조건마다 점수를 다시 펼치고,
 *   - 조건 점수의 합(100점 상한 · 반올림)이 엔진 점수와 같은지
 *   - 조건마다 만든 근거 문장이 엔진 근거 문장과 글자까지 같은지
 * 를 매번 대조한다(consistent). 다르면 화면은 풀이를 버리고 엔진 근거만 보인다.
 * 단위 시험(priority-explain.test.ts)이 견본 고객 · 시험 고객 · 무작위 고객 수백 명으로
 * 둘이 같은지 묶어 두었다 — 엔진 가중치가 바뀌면 시험이 먼저 깨진다.
 *
 * 화면이 쓰는 네 칸
 *   ① 입력된 자료   inputs   — 마지막 방문 · 평소 주기 · 예정일 · 이용권 · 등록일 · 상담
 *   ② 판단 기준     checks   — 일곱 조건 각각 「해당 / 해당 없음」 과 그 이유
 *   ③ 판단 결과     score · factors — 해당한 조건과 점수
 *   ④ 후속 행동     action   — 엔진이 만든 할 일 문장 (generateDailyBriefing 그대로)
 */

import type { CareRuleSettings, Membership, TaskCategory } from "@/lib/types";
import {
  CustomerFacts,
  calcAvgCycleDays,
  calculateCustomerPriority,
  generateDailyBriefing,
} from "@/lib/scoring/priority";
import { daysAgo, diffDays, todayISO } from "@/lib/utils/date";

/**
 * 엔진(priority.ts WEIGHTS)과 같은 값. 엔진 쪽 상수는 내보내지 않으므로 여기 적고,
 * 시험이 「합계 = 엔진 점수」 로 묶는다.
 */
export const EXPLAIN_WEIGHTS = {
  revisitDue: 30,
  revisitOverdue: 3,
  cycleOver: 25,
  cycleOverPerDay: 1.5,
  cycleOverMax: 15,
  dormant: 40,
  membershipLow: 28,
  membershipEmpty: 35,
  newFollowup: 32,
  consultNoBooking: 30,
  loyalBonus: 8,
  loyalVisits: 10,
  consultWithinDays: 21,
  exhaustedWithinDays: 120,
  maxScore: 100,
} as const;

export type FactorKey =
  | "schedule"
  | "dormant"
  | "cycle"
  | "membership"
  | "new"
  | "consult"
  | "loyal";

export interface ExplainCheck {
  key: FactorKey;
  /** 쉬운 말 조건 이름 */
  label: string;
  /** 이 조건에 해당하는가 */
  met: boolean;
  /** 이 고객의 값과 기준을 한 줄로 — 해당하든 아니든 적는다 */
  detail: string;
  /** 판단 기준 (매장 설정값을 넣은 문장) */
  rule: string;
  /** 붙은 점수 (해당 없음 0) — 반올림 전 값 */
  points: number;
  /** 엔진 근거 문장 (해당할 때만) */
  reason?: string;
  /** 이 조건이 뜻하는 것 */
  meaning: string;
}

export interface ExplainInputs {
  lastVisitDate?: string;
  sinceLast?: number;
  visitCount: number;
  /** 방문 기록으로 계산한 평소 주기 (2회 미만이면 없음) */
  cycleDays?: number;
  defaultCycleDays: number;
  nextManageDate?: string;
  /** 예정일까지 남은 날 (지났으면 음수) */
  nextManageIn?: number;
  membership?: { name: string; remaining: number; total: number };
  exhausted?: { name: string; purchasedDaysAgo: number };
  registeredDays: number;
  lastConsultDaysAgo?: number;
  /** 마지막 기록이 상담인가 */
  lastIsConsult: boolean;
}

export interface PriorityExplanation {
  inputs: ExplainInputs;
  checks: ExplainCheck[];
  /** 해당한 조건만, 점수 큰 순 */
  factors: ExplainCheck[];
  /** 상한 적용 전 합 */
  rawTotal: number;
  /** 엔진과 같은 최종 점수 (100 상한 · 반올림) */
  score: number;
  capped: boolean;
  /** 엔진 점수 */
  engineScore: number;
  engineReasons: string[];
  categories: TaskCategory[];
  /** 풀이 = 엔진 (점수 · 근거 문장 모두) */
  consistent: boolean;
  /** 엔진이 만든 할 일 (관리 대상일 때) */
  action?: string;
}

const pick = (ms: Membership[]) => {
  const active = ms.filter((m) => m.status === "active");
  return {
    active,
    low: (rules: CareRuleSettings) =>
      active.find((m) => m.remainingCount > 0 && m.remainingCount <= rules.membershipLowCount),
    exhausted: ms.find(
      (m) => m.status === "exhausted" && daysAgo(m.purchasedAt) <= EXPLAIN_WEIGHTS.exhaustedWithinDays,
    ),
  };
};

export function explainPriority(
  facts: CustomerFacts,
  rules: CareRuleSettings,
): PriorityExplanation {
  const W = EXPLAIN_WEIGHTS;
  const { customer, visits, memberships } = facts;
  const real = visits.filter((v) => v.type === "visit");
  const visitCount = real.length;
  const sorted = [...visits].sort((a, b) => b.visitedAt.localeCompare(a.visitedAt));
  const lastVisit = sorted.find((v) => v.type === "visit");
  const lastAny = sorted[0];
  const lastVisitDate = lastVisit?.visitedAt.slice(0, 10);
  const cycleDays = calcAvgCycleDays(visits);
  const usedCycle = cycleDays ?? rules.defaultCycleDays;
  const sinceLast = lastVisitDate ? daysAgo(lastVisitDate) : undefined;
  const registeredDays = daysAgo(customer.registeredAt);
  const ms = pick(memberships);
  const low = ms.low(rules);
  const lastConsult = sorted.find((v) => v.type === "consult");

  const inputs: ExplainInputs = {
    lastVisitDate,
    sinceLast,
    visitCount,
    cycleDays,
    defaultCycleDays: rules.defaultCycleDays,
    nextManageDate: customer.nextManageDate,
    nextManageIn: customer.nextManageDate
      ? diffDays(customer.nextManageDate, todayISO())
      : undefined,
    membership: ms.active[0]
      ? {
          name: (low ?? ms.active[0]).programName,
          remaining: (low ?? ms.active[0]).remainingCount,
          total: (low ?? ms.active[0]).totalCount,
        }
      : undefined,
    exhausted:
      ms.exhausted && ms.active.length === 0
        ? { name: ms.exhausted.programName, purchasedDaysAgo: daysAgo(ms.exhausted.purchasedAt) }
        : undefined,
    registeredDays,
    lastConsultDaysAgo: lastConsult ? daysAgo(lastConsult.visitedAt) : undefined,
    lastIsConsult: lastAny?.type === "consult",
  };

  const checks: ExplainCheck[] = [];
  let pre = 0; // 단골 가산 전 합 — 엔진도 「관리 대상일 때만」 가산한다

  // 1. 다음 관리 예정일
  {
    const nd = customer.nextManageDate;
    const overdue = nd ? -diffDays(nd, todayISO()) : undefined;
    const met = overdue !== undefined && overdue >= -rules.revisitWindowDays;
    const points = met ? W.revisitDue + Math.max(0, overdue!) * W.revisitOverdue : 0;
    const reason = met
      ? overdue! > 0
        ? `다음 관리 예정일이 ${overdue}일 지남`
        : overdue === 0
          ? "오늘이 다음 관리 예정일"
          : `${-overdue!}일 후 관리 예정일`
      : undefined;
    checks.push({
      key: "schedule",
      label: "잡아 둔 관리 예정일",
      met,
      points,
      reason,
      detail: !nd
        ? "잡힌 예정일 없음"
        : overdue! > 0
          ? `예정일이 ${overdue}일 지남`
          : overdue === 0
            ? "예정일이 오늘"
            : `예정일까지 ${-overdue!}일 남음`,
      rule: `예정일 ${rules.revisitWindowDays}일 전부터 +${W.revisitDue}점, 지난 날마다 +${W.revisitOverdue}점`,
      meaning: "직원이 잡아 둔 날을 놓치지 않게 합니다",
    });
    pre += points;
  }

  // 2. 장기 미방문 / 3. 평소 주기 초과 — 엔진처럼 둘 중 하나만
  const dormantMet = sinceLast !== undefined && sinceLast >= rules.dormantDays;
  {
    const points = dormantMet ? W.dormant : 0;
    checks.push({
      key: "dormant",
      label: "오래 안 오심",
      met: dormantMet,
      points,
      reason: dormantMet ? `마지막 방문 후 ${sinceLast}일 경과 (장기 미방문)` : undefined,
      detail:
        sinceLast === undefined
          ? "아직 방문 기록 없음"
          : `마지막 방문 ${sinceLast}일 전`,
      rule: `마지막 방문 뒤 ${rules.dormantDays}일 이상이면 +${W.dormant}점`,
      meaning: "발길이 끊기기 직전인 분을 먼저 챙깁니다",
    });
    pre += points;
  }
  {
    const eligible = !dormantMet && sinceLast !== undefined && visitCount >= 2;
    const met = eligible && sinceLast! > usedCycle;
    const over = met ? sinceLast! - usedCycle : 0;
    const points = met ? W.cycleOver + Math.min(over * W.cycleOverPerDay, W.cycleOverMax) : 0;
    checks.push({
      key: "cycle",
      label: "평소 주기보다 늦어짐",
      met,
      points,
      reason: met ? `평균 방문주기(${usedCycle}일)보다 ${over}일 초과` : undefined,
      detail:
        sinceLast === undefined
          ? "방문 기록이 없어 주기를 볼 수 없음"
          : visitCount < 2
            ? "방문 1회라 평소 주기를 아직 모름"
            : dormantMet
              ? `평소 ${usedCycle}일마다 · 오래 안 오심으로 이미 반영`
              : met
                ? `평소 ${usedCycle}일마다 오시는데 ${sinceLast}일째 → ${over}일 늦음`
                : `평소 ${usedCycle}일마다 · 지금 ${sinceLast}일째 → 아직 주기 안`,
      rule: `자기 평소 주기를 넘기면 +${W.cycleOver}점, 늦은 날마다 +${W.cycleOverPerDay}점 (최대 +${W.cycleOverMax})`,
      meaning: "같은 날수라도 사람마다 늦은 정도가 다릅니다",
    });
    pre += points;
  }

  // 4. 이용권
  {
    const emptyMet = !low && !!ms.exhausted && ms.active.length === 0;
    const met = !!low || emptyMet;
    const points = low ? W.membershipLow : emptyMet ? W.membershipEmpty : 0;
    checks.push({
      key: "membership",
      label: "이용권",
      met,
      points,
      reason: low
        ? `${low.programName} 잔여 ${low.remainingCount}회`
        : emptyMet
          ? `${ms.exhausted!.programName} 소진 후 재구매 미진행`
          : undefined,
      detail: low
        ? `${low.programName} ${low.remainingCount}회 남음`
        : emptyMet
          ? `${ms.exhausted!.programName} 다 씀 · 새 이용권 없음`
          : ms.active[0]
            ? `${ms.active[0].programName} ${ms.active[0].remainingCount}회 남음 (넉넉)`
            : "쓰고 있는 이용권 없음",
      rule: `${rules.membershipLowCount}회 이하 남으면 +${W.membershipLow}점, 다 쓰고 새로 안 사면 +${W.membershipEmpty}점`,
      meaning: "다 쓰기 전에 재등록을 안내할 때입니다",
    });
    pre += points;
  }

  // 5. 새 고객
  {
    const met = registeredDays <= rules.newFollowupDays && visitCount <= 1;
    const points = met ? W.newFollowup : 0;
    checks.push({
      key: "new",
      label: "새로 오신 분",
      met,
      points,
      reason: met ? `등록 ${registeredDays}일차 신규 고객, 방문 ${visitCount}회` : undefined,
      detail: `등록 ${registeredDays}일차 · 방문 ${visitCount}회`,
      rule: `등록 ${rules.newFollowupDays}일 안 · 방문 1회 이하면 +${W.newFollowup}점`,
      meaning: "첫 이용이 어땠는지 여쭐 때입니다",
    });
    pre += points;
  }

  // 6. 상담 후 예약 없음
  {
    const consultDays = lastAny ? daysAgo(lastAny.visitedAt) : undefined;
    const met =
      !!lastAny &&
      lastAny.type === "consult" &&
      !customer.nextManageDate &&
      consultDays! <= W.consultWithinDays;
    const points = met ? W.consultNoBooking : 0;
    checks.push({
      key: "consult",
      label: "상담 뒤 예약 없음",
      met,
      points,
      reason: met ? `${consultDays}일 전 상담 후 예약 없음` : undefined,
      detail:
        inputs.lastConsultDaysAgo === undefined
          ? "상담 기록 없음"
          : inputs.lastIsConsult
            ? customer.nextManageDate
              ? `${inputs.lastConsultDaysAgo}일 전 상담 · 예약 잡힘`
              : `${inputs.lastConsultDaysAgo}일 전 상담 · 예약 없음`
            : `${inputs.lastConsultDaysAgo}일 전 상담 뒤 방문하심`,
      rule: `${W.consultWithinDays}일 안 상담이 마지막 기록이고 예정일이 없으면 +${W.consultNoBooking}점`,
      meaning: "상담하신 내용을 이어 방문을 권할 때입니다",
    });
    pre += points;
  }

  // 7. 단골 가산 — 관리 대상일 때만
  {
    const met = pre > 0 && visitCount >= W.loyalVisits;
    const points = met ? W.loyalBonus : 0;
    checks.push({
      key: "loyal",
      label: "단골 고객",
      met,
      points,
      reason: met ? `누적 ${visitCount}회 방문 단골 고객` : undefined,
      detail: `누적 방문 ${visitCount}회`,
      rule: `챙길 이유가 있을 때, ${W.loyalVisits}회 이상 오신 분이면 +${W.loyalBonus}점`,
      meaning: "오래 함께한 분을 먼저 챙깁니다",
    });
  }

  const rawTotal = checks.reduce((s, c) => s + c.points, 0);
  const score = Math.min(Math.round(rawTotal), W.maxScore);
  const engine = calculateCustomerPriority(facts, rules);
  // 엔진 근거 순서: 예정일 → 장기/주기 → 이용권 → 신규 → 상담 → 단골
  const myReasons = checks.filter((c) => c.reason).map((c) => c.reason!);
  const consistent =
    score === engine.score &&
    JSON.stringify(myReasons) === JSON.stringify(engine.reasons);
  const task = generateDailyBriefing([facts], rules, [])[0];

  return {
    inputs,
    checks,
    factors: checks.filter((c) => c.met).sort((a, b) => b.points - a.points),
    rawTotal,
    score,
    capped: rawTotal > W.maxScore,
    engineScore: engine.score,
    engineReasons: engine.reasons,
    categories: engine.categories,
    consistent,
    action: task?.suggestedAction,
  };
}
