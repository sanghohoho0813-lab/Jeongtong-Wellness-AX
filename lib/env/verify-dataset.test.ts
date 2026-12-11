/**
 * 검증용 환경 자료 — 날짜를 옮겨도 시험 결과가 같고, 실제 정보가 없는가
 */
import { describe, expect, it } from "vitest";
import { buildVerifyDataset, scenarioShift, shiftDate, VERIFY_BRANCH_ID } from "./verify-dataset";
import { compareStats, joinReactions, sameCustomerPairs, statsForVersion } from "@/lib/rnd/analysis";
import { buildSuggestions } from "@/lib/rnd/suggest";
import { generateDailyBriefing, type CustomerFacts } from "@/lib/scoring/priority";
import { DEFAULT_CARE_RULES, DEFAULT_SETTINGS } from "@/lib/types";
import { todayISO } from "@/lib/utils/date";
import { CARE_CASES, EXPECTED } from "@/lib/verification/care-fixture";
import { careCustomerId } from "@/lib/verification/care-compare";
import { seedCustomers } from "@/lib/data/mock/seed";
import { ALL_VERIFY_NAMES, VERIFY_CARE_NAMES } from "./verify-names";

const today = todayISO();
const ds = buildVerifyDataset(today);

function factsOf(): CustomerFacts[] {
  return ds.customers.map((c) => ({
    customer: c,
    visits: ds.visits.filter((v) => v.customerId === c.id),
    memberships: ds.memberships.filter((m) => m.customerId === c.id),
  }));
}

