"use client";

/**
 * 판단 과정 — 「왜 이 고객을 오늘 챙기라고 했나」 를 네 칸으로
 * ==========================================================
 *
 * 【신규 · AX 기술검증 2.0 · CASE 01 · 2026-12-10】
 *
 *   ① 입력된 자료   마지막 방문 · 평소 주기 · 예정일 · 이용권 · 등록 · 상담
 *   ② 판단 기준     일곱 조건 — 해당한 것과 **해당하지 않은 것까지** 이유와 함께
 *   ③ 판단 결과     조건마다 붙은 점수를 한 막대로 (관리 권장 35 · 우선 연락 60)
 *   ④ 할 일         엔진이 만든 할 일과 오늘 처리 상태
 *   + 처리 후 변화  처리 기록 → 그 뒤 방문 → 지금 판단
 *
 * 점수를 다시 계산하지 않는다. lib/explain/priority-explain.ts 가 엔진과 같은
 * 규칙으로 조건별 점수를 펼치고, 합계와 근거 문장이 엔진과 같을 때만(consistent)
 * 이 풀이를 보인다. 다르면 엔진 근거만 보이고 「풀이 불일치」 를 알린다.
 *
 * 입력 칸과 기준 줄은 같은 번호 · 같은 색으로 잇는다 — 「예정일 7일 지남」 칸이
 * 「잡아 둔 관리 예정일 +51점」 줄로 이어지는 것이 눈으로 보이게.
 */

import { useEffect, useMemo, useRef } from "react";
import type { BriefingTask, CareRuleSettings, Staff, Visit } from "@/lib/types";
import { TASK_CONTACT_RESULT_LABELS, TASK_STATUS_LABELS } from "@/lib/types";
import type { CustomerFacts } from "@/lib/scoring/priority";
import { ExplainCheck, FactorKey, PriorityExplanation, explainPriority } from "@/lib/explain/priority-explain";
import { formatDateKr, formatDateShort } from "@/lib/utils/date";
import { recommendLevel } from "@/components/ui";

/** 조건마다 번호 — 입력 칸과 기준 줄이 같은 번호를 단다 */
const ORDER: FactorKey[] = ["schedule", "dormant", "cycle", "membership", "new", "consult", "loyal"];
const NO = (k: FactorKey) => ORDER.indexOf(k) + 1;
/** 막대 조각 색 — 브랜드 아쿠아 한 가지의 진하기만 바꾼다 */
const SEG = ["bg-aqua-700", "bg-aqua-500", "bg-aqua-400", "bg-aqua-300", "bg-aqua-200", "bg-aqua-100"];

const pts = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));

interface InputCell {
  key: string;
  label: string;
  value: string;
  sub?: string;
  /** 이 칸이 이어지는 조건 */
  links: FactorKey[];
}

