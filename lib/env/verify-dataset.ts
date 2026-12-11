/**
 * 검증용 환경의 처음 자료
 * ======================
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 * 새로 지어낸 자료가 아니다. 이미 커밋된 두 시험 묶음의 가상 자료를
 * **실제 화면이 쓰는 자료 모양 그대로** 한 매장에 모은다.
 *
 *   1) 시험 A 의 검증고객 A01~A20 (lib/verification/care-fixture.ts)
 *      → CASE 01 고객관리 판단 · 방문주기 · 우선순위
 *   2) 제품 연구 시나리오의 시험고객 01~08 · 방문 22건 · 제조 버전 v1/v2
 *      (lib/rnd/verification/fixture.ts) → CASE 02 · 03
 *
 * 날짜
 * ----
 * 시험 A 는 원래 「오늘 기준 며칠 전」 으로 적혀 있어 그대로 쓴다.
 * 제품 시나리오는 고정 날짜(비교일 2026-12-01)라, 비교일이 **오늘**이 되도록
 * 모든 입력 날짜를 같은 일수만큼 옮긴 뒤, 실제 계산 함수(buildSuggestions ·
 * planDecision)를 그 날짜로 다시 돌린다. 결과 글귀(「마지막 방문(10/7)」
 * 같은 것)까지 옮겨진 날짜로 새로 만들어지므로 화면 안의 날짜가 서로 맞는다.
 * 날짜를 옮겨도 간격은 그대로라 시험 B · C · D 의 숫자(만족도 평균 · 불편 비율 ·
 * 같은 고객 변화)는 바뀌지 않는다 — verify-dataset.test.ts 가 확인한다.
 *
 * 화면 이름 · 글자 크기 (2.1 · 2026-12-11)
 * ---------------------------------------
 * 고객 이름 자리에는 시험 번호 대신 지어낸 세 글자 이름을 쓴다(verify-names.ts — 번호 ↔ 이름 표).
 * id · 방문 · 판단 입력은 그대로라 계산 결과는 2.0 과 같다.
 * 기술설명 자료에 옮겨도 읽히도록 글자 크기는 「크게」 로 연다(설정 → 화면에서 바꿀 수 있음).
 *
 * 이 자료에 들어가지 않는 것
 * -------------------------
 * - 실제 이름 · 연락처 · 주소. 고객 이름은 지어낸 이름, 매장 이름은 「검증 매장」, 직원은 「검증 원장」.
 * - 처리 결과 · 시험 결과처럼 **사람이 정할 일**. 오늘 할 일 처리, 새 제안의
 *   승인, 시험 결과 기록은 시연 때 화면에서 직접 한다 (그래야 실제 작동이다).
 */

import type { AppSettings, Branch, Customer, Membership, Staff, Visit } from "@/lib/types";
import { DEFAULT_SETTINGS } from "@/lib/types";
import { daysFromToday, diffDays, todayISO, toDateStr } from "@/lib/utils/date";
import { CARE_CASES } from "@/lib/verification/care-fixture";
import { careCaseFacts } from "@/lib/verification/care-compare";
import { VERIFY_CARE_NAMES, VERIFY_SCENARIO_NAMES } from "@/lib/env/verify-names";
import { joinReactions } from "@/lib/rnd/analysis";
import { buildSuggestions, planDecision } from "@/lib/rnd/suggest";
import { changeEntryFor, nextVersionLabel } from "@/lib/rnd/state";
import type {
  ProductVersion,
  RndFollowup,
  RndProduct,
  RndState,
  VisitFeedback,
} from "@/lib/rnd/types";
import {
  ALL_VISITS,
  T,
  V1_PERIOD,
  testCustomers,
  testFeedback,
  testProduct,
  testV1,
  testV2Input,
  testVisit,
} from "@/lib/rnd/verification/fixture";

export const VERIFY_BRANCH_ID = "verify-branch";
export const VERIFY_OWNER_ID = "verify-staff-owner";
export const VERIFY_STAFF_A = "verify-staff-a";
export const VERIFY_STAFF_B = "verify-staff-b";
/** 검증용 환경 자료의 판 — 모양을 바꾸면 올린다 (저장된 옛 판은 「처음 상태로」 로 새로 만든다) */
export const VERIFY_DATASET_VERSION = "2.1";

