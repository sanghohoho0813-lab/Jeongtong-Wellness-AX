/**
 * 기존 관리방식 — 점검표 (14일)
 * =============================
 *
 * 시험 E(126명)에서 기존 방식 아홉 가지 중 가장 적게 틀린 방식이다
 * (lib/verification/field/compare.ts 의 checklistRows). 엑셀 고객장부의 네 칸을
 * 매일 훑는 성실한 직원을 흉내 낸다 — 기존 방식에 합리적인 조건을 준 것.
 *
 *   ① 예약일이 3일 안이거나 지났다
 *   ② 남은 횟수 2 이하(0 포함) · 또는 최근 120일 안에 산 이용권을 다 썼고 남은 이용권이 없다
 *   ③ 등록 14일 안 새 고객 (방문 1회 이하)
 *   ④ 마지막 방문(없으면 등록일) 뒤 14일 이상
 *
 * 시험 코드를 바꾸지 않으려고 같은 규칙을 여기 다시 적었다. 둘이 같은 분을
 * 고르는지는 lib/pilot/pilot.test.ts 가 126명 전원으로 확인한다.
 * 남은 횟수 기준만은 매장 설정(관리 기준)을 따른다 — 엔진과 같은 값을 쓴다.
 */

import type { CustomerFacts } from "@/lib/scoring/priority";
import { daysAgo } from "@/lib/utils/date";
import type { LegacyParams } from "./types";

export const LEGACY_DEFAULT: LegacyParams = {
  days: 14,
  planWindowDays: 3,
  membershipLowCount: 2,
  recentPurchaseDays: 120,
  newCustomerDays: 14,
};

export function legacyLabel(p: LegacyParams): string {
  return `점검표 (${p.days}일) — 예약일 ${p.planWindowDays}일 안 · 남은 횟수 ${p.membershipLowCount} 이하 · 등록 ${p.newCustomerDays}일 안 새 고객 · 마지막 방문 ${p.days}일 이상`;
}

export interface LegacyPick {
  reasons: string[];
  action: string;
}

/** 점검표가 이 분을 고르면 근거와 할 일, 아니면 null */
export function legacyChecklist(f: CustomerFacts, p: LegacyParams = LEGACY_DEFAULT): LegacyPick | null {
  const reasons: string[] = [];
  const actions: string[] = [];
  // 장부 순서대로 — 예약일 · 남은 횟수 · 등록일 · 마지막 방문일
  if (f.customer.nextManageDate) {
    const d = -daysAgo(f.customer.nextManageDate);
    if (d <= p.planWindowDays) {
      reasons.push(`예약일 ${d >= 0 ? `${d}일 뒤` : `${-d}일 지남`}`);
      actions.push("예약 확인 연락");
    }
  }
  const low = f.memberships.find((m) => m.status === "active" && m.remainingCount <= p.membershipLowCount);
  const usedUp = f.memberships.find(
    (m) => m.status === "exhausted" && daysAgo(m.purchasedAt) <= p.recentPurchaseDays,
  );
  const anyActiveLeft = f.memberships.some((m) => m.status === "active" && m.remainingCount > 0);
  if (low) {
    reasons.push(`남은 횟수 ${low.remainingCount}회`);
    actions.push("남은 횟수 안내");
  } else if (usedUp && !anyActiveLeft) {
    reasons.push("이용권 다 씀");
    actions.push("남은 횟수 안내");
  }
  const visitDates = f.visits
    .filter((v) => v.type === "visit")
    .map((v) => v.visitedAt.slice(0, 10))
    .sort();
  if (daysAgo(f.customer.registeredAt) <= p.newCustomerDays && visitDates.length <= 1) {
    reasons.push(`등록 ${p.newCustomerDays}일 안 새 고객`);
    actions.push("첫 이용 확인");
  }
  const last = visitDates.at(-1);
  const since = last ? daysAgo(last) : daysAgo(f.customer.registeredAt);
  if (since >= p.days) {
    reasons.push(`${last ? "마지막 방문" : "등록"} 뒤 ${since}일 (기준 ${p.days}일)`);
    actions.push("방문 안내 연락");
  }
  if (reasons.length === 0) return null;
  return { reasons, action: actions[0] };
}
