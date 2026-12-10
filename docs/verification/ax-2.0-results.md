# AX 기술검증 (비교시험 A · B · C · D) 2.0 — 결과

- 실행 시각: 2026-12-10T10:26:22.044Z
- 결과: **55건 통과 / 0건 실패** (총 55건)
- 자료: 시험 A 가상 고객 20명 (test-a-) — 날짜는 실행일 기준 「며칠 전」 으로 만든다 · 정답표는 실행 전에 커밋 · 연락 필요 13명
- 자료: 시험용 가상 데이터 (test-) — 고객 8명 · 방문 22건 · 버전 2개 · 날짜 고정

> 전부 시험용 가상 자료다. 「계산과 판단이 맞게 되는가」 의 증거이지 매장 성과가 아니다.

## 시험 A — 방식별 결과 (같은 가상 고객 20명)

| 방식 | 고른 수 | 놓친 수 | 지나치게 고른 수 | 틀린 수 | 근거가 맞음 | 할 일이 맞음 |
|---|---:|---:|---:|---:|---:|---:|
| 고정 7일 | 17 | 2 | 6 | 8 | 6 / 11 | 8 / 11 |
| 고정 14일 | 11 | 7 | 5 | 12 | 4 / 6 | 5 / 6 |
| 고정 21일 | 4 | 10 | 1 | 11 | 3 / 3 | 3 / 3 |
| 고정 30일 | 3 | 10 | 0 | 10 | 3 / 3 | 3 / 3 |
| 복합조건 판단 (기존 신청기술) | 12 | 1 | 0 | 1 | 12 / 12 | 12 / 12 |

정답 「연락 필요」 13명 · 「필요 없음」 7명. 고정 기간 중 가장 잘 맞은 값: 고정 7일.

## 실행 뒤 고친 예상값 (숨기지 않음)

| 시험 | 칸 | 처음 예상 | 고친 예상 | 까닭 |
|---|---|---|---|---|
| A-task | actionKinds | 4 | 3 | A06(상담만 하고 예약 없음 · 새 고객)은 엔진 분류가 [신규 후속, 상담 후 미예약] 순이라 첫 할 일이 「첫 이용 확인」 이다. 예상을 적을 때 상담 후속도 첫 할 일로 나온다고 잘못 셌다. 엔진 동작이 아니라 예상이 틀린 것이다. |

## 시험 A · 고객관리 판단 비교 — 12/12 통과

고정 방문기간 방식과 고객별 복합조건 판단을 같은 가상 고객 20명에 돌려 누락 · 과잉 · 근거 · 할 일을 견준다

