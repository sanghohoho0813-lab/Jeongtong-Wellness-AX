"use client";

/**
 * 개선 전후 비교 — 네 칸 요약 (CASE 03)
 * ====================================
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 *   ① 무엇을 바꿨나      제조조건 전 → 후 (바뀐 칸만) · 버전별 표본
 *   ② 어떤 잣대로 보나   표본 각 5건 · 만족도 0.5점 · 불편 15%p — 지금 값이 기준을 넘는지
 *   ③ 결과               만족도 · 불편 · 같은 고객 변화를 큰 숫자로
 *   ④ 그래서 무엇을      이 개선을 만든 결정 · 시험 기록 · 후속 업무 · 더 확인할 것 · 표준 채택
 *
 * 계산은 아래 「나란히 보기」 와 같은 함수(compareStats · sameCustomerPairs ·
 * diffVersions)를 그대로 쓴다. 이 칸은 그 값을 읽기 쉽게 다시 놓을 뿐이다.
 *
 * 【3차 고도화 · 2026-12-10】 lib/rnd/design.ts
 *   ① 바뀐 조건을 다섯 종류(원료 배합 · 반죽 두께 · 제조방법 · 제품 규격 · 기타 제조조건)로
 *      나누고 「한 가지만 바꾼 시험 / 여러 조건을 함께 바꾼 시험」 을 먼저 밝힌다.
 *   ② 판단하기 어려운 점 다섯 가지(표본 · 누락 · 기간 사이 · 기간 길이 · 여러 조건)를
 *      걸리든 안 걸리든 모두 보인다.
 *   ③ 「나아졌나?」 와 「무엇 때문인가?」 를 따로 답한다.
 *
 * 원인을 단정하지 않는다. 반응이 좋아졌어도 「제품 덕분」 이라고 쓰지 않고,
 * 여러 조건이 함께 바뀌었으면 그 사실을 먼저 적는다. 몸 상태 · 효과는 판단하지 않는다.
 */

import Link from "next/link";
import { ReactNode } from "react";
import {
  MEANINGFUL_DIFF,
  MEANINGFUL_RATE_DIFF,
  MIN_SAMPLE,
  ReactionStats,
  VERDICT_LABELS,
  VersionComparison,
  sameCustomerPairs,
} from "@/lib/rnd/analysis";
import { CHANGE_KIND_LABELS, designOf, difficultiesOf, twoAnswers } from "@/lib/rnd/design";
import {
  DISCOMFORT_LABELS,
  DiscomfortCode,
  FOLLOWUP_STATUS_LABELS,
  ProductVersion,
  TRIAL_OUTCOME_LABELS,
} from "@/lib/rnd/types";
import type { useRnd } from "@/lib/rnd/useRnd";
import { formatDateKr } from "@/lib/utils/date";
import { fmtMean, fmtPct, fmtSigned, fmtSignedPt } from "@/components/rnd/parts";

type Rx = ReturnType<typeof useRnd>;

