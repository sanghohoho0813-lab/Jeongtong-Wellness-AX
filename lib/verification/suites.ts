/**
 * 비교시험 A · B · C · D — 한 번에 돌리고 한 장으로 남긴다
 * ========================================================
 *
 * 【2차 고도화 · 2026-12-10】
 *
 *   A  고객관리 판단 비교           care-compare.ts (이번에 새로)
 *   B  제조이력 ↔ 고객 반응 연계    1차 검증(lib/rnd/verification) 기록 14건 + 새 2건
 *   C  개선 전후 비교               1차 검증 기록 14건
 *   D  전체 업무 연결               1차 검증 기록 13건 (7단계 시나리오 포함)
 *
 * 1차 검증 기록은 고치지 않고 어느 시험에 속하는지만 표(SUITE_OF)로 나눈다.
 * 기록마다 원래 id 를 from 에 남겨, 1차 결과 파일(rnd-1.0-results)과 맞대어 볼 수 있다.
 *
 * 화면(/proof) · 단위 시험 · 결과 파일이 모두 이 함수 하나를 부른다. 저장소 · 서버에
 * 아무것도 쓰지 않는다 (순수 함수).
 */

import { joinReactions, statsForVersion } from "@/lib/rnd/analysis";
import { runVerification, type VerificationReport } from "@/lib/rnd/verification/run";
import {
  ALL_VISITS,
  T,
  testFeedback,
  testV1,
  testV2Input,
  testVisit,
  vid,
} from "@/lib/rnd/verification/fixture";
import type { ProductVersion } from "@/lib/rnd/types";
import { CARE_CASES } from "./care-fixture";
import { EXPECTATION_FIXES, runCareComparison, type CareComparison } from "./care-compare";
import { SUITE_LABELS, type SuiteKey, type SuiteRecord } from "./types";

export const AX_VERIFY = {
  name: "AX 기술검증 (비교시험 A · B · C · D)",
  version: "2.0",
  since: "2026-12-10",
} as const;

/** 1차 검증 기록 → 시험 */
export const SUITE_OF: Record<string, SuiteKey> = {
  // B — 연계 정확도와 예외
  "S2-1": "B", "S3-1": "B", C1: "B", C2: "B", C3: "B", C4: "B", K5: "B",
  E1: "B", E2: "B", E3: "B", E4: "B", E5: "B", E6: "B", E7: "B",
  // C — 전후 비교 계산
  "S3-2": "C", "S6-1": "C", "S6-2": "C", "S7-1": "C", "S7-2": "C", "S7-3": "C", "S7-4": "C",
  C5: "C", C7: "C", K1: "C", K2: "C", K3: "C", K4: "C", E8: "C",
  // D — 처음부터 끝까지
  "S1-1": "D", "S1-2": "D", "S4-1": "D", "S4-2": "D", "S4-3": "D", "S5-1": "D", "S5-2": "D",
  "S5-3": "D", "S7-5": "D", C6: "D", E9: "D", E10: "D", E11: "D",
};

export interface SuitesReport {
  module: typeof AX_VERIFY;
  runAt: string;
  datasets: { label: string; what: string }[];
  suites: Record<SuiteKey, { title: string; what: string; records: SuiteRecord[]; passed: number; failed: number }>;
  care: CareComparison;
  /** 1차 검증 원본 (단계 기록 등) */
  rnd: VerificationReport;
  expectationFixes: typeof EXPECTATION_FIXES;
  passed: number;
  failed: number;
  total: number;
}

