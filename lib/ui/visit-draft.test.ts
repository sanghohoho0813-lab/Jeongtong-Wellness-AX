import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { clearVisitDraft, loadVisitDraft, saveVisitDraft } from "./visit-draft";

/* 점검 환경(node)에는 localStorage 가 없어 작은 대역을 세운다 */
class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.has(k) ? this.m.get(k)! : null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

const base = {
  visitDate: "2026-12-10",
  type: "visit",
  programName: "전신 쑥뜸",
  membershipId: "",
  parts: [],
  reaction: "",
  amount: "",
  nextManage: "2026-12-24",
  staffId: "s-1",
  appliedPrefs: [],
};

beforeEach(() => {
  (globalThis as { localStorage?: unknown }).localStorage = new MemoryStorage();
});
afterEach(() => {
  delete (globalThis as { localStorage?: unknown }).localStorage;
});

describe("적다 만 방문 기록 — 고른 반응도 남는다 (제품 연구 1.0)", () => {
  it("반응(버전 · 온열감 · 만족도 · 불편 · 의견)을 그대로 되살린다", () => {
    const rx = { versionId: "pv-1", warmth: 4, satisfaction: 2, discomforts: ["too_hot"], comment: "뜨거웠어요" };
    saveVisitDraft("c-01", { ...base, rx });
    expect(loadVisitDraft("c-01")?.rx).toEqual(rx);
  });

  it("반응 칸이 없던 예전 초안도 그대로 읽힌다", () => {
    saveVisitDraft("c-02", { ...base, reaction: "메모만" });
    const d = loadVisitDraft("c-02");
    expect(d?.reaction).toBe("메모만");
    expect(d?.rx).toBeUndefined();
  });

  it("지우면 남지 않는다", () => {
    saveVisitDraft("c-03", { ...base, rx: { versionId: "", discomforts: [], comment: "x" } });
    clearVisitDraft("c-03");
    expect(loadVisitDraft("c-03")).toBeNull();
  });
});
