"use client";

/**
 * 연락 원치 않음 — 고객 상세에서 기록 · 해제
 * =========================================
 *
 * 【개발 마감 · 공식 접수일 뒤 추가】 고객이 「먼저 연락하지 말아 주세요」 라고 하시면
 * 한 번 눌러 남긴다. 그 뒤로는 「오늘 챙길 고객」 · 「이용권 챙길 분」 목록에서 이 분의
 * 전화 단추가 나오지 않는다. 우선순위 판단(엔진)은 그대로 두고 연락만 막는다.
 *
 * 직원도 기록할 수 있다 (고객이 매장에서 직접 말씀하시는 경우가 많다).
 * 해제해도 기록은 지우지 않고, 언제 누가 바꿨는지 남긴다.
 */

import { useState } from "react";
import { useStore } from "@/lib/data/store";
import { formatDateKr } from "@/lib/utils/date";
import { useToast } from "@/components/ui/toast";

/** 상단 — 연락 원치 않는 분이면 한 줄로 알리고 해제 단추를 둔다 */
export function ContactOptOutBanner({ customerId }: { customerId: string }) {
  const { optedOutIds, contactPrefs, staff, setContactOptOut } = useStore();
  const toast = useToast();
  if (!optedOutIds.has(customerId)) return null;
  const p = contactPrefs.find((x) => x.customerId === customerId);
  const by = staff.find((s) => s.id === p?.staffId)?.name;
  return (
    <div
      data-contact-optout-banner
      className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-card bg-amber-50 px-4 py-3 ring-1 ring-amber-200 dark:bg-amber-400/10 dark:ring-amber-400/25"
    >
      <p className="min-w-0 flex-1 text-[0.9375rem] font-bold leading-snug text-amber-900 dark:text-amber-100 [word-break:keep-all]">
        연락 원치 않음
        {p?.since ? ` · ${formatDateKr(p.since)}부터` : ""}
        <span className="mt-0.5 block text-[0.8125rem] font-medium text-amber-800 dark:text-amber-200">
          고객 요청으로 먼저 연락하지 않습니다. 챙길 고객 목록에서 전화 단추가 나오지 않습니다.
          {by ? ` (${by} 기록)` : ""}
          {p?.note ? ` — ${p.note}` : ""}
        </span>
      </p>
      <button
        type="button"
        data-contact-optout-clear
        onClick={() => {
          setContactOptOut(customerId, false);
          toast("연락 원치 않음을 해제했습니다 — 기록은 남겨 둡니다", "info");
        }}
        className="touch-target shrink-0 rounded-full bg-card px-3.5 py-1.5 text-sm font-bold text-amber-900 ring-1 ring-amber-300 transition-colors hover:bg-amber-100 dark:text-amber-100 dark:ring-amber-400/40 dark:hover:bg-amber-400/20"
      >
        다시 연락해도 된다고 하심
      </button>
    </div>
  );
}

/** 하단 — 아직 기록이 없을 때 조용한 한 줄. 누르면 메모(선택)와 함께 저장 */
export function ContactPrefRow({ customerId }: { customerId: string }) {
  const { optedOutIds, setContactOptOut } = useStore();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  if (optedOutIds.has(customerId)) return null;
  return (
    <div data-contact-pref-row className="rounded-card px-1 py-1">
      {!open ? (
        <button
          type="button"
          data-contact-optout-record
          onClick={() => setOpen(true)}
          className="touch-target inline-flex items-center rounded-full px-3 py-1.5 text-sm font-bold text-ink-sub ring-1 ring-stone-line transition-colors hover:bg-amber-50 hover:text-amber-900"
        >
          고객이 연락을 원치 않으시면 — 기록하기
        </button>
      ) : (
        <div className="rounded-card bg-card-soft px-3.5 py-3 ring-1 ring-black/[0.06] dark:ring-white/10">
          <p className="text-sm font-bold text-ink [word-break:keep-all]">
            연락 원치 않음으로 남길까요? 다음부터 챙길 고객 목록에서 전화 단추가 나오지 않습니다.
          </p>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="메모 (선택) — 예: 문자만 괜찮다고 하심"
            className="mt-2 w-full rounded-btn border border-stone-line bg-card px-3 py-2 text-sm text-ink outline-none focus:border-aqua-500"
          />
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-contact-optout-save
              onClick={() => {
                setContactOptOut(customerId, true, note);
                setOpen(false);
                setNote("");
                toast("연락 원치 않음으로 남겼습니다 — 다음부터 먼저 연락하지 않습니다");
              }}
              className="touch-target rounded-full bg-amber-600 px-4 py-1.5 text-sm font-bold text-white shadow-sm hover:bg-amber-700"
            >
              남기기
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="touch-target rounded-full px-3 py-1.5 text-sm font-bold text-ink-sub hover:text-ink"
            >
              취소
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
