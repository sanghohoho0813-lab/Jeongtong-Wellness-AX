"use client";

/**
 * 제품 연구 — 제조 버전 · 고객 반응 · 개선 제안 · 후속 업무
 * ==========================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 한 화면에서 순서대로 읽힌다.
 *   ① 무엇을 결정해야 하나   — 승인 대기 개선 제안 (근거 · 표본 · 누락 포함)
 *   ② 버전마다 반응이 어떤가  — 제조 버전 카드 (반응 · 재방문 · 바뀐 점)
 *   ③ 조건에 따라 다른가      — 제조조건별 반응
 *   ④ 관리 업무가 반응으로 이어졌나 — 기존 신청기술의 처리결과 ↔ 다음 방문 반응
 *   ⑤ 시험 기록 · 결정 기록
 *
 * 모든 숫자는 방문 기록에 붙은 반응에서 센다. 반응이 없으면 「없음」 이라고
 * 적고, 숫자를 만들어 채우지 않는다.
 */

import Link from "next/link";
import { useState } from "react";
import StaffBand, { BandLink, BandStat, bandPrimary } from "@/components/layout/StaffBand";
import AiReadyNote from "@/components/ui/AiReadyNote";
import { Fold } from "@/components/ui/Fold";
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  SectionTitle,
} from "@/components/ui";
import {
  ChartIcon,
  ChevronRightIcon,
  ClipboardIcon,
  FlaskIcon,
  PlusIcon,
  RefreshIcon,
  SparkIcon,
  UsersIcon,
} from "@/components/ui/icons";
import { useStore } from "@/lib/data/store";
import { useStaffLink } from "@/lib/supabase/StaffLink";
import { TASK_CATEGORY_LABELS } from "@/lib/types";
import { formatDateKr } from "@/lib/utils/date";
import { displayName } from "@/lib/utils/format";
import {
  MEANINGFUL_DIFF,
  MIN_SAMPLE,
  changeLine,
  conditionSummaries,
  diffVersions,
} from "@/lib/rnd/analysis";
import { REPEAT_MIN_COUNT, RECENT_DAYS } from "@/lib/rnd/suggest";
import { useRnd } from "@/lib/rnd/useRnd";
import {
  ProductVersion,
  RND_MODULE,
  RndTrial,
  TRIAL_OUTCOME_LABELS,
  VERSION_STATUS_LABELS,
} from "@/lib/rnd/types";
import FollowupList from "@/components/rnd/FollowupList";
/* AX 기술검증 2.0 · CASE 02 (2026-12-10) — 여덟 단계가 실제 기록으로 이어졌나 */
import RndFlow from "@/components/rnd/RndFlow";
import SuggestionCard from "@/components/rnd/SuggestionCard";
import TrialForm from "@/components/rnd/TrialForm";
import VersionForm from "@/components/rnd/VersionForm";
import { MiniStat, SampleLine, fmtMean, fmtPct, revisitText } from "@/components/rnd/parts";