| ID | 시험 | 입력값 | 예상값 | 실제값 | 결과 | 계산 근거 |
|---|---|---|---|---|---|---|
| A-0 | 정답표 — 연락 필요 13명 · 필요 없음 7명 (실행 전에 적음) | 시험 고객 20명 · 현장 업무 기준 7문장 | {"needs":13,"notNeeded":7} | {"needs":13,"notNeeded":7} | PASS | care-fixture.ts 의 needs 칸을 센 값 |
| A-fixed7 | 고정 7일 — 고른 분 · 놓친 분 · 지나치게 고른 분 · 근거 · 할 일 | 마지막 방문(없으면 등록일) 뒤 7일 이상이면 대상 | {"selected":17,"missed":2,"over":6,"reasonMatched":6,"actionMatched":8,"missedCodes":["A05","A06"],"overCodes":["A02","A09","A10","A15","A16","A19"]} | {"selected":17,"missed":2,"over":6,"reasonMatched":6,"actionMatched":8,"missedCodes":["A05","A06"],"overCodes":["A02","A09","A10","A15","A16","A19"]} | PASS | 예상값은 care-fixture.ts EXPECTED (실행 전 손으로 셈) |
| A-fixed14 | 고정 14일 — 고른 분 · 놓친 분 · 지나치게 고른 분 · 근거 · 할 일 | 마지막 방문(없으면 등록일) 뒤 14일 이상이면 대상 | {"selected":11,"missed":7,"over":5,"reasonMatched":4,"actionMatched":5,"missedCodes":["A03","A04","A05","A06","A12","A14","A18"],"overCodes":["A02","A09","A10","A16","A19"]} | {"selected":11,"missed":7,"over":5,"reasonMatched":4,"actionMatched":5,"missedCodes":["A03","A04","A05","A06","A12","A14","A18"],"overCodes":["A02","A09","A10","A16","A19"]} | PASS | 예상값은 care-fixture.ts EXPECTED (실행 전 손으로 셈) |
| A-fixed21 | 고정 21일 — 고른 분 · 놓친 분 · 지나치게 고른 분 · 근거 · 할 일 | 마지막 방문(없으면 등록일) 뒤 21일 이상이면 대상 | {"selected":4,"missed":10,"over":1,"reasonMatched":3,"actionMatched":3,"missedCodes":["A01","A03","A04","A05","A06","A11","A12","A13","A14","A18"],"overCodes":["A16"]} | {"selected":4,"missed":10,"over":1,"reasonMatched":3,"actionMatched":3,"missedCodes":["A01","A03","A04","A05","A06","A11","A12","A13","A14","A18"],"overCodes":["A16"]} | PASS | 예상값은 care-fixture.ts EXPECTED (실행 전 손으로 셈) |
| A-fixed30 | 고정 30일 — 고른 분 · 놓친 분 · 지나치게 고른 분 · 근거 · 할 일 | 마지막 방문(없으면 등록일) 뒤 30일 이상이면 대상 | {"selected":3,"missed":10,"over":0,"reasonMatched":3,"actionMatched":3,"missedCodes":["A01","A03","A04","A05","A06","A11","A12","A13","A14","A18"],"overCodes":[]} | {"selected":3,"missed":10,"over":0,"reasonMatched":3,"actionMatched":3,"missedCodes":["A01","A03","A04","A05","A06","A11","A12","A13","A14","A18"],"overCodes":[]} | PASS | 예상값은 care-fixture.ts EXPECTED (실행 전 손으로 셈) |
| A-composite | 복합조건 판단 (기존 신청기술) — 고른 분 · 놓친 분 · 지나치게 고른 분 · 근거 · 할 일 | 같은 20명을 기존 우선순위 엔진(generateDailyBriefing)에 그대로 | {"selected":12,"missed":1,"over":0,"reasonMatched":12,"actionMatched":12,"missedCodes":["A17"],"overCodes":[]} | {"selected":12,"missed":1,"over":0,"reasonMatched":12,"actionMatched":12,"missedCodes":["A17"],"overCodes":[]} | PASS | 예상값은 care-fixture.ts EXPECTED (실행 전 손으로 셈) |
| A-best | 고정 기간 넷 중 가장 잘 맞는 값과 견준다 (고정 방식에 불리하지 않게) | 고정 7 · 14 · 21 · 30일의 틀린 수(놓침 + 지나침) | {"best":"fixed7","errors":8} | {"best":"fixed7","errors":8} | PASS |  |
| A-pair | 같은 14일째인데 — 7일 주기(A01)는 연락, 30일 주기(A02)는 아직 | A01: 7일마다 오시다 14일째 · A02: 30일마다 오시다 14일째 | {"fixed14":{"A01":true,"A02":true},"composite":{"A01":true,"A02":false}} | {"fixed14":{"A01":true,"A02":true},"composite":{"A01":true,"A02":false}} | PASS |  |
| A-task | 복합조건 판단 — 고른 분마다 판단근거와 할 일이 함께 생긴다 | 복합조건으로 고른 12명 | {"selected":12,"withReasons":12,"withAction":12,"actionKinds":3} | {"selected":12,"withReasons":12,"withAction":12,"actionKinds":3} | PASS | 할 일 종류: 방문 안내 · 이용권 안내 · 첫 이용 확인 (고정 방식은 1종). 상담 후속은 A06 의 둘째 분류라 첫 할 일로 나오지 않는다 |
| A-explain | 점수 풀이(조건별 점수)의 합과 근거 문장이 엔진과 한 글자도 다르지 않다 | 시험 고객 20명을 풀이 계층과 엔진에 각각 | {"consistent":20} | {"consistent":20} | PASS |  |
| A-after | 처리 → 방문 → 다시 판단: 연락 처리 뒤 오늘 오시면 관리 대상에서 빠진다 | A01 과제를 오늘 09:30 「연락 완료」, 15:00 방문 기록, 다음 예정일 7일 뒤 | {"before":87,"beforeListed":true,"handled":"done","after":0,"afterListed":false} | {"before":87,"beforeListed":true,"handled":"done","after":0,"afterListed":false} | PASS | 처리 전 87점 = 예정일 7일 지남 30+7×3 · 주기 7일 늦음 25+7×1.5 → 86.5 반올림 |
| A-repeat | 다시 돌려도 같은 결과 (재현성) | 같은 시험 자료로 복합조건 판단을 한 번 더 | {"selected":12,"missed":1,"over":0,"reasonMatched":12,"actionMatched":12,"missedCodes":["A17"],"overCodes":[]} | {"selected":12,"missed":1,"over":0,"reasonMatched":12,"actionMatched":12,"missedCodes":["A17"],"overCodes":[]} | PASS |  |

