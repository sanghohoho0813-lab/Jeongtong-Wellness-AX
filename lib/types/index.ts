/**
 * 정통대왕쑥뜸원 Wellness AX Platform — 도메인 타입
 *
 * 장기 확장 구조: HQ → Branch → Staff → Customer → Visit / Activity
 * 현재는 1개 지점이지만 모든 엔티티는 branchId를 가진다.
 * 추후 Supabase 테이블과 1:1 매핑을 염두에 둔 구조.
 */

// ---------- 조직 ----------

export interface Branch {
  id: string;
  hqId: string;
  name: string;
  address?: string;
  phone?: string;
  openHours?: string;
  createdAt: string; // ISO date
}

export type StaffRole = "owner" | "manager" | "staff";

export interface Staff {
  id: string;
  branchId: string;
  name: string;
  role: StaffRole;
  phone?: string;
  active: boolean;
}

// ---------- 고객 ----------

export type CustomerStatus =
  | "new" // 신규 (첫 방문 후 초기 관리 기간)
  | "active" // 활성 (정상 주기 방문 중)
  | "at_risk" // 이탈 위험 (평균 주기 초과)
  | "dormant"; // 장기 미방문

export interface Customer {
  id: string;
  branchId: string;
  name: string;
  phone: string;
  /**
   * 서버가 이 연락처를 가려서 내려 줬는가.
   *
   * 직원(STAFF) 세션에서는 원문 대신 `010-****-5678` 이 온다. 이 표시가
   * 있으면 앱은 그 값을 **절대 서버로 되돌려 쓰지 않는다** — 가린 값을
   * 그대로 밀어 넣으면 원본 번호가 별표로 덮여 사라지기 때문이다.
   * (Supabase: customers_view.phone_masked)
   */
  phoneMasked?: boolean;
  gender?: "female" | "male" | "other";
  birthYear?: number;
  registeredAt: string; // ISO date
  assignedStaffId?: string;
  /**
   * 연령대 — 기존 고객차트가 생년이 아니라 "60대"처럼 대(帶)로 적혀 있다.
   * 없는 생년을 지어내지 않기 위해 적힌 그대로 따로 보관한다.
   * (Supabase: customers.age_group text)
   */
  ageGroup?: string;
  /**
   * 고객 원문 상담메모 — 고객이 처음 이야기한 내용을 **그대로** 옮겨 둔 것.
   *
   * 여기에는 고객이 쓴 신체 표현이 그대로 들어올 수 있다.
   * 시스템은 이 글을 읽어 상태를 판정하거나 무엇을 하라고 권하지 않는다.
   * 우선순위·매출기회 계산에 입력으로 넣지 않으며, 화면에서도 항상
   * "고객이 말한 그대로"라는 것을 밝혀 보여준다.
   * (Supabase: customers.consultation_note text)
   */
  consultationNote?: string;
  memo?: string; // 일반 특이사항
  /**
   * preferredCareAreas — 고객 프로필 기준 "주요 케어 부위".
   * 고객이 평소 집중 관리를 원하는 장기적인 선호 부위이며,
   * 고객 프로필(고객 상세 / 등록)에서만 수정한다.
   * 방문별 실제 케어 부위는 Visit.bodyParts(visitCareAreas)에 별도로 쌓인다.
   * (Supabase: customers.focus_body_parts jsonb)
   */
  focusBodyParts: BodyPartRecord[];
  nextManageDate?: string; // 다음 관리 예정일 (ISO date)
  /**
   * 다음 관리 예정 시간 ("HH:mm", 24시간 표기).
   * 화면에서는 오전/오후로 변환해 표시하며, 날짜 없이 시간만 저장하지 않는다.
   * (Supabase: customers.next_management_time time)
   */
  nextManageTime?: string;
  lastContactDate?: string; // 마지막 연락일
  tags?: string[];
  /**
   * 케어 선호 · 특이사항 (고객 감동 포인트).
   * 현장에서 직원이 기록해 두고, 다음 방문 때 확인·반영한다.
   * (Supabase: customer_preferences 테이블로 분리 예정)
   */
  preferences?: CarePreference[];
}

