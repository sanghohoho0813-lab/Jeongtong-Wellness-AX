"use client";

/**
 * 기술 검증 — 시험용 가상 데이터로 전체 흐름을 이 기기에서 바로 돌린다
 * ====================================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 「핵심 기술이 실제로 작동하는가」 를 화면 하나에서 확인한다.
 *   - 화면 · 단위 시험 · 보고서 파일이 모두 같은 함수(runVerification)를 부른다.
 *   - 시험 자료는 코드 안의 가상 자료(id 가 test- 로 시작)이고, 매장 저장소를
 *     읽지도 쓰지도 않는다. 실행 전후 저장값을 비교해 그 사실을 화면에 적는다.
 *   - 숫자는 「계산이 맞게 되는가」 의 확인이지 매장 성과가 아니다.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import StaffBand, { BandStat, bandPrimary } from "@/components/layout/StaffBand";
import { Badge, Button, Card, SectionTitle } from "@/components/ui";
import { BookIcon, CheckIcon, ChevronLeftIcon, ChevronRightIcon, DownloadIcon, FlaskIcon } from "@/components/ui/icons";
import { downloadFile, toCsv } from "@/lib/utils/export";
import {
  CHECK_GROUP_LABELS,
  CheckGroup,
  CheckRecord,
  VerificationReport,
  reportMarkdown,
  runVerification,
} from "@/lib/rnd/verification/run";
import { BASELINE, EXISTING_TECH, LineageItem, NEW_TECH, RECEIPT } from "@/lib/rnd/lineage";
import { RND_MODULE } from "@/lib/rnd/types";

import { REAL_STORAGE_KEY } from "@/lib/env/verify-env";

/** 실제 매장 자료 칸 — 검증을 돌려도 이 칸이 그대로인지 보인다 */
const STORE_KEY = REAL_STORAGE_KEY;

function fingerprint(): string {
  try {
    const raw = localStorage.getItem(STORE_KEY) ?? "";
    let h = 0;
    for (let i = 0; i < raw.length; i++) h = (h * 31 + raw.charCodeAt(i)) | 0;
    return `${raw.length}:${(h >>> 0).toString(16)}`;
  } catch {
    return "읽을 수 없음";
  }
}

const show = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));

/**
 * 시험 한 건 — 접힌 줄(ID · 이름 · 결과)을 누르면 입력 · 예상 · 실제 · 근거가 펴진다.
 * 마흔 건을 모두 펴 두면 폰에서 화면이 스무 장 넘게 이어졌다. 실패한 건은 펴 둔다.
 */
function RecordRow({ r }: { r: CheckRecord }) {
  return (
    <li data-check={r.id} data-pass={r.pass ? "1" : "0"}>
      <details open={!r.pass} className="group rounded-btn bg-card ring-1 ring-stone-line">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3.5 py-2">
          <span className="nowrap-num w-12 shrink-0 font-mono text-[0.8125rem] font-bold text-ink-sub">{r.id}</span>
          <span className="min-w-0 flex-1 text-[0.875rem] font-bold leading-snug text-ink">{r.title}</span>
          <Badge tone={r.pass ? "positive" : "danger"} dot>
            {r.pass ? "PASS" : "FAIL"}
          </Badge>
        </summary>
        <div className="border-t border-stone-line px-3.5 pb-3 pt-2">
          <p className="text-[0.8125rem] text-ink-sub">
            <b className="text-ink-soft">입력</b> {r.input}
          </p>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            <div className="min-w-0 rounded-btn bg-card-soft px-2.5 py-1.5 ring-1 ring-stone-line">
              <p className="text-[0.75rem] font-bold text-ink-sub">예상값</p>
              <p className="break-all font-mono text-[0.75rem] text-ink">{show(r.expected)}</p>
            </div>
            <div className="min-w-0 rounded-btn bg-card-soft px-2.5 py-1.5 ring-1 ring-stone-line">
              <p className="text-[0.75rem] font-bold text-ink-sub">실제값</p>
              <p className="break-all font-mono text-[0.75rem] text-ink">{show(r.actual)}</p>
            </div>
          </div>
          {r.basis && <p className="mt-1 text-[0.75rem] text-ink-sub">계산 근거: {r.basis}</p>}
        </div>
      </details>
    </li>
  );
}

function LineageTable({ items, tone }: { items: LineageItem[]; tone: "existing" | "new" }) {
  return (
    <ul className="space-y-2" data-lineage={tone}>
      {items.map((it) => (
        <li key={it.name} className="rounded-btn bg-card-soft px-3.5 py-2.5 ring-1 ring-stone-line">
          <p className="flex flex-wrap items-center gap-2 font-extrabold text-ink">
            {it.name}
            <Badge tone={tone === "new" ? "aqua" : "gray"}>{it.since}</Badge>
          </p>
          <p className="text-[0.875rem] text-ink-soft">{it.what}</p>
          <p className="font-mono text-[0.75rem] text-ink-sub">{it.where}</p>
          {it.lastChanged && <p className="text-[0.75rem] text-ink-sub">마지막 변경(이번 개발 전): {it.lastChanged}</p>}
          {it.afterReceipt && (
            <p className="text-[0.75rem] text-ink-sub" data-after-receipt>
              {RECEIPT.label}({RECEIPT.date}) 뒤 바뀐 것: {it.afterReceipt}
            </p>
          )}
          {it.link && <p className="mt-0.5 text-[0.8125rem] font-bold text-aqua-800 dark:text-aqua-400">↳ {it.link}</p>}
        </li>
      ))}
    </ul>
  );
}

