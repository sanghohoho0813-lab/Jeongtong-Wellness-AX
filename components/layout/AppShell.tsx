"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useRef, useState } from "react";
import { useStore } from "@/lib/data/store";
import { useStaffLink } from "@/lib/supabase/StaffLink";
import { formatDateTimeKr } from "@/lib/utils/date";
import { canAccessRoute, STAFF_HOME } from "@/lib/auth/permissions";
import {
  BellIcon,
  BookIcon,
  PlayIcon,
  PlusIcon,
  SearchIcon,
  SparkIcon,
} from "@/components/ui/icons";
import {
  BOTTOM_NAV_ITEMS,
  NAV_TONE_CLASS,
  SIDEBAR_ITEMS,
  navItemsFor,
  sectionForPath,
} from "./nav-items";
import SectionTabs from "./SectionTabs";
import { ProfileButton } from "./UserSwitch";
import { SurfaceSwitch } from "./SurfaceSwitch";
import CommandPalette from "./CommandPalette";
import { DevicePreviewButton } from "./DevicePreview";
import LiveClock from "./LiveClock";
import StageChip from "./StageChip";
import BackToTop from "./BackToTop";
import BackupReminder from "./BackupReminder";
import MoreSheet from "./MoreSheet";
import ErrorBoundary from "./ErrorBoundary";
import QuickVisitModal from "@/components/visits/QuickVisitModal";
import RecordSheet from "@/components/visits/RecordSheet";
import CustomerForm from "@/components/customers/CustomerForm";
import { Modal } from "@/components/ui";
import { VIDEOS } from "@/lib/content/videos";
import { Hint } from "@/components/ui/Hint";
import { SHELL_EVENTS, openShell } from "@/lib/ui/shell-events";
import InboxSheet from "./InboxSheet";
import { scrollToTop, scrollTopIfHere } from "@/lib/ui/scroll";
import { noteLeaving } from "@/lib/ui/list-memory";
import { listVisitDrafts } from "@/lib/ui/visit-draft";
import { loadCustomerDraft } from "@/lib/ui/customer-draft";
import { useToast } from "@/components/ui/toast";
import { displayName } from "@/lib/utils/format";
import { BAND_TITLE_EVENT, BandTitle } from "@/lib/ui/band-title";
import OfflineBanner from "@/components/ui/OfflineBanner";
import VerifyEnvBanner from "@/components/verify/VerifyEnvBanner";

function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(href + "/");
}

function Logo() {
  const { isManager } = useStore();
  return (
    <Link
      href={isManager ? "/" : STAFF_HOME}
      /* 표식과 상호 사이도 px — 글자 크기를 따라 벌어지면 이름이 밀린다 */
      className="flex min-w-0 items-center gap-[10px]"
    >
      {/*
        상호 표식과 머리글 단추는 **px 로 못 박는다.**

        「글자 크게」 는 글을 크게 읽겠다는 뜻이지 아이콘을 키우겠다는
        뜻이 아니다. rem 으로 두었더니 크게 설정에서 표식과 단추 셋이
        44px → 52px 로 불어나 상호 자리를 100px 에서 59px 로 밀어냈고,
        결과적으로 매장 이름이 「정통대…」 로 잘렸다. 키워야 할 글자가
        도리어 이름을 지운 셈이다.

        44px 은 손끝이 닿는 최소치이고, 기본 설정에서 지금 쓰던 값 그대로다.
      */}
      <span className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-deep-700 to-deep-900 font-serif text-lg font-bold text-gold shadow-[0_2px_8px_rgba(10,46,44,0.35)]">
        鼎
      </span>
      {/*
        상호와 브랜드 표기는 **글자 크기 설정을 따르지 않는다.**
        '크게'로 두면 상호가 '정통대왕…' 으로 잘려 오히려 못 읽었다.
        여기는 읽는 글이 아니라 "지금 어느 앱인지"를 알아보는 표식이라
        px 로 고정한다. (본문·지표는 설정대로 커진다)
      */}
      <span className="min-w-0">
        <span className="block truncate text-[17px] font-extrabold leading-tight tracking-tight text-ink">
          정통대왕쑥뜸원
        </span>
        {/*
          전에는 400px 미만에서 이 줄을 **9px** 까지 줄여서 넣었다.
          긴 문구를 좁은 자리에 우겨 넣으려다 그렇게 된 것인데, 9px 은
          주 사용자층(40~60대)에게 사실상 읽을 수 없는 크기다. 읽히지
          않는 글씨를 넣느니 짧은 쪽을 쓰는 편이 낫다 — 공개 화면
          머리글에서 이미 같은 방법을 쓰고 있다.
        */}
        <span className="block truncate text-[11px] font-bold uppercase tracking-[0.1em] text-aqua-700">
          <span className="xs:hidden">Wellness AX</span>
          <span className="hidden xs:inline">Wellness Business AX</span>
        </span>
      </span>
    </Link>
  );
}

/** PC 사이드바의 종 — 누르면 알림 창 (D-62) */
function SidebarBell() {
  const { briefingTasks, ready } = useStore();
  const n = ready ? briefingTasks.filter((t) => t.status === "pending" || t.status === "confirmed").length : 0;
  return (
    <button
      type="button"
      onClick={() => openShell("inbox")}
      data-inbox-bell
      aria-haspopup="dialog"
      aria-label={n > 0 ? `알림 열기 — 오늘 챙길 분 ${n}명` : "알림 열기"}
      className="press relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-stone-line bg-card-soft text-ink-sub hover:border-aqua-500 hover:bg-card"
    >
      <BellIcon className="h-[1.1rem] w-[1.1rem]" />
      {n > 0 && (
        <span className="nowrap-num absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-danger px-1 text-[0.65rem] font-extrabold text-white shadow-sm">
          {n > 99 ? "99+" : n}
        </span>
      )}
    </button>
  );
}

