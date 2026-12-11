"use client";

/**
 * 기술 검증 — 같은 가상 자료로 「기존 방식 vs 지금 방식」 을 견준 시험
 * ==================================================================
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 *   시험 A  고정 방문기간 방식 vs 복합조건 판단 (가상 고객 20명)
 *   시험 B  제조이력 ↔ 고객 반응 연결 (예외 포함)
 *   시험 C  개선 전후 비교 계산
 *   시험 D  제조 버전 등록 → 반응 → 제안 → 승인 → 업무 → 결과 기록
 *
 * - 화면을 열면 이 기기에서 바로 돌린다. 화면 · 단위 시험 · 보고서 파일이
 *   모두 같은 함수(runAllSuites)를 부른다.
 * - 예상값은 실행 전에 손으로 센 값이다(lib/verification/care-fixture.ts 는
 *   실행기보다 먼저 커밋했다). 실행 뒤 고친 예상값은 숨기지 않고 보인다.
 * - 매장 저장소를 읽지도 쓰지도 않는다. 숫자는 계산 확인이지 매장 성과가 아니다.
 * - 「검증용 가상 자료로 화면 보기」 를 누르면 같은 가상 고객이 실제 화면에
 *   올라온다 (실제 자료와 다른 저장 칸 · lib/env/verify-env.ts).
 *
 * 【3차 고도화 · 2026-12-10】 벤처 심사용으로 다시 짰다.
 *   맨 위에 질문 셋 → CASE 01 · 02 · 03 (각각 현장 문제 → 기존 한계 → 데이터 입력 →
 *   판단 과정 → 결과 → 후속 실행) → 시험 E(가상 고객 126명) → 자세한 시험 기록.
 *   CASE 마다 새 쪽에서 시작해 A4 로 뽑아도 같은 순서로 읽힌다(자세한 기록은 화면에만).
 *   숫자는 모두 이 화면에서 실제 함수로 다시 계산한다 — components/proof/ProofCases.tsx.
 */

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import StaffBand, { BandStat, bandPrimary } from "@/components/layout/StaffBand";
import { Badge, Button, Card, SectionTitle } from "@/components/ui";
import { ChevronRightIcon, DownloadIcon, FlaskIcon, UsersIcon } from "@/components/ui/icons";
import { Case01, Case02, Case03, TestESection, useProductScenario } from "@/components/proof/ProofCases";
import {
  FieldReport,
  fieldCustomersCsv,
  fieldGroupsCsv,
  fieldMethodsCsv,
  runFieldComparison,
} from "@/lib/verification/field/compare";
import { CaseMatrix, MethodCompare, SuiteRecordRow } from "@/components/verify/ProofParts";
import { useStore } from "@/lib/data/store";
import { downloadFile } from "@/lib/utils/export";
import { useToast } from "@/components/ui/toast";
import { careDisplayName } from "@/lib/env/verify-names";
import { CARE_CASES } from "@/lib/verification/care-fixture";
import { careCaseFacts, careCustomerId } from "@/lib/verification/care-compare";
import {
  AX_VERIFY,
  SuitesReport,
  careCasesCsv,
  careMethodsCsv,
  recordsCsv,
  runAllSuites,
  suitesMarkdown,
} from "@/lib/verification/suites";
import type { SuiteKey } from "@/lib/verification/types";

const SUITE_TONE: Record<SuiteKey, "aqua" | "violet" | "sky" | "amber"> = {
  A: "aqua",
  B: "violet",
  C: "sky",
  D: "amber",
};

/** 시연 · 캡처에서 바로 여는 화면 (검증용 환경 안에서만 실제 고객이 있다) */
const CASE_LINKS = [
  {
    no: "01",
    title: "같은 14일, 다른 판단",
    what: "7일마다 오던 분과 30일마다 오는 분 — 판단 과정(입력 → 기준 → 결과 → 할 일)",
    href: `/customers/${careCustomerId("A01")}#judge`,
    also: { label: "비교: 30일 주기 고객", href: `/customers/${careCustomerId("A02")}#judge` },
  },
  {
    no: "02",
    title: "제조조건 → 고객 반응 → 개선 과제",
    what: "제조 버전 등록부터 결과 비교까지 8단계가 실제 기록으로 이어지는지",
    href: "/rnd#flow",
  },
  {
    no: "03",
    title: "개선 전후 비교와 표준화",
    what: "바뀐 제조조건 · 같은 고객 반응 변화 · 개선 업무 결과 · 추가 확인 필요",
    href: "/rnd/compare?a=test-ver-1&b=verify-ver-2",
  },
] as const;

