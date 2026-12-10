-- =========================================================
-- 적용 뒤 확인 — 새 표 열 개가 있고 RLS 가 켜져 있고 정책 수가 맞는지 (읽기만 한다)
-- =========================================================
--
-- 모든 줄의 result 가 ok 여야 다음(계정별 권한 시험 20-rls-smoke.sql)으로 간다.
-- 기존 표가 바뀌지 않았는지는 00-precheck.sql 의 ④ 를 적용 전 값과 견준다.
-- =========================================================

begin transaction read only;

with expected(name, want_policies) as (values
  ('rnd_products',2),('rnd_product_versions',2),('rnd_trials',2),('rnd_suggestion_decisions',2),
  ('rnd_visit_feedback',1),('rnd_followups',1),
  ('pilot_settings',2),('pilot_days',2),('pilot_outcomes',1),('contact_prefs',1)),
st as (
  select e.name, e.want_policies,
         (c.oid is not null) as present,
         coalesce(c.relrowsecurity, false) as rls_on,
         (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = e.name) as have_policies
  from expected e
  left join pg_class c on c.relname = e.name and c.relkind = 'r' and c.relnamespace = 'public'::regnamespace)
select name, present, rls_on, have_policies || '/' || want_policies as policies,
       case when present and rls_on and have_policies = want_policies then 'ok' else 'CHECK' end as result
from st
order by name;

-- 한 줄 요약 — ok 10/10 이어야 한다
with expected(name, want_policies) as (values
  ('rnd_products',2),('rnd_product_versions',2),('rnd_trials',2),('rnd_suggestion_decisions',2),
  ('rnd_visit_feedback',1),('rnd_followups',1),
  ('pilot_settings',2),('pilot_days',2),('pilot_outcomes',1),('contact_prefs',1))
select count(*) filter (where c.oid is not null and c.relrowsecurity
         and (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = e.name) = e.want_policies)
       || '/' || count(*) as ok
from expected e
left join pg_class c on c.relname = e.name and c.relkind = 'r' and c.relnamespace = 'public'::regnamespace;

rollback;
