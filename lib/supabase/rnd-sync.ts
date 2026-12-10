"use client";

/**
 * 제품 연구 자료 동기화 — 기존 동기화 한 바퀴 뒤에 덧붙는다
 * ========================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 기존 동기화(sync.ts · merge.ts)는 건드리지 않는다. 그 한 바퀴가 끝난 뒤
 * 여기서 제품 연구 표 여섯 개를 따로 받고, 합치고, 바뀐 줄만 올린다.
 *
 * - supabase/rnd.sql 을 아직 올리지 않은 매장이면 표가 없다는 답이 온다.
 *   그때는 조용히 「서버 미준비」 로 두고 이 기기에만 저장한다 — 기존
 *   동기화를 실패로 만들지 않는다.
 * - 직원(STAFF)은 반응 · 후속 업무만 올린다. 제조 기록 · 결정은 RLS 가
 *   ADMIN 만 쓰게 막으므로 애초에 보내지 않는다.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { EMPTY_RND, type RndState } from "@/lib/rnd/types";
import {
  decisionToRow,
  feedbackToRow,
  followupToRow,
  mergeRnd,
  productToRow,
  rowsToRnd,
  trialToRow,
  versionToRow,
} from "./rnd-mappers";
import { toUuid } from "./ids";

type Err = { code?: string; message?: string } | null;

/** 표가 아직 없다는 답인가 (rnd.sql 미적용) */
export function isMissingTable(e: Err): boolean {
  if (!e) return false;
  return (
    e.code === "42P01" ||
    e.code === "PGRST205" ||
    /does not exist|schema cache|Could not find the table/i.test(e.message ?? "")
  );
}

export type RndSyncResult = "ok" | "not_ready";

export async function pullRnd(
  sb: SupabaseClient,
  branchId: string,
): Promise<RndState | null> {
  const bid = toUuid(branchId);
  const q = (t: string) => sb.from(t).select("*").eq("branch_id", bid);
  const [p, v, t, f, d, u] = await Promise.all([
    q("rnd_products"),
    q("rnd_product_versions"),
    q("rnd_trials"),
    q("rnd_visit_feedback"),
    q("rnd_suggestion_decisions"),
    q("rnd_followups"),
  ]);
  const errs = [p, v, t, f, d, u].map((x) => x.error as Err);
  if (errs.some(isMissingTable)) return null;
  const firstErr = errs.find(Boolean);
  if (firstErr) throw new Error(firstErr.message ?? "제품 연구 자료를 받지 못했습니다");
  return rowsToRnd({
    products: p.data ?? [],
    versions: v.data ?? [],
    trials: t.data ?? [],
    feedback: f.data ?? [],
    decisions: d.data ?? [],
    followups: u.data ?? [],
  });
}

/**
 * 바뀐 줄만 올린다. sent 에는 지난번에 올린 줄의 모양을 기억해 둔다
 * (사진이 든 버전을 매번 통째로 다시 보내지 않으려고).
 */
export async function pushRnd(
  sb: SupabaseClient,
  branchId: string,
  rnd: RndState,
  sent: Map<string, string>,
  opts: { isAdmin: boolean },
): Promise<RndSyncResult> {
  const tables: Array<[string, Array<Record<string, unknown>>, string, boolean]> = [
    ["rnd_products", rnd.products.map((x) => productToRow(x, branchId)), "id", true],
    ["rnd_product_versions", rnd.versions.map((x) => versionToRow(x, branchId)), "id", true],
    ["rnd_trials", rnd.trials.map((x) => trialToRow(x, branchId)), "id", true],
    ["rnd_suggestion_decisions", rnd.decisions.map((x) => decisionToRow(x, branchId)), "branch_id,suggestion_id", true],
    ["rnd_visit_feedback", rnd.feedback.map((x) => feedbackToRow(x, branchId)), "visit_id", false],
    ["rnd_followups", rnd.followups.map((x) => followupToRow(x, branchId)), "id", false],
  ];
  for (const [table, rows, onConflict, adminOnly] of tables) {
    if (adminOnly && !opts.isAdmin) continue;
    const keyOf = (r: Record<string, unknown>) =>
      `${table}:${onConflict.split(",").map((k) => String(r[k])).join("|")}`;
    const changed = rows.filter((r) => sent.get(keyOf(r)) !== JSON.stringify(r));
    if (changed.length === 0) continue;
    const { error } = await sb.from(table).upsert(changed, { onConflict });
    if (isMissingTable(error as Err)) return "not_ready";
    if (error) throw new Error((error as Err)?.message ?? "제품 연구 자료를 올리지 못했습니다");
    for (const r of changed) sent.set(keyOf(r), JSON.stringify(r));
  }
  return "ok";
}

/**
 * 한 바퀴: 받기 → 합치기 → (바뀌었으면 화면 반영) → 올리기.
 * 합친 결과가 이 기기 것과 같으면 화면을 건드리지 않는다 (불필요한 재저장 방지).
 */
export async function syncRnd(
  sb: SupabaseClient,
  branchId: string,
  local: RndState,
  apply: (next: RndState) => void,
  sent: Map<string, string>,
  opts: { isAdmin: boolean },
): Promise<RndSyncResult> {
  const server = await pullRnd(sb, branchId);
  if (!server) return "not_ready";
  const merged = mergeRnd(local, server);
  // 순서만 다른 것은 바뀐 것이 아니다 — 같은 규칙으로 정렬한 이 기기 것과 비교
  if (JSON.stringify(merged) !== JSON.stringify(mergeRnd(local, EMPTY_RND))) apply(merged);
  return pushRnd(sb, branchId, merged, sent, opts);
}
