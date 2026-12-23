#!/usr/bin/env bash
# Runs something with a Postgres and a MySQL of its own, and stops them after: tests/databases.sh bun test tests/databases.test.ts
set -euo pipefail
at=$(mktemp -d /tmp/given-db-XXXX); chmod 755 "$at"; mkdir "$at/pg" "$at/my"
pg=$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | tail -1 || true); [ -n "$pg" ] || pg=$(dirname "$(command -v postgres)")
as() { local who=$1; shift; if [ "$(id -u)" = 0 ]; then chown -R "$who" "$at/${who:0:2}"; setpriv --reuid="$who" --regid="$who" --clear-groups "$@"; else "$@"; fi; }
[ "$(id -u)" != 0 ] || { mv "$at/pg" "$at/po"; ln -s po "$at/pg"; }
(cd "$at"; as postgres "$pg/initdb" -D "$at/pg/data" -U postgres -A trust >/dev/null; as postgres "$pg/pg_ctl" -D "$at/pg/data" -o "-c listen_addresses='' -k $at/pg -c fsync=off -c track_commit_timestamp=on" -l "$at/pg/log" -w start >/dev/null)
(cd "$at"; as mysql mysqld --no-defaults --initialize-insecure --datadir="$at/my/data" 2>"$at/my/init"; as mysql mysqld --no-defaults --datadir="$at/my/data" --socket="$at/my/s" --pid-file="$at/my/pid" --skip-networking --mysqlx=OFF --skip-log-bin --innodb-flush-log-at-trx-commit=0 >"$at/my/log" 2>&1 &)
stop() { (cd "$at"; as postgres "$pg/pg_ctl" -D "$at/pg/data" -m immediate stop >/dev/null || true; kill "$(cat "$at/my/pid")" 2>/dev/null || true; sleep 1); rm -rf "$at"; }
trap stop EXIT
printf '[client]\nuser=root\nsocket=%s\n' "$at/my/s" > "$at/client.cnf"
for _ in $(seq 100); do mysqladmin --defaults-file="$at/client.cnf" ping >/dev/null 2>&1 && break; sleep 0.2; done
# mysql calls whoever starts it by their own name, so that name may do anything here too.
mysql --defaults-file="$at/client.cnf" -e "CREATE USER IF NOT EXISTS '$(id -un)'@localhost; GRANT ALL ON *.* TO '$(id -un)'@localhost"
PGHOST="$at/pg" PGUSER=postgres MYSQL_UNIX_PORT="$at/my/s" USER=root GIVEN_DATABASES=yes "$@"
