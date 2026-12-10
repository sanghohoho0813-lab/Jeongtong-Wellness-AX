"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import VisitForm from "@/components/visits/VisitForm";
import BodyMap, { BodyPartTags } from "@/components/body-map/BodyMap";
import { useStore } from "@/lib/data/store";
import { BodyPartRecord, Membership, Visit } from "@/lib/types";
import {
  formatDateKr,
  formatDateTimeKr,
  formatRelative,
} from "@/lib/utils/date";
import { displayName, displayPhone, formatKrw } from "@/lib/utils/format";
import { ContactOptOutBanner, ContactPrefRow } from "@/components/customers/ContactPrefNotice";
import { PhoneLink } from "@/components/ui/PhoneLink";
import {
  Badge,
  Button,
  Card,
  CustomerStatusBadge,
  EmptyState,
  Modal,
  OpportunityBadge,
  ProgressBar,
  SectionTitle,
  recommendLevel,
} from "@/components/ui";
import {
  BodyIcon,
  BookIcon,
  CalendarIcon,
  ChatIcon,
  ChevronLeftIcon,
  ClipboardIcon,
  PlusIcon,
  SparkIcon,
  TicketIcon,
  UsersIcon,
} from "@/components/ui/icons";
import StaffBand, { bandPrimary } from "@/components/layout/StaffBand";
import TaskCard from "@/components/briefing/TaskCard";
import { DateTimePanel } from "@/components/ui/DateTimeField";
import { useToast } from "@/components/ui/toast";
import { useDocumentTitle } from "@/lib/utils/title";
import {
  buildCustomerInsight,
  recommendNextManageDate,
} from "@/lib/scoring/insight";
import CarePreferenceCard from "@/components/customers/CarePreferenceCard";
import CustomerForm from "@/components/customers/CustomerForm";
import MembershipForm from "@/components/customers/MembershipForm";
import CareReport from "@/components/customers/CareReport";
import CustomerVoiceCard from "@/components/customers/CustomerVoiceCard";
/* 제품 연구 연계 1.0 (2026-12-10) — 반응 · 후속 업무가 있을 때만 그린다 */
import CustomerReactionCard, { VisitReactionLine } from "@/components/rnd/CustomerReactionCard";
import MergeCustomerNotice from "@/components/customers/MergeCustomerNotice";
import AiReadyNote from "@/components/ui/AiReadyNote";
import { PREFERENCE_CATEGORY_LABELS } from "@/lib/types";
import { Fold } from "@/components/ui/Fold";
import { rememberCustomer } from "@/lib/ui/recent";
/* AX 기술검증 2.0 · CASE 01 (2026-12-10) — 입력 → 기준 → 결과 → 할 일 → 처리 후 변화 */
import JudgementPanel from "@/components/customers/JudgementPanel";
import { GaugeIcon } from "@/components/ui/icons";

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const {
    derivedById,
    factsById,
    opportunityById,
    staff,
    updateCustomer,
    updateMembership,
    removeMembership,
    restoreMembership,
    removeVisit,
    restoreVisit,
    briefingTasks,
    taskOverrides,
    settings,
    canSeePhone, privacyMode } = useStore();
  const toast = useToast();
  const [openVisit, setOpenVisit] = useState(false);
  const [editingVisit, setEditingVisit] = useState<Visit | undefined>();
  const [confirmDeleteV, setConfirmDeleteV] = useState<Visit | undefined>();
  const [openSchedule, setOpenSchedule] = useState(false);
  const [openProfile, setOpenProfile] = useState(false);
  const [openReport, setOpenReport] = useState(false);
  const [openMembership, setOpenMembership] = useState(false);
  const [editingMembership, setEditingMembership] = useState<
    Membership | undefined
  >();
  const [confirmDeleteM, setConfirmDeleteM] = useState<string | undefined>();
  const [editingParts, setEditingParts] = useState(false);
  const [draftParts, setDraftParts] = useState<BodyPartRecord[]>([]);
  /** AX Insight 판단 근거를 다 펼쳤는지 (기본은 핵심 3개만) */
  const [reasonsOpen, setReasonsOpen] = useState(false);

  const derived = derivedById.get(params.id);
  const facts = factsById.get(params.id);

  /*
    탭 이름에도 고객 이름을 쓴다 — 여러 명을 탭으로 벌려 놓고 보는 일이 잦다.
    화면 공유 모드에서는 화면과 같은 규칙으로 가린다. 탭 줄만 실명으로
    남으면 화면을 가린 의미가 없다.
  */
  useDocumentTitle(
    derived ? displayName(derived.customer.name, privacyMode) : "고객",
  );

  /* 찾기 창의 「최근 본 고객」 (D-60) — 번호만, 이 기기에만 */
  const exists = !!derived;
  useEffect(() => {
    if (exists) rememberCustomer(params.id);
  }, [exists, params.id]);

  if (!derived || !facts) {
    return (
      <EmptyState
        title="고객을 찾을 수 없습니다"
        description="고객 목록에서 다시 선택해 주세요."
      />
    );
  }

  const c = derived.customer;
  const visits = [...facts.visits].sort((a, b) =>
    b.visitedAt.localeCompare(a.visitedAt),
  );
  const staffName = (id?: string) =>
    staff.find((s) => s.id === id)?.name ?? "미지정";

  const consultNotes = visits.filter((v) => v.reaction).slice(0, 5);

  // AX Insight — 실행 브리핑과 동일한 근거/권장행동을 재사용
  const task = briefingTasks.find((t) => t.customerId === c.id);
  const insight = buildCustomerInsight(derived, task, settings.careRules);
  // 다음 관리 예정일 선택 시 함께 제시하는 추천일 (방문 폼과 동일 기준)
  const recommendation = recommendNextManageDate(facts, settings.careRules);
  // AX 매출기회 — Priority Score 와 별개로 계산된 파생 판정
  const opportunity = opportunityById.get(c.id);
  // 이 고객의 처리 기록 (완료 · 보류) — 판단 과정의 「처리 후 변화」 칸
  const handled = taskOverrides
    .filter((t) => t.customerId === c.id && (t.status === "done" || t.status === "hold"))
    .sort((a, b) => (b.statusChangedAt ?? b.date).localeCompare(a.statusChangedAt ?? a.date))
    .slice(0, 3);

  return (
    <div>
      <Link
        href="/customers"
        className="tap-line mb-2 inline-flex items-center gap-1 pr-2 text-sm font-bold text-ink-sub hover:text-aqua-700"
      >
        <ChevronLeftIcon className="h-4 w-4" />
        고객 목록
      </Link>

      {/*
        프로필 머리 띠 (D-57) — 연락처 앱의 사람 화면처럼.

        전에는 흰 카드 한 장에 얼굴 · 이름 · 단추 넷(방문 기록 · 케어 리포트
        · 정보 수정 · 고객 화면 미리보기)이 세로로 쌓여, 폰에서 이름 아래가
        단추 밭이었다. 이제는
          띠      얼굴 · 이름 · 상태 · 연락처 한 줄 · 가장 자주 하는 일 하나
                  (방문 · 상담 기록, 흰 알약) · 전화 걸기
          걸친 판 나머지 넷을 아이콘 칸으로 (고객 앱 홈의 바로가기 칸 모양)
        이름(h1)은 그대로 이름 하나만 담는다 — 다른 검사 · 찾기가 여기서
        이름을 읽는다.
      */}
      <StaffBand
        big
        docTitle={false}
        title={displayName(c.name, privacyMode)}
        avatar={
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-aqua-400 to-aqua-700 text-xl font-extrabold text-white shadow-[0_4px_14px_rgba(0,0,0,0.25)] ring-2 ring-white/20 sm:h-16 sm:w-16 sm:text-2xl">
            {displayName(c.name, privacyMode).slice(0, 1)}
          </span>
        }
        badge={
          <>
            <CustomerStatusBadge status={derived.status} />
            {c.tags?.map((t) => (
              <Badge key={t} tone="gold" dot>
                {t}
              </Badge>
            ))}
          </>
        }
        /* 빈 값(번호 없음 · 담당 미지정)은 적지 않는다 — 줄 앞에 「·」 만 남거나 「미지정」 이 늘 붙어 있었다 */
        meta={[
          displayPhone(c.phone, canSeePhone),
          c.ageGroup ?? "",
          `등록일 ${formatDateKr(c.registeredAt)}`,
          c.assignedStaffId ? `담당 ${staffName(c.assignedStaffId)}` : "",
        ]
          .filter(Boolean)
          .join(" · ")}
        actions={
          <>
            {/* 여기서 할 일은 대부분 '방문 기록'이다 — 그 하나만 흰 알약으로 크게 */}
            <button
              type="button"
              data-tour="visit-record"
              onClick={() => {
                setEditingVisit(undefined);
                setOpenVisit(true);
              }}
              className={`${bandPrimary} min-h-[48px] px-5`}
            >
              <PlusIcon className="h-4 w-4" strokeWidth={2.6} />
              방문 · 상담 기록
            </button>
            {/* 번호가 있으면 바로 건다 — 화면 공유 모드면 자동으로 사라진다 */}
            <PhoneLink phone={c.phone} canSee={canSeePhone} onDark size="md" />
          </>
        }
        panel={
          <ul className="grid grid-cols-4 gap-x-1 py-1">
            {[
              {
                key: "report",
                label: "케어 리포트",
                icon: <BookIcon className="h-6 w-6" />,
                tone: "bg-gold-soft text-gold-deep ring-gold/20",
                tour: "care-report",
                onClick: () => setOpenReport(true),
              },
              {
                key: "profile",
                label: "정보 수정",
                icon: <ClipboardIcon className="h-6 w-6" />,
                tone: "bg-stone-bg-deep text-ink-soft ring-black/[0.04] dark:ring-white/10",
                onClick: () => setOpenProfile(true),
              },
              {
                key: "membership",
                label: "이용권 등록",
                icon: <TicketIcon className="h-6 w-6" />,
                tone: "bg-aqua-50 text-aqua-700 ring-aqua-100 dark:bg-aqua-500/10 dark:text-aqua-300 dark:ring-aqua-500/20",
                onClick: () => {
                  setEditingMembership(undefined);
                  setOpenMembership(true);
                },
              },
            ].map((t) => (
              <li key={t.key} className="min-w-0">
                <button
                  type="button"
                  data-tour={t.tour}
                  onClick={t.onClick}
                  className="group flex w-full flex-col items-center gap-1.5 rounded-2xl py-1 text-center"
                >
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl ring-1 transition-transform group-hover:-translate-y-0.5 group-active:scale-95 ${t.tone}`}
                  >
                    {t.icon}
                  </span>
                  <span className="w-full text-[0.8125rem] font-bold leading-tight text-ink-soft [word-break:keep-all]">
                    {t.label}
                  </span>
                </button>
              </li>
            ))}
            {/*
              이 고객에게 우리 화면이 어떻게 보이는지.
              고객으로 로그인하는 것이 아니라, 지금 보고 있는 자료를 고객 쪽
              배치로 다시 그려 보는 것이다 — 자세한 이유는 미리보기 화면에.
            */}
            <li className="min-w-0">
              <Link
                href={`/customers/${c.id}/preview`}
                aria-label="고객 화면 미리보기"
                className="group flex w-full flex-col items-center gap-1.5 rounded-2xl py-1 text-center"
              >
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-deep-700 to-deep-900 text-gold ring-1 ring-black/10 transition-transform group-hover:-translate-y-0.5 group-active:scale-95">
                  <UsersIcon className="h-6 w-6" />
                </span>
                <span className="w-full text-[0.8125rem] font-bold leading-tight text-ink-soft [word-break:keep-all]">
                  고객 화면
                </span>
              </Link>
            </li>
          </ul>
        }
      />

      <div className="flex flex-col card-gap">
        {/* 같은 분이 또 등록돼 있으면 한 줄로 알린다 — 없으면 아무것도 안 그린다 */}
        <MergeCustomerNotice customer={c} />
        {/* 연락 원치 않는 분이면 맨 위에 한 줄 (개발 마감 · 접수일 뒤) */}
        <ContactOptOutBanner customerId={c.id} />
        {/*
          상태 요약 — 최근 방문 → 다음 관리일 → 이용권 잔여 → 우선도 순.

          넷을 각각 흰 카드로 띄우면 고객 이름 바로 아래에서 카드 넷이
          또 한 줄을 차지해, 정작 아래의 AX Insight 가 화면 밖으로 밀렸다.
          한 판 안의 칸으로 낮춘다 — 값은 그대로 크게 남고, 넷이 한 묶음
          이라는 것도 같이 읽힌다.
        */}
        <div className="stat-strip rise-stagger grid-cols-2 xl:grid-cols-4">
          <div className="stat-cell min-w-0">
            <p className="text-[0.8125rem] font-bold text-ink-sub">최근 방문</p>
            {/* 빈 값은 「-」 가 아니라 말로 (D-60) — 60대 눈에 「-」 는 뜻이 없다 */}
            <p className="mt-1.5 text-2xl font-extrabold text-ink">
              {derived.lastVisitDate ? formatRelative(derived.lastVisitDate) : "아직 없음"}
            </p>
            <p className="mt-1 nowrap-num text-xs text-ink-sub">
              누적 {derived.visitCount}회
              {derived.avgCycleDays ? ` · 평균 주기 ${derived.avgCycleDays}일` : ""}
            </p>
          </div>
          <div
            data-tour="next-manage"
            className={`stat-cell min-w-0 ${derived.priorityScore > 0 ? "!bg-aqua-50" : ""}`}
          >
            <p className="text-[0.8125rem] font-bold text-ink-sub">
              다음 관리 예정일
            </p>
            <p className="mt-1.5 text-2xl font-extrabold text-deep-800 dark:text-aqua-700">
              {c.nextManageDate ? formatRelative(c.nextManageDate) : "미정"}
            </p>
            <p className="tabular mt-1 text-[0.875rem] leading-snug text-ink-sub">
              {c.nextManageDate
                ? formatDateTimeKr(c.nextManageDate, c.nextManageTime)
                : "잡아 두면 그날 챙길 분에 올라옵니다"}
            </p>
            {/*
              좁은 폰(360px)에서 「날짜 · 시간 / 선택」 으로 두 줄로 갈라졌다 (D-68).
              폰에서는 「날짜 · 시간」 까지만 보이고, 이름(읽어 주는 말)은 그대로.
            */}
            <button
              type="button"
              data-schedule-open
              aria-label="날짜 · 시간 선택"
              onClick={() => setOpenSchedule(true)}
              className="touch-target mt-2 flex w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-btn bg-card px-2 py-2 text-sm font-bold text-aqua-800 ring-1 ring-aqua-100 transition-colors hover:bg-aqua-50 sm:px-3"
            >
              <CalendarIcon className="h-4 w-4 shrink-0" />
              <span>
                날짜 · 시간<span className="hidden sm:inline"> 선택</span>
              </span>
            </button>
          </div>
          {/*
            누르면 적힌 대로 되어야 한다.

            이 칸은 늘 아래 이용권 구역으로 **스크롤만** 했다. 이용권이
            있는 분에게는 맞는 동작이다 — "몇 회 남았지" 를 눌렀으니
            그 목록으로 데려다주면 된다.

            그런데 이용권이 없으면 이 칸에 「눌러서 이용권 등록」 이라고
            적힌다. 적힌 대로 눌렀는데 화면만 조금 움직이고, 거기서
            '첫 이용권 등록' 을 다시 찾아 눌러야 했다. 글자가 약속한
            것과 단추가 하는 일이 달랐다.

            (오래 안 보이던 버그다. 예전 견본 자료는 첫 고객이 이용권을
             가지고 있어서 이 갈래를 아무도 지나가지 않았다. 매장 실제
             명부로 바꾸니 열두 분 모두 이 갈래로 들어왔다.)
          */}
          <button
            type="button"
            className="stat-cell min-w-0 cursor-pointer text-left"
            onClick={() => {
              if (derived.activeMembership) {
                const box = document.querySelector('[data-tour="memberships"]');
                box?.dispatchEvent(new Event("fold:open"));
                box?.scrollIntoView({ behavior: "smooth", block: "center" });
                return;
              }
              setEditingMembership(undefined);
              setOpenMembership(true);
            }}
          >
            <p className="text-[0.8125rem] font-bold text-ink-sub">이용권 잔여</p>
            {derived.activeMembership ? (
              <>
                <p className="mt-1.5 nowrap-num text-2xl font-extrabold text-ink">
                  {derived.activeMembership.remainingCount}
                  <span className="text-base font-bold text-ink-sub">
                    /{derived.activeMembership.totalCount}회
                  </span>
                </p>
                <p className="mt-1 truncate text-xs text-ink-sub">
                  {derived.activeMembership.programName}
                </p>
              </>
            ) : (
              <>
                <p className="mt-1.5 text-2xl font-extrabold text-ink-faint">
                  없음
                </p>
                <p className="mt-1 text-xs font-bold text-gold-deep">
                  눌러서 이용권 등록
                </p>
              </>
            )}
          </button>
          <div className="stat-cell min-w-0">
            <p className="text-[0.8125rem] font-bold text-ink-sub">관리 우선도</p>
            <p
              className={`mt-1.5 truncate text-2xl font-extrabold ${
                derived.priorityScore > 0
                  ? recommendLevel(derived.priorityScore).text
                  : "text-positive-text"
              }`}
            >
              {derived.priorityScore > 0
                ? recommendLevel(derived.priorityScore).short
                : "정상"}
            </p>
            <p className="mt-1 text-xs text-ink-sub">
              {derived.priorityScore > 0 ? "관리 대상" : "정상 관리 중"}
            </p>
          </div>
        </div>

        {/*
          AX INSIGHT — 상태 → 이유 → 다음 행동

          예전에는 이 셋이 한 카드 안에 작은 회색 라벨로만 나뉘어 있었다.
          '관리상태' '매출기회' '권장 실행' 이 전부 같은 크기, 같은 색,
          같은 줄 간격이라 읽는 사람은 위에서부터 차례로 다 읽어야 했고,
          결론(무엇을 하라는 것인가)이 맨 아래 작은 글씨에 있었다.

          세 단을 눈으로 갈라 놓는다.
            ① 상태 — 딥그린 위에 크게. 이 고객이 지금 어떤가.
            ② 이유 — 흰 판 위에 번호를 붙여. 왜 그렇게 봤는가.
            ③ 행동 — 금색 띠로 묶어. 그래서 무엇을 하는가.
          결론이 맨 아래여도, 색과 무게가 다르면 눈이 먼저 간다.
        */}
        <div
          data-tour="ax-insight"
          className="overflow-hidden rounded-card-lg bg-card shadow-card ring-1 ring-stone-line"
        >
          {/* ① 상태 */}
          <div
            className={`px-5 py-4 ${
              insight.attention
                ? "bg-gradient-to-r from-deep-800 to-deep-700"
                : "bg-gradient-to-r from-deep-700 to-deep-600"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow !text-aqua-300">AX Insight · 현재 상태</p>
              {opportunity && opportunity.type !== "none" && (
                <OpportunityBadge opportunity={opportunity} />
              )}
            </div>
            <p className="mt-1.5 flex items-center gap-2.5 text-[1.375rem] font-extrabold leading-tight text-white">
              <span
                className={`h-2.5 w-2.5 shrink-0 rounded-full ${insight.attention ? "bg-aqua-300" : "bg-positive"}`}
              />
              {insight.attention ? "관리가 필요합니다" : "정상 관리 중입니다"}
            </p>
            <p className="mt-1 text-[0.875rem] leading-snug text-deep-sub">
              {insight.attention
                ? `아래 ${insight.reasons.length}가지 기준에 걸렸습니다`
                : "지금은 따로 챙기실 것이 없습니다"}
            </p>
          </div>

          {/* ② 이유 */}
          <div className="px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow">왜 그렇게 봤는가</p>
              {/* 무엇으로 계산된 값인지 — 인쇄물에는 넣지 않는다 */}
              <div className="no-print">
                <AiReadyNote subject="insight" />
              </div>
            </div>
            {/*
              근거를 전부 펼쳐 두면 무엇이 핵심인지 흐려진다. 판단을 뒤집을
              만한 것은 대개 위의 두세 줄이고, 나머지는 확인하고 싶을 때만
              본다. 그래서 셋까지만 펼치고 나머지는 눌러서 편다.
            */}
            <ol className="mt-2.5 space-y-1.5">
              {(reasonsOpen ? insight.reasons : insight.reasons.slice(0, 3)).map(
                (r, i) => (
                  <li key={i} className="flex items-start gap-2.5">
                    <span className="nowrap-num mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-aqua-50 text-[0.75rem] font-extrabold text-aqua-800 ring-1 ring-aqua-100">
                      {i + 1}
                    </span>
                    <span className="min-w-0 text-[0.9375rem] leading-relaxed text-ink-soft">
                      {r}
                    </span>
                  </li>
                ),
              )}
              {/*
                매출기회 근거는 우선순위 근거와 겹치는 문장이 많다
                ("다음 관리 예정일이 2일 지남" / "다음 관리 예정일 2일 경과").
                두 계산이 같은 사실을 각자 다른 말로 적어 둔 것이라,
                따로 두면 한 화면에서 같은 이야기를 두 번 읽게 된다.
                숫자와 한글만 남겨 견주어 보고, 겹치면 뒤엣것을 접는다.
              */}
              {opportunity &&
                opportunity.type !== "none" &&
                (() => {
                  const key = (t: string) =>
                    t.replace(/[^0-9가-힣]/g, "");
                  const shown = insight.reasons.map(key);
                  return opportunity.reasons.filter(
                    (r) =>
                      !shown.some(
                        (s) => s.includes(key(r)) || key(r).includes(s),
                      ),
                  );
                })().map((r, i) => (
                  <li key={`opp-${i}`} className="flex items-start gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-gold-soft text-[0.75rem] font-extrabold text-gold-deep ring-1 ring-gold/25">
                      ₩
                    </span>
                    <span className="min-w-0 text-[0.9375rem] leading-relaxed text-ink-soft">
                      {r}
                    </span>
                  </li>
                ))}
            </ol>
            {insight.reasons.length > 3 && (
              <button
                type="button"
                onClick={() => setReasonsOpen((v) => !v)}
                aria-expanded={reasonsOpen}
                className="tap-line mt-1.5 text-[0.8125rem] font-bold text-aqua-700 underline-offset-4 hover:underline"
              >
                {reasonsOpen
                  ? "판단 근거 접기"
                  : `판단 근거 ${insight.reasons.length - 3}개 더 보기`}
              </button>
            )}
            {/* 요약 → 풀이: 아래 「판단 과정」 을 펴서 보여 준다 */}
            <button
              type="button"
              data-open-judge
              onClick={() => {
                const box = document.querySelector('[data-fold="detail-judge"]');
                box?.dispatchEvent(new Event("fold:open"));
                box?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="tap-line mt-1.5 block text-[0.875rem] font-extrabold text-aqua-700 underline-offset-4 hover:underline"
            >
              점수가 어떻게 나왔나 — 판단 과정 보기
            </button>
          </div>

          {/*
            ③ 다음 행동 — 결론은 색으로 묶는다.
            오늘 브리핑에 이 고객 과제가 있으면 바로 아래 「지금 할 일」 카드가
            같은 문장을 처리완료 · 보류 단추와 함께 보여 준다. 여기서 또 쓰면
            한 화면에 같은 결론이 두 번 나온다 — 그때는 아래 카드에 맡긴다.
          */}
          {!task && (
          <div
            style={{ "--rail": "rgb(var(--c-gold))" } as never}
            className="rail rail-strong bg-gold-soft/50 px-5 py-4 pl-6"
          >
            <p className="eyebrow !text-gold-deep">다음에 할 일</p>
            <p className="mt-1.5 text-[1.0625rem] font-extrabold leading-snug text-ink">
              {insight.recommendation}
            </p>
            {opportunity && opportunity.type !== "none" && (
              <p className="mt-1.5 flex items-start gap-1.5 text-[0.9375rem] font-bold leading-snug text-gold-deep">
                <span className="mt-[0.35rem] h-1.5 w-1.5 shrink-0 rounded-full bg-gold" />
                {opportunity.action}
              </p>
            )}
          </div>
          )}
        </div>

        {/*
          판단 과정 (CASE 01) — 위 AX Insight 가 「무엇을 봤나」 의 요약이면,
          여기는 「입력된 자료 → 판단 기준 → 점수 → 할 일 → 처리 후 변화」 의 풀이다.
          평소에는 접어 두고, 펴 두면 그 기기에서 펴진 채로 연다. #judge 로 바로 연다.
        */}
        <Fold
          id="detail-judge"
          anchor="judge"
          icon={<GaugeIcon className="h-[1.1rem] w-[1.1rem]" />}
          title="판단 과정"
          badge={derived.priorityScore > 0 ? `${derived.priorityScore}점` : "해당 없음"}
          hint="어떤 기록을 보고 · 어떤 기준에 걸려 · 몇 점이 되어 · 무슨 일을 하게 됐는지"
        >
          <JudgementPanel
            facts={facts}
            rules={settings.careRules}
            task={task}
            history={handled}
            staff={staff}
          />
        </Fold>

        {/*
          지금 이 고객에게 할 일.

          여태 이 화면은 브리핑이 만든 과제를 찾아 두고도 그 문장만 위
          AX Insight 에 빌려 쓰고, 정작 처리는 브리핑 화면으로 나가야 했다.
          한 고객을 열어 놓고 "그래서 지금 뭘 하지" 를 묻는 자리가 바로
          여기인데, 답은 다른 화면에 있었던 셈이다.

          브리핑과 **같은 카드**를 그대로 가져다 쓴다. 그래야 어느 쪽에서
          처리하든 남는 기록이 하나고, 두 화면이 서로 다른 말을 하지 않는다.
        */}
        {task && (
          <Card>
            <SectionTitle
              icon={<SparkIcon className="h-4 w-4" />}
              action={
                <Link
                  href="/briefing"
                  className="tap-line whitespace-nowrap text-sm font-bold text-aqua-700"
                >
                  전체 브리핑
                </Link>
              }
            >
              지금 할 일
            </SectionTitle>
            <TaskCard task={task} compact showReasons={false} hideDetailLink />
          </Card>
        )}

        <div className="grid grid-cols-1 card-gap xl:grid-cols-2">
          {/* 집중 케어 부위 — 접어 두고, 고른 부위 수만 제목 옆에 */}
          <Fold
            id="detail-bodymap"
            dataTour="body-map"
            icon={<BodyIcon className="h-[1.1rem] w-[1.1rem]" />}
            title="주요 케어 부위"
            badge={c.focusBodyParts.length ? `${c.focusBodyParts.length}곳` : "없음"}
            hint="고객이 평소 집중 관리를 원하는 부위 — 방문마다 실제로 한 부위는 아래 이력에 쌓입니다"
            action={editingParts ? (
                  <div className="flex gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditingParts(false)}
                    >
                      취소
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        updateCustomer(c.id, { focusBodyParts: draftParts });
                        setEditingParts(false);
                        toast(`${displayName(c.name, privacyMode)} 고객의 집중 케어 부위를 저장했습니다`);
                      }}
                    >
                      저장
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setDraftParts(c.focusBodyParts);
                      setEditingParts(true);
                    }}
                  >
                    {c.focusBodyParts.length ? "부위 수정" : "부위 고르기"}
                  </Button>
                )}
          >
            {editingParts ? (
              <BodyMap value={draftParts} onChange={setDraftParts} compactChips />
            ) : c.focusBodyParts.length === 0 ? (
              /*
                아무 부위도 고르지 않았으면 빈 사람 그림 두 장(폰에서 화면 한 장
                가까이)을 그리지 않는다. 한 줄로 알리고, 누르면 그림이 열린다.
              */
              <button
                type="button"
                onClick={() => {
                  setDraftParts(c.focusBodyParts);
                  setEditingParts(true);
                }}
                className="flex min-h-[3.25rem] w-full items-center justify-center rounded-card border border-dashed border-stone-line bg-card-soft px-4 text-[0.9375rem] font-bold text-ink-sub transition-colors hover:bg-aqua-50 hover:text-aqua-800"
              >
                아직 고른 부위가 없습니다 · 눌러서 그림에서 고르기
              </button>
            ) : (
              // 읽기 모드에서는 그림 + 고른 부위 칩만 (아래 태그는 같은 내용이라 뺀다)
              <BodyMap value={c.focusBodyParts} readOnly compactChips />
            )}
          </Fold>

          {/* 이용권 현황 — 쓰는 이용권이 있으면 펴 두고, 없으면 접어 둔다 */}
          <Fold
            id="detail-passes"
            dataTour="memberships"
            icon={<TicketIcon className="h-[1.1rem] w-[1.1rem]" />}
            title="이용권 현황"
            defaultOpen={!!derived.activeMembership}
            badge={
              derived.activeMembership
                ? `잔여 ${derived.activeMembership.remainingCount}회`
                : facts.memberships.length
                  ? `${facts.memberships.length}건`
                  : "없음"
            }
            hint="이용권 잔여 · 기한 · 재구매 상담 시점 — 등록 · 수정 · 만료 처리"
            action={<Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setEditingMembership(undefined);
                    setOpenMembership(true);
                  }}
                >
                  <PlusIcon className="h-4 w-4" />
                  이용권 등록
                </Button>}
          >
            {facts.memberships.length === 0 ? (
              <div className="rounded-card border border-dashed border-stone-line bg-card-soft py-8 text-center">
                <p className="text-sm text-ink-sub">
                  등록된 이용권이 없습니다.
                </p>
                <button
                  onClick={() => {
                    setEditingMembership(undefined);
                    setOpenMembership(true);
                  }}
                  className="touch-target mt-2 rounded-full bg-aqua-50 px-4 py-1.5 text-sm font-bold text-aqua-800 ring-1 ring-aqua-100 hover:bg-aqua-100"
                >
                  첫 이용권 등록
                </button>
              </div>
            ) : (
              <ul className="space-y-4">
                {[...facts.memberships]
                  .sort((a, b) => {
                    // 사용 중인 이용권을 위로, 그 다음 최근 구매순
                    const rank = (m: typeof a) => (m.status === "active" ? 0 : 1);
                    return (
                      rank(a) - rank(b) ||
                      b.purchasedAt.localeCompare(a.purchasedAt)
                    );
                  })
                  .map((m) => {
                    const low = m.status === "active" && m.remainingCount <= 2;
                    return (
                      <li
                        key={m.id}
                        className="rounded-card bg-card-soft p-4 ring-1 ring-black/[0.04]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="min-w-0 font-extrabold text-ink">
                            {m.programName}
                          </p>
                          <Badge
                            tone={
                              m.status === "active"
                                ? low
                                  ? "warn"
                                  : "aqua"
                                : m.status === "expired"
                                  ? "danger"
                                  : "gray"
                            }
                            dot
                          >
                            {m.status === "active"
                              ? `잔여 ${m.remainingCount}회`
                              : m.status === "expired"
                                ? "기한 만료"
                                : "소진"}
                          </Badge>
                        </div>
                        <ProgressBar
                          ratio={m.remainingCount / m.totalCount}
                          tone={low ? "warn" : "aqua"}
                          className="mt-2.5"
                        />
                        <p className="mt-2 nowrap-num text-xs text-ink-sub">
                          {m.remainingCount}/{m.totalCount}회 ·{" "}
                          {formatKrw(m.price)} · 구매{" "}
                          {formatDateKr(m.purchasedAt)}
                          {m.expiresAt
                            ? ` · 기한 ${formatDateKr(m.expiresAt)}`
                            : ""}
                        </p>

                        {/* 소진 임박·완료 시 재구매 상담을 바로 잇는다 */}
                        {(m.status !== "active" || low) && (
                          <p className="mt-2 rounded-btn bg-gold-soft px-3 py-2 text-[0.8125rem] font-bold text-gold-deep">
                            {m.status === "active"
                              ? "소진이 임박했습니다. 재구매 상담 시점입니다."
                              : "이용권을 모두 사용했습니다. 재구매 상담 대상입니다."}
                          </p>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <button
                            onClick={() => {
                              setEditingMembership(m);
                              setOpenMembership(true);
                            }}
                            className="touch-target rounded-full bg-card px-3 py-1 text-xs font-bold text-ink-sub ring-1 ring-stone-line hover:bg-aqua-50 hover:text-aqua-800"
                          >
                            수정
                          </button>
                          {m.status !== "expired" ? (
                            <button
                              onClick={() => {
                                updateMembership(m.id, { status: "expired" });
                                toast(`${m.programName}을(를) 기한 만료 처리했습니다`, "info");
                              }}
                              className="touch-target rounded-full bg-card px-3 py-1 text-xs font-bold text-ink-sub ring-1 ring-stone-line hover:bg-aqua-50 hover:text-aqua-800"
                            >
                              기한 만료 처리
                            </button>
                          ) : (
                            <button
                              onClick={() => {
                                updateMembership(m.id, {
                                  status:
                                    m.remainingCount > 0 ? "active" : "exhausted",
                                });
                                toast(`${m.programName}을(를) 다시 사용 상태로 되돌렸습니다`, "info");
                              }}
                              className="touch-target rounded-full bg-card px-3 py-1 text-xs font-bold text-ink-sub ring-1 ring-stone-line hover:bg-aqua-50 hover:text-aqua-800"
                            >
                              만료 취소
                            </button>
                          )}
                          <button
                            onClick={() => setConfirmDeleteM(m.id)}
                            className="touch-target ml-auto rounded-full px-3 py-1 text-xs font-bold text-ink-faint hover:text-danger-text"
                          >
                            삭제
                          </button>
                        </div>
                      </li>
                    );
                  })}
                <li className="nowrap-num rounded-card bg-gradient-to-r from-aqua-50 to-card px-4 py-3 text-sm font-bold text-aqua-800 ring-1 ring-aqua-100">
                  누적 구매{" "}
                  {formatKrw(
                    facts.memberships.reduce((sum, m) => sum + m.price, 0),
                  )}{" "}
                  · 이용권 {facts.memberships.length}건
                </li>
              </ul>
            )}
          </Fold>
        </div>

        {/* 케어 선호 · 특이사항 (고객 감동 포인트) */}
        {/* 고객이 MY WELLNESS 에서 남긴 것 — 매장 계정 연결 시에만 나온다 */}
        <CustomerVoiceCard customerId={c.id} customerName={displayName(c.name, privacyMode)} />

        <CarePreferenceCard
          customerId={c.id}
          preferences={c.preferences ?? []}
        />

        <CustomerReactionCard customerId={c.id} />

        {/*
          고객 원문 상담메모.

          처음 오셨을 때 고객이 직접 이야기한 내용을 옮겨 둔 것이다.
          이 글에는 몸 상태에 대한 고객의 표현이 그대로 들어 있어서,
          시스템이 이를 읽고 무엇이라 판정하거나 무엇을 하라고 권하면
          하지 말아야 할 일을 하는 것이 된다.
          그래서 (1) 원문 그대로만 보여주고 (2) 어디서 온 글인지 밝히고
          (3) 우선순위·매출기회 계산에는 넣지 않는다.
        */}
        {c.consultationNote && (
          <Fold
            id="detail-consultnote"
            icon={<ClipboardIcon className="h-[1.1rem] w-[1.1rem]" />}
            title="고객 원문 상담메모"
            hint="처음 상담에서 고객이 말한 그대로 — 시스템은 이 글을 해석하지 않고, 우선순위 · 매출기회 판단에도 쓰지 않습니다"
          >
            <blockquote className="rounded-card border-l-4 border-aqua-400 bg-aqua-50 px-4 py-3.5 dark:bg-aqua-500/10">
              <p className="whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink-soft">
                {c.consultationNote}
              </p>
            </blockquote>
          </Fold>
        )}

        {/* 최근 상담/메모 */}
        {(consultNotes.length > 0 || c.memo) && (
          <Fold
            id="detail-notes"
            icon={<ChatIcon className="h-[1.1rem] w-[1.1rem]" />}
            title="최근 상담 · 고객 반응"
            badge={`${consultNotes.length + (c.memo ? 1 : 0)}건`}
            hint="기본 메모와 방문 · 상담 때 남긴 고객 반응"
          >
            <ul className="space-y-3">
              {c.memo && (
                <li className="rounded-card border border-gold/25 bg-gold-soft/60 p-3.5 text-sm text-ink-soft">
                  <span className="mr-2 font-extrabold text-gold-deep">
                    기본 메모
                  </span>
                  {c.memo}
                </li>
              )}
              {consultNotes.map((v) => (
                <li
                  key={v.id}
                  className="rounded-card bg-card-soft p-3.5 ring-1 ring-black/[0.04]"
                >
                  <p className="text-sm text-ink-soft">{v.reaction}</p>
                  <p className="mt-1 text-xs text-ink-sub">
                    {formatDateKr(v.visitedAt)} ·{" "}
                    {v.type === "consult" ? "상담" : (v.programName ?? "방문")}
                  </p>
                </li>
              ))}
            </ul>
          </Fold>
        )}

        {/* 이용 이력 */}
        <Fold
          id="detail-history"
          icon={<CalendarIcon className="h-[1.1rem] w-[1.1rem]" />}
          title="방문 · 이용 이력"
          badge={`${visits.length}건`}
          hint="지금까지의 방문 · 상담 — 프로그램 · 부위 · 반응 · 결제 · 수정 · 삭제"
        >
          {visits.length === 0 ? (
            <p className="rounded-card bg-card-soft px-4 py-8 text-center text-sm leading-relaxed text-ink-sub">
              아직 방문 기록이 없습니다. 위의 <b>방문 · 상담 기록</b>으로 첫
              기록을 남기면 이용주기와 관리 판단이 여기서부터 쌓입니다.
            </p>
          ) : (
            <ol className="relative space-y-4 border-l-2 border-aqua-100 pl-5">
              {visits.map((v) => (
                <li key={v.id} className="relative">
                  <span
                    className={`absolute -left-[1.65rem] top-1.5 h-3 w-3 rounded-full bg-gradient-to-br ring-4 ring-aqua-50 ${
                      v.type === "consult"
                        ? "from-gold to-gold-deep"
                        : v.programName?.includes("딥 릴랙스")
                          ? "from-violet-400 to-violet-600"
                          : v.programName?.includes("반신")
                            ? "from-sky-400 to-sky-600"
                            : "from-aqua-400 to-aqua-600"
                    }`}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-extrabold text-ink">
                      {v.type === "consult" ? "상담" : (v.programName ?? "방문")}
                    </span>
                    <Badge tone={v.type === "consult" ? "gold" : "aqua"} dot>
                      {v.type === "consult" ? "상담" : "이용"}
                    </Badge>
                    <span className="nowrap-num text-xs text-ink-sub">
                      {formatDateKr(v.visitedAt)}
                    </span>
                  </div>
                  {v.bodyParts.length > 0 && (
                    <div className="mt-1.5">
                      <BodyPartTags records={v.bodyParts} />
                    </div>
                  )}
                  {v.type === "visit" && <VisitReactionLine visitId={v.id} />}
                  {v.reaction && (
                    <p className="mt-1.5 text-sm text-ink-soft">{v.reaction}</p>
                  )}
                  {(v.appliedPreferenceIds?.length ?? 0) > 0 && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold text-gold-deep">반영한 케어 포인트</span>
                      {v.appliedPreferenceIds!.map((pid) => {
                        const pref = c.preferences?.find((x) => x.id === pid);
                        if (!pref) return null;
                        return (
                          <span
                            key={pid}
                            className="inline-flex items-center gap-1 rounded-full bg-gold-soft px-2 py-0.5 font-bold text-gold-deep"
                          >
                            {PREFERENCE_CATEGORY_LABELS[pref.category]} · {pref.note}
                          </span>
                        );
                      })}
                    </p>
                  )}
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <p className="min-w-0 text-xs text-ink-sub">
                      {[
                        v.staffId ? `담당 ${staffName(v.staffId)}` : "",
                        v.amount ? `결제 ${formatKrw(v.amount)}` : "",
                        v.membershipId ? "이용권 차감" : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    {/*
                      이 둘은 45×26 이었다. 폰에서 손가락 끝은 그보다 크고,
                      바로 옆이 '삭제' 다 — 수정하려다 방문 기록을 지우게 된다.
                      되돌리기가 있다고 해도 그건 사고 뒤의 이야기다.
                      둘 다 44px 과녁으로 키우고, 사이를 벌려 둔다.
                    */}
                    <button
                      onClick={() => {
                        setEditingVisit(v);
                        setOpenVisit(true);
                      }}
                      aria-label={`${formatDateKr(v.visitedAt)} 기록 수정`}
                      className="touch-target ml-auto inline-flex shrink-0 items-center justify-center rounded-full px-3 text-xs font-bold text-ink-sub ring-1 ring-stone-line transition-colors hover:bg-aqua-50 hover:text-aqua-800"
                    >
                      수정
                    </button>
                    <button
                      onClick={() => setConfirmDeleteV(v)}
                      aria-label={`${formatDateKr(v.visitedAt)} 기록 삭제`}
                      className="touch-target ml-1.5 inline-flex shrink-0 items-center justify-center rounded-full px-3 text-xs font-bold text-ink-faint transition-colors hover:text-danger-text"
                    >
                      삭제
                    </button>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Fold>
        {/* 고객이 연락을 원치 않으시면 한 번 눌러 남긴다 — 맨 아래 조용한 한 줄 */}
        <ContactPrefRow customerId={c.id} />
      </div>

      <Modal
        open={openVisit}
        onClose={() => setOpenVisit(false)}
        title={`${displayName(c.name, privacyMode)} — 방문 · 상담 ${editingVisit ? "기록 수정" : "기록"}`}
        wide
      >
        <VisitForm
          customerId={c.id}
          visit={editingVisit}
          onCancel={() => setOpenVisit(false)}
          onSaved={() => {
            setOpenVisit(false);
            setEditingVisit(undefined);
          }}
        />
      </Modal>

      {/* 고객 정보 수정 */}
      <Modal
        open={openProfile}
        onClose={() => setOpenProfile(false)}
        title={`${displayName(c.name, privacyMode)} — 고객 정보 수정`}
        wide
      >
        <CustomerForm
          customer={c}
          onCancel={() => setOpenProfile(false)}
          onSaved={() => setOpenProfile(false)}
        />
      </Modal>

      {/* 이용권 등록 · 수정 */}
      <Modal
        open={openMembership}
        onClose={() => setOpenMembership(false)}
        title={`${displayName(c.name, privacyMode)} — 이용권 ${editingMembership ? "수정" : "등록"}`}
        wide
      >
        <MembershipForm
          customerId={c.id}
          membership={editingMembership}
          onCancel={() => setOpenMembership(false)}
          onSaved={() => {
            setOpenMembership(false);
            setEditingMembership(undefined);
          }}
        />
      </Modal>

      {/* 방문 기록 삭제 확인 */}
      <Modal
        open={!!confirmDeleteV}
        onClose={() => setConfirmDeleteV(undefined)}
        title="방문 기록 삭제"
      >
        <p className="text-[0.9375rem] leading-relaxed text-ink-soft">
          {confirmDeleteV && formatDateKr(confirmDeleteV.visitedAt)} 기록을
          삭제합니다.
          {confirmDeleteV?.membershipId
            ? " 이 기록에서 차감된 이용권 1회는 다시 되돌아갑니다."
            : ""}{" "}
          잘못 누르셨다면 삭제 직후 뜨는 <b>되돌리기</b>로 복구할 수 있습니다.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDeleteV(undefined)}>
            취소
          </Button>
          <Button
            variant="danger-ghost"
            onClick={() => {
              if (!confirmDeleteV) return;
              const removed = removeVisit(confirmDeleteV.id);
              toast(
                `${formatDateKr(confirmDeleteV.visitedAt)} 방문 기록을 삭제했습니다`,
                "info",
                removed
                  ? { label: "되돌리기", onAction: () => restoreVisit(removed) }
                  : undefined,
              );
              setConfirmDeleteV(undefined);
            }}
          >
            삭제
          </Button>
        </div>
      </Modal>

      {/* 고객 케어 리포트 — 고객과 함께 보는 한 장 */}
      <Modal
        open={openReport}
        onClose={() => setOpenReport(false)}
        title={`${displayName(c.name, privacyMode)} 님 케어 리포트`}
        wide
      >
        <CareReport customer={c} />
      </Modal>

      {/* 이용권 삭제 확인 */}
      <Modal
        open={!!confirmDeleteM}
        onClose={() => setConfirmDeleteM(undefined)}
        title="이용권 삭제"
      >
        <p className="text-[0.9375rem] leading-relaxed text-ink-soft">
          이용권을 삭제합니다. 이 이용권을 사용한 방문 기록은 그대로 남고 연결만
          해제됩니다. 잘못 등록한 경우가 아니라면 <b>기한 만료 처리</b>를
          권장합니다.
        </p>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDeleteM(undefined)}>
            취소
          </Button>
          <Button
            variant="danger-ghost"
            onClick={() => {
              if (!confirmDeleteM) return;
              const removed = removeMembership(confirmDeleteM);
              toast(
                "이용권을 삭제했습니다",
                "info",
                removed
                  ? {
                      label: "되돌리기",
                      onAction: () => restoreMembership(removed),
                    }
                  : undefined,
              );
              setConfirmDeleteM(undefined);
              setEditingMembership(undefined);
            }}
          >
            삭제
          </Button>
        </div>
      </Modal>

      {/* 다음 관리 예정일 — 날짜·시간 클릭 선택 */}
      <Modal
        open={openSchedule}
        onClose={() => setOpenSchedule(false)}
        title="다음 관리 예정일"
      >
        <DateTimePanel
          date={c.nextManageDate ?? ""}
          time={c.nextManageTime}
          recommended={
            recommendation.date
              ? { date: recommendation.date, label: "추천 방문일" }
              : undefined
          }
          onChange={(date, time) =>
            updateCustomer(c.id, {
              nextManageDate: date || undefined,
              nextManageTime: date ? time : undefined,
            })
          }
          onDone={() => {
            setOpenSchedule(false);
            toast(
              c.nextManageDate
                ? `다음 관리 예정일을 ${formatDateTimeKr(c.nextManageDate, c.nextManageTime)}로 저장했습니다`
                : "다음 관리 예정일을 비웠습니다",
            );
          }}
        />
      </Modal>
    </div>
  );
}
