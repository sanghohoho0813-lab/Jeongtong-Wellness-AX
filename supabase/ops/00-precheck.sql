-- =========================================================
-- 운영 적용 전 확인 — 읽기만 한다 (자료 · 표 · 권한을 바꾸지 않는다)
-- =========================================================
--
-- 언제: rnd.sql · pilot.sql 을 올리기 **전**과 **뒤**에 한 번씩.
-- 두 번의 「기존 표 지문(base_fingerprint)」 이 같으면 기존 표 · 기존 권한이 바뀌지 않았다는 뜻이다.
-- 결과 화면을 그대로 저장해 둔다 (적용 기록).
--
-- 전체를 읽기 전용 트랜잭션으로 감싸고 마지막에 되돌린다 — 실수로 쓰기가 섞여도 실패한다.
-- 순서와 해석은 docs/ops/supabase-apply-runbook.md
-- =========================================================

begin transaction read only;

-- ① 접속한 곳 — 운영 프로젝트가 맞는지 사람이 눈으로 확인한다
select current_database() as db, current_user as who, now() as checked_at, version() as server;

-- ② 있어야 할 표 · 새로 올릴 표 — 있는지 · RLS 가 켜져 있는지
--    hqs(본사 이름)만 기존부터 rls_on = false 다 — 30-hqs-rls.sql (승인 항목) 을 올리면 true.
with expected(kind, name) as (values
  ('1-base','hqs'),('1-base','branches'),('1-base','staff'),('1-base','customers'),('1-base','service_products'),
  ('1-base','memberships'),('1-base','visits'),('1-base','briefing_task_logs'),('1-base','ax_coach_missions'),
  ('1-base','branch_settings'),('1-base','staff_display_settings'),('1-base','customer_preferences'),
  ('1-base','visit_applied_preferences'),('1-base','customer_accounts'),('1-base','customer_link_codes'),
  ('1-base','customer_wellness_profiles'),('1-base','customer_feedback'),('1-base','customer_requests'),
  ('1-base','customer_content_interactions'),
  ('2-rnd','rnd_products'),('2-rnd','rnd_product_versions'),('2-rnd','rnd_trials'),('2-rnd','rnd_visit_feedback'),
  ('2-rnd','rnd_suggestion_decisions'),('2-rnd','rnd_followups'),
  ('3-pilot','pilot_settings'),('3-pilot','pilot_days'),('3-pilot','pilot_outcomes'),('3-pilot','contact_prefs'))
select e.kind, e.name, (c.oid is not null) as present, coalesce(c.relrowsecurity, false) as rls_on
from expected e
left join pg_class c on c.relname = e.name and c.relkind = 'r' and c.relnamespace = 'public'::regnamespace
order by e.kind, e.name;

-- ③ 권한 판단에 쓰는 함수 — 있어야 한다 (search_path 고정 여부도 함께 본다 · 운영준비 3-④)
select p.proname as function, p.prosecdef as security_definer, coalesce(array_to_string(p.proconfig, ','), '(없음)') as settings
from pg_proc p
where p.pronamespace = 'public'::regnamespace and p.proname in ('current_branch_id', 'is_admin')
order by 1;

-- ④ 기존 표 지문 — 칸 구성과 권한 정책을 한 줄로. 적용 전 · 뒤 값이 같아야 한다
with base(name) as (values
  ('hqs'),('branches'),('staff'),('customers'),('service_products'),('memberships'),('visits'),
  ('briefing_task_logs'),('ax_coach_missions'),('branch_settings'),('staff_display_settings'),
  ('customer_preferences'),('visit_applied_preferences'),('customer_accounts'),('customer_link_codes'),
  ('customer_wellness_profiles'),('customer_feedback'),('customer_requests'),('customer_content_interactions'))
select
  (select md5(coalesce(string_agg(c.table_name || '.' || c.column_name || ':' || c.data_type || ':' || c.is_nullable
            || ':' || coalesce(c.column_default, ''), '|' order by c.table_name, c.ordinal_position), ''))
     from information_schema.columns c
     where c.table_schema = 'public' and c.table_name in (select name from base)) as base_fingerprint,
  (select md5(coalesce(string_agg(p.tablename || '.' || p.policyname || ':' || p.cmd || ':' || coalesce(p.qual, '')
            || ':' || coalesce(p.with_check, ''), '|' order by p.tablename, p.policyname), ''))
     from pg_policies p
     where p.schemaname = 'public' and p.tablename in (select name from base)) as base_policy_fingerprint,
  (select count(*) from information_schema.columns c
     where c.table_schema = 'public' and c.table_name in (select name from base)) as base_columns;

-- ⑤ 새 표에 이미 자료가 있는지 (있는 표만 센다) — 되돌리기 전 반드시 본다
with t(name) as (values
  ('rnd_products'),('rnd_product_versions'),('rnd_trials'),('rnd_visit_feedback'),('rnd_suggestion_decisions'),
  ('rnd_followups'),('pilot_settings'),('pilot_days'),('pilot_outcomes'),('contact_prefs'))
select t.name,
  (xpath('/row/c/text()', query_to_xml(format('select count(*) as c from public.%I', t.name), false, true, '')))[1]::text::bigint as rows
from t
where to_regclass('public.' || t.name) is not null
order by 1;

rollback;
