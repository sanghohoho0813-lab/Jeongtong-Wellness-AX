-- =========================================================
-- 승인 항목 — 본사 표(hqs)에 RLS 켜기 (기존 표를 바꾸므로 대표 승인 뒤에만 올린다)
-- =========================================================
--
-- 발견: 개발 마감 권한 점검(00-precheck ②)에서 public 표 가운데 hqs 하나만 RLS 가 꺼져 있다.
--       schema.sql 처음부터 그랬다 (본사 이름만 담는 표라 select 권한만 주고 RLS 를 켜지 않았다).
-- 영향: Supabase 는 public 의 새 표에 anon(로그인 안 한 사람)에게도 기본 권한을 준다.
--       RLS 가 없으면 로그인 없이 본사 이름을 읽고 · 고치고 · 새 줄을 넣을 수 있다.
--       (격리 DB 에서 확인 — 고객 · 방문 등 다른 표는 RLS 로 0줄)
--       본사 이름 외 개인정보는 없다. 앱 코드는 이 표를 읽지 않는다.
-- 고친 뒤: 로그인한 직원 · 고객은 지금처럼 읽기만, 로그인 안 한 사람은 0줄 · 쓰기 불가.
--
-- 두 번 돌려도 안전하다. 되돌리기: 맨 아래 주석.
-- 적용 뒤 00-precheck ② 에서 hqs 의 rls_on 이 true, ④ 의 정책 지문은 바뀐다(의도한 변화).
-- =========================================================

begin;
alter table public.hqs enable row level security;
drop policy if exists hqs_read on public.hqs;
create policy hqs_read on public.hqs for select to authenticated using (true);
commit;

-- 되돌리기 (승인 뒤 문제가 있을 때만):
--   begin; drop policy if exists hqs_read on public.hqs; alter table public.hqs disable row level security; commit;
