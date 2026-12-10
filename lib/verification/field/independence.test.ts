/**
 * 시험 E — 정답이 엔진과 따로 정해지는가 (3차 · 2026-12-10)
 * ==========================================================
 *
 * 정답 판정기(referee.ts)와 사례표(cases.ts)가 판단 엔진(lib/scoring)이나
 * 날짜 도구(lib/utils/date)를 불러오지 않는지 소스 자체를 읽어 확인한다.
 * 엔진이 어떻게 계산하든 정답은 현장 기준 문장(F1~F8)으로만 정해진다는 주장을
 * 말이 아니라 시험으로 붙잡아 둔다.
 */

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const here = join(process.cwd(), "lib/verification/field");

function importsOf(file: string): string[] {
  const src = readFileSync(join(here, file), "utf8");
  const out: string[] = [];
  for (const m of src.matchAll(/(?:import|export)[^;]*?from\s+["']([^"']+)["']/g)) out.push(m[1]);
  for (const m of src.matchAll(/require\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  for (const m of src.matchAll(/import\(\s*["']([^"']+)["']\s*\)/g)) out.push(m[1]);
  return out;
}

describe("시험 E 정답의 독립성", () => {
  it("정답 판정기는 사례표 하나만 불러온다", () => {
    expect(importsOf("referee.ts")).toEqual(["./cases"]);
  });

  it("사례표는 아무것도 불러오지 않는다", () => {
    expect(importsOf("cases.ts")).toEqual([]);
  });

  it("둘 다 판단 엔진 · 날짜 도구 이름을 소스에 담고 있지 않다 (주석 제외)", () => {
    for (const f of ["referee.ts", "cases.ts"]) {
      const code = readFileSync(join(here, f), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "")
        .replace(/\/\/.*$/gm, "");
      expect(code).not.toMatch(/lib\/scoring|generateDailyBriefing|calculateCustomerPriority|calcAvgCycleDays|lib\/utils\/date/);
    }
  });
});