/** 시험 B 에 새로 더한 두 가지 */
function extraB(): SuiteRecord[] {
  const out: SuiteRecord[] = [];
  const add = (r: Omit<SuiteRecord, "pass" | "suite">) =>
    out.push({ ...r, suite: "B", pass: JSON.stringify(r.expected) === JSON.stringify(r.actual) });

  const v2: ProductVersion = {
    ...testV2Input,
    id: "test-ver-2",
    label: "v2",
    createdAt: `${T.v2Made}T09:00:00+09:00`,
    changeLog: [],
  };
  const versions = [testV1, v2];
  const visits = ALL_VISITS.map(testVisit);
  const feedback = ALL_VISITS.map((n) => testFeedback(n, v2.id));
  const asOf = T.compare;
  const join0 = joinReactions(visits, feedback, versions, asOf);
  const s1 = statsForVersion(testV1.id, join0, asOf);
  const s2 = statsForVersion(v2.id, join0, asOf);

  // 방문을 고쳐 버전을 바꾸면 — 21번(v2 를 만든 뒤 남은 v1 재고를 쓴 방문)을 v2 로 고쳐 본다
  const changed = feedback.map((f) =>
    f.visitId === vid(21)
      ? { ...f, productVersionId: v2.id, recordedAt: "2026-10-11T18:00:00+09:00" }
      : f,
  );
  const join1 = joinReactions(visits, changed, versions, asOf);
  const t1 = statsForVersion(testV1.id, join1, asOf);
  const t2 = statsForVersion(v2.id, join1, asOf);
  add({
    id: "B-change",
    title: "방문 기록을 고쳐 사용 버전을 바꾸면 그 반응이 새 버전 집계로 옮겨 간다",
    input: "21번 방문(고객 06 · 너무 뜨거움 · 만족 2)을 v1 → v2 로 고침",
    expected: { before: { v1: 12, v2: 10 }, after: { v1: 11, v2: 11 }, v2TooHot: { before: 1, after: 2 } },
    actual: {
      before: { v1: s1.visits, v2: s2.visits },
      after: { v1: t1.visits, v2: t2.visits },
      v2TooHot: { before: s2.discomfort.too_hot, after: t2.discomfort.too_hot },
    },
    basis: "v1 = 1~10번 + 21 · 22번 = 12, v2 = 11~20번 = 10. v2 의 「너무 뜨거움」 은 18번 1건 → 21번이 들어와 2건",
  });

  // 같은 고객이 여러 번 쓰면
  const c1 = join0.rows.filter((r) => r.customerId === "test-cus-1");
  add({
    id: "B-repeat",
    title: "같은 고객이 여러 번 써도 — 방문은 매번 세고, 이용 고객 수는 한 번만",
    input: "고객 01: v1 두 번(1 · 7번) · v2 두 번(11 · 18번)",
    expected: {
      v1: { visits: 12, customers: 7 },
      v2: { visits: 10, customers: 7 },
      customer01: { v1: 2, v2: 2 },
    },
    actual: {
      v1: { visits: s1.visits, customers: s1.customers },
      v2: { visits: s2.visits, customers: s2.customers },
      customer01: {
        v1: c1.filter((r) => r.versionId === testV1.id).length,
        v2: c1.filter((r) => r.versionId === v2.id).length,
      },
    },
    basis: "v1 이용 고객 01~06 · 08 = 7명, v2 이용 고객 01 02 03 04 05 07 08 = 7명",
  });
  return out;
}

export function runAllSuites(runAt: string = new Date().toISOString()): SuitesReport {
  const care = runCareComparison();
  const rnd = runVerification(runAt);
  const mapped: SuiteRecord[] = rnd.records.map((r) => ({
    id: `${SUITE_OF[r.id] ?? "D"}-${r.id}`,
    suite: SUITE_OF[r.id] ?? "D",
    title: r.title,
    input: r.input,
    expected: r.expected,
    actual: r.actual,
    pass: r.pass,
    basis: r.basis,
    from: r.id,
  }));
  const all = [...care.records, ...mapped, ...extraB()];
  const suites = Object.fromEntries(
    (Object.keys(SUITE_LABELS) as SuiteKey[]).map((k) => {
      const records = all.filter((r) => r.suite === k);
      return [
        k,
        {
          ...SUITE_LABELS[k],
          records,
          passed: records.filter((r) => r.pass).length,
          failed: records.filter((r) => !r.pass).length,
        },
      ];
    }),
  ) as SuitesReport["suites"];
  const passed = all.filter((r) => r.pass).length;
  return {
    module: AX_VERIFY,
    runAt,
    datasets: [
      {
        label: "시험 A 가상 고객 20명 (test-a-)",
        what: `날짜는 실행일 기준 「며칠 전」 으로 만든다 · 정답표는 실행 전에 커밋 · 연락 필요 ${CARE_CASES.filter((c) => c.needs).length}명`,
      },
      {
        label: `${rnd.dataset.label} (${rnd.dataset.idPrefix})`,
        what: `고객 ${rnd.dataset.customers}명 · 방문 ${rnd.dataset.visits}건 · 버전 ${rnd.dataset.versions}개 · 날짜 고정`,
      },
    ],
    suites,
    care,
    rnd,
    expectationFixes: EXPECTATION_FIXES,
    passed,
    failed: all.length - passed,
    total: all.length,
  };
}

const esc = (v: unknown) =>
  (typeof v === "string" ? v : JSON.stringify(v)).replace(/\|/g, "\\|").replace(/\n/g, " ");

/** 시험 A 방식 비교표 (CSV) */
export function careMethodsCsv(r: SuitesReport): string {
  const head = "방식,고른 수,놓친 수,지나치게 고른 수,틀린 수 합,근거가 맞는 수,할 일이 맞는 수,놓친 고객,지나치게 고른 고객";
  const rows = r.care.methods.map((m) =>
    [
      m.label,
      m.metrics.selected,
      m.metrics.missed,
      m.metrics.over,
      m.metrics.missed + m.metrics.over,
      m.metrics.reasonMatched,
      m.metrics.actionMatched,
      m.metrics.missedCodes.join(" "),
      m.metrics.overCodes.join(" "),
    ].join(","),
  );
  return "﻿" + [`# ${AX_VERIFY.name} ${AX_VERIFY.version} · 시험 A · 실행 ${r.runAt} · 가상 자료`, head, ...rows].join("\r\n");
}