// ---------- 케어 선호 · 특이사항 ----------

export type PreferenceCategory =
  | "temperature" // 온도
  | "pressure" // 강도
  | "position" // 자세 / 체위
  | "environment" // 환경 (음악·조명·온도)
  | "beverage" // 음료
  | "conversation" // 대화 성향
  | "caution" // 주의사항
  | "etc"; // 기타

export const PREFERENCE_CATEGORY_LABELS: Record<PreferenceCategory, string> = {
  temperature: "온도",
  pressure: "강도",
  position: "자세",
  environment: "환경",
  beverage: "음료",
  conversation: "대화",
  caution: "주의사항",
  etc: "기타",
};

export interface CarePreference {
  id: string;
  category: PreferenceCategory;
  /** 예: "쑥뜸 온도는 살짝 낮게", "대화보다 조용한 편을 선호" */
  note: string;
  createdAt: string;
  createdByStaffId?: string;
  /** 특히 중요해 매 방문 확인이 필요한 항목 */
  pinned?: boolean;
}

// ---------- 신체 부위 ----------

/** 1차 부위 구분. 향후 세부 부위 확장은 subPart 필드로. */
export type BodyPart =
  | "neck_shoulder"
  | "back"
  | "waist"
  | "abdomen"
  | "pelvis_hip"
  | "arm"
  | "knee"
  | "leg"
  | "foot_ankle"
  | "etc";

export type BodySide = "left" | "right" | "both";

export interface BodyPartRecord {
  part: BodyPart;
  side?: BodySide; // 향후 좌/우 구분 확장용 (현재 UI는 both 기본)
  subPart?: string; // 향후 세부 부위 확장용
  note?: string;
}

export const BODY_PART_LABELS: Record<BodyPart, string> = {
  neck_shoulder: "목/어깨",
  back: "등",
  waist: "허리",
  abdomen: "복부",
  pelvis_hip: "골반/엉덩이",
  arm: "팔",
  knee: "무릎",
  leg: "다리",
  foot_ankle: "발/발목",
  etc: "기타",
};

// ---------- 서비스 · 상품 (가격 Master) ----------

/**
 * 매장이 실제로 판매하는 서비스·이용권 한 줄.
 *
 * 예전에는 프로그램명과 금액이 화면 코드 안에 흩어져 박혀 있었다.
 * 그래서 가격이 바뀌면 개발자가 코드를 고쳐야 했고, 화면마다 값이 달라질
 * 수 있었다. 실제 매장 가격표를 이 한 곳에 두고 이용권 등록·방문 기록이
 * 모두 여기를 보게 한다.
 *
 * 매장 가격표에 없는 항목(유효기간·할인율·환불규정 등)은 만들지 않는다.
 * (Supabase: service_products)
 */
export interface ServiceProduct {
  id: string;
  branchId: string;
  /** 상품명 — 예: "대왕쑥뜸 10회권" */
  name: string;
  /** 제공 서비스명 — 방문 기록의 프로그램과 같은 값을 쓴다 */
  serviceName: string;
  /** 제공 횟수 (1 이면 단회 이용) */
  sessionCount: number;
  /** 판매가 (원) */
  price: number;
  active: boolean;
  sortOrder: number;
  /**
   * 이 값의 출처.
   *  price_sheet — 매장 가격표에서 그대로 옮긴 것
   *  manual      — 운영 중에 매장이 직접 추가한 것
   */
  source: "price_sheet" | "manual";
}

// ---------- 이용권 ----------

export type MembershipStatus = "active" | "exhausted" | "expired";

export interface Membership {
  id: string;
  branchId: string;
  customerId: string;
  programName: string; // 예: 쑥뜸 케어 10회권
  totalCount: number;
  remainingCount: number;
  purchasedAt: string;
  expiresAt?: string;
  price: number; // 원 단위
  status: MembershipStatus;
}

