import { describe, expect, it } from "vitest";
import { DEFAULT_CARE_RULES, type Visit } from "@/lib/types";
import { generateDailyBriefing } from "@/lib/scoring/priority";
import { daysFromToday, todayISO } from "@/lib/utils/date";
import { FIELD_CASES, STORE_STANDARD } from "@/lib/verification/field/cases";
import { fieldFacts, runFieldComparison } from "@/lib/verification/field/compare";
import { LEGACY_DEFAULT, legacyChecklist } from "./legacy";
import { buildPilotDay, legacyParamsFor } from "./snapshot";
import {
  customerCode,
  diffDay,
  outcomeIndex,
  pilotCsv,
  pilotDailyCsv,
  summarizeDay,
  summarizeWeeks,
  visitedAfter,
  weekStart,
} from "./analysis";
import {
  addDay,
  addStaffLegacy,
  clearOutcome,
  mergePilot,
  resultFromTask,
  sanitizePilot,
  setContactPref,
  setOutcome,
  startPilot,
  stopPilot,
} from "./state";
import { EMPTY_PILOT, type PilotDay } from "./types";

const facts = FIELD_CASES.map(fieldFacts);

describe("기존 방식 명단 — 시험 E 의 점검표(14일)와 같은 규칙", () => {
  it("기준값이 시험 E 매장 기준과 같다", () => {
    expect(LEGACY_DEFAULT.days).toBe(14);
    expect(LEGACY_DEFAULT.planWindowDays).toBe(STORE_STANDARD.planWindowDays);
    expect(LEGACY_DEFAULT.membershipLowCount).toBe(STORE_STANDARD.membershipLowCount);
    expect(LEGACY_DEFAULT.recentPurchaseDays).toBe(STORE_STANDARD.recentPurchaseDays);
    expect(LEGACY_DEFAULT.newCustomerDays).toBe(STORE_STANDARD.newCustomerDays);
  });

  it("126명 전원에서 시험 E 의 점검표(14일)와 같은 분을 고른다", () => {
    const report = runFieldComparison("2026-12-11T00:00:00.000Z");
    const check14 = report.methods.find((m) => m.key === "check14")!;
    const mine = facts.map((f) => legacyChecklist(f, LEGACY_DEFAULT) !== null);
    expect(mine).toEqual(check14.rows.map((r) => r.selected));
    expect(mine.filter(Boolean).length).toBe(check14.all.selected);
  });

  it("남은 횟수 기준만 매장 설정을 따른다", () => {
    expect(legacyParamsFor({ ...DEFAULT_CARE_RULES, membershipLowCount: 3 }).membershipLowCount).toBe(3);
    expect(legacyParamsFor(DEFAULT_CARE_RULES)).toEqual(LEGACY_DEFAULT);
  });
});

describe("그날 두 명단 저장", () => {
  const day = buildPilotDay({
    facts,
    rules: DEFAULT_CARE_RULES,
    optedOut: new Set([facts[0].customer.id, "없는-고객"]),
    savedAt: `${todayISO()}T09:00:00+09:00`,
  });

  it("시스템 명단 = 엔진 결과 그대로 (순서 · 점수 · 근거)", () => {
    const engine = generateDailyBriefing(facts, DEFAULT_CARE_RULES, []);
    expect(day.system.map((x) => x.customerId)).toEqual(engine.map((t) => t.customerId));
    expect(day.system.map((x) => x.score)).toEqual(engine.map((t) => t.priorityScore));
    expect(day.system.map((x) => x.reasons.join(" · "))).toEqual(engine.map((t) => t.reason));
    expect(day.system.map((x) => x.rank)).toEqual(engine.map((_, i) => i + 1));
  });

  it("기존 명단 = 점검표가 고른 분 · 근거 칸을 함께 남긴다", () => {
    const picked = facts.filter((f) => legacyChecklist(f) !== null).map((f) => f.customer.id);
    expect(day.legacy.map((x) => x.customerId)).toEqual(picked);
    expect(day.legacy.every((x) => x.by === "rule" && x.reasons.length > 0)).toBe(true);
    expect(day.legacyLabel).toMatch(/점검표 \(14일\)/);
    expect(day.engineLabel).toMatch(/priority\.ts/);
  });

  it("연락 원치 않는 분도 명단에서 빼지 않고 따로 적는다 (명단에 없는 id 는 버림)", () => {
    const listed = new Set([...day.system, ...day.legacy].map((x) => x.customerId));
    expect(day.optedOut.every((id) => listed.has(id))).toBe(true);
    expect(day.optedOut).not.toContain("없는-고객");
  });

  it("차이 — 둘 다 · 시스템만 · 기존만 은 겹치지 않고 합하면 두 명단의 합집합", () => {
    const d = diffDay(day, new Map());
    const ids = [...d.both, ...d.system, ...d.legacy].map((r) => r.customerId);
    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(ids)).toEqual(new Set([...day.system, ...day.legacy].map((x) => x.customerId)));
    expect(d.both.every((r) => r.system && r.legacy)).toBe(true);
    expect(d.system.every((r) => r.system && !r.legacy)).toBe(true);
    expect(d.legacy.every((r) => !r.system && r.legacy)).toBe(true);
  });
});

