"use client";

/**
 * 제품 연구 — 화면이 쓰는 한 갈래 (계산 결과 + 이름 붙은 동작)
 * ===========================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 화면마다 joinReactions · buildSuggestions 를 따로 부르면 같은 숫자가
 * 화면마다 달라질 수 있다. 여기서 한 번 계산해 같이 쓴다.
 */

import { useCallback, useMemo } from "react";
import { useStore } from "@/lib/data/store";
import { newId } from "@/lib/supabase/ids";
import { todayISO } from "@/lib/utils/date";
import {
  ReactionStats,
  currentVersion,
  joinReactions,
  linkOutcomesToReactions,
  statsForVersion,
} from "./analysis";
import * as A from "./actions";
import {
  buildSuggestions,
  collectingVersionIds,
  followupReactions,
  planDecision,
  splitByDecision,
} from "./suggest";
import type {
  FollowupStatus,
  ProductVersion,
  RndSuggestion,
  RndTrial,
  VisitFeedback,
} from "./types";

export function useRnd() {
  const store = useStore();
  const { rnd, updateRnd, visits, branches, currentStaff, taskOverrides } = store;
  const asOf = todayISO();

  const join = useMemo(
    () => joinReactions(visits, rnd.feedback, rnd.versions, asOf),
    [visits, rnd.feedback, rnd.versions, asOf],
  );

  const statsById = useMemo(() => {
    const m = new Map<string, ReactionStats>();
    for (const v of rnd.versions) m.set(v.id, statsForVersion(v.id, join, asOf));
    return m;
  }, [rnd.versions, join, asOf]);

  const suggestions = useMemo(
    () =>
      buildSuggestions({
        products: rnd.products,
        versions: rnd.versions,
        join,
        asOf,
        followups: rnd.followups,
      }),
    [rnd.products, rnd.versions, join, asOf, rnd.followups],
  );
  const { open: openSuggestions, decided } = useMemo(
    () => splitByDecision(suggestions, rnd.decisions),
    [suggestions, rnd.decisions],
  );

  const feedbackByVisit = useMemo(
    () => new Map(rnd.feedback.map((f) => [f.visitId, f])),
    [rnd.feedback],
  );

  const outcomeLink = useMemo(
    () => linkOutcomesToReactions(taskOverrides, join),
    [taskOverrides, join],
  );
  const followupLinks = useMemo(
    () => followupReactions(rnd.followups, join, visits),
    [rnd.followups, join, visits],
  );

  const current = useMemo(() => currentVersion(rnd.versions), [rnd.versions]);
  const collecting = useMemo(() => collectingVersionIds(rnd.decisions), [rnd.decisions]);

  const productName = useCallback(
    (productId: string) => rnd.products.find((p) => p.id === productId)?.name ?? "제품",
    [rnd.products],
  );
  /** 「정통대왕쑥뜸 v2」 — 없으면 「모름」 */
  const versionName = useCallback(
    (versionId?: string) => {
      const v = rnd.versions.find((x) => x.id === versionId);
      return v ? `${productName(v.productId)} ${v.label}` : "모름";
    },
    [rnd.versions, productName],
  );

  const ctx = useCallback(
    (): A.Ctx => ({
      branchId: branches[0]?.id ?? "branch-main",
      now: new Date().toISOString(),
      staffId: currentStaff?.id,
      newId,
    }),
    [branches, currentStaff],
  );

  // ---------- 동작 ----------

  const addProduct = useCallback(
    (input: { name: string; note?: string }) => {
      const { product } = A.addProduct(rnd, input, ctx());
      updateRnd((r) => (r.products.some((p) => p.id === product.id) ? r : { ...r, products: [...r.products, product] }));
      return product;
    },
    [rnd, ctx, updateRnd],
  );

  const addVersion = useCallback(
    (input: A.NewVersionInput): ProductVersion => {
      const { version } = A.addVersion(rnd, input, ctx());
      updateRnd((r) => (r.versions.some((v) => v.id === version.id) ? r : { ...r, versions: [...r.versions, version] }));
      return version;
    },
    [rnd, ctx, updateRnd],
  );

  const updateVersion = useCallback(
    (id: string, patch: Parameters<typeof A.updateVersion>[2], note?: string) =>
      updateRnd((r) => A.updateVersion(r, id, patch, ctx(), note)),
    [ctx, updateRnd],
  );

  const addTrial = useCallback(
    (input: Omit<RndTrial, "id" | "branchId" | "createdAt" | "updatedAt">): RndTrial => {
      const { trial } = A.addTrial(rnd, input, ctx());
      updateRnd((r) => (r.trials.some((t) => t.id === trial.id) ? r : { ...r, trials: [...r.trials, trial] }));
      return trial;
    },
    [rnd, ctx, updateRnd],
  );

  const updateTrial = useCallback(
    (id: string, patch: Parameters<typeof A.updateTrial>[2]) =>
      updateRnd((r) => A.updateTrial(r, id, patch, ctx())),
    [ctx, updateRnd],
  );

  const saveFeedback = useCallback(
    (visitId: string, input: Omit<VisitFeedback, "visitId" | "recordedAt"> | undefined) =>
      updateRnd((r) => A.setFeedback(r, visitId, input, ctx())),
    [ctx, updateRnd],
  );

  /** 승인 · 보류 — 승인이면 시험 · 후속 업무가 함께 생긴다 */
  const decide = useCallback(
    (s: RndSuggestion, status: "approved" | "rejected", note?: string) => {
      const plan = planDecision(s, status, { ...ctx(), note });
      updateRnd((r) => A.applyDecision(r, plan));
      return plan;
    },
    [ctx, updateRnd],
  );

  const undoDecision = useCallback(
    (suggestionId: string) => updateRnd((r) => A.undoDecision(r, suggestionId)),
    [updateRnd],
  );

  const setFollowup = useCallback(
    (id: string, status: FollowupStatus, note?: string) =>
      updateRnd((r) => A.setFollowupStatus(r, id, status, ctx(), note)),
    [ctx, updateRnd],
  );

  return {
    rnd,
    asOf,
    join,
    statsById,
    suggestions,
    openSuggestions,
    decided,
    feedbackByVisit,
    outcomeLink,
    followupLinks,
    current,
    collecting,
    productName,
    versionName,
    addProduct,
    addVersion,
    updateVersion,
    addTrial,
    updateTrial,
    saveFeedback,
    decide,
    undoDecision,
    setFollowup,
  };
}

export type RndApi = ReturnType<typeof useRnd>;
