-- =========================================================
-- 로컬 격리 시험용 「Supabase 흉내」 — 운영 DB 에는 절대 올리지 않는다
-- =========================================================
--
-- 【3차 고도화 · 2026-12-10】 scripts/db/local-pg.sh 가 빈 로컬 Postgres 에만 올린다.
--
-- Supabase 가 기본으로 갖고 있는 것 중 우리 SQL(schema · portal · auth-hardening · rnd)이
-- 기대는 것만 만든다:
--   · 역할 anon / authenticated / service_role (service_role 은 RLS 를 건너뜀)
--   · auth 스키마 · auth.users 표 · auth.uid() — 요청의 JWT sub 를 돌려준다
--   · Supabase 의 기본 권한: public 스키마의 새 표를 anon · authenticated · service_role
--     모두에게 연다. 즉 **표 권한으로는 아무것도 막히지 않고 RLS 만이 막는다** —
--     가장 불리한 조건으로 시험한다.
--
-- 시험에서 사람을 바꾸는 방법 (실제 Supabase 와 같은 설정값):
--   set role authenticated;
--   select set_config('request.jwt.claims', '{"sub":"<auth.users.id>","role":"authenticated"}', false);
-- =========================================================

create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text unique,
  created_at timestamptz not null default now()
);

-- Supabase 의 auth.uid() 와 같은 규칙 — 예전 설정 이름(request.jwt.claim.sub)도 읽는다
create or replace function auth.uid() returns uuid
language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub')
  )::uuid
$$;

grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
