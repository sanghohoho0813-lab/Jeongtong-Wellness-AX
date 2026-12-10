"use client";

/**
 * 개선 전후 비교 — 두 버전의 고객 반응을 같은 잣대로
 * ================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 판정 한 줄보다 **판정을 못 하는 이유**가 먼저 보여야 한다. 표본이 모자라면
 * 「판단 보류」 라고 크게 쓰고, 두 버전의 표본 수 · 기간 · 누락을 나란히
 * 둔다. 평균만 비교하면 손님 구성이 달라서 생긴 차이를 제품 덕으로 읽기
 * 쉬우므로, 두 버전을 모두 써 보신 분만 따로 모은 「같은 고객 전후」 를
 * 함께 보인다. 근거 방문은 한 줄씩 열어 볼 수 있고 CSV 로 받을 수 있다.
 */

import Link from "next/link";
import { ReactNode, useEffect, useMemo, useState } from "react";
import StaffBand from "@/components/layout/StaffBand";
import AiReadyNote from "@/components/ui/AiReadyNote";
import ChoiceChips from "@/components/ui/ChoiceChips";
import { Badge, Button, Card, EmptyState, SectionTitle } from "@/components/ui";
import { ChartIcon, ChevronLeftIcon, DownloadIcon, UsersIcon } from "@/components/ui/icons";
import { useStore } from "@/lib/data/store";
import { formatDateKr } from "@/lib/utils/date";
import { displayName } from "@/lib/utils/format";
import { downloadFile, toCsv } from "@/lib/utils/export";
import {
  MEANINGFUL_DIFF,
  MEANINGFUL_RATE_DIFF,
  MIN_SAMPLE,
  REVISIT_WINDOW_DAYS,
  VERDICT_LABELS,
  changeLine,
  compareStats,
  diffVersions,
  sameCustomerPairs,
} from "@/lib/rnd/analysis";
import { useRnd } from "@/lib/rnd/useRnd";
import { DISCOMFORT_LABELS, RND_MODULE } from "@/lib/rnd/types";
/* AX 기술검증 2.0 · CASE 03 (2026-12-10) — 바꾼 것 → 잣대 → 결과 → 이어진 업무 */
import CompareSteps from "@/components/rnd/CompareSteps";
import {
  DiscomfortList,
  DistRows,
  EvidenceList,
  SampleLine,
  fmtMean,
  fmtPct,
  fmtSigned,
  fmtSignedPt,
  periodText,
  revisitText,
} from "@/components/rnd/parts";

/** 기간 — 좁은 칸에서 날짜 가운데가 끊기지 않게 시작 · 끝을 따로 묶는다 */
function Period({ from, to }: { from?: string; to?: string }) {
  const t = periodText(from, to);
  const [a, b] = t.split(" ~ ");
  return b ? (
    <>
      <span className="nowrap-num">{a}</span> <span className="nowrap-num">~ {b}</span>
    </>
  ) : (
    <span className="nowrap-num">{a}</span>
  );
}

const VERDICT_TONE = {
  insufficient: "warn",
  similar: "gray",
  better: "positive",
  worse: "danger",
  mixed: "violet",
} as const;