/** 시험 A 고객별 판정 (CSV) */
export function careCasesCsv(r: SuitesReport): string {
  const head = ["고객", "넣은 까닭", "정답", "정답 사유", ...r.care.methods.map((m) => m.label), "복합조건 점수"].join(",");
  const q = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = CARE_CASES.map((c) => {
    const comp = r.care.methods.find((m) => m.key === "composite")!.rows.find((x) => x.code === c.code)!;
    return [
      c.code,
      q(c.purpose),
      c.needs ? "연락 필요" : "필요 없음",
      c.rules.join(" "),
      ...r.care.methods.map((m) => (m.rows.find((x) => x.code === c.code)!.selected ? "대상" : "-")),
      comp.score ?? "",
    ].join(",");
  });
  return "﻿" + [`# 시험 A 고객별 판정 · 실행 ${r.runAt} · 가상 자료`, head, ...rows].join("\r\n");
}

/** 전체 기록 (CSV) — 입력 · 예상 · 실제 · 결과 */
export function recordsCsv(r: SuitesReport): string {
  const q = (v: unknown) => `"${(typeof v === "string" ? v : JSON.stringify(v)).replace(/"/g, '""')}"`;
  const head = "시험,ID,원래 ID,제목,입력값,예상값,실제값,결과,계산 근거";
  const rows = (Object.keys(r.suites) as SuiteKey[]).flatMap((k) =>
    r.suites[k].records.map((x) =>
      [k, x.id, x.from ?? "", q(x.title), q(x.input), q(x.expected), q(x.actual), x.pass ? "PASS" : "FAIL", q(x.basis ?? "")].join(","),
    ),
  );
  return "﻿" + [`# ${AX_VERIFY.name} ${AX_VERIFY.version} · 실행 ${r.runAt} · 시험용 가상 자료 (매장 성과 아님)`, head, ...rows].join("\r\n");
}

export function suitesMarkdown(r: SuitesReport): string {
  const L: string[] = [
    `# ${AX_VERIFY.name} ${AX_VERIFY.version} — 결과`,
    "",
    `- 실행 시각: ${r.runAt}`,
    `- 결과: **${r.passed}건 통과 / ${r.failed}건 실패** (총 ${r.total}건)`,
    ...r.datasets.map((d) => `- 자료: ${d.label} — ${d.what}`),
    "",
    "> 전부 시험용 가상 자료다. 「계산과 판단이 맞게 되는가」 의 증거이지 매장 성과가 아니다.",
    "",
    "## 시험 A — 방식별 결과 (같은 가상 고객 20명)",
    "",
    "| 방식 | 고른 수 | 놓친 수 | 지나치게 고른 수 | 틀린 수 | 근거가 맞음 | 할 일이 맞음 |",
    "|---|---:|---:|---:|---:|---:|---:|",
    ...r.care.methods.map(
      (m) =>
        `| ${m.label} | ${m.metrics.selected} | ${m.metrics.missed} | ${m.metrics.over} | ${m.metrics.missed + m.metrics.over} | ${m.metrics.reasonMatched} / ${m.metrics.selected - m.metrics.over} | ${m.metrics.actionMatched} / ${m.metrics.selected - m.metrics.over} |`,
    ),
    "",
    `정답 「연락 필요」 ${r.care.truth.needs.length}명 · 「필요 없음」 ${r.care.truth.notNeeded.length}명. 고정 기간 중 가장 잘 맞은 값: ${r.care.methods.find((m) => m.key === r.care.bestFixed)!.label}.`,
    "",
  ];
  if (r.expectationFixes.length) {
    L.push("## 실행 뒤 고친 예상값 (숨기지 않음)", "", "| 시험 | 칸 | 처음 예상 | 고친 예상 | 까닭 |", "|---|---|---|---|---|");
    for (const f of r.expectationFixes) L.push(`| ${f.id} | ${f.field} | ${f.before} | ${f.after} | ${esc(f.why)} |`);
    L.push("");
  }
  for (const k of Object.keys(r.suites) as SuiteKey[]) {
    const s = r.suites[k];
    L.push(`## ${s.title} — ${s.passed}/${s.records.length} 통과`, "", s.what, "", "| ID | 시험 | 입력값 | 예상값 | 실제값 | 결과 | 계산 근거 |", "|---|---|---|---|---|---|---|");
    for (const x of s.records)
      L.push(`| ${x.id} | ${esc(x.title)} | ${esc(x.input)} | ${esc(x.expected)} | ${esc(x.actual)} | ${x.pass ? "PASS" : "**FAIL**"} | ${esc(x.basis ?? "")} |`);
    L.push("");
  }
  return L.join("\n");
}
