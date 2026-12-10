-- =========================================================
-- 계정별 권한 시험 — 새 표 열 개 (끝에서 모두 되돌린다 · 자료가 남지 않는다)
-- =========================================================
--
-- 쓰는 법
--   1. 아래 두 줄의 '...' 를 실제 계정의 auth.users.id 로 바꾼다 (같은 지점의 대표/관리자 · 직원).
--      Supabase → Authentication → Users 에서 복사한다. 고객 이름 · 연락처는 쓰지 않는다.
--   2. SQL Editor 에서 통째로 실행한다. 마지막 표의 ok 가 모두 true 여야 한다.
--   3. 시험으로 넣은 줄은 맨 끝 rollback 으로 모두 사라진다 (1900-01-01 날짜 · 무작위 id 만 씀).
--
-- 실제 Supabase 와 같은 방법으로 사람을 바꾼다: role authenticated + request.jwt.claims 의 sub.
-- 다른 지점 · 고객 계정으로 막히는지는 격리 DB 시험(npm run db:verify 7 · 8 · 14)이 본다.
-- 기존 표(고객 · 방문 등)의 권한 확인은 docs/supabase-migration.md 2절.
-- =========================================================

begin;

create temp table _smoke (seq int, who text, check_name text, want text, got text, ok boolean) on commit drop;

do $smoke$
declare
  admin_uid uuid := '00000000-0000-0000-0000-000000000000';  -- ← 대표/관리자 계정 auth.users.id
  staff_uid uuid := '00000000-0000-0000-0000-000000000000';  -- ← 같은 지점 직원 계정 auth.users.id
  br uuid;
  br_admin uuid;
  got text;
  n bigint;
  t text;
begin
  select branch_id into br from public.staff where auth_user_id = staff_uid and active and role = 'staff';
  select branch_id into br_admin from public.staff where auth_user_id = admin_uid and active and role in ('owner', 'manager');
  if br is null or br_admin is null or br <> br_admin then
    raise exception '같은 지점의 재직 중인 대표/관리자 · 직원 계정 id 를 넣어 주세요 (지금: 직원 지점 %, 관리자 지점 %)', br, br_admin;
  end if;

  -- ── 대표/관리자 ──
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', admin_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.pilot_days (branch_id, date, saved_at) values (br, '1900-01-01', now());
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (1, '대표/관리자', 'pilot_days 저장 (날짜별 명단)', 'allowed', got, got = 'allowed');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', admin_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.rnd_products (id, branch_id, name) values (gen_random_uuid(), br, '권한 시험');
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (2, '대표/관리자', 'rnd_products 저장 (제조 기록)', 'allowed', got, got = 'allowed');

  -- ── 직원 ──
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    execute 'select count(*) from public.pilot_days where date = ''1900-01-01''' into n;
    got := n::text;
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (3, '직원', 'pilot_days 보기 (같은 지점)', '1', got, got = '1');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.pilot_days (branch_id, date, saved_at) values (br, '1900-01-02', now());
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (4, '직원', 'pilot_days 저장 — 막혀야 함', 'denied', got, got like 'denied%');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    with x as (update public.pilot_days set customers_total = 99 where date = '1900-01-01' returning 1)
      select count(*) into n from x;
    got := n::text;
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (5, '직원', 'pilot_days 고치기 — 0줄이어야 함', '0', got, got = '0' or got like 'denied%');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.pilot_outcomes (branch_id, date, customer_id, result, at, via)
      values (br, '1900-01-01', gen_random_uuid(), 'contacted', now(), 'pilot');
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (6, '직원', 'pilot_outcomes 기록 (연락 결과)', 'allowed', got, got = 'allowed');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.contact_prefs (branch_id, customer_id, opt_out, changed_at)
      values (br, gen_random_uuid(), true, now());
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (7, '직원', 'contact_prefs 기록 (연락 원치 않음)', 'allowed', got, got = 'allowed');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.rnd_products (id, branch_id, name) values (gen_random_uuid(), br, '권한 시험');
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (8, '직원', 'rnd_products 저장 — 막혀야 함', 'denied', got, got like 'denied%');

  begin
    perform set_config('request.jwt.claims', json_build_object('sub', staff_uid, 'role', 'authenticated')::text, true);
    execute 'set local role authenticated';
    insert into public.rnd_followups (id, branch_id, customer_id, suggestion_id, reason, action)
      values (gen_random_uuid(), br, gen_random_uuid(), 'rls-smoke', '권한 시험', '권한 시험');
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (9, '직원', 'rnd_followups 기록 (후속 업무)', 'allowed', got, got = 'allowed');

  -- ── 로그인 안 한 사람 (anon) ──
  n := 0;
  begin
    -- 로그인 안 한 요청에는 sub 가 없다 — 앞 시험에서 넣은 신원값을 지운다
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    foreach t in array array['rnd_products','rnd_product_versions','rnd_trials','rnd_visit_feedback',
                             'rnd_suggestion_decisions','rnd_followups','pilot_settings','pilot_days',
                             'pilot_outcomes','contact_prefs'] loop
      begin
        execute format('select count(*) from public.%I', t) into got;
        n := n + got::bigint;
      exception when insufficient_privilege then null;  -- 읽을 권한 자체가 없으면 0 으로 본다
      end;
    end loop;
    got := n::text;
  exception when others then got := 'error ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (10, '로그인 안 함', '새 표 열 개에서 보이는 줄 (시험 줄 포함)', '0', got, got = '0');

  begin
    perform set_config('request.jwt.claims', '{"role":"anon"}', true);
    execute 'set local role anon';
    insert into public.pilot_outcomes (branch_id, date, customer_id, result, at, via)
      values (br, '1900-01-01', gen_random_uuid(), 'contacted', now(), 'pilot');
    got := 'allowed';
  exception when others then got := 'denied ' || sqlstate;
  end;
  execute 'reset role';
  insert into _smoke values (11, '로그인 안 함', 'pilot_outcomes 기록 — 막혀야 함', 'denied', got, got like 'denied%');
end
$smoke$;

select seq, who, check_name, want, got, ok from _smoke order by seq;
select count(*) filter (where ok) || '/' || count(*) as ok from _smoke;

-- 시험으로 넣은 줄을 모두 되돌린다 (반드시 rollback — commit 으로 바꾸지 않는다)
rollback;
