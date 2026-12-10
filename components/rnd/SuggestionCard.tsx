"use client";

/**
 * 개선 제안 한 장 — 왜 · 무엇을 · 근거 · 승인/보류
 * ===============================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 제안은 규칙이 만들지만 **반영은 사람이 한다.** 승인을 눌러야
 *   - 제품 제안 → 「시험 기록」 이 하나 생기고 (목적 = 제안한 실행)
 *   - 고객 제안 → 고객마다 「후속 업무」 가 생긴다 (판단근거 = 그분 반응)
 *   - 표본 부족 → 방문 기록 창에 「이 버전 반응을 꼭 여쭤 주세요」 가 뜬다
 * 보류해도 기록은 남는다 (결정 당시 제안 내용 그대로). 되돌리기는 아직
 * 손대지 않은 시험 · 대기 업무만 거둔다.
 */

import { useState } from "react";
import { Badge, Button, inputCls } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { formatDateKr } from "@/lib/utils/date";
import type { RndApi } from "@/lib/rnd/useRnd";
import {
  RndSuggestion,
  SUGGESTION_KIND_LABELS,
  SuggestionDecision,
} from "@/lib/rnd/types";
import { EvidenceList, periodText } from "./parts";

const KIND_TONE: Record<RndSuggestion["kind"], "warn" | "aqua" | "violet" | "gray" | "sky"> = {
  repeat_discomfort: "warn",
  version_gap: "aqua",
  condition_gap: "violet",
  need_sample: "gray",
  customer_followup: "sky",
};

function whatHappens(s: RndSuggestion): string {
  if (s.target === "customer") return `승인하면 고객 ${s.items?.length ?? 0}명에게 후속 업무가 생깁니다.`;
  if (s.kind === "need_sample") return "승인하면 방문 기록 창에 「반응을 꼭 여쭤 주세요」 알림이 뜹니다.";
  return "승인하면 시험 기록이 하나 생깁니다 (목적 = 제안한 실행).";
}

