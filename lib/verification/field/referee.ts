/**
 * 시험 E — 정답 판정기
 * ====================
 *
 * cases.ts 의 현장 판단 기준(F1~F8) 문장을 그대로 옮긴 것이다.
 *
 * ⚠ 엔진(lib/scoring) 과 날짜 도구(lib/utils/date)를 하나도 가져오지 않는다.
 *   날짜는 「며칠 전」 정수로만 계산한다. 엔진이 어떻게 계산하든 정답은 여기서 정해진다.
 *
 * 정답은 실제 상황(actual)이 있으면 그것으로, 없으면 매장 기록(recorded)으로 매긴다.
 */

import {
  FIELD_CASES,
  FieldCase,
  FieldRuleE,
  STORE_STANDARD as S,
  SituationE,
} from "./cases";

export interface Verdict {
  code: string;
  needs: boolean;
  rules: FieldRuleE[];
  /** 판정에 쓴 값 — 사람이 대조할 수 있게 */
  facts: {
    visits: number;
    sinceLast?: number;
    usualGap?: number;
    next?: number;
    registeredDaysAgo: number;
    lastRecord?: "visit" | "consult";
  };
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** 한 고객의 상황을 현장 기준으로 판정한다 */
export function judge(code: string, s: SituationE): Verdict {
  const visits = [...s.visits].sort((a, b) => a - b);
  const consults = [...(s.consults ?? [])].sort((a, b) => a - b);
  const last = visits.at(-1);
  const since = last === undefined ? undefined : -last;
  const intervals = visits.slice(1).map((d, i) => d - visits[i]);
  const usual = intervals.length ? median(intervals) : undefined;
  const registeredDaysAgo = -s.registered;
  const lastConsult = consults.at(-1);
  // 같은 날이면 상담을 나중으로 본다 (방문하고 나서 상담)
  const lastRecord: "visit" | "consult" | undefined =
    lastConsult !== undefined && (last === undefined || lastConsult >= last)
      ? "consult"
      : last !== undefined
        ? "visit"
        : undefined;

  const rules: FieldRuleE[] = [];

  // F1 약속한 날 — 예정일 당일이나 그 뒤에 이미 오셨으면 해당 없음
  if (s.next !== undefined && s.next <= S.planWindowDays && !(last !== undefined && last >= s.next)) {
    rules.push("F1");
  }

  // F2 평소보다 늦어짐 — 중앙값, 예정일이 4일 뒤 이후로 잡혀 있으면 제외
  const planned = s.next !== undefined && s.next > S.planWindowDays;
  if (visits.length >= 2 && since !== undefined && usual !== undefined && since > usual && !planned) {
    rules.push("F2");
  }

  // F3 한 번 오신 분
  if (visits.length === 1 && s.next === undefined && since! > S.defaultCycleDays) {
    rules.push("F3");
  }

  // F4 이용권
  const ms = s.memberships ?? [];
  const inUse = ms.filter((m) => m.remaining > 0);
  const low = inUse.filter((m) => m.remaining <= S.membershipLowCount);
  const plenty = inUse.filter((m) => m.remaining > S.membershipLowCount);
  const usedUpRecently = ms.some((m) => m.remaining === 0 && -m.purchased <= S.recentPurchaseDays);
  if ((low.length > 0 && plenty.length === 0) || (inUse.length === 0 && usedUpRecently)) {
    rules.push("F4");
  }

  // F5 새 고객 — 13일 이하
  if (registeredDaysAgo < S.newCustomerDays && visits.length <= 1) {
    rules.push("F5");
  }

  // F6 상담 후 예약 없음
  if (lastRecord === "consult" && -lastConsult! <= S.consultFollowDays && s.next === undefined) {
    rules.push("F6");
  }

  // F7 오래 안 오심
  if (since !== undefined && since >= S.dormantDays) {
    rules.push("F7");
  }

  // F8 등록만 하고 방문 없음
  if (visits.length === 0 && registeredDaysAgo >= S.newCustomerDays) {
    rules.push("F8");
  }

  return {
    code,
    needs: rules.length > 0,
    rules,
    facts: {
      visits: visits.length,
      sinceLast: since,
      usualGap: usual,
      next: s.next,
      registeredDaysAgo,
      lastRecord,
    },
  };
}

/** 정답 — 실제 상황이 있으면 그것으로 */
export function truthOf(c: FieldCase): Verdict {
  return judge(c.code, c.actual ?? c.recorded);
}

export function answerKey(): Verdict[] {
  return FIELD_CASES.map(truthOf);
}
