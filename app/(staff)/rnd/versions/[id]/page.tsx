"use client";

/**
 * 제조 버전 한 개 — 배합 · 규격 · 조건 · 방법 · 사진 · 반응 · 시험 · 변경 이력
 * ===========================================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 맨 위에 「앞 버전에서 바뀐 점」 을 둔다. 버전을 열어 보는 이유의 대부분이
 * 「이번에 뭘 바꿨더라」 이기 때문이다. 기록은 지우지 않는다 — 사용을 마치면
 * 「사용 종료」 로 바꾸고, 고친 내용은 변경 이력에 쌓인다.
 */

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import StaffBand, { BandLink, BandStat, bandGhost, bandPrimary } from "@/components/layout/StaffBand";
import { Badge, Card, EmptyState, Modal, SectionTitle } from "@/components/ui";
import { BookIcon, ChartIcon, ChevronLeftIcon, ClipboardIcon, FlaskIcon, UsersIcon } from "@/components/ui/icons";
import { useStore } from "@/lib/data/store";
import { formatDateKr, formatDateTimeKr } from "@/lib/utils/date";
import { changeLine, diffVersions, paramText } from "@/lib/rnd/analysis";
import { useRnd } from "@/lib/rnd/useRnd";
import { RndParam, TRIAL_OUTCOME_LABELS, VERSION_STATUS_LABELS } from "@/lib/rnd/types";
import VersionForm from "@/components/rnd/VersionForm";
import TrialForm from "@/components/rnd/TrialForm";
import {
  DiscomfortList,
  DistRows,
  EvidenceList,
  MiniStat,
  SampleLine,
  fmtMean,
  fmtPct,
  revisitText,
} from "@/components/rnd/parts";

