# 제품 연구 연계 1.0 — 기술 이력 · 구조 · 검증

> 작성 2026-12-10 · 브랜치 `claude/youthful-goldberg-s6v1q5`
> 이 문서와 앱의 「기술 검증」 화면(`/rnd/verify`)은 같은 목록(`lib/rnd/lineage.ts`)을 씁니다.

## 0. 한 줄

방문 기록마다 **어느 제조 버전을 썼고 고객이 어떻게 느꼈는지**를 누르기만으로 남기고,
버전별 반응 · 재방문을 표본 수 · 기간 · 누락과 함께 비교해, 규칙이 낸 개선 제안을
**담당자가 승인했을 때만** 시험 기록 · 고객 후속 업무로 바꾼다. 기존 고객관리 기술
(이용주기 · 우선순위 · 판단근거/실행업무 · 처리결과)은 **한 줄도 고치지 않고** 그 결과에
제품 반응을 잇는다.

---

## 1. 날짜 · 버전별 구분

날짜 · 커밋은 저장소 이력(`git log`)에서 확인한 값이며 **한국 시간(KST)** 날짜입니다.
**기존 / 후속을 가르는 날은 공식 접수일 2026-10-19 입니다** (3차에서 바꿈 · `lib/rnd/lineage.ts` 의 `RECEIPT`).
최초 신청서를 쓰고 낸 날은 저장소에 없으며 접수일과 다른 날입니다.

### 1-A. 기존 기술 — 공식 접수일(2026-10-19) 전에 커밋된 것

| 기술 | 구현 위치 | 처음 들어온 날 | 마지막 변경(이번 개발 전) | 접수일 뒤 바뀐 것 | 이번 개발과의 관계 |
|---|---|---|---|---|---|
| 고객별 이용주기 분석 | `lib/scoring/priority.ts` (`calcAvgCycleDays` · `deriveCustomer`) | 2026-08-18 · `c9d1864` | 2026-08-19 · `c822bdd` (이후 LOCKED) | 없음 | **그대로 사용.** 반응은 방문 기록 옆에 따로 둔다 |
| 관리 우선순위 계산 | `lib/scoring/priority.ts` (`generateDailyBriefing`) | 2026-08-18 · `c9d1864` | 2026-08-19 · `c822bdd` (LOCKED) | 없음 | **그대로 사용.** 제품 반응을 우선순위 규칙에 섞지 않는다 |
| 판단근거 · 실행업무 자동생성 | `lib/scoring/priority.ts` · `lib/scoring/insight.ts` | 2026-08-19 · `7936342` | 2026-08-30 · `f40a3b1` | 없음 | 같은 모양(근거 → 할 일)을 제품 후속 업무에 씀 — 단, 승인 뒤에만 |
| 업무 처리결과 기록 · 성과 연결 | `lib/data/store.tsx` (`taskOverrides`) · `lib/scoring/metrics.ts` | 2026-08-18 · `c9d1864` | 2026-11-03 · `22ce8c3` | 2026-11-03 `22ce8c3` — 재방문율을 숫자로 보이는 최소 방문 수(5건)를 화면끼리 맞춘 표시 규칙 한 줄 | 처리완료 → 다음 방문 → **그 방문의 제품 반응**까지 잇는 계산을 새로 더함 |
| AX 매출기회 판별 | `lib/scoring/opportunity.ts` | 2026-08-19 · `35c6357` | 2026-08-24 · `327f3fb` | 없음 | 변경 없음 |

접수일(10-19) 당일 커밋 10건과 그 뒤 2026-11-04 까지의 커밋은 화면 · 입력 편의 개선(UI/UX 6~8차)입니다.
이번 개발의 시작 기준점은 `e0fd26d` (2026-11-04 00:31 KST, 8차 UI/UX 마감)입니다.

### 1-B. 접수일 뒤 후속 고도화 (최근) — 제품 연구 연계 1.0 (2026-12-10)

