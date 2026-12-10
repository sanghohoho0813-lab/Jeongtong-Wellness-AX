-- =========================================================
-- 제품 연구 연계 1.0 (2026-12-10) — 쑥뜸 제조 · 연구개발 ↔ 고객 반응
-- =========================================================
--
-- 순서: schema.sql → portal.sql → auth-hardening.sql → **rnd.sql**
--
-- 기존 표는 **하나도 고치지 않는다.** visits 표에 칸을 더하지 않고
-- 반응은 rnd_visit_feedback 에 visit_id 로만 잇는다. 이 파일을 아직
-- 올리지 않은 매장도 지금까지처럼 그대로 동작한다 (앱은 이 표들이 없으면
-- 제품 연구 자료를 이 기기에만 저장한다).
--
-- 권한 (RLS)
--   제조 버전 · 시험 · 제안 결정 : 같은 지점 조회 / 변경은 ADMIN(대표 · 관리자)
--   방문 반응 · 후속 업무         : 같은 지점 직원 모두 조회 · 기록 (현장 입력)
--   고객(MY WELLNESS)             : 어떤 표도 볼 수 없다 — 정책이 없다
--
-- service_role 키는 쓰지 않는다. 모든 접근은 로그인한 직원의 anon 세션 +
-- RLS 로만 이루어진다.
--
-- 사진은 지금 jsonb 안에 줄인 JPEG(data URL)로 둔다. 사진이 많아지면
-- Storage 버킷으로 옮긴다 (RECOMMENDATIONS 참조).
--
-- 두 번 돌려도 안전하다 (3차 · 2026-12-10): 표는 if not exists, 정책은
-- drop policy if exists 뒤에 다시 만든다. 격리 DB 시험(npm run db:verify)이
-- 두 번 올려 보고 자료 · 권한이 그대로인지 확인한다.
-- =========================================================

