import { describe, expect, it } from "vitest";
import type { ReactionStats } from "./analysis";
import { designOf, difficultiesOf, kindOf, twoAnswers } from "./design";
import type { ProductVersion } from "./types";

type V = Pick<ProductVersion, "ingredients" | "spec" | "conditions" | "method">;

/** 시험용 기준 버전 — 지어낸 값 */
const base: V = {
  ingredients: [
    { label: "쑥", value: 40, unit: "g" },
    { label: "특제 반죽", value: 300, unit: "g" },
  ],
  spec: [
    { label: "무게", value: 340, unit: "g" },
    { label: "반죽 두께", value: 5, unit: "mm" },
  ],
  conditions: [{ label: "발효 기간", value: 7, unit: "일" }],
  method: "반죽 발효 → 거즈 위에 펴기 → 쑥 올리기",
};

const withChange = (patch: Partial<V>): V => ({ ...base, ...patch });

function stats(p: Partial<ReactionStats> & { rated: number; visits: number; missingAny?: number }): ReactionStats {
  return {
    visits: p.visits,
    customers: 1,
    withReaction: p.visits - (p.missingAny ?? 0),
    rated: p.rated,
    warmthRated: p.rated,
    missing: { any: p.missingAny ?? 0, satisfaction: 0, warmth: 0 },
    satisfactionDist: [0, 0, 0, 0, 0],
    warmthDist: [0, 0, 0, 0, 0],
    discomfort: { too_hot: 0, weak_heat: 0, cools_fast: 0, smell: 0, smoke: 0, heavy: 0, residue: 0, sting: 0, other: 0 },
    discomfortVisits: 0,
    revisit: { eligible: 0, returned: 0, pending: 0 },
    sufficient: p.rated >= 5,
    visitIds: [],
    from: p.from,
    to: p.to,
  };
}

describe("바뀐 조건의 다섯 종류", () => {
  it("원료 배합 · 반죽 두께 · 제조방법 · 제품 규격 · 기타 제조조건을 가른다", () => {
    expect(designOf(base, withChange({ ingredients: [{ label: "쑥", value: 35, unit: "g" }, base.ingredients[1]] })).kinds).toEqual(["ingredients"]);
    expect(designOf(base, withChange({ spec: [base.spec[0], { label: "반죽 두께", value: 4, unit: "mm" }] })).kinds).toEqual(["thickness"]);
    expect(designOf(base, withChange({ method: "반죽 발효 → 두 번 펴기 → 쑥 올리기" })).kinds).toEqual(["method"]);
    expect(designOf(base, withChange({ spec: [{ label: "무게", value: 320, unit: "g" }, base.spec[1]] })).kinds).toEqual(["spec"]);
    expect(designOf(base, withChange({ conditions: [{ label: "발효 기간", value: 10, unit: "일" }] })).kinds).toEqual(["condition"]);
  });

  it("두께는 제조조건 칸에 적어도 「반죽 두께」 로 본다", () => {
    expect(kindOf({ group: "제조조건", label: "두께" })).toBe("thickness");
  });
});

describe("한 가지만 바꿨나, 여럿을 함께 바꿨나", () => {
  it("한 줄만 바뀌면 단일 조건 시험", () => {
    const d = designOf(base, withChange({ spec: [base.spec[0], { label: "반죽 두께", value: 4, unit: "mm" }] }));
    expect(d.type).toBe("single");
    expect(d.count).toBe(1);
    expect(d.title).toBe("한 가지 조건만 바꾼 시험 — 반죽 두께");
    expect(d.changes[0].line).toBe("반죽 두께 5mm → 4mm");
  });

  it("같은 종류라도 두 줄이 바뀌면 여러 조건 (쑥 · 반죽 둘 다)", () => {
    const d = designOf(base, withChange({ ingredients: [{ label: "쑥", value: 35, unit: "g" }, { label: "특제 반죽", value: 280, unit: "g" }] }));
    expect(d.type).toBe("multi");
    expect(d.count).toBe(2);
    expect(d.kinds).toEqual(["ingredients"]);
  });

  it("시험 자료 v1 → v2 (쑥 · 발효 기간) 는 여러 조건 2가지", () => {
    const d = designOf(base, withChange({
      ingredients: [{ label: "쑥", value: 35, unit: "g" }, base.ingredients[1]],
      conditions: [{ label: "발효 기간", value: 10, unit: "일" }],
    }));
    expect(d.type).toBe("multi");
    expect(d.title).toBe("여러 조건을 함께 바꾼 시험 — 2가지");
    expect(d.kinds).toEqual(["ingredients", "condition"]);
  });

  it("아무것도 안 바뀌면 none", () => {
    expect(designOf(base, base).type).toBe("none");
  });
});

