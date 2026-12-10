-- =========================================================
-- 되돌리기 — 현장 실증 표 넷만 지운다 (pilot.sql 을 올리기 전 상태로)
-- =========================================================
--
-- ⚠ 표 안의 실증 기록(날짜별 명단 · 연락 결과 · 연락 원치 않음)이 **함께 지워진다.**
--   먼저 할 것: ① 앱 「현장 실증」 화면에서 원본 CSV · 일별 CSV 내려받기
--               ② 설정 → 전체 백업(JSON) — 기기에 남은 실증 기록까지 들어간다
--               ③ pg_dump 로 이 네 표만 따로 (docs/ops/supabase-apply-runbook.md 2절)
--
-- 기존 표(고객 · 방문 · 이용권 · 직원 …)와 제품 연구 표는 건드리지 않는다.
-- cascade 를 쓰지 않는다 — 다른 무엇이 이 표에 기대고 있으면 지우지 않고 멈춘다.
-- 앱은 표가 없으면 실증 기록을 그 기기에만 저장한다 (화면에 「서버에 실증 표가 아직 없어…」).
-- =========================================================

begin;
drop table if exists public.pilot_outcomes;
drop table if exists public.contact_prefs;
drop table if exists public.pilot_days;
drop table if exists public.pilot_settings;
commit;