create table if not exists rnd_products (
  id uuid primary key,
  branch_id uuid not null references branches(id),
  name text not null,
  note text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists idx_rnd_products_branch on rnd_products(branch_id);

create table if not exists rnd_product_versions (
  id uuid primary key,
  branch_id uuid not null references branches(id),
  product_id uuid not null references rnd_products(id),
  label text not null,
  status text not null default 'trial' check (status in ('trial','active','retired')),
  made_at date,
  batch_code text,
  ingredients jsonb not null default '[]',   -- [{label, value, text, unit}]
  spec jsonb not null default '[]',
  conditions jsonb not null default '[]',
  method text,
  parent_version_id uuid,
  purpose text,
  photos jsonb not null default '[]',        -- [{id, dataUrl, caption, addedAt}]
  from_suggestion_id text,
  created_at timestamptz not null default now(),
  created_by_staff_id uuid,
  updated_at timestamptz,
  change_log jsonb not null default '[]'     -- [{at, staffId, fields, details, note}]
);
create index if not exists idx_rnd_versions_branch on rnd_product_versions(branch_id);

create table if not exists rnd_trials (
  id uuid primary key,
  branch_id uuid not null references branches(id),
  version_id uuid not null,
  baseline_version_id uuid,
  title text not null,
  purpose text not null default '',
  conditions text not null default '',
  measurements jsonb not null default '[]',
  result text,
  outcome text not null default 'running' check (outcome in ('running','adopted','hold','dropped')),
  started_at date not null,
  ended_at date,
  from_suggestion_id text,
  staff_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz
);
create index if not exists idx_rnd_trials_branch on rnd_trials(branch_id);

-- 방문 한 건의 제품 · 반응. visits 의 칸을 늘리지 않으려고 따로 둔다.
-- (visit_id 에 외래키를 걸지 않는다 — 방문이 아직 안 올라간 순간에도
--  반응 저장이 실패하지 않게. 짝 없는 반응은 앱이 계산에서 뺀다)
create table if not exists rnd_visit_feedback (
  visit_id uuid primary key,
  branch_id uuid not null references branches(id),
  product_version_id uuid,
  warmth smallint check (warmth between 1 and 5),
  satisfaction smallint check (satisfaction between 1 and 5),
  discomforts text[] not null default '{}',
  comment text,
  recorded_at timestamptz not null default now(),
  staff_id uuid
);
create index if not exists idx_rnd_feedback_branch on rnd_visit_feedback(branch_id);
create index if not exists idx_rnd_feedback_version on rnd_visit_feedback(product_version_id);

-- 개선 제안에 대한 담당자 결정 — 결정 당시 제안 내용(snapshot)을 그대로 남긴다
create table if not exists rnd_suggestion_decisions (
  branch_id uuid not null references branches(id),
  suggestion_id text not null,
  status text not null check (status in ('approved','rejected')),
  decided_at timestamptz not null default now(),
  decided_by_staff_id uuid,
  note text,
  snapshot jsonb not null,
  created_trial_id uuid,
  created_followup_ids jsonb not null default '[]',
  primary key (branch_id, suggestion_id)
);

-- 승인된 제안에서 생긴 고객 후속 업무
create table if not exists rnd_followups (
  id uuid primary key,
  branch_id uuid not null references branches(id),
  customer_id uuid not null,
  visit_id uuid,
  suggestion_id text not null,
  reason text not null,
  action text not null,
  status text not null default 'open' check (status in ('open','done','hold')),
  created_at timestamptz not null default now(),
  done_at timestamptz,
  done_by_staff_id uuid,
  result_note text,
  updated_at timestamptz
);
create index if not exists idx_rnd_followups_branch on rnd_followups(branch_id);

alter table rnd_products              enable row level security;
alter table rnd_product_versions      enable row level security;
alter table rnd_trials                enable row level security;
alter table rnd_visit_feedback        enable row level security;
alter table rnd_suggestion_decisions  enable row level security;
alter table rnd_followups             enable row level security;

-- 제조 기록 : 조회는 같은 지점, 변경은 ADMIN
drop policy if exists rnd_products_read on rnd_products;
create policy rnd_products_read on rnd_products for select
  using (branch_id = current_branch_id());
drop policy if exists rnd_products_write on rnd_products;
create policy rnd_products_write on rnd_products for all
  using (branch_id = current_branch_id() and is_admin())
  with check (branch_id = current_branch_id() and is_admin());

drop policy if exists rnd_versions_read on rnd_product_versions;
create policy rnd_versions_read on rnd_product_versions for select
  using (branch_id = current_branch_id());
drop policy if exists rnd_versions_write on rnd_product_versions;
create policy rnd_versions_write on rnd_product_versions for all
  using (branch_id = current_branch_id() and is_admin())
  with check (branch_id = current_branch_id() and is_admin());

drop policy if exists rnd_trials_read on rnd_trials;
create policy rnd_trials_read on rnd_trials for select
  using (branch_id = current_branch_id());
drop policy if exists rnd_trials_write on rnd_trials;
create policy rnd_trials_write on rnd_trials for all
  using (branch_id = current_branch_id() and is_admin())
  with check (branch_id = current_branch_id() and is_admin());

drop policy if exists rnd_decisions_read on rnd_suggestion_decisions;
create policy rnd_decisions_read on rnd_suggestion_decisions for select
  using (branch_id = current_branch_id());
drop policy if exists rnd_decisions_write on rnd_suggestion_decisions;
create policy rnd_decisions_write on rnd_suggestion_decisions for all
  using (branch_id = current_branch_id() and is_admin())
  with check (branch_id = current_branch_id() and is_admin());

-- 현장 입력 : 같은 지점 직원 모두 R/W
drop policy if exists rnd_feedback_all on rnd_visit_feedback;
create policy rnd_feedback_all on rnd_visit_feedback for all
  using (branch_id = current_branch_id())
  with check (branch_id = current_branch_id());

drop policy if exists rnd_followups_all on rnd_followups;
create policy rnd_followups_all on rnd_followups for all
  using (branch_id = current_branch_id())
  with check (branch_id = current_branch_id());

-- 고객 세션(MY WELLNESS)에는 위 정책이 하나도 맞지 않는다
-- (current_branch_id() 는 staff 행이 있어야 값이 생긴다). 따라서 고객은
-- 제조 기록 · 다른 고객의 반응을 어떤 경로로도 읽지 못한다.
