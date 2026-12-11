/**
 * 검증용 환경 고객의 화면 이름
 * ==========================
 *
 * 【개발 마감 뒤 · 2026-12-11 · 화면에 보이는 이름만】
 *
 * 검증용 환경은 원래 「검증고객 A01」 · 「시험고객 01」 처럼 시험 번호를 이름 자리에 적었다.
 * 기술설명 자료에 화면을 옮겨 보니 사람 이름 자리에 번호가 있어 실제 업무 화면처럼 읽히지 않아,
 * 화면에 올리는 검증용 환경에서만 **흔한 세 글자 이름**으로 바꿔 보인다.
 *
 * - 모두 지어낸 이름이다. 견본 자료 · 저장소의 다른 이름과 겹치지 않게 골랐고,
 *   verify-dataset.test.ts 가 견본 고객 이름과 겹치지 않는지 확인한다.
 * - 성(첫 글자)이 모두 달라, 자료에서 이름을 가려도(예: 김○○) 누구인지 구별된다.
 * - 바꾸는 것은 이름 글자뿐이다. id · 방문 · 판단 입력은 그대로라 계산 결과가 같다.
 * - 시험 기록(care-fixture · rnd fixture · field cases)과 그 결과 문서는 시험 번호를 그대로 쓴다.
 *   번호 ↔ 이름 짝은 아래 표가 유일한 출처다.
 * - 연락처는 여전히 비어 있고, 화면 맨 위 「검증용 가상 자료」 띠도 그대로다.
 */

/** 시험 A 의 검증고객 A01~A20 (CASE 01 · 고객관리 판단) */
export const VERIFY_CARE_NAMES: Readonly<Record<string, string>> = {
  A01: "김미경",
  A02: "이정희",
  A03: "박선영",
  A04: "최은주",
  A05: "정혜진",
  A06: "강민수",
  A07: "조현숙",
  A08: "윤성호",
  A09: "장미란",
  A10: "임지영",
  A11: "한경희",
  A12: "오세진",
  A13: "서명숙",
  A14: "신동욱",
  A15: "권혜원",
  A16: "황인숙",
  A17: "안재훈",
  A18: "송윤정",
  A19: "류정아",
  A20: "홍상철",
};

/** 제품 연구 시나리오의 시험고객 01~08 (CASE 02 · 03) — 고객 id 로 찾는다 */
export const VERIFY_SCENARIO_NAMES: Readonly<Record<string, string>> = {
  "test-cus-1": "문지혜",
  "test-cus-2": "배종민",
  "test-cus-3": "백승희",
  "test-cus-4": "노현정",
  "test-cus-5": "하은영",
  "test-cus-6": "전태식",
  "test-cus-7": "고미영",
  "test-cus-8": "유선희",
};

/** 검증고객 번호(A01 …)의 화면 이름 — 표에 없으면 번호를 그대로 */
export const careDisplayName = (code: string): string => VERIFY_CARE_NAMES[code] ?? code;

/** 검증용 환경에서 쓰는 모든 고객 이름 */
export const ALL_VERIFY_NAMES: readonly string[] = [
  ...Object.values(VERIFY_CARE_NAMES),
  ...Object.values(VERIFY_SCENARIO_NAMES),
];
