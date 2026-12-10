"use client";

/**
 * 제조 → 반응 → 개선 → 비교, 여덟 단계가 실제 기록으로 이어졌나 (CASE 02)
 * ======================================================================
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 * 단계마다 숫자는 저장된 기록을 센 값이다 — 지어 넣지 않는다. 기록이 없는
 * 단계는 회색으로 「아직」 이라 적고, 사람이 처리해야 할 것이 남은 단계는
 * 금색으로 「남음」 을 적는다. 단계를 누르면 그 기록이 있는 칸으로 간다.
 *
 *   1 제조조건 등록   2 제품 사용   3 고객 반응 수집   4 문제 발견
 *   5 개선 과제 생성 (담당자가 승인한 제안만)   6 담당자 검토 (후속 처리 · 시험 결과)
 *   7 제품 개선 (개선판 버전)   8 결과 비교
 */

import Link from "next/link";
import { compareStats, diffVersions } from "@/lib/rnd/analysis";
import type { useRnd } from "@/lib/rnd/useRnd";
import { fmtMean } from "@/components/rnd/parts";
import { ChevronRightIcon } from "@/components/ui/icons";

type Rx = ReturnType<typeof useRnd>;
type State = "done" | "waiting" | "empty";

interface Step {
  no: number;
  name: string;
  value: string;
  unit?: string;
  sub: string;
  state: State;
  href: string;
}

const DOT: Record<State, string> = {
  done: "bg-aqua-700 text-white",
  waiting: "bg-gold text-white",
  empty: "bg-stone-bg-deep text-ink-faint ring-1 ring-stone-line",
};
const TAG: Record<State, string> = { done: "기록 있음", waiting: "남은 일 있음", empty: "아직" };

export function buildFlow(rx: Rx): Step[] {
  const { rnd, join } = rx;
  const rows = join.rows;
  const used = rows.filter((r) => r.versionId).length;
  const withReaction = rows.filter(
    (r) => r.feedback && (r.feedback.satisfaction || r.feedback.warmth || r.feedback.discomforts.length),
  ).length;
  const found = rx.openSuggestions.length + rx.decided.length;
  const approved = rx.decided.filter((d) => d.status === "approved").length;
  const rejected = rx.decided.filter((d) => d.status === "rejected").length;
  const tasks = rnd.trials.length + rnd.followups.length;
  const fDone = rnd.followups.filter((f) => f.status !== "open").length;
  const tDone = rnd.trials.filter((t) => t.outcome !== "running").length;
  const improved = rnd.versions.filter((v) => v.parentVersionId);
  const last = [...improved].sort((a, b) => a.createdAt.localeCompare(b.createdAt)).at(-1);
  const parent = last ? rnd.versions.find((v) => v.id === last.parentVersionId) : undefined;
  const sa = parent ? rx.statsById.get(parent.id) : undefined;
  const sb = last ? rx.statsById.get(last.id) : undefined;
  const cmp = sa && sb ? compareStats(sa, sb) : undefined;
  const firstTitle = rx.decided[0]?.snapshot.title ?? rx.openSuggestions[0]?.title;
  const v0 = rnd.versions[0];

  return [
    {
      no: 1,
      name: "제조조건 등록",
      value: String(rnd.versions.length),
      unit: "개 버전",
      sub: v0 ? `원료 ${v0.ingredients.length} · 규격 ${v0.spec.length} · 조건 ${v0.conditions.length}칸` : "v1 을 등록하면 시작",
      state: rnd.versions.length ? "done" : "empty",
      href: "/rnd#rnd-versions",
    },
    {
      no: 2,
      name: "제품 사용",
      value: String(used),
      unit: "건",
      sub: `버전이 적힌 방문 · 모름 ${rows.length - used}건`,
      state: used ? "done" : "empty",
      href: "/rnd#rnd-versions",
    },
    {
      no: 3,
      name: "고객 반응 수집",
      value: String(withReaction),
      unit: "건",
      sub: `반응 안 적은 방문 ${rows.length - withReaction}건`,
      state: withReaction ? "done" : "empty",
      href: "/rnd#rnd-versions",
    },
    {
      no: 4,
      name: "문제 발견",
      value: String(found),
      unit: "건",
      sub: firstTitle ? firstTitle : "기준에 걸린 반응이 아직 없음",
      state: found ? "done" : "empty",
      href: "/rnd#rnd-suggestions",
    },
    {
      no: 5,
      name: "개선 과제 생성",
      value: String(tasks),
      unit: "건",
      sub: `승인 ${approved} · 보류 ${rejected}${rx.openSuggestions.length ? ` · 승인 대기 ${rx.openSuggestions.length}` : ""} → 시험 ${rnd.trials.length} · 후속 ${rnd.followups.length}`,
      state: tasks ? (rx.openSuggestions.length ? "waiting" : "done") : rx.openSuggestions.length ? "waiting" : "empty",
      href: "/rnd#rnd-suggestions",
    },
    {
      no: 6,
      name: "담당자 검토",
      value: `${fDone + tDone}/${tasks}`,
      unit: "건",
      sub: `후속 처리 ${fDone}/${rnd.followups.length} · 시험 결과 ${tDone}/${rnd.trials.length}`,
      state: tasks === 0 ? "empty" : fDone + tDone < tasks ? "waiting" : "done",
      href: "/rnd#rnd-trials",
    },
    {
      no: 7,
      name: "제품 개선",
      value: String(improved.length),
      unit: "개 개선판",
      sub: last && parent ? `${parent.label} → ${last.label} · 바뀐 칸 ${diffVersions(parent, last).length}개` : "개선판을 만들면 여기",
      state: improved.length ? "done" : "empty",
      href: last ? `/rnd/versions/${last.id}` : "/rnd#rnd-versions",
    },
    {
      no: 8,
      name: "결과 비교",
      value: cmp && sa && sb ? `${fmtMean(sa.satisfactionMean)}→${fmtMean(sb.satisfactionMean)}` : "—",
      unit: cmp ? "만족도" : undefined,
      sub: cmp ? (cmp.verdict === "insufficient" ? "표본이 모자라 판단 보류" : "같은 기준으로 비교함 · 원인 단정 안 함") : "개선판 반응이 쌓이면 비교",
      state: cmp ? (cmp.verdict === "insufficient" ? "waiting" : "done") : "empty",
      href: last && parent ? `/rnd/compare?a=${parent.id}&b=${last.id}` : "/rnd/compare",
    },
  ];
}

