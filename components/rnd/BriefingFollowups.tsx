"use client";

/**
 * 챙길 고객 화면 아래 — 제품 반응 후속 업무 (대기 건이 있을 때만)
 * ==============================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 기존 우선순위 과제 목록(generateDailyBriefing)에는 섞지 않는다 — 그
 * 순서는 신청기술의 규칙이 정한 것이라 여기서 끼어들면 순위가 흐려진다.
 * 대신 목록 아래에 따로 「제품 반응으로 생긴 할 일」 을 둔다.
 */

import Link from "next/link";
import { Card, SectionTitle } from "@/components/ui";
import { FlaskIcon } from "@/components/ui/icons";
import { useRnd } from "@/lib/rnd/useRnd";
import FollowupList from "./FollowupList";

export default function BriefingFollowups() {
  const rx = useRnd();
  const open = rx.rnd.followups.filter((f) => f.status === "open");
  if (open.length === 0) return null;
  return (
    <Card id="briefing-rnd" dataTour="briefing-rnd">
      <SectionTitle
        icon={<FlaskIcon className="h-4 w-4" />}
        tone="sky"
        eyebrow="승인된 제품 반응 후속"
        hint="제품 연구 화면에서 담당자가 승인한 「고객 후속 확인」 제안으로 생긴 일입니다. 위 우선순위 목록과는 따로 셉니다."
        action={
          <Link href="/rnd#rnd-followups" className="tap-line text-[0.875rem] font-bold text-aqua-800 underline dark:text-aqua-400">
            제품 연구에서 보기
          </Link>
        }
      >
        제품 반응 후속 업무 {open.length}건
      </SectionTitle>
      <FollowupList rx={rx} items={open} />
    </Card>
  );
}