## 시험 B · 제조이력과 고객 반응 연계 — 16/16 통과

버전 · 방문 · 반응이 정확히 이어지는지, 버전 변경 · 누락 · 중복 입력 · 같은 고객 반복 이용 같은 예외까지

| ID | 시험 | 입력값 | 예상값 | 실제값 | 결과 | 계산 근거 |
|---|---|---|---|---|---|---|
| B-S2-1 | 방문 기록마다 사용 제품 버전이 이어진다 | 1~10번 방문 (고객 6명) — 전부 v1 | {"visits":10,"customers":6,"linkedToV1":10} | {"visits":10,"customers":6,"linkedToV1":10} | PASS | 표 1~10번 · 고객 1~6 |
| B-S3-1 | 반응 수집 — 표본 · 누락이 따로 세어진다 | 1~10번 중 6번은 버전만 적고 반응은 비움 | {"withReaction":9,"rated":9,"missingAny":1} | {"withReaction":9,"rated":9,"missingAny":1} | PASS |  |
| B-C1 | 버전 귀속 정확도 — 제조일로 짐작(기존) vs 방문 때 버전 기록(개선) | 22건 · v2 제조(10.10) 뒤에도 v1 재고를 쓴 방문 2건(21 · 22번) | {"legacy":"20/22","improved":"22/22"} | {"legacy":"20/22","improved":"22/22"} | PASS | 기존 방식은 재고가 겹친 2건을 v2 로 잘못 넣는다 |
| B-C2 | 귀속 오류가 전후 차이를 흐린다 — 반응 값은 같고 버전 연결만 다르게 | 같은 22건 · 같은 반응 값 | {"legacyDiff":0.89,"improvedDiff":1.33} | {"legacyDiff":0.89,"improvedDiff":1.33} | PASS | 기존: v1 28/9=3.11 · v2 44/11=4.00 → +0.89 / 개선: 3.00 → 4.33 → +1.33 |
| B-C3 | 「너무 뜨거움」 찾기 — 메모 낱말 검색(기존) vs 불편 칸(개선) | 실제 「너무 뜨거움」 6건 · 메모 표현 6가지 중 「뜨겁/뜨거」 가 든 것 3가지 · 「뜨거운 차」 메모 1건 | {"legacy":{"found":3,"wrong":1,"missed":3},"improved":{"found":6,"wrong":0,"missed":0}} | {"legacy":{"found":3,"wrong":1,"missed":3},"improved":{"found":6,"wrong":0,"missed":0}} | PASS | 이 표의 메모 문구에서 나온 값이다 — 현장 성과가 아니라, 자유 메모만으로는 표현이 달라지면 놓친다는 것을 보이는 시험 |
| B-C4 | 반응 누락을 셀 수 있는가 | 반응을 묻지 않은 방문 2건(6 · 17번) | {"legacy":"구분 불가 — 빈 메모는 「문제 없음」 과 「안 물어봄」 이 같다","improved":{"v1":1,"v2":1}} | {"legacy":"구분 불가 — 빈 메모는 「문제 없음」 과 「안 물어봄」 이 같다","improved":{"v1":1,"v2":1}} | PASS |  |
| B-K5 | 같은 날 두 번 오신 것은 「다시 오심」 이 아니다 | 같은 고객 · 같은 날 오전/오후 두 건 · 그 뒤 방문 없음 · 60일 경과 | {"returned":0,"eligible":2} | {"returned":0,"eligible":2} | PASS |  |
| B-E1 | 제품도 반응도 하나 없는 첫날 — 멈추지 않고 빈 결과 | 버전 0 · 방문 0 · 반응 0 | {"suggestions":0,"visits":0,"mean":null} | {"suggestions":0,"visits":0,"mean":null} | PASS |  |
| B-E2 | 지워진 방문에 남은 반응 — 계산에서 빼고 따로 센다 (되돌리기를 위해 지우지 않음) | 반응 2건 중 1건의 방문이 삭제됨 | {"rows":1,"orphan":1} | {"rows":1,"orphan":1} | PASS |  |
| B-E3 | 등록되지 않은 버전을 가리키는 반응 — 버전 「모름」 으로 두고 센다 | 반응의 버전 id = 'test-ver-없음' | {"versionId":null,"unknown":1} | {"versionId":null,"unknown":1} | PASS |  |
| B-E4 | 범위 밖 값(만족도 7 · 온열감 0)은 평균에 넣지 않고 누락으로 센다 | 만족도 7 · 온열감 0 · 모르는 불편 코드 'bad' | {"rated":0,"warmthRated":0,"discomforts":0,"missingSatisfaction":1} | {"rated":0,"warmthRated":0,"discomforts":0,"missingSatisfaction":1} | PASS |  |
| B-E5 | 상담 기록 · 앞날짜 방문은 제품 반응 계산에서 뺀다 | 상담 1건(반응 있음) · 비교일 뒤 날짜의 방문 1건 | {"rows":0,"future":1} | {"rows":0,"future":1} | PASS |  |
| B-E6 | 같은 방문에 반응이 두 번 적히면 나중 것을 쓴다 | 1번 방문 — 12:00 만족 3, 13:00 만족 5 | {"satisfaction":5,"duplicate":1} | {"satisfaction":5,"duplicate":1} | PASS |  |
| B-E7 | 반응이 0건인 새 버전과 비교 — 판단 보류 | v1(반응 11건) vs 방문 0건인 v3 | {"verdict":"insufficient","reason":"만족도 표본 개선 전 11건 · 개선 후 0건 — 각각 5건 이상이어야 판정합니다"} | {"verdict":"insufficient","reason":"만족도 표본 개선 전 11건 · 개선 후 0건 — 각각 5건 이상이어야 판정합니다"} | PASS |  |
| B-change | 방문 기록을 고쳐 사용 버전을 바꾸면 그 반응이 새 버전 집계로 옮겨 간다 | 21번 방문(고객 06 · 너무 뜨거움 · 만족 2)을 v1 → v2 로 고침 | {"before":{"v1":12,"v2":10},"after":{"v1":11,"v2":11},"v2TooHot":{"before":1,"after":2}} | {"before":{"v1":12,"v2":10},"after":{"v1":11,"v2":11},"v2TooHot":{"before":1,"after":2}} | PASS | v1 = 1~10번 + 21 · 22번 = 12, v2 = 11~20번 = 10. v2 의 「너무 뜨거움」 은 18번 1건 → 21번이 들어와 2건 |
| B-repeat | 같은 고객이 여러 번 써도 — 방문은 매번 세고, 이용 고객 수는 한 번만 | 고객 01: v1 두 번(1 · 7번) · v2 두 번(11 · 18번) | {"v1":{"visits":12,"customers":7},"v2":{"visits":10,"customers":7},"customer01":{"v1":2,"v2":2}} | {"v1":{"visits":12,"customers":7},"v2":{"visits":10,"customers":7},"customer01":{"v1":2,"v2":2}} | PASS | v1 이용 고객 01~06 · 08 = 7명, v2 이용 고객 01 02 03 04 05 07 08 = 7명 |

