/**
 * 독립 검증 시나리오 — 시험용 가상 데이터
 * ======================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * ⚠ 이 파일의 고객 · 방문 · 반응은 전부 **지어낸 시험 자료**다.
 *   - 모든 id 는 "test-" 로 시작한다. 실제 자료와 섞이면 바로 알아볼 수 있다.
 *   - 이름은 「시험고객 01」 처럼 적는다. 연락처는 비워 둔다.
 *   - 매장 저장소(localStorage) · 서버에 **절대 쓰지 않는다.** 검증 실행기는
 *     이 자료를 메모리 안에서만 쓰고 버린다.
 *   - 이 자료로 나온 숫자는 「계산이 맞게 되는가」 의 증거이지, 매장 성과가
 *     아니다. 화면 · 보고서 어디에서도 성과로 쓰지 않는다.
 *
 * 왜 난수가 아니라 표로 적었나
 * ---------------------------
 * 예상값을 사람이 손으로 계산해 확인할 수 있어야 「예상값 vs 실제값」 이
 * 의미가 있다. 아래 표의 숫자만으로 모든 예상값을 다시 셀 수 있다
 * (run.ts 의 각 예상값 옆에 계산식을 적었다).
 */

import type { Customer, Visit } from "@/lib/types";
import type {
  DiscomfortCode,
  ProductVersion,
  RndProduct,
  Satisfaction,
  VisitFeedback,
  Warmth,
} from "../types";

export const TEST_PREFIX = "test-";
export const TEST_BRANCH = "test-branch";
export const TEST_LABEL = "시험용 가상 데이터";

/** 시나리오 안의 「오늘」 — 단계마다 다르다 */
export const T = {
  /** 1~4단계: v1 을 한 달 쓰고 분석하는 날 */
  analyze: "2026-10-06",
  /** 5단계: 승인 · 후속 처리 */
  approve: "2026-10-06T18:00:00+09:00",
  followupDoneC1: "2026-10-07T15:00:00+09:00",
  followupDoneC5: "2026-10-08T15:00:00+09:00",
  /** 6단계: v2 제조 */
  v2Made: "2026-10-10",
  /** 7단계: 전후 비교하는 날 */
  compare: "2026-12-01",
} as const;

export const testProduct: RndProduct = {
  id: "test-prod-1",
  branchId: TEST_BRANCH,
  name: "시험 제품",
  createdAt: "2026-09-01T09:00:00+09:00",
  active: true,
};

/** 1단계 — 제조조건 기록 (개선 전) */
export const testV1: ProductVersion = {
  id: "test-ver-1",
  branchId: TEST_BRANCH,
  productId: testProduct.id,
  label: "v1",
  status: "active",
  madeAt: "2026-09-01",
  batchCode: "T-0901",
  ingredients: [
    { label: "쑥", value: 40, unit: "g" },
    { label: "특제 반죽", value: 300, unit: "g" },
  ],
  spec: [
    { label: "무게", value: 340, unit: "g" },
    { label: "크기", value: 20, unit: "cm" },
  ],
  conditions: [
    { label: "발효 기간", value: 7, unit: "일" },
    { label: "건조 기간", value: 10, unit: "일" },
  ],
  method: "반죽 발효 → 거즈 위에 펴기 → 쑥 올리기",
  photos: [],
  createdAt: "2026-09-01T09:00:00+09:00",
  changeLog: [],
};

/** 6단계 — 제품 개선 (개선 후): 쑥 40→35g, 발효 7→10일 두 가지만 바꾼다 */
export const testV2Input: Omit<ProductVersion, "id" | "label" | "createdAt" | "changeLog"> = {
  branchId: TEST_BRANCH,
  productId: testProduct.id,
  status: "active",
  madeAt: T.v2Made,
  batchCode: "T-1010",
  ingredients: [
    { label: "쑥", value: 35, unit: "g" },
    { label: "특제 반죽", value: 300, unit: "g" },
  ],
  spec: [
    { label: "무게", value: 340, unit: "g" },
    { label: "크기", value: 20, unit: "cm" },
  ],
  conditions: [
    { label: "발효 기간", value: 10, unit: "일" },
    { label: "건조 기간", value: 10, unit: "일" },
  ],
  method: "반죽 발효 → 거즈 위에 펴기 → 쑥 올리기",
  parentVersionId: testV1.id,
  purpose: "「너무 뜨거움」 반응 줄이기",
  photos: [],
};

export const testCustomers: Customer[] = Array.from({ length: 8 }, (_, i) => ({
  id: `test-cus-${i + 1}`,
  branchId: TEST_BRANCH,
  name: `시험고객 ${String(i + 1).padStart(2, "0")}`,
  phone: "",
  registeredAt: "2026-08-20",
  focusBodyParts: [],
}));

