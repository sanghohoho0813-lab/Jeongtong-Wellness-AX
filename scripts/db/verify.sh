#!/usr/bin/env bash
# npm run db:verify — 격리 로컬 Postgres 를 띄워 시험하고, 끝나면 지운다 (운영 DB 와 무관)
set -uo pipefail
cd "$(dirname "$0")/../.."
bash scripts/db/local-pg.sh up || { code=$?; [ "$code" = "3" ] && exit 0; exit "$code"; }
eval "export $(bash scripts/db/local-pg.sh env)"
npx vitest run lib/supabase/db-verify.test.ts
code=$?
bash scripts/db/local-pg.sh down
exit "$code"
