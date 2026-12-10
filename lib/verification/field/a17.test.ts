import { describe, expect, it } from "vitest";
import { DEFAULT_CARE_RULES } from "@/lib/types";
import {
  calculateCustomerPriority,
  classifyCustomerStatus,
  generateDailyBriefing,
} from "@/lib/scoring/priority";
import { buildCareFacts } from "@/lib/verification/care-compare";

/**
 * A17 원인 분석 — 잠긴 엔진을 고치지 않고, 원인을 시험으로 못박아 둔다.
 *
 * A17: 등록 200일 · 30일 전 한 번 오심 · 다음 예정일 없음 · 이용권 없음.
 * 현장 기준(시험 A R1x · 시험 E F3)으로는 연락 대상이다.
 *
 * 원인 (lib/scoring/priority.ts):
 *   88행   avgCycleDays = calcAvgCycleDays(visits) ?? rules.defaultCycleDays  — 기본 주기 14일로 채운다
 *   117행  주기 초과는 visitCount >= 2 일 때만 본다                         — 그래서 채운 값을 쓰지 않는다
 *   145행  신규 후속은 등록 14일 안만                                          — 200일이라 해당 없음
 *   예정일 · 이용권 · 상담 · 장기 미방문(45일) 어느 것에도 걸리지 않는다 → 점수 0, 명단에 없음.
 * 그런데 같은 파일의 고객 상태 분류(200~201행)는 기본 주기 14일 + 3일을 써서 「이탈 위험」 으로 본다.
 * 같은 엔진 안에서 고객 목록과 오늘 명단이 다르게 말하는 곳이다.
 */
describe("A17 원인 — 같은 엔진의 두 함수가 다르게 본다", () => {
  const a17 = buildCareFacts().find((f) => f.customer.name.endsWith("A17"))!;

  it("우선순위 계산은 0점 · 사유 없음 → 오늘 명단에 없다", () => {
    const p = calculateCustomerPriority(a17, DEFAULT_CARE_RULES);
    expect(p.score).toBe(0);
    expect(p.categories).toEqual([]);
    expect(generateDailyBriefing([a17], DEFAULT_CARE_RULES, [])).toEqual([]);
  });

  it("고객 상태 분류는 기본 주기 14일을 써서 「이탈 위험」 으로 본다", () => {
    expect(classifyCustomerStatus(a17, DEFAULT_CARE_RULES)).toBe("at_risk");
  });

  it("방문이 1회라 평균 주기는 비어 있다 (기본 주기로 채운 값은 주기 초과 판단에 쓰이지 않음)", () => {
    expect(calculateCustomerPriority(a17, DEFAULT_CARE_RULES).avgCycleDays).toBeUndefined();
    expect(calculateCustomerPriority(a17, DEFAULT_CARE_RULES).visitCount).toBe(1);
  });
});