function inputCells(e: PriorityExplanation): InputCell[] {
  const i = e.inputs;
  return [
    {
      key: "last",
      label: "마지막 방문",
      value: i.sinceLast === undefined ? "기록 없음" : `${i.sinceLast}일 전`,
      sub: i.lastVisitDate ? formatDateKr(i.lastVisitDate) : undefined,
      links: ["dormant", "cycle"],
    },
    {
      key: "cycle",
      label: "평소 방문주기",
      value: i.cycleDays ? `${i.cycleDays}일마다` : "아직 모름",
      sub: i.cycleDays ? `방문 ${i.visitCount}회로 계산` : `방문 ${i.visitCount}회 · 2회부터 계산`,
      links: ["cycle"],
    },
    {
      key: "schedule",
      label: "다음 관리 예정일",
      value:
        i.nextManageIn === undefined
          ? "잡혀 있지 않음"
          : i.nextManageIn < 0
            ? `${-i.nextManageIn}일 지남`
            : i.nextManageIn === 0
              ? "오늘"
              : `${i.nextManageIn}일 뒤`,
      sub: i.nextManageDate ? formatDateKr(i.nextManageDate) : undefined,
      links: ["schedule", "consult"],
    },
    {
      key: "membership",
      label: "이용권",
      value: i.membership
        ? `${i.membership.remaining}회 남음`
        : i.exhausted
          ? "다 씀"
          : "없음",
      sub: i.membership
        ? `${i.membership.name} (${i.membership.total}회)`
        : i.exhausted
          ? `${i.exhausted.name} · ${i.exhausted.purchasedDaysAgo}일 전 구매`
          : undefined,
      links: ["membership"],
    },
    {
      key: "registered",
      label: "등록",
      value: `${i.registeredDays}일차`,
      sub: `누적 방문 ${i.visitCount}회`,
      links: ["new", "loyal"],
    },
    {
      key: "consult",
      label: "상담",
      value: i.lastConsultDaysAgo === undefined ? "기록 없음" : `${i.lastConsultDaysAgo}일 전`,
      sub:
        i.lastConsultDaysAgo === undefined
          ? undefined
          : i.lastIsConsult
            ? "상담이 마지막 기록"
            : "상담 뒤 방문하심",
      links: ["consult"],
    },
  ];
}

function StepHead({ no, title, sub }: { no: string; title: string; sub?: string }) {
  return (
    <div className="mb-2 flex items-baseline gap-2">
      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-deep-800 text-[0.8125rem] font-extrabold text-white">
        {no}
      </span>
      <p className="text-[1rem] font-extrabold text-ink">{title}</p>
      {sub && <p className="text-[0.8125rem] font-bold text-ink-sub">{sub}</p>}
    </div>
  );
}

/** 막대 — 조건마다 한 조각. 35 · 60 기준선 */
export function ScoreBar({ e }: { e: PriorityExplanation }) {
  const total = Math.max(e.rawTotal, 1);
  const scale = Math.min(1, 100 / total); // 100 상한을 넘으면 비율대로 줄여 100칸에 담는다
  return (
    <div data-score-bar>
      <div className="relative h-7 w-full overflow-hidden rounded-full bg-stone-bg-deep ring-1 ring-stone-line">
        <div className="flex h-full">
          {e.factors.map((f, i) => (
            <span
              key={f.key}
              data-seg={f.key}
              className={`flex h-full items-center justify-center text-[0.75rem] font-extrabold ${SEG[i % SEG.length]} ${
                i < 2 ? "text-white" : "text-deep-900"
              }`}
              style={{ width: `${f.points * scale}%` }}
              title={`${f.label} +${pts(f.points)}점`}
            >
              {f.points * scale >= 8 ? `${NO(f.key)}` : ""}
            </span>
          ))}
        </div>
        {[35, 60].map((m) => (
          <span key={m} className="absolute inset-y-0 w-0.5 bg-ink/40" style={{ left: `${m}%` }} aria-hidden />
        ))}
      </div>
      <div className="relative mt-1 h-4 text-[0.6875rem] font-bold text-ink-sub">
        <span className="absolute left-0">0</span>
        <span className="absolute -translate-x-1/2" style={{ left: "35%" }}>
          35 관리 권장
        </span>
        <span className="absolute -translate-x-1/2" style={{ left: "60%" }}>
          60 우선 연락
        </span>
        <span className="absolute right-0">100</span>
      </div>
    </div>
  );
}

