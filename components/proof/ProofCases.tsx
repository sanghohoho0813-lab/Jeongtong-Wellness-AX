"use client";

/**
 * 기술 검증 — CASE 01 · 02 · 03 과 시험 E
 * =====================================
 *
 * 【3차 고도화 · 2026-12-10】
 *
 * 여기 숫자는 모두 이 화면이 열릴 때 **실제 프로그램 함수로 다시 계산한 값**이다.
 *   CASE 01  explainPriority(고객 판단 풀이) · 시험 A(runCareComparison) · 시험 E(runFieldComparison)
 *   CASE 02  검증용 환경과 같은 제품 시나리오(buildScenarioPart) → joinReactions · 저장된 제안 결정
 *   CASE 03  같은 시나리오 → statsForVersion · compareStats · sameCustomerPairs · designOf · difficultiesOf
 * 적어 넣은 숫자(하드코딩)가 아니므로 계산이 바뀌면 화면도 바뀌고, 시험(vitest · qa)이 먼저 알린다.
 *
 * 가상 자료다. 매장 성과나 실제 고객 반응이 아니다. 몸 상태 · 효과는 판단하지 않는다.
 * 고객관리 판단은 규칙 기반 계산이다(AI 아님).
 */

import { ReactNode, useMemo } from "react";
import JudgementPanel from "@/components/customers/JudgementPanel";
import { Big, Call, CaseBlock, Chain, Limits, Step, Versus } from "@/components/proof/CaseFlow";
import { fmtMean, fmtPct, fmtSigned, fmtSignedPt } from "@/components/rnd/parts";
import { buildScenarioPart } from "@/lib/env/verify-dataset";
import { explainPriority } from "@/lib/explain/priority-explain";
import {
  MEANINGFUL_DIFF,
  MEANINGFUL_RATE_DIFF,
  MIN_SAMPLE,
  VERDICT_LABELS,
  compareStats,
  joinReactions,
  paramText,
  sameCustomerPairs,
  statsForVersion,
} from "@/lib/rnd/analysis";
import { CHANGE_KIND_LABELS, designOf, difficultiesOf, kindOf, twoAnswers } from "@/lib/rnd/design";
import { RECEIPT } from "@/lib/rnd/lineage";
import { DISCOMFORT_LABELS } from "@/lib/rnd/types";
import type { CustomerFacts } from "@/lib/scoring/priority";
import { DEFAULT_CARE_RULES } from "@/lib/types";
import { todayISO } from "@/lib/utils/date";
import { careDisplayName as nm } from "@/lib/env/verify-names";
import { CARE_CASES } from "@/lib/verification/care-fixture";
import { FIELD_CASES } from "@/lib/verification/field/cases";
import type { FieldMethod, FieldReport } from "@/lib/verification/field/compare";
import type { SuitesReport } from "@/lib/verification/suites";

/** 「(공식 접수일 뒤)」 — 좁은 폰에서 「뒤」 만 다음 줄로 떨어지지 않게 띄어쓰기를 붙인다 */
const afterReceipt = `(${RECEIPT.label} 뒤)`.replace(/ /g, "\u00a0");

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Plain({ children }: { children: ReactNode }) {
  return <p className="break-keep text-[1rem] leading-relaxed text-ink">{children}</p>;
}

// =====================================================================
// CASE 01
// =====================================================================