// ---------- 방문 / 이용 ----------

export type VisitType = "visit" | "consult"; // 이용 방문 / 상담

export interface Visit {
  id: string;
  branchId: string;
  customerId: string;
  staffId?: string;
  visitedAt: string; // ISO datetime
  type: VisitType;
  programName?: string; // 이용한 프로그램
  membershipId?: string; // 차감된 이용권
  /**
   * visitCareAreas — 이 방문 회차에서 실제 기록된 케어 부위.
   * 방문/상담 기록 입력 시에만 저장되며, 과거 방문을 다시 열면
   * 그 당시 선택한 부위가 그대로 표시된다 (방문별 스냅샷).
   * 고객 프로필의 주요 케어 부위(focusBodyParts)와는 독립적이다.
   * (Supabase: visits.body_parts jsonb)
   */
  bodyParts: BodyPartRecord[];
  reaction?: string; // 고객 반응/메모
  amount?: number; // 현장 결제 금액 (이용권 외)
  nextManageDate?: string; // 이 방문에서 잡은 다음 관리 예정일
  nextManageTime?: string; // 다음 관리 예정 시간 ("HH:mm")
  /** 이번 방문에서 확인·반영한 케어 선호 항목 (CarePreference.id) */
  appliedPreferenceIds?: string[];
}

// ---------- AX 매출기회 ----------

/**
 * AX 매출기회 — 기존 고객의 실제 이용 데이터에서
 * 재방문 / 이용권 재등록으로 이어질 수 있는 관리 대상을 식별한 결과.
 *
 * 중요: Priority Score(지금 관리가 필요한가)와는 별개의 파생 분류다.
 *  - Priority Score : "지금 챙겨야 하는 고객인가"
 *  - 매출기회       : "챙기면 기존 매출로 이어질 수 있는가"
 * 두 값은 서로 덮어쓰지 않으며, 화면에서도 구분해 표시한다.
 */
export type SalesOpportunityType =
  | "renewal" // 이용권 재등록 기회
  | "revisit" // 재방문 기회
  | "none"; // 해당 없음

export type OpportunityLevel = "high" | "normal" | "none";

export interface SalesOpportunity {
  type: SalesOpportunityType;
  level: OpportunityLevel;
  /** 화면 표기 — "재등록 기회" / "재방문 기회" */
  label: string;
  /** 왜 매출기회로 판단했는지 (저장된 데이터에서 계산한 사실만) */
  reasons: string[];
  /** 권장 실행 — "이용권 재등록 안내 권장" 등 */
  action: string;
}

export const OPPORTUNITY_LABELS: Record<SalesOpportunityType, string> = {
  renewal: "재등록 기회",
  revisit: "재방문 기회",
  none: "해당 없음",
};

// ---------- 오늘의 실행 브리핑 ----------

export type TaskCategory =
  | "revisit_due" // 재방문 예정
  | "dormant" // 장기 미방문
  | "membership_low" // 이용권 잔여 임박
  | "new_followup" // 신규 고객 후속관리
  | "consult_no_booking" // 상담 후 미예약
  | "focus_care"; // 집중 관리 대상

/**
 * RevisitTask 상태 (재방문 관리 / 실행 브리핑 공용):
 *   pending → PENDING  처리대기
 *   done    → COMPLETED 처리완료
 *   hold    → HOLD     보류
 * "confirmed"는 의미가 모호하여 UI에서 제거됨 — 과거 저장 데이터 호환을
 * 위해 타입에만 남겨두며(=pending과 동일하게 취급), 신규 저장에는 쓰지 않는다.
 */
export type TaskStatus = "pending" | "confirmed" | "done" | "hold";

