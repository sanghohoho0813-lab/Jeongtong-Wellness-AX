/**
 * 실증 자료 — 읽기 보정 · 합치기 · 바꾸기 (순수 함수)
 * ================================================
 *
 * 스토어 · 동기화 · 백업이 모두 이 함수들만 거친다.
 */

import { localDateOf } from "@/lib/utils/date";
import {
  type ContactPref,
  EMPTY_PILOT,
  PILOT_RESULT_LABELS,
  type PilotDay,
  type PilotItem,
  type PilotOutcome,
  type PilotResult,
  type PilotState,
} from "./types";

const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;
const arr = <T>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const isDate = (v: unknown): v is string => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);

function cleanItems(v: unknown): PilotItem[] {
  return arr<PilotItem>(v)
    .filter((x) => x && isStr(x.customerId))
    .map((x) => ({
      ...x,
      reasons: arr<string>(x.reasons).filter(isStr),
      action: isStr(x.action) ? x.action : "",
      hadPlan: !!x.hadPlan,
    }));
}

/** 저장된 실증 자료를 믿을 수 있는 모양으로 — 못 읽는 줄은 뺀다 */
export function sanitizePilot(raw: unknown): PilotState {
  if (!raw || typeof raw !== "object") return { ...EMPTY_PILOT };
  const r = raw as Partial<PilotState>;
  const days = arr<PilotDay>(r.days)
    .filter((d) => d && isDate(d.date) && isStr(d.savedAt))
    .map((d) => ({
      ...d,
      legacy: cleanItems(d.legacy),
      system: cleanItems(d.system),
      optedOut: arr<string>(d.optedOut).filter(isStr),
      customersTotal: typeof d.customersTotal === "number" ? d.customersTotal : 0,
    }));
  const outcomes = arr<PilotOutcome>(r.outcomes).filter(
    (o) => o && isDate(o.date) && isStr(o.customerId) && o.result in PILOT_RESULT_LABELS && isStr(o.at),
  );
  return {
    enabled: !!r.enabled,
    startedAt: isStr(r.startedAt) ? r.startedAt : undefined,
    stoppedAt: isStr(r.stoppedAt) ? r.stoppedAt : undefined,
    days: dedupeDays(days),
    outcomes: dedupeOutcomes(outcomes),
  };
}

export function sanitizeContactPrefs(raw: unknown): ContactPref[] {
  const list = arr<ContactPref>(raw).filter((p) => p && isStr(p.customerId) && isStr(p.changedAt));
  return dedupePrefs(list.map((p) => ({ ...p, optOut: !!p.optOut })));
}

// ---------- 합치기 (두 기기 · 서버) ----------

/** 같은 날 명단이 둘이면 먼저 저장한 것 — 직원이 더한 분은 합친다 */
function pickDay(a: PilotDay, b: PilotDay): PilotDay {
  const [first, second] = a.savedAt <= b.savedAt ? [a, b] : [b, a];
  const have = new Set(first.legacy.map((x) => x.customerId));
  const added = second.legacy.filter((x) => x.by === "staff" && !have.has(x.customerId));
  return added.length ? { ...first, legacy: [...first.legacy, ...added] } : first;
}