| 기술 | 구현 위치 |
|---|---|
| 제조 버전 기록 (원료 배합 · 규격 · 제조조건 · 제조방법 · 제조일자 · 사진 · 개선 목적 · 개선 전 버전 대조 · 변경 이력 누적) | `lib/rnd/types.ts` · `state.ts` · `actions.ts` · `components/rnd/VersionForm.tsx` · `/rnd/versions/[id]` |
| 방문 기록 ↔ 사용 제품 버전 · 온열감 · 만족도 · 불편사항 · 고객 의견 | `components/rnd/ReactionFields.tsx` · `components/visits/VisitForm.tsx` · `lib/rnd/analysis.ts` (`joinReactions`) |
| 버전별 반응 · 30일 재방문 집계, 표본 기준 판정, 같은 고객 전후, 근거 열람 · CSV | `lib/rnd/analysis.ts` (`summarize` · `compareStats` · `sameCustomerPairs`) · `/rnd/compare` |
| 제조조건별 반응 차이 (다른 조건이 함께 바뀌면 단정하지 않음) | `lib/rnd/analysis.ts` (`conditionSummaries`) |
| 개선 제안(규칙) · 담당자 승인 · 결정 당시 근거 보존 · 되돌리기 | `lib/rnd/suggest.ts` · `components/rnd/SuggestionCard.tsx` |
| 처리결과 ↔ 제품 반응 연결 | `lib/rnd/analysis.ts` (`linkOutcomesToReactions`) · `lib/rnd/suggest.ts` (`followupReactions`) |
| 고객 상세 · 챙길 고객 화면에 후속 업무 | `components/rnd/CustomerReactionCard.tsx` · `BriefingFollowups.tsx` |
| 서버 저장 (표 6개 · RLS) · 기존 동기화 뒤에 덧붙임 | `supabase/rnd.sql` · `lib/supabase/rnd-mappers.ts` · `rnd-sync.ts` · `StaffLink.tsx` |
| 독립 검증 시나리오 · 결과 보존 | `lib/rnd/verification/*` · `/rnd/verify` · `docs/verification/rnd-1.0-results.{json,md}` |

### 1-C. 이번 개발에서 손댄 기존 파일 (덧붙이기만)

| 파일 | 무엇을 더했나 |
|---|---|
| `components/visits/VisitForm.tsx` | 「사용 제품 · 고객 반응」 칸 + 저장 때 반응을 따로 저장. 기존 칸 · 저장 순서는 그대로 |
| `lib/ui/visit-draft.ts` | 적다 만 기록 초안에 고른 반응(`rx`, 선택 칸)도 함께 — 반응 칸이 없는 옛 초안도 그대로 읽힌다 |
| `lib/data/store.tsx` | `rnd` 칸 하나 (읽기 · 고치기 · 백업 복원 · 새로 시작). 다른 칸은 그대로 |
| `lib/utils/import.ts` · `export.ts` · `lib/data/useBackup.ts` | 백업 파일에 `rnd` 포함 (없는 옛 백업도 그대로 복원) |
| `lib/supabase/StaffLink.tsx` | 기존 동기화가 끝난 **뒤에** 제품 연구 동기화 한 번 (표가 없으면 조용히 기기 저장) |
| `app/(staff)/customers/[id]/page.tsx` · `briefing/page.tsx` | 반응 · 후속 업무 카드 (자료가 있을 때만 그린다) |
| `components/layout/nav-items.ts` · `CommandPalette.tsx` · `lib/auth/permissions.ts` | 성과 묶음 「제품 연구」 탭 · 검색어 · ADMIN 전용 |
| `components/ui/AiReadyNote.tsx` · `icons.tsx` | 「rnd」 설명 · 플라스크 아이콘 |

`lib/scoring/priority.ts` · `insight.ts` · `opportunity.ts` · `metrics.ts` 는 **고치지 않았다**
(`git diff e0fd26d -- lib/scoring` 비어 있음).

### 1-D. 개발 마감 — 현장 실증 도구 (접수일 뒤 · 커밋 `b1c661e` 2026-12-10 23:59 KST)

제품 연구 연계와는 별개의 **실증용 기록 도구**다. 판단 엔진은 그대로 쓰고, 그 결과를 실제 매장 기록으로 다시 견주기 위해 보관만 더했다.

| 무엇 | 구현 위치 |
|---|---|
| 그날 처음 열 때 두 명단을 한 번 저장 — 기존 방식(점검표 14일, 시험 E 의 `check14` 와 같은 규칙) · 시스템(챙길 고객 그대로) | `lib/pilot/legacy.ts` · `snapshot.ts` · `lib/data/store.tsx` |
| 차이(둘 다 · 시스템만 · 기존만)와 양쪽 판단근거 · 할 일 | `lib/pilot/analysis.ts` (`diffDay`) · `/briefing/pilot` |
| 직원이 남긴 결과 — 챙길 고객 처리완료에서 이어지거나, 기존 방식에만 있는 분은 실증 화면에서 한 번 누름 | `lib/pilot/state.ts` (`setOutcome` · `resultFromTask`) |
| 고객의 「연락 원치 않음」 기록 · 다음부터 전화 단추 대신 안내 (순서 · 판단은 그대로) | `contactPrefs` · `components/customers/ContactPrefNotice.tsx` · `TaskCard.tsx` · `PassFollowUpCard.tsx` |
| 하루 · 한 주 집계, 원본 · 일별 CSV (이름 · 연락처 · 메모 없음, 고객번호만) | `lib/pilot/analysis.ts` (`summarizeDay` · `summarizeWeeks` · `pilotCsv`) |
| 서버 저장 (표 4개 + 지점 단위 RLS) — 운영 DB 미적용 | `supabase/pilot.sql` · `lib/supabase/pilot-mappers.ts` · `pilot-sync.ts` |

