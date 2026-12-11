"use client";

/**
 * 기술 검증 화면의 조각들 — 방식 비교 · 고객별 결과표 · 시험 기록 줄
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 * 글자보다 숫자와 막대로 읽히게 한다. 보는 사람이 「몇 명을 놓쳤나」 를
 * 표를 뒤지지 않고 한눈에 알아야 한다. 색은 두 가지 뜻만 쓴다:
 * 맞음(초록) · 틀림(빨강). 강조는 브랜드 아쿠아 하나.
 */

import { Badge } from "@/components/ui";
import type { MethodResult } from "@/lib/verification/care-compare";
import type { SuiteRecord } from "@/lib/verification/types";
import { careDisplayName } from "@/lib/env/verify-names";
import { CARE_CASES } from "@/lib/verification/care-fixture";

const truth = (code: string) => CARE_CASES.find((c) => c.code === code)!;

/** 방식 하나 — 틀린 판단 수를 큰 숫자 + 막대로 */
export function MethodCompare({ methods }: { methods: MethodResult[] }) {
  const total = CARE_CASES.length;
  return (
    <ul className="space-y-2.5" data-method-compare>
      {methods.map((m) => {
        const x = m.metrics;
        const wrong = x.missed + x.over;
        const right = x.selected - x.over;
        const mine = m.key === "composite";
        return (
          <li
            key={m.key}
            data-method={m.key}
            className={`rounded-card px-4 py-3 ring-1 ${
              mine ? "bg-aqua-50 ring-aqua-200 dark:bg-aqua-400/10" : "bg-card-soft ring-stone-line"
            }`}
          >
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className={`min-w-[9.5rem] text-[1rem] font-extrabold ${mine ? "text-aqua-800 dark:text-aqua-300" : "text-ink"}`}>
                {mine ? "복합조건 판단" : m.label}
                <span className="block text-[0.75rem] font-bold text-ink-sub">
                  {mine ? "방문주기 · 예정일 · 이용권 · 상담 · 등록일" : "마지막 방문 뒤 날짜만 본다"}
                </span>
              </p>
              <p className="nowrap-num tabular text-[2rem] font-extrabold leading-none tracking-tight text-ink" data-wrong={wrong}>
                {wrong}
                <span className="ml-1 text-[0.9375rem] font-bold text-ink-sub">명 틀림</span>
              </p>
              <p className="text-[0.875rem] font-bold text-ink-soft">
                놓침 <b className="tabular text-danger-text">{x.missed}</b> · 불필요 연락{" "}
                <b className="tabular text-danger-text">{x.over}</b>
              </p>
              <p className="ml-auto text-[0.8125rem] font-bold text-ink-sub">
                근거 맞음 <b className="tabular text-ink">{x.reasonMatched}</b>/{right} · 할 일 맞음{" "}
                <b className="tabular text-ink">{x.actionMatched}</b>/{right}
              </p>
            </div>
            {/* 20칸 막대 — 고객 한 명이 한 칸. 빨강 = 틀린 판단 */}
            <div className="mt-2 flex gap-[3px]" aria-hidden>
              {Array.from({ length: total }, (_, i) => (
                <span
                  key={i}
                  className={`h-2.5 flex-1 rounded-sm ${i < wrong ? "bg-danger" : mine ? "bg-aqua-400" : "bg-stone-line"}`}
                />
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * 고객 20명 × 방식 — 누가 누구를 놓쳤나.
 * ● 연락 대상으로 고름 · ○ 고르지 않음. 칸 색이 맞음/틀림.
 */
export function CaseMatrix({ methods }: { methods: MethodResult[] }) {
  return (
    <div className="-mx-1 overflow-x-auto px-1" data-case-matrix>
      <table className="w-full min-w-[40rem] border-separate border-spacing-y-1 text-left">
        <thead>
          <tr className="text-[0.75rem] font-bold text-ink-sub">
            <th className="px-2 py-1">고객</th>
            <th className="px-2 py-1">정답</th>
            {methods.map((m) => (
              <th key={m.key} className={`px-1 py-1 text-center ${m.key === "composite" ? "text-aqua-800 dark:text-aqua-300" : ""}`}>
                {m.key === "composite" ? "복합조건" : m.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {CARE_CASES.map((c) => (
            <tr key={c.code} data-case={c.code} className="bg-card-soft text-[0.8125rem]">
              <td className="rounded-l-btn px-2 py-1.5 align-top">
                <b className="text-ink">{careDisplayName(c.code)}</b>
                <span className="block max-w-[22rem] text-[0.75rem] leading-snug text-ink-sub">{c.purpose}</span>
              </td>
              <td className="whitespace-nowrap px-2 py-1.5 align-top font-bold">
                {c.needs ? <span className="text-ink">연락 필요</span> : <span className="text-ink-sub">필요 없음</span>}
              </td>
              {methods.map((m, i) => {
                const row = m.rows.find((r) => r.code === c.code)!;
                const ok = row.selected === truth(c.code).needs;
                return (
                  <td
                    key={m.key}
                    className={`px-1 py-1.5 text-center align-top ${i === methods.length - 1 ? "rounded-r-btn" : ""}`}
                    title={row.reasons.join(" · ") || "고르지 않음"}
                  >
                    <span
                      className={`inline-flex h-7 w-7 items-center justify-center rounded-full text-[0.875rem] font-extrabold ${
                        ok
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-400/10 dark:text-emerald-300"
                          : "bg-red-50 text-red-700 ring-1 ring-red-200 dark:bg-red-400/10 dark:text-red-300"
                      }`}
                      aria-label={`${row.selected ? "고름" : "안 고름"} · ${ok ? "맞음" : "틀림"}`}
                    >
                      {row.selected ? "●" : "○"}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[0.75rem] text-ink-sub">
        ● 연락 대상으로 고름 · ○ 고르지 않음 · 초록 = 정답과 같음 · 빨강 = 정답과 다름. 칸에 손을 올리면 그 방식이 내세운 근거가 보입니다.
      </p>
    </div>
  );
}

export function show(v: unknown): string {
  return typeof v === "string" ? v : JSON.stringify(v);
}

/** 시험 한 건 — 접힌 줄을 누르면 입력 · 예상 · 실제 · 근거 */
export function SuiteRecordRow({ r }: { r: SuiteRecord }) {
  return (
    <li data-check={r.id} data-pass={r.pass ? "1" : "0"}>
      <details open={!r.pass} className="group rounded-btn bg-card ring-1 ring-stone-line">
        <summary className="flex min-h-[44px] cursor-pointer list-none items-center gap-2 px-3.5 py-2">
          <span className="nowrap-num w-20 shrink-0 font-mono text-[0.8125rem] font-bold text-ink-sub">{r.id}</span>
          <span className="min-w-0 flex-1 text-[0.875rem] font-bold leading-snug text-ink">{r.title}</span>
          <Badge tone={r.pass ? "positive" : "danger"} dot>
            {r.pass ? "예상과 같음" : "예상과 다름"}
          </Badge>
        </summary>
        <div className="border-t border-stone-line px-3.5 pb-3 pt-2">
          <p className="text-[0.8125rem] text-ink-sub">
            <b className="text-ink-soft">입력</b> {r.input}
          </p>
          <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
            <div className="min-w-0 rounded-btn bg-card-soft px-2.5 py-1.5 ring-1 ring-stone-line">
              <p className="text-[0.75rem] font-bold text-ink-sub">예상값 (먼저 적음)</p>
              <p className="break-all font-mono text-[0.75rem] text-ink">{show(r.expected)}</p>
            </div>
            <div className="min-w-0 rounded-btn bg-card-soft px-2.5 py-1.5 ring-1 ring-stone-line">
              <p className="text-[0.75rem] font-bold text-ink-sub">실제값 (프로그램)</p>
              <p className="break-all font-mono text-[0.75rem] text-ink">{show(r.actual)}</p>
            </div>
          </div>
          {r.basis && <p className="mt-1 text-[0.75rem] text-ink-sub">계산 근거: {r.basis}</p>}
          {r.from && <p className="mt-0.5 text-[0.75rem] text-ink-faint">1차 검증 기록 {r.from} 에서 옮김</p>}
        </div>
      </details>
    </li>
  );
}
