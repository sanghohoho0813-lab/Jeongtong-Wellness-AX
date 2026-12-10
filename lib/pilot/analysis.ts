/**
 * 실증 결과 — 두 명단의 차이 · 하루 · 한 주 · 원본 CSV
 * ===================================================
 *
 * 숫자는 모두 저장된 명단 · 직원이 누른 결과 · 실제 방문 기록에서만 센다.
 * 아직 알 수 없는 칸(14일이 지나지 않은 방문 여부)은 「기다리는 중」 으로 둔다.
 * 어느 쪽이 낫다는 판정은 하지 않는다 — 판정 기준은 FIELD_PILOT_PLAN 에서 미리 정했다.
 */

import type { Visit } from "@/lib/types";
import { toUuid } from "@/lib/supabase/ids";
import { diffDays, localDateOf, toTimestamp } from "@/lib/utils/date";
import {
  PILOT_RESULT_LABELS,
  type PilotDay,
  type PilotItem,
  type PilotOutcome,
  type PilotResult,
} from "./types";

/** 명단 뒤 실제 방문을 보는 기간 */
export const FOLLOW_DAYS = 14;

export type Side = "both" | "system" | "legacy";
export const SIDE_LABELS: Record<Side, string> = {
  both: "둘 다 고름",
  system: "시스템만 고름",
  legacy: "기존 방식만 고름",
};

export interface DiffRow {
  customerId: string;
  side: Side;
  system?: PilotItem;
  legacy?: PilotItem;
  outcome?: PilotOutcome;
  optedOut: boolean;
}

export interface DayDiff {
  both: DiffRow[];
  system: DiffRow[];
  legacy: DiffRow[];
}

/** 고객 번호 — CSV · 보고서에서 이름 대신 쓴다 (같은 고객은 늘 같은 번호) */
export function customerCode(customerId: string): string {
  return `C-${toUuid(customerId).replace(/-/g, "").slice(0, 6).toUpperCase()}`;
}

export function outcomeKey(date: string, customerId: string) {
  return `${date}|${customerId}`;
}

export function outcomeIndex(outcomes: PilotOutcome[]): Map<string, PilotOutcome> {
  const m = new Map<string, PilotOutcome>();
  for (const o of outcomes) m.set(outcomeKey(o.date, o.customerId), o);
  return m;
}

export function diffDay(day: PilotDay, outcomes: Map<string, PilotOutcome>): DayDiff {
  const sys = new Map(day.system.map((x) => [x.customerId, x]));
  const leg = new Map(day.legacy.map((x) => [x.customerId, x]));
  const opted = new Set(day.optedOut);
  const out: DayDiff = { both: [], system: [], legacy: [] };
  const row = (id: string, side: Side): DiffRow => ({
    customerId: id,
    side,
    system: sys.get(id),
    legacy: leg.get(id),
    outcome: outcomes.get(outcomeKey(day.date, id)),
    optedOut: opted.has(id),
  });
  for (const s of day.system) out[leg.has(s.customerId) ? "both" : "system"].push(row(s.customerId, leg.has(s.customerId) ? "both" : "system"));
  for (const l of day.legacy) if (!sys.has(l.customerId)) out.legacy.push(row(l.customerId, "legacy"));
  return out;
}

/**
 * 명단을 저장한 뒤 FOLLOW_DAYS 일 안에 실제 방문(이용)이 있었나 — 아직 모르면 undefined.
 * 같은 날이라도 명단 저장 시각 뒤에 오신 방문은 센다.
 */
export function visitedAfter(
  customerId: string,
  day: Pick<PilotDay, "date" | "savedAt">,
  visits: Visit[],
  today: string,
): boolean | undefined {
  const saved = toTimestamp(day.savedAt);
  const hit = visits.some((v) => {
    if (v.customerId !== customerId || v.type !== "visit") return false;
    const ts = toTimestamp(v.visitedAt);
    const gap = diffDays(localDateOf(v.visitedAt), day.date);
    return gap >= 0 && gap <= FOLLOW_DAYS && (Number.isNaN(ts) || Number.isNaN(saved) ? gap > 0 : ts > saved);
  });
  if (hit) return true;
  return diffDays(today, day.date) > FOLLOW_DAYS ? false : undefined;
}