// ---------- 날짜 옮기기 ----------

/** "YYYY-MM-DD" 또는 "YYYY-MM-DDTHH:mm:ss+09:00" 의 날짜 부분만 days 만큼 옮긴다 */
export function shiftDate(iso: string, days: number): string;
export function shiftDate(iso: string | undefined, days: number): string | undefined;
export function shiftDate(iso: string | undefined, days: number): string | undefined {
  if (!iso) return iso;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  const moved = toDateStr(new Date(y, m - 1, d + days));
  return moved + iso.slice(10);
}

/** 제품 시나리오의 비교일(2026-12-01)이 오늘이 되도록 옮길 일수 */
export function scenarioShift(today: string = todayISO()): number {
  return diffDays(today, T.compare);
}

function shiftVersion(v: ProductVersion, days: number, branchId: string): ProductVersion {
  return {
    ...v,
    branchId,
    madeAt: shiftDate(v.madeAt, days),
    createdAt: shiftDate(v.createdAt, days),
    updatedAt: shiftDate(v.updatedAt, days),
    changeLog: v.changeLog.map((c) => ({ ...c, at: shiftDate(c.at, days) })),
  };
}

// ---------- 제품 시나리오 (CASE 02 · 03) ----------

export interface ScenarioPart {
  customers: Customer[];
  visits: Visit[];
  rnd: RndState;
}

/**
 * 제품 연구 시나리오를 오늘 날짜로 옮겨 처음부터 다시 돌린다.
 * 순서는 lib/rnd/verification/run.ts 의 ①~⑦ 과 같다.
 * ⑦(전후 비교)은 저장하지 않는다 — 화면이 저장된 자료로 그 자리에서 계산한다.
 */
export function buildScenarioPart(today: string = todayISO()): ScenarioPart {
  const s = scenarioShift(today);
  const b = VERIFY_BRANCH_ID;
  let seq = 0;
  const newId = () => `verify-gen-${++seq}`;
  const at = (iso: string) => shiftDate(iso, s);

  const product: RndProduct = { ...testProduct, branchId: b, createdAt: at(testProduct.createdAt) };
  const v1 = shiftVersion(testV1, s, b);
  const visitOf = (no: number): Visit => {
    const v = testVisit(no);
    return { ...v, branchId: b, visitedAt: at(v.visitedAt), staffId: VERIFY_STAFF_A };
  };
  const feedbackOf = (no: number, v2Id: string): VisitFeedback => {
    const f = testFeedback(no, v2Id);
    return { ...f, recordedAt: at(f.recordedAt), staffId: VERIFY_STAFF_A };
  };

  // ④ v1 을 한 달 쓰고 분석 — 분석일도 같은 만큼 옮긴다
  const v2Id = "verify-ver-2";
  const join1 = joinReactions(V1_PERIOD.map(visitOf), V1_PERIOD.map((n) => feedbackOf(n, v2Id)), [v1], at(T.analyze));
  const sug1 = buildSuggestions({ products: [product], versions: [v1], join: join1, asOf: at(T.analyze), followups: [] });
  const repeat = sug1.find((x) => x.kind === "repeat_discomfort");
  const follow = sug1.find((x) => x.kind === "customer_followup");
  if (!repeat || !follow) {
    // 시나리오 표가 바뀌어 ④의 제안이 안 나오면 검증 환경을 만들지 않는다 (시험이 잡는다)
    throw new Error("verify dataset: step 4 suggestions missing");
  }

  // ⑤ 담당자 승인 → 개선 시험 1건 + 고객 후속 2건, 후속은 처리완료
  const ctx = { branchId: b, now: at(T.approve), staffId: VERIFY_OWNER_ID, newId };
  const planA = planDecision(repeat, "approved", ctx);
  const planB = planDecision(follow, "approved", ctx);
  const followups: RndFollowup[] = planB.followups.map((f) => ({
    ...f,
    status: "done",
    doneAt: at(f.customerId === "test-cus-1" ? T.followupDoneC1 : T.followupDoneC5),
    doneByStaffId: VERIFY_STAFF_A,
    resultNote: "연락 완료",
  }));

  // ⑥ 제품 개선 — v2 를 만들고 v1 은 사용 종료
  const v2: ProductVersion = {
    ...shiftVersion(
      {
        ...testV2Input,
        id: v2Id,
        label: nextVersionLabel([v1], product.id),
        createdAt: `${T.v2Made}T09:00:00+09:00`,
        changeLog: [],
      },
      s,
      b,
    ),
    fromSuggestionId: repeat.id,
    createdByStaffId: VERIFY_OWNER_ID,
  };
  const retiredAt = at(`${T.v2Made}T09:30:00+09:00`);
  const v1Retired: ProductVersion = { ...v1, status: "retired", updatedAt: retiredAt };
  const log = changeEntryFor(v1, v1Retired, retiredAt, VERIFY_OWNER_ID);
  if (log) v1Retired.changeLog = [...v1.changeLog, log];

  const trials = planA.trial ? [planA.trial] : [];

  const customers: Customer[] = testCustomers.map((c) => ({
    ...c,
    name: VERIFY_SCENARIO_NAMES[c.id] ?? c.name,
    branchId: b,
    registeredAt: at(c.registeredAt),
    memo: "제품 반응 시나리오 고객 (검증용 가상 자료)",
  }));

  return {
    customers,
    visits: ALL_VISITS.map(visitOf),
    rnd: {
      products: [product],
      versions: [v1Retired, v2],
      trials,
      feedback: ALL_VISITS.map((n) => feedbackOf(n, v2.id)),
      decisions: [planA.decision, planB.decision],
      followups,
    },
  };
}

