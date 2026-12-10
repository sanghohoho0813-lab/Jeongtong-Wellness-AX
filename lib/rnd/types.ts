/**
 * 제품 연구 (쑥뜸 제조 · 연구개발) — 도메인 타입
 * ==============================================
 *
 * 【신규 개발 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 이 폴더(lib/rnd)는 이번에 새로 더한 것이다. 기존 신청기술 — 고객별
 * 이용주기 분석 · 관리 우선순위 계산 · 판단근거와 실행업무 자동생성 ·
 * 처리결과 축적 — 은 lib/scoring/* 에 **그대로** 있고, 여기서는 그 결과를
 * 읽기만 한다 (lib/scoring/priority.ts 는 잠금 · 수정 없음).
 *
 * 연결 고리는 하나다 — **방문 기록**.
 *   제조 버전(어떻게 만들었나) ─┐
 *                               ├─ 방문 기록(누가 · 언제 · 어느 버전을 썼나)
 *   고객 반응(어떻게 느꼈나) ───┘        └─ 기존 엔진(이용주기 · 우선순위 · 과제)
 *
 * 지어내지 않는다
 * ---------------
 * 배합 비율 · 제조조건 · 반응 값은 전부 사람이 적은 것이다. 시스템은
 * 그것을 세고 나누고 비교할 뿐, 없는 값을 채우지 않는다. 의학적 진단이나
 * 치료효과 판단은 하지 않는다 — 고객이 「느낀 것」 을 그대로 센다.
 */

/** 모듈 이름 · 판 · 시작일 — 화면과 문서가 같은 값을 쓴다 */
export const RND_MODULE = {
  name: "제품 연구 연계",
  version: "1.0",
  since: "2026-12-10",
} as const;

// ---------- 제조 기록 ----------

/**
 * 이름 · 값 · 단위 한 줄 — 원료 배합 · 규격 · 제조조건이 모두 이 모양이다.
 *
 * 값은 숫자로 적을 수 있으면 숫자(value)로 둔다. 숫자여야 조건별로 묶어
 * 비교할 수 있다. 숫자로 적을 수 없는 것(「국내산」 등)은 text 로 둔다.
 */
export interface RndParam {
  label: string;
  value?: number;
  text?: string;
  unit?: string;
}

/** 제품 사진 — 기기에서 줄인 JPEG (원본은 올리지 않는다) */
export interface RndPhoto {
  id: string;
  dataUrl: string;
  caption?: string;
  addedAt: string;
}

/** 제품 — 예: 「정통대왕쑥뜸」 */
export interface RndProduct {
  id: string;
  branchId: string;
  name: string;
  note?: string;
  createdAt: string;
  active: boolean;
}

export type VersionStatus = "trial" | "active" | "retired";

export const VERSION_STATUS_LABELS: Record<VersionStatus, string> = {
  trial: "시험 중",
  active: "현재 사용",
  retired: "사용 종료",
};

/** 한 버전 안에서 무엇을 언제 고쳤는가 — 지우지 않고 쌓는다 */
export interface RndChangeEntry {
  at: string;
  staffId?: string;
  /** 바뀐 칸 이름 — 예: ["원료 배합", "제조일자"] */
  fields: string[];
  /** 바뀐 내용 한 줄씩 — 예: "쑥 40g → 35g" */
  details?: string[];
  note?: string;
}

/**
 * 제조 버전 — 「이렇게 만들었다」 의 한 묶음.
 *
 * parentVersionId 가 있으면 그 버전을 고쳐 만든 것이다(개선 전 → 개선 후).
 * 버전 사이의 차이는 저장하지 않고 늘 두 기록을 대조해 계산한다 — 저장해
 * 두면 한쪽을 고쳤을 때 차이 기록이 거짓이 된다.
 */