const QUESTIONS = [
  { no: "01", q: "같은 미방문 기간인데 왜 관리 판단이 달라지는가?", href: "#case-01" },
  { no: "02", q: "제품 제조조건과 고객 반응을 어떻게 연결하는가?", href: "#case-02" },
  { no: "03", q: "개선 전후를 어떻게 검증하고 다음 개선업무에 반영하는가?", href: "#case-03" },
] as const;

export default function ProofPage() {
  const { verifyEnv, enterVerifyEnv } = useStore();
  const toast = useToast();
  const [report, setReport] = useState<SuitesReport | null>(null);
  const [field, setField] = useState<FieldReport | null>(null);
  const scenario = useProductScenario();

  // 열자마자 돌린다 — 순수 계산이라 1초도 걸리지 않는다
  useEffect(() => {
    setReport(runAllSuites());
    setField(runFieldComparison());
  }, []);

  const stamp = report ? report.runAt.slice(0, 19).replace(/[-:T]/g, "") : "";
  const dl = report && {
    json: () =>
      downloadFile(
        `ax-verification-${stamp}.json`,
        JSON.stringify({ ...report, rnd: undefined }, null, 2),
        "application/json",
      ),
    records: () => downloadFile(`ax-verification-records-${stamp}.csv`, recordsCsv(report)),
    methods: () => downloadFile(`ax-test-a-methods-${stamp}.csv`, careMethodsCsv(report)),
    cases: () => downloadFile(`ax-test-a-customers-${stamp}.csv`, careCasesCsv(report)),
    md: () =>
      downloadFile(`ax-verification-${stamp}.md`, suitesMarkdown(report), "text/markdown;charset=utf-8"),
    eMethods: () => field && downloadFile(`ax-test-e-methods-${stamp}.csv`, fieldMethodsCsv(field)),
    eGroups: () => field && downloadFile(`ax-test-e-groups-${stamp}.csv`, fieldGroupsCsv(field)),
    eCustomers: () => field && downloadFile(`ax-test-e-customers-${stamp}.csv`, fieldCustomersCsv(field)),
  };

  /* CASE 01 — 「안 오신 날」 이 같은 두 분. 시험 A 의 가상 고객을 같은 판단 화면으로 */
  const pair = useMemo(
    () =>
      (["A01", "A02"] as const).map((code) => {
        const c = CARE_CASES.find((x) => x.code === code)!;
        return { code, purpose: c.purpose, facts: careCaseFacts(c) };
      }),
    [],
  );

  const composite = report?.care.methods.find((m) => m.key === "composite");
  const best = report?.care.methods.find((m) => m.key === report.care.bestFixed);

  return (
    <div className="flex flex-col card-gap" data-proof>
      <StaffBand
        className="!mb-0"
        title="기술 검증"
        description="세 가지 질문에 실제 프로그램 계산으로 답합니다. 같은 가상 자료로 기존 방식과 견주고, 정답과 예상값은 먼저 적어 둔 뒤 맞춰 봅니다. 매장 자료는 읽지도 쓰지도 않습니다."
        meta={`${AX_VERIFY.name} · 판 ${AX_VERIFY.version} · ${AX_VERIFY.since}`}
        headline={
          report ? (
            <span data-proof-result={report.failed === 0 ? "pass" : "fail"}>
              {report.failed === 0
                ? `시험 ${report.total}건 — 모두 먼저 적은 예상과 같습니다`
                : `시험 ${report.total}건 중 ${report.failed}건이 예상과 다릅니다`}
            </span>
          ) : (
            "시험을 돌리는 중…"
          )
        }
        actions={
          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              className={bandPrimary}
              onClick={() => {
                setReport(runAllSuites());
                setField(runFieldComparison());
                toast("시험을 다시 돌렸습니다", "info");
              }}
              data-run-proof
            >
              <FlaskIcon className="h-4 w-4" />
              다시 실행
            </button>
            <button type="button" className={bandPrimary} onClick={() => window.print()} data-print-proof>
              <DownloadIcon className="h-4 w-4" />
              A4로 인쇄 · PDF
            </button>
          </div>
        }
      >
        {report && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {(Object.keys(report.suites) as SuiteKey[]).map((k) => (
              <BandStat
                key={k}
                label={`시험 ${k}`}
                value={`${report.suites[k].passed}/${report.suites[k].records.length}`}
                unit="건"
                sub={report.suites[k].title.replace(/^시험 [A-D] · /, "")}
                accent={report.suites[k].failed === 0}
              />
            ))}
          </div>
        )}
      </StaffBand>

      <p
        role="note"
        data-test-data-banner
        className="rounded-card bg-gold-soft/60 px-4 py-3 text-[0.9375rem] font-bold leading-relaxed text-gold-deep ring-1 ring-gold/30"
      >
        시험용 가상 자료 — 실제 고객 자료와 분리되어 있습니다. 고객 이름은 모두 지어낸 이름이고
        연락처는 비워 두었습니다. 여기 숫자는 계산과 판단이 맞게 되는지 확인한 것이지 매장 성과가 아닙니다.
      </p>

      {/* ── 질문 셋 ── */}
      <nav aria-label="세 가지 질문" className="rounded-card bg-card px-4 py-4 shadow-card ring-1 ring-stone-line sm:px-6" data-case-index>
        <p className="text-[0.875rem] font-extrabold text-ink-sub">이 화면이 답하는 질문</p>
        <ol className="mt-2 grid gap-2 lg:grid-cols-3">
          {QUESTIONS.map((x) => (
            <li key={x.no}>
              <a href={x.href} className="flex h-full gap-3 rounded-btn px-1 py-1.5 hover:bg-card-soft">
                <span className="nowrap-num shrink-0 text-[1.375rem] font-extrabold leading-none text-aqua-700 dark:text-aqua-300">{x.no}</span>
                <span className="break-keep text-[1rem] font-extrabold leading-snug text-ink">{x.q}</span>
              </a>
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[0.8125rem] text-ink-sub">
          모든 CASE 는 같은 순서로 읽습니다 — ① 현장 문제 → ② 기존 방식의 한계 → ③ 데이터 입력 → ④ 기술적 판단 과정 → ⑤ 결과 → ⑥ 후속 실행.
          끝에 <a href="#test-e" className="font-bold underline underline-offset-2">시험 E · 가상 고객 126명</a> 비교가 있습니다.
        </p>
      </nav>

      {/* ── 실제 화면으로 확인 ── */}
      <Card id="proof-env" className="no-print">
        <div data-proof-env={verifyEnv ? "on" : "off"}>
        <SectionTitle
          icon={<UsersIcon className="h-4 w-4" />}
          tone="teal"
          eyebrow="보여주기용 화면이 아니라 실제 프로그램 화면"
          hint="같은 가상 고객을 실제 고객관리 · 제품 연구 화면에 올립니다. 실제 자료와 다른 저장 칸이라 실제 기록은 그대로입니다."
        >
          실제 화면으로 확인하기
        </SectionTitle>
        {!verifyEnv ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="min-w-0 flex-1 text-[0.9375rem] leading-relaxed text-ink-soft">
              누르면 <b>이 탭만</b> 검증용 가상 자료로 바뀝니다. 새 탭은 늘 실제 자료로 열리고, 서버로는 아무것도 보내지
              않습니다. 맨 위 띠에서 언제든 실제 자료로 돌아갑니다.
            </p>
            <Button
              onClick={() => {
                if (enterVerifyEnv()) toast("검증용 가상 자료로 바꿨습니다", "info");
                else toast("이 기기에 저장이 안 되고 있어 바꾸지 않았습니다", "info");
              }}
              dataTour="enter-verify-env"
            >
              검증용 가상 자료로 화면 보기
            </Button>
          </div>
        ) : (
          <ol className="grid gap-2.5 lg:grid-cols-3" data-case-links>
            {CASE_LINKS.map((c) => (
              <li key={c.no} className="flex flex-col rounded-card bg-card-soft p-4 ring-1 ring-stone-line">
                <p className="text-[0.8125rem] font-extrabold tracking-wide text-aqua-700 dark:text-aqua-300">CASE {c.no}</p>
                <p className="mt-0.5 text-[1.0625rem] font-extrabold text-ink">{c.title}</p>
                <p className="mt-1 flex-1 text-[0.875rem] leading-relaxed text-ink-sub">{c.what}</p>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  <Link
                    href={c.href}
                    data-case-link={c.no}
                    className="touch-target inline-flex items-center gap-1 rounded-full bg-aqua-700 px-3.5 py-1.5 text-[0.875rem] font-extrabold text-white hover:bg-aqua-800"
                  >
                    화면 열기 <ChevronRightIcon className="h-4 w-4" />
                  </Link>
                  {"also" in c && (
                    <Link
                      href={c.also.href}
                      className="touch-target inline-flex items-center rounded-full bg-aqua-50 px-3.5 py-1.5 text-[0.875rem] font-extrabold text-aqua-800 ring-1 ring-aqua-200"
                    >
                      {c.also.label}
                    </Link>
                  )}
                </div>
              </li>
            ))}
          </ol>
        )}
        </div>
      </Card>

      {report && field && <Case01 report={report} field={field} pair={pair} />}
      {report && <Case02 s={scenario} report={report} />}
      {report && <Case03 s={scenario} report={report} />}
      {field && <TestESection field={field} />}

      {report && composite && best && (
        <div className="no-print flex flex-col card-gap" data-proof-details>
          <div className="px-1 pt-2">
            <p className="text-[0.875rem] font-extrabold tracking-[0.14em] text-ink-sub">자세한 시험 기록</p>
            <p className="mt-0.5 text-[0.9375rem] text-ink-soft">
              시험 A~D 의 입력값 · 예상값 · 실제값 · 계산 근거입니다. 종이로 뽑을 때는 빠지고, 같은 내용이 내려받기 파일에 있습니다.
            </p>
          </div>
          {/* ── 시험 A ── */}
          <Card id="test-a">
            <SectionTitle
              tone="aqua"
              eyebrow="CASE 01 · 시험 A"
              hint="정답표(누구에게 오늘 연락이 필요한가)는 현장 업무 기준 문장으로 손으로 매겨 실행기보다 먼저 커밋했습니다."
              action={<Badge tone="gray">가상 고객 {CARE_CASES.length}명</Badge>}
            >
              「며칠째 안 오셨나」 만 볼 때 vs 고객마다 다르게 볼 때
            </SectionTitle>
            <div className="mb-3 grid gap-2 sm:grid-cols-3">
              <div className="rounded-card bg-card-soft px-4 py-3 ring-1 ring-stone-line">
                <p className="text-[0.8125rem] font-bold text-ink-sub">정답 — 오늘 연락이 필요한 분</p>
                <p className="nowrap-num tabular text-[2rem] font-extrabold leading-tight text-ink">
                  {report.care.truth.needs.length}
                  <span className="ml-1 text-[0.9375rem] font-bold text-ink-sub">/ {CARE_CASES.length}명</span>
                </p>
              </div>
              <div className="rounded-card bg-card-soft px-4 py-3 ring-1 ring-stone-line">
                <p className="text-[0.8125rem] font-bold text-ink-sub">고정 기간 중 가장 나은 {best.label}</p>
                <p className="nowrap-num tabular text-[2rem] font-extrabold leading-tight text-ink">
                  {best.metrics.missed + best.metrics.over}
                  <span className="ml-1 text-[0.9375rem] font-bold text-ink-sub">명 틀림</span>
                </p>
              </div>
              <div className="rounded-card bg-aqua-50 px-4 py-3 ring-1 ring-aqua-200 dark:bg-aqua-400/10">
                <p className="text-[0.8125rem] font-bold text-aqua-800 dark:text-aqua-300">복합조건 판단 (기존 신청기술)</p>
                <p className="nowrap-num tabular text-[2rem] font-extrabold leading-tight text-aqua-800 dark:text-aqua-300">
                  {composite.metrics.missed + composite.metrics.over}
                  <span className="ml-1 text-[0.9375rem] font-bold">명 틀림</span>
                </p>
              </div>
            </div>
            <MethodCompare methods={report.care.methods} />
            {composite.metrics.missedCodes.length > 0 && (
              <div className="mt-3 rounded-card bg-amber-50 px-4 py-3 ring-1 ring-amber-100 dark:bg-amber-400/10 dark:ring-amber-400/20" data-known-gap>
                <p className="text-[0.9375rem] font-extrabold text-ink">
                  복합조건 판단이 놓친 {composite.metrics.missedCodes.length}명 — 숨기지 않습니다
                </p>
                {composite.metrics.missedCodes.map((code) => (
                  <p key={code} className="mt-0.5 text-[0.875rem] leading-relaxed text-ink-soft">
                    <b>{careDisplayName(code)} 님</b> {CARE_CASES.find((c) => c.code === code)?.purpose} — 지금 판단은 방문이 2번
                    이상일 때만 주기를 봅니다. 실행 전에 예상한 한계이며, 판단 공식은 이번에 고치지 않았습니다.
                  </p>
                ))}
              </div>
            )}
            <details className="mt-3" open>
              <summary className="cursor-pointer py-1 text-[0.9375rem] font-extrabold text-ink">고객 20명별 결과 — 누가 누구를 놓쳤나</summary>
              <div className="mt-2">
                <CaseMatrix methods={report.care.methods} />
              </div>
            </details>
          </Card>

          {report.expectationFixes.length > 0 && (
            <Card id="expectation-fixes">
              <SectionTitle tone="gray" eyebrow="숨기지 않음">
                실행 뒤 고친 예상값
              </SectionTitle>
              <ul className="space-y-1.5">
                {report.expectationFixes.map((f) => (
                  <li key={f.id} className="rounded-btn bg-card-soft px-3.5 py-2.5 text-[0.875rem] leading-relaxed text-ink-soft ring-1 ring-stone-line">
                    <b className="font-mono text-ink">{f.id}</b> {f.field}: 처음 예상 {f.before} → 고친 예상 {f.after}. {f.why}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-[0.8125rem] text-ink-sub">
                정답표와 방식별 예상 수치(care-fixture.ts)는 실행 뒤에 하나도 고치지 않았습니다.
              </p>
            </Card>
          )}

          {/* ── 시험 A · B · C · D 기록 ── */}
          {(Object.keys(report.suites) as SuiteKey[]).map((k) => {
            const s = report.suites[k];
            return (
              <Card key={k} id={`suite-${k}`}>
                <SectionTitle
                  tone={SUITE_TONE[k]}
                  hint={s.what}
                  action={
                    <Badge tone={s.failed === 0 ? "positive" : "danger"}>
                      {s.passed}/{s.records.length} 예상과 같음
                    </Badge>
                  }
                >
                  {s.title}
                </SectionTitle>
                <p className="mb-2 text-[0.8125rem] text-ink-sub">줄을 누르면 입력값 · 예상값 · 실제값 · 계산 근거가 펴집니다.</p>
                <ul className="space-y-1.5">
                  {s.records.map((r) => (
                    <SuiteRecordRow key={r.id} r={r} />
                  ))}
                </ul>
              </Card>
            );
          })}

          {dl && (
            <Card>
              <SectionTitle icon={<DownloadIcon className="h-4 w-4" />} tone="gray" eyebrow="같은 결과를 파일로">
                결과 내려받기
              </SectionTitle>
              <div className="flex flex-wrap gap-2" data-proof-downloads>
                <Button size="sm" variant="secondary" onClick={dl.json}>
                  <DownloadIcon className="h-4 w-4" /> 전체 결과 JSON
                </Button>
                <Button size="sm" variant="secondary" onClick={dl.records}>
                  <DownloadIcon className="h-4 w-4" /> 시험 기록 CSV
                </Button>
                <Button size="sm" variant="secondary" onClick={dl.methods}>
                  <DownloadIcon className="h-4 w-4" /> 시험 A 방식별 CSV
                </Button>
                <Button size="sm" variant="secondary" onClick={dl.cases}>
                  <DownloadIcon className="h-4 w-4" /> 시험 A 고객별 CSV
                </Button>
                <Button size="sm" variant="secondary" onClick={dl.md}>
                  <DownloadIcon className="h-4 w-4" /> 결과 표(Markdown)
                </Button>
                {field && (
                  <>
                    <Button size="sm" variant="secondary" onClick={dl.eMethods}>
                      <DownloadIcon className="h-4 w-4" /> 시험 E 방식별 CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={dl.eGroups}>
                      <DownloadIcon className="h-4 w-4" /> 시험 E 묶음별 CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={dl.eCustomers}>
                      <DownloadIcon className="h-4 w-4" /> 시험 E 고객별 CSV
                    </Button>
                  </>
                )}
              </div>
              <p className="mt-2 text-[0.8125rem] text-ink-sub">
                실행 {new Date(report.runAt).toLocaleString("ko-KR")} · 같은 결과가 저장소의 docs/verification 에도 있습니다
                (npm run verify:ax).
              </p>
            </Card>
          )}
        </div>
      )}
      <p className="print-only hidden text-[0.75rem] text-ink-sub">
        시험용 가상 자료로 계산한 결과입니다 — 매장 성과가 아닙니다. 자세한 시험 기록(시험 A~D 입력값 · 예상값 · 실제값)과 시험 E 원본은
        화면의 「결과 내려받기」 와 저장소 docs/verification 에 있습니다.
      </p>
    </div>
  );
}
