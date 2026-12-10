"use client";

/**
 * 현장 실증 · 연락 의사 동기화 — 제품 연구 동기화 뒤에 덧붙는다
 * ==========================================================
 *
 * 【개발 마감 · 공식 접수일 뒤 추가】 기존 동기화(sync.ts · merge.ts · rnd-sync.ts)는
 * 건드리지 않는다. 같은 방식(받기 → 합치기 → 바뀐 줄만 올리기)으로 표 넷을 따로 돈다.
 *
 * - supabase/pilot.sql 을 아직 올리지 않은 매장이면 「서버 미준비」 로 두고 이 기기에만 저장.
 * - 직원(STAFF)은 결과 · 연락 의사만 올린다. 켜기/끄기 · 명단은 RLS 가 ADMIN 만 쓰게 막는다.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { EMPTY_PILOT, type ContactPref, type PilotState } from "@/lib/pilot/types";
import { mergeContactPrefs, mergePilot } from "@/lib/pilot/state";
import {
  dayToRow,
  normalizePilotIds,
  normalizePrefIds,
  outcomeToRow,
  prefToRow,
  rowsToPilot,
  rowsToPrefs,
  settingsToRow,
} from "./pilot-mappers";
import { toUuid } from "./ids";
import { isMissingTable } from "./rnd-sync";

type Err = { code?: string; message?: string } | null;
export type PilotSyncResult = "ok" | "not_ready";

export async function pullPilot(
  sb: SupabaseClient,
  branchId: string,
): Promise<{ pilot: PilotState; prefs: ContactPref[] } | null> {
  const bid = toUuid(branchId);
  const q = (t: string) => sb.from(t).select("*").eq("branch_id", bid);
  const [s, d, o, p] = await Promise.all([
    q("pilot_settings"),
    q("pilot_days"),
    q("pilot_outcomes"),
    q("contact_prefs"),
  ]);
  const errs = [s, d, o, p].map((x) => x.error as Err);
  if (errs.some(isMissingTable)) return null;
  const firstErr = errs.find(Boolean);
  if (firstErr) throw new Error(firstErr.message ?? "실증 자료를 받지 못했습니다");
  return {
    pilot: rowsToPilot({ settings: s.data ?? [], days: d.data ?? [], outcomes: o.data ?? [] }),
    prefs: rowsToPrefs(p.data ?? []),
  };
}

export async function pushPilot(
  sb: SupabaseClient,
  branchId: string,
  pilot: PilotState,
  prefs: ContactPref[],
  sent: Map<string, string>,
  opts: { isAdmin: boolean },
): Promise<PilotSyncResult> {
  const tables: Array<[string, Array<Record<string, unknown>>, string, boolean]> = [
    ["pilot_settings", pilot.startedAt || pilot.stoppedAt ? [settingsToRow(pilot, branchId)] : [], "branch_id", true],
    // 검증용 가상 자료로 만든 명단은 올리지 않는다
    ["pilot_days", pilot.days.filter((d) => !d.virtual).map((d) => dayToRow(d, branchId)), "branch_id,date", true],
    ["pilot_outcomes", pilot.outcomes.map((o) => outcomeToRow(o, branchId)), "branch_id,date,customer_id", false],
    ["contact_prefs", prefs.map((p) => prefToRow(p, branchId)), "branch_id,customer_id", false],
  ];
  for (const [table, rows, onConflict, adminOnly] of tables) {
    if (adminOnly && !opts.isAdmin) continue;
    const keyOf = (r: Record<string, unknown>) =>
      `${table}:${onConflict.split(",").map((k) => String(r[k])).join("|")}`;
    const changed = rows.filter((r) => sent.get(keyOf(r)) !== JSON.stringify(r));
    if (changed.length === 0) continue;
    const { error } = await sb.from(table).upsert(changed, { onConflict });
    if (isMissingTable(error as Err)) return "not_ready";
    if (error) throw new Error((error as Err)?.message ?? "실증 자료를 올리지 못했습니다");
    for (const r of changed) sent.set(keyOf(r), JSON.stringify(r));
  }
  return "ok";
}

/** 한 바퀴: 받기 → 합치기 → (바뀌었으면 화면 반영) → 올리기 */
export async function syncPilot(
  sb: SupabaseClient,
  branchId: string,
  local: { pilot: PilotState; prefs: ContactPref[] },
  apply: (next: { pilot: PilotState; prefs: ContactPref[] }) => void,
  sent: Map<string, string>,
  opts: { isAdmin: boolean },
): Promise<PilotSyncResult> {
  const server = await pullPilot(sb, branchId);
  if (!server) return "not_ready";
  const L = { pilot: normalizePilotIds(local.pilot), prefs: normalizePrefIds(local.prefs) };
  const merged = {
    pilot: mergePilot(L.pilot, server.pilot),
    prefs: mergeContactPrefs(L.prefs, server.prefs),
  };
  const same =
    JSON.stringify(merged.pilot) === JSON.stringify(mergePilot(L.pilot, EMPTY_PILOT)) &&
    JSON.stringify(merged.prefs) === JSON.stringify(mergeContactPrefs(L.prefs, [])) &&
    JSON.stringify(L) === JSON.stringify(local);
  if (!same) apply(merged);
  return pushPilot(sb, branchId, merged.pilot, merged.prefs, sent, opts);
}
