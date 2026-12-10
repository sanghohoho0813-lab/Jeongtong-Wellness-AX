import { describe, expect, it } from "vitest";
import { feedbackToRow, mergeRnd, normalizeIds, rowsToRnd, versionToRow } from "./rnd-mappers";
import { EMPTY_RND, RndState } from "@/lib/rnd/types";
import { testV1 } from "@/lib/rnd/verification/fixture";
import { toUuid } from "./ids";

const fb = (visitId: string, sat: 1 | 2 | 3 | 4 | 5, at: string) => ({
  visitId, productVersionId: testV1.id, satisfaction: sat, discomforts: [], recordedAt: at,
});

describe("제품 연구 ↔ Supabase 행", () => {
  it("버전을 행으로 바꿨다가 되돌리면 같은 내용이다 (id 는 uuid 로)", () => {
    const row = versionToRow(testV1, "branch-main");
    const back = rowsToRnd({ products: [], versions: [row], trials: [], feedback: [], decisions: [], followups: [] });
    expect(back.versions[0].id).toBe(toUuid(testV1.id));
    expect(back.versions[0].ingredients).toEqual(testV1.ingredients);
    expect(back.versions[0].conditions).toEqual(testV1.conditions);
    expect(back.versions[0].madeAt).toBe("2026-09-01");
  });

  it("반응 행 — 범위 밖 값은 서버에서 와도 걸러진다", () => {
    const row = { ...feedbackToRow(fb("v-1", 4, "2026-09-01T00:00:00Z"), "b"), discomforts: ["too_hot", "bad"] };
    const back = rowsToRnd({ products: [], versions: [], trials: [], feedback: [row], decisions: [], followups: [] });
    expect(back.feedback[0].discomforts).toEqual(["too_hot"]);
    expect(back.feedback[0].visitId).toBe(toUuid("v-1"));
  });

  it("합치기 — 한쪽에만 있으면 넣고, 같은 방문이면 나중에 적은 것", () => {
    const local: RndState = { ...EMPTY_RND, feedback: [fb("v-1", 3, "2026-09-02T00:00:00Z"), fb("v-2", 5, "2026-09-01T00:00:00Z")] };
    const server: RndState = { ...EMPTY_RND, feedback: [fb(toUuid("v-1"), 4, "2026-09-03T00:00:00Z"), fb(toUuid("v-3"), 2, "2026-09-01T00:00:00Z")] };
    const m = mergeRnd(local, server);
    const by = new Map(m.feedback.map((f) => [f.visitId, f.satisfaction]));
    expect(by.get(toUuid("v-1"))).toBe(4);
    expect(by.get(toUuid("v-2"))).toBe(5);
    expect(by.get(toUuid("v-3"))).toBe(2);
    expect(m.feedback).toHaveLength(3);
  });

  it("합친 결과를 다시 합쳐도 같다 — 동기화가 스스로를 계속 부르지 않는다", () => {
    const server: RndState = { ...EMPTY_RND, versions: [testV1], feedback: [fb("v-9", 4, "2026-09-03T00:00:00Z")] };
    const once = mergeRnd(EMPTY_RND, server);
    expect(JSON.stringify(mergeRnd(once, server))).toBe(JSON.stringify(mergeRnd(once, EMPTY_RND)));
  });

  it("짧은 id 로 적힌 이 기기 자료도 서버 모양(uuid)으로 맞춰진다", () => {
    const n = normalizeIds({ ...EMPTY_RND, feedback: [fb("v-1", 3, "x")] });
    expect(n.feedback[0].visitId).toBe(toUuid("v-1"));
    expect(n.feedback[0].productVersionId).toBe(toUuid(testV1.id));
  });
});
