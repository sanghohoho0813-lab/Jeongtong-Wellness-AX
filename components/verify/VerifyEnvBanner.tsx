"use client";

/**
 * 검증용 환경 띠 — 이 탭이 가상 자료로 돌고 있는 동안 모든 화면 맨 위에 늘 보인다.
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 * 화면 캡처 · 시연 영상에도 그대로 찍힌다. 「이 숫자는 실제 매장 성과가
 * 아니라 검증용 가상 자료다」 를 보는 사람이 놓치지 않게 하려는 것이다.
 */

import { useState } from "react";
import { useStore } from "@/lib/data/store";
import { useToast } from "@/components/ui/toast";
import { VERIFY_ENV_LABEL } from "@/lib/env/verify-env";

export default function VerifyEnvBanner() {
  const { verifyEnv, exitVerifyEnv, resetVerifyEnv, verifyDataset } = useStore();
  const toast = useToast();
  const [asking, setAsking] = useState(false);
  if (!verifyEnv) return null;

  return (
    <div
      data-verify-banner
      role="status"
      className="no-print sticky top-[var(--mobile-header-h,0px)] z-40 border-b-2 border-[#9A6A12] bg-warn px-4 py-2 text-[#2A1D05] sm:px-6 lg:top-0 lg:ml-64 lg:px-8"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1.5">
        <span className="rounded-full bg-[#2A1D05] px-2.5 py-0.5 text-[0.8125rem] font-extrabold text-white">
          {VERIFY_ENV_LABEL}
        </span>
        {/* 폰에서는 한 줄로 — 띠가 화면을 덜 먹게 (늘 위에 붙어 있으므로) */}
        <span className="text-[0.8125rem] font-bold sm:hidden">실제 자료와 분리 · 연락처 없음</span>
        <span className="hidden text-sm font-bold sm:inline">
          실제 고객 자료와 따로 저장됩니다 · 연락처 없음 · 서버로 보내지 않음
          {verifyDataset ? ` · 자료판 ${verifyDataset.version} (${verifyDataset.builtAt} 기준)` : ""}
        </span>
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          {asking ? (
            <>
              <span className="text-sm font-extrabold">가상 자료를 처음 상태로 되돌릴까요?</span>
              <button
                type="button"
                onClick={() => {
                  resetVerifyEnv();
                  setAsking(false);
                  toast("검증용 가상 자료를 처음 상태로 되돌렸습니다", "info");
                }}
                className="touch-target rounded-full bg-[#2A1D05] px-3 py-1 text-sm font-extrabold text-white"
              >
                되돌리기
              </button>
              <button
                type="button"
                onClick={() => setAsking(false)}
                className="touch-target rounded-full bg-white/60 px-3 py-1 text-sm font-extrabold ring-1 ring-[#2A1D05]/30"
              >
                그대로 두기
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => setAsking(true)}
                className="touch-target rounded-full bg-white/60 px-3 py-1 text-[0.8125rem] font-extrabold ring-1 ring-[#2A1D05]/30 hover:bg-white/80 sm:text-sm"
              >
                처음 상태로
              </button>
              <button
                type="button"
                onClick={() => {
                  exitVerifyEnv();
                  toast("실제 자료로 돌아왔습니다", "info");
                }}
                className="touch-target rounded-full bg-[#2A1D05] px-3 py-1 text-[0.8125rem] font-extrabold text-white hover:brightness-125 sm:text-sm"
              >
                실제 자료로 돌아가기
              </button>
            </>
          )}
        </span>
      </div>
    </div>
  );
}