/** 한 명단(기존 · 시스템)의 하루 숫자 */
export interface ListStat {
  n: number;
  /** 결과를 남긴 분 */
  recorded: number;
  /** 연락이 닿은 분 (연락 완료 · 재방문 예약 · 연락 원치 않음) */
  reached: number;
  reserved: number;
  noAnswer: number;
  declined: number;
  /** 연락을 남겼는데 그때 이미 예정일이 있었던 분 (지나친 연락 후보) */
  contactedWithPlan: number;
  /** 연락 원치 않음이라 연락하지 않은 분 */
  excluded: number;
  /** 14일 안 실제 방문 — 셀 수 있는 분 중 */
  visited: number;
  visitKnown: number;
}

const REACHED: PilotResult[] = ["contacted", "reserved", "declined"];
const CONTACTED: PilotResult[] = ["contacted", "reserved", "no_answer", "declined"];

function listStat(
  items: PilotItem[],
  day: PilotDay,
  outcomes: Map<string, PilotOutcome>,
  visits: Visit[],
  today: string,
): ListStat {
  const opted = new Set(day.optedOut);
  const s: ListStat = {
    n: items.length,
    recorded: 0,
    reached: 0,
    reserved: 0,
    noAnswer: 0,
    declined: 0,
    contactedWithPlan: 0,
    excluded: 0,
    visited: 0,
    visitKnown: 0,
  };
  for (const it of items) {
    const o = outcomes.get(outcomeKey(day.date, it.customerId));
    if (opted.has(it.customerId)) s.excluded++;
    if (o) {
      s.recorded++;
      if (REACHED.includes(o.result)) s.reached++;
      if (o.result === "reserved") s.reserved++;
      if (o.result === "no_answer") s.noAnswer++;
      if (o.result === "declined") s.declined++;
      if (CONTACTED.includes(o.result) && it.hadPlan) s.contactedWithPlan++;
    }
    const v = visitedAfter(it.customerId, day, visits, today);
    if (v !== undefined) {
      s.visitKnown++;
      if (v) s.visited++;
    }
  }
  return s;
}

export interface DaySummary {
  date: string;
  savedAt: string;
  virtual: boolean;
  customersTotal: number;
  both: number;
  systemOnly: number;
  legacyOnly: number;
  system: ListStat;
  legacy: ListStat;
}

export function summarizeDay(
  day: PilotDay,
  outcomes: Map<string, PilotOutcome>,
  visits: Visit[],
  today: string,
): DaySummary {
  const d = diffDay(day, outcomes);
  return {
    date: day.date,
    savedAt: day.savedAt,
    virtual: !!day.virtual,
    customersTotal: day.customersTotal,
    both: d.both.length,
    systemOnly: d.system.length,
    legacyOnly: d.legacy.length,
    system: listStat(day.system, day, outcomes, visits, today),
    legacy: listStat(day.legacy, day, outcomes, visits, today),
  };
}

/** 그 날이 든 주의 월요일 (YYYY-MM-DD) */
export function weekStart(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // 월 0 … 일 6
  dt.setUTCDate(dt.getUTCDate() - dow);
  return dt.toISOString().slice(0, 10);
}

export interface WeekSummary {
  week: string;
  days: number;
  both: number;
  systemOnly: number;
  legacyOnly: number;
  system: ListStat;
  legacy: ListStat;
}

function addStat(a: ListStat, b: ListStat): ListStat {
  const out = { ...a };
  for (const k of Object.keys(b) as Array<keyof ListStat>) out[k] = a[k] + b[k];
  return out;
}

const ZERO: ListStat = {
  n: 0,
  recorded: 0,
  reached: 0,
  reserved: 0,
  noAnswer: 0,
  declined: 0,
  contactedWithPlan: 0,
  excluded: 0,
  visited: 0,
  visitKnown: 0,
};

export function summarizeWeeks(daySummaries: DaySummary[]): WeekSummary[] {
  const m = new Map<string, WeekSummary>();
  for (const d of daySummaries) {
    const w = weekStart(d.date);
    const cur = m.get(w) ?? {
      week: w,
      days: 0,
      both: 0,
      systemOnly: 0,
      legacyOnly: 0,
      system: { ...ZERO },
      legacy: { ...ZERO },
    };
    cur.days++;
    cur.both += d.both;
    cur.systemOnly += d.systemOnly;
    cur.legacyOnly += d.legacyOnly;
    cur.system = addStat(cur.system, d.system);
    cur.legacy = addStat(cur.legacy, d.legacy);
    m.set(w, cur);
  }
  return [...m.values()].sort((a, b) => b.week.localeCompare(a.week));
}