결과는 직원이 누른 것만 센다. 실제 실증 결과는 아직 0건이다. 시험 E 의 오류 · 한계와 연구개발 계획은
`docs/verification/ax-3.0-test-e-limits.md` 에 따로 적었다.

---

## 2. 연결 구조

```
 [기존] 방문 기록 Visit ────────────── (모양 그대로) ──▶ 이용주기 · 우선순위 · 관리 과제 (LOCKED)
            │ visitId                                              │ 처리완료 (taskOverrides)
            ▼                                                      ▼
 [신규] 방문 반응 VisitFeedback ─ productVersionId ─▶ 제조 버전 ProductVersion ◀─ parentVersionId ─ 개선판
            │                                                      │
            ├─ joinReactions → summarize → 버전별 반응 · 재방문 (표본 · 기간 · 누락)
            ├─ compareStats · sameCustomerPairs → 개선 전후 비교
            ├─ conditionSummaries → 제조조건별 차이
            ├─ buildSuggestions → 개선 제안(규칙) ──▶ 담당자 승인 ──▶ 시험 기록 RndTrial
            │                                                   └──▶ 고객 후속 업무 RndFollowup
            │                                                             │ 처리완료
            └─ linkOutcomesToReactions / followupReactions ◀── 다음 방문의 반응 ┘
```

- 반응은 **방문 기록에 칸을 더하지 않고** 따로 저장한다. 서버 동기화가 방문 표를 통째로 바꿔도
  반응은 남고, 방문을 지우면 그 반응은 계산에서 빠진다(되돌리기를 위해 지우지 않고 둔다).
- 상담(consult)은 제품을 쓰지 않으므로 반응 계산에서 뺀다.

---

## 3. 판단 기준 (규칙 · 화면에도 같은 숫자로 적음)

| 기준 | 값 | 위치 |
|---|---|---|
| 판정에 필요한 만족도 표본 (버전마다) | 5건 | `analysis.ts` `MIN_SAMPLE` |
| 「차이 있음」 — 만족도 평균 | 0.5점 이상 | `MEANINGFUL_DIFF` |
| 「차이 있음」 — 불편 비율 | 15%p 이상 | `MEANINGFUL_RATE_DIFF` |
| 재방문 판정 기간 (안 지난 방문은 「판정 전」 으로 따로) | 30일 | `REVISIT_WINDOW_DAYS` |
| 반복 불편 — 최근 기간 · 건수 · 비율 | 60일 · 3건 · 20% | `suggest.ts` |
| 고객 후속 — 최근 기간 · 낮은 만족도 | 30일 · 2점 이하 | `suggest.ts` |

이 기준은 **통계 검정이 아니라 운영 규칙**이다. 표본이 작을 때 숫자를 만들지 않기 위한 문턱이며,
「AI READY」 표시는 지금 언어모델이 연결되어 있지 않음을 밝힌다. 재방문율은 판정에 넣지 않고
참고로만 보인다(버전 말고도 이유가 많다).

---

## 4. 시험 자료와 실제 자료의 분리

- 시험용 가상 자료는 **코드 안**(`lib/rnd/verification/fixture.ts`)에만 있다. id 는 모두 `test-`,
  고객 이름은 「시험고객 01」 식이며 매장 저장소 · 서버에 쓰지 않는다.
- `/rnd/verify` 는 실행 전후 매장 저장값을 비교해 「같음」 을 화면에 적는다 (`qa/rnd.mjs` 가 확인).
- 견본(DEMO) 자료에는 제품 하나만 있고 버전 · 반응 · 성과를 **지어내지 않았다**
  (`lib/rnd/seed.ts` — 제품 구성 설명만, 양 · 수치 없음).
- 「실제 운영 시작」 은 반응 · 결정 · 후속을 비우고 제조 기록은 남긴다.

---

## 5. 검증 방법과 결과

| 무엇 | 명령 / 화면 | 결과 (2026-12-10) |
|---|---|---|
| 독립 검증 시나리오 (제조 → 이용 → 반응 → 분석 → 업무 → 개선 → 비교 · 기존 vs 개선 비교시험 · 핵심 계산 · 예외상황) | `npm run verify:rnd` → `docs/verification/rnd-1.0-results.{json,md}` · 화면 `/rnd/verify` | 41건 통과 / 0건 실패 |
| 제품 연구 단위 시험 (서버 변환 포함) | `npx vitest run lib/rnd lib/supabase/rnd-mappers.test.ts` | 통과 |
| 브라우저 실주행 | `node qa/rnd.mjs` (회귀 묶음에 등록) | 71건 통과 |