export default function RndFlow({ rx }: { rx: Rx }) {
  const steps = buildFlow(rx);
  return (
    <ol className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-rnd-flow>
      {steps.map((s) => (
        <li key={s.no} data-flow-step={s.no} data-state={s.state} className="min-w-0">
          <Link
            href={s.href}
            className={`group flex h-full flex-col rounded-card px-3.5 py-3 ring-1 transition-colors hover:bg-aqua-50 ${
              s.state === "empty" ? "bg-card-soft ring-stone-line" : "bg-card ring-stone-line shadow-card"
            }`}
          >
            <span className="flex items-center gap-2">
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[0.8125rem] font-extrabold ${DOT[s.state]}`}>
                {s.no}
              </span>
              <span className="min-w-0 truncate text-[0.9375rem] font-extrabold text-ink">{s.name}</span>
            </span>
            <span className="nowrap-num tabular mt-1.5 text-[1.625rem] font-extrabold leading-tight text-ink">
              {s.value}
              {s.unit && <span className="ml-1 text-[0.8125rem] font-bold text-ink-sub">{s.unit}</span>}
            </span>
            <span className="mt-0.5 line-clamp-2 text-[0.8125rem] leading-snug text-ink-sub">{s.sub}</span>
            <span className="mt-auto flex items-center justify-between pt-1.5 text-[0.75rem] font-bold">
              <span className={s.state === "waiting" ? "text-gold-deep" : s.state === "done" ? "text-aqua-700 dark:text-aqua-300" : "text-ink-faint"}>
                {TAG[s.state]}
              </span>
              <ChevronRightIcon className="h-4 w-4 text-ink-faint group-hover:text-aqua-700" />
            </span>
          </Link>
        </li>
      ))}
    </ol>
  );
}