function Box({ no, title, sub, children, data }: { no: string; title: string; sub?: string; children: ReactNode; data: string }) {
  return (
    <section data-cmp-step={data} className="min-w-0 rounded-card bg-card p-4 shadow-card ring-1 ring-stone-line">
      <div className="mb-2.5 flex items-baseline gap-2">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-deep-800 text-[0.8125rem] font-extrabold text-white">
          {no}
        </span>
        <p className="text-[1.0625rem] font-extrabold text-ink">{title}</p>
        {sub && <p className="text-[0.8125rem] font-bold text-ink-sub">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

function Crit({ ok, warn, label, value }: { ok: boolean; warn?: boolean; label: string; value: string }) {
  return (
    <li className="flex items-start gap-2.5 py-1.5" data-crit={ok ? "ok" : warn ? "warn" : "no"}>
      <span
        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-extrabold ${
          warn ? "bg-warn text-white" : ok ? "bg-aqua-700 text-white" : "bg-stone-bg-deep text-ink-faint ring-1 ring-stone-line"
        }`}
        aria-label={warn ? "주의" : ok ? "기준 넘음" : "기준 못 넘음"}
      >
        {warn ? "!" : ok ? "✓" : "–"}
      </span>
      <span className="min-w-0 flex-1 text-[0.9375rem] font-bold text-ink-soft">{label}</span>
      <span className="nowrap-num shrink-0 text-[0.9375rem] font-extrabold tabular text-ink">{value}</span>
    </li>
  );
}

function BigPair({ label, before, after, diff, good }: { label: string; before: string; after: string; diff: string; good?: boolean }) {
  return (
    <div className="min-w-0 rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line">
      <p className="text-[0.8125rem] font-bold text-ink-sub">{label}</p>
      <p className="nowrap-num tabular mt-0.5 text-[1.625rem] font-extrabold leading-tight text-ink">
        <span className="text-ink-sub">{before}</span>
        <span className="mx-1.5 text-[1.125rem] text-ink-faint">→</span>
        {after}
      </p>
      <p className={`nowrap-num tabular text-[0.9375rem] font-extrabold ${good === undefined ? "text-ink-sub" : good ? "text-positive-text" : "text-danger-text"}`}>
        {diff}
      </p>
    </div>
  );
}

export default function CompareSteps({
  rx,
  va,
  vb,
  sa,
  sb,
  cmp,
}: {
  rx: Rx;
  va: ProductVersion;
  vb: ProductVersion;
  sa: ReactionStats;
  sb: ReactionStats;
  cmp: VersionComparison;
}) {
  const design = designOf(va, vb);
  const changes = design.changes;
  const checks = difficultiesOf(sa, sb, design);
  const answers = twoAnswers(design, VERDICT_LABELS[cmp.verdict], checks);
  const pairs = sameCustomerPairs(rx.join.rows, va.id, vb.id);
  const both = sa.sufficient && sb.sufficient;
  const satOk = cmp.satisfactionDiff !== undefined && Math.abs(cmp.satisfactionDiff) >= MEANINGFUL_DIFF;
  const rateOk = cmp.discomfortRateDiff !== undefined && Math.abs(cmp.discomfortRateDiff) >= MEANINGFUL_RATE_DIFF;

  // ④ — 이 개선과 이어진 기록
  const decision = vb.fromSuggestionId ? rx.rnd.decisions.find((d) => d.suggestionId === vb.fromSuggestionId) : undefined;
  const trials = rx.rnd.trials.filter(
    (t) => t.versionId === va.id || t.versionId === vb.id || t.baselineVersionId === va.id || t.baselineVersionId === vb.id,
  );
  const followups = rx.rnd.followups;
  const fDone = followups.filter((f) => f.status === "done").length;
  const adopted = trials.find((t) => t.versionId === vb.id && t.outcome === "adopted");
  const running = trials.filter((t) => t.outcome === "running");
  const leftDiscomforts = (Object.keys(sb.discomfort) as DiscomfortCode[]).filter((k) => sb.discomfort[k] > 0);
  const openForB = rx.openSuggestions.filter((s) => s.versionId === vb.id || s.compareVersionId === vb.id);

  const needs: string[] = [];
  if (!both) needs.push(`표본이 모자랍니다 — 두 버전 모두 만족도 기록 ${MIN_SAMPLE}건까지 더 모은 뒤 다시 봅니다`);
  if (design.type === "multi")
    needs.push(`조건 ${design.count}가지가 함께 바뀌었습니다 — 어느 조건 때문인지는 한 가지씩 바꾼 시험으로만 확인할 수 있습니다`);
  else if (design.type === "single" && both)
    needs.push(`「${CHANGE_KIND_LABELS[changes[0].kind]}」 하나만 바꾼 시험입니다 — 같은 조건으로 한 번 더 만들어 반응이 되풀이되는지 봅니다`);
  for (const c of checks) if (c.hit && !c.blocks && c.key !== "multi" && c.why) needs.push(c.why);
  for (const k of leftDiscomforts)
    needs.push(`개선 후에도 「${DISCOMFORT_LABELS[k]}」 ${sb.discomfort[k]}건 — 같은 불편이 다시 쌓이는지 지켜봅니다`);
  if (sb.missing.any > 0) needs.push(`개선 후 반응을 적지 않은 방문 ${sb.missing.any}건 — 방문 기록 때 반응을 눌러 주세요`);
  for (const t of running) needs.push(`진행 중인 시험(${t.title}) — 결과를 적어야 끝납니다`);
  if (openForB.length) needs.push(`이 버전에 대한 새 개선 제안 ${openForB.length}건이 승인을 기다립니다`);

  return (
    <div className="grid gap-3 xl:grid-cols-2" data-compare-steps>
      {/* ① */}
      <Box no="①" title="무엇을 바꿨나" sub={`${va.label} → ${vb.label}`} data="input">
        <div
          className={`mb-2.5 rounded-btn px-3 py-2 ring-1 ${
            design.type === "multi" ? "bg-gold-soft/50 ring-gold/30" : "bg-aqua-50 ring-aqua-100 dark:bg-aqua-400/10 dark:ring-aqua-400/20"
          }`}
          data-trial-design={design.type}
        >
          <p className="text-[1rem] font-extrabold text-ink">{design.title}</p>
          <p className="mt-0.5 text-[0.8125rem] leading-snug text-ink-soft">{design.meaning}</p>
        </div>
        {changes.length === 0 ? (
          <p className="text-[0.9375rem] text-ink-sub">두 버전의 원료 · 규격 · 제조조건 칸이 같습니다.</p>
        ) : (
          <table className="w-full text-left text-[0.9375rem]" data-cond-diff>
            <thead>
              <tr className="text-[0.75rem] font-bold text-ink-sub">
                <th className="py-1 pr-2">항목</th>
                <th className="py-1 pr-2">전 · {va.label}</th>
                <th className="py-1 pr-2">후 · {vb.label}</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={`${c.kind}-${c.label}`} className="border-t border-stone-line" data-change-kind={c.kind}>
                  <td className="py-1.5 pr-2 font-bold text-ink-soft">
                    {c.label}
                    <span className="block text-[0.75rem] font-bold text-ink-faint">{CHANGE_KIND_LABELS[c.kind]}</span>
                  </td>
                  <td className="tabular py-1.5 pr-2 text-ink-sub">{c.kind === "method" ? (c.before ? "이전 방법" : "없음") : c.before ?? "없음"}</td>
                  <td className="tabular py-1.5 pr-2 text-[1.0625rem] font-extrabold text-aqua-800 dark:text-aqua-300">
                    {c.kind === "method" ? (c.after ? "바뀐 방법" : "지움") : c.after ?? "뺌"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="mt-2.5 grid grid-cols-2 gap-2 text-[0.8125rem]">
          {[
            [va, sa],
            [vb, sb],
          ].map(([v, s]) => {
            const vv = v as ProductVersion;
            const ss = s as ReactionStats;
            return (
              <p key={vv.id} className="rounded-btn bg-card-soft px-2.5 py-1.5 font-bold text-ink-sub ring-1 ring-stone-line">
                <b className="text-ink">{vv.label}</b> 고객 {ss.customers}명 · 방문 {ss.visits}건
                <span className="block font-normal">반응 {ss.rated}건 · 누락 {ss.missing.any}건</span>
              </p>
            );
          })}
        </div>
      </Box>

      {/* ② */}
      <Box no="②" title="어떤 잣대로 보나" sub="미리 정한 기준" data="criteria">
        <p className="mb-0.5 text-[0.8125rem] font-extrabold text-ink-sub">차이가 있다고 볼 기준</p>
        <ul className="divide-y divide-stone-line">
          <Crit ok={satOk} label={`만족도 평균 ${MEANINGFUL_DIFF}점 이상 차이`} value={`${fmtSigned(cmp.satisfactionDiff)}점`} />
          <Crit
            ok={rateOk}
            label={`불편을 말한 방문 비율 ${Math.round(MEANINGFUL_RATE_DIFF * 100)}%p 이상 차이`}
            value={fmtSignedPt(cmp.discomfortRateDiff)}
          />
        </ul>
        <p className="mb-0.5 mt-2.5 text-[0.8125rem] font-extrabold text-ink-sub">판단하기 어려운 점 — 다섯 가지를 늘 확인</p>
        <ul className="divide-y divide-stone-line" data-difficulties={checks.filter((c) => c.hit).length}>
          {checks.map((c) => (
            <li key={c.key} className="py-1.5" data-difficulty={c.key} data-hit={c.hit ? "1" : "0"}>
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-extrabold ${
                    c.hit ? (c.blocks ? "bg-danger text-white" : "bg-warn text-white") : "bg-aqua-700 text-white"
                  }`}
                  aria-label={c.hit ? (c.blocks ? "판정 안 함" : "주의") : "걸리지 않음"}
                >
                  {c.hit ? "!" : "✓"}
                </span>
                <span className="min-w-0 flex-1 text-[0.9375rem] font-bold text-ink-soft">{c.label}</span>
                <span className="nowrap-num shrink-0 text-[0.875rem] font-extrabold tabular text-ink">{c.value}</span>
              </div>
              {c.hit && c.why && <p className="ml-[1.875rem] mt-0.5 text-[0.8125rem] leading-snug text-ink-sub">{c.why}</p>}
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-sub">
          기준은 비교 전에 정해 둔 값입니다(lib/rnd/analysis.ts · design.ts). 표본이 모자라면 차이가 커도 판정하지 않습니다.
        </p>
      </Box>

      {/* ③ */}
      <Box no="③" title="결과" sub={both ? "기록된 고객 반응" : "판단 보류"} data="result">
        <dl className="mb-2.5 grid gap-1.5" data-two-answers>
          <div className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line" data-answer="improved">
            <dt className="text-[0.8125rem] font-bold text-ink-sub">나아졌나?</dt>
            <dd className="text-[1.0625rem] font-extrabold text-ink">{answers.improved}</dd>
          </div>
          <div className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line" data-answer="cause">
            <dt className="text-[0.8125rem] font-bold text-ink-sub">무엇 때문인가?</dt>
            <dd className="text-[1.0625rem] font-extrabold text-ink">{answers.cause}</dd>
          </div>
        </dl>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3 xl:grid-cols-2">
          <BigPair
            label="만족도 평균 (5점)"
            before={fmtMean(sa.satisfactionMean)}
            after={fmtMean(sb.satisfactionMean)}
            diff={`${fmtSigned(cmp.satisfactionDiff)}점`}
            good={cmp.satisfactionDiff === undefined ? undefined : cmp.satisfactionDiff >= 0}
          />
          <BigPair
            label="불편을 말한 방문"
            before={fmtPct(sa.discomfortRate)}
            after={fmtPct(sb.discomfortRate)}
            diff={fmtSignedPt(cmp.discomfortRateDiff)}
            good={cmp.discomfortRateDiff === undefined ? undefined : cmp.discomfortRateDiff <= 0}
          />
          <div className="min-w-0 rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line xl:col-span-2" data-pair-summary>
            <p className="text-[0.8125rem] font-bold text-ink-sub">같은 고객 (두 버전 모두 쓰신 분)</p>
            <p className="nowrap-num tabular mt-0.5 text-[1.625rem] font-extrabold leading-tight text-ink">
              {pairs.improved}
              <span className="text-[1rem] font-bold text-ink-sub"> / {pairs.pairs.length}명 좋아짐</span>
            </p>
            <p className="text-[0.9375rem] font-extrabold text-ink-sub">
              같음 {pairs.same} · 나빠짐 {pairs.worse}
              {pairs.meanDiff !== undefined && ` · 평균 ${fmtSigned(pairs.meanDiff)}`}
            </p>
          </div>
        </div>
        <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-sub">
          고객이 말씀하신 반응을 센 값입니다. 손님 구성 · 시기 · 다른 조건도 영향을 주므로 「제품 덕분」 이라고 단정하지 않고, 몸 상태나 효과는
          판단하지 않습니다.
        </p>
      </Box>

      {/* ④ */}
      <Box no="④" title="그래서 무엇을" sub="이어진 업무와 남은 확인" data="action">
        <ul className="space-y-1.5 text-[0.875rem]" data-linked-work>
          <li className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line">
            <b className="text-ink">이 개선을 시작한 결정</b>{" "}
            {decision ? (
              <span className="text-ink-soft">
                {decision.snapshot.title} — {decision.status === "approved" ? "승인" : "보류"} {formatDateKr(decision.decidedAt)}
              </span>
            ) : (
              <span className="text-ink-sub">제안에서 시작하지 않은 버전입니다 (직접 등록)</span>
            )}
          </li>
          <li className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line" data-linked-trials={trials.length}>
            <b className="text-ink">시험 기록 {trials.length}건</b>{" "}
            <span className="text-ink-soft">
              {trials.length === 0
                ? "없음"
                : trials.map((t) => `${t.title} — ${TRIAL_OUTCOME_LABELS[t.outcome]}`).join(" / ")}
            </span>
          </li>
          <li className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line">
            <b className="text-ink">고객 후속 업무 {followups.length}건</b>{" "}
            <span className="text-ink-soft">
              {FOLLOWUP_STATUS_LABELS.done} {fDone} · 남음 {followups.length - fDone}
            </span>
          </li>
        </ul>

        <p className="mb-1 mt-3 text-[0.875rem] font-extrabold text-ink">더 확인할 것</p>
        {needs.length === 0 ? (
          <p className="text-[0.875rem] text-ink-sub" data-needs="0">
            기준에 걸린 추가 확인 사항이 없습니다.
          </p>
        ) : (
          <ul className="space-y-1" data-needs={needs.length}>
            {needs.map((n) => (
              <li key={n} className="flex items-start gap-2 text-[0.875rem] leading-snug text-ink-soft">
                <span className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                {n}
              </li>
            ))}
          </ul>
        )}

        <div
          className={`mt-3 rounded-btn px-3 py-2.5 ring-1 ${
            adopted ? "bg-emerald-50 ring-emerald-100 dark:bg-emerald-400/10" : "bg-gold-soft/50 ring-gold/30"
          }`}
          data-standard={adopted ? "adopted" : "not-yet"}
        >
          <p className="text-[0.9375rem] font-extrabold text-ink">
            {adopted
              ? `표준 채택: ${rx.versionName(vb.id)} (시험 결과 「채택」 ${formatDateKr(adopted.endedAt ?? adopted.updatedAt ?? adopted.createdAt)})`
              : `아직 표준으로 채택하지 않았습니다`}
          </p>
          <p className="mt-0.5 text-[0.8125rem] leading-snug text-ink-sub">
            {adopted
              ? "담당자가 시험 기록에 남긴 결정입니다."
              : "담당자가 시험 기록에 결과를 「채택」 으로 적으면 표준 버전으로 표시됩니다."}{" "}
            지점이 하나라 지점별 비교 · 표준 전달 기능은 아직 없습니다(모든 기록에 지점 칸은 있음).
          </p>
          {!adopted && (
            <Link href="/rnd#rnd-trials" className="tap-line mt-1 inline-block text-[0.875rem] font-extrabold text-aqua-800 underline-offset-4 hover:underline dark:text-aqua-400">
              시험 기록에서 결과 적기
            </Link>
          )}
        </div>
      </Box>
    </div>
  );
}