function Sidebar({ onOpenPalette }: { onOpenPalette: () => void }) {
  const pathname = usePathname();
  const { isManager } = useStore();
  const items = navItemsFor(SIDEBAR_ITEMS, isManager);
  return (
    /*
      키 낮은 화면(노트북 900px 이하)에서는 위쪽을 조금씩 조인다.

      영상 단추 한 줄을 더하자 1440×900 에서 목차 '더보기' 가 바닥 밖으로
      밀려났다 (그 전에도 10px 잘려 있었다). 목차는 넷뿐이라 넷이 다
      보여야 한다. 그래서 키가 960px 이하일 때만 머리 여백 · 문서 단추
      · 목차 줄 높이를 한 단계씩 줄이고, 시계 아래 영업시간 줄을 접는다
      (영업 중 · 준비 중 표시는 시계 옆에 그대로 있다). 목차 줄은 줄여도
      56px — 손끝 기준(44px)보다 크다.
    */
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-black/[0.05] bg-card/85 backdrop-blur-md lg:flex">
      <div className="px-5 pb-3 pt-6 [@media(max-height:960px)]:pb-2 [@media(max-height:960px)]:pt-4">
        <Logo />
      </div>

      {/* 오늘 날짜와 지금 시각 — 기록할 때 폰을 꺼내 확인하지 않게 */}
      <div className="mx-3 mb-2 [@media(max-height:960px)]:[&_[data-open-hours]]:hidden">
        <LiveClock />
      </div>
      {/* 지금 보는 게 시연 자료인지 · 실제 자료인지 (v3.0 §15) */}
      <div className="mx-3 mb-2">
        <StageChip />
      </div>

      {/* 빠른 실행 — 고객 찾기가 하루 중 가장 잦은 동작이라 맨 위에 둔다.
          누르거나 Ctrl/⌘+K 로 열린다. */}
      <div className="mx-3 mb-2 flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenPalette}
          data-tour="quick-search"
          className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full border border-stone-line bg-card-soft px-3.5 text-left text-sm text-ink-faint transition-colors hover:border-aqua-500 hover:bg-card"
        >
          <SearchIcon className="h-[1.1rem] w-[1.1rem] shrink-0" />
          <span className="min-w-0 flex-1 truncate">고객 · 화면 찾기</span>
          <kbd className="nowrap-num shrink-0 rounded bg-stone-bg-deep px-1.5 py-0.5 text-[0.6875rem] font-bold text-ink-sub">
            {"\u2318K"}
          </kbd>
        </button>
        {/* 알림 — 폰 머리글의 종과 같은 창 (D-62). PC 에는 종이 없었다 */}
        {isManager && <SidebarBell />}
      </div>

      {/*
        문서 — 메뉴 위에 배치해 처음 쓰는 사람이 먼저 보게 한다.

        셋으로 늘었다. 나란히 세 칸으로 놓으면 '사용 방법' 이 잘려서,
        'Why AX' 를 한 줄로 크게 올리고 아래에 둘을 나란히 둔다. 처음
        오시는 분(투자·심사 자리 포함)이 가장 먼저 눌러야 할 것이 이것이다.
      */}
      <div className="mx-3 mb-2 space-y-2">
        <Hint side="right" title="Why AX" text="우리 매장에 무엇이 달라지는가 — 열네 개의 짧은 이야기">
        <Link
          href="/why"
          className={`flex items-center gap-2 rounded-full px-3.5 py-2.5 text-sm font-extrabold transition-colors [@media(max-height:960px)]:py-2 ${
            isActive(pathname, "/why")
              ? "bg-gradient-to-r from-deep-700 to-deep-900 text-white shadow-sm"
              : "bg-gradient-to-r from-deep-700/10 to-transparent text-deep-800 ring-1 ring-deep-700/20 hover:from-deep-700/20 dark:text-aqua-400"
          }`}
        >
          <SparkIcon className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">Why AX</span>
        </Link>
        </Hint>
        <div className="grid grid-cols-2 gap-2">
          <Hint side="right" title="기획의도" text="이 시스템을 왜 만들었는지 — 한 장으로">
          <Link
            href="/intro"
            className={`flex items-center justify-center gap-1.5 rounded-full px-2 py-2.5 text-sm font-extrabold transition-colors [@media(max-height:960px)]:py-2 ${
              isActive(pathname, "/intro")
                ? "bg-gradient-to-r from-gold to-gold-deep text-white shadow-sm"
                : "bg-gold-soft text-gold-deep ring-1 ring-gold/30 hover:bg-gold/20"
            }`}
          >
            <BookIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">기획의도</span>
          </Link>
          </Hint>
          <Hint side="right" title="사용 방법" text="화면별 사용법 — 따라 하는 안내도 여기서 시작합니다">
          <Link
            href="/guide"
            /* 읽을 거리는 둘 다 금색 — 기획의도보다 한 톤 옅게만 둔다 */
            className={`flex items-center justify-center gap-1.5 rounded-full px-2 py-2.5 text-sm font-extrabold transition-colors [@media(max-height:960px)]:py-2 ${
              isActive(pathname, "/guide")
                ? "bg-gradient-to-r from-gold to-gold-deep text-white shadow-sm"
                : "bg-gold/10 text-gold-deep ring-1 ring-gold/20 hover:bg-gold/20"
            }`}
          >
            <SparkIcon className="h-4 w-4 shrink-0" />
            <span className="truncate">사용 방법</span>
          </Link>
          </Hint>
        </div>

        {/*
          안내 영상 두 편 — 글을 읽기보다 틀어 보는 편이 빠른 분들이 있다.
          대표님 내외는 사용법 영상을, 심사 · 발표 자리에서는 기술 소개
          영상을 먼저 튼다. 한 편마다 자기 화면이 있다 (/videos/guide ·
          /videos/tech) — '사용법' 을 누르면 사용법만, '기술 소개' 를 누르면
          기술 소개만 보인다. 칠하는 것도 누른 단추 하나다.

          처음에는 한 줄씩 두 줄로 세웠다가 되돌렸다. 900px 높이 화면에서
          목차 '더보기' 가 바닥 밖으로 밀려났다 — 목차보다 앞설 만큼
          자주 누르는 단추가 아니다. 위 줄(기획의도 · 사용 방법)과 같은
          반 칸 둘로 둔다. 재생 표시(▶)가 영상이라는 것을 말한다.
        */}
        <div data-sidebar-videos className="grid grid-cols-2 gap-2">
          {[
            { href: VIDEOS.guide.href, label: "사용법", full: `사용법 영상 ${VIDEOS.guide.length}`, hint: "처음 쓰시는 분을 위한 영상 — 세로 · 가로 · 배속" },
            { href: VIDEOS.tech.href, label: "기술 소개", full: `기술 소개 영상 ${VIDEOS.tech.length}`, hint: "심사 · 발표 자리에서 트는 영상 — 특허 출원 두 건" },
          ].map((v) => (
            <Hint key={v.href} side="right" title={v.full} text={v.hint}>
            <Link
              key={v.href}
              href={v.href}
              aria-label={v.full}
              aria-current={isActive(pathname, v.href) ? "page" : undefined}
              className={`flex items-center justify-center gap-1.5 rounded-full px-2 py-2.5 text-sm font-extrabold transition-colors [@media(max-height:960px)]:py-2 ${
                isActive(pathname, v.href)
                  ? "bg-gradient-to-r from-deep-700 to-deep-800 text-white shadow-sm"
                  : "bg-deep-700/[0.07] text-deep-800 ring-1 ring-deep-700/15 hover:bg-deep-700/[0.14] dark:text-aqua-400"
              }`}
            >
              <PlayIcon className="h-4 w-4 shrink-0" />
              <span className="truncate">{v.label}</span>
            </Link>
            </Hint>
          ))}
        </div>
      </div>

      {/* 지금 이 화면이 폰에서 어떻게 보이는지 — 메뉴 바로 위에 둔다 */}
      <div className="mx-3 mb-2">
        <Hint side="right" title="폰에서 보기" text="지금 이 화면이 폰에서 어떻게 보이는지 미리 봅니다">
          <DevicePreviewButton />
        </Hint>
      </div>

      {/*
        목차는 넷이다 (components/layout/nav-items.ts 의 설명 참고).

        열한 줄이던 것을 넷으로 줄였으니 남은 넷은 크게 그린다. 줄 수를
        줄여 놓고 줄 크기를 그대로 두면, 빈 자리만 생기고 누르기 쉬워지지는
        않는다. 한 줄 아래에 그 안에 무엇이 있는지 작게 적어 둔다 —
        '오늘' 이라는 두 글자만으로는 브리핑이 거기 있는 줄 모른다.

        칠하는 기준은 **묶음**이다. /briefing 에 있어도 '오늘' 이 칠해져
        있어야, 지금 어느 묶음 안인지가 늘 보인다.
      */}
      <nav className="flex-1 overflow-y-auto px-3">
        {items.map((item) => {
          const active =
            isActive(pathname, item.href) ||
            sectionForPath(pathname)?.root === item.href;
          const Icon = item.icon;
          return (
            <Hint key={item.href} side="right" title={item.label} text={item.hint ?? item.desc ?? item.label}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={`group relative mb-1.5 flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors [@media(max-height:960px)]:mb-1 [@media(max-height:960px)]:py-2 ${
                active
                  ? "bg-gradient-to-r from-deep-700 to-deep-800 text-white shadow-[0_3px_10px_rgba(10,46,44,0.28)]"
                  : "text-nav-ink hover:bg-stone-bg"
              }`}
            >
              {active && (
                <span className="absolute -left-3 top-1/2 h-8 w-1 -translate-y-1/2 rounded-r-full bg-aqua-400" />
              )}
              {/* 메뉴 아이콘 타일 — 같은 청록, 진하기만 한 단계씩 */}
              <span
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 transition-colors ${
                  active
                    ? "bg-white/15 text-aqua-300 ring-white/20"
                    : NAV_TONE_CLASS[item.tone]
                }`}
              >
                <Icon className="h-[1.3rem] w-[1.3rem]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[1.0625rem] font-extrabold leading-tight">
                  {item.label}
                </span>
              </span>
            </Link>
            </Hint>
          );
        })}
      </nav>
      {/*
        사이드바 바닥 — 내가 누구인지, 그리고 어느 화면에 서 있는지.

        전에는 '고객 화면' 이 메뉴 열 개 사이에 한 줄로 섞여 있었다.
        그건 다른 화면으로 가는 링크가 아니라 **다른 세계로 건너가는
        문**이라 성격이 다르고, 매일 여러 번 오간다. 그래서 목록에서
        빼내 여기 스위치로 세운다 — 지금 어느 쪽인지가 늘 보인다.
      */}
      <div className="m-3 space-y-2.5">
        <Hint side="right" title="화면 바꾸기" text="내부 AX 는 직원이 쓰는 화면, MY WELLNESS 는 고객에게 보이는 화면입니다">
          {/* 사이드바 폭(256px)에서는 아이콘을 빼고 글자만 한 줄로 (D-63) */}
          <SurfaceSwitch current="staff" className="w-full !justify-stretch [&>a>svg]:hidden [&>a]:flex-auto [&>a]:justify-center" />
        </Hint>
        <ProfileButton />
      </div>
    </aside>
  );
}

function MobileHeader({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { briefingTasks, isManager, ready } = useStore();
  // 오늘 아직 처리하지 않은 관리 대상 — 장식이 아니라 실제 건수를 보여준다.
  // 저장된 자료를 읽기 전에는 세지 않는다 (예시 건수가 잠깐 떴다 사라진다)
  const openCount = ready
    ? briefingTasks.filter(
        (t) => t.status === "pending" || t.status === "confirmed",
      ).length
    : 0;

  /*
    폰 머리글 (D-60)

    전에는 상호 줄과 날짜 · 시각 줄 두 줄(100px)이 통째로 위에 붙어 있었고,
    그 위로 백업 띠(63px)가 같은 자리에 붙어 **상호 줄을 덮었다** — 내려
    보는 동안 찾기 · 알림 단추가 띠 밑에 깔려 누를 수 없었다.

    이제 붙어 있는 것은 상호 줄 하나(약 65px)뿐이다. 날짜 · 시각 줄은 맨
    위에서만 보이고 내려가면 같이 올라간다. 띠들은 이 머리글 **아래**에
    붙거나(저장 실패 등 꼭 봐야 하는 것) 같이 올라간다(백업 안내).
    머리글 높이는 --mobile-header-h 로 알려 둔다 — 아래에 붙는 띠와
    「머리 띠가 머리글 밑으로 들어갔는지」 재는 쪽이 같은 값을 쓴다.

    머리 띠(StaffBand)가 위로 사라지면 상호 자리에 그 화면 이름이 온다
    (고객 상세에서는 고객 이름) — 큰 제목이 작아져 위에 붙는 앱의 움직임.
    눌러서 맨 위로.
  */
  const ref = useRef<HTMLElement>(null);
  const [stuck, setStuck] = useState(false);
  const [band, setBand] = useState<BandTitle | null>(null);
  const pathname = usePathname();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () =>
      document.documentElement.style.setProperty("--mobile-header-h", `${el.offsetHeight}px`);
    set();
    const ro = new ResizeObserver(set);
    ro.observe(el);
    let raf = 0;
    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(() => {
        raf = 0;
        setStuck(window.scrollY > 4);
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    const onBand = (e: Event) => setBand((e as CustomEvent<BandTitle | null>).detail);
    window.addEventListener(BAND_TITLE_EVENT, onBand);
    return () => {
      ro.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener(BAND_TITLE_EVENT, onBand);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);
  /* 화면이 바뀌면 상호로 돌아간다 (새 화면의 띠가 다시 알린다) */
  useEffect(() => setBand(null), [pathname]);

  return (
    <>
    <header
      ref={ref}
      data-mobile-header
      data-stuck={stuck ? "" : undefined}
      className={`sticky top-0 z-30 border-b bg-stone-bg/85 px-4 py-2.5 backdrop-blur-md transition-[border-color,box-shadow] lg:hidden ${
        stuck
          ? "border-black/[0.06] shadow-[0_6px_16px_-12px_rgba(10,46,44,0.35)] dark:border-white/10"
          : "border-transparent"
      }`}
    >
      <div className="flex items-center justify-between gap-[12px]">
      {band ? (
        <button
          type="button"
          data-header-title
          onClick={scrollToTop}
          aria-label={`${band.title} — 맨 위로`}
          className="header-title-in flex min-h-[44px] min-w-0 flex-1 items-center gap-[10px] text-left"
        >
          {band.initial && (
            <span className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-aqua-400 to-aqua-700 text-[15px] font-extrabold text-white">
              {band.initial}
            </span>
          )}
          <span className="min-w-0 truncate text-[18px] font-extrabold tracking-tight text-ink">
            {band.title}
          </span>
        </button>
      ) : (
        <Logo />
      )}
      <div className="flex shrink-0 items-center gap-[8px]">
        <button
          type="button"
          onClick={onOpenPalette}
          data-tour="quick-search"
          aria-label="고객 찾기 열기"
          className="flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-black/[0.05] bg-card text-ink-sub shadow-card dark:border-white/10"
        >
          <SearchIcon className="h-5 w-5" />
        </button>
        {/* 폰에서 쓰는 중이면 여기 단추는 'PC 에서 보기' 하나만 나온다 */}
        <DevicePreviewButton compact />
        {/* 직원 계정은 실행 브리핑에 접근하지 않으므로 표시하지 않는다 */}
        {isManager && (
        /*
          종 — 누르면 알림 창 (D-62). 전에는 실행 브리핑으로 화면을 통째로
          옮겼다. 창 맨 위 줄이 「오늘 챙길 분 → 실행 브리핑」 이다.
        */
        <button
          type="button"
          onClick={() => openShell("inbox")}
          data-inbox-bell
          aria-haspopup="dialog"
          aria-label={openCount > 0 ? `알림 열기 — 오늘 챙길 분 ${openCount}명` : "알림 열기"}
          className="press relative flex h-[44px] w-[44px] shrink-0 items-center justify-center rounded-full border border-black/[0.05] bg-card text-ink-sub shadow-card dark:border-white/10"
        >
          <BellIcon className="h-5 w-5" />
          {openCount > 0 && (
            <span className="nowrap-num absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-danger px-1 text-[0.65rem] font-extrabold text-white shadow-sm">
              {openCount > 99 ? "99+" : openCount}
            </span>
          )}
        </button>
        )}
      </div>
      </div>
    </header>
    {/* 날짜 · 지금 시각 — 맨 위에서 바로 보이게. 내려가면 같이 올라간다 */}
    <div data-header-clock className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 pb-2.5 lg:hidden">
      <LiveClock variant="header" />
      {/* 좁은 폰에서는 줄이 넘쳐 머리글이 두꺼워지므로 태블릿 폭부터만 */}
      <StageChip compact className="hidden sm:inline-flex" />
    </div>
    </>
  );
}

/**
 * 폰 하단 메뉴 — 가운데는 [기록] 단추.
 *
 * 하루에 가장 많이 하는 일이 방문 기록인데, 지금까지는 고객 메뉴로 들어가
 * 목록에서 찾고 고객을 연 다음에야 기록할 수 있었다. 어느 화면에 있든
 * 엄지가 가장 편하게 닿는 가운데 자리에서 바로 시작하게 한다.
 */
function BottomNav({
  onRecord,
  onMore,
  moreOpen,
}: {
  onRecord: () => void;
  onMore: () => void;
  moreOpen: boolean;
}) {
  const pathname = usePathname();
  const { isManager } = useStore();
  const items = navItemsFor(BOTTOM_NAV_ITEMS, isManager);
  // 관리자 4개 → 좌 2 / 우 2, 직원 2개 → 좌 1 / 우 1. 항상 한가운데에 놓인다.
  const split = Math.ceil(items.length / 2);

  const face = (item: (typeof items)[number], active: boolean) => {
    const Icon = item.icon;
    /*
      고객 앱(MY WELLNESS) 하단 탭과 같은 모양 — 지금 있는 탭은 아이콘
      뒤에 연한 알약이 깔린다 (D-56). 전에는 탭 위쪽에 3px 막대였는데,
      얇아서 40~60대 눈에는 어느 탭인지 잘 안 보였다.
    */
    return (
      <>
        {/*
          알약 폭은 칸 폭을 넘지 않는다(w-full max-w-14). 큰 글씨에서는
          3.5rem 이 칸(약 75px)보다 넓어져 맨 오른쪽 탭의 알약이 화면 밖으로
          나갔다.
        */}
        <span
          className={`flex h-8 w-full max-w-14 items-center justify-center rounded-full transition-[background-color,transform] duration-150 group-active:scale-90 ${
            active ? "bg-aqua-50 dark:bg-aqua-500/15" : ""
          }`}
        >
          <Icon className={`h-6 w-6 ${active ? "" : "opacity-85"}`} />
        </span>
        <span className={`truncate ${active ? "font-extrabold" : ""}`}>{item.label}</span>
      </>
    );
  };
  const tabCls = (active: boolean) =>
    `group relative flex min-w-0 flex-1 flex-col items-center gap-0.5 px-1 pb-2 pt-2 text-[0.72rem] font-bold transition-colors ${
      active ? "text-aqua-800 dark:text-aqua-300" : "text-nav-ink"
    }`;
  const tab = (item: (typeof items)[number]) => {
    /*
      '더보기'만 이동이 아니라 시트를 연다 — 라벨이 말하는 대로 더 보여 준다.
      보던 화면을 잃지 않는 것이 핵심이라, 링크가 아니라 단추여야 한다.
    */
    if (item.href === "/more") {
      return (
        <button
          key={item.href}
          type="button"
          onClick={onMore}
          aria-expanded={moreOpen}
          aria-haspopup="dialog"
          className={tabCls(moreOpen)}
        >
          {face(item, moreOpen)}
        </button>
      );
    }
    // 사이드바와 같은 기준 — 묶음 안에 있으면 그 묶음이 칠해진다
    const active =
      isActive(pathname, item.href) ||
      sectionForPath(pathname)?.root === item.href;
    return (
      <Link
        key={item.href}
        href={item.href}
        aria-current={pathname === item.href ? "page" : undefined}
        onClick={(e) => scrollTopIfHere(e, pathname, item.href)}
        className={tabCls(active)}
      >
        {face(item, active)}
      </Link>
    );
  };

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-black/[0.05] bg-card/90 pb-[env(safe-area-inset-bottom)] shadow-nav backdrop-blur-md lg:hidden">
      {/* 직원 계정은 메뉴가 적어 탭이 과하게 벌어지지 않게 폭을 좁힌다 */}
      <div
        className={`mx-auto flex items-stretch justify-between ${
          items.length > 2 ? "max-w-lg" : "max-w-[19rem]"
        }`}
      >
        {items.slice(0, split).map(tab)}

        {/* 가운데 [기록] — 다른 탭보다 크고 튀어나오게 해서 한눈에 구분된다 */}
        <div className="flex w-[5.5rem] shrink-0 flex-col items-center justify-start">
          <button
            type="button"
            onClick={onRecord}
            data-tour="record-fab"
            aria-label="방문 기록하기"
            className="-mt-5 flex h-[3.75rem] w-[3.75rem] items-center justify-center rounded-full bg-gradient-to-br from-aqua-500 to-deep-800 text-white shadow-[0_6px_18px_rgba(10,46,44,0.35)] ring-4 ring-card transition-transform active:scale-95"
          >
            <PlusIcon className="h-8 w-8" strokeWidth={2.6} />
          </button>
          <span className="mt-1 text-[0.72rem] font-extrabold text-deep-800 dark:text-aqua-700">
            기록
          </span>
        </div>

        {items.slice(split).map(tab)}
      </div>
    </nav>
  );
}

/**
 * 역할 기반 화면 가드 — 직원 계정이 허용되지 않은 경로에 직접 접근하면
 * 고객 화면으로 되돌린다. (Supabase 연동 시 서버 세션 기준으로 동일 규칙 적용)
 */
function RouteGuard({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { isManager, ready } = useStore();
  // 저장된 사용자 복원 전에는 판단하지 않는다 (깜빡임/오이동 방지)
  const allowed = !ready || isManager || canAccessRoute("STAFF", pathname);

  useEffect(() => {
    if (!allowed) router.replace(STAFF_HOME);
  }, [allowed, router]);

  if (!allowed) return null;
  return <>{children}</>;
}

/** 자료를 읽는 동안의 뼈대 — 실제 화면과 같은 자리에 회색 덩어리만 */
function ContentSkeleton() {
  return (
    <div>
      {/* 화면을 읽어 주는 도구에는 상황을 말로 알린다 (덩어리들은 읽을 것이 없다) */}
      <p role="status" className="sr-only">
        불러오는 중입니다
      </p>
      {/*
        뼈대도 지금 화면의 모양으로 (D-58) — 묶음 탭 · 머리 띠 · 걸친 판 ·
        목록 줄. 옛 모양(제목 줄 + 카드 넉 장)의 뼈대가 0.5초 보였다가
        새 화면으로 바뀌면, 화면이 한 번 「뒤집히는」 것처럼 보였다.
      */}
      <div className="animate-pulse" aria-hidden>
        <div className="mb-4 h-[3.75rem] rounded-full bg-stone-line/60" />
        <div className="h-44 rounded-[24px] bg-deep-800/25 dark:bg-white/[0.06]" />
        <div className="relative z-10 mx-2.5 -mt-10 h-28 rounded-[22px] bg-card shadow-card ring-1 ring-black/[0.04] sm:mx-4 dark:ring-white/[0.06]" />
        <div className="mt-6 space-y-px overflow-hidden rounded-[20px]">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-[4.5rem] bg-stone-line/40" />
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * 저장 실패 경고.
 *
 * 브라우저 저장 공간이 꽉 찼거나 사생활 보호 모드면 화면은 멀쩡히 바뀌는데
 * 기록은 남지 않는다. 모르고 계속 입력하면 그날 작업이 통째로 사라지므로,
 * 어느 화면에 있든 눈에 띄게 알리고 백업으로 유도한다.
 */
function SaveFailedBanner() {
  const { saveFailed } = useStore();
  if (!saveFailed) return null;
  return (
    <div className="no-print sticky top-[var(--mobile-header-h,0px)] z-40 border-b border-danger/30 bg-danger px-4 py-2.5 text-white sm:px-6 lg:top-0 lg:ml-64 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm font-extrabold">
          기록이 이 기기에 저장되지 않고 있습니다.
        </span>
        <span className="text-sm">
          브라우저 저장 공간이 가득 찼거나 시크릿 모드일 수 있습니다. 지금 입력한
          내용이 사라질 수 있으니
        </span>
        <Link
          href="/settings"
          className="rounded-full bg-white/20 px-3 py-1 text-sm font-extrabold underline-offset-2 ring-1 ring-white/30 hover:bg-white/30"
        >
          설정에서 전체 백업받기
        </Link>
      </div>
    </div>
  );
}

/**
 * 서버에 반영되지 않고 있을 때.
 *
 * 예전에는 이 사실이 설정 화면 안에만 적혔다. 현장에서 설정을 열어 볼 일은
 * 없으니, 인터넷이 끊긴 채로 하루치를 기록해도 아무도 모른다. 그 기록은
 * 이 기기에만 남고, 고객 화면에도 다른 기기에도 오지 않는다.
 * 저장 실패와 같은 무게의 일이므로 같은 자리에 같은 방식으로 알린다.
 */
function SyncFailedBanner() {
  const { phase, error, lastSyncedAt, syncNow } = useStaffLink();
  const [retrying, setRetrying] = useState(false);
  if (phase !== "linked" || !error) return null;

  const since = lastSyncedAt
    ? formatDateTimeKr(lastSyncedAt.slice(0, 10), lastSyncedAt.slice(11, 16))
    : null;

  return (
    <div className="no-print sticky top-[var(--mobile-header-h,0px)] z-40 border-b border-warn/40 bg-warn px-4 py-2.5 text-white sm:px-6 lg:top-0 lg:ml-64 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm font-extrabold">
          기록이 서버에 반영되지 않고 있습니다.
        </span>
        <span className="text-sm">
          {since ? `마지막 반영 ${since}. ` : ""}
          지금 적은 내용은 이 기기에만 있고, 고객 화면에는 아직 가지 않았습니다.
          — {error}
        </span>
        <button
          type="button"
          disabled={retrying}
          onClick={async () => {
            setRetrying(true);
            try {
              await syncNow();
            } finally {
              setRetrying(false);
            }
          }}
          className="inline-flex min-h-[40px] items-center rounded-full bg-white/20 px-4 text-sm font-extrabold ring-1 ring-white/30 hover:bg-white/30 disabled:opacity-70"
        >
          {retrying ? "보내는 중…" : "다시 시도"}
        </button>
      </div>
    </div>
  );
}

/**
 * 읽다가 건너뛴 기록 안내.
 *
 * 백업 파일이 중간에 잘렸거나 옮기다 깨지면 날짜가 빈 줄이 섞여 들어온다.
 * 예전에는 그 한 줄 때문에 화면이 통째로 하얘졌다. 이제는 그 줄만 빼고
 * 화면을 살리되, 무엇을 뺐는지 숨기지 않고 파일로 받아 갈 수 있게 한다.
 */
function DroppedRecordsBanner() {
  const { droppedRecords } = useStore();
  const [dismissed, setDismissed] = useState(false);
  if (droppedRecords.length === 0 || dismissed) return null;

  const save = () => {
    const blob = new Blob([JSON.stringify(droppedRecords, null, 2)], {
      type: "application/json",
    });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "건너뛴-기록.json";
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="no-print sticky top-[var(--mobile-header-h,0px)] z-40 border-b border-warn/30 bg-warn px-4 py-2.5 text-white sm:px-6 lg:top-0 lg:ml-64 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm font-extrabold">
          읽을 수 없는 기록 {droppedRecords.length}건을 건너뛰었습니다.
        </span>
        <span className="text-sm">
          나머지 기록은 그대로입니다. 건너뛴 내용을 파일로 받아 두시면 확인해
          드릴 수 있습니다.
        </span>
        <button
          type="button"
          onClick={save}
          className="rounded-full bg-white/20 px-3 py-1 text-sm font-extrabold ring-1 ring-white/30 hover:bg-white/30"
        >
          건너뛴 기록 내려받기
        </button>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="rounded-full px-3 py-1 text-sm font-bold text-white/80 hover:text-white"
        >
          닫기
        </button>
      </div>
    </div>
  );
}

/**
 * 화면 공유 모드 표시.
 *
 * 켜 두고 잊으면 반대 문제가 생긴다 — 원장님이 고객 이름을 못 찾는다.
 * 지금 가려져 있다는 것과 어디서 끄는지를 항상 띠로 보여 준다.
 */
function PrivacyModeBanner() {
  const { privacyMode } = useStore();
  if (!privacyMode) return null;
  return (
    <div className="no-print sticky top-[var(--mobile-header-h,0px)] z-40 border-b border-deep-line bg-deep-800 px-4 py-2 text-white sm:px-6 lg:top-0 lg:ml-64 lg:px-8">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-sm font-extrabold">
          화면 공유 모드 — 고객 이름과 연락처를 가리고 있습니다.
        </span>
        <Link
          href="/settings#set-privacy"
          className="rounded-full bg-white/15 px-3 py-1 text-sm font-extrabold ring-1 ring-white/25 hover:bg-white/25"
        >
          설정에서 끄기
        </Link>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: ReactNode }) {
  // 경로가 바뀌면 오류 상태를 푼다 — 다른 화면까지 막아 둘 이유가 없다
  const pathname = usePathname();
  const { ready, derivedById, privacyMode } = useStore();
  const toast = useToast();
  const [paletteOpen, setPaletteOpen] = useState(false);
  /** 머리글 종 → 알림 창 (D-62) */
  const [inboxOpen, setInboxOpen] = useState(false);
  /** 빠른 실행에서 바로 기록을 여는 고객 */
  const [recordFor, setRecordFor] = useState<string | undefined>();
  /** 폰 하단 [기록] 단추가 여는 고객 고르기 화면 */
  const [sheetOpen, setSheetOpen] = useState(false);
  /** 폰 하단 [더보기] 시트 */
  const [moreOpen, setMoreOpen] = useState(false);
  /** 처음 오신 분 등록 — 값이 있으면 등록 창이 열린다 (검색칸에 적던 이름) */
  const [newName, setNewName] = useState<string | undefined>();

  /**
   * Ctrl/⌘ + K 로 어디서든 연다.
   * 글자를 입력하는 중에는 가로채지 않는다 — 메모를 적다가 K 를 누르면
   * 창이 열려 버리면 곤란하기 때문이다(조합키가 눌린 경우만 받는다).
   */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  /*
    적다 만 방문 기록 — 폰이 화면을 새로 불러와 기록 창이 사라졌으면, 앱을
    다시 열 때 한 번 「이어서 쓰기」 를 권한다 (D-64, lib/ui/visit-draft.ts).
  */
  const draftAsked = useRef(false);
  useEffect(() => {
    if (!ready || draftAsked.current) return;
    draftAsked.current = true;
    const d = listVisitDrafts().find((x) => derivedById.has(x.customerId));
    if (d) {
      const name = displayName(derivedById.get(d.customerId)!.customer.name, privacyMode);
      toast(`${name} 님 — 적다 만 방문 기록이 있습니다`, "info", {
        label: "이어서 쓰기",
        onAction: () => setRecordFor(d.customerId),
      });
      return;
    }
    /* 처음 오신 분 등록을 적다 만 경우 (D-65) */
    if (loadCustomerDraft()) {
      toast("처음 오신 분 등록 — 적다 만 내용이 있습니다", "info", {
        label: "이어서 쓰기",
        onAction: () => setNewName(""),
      });
    }
  }, [ready, derivedById, privacyMode, toast]);

  /*
    직전 화면 적기 — 목록이 「고객 상세에서 돌아왔는지」 알 수 있게 (D-64,
    lib/ui/list-memory.ts). 정리(cleanup) 단계에서 적어야 새 화면이 그려지기
    전에 이전 주소가 남는다.
  */
  useEffect(() => () => noteLeaving(pathname), [pathname]);

  /*
    홈 화면 아이콘의 바로가기(?open=record|search|new, D-64) — 그 창을 열고
    주소는 깨끗이 (뒤로 가기 · 새로 고침에 창이 또 뜨지 않게).
  */
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const open = q.get("open");
    if (!open) return;
    if (open === "record") setSheetOpen(true);
    else if (open === "search") setPaletteOpen(true);
    else if (open === "new") setNewName("");
    q.delete("open");
    const rest = q.toString();
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
  }, []);

  /* 화면 안의 바로가기 칸이 보내는 신호 (lib/ui/shell-events.ts) */
  useEffect(() => {
    const onRecord = () => setSheetOpen(true);
    const onSearch = () => setPaletteOpen(true);
    const onNew = () => setNewName("");
    const onRecordFor = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      if (id) setRecordFor(id);
    };
    const onInbox = () => setInboxOpen(true);
    window.addEventListener(SHELL_EVENTS.record, onRecord);
    window.addEventListener(SHELL_EVENTS.search, onSearch);
    window.addEventListener(SHELL_EVENTS.newCustomer, onNew);
    window.addEventListener(SHELL_EVENTS.recordFor, onRecordFor);
    window.addEventListener(SHELL_EVENTS.inbox, onInbox);
    return () => {
      window.removeEventListener(SHELL_EVENTS.record, onRecord);
      window.removeEventListener(SHELL_EVENTS.search, onSearch);
      window.removeEventListener(SHELL_EVENTS.newCustomer, onNew);
      window.removeEventListener(SHELL_EVENTS.recordFor, onRecordFor);
      window.removeEventListener(SHELL_EVENTS.inbox, onInbox);
    };
  }, []);

  return (
    <div className="min-h-dvh">
      {/* 키보드로 쓰는 사람이 메뉴를 매번 지나치지 않도록 본문으로 건너뛴다 */}
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[70] focus:rounded-btn focus:bg-deep-800 focus:px-4 focus:py-2.5 focus:text-[0.9375rem] focus:font-bold focus:text-white focus:shadow-float"
      >
        본문으로 건너뛰기
      </a>
      <Sidebar onOpenPalette={() => setPaletteOpen(true)} />
      <MobileHeader onOpenPalette={() => setPaletteOpen(true)} />
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onRecordVisit={setRecordFor}
      />
      <InboxSheet open={inboxOpen} onClose={() => setInboxOpen(false)} />
      {/* 폰 하단 [기록] → 고객 고르기 → 곧바로 기록 창 */}
      <RecordSheet
        open={sheetOpen}
        currentId={pathname.match(/^\/customers\/([^/]+)$/)?.[1]}
        onClose={() => setSheetOpen(false)}
        onPick={(id) => {
          setSheetOpen(false);
          setRecordFor(id);
        }}
        onNew={(name) => {
          setSheetOpen(false);
          setNewName(name);
        }}
      />
      {/* 처음 오신 분 — 등록이 끝나면 곧바로 그분의 기록 창으로 이어진다 */}
      <Modal
        open={newName !== undefined}
        onClose={() => setNewName(undefined)}
        title="처음 오신 분 등록"
        wide
      >
        <CustomerForm
          initialName={newName || undefined}
          onCancel={() => setNewName(undefined)}
          onSaved={(id) => {
            setNewName(undefined);
            setRecordFor(id);
          }}
        />
      </Modal>
      {/* 찾자마자 기록 — 화면을 옮기지 않고 그 자리에서 끝낸다 */}
      <QuickVisitModal
        customerId={recordFor}
        onClose={() => setRecordFor(undefined)}
      />
      <OfflineBanner surface="staff" />
      {/* 검증용 가상 자료로 돌고 있으면 늘 맨 위에 (AX 기술검증 2.0) */}
      <VerifyEnvBanner />
      <SaveFailedBanner />
      <SyncFailedBanner />
      <DroppedRecordsBanner />
      <PrivacyModeBanner />
      {/*
        백업이 밀렸을 때 — 리마인더가 설정 화면 안쪽에만 있으면 설정을
        여는 사람에게만 보인다. 기록이 이 기기에만 있는 동안(PILOT)이
        가장 위험하므로 보이는 자리에 둔다.
      */}
      <BackupReminder />
      <main
        id="main"
        tabIndex={-1}
        className="px-4 pb-24 pt-4 outline-none sm:px-6 lg:ml-64 lg:px-8 lg:pb-10 lg:pt-8"
      >
        <div className="mx-auto w-full max-w-7xl">
          {/*
            저장된 자료를 아직 못 읽었으면 뼈대만 보여 준다.

            이 화면은 브라우저가 먼저 그린 뒤에 저장된 자료를 읽어 다시
            그린다. 그 사이(느린 폰에서 0.3~0.6초)에는 처음 들어 있던 예시
            자료가 그대로 보였다 — 샘플을 지우고 실제로 쓰는 원장 화면에
            모르는 이름이 잠깐 떴다 사라진다는 뜻이다.
            남의 이름을 보여 주느니 뼈대를 보여 준다.

            가름은 방어막 **바깥**에 둔다. 안쪽에 두면 화면을 그리다 오류가
            났을 때 리액트가 다시 그려 보는 사이 뼈대와 본문이 뒤바뀌어,
            방어막이 오류를 받지 못하고 앱 전체가 하얘진다.
          */}
          {ready ? (
            <>
              {/*
                묶음 안의 형제 화면들 — 목차에서 내려온 대신 여기 펼쳐 둔다.
                방어막 바깥에 둔다. 본문이 오류로 멈춰도 다른 화면으로
                건너갈 길은 남아 있어야 한다.
              */}
              <SectionTabs />
              {/*
                화면이 바뀌면 새 화면이 살짝 떠오른다 (D-59, 투명도만).
                탭 줄은 그대로 두고 본문만 — 묶음 안에서 옮겨 다닐 때 탭이
                깜빡이면 어디에 있는지 놓친다.
              */}
              <div key={pathname} className="page-enter">
                <ErrorBoundary resetKey={pathname}>
                  <RouteGuard>{children}</RouteGuard>
                </ErrorBoundary>
              </div>
            </>
          ) : (
            <ContentSkeleton />
          )}
        </div>
      </main>
      <BackToTop />
      <BottomNav
        onRecord={() => setSheetOpen(true)}
        onMore={() => setMoreOpen(true)}
        moreOpen={moreOpen}
      />
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
      <footer className="hidden pb-6 text-center text-xs text-ink-faint lg:ml-64 lg:block">
        © 2026 정통대왕쑥뜸원 AX Platform
      </footer>
    </div>
  );
}