export default function VerifyPage() {
  const [report, setReport] = useState<VerificationReport | null>(null);
  const [untouched, setUntouched] = useState<null | boolean>(null);
  const [onlyFail, setOnlyFail] = useState(false);

  const run = () => {
    const before = fingerprint();
    const r = runVerification(new Date().toISOString());
    const after = fingerprint();
    setUntouched(before === after);
    setReport(r);
  };

  const groups = useMemo(() => Object.keys(CHECK_GROUP_LABELS) as CheckGroup[], []);

  const stamp = report ? report.runAt.slice(0, 19).replace(/[-:T]/g, "") : "";
  const dl = {
    json: () =>
      report && downloadFile(`rnd-verification-${stamp}.json`, JSON.stringify(report, null, 2), "application/json"),
    csv: () =>
      report &&
      downloadFile(
        `rnd-verification-${stamp}.csv`,
        toCsv(
          ["ID", "구분", "단계", "시험", "입력값", "예상값", "실제값", "결과", "계산 근거"],
          report.records.map((r) => [
            r.id,
            CHECK_GROUP_LABELS[r.group],
            r.step ?? "",
            r.title,
            r.input,
            JSON.stringify(r.expected),
            JSON.stringify(r.actual),
            r.pass ? "PASS" : "FAIL",
            r.basis ?? "",
          ]),
        ),
      ),
    md: () => report && downloadFile(`rnd-verification-${stamp}.md`, reportMarkdown(report), "text/markdown;charset=utf-8"),
  };

  return (
    <div className="flex flex-col card-gap" data-rnd-verify>
      <Link href="/rnd" className="tap-line inline-flex w-fit items-center gap-1 text-[0.875rem] font-bold text-ink-sub hover:text-ink">
        <ChevronLeftIcon className="h-4 w-4" /> 제품 연구
      </Link>
      <StaffBand
        className="!mb-0"
        title="기술 검증"
        description="화면이 쓰는 계산 함수를 그대로 불러, 시험용 가상 데이터로 제조 기록부터 개선 전후 비교까지 끝까지 돌립니다. 매장 자료는 읽지도 쓰지도 않습니다."
        meta={`${RND_MODULE.name} ${RND_MODULE.version} · ${RND_MODULE.since}`}
        headline={
          report ? (
            <span data-verify-result={report.failed === 0 ? "pass" : "fail"}>
              {report.failed === 0
                ? `시험 ${report.records.length}건 모두 통과`
                : `시험 ${report.records.length}건 중 ${report.failed}건 실패`}
            </span>
          ) : (
            "「검증 실행」 을 누르면 이 기기에서 바로 돌립니다"
          )
        }
        actions={
          <button type="button" className={bandPrimary} onClick={run} data-run-verify>
            <FlaskIcon className="h-4 w-4" />
            {report ? "다시 실행" : "검증 실행"}
          </button>
        }
      >
        {report && (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <BandStat label="통과" value={report.passed} unit="건" accent />
            <BandStat label="실패" value={report.failed} unit="건" />
            <BandStat label="시험 고객" value={report.dataset.customers} unit="명" sub="가상" />
            <BandStat label="시험 방문" value={report.dataset.visits} unit="건" sub="가상" />
          </div>
        )}
      </StaffBand>

      <Link
        href="/proof"
        data-proof-link
        className="flex items-center gap-2 rounded-card bg-aqua-50 px-4 py-3 text-[0.9375rem] font-bold text-aqua-800 ring-1 ring-aqua-200 hover:bg-aqua-100 dark:bg-aqua-400/10 dark:text-aqua-300"
      >
        이 화면은 제품 연구 1차 검증입니다. 고객관리 판단 비교(시험 A)까지 묶은 시험 A~D 는 「기술 검증」 화면에 있습니다
        <ChevronRightIcon className="ml-auto h-4 w-4 shrink-0" />
      </Link>

      <p
        role="note"
        data-test-data-banner
        className="rounded-card bg-gold-soft/60 px-4 py-3 text-[0.9375rem] font-bold leading-relaxed text-gold-deep ring-1 ring-gold/30"
      >
        시험용 가상 데이터 — 실제 고객 자료와 분리되어 있습니다. 고객 이름은 「시험고객 01」 처럼, id 는 모두 「test-」 로
        시작합니다. 여기 숫자는 계산이 맞는지 확인한 것이지 매장 성과가 아닙니다.
      </p>

      {report && (
        <>
          <Card>
            <div className="flex flex-wrap items-center gap-2" data-store-untouched={untouched ? "1" : "0"}>
              <CheckIcon className={`h-5 w-5 ${untouched ? "text-positive" : "text-danger"}`} />
              <p className="font-bold text-ink">
                {untouched
                  ? "실행 전후 매장 저장값이 같습니다 — 실제 자료에 아무것도 쓰지 않았습니다"
                  : "실행 전후 매장 저장값이 다릅니다 — 다른 창에서 저장했는지 확인해 주세요"}
              </p>
              <span className="ml-auto text-[0.8125rem] text-ink-sub">실행 {new Date(report.runAt).toLocaleString("ko-KR")}</span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={dl.json}>
                <DownloadIcon className="h-4 w-4" /> 결과 JSON
              </Button>
              <Button size="sm" variant="secondary" onClick={dl.csv}>
                <DownloadIcon className="h-4 w-4" /> 결과 CSV
              </Button>
              <Button size="sm" variant="secondary" onClick={dl.md}>
                <DownloadIcon className="h-4 w-4" /> 결과 표(Markdown)
              </Button>
            </div>
          </Card>

          <Card>
            <SectionTitle icon={<FlaskIcon className="h-4 w-4" />} tone="aqua" eyebrow="독립 검증 시나리오">
              제조 → 이용 → 반응 → 분석 → 업무 → 개선 → 비교
            </SectionTitle>
            <ol className="space-y-2" data-verify-steps>
              {report.steps.map((s) => {
                const recs = report.records.filter((r) => r.step === s.no);
                const ok = recs.every((r) => r.pass);
                return (
                  <li key={s.no} className="flex gap-3 rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line">
                    <span
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[0.875rem] font-extrabold ${
                        ok ? "bg-aqua-100 text-aqua-800" : "bg-red-100 text-danger-text"
                      }`}
                    >
                      {s.no}
                    </span>
                    <div className="min-w-0">
                      <p className="font-extrabold text-ink">
                        {s.name}{" "}
                        <span className="text-[0.8125rem] font-bold text-ink-sub">
                          시험 {recs.length}건 · {ok ? "통과" : "실패 있음"}
                        </span>
                      </p>
                      <p className="text-[0.875rem] text-ink-soft">{s.summary}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </Card>

          <div className="flex items-center justify-end gap-2">
            <label className="inline-flex min-h-[44px] items-center gap-2 text-[0.875rem] font-bold text-ink-soft">
              <input type="checkbox" checked={onlyFail} onChange={(e) => setOnlyFail(e.target.checked)} className="h-5 w-5" />
              실패만 보기
            </label>
          </div>

          {groups.map((g) => {
            const rows = report.records.filter((r) => r.group === g && (!onlyFail || !r.pass));
            if (rows.length === 0) return null;
            const all = report.records.filter((r) => r.group === g);
            return (
              <Card key={g} id={`verify-${g}`}>
                <SectionTitle
                  tone={g === "exception" ? "amber" : g === "comparison" ? "violet" : g === "core" ? "sky" : "aqua"}
                  action={
                    <Badge tone={all.every((r) => r.pass) ? "positive" : "danger"}>
                      {all.filter((r) => r.pass).length}/{all.length} 통과
                    </Badge>
                  }
                >
                  {CHECK_GROUP_LABELS[g]}
                </SectionTitle>
                <p className="mb-2 text-[0.8125rem] text-ink-sub">줄을 누르면 입력값 · 예상값 · 실제값 · 계산 근거가 펴집니다.</p>
                <ul className="space-y-1.5">
                  {rows.map((r) => (
                    <RecordRow key={r.id} r={r} />
                  ))}
                </ul>
              </Card>
            );
          })}
        </>
      )}

      <Card id="lineage">
        <SectionTitle
          icon={<BookIcon className="h-4 w-4" />}
          tone="gray"
          eyebrow="날짜 · 버전별 구분"
          hint="날짜와 커밋은 저장소 이력에서 확인한 값입니다 (한국 시간). 기존 기술 파일은 이번 개발에서 고치지 않았습니다."
        >
          기술 이력
        </SectionTitle>
        <p className="mb-2 text-[0.875rem] font-bold text-ink-soft" data-receipt={RECEIPT.date}>
          기존 기술 — {RECEIPT.label} {RECEIPT.date} 전에 커밋된 것
        </p>
        <LineageTable items={EXISTING_TECH} tone="existing" />
        <p className="mb-2 mt-5 text-[0.875rem] font-bold text-ink-soft">
          {RECEIPT.label} 뒤 후속 고도화 (최근) — {RND_MODULE.name} {RND_MODULE.version} · {RND_MODULE.since}
        </p>
        <p className="mb-2 text-[0.75rem] text-ink-sub">
          시작 기준점 {BASELINE.date} · {BASELINE.commit} ({BASELINE.label}). 접수일부터 그 사이 커밋은 화면 · 입력 편의 개선(UI/UX 6~8차)이었고 판단 엔진은 바뀌지 않았습니다.
        </p>
        <LineageTable items={NEW_TECH} tone="new" />
      </Card>
    </div>
  );
}
