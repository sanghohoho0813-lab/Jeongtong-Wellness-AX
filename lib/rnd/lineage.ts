/**
 * 기술 이력 — 기존 신청기술(2호) 구현사항 vs 이번에 새로 더한 것
 * ================================================================
 *
 * 【신규 · 제품 연구 연계 1.0 · 2026-12-10】
 *
 * 날짜와 커밋은 저장소 이력(git log)에서 확인한 값이다. 「언제부터 있던
 * 기술인가」 와 「이번에 무엇을 더했나」 가 섞이지 않게 한 곳에 적고,
 * 검증 화면(/rnd/verify)과 문서(docs/rnd-tech-lineage.md)가 같이 쓴다.
 *
 * 기존 기술 파일은 이번 개발에서 고치지 않았다 — lib/scoring/priority.ts 는
 * 2026-08-19 이후 바뀐 적이 없고(LOCKED), 검증 C6 이 R&D 자료를 넣고 빼도
 * 우선순위 · 이용주기 계산 결과가 같음을 확인한다.
 *
 * 【3차 · 2026-12-10】 기존 / 후속을 가르는 날을 공식 접수일(RECEIPT)로 바꿨다.
 * 날짜는 모두 한국 시간(KST) 커밋 날짜다 — 접수일이 한국 날짜이기 때문이다.
 * 「접수일 뒤 바뀐 것」 이 있으면 afterReceipt 에 따로 적는다 (섞어 쓰지 않는다).
 */

import { RND_MODULE } from "./types";

export interface LineageItem {
  /** 기술 이름 */
  name: string;
  /** 무엇을 하는가 */
  what: string;
  /** 구현 위치 */
  where: string;
  /** 처음 들어온 날 · 커밋 */
  since: string;
  /** 마지막으로 바뀐 날 (이번 개발 전 기준) */
  lastChanged?: string;
  /** 접수일 뒤에 바뀐 것 — 없으면 「없음」 */
  afterReceipt?: string;
  /** 이번 개발과 어떻게 이어지는가 */
  link?: string;
}

/**
 * 공식 접수일 (한국 시간) — 이 날 전에 커밋된 것이 「기존 기술」, 뒤가 「후속 고도화」.
 * 최초 신청서를 쓰고 낸 날과는 다른 날이다 (그 날은 저장소에 없다).
 */
export const RECEIPT = { date: "2026-10-19", label: "공식 접수일" };

/** 이번 개발 직전의 main — 제품 연구 연계를 시작한 기준점 (접수일 뒤) */
export const BASELINE = { commit: "e0fd26d", date: "2026-11-04", label: "8차 UI/UX 고도화 완료 시점 · 00:31 KST" };

export const EXISTING_TECH: LineageItem[] = [
  {
    name: "고객별 이용주기 분석",
    what: "방문 간격 평균으로 고객마다 다음 방문 참고일을 계산",
    where: "lib/scoring/priority.ts (calcAvgCycleDays · deriveCustomer)",
    since: "2026-08-18 · c9d1864 (1차 구축)",
    lastChanged: "2026-08-19 · c822bdd (이후 LOCKED)",
    afterReceipt: "없음",
    link: "그대로 사용 — 제품 반응 기록은 방문 기록을 바꾸지 않고 옆에 따로 둔다 (검증 C6)",
  },
  {
    name: "관리 우선순위 계산",
    what: "경과일 · 이용주기 · 잔여 회차 · 만료일을 규칙(L1/L2)으로 점수화해 오늘 챙길 고객 순서를 정함",
    where: "lib/scoring/priority.ts (generateDailyBriefing)",
    since: "2026-08-18 · c9d1864",
    lastChanged: "2026-08-19 · c822bdd (이후 LOCKED)",
    afterReceipt: "없음",
    link: "그대로 사용 — 우선순위 규칙에 제품 반응을 섞지 않았다 (검증 C6: 넣고 빼도 결과 동일)",
  },
  {
    name: "판단근거 · 실행업무 자동생성",
    what: "고객마다 「왜 지금 챙기나」 근거 문장과 오늘 할 일(관리 과제)을 자동으로 만듦",
    where: "lib/scoring/priority.ts · lib/scoring/insight.ts",
    since: "2026-08-19 · 7936342",
    lastChanged: "2026-08-30 · f40a3b1",
    afterReceipt: "없음",
    link: "같은 모양(판단근거 → 할 일)을 제품 반응 후속 업무에 그대로 씀 — 단, 담당자 승인 뒤에만 생김",
  },
  {
    name: "업무 처리결과 기록 · 성과 연결",
    what: "관리 과제 처리완료 · 보류 · 연락 결과를 남기고 재방문 성과로 집계",
    where: "lib/data/store.tsx (taskOverrides) · lib/scoring/metrics.ts",
    since: "2026-08-18 · c9d1864",
    lastChanged: "2026-11-03 · 22ce8c3",
    afterReceipt: "2026-11-03 · 22ce8c3 — 재방문율을 숫자로 보이기 시작하는 방문 수(5건)를 화면끼리 맞춘 표시 규칙 한 줄. 처리결과 기록 · 우선순위 계산은 그대로",
    link: "처리완료 → 그 뒤 첫 방문 → 그 방문의 제품 반응까지 잇는 계산을 새로 더함 (검증 C7)",
  },
  {
    name: "AX 매출기회 판별",
    what: "잔여 회차 · 경과일 조건으로 재등록 · 재방문 기회 표시",
    where: "lib/scoring/opportunity.ts",
    since: "2026-08-19 · 35c6357",
    lastChanged: "2026-08-24 · 327f3fb",
    afterReceipt: "없음",
    link: "변경 없음",
  },
];