function CheckRow({ c }: { c: ExplainCheck }) {
  return (
    <li
      data-check-key={c.key}
      data-met={c.met ? "1" : "0"}
      className={`flex items-start gap-3 rounded-btn px-3 py-2 ring-1 ${
        c.met ? "bg-aqua-50 ring-aqua-200 dark:bg-aqua-400/10" : "bg-card-soft ring-stone-line"
      }`}
    >
      <span
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-extrabold ${
          c.met ? "bg-aqua-700 text-white" : "bg-stone-bg-deep text-ink-faint ring-1 ring-stone-line"
        }`}
      >
        {NO(c.key)}
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-[0.9375rem] font-extrabold ${c.met ? "text-ink" : "text-ink-sub"}`}>
          {c.label}{" "}
          <span className={`text-[0.8125rem] font-bold ${c.met ? "text-aqua-800 dark:text-aqua-300" : "text-ink-faint"}`}>
            {c.met ? "해당" : "해당 없음"}
          </span>
        </p>
        <p className={`text-[0.875rem] font-bold leading-snug ${c.met ? "text-ink-soft" : "text-ink-sub"}`}>{c.detail}</p>
        <p className="text-[0.75rem] leading-snug text-ink-faint">
          기준: {c.rule}
          {c.met ? ` — ${c.meaning}` : ""}
        </p>
      </div>
      <span
        className={`nowrap-num shrink-0 text-right text-[1.0625rem] font-extrabold tabular ${
          c.met ? "text-aqua-800 dark:text-aqua-300" : "text-ink-faint"
        }`}
      >
        {c.met ? `+${pts(c.points)}` : "0"}
        <span className="text-[0.75rem] font-bold">점</span>
      </span>
    </li>
  );
}