describe("검증용 환경 자료", () => {
  it("날짜 옮기기 — 날짜 · 시각 모양을 지키고 달을 넘긴다", () => {
    expect(shiftDate("2026-12-01", 9)).toBe("2026-12-10");
    expect(shiftDate("2026-10-28T11:00:00+09:00", 9)).toBe("2026-11-06T11:00:00+09:00");
    expect(shiftDate("2026-12-30", 3)).toBe("2027-01-02");
    expect(shiftDate(undefined, 3)).toBeUndefined();
    expect(scenarioShift("2026-12-10")).toBe(9);
  });

  it("실제 이름 · 연락처 · 매장 주소가 없다", () => {
    const text = JSON.stringify(ds);
    expect(text).not.toContain(DEFAULT_SETTINGS.ownerName);
    expect(text).not.toMatch(/01[016789]-?\d{3,4}-?\d{4}/);
    expect(ds.customers.every((c) => c.phone === "")).toBe(true);
    expect(ds.branches[0].address).toBeUndefined();
    expect(ds.settings.ownerName).toBe("검증 원장");
  });

  it("고객 이름은 지어낸 세 글자 이름 — 번호가 아니고, 성이 모두 다르고, 견본 고객과 겹치지 않는다", () => {
    const names = ds.customers.map((c) => c.name);
    expect(names.every((n) => /^[가-힣]{3}$/.test(n))).toBe(true);
    expect(names.some((n) => /검증|시험|고객/.test(n))).toBe(false);
    expect(new Set(names).size).toBe(names.length);
    // 자료에서 이름을 가려도(김○○) 누구인지 구별되도록 성이 모두 다르다
    expect(new Set(names.map((n) => n[0])).size).toBe(names.length);
    expect([...names].sort()).toEqual([...ALL_VERIFY_NAMES].sort());
    const seedNames = new Set(seedCustomers.map((c) => c.name));
    expect(names.filter((n) => seedNames.has(n))).toEqual([]);
    // 이름만 바뀌고 id 는 시험 번호 그대로 — A01 은 김미경
    expect(ds.customers.find((c) => c.id === careCustomerId("A01"))?.name).toBe(VERIFY_CARE_NAMES.A01);
  });

  it("검증 환경은 글자 크기 「크게」 로 열고, 실제 매장 기본값은 그대로", () => {
    expect(ds.settings.fontScale).toBe("large");
    expect(DEFAULT_SETTINGS.fontScale).toBe("default");
  });

  it("모든 자료가 검증 매장 하나에 묶이고 id 가 겹치지 않는다", () => {
    const all = [...ds.customers, ...ds.visits, ...ds.memberships];
    expect(all.every((x) => x.branchId === VERIFY_BRANCH_ID)).toBe(true);
    expect(new Set(ds.customers.map((c) => c.id)).size).toBe(ds.customers.length);
    expect(new Set(ds.visits.map((v) => v.id)).size).toBe(ds.visits.length);
    expect(ds.customers.length).toBe(20 + 8);
    expect(ds.visits.filter((v) => v.customerId.startsWith("test-cus-")).length).toBe(22);
  });

  it("CASE 01 — 검증고객(A01~A20) 20명의 판단이 시험 A 의 복합 판단 예상값과 같다", () => {
    const tasks = generateDailyBriefing(factsOf(), DEFAULT_CARE_RULES, []);
    const careIds = new Set(CARE_CASES.map((c) => careCustomerId(c.code)));
    const picked = tasks.filter((t) => careIds.has(t.customerId));
    expect(picked.length).toBe(EXPECTED.composite.selected);
  });

  it("CASE 02 · 03 — 오늘로 옮겨도 전후 비교 숫자가 시험 결과와 같다", () => {
    const { rnd } = ds;
    const join = joinReactions(ds.visits, rnd.feedback, rnd.versions, today);
    const [v1, v2] = rnd.versions;
    const a = statsForVersion(v1.id, join, today);
    const b = statsForVersion(v2.id, join, today);
    const cmp = compareStats(a, b);
    expect({ a: a.satisfactionMean, b: b.satisfactionMean, verdict: cmp.verdict }).toEqual({
      a: 3,
      b: 4.33,
      verdict: "better",
    });
    expect({ v1: a.visits, v2: b.visits }).toEqual({ v1: 12, v2: 10 });
    const pairs = sameCustomerPairs(join.rows, v1.id, v2.id);
    expect({ pairs: pairs.pairs.length, improved: pairs.improved, meanDiff: pairs.meanDiff }).toEqual({
      pairs: 5,
      improved: 5,
      meanDiff: 1.3,
    });
  });

  it("CASE 02 — 승인 1건씩(제품 · 고객) · 시험 1건(진행 중) · 후속 2건(처리완료)", () => {
    const { rnd } = ds;
    expect(rnd.decisions.map((d) => d.status)).toEqual(["approved", "approved"]);
    expect(rnd.trials.map((t) => t.outcome)).toEqual(["running"]);
    expect(rnd.followups.map((f) => f.status)).toEqual(["done", "done"]);
    expect(rnd.versions.map((v) => [v.label, v.status])).toEqual([
      ["v1", "retired"],
      ["v2", "active"],
    ]);
    expect(rnd.versions[1].fromSuggestionId).toBe(rnd.decisions[0].suggestionId);
    expect(rnd.versions[0].changeLog.length).toBe(1);
  });

  it("오늘의 새 제안 — 버전 차이 1건 + 제조조건별 차이 2건 (시험 S7-5 와 같다)", () => {
    const { rnd } = ds;
    const join = joinReactions(ds.visits, rnd.feedback, rnd.versions, today);
    const sug = buildSuggestions({
      products: rnd.products,
      versions: rnd.versions,
      join,
      asOf: today,
      followups: rnd.followups,
    });
    expect(sug.map((s) => s.kind)).toEqual(["version_gap", "condition_gap", "condition_gap"]);
  });

  it("후속 업무 근거 글귀의 날짜가 옮겨진 방문 날짜와 맞다", () => {
    const f1 = ds.rnd.followups.find((f) => f.customerId === "test-cus-1")!;
    const visit = ds.visits.find((v) => v.id === f1.visitId)!;
    const d = new Date(visit.visitedAt.slice(0, 10) + "T00:00:00");
    expect(f1.reason).toContain(`${d.getMonth() + 1}/${d.getDate()}`);
  });
});
