-- =========================================================
-- 되돌리기 — 제품 연구 표 여섯만 지운다 (rnd.sql 을 올리기 전 상태로)
-- =========================================================
--
-- ⚠ 제조 버전 · 시험 · 방문 반응 · 제안 결정 · 후속 업무 기록이 **함께 지워진다.**
--   먼저 할 것: ① 설정 → 전체 백업(JSON)  ② pg_dump 로 이 여섯 표만 따로 (runbook 2절)
--
-- 기존 표와 현장 실증 표는 건드리지 않는다. cascade 를 쓰지 않는다.
-- 앱은 표가 없으면 제품 연구 자료를 그 기기에만 저장한다.
-- =========================================================

begin;
drop table if exists public.rnd_followups;
drop table if exists public.rnd_suggestion_decisions;
drop table if exists public.rnd_visit_feedback;
drop table if exists public.rnd_trials;
drop table if exists public.rnd_product_versions;
drop table if exists public.rnd_products;
commit;