function VersionCard({ v, rx }: { v: ProductVersion; rx: ReturnType<typeof useRnd> }) {
  const s = rx.statsById.get(v.id);
  const parent = v.parentVersionId ? rx.rnd.versions.find((x) => x.id === v.parentVersionId) : undefined;
  const changes = parent ? diffVersions(parent, v).map(changeLine) : [];
  return (
    <li data-version-card={v.label} className="rounded-card bg-card px-4 py-3.5 ring-1 ring-stone-line">
      <div className="flex flex-wrap items-center gap-2">
        <Link
          href={`/rnd/versions/${v.id}`}
          className="text-[1.0625rem] font-extrabold text-ink underline-offset-2 hover:underline"
        >
          {rx.versionName(v.id)}
        </Link>
        <Badge tone={v.status === "active" ? "positive" : v.status === "trial" ? "gold" : "gray"} dot>
          {VERSION_STATUS_LABELS[v.status]}
        </Badge>
        {v.madeAt && <span className="text-[0.8125rem] text-ink-sub">제조 {formatDateKr(v.madeAt)}</span>}
        <Link
          href={`/rnd/versions/${v.id}`}
          aria-label={`${rx.versionName(v.id)} 자세히`}
          className="press touch-target ml-auto flex items-center justify-center rounded-full text-ink-sub hover:bg-stone-bg-deep"
        >
          <ChevronRightIcon className="h-5 w-5" />
        </Link>
      </div>
      {parent && (
        <p className="mt-1 text-[0.8125rem] text-ink-sub">
          {parent.label} 개선판{v.purpose ? ` — ${v.purpose}` : ""}
        </p>
      )}
      {changes.length > 0 && (
        <p className="mt-1 text-[0.875rem] font-bold text-ink-soft">
          바뀐 점: {changes.slice(0, 3).join(" · ")}
          {changes.length > 3 && ` 외 ${changes.length - 3}건`}
        </p>
      )}
      {s && (
        <>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            <MiniStat label="만족도 평균" value={fmtMean(s.satisfactionMean)} sub={`5점 만점 · ${s.rated}건`} />
            <MiniStat label="온열감 「알맞음」" value={fmtPct(s.warmthRightShare)} sub={`${s.warmthRated}건 중`} />
            <MiniStat label="불편을 말한 방문" value={fmtPct(s.discomfortRate)} sub={`${s.discomfortVisits}/${s.withReaction}건`} />
            <MiniStat label="30일 안 재방문" value={s.revisit.eligible ? fmtPct(s.revisit.rate) : "—"} sub={revisitText(s)} />
          </div>
          <SampleLine stats={s} className="mt-2" />
        </>
      )}
      {parent && (
        <Link
          href={`/rnd/compare?a=${parent.id}&b=${v.id}`}
          className="tap-line mt-2 inline-flex items-center gap-1 text-[0.875rem] font-bold text-aqua-800 dark:text-aqua-400"
        >
          {parent.label} → {v.label} 전후 비교 보기
          <ChevronRightIcon className="h-4 w-4" />
        </Link>
      )}
    </li>
  );
}

function TrialRow({ t, rx, onEdit }: { t: RndTrial; rx: ReturnType<typeof useRnd>; onEdit: () => void }) {
  return (
    <li data-trial={t.outcome} className="rounded-btn bg-card px-3.5 py-3 ring-1 ring-stone-line">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-extrabold text-ink">{t.title}</span>
        <Badge tone={t.outcome === "adopted" ? "positive" : t.outcome === "dropped" ? "gray" : t.outcome === "hold" ? "warn" : "gold"} dot>
          {TRIAL_OUTCOME_LABELS[t.outcome]}
        </Badge>
        {t.fromSuggestionId && <Badge tone="outline">승인된 제안에서</Badge>}
        <Button size="sm" variant="ghost" className="ml-auto" onClick={onEdit}>
          결과 적기 · 고치기
        </Button>
      </div>
      <p className="mt-1 text-[0.8125rem] text-ink-sub">
        {rx.versionName(t.versionId)}
        {t.baselineVersionId && ` ↔ 기준 ${rx.versionName(t.baselineVersionId)}`} · 시작 {formatDateKr(t.startedAt)}
        {t.endedAt && ` · 끝 ${formatDateKr(t.endedAt)}`}
      </p>
      <p className="mt-1 text-[0.875rem] text-ink-soft">
        <b>목적</b> {t.purpose}
      </p>
      {t.conditions && (
        <p className="mt-0.5 text-[0.8125rem] text-ink-sub">
          <b>시험조건</b> {t.conditions}
        </p>
      )}
      {t.measurements.length > 0 && (
        <p className="mt-0.5 text-[0.8125rem] text-ink-sub">
          <b>잰 값</b>{" "}
          {t.measurements.map((m) => `${m.label} ${m.value ?? m.text ?? ""}${m.unit ?? ""}`).join(" · ")}
        </p>
      )}
      {t.result && (
        <p className="mt-0.5 text-[0.875rem] text-ink">
          <b>결과</b> {t.result}
        </p>
      )}
      {t.baselineVersionId && (
        <Link
          href={`/rnd/compare?a=${t.baselineVersionId}&b=${t.versionId}`}
          className="tap-line mt-1 inline-flex items-center gap-1 text-[0.8125rem] font-bold text-aqua-800 dark:text-aqua-400"
        >
          고객 반응 비교 보기 <ChevronRightIcon className="h-3.5 w-3.5" />
        </Link>
      )}
    </li>
  );
}