// ---------- 매장 한 벌 ----------

export interface VerifyDataset {
  customers: Customer[];
  visits: Visit[];
  memberships: Membership[];
  branches: Branch[];
  staff: Staff[];
  settings: AppSettings;
  rnd: RndState;
  /** 검증 환경 자료임을 자료 안에도 남긴다 */
  verifyDataset: { version: string; builtAt: string; scenarioShiftDays: number };
}

export function buildVerifyDataset(today: string = todayISO()): VerifyDataset {
  const care = CARE_CASES.map((c) => ({ code: c.code, f: careCaseFacts(c) })).map(({ code, f }) => ({
    customer: {
      ...f.customer,
      name: VERIFY_CARE_NAMES[code] ?? f.customer.name,
      branchId: VERIFY_BRANCH_ID,
      assignedStaffId: VERIFY_STAFF_A,
    },
    visits: f.visits.map((v) => ({ ...v, branchId: VERIFY_BRANCH_ID })),
    memberships: f.memberships.map((m) => ({ ...m, branchId: VERIFY_BRANCH_ID })),
  }));
  const scenario = buildScenarioPart(today);

  return {
    customers: [...care.map((f) => f.customer), ...scenario.customers],
    visits: [...care.flatMap((f) => f.visits), ...scenario.visits],
    memberships: care.flatMap((f) => f.memberships),
    branches: [
      {
        id: VERIFY_BRANCH_ID,
        hqId: "verify-hq",
        name: "검증 매장",
        createdAt: daysFromToday(-400),
      },
    ],
    staff: [
      { id: VERIFY_OWNER_ID, branchId: VERIFY_BRANCH_ID, name: "검증 원장", role: "owner", active: true },
      { id: VERIFY_STAFF_A, branchId: VERIFY_BRANCH_ID, name: "검증 직원 가", role: "staff", active: true },
      { id: VERIFY_STAFF_B, branchId: VERIFY_BRANCH_ID, name: "검증 직원 나", role: "staff", active: true },
    ],
    settings: {
      ...DEFAULT_SETTINGS,
      branchName: "검증 매장",
      ownerName: "검증 원장",
      // 자료 화면이 읽히도록 「크게」 — 실제 매장 자료의 기본값(DEFAULT_SETTINGS)은 그대로
      fontScale: "large",
    },
    rnd: scenario.rnd,
    verifyDataset: {
      version: VERIFY_DATASET_VERSION,
      builtAt: today,
      scenarioShiftDays: scenarioShift(today),
    },
  };
}