export function Case01({
  report,
  field,
  pair,
}: {
  report: SuitesReport;
  field: FieldReport;
  pair: Array<{ code: "A01" | "A02"; purpose: string; facts: CustomerFacts }>;
}) {
  const ex = pair.map((p) => ({ ...p, e: explainPriority(p.facts, DEFAULT_CARE_RULES) }));
  const fixed14 = report.care.methods.find((m) => m.key === "fixed14")!;
  const compA = report.care.methods.find((m) => m.key === "composite")!;
  const bestA = report.care.methods.find((m) => m.key === report.care.bestFixed)!;
  const errA = (m: typeof compA) => m.metrics.missed + m.metrics.over;

  const comp = field.methods.find((m) => m.key === "composite")!;
  const best = field.methods.find((m) => m.key === field.bestLegacy.all)!;
  const fixedE = field.methods.find((m) => m.key === "fixed14")!;
  const sup = field.methods.find((m) => m.key === "supplement")!;
  const clearBest = field.methods.find((m) => m.key === field.bestLegacy.clear)!;
  const g7 = comp.byGroup.G7;
  const onceMissed = comp.all.missedCodes.filter((c) => sup.rows.find((r) => r.code === c)?.selected);
  const a17 = compA.metrics.missedCodes;

  const sel14 = (code: string) => fixed14.rows.find((r) => r.code === code)!.selected;

  return (
    <CaseBlock
      no="01"
      question="같은 미방문 기간인데 왜 관리 판단이 달라지는가?"
      era={{
        kind: "existing",
        label: "기존 기술",
        basis: `${RECEIPT.label}(${RECEIPT.date}) 전 구현 · 판단 엔진은 2026-08-19 이후 바뀌지 않음`,
      }}
      conclusion={
        <>
          날짜 하나가 아니라 <u>그 고객의 평소 방문주기 · 예약일 · 이용권 · 신규 여부</u>를 함께 계산하기 때문입니다. 똑같이 14일째인
          두 분이 {ex[0].e.score}점과 {ex[1].e.score}점으로 갈립니다.
        </>
      }
    >
      <Step n={1}>
        <Plain>
          마지막 방문 뒤 <b>똑같이 14일</b>이 지난 두 분이 있습니다. 오늘 누구에게 먼저 연락해야 할까요? 매장은 손님이 많아 모든 분께
          연락할 수 없습니다.
        </Plain>
        <div className="mt-2 flex flex-wrap gap-2">
          {ex.map((x) => (
            <span key={x.code} className="rounded-full bg-card-soft px-3 py-1 text-[0.875rem] font-extrabold text-ink ring-1 ring-stone-line">
              {nm(x.code)} · 마지막 방문 {x.e.inputs.sinceLast}일 전
            </span>
          ))}
        </div>
      </Step>

      <Step n={2}>
        <Versus
          before={{
            label: "날짜만 봄 (14일 지나면 연락)",
            body: (
              <>
                <ul className="space-y-1" data-legacy-pair>
                  {ex.map((x) => (
                    <li key={x.code} className="flex items-center justify-between gap-2 font-bold text-ink">
                      {nm(x.code)} <Call on={sel14(x.code)} />
                    </li>
                  ))}
                </ul>
                <p className="mt-2 break-keep text-[0.875rem] leading-snug text-ink-sub">
                  두 분을 똑같이 봅니다. 평소 30일마다 오시는 {nm("A02")} 님께도 연락하게 되고, 기간을 늘리면 반대로 {nm("A01")} 님 같은 분을 놓칩니다.
                </p>
              </>
            ),
          }}
          after={{
            label: "고객마다 다르게 봄 (복합조건 판단)",
            body: (
              <>
                <ul className="space-y-1" data-improved-pair>
                  {ex.map((x) => (
                    <li key={x.code} className="flex items-center justify-between gap-2 font-bold text-ink">
                      {nm(x.code)}
                      <Call on={x.e.score > 0}>{x.e.score > 0 ? `연락 · ${x.e.score}점` : `아직 · ${x.e.score}점`}</Call>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 break-keep text-[0.875rem] leading-snug text-ink-soft">
                  {nm("A01")} 님은 평소 7일마다 오시던 분이라 늦어졌고, {nm("A02")} 님은 평소 30일마다라 아직 주기 안입니다.
                </p>
              </>
            ),
          }}
        />
      </Step>

      <Step n={3}>
        <Plain>
          <b>새로 적는 칸은 없습니다.</b> 매장이 이미 적는 방문 · 예약 · 이용권 기록만 씁니다.
        </Plain>
        <div className="mt-2 grid gap-2 sm:grid-cols-2" data-case01-inputs>
          {ex.map((x) => {
            const i = x.e.inputs;
            const rows: Array<[string, string]> = [
              ["방문 기록", `${i.visitCount}회 · 마지막 ${i.sinceLast}일 전`],
              ["평소 주기 (방문 기록으로 계산)", i.cycleDays ? `${i.cycleDays}일` : "2회 미만이라 계산 안 됨"],
              [
                "다음 관리 예정일",
                i.nextManageIn === undefined ? "없음" : i.nextManageIn < 0 ? `${-i.nextManageIn}일 지남` : `${i.nextManageIn}일 남음`,
              ],
              ["이용권", i.membership ? `${i.membership.remaining}/${i.membership.total}회 남음` : "없음"],
            ];
            return (
              <dl key={x.code} className="rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line">
                <p className="mb-1 text-[0.875rem] font-extrabold text-ink">{nm(x.code)}</p>
                {rows.map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-3 border-t border-stone-line py-1 first-of-type:border-t-0">
                    <dt className="text-[0.8125rem] text-ink-sub">{k}</dt>
                    <dd className="nowrap-num text-right text-[0.9375rem] font-extrabold text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            );
          })}
        </div>
      </Step>

      <Step n={4}>
        <Plain>
          일곱 가지 조건을 하나씩 확인하고, 해당하는 조건의 점수를 더합니다. 아래는 실제 고객 화면의 「판단 과정」 과 같은 계산입니다.
        </Plain>
        <div className="mt-2 grid gap-3 xl:grid-cols-2 print:grid-cols-2">
          {pair.map((x) => (
            <div key={x.code} className="min-w-0 rounded-btn bg-card-soft p-3 ring-1 ring-stone-line" data-pair={x.code}>
              <p className="mb-2 break-keep text-[0.8125rem] font-bold leading-snug text-ink-sub">
                <b className="text-ink">{nm(x.code)}</b> · {x.purpose}
              </p>
              <JudgementPanel facts={x.facts} rules={DEFAULT_CARE_RULES} compact />
            </div>
          ))}
        </div>
      </Step>

      <Step n={5}>
        <div className="grid gap-5 sm:grid-cols-3" data-case01-result>
          <Big label="같은 14일 · 두 분의 판단 점수" before={String(ex[0].e.score)} sep="·" value={String(ex[1].e.score)} unit="점" sub={`${nm("A01")} 님 연락 · ${nm("A02")} 님 아직`} data="pair" />
          <Big
            label={`시험 A · 가상 고객 ${CARE_CASES.length}명 · 틀린 판단`}
            before={String(errA(bestA))}
            value={String(errA(compA))}
            unit="명"
            sub={`날짜만 보는 방식 중 가장 나은 「${bestA.label}」 → 복합조건 판단`}
            data="test-a"
          />
          <Big
            label={`시험 E · 가상 고객 ${field.cases}명 · 틀린 판단`}
            before={String(best.all.errors)}
            value={String(comp.all.errors)}
            unit="명"
            sub={`기존 방식 중 가장 나은 「${best.label}」 → 복합조건 판단 · 맞힌 비율 ${pct(best.all.accuracy)} → ${pct(comp.all.accuracy)}`}
            data="test-e"
          />
        </div>
        <p className="mt-3 break-keep text-[0.8125rem] leading-relaxed text-ink-sub">
          정답(누구에게 오늘 연락이 필요한가)은 엔진과 따로, 매장 업무 기준 문장으로 정해 시험 전에 먼저 저장했습니다. 기존 방식에는 기간 네
          가지 · 점검표 · 개인 평균주기를 모두 주고 그중 가장 나은 값과 견줬습니다. 날짜만 보는 고정 14일은 {fixedE.all.errors}명을
          틀렸습니다.
        </p>
      </Step>

      <Step n={6} last>
        <Chain
          data="case01"
          items={[
            { label: "오늘 할 일에 올림", sub: "점수 순서 · 근거 문장 · 할 일 문장" },
            { label: "직원이 연락하고 결과를 남김", sub: "처리완료 · 재방문 예약 · 보류" },
            { label: "방문을 기록하면 다시 계산", sub: "같은 기록으로 판단이 바뀜" },
            { label: "관리 대상에서 빠짐", sub: `${nm("A01")} 님 ${ex[0].e.score}점 → 0점` },
          ]}
        />
        <Limits
          title="아직 못 하는 것 — 숨기지 않습니다"
          data="case01"
          items={[
            <>
              <b>한 번만 오신 분</b>은 평소 주기를 계산하지 못해 놓칩니다 (시험 A 의 {a17.map((c) => `${nm(c)} 님`).join(" · ")}, 시험 E 에서 놓친{" "}
              {comp.all.missed}명 중 {onceMissed.length}명). 판단 공식(엔진)은 이번에 고치지 않았습니다.
            </>,
            <>
              <b>기록이 빠지거나 잘못 적힌 경우</b> {g7.n}명 중 {g7.errors}명을 틀렸습니다. 기록이 맞아야 판단도 맞습니다.
            </>,
            <>
              보완안(한 번 오신 분 14~45일 확인)을 시뮬레이션하면 틀린 판단 {comp.all.errors} → {sup.all.errors}명입니다. 실제 운영
              자료로 확인하기 전에는 엔진에 넣지 않습니다.
            </>,
            <>
              판단이 갈릴 수 있는 {field.truth.ambiguous.length}명을 빼도 {clearBest.clear.errors} → {comp.clear.errors}명으로 차이가
              남습니다.
            </>,
          ]}
        />
      </Step>
    </CaseBlock>
  );
}

// =====================================================================
// CASE 02 · 03 — 검증용 환경과 같은 제품 시나리오
// =====================================================================

export function useProductScenario() {
  return useMemo(() => {
    const today = todayISO();
    const sc = buildScenarioPart(today);
    const [v1, v2] = sc.rnd.versions;
    const join = joinReactions(sc.visits, sc.rnd.feedback, sc.rnd.versions, today);
    const sa = statsForVersion(v1.id, join, today);
    const sb = statsForVersion(v2.id, join, today);
    const cmp = compareStats(sa, sb);
    const pairs = sameCustomerPairs(join.rows, v1.id, v2.id);
    const design = designOf(v1, v2);
    const checks = difficultiesOf(sa, sb, design);
    const answers = twoAnswers(design, VERDICT_LABELS[cmp.verdict], checks);
    return { sc, v1, v2, join, sa, sb, cmp, pairs, design, checks, answers };
  }, []);
}

type Scenario = ReturnType<typeof useProductScenario>;

export function Case02({ s, report }: { s: Scenario; report: SuitesReport }) {
  const { sc, v1, v2, join, sa } = s;
  const product = sc.rnd.decisions.find((d) => d.snapshot.kind === "repeat_discomfort")!;
  const customer = sc.rnd.decisions.find((d) => d.snapshot.kind === "customer_followup")!;
  const done = sc.rnd.followups.filter((f) => f.status === "done").length;
  const sB = report.suites.B;
  const unlinked = join.rows.filter((r) => !r.versionId).length + join.unknownVersion + join.orphanFeedback;
  const params = [
    ...v1.ingredients.map((p) => ({ p, kind: kindOf({ group: "원료 배합", label: p.label }) })),
    ...v1.spec.map((p) => ({ p, kind: kindOf({ group: "규격", label: p.label }) })),
    ...v1.conditions.map((p) => ({ p, kind: kindOf({ group: "제조조건", label: p.label }) })),
  ];
  const hot = sa.discomfort.too_hot;

  return (
    <CaseBlock
      no="02"
      question="제품 제조조건과 고객 반응을 어떻게 연결하는가?"
      era={{ kind: "recent", label: "최근 고도화", basis: `제품 연구 연계 · 2026-12-10 추가 ${afterReceipt}` }}
      conclusion={
        <>
          방문을 기록할 때 반응을 한 번 누르면, <u>그날 쓰던 제조 버전</u>에 자동으로 붙습니다. 같은 불편이 쌓이면 규칙에 따라 개선
          제안이 만들어지고, 담당자가 승인해야 업무가 됩니다.
        </>
      }
    >
      <Step n={1}>
        <Plain>
          쑥뜸 제품을 조금씩 바꿔 만들지만, <b>어떤 배합 · 두께 · 방법으로 만든 제품</b>에서 손님 반응이 어땠는지 한곳에 남지 않습니다.
        </Plain>
      </Step>

      <Step n={2}>
        <Versus
          before={{
            label: "제조 노트와 손님 말씀이 따로",
            body: (
              <ul className="space-y-1 text-[0.9375rem] font-bold text-ink-soft">
                <li>· 「요즘 뜨겁다는 말이 많다」 는 느낌만 남음</li>
                <li>· 어느 제조분 이야기인지 알 수 없음</li>
                <li>· 몇 분이 말씀하셨는지 세지 못함</li>
              </ul>
            ),
          }}
          after={{
            label: "방문 날짜로 제조 버전과 반응을 이음",
            body: (
              <ul className="space-y-1 text-[0.9375rem] font-bold text-ink">
                <li>· 반응마다 제조 버전이 붙음</li>
                <li>· 버전별로 몇 건 · 몇 명인지 셈</li>
                <li>· 반응이 빠진 방문도 따로 셈</li>
              </ul>
            ),
          }}
        />
      </Step>

      <Step n={3}>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line" data-case02-input="version">
            <p className="text-[0.875rem] font-extrabold text-ink">제조 기록 — 버전마다 한 번 ({v1.label})</p>
            <ul className="mt-1 space-y-0.5 text-[0.875rem]">
              {params.map(({ p, kind }) => (
                <li key={`${kind}-${p.label}`} className="flex justify-between gap-2">
                  <span className="text-ink-sub">
                    {CHANGE_KIND_LABELS[kind]} · {p.label}
                  </span>
                  <b className="nowrap-num text-ink">{paramText(p)}</b>
                </li>
              ))}
              {v1.method && (
                <li className="flex justify-between gap-2">
                  <span className="shrink-0 text-ink-sub">{CHANGE_KIND_LABELS.method}</span>
                  <b className="min-w-0 text-right text-ink">{v1.method}</b>
                </li>
              )}
            </ul>
            <p className="mt-1.5 text-[0.8125rem] text-ink-sub">개선판은 앞 버전을 복사해 바꾼 칸만 고칩니다.</p>
          </div>
          <div className="rounded-btn bg-card-soft px-3 py-2.5 ring-1 ring-stone-line" data-case02-input="reaction">
            <p className="text-[0.875rem] font-extrabold text-ink">손님 반응 — 방문 기록 때 2~3번 누름</p>
            <ul className="mt-1 space-y-1 text-[0.875rem] text-ink-soft">
              <li>
                <b className="text-ink">만족도</b> 1~5점
              </li>
              <li>
                <b className="text-ink">온열감</b> 약함 · 알맞음 · 강함
              </li>
              <li>
                <b className="text-ink">불편</b> {["too_hot", "smell", "smoke", "sting"].map((k) => DISCOMFORT_LABELS[k as keyof typeof DISCOMFORT_LABELS]).join(" · ")} 등에서 고름
              </li>
            </ul>
            <p className="mt-1.5 text-[0.8125rem] text-ink-sub">손님이 말씀하신 느낌을 고르는 칸입니다. 몸 상태를 판정하지 않습니다.</p>
          </div>
        </div>
      </Step>

      <Step n={4}>
        <Chain
          data="case02"
          items={[
            { label: `방문 ${join.rows.length}건`, sub: "상담 · 기준일 뒤 방문은 뺌" },
            { label: "그날 쓰던 버전에 연결", sub: `${v1.label} ${sa.visits}건 · ${v2.label} ${s.sb.visits}건 · 연결 안 됨 ${unlinked}건` },
            { label: `${v1.label} 반응 ${sa.rated}건 집계`, sub: `「${DISCOMFORT_LABELS.too_hot}」 ${hot}건 · 반응 빠짐 ${sa.missing.any}건` },
            { label: "규칙에 맞으면 제안", sub: "최근 60일 같은 불편 3건 이상 · 20% 이상" },
          ]}
        />
        <div className="mt-3 rounded-btn bg-card-soft px-3.5 py-3 ring-1 ring-stone-line" data-case02-suggestion>
          <p className="text-[0.8125rem] font-bold text-ink-sub">프로그램이 만든 제안 (규칙 기반 · AI 아님)</p>
          <p className="mt-0.5 text-[1rem] font-extrabold text-ink">{product.snapshot.title}</p>
          <ul className="mt-1 space-y-0.5 text-[0.875rem] text-ink-soft">
            {product.snapshot.reasons.map((r) => (
              <li key={r}>· {r}</li>
            ))}
          </ul>
          <p className="mt-1 text-[0.875rem] font-bold text-ink">제안하는 일: {product.snapshot.action}</p>
        </div>
      </Step>

      <Step n={5}>
        <div className="grid gap-5 sm:grid-cols-3" data-case02-result>
          <Big label={`${v1.label} 반응 중 「${DISCOMFORT_LABELS.too_hot}」`} value={`${hot}`} unit={`/ ${sa.rated}건`} sub={`불편을 말한 방문 ${fmtPct(sa.discomfortRate)}`} />
          <Big label="담당자에게 올라간 제안" value={String(sc.rnd.decisions.length)} unit="건" sub="제품 개선 1 · 고객 후속 1" />
          <Big
            label="시험 B · 연결 계산 (예외 포함)"
            value={`${sB.passed}/${sB.records.length}`}
            unit="건"
            sub="버전 없음 · 반응 두 번 · 지운 방문 같은 예외도 미리 적은 값과 같음"
          />
        </div>
      </Step>

      <Step n={6} last>
        <Chain
          data="case02-next"
          items={[
            { label: "담당자 승인", sub: "승인해야 반영 · 보류도 기록" },
            { label: `개선 시험 ${sc.rnd.trials.length}건 · 고객 후속 ${sc.rnd.followups.length}건`, sub: "승인하면 바로 업무가 생김" },
            { label: `고객 후속 ${done}/${sc.rnd.followups.length} 처리`, sub: customer.snapshot.title.split(" — ")[0] },
            { label: `${v2.label} 제작`, sub: v2.purpose ?? "개선판" },
            { label: "CASE 03 전후 비교", sub: "나아졌나 · 무엇 때문인가" },
          ]}
        />
      </Step>
    </CaseBlock>
  );
}

export function Case03({ s, report }: { s: Scenario; report: SuitesReport }) {
  const { v1, v2, sa, sb, cmp, pairs, design, checks, answers } = s;
  const sD = report.suites.D;
  const satOk = cmp.satisfactionDiff !== undefined && Math.abs(cmp.satisfactionDiff) >= MEANINGFUL_DIFF;
  const rateOk = cmp.discomfortRateDiff !== undefined && Math.abs(cmp.discomfortRateDiff) >= MEANINGFUL_RATE_DIFF;
  const left = sb.discomfort.too_hot;

  return (
    <CaseBlock
      no="03"
      question="개선 전후를 어떻게 검증하고 다음 개선업무에 반영하는가?"
      era={{ kind: "recent", label: "최근 고도화", basis: `전후 비교 · 한 가지 조건 시험 구분 · 2026-12-10 추가 ${afterReceipt}` }}
      conclusion={
        <>
          미리 정한 기준으로 <u>「나아졌나?」 와 「무엇 때문인가?」 를 따로</u> 답합니다. 이번 {v1.label} → {v2.label} 은 「
          {VERDICT_LABELS[cmp.verdict]}」 이고,{" "}
          {design.type === "multi"
            ? `${design.count}가지를 함께 바꿔 원인은 가릴 수 없다고 표시합니다. 다음 시험은 한 가지씩 바꾸도록 이어집니다.`
            : design.type === "single"
              ? `「${CHANGE_KIND_LABELS[design.changes[0].kind]}」 하나만 바꿔 그 조건과 이어 볼 수 있지만 단정하지 않습니다.`
              : "바뀐 조건이 없습니다."}
        </>
      }
    >
      <Step n={1}>
        <Plain>
          고쳐 만든 {v2.label} 가 <b>정말 나아졌는지</b>, 나아졌다면 <b>무엇 때문인지</b> 말하기 어렵습니다. 손님 몇 분의 말씀이나
          느낌으로 결론을 내기 쉽습니다.
        </Plain>
      </Step>

      <Step n={2}>
        <Versus
          before={{
            label: "느낌으로 판단",
            body: (
              <ul className="space-y-1 text-[0.9375rem] font-bold text-ink-soft">
                <li>· 「좋아진 것 같다」</li>
                <li>· 여러 조건을 한꺼번에 바꿈</li>
                <li>· 몇 건을 보고 판단했는지 모름</li>
              </ul>
            ),
          }}
          after={{
            label: "미리 정한 기준 + 판단 어려운 점 표시",
            body: (
              <ul className="space-y-1 text-[0.9375rem] font-bold text-ink">
                <li>· 표본 {MIN_SAMPLE}건 · 만족도 {MEANINGFUL_DIFF}점 · 불편 {Math.round(MEANINGFUL_RATE_DIFF * 100)}%p</li>
                <li>· 한 가지만 바꿨는지 따로 표시</li>
                <li>· 기간 · 누락 · 표본 부족을 늘 확인</li>
              </ul>
            ),
          }}
        />
      </Step>

      <Step n={3}>
        <p
          className={`inline-block rounded-full px-3 py-1 text-[0.9375rem] font-extrabold ${
            design.type === "single" ? "bg-aqua-50 text-aqua-800 ring-1 ring-aqua-200" : "bg-gold-soft/70 text-ink ring-1 ring-gold/40"
          }`}
          data-case03-design={design.type}
        >
          {design.title}
        </p>
        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {design.changes.map((c) => (
            <li key={`${c.kind}-${c.label}`} className="rounded-btn bg-card-soft px-3 py-2 ring-1 ring-stone-line">
              <span className="text-[0.8125rem] font-bold text-ink-sub">{CHANGE_KIND_LABELS[c.kind]}</span>
              <p className="nowrap-num text-[1.125rem] font-extrabold text-ink">{c.line}</p>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[0.875rem] text-ink-sub">
          비교에 쓴 반응 — {v1.label} {sa.rated}건 · {v2.label} {sb.rated}건 (방문 기록 때 누른 것 그대로)
        </p>
      </Step>

      <Step n={4}>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-[0.875rem] font-extrabold text-ink">차이가 있다고 볼 기준 (비교 전에 정함)</p>
            <ul className="mt-1 space-y-1 text-[0.9375rem]">
              <li className="flex items-center gap-2">
                <Mark ok={satOk} /> 만족도 평균 {MEANINGFUL_DIFF}점 이상 차이 <b className="ml-auto nowrap-num">{fmtSigned(cmp.satisfactionDiff)}점</b>
              </li>
              <li className="flex items-center gap-2">
                <Mark ok={rateOk} /> 불편 비율 {Math.round(MEANINGFUL_RATE_DIFF * 100)}%p 이상 차이{" "}
                <b className="ml-auto nowrap-num">{fmtSignedPt(cmp.discomfortRateDiff)}</b>
              </li>
            </ul>
          </div>
          <div>
            <p className="text-[0.875rem] font-extrabold text-ink">판단하기 어려운 점 — 다섯 가지</p>
            <ul className="mt-1 space-y-1 text-[0.9375rem]" data-case03-checks={checks.filter((c) => c.hit).length}>
              {checks.map((c) => (
                <li key={c.key} className="flex items-start gap-2" data-check={c.key} data-hit={c.hit ? "1" : "0"}>
                  <Mark ok={!c.hit} warn={c.hit} />
                  <span className="min-w-0 flex-1">{c.label}</span>
                  <b className="nowrap-num shrink-0 text-[0.875rem]">{c.value}</b>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Step>

      <Step n={5}>
        <div className="grid gap-5 sm:grid-cols-3" data-case03-result>
          <Big label="만족도 평균 (5점)" before={fmtMean(sa.satisfactionMean)} value={fmtMean(sb.satisfactionMean)} sub={`${fmtSigned(cmp.satisfactionDiff)}점`} />
          <Big label="불편을 말한 방문" before={fmtPct(sa.discomfortRate)} value={fmtPct(sb.discomfortRate)} sub={fmtSignedPt(cmp.discomfortRateDiff)} />
          <Big label="같은 고객 (두 버전 모두 쓰신 분)" value={`${pairs.improved}/${pairs.pairs.length}`} unit="명 좋아짐" sub={`같음 ${pairs.same} · 나빠짐 ${pairs.worse}`} />
        </div>
        <dl className="mt-4 grid gap-2 sm:grid-cols-2" data-case03-answers>
          <div className="rounded-btn bg-card-soft px-3.5 py-2.5 ring-1 ring-stone-line">
            <dt className="text-[0.8125rem] font-bold text-ink-sub">나아졌나?</dt>
            <dd className="text-[1.0625rem] font-extrabold text-ink">{answers.improved}</dd>
          </div>
          <div className="rounded-btn bg-card-soft px-3.5 py-2.5 ring-1 ring-stone-line">
            <dt className="text-[0.8125rem] font-bold text-ink-sub">무엇 때문인가?</dt>
            <dd className="text-[1.0625rem] font-extrabold text-ink">{answers.cause}</dd>
          </div>
        </dl>
        <p className="mt-2 text-[0.8125rem] leading-relaxed text-ink-sub">
          고객이 말씀하신 반응을 센 값입니다. 손님 구성 · 시기도 영향을 주므로 「제품 덕분」 이라고 단정하지 않고, 몸 상태나 효과는 판단하지
          않습니다.
        </p>
      </Step>

      <Step n={6} last>
        <Chain
          data="case03-next"
          items={[
            {
              label: design.type === "multi" ? "다음 시험은 한 가지씩" : "같은 조건으로 한 번 더",
              sub:
                design.type === "multi"
                  ? `예: ${design.changes.map((c) => c.label).join(" 또는 ")} 하나만 바꿔 비교`
                  : "반응이 되풀이되는지 확인",
            },
            { label: "시험 기록에 결과 적기", sub: "채택 · 보류 · 중단" },
            { label: "「채택」 이면 표준 버전으로 표시", sub: "방문 기록 때 미리 골라짐" },
            { label: left ? `남은 불편 「${DISCOMFORT_LABELS.too_hot}」 ${left}건 지켜봄` : "남은 불편 없음", sub: "다시 쌓이면 새 제안" },
          ]}
        />
        <p className="mt-3 text-[0.8125rem] leading-relaxed text-ink-sub">
          시험 D(등록 → 반응 → 제안 → 승인 → 업무 → 결과 기록) {sD.passed}/{sD.records.length}건이 미리 적은 예상과 같습니다. 지점이 하나라
          지점별 비교 · 표준 전달 기능은 아직 없습니다.
        </p>
      </Step>
    </CaseBlock>
  );
}

function Mark({ ok, warn }: { ok: boolean; warn?: boolean }) {
  return (
    <span
      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[0.75rem] font-extrabold ${
        warn ? "bg-warn text-white" : ok ? "bg-aqua-700 text-white" : "bg-stone-bg-deep text-ink-faint ring-1 ring-stone-line"
      }`}
      aria-label={warn ? "주의" : ok ? "해당" : "해당 없음"}
    >
      {warn ? "!" : ok ? "✓" : "–"}
    </span>
  );
}

// =====================================================================
// 시험 E — 숫자로 본 비교
// =====================================================================

function Bar({ m, max, highlight }: { m: FieldMethod; max: number; highlight: boolean }) {
  const w = (x: number) => `${(x / max) * 100}%`;
  const sim = m.family === "simulation";
  return (
    <li className="grid grid-cols-[minmax(0,8.5rem)_minmax(0,1fr)_3.25rem] items-center gap-2 sm:grid-cols-[13rem_minmax(0,1fr)_3.5rem]" data-e-method={m.key} data-errors={m.all.errors}>
      <span className={`break-keep text-[0.8125rem] leading-tight ${highlight ? "font-extrabold text-ink" : "font-bold text-ink-sub"}`}>{m.label}</span>
      <span className="flex h-5 min-w-0 overflow-hidden rounded-sm bg-stone-bg-deep/60">
        <span
          className={sim ? "border border-dashed border-aqua-600 bg-transparent" : highlight ? "bg-aqua-700" : "bg-ink-faint/70"}
          style={{ width: w(m.all.missed) }}
          title={`놓침 ${m.all.missed}`}
        />
        <span
          className={sim ? "border border-dashed border-aqua-400 bg-transparent" : highlight ? "bg-aqua-300" : "bg-ink-faint/35"}
          style={{ width: w(m.all.over) }}
          title={`지나침 ${m.all.over}`}
        />
      </span>
      <span className={`nowrap-num tabular text-right text-[0.9375rem] ${highlight ? "font-extrabold text-ink" : "font-bold text-ink-sub"}`}>
        {m.all.errors}명
      </span>
    </li>
  );
}

export function TestESection({ field }: { field: FieldReport }) {
  const comp = field.methods.find((m) => m.key === "composite")!;
  const best = field.methods.find((m) => m.key === field.bestLegacy.all)!;
  const clearBest = field.methods.find((m) => m.key === field.bestLegacy.clear)!;
  const ngBest = field.methods.find((m) => m.key === field.bestLegacy.noRecordGap)!;
  const max = Math.max(...field.methods.map((m) => m.all.errors));
  const hr = field.methods.find((m) => m.key === field.highestRecallLegacy.key)!;

  return (
    <section
      id="test-e"
      data-test-e
      className="scroll-mt-24 rounded-card bg-card px-4 py-5 shadow-card ring-1 ring-stone-line sm:px-7 sm:py-7 print:break-before-page"
    >
      <p className="text-[0.875rem] font-extrabold tracking-[0.14em] text-aqua-700 dark:text-aqua-300">숫자로 본 비교 · 시험 E</p>
      <h2 className="mt-1 break-keep text-[1.5rem] font-extrabold leading-snug text-ink sm:text-[1.75rem]">
        가상 고객 {field.cases}명 — 여러 상황에서 누가 덜 틀리나
      </h2>
      <p className="mt-2 break-keep text-[0.9375rem] leading-relaxed text-ink-soft">
        정상 방문 · 방문주기 초과 · 신규 · 이용권 소진 · 상담 후 미예약 · 불규칙 방문 · 기록 누락 · 복합조건 충돌 · 경계값까지 아홉 묶음입니다.
        정답 「오늘 연락이 필요한 분」 은 {field.truth.needs}명입니다.
      </p>

      <div className="mt-5 grid gap-5 sm:grid-cols-3" data-e-big>
        <Big label="기존 방식 중 가장 나은 것" value={String(best.all.errors)} unit="명 틀림" sub={`${best.label} · 놓침 ${best.all.missed} · 지나침 ${best.all.over}`} />
        <Big label="복합조건 판단 (기존 신청기술)" value={String(comp.all.errors)} unit="명 틀림" sub={`놓침 ${comp.all.missed} · 지나침 ${comp.all.over} · 맞힌 비율 ${pct(comp.all.accuracy)}`} />
        <Big
          label="한 명씩 맞대어 보면"
          value={`${field.paired.onlyComposite.length} : ${field.paired.onlyLegacy.length}`}
          sub={`복합조건만 맞힘 ${field.paired.onlyComposite.length}명 · ${best.label}만 맞힘 ${field.paired.onlyLegacy.length}명 · 둘 다 틀림 ${field.paired.bothWrong.length}명`}
        />
      </div>

      <div className="mt-6">
        <p className="text-[0.9375rem] font-extrabold text-ink">방식별 틀린 판단 (짧을수록 좋음)</p>
        <p className="mt-0.5 flex flex-wrap gap-x-3 text-[0.8125rem] text-ink-sub">
          <span>
            <i className="mr-1 inline-block h-2.5 w-3 rounded-sm bg-ink-faint/70 align-middle" />
            놓침 (연락이 필요한데 안 고름)
          </span>
          <span>
            <i className="mr-1 inline-block h-2.5 w-3 rounded-sm bg-ink-faint/35 align-middle" />
            지나침 (필요 없는데 고름)
          </span>
          <span>
            <i className="mr-1 inline-block h-2.5 w-3 rounded-sm border border-dashed border-aqua-600 align-middle" />
            시뮬레이션 (엔진에 넣지 않음)
          </span>
        </p>
        <ul className="mt-2 space-y-1.5" data-e-bars>
          {field.methods.map((m) => (
            <Bar key={m.key} m={m} max={max} highlight={m.key === "composite"} />
          ))}
        </ul>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div>
          <p className="text-[0.9375rem] font-extrabold text-ink">공정하게 하려고 한 일</p>
          <ol className="mt-1 list-decimal space-y-1 pl-5 text-[0.875rem] leading-snug text-ink-soft">
            <li>정답표를 엔진과 따로 매장 업무 기준 문장(F1~F8)으로 정하고, 비교 실행기보다 먼저 저장했습니다.</li>
            <li>다른 채점자가 고객 자료와 기준 문장만 보고 다시 매겼습니다 — {field.cases}/{field.cases} 일치.</li>
            <li>
              기존 방식에 기간 네 가지 · 점검표 네 가지 · 개인 평균주기를 모두 주고 가장 나은 값과 견줬습니다. 놓침이 가장 적은 기존 방식은{" "}
              {hr.label}({hr.all.missed}명)이지만 지나침이 {hr.all.over}명입니다.
            </li>
            <li>같은 자료로 다시 돌려도 결과가 같습니다{field.repeatable ? "" : " — 다름(확인 필요)"}.</li>
          </ol>
        </div>
        <div>
          <p className="text-[0.9375rem] font-extrabold text-ink">조건을 바꿔도 차이가 남는가</p>
          <ul className="mt-1 space-y-1 text-[0.875rem] leading-snug text-ink-soft">
            <li>
              · 판단이 갈릴 수 있는 {field.truth.ambiguous.length}명을 빼면 — {clearBest.label} {clearBest.clear.errors}명 · 복합조건{" "}
              {comp.clear.errors}명
            </li>
            <li>
              · 기록이 빠진 묶음을 빼면 — {ngBest.label} {ngBest.noRecordGap.errors}명 · 복합조건 {comp.noRecordGap.errors}명
            </li>
            <li>
              · 복합조건이 가장 약한 곳: 기록 누락 · 잘못 적음 {comp.byGroup.G7.errors}/{comp.byGroup.G7.n}명
            </li>
          </ul>
          <p className="mt-2 text-[0.8125rem] text-ink-sub">
            가설 {field.hypotheses.filter((h) => h.supported).length}/{field.hypotheses.length}가지가 결과로 뒷받침되었습니다. 원본 ·
            정답표 · 고객별 결과는 docs/verification/ax-3.0-test-e-* 에 있습니다.
          </p>
        </div>
      </div>
      <p className="mt-4 text-[0.8125rem] text-ink-sub">
        가상 고객 {FIELD_CASES.length}명으로 계산이 맞게 되는지 본 시험입니다. 매장 성과나 실제 고객 수치가 아닙니다.
      </p>
    </section>
  );
}
