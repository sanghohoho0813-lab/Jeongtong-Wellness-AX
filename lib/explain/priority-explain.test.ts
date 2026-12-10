import { describe, expect, it } from "vitest";
import { DEFAULT_CARE_RULES, type Membership, type Visit } from "@/lib/types";
import { calculateCustomerPriority, type CustomerFacts } from "@/lib/scoring/priority";
import { seedCustomers, seedMemberships, seedVisits } from "@/lib/data/mock/seed";
import { daysFromToday } from "@/lib/utils/date";
import { buildCareFacts } from "@/lib/verification/care-compare";
import { explainPriority } from "./priority-explain";

/** 같은 순서를 늘 다시 만들 수 있는 난수 (mulberry32) */
function rng(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomFacts(r: () => number, i: number): CustomerFacts {
  const id = `fz-${i}`;
  const int = (lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
  const nVisits = int(0, 16);
  const visits: Visit[] = [];
  let day = -int(0, 120);
  for (let k = 0; k < nVisits; k++) {
    visits.push({
      id: `${id}-v${k}`,
      branchId: "b",
      customerId: id,
      visitedAt: `${daysFromToday(day)}T1${int(0, 8)}:00:00+09:00`,
      type: r() < 0.15 ? "consult" : "visit",
      bodyParts: [],
    });
    day -= int(0, 40);
  }
  const memberships: Membership[] = [];
  const mk = int(0, 3);
  if (mk > 0) {
    const total = [4, 10, 20][int(0, 2)];
    const remaining = mk === 3 ? 0 : int(0, total);
    memberships.push({
      id: `${id}-m`,
      branchId: "b",
      customerId: id,
      programName: `쑥뜸 ${total}회권`,
      totalCount: total,
      remainingCount: remaining,
      purchasedAt: daysFromToday(-int(0, 200)),
      price: 0,
      status: mk === 3 ? "exhausted" : mk === 2 && r() < 0.3 ? "expired" : "active",
    });
  }
  return {
    customer: {
      id,
      branchId: "b",
      name: id,
      phone: "",
      registeredAt: daysFromToday(-int(0, 400)),
      focusBodyParts: [],
      nextManageDate: r() < 0.7 ? daysFromToday(int(-30, 30)) : undefined,
      tags: r() < 0.1 ? ["집중관리"] : undefined,
    },
    visits,
    memberships,
  };
}

describe("우선순위 풀이 = 잠긴 엔진 (점수 · 근거 문장)", () => {
  const check = (f: CustomerFacts) => {
    const e = explainPriority(f, DEFAULT_CARE_RULES);
    const p = calculateCustomerPriority(f, DEFAULT_CARE_RULES);
    expect(e.score).toBe(p.score);
    expect(e.checks.filter((c) => c.reason).map((c) => c.reason)).toEqual(p.reasons);
    expect(e.consistent).toBe(true);
    // 해당한 조건 점수의 합 = 상한 전 합
    expect(e.factors.reduce((s, c) => s + c.points, 0)).toBeCloseTo(e.rawTotal, 6);
  };

  it("견본 고객 전원", () => {
    for (const c of seedCustomers)
      check({
        customer: c,
        visits: seedVisits.filter((v) => v.customerId === c.id),
        memberships: seedMemberships.filter((m) => m.customerId === c.id),
      });
  });

  it("시험 A 고객 20명", () => {
    for (const f of buildCareFacts()) check(f);
  });

  it("무작위 고객 600명 (예정일 · 이용권 · 상담 · 단골 · 상한 섞임)", () => {
    const r = rng(20261210);
    let capped = 0;
    let listed = 0;
    for (let i = 0; i < 600; i++) {
      const f = randomFacts(r, i);
      check(f);
      const e = explainPriority(f, DEFAULT_CARE_RULES);
      if (e.capped) capped++;
      if (e.score > 0) listed++;
    }
    // 상한 · 대상 · 비대상이 고루 섞였는지 (시험이 한쪽만 보지 않게)
    expect(capped).toBeGreaterThan(10);
    expect(listed).toBeGreaterThan(100);
    expect(600 - listed).toBeGreaterThan(50);
  });

  it("관리 기준을 바꿔도 같다 (매장 설정값을 따라간다)", () => {
    const rules = { ...DEFAULT_CARE_RULES, dormantDays: 30, membershipLowCount: 3, revisitWindowDays: 5, newFollowupDays: 21, defaultCycleDays: 10 };
    const r = rng(7);
    for (let i = 0; i < 200; i++) {
      const f = randomFacts(r, i);
      const e = explainPriority(f, rules);
      expect(e.score).toBe(calculateCustomerPriority(f, rules).score);
      expect(e.consistent).toBe(true);
    }
  });

  it("A01 — 입력 · 기준 · 결과 · 할 일", () => {
    const a01 = buildCareFacts()[0];
    const e = explainPriority(a01, DEFAULT_CARE_RULES);
    expect(e.inputs.sinceLast).toBe(14);
    expect(e.inputs.cycleDays).toBe(7);
    expect(e.factors.map((f) => [f.key, f.points])).toEqual([
      ["schedule", 51],
      ["cycle", 35.5],
    ]);
    expect(e.score).toBe(87);
    expect(e.action).toBe("안부 연락 후 방문 일정 확인");
    // A02 — 같은 14일, 주기 30일 → 해당 없음, 그 이유가 적힌다
    const a02 = explainPriority(buildCareFacts()[1], DEFAULT_CARE_RULES);
    expect(a02.score).toBe(0);
    expect(a02.checks.find((c) => c.key === "cycle")!.detail).toBe("평소 30일마다 · 지금 14일째 → 아직 주기 안");
  });
});
