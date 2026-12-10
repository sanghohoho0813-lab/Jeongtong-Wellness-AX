# 운영 Supabase 적용 절차 — 제품 연구 표 · 현장 실증 표

> 개발 마감 단계에서 **준비만** 했다. 운영 DB 에는 아무것도 올리지 않았다.
> 이 문서의 모든 단계는 대표 승인 뒤, 사람이 직접 한다.
> 각 SQL 파일은 격리 DB 시험(`npm run db:verify` 16~22)에서 실제로 돌려 확인했다.

| 파일 | 하는 일 | 쓰기 여부 |
|---|---|---|
| `supabase/ops/00-precheck.sql` | 접속한 곳 · 표 29개 · 권한 함수 · **기존 표 지문** · 새 표 줄 수 | 읽기만 (read only 트랜잭션) |
| `supabase/rnd.sql` | 제품 연구 표 6 + 권한 | 새 표만 만든다 · 다시 돌려도 안전 |
| `supabase/pilot.sql` | 현장 실증 표 4 + 권한 | 새 표만 만든다 · 다시 돌려도 안전 |
| `supabase/ops/10-verify.sql` | 새 표 10개 있음 · RLS 켜짐 · 정책 수 → `ok 10/10` | 읽기만 |
| `supabase/ops/20-rls-smoke.sql` | 대표 · 직원 · 로그인 안 한 사람으로 바꿔 11가지 권한 시험 → `11/11` | 시험 줄을 넣고 **끝에서 모두 되돌린다** |
| `supabase/ops/90-rollback-pilot.sql` | 실증 표 4개만 지운다 | ⚠ 실증 기록 삭제 |
| `supabase/ops/91-rollback-rnd.sql` | 제품 연구 표 6개만 지운다 | ⚠ 제품 연구 기록 삭제 |
| `supabase/ops/30-hqs-rls.sql` | **별도 승인 항목** — 본사 표 RLS 켜기 (6절) | 기존 표 권한 변경 |

---

## 0. 지금 상태 (2026-12-11 확인)

- 운영 주소(Vercel Production)는 **Supabase 에 연결되어 있지 않다.** 화면 위 띠가 「기기 저장」이고 로그인이 없다.
  자료는 각 기기의 브라우저 저장소에만 있다. → 이 절차의 SQL 을 운영 프로젝트에 올려도 **운영 주소의 동작은
  바뀌지 않는다.** 서버 저장이 시작되는 때는 Vercel 운영 환경 변수에 Supabase 주소 · 공개 키를 넣는 때다
  (`docs/supabase-migration.md` 5절). 그것도 별도 승인이다.
- 따라서 순서는 **개발용 프로젝트에서 연습 → 승인 → 운영 프로젝트**다 (`docs/operations-readiness.md` 2절).
- 앱은 서버에 새 표가 없으면 그 자료를 그 기기에만 저장한다 (실증 화면: 「서버에 실증 표가 아직 없어 이 기기에만
  저장 중」). 표를 올리지 않아도 앱은 멈추지 않는다.

---

## 1. 승인 받을 것 (적용 전에 한 장으로)

- [ ] 올릴 **프로젝트 이름 · 주소** (개발 / 운영 중 어느 것인지 대표가 눈으로 확인)
- [ ] 올릴 파일: `rnd.sql` · `pilot.sql` (이미 올라간 기존 표 파일은 다시 올리지 않는다 — 3절)
- [ ] 백업 완료 (2절의 ①~④ 모두)
- [ ] 적용 시각 — 매장 영업이 없는 시간
- [ ] 권한 시험에 쓸 계정 두 개 (같은 지점의 대표/관리자 1 · 직원 1)
- [ ] 별도 승인 항목은 **따로** 묻는다: 6절 ⓐ 본사 표 RLS · ⓑ 함수 `search_path` 고정

---

## 2. 백업 — 적용 전에 반드시

