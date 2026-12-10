"use client";

/** 방문/상담 기록 폼 — 이용권 차감, 신체부위 기록, 다음 관리일 지정 포함 */

import { useEffect, useMemo, useState, useRef } from "react";
import { useStore } from "@/lib/data/store";
import { displayName } from "@/lib/utils/format";
import {
  BodyPartRecord,
  Membership,
  PREFERENCE_CATEGORY_LABELS,
  ServiceProduct,
  Visit,
  VisitType,
} from "@/lib/types";
import {
  daysFromToday,
  formatDateKr,
  nowTime,
  splitIsoDateTime,
  toIsoDateTime,
  todayISO,
} from "@/lib/utils/date";
import { recommendNextManageDate } from "@/lib/scoring/insight";
import { Badge, Button, FieldLabel, FormActions, inputCls } from "@/components/ui";
import { useFormError } from "@/lib/utils/form";
import ChoiceChips from "@/components/ui/ChoiceChips";
import { clearVisitDraft, loadVisitDraft, saveVisitDraft } from "@/lib/ui/visit-draft";
import MoneyInput from "@/components/ui/MoneyInput";
import { DateTimeField } from "@/components/ui/DateTimeField";
import { CheckIcon } from "@/components/ui/icons";
import { PREF_TONES } from "@/components/customers/CarePreferenceCard";
import { useToast } from "@/components/ui/toast";
import BodyMap from "@/components/body-map/BodyMap";
/* 제품 연구 연계 1.0 (2026-12-10) — 사용 제품 · 고객 반응 */
import ReactionFields, { EMPTY_REACTION, ReactionValue } from "@/components/rnd/ReactionFields";
import { useRnd } from "@/lib/rnd/useRnd";

/*
 * 프로그램 목록도 매장 가격표(설정 → 서비스 · 이용권 상품)에서 읽는다.
 * 여기 적어 두면 매장이 파는 것과 화면에 뜨는 것이 어긋난다.
 */
const OTHER_PROGRAM = "기타";

/** 이용권 이름(「대왕쑥뜸 10회권」) → 프로그램 이름(「대왕쑥뜸」) — 매장 가격표 기준 */
function serviceOf(membershipName: string, products: ServiceProduct[]): string | undefined {
  const p = products.find((x) => x.name === membershipName);
  if (p) return p.serviceName;
  // 가격표에서 지워진 옛 이용권 — 이름 앞부분이 프로그램 이름인 경우가 대부분이다
  return products.find((x) => membershipName.startsWith(x.serviceName))?.serviceName;
}

/**
 * 이번 방문에 쓸 이용권 고르기 — 사용 중 · 잔여 있음 · 기한 안 지남.
 * 이번 프로그램과 맞는 것 → 기한이 먼저 끝나는 것 → 먼저 산 것 순.
 */
function pickMembership(
  customerId: string,
  program: string,
  memberships: Membership[],
  products: ServiceProduct[],
): Membership | undefined {
  const today = todayISO();
  const usable = memberships.filter(
    (m) =>
      m.customerId === customerId &&
      m.status === "active" &&
      m.remainingCount > 0 &&
      (!m.expiresAt || m.expiresAt >= today),
  );
  const rank = (m: Membership) => [
    serviceOf(m.programName, products) === program ? 0 : 1,
    m.expiresAt ?? "9999",
    m.purchasedAt,
  ];
  return usable.sort((a, b) => {
    const ra = rank(a), rb = rank(b);
    for (let i = 0; i < ra.length; i++) {
      if (ra[i] !== rb[i]) return ra[i] < rb[i] ? -1 : 1;
    }
    return 0;
  })[0];
}