export interface ProductVersion {
  id: string;
  branchId: string;
  productId: string;
  /** 예: "v1", "v2" */
  label: string;
  status: VersionStatus;
  /** 제조일자 YYYY-MM-DD */
  madeAt?: string;
  /** 제조번호(묶음 번호) */
  batchCode?: string;
  /** 원료 배합 */
  ingredients: RndParam[];
  /** 규격 — 무게 · 크기 · 두께 */
  spec: RndParam[];
  /** 제조조건 — 발효 기간 · 온도 · 건조 등 (숫자로 적어야 조건별 비교가 된다) */
  conditions: RndParam[];
  /** 제조방법 — 순서대로 */
  method?: string;
  /** 개선 전 버전 */
  parentVersionId?: string;
  /** 개선 목적 — 왜 바꿨나 */
  purpose?: string;
  photos: RndPhoto[];
  /** 승인된 개선 제안에서 시작했다면 그 제안 */
  fromSuggestionId?: string;
  createdAt: string;
  createdByStaffId?: string;
  /** 마지막으로 고친 시각 — 두 기기 기록을 합칠 때 나중 것을 고른다 */
  updatedAt?: string;
  changeLog: RndChangeEntry[];
}

// ---------- 시험 기록 ----------

export type TrialOutcome = "running" | "adopted" | "hold" | "dropped";

export const TRIAL_OUTCOME_LABELS: Record<TrialOutcome, string> = {
  running: "진행 중",
  adopted: "채택",
  hold: "추가 확인 필요",
  dropped: "채택 안 함",
};

/** 개선 시험 한 건 — 목적 · 시험조건 · 측정 · 결과 */
export interface RndTrial {
  id: string;
  branchId: string;
  /** 시험한 버전 */
  versionId: string;
  /** 비교 기준 버전 (개선 전) */
  baselineVersionId?: string;
  title: string;
  /** 개선 목적 */
  purpose: string;
  /** 시험조건 — 사람이 쓴 글 */
  conditions: string;
  /** 직원이 직접 잰 값 — 예: 타는 시간 50분 */
  measurements: RndParam[];
  /** 결과 */
  result?: string;
  outcome: TrialOutcome;
  startedAt: string;
  endedAt?: string;
  fromSuggestionId?: string;
  staffId?: string;
  createdAt: string;
  updatedAt?: string;
}

// ---------- 고객 반응 (방문 기록에 붙는다) ----------

export type Warmth = 1 | 2 | 3 | 4 | 5;
export type Satisfaction = 1 | 2 | 3 | 4 | 5;

/** 온열감 — 「알맞음」 이 가운데다. 높을수록 좋은 값이 아니다 */
export const WARMTH_LABELS: Record<Warmth, string> = {
  1: "많이 약함",
  2: "약함",
  3: "알맞음",
  4: "강함",
  5: "많이 강함",
};

export const SATISFACTION_LABELS: Record<Satisfaction, string> = {
  1: "불만",
  2: "아쉬움",
  3: "보통",
  4: "만족",
  5: "매우 만족",
};

/**
 * 불편사항 — 고객이 말한 「느낌」 그대로의 분류.
 * 몸 상태를 판정하는 말이 아니다. 무엇이 불편했는지를 세기 위한 칸이다.
 */
export type DiscomfortCode =
  | "too_hot"
  | "weak_heat"
  | "cools_fast"
  | "smell"
  | "smoke"
  | "heavy"
  | "residue"
  | "sting"
  | "other";

export const DISCOMFORT_LABELS: Record<DiscomfortCode, string> = {
  too_hot: "너무 뜨거움",
  weak_heat: "온기가 약함",
  cools_fast: "빨리 식음",
  smell: "냄새",
  smoke: "연기",
  heavy: "무겁고 답답함",
  residue: "반죽이 묻어남",
  sting: "따가움",
  other: "기타",
};

export const DISCOMFORT_CODES = Object.keys(DISCOMFORT_LABELS) as DiscomfortCode[];

/**
 * 방문 한 건의 제품 · 반응 기록.
 *
 * 방문 기록(Visit)과 **따로** 둔다. 방문 기록은 기존 신청기술(이용주기 ·
 * 우선순위)의 입력이라 모양을 바꾸지 않는다. 서버 동기화가 방문 표를
 * 통째로 바꿔 끼워도 반응 기록은 따로 남는다.
 */
