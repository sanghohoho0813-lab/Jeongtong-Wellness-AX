/**
 * 비교시험 A — 고객관리 판단 비교 · 시험용 가상 고객과 정답표
 * ============================================================
 *
 * 【2차 고도화 · 2026-12-10】 이 파일은 **실행기(care-compare.ts)보다 먼저**
 * 커밋한다. 정답과 예상 수치가 결과를 보기 전에 정해졌다는 기록을 git 에 남기려는 것이다.
 *
 * ⚠ 전부 지어낸 시험 자료다.
 *   - id 는 "test-a-" 로 시작한다. 이름은 「검증고객 A01」, 연락처는 비운다.
 *   - 날짜는 「오늘로부터 며칠 전」 으로만 적는다(실행하는 날에 맞춰 다시 만든다).
 *     그래서 언제 돌려도 같은 결과가 나온다.
 *   - 매장 저장소 · 서버에 쓰지 않는다. 이 숫자는 「판단 방식이 어떻게 갈리는가」
 *     의 증거이지 매장 성과가 아니다.
 *
 * ── 정답(현장 업무 기준)은 어떻게 정했나 ──
 * 「오늘 연락해야 하는 고객」 을 아래 FIELD_RULES 여섯 문장으로 먼저 적고, 고객마다
 * 그 문장에 비추어 손으로 정답을 매겼다. 기준값은 매장 설정의 기본값
 * (장기 미방문 45일 · 이용권 임박 2회 · 예정일 여유 3일 · 신규 14일 · 기본 주기 14일)을
 * 그대로 쓴다 — 시험을 위해 새로 고른 숫자가 없다.
 *
 * 이 업무 기준은 복합조건 판단(lib/scoring/priority.ts)이 구현하려는 기준과 **출처가
 * 같다.** 그래서 시험 A 가 보여 주는 것은
 *   ① 고정 기간 방식이 이 업무 기준을 얼마나 놓치거나 지나치게 고르는가
 *   ② 복합조건 판단이 이 업무 기준을 실제로 정확히 구현했는가 (못 한 곳까지 그대로)
 * 이다. 업무 기준 자체가 맞는지(연락한 분이 실제로 다시 오시는지)는 실제 운영
 * 기록으로만 확인할 수 있다 — 이 시험의 범위 밖이다.
 *
 * ── 고정 기간 방식이 불리하지 않게 ──
 * 고정 기간은 한 값만 쓰지 않고 7 · 14 · 21 · 30일 네 값을 모두 돌린다. 그중 가장 잘
 * 맞는 값과 견준다. 방문 기록이 없는 분은 등록일부터 센다(고정 방식도 새로 오신 분을
 * 잡을 기회를 준다).
 */

export const CARE_TEST_PREFIX = "test-a-";
export const CARE_TEST_BRANCH = "test-branch";

/** 현장 업무 기준 — 「오늘 연락해야 하는 고객」 */
export type FieldRule = "R1" | "R1x" | "R2" | "R3" | "R4" | "R5" | "R6";

export const FIELD_RULES: Record<FieldRule, string> = {
  R1: "방문이 2회 이상이라 평소 방문주기를 알 수 있고, 마지막 방문 뒤 지난 날이 그 주기보다 길다",
  R1x: "방문이 1회뿐이고 잡아 둔 예정일도 없으면, 매장 기본 주기(14일)를 넘겼을 때 연락한다",
  R2: "잡아 둔 다음 관리 예정일이 3일 안으로 다가왔거나 이미 지났다",
  R3: "쓰고 있는 이용권이 1~2회 남았거나, 최근 4개월 안에 산 이용권을 다 쓰고 새 이용권이 없다",
  R4: "등록한 지 14일이 안 된 새 고객이고 아직 1회 이하로 오셨다",
  R5: "마지막 기록이 3주 안의 상담이고, 다음 예정일이 잡혀 있지 않다",
  R6: "마지막 방문 뒤 45일 이상 지났다 (장기 미방문)",
};

/**
 * 할 일의 종류 — 「왜 연락하는가」 에 따라 전화에서 할 말이 다르다.
 * 고정 기간 방식은 사유를 모르므로 언제나 「방문 안내」 하나다.
 */
export type ActionKind = "방문 안내" | "이용권 안내" | "첫 이용 확인" | "상담 후속";

export const RULE_ACTION: Record<FieldRule, ActionKind> = {
  R1: "방문 안내",
  R1x: "방문 안내",
  R2: "방문 안내",
  R6: "방문 안내",
  R3: "이용권 안내",
  R4: "첫 이용 확인",
  R5: "상담 후속",
};

/** 고정 기간 방식이 내세우는 근거(「N일 안 오심」)가 맞는 사유 */
export const TIME_BASED_RULES: FieldRule[] = ["R1", "R1x", "R6"];

