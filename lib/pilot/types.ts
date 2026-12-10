/**
 * 현장 실증 — 자료 모양
 * =====================
 *
 * 【개발 마감 · 공식 접수일(2026-10-19) 뒤 추가 — 날짜는 커밋 기록 기준】
 *
 * 실제 매장에서 「기존 관리방식」 과 「복합조건 판단(기존 신청기술)」 이 같은 날
 * 누구를 골랐는지 날짜별로 남기고, 직원이 실제로 연락한 결과를 붙여 둔다.
 *
 * 지키는 것
 *   · 판단 엔진(lib/scoring/priority.ts)은 **부르기만** 한다. 고치지 않는다.
 *   · 기존 방식 규칙은 시험 E 의 「점검표 (14일)」 를 그대로 옮긴 것이다
 *     (lib/pilot/legacy.ts — 126명에서 시험 E 와 같은 분을 고르는지 단위시험으로 확인).
 *   · 결과는 직원이 누른 것만 남는다. 반응 · 성과를 지어 넣는 코드는 없다.
 *   · 명단은 그날 처음 연 때 한 번 저장하고 다시 고치지 않는다 (결과를 보고
 *     명단을 바꾸는 일을 막는다). 직원이 「기존 방식이라면 연락했을 분」 을
 *     그날 안에 더하는 것만 허용하고, 더한 시각을 남긴다.
 */

import type { TaskCategory } from "@/lib/types";

export const PILOT_VERSION = "1.0";

/** 직원이 남기는 결과 — 「오늘 챙길 고객」 처리결과 넷 + 연락 원치 않음 + 보류 */
export type PilotResult =
  | "contacted"
  | "reserved"
  | "no_answer"
  | "not_needed"
  | "declined"
  | "hold";

export const PILOT_RESULT_LABELS: Record<PilotResult, string> = {
  contacted: "연락 완료",
  reserved: "재방문 예약",
  no_answer: "부재 · 미응답",
  not_needed: "연락 불필요",
  declined: "연락 원치 않음",
  hold: "보류",
};

/** 실증 화면에서 바로 누르는 결과 (보류는 「오늘 챙길 고객」 에서만) */
export const PILOT_QUICK_RESULTS: PilotResult[] = [
  "contacted",
  "reserved",
  "no_answer",
  "not_needed",
  "declined",
];

/** 기존 방식(점검표) 규칙의 기준값 — 저장할 때 그날 명단에 함께 적는다 */
export interface LegacyParams {
  /** 마지막 방문(없으면 등록일) 뒤 이 일수 이상이면 */
  days: number;
  /** 예약일이 이 일수 안이거나 지났으면 */
  planWindowDays: number;
  /** 남은 횟수가 이 수 이하이면 */
  membershipLowCount: number;
  /** 다 쓴 이용권을 「최근」 으로 보는 기간 */
  recentPurchaseDays: number;
  /** 등록 이 일수 안 새 고객(방문 1회 이하) */
  newCustomerDays: number;
}

/** 명단 한 줄 */
export interface PilotItem {
  customerId: string;
  /** 이 방식이 내세운 근거 (엔진 근거 문장 · 점검표 칸) */
  reasons: string[];
  /** 할 일 한 줄 */
  action: string;
  /** 시스템 명단만 — 순위(1부터) · 점수 · 관리 유형 */
  rank?: number;
  score?: number;
  category?: TaskCategory;
  /** 기존 명단만 — 규칙이 골랐나, 직원이 그날 더했나 */
  by?: "rule" | "staff";
  /** 직원이 더한 시각 (by = staff) */
  addedAt?: string;
  /** 저장할 때 앞으로 잡힌 예정일이 있었나 — 「지나친 연락」 을 셀 때 쓴다 */
  hadPlan: boolean;
}

/** 하루치 두 명단 */
export interface PilotDay {
  /** YYYY-MM-DD (매장 기기 날짜) */
  date: string;
  /** 처음 저장한 시각 — 아침 업무 전인지 확인할 수 있게 */
  savedAt: string;
  savedBy?: string;
  /** 그날 등록 고객 수 (분모) */
  customersTotal: number;
  legacyLabel: string;
  legacyParams: LegacyParams;
  engineLabel: string;
  legacy: PilotItem[];
  system: PilotItem[];
  /** 저장할 때 「연락 원치 않음」 이었던 분 — 명단에는 남기되 연락은 하지 않는다 */
  optedOut: string[];
  /** 검증용 가상 자료 환경에서 만든 날 */
  virtual?: boolean;
}

/** 그날 그 고객에게 실제로 한 일 */
export interface PilotOutcome {
  date: string;
  customerId: string;
  result: PilotResult;
  at: string;
  staffId?: string;
  note?: string;
  /** 어디서 눌렀나 — 「오늘 챙길 고객」 처리완료 · 보류 / 실증 화면 */
  via: "task" | "pilot";
}

export interface PilotState {
  enabled: boolean;
  startedAt?: string;
  stoppedAt?: string;
  days: PilotDay[];
  outcomes: PilotOutcome[];
}

export const EMPTY_PILOT: PilotState = { enabled: false, days: [], outcomes: [] };

/**
 * 고객의 연락 의사 — 「먼저 연락하지 말아 주세요」.
 *
 * 실증과 상관없이 고객 한 분의 뜻이므로 실증 자료와 따로 둔다.
 * 해제해도 줄을 지우지 않고 optOut=false 로 바꿔 언제 바뀌었는지 남긴다.
 */
export interface ContactPref {
  customerId: string;
  optOut: boolean;
  /** 처음 원치 않는다고 하신 날 (YYYY-MM-DD) */
  since?: string;
  changedAt: string;
  staffId?: string;
  note?: string;
}
