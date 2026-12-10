import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { FIELD_CASES } from "./cases";
import {
  fieldCustomersCsv,
  fieldGroupsCsv,
  fieldMarkdown,
  fieldMethodsCsv,
  runFieldComparison,
} from "./compare";

/**
 * 시험 E 실행.
 *
 * 결과 수치는 미리 손으로 세지 않았다(126명) — 대신 정답표 · 가설을 먼저 커밋했다.
 * 여기서 확인하는 것은 「시험이 제대로 돌았는가」 다. 가설이 맞았는지는 결과 파일에 적는다.
 *
 * FIELD_REPORT=1 (npm run verify:field) 이면 docs/verification/ 에 결과를 남긴다.
 */
const report = runFieldComparison(process.env.FIELD_REPORT_AT ?? new Date().toISOString());

describe("시험 E — 가상 고객 126명 비교", () => {
  it("모든 방식이 126명 모두를 판단했다", () => {
    for (const m of report.methods) {
      expect(m.rows.length).toBe(FIELD_CASES.length);
      expect(m.all.correct + m.all.errors).toBe(FIELD_CASES.length);
    }
  });

  it("기존 방식 9가지 · 복합조건 · 보완안을 모두 돌렸다", () => {
    expect(report.methods.filter((m) => m.family === "legacy").length).toBe(9);
    expect(report.methods.some((m) => m.key === "composite")).toBe(true);
    expect(report.methods.some((m) => m.key === "supplement")).toBe(true);
  });

  it("같은 자료로 다시 돌려도 같은 결과", () => {
    expect(report.repeatable).toBe(true);
    const again = runFieldComparison(report.runAt);
    expect(JSON.stringify(again.methods)).toBe(JSON.stringify(report.methods));
  });

  it("보완안은 복합조건이 고른 분을 빼지 않는다 (더하기만)", () => {
    const comp = report.methods.find((m) => m.key === "composite")!;
    const sup = report.methods.find((m) => m.key === "supplement")!;
    comp.rows.forEach((r, i) => {
      if (r.selected) expect(sup.rows[i].selected).toBe(true);
    });
  });

  it("가설 여덟 개 모두 판정됐다", () => {
    expect(report.hypotheses.length).toBe(8);
  });

  if (process.env.FIELD_REPORT === "1") {
    it("결과 파일 저장", () => {
      const dir = join(process.cwd(), "docs", "verification");
      mkdirSync(dir, { recursive: true });
      const base = `ax-${report.version}-test-e`;
      writeFileSync(join(dir, `${base}-results.json`), JSON.stringify(report, null, 2) + "\n");
      writeFileSync(join(dir, `${base}-methods.csv`), "﻿" + fieldMethodsCsv(report) + "\r\n");
      writeFileSync(join(dir, `${base}-groups.csv`), "﻿" + fieldGroupsCsv(report) + "\r\n");
      writeFileSync(join(dir, `${base}-customers.csv`), "﻿" + fieldCustomersCsv(report) + "\r\n");
      writeFileSync(join(dir, `${base}-results.md`), fieldMarkdown(report) + "\n");
    });
  }
});
