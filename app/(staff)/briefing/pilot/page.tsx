"use client";

/**
 * 현장 실증 — 기존 관리방식과 시스템 판단을 같은 날 함께
 * =====================================================
 *
 * 【개발 마감 · 공식 접수일(2026-10-19) 뒤 추가】
 *
 * 하는 일
 *   ① 켜 두면 그날 처음 열 때 두 명단을 한 번 저장한다 (입력 없음).
 *      기존 방식 = 점검표(14일) · 시스템 = 복합조건 판단(엔진 그대로).
 *   ② 결과는 평소처럼 「챙길 고객」 처리완료에서 남긴다. 기존 방식에만 있는 분은
 *      이 화면에서 한 번 누른다.
 *   ③ 하루 · 한 주 숫자와 원본 CSV. CSV 에는 이름 · 연락처 · 메모를 넣지 않는다.
 *
 * 하지 않는 일
 *   · 어느 쪽이 낫다는 판정 — 기준은 실증계획에서 미리 정했다.
 *   · 결과를 지어 넣기 — 직원이 누른 것만 센다. 비어 있으면 비어 있다고 쓴다.
 *   · 저장한 명단 고치기 — 직원이 그날 안에 「기존 방식이라면 연락했을 분」 을 더하는 것만.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import StaffBand, { bandGhost, bandPrimary } from "@/components/layout/StaffBand";
import { Card, SectionTitle } from "@/components/ui";
import { ChevronLeftIcon, DownloadIcon } from "@/components/ui/icons";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/store";
import { useStaffLink } from "@/lib/supabase/StaffLink";
import { TASK_CATEGORY_LABELS, type TaskCategory, type TaskContactResult } from "@/lib/types";
import { formatDateKr, formatDateWithDay, todayISO } from "@/lib/utils/date";
import { displayName } from "@/lib/utils/format";
import { downloadFile } from "@/lib/utils/export";
import {
  FOLLOW_DAYS,
  type DiffRow,
  type ListStat,
  customerCode,
  diffDay,
  outcomeIndex,
  pilotCsv,
  pilotDailyCsv,
  summarizeDay,
  summarizeWeeks,
} from "@/lib/pilot/analysis";
import { addStaffLegacy, startPilot, stopPilot } from "@/lib/pilot/state";
import { PILOT_QUICK_RESULTS, PILOT_RESULT_LABELS, type PilotResult } from "@/lib/pilot/types";

const TASK_RESULTS: Partial<Record<PilotResult, TaskContactResult>> = {
  contacted: "contacted",
  reserved: "reserved",
  no_answer: "no_answer",
  not_needed: "not_needed",
};

const timeOf = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

export default function PilotPage() {
  const store = useStore();
  const {
    pilot,
    updatePilot,
    customers,
    visits,
    briefingTasks,
    setTaskStatus,
    recordPilotOutcome,
    privacyMode,
    verifyEnv,
    ready,
    optedOutIds,
  } = store;
  const toast = useToast();
  const { phase, pilotServer } = useStaffLink();
  const serverLine = verifyEnv
    ? "검증용 가상 자료 — 서버로 보내지 않습니다"
    : phase === "off" || phase === "signed_out" || phase === "checking"
      ? "이 기기에 저장 중 (서버 연결 안 됨)"
      : pilotServer === "ok"
        ? "서버와 함께 저장됨"
        : pilotServer === "not_ready"
          ? "서버에 실증 표가 아직 없어 이 기기에만 저장 중 (supabase/pilot.sql 적용 필요)"
          : "서버 확인 중";
  const today = todayISO();
  const idx = useMemo(() => outcomeIndex(pilot.outcomes), [pilot.outcomes]);
  const daysDesc = useMemo(() => [...pilot.days].sort((a, b) => b.date.localeCompare(a.date)), [pilot.days]);
  const [picked, setPicked] = useState<string | undefined>();
  const day = daysDesc.find((d) => d.date === picked) ?? daysDesc[0];
  const diff = day ? diffDay(day, idx) : undefined;
  const summaries = useMemo(
    () => daysDesc.map((d) => summarizeDay(d, idx, visits, today)),
    [daysDesc, idx, visits, today],
  );
  const weeks = useMemo(() => summarizeWeeks(summaries), [summaries]);
  const nameOf = (id: string) => {
    const c = customers.find((x) => x.id === id);
    return c ? displayName(c.name, privacyMode) : `${customerCode(id)} (명부에 없음)`;
  };

  const record = (row: DiffRow, result: PilotResult) => {
    if (!day) return;
    const same = row.outcome?.result === result;
    const task =
      day.date === today ? briefingTasks.find((t) => t.customerId === row.customerId && t.date === today) : undefined;
    // 오늘 챙길 고객에 있는 분이면 그 처리결과로 남긴다 — 두 화면이 같은 값을 보이게
    if (task && (TASK_RESULTS[result] || result === "declined")) {
      if (same) setTaskStatus(task.id, "pending");
      else
        setTaskStatus(task.id, "done", {
          outcome: { contactResult: TASK_RESULTS[result] ?? "contacted" },
          declined: result === "declined" || undefined,
        });
    } else {
      recordPilotOutcome(day.date, row.customerId, same ? null : result);
    }
    toast(
      same
        ? `${nameOf(row.customerId)} · 결과를 지웠습니다`
        : `${nameOf(row.customerId)} · ${PILOT_RESULT_LABELS[result]}${result === "declined" ? " — 다음부터 먼저 연락하지 않습니다" : ""}`,
      same ? "info" : undefined,
    );
  };

  const download = (kind: "raw" | "daily") => {
    const name =
      kind === "raw"
        ? `현장실증_원본_${today.replace(/-/g, "")}.csv`
        : `현장실증_일별_${today.replace(/-/g, "")}.csv`;
    const body =
      kind === "raw"
        ? pilotCsv(pilot.days, pilot.outcomes, visits, today, (c) => TASK_CATEGORY_LABELS[c as TaskCategory] ?? c)
        : pilotDailyCsv(summaries);
    downloadFile(name, body);
  };

  const started = pilot.startedAt ? formatDateKr(pilot.startedAt) : undefined;

  return (
    <div data-pilot-page>
      <StaffBand
        title="현장 실증"
        description="기존 관리방식(점검표 14일)과 시스템 판단(복합조건)이 같은 날 누구를 골랐는지 함께 남기고, 직원이 실제로 연락한 결과를 붙입니다."
        meta={
          <span data-pilot-server>
            {verifyEnv ? "검증용 가상 자료 — 실증 결과가 아닙니다 · " : started ? `${started} 시작 · ` : ""}
            {serverLine}
          </span>
        }
        headline={
          pilot.enabled ? (
            <span data-pilot-state="on">
              실증 기록 중 · 명단 <span className="nowrap-num text-aqua-300">{pilot.days.length}일</span>
            </span>
          ) : (
            <span data-pilot-state="off">
              {pilot.days.length > 0 ? "실증을 멈춰 두었습니다" : "켜 두면 매일 두 명단을 남깁니다"}
            </span>
          )
        }
        actions={
          <>
            <Link href="/briefing" className={bandGhost}>
              <ChevronLeftIcon className="h-4 w-4" />
              챙길 고객
            </Link>
            {pilot.enabled ? (
              <button
                type="button"
                data-pilot-stop
                className={bandGhost}
                onClick={() => {
                  updatePilot((p) => stopPilot(p, new Date().toISOString()));
                  toast("실증 기록을 멈췄습니다 — 지금까지 기록은 그대로 둡니다", "info");
                }}
              >
                멈추기
              </button>
            ) : (
              <button
                type="button"
                data-pilot-start
                className={bandPrimary}
                onClick={() => {
                  updatePilot((p) => startPilot(p, new Date().toISOString()));
                  toast("실증 기록을 시작했습니다 — 오늘 두 명단을 저장합니다");
                }}
              >
                실증 시작
              </button>
            )}
          </>
        }
      />

      {!ready ? null : pilot.days.length === 0 ? (
        <Card>
          <SectionTitle>어떻게 기록되나요</SectionTitle>
          <ol data-pilot-howto className="mt-3 space-y-2.5 text-[0.9375rem] leading-relaxed text-ink-soft [word-break:keep-all]">
            <li>
              <b className="text-ink">① 입력 없음</b> — 켜 두면 그날 처음 열 때 두 명단을 저장합니다. 저장한 명단은
              바꾸지 않습니다.
            </li>
            <li>
              <b className="text-ink">② 결과는 평소처럼</b> — 「챙길 고객」 에서 처리완료를 누르면 실증 기록에도 남습니다.
              기존 방식에만 있는 분은 이 화면에서 한 번 누릅니다.
            </li>
            <li>
              <b className="text-ink">③ 연락 원치 않음</b> — 한 번 남기면 다음부터 그 분께 먼저 연락하지 않습니다 (전화
              단추가 사라집니다).
            </li>
            <li>
              <b className="text-ink">④ 숫자 · CSV</b> — 하루 · 한 주 숫자와 원본 CSV. 이름 · 연락처 · 메모는 CSV 에 넣지
              않습니다.
            </li>
          </ol>
          <p className="mt-3 text-sm text-ink-sub">
            어느 쪽이 낫다는 판정은 하지 않습니다. 결과는 직원이 누른 것만 셉니다.
          </p>
        </Card>
      ) : (
        <div className="flex flex-col card-gap">
          {/* 날짜 고르기 — 최근 14일 */}
          <div data-pilot-days className="flex flex-wrap gap-1.5">
            {daysDesc.slice(0, 14).map((d) => (
              <button
                key={d.date}
                type="button"
                aria-pressed={d.date === day?.date}
                onClick={() => setPicked(d.date)}
                className={`touch-target nowrap-num rounded-full px-3 py-1 text-sm font-bold transition-colors ${
                  d.date === day?.date
                    ? "bg-sel text-sel-ink shadow-sm"
                    : "bg-card text-ink-sub ring-1 ring-stone-line hover:bg-aqua-50"
                }`}
              >
                {d.date === today ? "오늘" : formatDateKr(d.date).replace(/^\d{4}년 /, "")}
              </button>
            ))}
          </div>

          {day && diff && (
            <Card>
              <SectionTitle
                hint={`${timeOf(day.savedAt)} 저장 · 고객 ${day.customersTotal}명 기준${day.virtual ? " · 검증용 가상 자료" : ""}`}
              >
                <span data-pilot-day={day.date}>{formatDateWithDay(day.date)} 두 명단</span>
              </SectionTitle>
              <div data-pilot-counts className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                <Count label="기존 방식" value={day.legacy.length} />
                <Count label="시스템" value={day.system.length} />
                <Count label="둘 다" value={diff.both.length} tone="soft" />
                <Count label="시스템만" value={diff.system.length} tone="aqua" />
                <Count label="기존 방식만" value={diff.legacy.length} tone="gold" />
              </div>
              <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-sub [word-break:keep-all]">
                기존 방식: {day.legacyLabel}
                <br />
                시스템: {day.engineLabel}
              </p>

              <DiffGroup
                title="시스템만 고른 분"
                side="system"
                rows={diff.system}
                nameOf={nameOf}
                onRecord={record}
                optedNow={optedOutIds}
                open
              />
              <DiffGroup
                title="기존 방식만 고른 분"
                side="legacy"
                rows={diff.legacy}
                nameOf={nameOf}
                onRecord={record}
                optedNow={optedOutIds}
                open
              />
              <DiffGroup
                title="둘 다 고른 분"
                side="both"
                rows={diff.both}
                nameOf={nameOf}
                onRecord={record}
                optedNow={optedOutIds}
              />

              {day.date === today && <AddLegacy date={today} listed={new Set(day.legacy.map((x) => x.customerId))} />}
            </Card>
          )}

          <Card>
            <SectionTitle hint={`결과는 직원이 남긴 것만 · ${FOLLOW_DAYS}일 안 방문은 명단 저장 뒤 실제 방문 기록`}>
              하루 · 한 주 결과
            </SectionTitle>
            <ResultTable title="하루" rows={summaries.map((s) => ({ key: s.date, label: formatDateKr(s.date).replace(/^\d{4}년 /, ""), ...s }))} dataAttr="daily" />
            <ResultTable
              title="한 주 (월요일부터)"
              rows={weeks.map((w) => ({ key: w.week, label: `${formatDateKr(w.week).replace(/^\d{4}년 /, "")} 주 · ${w.days}일`, ...w }))}
              dataAttr="weekly"
            />
            <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-sub [word-break:keep-all]">
              「연락 닿음」 = 연락 완료 · 재방문 예약 · 연락 원치 않음. 「예정 있는데 연락」 = 저장할 때 이미 다음 예정일이 있던 분께 연락한 수(지나친
              연락 후보). {FOLLOW_DAYS}일 안 방문은 연락 덕분이 아닐 수 있습니다 — 어느 쪽이 낫다는 판정은 하지 않습니다.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                data-pilot-csv="raw"
                onClick={() => download("raw")}
                className="touch-target inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-1.5 text-sm font-bold text-aqua-800 ring-1 ring-aqua-200 hover:bg-aqua-50"
              >
                <DownloadIcon className="h-4 w-4" />
                원본 CSV (한 분 한 줄)
              </button>
              <button
                type="button"
                data-pilot-csv="daily"
                onClick={() => download("daily")}
                className="touch-target inline-flex items-center gap-1.5 rounded-full bg-card px-3.5 py-1.5 text-sm font-bold text-ink-soft ring-1 ring-stone-line hover:bg-aqua-50"
              >
                <DownloadIcon className="h-4 w-4" />
                일별 CSV
              </button>
            </div>
            <p className="mt-2 text-xs text-ink-faint">CSV 에는 이름 · 연락처 · 메모가 들어가지 않습니다 (고객번호만).</p>
          </Card>
        </div>
      )}
    </div>
  );
}