export interface BriefingTask {
  id: string;
  branchId: string;
  customerId: string;
  date: string; // 브리핑 기준일 (YYYY-MM-DD)
  category: TaskCategory;
  priorityScore: number;
  reason: string; // 사람이 읽는 근거 설명
  suggestedAction: string; // 제안 실행 내용
  status: TaskStatus;
  /** processedAt — 상태가 마지막으로 변경된 시각 (Supabase: status_changed_at) */
  statusChangedAt?: string;
  /** processedBy — 상태를 변경한 직원 (Supabase: handled_by_staff_id) */
  handledByStaffId?: string;
  /**
   * holdUntil — 보류 과제의 재확인 예정일 (YYYY-MM-DD).
   * status = "hold" 일 때만 유효하며, 자동 재노출 엔진은 아직 없다.
   * (Supabase: briefing_task_logs.hold_until date)
   */
  holdUntil?: string;
  /**
   * 이 고객이 미처리 상태로 브리핑에 계속 올라온 최초 날짜 (YYYY-MM-DD).
   * 처리(완료·보류)하면 초기화되며, "며칠째 미처리"를 세는 데만 쓴다.
   */
  openSince?: string;
  /** 실행결과 — 처리완료 시 기록되며, 향후 AX 분석/스코어 개선의 입력이 된다 */
  outcome?: TaskOutcome;
  /**
   * AX 매출기회 — 과제 생성 후 파생 계산되어 붙는다.
   * priorityScore 계산에는 전혀 관여하지 않는다.
   */
  opportunity?: SalesOpportunity;
}

/**
 * AX 실행결과 — "데이터 → 판단 → 실행 → 결과 축적" 흐름의 마지막 단계.
 * 처리완료 시 현재 흐름 안에서 최소한으로 기록한다.
 * (Supabase: briefing_task_logs 에 컬럼으로 확장 예정)
 */
export type TaskContactResult =
  | "contacted" // 연락 완료
  | "reserved" // 재방문 예약
  | "no_answer" // 부재 / 미응답
  | "not_needed"; // 연락 불필요

export interface TaskOutcome {
  /** 연락 여부 / 처리 결과 (Supabase: contact_result) */
  contactResult: TaskContactResult;
  /** 재방문 예정 여부 (Supabase: revisit_expected) */
  revisitPlanned: boolean;
  /** 처리 시점의 다음 관리 예정일 (Supabase: next_management_date) */
  nextManageDate?: string;
  /** 다음 관리 예정 시간 "HH:mm" (Supabase: next_management_time) */
  nextManageTime?: string;
  /** 간단 메모 (Supabase: memo) */
  note?: string;
  /**
   * 처리 당시의 매출기회 유형 (Supabase: sales_opportunity_type).
   * 재등록 이후에는 그 고객의 매출기회가 사라지므로,
   * 성과 집계가 유실되지 않도록 처리 시점의 판정을 함께 남긴다.
   */
  opportunityType?: SalesOpportunityType;
  /**
   * 이용권 재등록 여부 (Supabase: membership_renewed)
   * 재등록 기회 고객을 실제로 관리했을 때만 기록한다.
   * 매출기회 → 실행 → 재등록 성과를 잇는 유일한 결과값이다.
   */
  membershipRenewed?: boolean;
}

export const TASK_CONTACT_RESULT_LABELS: Record<TaskContactResult, string> = {
  contacted: "연락 완료",
  reserved: "재방문 예약",
  no_answer: "부재 / 미응답",
  not_needed: "연락 불필요",
};

export const TASK_CATEGORY_LABELS: Record<TaskCategory, string> = {
  revisit_due: "재방문 예정",
  dormant: "장기 미방문",
  membership_low: "이용권 잔여 임박",
  new_followup: "신규 후속관리",
  consult_no_booking: "상담 후 미예약",
  focus_care: "집중 관리",
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  pending: "대기",
  confirmed: "확인",
  done: "처리완료",
  hold: "보류",
};

// ---------- 설정 ----------

export type FontScale = "small" | "default" | "large";
export type Density = "default" | "relaxed";
export type Theme = "light" | "dark" | "system";

/**
 * 색 조합 — 밝기(Theme)와는 다른 축이다.
 *
 * Theme 는 라이트/다크를 정하고, Palette 는 어떤 색을 쓸지 정한다.
 * 다크로 두고 네이비를 고르는 것이 가능해야 해서 둘을 분리했다.
 * 기본값 "teal" 은 지금까지 써 온 딥틸 + 샴페인 골드 그대로다.
 * (app/globals.css 의 data-palette 블록 참고)
 */