export const NEW_TECH: LineageItem[] = [
  {
    name: "제조 버전 기록",
    what: "원료 배합 · 규격 · 제조조건 · 제조방법 · 제조일자 · 사진 · 개선 목적, 개선 전 버전과의 차이 자동 대조, 변경 이력 누적(삭제 없음)",
    where: "lib/rnd/types.ts · state.ts · actions.ts · components/rnd/VersionForm.tsx · /rnd/versions/[id]",
    since: `${RND_MODULE.since} · 제품 연구 연계 ${RND_MODULE.version}`,
  },
  {
    name: "방문 기록 ↔ 사용 제품 버전 · 고객 반응",
    what: "방문 기록 창에서 누르기만으로 사용 버전 · 온열감 · 만족도 · 불편사항 · 고객 의견 기록 (방문 기록과 따로 저장)",
    where: "components/rnd/ReactionFields.tsx · components/visits/VisitForm.tsx · lib/rnd/analysis.ts (joinReactions)",
    since: `${RND_MODULE.since} · ${RND_MODULE.version}`,
  },
  {
    name: "버전별 반응 · 재방문 집계와 전후 비교",
    what: "표본 수 · 측정 기간 · 누락 · 30일 재방문(판정 전 분리) 집계, 표본 기준 판정, 같은 고객 전후 비교, 근거 방문 열람 · CSV",
    where: "lib/rnd/analysis.ts (summarize · compareStats · sameCustomerPairs) · /rnd/compare",
    since: `${RND_MODULE.since} · ${RND_MODULE.version}`,
  },
  {
    name: "개선 제안(규칙) · 담당자 승인",
    what: "반복 불편 · 버전 간 차이 · 제조조건별 차이 · 표본 부족 · 고객 후속을 규칙으로 제안, 승인해야 시험 기록 · 후속 업무 생성, 결정 당시 근거 보존",
    where: "lib/rnd/suggest.ts · components/rnd/SuggestionCard.tsx",
    since: `${RND_MODULE.since} · ${RND_MODULE.version}`,
  },
  {
    name: "처리결과 ↔ 제품 반응 연결",
    what: "기존 관리 과제 처리완료 · 제품 후속 업무 처리완료 뒤 첫 방문의 반응을 이어 봄",
    where: "lib/rnd/analysis.ts (linkOutcomesToReactions) · lib/rnd/suggest.ts (followupReactions)",
    since: `${RND_MODULE.since} · ${RND_MODULE.version}`,
  },
  {
    name: "서버 저장 (Supabase)",
    what: "제품 연구 표 6개 + 지점 단위 RLS, 기존 동기화 뒤에 덧붙여 실행 (표가 없으면 기기에만 저장)",
    where: "supabase/rnd.sql · lib/supabase/rnd-mappers.ts · rnd-sync.ts",
    since: `${RND_MODULE.since} · ${RND_MODULE.version}`,
  },
  {
    name: "독립 검증 시나리오",
    what: "시험용 가상 데이터로 제조 → 이용 → 반응 → 분석 → 업무 → 개선 → 비교를 끝까지 돌리고 입력 · 예상 · 실제 · 결과 보존",
    where: "lib/rnd/verification/* · /rnd/verify · docs/verification/",
    since: `${RND_MODULE.since} · ${RND_MODULE.version}`,
  },
];
