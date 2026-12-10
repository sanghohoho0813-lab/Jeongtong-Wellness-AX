/**
 * 제품 연구 — 처음 열 때의 자료
 * ============================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 제품 이름과 구성(거즈 → 특제 반죽 → 국내산 쑥)만 넣는다. 서비스 표준
 * 화면(app/(staff)/service)에 실린 실제 제품자료에 있는 것이다.
 *
 * 배합 양 · 제조조건 · 버전은 **넣지 않는다.** 그 숫자는 대표님만 아는
 * 실제 제조 기록이라, 여기서 지어 넣으면 그대로 「사실」 처럼 화면에
 * 남는다. 첫 버전은 매장이 직접 적는다. 반응 기록도 당연히 비어 있다.
 */
import { EMPTY_RND, RndState } from "./types";

/** 처음부터 uuid — 서버에 올라가도 id 가 바뀌지 않아 버전 · 제안이 짝을 잃지 않는다 */
export const SEED_PRODUCT_ID = "5e6d0c1a-7d2b-4c3a-9e55-0d1a2b3c4d5e";

export function seedRnd(branchId = "branch-main"): RndState {
  return {
    ...EMPTY_RND,
    products: [
      {
        id: SEED_PRODUCT_ID,
        branchId,
        name: "정통대왕쑥뜸",
        note: "거즈 → 특제 반죽(여러 식물 배합 · 발효) → 국내산 쑥",
        createdAt: "2026-12-10T00:00:00+09:00",
        active: true,
      },
    ],
  };
}