| # | 무엇 | 어떻게 | 왜 |
|---|---|---|---|
| ① | Supabase 프로젝트 백업 | 대시보드 → Database → Backups 에서 최근 백업 시각 확인. 요금제에 따라 내려받기가 안 될 수 있으므로 ②를 반드시 함께 | 프로젝트 전체 되돌리기 |
| ② | `pg_dump` — 구조 · 자료 | 아래 명령. 접속 문자열은 대시보드 → Connect 에서 복사하고 **비밀번호는 명령줄에 쓰지 않는다**(묻는 창에 입력) | 표 단위 되살리기 |
| ③ | 앱 전체 백업 | **실제로 쓰는 기기마다** 설정 → 「전체 백업 (JSON)」 | 서버에 아직 올라가지 않은 기기 자료(실증 기록 · 제품 연구 · 연락 원치 않음)는 기기에만 있다 |
| ④ | 실증 원본 | 현장 실증 화면 → 「원본 CSV」 · 「일별 CSV」 | 사람이 바로 열어 보는 사본 |

```bash
# ② — 이 기기에서만, 결과 파일은 저장소 밖 · 대표 기기에 보관 (실제 개인정보가 들어 있다)
DB_URL='postgresql://postgres.<project-ref>@<host>:5432/postgres'   # 비밀번호 없이
pg_dump "$DB_URL" --schema=public --schema-only --no-owner -f before-schema.sql
pg_dump "$DB_URL" --schema=public --data-only   --no-owner -f before-data.sql
# 새 표가 이미 있을 때 — 그 표만 따로 (되돌리기 · 되살리기용)
pg_dump "$DB_URL" --data-only --no-owner \
  -t public.pilot_settings -t public.pilot_days -t public.pilot_outcomes -t public.contact_prefs \
  -f pilot-data.sql
pg_dump "$DB_URL" --data-only --no-owner \
  -t public.rnd_products -t public.rnd_product_versions -t public.rnd_trials \
  -t public.rnd_visit_feedback -t public.rnd_suggestion_decisions -t public.rnd_followups \
  -f rnd-data.sql
```

- 백업 파일을 저장소 · 메신저 · 메일에 올리지 않는다. 고객 이름 · 연락처 · 상담 내용이 들어 있다.
- `service_role` 키는 백업에도 앱에도 쓰지 않는다. `pg_dump` 는 DB 비밀번호로 한다.

---

## 3. 적용 순서

SQL 은 Supabase 대시보드 → SQL Editor 에서 **파일 하나씩 통째로** 붙여 넣고 실행한다. 결과 화면은 캡처해 보관한다.

| 단계 | 실행 | 통과 기준 | 멈출 때 |
|---|---|---|---|
| 1 | `ops/00-precheck.sql` | ① 접속한 프로젝트가 맞다 · ② `1-base` 19개 `present = true` · ③ 함수 둘 있음 · ④ **지문 세 값 기록** | 기존 표가 하나라도 없으면 멈춘다 — 기존 표부터 올려야 하는 프로젝트다(아래 주의) |
| 2 | `rnd.sql` | 오류 없이 끝남 | 오류 문장을 그대로 기록하고 멈춘다 |
| 3 | `pilot.sql` | 오류 없이 끝남 | 〃 |
| 4 | `ops/10-verify.sql` | 모든 줄 `ok`, 마지막 줄 `10/10` | `CHECK` 줄의 표 이름 · 정책 수 기록 → 5절 되돌리기 검토 |
| 5 | `ops/00-precheck.sql` 다시 | ④ **세 값이 1단계와 같다** (기존 표의 칸 · 권한 정책이 그대로) | 다르면 멈추고 1단계 결과와 비교 |
| 6 | `ops/20-rls-smoke.sql` | 맨 위 두 줄에 계정 id 를 넣고 실행 → 마지막 줄 `11/11` | `false` 줄의 내용 기록 → 앱 연결(Vercel 환경 변수)을 하지 않는다 |
| 7 | 앱 확인 (4절) | 모두 통과 | 〃 |

주의 — **기존 표 파일(`schema.sql` · `portal.sql` · `auth-hardening.sql`)은 이미 올라간 프로젝트에 다시 올리지 않는다.**
`schema.sql` 은 정책을 지우지 않고 만들기 때문에 두 번째 실행은 「이미 있다」 오류로 멈춘다. 격리 DB 에서 확인한 결과:

