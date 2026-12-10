import { describe, expect, it } from "vitest";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIELD_CASES, FIELD_RULES_E, GROUPS, SituationE } from "./cases";
import { answerKey } from "./referee";

/**
 * 시험 E 정답표.
 *
 * FIELD_KEY=1 이면 docs/verification/ 에 정답표(JSON · CSV)와 사례표를 쓴다 — 비교 실행기를
 * 만들기 전에 한 번 쓰고 커밋한다. 그 뒤로는 커밋된 정답표와 판정기 결과가 한 글자라도
 * 다르면 실패한다 (결과를 본 뒤 정답이 몰래 바뀌는 것을 막는다).
 */
const DIR = join(process.cwd(), "docs", "verification");
const KEY_JSON = join(DIR, "ax-3.0-test-e-answer-key.json");

const days = (xs?: number[]) => (xs && xs.length ? xs.map((d) => -d).join(" · ") : "");
const ms = (s: SituationE) =>
  (s.memberships ?? [])
    .map((m) => `${m.total}회권 ${m.remaining}회 남음 · ${-m.purchased}일 전 구매${m.status ? ` · 상태 ${m.status === "active" ? "사용 중" : "다 씀"}` : ""}`)
    .join(" / ");
const next = (s: SituationE) => (s.next === undefined ? "" : s.next > 0 ? `${s.next}일 뒤` : s.next === 0 ? "오늘" : `${-s.next}일 지남`);

export function casesCsv(): string {
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["code", "묶음", "상황", "기록_등록(며칠 전)", "기록_방문(며칠 전)", "기록_상담(며칠 전)", "기록_예정일", "기록_이용권",
    "실제_방문(며칠 전)", "실제_상담(며칠 전)", "실제_예정일", "실제_이용권", "판단이_갈릴_수_있는_까닭"];
  const rows = FIELD_CASES.map((c) => {
    const a = c.actual;
    return [c.code, GROUPS[c.group], c.purpose, -c.recorded.registered, days(c.recorded.visits), days(c.recorded.consults), next(c.recorded), ms(c.recorded),
      a ? days(a.visits) : "", a ? days(a.consults) : "", a ? next(a) : "", a ? ms(a) : "", c.ambiguous ?? ""].map(q).join(",");
  });
  return [head.map(q).join(","), ...rows].join("\r\n");
}

function keyCsv(): string {
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const head = ["code", "묶음", "정답_연락필요", "해당_기준", "방문수", "마지막방문_며칠째", "평소간격_중앙값", "판단이_갈릴_수_있음"];
  const key = answerKey();
  const rows = FIELD_CASES.map((c, i) => {
    const k = key[i];
    return [c.code, GROUPS[c.group], k.needs ? "연락 필요" : "필요 없음", k.rules.map((r) => `${r} ${FIELD_RULES_E[r].title}`).join(" · "),
      k.facts.visits, k.facts.sinceLast ?? "", k.facts.usualGap ?? "", c.ambiguous ? "예" : ""].map(q).join(",");
  });
  return [head.map(q).join(","), ...rows].join("\r\n");
}

describe("시험 E 정답표", () => {
  const key = answerKey();

  it("가상 고객이 100명 이상이고 코드가 겹치지 않는다", () => {
    expect(FIELD_CASES.length).toBeGreaterThanOrEqual(100);
    expect(new Set(FIELD_CASES.map((c) => c.code)).size).toBe(FIELD_CASES.length);
  });

  it("아홉 묶음 모두에 사례가 있고, 연락 필요 · 필요 없음이 함께 있다", () => {
    for (const g of Object.keys(GROUPS)) expect(FIELD_CASES.some((c) => c.group === g)).toBe(true);
    expect(key.filter((k) => k.needs).length).toBeGreaterThan(30);
    expect(key.filter((k) => !k.needs).length).toBeGreaterThan(30);
  });

  it("현장 기준 여덟 문장이 모두 한 번 이상 쓰인다", () => {
    for (const r of Object.keys(FIELD_RULES_E)) expect(key.some((k) => k.rules.includes(r as never))).toBe(true);
  });

  if (process.env.FIELD_KEY === "1") {
    it("정답표 저장 (비교 실행 전)", () => {
      mkdirSync(DIR, { recursive: true });
      writeFileSync(KEY_JSON, JSON.stringify({ version: "3.0", cases: FIELD_CASES.length, key }, null, 2) + "\n");
      writeFileSync(join(DIR, "ax-3.0-test-e-answer-key.csv"), "﻿" + keyCsv() + "\r\n");
      writeFileSync(join(DIR, "ax-3.0-test-e-cases.csv"), "﻿" + casesCsv() + "\r\n");
    });
  } else if (existsSync(KEY_JSON)) {
    it("커밋된 정답표와 판정기 결과가 같다 (정답이 바뀌지 않았다)", () => {
      const saved = JSON.parse(readFileSync(KEY_JSON, "utf8"));
      expect(saved.key).toEqual(JSON.parse(JSON.stringify(key)));
    });
  }
});