export interface VisitFeedback {
  visitId: string;
  /** 사용 제품 버전 — 없으면 「모름」 */
  productVersionId?: string;
  warmth?: Warmth;
  satisfaction?: Satisfaction;
  discomforts: DiscomfortCode[];
  /** 고객이 말한 그대로 */
  comment?: string;
  recordedAt: string;
  staffId?: string;
}

// ---------- AI 제안 (규칙) · 승인 · 실행업무 ----------

export type SuggestionKind =
  | "repeat_discomfort"
  | "version_gap"
  | "condition_gap"
  | "need_sample"
  | "customer_followup";

export const SUGGESTION_KIND_LABELS: Record<SuggestionKind, string> = {
  repeat_discomfort: "반복되는 불편",
  version_gap: "버전 간 반응 차이",
  condition_gap: "제조조건별 차이",
  need_sample: "반응 기록 부족",
  customer_followup: "고객 후속 확인",
};

/** 제안의 근거 — 어떤 방문 기록을 몇 건 봤고 무엇이 빠졌는가 */
export interface SuggestionEvidence {
  visitIds: string[];
  /** 반응이 적힌 기록 수 (판단에 쓴 표본) */
  n: number;
  /** 같은 범위에서 반응이 빠진 방문 수 */
  missing: number;
  from?: string;
  to?: string;
}

export interface RndSuggestion {
  /** 같은 근거면 같은 id — 결정(승인 · 보류)을 여기에 묶는다 */
  id: string;
  kind: SuggestionKind;
  title: string;
  /** 근거 문장 — 숫자는 전부 저장된 기록에서 센 것 */
  reasons: string[];
  /** 제안하는 실행 */
  action: string;
  /** 제품을 고치는 일인가, 고객을 챙기는 일인가 */
  target: "product" | "customer";
  versionId?: string;
  compareVersionId?: string;
  customerIds?: string[];
  discomfort?: DiscomfortCode;
  conditionLabel?: string;
  evidence: SuggestionEvidence;
  /** 고객 후속 제안의 사람별 근거 — 승인하면 한 줄이 업무 하나가 된다 */
  items?: Array<{ customerId: string; visitId: string; reason: string }>;
  /** 함께 적는 주의 — 예: 「다른 조건도 함께 바뀌어 원인을 단정하지 않습니다」 */
  caution?: string;
}

export type DecisionStatus = "approved" | "rejected";

/** 담당자의 결정 — 승인해야 반영된다. 결정 당시 제안 내용을 그대로 남긴다 */
export interface SuggestionDecision {
  suggestionId: string;
  status: DecisionStatus;
  decidedAt: string;
  decidedByStaffId?: string;
  note?: string;
  snapshot: RndSuggestion;
  createdTrialId?: string;
  createdFollowupIds?: string[];
}

export type FollowupStatus = "open" | "done" | "hold";

export const FOLLOWUP_STATUS_LABELS: Record<FollowupStatus, string> = {
  open: "대기",
  done: "처리완료",
  hold: "보류",
};

/** 승인된 제안에서 만들어진 고객 후속 업무 */
export interface RndFollowup {
  id: string;
  branchId: string;
  customerId: string;
  /** 이 업무를 만든 방문(반응) */
  visitId?: string;
  suggestionId: string;
  /** 판단근거 */
  reason: string;
  /** 실행업무 */
  action: string;
  status: FollowupStatus;
  createdAt: string;
  doneAt?: string;
  doneByStaffId?: string;
  resultNote?: string;
  updatedAt?: string;
}

/** 저장되는 제품 연구 자료 한 벌 */
export interface RndState {
  products: RndProduct[];
  versions: ProductVersion[];
  trials: RndTrial[];
  feedback: VisitFeedback[];
  decisions: SuggestionDecision[];
  followups: RndFollowup[];
}

export const EMPTY_RND: RndState = {
  products: [],
  versions: [],
  trials: [],
  feedback: [],
  decisions: [],
  followups: [],
};