function Count({ label, value, tone }: { label: string; value: number; tone?: "soft" | "aqua" | "gold" }) {
  const cls =
    tone === "aqua"
      ? "bg-aqua-50 text-aqua-800 dark:bg-aqua-500/10 dark:text-aqua-200"
      : tone === "gold"
        ? "bg-gold-soft text-gold-deep"
        : tone === "soft"
          ? "bg-stone-bg-deep text-ink-soft"
          : "bg-card-soft text-ink ring-1 ring-stone-line";
  return (
    <div className={`rounded-card px-3 py-2.5 ${cls}`}>
      <p className="text-[0.75rem] font-bold opacity-80">{label}</p>
      <p className="nowrap-num text-[1.75rem] font-extrabold leading-tight">
        {value}
        <span className="ml-0.5 text-sm font-bold">명</span>
      </p>
    </div>
  );
}

function DiffGroup({
  title,
  side,
  rows,
  nameOf,
  onRecord,
  optedNow,
  open = false,
}: {
  title: string;
  side: "system" | "legacy" | "both";
  rows: DiffRow[];
  nameOf: (id: string) => string;
  onRecord: (row: DiffRow, r: PilotResult) => void;
  /** 지금 「연락 원치 않음」 인 분 — 표시만. 결과 칩을 숨기는 것은 명단 저장 때 이미 빠져 있던 분뿐 */
  optedNow: Set<string>;
  open?: boolean;
}) {
  return (
    <details data-pilot-group={side} open={open} className="group mt-4 rounded-card bg-card-soft ring-1 ring-black/[0.05] dark:ring-white/10">
      <summary className="touch-target flex cursor-pointer list-none items-center justify-between gap-2 px-3.5 py-2.5 text-[0.9375rem] font-extrabold text-ink">
        <span>
          {title} <span className="nowrap-num text-aqua-700">{rows.length}명</span>
        </span>
        <span aria-hidden className="text-ink-faint transition-transform group-open:rotate-90">›</span>
      </summary>
      {rows.length === 0 ? (
        <p className="px-3.5 pb-3 text-sm text-ink-sub">없습니다.</p>
      ) : (
        <ul className="divide-y divide-stone-line/70 px-3.5 pb-2">
          {rows.map((r) => (
            <li key={r.customerId} data-pilot-row={r.customerId} className="py-3">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <Link href={`/customers/${r.customerId}`} className="text-[1rem] font-extrabold text-ink hover:text-aqua-700">
                  {nameOf(r.customerId)}
                </Link>
                {r.system?.rank !== undefined && (
                  <span className="nowrap-num rounded-full bg-aqua-50 px-2 py-0.5 text-[0.7rem] font-extrabold text-aqua-800 dark:bg-aqua-500/10 dark:text-aqua-200">
                    시스템 {r.system.rank}위 · {r.system.score}점
                  </span>
                )}
                {r.legacy?.by === "staff" && (
                  <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[0.7rem] font-extrabold text-gold-deep">직원 추가</span>
                )}
                {(r.optedOut || optedNow.has(r.customerId)) && (
                  <span data-contact-optout className="rounded-full bg-amber-50 px-2 py-0.5 text-[0.7rem] font-extrabold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-400/10 dark:text-amber-200">
                    연락 원치 않음
                  </span>
                )}
              </div>
              <div className="mt-1.5 grid gap-1.5 sm:grid-cols-2">
                <Basis label="시스템 근거" items={r.system?.reasons} action={r.system?.action} />
                <Basis label="기존 방식 근거" items={r.legacy?.reasons} action={r.legacy?.action} />
              </div>
              {r.optedOut ? (
                <p className="mt-2 text-xs font-bold text-amber-800 dark:text-amber-200">고객 요청 — 먼저 연락하지 않습니다</p>
              ) : (
                <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`${nameOf(r.customerId)} 결과`}>
                  {PILOT_QUICK_RESULTS.map((res) => {
                    const on = r.outcome?.result === res;
                    return (
                      <button
                        key={res}
                        type="button"
                        data-pilot-result={res}
                        aria-pressed={on}
                        onClick={() => onRecord(r, res)}
                        className={`touch-target rounded-full px-3 py-1 text-xs font-bold transition-colors ${
                          on ? "bg-sel text-sel-ink" : "bg-card text-ink-sub ring-1 ring-stone-line hover:bg-aqua-50"
                        }`}
                      >
                        {PILOT_RESULT_LABELS[res]}
                      </button>
                    );
                  })}
                  {r.outcome && !PILOT_QUICK_RESULTS.includes(r.outcome.result) && (
                    <span className="self-center text-xs font-bold text-ink-sub">{PILOT_RESULT_LABELS[r.outcome.result]}</span>
                  )}
                </div>
              )}
              {r.outcome && (
                <p className="mt-1 text-[0.7rem] text-ink-faint">
                  {r.outcome.via === "task" ? "챙길 고객에서 기록" : "실증 화면에서 기록"} · {timeOf(r.outcome.at)}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </details>
  );
}

function Basis({ label, items, action }: { label: string; items?: string[]; action?: string }) {
  return (
    <div className="rounded-btn bg-card px-2.5 py-2 ring-1 ring-black/[0.04] dark:ring-white/10">
      <p className="text-[0.7rem] font-extrabold text-ink-faint">{label}</p>
      {items && items.length > 0 ? (
        <>
          <p className="text-[0.8125rem] leading-snug text-ink-soft [word-break:keep-all]">{items.join(" · ")}</p>
          {action && <p className="mt-0.5 text-[0.8125rem] font-bold text-aqua-800 dark:text-aqua-200">→ {action}</p>}
        </>
      ) : (
        <p className="text-[0.8125rem] text-ink-faint">고르지 않음</p>
      )}
    </div>
  );
}

/** 직원이 「기존 방식이라면 오늘 연락했을 분」 을 더한다 — 오늘만 */
function AddLegacy({ date, listed }: { date: string; listed: Set<string> }) {
  const { customers, updatePilot, privacyMode, factsById } = useStore();
  const toast = useToast();
  const [q, setQ] = useState("");
  const hits = q.trim()
    ? customers.filter((c) => !listed.has(c.id) && c.name.includes(q.trim())).slice(0, 6)
    : [];
  return (
    <div data-pilot-add-legacy className="mt-4 rounded-card bg-card-soft px-3.5 py-3 ring-1 ring-black/[0.05] dark:ring-white/10">
      <p className="text-sm font-bold text-ink [word-break:keep-all]">
        점검표에는 없지만 기존 방식대로라면 오늘 연락했을 분 더하기 <span className="font-medium text-ink-sub">(선택 · 오늘만)</span>
      </p>
      <input
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="이름으로 찾기"
        className="mt-2 w-full rounded-btn border border-stone-line bg-card px-3 py-2 text-sm text-ink outline-none focus:border-aqua-500"
      />
      {hits.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {hits.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => {
                  const f = factsById.get(c.id);
                  const next = f?.customer.nextManageDate;
                  updatePilot((p) =>
                    addStaffLegacy(p, date, {
                      customerId: c.id,
                      hadPlan: !!next && next >= date,
                      addedAt: new Date().toISOString(),
                    }),
                  );
                  setQ("");
                  toast(`${displayName(c.name, privacyMode)} · 기존 방식 명단에 더했습니다 (직원 추가)`);
                }}
                className="touch-target rounded-full bg-card px-3 py-1 text-sm font-bold text-ink-soft ring-1 ring-stone-line hover:bg-gold-soft"
              >
                + {displayName(c.name, privacyMode)}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Row = {
  key: string;
  label: string;
  both: number;
  systemOnly: number;
  legacyOnly: number;
  system: ListStat;
  legacy: ListStat;
};

function ResultTable({ title, rows, dataAttr }: { title: string; rows: Row[]; dataAttr: string }) {
  const pair = (l: number, s: number) => (
    <>
      <span className="text-gold-deep">{l}</span>
      <span className="text-ink-faint"> / </span>
      <span className="text-aqua-800 dark:text-aqua-200">{s}</span>
    </>
  );
  const visit = (x: ListStat) => (x.visitKnown === 0 ? "기다리는 중" : `${x.visited}/${x.visitKnown}`);
  return (
    <div className="mt-4">
      <p className="text-sm font-extrabold text-ink">
        {title} <span className="font-medium text-ink-sub">— 칸마다 <span className="text-gold-deep">기존 방식</span> / <span className="text-aqua-800 dark:text-aqua-200">시스템</span></span>
      </p>
      <div className="mt-1.5 overflow-x-auto">
        <table data-pilot-table={dataAttr} className="w-full min-w-[640px] text-left text-[0.8125rem]">
          <thead>
            <tr className="text-ink-faint">
              <th className="py-1.5 pr-2 font-bold">날짜</th>
              <th className="py-1.5 pr-2 font-bold">명단</th>
              <th className="py-1.5 pr-2 font-bold">둘 다 · 시스템만 · 기존만</th>
              <th className="py-1.5 pr-2 font-bold">결과 기록</th>
              <th className="py-1.5 pr-2 font-bold">연락 닿음</th>
              <th className="py-1.5 pr-2 font-bold">재방문 예약</th>
              <th className="py-1.5 pr-2 font-bold">원치 않음</th>
              <th className="py-1.5 pr-2 font-bold">예정 있는데 연락</th>
              <th className="py-1.5 pr-2 font-bold">{FOLLOW_DAYS}일 안 방문</th>
            </tr>
          </thead>
          <tbody className="nowrap-num font-bold text-ink-soft">
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-stone-line/70">
                <td className="py-1.5 pr-2 text-ink">{r.label}</td>
                <td className="py-1.5 pr-2">{pair(r.legacy.n, r.system.n)}</td>
                <td className="py-1.5 pr-2">
                  {r.both} · {r.systemOnly} · {r.legacyOnly}
                </td>
                <td className="py-1.5 pr-2">{pair(r.legacy.recorded, r.system.recorded)}</td>
                <td className="py-1.5 pr-2">{pair(r.legacy.reached, r.system.reached)}</td>
                <td className="py-1.5 pr-2">{pair(r.legacy.reserved, r.system.reserved)}</td>
                <td className="py-1.5 pr-2">{pair(r.legacy.declined, r.system.declined)}</td>
                <td className="py-1.5 pr-2">{pair(r.legacy.contactedWithPlan, r.system.contactedWithPlan)}</td>
                <td className="py-1.5 pr-2">
                  <span className="text-gold-deep">{visit(r.legacy)}</span>
                  <span className="text-ink-faint"> / </span>
                  <span className="text-aqua-800 dark:text-aqua-200">{visit(r.system)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