## 시험 C · 개선 전후 비교 — 14/14 통과

개선 전후 집계 수치 · 같은 고객 비교 · 개선업무 처리 상태가 맞게 계산되는지

| ID | 시험 | 입력값 | 예상값 | 실제값 | 결과 | 계산 근거 |
|---|---|---|---|---|---|---|
| C-S3-2 | 만족도 평균 · 알맞음 비율 · 불편 비율 | 만족도 3,3,2,4,2,3,4,3,4 · 온열감 5,4,5,3,5,4,3,4,3 · 「너무 뜨거움」 1·3·5·7번 | {"satisfactionMean":3.11,"warmthRightShare":0.3333,"discomfortRate":0.4444,"tooHot":4} | {"satisfactionMean":3.11,"warmthRightShare":0.3333,"discomfortRate":0.4444,"tooHot":4} | PASS | 28÷9=3.11 · 알맞음(3) 3건÷9=0.3333 · 불편 있는 방문 4÷반응 9=0.4444 |
| C-S6-1 | 개선 전 → 개선 후 바뀐 조건이 자동으로 대조된다 | v2 = v1 에서 쑥 40→35g · 발효 기간 7→10일만 변경 | ["쑥 40g → 35g","발효 기간 7일 → 10일"] | ["쑥 40g → 35g","발효 기간 7일 → 10일"] | PASS |  |
| C-S6-2 | v1 을 「사용 종료」 로 바꾸면 변경 이력이 한 줄 쌓인다 | v1 상태 현재 사용 → 사용 종료 | {"fields":["상태"],"details":["상태 현재 사용 → 사용 종료"]} | {"fields":["상태"],"details":["상태 현재 사용 → 사용 종료"]} | PASS |  |
| C-S7-1 | 버전별 표본 · 기간 · 누락 | 1~22번 전체 · 비교일 2026-12-01 | {"v1":{"visits":12,"rated":11,"missing":1,"from":"2026-09-05","to":"2026-10-13"},"v2":{"visits":10,"rated":9,"missing":1,"from":"2026-10-12","to":"2026-11-20"}} | {"v1":{"visits":12,"rated":11,"missing":1,"from":"2026-09-05","to":"2026-10-13"},"v2":{"visits":10,"rated":9,"missing":1,"from":"2026-10-12","to":"2026-11-20"}} | PASS | v1 = 1~10 + 21 · 22번(재고) / v2 = 11~20번 · 누락 6번 · 17번 |
| C-S7-2 | 전후 비교 판정 — 개선 후가 더 좋음 | v1 만족도 33/11 · 불편 5/11 · v2 만족도 39/9 · 불편 1/9 | {"a":3,"b":4.33,"satisfactionDiff":1.33,"discomfortRateDiff":-0.3434,"verdict":"better"} | {"a":3,"b":4.33,"satisfactionDiff":1.33,"discomfortRateDiff":-0.3434,"verdict":"better"} | PASS | 3.00 → 4.33 (+1.33 ≥ 0.5) · 45% → 11% (−34%p ≥ 15%p) |
| C-S7-3 | 같은 고객의 반응 변화 — 두 버전을 모두 쓴 5명 | 고객 1~5 (6 · 8번 고객은 한쪽 만족도가 없어 제외) | {"pairs":5,"improved":5,"same":0,"worse":0,"meanDiff":1.3,"diffs":[1,0.5,2,1,2]} | {"pairs":5,"improved":5,"same":0,"worse":0,"meanDiff":1.3,"diffs":[1,0.5,2,1,2]} | PASS | 1: 3→4 · 2: 3.5→4 · 3: 2.5→4.5 · 4: 4→5 · 5: 2→4 → 평균 6.5÷5=1.3 |
| C-S7-4 | 후속 업무 처리결과 → 그 뒤 방문 반응이 이어진다 | 고객1 후속 10.7 처리 · 고객5 후속 10.8 처리 | [{"customer":"test-cus-1","before":3,"after":4,"afterVisit":"test-vis-11"},{"customer":"test-cus-5","before":2,"after":4,"afterVisit":"test-vis-14"}] | [{"customer":"test-cus-1","before":3,"after":4,"afterVisit":"test-vis-11"},{"customer":"test-cus-5","before":2,"after":4,"afterVisit":"test-vis-14"}] | PASS |  |
| C-C5 | 같은 고객의 전후 비교가 가능한가 | 고객 1~5 | {"legacyPairs":0,"improvedPairs":5} | {"legacyPairs":0,"improvedPairs":5} | PASS |  |
| C-C7 | 기존 과제 처리결과 → 다시 오심 → 반응 (기존엔 끊겨 있던 고리) | 고객4 재방문 예약(10.18) · 고객6 부재(10.20) | {"handled":2,"revisited":1,"withReaction":1,"satisfactionMean":5,"daysToVisit":[2,null]} | {"handled":2,"revisited":1,"withReaction":1,"satisfactionMean":5,"daysToVisit":[2,null]} | PASS | 고객4 다음 방문 10.20(16번, 만족 5) · 고객6 은 10.20 뒤 방문 없음 |
| C-K1 | 30일 재방문 — 판정 전(30일 안 지남)은 「안 오심」 으로 세지 않는다 | 비교일 12.1 · v2 방문 10건 중 19번(11.5) · 20번(11.20)은 아직 30일 전 | {"v1":{"eligible":12,"returned":10,"pending":0,"rate":0.8333},"v2":{"eligible":8,"returned":2,"pending":2,"rate":0.25}} | {"v1":{"eligible":12,"returned":10,"pending":0,"rate":0.8333},"v2":{"eligible":8,"returned":2,"pending":2,"rate":0.25}} | PASS | v1 안 오심: 5번(34일 뒤) · 21번 / v2 돌아옴: 11→18번 · 13→19번 |
| C-K2 | 판정 기준 경계 — 만족도 표본 4건이면 판단 보류, 5건부터 판정 | 만족도 5점 4건 vs 3점 5건 / 5점 5건 vs 3점 5건 | ["insufficient","better"] | ["insufficient","better"] | PASS |  |
| C-K3 | 반복 불편 경계 — 2건은 아님 · 3건이라도 20% 미만이면 아님 · 3건 20% 이상이면 후보 | 반응 10건 중 2건 / 반응 16건 중 3건(18.75%) / 반응 15건 중 3건(20%) | [false,false,true] | [false,false,true] | PASS |  |
| C-K4 | 엇갈림 판정 — 만족도는 올랐는데 불편도 늘면 「엇갈림」 | 개선 전 만족 3점 5건·불편 0 / 개선 후 만족 4점 5건·불편 5건 | mixed | mixed | PASS |  |
| C-E8 | 깨진 저장 자료를 읽어도 멈추지 않는다 | versions 에 id 없는 줄 · feedback 이 문자열 · decisions 가 null | {"versions":1,"feedback":0,"decisions":0,"products":0} | {"versions":1,"feedback":0,"decisions":0,"products":0} | PASS |  |