export default function SuggestionCard({
  s,
  rx,
  decision,
}: {
  s: RndSuggestion;
  rx: RndApi;
  /** 이미 결정했다면 그 결정 (s 는 결정 당시 내용) */
  decision?: SuggestionDecision;
}) {
  const toast = useToast();
  const [showEvidence, setShowEvidence] = useState(false);
  const [note, setNote] = useState("");
  const [asking, setAsking] = useState<null | "approved" | "rejected">(null);
  const ev = s.evidence;

  const decide = (status: "approved" | "rejected") => {
    const plan = rx.decide(s, status, note);
    setAsking(null);
    setNote("");
    if (status === "rejected") toast("보류했습니다 — 결정 기록은 남습니다");
    else if (plan.trial) toast("승인했습니다 — 시험 기록을 만들었습니다");
    else if (plan.followups.length) toast(`승인했습니다 — 후속 업무 ${plan.followups.length}건을 만들었습니다`);
    else toast("승인했습니다 — 방문 기록 창에 알림이 뜹니다");
  };

  return (
    <article
      data-suggestion={s.kind}
      data-suggestion-id={s.id}
      className="rounded-card bg-card px-4 py-3.5 ring-1 ring-stone-line"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge tone={KIND_TONE[s.kind]}>{SUGGESTION_KIND_LABELS[s.kind]}</Badge>
        <Badge tone="outline">{s.target === "customer" ? "고객관리" : "제품 개선"}</Badge>
        {decision && (
          <Badge tone={decision.status === "approved" ? "positive" : "gray"} dot>
            {decision.status === "approved" ? "승인" : "보류"} · {formatDateKr(decision.decidedAt)}
          </Badge>
        )}
      </div>
      <h3 className="mt-2 text-[1rem] font-extrabold leading-snug text-ink">{s.title}</h3>

      <p className="eyebrow mt-3">이렇게 본 근거</p>
      <ul className="mt-1 space-y-1">
        {s.reasons.map((r, i) => (
          <li key={i} className="flex items-start gap-2 text-[0.875rem] leading-relaxed text-ink-soft">
            <span className="mt-[0.55rem] h-1.5 w-1.5 shrink-0 rounded-full bg-aqua-500" />
            <span className="min-w-0">{r}</span>
          </li>
        ))}
      </ul>

      <div
        style={{ "--rail": "rgb(var(--c-gold))" } as never}
        className="rail mt-3 rounded-btn bg-gold-soft/50 py-2.5 pl-4 pr-3"
      >
        <p className="eyebrow !text-gold-deep">제안하는 실행</p>
        <p className="mt-0.5 text-[0.9375rem] font-bold leading-snug text-ink">{s.action}</p>
      </div>
      {s.caution && (
        <p className="mt-2 text-[0.8125rem] font-bold text-warn-text" data-caution>
          ⚠ {s.caution}
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.8125rem] text-ink-sub">
        <span className="nowrap-num">
          표본 <b className="text-ink-soft">{ev.n}</b>건
        </span>
        <span className="nowrap-num">
          누락 <b className={ev.missing ? "text-warn-text" : "text-ink-soft"}>{ev.missing}</b>건
        </span>
        {ev.from && <span className="nowrap-num">{periodText(ev.from, ev.to)}</span>}
        {ev.visitIds.length > 0 && (
          <button
            type="button"
            aria-expanded={showEvidence}
            onClick={() => setShowEvidence((v) => !v)}
            className="tap-line font-bold text-aqua-800 underline underline-offset-2 dark:text-aqua-400"
            data-evidence-toggle
          >
            {showEvidence ? "근거 기록 접기" : `근거 기록 ${ev.visitIds.length}건 보기`}
          </button>
        )}
      </div>
      {showEvidence && (
        <div className="mt-2">
          {s.items && s.items.length > 0 && (
            <ul className="mb-2 space-y-0.5 text-[0.8125rem] text-ink-soft">
              {s.items.map((it) => (
                <li key={it.visitId}>· {it.reason}</li>
              ))}
            </ul>
          )}
          <EvidenceList rx={rx} visitIds={ev.visitIds} />
        </div>
      )}

      {decision ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-line pt-3 text-[0.8125rem] text-ink-sub">
          {decision.note && <span>메모: {decision.note}</span>}
          {decision.createdTrialId && <span>시험 기록 생성됨</span>}
          {decision.createdFollowupIds?.length ? (
            <span>후속 업무 {decision.createdFollowupIds.length}건 생성됨</span>
          ) : null}
          <Button
            size="sm"
            variant="ghost"
            className="ml-auto"
            onClick={() => {
              rx.undoDecision(s.id);
              toast("결정을 되돌렸습니다 — 손대지 않은 시험 · 대기 업무만 거뒀습니다");
            }}
          >
            결정 되돌리기
          </Button>
        </div>
      ) : asking ? (
        <div className="mt-3 space-y-2 border-t border-stone-line pt-3" data-decide-confirm={asking}>
          <p className="text-[0.875rem] font-bold text-ink">
            {asking === "approved" ? whatHappens(s) : "보류하면 이 제안은 목록에서 내려가고 결정 기록만 남습니다."}
          </p>
          <input
            className={inputCls}
            aria-label="결정 메모 (선택)"
            placeholder="메모 (선택) — 예: 다음 달 제조 때 시험"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setAsking(null)}>
              취소
            </Button>
            <Button variant={asking === "approved" ? "primary" : "secondary"} onClick={() => decide(asking)}>
              {asking === "approved" ? "승인하고 반영" : "보류"}
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex flex-wrap items-center justify-end gap-2 border-t border-stone-line pt-3">
          <p className="mr-auto text-[0.8125rem] text-ink-sub">{whatHappens(s)}</p>
          <Button variant="secondary" onClick={() => setAsking("rejected")}>
            보류
          </Button>
          <Button variant="primary" onClick={() => setAsking("approved")}>
            승인
          </Button>
        </div>
      )}
    </article>
  );
}