검증 기록마다 **입력값 · 예상값 · 실제값 · 결과 · 계산 근거**가 남는다. 예상값은 구현에서
가져오지 않고 가상 자료 표를 손으로 센 값이다.

기존 방식과 개선 방식의 동일 조건 비교(같은 22건 방문 · 같은 고객):

| ID | 비교 | 기존 방식 | 개선 방식 |
|---|---|---|---|
| C1 | 방문마다 어느 버전을 썼는지 | 날짜로 추정 — 20/22 맞음 (옛 재고 2건 틀림) | 기록 — 22/22 |
| C2 | 전후 만족도 차이 | 날짜 구분 0.89점 | 버전 구분 1.33점 |
| C3 | 「너무 뜨거움」 찾기 | 메모 글자 검색 — 찾음 3 · 잘못 1 · 놓침 3 | 칩 — 6 / 0 / 0 |
| C4 | 반응 누락 | 구분 불가 | 누락 건수 따로 셈 |
| C5 | 같은 고객 전후 | 0명 | 5명 |
| C6 | 기존 우선순위 · 이용주기 결과 | — | R&D 자료를 넣고 빼도 동일 · 방문 기록 불변 |
| C7 | 관리 업무 처리결과 → 다음 방문 반응 | 연결 없음 | 처리 2건 → 재방문 1건 → 만족도 5 |

이 숫자들은 **가상 자료로 계산이 맞게 되는지 확인한 것**이며 매장 성과가 아니다.

---

## 6. 의학적 판단 제외

- 반응 칸은 고객이 **느낀 것**(온열감 · 만족도 · 불편)만 받는다. 몸 상태 · 효과를 적는 칸이 없다.
- 제안 · 비교 문장에 의학적 판단으로 읽힐 말이 들어가지 않는지 검증 E 항목과 `qa/rnd.mjs` 가 확인한다.
- 직원이 개선 목적 · 시험 결과에 「치료 · 효능」 같은 말을 적으면 저장 전에 알린다(막지는 않음).

---

## 7. 미검증 · 남은 일

| 항목 | 상태 | 이유 / 다음 |
|---|---|---|
| `supabase/rnd.sql` 을 실제 Supabase 프로젝트에 적용 · RLS 실측 | **운영 미적용 (승인 필요)** · 격리 DB 에서는 확인 | 3차에서 격리된 로컬 Postgres 에 같은 SQL 을 적용해 표 · 권한(RLS) · 저장/복원 · 다시 실행을 시험했다 (`npm run db:verify` 11/11 · `docs/operations-readiness.md`). 실제 Supabase 프로젝트 적용과 직원 · 관리자 계정 실측은 승인 뒤 `docs/supabase-migration.md` 1-B 순서로 |
| 두 기기 동시 기록 시 제품 연구 자료 합치기 | 단위 시험만 | `rnd-mappers.test.ts` (나중 것 우선 · 합치기 반복해도 같음). 실서버 2기기 실측 없음 |
| 제품 사진 저장 | jsonb 안 줄인 JPEG (장당 ~40KB · 버전당 4장) | 사진이 많아지면 Storage 버킷으로 옮길 것 |
| 실제 매장 반응 자료 | 0건 | 실운영 기록이 쌓여야 제안이 나온다. 숫자를 미리 채우지 않았다 |
| 판단 기준의 적정성 | 운영 규칙 | 실자료가 쌓이면 표본 · 차이 기준을 대표와 다시 정한다 |
| 다른 지점(2호점) 간 비교 | 구조만 | 지점별 branch_id 로 나뉘지만 지점 간 비교 화면은 없음 |
| `supabase/pilot.sql` (현장 실증 표) 운영 적용 | **운영 미적용 (승인 필요)** · 격리 DB 에서 확인 | `npm run db:verify` 23/23 (실증 5 · 운영 적용 도구 7 포함 — 확인 · 권한 시험 · 되돌리기 SQL 을 실제로 실행). 적용 순서 · 백업 · 권한 확인 · 되돌리기는 `docs/ops/supabase-apply-runbook.md` |
| 현장 실증 결과 | 0건 | 실제 매장에서 실증을 켠 날부터 쌓인다. 두 기기가 같은 날 각각 처음 열면 먼저 저장된 명단을 남기고 직원 추가분만 합친다 (단위 시험) — 실서버 2기기 실측 없음 |