export type Palette =
  | "navy"
  | "teal"
  | "burgundy"
  | "graphite"
  | "indigo"
  | "forest"
  /* v3.0 Canonical 9 — §4.1 표의 02 · 03 · 09 계열 */
  | "navygold"
  | "emerald"
  | "steel";

export const PALETTES: Array<{
  key: Palette;
  no: string;
  name: string;
  /**
   * 미리보기 점 여섯 — Shell · Deep · Primary · Accent · Highlight · Soft.
   * v3.0 §6 "각 Palette 는 6개 Dot 또는 명확한 Preview Swatch".
   * 값은 app/globals.css 의 실제 토큰(hex 주석)에서 뽑은 것이라
   * 화면에 칠해지는 색과 어긋나지 않는다.
   */
  swatch: [string, string, string, string, string, string];
}> = [
  { key: "navy",     no: "01", name: "이그제큐티브 네이비", swatch: ["#183151", "#284063", "#2559e3", "#d4a94f", "#ecd4a7", "#e8f4ff"] },
  { key: "teal",     no: "02", name: "딥틸 샴페인",         swatch: ["#0c3937", "#0f4a47", "#0f8280", "#c9a86a", "#e6d3a3", "#eaf6f5"] },
  { key: "burgundy", no: "03", name: "버건디 골드",         swatch: ["#492230", "#5a313f", "#9f4863", "#c5a15a", "#e9d5af", "#ffeef2"] },
  { key: "graphite", no: "04", name: "그라파이트 코퍼",     swatch: ["#2c3137", "#3c4047", "#626a73", "#c37b4a", "#f9cdb2", "#f2f4f5"] },
  { key: "indigo",   no: "05", name: "인디고 라벤더",       swatch: ["#27295e", "#363970", "#5359c8", "#b59ae7", "#ddcffb", "#eef2ff"] },
  { key: "forest",   no: "06", name: "포레스트 샌드",       swatch: ["#12382d", "#22483d", "#3a7660", "#c9a66b", "#e8d5b5", "#ecf6f2"] },
  { key: "navygold", no: "07", name: "네이비 골드",         swatch: ["#263045", "#354055", "#3e61c3", "#d0a84b", "#ebd5a6", "#ebf4ff"] },
  { key: "emerald",  no: "08", name: "에메랄드 골드",       swatch: ["#16372f", "#26473f", "#167a67", "#b4862a", "#eed4a7", "#eaf7f3"] },
  { key: "steel",    no: "09", name: "스틸 플래티넘",       swatch: ["#26323d", "#35414d", "#4d6d84", "#4c9aaa", "#b7e0e9", "#eff4f8"] },
];

export interface CareRuleSettings {
  dormantDays: number; // 장기 미방문 판단 기준 (일)
  membershipLowCount: number; // 이용권 소진 임박 기준 (회)
  revisitWindowDays: number; // 재방문 예정 판단 여유 (일)
  newFollowupDays: number; // 신규 후속관리 기간 (일)
  defaultCycleDays: number; // 기본 관리주기 (방문이력 부족 시)
}

/**
 * AX 매출기회 판정 기준 — 매장마다 재등록 상담 시점 감각이 달라 설정으로 뺀다.
 * Priority Score(careRules)와는 별개의 값이며 서로 영향을 주지 않는다.
 */
export interface OpportunityRuleSettings {
  /** 이용권 소진 후 재등록 기회로 볼 최대 경과일 */
  exhaustedWindowDays: number;
  /** 소진 고객을 재등록 기회로 볼 최소 누적 방문 횟수 */
  minVisitsForRenewal: number;
  /** 반복 이용 고객 기준 — 재방문 기회의 강도 판정에 사용 */
  loyalVisitCount: number;
}

