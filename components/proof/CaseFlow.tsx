/**
 * 기술 검증 화면의 짜임 — CASE 하나 = 질문 하나 = 여섯 단계
 * ========================================================
 *
 * 【3차 고도화 · 2026-12-10】
 *
 * 심사하시는 분이 위에서 아래로 한 번 읽으면 되도록 모든 CASE 를 같은 순서로 놓는다.
 *
 *   ① 현장 문제 → ② 기존 방식의 한계 → ③ 데이터 입력 → ④ 기술적 판단 과정 → ⑤ 결과 → ⑥ 후속 실행
 *
 * 꾸밈은 줄이고(카드 안에 카드를 겹치지 않음) 번호 · 화살표 · 좌우 비교 · 큰 숫자로 읽게 한다.
 * 종이(A4)로 뽑아도 같은 순서로 읽히도록 CASE 마다 새 쪽에서 시작한다.
 *
 * CASE 머리에 「언제 생긴 기술인가」 를 붙인다 (era) — 공식 접수일(lib/rnd/lineage.ts RECEIPT)
 * 전에 있던 기존 기술인지, 그 뒤에 더한 최근 고도화인지를 심사자가 섞어 읽지 않게.
 */

import { ReactNode } from "react";

export interface CaseEra {
  kind: "existing" | "recent";
  /** 짧은 이름 — 「기존 기술」 · 「최근 고도화」 */
  label: string;
  /** 날짜 근거 한 줄 */
  basis: string;
}

export const STEP_TITLES = ["현장 문제", "기존 방식의 한계", "데이터 입력", "기술적 판단 과정", "결과", "후속 실행"] as const;

export function CaseBlock({
  no,
  question,
  conclusion,
  era,
  children,
  footer,
}: {
  no: "01" | "02" | "03";
  question: string;
  /** 언제 생긴 기술인가 — 공식 접수일 기준 */
  era: CaseEra;
  /** 한 줄 결론 — 질문 바로 아래 */
  conclusion: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section
      id={`case-${no}`}
      data-case={no}
      className="proof-case scroll-mt-24 rounded-card bg-card px-4 py-5 shadow-card ring-1 ring-stone-line sm:px-7 sm:py-7 print:break-before-page"
    >
      <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <span className="text-[0.875rem] font-extrabold tracking-[0.14em] text-aqua-700 dark:text-aqua-300">CASE {no}</span>
        <span
          data-case-era={era.kind}
          className={
            era.kind === "existing"
              ? "rounded-full bg-deep-800 px-2.5 py-0.5 text-[0.8125rem] font-extrabold text-white print:bg-white print:text-ink print:ring-1 print:ring-deep-800"
              : "rounded-full bg-amber-100 px-2.5 py-0.5 text-[0.8125rem] font-extrabold text-amber-900 ring-1 ring-amber-300 dark:bg-amber-900/40 dark:text-amber-100 dark:ring-amber-700 print:bg-white"
          }
        >
          {era.label}
        </span>
        <span className="break-keep text-[0.8125rem] text-ink-sub" data-case-era-basis>
          {era.basis}
        </span>
      </p>
      <h2 className="mt-1 break-keep text-[1.5rem] font-extrabold leading-snug text-ink sm:text-[1.875rem]">{question}</h2>
      <p
        className="mt-3 break-keep rounded-btn bg-deep-800 px-4 py-3 text-[1.0625rem] font-extrabold leading-snug text-white print:bg-white print:text-ink print:ring-2 print:ring-deep-800"
        data-case-conclusion
      >
        {conclusion}
      </p>
      <ol className="mt-6" data-case-steps>
        {children}
      </ol>
      {footer}
    </section>
  );
}

export function Step({ n, children, last = false }: { n: 1 | 2 | 3 | 4 | 5 | 6; children: ReactNode; last?: boolean }) {
  return (
    <li className="grid grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 sm:grid-cols-[2.5rem_minmax(0,1fr)] sm:gap-x-4" data-case-step={n}>
      <div className="flex flex-col items-center" aria-hidden>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-aqua-700 text-[1.0625rem] font-extrabold text-white sm:h-10 sm:w-10">
          {n}
        </span>
        {!last && (
          <>
            <span className="mt-1 w-0.5 flex-1 bg-aqua-200 dark:bg-aqua-400/30" />
            <span className="h-0 w-0 border-x-[7px] border-t-[9px] border-x-transparent border-t-aqua-300 dark:border-t-aqua-400/50" />
          </>
        )}
      </div>
      <div className={`min-w-0 pt-1.5 sm:pt-2 ${last ? "" : "pb-7"}`}>
        <p className="text-[1.125rem] font-extrabold leading-tight text-ink">{STEP_TITLES[n - 1]}</p>
        <div className="mt-2.5 text-[0.9375rem] leading-relaxed text-ink-soft">{children}</div>
      </div>
    </li>
  );
}