function ParamTable({ title, rows }: { title: string; rows: RndParam[] }) {
  return (
    <div>
      <p className="eyebrow">{title}</p>
      {rows.length === 0 ? (
        <p className="mt-1 text-[0.875rem] text-ink-sub">적힌 것 없음</p>
      ) : (
        <dl className="mt-1 divide-y divide-stone-line rounded-btn ring-1 ring-stone-line">
          {rows.map((p) => (
            <div key={p.label} className="flex items-baseline justify-between gap-3 px-3 py-2 text-[0.9375rem]">
              <dt className="text-ink-soft">{p.label}</dt>
              <dd className="nowrap-num tabular font-extrabold text-ink">{paramText(p) ?? "—"}</dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

export default function VersionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const rx = useRnd();
  const router = useRouter();
  const { staff } = useStore();
  const [modal, setModal] = useState<null | "edit" | "improve" | "trial">(null);
  const v = rx.rnd.versions.find((x) => x.id === id);

  if (!v) {
    return (
      <Card>
        <EmptyState
          title="이 제조 버전을 찾을 수 없습니다"
          description="다른 기기에서 아직 넘어오지 않았거나 주소가 잘못되었습니다."
          action={
            <Link href="/rnd" className="font-bold text-aqua-800 underline">
              제품 연구로 돌아가기
            </Link>
          }
        />
      </Card>
    );
  }

  const s = rx.statsById.get(v.id)!;
  const parent = v.parentVersionId ? rx.rnd.versions.find((x) => x.id === v.parentVersionId) : undefined;
  const children = rx.rnd.versions.filter((x) => x.parentVersionId === v.id);
  const changes = parent ? diffVersions(parent, v) : [];
  const trials = rx.rnd.trials.filter((t) => t.versionId === v.id || t.baselineVersionId === v.id);
  const staffName = (sid?: string) => staff.find((x) => x.id === sid)?.name;
  const close = () => setModal(null);

  return (
    <div className="flex flex-col card-gap" data-version-detail={v.label}>
      <Link href="/rnd" className="tap-line inline-flex w-fit items-center gap-1 text-[0.875rem] font-bold text-ink-sub hover:text-ink">
        <ChevronLeftIcon className="h-4 w-4" /> 제품 연구
      </Link>
      <StaffBand
        className="!mb-0"
        title={rx.versionName(v.id)}
        description="이 버전의 제조 기록과, 이 버전을 쓴 방문에 적힌 고객 반응입니다."
        meta={[VERSION_STATUS_LABELS[v.status], v.madeAt && `제조 ${formatDateKr(v.madeAt)}`, v.batchCode && `제조번호 ${v.batchCode}`]
          .filter(Boolean)
          .join(" · ")}
        headline={
          parent
            ? changes.length
              ? `${parent.label} 에서 바뀐 점 — ${changes.slice(0, 2).map(changeLine).join(" · ")}${changes.length > 2 ? ` 외 ${changes.length - 2}건` : ""}`
              : `${parent.label} 과 배합 · 규격 · 조건이 같습니다`
            : "첫 버전 — 이후 개선판의 비교 기준이 됩니다"
        }
        actions={
          <>
            <button type="button" className={bandPrimary} onClick={() => setModal("improve")} data-improve>
              개선판 만들기
            </button>
            <button type="button" className={bandGhost} onClick={() => setModal("edit")} data-edit-version>
              기록 고치기
            </button>
            {parent && (
              <BandLink href={`/rnd/compare?a=${parent.id}&b=${v.id}`} ghost>
                {parent.label} 과 비교
              </BandLink>
            )}
          </>
        }
      >
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <BandStat label="만족도 평균" value={fmtMean(s.satisfactionMean)} sub={`${s.rated}건 · 누락 ${s.missing.satisfaction}`} />
          <BandStat label="온열감 「알맞음」" value={fmtPct(s.warmthRightShare)} sub={`${s.warmthRated}건 중`} />
          <BandStat label="불편을 말한 방문" value={fmtPct(s.discomfortRate)} sub={`${s.discomfortVisits}/${s.withReaction}건`} />
          <BandStat label="30일 안 재방문" value={s.revisit.eligible ? fmtPct(s.revisit.rate) : "—"} sub={revisitText(s)} />
        </div>
      </StaffBand>

      {(v.purpose || parent) && (
        <Card>
          <SectionTitle icon={<BookIcon className="h-4 w-4" />} tone="gold">
            개선 목적 · 바뀐 점
          </SectionTitle>
          {v.purpose && <p className="text-[0.9375rem] font-bold leading-relaxed text-ink">{v.purpose}</p>}
          {parent && (
            <div className="mt-2" data-changes>
              <p className="text-[0.8125rem] text-ink-sub">
                개선 전:{" "}
                <Link href={`/rnd/versions/${parent.id}`} className="font-bold text-aqua-800 underline dark:text-aqua-400">
                  {rx.versionName(parent.id)}
                </Link>
              </p>
              {changes.length ? (
                <ul className="mt-1 space-y-0.5 text-[0.9375rem] text-ink">
                  {changes.map((c) => (
                    <li key={`${c.group}-${c.label}`}>
                      <span className="text-ink-sub">{c.group}</span> · <b>{changeLine(c)}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-1 text-[0.875rem] text-ink-sub">숫자로 적힌 칸은 바뀐 것이 없습니다.</p>
              )}
            </div>
          )}
          {children.length > 0 && (
            <p className="mt-2 text-[0.8125rem] text-ink-sub">
              이 버전을 고친 개선판:{" "}
              {children.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link href={`/rnd/versions/${c.id}`} className="font-bold text-aqua-800 underline dark:text-aqua-400">
                    {c.label}
                  </Link>
                </span>
              ))}
            </p>
          )}
        </Card>
      )}

      <Card>
        <SectionTitle icon={<ClipboardIcon className="h-4 w-4" />} tone="aqua">
          제조 기록
        </SectionTitle>
        <div className="grid gap-4 md:grid-cols-3">
          <ParamTable title="원료 배합" rows={v.ingredients} />
          <ParamTable title="규격" rows={v.spec} />
          <ParamTable title="제조조건" rows={v.conditions} />
        </div>
        {v.method && (
          <div className="mt-4">
            <p className="eyebrow">제조방법</p>
            <p className="mt-1 whitespace-pre-line text-[0.9375rem] leading-relaxed text-ink">{v.method}</p>
          </div>
        )}
        {v.photos.length > 0 && (
          <div className="mt-4">
            <p className="eyebrow">사진</p>
            <ul className="mt-1 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {v.photos.map((p) => (
                <li key={p.id} className="overflow-hidden rounded-btn ring-1 ring-stone-line">
                  {/* eslint-disable-next-line @next/next/no-img-element -- 기기 안의 data: 사진 */}
                  <img src={p.dataUrl} alt={p.caption || `${v.label} 사진`} className="aspect-square w-full object-cover" />
                  {p.caption && <p className="px-2 py-1 text-[0.8125rem] text-ink-soft">{p.caption}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>

      <Card>
        <SectionTitle
          icon={<ChartIcon className="h-4 w-4" />}
          tone="violet"
          hint="이 버전을 쓴 방문(상담 제외)에 적힌 반응입니다. 30일이 안 지난 방문은 재방문 판정 전으로 따로 셉니다."
        >
          고객 반응
        </SectionTitle>
        <SampleLine stats={s} />
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <DistRows dist={s.satisfactionDist} kind="satisfaction" title="만족도" />
          <DistRows dist={s.warmthDist} kind="warmth" title="온열감 (가운데 「알맞음」 이 좋음)" />
        </div>
        <div className="mt-4">
          <p className="mb-1.5 text-[0.8125rem] font-bold text-ink-soft">불편사항</p>
          <DiscomfortList stats={s} />
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <MiniStat label="이 버전을 쓴 고객" value={`${s.customers}명`} />
          <MiniStat label="방문" value={`${s.visits}건`} />
          <MiniStat label="반응 없음" value={`${s.missing.any}건`} tone={s.missing.any ? "bad" : "ink"} />
          <MiniStat label="온열감 누락" value={`${s.missing.warmth}건`} />
        </div>
        <div className="mt-4">
          <p className="mb-1.5 flex items-center gap-1.5 text-[0.8125rem] font-bold text-ink-soft">
            <UsersIcon className="h-4 w-4" /> 근거 방문 기록
          </p>
          <EvidenceList rx={rx} visitIds={s.visitIds} empty="이 버전으로 적힌 방문이 아직 없습니다." />
        </div>
      </Card>

      <Card>
        <SectionTitle
          icon={<FlaskIcon className="h-4 w-4" />}
          tone="emerald"
          action={
            <button type="button" onClick={() => setModal("trial")} className="tap-line text-[0.875rem] font-bold text-aqua-800 underline dark:text-aqua-400">
              시험 기록 남기기
            </button>
          }
        >
          시험 기록
        </SectionTitle>
        {trials.length === 0 ? (
          <p className="text-[0.875rem] text-ink-sub">이 버전으로 한 시험이 없습니다.</p>
        ) : (
          <ul className="space-y-2">
            {trials.map((t) => (
              <li key={t.id} className="rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line">
                <p className="flex flex-wrap items-center gap-2 font-bold text-ink">
                  {t.title}
                  <Badge tone={t.outcome === "adopted" ? "positive" : t.outcome === "running" ? "gold" : "gray"}>
                    {TRIAL_OUTCOME_LABELS[t.outcome]}
                  </Badge>
                </p>
                <p className="text-[0.8125rem] text-ink-sub">
                  목적 {t.purpose}
                  {t.result && ` · 결과 ${t.result}`}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card>
        <SectionTitle icon={<BookIcon className="h-4 w-4" />} tone="gray" hint="고친 내용은 덮어쓰지 않고 한 줄씩 쌓입니다.">
          변경 이력
        </SectionTitle>
        <ol className="space-y-2" data-change-log>
          {[...v.changeLog].reverse().map((c, i) => (
            <li key={`${c.at}-${i}`} className="rounded-btn bg-card-soft px-3 py-2 text-[0.875rem] ring-1 ring-stone-line">
              <p className="font-bold text-ink">
                {formatDateTimeKr(c.at)}
                {staffName(c.staffId) && <span className="ml-2 font-normal text-ink-sub">{staffName(c.staffId)}</span>}
              </p>
              <p className="text-ink-soft">{c.fields.join(" · ")}</p>
              {c.details?.map((d) => (
                <p key={d} className="text-[0.8125rem] text-ink-sub">
                  · {d}
                </p>
              ))}
              {c.note && <p className="text-[0.8125rem] text-ink-sub">메모: {c.note}</p>}
            </li>
          ))}
        </ol>
      </Card>

      <Modal open={modal === "edit"} onClose={close} title={`${v.label} 기록 고치기`} wide>
        {modal === "edit" && <VersionForm rx={rx} mode="edit" base={v} onDone={close} onCancel={close} />}
      </Modal>
      <Modal open={modal === "improve"} onClose={close} title={`${v.label} 개선판 만들기`} wide>
        {modal === "improve" && <VersionForm
            rx={rx}
            mode="improve"
            base={v}
            onDone={(nv) => {
              close();
              if (nv) router.push(`/rnd/versions/${nv.id}`);
            }}
            onCancel={close}
          />}
      </Modal>
      <Modal open={modal === "trial"} onClose={close} title="시험 기록 남기기" wide>
        {modal === "trial" && <TrialForm rx={rx} versionId={v.id} onDone={close} onCancel={close} />}
      </Modal>
    </div>
  );
}
