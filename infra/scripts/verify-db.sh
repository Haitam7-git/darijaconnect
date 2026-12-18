#!/usr/bin/env bash
# Verifies PostgreSQL + pgvector from the repository root (Git Bash, WSL, Linux, macOS):
#   bash infra/scripts/verify-db.sh            # checks 1-3
#   bash infra/scripts/verify-db.sh --persist  # also RESTARTS the container and checks persistence
#                                              (isolated local development database only)
set -euo pipefail

COMPOSE=(docker compose --env-file .env -f infra/docker-compose.yml)
# shellcheck disable=SC1091
set -a; source .env; set +a
PSQL=("${COMPOSE[@]}" exec -T postgres psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -tA -c)

wait_ready() {
  for _ in $(seq 1 30); do
    if "${COMPOSE[@]}" exec -T postgres pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null 2>&1; then
      return 0
    fi
    sleep 2
  done
  echo "FAIL: PostgreSQL not ready after 60s" >&2; return 1
}

echo "[1/3] container status"; "${COMPOSE[@]}" ps postgres
echo "[2/3] pg_isready";       wait_ready && echo "OK: database accepts connections"
echo "[3/3] pgvector extension"
version="$("${PSQL[@]}" "SELECT extversion FROM pg_extension WHERE extname = 'vector';")"
[ -n "$version" ] && echo "OK: pgvector $version enabled" || { echo "FAIL: extension 'vector' not enabled" >&2; exit 1; }
"${PSQL[@]}" "SELECT '[1,2,3]'::vector <-> '[1,2,4]'::vector;" | sed 's/^/distance test (expected 1): /'

if [ "${1:-}" = "--persist" ]; then
  echo "[persistence] WARNING: restarts the local PostgreSQL container (isolated development database only)"
  echo "[persistence] writing a marker, restarting the container, reading it back"
  "${PSQL[@]}" "CREATE TABLE IF NOT EXISTS _verify_persistence(v text); DELETE FROM _verify_persistence; INSERT INTO _verify_persistence VALUES ('still-here');" >/dev/null
  "${COMPOSE[@]}" restart postgres >/dev/null
  wait_ready
  value="$("${PSQL[@]}" "SELECT v FROM _verify_persistence;")"
  "${PSQL[@]}" "DROP TABLE _verify_persistence;" >/dev/null
  [ "$value" = "still-here" ] && echo "OK: data survived the restart" || { echo "FAIL: data lost" >&2; exit 1; }
fi