export interface CareCase {
  /** A01 ~ A20 */
  code: string;
  /** 이 고객을 넣은 까닭 */
  purpose: string;
  /** 오늘 기준 등록일 (며칠 전, 음수) */
  registered: number;
  /** 이용 방문 날짜들 (며칠 전, 음수) */
  visits: number[];
  /** 상담 기록 날짜들 */
  consults?: number[];
  /** 다음 관리 예정일 (오늘 기준 +/- 일). 없으면 잡혀 있지 않음 */
  nextManage?: number;
  /** 이용권 — 사용 중이면 remaining > 0, 다 썼으면 exhausted */
  membership?: { total: number; remaining: number; purchased: number; exhausted?: boolean };
  /** ── 정답 (손으로 매김) ── */
  needs: boolean;
  /** 해당하는 업무 기준 (needs=false 면 빈 배열) */
  rules: FieldRule[];
}

/**
 * 시험 고객 20명.
 * 「며칠 전」 계산: 마지막 이용 방문(없으면 등록일)에서 오늘까지.
 */
export const CARE_CASES: CareCase[] = [
  {
    code: "A01", purpose: "7일마다 오시던 분이 14일째 안 오심 (고정 14일 방식도 잡는 경우)",
    registered: -400, visits: [-42, -35, -28, -21, -14], nextManage: -7,
    needs: true, rules: ["R1", "R2"],
  },
  {
    code: "A02", purpose: "30일마다 오시는 분이 14일째 — A01 과 「안 오신 날」 은 같지만 연락할 때가 아님",
    registered: -400, visits: [-104, -74, -44, -14], nextManage: 16,
    needs: false, rules: [],
  },
  {
    code: "A03", purpose: "7일 주기인데 10일째 — 고정 14일이면 놓침",
    registered: -400, visits: [-38, -31, -24, -17, -10], nextManage: -3,
    needs: true, rules: ["R1", "R2"],
  },
  {
    code: "A04", purpose: "주기 안(21일 중 10일)이지만 이용권이 1회 남음",
    registered: -400, visits: [-73, -52, -31, -10], nextManage: 11,
    membership: { total: 10, remaining: 1, purchased: -90 },
    needs: true, rules: ["R3"],
  },
  {
    code: "A05", purpose: "5일 전 처음 오신 새 고객 — 첫 이용 뒤 확인",
    registered: -5, visits: [-5], nextManage: 9,
    needs: true, rules: ["R4"],
  },
  {
    code: "A06", purpose: "6일 전 상담만 하고 예약 없음 (방문 기록 없음)",
    registered: -6, visits: [], consults: [-6],
    needs: true, rules: ["R4", "R5"],
  },
  {
    code: "A07", purpose: "60일째 안 오심 (장기 미방문) — 어느 방식이든 잡아야 함",
    registered: -400, visits: [-120, -90, -60], nextManage: -30,
    needs: true, rules: ["R1", "R2", "R6"],
  },
  {
    code: "A08", purpose: "30일 주기 단골, 5일 전 다녀가심 — 연락할 것 없음",
    registered: -400, visits: [-95, -65, -35, -5], nextManage: 25,
    needs: false, rules: [],
  },
  {
    code: "A09", purpose: "21일 주기, 15일째 — 아직 주기 안",
    registered: -400, visits: [-78, -57, -36, -15], nextManage: 6,
    needs: false, rules: [],
  },
  {
    code: "A10", purpose: "28일 주기, 20일째 — 아직 주기 안",
    registered: -400, visits: [-104, -76, -48, -20], nextManage: 8,
    needs: false, rules: [],
  },
  {
    code: "A11", purpose: "경계 — 14일 주기에 딱 14일째, 예정일이 오늘",
    registered: -400, visits: [-56, -42, -28, -14], nextManage: 0,
    needs: true, rules: ["R2"],
  },
  {
    code: "A12", purpose: "경계 — 예정일이 내일(3일 안), 9일째",
    registered: -400, visits: [-39, -29, -19, -9], nextManage: 1,
    needs: true, rules: ["R2"],
  },
  {
    code: "A13", purpose: "이용권을 다 쓰고 새로 사지 않음 (주기는 딱 맞음)",
    registered: -400, visits: [-60, -45, -30, -15], nextManage: 10,
    membership: { total: 4, remaining: 0, purchased: -60, exhausted: true },
    needs: true, rules: ["R3"],
  },
  {
    code: "A14", purpose: "15회 오신 단골, 10일 주기에 13일째 — 고정 14일이면 놓침",
    registered: -400,
    visits: Array.from({ length: 15 }, (_, i) => -13 - 10 * (14 - i)),
    nextManage: -3,
    needs: true, rules: ["R1", "R2"],
  },
  {
    code: "A15", purpose: "14일 주기, 7일 전 다녀가심, 이용권 넉넉",
    registered: -400, visits: [-35, -21, -7], nextManage: 7,
    membership: { total: 10, remaining: 6, purchased: -40 },
    needs: false, rules: [],
  },
  {
    code: "A16", purpose: "40일 주기(방문 2회), 25일째 — 아직 주기 안",
    registered: -400, visits: [-65, -25], nextManage: 15,
    needs: false, rules: [],
  },
  {
    code: "A17", purpose: "한 번 오시고 30일째, 예정일도 없음 (옛 명부에서 옮겨 온 경우)",
    registered: -200, visits: [-30],
    needs: true, rules: ["R1x"],
  },
  {
    code: "A18", purpose: "주기 안(10일 중 10일)이지만 이용권 2회 남음",
    registered: -400, visits: [-30, -20, -10], nextManage: 5,
    membership: { total: 10, remaining: 2, purchased: -60 },
    needs: true, rules: ["R3"],
  },
  {
    code: "A19", purpose: "20일 전 첫 방문, 4일 전 상담하고 6일 뒤 예약 잡음 — 연락할 것 없음",
    registered: -20, visits: [-20], consults: [-4], nextManage: 6,
    needs: false, rules: [],
  },
  {
    code: "A20", purpose: "28일 주기, 44일째 (장기 미방문 하루 전)",
    registered: -400, visits: [-100, -72, -44], nextManage: -16,
    needs: true, rules: ["R1", "R2"],
  },
];

