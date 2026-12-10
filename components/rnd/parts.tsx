"use client";

/**
 * 제품 연구 화면이 함께 쓰는 작은 부품
 * ====================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 숫자 옆에는 언제나 「몇 건으로 낸 숫자인가 · 빠진 것은 몇 건인가 ·
 * 언제부터 언제까지인가」 를 함께 적는다. 평균 하나만 크게 쓰면 두 건으로
 * 낸 4.5점과 마흔 건으로 낸 4.5점이 똑같아 보인다.
 */

import Link from "next/link";
import { ReactNode } from "react";
import { Badge } from "@/components/ui";
import { useStore } from "@/lib/data/store";
import { formatDateKr, formatDateShort } from "@/lib/utils/date";
import { displayName } from "@/lib/utils/format";
import { MIN_SAMPLE, ReactionStats } from "@/lib/rnd/analysis";
import type { RndApi } from "@/lib/rnd/useRnd";
import {
  DISCOMFORT_LABELS,
  SATISFACTION_LABELS,
  WARMTH_LABELS,
} from "@/lib/rnd/types";

export const fmtPct = (r?: number) => (r === undefined ? "—" : `${Math.round(r * 100)}%`);
export const fmtMean = (m?: number) => (m === undefined ? "—" : m.toFixed(1));
export const fmtSigned = (x?: number, d = 1) =>
  x === undefined ? "—" : `${x > 0 ? "+" : ""}${x.toFixed(d)}`;
export const fmtSignedPt = (x?: number) =>
  x === undefined ? "—" : `${x > 0 ? "+" : ""}${Math.round(x * 100)}%p`;

export function periodText(from?: string, to?: string): string {
  if (!from) return "기록 없음";
  if (!to || from.slice(0, 10) === to.slice(0, 10)) return formatDateKr(from);
  return `${formatDateKr(from)} ~ ${formatDateShort(to)}`;
}

/** 「반응 7건 · 누락 2건 · 9/1 ~ 10/3」 + 표본 부족 표시 */
export function SampleLine({ stats, className = "" }: { stats: ReactionStats; className?: string }) {
  return (
    <p data-sample-line className={`flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] text-ink-sub ${className}`}>
      <span className="nowrap-num">
        방문 <b className="text-ink-soft">{stats.visits}</b>건
      </span>
      <span aria-hidden>·</span>
      <span className="nowrap-num">
        만족도 기록 <b className="text-ink-soft">{stats.rated}</b>건
      </span>
      <span aria-hidden>·</span>
      <span className="nowrap-num">
        누락 <b className={stats.missing.satisfaction > 0 ? "text-warn-text" : "text-ink-soft"}>{stats.missing.satisfaction}</b>건
      </span>
      <span aria-hidden>·</span>
      <span className="nowrap-num">{periodText(stats.from, stats.to)}</span>
      {!stats.sufficient && (
        <Badge tone="warn" className="!py-0">
          표본 부족 · {MIN_SAMPLE}건부터 판단
        </Badge>
      )}
    </p>
  );
}