/** 기존 방식(왼쪽) → 개선 방식(오른쪽) */
export function Versus({
  before,
  after,
}: {
  before: { label: string; body: ReactNode };
  after: { label: string; body: ReactNode };
}) {
  return (
    <div className="grid items-stretch gap-2 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]" data-versus>
      <div className="min-w-0 rounded-btn bg-stone-bg-deep/70 px-3.5 py-3 ring-1 ring-stone-line" data-side="before">
        <p className="text-[0.8125rem] font-extrabold text-ink-sub">기존 방식 · {before.label}</p>
        <div className="mt-1.5">{before.body}</div>
      </div>
      <div aria-hidden className="flex items-center justify-center text-[1.5rem] font-extrabold leading-none text-aqua-600">
        <span className="sm:hidden">↓</span>
        <span className="hidden sm:inline">→</span>
      </div>
      <div
        className="min-w-0 rounded-btn bg-aqua-50 px-3.5 py-3 ring-1 ring-aqua-200 dark:bg-aqua-400/10 dark:ring-aqua-400/30"
        data-side="after"
      >
        <p className="text-[0.8125rem] font-extrabold text-aqua-800 dark:text-aqua-300">개선 방식 · {after.label}</p>
        <div className="mt-1.5">{after.body}</div>
      </div>
    </div>
  );
}

/** 큰 숫자 하나 — 「8 → 1」 처럼 전후를 함께 줄 수 있다 */
export function Big({
  label,
  before,
  sep = "→",
  value,
  unit,
  sub,
  data,
}: {
  label: string;
  before?: string;
  /** 전 → 후 가 아니라 두 값을 나란히 놓을 때는 「·」 */
  sep?: string;
  value: string;
  unit?: string;
  sub?: ReactNode;
  data?: string;
}) {
  return (
    <div className="min-w-0 border-l-4 border-aqua-600 pl-3" data-big={data}>
      <p className="break-keep text-[0.8125rem] font-bold leading-snug text-ink-sub">{label}</p>
      <p className="nowrap-num tabular mt-0.5 text-[2.25rem] font-extrabold leading-none text-ink sm:text-[2.5rem] print:text-[1.625rem]">
        {before !== undefined && (
          <>
            <span className="text-ink-faint">{before}</span>
            <span className="mx-1.5 text-[1.375rem] text-aqua-600 print:text-[1rem]">{sep}</span>
          </>
        )}
        <span className="text-aqua-800 dark:text-aqua-300">{value}</span>
        {unit && <span className="ml-1 text-[1rem] font-bold text-ink-sub">{unit}</span>}
      </p>
      {sub && <p className="mt-1 break-keep text-[0.8125rem] leading-snug text-ink-sub">{sub}</p>}
    </div>
  );
}

/** 1 → 2 → 3 … 이어지는 실행 (좁으면 아래로 접힌다) */
export function Chain({ items, data }: { items: Array<{ label: string; sub?: string }>; data?: string }) {
  return (
    <ol className="flex flex-wrap items-stretch gap-y-2" data-chain={data}>
      {items.map((it, i) => (
        <li key={it.label} className="flex min-w-0 items-center">
          <div className="min-w-0 max-w-[15rem] rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line">
            <p className="break-keep text-[0.9375rem] font-extrabold leading-snug text-ink">{it.label}</p>
            {it.sub && <p className="mt-0.5 break-keep text-[0.8125rem] leading-snug text-ink-sub">{it.sub}</p>}
          </div>
          {i < items.length - 1 && (
            <span aria-hidden className="px-1.5 text-[1.25rem] font-extrabold text-aqua-600">
              →
            </span>
          )}
        </li>
      ))}
    </ol>
  );
}

/** 연락 · 아직 같은 판단 알약 */
export function Call({ on, children }: { on: boolean; children?: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.8125rem] font-extrabold ${
        on ? "bg-aqua-700 text-white" : "bg-card text-ink-sub ring-1 ring-stone-line"
      }`}
    >
      {children ?? (on ? "연락" : "아직")}
    </span>
  );
}

/** 숨기지 않는 한계 */
export function Limits({ title, items, data }: { title: string; items: ReactNode[]; data?: string }) {
  return (
    <div className="mt-3 rounded-btn bg-amber-50 px-3.5 py-3 ring-1 ring-amber-100 dark:bg-amber-400/10 dark:ring-amber-400/20" data-limits={data}>
      <p className="text-[0.9375rem] font-extrabold text-ink">{title}</p>
      <ul className="mt-1 space-y-1">
        {items.map((x, i) => (
          <li key={i} className="flex items-start gap-2 text-[0.875rem] leading-snug text-ink-soft">
            <span className="mt-[0.45rem] h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
            <span className="min-w-0">{x}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