/** 비교하는 고정 기간 (일) — 하나만 고르면 고정 방식에 불리할 수 있어 넷 다 돌린다 */
export const FIXED_PERIODS = [7, 14, 21, 30] as const;

export type MethodKey = "fixed7" | "fixed14" | "fixed21" | "fixed30" | "composite";

export interface MethodExpectation {
  /** 관리 대상으로 고른 수 */
  selected: number;
  /** 정답이 「연락 필요」 인데 고르지 않은 수 */
  missed: number;
  /** 정답이 「필요 없음」 인데 고른 수 */
  over: number;
  /** 맞게 고른 분 중 내세운 근거가 실제 사유와 맞는 수 */
  reasonMatched: number;
  /** 맞게 고른 분 중 할 일 종류가 실제 사유와 맞는 수 */
  actionMatched: number;
  /** 놓친 고객 코드 */
  missedCodes: string[];
  /** 지나치게 고른 고객 코드 */
  overCodes: string[];
}

/**
 * 예상 결과 — 위 표만 보고 손으로 센 값 (실행 전에 적음).
 *
 * 마지막 방문 뒤 지난 날:
 *   A01 14 · A02 14 · A03 10 · A04 10 · A05 5 · A06 6(등록일부터) · A07 60 · A08 5 · A09 15
 *   A10 20 · A11 14 · A12 9 · A13 15 · A14 13 · A15 7 · A16 25 · A17 30 · A18 10 · A19 20 · A20 44
 * 정답 「연락 필요」 13명: A01 A03 A04 A05 A06 A07 A11 A12 A13 A14 A17 A18 A20
 *
 * 복합조건 판단은 A17 을 놓칠 것으로 예상한다 — priority.ts 는 방문이 2회 이상일 때만
 * 주기 초과를 보고(115~119행), 방문 1회 · 예정일 없음 · 45일 미만이면 걸리는 조건이 없다.
 * 매장 설정의 「기본 관리주기 (방문이력 부족 시)」 설명과 어긋나는 곳이다. 잠긴 엔진이라
 * 고치지 않고 그대로 드러낸다.
 */
export const EXPECTED: Record<MethodKey, MethodExpectation> = {
  fixed7: {
    selected: 17, missed: 2, over: 6, reasonMatched: 6, actionMatched: 8,
    missedCodes: ["A05", "A06"],
    overCodes: ["A02", "A09", "A10", "A15", "A16", "A19"],
  },
  fixed14: {
    selected: 11, missed: 7, over: 5, reasonMatched: 4, actionMatched: 5,
    missedCodes: ["A03", "A04", "A05", "A06", "A12", "A14", "A18"],
    overCodes: ["A02", "A09", "A10", "A16", "A19"],
  },
  fixed21: {
    selected: 4, missed: 10, over: 1, reasonMatched: 3, actionMatched: 3,
    missedCodes: ["A01", "A03", "A04", "A05", "A06", "A11", "A12", "A13", "A14", "A18"],
    overCodes: ["A16"],
  },
  fixed30: {
    selected: 3, missed: 10, over: 0, reasonMatched: 3, actionMatched: 3,
    missedCodes: ["A01", "A03", "A04", "A05", "A06", "A11", "A12", "A13", "A14", "A18"],
    overCodes: [],
  },
  composite: {
    selected: 12, missed: 1, over: 0, reasonMatched: 12, actionMatched: 12,
    missedCodes: ["A17"],
    overCodes: [],
  },
};

/** 고정 기간 중 틀린 수(놓침 + 지나침)가 가장 적은 값 — 예상: 7일 (2 + 6 = 8건) */
export const EXPECTED_BEST_FIXED: MethodKey = "fixed7";