export default function VisitForm({
  customerId: fixedCustomerId,
  visit,
  onSaved,
  onCancel,
}: {
  customerId?: string;
  /** 있으면 수정 모드 — 이용권 차감도 함께 정정된다 */
  visit?: Visit;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const {
    customers,
    staff,
    memberships,
    settings,
    addVisit,
    updateVisit,
    factsById,
    visits,
    products,
    privacyMode,
    currentStaff,
  } = useStore();
  const toast = useToast();
  const rx = useRnd();
  /**
   * 사용 제품 · 고객 반응 — 방문 기록과 따로 저장된다 (lib/rnd).
   * 새 기록이면 「지금 쓰는 버전」 을 미리 골라 둔다. 수정이면 그때 적은 그대로.
   */
  const existingFeedback = visit ? rx.feedbackByVisit.get(visit.id) : undefined;
  const [reactionV, setReactionV] = useState<ReactionValue>(() =>
    existingFeedback
      ? {
          versionId: existingFeedback.productVersionId ?? "",
          warmth: existingFeedback.warmth,
          satisfaction: existingFeedback.satisfaction,
          discomforts: existingFeedback.discomforts,
          comment: existingFeedback.comment ?? "",
        }
      : visit
        ? EMPTY_REACTION
        : { ...EMPTY_REACTION, versionId: rx.current?.id ?? "" },
  );
  const reactionVersions = useMemo(
    () =>
      rx.rnd.versions
        .filter((v) => v.status !== "retired" || v.id === existingFeedback?.productVersionId)
        .sort(
          (a, b) =>
            (a.status === "active" ? 0 : 1) - (b.status === "active" ? 0 : 1) ||
            (b.madeAt ?? b.createdAt).localeCompare(a.madeAt ?? a.createdAt),
        ),
    [rx.rnd.versions, existingFeedback?.productVersionId],
  );
  /**
   * 지금 이 기기를 쓰는 사람 — 담당이 정해지지 않은 고객의 기록은 이 사람으로
   * 시작한다. 예전에는 「미지정」 으로 시작해 매번 골라야 했고, 안 고르면
   * 마감 정산의 직원별 칸에 「담당 미지정」 이 쌓였다. 바꾸려면 바꾸면 된다.
   */
  const me = staff.find((s) => s.id === currentStaff?.id && s.active)?.id ?? "";
  /**
   * 고를 수 있는 프로그램 — 매장 가격표에 있는 서비스 이름들.
   * 예전 기록에 적힌 이름(지금은 안 파는 것)도 그대로 남겨야 수정할 때
   * 값이 멋대로 바뀌지 않는다.
   */
  const programOptions = useMemo(() => {
    const names = products
      .filter((p) => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((p) => p.serviceName);
    const list = [...new Set([...names, OTHER_PROGRAM])];
    if (visit?.programName && !list.includes(visit.programName)) {
      list.unshift(visit.programName);
    }
    return list;
  }, [products, visit?.programName]);
  const defaultProgram = programOptions[0] ?? OTHER_PROGRAM;
  const editing = !!visit;
  const [customerId, setCustomerId] = useState(
    visit?.customerId ?? fixedCustomerId ?? "",
  );
  // 방문 일시 — 지난 방문을 나중에 입력하는 경우가 많아 직접 지정할 수 있다
  const [visitDate, setVisitDate] = useState(
    visit ? splitIsoDateTime(visit.visitedAt).date : todayISO(),
  );
  const [visitTime, setVisitTime] = useState<string | undefined>(
    visit ? splitIsoDateTime(visit.visitedAt).time : nowTime(),
  );
  const [type, setType] = useState<VisitType>(visit?.type ?? "visit");
  const [programName, setProgramName] = useState(
    visit?.programName ?? defaultProgram,
  );
  const [membershipId, setMembershipId] = useState(visit?.membershipId ?? "");
  const [parts, setParts] = useState<BodyPartRecord[]>(() => {
    if (visit) return visit.bodyParts;
    if (!fixedCustomerId) return [];
    return (
      customers.find((c) => c.id === fixedCustomerId)?.focusBodyParts ?? []
    );
  });
  const [reaction, setReaction] = useState(visit?.reaction ?? "");
  const [amount, setAmount] = useState(
    visit?.amount ? String(visit.amount) : "",
  );
  const [nextManage, setNextManage] = useState(
    visit
      ? (visit.nextManageDate ?? "")
      : daysFromToday(settings.careRules.defaultCycleDays),
  );
  const [nextManageTime, setNextManageTime] = useState<string | undefined>(
    visit?.nextManageTime,
  );
  const [staffId, setStaffId] = useState(visit ? (visit.staffId ?? "") : me);
  /** 고객을 고르면서 자동으로 고른 이용권 — 안내 문구를 붙이는 데만 쓴다 */
  const [autoMembershipId, setAutoMembershipId] = useState("");
  const [appliedPrefs, setAppliedPrefs] = useState<string[]>(
    visit?.appliedPreferenceIds ?? [],
  );
  const { error, fail, clear } = useFormError();
  const customerRef = useRef<HTMLSelectElement>(null);

  const sortedCustomers = useMemo(
    () => [...customers].sort((a, b) => a.name.localeCompare(b.name, "ko")),
    [customers],
  );

  const selectedCustomer = customers.find((c) => c.id === customerId);

  /**
   * 이 고객의 지난 방문 — 이번 기록의 밑그림으로 쓴다.
   * (수정 중인 기록 자신은 제외)
   */
  const lastVisit = useMemo(() => {
    if (!customerId) return undefined;
    return [...visits]
      .filter(
        (v) =>
          v.customerId === customerId &&
          v.type === "visit" &&
          v.id !== visit?.id,
      )
      .sort((a, b) => b.visitedAt.localeCompare(a.visitedAt))[0];
  }, [visits, customerId, visit?.id]);

  /**
   * 고객이 정해지면 **지난 회차를 그대로 이어받는다.**
   *
   * 같은 분이 오시면 대개 같은 프로그램에 같은 부위다. 그런데도 매번
   * 첫 프로그램부터 다시 고르고 부위를 다시 짚어야 했다. 하루에 열 번이면
   * 열 번을 다시 골랐다. 이제 지난번 그대로 채워 두고, 달라진 것만 손보면 된다.
   * (수정 모드에서는 원래 기록을 건드리지 않는다)
   */
  useEffect(() => {
    if (editing || !customerId) return;
    const c = customers.find((x) => x.id === customerId);
    if (!c) return;
    let program = lastVisit?.programName ?? defaultProgram;
    /*
      이용권이 있는 분이면 **1회 차감이 기본**이다.

      예전에는 「사용 안 함」 이 기본이라, 10회권을 가진 분이 와도 손으로
      바꾸지 않으면 잔여가 그대로 10회였다. 바쁜 날 한 번만 잊어도 남은
      횟수가 실제보다 많아지고, 그 숫자를 믿고 재등록 안내 시기를 놓친다.
      현장 결제인 날만 「사용 안 함」 으로 바꾸면 된다.
    */
    const m = pickMembership(customerId, program, memberships, products);
    if (m && !lastVisit) {
      // 첫 이용이면 프로그램도 그 이용권의 프로그램으로
      const service = serviceOf(m.programName, products);
      if (service && programOptions.includes(service)) program = service;
    }
    setProgramName(program);
    setMembershipId(m?.id ?? "");
    setAutoMembershipId(m?.id ?? "");
    setParts(
      lastVisit && lastVisit.bodyParts.length > 0
        ? lastVisit.bodyParts
        : (c.focusBodyParts ?? []),
    );
    setStaffId(c.assignedStaffId ?? lastVisit?.staffId ?? me);
    /*
      다음 관리일 — 이 분의 실제 이용주기로 계산한 날을 기본값으로.
      (예전에는 매장 기본 주기가 기본이고 「추천일 적용」 을 따로 눌러야 했다)
    */
    const rec = recommendNextManageDate(factsById.get(customerId), settings.careRules);
    if (rec.date) {
      setNextManage(rec.date);
      setNextManageTime(undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  /*
    적다 만 기록 되살리기 (D-64, lib/ui/visit-draft.ts).
    폰이 화면을 새로 불러와 창이 사라졌다가 다시 열린 경우에만 초안이 남아
    있다(저장 · 그냥 닫기는 초안을 지운다). 위의 「지난 회차 이어받기」 뒤에
    덮어써야 하므로 그 효과보다 아래에 둔다.
  */
  const [restoredAt, setRestoredAt] = useState<number | null>(null);
  useEffect(() => {
    if (editing || !customerId) return;
    const d = loadVisitDraft(customerId);
    if (!d) return;
    setVisitDate(d.visitDate);
    setVisitTime(d.visitTime);
    setType(d.type as VisitType);
    setProgramName(d.programName);
    setMembershipId(d.membershipId);
    setParts(d.parts as BodyPartRecord[]);
    setReaction(d.reaction);
    setAmount(d.amount);
    setNextManage(d.nextManage);
    setNextManageTime(d.nextManageTime);
    setStaffId(d.staffId);
    setAppliedPrefs(d.appliedPrefs);
    if (d.rx) {
      // 그사이 그 버전이 없어졌으면 지금 쓰는 버전으로
      const known = rx.rnd.versions.some((v) => v.id === d.rx!.versionId);
      setReactionV({
        versionId: known ? d.rx.versionId : (rx.current?.id ?? ""),
        warmth: d.rx.warmth as ReactionValue["warmth"],
        satisfaction: d.rx.satisfaction as ReactionValue["satisfaction"],
        discomforts: d.rx.discomforts as ReactionValue["discomforts"],
        comment: d.rx.comment,
      });
    }
    setRestoredAt(d.savedAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  /* 손으로 친 것(메모 · 금액 · 고른 반응)이 있을 때만 초안으로 — 저절로 채워진 값은 다시 채워진다 */
  const reactionTouched =
    !!reactionV.warmth ||
    !!reactionV.satisfaction ||
    reactionV.discomforts.length > 0 ||
    !!reactionV.comment.trim();
  useEffect(() => {
    if (editing || !customerId) return;
    if (reaction.trim() || amount || reactionTouched) {
      saveVisitDraft(customerId, {
        visitDate, visitTime, type, programName, membershipId, parts, reaction, amount,
        nextManage, nextManageTime, staffId, appliedPrefs,
        rx: reactionTouched ? reactionV : undefined,
      });
    } else {
      clearVisitDraft(customerId);
    }
  }, [editing, customerId, visitDate, visitTime, type, programName, membershipId, parts, reaction, amount, nextManage, nextManageTime, staffId, appliedPrefs, reactionTouched, reactionV]);

  /* 창이 닫히면(저장 · 그냥 닫기) 초안을 지운다 — 폰이 화면을 버린 경우에는 이 정리가 돌지 않아 남는다 */
  const draftKey = useRef(customerId);
  draftKey.current = customerId;
  useEffect(() => () => {
    if (!editing && draftKey.current) clearVisitDraft(draftKey.current);
  }, [editing]);

  /**
   * 선택 가능한 이용권 — 사용 중인 것 + (수정 모드에서) 이미 이 기록에 연결된 것.
   * 소진된 이용권이라도 원래 기록에 걸려 있으면 선택지에서 사라지면 안 된다.
   */
  const activeMemberships = memberships.filter(
    (m) =>
      m.customerId === customerId &&
      (m.status === "active" || (editing && m.id === visit?.membershipId)),
  );

  /*
    같은 날 같은 분 기록이 이미 있는가.

    바쁠 때 「저장이 됐나?」 싶어 한 번 더 기록하는 일이 실제로 생긴다.
    그러면 방문이 두 번으로 세어지고 이용권도 두 번 빠진다. 막지는
    않는다(하루 두 번 오시는 분도 있다) — 저장 전에 눈에 띄게 알린다.
  */
  const sameDay = useMemo(
    () =>
      customerId && visitDate
        ? visits
            .filter(
              (v) =>
                v.customerId === customerId &&
                v.id !== visit?.id &&
                v.visitedAt.slice(0, 10) === visitDate,
            )
            .sort((a, b) => a.visitedAt.localeCompare(b.visitedAt))
        : [],
    [visits, customerId, visitDate, visit?.id],
  );

  // AX 추천 다음 관리일 (선택된 고객의 기존 방문주기 기반)
  const recommendation = recommendNextManageDate(
    customerId ? factsById.get(customerId) : undefined,
    settings.careRules,
  );

  // 프로그램 · 부위 · 담당은 위 useEffect 가 지난 회차를 보고 채운다
  const selectCustomer = (id: string) => {
    setCustomerId(id);
    setMembershipId("");
    setAppliedPrefs([]);
  };

  const submit = () => {
    if (!customerId) return fail("고객을 선택하세요.", customerRef);
    // 방문 일시는 날짜 선택기라 데려갈 칸이 없다 — 문장만 띄운다
    if (!visitDate) return fail("방문 일시를 선택하세요.");
    if (visitDate > todayISO())
      return fail("앞으로의 날짜는 방문 기록으로 저장할 수 없습니다.");
    clear();
    const payload = {
      customerId,
      visitedAt: toIsoDateTime(visitDate, visitTime),
      type,
      programName: type === "visit" ? programName : undefined,
      membershipId: type === "visit" && membershipId ? membershipId : undefined,
      bodyParts: parts,
      reaction: reaction || undefined,
      amount: amount ? Number(amount.replace(/\D/g, "")) : undefined,
      nextManageDate: nextManage || undefined,
      nextManageTime: nextManage ? nextManageTime : undefined,
      staffId: staffId || undefined,
      appliedPreferenceIds: appliedPrefs,
    };
    const name = displayName(
      customers.find((c) => c.id === customerId)?.name ?? "고객",
      privacyMode,
    );
    const kind = type === "consult" ? "상담" : "방문";
    /* 제품 · 반응은 방문 기록 옆에 따로 남긴다 — 상담이면 제품을 쓰지 않았으므로 비운다 */
    const saveReaction = (visitId: string) =>
      rx.saveFeedback(
        visitId,
        type === "visit"
          ? {
              productVersionId: reactionV.versionId || undefined,
              warmth: reactionV.warmth,
              satisfaction: reactionV.satisfaction,
              discomforts: reactionV.discomforts,
              comment: reactionV.comment,
              staffId: staffId || undefined,
            }
          : undefined,
      );
    if (visit) {
      updateVisit(visit.id, payload);
      saveReaction(visit.id);
      toast(`${name} · ${kind} 기록을 수정했습니다`);
    } else {
      const saved = addVisit(payload);
      saveReaction(saved.id);
      /*
        이용권을 썼으면 남은 횟수까지 알려 준다 — 손님께 바로 말씀드릴 수
        있고, 거의 다 썼으면 재등록 안내를 그 자리에서 할 수 있다.
      */
      const used = payload.membershipId
        ? memberships.find((m) => m.id === payload.membershipId)
        : undefined;
      if (used) {
        const left = Math.max(0, used.remainingCount - 1);
        toast(
          left <= 1
            ? `${name} · 이용권 ${left}회 남음 — 재등록 안내를 챙기세요`
            : `${name} · 방문 기록 저장 · 이용권 ${left}회 남음`,
          left <= 1 ? "info" : "success",
        );
      } else {
        toast(`${name} · ${kind} 기록을 저장했습니다`);
      }
    }
    onSaved();
  };

  return (
    <div className="space-y-4">
      {restoredAt && (
        <div
          data-draft-restored
          role="status"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-aqua-50 px-4 py-3 ring-1 ring-aqua-100 dark:bg-aqua-500/10 dark:ring-aqua-500/20"
        >
          <p className="min-w-0 flex-1 text-[0.9375rem] font-bold text-aqua-800 dark:text-aqua-300">
            적다 만 기록을 되살렸습니다
            <span className="ml-1.5 font-normal text-ink-sub">· {formatAgo(restoredAt)}</span>
          </p>
          <button
            type="button"
            onClick={() => {
              setReaction("");
              setAmount("");
              setReactionV({ ...EMPTY_REACTION, versionId: rx.current?.id ?? "" });
              setRestoredAt(null);
              if (customerId) clearVisitDraft(customerId);
            }}
            className="press touch-target shrink-0 rounded-full px-3 text-[0.875rem] font-bold text-ink-sub ring-1 ring-stone-line hover:bg-card"
          >
            적은 내용 지우기
          </button>
        </div>
      )}
      {!fixedCustomerId && !editing && (
        <div>
          <FieldLabel>고객 *</FieldLabel>
          <select
            ref={customerRef}
            className={inputCls}
            value={customerId}
            onChange={(e) => selectCustomer(e.target.value)}
          >
            <option value="">고객을 선택하세요</option>
            {sortedCustomers.map((c) => (
              <option key={c.id} value={c.id}>
                {displayName(c.name, privacyMode)}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* 방문 일시 — 지난 방문도 정확한 날짜로 남길 수 있어야 주기 계산이 맞는다 */}
      <div>
        <FieldLabel>방문 일시</FieldLabel>
        {/*
          방문은 대개 오늘이거나 지난 일이다. 빠른 선택이 내일·1주 뒤를
          가리키고 있어 어제 오신 분을 적으려면 달력을 직접 뒤져야 했다.
          이 칸만 뒤쪽(오늘·어제·2일 전…)을 가리키게 하고, 앞날은 아예
          고를 수 없게 한다.
        */}
        <DateTimeField
          date={visitDate}
          time={visitTime}
          ariaLabel="방문 일시"
          direction="past"
          onChange={(d, t) => {
            setVisitDate(d);
            setVisitTime(t);
          }}
        />
        {visitDate && visitDate < todayISO() && (
          <p className="mt-1.5 text-[0.8125rem] font-bold text-warn-text">
            {formatDateKr(visitDate)} 방문으로 기록됩니다 (지난 날짜)
          </p>
        )}
        {sameDay.length > 0 && (
          <p
            role="status"
            data-same-day
            className="mt-2 rounded-btn bg-warn/10 px-3 py-2.5 text-[0.9375rem] font-bold leading-snug text-warn-text ring-1 ring-warn/40"
          >
            {visitDate === todayISO() ? "오늘" : formatDateKr(visitDate)}{" "}
            {sameDay
              .map((v) => splitIsoDateTime(v.visitedAt).time ?? "")
              .filter(Boolean)
              .join(" · ")}
            {sameDay.some((v) => splitIsoDateTime(v.visitedAt).time) ? "에 " : ""}
            이미 {sameDay[0].type === "consult" ? "상담" : "방문"} 기록이 있습니다.
            같은 방문이면 저장하지 마세요.
          </p>
        )}
      </div>

      <div>
        <FieldLabel>기록 유형</FieldLabel>
        <div className="flex gap-2">
          {(
            [
              { key: "visit", label: "방문 · 이용" },
              { key: "consult", label: "상담" },
            ] as const
          ).map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setType(t.key)}
              className={`touch-target flex-1 rounded-btn px-4 py-2.5 text-sm font-bold transition-colors ${
                type === t.key
                  ? "bg-sel text-sel-ink shadow-sm"
                  : "bg-card-soft text-ink-soft ring-1 ring-stone-line hover:bg-aqua-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {type === "visit" && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel>이용 프로그램</FieldLabel>
            {/* 고를 것이 몇 개뿐이면 다 펼친 칩 — 한 번에 고른다 (D-61) */}
            <ChoiceChips
              label="이용 프로그램"
              dataField="program"
              value={programName}
              options={programOptions.map((p) => ({ value: p, label: p }))}
              onChange={setProgramName}
            />
          </div>
          <div>
            <FieldLabel>이용권 사용</FieldLabel>
            <ChoiceChips
              label="이용권 사용"
              dataField="membership"
              value={membershipId}
              disabled={!customerId}
              options={[
                { value: "", label: "사용 안 함", sub: "현장 결제 등", text: "사용 안 함 (현장 결제 등)" },
                ...activeMemberships.map((m) => ({
                  value: m.id,
                  label: m.programName,
                  sub: `잔여 ${m.remainingCount}회`,
                  text: `${m.programName} · 잔여 ${m.remainingCount}회`,
                })),
              ]}
              onChange={setMembershipId}
            />
            {/* 저장 전 차감 예상값 안내 */}
            {(() => {
              const m = activeMemberships.find((x) => x.id === membershipId);
              if (!m) return null;
              // 수정 모드에서 이미 차감된 이용권은 다시 차감되지 않는다
              if (editing && m.id === visit?.membershipId) {
                return (
                  <p className="mt-2 rounded-btn bg-card-soft px-3 py-2 text-sm font-bold text-ink-sub ring-1 ring-stone-line">
                    이미 차감된 기록입니다 · 현재 잔여 {m.remainingCount}회
                  </p>
                );
              }
              return (
                <p className="mt-2 rounded-btn bg-aqua-50 px-3 py-2 text-sm font-bold text-aqua-800 ring-1 ring-aqua-100">
                  현재 <span className="nowrap-num">{m.remainingCount}회</span>{" "}
                  남음 · 이번 방문 1회 사용 → 저장 후{" "}
                  <span className="nowrap-num">
                    {Math.max(0, m.remainingCount - 1)}회
                  </span>{" "}
                  남음
                  {m.id === autoMembershipId && (
                    <span className="mt-1 block font-semibold text-ink-sub">
                      이용권이 있어 미리 골랐습니다. 현장 결제면 「사용 안 함」 으로 바꾸세요.
                    </span>
                  )}
                </p>
              );
            })()}
          </div>
        </div>
      )}

      {/* 고객 감동 포인트 — 케어 전 확인 체크리스트 */}
      {selectedCustomer && (selectedCustomer.preferences?.length ?? 0) > 0 && (
        <div className="rounded-card bg-gold-soft/50 px-3.5 py-3 ring-1 ring-gold/25">
          <p className="flex items-center gap-1.5 text-[0.7rem] font-extrabold uppercase tracking-wider text-gold-deep">
            <span className="h-1.5 w-1.5 rounded-full bg-gold" />
            케어 선호 · 특이사항 확인
          </p>
          <p className="mt-1 text-xs text-ink-sub">
            이번 방문에서 반영한 항목을 체크하세요. 체크한 내용은 이용 이력에
            함께 기록됩니다.
          </p>
          <ul className="mt-2 space-y-1.5">
            {[...(selectedCustomer.preferences ?? [])]
              .sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0))
              .map((p) => {
                const on = appliedPrefs.includes(p.id);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() =>
                        setAppliedPrefs((prev) =>
                          on
                            ? prev.filter((id) => id !== p.id)
                            : [...prev, p.id],
                        )
                      }
                      className={`touch-target flex w-full items-start gap-2.5 rounded-btn px-3 py-2 text-left transition-colors ${
                        on
                          ? "bg-aqua-50 ring-1 ring-aqua-300"
                          : "bg-card ring-1 ring-stone-line hover:bg-card-soft"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded ${
                          on
                            ? "bg-sel text-sel-ink"
                            : "bg-card-soft ring-1 ring-stone-line"
                        }`}
                        style={{ width: "1.125rem", height: "1.125rem" }}
                      >
                        {on && <CheckIcon className="h-3 w-3" strokeWidth={3} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <Badge tone={PREF_TONES[p.category].badge}>
                            {PREFERENCE_CATEGORY_LABELS[p.category]}
                          </Badge>
                          {p.pinned && (
                            <span className="text-[0.7rem] font-bold text-aqua-700">
                              매번 확인
                            </span>
                          )}
                        </span>
                        <span className="mt-0.5 block text-sm text-ink-soft">
                          {p.note}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
          </ul>
        </div>
      )}

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <FieldLabel>이번 회차 케어 부위</FieldLabel>
          {!editing && parts.length > 0 && (
            <button
              type="button"
              onClick={() => setParts([])}
              className="touch-target -my-2 shrink-0 text-[0.8125rem] font-bold text-ink-sub underline-offset-4 hover:text-aqua-700 hover:underline"
            >
              모두 지우기
            </button>
          )}
        </div>
        {/* 어디서 온 값인지 밝혀 둔다 — 미리 채워져 있으면 왜 그런지 알아야 고친다 */}
        {!editing && parts.length > 0 && (
          <p className="mb-2 text-xs text-ink-sub">
            {lastVisit && lastVisit.bodyParts.length > 0
              ? `지난 회차(${formatDateKr(lastVisit.visitedAt)})와 같게 미리 골라 두었습니다. 달라진 부위만 고치세요.`
              : "고객이 평소 원하시는 부위를 미리 골라 두었습니다. 실제 케어한 부위로 조정하세요."}
          </p>
        )}
        <BodyMap value={parts} onChange={setParts} compactChips />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <FieldLabel>담당 직원</FieldLabel>
          <ChoiceChips
            label="담당 직원"
            dataField="staff"
            value={staffId}
            options={[
              { value: "", label: "미지정" },
              ...staff.filter((s) => s.active).map((s) => ({ value: s.id, label: s.name })),
            ]}
            onChange={setStaffId}
          />
        </div>
        <div>
          <FieldLabel>다음 관리 예정일</FieldLabel>
          {/* 타자 없이 날짜·시간(오전/오후)까지 클릭으로 지정 */}
          <DateTimeField
            date={nextManage}
            time={nextManageTime}
            recommended={
              recommendation.date
                ? { date: recommendation.date, label: "AI 추천일" }
                : undefined
            }
            onChange={(d, t) => {
              setNextManage(d);
              setNextManageTime(t);
            }}
          />
          {/*
            AX 추천 다음 관리일 — 기존 방문주기 데이터 기반 (예측 모델 아님).

            추천일이 이미 들어가 있으면 날짜를 한 번 더 적지 않는다. 예전에는
            바로 위 칸과 이 상자가 같은 날짜를 두 번 보여 주고, 「적용됨」 이라는
            눌리지 않는 단추까지 있었다. 그때는 근거 한 줄만. 날짜를 바꿨을
            때만 추천일과 되돌리는 단추를 보인다.
          */}
          {recommendation.date ? (
            nextManage === recommendation.date ? (
              <p
                data-rec-state="applied"
                className="mt-1.5 flex items-start gap-1.5 text-[0.8125rem] leading-snug text-ink-sub"
              >
                <span className="mt-[0.45em] h-1.5 w-1.5 shrink-0 rounded-full bg-aqua-500" />
                <span>
                  <b className="font-bold text-aqua-800 dark:text-aqua-400">AI 추천일</b>
                  {" · "}
                  {recommendation.basis}
                </span>
              </p>
            ) : (
              <div
                data-rec-state="changed"
                className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line"
              >
                <span className="text-[0.8125rem] font-bold text-ink-sub">AI 추천일</span>
                <span className="nowrap-num text-sm font-extrabold text-deep-800 dark:text-aqua-700">
                  {formatDateKr(recommendation.date)}
                </span>
                <span className="text-xs text-ink-sub">{recommendation.basis}</span>
                <button
                  type="button"
                  onClick={() => {
                    setNextManage(recommendation.date!);
                    setNextManageTime(undefined);
                  }}
                  className="touch-target ml-auto rounded-full bg-aqua-50 px-3 text-xs font-bold text-aqua-800 ring-1 ring-aqua-200 transition-colors hover:bg-aqua-100"
                >
                  추천일 적용
                </button>
              </div>
            )
          ) : (
            <p className="mt-1.5 text-[0.8125rem] leading-snug text-ink-sub">
              {recommendation.basis}
            </p>
          )}
        </div>
        {type === "visit" && (
          <div className="sm:col-span-2">
            <FieldLabel>
              {membershipId ? "추가 결제 금액 (원, 선택)" : "현장 결제 금액 (원, 선택)"}
            </FieldLabel>
            {/*
              쉼표 · 「원」 · 한글 읽기, 그리고 매장 가격표의 이 프로그램 1회
              가격을 칩으로 (D-61). 이용권으로 차감하는 날은 추가 결제라
              가격표 칩을 내밀지 않는다.
            */}
            <MoneyInput
              label={membershipId ? "추가 결제 금액" : "현장 결제 금액"}
              value={amount}
              onChange={setAmount}
              presets={
                membershipId
                  ? []
                  : products
                      .filter((p) => p.active && p.sessionCount === 1 && p.serviceName === programName && p.price > 0)
                      .slice(0, 3)
                      .map((p) => ({ label: p.name, amount: p.price }))
              }
            />
          </div>
        )}
      </div>

      {type === "visit" && (
        <ReactionFields
          value={reactionV}
          onChange={setReactionV}
          versions={reactionVersions}
          versionName={rx.versionName}
          collecting={rx.collecting}
        />
      )}

      <div>
        <FieldLabel>고객 반응 / 메모</FieldLabel>
        <textarea
          className={`${inputCls} min-h-20`}
          value={reaction}
          onChange={(e) => setReaction(e.target.value)}
          placeholder="이용 후 반응, 선호사항, 다음 방문 참고사항을 기록하세요"
        />
      </div>

      <FormActions error={error || undefined}>
        <Button variant="ghost" onClick={onCancel}>
          취소
        </Button>
        <Button onClick={submit} className="min-w-32 flex-1 sm:flex-none">
          {editing ? "수정 저장" : "기록 저장"}
        </Button>
      </FormActions>
    </div>
  );
}

/** 「방금 · 12분 전 · 3시간 전」 — 초안이 언제 적혔는지 */
function formatAgo(t: number): string {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return "방금";
  if (m < 60) return `${m}분 전`;
  return `${Math.round(m / 60)}시간 전`;
}