/** 처리 기록 한 건 → 그 뒤 방문 → 지금 */
function AfterTimeline({
  done,
  visits,
  staff,
  nowScore,
}: {
  done: BriefingTask[];
  visits: Visit[];
  staff: Staff[];
  nowScore: number;
}) {
  if (done.length === 0) {
    return (
      <p className="rounded-btn bg-card-soft px-3 py-2.5 text-[0.875rem] text-ink-sub ring-1 ring-stone-line" data-after-empty>
        아직 처리한 기록이 없습니다. 오늘 할 일을 처리하면 「처리 → 그 뒤 방문 → 지금 판단」 이 여기 이어집니다.
      </p>
    );
  }
  const name = (id?: string) => staff.find((s) => s.id === id)?.name ?? "직원";
  return (
    <ol className="space-y-2" data-after-timeline>
      {done.map((t) => {
        const at = (t.statusChangedAt ?? t.date).slice(0, 10);
        const after = visits
          .filter((v) => v.visitedAt.slice(0, 10) >= at && v.type === "visit")
          .sort((a, b) => a.visitedAt.localeCompare(b.visitedAt));
        return (
          <li key={t.id} className="grid gap-1.5 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-stretch" data-after-item>
            <div className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line">
              <p className="text-[0.75rem] font-bold text-ink-sub">판단 · {formatDateShort(t.date)}</p>
              <p className="text-[0.9375rem] font-extrabold text-ink">
                {t.priorityScore}점 <span className="text-[0.8125rem] font-bold text-ink-sub">{t.reason}</span>
              </p>
            </div>
            <span className="hidden self-center text-ink-faint sm:block" aria-hidden>
              →
            </span>
            <div className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line">
              <p className="text-[0.75rem] font-bold text-ink-sub">
                처리 · {formatDateShort(at)} · {name(t.handledByStaffId)}
              </p>
              <p className="text-[0.9375rem] font-extrabold text-ink">
                {TASK_STATUS_LABELS[t.status]}
                {t.outcome ? ` · ${TASK_CONTACT_RESULT_LABELS[t.outcome.contactResult]}` : ""}
              </p>
              {t.outcome?.nextManageDate && (
                <p className="text-[0.75rem] text-ink-sub">다음 관리일 {formatDateKr(t.outcome.nextManageDate)}</p>
              )}
            </div>
            <span className="hidden self-center text-ink-faint sm:block" aria-hidden>
              →
            </span>
            <div
              className={`rounded-btn px-3 py-2 ring-1 ${
                nowScore === 0 ? "bg-emerald-50 ring-emerald-100 dark:bg-emerald-400/10" : "bg-card-soft ring-stone-line"
              }`}
            >
              <p className="text-[0.75rem] font-bold text-ink-sub">
                그 뒤 방문 {after.length}회{after[0] ? ` · 첫 방문 ${formatDateShort(after[0].visitedAt)}` : ""}
              </p>
              <p className="text-[0.9375rem] font-extrabold text-ink" data-now-score={nowScore}>
                지금 {nowScore}점 · {nowScore === 0 ? "관리 대상에서 빠짐" : "아직 관리 대상"}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function JudgementPanel({
  facts,
  rules,
  task,
  history = [],
  staff = [],
  compact = false,
  title,
}: {
  facts: CustomerFacts;
  rules: CareRuleSettings;
  /** 오늘 할 일 (있으면) */
  task?: BriefingTask;
  /** 이 고객의 처리 기록 (완료 · 보류) */
  history?: BriefingTask[];
  staff?: Staff[];
  /** 두 고객을 나란히 견줄 때 — 처리 후 변화 칸을 빼고 좁게 */
  compact?: boolean;
  title?: string;
}) {
  const e = useMemo(() => explainPriority(facts, rules), [facts, rules]);
  const cells = useMemo(() => inputCells(e), [e]);
  const ref = useRef<HTMLDivElement>(null);

  // 「#judge」 로 들어오면 이 칸을 펴고 보이게 (시연 · 캡처용 바로가기)
  useEffect(() => {
    if (compact || typeof window === "undefined" || window.location.hash !== "#judge") return;
    /*
      자식 효과가 부모(Fold)의 효과보다 먼저 돈다 — 바로 보내면 Fold 가
      아직 「fold:open」 을 듣기 전이라 신호가 사라진다. 한 박자 뒤에 보낸다.
    */
    const t = window.setTimeout(() => {
      const box = ref.current?.closest("[data-fold]");
      box?.dispatchEvent(new Event("fold:open"));
      window.setTimeout(() => ref.current?.scrollIntoView({ block: "start" }), 60);
    }, 0);
    return () => window.clearTimeout(t);
  }, [compact]);

  const metKeys = new Set(e.factors.map((f) => f.key));
  const level = e.score > 0 ? recommendLevel(e.score) : undefined;

  return (
    <div ref={ref} data-judgement data-score={e.score} data-consistent={e.consistent ? "1" : "0"} className="scroll-mt-24">
      {/* 결론 한 줄 — 큰 숫자 */}
      <div className="mb-4 flex flex-wrap items-end gap-x-4 gap-y-1">
        {title && <p className="w-full text-[1.0625rem] font-extrabold text-ink">{title}</p>}
        <p className="nowrap-num tabular text-[2.75rem] font-extrabold leading-none tracking-tight text-ink" data-judge-score>
          {e.score}
          <span className="ml-1 text-[1rem] font-bold text-ink-sub">점</span>
        </p>
        <p className={`pb-1 text-[1.125rem] font-extrabold ${level ? level.text : "text-positive-text"}`}>
          {level ? level.short : "정상 관리 중"}
        </p>
        <p className="pb-1 text-[0.875rem] font-bold text-ink-sub">
          {e.factors.length > 0
            ? `${e.factors.length}가지 조건에 해당 · 오늘 할 일 ${e.action ? "있음" : "없음"}`
            : "일곱 조건 모두 해당 없음"}
        </p>
      </div>

      {!e.consistent && (
        <p className="mb-3 rounded-btn bg-amber-50 px-3 py-2 text-[0.875rem] font-bold text-ink ring-1 ring-amber-100" data-judge-mismatch>
          풀이가 계산 엔진과 달라 엔진 근거만 보입니다: {e.engineReasons.join(" · ") || "해당 없음"}
        </p>
      )}

      <div className={`grid gap-5 ${compact ? "" : "xl:grid-cols-2"}`}>
        {/* ① 입력 */}
        <section data-step="input">
          <StepHead no="①" title="입력된 자료" sub="기록에서 읽은 값" />
          <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {cells.map((c) => {
              const hit = c.links.filter((k) => metKeys.has(k));
              return (
                <li
                  key={c.key}
                  data-input={c.key}
                  data-linked={hit.length ? "1" : "0"}
                  className={`min-w-0 rounded-btn px-3 py-2 ring-1 ${
                    hit.length ? "bg-aqua-50 ring-2 ring-aqua-400 dark:bg-aqua-400/10" : "bg-card-soft ring-stone-line"
                  }`}
                >
                  <p className="flex items-center gap-1 text-[0.75rem] font-bold text-ink-sub">
                    {c.label}
                    {hit.map((k) => (
                      <span
                        key={k}
                        className="flex h-4 w-4 items-center justify-center rounded-full bg-aqua-700 text-[0.625rem] font-extrabold text-white"
                        title={`${NO(k)}번 조건으로 이어짐`}
                      >
                        {NO(k)}
                      </span>
                    ))}
                  </p>
                  <p className="nowrap-num truncate text-[1.25rem] font-extrabold leading-tight text-ink">{c.value}</p>
                  {c.sub && <p className="truncate text-[0.75rem] text-ink-sub">{c.sub}</p>}
                </li>
              );
            })}
          </ul>
        </section>

        {/* ② 기준 */}
        <section data-step="criteria">
          <StepHead no="②" title="판단 기준" sub="해당 안 되는 조건도 이유를 적습니다" />
          <ul className="space-y-1.5">
            {e.checks.map((c) => (
              <CheckRow key={c.key} c={c} />
            ))}
          </ul>
        </section>

        {/* ③ 결과 */}
        <section data-step="result">
          <StepHead no="③" title="판단 결과" sub="조건마다 붙은 점수의 합" />
          <ScoreBar e={e} />
          <p className="mt-2 text-[0.9375rem] font-bold text-ink-soft" data-judge-sum>
            {e.factors.length === 0
              ? "0점 — 해당한 조건이 없습니다"
              : `${e.factors.map((f) => `${NO(f.key)} ${f.label} +${pts(f.points)}`).join(" · ")} = ${pts(e.rawTotal)}점${
                  e.capped ? ` → 최대 100점` : e.rawTotal !== e.score ? ` → 반올림 ${e.score}점` : ""
                }`}
          </p>
        </section>

        {/* ④ 할 일 */}
        <section data-step="action">
          <StepHead no="④" title="그래서 할 일" sub="점수와 함께 만들어진 업무" />
          {e.action ? (
            <div
              style={{ "--rail": "rgb(var(--c-gold))" } as never}
              className="rail rail-strong rounded-btn bg-gold-soft/50 px-4 py-3 pl-5"
            >
              <p className="text-[1.0625rem] font-extrabold leading-snug text-ink" data-judge-action>
                {e.action}
              </p>
              <p className="mt-1 text-[0.8125rem] font-bold text-ink-sub">
                {task
                  ? `오늘 할 일에 올라 있음 · 지금 ${TASK_STATUS_LABELS[task.status]}`
                  : "오늘 할 일에 올라갑니다"}
                {" · "}사람이 연락하고 결과를 남겨야 끝납니다
              </p>
            </div>
          ) : (
            <p className="rounded-btn bg-emerald-50 px-4 py-3 text-[0.9375rem] font-bold text-ink ring-1 ring-emerald-100 dark:bg-emerald-400/10 dark:ring-emerald-400/20" data-judge-action="none">
              오늘은 따로 챙길 일이 없습니다 — 조건에 해당하지 않아 오늘 할 일에 올리지 않았습니다.
            </p>
          )}
        </section>
      </div>

      {!compact && (
        <section className="mt-5" data-step="after">
          <StepHead no="⑤" title="처리 후 변화" sub="처리 → 그 뒤 방문 → 지금 판단" />
          <AfterTimeline done={history} visits={facts.visits} staff={staff} nowScore={e.score} />
        </section>
      )}
    </div>
  );
}
