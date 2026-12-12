#!/usr/bin/env bash
#
# Starts, and stops, the MariaDB and Redis the Pest suite needs, as ordinary
# processes of the current user, for a CI runner that has no Docker. The
# runner image must provide `mariadbd`, `mariadb-install-db`, `mariadb`,
# `redis-server` and `redis-cli` (MariaDB 11 and Redis 7); the schema is
# MariaDB-specific, so no substitute will do.
#
#   tools/dev/checks/farm-services.sh start
#   tools/dev/checks/farm-services.sh stop      # run it in an `if: always()` step
#
# `start` picks free loopback ports and a private directory, and prints
# DB_HOST, DB_PORT, DB_DATABASE, DB_USERNAME, DB_PASSWORD, REDIS_HOST and
# REDIS_PORT as KEY=value lines, which it also appends to $GITHUB_ENV when that
# is set. The database has an empty root password and listens on loopback
# only, which is acceptable because nothing else shares the runner.
set -euo pipefail

port_free() { ! (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
pick_port() {
    local p
    for p in $(shuf -i 20000-60000 -n 100); do
        if port_free "$p"; then echo "$p"; return 0; fi
    done
    echo "no free port" >&2; return 1
}

state="${FARM_SERVICES_DIR:-${RUNNER_TEMP:?RUNNER_TEMP is not set}/services}"

start() {
    mkdir -p "$state/mysql" "$state/redis"
    local db_port redis_port
    db_port=$(pick_port)
    redis_port=$(pick_port)

    mariadb-install-db --no-defaults --datadir="$state/mysql" \
        --auth-root-authentication-method=normal >"$state/install.log" 2>&1 \
        || { cat "$state/install.log" >&2; exit 1; }

    mariadbd --no-defaults --datadir="$state/mysql" --socket="$state/mysql.sock" \
        --pid-file="$state/mysql.pid" --bind-address=127.0.0.1 --port="$db_port" \
        >"$state/mariadb.log" 2>&1 &
    echo $! > "$state/mariadbd.pid"

    redis-server --port "$redis_port" --bind 127.0.0.1 --dir "$state/redis" --save "" \
        --appendonly no --pidfile "$state/redis.pid" --daemonize yes >"$state/redis.log" 2>&1

    for _ in $(seq 1 60); do
        mariadb --no-defaults --socket="$state/mysql.sock" -uroot -e 'SELECT 1' >/dev/null 2>&1 && break
        sleep 1
    done
    mariadb --no-defaults --socket="$state/mysql.sock" -uroot \
        -e 'CREATE DATABASE IF NOT EXISTS arguesecure_test' \
        || { cat "$state/mariadb.log" >&2; exit 1; }

    for _ in $(seq 1 30); do
        [ "$(redis-cli -h 127.0.0.1 -p "$redis_port" ping 2>/dev/null)" = PONG ] && break
        sleep 1
    done
    [ "$(redis-cli -h 127.0.0.1 -p "$redis_port" ping 2>/dev/null)" = PONG ] || { echo "redis did not answer" >&2; exit 1; }

    local vars=(
        "DB_CONNECTION=mysql" "DB_HOST=127.0.0.1" "DB_PORT=$db_port"
        "DB_DATABASE=arguesecure_test" "DB_USERNAME=root" "DB_PASSWORD="
        "REDIS_HOST=127.0.0.1" "REDIS_PORT=$redis_port"
    )
    printf '%s\n' "${vars[@]}"
    if [ -n "${GITHUB_ENV:-}" ]; then printf '%s\n' "${vars[@]}" >> "$GITHUB_ENV"; fi
}

stop() {
    local f pid
    for f in mariadbd.pid redis.pid; do
        [ -f "$state/$f" ] || continue
        pid=$(cat "$state/$f")
        kill "$pid" 2>/dev/null || true
    done
    rm -rf "$state"
}

case "${1:-}" in
    start) start ;;
    stop) stop ;;
    *) echo "usage: $0 start|stop" >&2; exit 2 ;;
esac