/** 1~5 분포 — 막대 다섯 줄 (가장 많은 칸을 기준으로 길이를 정한다) */
export function DistRows({
  dist,
  kind,
  title,
}: {
  dist: [number, number, number, number, number];
  kind: "satisfaction" | "warmth";
  title: string;
}) {
  const labels = kind === "satisfaction" ? SATISFACTION_LABELS : WARMTH_LABELS;
  const max = Math.max(1, ...dist);
  const total = dist.reduce((s, n) => s + n, 0);
  return (
    <div data-dist={kind}>
      <p className="text-[0.8125rem] font-bold text-ink-soft">{title}</p>
      <ul className="mt-1.5 space-y-1" aria-label={`${title} 분포 — 모두 ${total}건`}>
        {([1, 2, 3, 4, 5] as const).map((n) => {
          const c = dist[n - 1];
          const good = kind === "warmth" ? n === 3 : n >= 4;
          return (
            <li key={n} className="grid grid-cols-[5.5rem_1fr_2.25rem] items-center gap-2 text-[0.8125rem]">
              <span className="truncate text-ink-sub">
                {n} {labels[n]}
              </span>
              <span className="h-2.5 rounded-full bg-stone-bg-deep">
                <span
                  className={`block h-2.5 rounded-full ${good ? "bg-aqua-500" : "bg-ink-faint/60"}`}
                  style={{ width: `${(c / max) * 100}%` }}
                />
              </span>
              <span className="nowrap-num tabular text-right font-bold text-ink-soft">{c}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** 불편사항 건수 — 많은 순 (0건은 뺀다) */
export function DiscomfortList({ stats }: { stats: ReactionStats }) {
  const rows = (Object.entries(stats.discomfort) as Array<[keyof typeof DISCOMFORT_LABELS, number]>)
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1]);
  if (rows.length === 0)
    return <p className="text-[0.8125rem] text-ink-sub">적힌 불편사항이 없습니다.</p>;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label="불편사항 건수">
      {rows.map(([c, n]) => (
        <li key={c}>
          <Badge tone="warn">
            {DISCOMFORT_LABELS[c]} <span className="tabular">{n}</span>건
          </Badge>
        </li>
      ))}
    </ul>
  );
}

/**
 * 근거 기록 — 제안 · 비교가 무엇을 보고 나왔는지 한 줄씩.
 * 고객 이름을 누르면 그분 상세로 간다 (직접 확인할 수 있어야 한다).
 */
export function EvidenceList({
  rx,
  visitIds,
  limit = 30,
  empty = "근거 기록이 없습니다.",
}: {
  rx: RndApi;
  visitIds: string[];
  limit?: number;
  empty?: string;
}) {
  const { customers, privacyMode } = useStore();
  const byId = new Map(rx.join.rows.map((r) => [r.visit.id, r]));
  const rows = visitIds
    .map((id) => byId.get(id))
    .filter((r): r is NonNullable<typeof r> => !!r)
    .sort((a, b) => b.date.localeCompare(a.date));
  if (rows.length === 0) return <p className="text-[0.8125rem] text-ink-sub">{empty}</p>;
  const shown = rows.slice(0, limit);
  return (
    <div data-evidence-list>
      <ul className="divide-y divide-stone-line rounded-btn ring-1 ring-stone-line">
        {shown.map((r) => {
          const c = customers.find((x) => x.id === r.customerId);
          const f = r.feedback;
          return (
            <li key={r.visit.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2 text-[0.8125rem]">
              <span className="nowrap-num tabular w-[4.5rem] shrink-0 font-bold text-ink-soft">
                {formatDateKr(r.date)}
              </span>
              {c ? (
                <Link href={`/customers/${c.id}`} className="font-bold text-aqua-800 underline-offset-2 hover:underline dark:text-aqua-400">
                  {displayName(c.name, privacyMode)}
                </Link>
              ) : (
                <span className="text-ink-sub">고객 정보 없음</span>
              )}
              <span className="text-ink-sub">{rx.versionName(r.versionId)}</span>
              <span className="text-ink-soft">
                만족 {f?.satisfaction ? `${f.satisfaction} ${SATISFACTION_LABELS[f.satisfaction]}` : <em className="not-italic text-warn-text">누락</em>}
              </span>
              <span className="text-ink-soft">
                온열 {f?.warmth ? `${f.warmth} ${WARMTH_LABELS[f.warmth]}` : <em className="not-italic text-warn-text">누락</em>}
              </span>
              {f && f.discomforts.length > 0 && (
                <span className="text-warn-text">불편: {f.discomforts.map((d) => DISCOMFORT_LABELS[d]).join(", ")}</span>
              )}
              {f?.comment && <span className="basis-full text-ink-sub">「{f.comment}」</span>}
            </li>
          );
        })}
      </ul>
      {rows.length > shown.length && (
        <p className="mt-1.5 text-xs text-ink-sub">
          최근 {shown.length}건만 보입니다 (모두 {rows.length}건). 전체는 비교 화면의 CSV 로 받을 수 있습니다.
        </p>
      )}
    </div>
  );
}

/** 카드 안의 작은 숫자 칸 */
export function MiniStat({
  label,
  value,
  sub,
  tone = "ink",
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
  tone?: "ink" | "good" | "bad";
}) {
  return (
    <div className="min-w-0 rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line">
      <p className="text-[0.75rem] font-bold text-ink-sub">{label}</p>
      <p
        className={`nowrap-num tabular text-[1.25rem] font-extrabold leading-tight ${
          tone === "good" ? "text-positive-text" : tone === "bad" ? "text-danger-text" : "text-ink"
        }`}
      >
        {value}
      </p>
      {sub && <p className="text-[0.75rem] text-ink-sub">{sub}</p>}
    </div>
  );
}

/** 「30일 재방문 4/5 (판정 전 2건)」 */
export function revisitText(s: ReactionStats): string {
  const r = s.revisit;
  if (r.eligible === 0) return r.pending > 0 ? `판정 전 ${r.pending}건` : "—";
  return `${fmtPct(r.rate)} (${r.returned}/${r.eligible}${r.pending ? ` · 판정 전 ${r.pending}건` : ""})`;
}