- 한 덩어리(트랜잭션)로 실행되는 SQL Editor 방식 → 오류와 함께 **아무것도 바뀌지 않는다.**
- 오류를 무시하고 다음 줄로 넘어가는 방식(`psql` 기본값) → 뒤쪽 권한 줄이 실행되어 **직원이 고객 연락처 원문을
  다시 읽을 수 있게 된다** (`auth-hardening.sql` 이 회수한 권한이 되살아남). 이때는 `auth-hardening.sql` 을 곧바로
  다시 실행하면 원래대로 잠긴다(두 번 돌려도 안전한 파일).

빈 프로젝트에 처음 올릴 때만 `schema → portal → auth-hardening → rnd → pilot` 순서로 올린다
(`docs/supabase-migration.md` 1절 · 2절 확인 포함).

계정 id 찾기: 대시보드 → Authentication → Users 에서 그 사람의 User UID. 그 계정이 `staff.auth_user_id` 로
같은 지점에 이어져 있어야 한다 (`docs/supabase-migration.md` 3절). 다른 지점 계정을 넣으면 시험이 시작 전에 멈춘다.

`20-rls-smoke.sql` 이 확인하는 것: 대표 — 실증 명단 · 제조 기록 저장 가능 / 직원 — 명단 보기 가능 · 명단 저장 막힘 ·
명단 고치기 0줄 · 연락 결과 · 연락 원치 않음 · 후속 업무 기록 가능 · 제조 기록 저장 막힘 / 로그인 안 한 사람 — 새 표
10개에서 0줄 · 기록 막힘. 시험 줄은 `1900-01-01` 날짜와 무작위 id 만 쓰고 맨 끝 `rollback` 으로 모두 사라진다.
다른 지점 · 고객 계정 · 퇴사 직원이 막히는지는 격리 DB 시험 7 · 8 · 14 가 확인한다.

---

## 4. 앱에서 사람이 확인할 것 (개발용 프로젝트에 연결한 주소에서)

1. 대표 로그인 → 오늘 할 일(브리핑) 띠 → 「현장 실증」(`/briefing/pilot`): 「서버에 실증 표가 아직 없어…」 문구가 **없다**.
2. 대표: 실증 시작 → 오늘 명단 저장 → 다른 기기에서 대표로 로그인하면 같은 명단이 보인다.
3. 직원 로그인: 고객 상세의 「지금 할 일」 카드에서 「처리 완료」 + 「연락 원치 않음」 (직원은 브리핑 화면에 들어가지 못한다) → 대표 기기의 실증 화면에 그 결과와 배지가 보인다.
4. 직원: 현장 실증 화면 주소(`/briefing/pilot`)로 들어가면 고객 목록(`/customers`)으로 돌아간다 (대표 · 관리자 전용, `qa/pilot.mjs` 가 같은 것을 본다).
5. 고객(MY WELLNESS) 계정: 자기 정보 외에 실증 · 제품 연구 내용이 어디에도 보이지 않는다.
6. 각 기기에서 설정 → 전체 백업 (JSON) 을 한 번 더 받아 둔다 (적용 직후 상태).

---

## 5. 되돌리기 — 문제가 생겼을 때

| 상황 | 할 일 |
|---|---|
| 4단계 `CHECK` · 6단계 `false` · 앱 확인 실패 | 앱(운영 주소)을 Supabase 에 **연결하지 않은 채로** 원인부터 본다. 표가 있어도 연결 전에는 아무 기기도 쓰지 않는다 |
| 실증 표를 없애야 할 때 | ① 실증 화면 CSV 두 개 · 각 기기 전체 백업 ② `pilot-data.sql` (2절) ③ `ops/00-precheck.sql` ⑤ 로 줄 수 기록 ④ `ops/90-rollback-pilot.sql` ⑤ `ops/00-precheck.sql` 다시 — ④ 지문이 처음과 같은지 |
| 제품 연구 표를 없애야 할 때 | 같은 순서로 `rnd-data.sql` → `ops/91-rollback-rnd.sql` |
| 다시 올릴 때 | `pilot.sql`(또는 `rnd.sql`) → `10-verify` 10/10 → 필요하면 `psql "$DB_URL" -f pilot-data.sql` 로 자료 되살리기 → `20-rls-smoke` 11/11 |
| 기존 표가 바뀐 것 같을 때 | 이 절차의 SQL 은 기존 표를 바꾸지 않는다(격리 DB 시험 19 · 20 · 21 이 지문으로 확인). 그래도 다르면 Supabase 백업(①) 또는 `before-schema.sql` · `before-data.sql` 로 되돌린다 — 대표 승인 뒤 |

