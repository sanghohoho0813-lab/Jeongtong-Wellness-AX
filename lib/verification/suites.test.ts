import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { runVerification } from "@/lib/rnd/verification/run";
import {
  AX_VERIFY,
  SUITE_OF,
  careCasesCsv,
  careMethodsCsv,
  recordsCsv,
  runAllSuites,
  suitesMarkdown,
} from "./suites";

/**
 * 비교시험 A · B · C · D — 기록 하나마다 it 하나.
 *
 * AX_REPORT=1 (npm run verify:ax) 이면 docs/verification/ 에 JSON · CSV · Markdown 을
 * 남긴다. 평소 npm test 는 파일을 건드리지 않는다.
 */
const report = runAllSuites(process.env.AX_REPORT_AT ?? new Date().toISOString());

describe("비교시험 A · B · C · D", () => {
  for (const k of ["A", "B", "C", "D"] as const) {
    describe(report.suites[k].title, () => {
      for (const r of report.suites[k].records) {
        it(`${r.id} ${r.title}`, () => {
          expect(r.actual).toEqual(r.expected);
          expect(r.pass).toBe(true);
        });
      }
    });
  }

  it("1차 검증 기록 41건이 빠짐없이 B · C · D 중 하나에 든다", () => {
    const ids = runVerification(report.runAt).records.map((r) => r.id);
    expect(ids.length).toBe(41);
    expect(ids.every((id) => SUITE_OF[id])).toBe(true);
    expect(Object.keys(SUITE_OF).length).toBe(41);
  });

  it("시험마다 기록이 있다", () => {
    for (const k of ["A", "B", "C", "D"] as const)
      expect(report.suites[k].records.length).toBeGreaterThan(5);
  });

  it("같은 입력이면 같은 결과 (실행 시각 말고는)", () => {
    const again = runAllSuites(report.runAt);
    expect(again.passed).toBe(report.passed);
    expect(JSON.stringify(again.suites)).toBe(JSON.stringify(report.suites));
  });

  if (process.env.AX_REPORT === "1") {
    it("결과 파일 저장", () => {
      const dir = join(process.cwd(), "docs", "verification");
      mkdirSync(dir, { recursive: true });
      const base = `ax-${AX_VERIFY.version}`;
      // 1차 검증 원본(rnd)은 따로 보존돼 있어 이 파일에서는 뺀다
      const slim = { ...report, rnd: undefined };
      writeFileSync(join(dir, `${base}-results.json`), JSON.stringify(slim, null, 2) + "\n");
      writeFileSync(join(dir, `${base}-records.csv`), recordsCsv(report) + "\r\n");
      writeFileSync(join(dir, `${base}-test-a-methods.csv`), careMethodsCsv(report) + "\r\n");
      writeFileSync(join(dir, `${base}-test-a-customers.csv`), careCasesCsv(report) + "\r\n");
      writeFileSync(join(dir, `${base}-results.md`), suitesMarkdown(report) + "\n");
      expect(report.failed).toBe(0);
    });
  }
});