describe("결과 · 하루 · 한 주", () => {
  const base: PilotDay = {
    date: "2026-12-07",
    savedAt: "2026-12-07T09:00:00+09:00",
    customersTotal: 3,
    legacyLabel: "점검표",
    legacyParams: LEGACY_DEFAULT,
    engineLabel: "엔진",
    legacy: [
      { customerId: "a", reasons: ["r"], action: "x", by: "rule", hadPlan: false },
      { customerId: "b", reasons: ["r"], action: "x", by: "rule", hadPlan: true },
    ],
    system: [
      { customerId: "b", reasons: ["s"], action: "y", rank: 1, score: 80, category: "revisit_due", hadPlan: true },
      { customerId: "c", reasons: ["s"], action: "y", rank: 2, score: 60, category: "dormant", hadPlan: false },
    ],
    optedOut: ["c"],
  };
  const visit = (customerId: string, at: string): Visit => ({
    id: `v-${customerId}-${at}`,
    branchId: "br",
    customerId,
    visitedAt: at,
    type: "visit",
    bodyParts: [],
  });

  it("14일 안 방문 — 저장 뒤 방문만 · 기간이 안 지났으면 모름", () => {
    const visits = [visit("a", "2026-12-07T08:00:00+09:00"), visit("b", "2026-12-07T15:00:00+09:00")];
    expect(visitedAfter("b", base, visits, "2026-12-10")).toBe(true);
    expect(visitedAfter("a", base, visits, "2026-12-10")).toBeUndefined(); // 저장 전 방문은 세지 않음
    expect(visitedAfter("a", base, visits, "2026-12-22")).toBe(false);
    expect(visitedAfter("c", base, [visit("c", "2026-12-21T10:00:00+09:00")], "2026-12-22")).toBe(true);
    expect(visitedAfter("c", base, [visit("c", "2026-12-22T10:00:00+09:00")], "2026-12-23")).toBe(false);
  });

  it("하루 숫자는 직원이 남긴 결과로만 센다", () => {
    let p = addDay(EMPTY_PILOT, base);
    p = setOutcome(p, { date: base.date, customerId: "b", result: "contacted", at: "2026-12-07T10:00:00Z", via: "task" });
    p = setOutcome(p, { date: base.date, customerId: "a", result: "declined", at: "2026-12-07T11:00:00Z", via: "pilot" });
    const s = summarizeDay(base, outcomeIndex(p.outcomes), [], "2026-12-08");
    expect([s.both, s.systemOnly, s.legacyOnly]).toEqual([1, 1, 1]);
    expect(s.legacy).toMatchObject({ n: 2, recorded: 2, reached: 2, declined: 1, contactedWithPlan: 1, excluded: 0 });
    expect(s.system).toMatchObject({ n: 2, recorded: 1, reached: 1, declined: 0, contactedWithPlan: 1, excluded: 1 });
    expect(s.system.visitKnown).toBe(0); // 아직 14일 안 지남
    const empty = summarizeDay(base, new Map(), [], "2026-12-08");
    expect(empty.system.recorded + empty.legacy.recorded).toBe(0);
  });

  it("주는 월요일부터 · 하루 합을 그대로 더한다", () => {
    expect(weekStart("2026-12-07")).toBe("2026-12-07"); // 월
    expect(weekStart("2026-12-13")).toBe("2026-12-07"); // 일
    expect(weekStart("2026-12-14")).toBe("2026-12-14");
    const d1 = summarizeDay(base, new Map(), [], "2026-12-30");
    const d2 = summarizeDay({ ...base, date: "2026-12-08" }, new Map(), [], "2026-12-30");
    const d3 = summarizeDay({ ...base, date: "2026-12-14" }, new Map(), [], "2026-12-30");
    const w = summarizeWeeks([d1, d2, d3]);
    expect(w.map((x) => [x.week, x.days, x.system.n, x.legacy.n])).toEqual([
      ["2026-12-14", 1, 2, 2],
      ["2026-12-07", 2, 4, 4],
    ]);
  });

  it("원본 CSV — 고객번호만 · 이름 · 연락처 · 메모 없음 · 한 사람 한 줄", () => {
    const f = facts.slice(0, 30).map((x, i) => ({
      ...x,
      customer: { ...x.customer, name: `홍길동${i}`, phone: `010-1234-56${String(i).padStart(2, "0")}`, memo: "비밀 메모" },
    }));
    const day = buildPilotDay({ facts: f, rules: DEFAULT_CARE_RULES, optedOut: new Set(), savedAt: new Date().toISOString() });
    let p = addDay(EMPTY_PILOT, day);
    const first = day.system[0] ?? day.legacy[0];
    p = setOutcome(p, { date: day.date, customerId: first.customerId, result: "reserved", at: new Date().toISOString(), note: "비밀 메모", via: "pilot" });
    const csv = pilotCsv(p.days, p.outcomes, [], todayISO());
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).not.toMatch(/홍길동|010-1234|비밀 메모/);
    const rows = csv.trim().split("\r\n");
    const union = new Set([...day.system, ...day.legacy].map((x) => x.customerId));
    expect(rows.length - 1).toBe(union.size);
    expect(csv).toContain(customerCode(first.customerId));
    expect(csv).toContain("재방문 예약");
    const daily = pilotDailyCsv([summarizeDay(day, outcomeIndex(p.outcomes), [], todayISO())]);
    expect(daily.trim().split("\r\n")).toHaveLength(2);
  });

  it("고객번호는 같은 고객이면 늘 같고, 다른 고객이면 다르다", () => {
    expect(customerCode("c-01")).toBe(customerCode("c-01"));
    expect(customerCode("c-01")).not.toBe(customerCode("c-02"));
    expect(customerCode("c-01")).toMatch(/^C-[0-9A-F]{6}$/);
  });
});