export default function ComparePage() {
  const rx = useRnd();
  const { customers, privacyMode } = useStore();
  const versions = useMemo(
    () => [...rx.rnd.versions].sort((x, y) => x.createdAt.localeCompare(y.createdAt)),
    [rx.rnd.versions],
  );

  /* 주소의 ?a=&b= — 정적 화면이라 훅 대신 마운트 뒤에 읽는다 (고객 목록과 같은 방식) */
  const [a, setA] = useState("");
  const [b, setB] = useState("");
  const [showEvidence, setShowEvidence] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const qa = q.get("a") ?? "";
    const qb = q.get("b") ?? "";
    if (qa || qb) {
      setA(qa);
      setB(qb);
      return;
    }
    // 고르지 않았으면 가장 최근 개선판과 그 앞 버전
    const last = [...versions].reverse().find((v) => v.parentVersionId);
    if (last) {
      setA(last.parentVersionId!);
      setB(last.id);
    } else if (versions.length >= 2) {
      setA(versions[versions.length - 2].id);
      setB(versions[versions.length - 1].id);
    }
  }, [versions]);
  useEffect(() => {
    if (!a && !b) return;
    const url = `${window.location.pathname}?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}`;
    window.history.replaceState(null, "", url);
  }, [a, b]);

  const va = versions.find((v) => v.id === a);
  const vb = versions.find((v) => v.id === b);
  const sa = va ? rx.statsById.get(va.id) : undefined;
  const sb = vb ? rx.statsById.get(vb.id) : undefined;
  const cmp = sa && sb && va!.id !== vb!.id ? compareStats(sa, sb) : undefined;
  const pairs = va && vb ? sameCustomerPairs(rx.join.rows, va.id, vb.id) : undefined;
  const changes = va && vb ? diffVersions(va, vb).map(changeLine) : [];

  const options = versions.map((v) => ({ value: v.id, label: rx.versionName(v.id) }));

  const exportCsv = () => {
    if (!va || !vb || !sa || !sb) return;
    const ids = new Set([...sa.visitIds, ...sb.visitIds]);
    const rows = rx.join.rows
      .filter((r) => ids.has(r.visit.id))
      .map((r) => {
        const f = r.feedback;
        return [
          r.date,
          r.visit.id,
          r.customerId,
          rx.versionName(r.versionId),
          r.versionId === va.id ? "개선 전" : "개선 후",
          f?.warmth ?? "",
          f?.satisfaction ?? "",
          (f?.discomforts ?? []).map((d) => DISCOMFORT_LABELS[d]).join("|"),
          f?.comment ?? "",
          f?.satisfaction === undefined ? "만족도 누락" : "",
        ];
      });
    const csv = toCsv(
      ["방문일", "방문ID", "고객ID", "버전", "구분", "온열감(1-5)", "만족도(1-5)", "불편사항", "고객 의견", "누락"],
      rows,
    );
    const head = [
      `# ${RND_MODULE.name} ${RND_MODULE.version} — 개선 전후 비교 근거`,
      `# 개선 전 ${rx.versionName(va.id)} / 개선 후 ${rx.versionName(vb.id)} / 기준일 ${rx.asOf}`,
      `# 판정 ${cmp ? VERDICT_LABELS[cmp.verdict] : "-"} (기준: 각 ${MIN_SAMPLE}건 이상, 만족도 ${MEANINGFUL_DIFF}점 또는 불편 ${Math.round(MEANINGFUL_RATE_DIFF * 100)}%p 이상 차이)`,
      `# 고객 이름은 넣지 않았습니다 (고객ID 로 고객 상세에서 확인)`,
    ].join("\n");
    // toCsv 는 맨 앞에 BOM 을 붙인다 — 머리 설명 줄을 앞에 두므로 BOM 을 맨 앞으로 옮긴다
    downloadFile(
      `제품연구_비교_${va.label}_${vb.label}_${rx.asOf}.csv`,
      `\uFEFF${head}\r\n${csv.replace(/^\uFEFF/, "")}`,
      "text/csv;charset=utf-8",
    );
  };

  return (
    <div className="flex flex-col card-gap" data-rnd-compare>
      <Link href="/rnd" className="tap-line inline-flex w-fit items-center gap-1 text-[0.875rem] font-bold text-ink-sub hover:text-ink">
        <ChevronLeftIcon className="h-4 w-4" /> 제품 연구
      </Link>
      <StaffBand
        className="!mb-0"
        title="개선 전후 비교"
        description={`두 버전을 쓴 방문에 적힌 반응을 같은 잣대로 비교합니다. 판정은 두 버전 모두 만족도 기록 ${MIN_SAMPLE}건 이상일 때만 하고, 만족도 평균 ${MEANINGFUL_DIFF}점 또는 불편 비율 ${Math.round(MEANINGFUL_RATE_DIFF * 100)}%p 이상 차이를 「차이 있음」 으로 봅니다. 재방문율은 버전 말고도 이유가 많아 참고로만 보입니다.`}
        meta={`기준일 ${formatDateKr(rx.asOf)}`}
        headline={
          cmp ? (
            <span data-verdict={cmp.verdict}>{VERDICT_LABELS[cmp.verdict]}</span>
          ) : versions.length < 2 ? (
            "비교하려면 제조 버전이 둘 이상 있어야 합니다"
          ) : (
            "비교할 두 버전을 골라 주세요"
          )
        }
      >
        {cmp && (
          <ul className="space-y-1">
            {cmp.reasons.map((r) => (
              <li key={r} className="flex items-start gap-2">
                <span className="mt-[0.5rem] h-1.5 w-1.5 shrink-0 rounded-full bg-aqua-300" />
                <span className="min-w-0 text-[0.9375rem] leading-relaxed text-deep-sub">{r}</span>
              </li>
            ))}
          </ul>
        )}
      </StaffBand>

      {versions.length < 2 ? (
        <Card>
          <EmptyState
            title="비교할 버전이 아직 하나뿐입니다"
            description="버전 상세에서 「개선판 만들기」 를 누르면 앞 버전을 복사해 바꾼 칸만 고칠 수 있습니다."
            action={
              <Link href="/rnd" className="font-bold text-aqua-800 underline">
                제품 연구로
              </Link>
            }
          />
        </Card>
      ) : (
        <>
          <Card>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <p className="mb-1.5 text-sm font-bold text-ink-soft">개선 전 (기준)</p>
                <ChoiceChips label="개선 전 버전" dataField="cmp-a" value={a} maxChips={12} options={options} onChange={setA} />
              </div>
              <div>
                <p className="mb-1.5 text-sm font-bold text-ink-soft">개선 후</p>
                <ChoiceChips label="개선 후 버전" dataField="cmp-b" value={b} maxChips={12} options={options} onChange={setB} />
              </div>
            </div>
            {va && vb && va.id === vb.id && (
              <p role="alert" className="mt-2 text-[0.875rem] font-bold text-warn-text">
                같은 버전을 골랐습니다 — 서로 다른 두 버전을 골라 주세요.
              </p>
            )}
            {changes.length > 0 && (
              <p className="mt-3 text-[0.875rem] text-ink-soft" data-cmp-changes>
                <b>바뀐 것</b> {changes.join(" · ")}
                {changes.length > 1 && (
                  <span className="mt-0.5 block text-[0.8125rem] font-bold text-warn-text">
                    ⚠ 여러 조건이 함께 바뀌어, 차이가 있어도 어느 조건 때문인지는 이 비교만으로 알 수 없습니다.
                  </span>
                )}
              </p>
            )}
          </Card>

          {cmp && va && vb && sa && sb && (
            <>
              <CompareSteps rx={rx} va={va} vb={vb} sa={sa} sb={sb} cmp={cmp} />
              <Card id="cmp-table">
                <SectionTitle
                  icon={<ChartIcon className="h-4 w-4" />}
                  tone="violet"
                  action={
                    <span className="flex items-center gap-2">
                      <Badge tone={VERDICT_TONE[cmp.verdict]} dot>
                        {VERDICT_LABELS[cmp.verdict]}
                      </Badge>
                      <AiReadyNote subject="rnd" />
                    </span>
                  }
                >
                  나란히 보기
                </SectionTitle>
                {/*
                  표(table)로 그렸더니 폰에서 넷째 칸이 화면 밖으로 밀려 옆으로 밀어야
                  보였다. 항목 이름을 위에 두고 그 아래 「전 · 후 · 차이」 세 칸을
                  나란히 — 폭이 좁아도 세 값이 한 눈에 들어온다.
                */}
                <dl data-cmp-table className="divide-y divide-stone-line rounded-btn ring-1 ring-stone-line">
                  <div className="grid grid-cols-3 gap-2 bg-card-soft px-3 py-2 text-[0.75rem] font-bold text-ink-sub sm:grid-cols-[12rem_1fr_1fr_1fr]">
                    <span className="hidden sm:block">항목</span>
                    <span className="truncate">전 · {va.label}</span>
                    <span className="truncate">후 · {vb.label}</span>
                    <span>차이 (후 − 전)</span>
                  </div>
                  {(
                    [
                    ["측정 기간", <Period key="a" from={sa.from} to={sa.to} />, <Period key="b" from={sb.from} to={sb.to} />, ""],
                    ["방문 · 고객", `${sa.visits}건 · ${sa.customers}명`, `${sb.visits}건 · ${sb.customers}명`, ""],
                    ["만족도 기록 (표본)", `${sa.rated}건`, `${sb.rated}건`, sa.sufficient && sb.sufficient ? "판정 가능" : `각 ${MIN_SAMPLE}건부터`],
                    ["만족도 누락", `${sa.missing.satisfaction}건`, `${sb.missing.satisfaction}건`, ""],
                    ["만족도 평균 (5점)", fmtMean(sa.satisfactionMean), fmtMean(sb.satisfactionMean), fmtSigned(cmp.satisfactionDiff)],
                    ["불편을 말한 방문", fmtPct(sa.discomfortRate), fmtPct(sb.discomfortRate), fmtSignedPt(cmp.discomfortRateDiff)],
                    ["온열감 「알맞음」", fmtPct(sa.warmthRightShare), fmtPct(sb.warmthRightShare), fmtSignedPt(cmp.warmthRightDiff)],
                    [`${REVISIT_WINDOW_DAYS}일 안 재방문 (참고)`, revisitText(sa), revisitText(sb), fmtSignedPt(cmp.revisitDiff)],
                    ] as Array<[string, ReactNode, ReactNode, string]>
                  ).map(([k, x, y, d]) => (
                    <div key={k} className="grid grid-cols-3 gap-x-2 gap-y-0.5 px-3 py-2 text-[0.9375rem] sm:grid-cols-[12rem_1fr_1fr_1fr]">
                      <dt className="col-span-3 text-[0.8125rem] font-bold text-ink-soft sm:col-span-1 sm:text-[0.9375rem]">{k}</dt>
                      <dd className="tabular min-w-0 break-keep text-ink">{x}</dd>
                      <dd className="tabular min-w-0 break-keep text-ink">{y}</dd>
                      <dd className="tabular min-w-0 font-bold text-ink">{d || "—"}</dd>
                    </div>
                  ))}
                </dl>
                <p className="mt-2 text-[0.8125rem] text-ink-sub">
                  재방문 「판정 전」 은 방문 뒤 {REVISIT_WINDOW_DAYS}일이 아직 안 지나 다시 오실지 모르는 방문입니다 — 계산에서 빼고 따로 셉니다.
                </p>
              </Card>

              <div className="grid gap-4 lg:grid-cols-2">
                {[
                  [va, sa, "개선 전"],
                  [vb, sb, "개선 후"],
                ].map(([v, s, tag]) => {
                  const vv = v as typeof va;
                  const ss = s as typeof sa;
                  return (
                    <Card key={vv.id}>
                      <p className="eyebrow">{tag as string}</p>
                      <p className="text-[1.0625rem] font-extrabold text-ink">{rx.versionName(vv.id)}</p>
                      <SampleLine stats={ss} className="mt-1" />
                      <div className="mt-3 space-y-4">
                        <DistRows dist={ss.satisfactionDist} kind="satisfaction" title="만족도" />
                        <DistRows dist={ss.warmthDist} kind="warmth" title="온열감" />
                        <div>
                          <p className="mb-1.5 text-[0.8125rem] font-bold text-ink-soft">불편사항</p>
                          <DiscomfortList stats={ss} />
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              <Card id="cmp-pairs">
                <SectionTitle
                  icon={<UsersIcon className="h-4 w-4" />}
                  tone="sky"
                  hint={`두 버전을 모두 써 보신 분만 모아, 그분 안에서 만족도 평균을 비교합니다. 차이 ${MEANINGFUL_DIFF}점 미만은 「같음」 으로 셉니다.`}
                >
                  같은 고객의 전후
                </SectionTitle>
                {!pairs || pairs.pairs.length === 0 ? (
                  <p className="text-[0.875rem] text-ink-sub" data-pairs="0">
                    두 버전을 모두 써 보신 고객(만족도 기록 기준)이 아직 없습니다.
                  </p>
                ) : (
                  <>
                    <p className="text-[0.9375rem] text-ink" data-pairs={pairs.pairs.length}>
                      <b>{pairs.pairs.length}명</b> — 좋아짐 <b className="text-positive-text">{pairs.improved}</b> · 같음{" "}
                      <b>{pairs.same}</b> · 나빠짐 <b className="text-danger-text">{pairs.worse}</b>
                      {pairs.meanDiff !== undefined && <> · 평균 변화 {fmtSigned(pairs.meanDiff)}점</>}
                    </p>
                    <ul className="mt-2 divide-y divide-stone-line rounded-btn ring-1 ring-stone-line">
                      {pairs.pairs.map((p) => {
                        const c = customers.find((x) => x.id === p.customerId);
                        return (
                          <li key={p.customerId} className="flex flex-wrap items-baseline gap-x-3 px-3 py-2 text-[0.875rem]">
                            {c ? (
                              <Link href={`/customers/${c.id}`} className="font-bold text-aqua-800 hover:underline dark:text-aqua-400">
                                {displayName(c.name, privacyMode)}
                              </Link>
                            ) : (
                              <span className="text-ink-sub">고객 정보 없음</span>
                            )}
                            <span className="nowrap-num tabular text-ink-soft">
                              {p.aMean.toFixed(1)}({p.aN}건) → {p.bMean.toFixed(1)}({p.bN}건)
                            </span>
                            <span
                              className={`nowrap-num tabular font-bold ${
                                p.diff >= MEANINGFUL_DIFF ? "text-positive-text" : p.diff <= -MEANINGFUL_DIFF ? "text-danger-text" : "text-ink-sub"
                              }`}
                            >
                              {fmtSigned(p.diff)}
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  </>
                )}
              </Card>

              <Card id="cmp-evidence">
                <SectionTitle
                  icon={<DownloadIcon className="h-4 w-4" />}
                  tone="gray"
                  action={
                    <Button size="sm" variant="secondary" onClick={exportCsv}>
                      <DownloadIcon className="h-4 w-4" /> 근거 CSV
                    </Button>
                  }
                >
                  비교 근거 기록
                </SectionTitle>
                <p className="text-[0.875rem] text-ink-soft">
                  이 비교에 쓴 방문 {sa.visits + sb.visits}건 (개선 전 {sa.visits} · 개선 후 {sb.visits}). 누락도 그대로 들어 있습니다.
                </p>
                <button
                  type="button"
                  aria-expanded={showEvidence}
                  onClick={() => setShowEvidence((x) => !x)}
                  className="tap-line mt-1 text-[0.875rem] font-bold text-aqua-800 underline dark:text-aqua-400"
                  data-cmp-evidence-toggle
                >
                  {showEvidence ? "접기" : "한 줄씩 보기"}
                </button>
                {showEvidence && (
                  <div className="mt-2">
                    <EvidenceList rx={rx} visitIds={[...sa.visitIds, ...sb.visitIds]} limit={200} />
                  </div>
                )}
              </Card>
            </>
          )}
        </>
      )}
    </div>
  );
}