export default function RndPage() {
  const rx = useRnd();
  const { customers, privacyMode } = useStore();
  const { phase, rndServer } = useStaffLink();
  const [versionModal, setVersionModal] = useState(false);
  const [trialModal, setTrialModal] = useState<null | { trial?: RndTrial }>(null);

  const versions = [...rx.rnd.versions].sort(
    (a, b) => (b.madeAt ?? b.createdAt).localeCompare(a.madeAt ?? a.createdAt) || b.createdAt.localeCompare(a.createdAt),
  );
  const live = versions.filter((v) => v.status !== "retired");
  const retired = versions.filter((v) => v.status === "retired");
  const rows = rx.join.rows;
  const withReaction = rows.filter((r) => r.feedback && (r.feedback.satisfaction || r.feedback.warmth || r.feedback.discomforts.length)).length;
  const noVersion = rows.filter((r) => !r.versionId).length;
  const openFollowups = rx.rnd.followups.filter((f) => f.status === "open");
  const doneFollowups = rx.rnd.followups.filter((f) => f.status !== "open");
  const conds = conditionSummaries(rx.rnd.versions, rx.join, rx.asOf);
  const trials = [...rx.rnd.trials].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const ol = rx.outcomeLink;

  const headline =
    rx.rnd.versions.length === 0
      ? "먼저 지금 만드는 쑥뜸을 「v1」 로 등록해 주세요"
      : rx.openSuggestions.length > 0
        ? `승인을 기다리는 개선 제안 ${rx.openSuggestions.length}건`
        : withReaction === 0
          ? "방문 기록 때 고객 반응을 눌러 주시면 여기서 버전별로 모입니다"
          : `반응 기록 ${withReaction}건 — 지금 기준에 걸린 제안은 없습니다`;

  const serverLine =
    phase === "off" || phase === "signed_out" || phase === "checking"
      ? "이 기기에 저장 중 (서버 연결 안 됨)"
      : rndServer === "ok"
        ? "서버와 함께 저장됨"
        : rndServer === "not_ready"
          ? "서버에 제품 연구 표가 아직 없어 이 기기에만 저장 중 (supabase/rnd.sql 적용 필요)"
          : "서버 확인 중";

  return (
    <div className="flex flex-col card-gap" data-rnd-page>
      <StaffBand
        className="!mb-0"
        title="제품 연구"
        description="제조 버전마다 고객 반응(온열감 · 만족도 · 불편사항)을 모아 개선 전후를 비교합니다. 모든 숫자는 방문 기록에 적힌 반응에서 셉니다. 의학적 효과나 몸 상태는 판단하지 않습니다."
        meta={`${RND_MODULE.name} ${RND_MODULE.version}`}
        headline={headline}
        data={{ "rnd-band": "1" }}
        actions={
          <>
            <button type="button" className={bandPrimary} onClick={() => setVersionModal(true)} data-new-version>
              <PlusIcon className="h-4 w-4" />
              {rx.rnd.versions.length ? "새 버전 등록" : "v1 등록"}
            </button>
            <BandLink href="/rnd/compare" ghost>
              개선 전후 비교
            </BandLink>
            <BandLink href="/proof" ghost>
              기술 검증
            </BandLink>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <BandStat label="제조 버전" value={rx.rnd.versions.length} unit="개" sub={`사용 중 ${live.length}`} />
          <BandStat label="반응 기록" value={withReaction} unit="건" sub={`방문 ${rows.length}건 중`} />
          <BandStat label="승인 대기 제안" value={rx.openSuggestions.length} unit="건" accent={rx.openSuggestions.length > 0} />
          <BandStat label="대기 후속 업무" value={openFollowups.length} unit="건" />
        </div>
      </StaffBand>

      {rx.rnd.versions.length === 0 && (
        <Card dataTour="rnd-start">
          <SectionTitle icon={<FlaskIcon className="h-4 w-4" />} tone="aqua" eyebrow="처음 한 번">
            이렇게 시작합니다
          </SectionTitle>
          <ol className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ["지금 만드는 쑥뜸을 v1 로 등록", "원료 배합 · 규격 · 제조조건 · 제조일자 · 사진"],
              ["방문 기록 때 반응 누르기", "온열감 · 만족도 · 불편 — 누르기만 하면 됩니다"],
              ["고칠 점이 보이면 개선판(v2)", "앞 버전을 복사해 바꾼 칸만 고칩니다"],
              ["개선 전후 비교", "표본 수 · 기간 · 누락을 함께 보고 판단"],
            ].map(([t, d], i) => (
              <li key={t} className="rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line">
                <p className="text-[0.75rem] font-extrabold text-aqua-700">{i + 1}단계</p>
                <p className="font-extrabold text-ink">{t}</p>
                <p className="text-[0.8125rem] text-ink-sub">{d}</p>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex justify-end">
            <Button onClick={() => setVersionModal(true)}>
              <PlusIcon className="h-4 w-4" /> v1 등록하기
            </Button>
          </div>
        </Card>
      )}

      {/* 여덟 단계 — 버전이 하나라도 있을 때 (없으면 위 「이렇게 시작합니다」 가 그 자리) */}
      {rx.rnd.versions.length > 0 && (
        <Card id="flow">
          <SectionTitle
            icon={<RefreshIcon className="h-4 w-4" />}
            tone="teal"
            eyebrow="제조 → 반응 → 개선 → 비교"
            hint="단계마다 숫자는 저장된 기록을 센 값입니다. 사람이 처리할 일이 남은 단계는 금색, 아직 기록이 없는 단계는 회색입니다. 누르면 그 기록으로 갑니다."
          >
            개선이 실제 기록으로 이어졌나
          </SectionTitle>
          <RndFlow rx={rx} />
        </Card>
      )}

      {/* ① 승인 대기 개선 제안 */}
      <Card id="rnd-suggestions">
        <SectionTitle
          icon={<SparkIcon className="h-4 w-4" />}
          tone="gold"
          eyebrow="담당자 승인 후 반영"
          hint={`제안은 최근 ${RECENT_DAYS}일 반응에서 같은 불편이 ${REPEAT_MIN_COUNT}건 이상이거나, 개선 전후 만족도 차이가 ${MEANINGFUL_DIFF}점 이상(각 ${MIN_SAMPLE}건 이상)일 때 나옵니다. 승인해야 시험 기록 · 후속 업무가 생깁니다.`}
          action={<AiReadyNote subject="rnd" />}
        >
          개선 제안
        </SectionTitle>
        {rx.openSuggestions.length === 0 ? (
          <p className="text-[0.875rem] text-ink-sub" data-no-suggestions>
            지금 기준에 걸린 제안이 없습니다. 반응 기록이 쌓이면 규칙이 다시 봅니다 — 숫자가 모자라면 제안을 만들지 않습니다.
          </p>
        ) : (
          <div className="space-y-3">
            {rx.openSuggestions.map((s) => (
              <SuggestionCard key={s.id} s={s} rx={rx} />
            ))}
          </div>
        )}
      </Card>

      {/* ② 제조 버전 */}
      <Card id="rnd-versions">
        <SectionTitle
          icon={<ClipboardIcon className="h-4 w-4" />}
          tone="aqua"
          hint="버전을 누르면 원료 배합 · 규격 · 제조조건 · 사진 · 변경 이력을 볼 수 있습니다. 사용을 마친 버전도 지우지 않고 남깁니다."
          action={
            <Button size="sm" variant="secondary" onClick={() => setVersionModal(true)}>
              <PlusIcon className="h-4 w-4" /> 새 버전
            </Button>
          }
        >
          제조 버전별 고객 반응
        </SectionTitle>
        {live.length === 0 && retired.length === 0 ? (
          <EmptyState title="등록된 제조 버전이 없습니다" description="지금 만드는 쑥뜸을 v1 로 등록하면 방문 기록 창에서 고를 수 있습니다." />
        ) : (
          <ul className="space-y-3">
            {live.map((v) => (
              <VersionCard key={v.id} v={v} rx={rx} />
            ))}
          </ul>
        )}
        {retired.length > 0 && (
          <Fold id="rnd-retired" title="사용 종료 버전" hint="기록은 남아 있고, 방문 기록 창의 선택지에서만 빠집니다." badge={`${retired.length}개`} variant="plain" className="mt-3">
            <ul className="space-y-3">
              {retired.map((v) => (
                <VersionCard key={v.id} v={v} rx={rx} />
              ))}
            </ul>
          </Fold>
        )}
      </Card>

      {/* ③ 제조조건별 반응 */}
      <Card id="rnd-conditions">
        <SectionTitle
          icon={<ChartIcon className="h-4 w-4" />}
          tone="violet"
          hint={`숫자로 적힌 원료 양 · 규격 · 제조조건이 버전마다 다를 때, 같은 값끼리 묶어 만족도를 비교합니다. 묶음마다 만족도 기록 ${MIN_SAMPLE}건 이상일 때만 차이를 셉니다.`}
        >
          제조조건별 반응 차이
        </SectionTitle>
        {conds.length === 0 ? (
          <p className="text-[0.875rem] text-ink-sub">
            비교할 조건이 아직 없습니다 — 같은 이름의 조건(예: 발효 기간)이 두 버전 이상에서 다른 숫자로 적혀야 묶을 수 있습니다.
          </p>
        ) : (
          <ul className="space-y-3">
            {conds.map((c) => (
              <li key={`${c.group}-${c.label}`} data-condition={c.label} className="rounded-btn bg-card-soft px-3.5 py-3 ring-1 ring-stone-line">
                <p className="font-extrabold text-ink">
                  {c.group} 「{c.label}」
                  {c.spread !== undefined && (
                    <span className={`ml-2 text-[0.8125rem] ${c.spread >= MEANINGFUL_DIFF ? "text-gold-deep" : "text-ink-sub"}`}>
                      만족도 차이 {c.spread.toFixed(1)}점{c.spread >= MEANINGFUL_DIFF ? " · 기준 이상" : " · 기준 미만"}
                    </span>
                  )}
                </p>
                <ul className="mt-1.5 space-y-1 text-[0.875rem]">
                  {c.groups.map((g) => (
                    <li key={g.value} className="flex flex-wrap gap-x-2">
                      <b className="nowrap-num tabular text-ink">
                        {g.value}
                        {g.unit ?? ""}
                      </b>
                      <span className="text-ink-sub">
                        ({g.versionIds.map((id) => rx.rnd.versions.find((v) => v.id === id)?.label).join("·")})
                      </span>
                      <span className="text-ink-soft">
                        {g.stats.sufficient
                          ? `만족도 ${fmtMean(g.stats.satisfactionMean)} · 불편 ${fmtPct(g.stats.discomfortRate)} · 표본 ${g.stats.rated}건`
                          : `표본 ${g.stats.rated}건 — 판단 보류`}
                      </span>
                    </li>
                  ))}
                </ul>
                {c.confounded && (
                  <p className="mt-1.5 text-[0.8125rem] font-bold text-warn-text">
                    ⚠ 이 버전들 사이에 다른 조건도 함께 바뀌어, 이 조건 하나 때문이라고 단정할 수 없습니다.
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ④ 고객관리 ↔ 제품 반응 (기존 신청기술 연결) */}
      <Card id="rnd-link">
        <SectionTitle
          icon={<RefreshIcon className="h-4 w-4" />}
          tone="sky"
          eyebrow="기존 관리 업무와 연결"
          hint="「챙길 고객」 에서 처리완료한 관리 업무(기존 기술이 만든 것) 뒤 60일 안의 첫 방문과, 그 방문에 적힌 제품 반응을 잇습니다. 업무 규칙은 바꾸지 않고 결과만 이어 봅니다."
        >
          관리 업무 → 다음 방문 → 반응
        </SectionTitle>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" data-outcome-link>
          <MiniStat label="처리완료한 관리 업무" value={ol.handled} />
          <MiniStat label="60일 안에 다시 오심" value={ol.revisited} />
          <MiniStat label="그 방문에 반응 기록" value={ol.withReaction} />
          <MiniStat label="그 방문 만족도 평균" value={fmtMean(ol.satisfactionMean)} sub={ol.withReaction ? `${ol.withReaction}건` : "기록 없음"} />
        </div>
        {ol.rows.filter((r) => r.nextVisitId).length > 0 && (
          <ul className="mt-3 divide-y divide-stone-line rounded-btn ring-1 ring-stone-line">
            {ol.rows
              .filter((r) => r.nextVisitId)
              .slice(0, 8)
              .map((r) => {
                const c = customers.find((x) => x.id === r.customerId);
                return (
                  <li key={r.taskId} className="flex flex-wrap gap-x-3 gap-y-0.5 px-3 py-2 text-[0.8125rem]">
                    {c ? (
                      <Link href={`/customers/${c.id}`} className="font-bold text-aqua-800 hover:underline dark:text-aqua-400">
                        {displayName(c.name, privacyMode)}
                      </Link>
                    ) : (
                      <span className="text-ink-sub">고객 정보 없음</span>
                    )}
                    <span className="text-ink-sub">{TASK_CATEGORY_LABELS[r.category] ?? r.category} 처리 {formatDateKr(r.doneAt)}</span>
                    <span className="text-ink-soft">→ {r.daysToVisit}일 뒤 방문</span>
                    <span className="text-ink-soft">
                      → {r.satisfaction ? `만족도 ${r.satisfaction}` : "반응 기록 없음"}
                      {r.versionId ? ` · ${rx.versionName(r.versionId)}` : ""}
                    </span>
                  </li>
                );
              })}
          </ul>
        )}

        <div className="mt-5" id="rnd-followups">
          <p className="mb-2 flex items-center gap-2 text-[0.9375rem] font-extrabold text-ink">
            <UsersIcon className="h-4 w-4 text-sky-600" />
            제품 반응 후속 업무
            <Badge tone={openFollowups.length ? "gold" : "gray"}>대기 {openFollowups.length}건</Badge>
          </p>
          <FollowupList
            rx={rx}
            items={openFollowups}
            empty="대기 중인 후속 업무가 없습니다. 「고객 후속 확인」 제안을 승인하면 여기에 생기고, 그 고객 상세에도 함께 보입니다."
          />
          {doneFollowups.length > 0 && (
            <Fold id="rnd-followups-done" title="처리한 후속 업무 · 그 뒤 반응" hint="처리완료 뒤 첫 방문의 반응이 줄마다 이어집니다." badge={`${doneFollowups.length}건`} variant="plain" className="mt-3">
              <FollowupList rx={rx} items={doneFollowups} />
            </Fold>
          )}
        </div>
      </Card>

      {/* ⑤ 시험 기록 */}
      <Card id="rnd-trials">
        <SectionTitle
          icon={<FlaskIcon className="h-4 w-4" />}
          tone="emerald"
          hint="개선 목적 · 시험조건 · 직접 잰 값 · 결과를 남깁니다. 승인한 제안은 시험 기록이 자동으로 하나 생깁니다."
          action={
            <Button size="sm" variant="secondary" onClick={() => setTrialModal({})} disabled={rx.rnd.versions.length === 0}>
              <PlusIcon className="h-4 w-4" /> 시험 기록
            </Button>
          }
        >
          시험 기록
        </SectionTitle>
        {trials.length === 0 ? (
          <p className="text-[0.875rem] text-ink-sub">아직 시험 기록이 없습니다.</p>
        ) : (
          <ul className="space-y-2">
            {trials.map((t) => (
              <TrialRow key={t.id} t={t} rx={rx} onEdit={() => setTrialModal({ trial: t })} />
            ))}
          </ul>
        )}
      </Card>

      {rx.decided.length > 0 && (
        <Fold id="rnd-decisions" title="결정 기록" hint="승인 · 보류한 제안 — 결정 당시의 근거 그대로 남깁니다." badge={`${rx.decided.length}건`} variant="plain">
          <div className="space-y-3">
            {rx.decided.map((d) => (
              <SuggestionCard key={d.suggestionId} s={d.snapshot} rx={rx} decision={d} />
            ))}
          </div>
        </Fold>
      )}

      <p className="px-1 text-[0.8125rem] leading-relaxed text-ink-sub" data-rnd-quality>
        자료 상태 — 방문 {rows.length}건 중 반응 없음 {rows.length - withReaction}건 · 사용 제품 모름 {noVersion}건
        {rx.join.orphanFeedback > 0 && ` · 지워진 방문에 붙었던 반응 ${rx.join.orphanFeedback}건(계산 제외)`}
        {rx.join.unknownVersion > 0 && ` · 없는 버전을 가리킨 반응 ${rx.join.unknownVersion}건(「모름」 처리)`}
        {rx.join.futureVisits > 0 && ` · 오늘 뒤 날짜 방문 ${rx.join.futureVisits}건(계산 제외)`} · {serverLine}
      </p>

      <Modal open={versionModal} onClose={() => setVersionModal(false)} title={rx.rnd.versions.length ? "새 제조 버전 등록" : "v1 등록"} wide>
        {versionModal && (
          <VersionForm rx={rx} mode="new" onDone={() => setVersionModal(false)} onCancel={() => setVersionModal(false)} />
        )}
      </Modal>
      <Modal open={!!trialModal} onClose={() => setTrialModal(null)} title={trialModal?.trial ? "시험 기록 고치기" : "시험 기록 남기기"} wide>
        {trialModal && (
          <TrialForm rx={rx} trial={trialModal.trial} onDone={() => setTrialModal(null)} onCancel={() => setTrialModal(null)} />
        )}
      </Modal>
    </div>
  );
}
