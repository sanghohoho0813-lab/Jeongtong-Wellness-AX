"use client";

/**
 * 빠른 실행 (Ctrl/⌘ + K)
 * ======================
 * 하루에도 수십 번 하는 일이 "고객 찾기"와 "화면 옮기기"다.
 * 그때마다 메뉴를 눈으로 훑고 마우스를 옮기면 응대가 끊긴다.
 * 여기서는 키 하나로 열어 몇 글자만 치면 바로 간다.
 *
 * 검색창 하나에 세 가지를 함께 담았다 — 고객 · 화면 · 자주 쓰는 동작.
 * 따로 두면 "어디서 찾더라"를 또 기억해야 하기 때문이다.
 *
 * 직원 계정에게는 볼 수 없는 화면과 대표 전용 동작을 아예 보여 주지 않는다
 * (화면 가드와 같은 기준 — lib/auth/permissions.ts).
 *
 * 빈 창도 비어 있지 않다 (D-60). 열자마자 **최근 본 고객**과 **오늘 챙길
 * 분**이 먼저 보인다 — 카운터에서 찾는 사람은 대개 방금 본 분이거나 오늘
 * 연락할 분이다. 이름을 다시 칠 필요 없이 한 번 눌러 상세로, 오른쪽
 * [방문 기록] 으로 바로 기록.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useStore } from "@/lib/data/store";
import { useBackup } from "@/lib/data/useBackup";
import { useTour } from "@/components/docs/Tour";
import { useToast } from "@/components/ui/toast";
import { CustomerStatusBadge, OpportunityBadge } from "@/components/ui";
import {
  BookIcon,
  ChevronRightIcon,
  DownloadIcon,
  PlayIcon,
  SearchIcon,
  SparkIcon,
  UsersIcon,
  XIcon,
} from "@/components/ui/icons";
import { ALL_SCREENS, NAV_TONE_CLASS, navItemsFor } from "./nav-items";
import { displayName, displayPhone, phoneDigits } from "@/lib/utils/format";
import { formatRelative } from "@/lib/utils/date";
import { matchesQuery } from "@/lib/utils/hangul";
import { recentCustomerIds } from "@/lib/ui/recent";
import { CustomerDerived } from "@/lib/types";

const MAX_CUSTOMERS = 6;
/** 빈 창에 먼저 보이는 줄 수 — 최근 본 고객 · 오늘 챙길 분 */
const MAX_RECENT = 4;
const MAX_TODAY = 3;

/**
 * 화면을 부르는 다른 이름들.
 *
 * 메뉴에 적힌 말과 머릿속에 떠오르는 말은 자주 다르다. 분석 화면을 찾으려고
 * "분석"이나 "매출"을 치는데 메뉴 이름은 'AX 도입성과'라 아무것도 안 나오면,
 * 검색창을 한 번 헛치고는 다시 안 쓰게 된다.
 */
const NAV_KEYWORDS: Record<string, string> = {
  "/": "홈 대시보드 오늘 현황 첫화면",
  "/briefing": "할일 오늘할일 과제 브리핑 관리대상 실행",
  "/customers": "명부 회원 손님 고객목록 등록",
  "/visits": "방문기록 이용기록 이력 상담",
  "/retention": "재방문 관리 이탈 장기미방문",
  "/coach": "코치 ax코치 실증 준비도 오늘할일 미션 증적",
  "/service": "서비스 표준 케어 순서 상담 말 프로그램",
  "/welcome": "고객용 화면 공개 플랫폼 소개 매장소개",
  "/analytics": "분석 성과 매출 통계 지표 추이 리포트",
  "/rnd": "제품 연구 연구개발 r&d 쑥뜸 제조 버전 배합 원료 규격 반응 만족도 온열감 불편 개선 시험 비교 전후",
  "/proof": "기술 검증 비교시험 시험 증빙 이의신청 벤처 가상 자료 검증용 고정 기간 복합 판단 예상값 실제값",
  "/branches": "지점 운영 매장 조직",
  "/settings": "환경 기준 백업 데이터 가져오기 직원 관리기준",
  "/why": "why ax 우리매장 이야기 무엇이달라지나 스토리 발표 심사",
  "/intro": "왜 배경 소개 기획",
  "/guide": "도움말 설명서 매뉴얼 사용법 안내",
  "/videos/guide": "영상 동영상 비디오 안내영상 사용법영상 사용안내 릴스 세로 가로",
  "/videos/tech": "영상 동영상 비디오 안내영상 기술소개 특허 심사 발표 투자 세로 가로",
};

