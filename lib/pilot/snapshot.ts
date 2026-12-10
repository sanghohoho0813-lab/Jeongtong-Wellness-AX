/**
 * 그날 두 명단 만들기
 * ===================
 *
 * 같은 순간 · 같은 자료로 두 방식을 함께 돌린다.
 *   · 시스템 명단 = generateDailyBriefing(자료, 매장 관리 기준, []) — 엔진 결과 그대로.
 *     처리 상태(완료 · 보류)를 넣지 않고 판단만 받는다.
 *   · 기존 명단   = legacyChecklist (점검표 14일)
 *
 * 둘 다 「연락 원치 않음」 인 분도 명단에서 빼지 않는다 — 판단을 있는 그대로
 * 견주려는 것이다. 대신 그 분들은 optedOut 에 따로 적고, 화면은 연락 단추를 감춘다.
 */

import type { CareRuleSettings } from "@/lib/types";
import { type CustomerFacts, generateDailyBriefing } from "@/lib/scoring/priority";
import { daysAgo, todayISO } from "@/lib/utils/date";
import { LEGACY_DEFAULT, legacyChecklist, legacyLabel } from "./legacy";
import type { LegacyParams, PilotDay, PilotItem } from "./types";

export const ENGINE_LABEL =
  "복합조건 판단 — lib/scoring/priority.ts (기존 신청기술 · 2026-08-19 이후 변경 없음)";

/** 매장 관리 기준 가운데 점검표와 겹치는 값(남은 횟수)은 매장 설정을 따른다 */
export function legacyParamsFor(rules: CareRuleSettings): LegacyParams {
  return { ...LEGACY_DEFAULT, membershipLowCount: rules.membershipLowCount };
}

function hadPlan(f: CustomerFacts): boolean {
  const d = f.customer.nextManageDate;
  return !!d && daysAgo(d) <= 0;
}

export function buildPilotDay(input: {
  facts: CustomerFacts[];
  rules: CareRuleSettings;
  optedOut: Set<string>;
  savedAt: string;
  savedBy?: string;
  virtual?: boolean;
  date?: string;
}): PilotDay {
  const { facts, rules } = input;
  const params = legacyParamsFor(rules);
  const byId = new Map(facts.map((f) => [f.customer.id, f]));

  const system: PilotItem[] = generateDailyBriefing(facts, rules, []).map((t, i) => ({
    customerId: t.customerId,
    reasons: t.reason.split(" · ").filter(Boolean),
    action: t.suggestedAction,
    rank: i + 1,
    score: t.priorityScore,
    category: t.category,
    hadPlan: hadPlan(byId.get(t.customerId)!),
  }));

  const legacy: PilotItem[] = [];
  for (const f of facts) {
    const pick = legacyChecklist(f, params);
    if (pick)
      legacy.push({
        customerId: f.customer.id,
        reasons: pick.reasons,
        action: pick.action,
        by: "rule",
        hadPlan: hadPlan(f),
      });
  }

  const listed = new Set([...system, ...legacy].map((x) => x.customerId));
  return {
    date: input.date ?? todayISO(),
    savedAt: input.savedAt,
    savedBy: input.savedBy,
    customersTotal: facts.length,
    legacyLabel: legacyLabel(params),
    legacyParams: params,
    engineLabel: ENGINE_LABEL,
    legacy,
    system,
    optedOut: [...input.optedOut].filter((id) => listed.has(id)).sort(),
    virtual: input.virtual || undefined,
  };
}