되돌리기 SQL 은 `cascade` 를 쓰지 않는다. 다른 무엇이 그 표에 기대고 있으면 지우지 않고 멈춘다.
되돌린 뒤 앱은 그 자료를 다시 기기에만 저장한다 — 서비스는 멈추지 않는다.

---

## 6. 별도 승인 항목 (이번 적용과 묶지 않는다)

| | 무엇 | 지금 | 고치면 | 준비된 것 |
|---|---|---|---|---|
| ⓐ | **본사 표(`hqs`)에 RLS 가 없다** — 개발 마감 권한 점검에서 발견. `schema.sql` 처음부터 | Supabase 기본 권한 때문에 로그인 안 한 사람도 본사 이름을 읽고 · 고치고 · 새 줄을 넣을 수 있다(격리 DB 시험 22 에서 재현). 본사 이름 외 개인정보 없음 · 앱은 이 표를 읽지 않음 | 로그인한 사람 읽기만, 로그인 안 한 사람 0줄 · 쓰기 불가 | `ops/30-hqs-rls.sql` (두 번 돌려도 안전 · 되돌리기 한 줄 포함) — 격리 DB 시험 22 |
| ⓑ | `current_branch_id()` · `is_admin()` 의 `search_path` 고정 (`docs/operations-readiness.md` 3-④) | 당장 악용 경로는 확인되지 않음 | Supabase 보안 점검 경고 해소 | `alter function public.current_branch_id() set search_path = public;` · `is_admin()` 같은 한 줄 |

ⓐ · ⓑ 는 기존 표 · 함수를 바꾸므로 `00-precheck` ④ 의 정책 지문이 바뀐다(의도한 변화). 올린 뒤 지문을 새로 기록한다.

---

## 7. 이 절차가 하지 않는 것

- 운영 DB 에 무엇을 올리지 않았다. 개발용 프로젝트도 만들지 않았다 (사람이 계정 · 키를 만들어야 한다).
- Vercel 환경 변수를 바꾸지 않았다. 운영 주소를 Supabase 에 연결하는 일은 별도 승인이다.
- 기존 표 · 기존 정책 · 기존 함수를 바꾸지 않는다 (6절은 승인 항목으로 따로 둠).
- 백업 파일 · 접속 문자열 · 계정 id 를 저장소에 두지 않는다.

## 8. 격리 DB 시험과의 대응 (`npm run db:verify` · `lib/supabase/db-verify.test.ts`)

| 시험 | 확인한 것 |
|---|---|
| 16 | `00-precheck` 가 읽기 전용(쓰기를 섞으면 실패) · 표 29개 · 함수 둘 · 지문 · RLS 꺼진 표는 `hqs` 하나 |
| 17 | `10-verify` → `10/10` |
| 18 | `20-rls-smoke` → `11/11` · 시험 줄이 남지 않음 · 계정 id 를 안 넣거나 다른 지점 계정이면 멈춤 |
| 19 | `90-rollback-pilot` → 실증 표만 사라짐 · 제품 연구 줄 수 · 고객 수 · 기존 표 지문 그대로 · 두 번 돌려도 오류 없음 |
| 20 | `pilot.sql` 다시 → `10/10` · `11/11` · 지문 그대로 (표는 비어 있음 — 백업에서 되살릴 몫) |
| 21 | `91-rollback-rnd` → 제품 연구 표만 사라짐 · 실증 줄 그대로 · 다시 올리면 `10/10` · `11/11` |
| 22 | `30-hqs-rls` 전: 로그인 안 한 사람이 본사 표를 읽고 고침 / 후: 0줄 · 막힘 · 직원 · 고객 읽기 그대로 · 칸 지문 그대로 |

격리 DB 는 Supabase 의 역할 · `auth.uid()` · 기본 권한만 흉내 낸 로컬 Postgres 다. 실제 Supabase 의 로그인 ·
PostgREST · 대시보드 동작은 4절 사람 확인으로만 확인된다 — **아직 하지 않았다.**