## 시험 D · 전체 업무 연결 — 13/13 통과

제조 버전 등록 → 반응 입력 → 개선 제안 → 담당자 승인 → 실행업무 → 개선 결과 기록까지 한 줄로

| ID | 시험 | 입력값 | 예상값 | 실제값 | 결과 | 계산 근거 |
|---|---|---|---|---|---|---|
| D-S1-1 | 개선 전 버전(v1)의 배합 · 규격 · 제조조건이 칸별로 남는다 | v1 — 쑥 40g · 특제 반죽 300g / 무게 340g · 크기 20cm / 발효 7일 · 건조 10일 · 제조일 2026-09-01 | {"ingredients":2,"spec":2,"conditions":2,"madeAt":"2026-09-01"} | {"ingredients":2,"spec":2,"conditions":2,"madeAt":"2026-09-01"} | PASS |  |
| D-S1-2 | 다음 버전 이름은 v2 로 매겨진다 | 같은 제품에 v1 하나 | v2 | v2 | PASS |  |
| D-S4-1 | 반복되는 불편 — 「너무 뜨거움」 하나만 후보로 뽑힌다 | 분석일 2026-10-06 · 최근 60일 · 기준 3건 이상 + 20% 이상 | {"kinds":["repeat_discomfort","customer_followup"],"repeatId":"repeat:test-ver-1:too_hot","hit":4,"n":9,"missing":1} | {"kinds":["repeat_discomfort","customer_followup"],"repeatId":"repeat:test-ver-1:too_hot","hit":4,"n":9,"missing":1} | PASS | 너무 뜨거움 4/9=44% ≥ 20% · 냄새 1건 < 3건 |
| D-S4-2 | 고객 후속 — 최근 30일 마지막 방문에 불편을 말씀하신 분만 | 고객별 마지막 방문: 1(9.20 뜨거움) · 2(9.25) · 3(10.1) · 4(10.5) · 5(9.12 만족 2·뜨거움) · 6(9.15 반응 없음) | {"customers":["test-cus-1","test-cus-5"],"visits":["test-vis-07","test-vis-05"]} | {"customers":["test-cus-1","test-cus-5"],"visits":["test-vis-07","test-vis-05"]} | PASS |  |
| D-S4-3 | 제안 문장에 의학적 판단 표현이 없다 | ④단계 제안 2건의 제목 · 근거 · 실행 · 주의 문장 | [] | [] | PASS |  |
| D-S5-1 | 제품 제안을 승인하면 개선 시험 기록이 생긴다 | 「너무 뜨거움」 반복 제안 → 승인 | {"versionId":"test-ver-1","outcome":"running","purpose":"반죽 두께나 쑥 양을 줄인 시험품을 만들어 온열감을 같은 방법으로 비교","linked":true} | {"versionId":"test-ver-1","outcome":"running","purpose":"반죽 두께나 쑥 양을 줄인 시험품을 만들어 온열감을 같은 방법으로 비교","linked":true} | PASS |  |
| D-S5-2 | 고객 제안을 승인하면 고객마다 후속 업무(판단근거 · 실행업무)가 생긴다 | 후속 확인 제안 → 승인 | {"count":2,"customers":["test-cus-1","test-cus-5"],"status":["open","open"],"hasReason":true} | {"count":2,"customers":["test-cus-1","test-cus-5"],"status":["open","open"],"hasReason":true} | PASS |  |
| D-S5-3 | 승인 전에는 아무것도 반영되지 않는다 (결정 기록만 남는 보류와 구분) | 같은 제안을 「보류」 | {"trial":false,"followups":0,"status":"rejected"} | {"trial":false,"followups":0,"status":"rejected"} | PASS |  |
| D-S7-5 | 비교일의 제안 — 버전 차이 1건 + 제조조건별 차이 2건(원인 단정 금지 주의 포함) | v1(사용 종료) · v2 · 비교일 2026-12-01 | {"kinds":["version_gap","condition_gap","condition_gap"],"gapId":"gap:test-ver-1>test-ver-2:better","conditionLabels":["발효 기간","쑥"],"confoundedCaution":2} | {"kinds":["version_gap","condition_gap","condition_gap"],"gapId":"gap:test-ver-1>test-ver-2:better","conditionLabels":["발효 기간","쑥"],"confoundedCaution":2} | PASS | 사용 종료 버전은 반복 불편 제안에서 빠짐 · v2 너무 뜨거움 1건 < 3건 · 특제 반죽은 값이 같아 제외 |
| D-C6 | 기존 신청기술 보존 — 이용주기 · 우선순위 · 과제가 제품 연구 자료와 무관하게 같다 | 같은 고객 8명 · 방문 22건, 반응 · 버전 연결 전과 후 | {"identical":true,"visitsUntouched":true} | {"identical":true,"visitsUntouched":true} | PASS |  |
| D-E9 | 이미 후속 업무가 만들어진 방문으로는 다시 제안하지 않는다 | ④단계와 같은 자료 + 그때 만든 후속 업무 2건 | false | false | PASS |  |
| D-E10 | 모든 제안 문장에 의학적 판단 표현이 없다 | 제안 문장 30줄 · 금지어 치료 진단 효능 … | [] | [] | PASS |  |
| D-E11 | 시험용 가상 데이터는 표시가 붙어 있고 실행해도 같은 결과 (실제 자료와 분리) | 시험 자료의 모든 id · 두 번 실행 | {"allPrefixed":true} | {"allPrefixed":true} | PASS |  |