// ---------- 원본 CSV ----------

const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
const yn = (b: boolean | undefined) => (b === undefined ? "" : b ? "Y" : "N");

export const PILOT_CSV_HEADER = [
  "날짜",
  "고객번호",
  "구분",
  "기존방식_고름",
  "기존방식_출처",
  "기존방식_근거",
  "시스템_고름",
  "시스템_순위",
  "시스템_점수",
  "시스템_유형",
  "시스템_근거",
  "저장시_예정일있음",
  "연락원치않음",
  "처리결과",
  "기록경로",
  "기록시각",
  "14일안_방문",
  "명단저장시각",
  "가상자료",
];

/**
 * 실증 원본 — 그날 두 명단에 든 분 한 줄씩.
 * 이름 · 연락처는 넣지 않는다 (고객번호만). 메모도 넣지 않는다.
 */
export function pilotCsv(
  days: PilotDay[],
  outcomes: PilotOutcome[],
  visits: Visit[],
  today: string,
  categoryLabel: (c: string) => string = (c) => c,
): string {
  const idx = outcomeIndex(outcomes);
  const lines = [PILOT_CSV_HEADER.map(q).join(",")];
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const d = diffDay(day, idx);
    for (const r of [...d.both, ...d.system, ...d.legacy]) {
      const v = visitedAfter(r.customerId, day, visits, today);
      lines.push(
        [
          day.date,
          customerCode(r.customerId),
          SIDE_LABELS[r.side],
          yn(!!r.legacy),
          r.legacy ? (r.legacy.by === "staff" ? "직원 추가" : "점검표") : "",
          r.legacy?.reasons.join(" / ") ?? "",
          yn(!!r.system),
          r.system?.rank ?? "",
          r.system?.score ?? "",
          r.system?.category ? categoryLabel(r.system.category) : "",
          r.system?.reasons.join(" / ") ?? "",
          yn((r.system ?? r.legacy)!.hadPlan),
          yn(r.optedOut),
          r.outcome ? PILOT_RESULT_LABELS[r.outcome.result] : "",
          r.outcome ? (r.outcome.via === "task" ? "오늘 챙길 고객" : "실증 화면") : "",
          r.outcome?.at ?? "",
          v === undefined ? "기다리는 중" : yn(v),
          day.savedAt,
          yn(!!day.virtual),
        ]
          .map(q)
          .join(","),
      );
    }
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}

export const PILOT_DAILY_CSV_HEADER = [
  "날짜",
  "고객수",
  "기존방식_명단",
  "시스템_명단",
  "둘다",
  "시스템만",
  "기존방식만",
  "기존방식_결과기록",
  "시스템_결과기록",
  "기존방식_연락닿음",
  "시스템_연락닿음",
  "기존방식_재방문예약",
  "시스템_재방문예약",
  "기존방식_원치않음",
  "시스템_원치않음",
  "기존방식_예정있는데연락",
  "시스템_예정있는데연락",
  "기존방식_14일안방문",
  "기존방식_방문확인가능",
  "시스템_14일안방문",
  "시스템_방문확인가능",
  "가상자료",
];

export function pilotDailyCsv(summaries: DaySummary[]): string {
  const lines = [PILOT_DAILY_CSV_HEADER.map(q).join(",")];
  for (const s of [...summaries].sort((a, b) => a.date.localeCompare(b.date))) {
    lines.push(
      [
        s.date,
        s.customersTotal,
        s.legacy.n,
        s.system.n,
        s.both,
        s.systemOnly,
        s.legacyOnly,
        s.legacy.recorded,
        s.system.recorded,
        s.legacy.reached,
        s.system.reached,
        s.legacy.reserved,
        s.system.reserved,
        s.legacy.declined,
        s.system.declined,
        s.legacy.contactedWithPlan,
        s.system.contactedWithPlan,
        s.legacy.visited,
        s.legacy.visitKnown,
        s.system.visited,
        s.system.visitKnown,
        yn(s.virtual),
      ]
        .map(q)
        .join(","),
    );
  }
  return "﻿" + lines.join("\r\n") + "\r\n";
}
