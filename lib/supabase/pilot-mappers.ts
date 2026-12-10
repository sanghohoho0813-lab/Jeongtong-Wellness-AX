/**
 * 현장 실증 · 연락 의사 ↔ Supabase 행 (supabase/pilot.sql)
 * =====================================================
 *
 * 고객 · 직원 id 는 서버 기본키와 같은 uuid 로 바꿔 올린다 (ids.ts — 같은 입력이면 늘 같은 값).
 * 명단(jsonb) 안의 고객 id 도 같이 바꾼다. 이름 · 연락처는 행에 없다.
 */

import type { ContactPref, PilotDay, PilotItem, PilotOutcome, PilotState } from "@/lib/pilot/types";
import { sanitizeContactPrefs, sanitizePilot } from "@/lib/pilot/state";
import { toUuid, toUuidOpt } from "./ids";

type Row = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);

const items = (list: PilotItem[]) => list.map((x) => ({ ...x, customerId: toUuid(x.customerId) }));

export function normalizePilotIds(p: PilotState): PilotState {
  return {
    ...p,
    days: p.days.map((d) => ({
      ...d,
      savedBy: d.savedBy ? toUuid(d.savedBy) : undefined,
      legacy: items(d.legacy),
      system: items(d.system),
      optedOut: d.optedOut.map(toUuid),
    })),
    outcomes: p.outcomes.map((o) => ({
      ...o,
      customerId: toUuid(o.customerId),
      staffId: o.staffId ? toUuid(o.staffId) : undefined,
    })),
  };
}

export function normalizePrefIds(prefs: ContactPref[]): ContactPref[] {
  return prefs.map((p) => ({
    ...p,
    customerId: toUuid(p.customerId),
    staffId: p.staffId ? toUuid(p.staffId) : undefined,
  }));
}

export function settingsToRow(p: PilotState, branchId: string): Row {
  return {
    branch_id: toUuid(branchId),
    enabled: p.enabled,
    started_at: p.startedAt ?? null,
    stopped_at: p.stoppedAt ?? null,
  };
}

export function dayToRow(d: PilotDay, branchId: string): Row {
  return {
    branch_id: toUuid(branchId),
    date: d.date,
    saved_at: d.savedAt,
    saved_by_staff_id: toUuidOpt(d.savedBy),
    customers_total: d.customersTotal,
    legacy_label: d.legacyLabel,
    legacy_params: d.legacyParams,
    engine_label: d.engineLabel,
    legacy: items(d.legacy),
    system: items(d.system),
    opted_out: d.optedOut.map(toUuid),
    virtual: !!d.virtual,
  };
}

export function outcomeToRow(o: PilotOutcome, branchId: string): Row {
  return {
    branch_id: toUuid(branchId),
    date: o.date,
    customer_id: toUuid(o.customerId),
    result: o.result,
    at: o.at,
    staff_id: toUuidOpt(o.staffId),
    note: o.note ?? null,
    via: o.via,
  };
}

export function prefToRow(p: ContactPref, branchId: string): Row {
  return {
    branch_id: toUuid(branchId),
    customer_id: toUuid(p.customerId),
    opt_out: p.optOut,
    since: p.since ?? null,
    changed_at: p.changedAt,
    staff_id: toUuidOpt(p.staffId),
    note: p.note ?? null,
  };
}

/** timestamptz 는 서버가 다른 표기로 돌려준다 — 같은 순간이면 앱이 쓰던 표기(ISO)로 맞춘다 */
const iso = (v: unknown) => {
  const s = str(v);
  if (!s) return undefined;
  const t = new Date(s).getTime();
  return Number.isNaN(t) ? s : new Date(t).toISOString();
};

export function rowsToPilot(r: { settings: Row[]; days: Row[]; outcomes: Row[] }): PilotState {
  const s = r.settings[0];
  return sanitizePilot({
    enabled: !!s?.enabled,
    startedAt: iso(s?.started_at),
    stoppedAt: iso(s?.stopped_at),
    days: r.days.map((d) => ({
      date: str(d.date)?.slice(0, 10),
      savedAt: iso(d.saved_at),
      savedBy: str(d.saved_by_staff_id),
      customersTotal: Number(d.customers_total ?? 0),
      legacyLabel: str(d.legacy_label) ?? "",
      legacyParams: d.legacy_params,
      engineLabel: str(d.engine_label) ?? "",
      legacy: d.legacy,
      system: d.system,
      optedOut: d.opted_out,
      virtual: d.virtual ? true : undefined,
    })),
    outcomes: r.outcomes.map((o) => ({
      date: str(o.date)?.slice(0, 10),
      customerId: str(o.customer_id),
      result: o.result,
      at: iso(o.at),
      staffId: str(o.staff_id),
      note: str(o.note),
      via: o.via === "task" ? "task" : "pilot",
    })),
  });
}

export function rowsToPrefs(rows: Row[]): ContactPref[] {
  return sanitizeContactPrefs(
    rows.map((p) => ({
      customerId: str(p.customer_id),
      optOut: !!p.opt_out,
      since: str(p.since)?.slice(0, 10),
      changedAt: iso(p.changed_at),
      staffId: str(p.staff_id),
      note: str(p.note),
    })),
  );
}