describe("판단하기 어려운 점", () => {
  const single = designOf(base, withChange({ spec: [base.spec[0], { label: "반죽 두께", value: 4, unit: "mm" }] }));
  const hits = (cs: ReturnType<typeof difficultiesOf>) => cs.filter((c) => c.hit).map((c) => c.key);

  it("모두 괜찮으면 걸리는 것 없음 — 그래도 다섯 항목을 다 확인해 보인다", () => {
    const cs = difficultiesOf(
      stats({ rated: 10, visits: 11, missingAny: 1, from: "2026-09-01", to: "2026-09-30" }),
      stats({ rated: 9, visits: 10, missingAny: 1, from: "2026-10-01", to: "2026-10-28" }),
      single,
    );
    expect(cs.length).toBe(5);
    expect(hits(cs)).toEqual([]);
  });

  it("표본 부족은 판정을 막는다", () => {
    const cs = difficultiesOf(stats({ rated: 10, visits: 10 }), stats({ rated: 3, visits: 3 }), single);
    const s = cs.find((c) => c.key === "sample")!;
    expect(s.hit && s.blocks).toBe(true);
    expect(s.value).toBe("개선 전 10건 · 후 3건");
  });

  it("반응 누락 20% 초과 · 기간 30일 넘게 떨어짐 · 길이 2배 넘게 다름 · 여러 조건", () => {
    const multi = designOf(base, withChange({ method: "다른 방법", conditions: [{ label: "발효 기간", value: 10, unit: "일" }] }));
    const cs = difficultiesOf(
      stats({ rated: 8, visits: 12, missingAny: 4, from: "2026-06-01", to: "2026-07-30" }),
      stats({ rated: 6, visits: 7, missingAny: 1, from: "2026-09-15", to: "2026-10-04" }),
      multi,
    );
    expect(hits(cs)).toEqual(["missing", "period_gap", "period_length", "multi"]);
    expect(cs.find((c) => c.key === "period_gap")!.value).toBe("47일 떨어짐");
    expect(cs.find((c) => c.key === "period_length")!.value).toBe("개선 전 60일 · 후 20일");
  });
});

describe("두 질문의 답 — 원인은 단정하지 않는다", () => {
  it("단일 조건: 이어 볼 수 있지만 단정하지 않는다", () => {
    const d = designOf(base, withChange({ spec: [base.spec[0], { label: "반죽 두께", value: 4, unit: "mm" }] }));
    const a = twoAnswers(d, "개선 후가 더 좋음", difficultiesOf(stats({ rated: 6, visits: 6 }), stats({ rated: 6, visits: 6 }), d));
    expect(a.improved).toBe("개선 후가 더 좋음");
    expect(a.cause).toBe("「반죽 두께」 하나만 바뀌었습니다 — 이 조건과 이어 볼 수 있지만 단정하지 않습니다");
  });

  it("표본 부족이면 「판단 보류」, 여러 조건이면 「가릴 수 없다」", () => {
    const d = designOf(base, withChange({ method: "다른 방법", conditions: [{ label: "발효 기간", value: 10, unit: "일" }] }));
    const a = twoAnswers(d, "개선 후가 더 좋음", difficultiesOf(stats({ rated: 6, visits: 6 }), stats({ rated: 2, visits: 2 }), d));
    expect(a.improved).toBe("판단 보류 — 표본이 모자랍니다");
    expect(a.cause).toBe("2가지가 함께 바뀌어 어느 것 때문인지 가릴 수 없습니다");
  });
});

describe("검증용 환경 v1 → v2 — 화면에 보일 값 그대로", () => {
  it("여러 조건 2가지(원료 배합 · 기타 제조조건) · 표본 충분 · 걸리는 점은 「여러 조건」 하나", async () => {
    const { buildScenarioPart } = await import("@/lib/env/verify-dataset");
    const { joinReactions, statsForVersion, compareStats, VERDICT_LABELS } = await import("./analysis");
    const today = "2026-12-10";
    const sc = buildScenarioPart(today);
    const [v1, v2] = sc.rnd.versions;
    const join = joinReactions(sc.visits, sc.rnd.feedback, sc.rnd.versions, today);
    const sa = statsForVersion(v1.id, join, today);
    const sb = statsForVersion(v2.id, join, today);
    const d = designOf(v1, v2);
    expect(d.type).toBe("multi");
    expect(d.kinds).toEqual(["ingredients", "condition"]);
    const cs = difficultiesOf(sa, sb, d);
    const hit = cs.filter((c) => c.hit).map((c) => c.key);
    // 실제 값을 그대로 적어 둔다 — 시나리오가 바뀌면 이 시험이 먼저 알린다
    expect(hit).toEqual(["multi"]);
    expect(cs.map((c) => c.value)).toEqual([
      "개선 전 11건 · 후 9건",
      "개선 전 1/12건 · 후 1/10건",
      "기간이 겹침", // 두 버전을 함께 쓴 고객이 있어 기간이 겹친다
      "개선 전 39일 · 후 40일",
      "2가지",
    ]);
    const a = twoAnswers(d, VERDICT_LABELS[compareStats(sa, sb).verdict], cs);
    expect(a.cause).toBe("2가지가 함께 바뀌어 어느 것 때문인지 가릴 수 없습니다");
  });
});
