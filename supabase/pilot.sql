-- =========================================================
-- 현장 실증 (개발 마감 · 공식 접수일 2026-10-19 뒤 추가)
--   날짜별 두 명단 · 직원이 남긴 결과 · 고객의 연락 의사
-- =========================================================
--
-- 순서: schema.sql → portal.sql → auth-hardening.sql → rnd.sql → **pilot.sql**
--
-- 기존 표는 **하나도 고치지 않는다.** customers 표에 칸을 더하지 않고 연락 의사는
-- contact_prefs 에 customer_id 로만 잇는다. 이 파일을 아직 올리지 않은 매장도
-- 지금까지처럼 그대로 동작한다 (앱은 표가 없으면 실증 자료를 이 기기에만 저장한다).
--
-- 권한 (RLS)
--   실증 켜기/끄기 · 날짜별 명단     : 같은 지점 조회 / 변경은 ADMIN(대표 · 관리자)
--   직원 결과 · 연락 의사             : 같은 지점 직원 모두 조회 · 기록 (현장 입력)
--   고객(MY WELLNESS) · 로그인 안 함  : 어떤 표도 볼 수 없다 — 맞는 정책이 없다
--
-- 명단에는 고객 id · 근거 문장만 들어가고 이름 · 연락처는 들어가지 않는다.
-- service_role 키는 쓰지 않는다. 두 번 돌려도 안전하다 (if not exists · drop policy if exists).
-- =========================================================

create table if not exists pilot_settings (
  branch_id uuid primary key references branches(id),
  enabled boolean not null default false,
  started_at timestamptz,
  stopped_at timestamptz,
  updated_at timestamptz not null default now()
);

-- 하루치 두 명단 — 그날 처음 연 때 한 번 저장하고 고치지 않는다 (직원 추가만 덧붙는다)
create table if not exists pilot_days (
  branch_id uuid not null references branches(id),
  date date not null,
  saved_at timestamptz not null,
  saved_by_staff_id uuid,
  customers_total integer not null default 0,
  legacy_label text not null default '',
  legacy_params jsonb not null default '{}',
  engine_label text not null default '',
  legacy jsonb not null default '[]',        -- [{customerId, reasons, action, by, addedAt, hadPlan}]
  system jsonb not null default '[]',        -- [{customerId, reasons, action, rank, score, category, hadPlan}]
  opted_out jsonb not null default '[]',     -- [customerId]
  virtual boolean not null default false,
  primary key (branch_id, date)
);

-- 그날 그 고객에게 실제로 한 일 (직원이 누른 것만)
create table if not exists pilot_outcomes (
  branch_id uuid not null references branches(id),
  date date not null,
  customer_id uuid not null,
  result text not null check (result in ('contacted','reserved','no_answer','not_needed','declined','hold')),
  at timestamptz not null,
  staff_id uuid,
  note text,
  via text not null default 'pilot' check (via in ('task','pilot')),
  primary key (branch_id, date, customer_id)
);

-- 고객의 연락 의사 — 해제해도 줄을 지우지 않고 opt_out=false 로 바꾼다
create table if not exists contact_prefs (
  branch_id uuid not null references branches(id),
  customer_id uuid not null,
  opt_out boolean not null,
  since date,
  changed_at timestamptz not null,
  staff_id uuid,
  note text,
  primary key (branch_id, customer_id)
);

alter table pilot_settings enable row level security;
alter table pilot_days     enable row level security;
alter table pilot_outcomes enable row level security;
alter table contact_prefs  enable row level security;

-- 실증 켜기/끄기 · 명단 : 조회는 같은 지점, 변경은 ADMIN
drop policy if exists pilot_settings_read on pilot_settings;
create policy pilot_settings_read on pilot_settings for select
  using (branch_id = current_branch_id());
drop policy if exists pilot_settings_write on pilot_settings;
create policy pilot_settings_write on pilot_settings for all
  using (branch_id = current_branch_id() and is_admin())
  with check (branch_id = current_branch_id() and is_admin());

drop policy if exists pilot_days_read on pilot_days;
create policy pilot_days_read on pilot_days for select
  using (branch_id = current_branch_id());
drop policy if exists pilot_days_write on pilot_days;
create policy pilot_days_write on pilot_days for all
  using (branch_id = current_branch_id() and is_admin())
  with check (branch_id = current_branch_id() and is_admin());

-- 현장 입력 : 같은 지점 직원 모두 R/W
drop policy if exists pilot_outcomes_all on pilot_outcomes;
create policy pilot_outcomes_all on pilot_outcomes for all
  using (branch_id = current_branch_id())
  with check (branch_id = current_branch_id());

drop policy if exists contact_prefs_all on contact_prefs;
create policy contact_prefs_all on contact_prefs for all
  using (branch_id = current_branch_id())
  with check (branch_id = current_branch_id());

-- 고객 세션(MY WELLNESS)에는 위 정책이 하나도 맞지 않는다
-- (current_branch_id() 는 staff 행이 있어야 값이 생긴다).
