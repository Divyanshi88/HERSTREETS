#!/bin/sh
# Applies every migration to a throwaway local Postgres and checks the access rules. Needs initdb, pg_ctl and psql.
set -eu
# Postgres on macOS will not start without a locale.
export LC_ALL=C
here=$(cd "$(dirname "$0")" && pwd)
work=$(mktemp -d /tmp/herstreet-db.XXXXXX)
trap 'pg_ctl -D "$work/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$work"' EXIT
initdb -D "$work/data" -U postgres -A trust >/dev/null
# Local socket only: nothing listens on the network.
pg_ctl -D "$work/data" -w -l "$work/log" -o "-k $work -c listen_addresses=''" start >/dev/null
run() { psql -X -q -h "$work" -U postgres -d postgres -v ON_ERROR_STOP=1 -o /dev/null "$@"; }
run -f "$here/local_stub.sql"
for migration in "$here"/../migrations/*.sql; do run -1 -f "$migration"; done
# No pipe here: it would hide a failing exit code.
status=0
run -f "$here/community_test.sql" >"$work/result" 2>&1 || status=$?
sed 's/^psql:[^ ]* //' "$work/result"
exit "$status"
