/**
 * 비교시험 A · B · C · D 공통 기록 모양 (2차 고도화 · 2026-12-10)
 *
 * 시험마다 입력값 · 예상값 · 실제값 · 결과를 남긴다. 예상값은 구현에서 가져오지
 * 않고 시험 자료 표를 보고 손으로 센 값이다.
 */

export type SuiteKey = "A" | "B" | "C" | "D";

export const SUITE_LABELS: Record<SuiteKey, { title: string; what: string }> = {
  A: {
    title: "시험 A · 고객관리 판단 비교",
    what: "고정 방문기간 방식과 고객별 복합조건 판단을 같은 가상 고객 20명에 돌려 누락 · 과잉 · 근거 · 할 일을 견준다",
  },
  B: {
    title: "시험 B · 제조이력과 고객 반응 연계",
    what: "버전 · 방문 · 반응이 정확히 이어지는지, 버전 변경 · 누락 · 중복 입력 · 같은 고객 반복 이용 같은 예외까지",
  },
  C: {
    title: "시험 C · 개선 전후 비교",
    what: "개선 전후 집계 수치 · 같은 고객 비교 · 개선업무 처리 상태가 맞게 계산되는지",
  },
  D: {
    title: "시험 D · 전체 업무 연결",
    what: "제조 버전 등록 → 반응 입력 → 개선 제안 → 담당자 승인 → 실행업무 → 개선 결과 기록까지 한 줄로",
  },
};

export interface SuiteRecord {
  id: string;
  suite: SuiteKey;
  title: string;
  /** 사람이 읽는 입력 설명 */
  input: string;
  expected: unknown;
  actual: unknown;
  pass: boolean;
  /** 예상값을 어떻게 셌는가 */
  basis?: string;
  /** 1차(제품 연구 1.0) 검증에서 옮겨 온 기록이면 그 id */
  from?: string;
}