export const DEFAULT_OPPORTUNITY_RULES: OpportunityRuleSettings = {
  exhaustedWindowDays: 180,
  minVisitsForRenewal: 3,
  loyalVisitCount: 5,
};

export interface AppSettings {
  fontScale: FontScale;
  density: Density;
  theme: Theme;
  /** 색 조합 — 없으면 기본 딥틸 (기존 저장 데이터 호환) */
  palette?: Palette;
  companyName: string;
  branchName: string;
  ownerName: string;
  openHours: string;
  careRules: CareRuleSettings;
  /** 매출기회 판정 기준 (없으면 기본값 사용 — 기존 저장 데이터 호환) */
  opportunityRules?: OpportunityRuleSettings;
  /**
   * 화면 공유 모드 — 켜면 고객 이름과 연락처를 가려서 보여준다.
   * 실제 고객자료를 넣은 채로 화면을 함께 보거나 시연할 때 쓴다.
   * 저장된 자료 자체는 그대로이며 보이는 것만 가린다.
   */
  privacyMode?: boolean;
  /** 마지막으로 전체 백업 파일을 내려받은 시각 (ISO datetime) */
  lastBackupAt?: string;
  /**
   * AX Owner — KPI · 데이터 품질 · 사용 교육 · 이슈를 책임지는 한 사람.
   * (Unified v3.0 §10) 대표자와 같을 수도 다를 수도 있어 따로 둔다.
   */
  axOwner?: string;
  /**
   * 도입 전 기준선(Baseline) — 사람이 적어 넣는 값.
   *
   * 성과는 "도입 후 숫자" 만으로는 증명되지 않는다. 비교할 이전이 있어야
   * 한다. 그런데 이전은 시스템에 없다 — 수기로 운영하던 시절이기 때문이다.
   * 그래서 대표님이 아는 만큼만 적는 칸을 둔다. 비워 두면 화면은
   * "기준선 없음 — 개선율을 계산하지 않습니다" 라고 정직하게 말한다.
   * 지어내지 않는다 (v3.0 §4.2 TARGET: DO NOT INVENT).
   */
  baseline?: {
    /** 기준선을 잰 시점 (YYYY-MM) */
    asOf?: string;
    /** 월평균 재방문 인원 (명) */
    monthlyRevisitCustomers?: number;
    /** 이용권 소진 뒤 재등록까지 평균 (일) */
    renewalGapDays?: number;
    /** 월평균 이용권 판매 (건) */
    monthlyMembershipSales?: number;
    /** 고객 1명 관리에 드는 시간 (분/주) — 전화·확인·기록 포함 */
    minutesPerCustomerWeek?: number;
    /** 도입 전 고객 수 · 직원 수 — 직원 1인당 관리 고객(SCALE KPI) 기준선 */
    customersBefore?: number;
    staffBefore?: number;
    /** 메모 — 어떻게 셌는지 */
    note?: string;
  };
}

export const DEFAULT_CARE_RULES: CareRuleSettings = {
  dormantDays: 45,
  membershipLowCount: 2,
  revisitWindowDays: 3,
  newFollowupDays: 14,
  defaultCycleDays: 14,
};

export const DEFAULT_SETTINGS: AppSettings = {
  fontScale: "default",
  density: "default",
  theme: "light",
  palette: "teal",
  companyName: "정통대왕쑥뜸원",
  branchName: "본점",
  // 공개 저장소이므로 가명 — 실제 대표자 성명은 매장 설정에서 입력한다 (2026-12-10)
  ownerName: "한가람",
  openHours: "10:00 - 20:00",
  careRules: DEFAULT_CARE_RULES,
  opportunityRules: DEFAULT_OPPORTUNITY_RULES,
};

// ---------- 파생 지표 ----------

export interface CustomerDerived {
  customer: Customer;
  lastVisitDate?: string;
  visitCount: number;
  avgCycleDays?: number; // 평균 방문 주기
  activeMembership?: Membership;
  status: CustomerStatus;
  priorityScore: number;
  priorityReasons: string[];
}
