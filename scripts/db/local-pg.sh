#!/usr/bin/env bash
# =========================================================
# 로컬 격리 Postgres — 제품 연구 표 · 권한 · 저장/복원 시험용
# =========================================================
#
# 【3차 고도화 · 2026-12-10】
#
#   bash scripts/db/local-pg.sh up     빈 DB 를 새로 만들고 Supabase 흉내 + 저장소 SQL 을 올린다
#   bash scripts/db/local-pg.sh down   멈추고 폴더째 지운다
#   bash scripts/db/local-pg.sh env    시험이 쓸 접속값을 출력한다
#
# 안전장치
#   · 네트워크 포트를 열지 않는다 (listen_addresses='') — 이 기기 안의 소켓 파일로만 접속.
#   · 임시 폴더에 새로 만든 DB 만 다룬다. 운영 · 개발 Supabase 주소나 키를 읽지 않는다.
#   · PGHOST/PGPORT/DATABASE_URL 같은 환경변수는 무시하고 아래 값만 쓴다.
#   · 실제 고객 자료를 넣지 않는다 — 시험 자료는 검증용 가상 자료뿐이다.
#
# 필요한 것: Postgres 서버 프로그램(initdb · pg_ctl · psql). root 로 돌리면 postgres
# 사용자로 바꿔 띄운다(initdb 는 root 를 거부한다).
# =========================================================
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"
PG_DIR="${JT_PG_DIR:-${TMPDIR:-/tmp}/jt-ax-localpg}"
PG_PORT="${JT_PG_PORT:-55432}"

if command -v pg_config >/dev/null 2>&1 && [ -x "$(pg_config --bindir)/initdb" ]; then
  PG_BIN="$(pg_config --bindir)"
else
  PG_BIN="$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1 || true)"
fi
if [ -z "${PG_BIN}" ] || [ ! -x "${PG_BIN}/initdb" ]; then
  echo "Postgres 서버 프로그램(initdb)을 찾지 못했습니다. 이 시험은 건너뜁니다." >&2
  exit 3
fi

as_pg() {
  if [ "$(id -u)" = "0" ]; then
    runuser -u postgres -- "$@"
  else
    "$@"
  fi
}

psql_local() {
  env -u PGHOST -u PGPORT -u PGUSER -u PGDATABASE -u DATABASE_URL \
    "${PG_BIN}/psql" -X -q -v ON_ERROR_STOP=1 -h "${PG_DIR}" -p "${PG_PORT}" -U postgres -d postgres "$@"
}

case "${1:-}" in
  up)
    if [ -d "${PG_DIR}" ]; then "$0" down >/dev/null 2>&1 || true; fi
    mkdir -p "${PG_DIR}"
    [ "$(id -u)" = "0" ] && chown postgres "${PG_DIR}"
    as_pg "${PG_BIN}/initdb" -D "${PG_DIR}/data" -U postgres --auth=trust -E UTF8 --locale=C >/dev/null
    as_pg "${PG_BIN}/pg_ctl" -D "${PG_DIR}/data" -l "${PG_DIR}/server.log" -w \
      -o "-c listen_addresses='' -k ${PG_DIR} -p ${PG_PORT} -c timezone=UTC" start >/dev/null
    psql_local -f "${ROOT_DIR}/scripts/db/supabase-shim.sql"
    # 운영에 올리는 순서 그대로 (docs/supabase-migration.md)
    for f in schema portal auth-hardening rnd pilot; do
      psql_local -f "${ROOT_DIR}/supabase/${f}.sql" >/dev/null
      echo "applied supabase/${f}.sql"
    done
    echo "local postgres ready: socket ${PG_DIR} port ${PG_PORT}"
    ;;
  down)
    if [ -d "${PG_DIR}/data" ]; then
      as_pg "${PG_BIN}/pg_ctl" -D "${PG_DIR}/data" -m fast -w stop >/dev/null 2>&1 || true
    fi
    rm -rf "${PG_DIR}"
    echo "local postgres removed"
    ;;
  env)
    echo "JT_PG_SOCKET=${PG_DIR} JT_PG_PORT=${PG_PORT} JT_PG_PSQL=${PG_BIN}/psql"
    ;;
  *)
    echo "usage: $0 up|down|env" >&2
    exit 2
    ;;
esac
