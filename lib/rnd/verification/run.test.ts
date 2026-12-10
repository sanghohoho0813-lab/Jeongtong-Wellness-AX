import { describe, expect, it } from "vitest";
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { reportMarkdown, runVerification } from "./run";

/**
 * 독립 검증 시나리오 — 시험마다 하나의 it 로 돌린다.
 *
 * RND_REPORT=1 로 실행하면(npm run verify:rnd) 입력값 · 예상값 · 실제값 ·
 * 결과를 docs/verification/ 에 JSON 과 Markdown 으로 남긴다. 평소의
 * npm test 는 파일을 건드리지 않는다.
 */
const report = runVerification(process.env.RND_REPORT_AT ?? new Date().toISOString());

describe("제품 연구 연계 — 독립 검증 시나리오", () => {
  for (const r of report.records) {
    it(`${r.id} ${r.title}`, () => {
      expect(r.actual).toEqual(r.expected);
      expect(r.pass).toBe(true);
    });
  }

  it("시나리오 7단계가 순서대로 모두 기록된다", () => {
    expect(report.steps.map((s) => s.no)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("같은 입력이면 같은 결과 — 실행 시각 말고는 바뀌지 않는다", () => {
    const again = runVerification(report.runAt);
    expect(again).toEqual(report);
  });

  if (process.env.RND_REPORT === "1") {
    it("보고서 파일 저장", () => {
      const dir = join(process.cwd(), "docs", "verification");
      mkdirSync(dir, { recursive: true });
      const base = `rnd-${report.module.version}`;
      writeFileSync(join(dir, `${base}-results.json`), JSON.stringify(report, null, 2) + "\n");
      writeFileSync(join(dir, `${base}-results.md`), reportMarkdown(report) + "\n");
      expect(report.failed).toBe(0);
    });
  }
});