function dedupeDays(days: PilotDay[]): PilotDay[] {
  const m = new Map<string, PilotDay>();
  for (const d of days) {
    const cur = m.get(d.date);
    m.set(d.date, cur ? pickDay(cur, d) : d);
  }
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/** 같은 날 · 같은 분의 결과가 둘이면 나중에 누른 것 */
function dedupeOutcomes(list: PilotOutcome[]): PilotOutcome[] {
  const m = new Map<string, PilotOutcome>();
  for (const o of list) {
    const k = `${o.date}|${o.customerId}`;
    const cur = m.get(k);
    if (!cur || cur.at <= o.at) m.set(k, o);
  }
  return [...m.values()].sort((a, b) => a.date.localeCompare(b.date) || a.customerId.localeCompare(b.customerId));
}

function dedupePrefs(list: ContactPref[]): ContactPref[] {
  const m = new Map<string, ContactPref>();
  for (const p of list) {
    const cur = m.get(p.customerId);
    if (!cur || cur.changedAt <= p.changedAt) m.set(p.customerId, p);
  }
  return [...m.values()].sort((a, b) => a.customerId.localeCompare(b.customerId));
}

export function mergePilot(local: PilotState, server: PilotState): PilotState {
  // 켜고 끈 것은 나중에 바뀐 쪽
  const stamp = (s: PilotState) => s.stoppedAt && (!s.startedAt || s.stoppedAt > s.startedAt) ? s.stoppedAt : (s.startedAt ?? "");
  const head = stamp(server) > stamp(local) ? server : local;
  return {
    enabled: head.enabled,
    startedAt: head.startedAt,
    stoppedAt: head.stoppedAt,
    days: dedupeDays([...local.days, ...server.days]),
    outcomes: dedupeOutcomes([...local.outcomes, ...server.outcomes]),
  };
}

export function mergeContactPrefs(local: ContactPref[], server: ContactPref[]): ContactPref[] {
  return dedupePrefs([...local, ...server]);
}

// ---------- 바꾸기 ----------

export function startPilot(s: PilotState, at: string): PilotState {
  return s.enabled ? s : { ...s, enabled: true, startedAt: at, stoppedAt: undefined };
}

export function stopPilot(s: PilotState, at: string): PilotState {
  return s.enabled ? { ...s, enabled: false, stoppedAt: at } : s;
}

/** 그날 명단은 한 번만 — 이미 있으면 그대로 */
export function addDay(s: PilotState, day: PilotDay): PilotState {
  if (s.days.some((d) => d.date === day.date)) return s;
  return { ...s, days: [...s.days, day].sort((a, b) => a.date.localeCompare(b.date)) };
}

/** 직원이 「기존 방식이라면 연락했을 분」 을 그날 안에만 더한다 */
export function addStaffLegacy(
  s: PilotState,
  date: string,
  item: Omit<PilotItem, "by" | "reasons" | "action"> & { addedAt: string },
): PilotState {
  if (localDateOf(item.addedAt) !== date) return s;
  return {
    ...s,
    days: s.days.map((d) =>
      d.date !== date || d.legacy.some((x) => x.customerId === item.customerId)
        ? d
        : {
            ...d,
            legacy: [
              ...d.legacy,
              {
                ...item,
                by: "staff",
                reasons: ["직원 판단 (그날 직접 더함)"],
                action: "직원 판단 연락",
              },
            ],
          },
    ),
  };
}

export function setOutcome(s: PilotState, o: PilotOutcome): PilotState {
  return { ...s, outcomes: dedupeOutcomes([...s.outcomes.filter((x) => !(x.date === o.date && x.customerId === o.customerId)), o]) };
}

export function clearOutcome(s: PilotState, date: string, customerId: string, via?: PilotOutcome["via"]): PilotState {
  const next = s.outcomes.filter(
    (x) => !(x.date === date && x.customerId === customerId && (!via || x.via === via)),
  );
  return next.length === s.outcomes.length ? s : { ...s, outcomes: next };
}

export function setContactPref(
  prefs: ContactPref[],
  customerId: string,
  optOut: boolean,
  at: string,
  staffId?: string,
  note?: string,
): ContactPref[] {
  const cur = prefs.find((p) => p.customerId === customerId);
  if (cur && cur.optOut === optOut) return prefs;
  const next: ContactPref = {
    customerId,
    optOut,
    since: optOut ? localDateOf(at) : cur?.since,
    changedAt: at,
    staffId,
    note: note?.trim() || undefined,
  };
  return [...prefs.filter((p) => p.customerId !== customerId), next].sort((a, b) =>
    a.customerId.localeCompare(b.customerId),
  );
}

/** 처리결과(「오늘 챙길 고객」) → 실증 결과 */
export function resultFromTask(
  status: "done" | "hold",
  contactResult?: "contacted" | "reserved" | "no_answer" | "not_needed",
  declined?: boolean,
): PilotResult {
  if (declined) return "declined";
  if (status === "hold") return "hold";
  return contactResult ?? "contacted";
}

/**
 * 「연락 원치 않음」 결과를 되돌리거나 다른 결과로 바꾸면, 그 결과와 **같은 순간에**
 * 생긴 연락 원치 않음도 해제한다 (잘못 누른 한 번 때문에 고객이 목록에서 빠지지 않게).
 * 고객 상세 등 다른 곳에서 따로 남긴 기록은 건드리지 않는다.
 */
export function undoDeclined(
  prefs: ContactPref[],
  customerId: string,
  before: PilotOutcome | undefined,
  at: string,
  staffId?: string,
): ContactPref[] {
  if (!before || before.result !== "declined") return prefs;
  const cur = prefs.find((p) => p.customerId === customerId);
  if (!cur || !cur.optOut || cur.changedAt !== before.at) return prefs;
  return setContactPref(prefs, customerId, false, at, staffId, "잘못 누른 결과를 되돌림");
}
