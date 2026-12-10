"use client";

/**
 * 고객 상세 — 제품 반응 · 후속 업무
 * =================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 이 고객이 어느 버전을 쓰고 어떻게 느끼셨는지, 그리고 승인된 후속 업무가
 * 있는지를 한 자리에. 반응 기록도 후속 업무도 없으면 카드를 그리지 않는다
 * (빈 카드로 화면을 늘리지 않는다).
 *
 * 직원 계정도 이 카드는 본다 — 후속 업무를 처리하는 사람이 직원이기 때문.
 */

import { Fold } from "@/components/ui/Fold";
import { Badge } from "@/components/ui";
import { FlaskIcon } from "@/components/ui/icons";
import { formatDateKr } from "@/lib/utils/date";
import { useStore } from "@/lib/data/store";
import { useRnd } from "@/lib/rnd/useRnd";
import {
  DISCOMFORT_LABELS,
  SATISFACTION_LABELS,
  VisitFeedback,
  WARMTH_LABELS,
} from "@/lib/rnd/types";
import FollowupList from "./FollowupList";

/** 방문 한 줄 아래 붙는 짧은 반응 표시 — 「정통대왕쑥뜸 v2 · 만족 4 · 온열 알맞음」 */
export function reactionText(f: VisitFeedback | undefined, versionName: (id?: string) => string): string | null {
  if (!f) return null;
  const parts = [
    f.productVersionId ? versionName(f.productVersionId) : "",
    f.satisfaction ? `만족 ${f.satisfaction} ${SATISFACTION_LABELS[f.satisfaction]}` : "",
    f.warmth ? `온열 ${WARMTH_LABELS[f.warmth]}` : "",
    f.discomforts.length ? `불편: ${f.discomforts.map((d) => DISCOMFORT_LABELS[d]).join(", ")}` : "",
  ].filter(Boolean);
  return parts.length ? parts.join(" · ") : null;
}

/**
 * 이력 줄마다 붙으므로 가볍게 — useRnd(제안 계산까지 하는 묶음)를 부르지 않고
 * 저장된 반응과 버전 이름만 본다.
 */
export function VisitReactionLine({ visitId }: { visitId: string }) {
  const { rnd } = useStore();
  const f = rnd.feedback.find((x) => x.visitId === visitId);
  const versionName = (id?: string) => {
    const v = rnd.versions.find((x) => x.id === id);
    if (!v) return "";
    const p = rnd.products.find((x) => x.id === v.productId);
    return p ? `${p.name} ${v.label}` : v.label;
  };
  const text = reactionText(f, versionName);
  if (!text) return null;
  return (
    <p data-visit-reaction className="mt-1 flex flex-wrap items-center gap-1.5 text-[0.8125rem] text-ink-soft">
      <FlaskIcon className="h-3.5 w-3.5 shrink-0 text-aqua-600" />
      {text}
      {f?.comment && <span className="text-ink-sub">「{f.comment}」</span>}
    </p>
  );
}

export default function CustomerReactionCard({ customerId }: { customerId: string }) {
  const rx = useRnd();
  const rows = rx.join.rows.filter((r) => r.customerId === customerId && r.feedback);
  const followups = rx.rnd.followups
    .filter((f) => f.customerId === customerId)
    .sort((a, b) => (a.status === "open" ? 0 : 1) - (b.status === "open" ? 0 : 1) || b.createdAt.localeCompare(a.createdAt));
  if (rows.length === 0 && followups.length === 0) return null;
  const open = followups.filter((f) => f.status === "open").length;
  const recent = [...rows].reverse().slice(0, 6);

  return (
    <Fold
      id="detail-rnd"
      anchor="rnd"
      icon={<FlaskIcon className="h-[1.1rem] w-[1.1rem]" />}
      title="제품 반응 · 후속 업무"
      badge={open ? <Badge tone="gold">대기 {open}건</Badge> : `${rows.length}건`}
      hint="방문 때 적은 사용 제품 · 온열감 · 만족도 · 불편, 그리고 승인된 후속 업무 — 몸 상태를 판단하지 않습니다"
      defaultOpen={open > 0}
      dataTour="detail-rnd"
    >
      {followups.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-[0.875rem] font-extrabold text-ink">후속 업무</p>
          <FollowupList rx={rx} items={followups} showCustomer={false} />
        </div>
      )}
      {recent.length > 0 && (
        <div>
          <p className="mb-2 text-[0.875rem] font-extrabold text-ink">최근 반응</p>
          <ul className="space-y-1.5">
            {recent.map((r) => (
              <li key={r.visit.id} className="rounded-btn bg-card-soft px-3 py-2 text-[0.875rem] ring-1 ring-stone-line">
                <span className="mr-2 font-bold text-ink-soft">{formatDateKr(r.date)}</span>
                <span className="text-ink">{reactionText(r.feedback, rx.versionName) ?? "버전만 기록"}</span>
                {r.feedback?.comment && <span className="block text-[0.8125rem] text-ink-sub">「{r.feedback.comment}」</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Fold>
  );
}
