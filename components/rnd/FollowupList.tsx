"use client";

/**
 * 후속 업무 — 승인된 고객 제안에서 생긴 일 · 처리결과 · 그 뒤 반응
 * ================================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 기존 신청기술(2호)의 「판단근거 → 실행업무 → 처리결과 → 고객 반응」 을
 * 제품 반응에도 그대로 잇는다. 처리완료를 누르면 그 뒤 첫 방문의 반응이
 * 같은 줄에 붙는다 — 「연락했다 → 다시 오셨다 → 이번에는 이렇게 느끼셨다」.
 */

import Link from "next/link";
import { useState } from "react";
import { Badge, Button, inputCls } from "@/components/ui";
import { useToast } from "@/components/ui/toast";
import { useStore } from "@/lib/data/store";
import { formatDateKr } from "@/lib/utils/date";
import { displayName } from "@/lib/utils/format";
import type { RndApi } from "@/lib/rnd/useRnd";
import {
  DISCOMFORT_LABELS,
  FOLLOWUP_STATUS_LABELS,
  RndFollowup,
  SATISFACTION_LABELS,
  Satisfaction,
} from "@/lib/rnd/types";

function Row({ f, rx, showCustomer }: { f: RndFollowup; rx: RndApi; showCustomer: boolean }) {
  const toast = useToast();
  const { customers, privacyMode } = useStore();
  const [note, setNote] = useState("");
  const [open, setOpen] = useState(false);
  const c = customers.find((x) => x.id === f.customerId);
  const link = rx.followupLinks.find((l) => l.followup.id === f.id);

  const set = (status: RndFollowup["status"]) => {
    rx.setFollowup(f.id, status, note);
    setOpen(false);
    setNote("");
    toast(status === "done" ? "처리완료 — 다음 방문 반응이 이 줄에 이어집니다" : status === "hold" ? "보류했습니다" : "대기로 되돌렸습니다");
  };

  return (
    <li data-followup={f.status} className="rounded-btn bg-card px-3.5 py-3 ring-1 ring-stone-line">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {showCustomer &&
          (c ? (
            <Link href={`/customers/${c.id}`} className="text-[0.9375rem] font-extrabold text-ink hover:underline">
              {displayName(c.name, privacyMode)}
            </Link>
          ) : (
            <span className="font-bold text-ink-sub">고객 정보 없음</span>
          ))}
        <Badge tone={f.status === "done" ? "positive" : f.status === "hold" ? "gray" : "gold"} dot>
          {FOLLOWUP_STATUS_LABELS[f.status]}
        </Badge>
        <span className="ml-auto text-xs text-ink-sub">{formatDateKr(f.createdAt)} 생성</span>
      </div>
      <p className="mt-1.5 text-[0.8125rem] text-ink-sub">
        <b className="text-ink-soft">판단근거</b> {f.reason}
      </p>
      <p className="mt-0.5 text-[0.875rem] font-bold text-ink">
        <span className="text-gold-deep">할 일</span> {f.action}
      </p>
      {f.resultNote && <p className="mt-0.5 text-[0.8125rem] text-ink-soft">처리결과: {f.resultNote}</p>}

      {f.status === "done" && (
        <p data-followup-after className="mt-1.5 rounded-btn bg-card-soft px-2.5 py-1.5 text-[0.8125rem] text-ink-soft ring-1 ring-stone-line">
          {link?.after ? (
            <>
              처리 뒤 첫 방문 {formatDateKr(link.after.date)} —{" "}
              {link.after.satisfaction
                ? `만족도 ${link.after.satisfaction} ${SATISFACTION_LABELS[link.after.satisfaction as Satisfaction]}`
                : "만족도 기록 없음"}
              {link.after.discomforts.length > 0
                ? ` · 불편: ${link.after.discomforts.map((d) => DISCOMFORT_LABELS[d]).join(", ")}`
                : " · 불편 없음"}
              {link.before?.satisfaction ? ` (처리 전 만족도 ${link.before.satisfaction})` : ""}
            </>
          ) : (
            "처리 뒤 아직 다시 오지 않으셨습니다 — 오시면 반응이 여기에 이어집니다"
          )}
        </p>
      )}

      {open ? (
        <div className="mt-2 space-y-2">
          <input
            className={inputCls}
            aria-label="처리결과 메모"
            placeholder="처리결과 (선택) — 예: 통화, 다음엔 덜 뜨겁게 원하심"
            value={note}
            maxLength={200}
            onChange={(e) => setNote(e.target.value)}
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              취소
            </Button>
            <Button variant="secondary" size="sm" onClick={() => set("hold")}>
              보류
            </Button>
            <Button size="sm" onClick={() => set("done")}>
              처리완료
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-2 flex justify-end gap-2">
          {f.status === "open" ? (
            <Button size="sm" onClick={() => setOpen(true)}>
              처리 기록
            </Button>
          ) : (
            <Button size="sm" variant="ghost" onClick={() => set("open")}>
              대기로 되돌리기
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export default function FollowupList({
  rx,
  items,
  showCustomer = true,
  empty,
}: {
  rx: RndApi;
  items: RndFollowup[];
  showCustomer?: boolean;
  empty?: string;
}) {
  if (items.length === 0)
    return empty ? <p className="text-[0.875rem] text-ink-sub">{empty}</p> : null;
  return (
    <ul className="space-y-2" data-followup-list>
      {items.map((f) => (
        <Row key={f.id} f={f} rx={rx} showCustomer={showCustomer} />
      ))}
    </ul>
  );
}