interface Item {
  id: string;
  group: "고객" | "최근 본 고객" | "오늘 챙길 분" | "화면" | "동작";
  label: string;
  hint?: string;
  /** 검색에 함께 걸리는 말 (한글 표기가 다른 경우 등) */
  keywords?: string;
  icon: React.ReactNode;
  run: () => void;
  /** 고객 항목의 부가 표시 */
  badge?: React.ReactNode;
  /**
   * 오른쪽에 함께 붙는 보조 동작.
   * 현장에서 고객을 찾는 이유의 대부분이 "방문 기록"이라, 상세로 들어가지 않고
   * 여기서 바로 열 수 있게 한다. 찾기 → 기록이 한 번에 끝난다.
   */
  secondary?: { label: string; run: () => void };
}

export default function CommandPalette({
  open,
  onClose,
  onRecordVisit,
}: {
  open: boolean;
  onClose: () => void;
  /** 고객 줄의 [방문 기록]을 눌렀을 때 — 셸이 기록 창을 연다 */
  onRecordVisit: (customerId: string) => void;
}) {
  const router = useRouter();
  const {
    derivedById,
    opportunityById,
    canSeePhone,
    isManager,
    settings,
    updateSettings,
    briefingTasks,
    privacyMode } = useStore();
  // 백업은 한 곳에서만 만든다 (lib/data/useBackup.ts)
  const { exportBackup } = useBackup();
  const { startTour } = useTour();
  const toast = useToast();

  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const go = useCallback(
    (href: string) => {
      onClose();
      router.push(href);
    },
    [onClose, router],
  );

  // ---------- 화면 ----------
  const navItems: Item[] = useMemo(() => {
    // 목차는 넷이지만 검색은 **화면 전부**를 찾는다 (nav-items.ts ALL_SCREENS)
    const items = navItemsFor(ALL_SCREENS, isManager);
    const docs = [
      { href: "/why", label: "Why AX", icon: SparkIcon, tone: "brand-1" as const },
      { href: "/intro", label: "기획의도", icon: BookIcon, tone: "doc-1" as const },
      { href: "/guide", label: "사용 방법", icon: SparkIcon, tone: "doc-2" as const },
      { href: "/videos/guide", label: "사용법 영상", icon: PlayIcon, tone: "brand-2" as const },
      { href: "/videos/tech", label: "기술 소개 영상", icon: PlayIcon, tone: "brand-2" as const },
    ];
    return [
      ...items.map((n) => ({
        id: `nav-${n.href}`,
        group: "화면" as const,
        label: n.label,
        icon: (
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${NAV_TONE_CLASS[n.tone]}`}
          >
            <n.icon className="h-4 w-4" />
          </span>
        ),
        keywords: NAV_KEYWORDS[n.href],
        run: () => go(n.href),
      })),
      ...docs.map((d) => ({
        id: `doc-${d.href}`,
        group: "화면" as const,
        label: d.label,
        icon: (
          <span
            className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${NAV_TONE_CLASS[d.tone]}`}
          >
            <d.icon className="h-4 w-4" />
          </span>
        ),
        keywords: NAV_KEYWORDS[d.href],
        run: () => go(d.href),
      })),
    ];
  }, [isManager, go]);

  // ---------- 동작 ----------
  const actionItems: Item[] = useMemo(() => {
    const chip = (node: React.ReactNode, cls: string) => (
      <span
        className={`flex h-7 w-7 items-center justify-center rounded-lg ring-1 ${cls}`}
      >
        {node}
      </span>
    );
    const list: Item[] = [
      {
        id: "act-tour-quick",
        group: "동작",
        label: "빠른 시작 안내 (4걸음)",
        hint: "처음 쓰실 때 — 오늘 뭘 하면 되는지만",
        keywords: "튜토리얼 도움말 사용법 처음 시작",
        icon: chip(<SparkIcon className="h-4 w-4" />, NAV_TONE_CLASS["brand-1"]),
        run: () => {
          onClose();
          startTour("quick");
        },
      },
      {
        id: "act-tour",
        group: "동작",
        label: "전체 둘러보기",
        hint: "화면을 옮겨 가며 기능을 하나씩 보여 드립니다",
        keywords: "튜토리얼 도움말 사용법 전체",
        icon: chip(<SparkIcon className="h-4 w-4" />, NAV_TONE_CLASS["brand-1"]),
        run: () => {
          onClose();
          startTour("full");
        },
      },
      ...(isManager
        ? [{
        id: "act-demo",
        group: "동작" as const,
        label: "시연 시작 (10걸음)",
        hint: "남에게 보여 드릴 순서 — 왜 · 무엇을 · 무엇이 남았는가",
        keywords: "시연 발표 데모 프레젠테이션 심사 소개",
        icon: chip(<PlayIcon className="h-4 w-4" />, NAV_TONE_CLASS["doc-1"]),
        run: () => {
          onClose();
          startTour("demo");
        },
      }]
        : []),
      {
        id: "act-theme",
        group: "동작",
        label:
          settings.theme === "dark" ? "라이트 모드로 전환" : "다크 모드로 전환",
        keywords: "테마 어두운 밝은 화면",
        icon: chip(<BookIcon className="h-4 w-4" />, NAV_TONE_CLASS.gray),
        run: () => {
          updateSettings({
            theme: settings.theme === "dark" ? "light" : "dark",
          });
          onClose();
        },
      },
      {
        id: "act-font",
        group: "동작",
        label:
          settings.fontScale === "large"
            ? "글자 크기 기본으로"
            : "글자 크게 보기",
        keywords: "글씨 크기 확대 잘 안 보임",
        icon: chip(<BookIcon className="h-4 w-4" />, NAV_TONE_CLASS["brand-3"]),
        run: () => {
          updateSettings({
            fontScale: settings.fontScale === "large" ? "default" : "large",
          });
          onClose();
        },
      },
    ];
    if (isManager) {
      list.push({
        id: "act-backup",
        group: "동작",
        label: "전체 백업 내려받기",
        hint: "지금까지의 모든 기록을 파일 하나로",
        keywords: "저장 내보내기 보관",
        icon: chip(<DownloadIcon className="h-4 w-4" />, NAV_TONE_CLASS["doc-1"]),
        run: () => {
          exportBackup();
          onClose();
          toast("전체 백업 파일을 내려받았습니다");
        },
      });
    }
    return list;
    // 고객·방문·이용권·직원·지점은 이제 useBackup 안에서만 쓰인다
  }, [settings, updateSettings, exportBackup, isManager, onClose, startTour, toast]);

  // ---------- 고객 ----------
  /* 고객 한 줄 — 찾은 고객 · 최근 본 고객 · 오늘 챙길 분이 같은 모양 */
  const customerItem = useCallback(
    (d: CustomerDerived, group: "고객" | "최근 본 고객" | "오늘 챙길 분", why?: string): Item => {
        const opp = opportunityById.get(d.customer.id);
        return {
          id: `cust-${group}-${d.customer.id}`,
          group,
          label: displayName(d.customer.name, privacyMode),
          /* 오늘 챙길 분은 왜 챙기는지가 먼저 — 번호는 상세에서 */
          hint:
            why ??
            `${displayPhone(d.customer.phone, canSeePhone)} · 방문 ${d.visitCount}회${
              d.lastVisitDate ? ` · 최근 ${formatRelative(d.lastVisitDate)}` : ""
            }`,
          icon: (
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-aqua-50 to-aqua-100 text-xs font-extrabold text-aqua-800 ring-1 ring-aqua-200/60">
              {displayName(d.customer.name, privacyMode).slice(0, 1)}
            </span>
          ),
          badge: (
            <span className="flex shrink-0 items-center gap-1.5">
              <CustomerStatusBadge status={d.status} />
              {opp && opp.type !== "none" && (
                <OpportunityBadge opportunity={opp} size="sm" />
              )}
            </span>
          ),
          run: () => go(`/customers/${d.customer.id}`),
          secondary: {
            label: "방문 기록",
            run: () => {
              onClose();
              onRecordVisit(d.customer.id);
            },
          },
        };
    },
    [opportunityById, canSeePhone, privacyMode, go, onClose, onRecordVisit],
  );

  const customerItems: Item[] = useMemo(() => {
    const q = query.trim();
    if (!q) return [];
    const digits = phoneDigits(q);
    return [...derivedById.values()]
      .filter((d) => {
        if (digits.length >= 2 && phoneDigits(d.customer.phone).includes(digits))
          return true;
        return matchesQuery(d.customer.name, q);
      })
      // 관리가 급한 고객을 위로 — 찾자마자 상태가 눈에 들어오게
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .slice(0, MAX_CUSTOMERS)
      .map((d) => customerItem(d, "고객"));
  }, [query, derivedById, customerItem]);

  /*
    빈 창 — 최근 본 고객 · 오늘 챙길 분.
    창을 열 때마다 새로 읽는다 (방금 본 고객이 바로 맨 위에 와야 한다).
    오늘 챙길 분은 아직 처리하지 않은 과제만, 최근 본 고객과 겹치지 않게.
  */
  const [recentIds, setRecentIds] = useState<string[]>([]);
  useEffect(() => {
    if (open) setRecentIds(recentCustomerIds());
  }, [open]);
  const idleItems: Item[] = useMemo(() => {
    if (query.trim()) return [];
    const recent = recentIds
      .map((id) => derivedById.get(id))
      .filter((d): d is CustomerDerived => !!d)
      .slice(0, MAX_RECENT);
    const seen = new Set(recent.map((d) => d.customer.id));
    const today = briefingTasks
      .filter((t) => t.status === "pending" || t.status === "confirmed")
      .filter((t) => !seen.has(t.customerId) && derivedById.has(t.customerId))
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .slice(0, MAX_TODAY);
    return [
      ...recent.map((d) => customerItem(d, "최근 본 고객")),
      ...today.map((t) => customerItem(derivedById.get(t.customerId)!, "오늘 챙길 분", t.suggestedAction)),
    ];
  }, [query, recentIds, derivedById, briefingTasks, customerItem]);

  // ---------- 검색어로 걸러내기 ----------
  const results: Item[] = useMemo(() => {
    const q = query.trim();
    const match = (it: Item) =>
      !q ||
      it.label.includes(q) ||
      (it.keywords ?? "").includes(q) ||
      matchesQuery(it.label, q);
    // 고객을 맨 위에 둔다 — 검색창을 여는 이유의 대부분이라
    return [
      ...idleItems,
      ...customerItems,
      ...navItems.filter(match),
      ...actionItems.filter(match),
    ];
  }, [query, idleItems, customerItems, navItems, actionItems]);

  useEffect(() => setCursor(0), [query]);
  useEffect(() => {
    if (open) {
      setQuery("");
      setCursor(0);
      // 여는 순간 바로 칠 수 있게
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  // 선택 중인 항목이 화면 밖으로 나가지 않게
  useEffect(() => {
    const el = listRef.current?.querySelector(`[data-idx="${cursor}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => (results.length ? (c + 1) % results.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) =>
        results.length ? (c - 1 + results.length) % results.length : 0,
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      results[cursor]?.run();
    }
  };

  if (!open || !mounted) return null;

  // 그룹 머리글을 넣기 위해 "이 항목이 그룹의 첫 번째인가"를 미리 계산한다
  let lastGroup = "";
  return createPortal(
    <div className="fixed inset-0 z-[70] flex items-start justify-center p-3 sm:p-6">
      <div
        className="sheet-backdrop absolute inset-0 bg-deep-950/45 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="빠른 실행"
        onKeyDown={onKeyDown}
        className="pop-panel relative z-10 mt-[6vh] flex max-h-[80dvh] w-full max-w-xl flex-col overflow-hidden rounded-card-lg bg-card shadow-float ring-1 ring-black/[0.06] dark:ring-white/10"
      >
        <div className="flex items-center gap-2.5 border-b border-stone-line px-4 py-3">
          <SearchIcon className="h-5 w-5 shrink-0 text-ink-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="고객 이름 · 화면 · 하고 싶은 일"
            aria-label="빠른 실행 검색"
            className="h-8 min-w-0 flex-1 bg-transparent text-[0.9375rem] font-bold text-ink outline-none placeholder:font-normal placeholder:text-ink-faint"
          />
          {/* 친 글자를 한 번에 지우기 (D-61) */}
          {query && (
            <button
              type="button"
              aria-label="검색어 지우기"
              data-search-clear
              onClick={() => {
                setQuery("");
                inputRef.current?.focus();
              }}
              className="press -my-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-faint hover:bg-stone-bg"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-ink-faint/25">
                <XIcon className="h-3.5 w-3.5" strokeWidth={2.6} />
              </span>
            </button>
          )}
          <kbd className="hidden shrink-0 rounded-md bg-stone-bg px-1.5 py-0.5 text-[0.6875rem] font-bold text-ink-faint sm:block">
            ESC
          </kbd>
        </div>

        {results.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm leading-relaxed text-ink-sub">
            <b className="text-ink-soft">{query}</b> 와(과) 맞는 것이 없습니다.
            <br />
            고객 이름은 초성(<b>ㅎㄱㄷ</b>)으로도 찾을 수 있습니다.
          </p>
        ) : (
          <ul ref={listRef} className="min-h-0 flex-1 overflow-y-auto py-1.5">
            {results.map((it, i) => {
              const head = it.group !== lastGroup ? it.group : null;
              lastGroup = it.group;
              const active = i === cursor;
              return (
                <li key={it.id}>
                  {head && (
                    <p
                      data-palette-group={head}
                      className="px-4 pb-1 pt-2.5 text-[0.75rem] font-extrabold tracking-wide text-ink-faint"
                    >
                      {head}
                    </p>
                  )}
                  <div
                    data-idx={i}
                    onMouseEnter={() => setCursor(i)}
                    className={`flex items-center gap-2 pr-2.5 transition-colors ${
                      active ? "bg-aqua-50" : "hover:bg-stone-bg"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={it.run}
                      className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left"
                    >
                      <span className="shrink-0">{it.icon}</span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="min-w-0 truncate font-extrabold text-ink">
                            {it.label}
                          </span>
                          {it.badge}
                        </span>
                        {it.hint && (
                          <span className="tabular block truncate text-xs text-ink-sub">
                            {it.hint}
                          </span>
                        )}
                      </span>
                    </button>
                    {it.secondary ? (
                      <button
                        type="button"
                        onClick={it.secondary.run}
                        className="press touch-target shrink-0 rounded-full bg-aqua-50 px-3.5 text-[0.8125rem] font-extrabold text-aqua-800 ring-1 ring-aqua-200 hover:bg-aqua-100"
                      >
                        {it.secondary.label}
                      </button>
                    ) : (
                      <ChevronRightIcon
                        className={`h-4 w-4 shrink-0 ${active ? "text-aqua-700" : "text-ink-faint"}`}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <div className="hidden items-center gap-3 border-t border-stone-line px-4 py-2 text-[0.6875rem] text-ink-faint sm:flex">
          <span className="flex items-center gap-1">
            <kbd className="rounded bg-stone-bg px-1 py-0.5 font-bold">↑</kbd>
            <kbd className="rounded bg-stone-bg px-1 py-0.5 font-bold">↓</kbd>
            이동
          </span>
          <span className="flex items-center gap-1">
            <kbd className="rounded bg-stone-bg px-1 py-0.5 font-bold">Enter</kbd>
            실행
          </span>
          <span className="ml-auto flex items-center gap-1">
            <UsersIcon className="h-3.5 w-3.5" />
            고객은 초성으로도 찾습니다
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}
