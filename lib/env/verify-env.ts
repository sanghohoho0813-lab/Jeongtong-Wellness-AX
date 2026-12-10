/**
 * 검증용 환경 — 실제 매장 자료와 따로 도는 「가상 자료 매장」
 * ==========================================================
 *
 * 【신규 · AX 기술검증 2.0 · 2026-12-10】
 *
 * 왜 필요한가
 * ----------
 * 기술 검증 화면 캡처 · 시연 영상은 **실제로 작동하는 프로그램 화면**이어야
 * 한다. 그렇다고 실제 고객 자료를 띄우면 개인정보가 나가고, 시험할 때마다
 * 자료를 지우고 다시 넣으면 실제 기록이 다칠 수 있다.
 *
 * 그래서 같은 프로그램을 「검증용 가상 자료」 만 들어 있는 별도 저장 칸으로
 * 돌린다. 화면 · 계산 · 저장 방식은 실제와 똑같고, 자료만 다르다.
 *
 * 안전장치
 * -------
 * - 저장 칸이 다르다: 실제 자료는 `jeongtong-ax-v1`, 검증용은
 *   `jeongtong-ax-verify-v1`. 검증 중의 입력 · 처리는 검증 칸에만 남는다.
 * - 켜짐 표시는 **이 탭에만** 남는다(sessionStorage). 새 탭 · 새 창은 늘
 *   실제 자료로 열린다 — 검증 화면인 줄 모르고 실제 업무를 하는 일을 막는다.
 * - 켜져 있는 동안 서버 동기화(올리기 · 받기 · 수신함)는 돌지 않는다
 *   (lib/supabase/StaffLink.tsx). 가상 자료가 매장 서버로 올라가지 않는다.
 * - 백업 되돌리기 · 명부 가져오기 · 서버 자료 받기는 검증 중에 막는다
 *   (실제 자료가 검증 칸에 섞이지 않게).
 * - 모든 화면 위에 「검증용 가상 자료」 띠가 늘 보인다.
 */

/** 실제 매장 자료 — lib/data/store.tsx 와 같은 값 */
export const REAL_STORAGE_KEY = "jeongtong-ax-v1";
/** 검증용 가상 자료 */
export const VERIFY_STORAGE_KEY = "jeongtong-ax-verify-v1";
/** 이 탭이 검증용 환경인가 (sessionStorage) */
export const VERIFY_FLAG_KEY = "jeongtong-ax-verify-on";

export const VERIFY_ENV_LABEL = "검증용 가상 자료";

/** 이 탭이 지금 검증용 환경인가 */
export function isVerifyEnvOn(): boolean {
  try {
    return typeof window !== "undefined" && window.sessionStorage.getItem(VERIFY_FLAG_KEY) === "1";
  } catch {
    return false;
  }
}

export function setVerifyEnvFlag(on: boolean): boolean {
  try {
    if (on) window.sessionStorage.setItem(VERIFY_FLAG_KEY, "1");
    else window.sessionStorage.removeItem(VERIFY_FLAG_KEY);
    return true;
  } catch {
    return false;
  }
}

/** 지금 이 탭이 쓰는 저장 칸 — 오류 화면처럼 스토어 밖에서 저장소를 만질 때 쓴다 */
export function activeStorageKey(): string {
  return isVerifyEnvOn() ? VERIFY_STORAGE_KEY : REAL_STORAGE_KEY;
}