/**
 * 방문 표 — [번호, 고객, 날짜, 실제 쓴 버전, 온열감, 만족도, 불편, 직원 메모]
 *
 * 온열감·만족도가 "-" 이면 그 방문은 반응을 적지 않은 것(누락)이다.
 * 버전은 적었지만 반응은 비운 방문이 두 건(6번 · 17번) 있다.
 * 21 · 22번은 v2 를 만든 뒤에도 남은 v1 재고를 쓴 방문이다 (재고 겹침).
 * 직원 메모는 기존 방식(자유 메모)이 무엇을 놓치는지 보려고 적었다.
 */
type Row = [
  no: number,
  customer: number,
  date: string,
  version: 1 | 2,
  warmth: Warmth | "-",
  satisfaction: Satisfaction | "-",
  discomforts: DiscomfortCode[],
  memo: string,
];

export const VISIT_TABLE: Row[] = [
  // ── v1 사용 기간 (1~4단계) ──
  [1, 1, "2026-09-05", 1, 5, 3, ["too_hot"], "뜨겁다고 하심"],
  [2, 2, "2026-09-06", 1, 4, 3, [], "편안하다고 하심"],
  [3, 3, "2026-09-08", 1, 5, 2, ["too_hot"], "열감이 세다고 함"],
  [4, 4, "2026-09-10", 1, 3, 4, [], "뜨거운 차 드림, 편안해하심"],
  [5, 5, "2026-09-12", 1, 5, 2, ["too_hot", "smell"], "화끈거린다고 하심, 냄새 얘기"],
  [6, 6, "2026-09-15", 1, "-", "-", [], ""],
  [7, 1, "2026-09-20", 1, 4, 3, ["too_hot"], "좀 뜨거웠다고"],
  [8, 2, "2026-09-25", 1, 3, 4, [], ""],
  [9, 3, "2026-10-01", 1, 4, 3, [], "괜찮았다고 함"],
  [10, 4, "2026-10-05", 1, 3, 4, [], ""],
  // ── v2 제조(10.10) 이후 (6~7단계) ──
  [11, 1, "2026-10-12", 2, 3, 4, [], "지난번보다 낫다고 하심"],
  [12, 2, "2026-10-14", 2, 3, 4, [], ""],
  [13, 3, "2026-10-15", 2, 4, 4, [], ""],
  [14, 5, "2026-10-16", 2, 3, 4, [], "괜찮다고 하심"],
  [15, 7, "2026-10-18", 2, 3, 5, [], "좋았다고 하심"],
  [16, 4, "2026-10-20", 2, 3, 5, [], ""],
  [17, 8, "2026-10-22", 2, "-", "-", [], ""],
  [18, 1, "2026-10-28", 2, 4, 4, ["too_hot"], "중간에 뜨겁다 하셔서 수건 덧댐"],
  [19, 3, "2026-11-05", 2, 3, 5, [], ""],
  [20, 7, "2026-11-20", 2, 3, 4, [], ""],
  [21, 6, "2026-10-11", 1, 5, 2, ["too_hot"], "열이 너무 세다고"],
  [22, 8, "2026-10-13", 1, 4, 3, [], ""],
];

const visitId = (no: number) => `test-vis-${String(no).padStart(2, "0")}`;
export const vid = visitId;

export function testVisit(no: number): Visit {
  const r = VISIT_TABLE.find((x) => x[0] === no)!;
  return {
    id: visitId(no),
    branchId: TEST_BRANCH,
    customerId: `test-cus-${r[1]}`,
    visitedAt: `${r[2]}T11:00:00+09:00`,
    type: "visit",
    programName: "시험 프로그램",
    bodyParts: [],
    reaction: r[7] || undefined,
  };
}

/** 개선 방식의 기록 — 방문마다 버전 · 반응을 칸으로 적는다 */
export function testFeedback(no: number, v2Id: string): VisitFeedback {
  const r = VISIT_TABLE.find((x) => x[0] === no)!;
  return {
    visitId: visitId(no),
    productVersionId: r[3] === 1 ? testV1.id : v2Id,
    warmth: r[4] === "-" ? undefined : r[4],
    satisfaction: r[5] === "-" ? undefined : r[5],
    discomforts: r[6],
    recordedAt: `${r[2]}T12:00:00+09:00`,
  };
}

/** 그 방문이 실제로 쓴 버전 (정답) */
export function truthVersion(no: number): 1 | 2 {
  return VISIT_TABLE.find((x) => x[0] === no)![3];
}

/** 그 방문이 실제로 「너무 뜨거움」 이었는가 (정답) */
export function truthTooHot(no: number): boolean {
  return VISIT_TABLE.find((x) => x[0] === no)![6].includes("too_hot");
}

export const V1_PERIOD = VISIT_TABLE.filter((r) => r[0] <= 10).map((r) => r[0]);
export const ALL_VISITS = VISIT_TABLE.map((r) => r[0]);