describe("실증 자료 바꾸기 · 합치기", () => {
  const day = (date: string, savedAt: string, extra: Partial<PilotDay> = {}): PilotDay => ({
    date,
    savedAt,
    customersTotal: 0,
    legacyLabel: "",
    legacyParams: LEGACY_DEFAULT,
    engineLabel: "",
    legacy: [],
    system: [],
    optedOut: [],
    ...extra,
  });

  it("그날 명단은 한 번만 저장 — 두 번째는 무시", () => {
    const a = addDay(EMPTY_PILOT, day("2026-12-11", "2026-12-11T09:00:00Z"));
    const b = addDay(a, day("2026-12-11", "2026-12-11T15:00:00Z", { customersTotal: 99 }));
    expect(b).toBe(a);
  });

  it("직원이 더하는 기존 방식 대상은 그날 안에만", () => {
    const today = todayISO();
    const p = addDay(EMPTY_PILOT, day(today, `${today}T09:00:00`));
    const ok = addStaffLegacy(p, today, { customerId: "x", hadPlan: false, addedAt: new Date().toISOString() });
    expect(ok.days[0].legacy).toHaveLength(1);
    expect(ok.days[0].legacy[0]).toMatchObject({ by: "staff" });
    const late = addStaffLegacy(p, today, { customerId: "x", hadPlan: false, addedAt: `${daysFromToday(1)}T10:00:00` });
    expect(late).toBe(p);
  });

  it("두 기기 합치기 — 명단은 먼저 저장한 것 · 결과는 나중에 누른 것", () => {
    const local = addDay(EMPTY_PILOT, day("2026-12-11", "2026-12-11T09:30:00Z", { customersTotal: 1 }));
    const server = addDay(EMPTY_PILOT, day("2026-12-11", "2026-12-11T09:00:00Z", { customersTotal: 2 }));
    const l2 = setOutcome(local, { date: "2026-12-11", customerId: "a", result: "contacted", at: "2026-12-11T10:00:00Z", via: "pilot" });
    const s2 = setOutcome(server, { date: "2026-12-11", customerId: "a", result: "reserved", at: "2026-12-11T11:00:00Z", via: "task" });
    const m = mergePilot(l2, s2);
    expect(m.days).toHaveLength(1);
    expect(m.days[0].customersTotal).toBe(2);
    expect(m.outcomes).toHaveLength(1);
    expect(m.outcomes[0].result).toBe("reserved");
    expect(mergePilot(m, m)).toEqual(m);
  });

  it("켜고 끄기 · 결과 지우기 · 처리결과 옮기기", () => {
    const on = startPilot(EMPTY_PILOT, "2026-12-11T00:00:00Z");
    expect(on.enabled).toBe(true);
    expect(startPilot(on, "x")).toBe(on);
    expect(stopPilot(on, "2026-12-12T00:00:00Z")).toMatchObject({ enabled: false, startedAt: "2026-12-11T00:00:00Z" });
    const withO = setOutcome(on, { date: "d", customerId: "a", result: "hold", at: "t", via: "task" });
    expect(clearOutcome(withO, "d", "a", "pilot")).toBe(withO);
    expect(clearOutcome(withO, "d", "a", "task").outcomes).toHaveLength(0);
    expect(resultFromTask("done", "reserved")).toBe("reserved");
    expect(resultFromTask("done", "contacted", true)).toBe("declined");
    expect(resultFromTask("hold")).toBe("hold");
  });

  it("연락 의사 — 같은 값이면 그대로 · 해제해도 기록은 남는다", () => {
    const a = setContactPref([], "c1", true, "2026-12-11T01:00:00Z", "s1", "전화 싫으심");
    expect(a[0]).toMatchObject({ optOut: true, since: "2026-12-11", note: "전화 싫으심" });
    expect(setContactPref(a, "c1", true, "2026-12-12T00:00:00Z")).toBe(a);
    const b = setContactPref(a, "c1", false, "2026-12-13T00:00:00Z");
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ optOut: false, since: "2026-12-11", changedAt: "2026-12-13T00:00:00Z" });
  });

  it("깨진 저장 자료는 못 읽는 줄만 뺀다", () => {
    const s = sanitizePilot({
      enabled: true,
      days: [{ date: "2026-12-11", savedAt: "t", legacy: [{ customerId: "a" }, {}], system: "x" }, { date: "nope" }],
      outcomes: [{ date: "2026-12-11", customerId: "a", result: "contacted", at: "t" }, { result: "made-up" }],
    });
    expect(s.enabled).toBe(true);
    expect(s.days).toHaveLength(1);
    expect(s.days[0].legacy).toHaveLength(1);
    expect(s.days[0].system).toEqual([]);
    expect(s.outcomes).toHaveLength(1);
    expect(sanitizePilot(null)).toEqual(EMPTY_PILOT);
  });
});

describe("잘못 누른 「연락 원치 않음」 되돌리기", () => {
  it("같은 순간에 생긴 연락 원치 않음만 해제하고, 따로 남긴 기록은 그대로", async () => {
    const { undoDeclined } = await import("./state");
    const at = "2026-12-11T02:00:00Z";
    const prefs = setContactPref([], "c1", true, at);
    const before = { date: "2026-12-11", customerId: "c1", result: "declined" as const, at, via: "pilot" as const };
    const undone = undoDeclined(prefs, "c1", before, "2026-12-11T02:01:00Z");
    expect(undone[0].optOut).toBe(false);
    // 고객 상세에서 다른 때 남긴 기록이면 건드리지 않는다
    const other = setContactPref([], "c1", true, "2026-12-10T01:00:00Z");
    expect(undoDeclined(other, "c1", before, "2026-12-11T02:01:00Z")).toBe(other);
    expect(undoDeclined(prefs, "c1", { ...before, result: "contacted" }, "x")).toBe(prefs);
  });
});
