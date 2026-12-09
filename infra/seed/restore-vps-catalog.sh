#!/usr/bin/env bash
set -euo pipefail

COMPOSE="docker compose --env-file .env -f infra/compose.yaml"

MUSCLE_COUNT=$($COMPOSE exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d smartgym_catalog -tAc "SELECT count(*) FROM muscle_groups"' 2>/dev/null | tr -d '[:space:]' || echo 0)
echo "Current VPS muscle_groups count: ${MUSCLE_COUNT:-0}"

if [ "${MUSCLE_COUNT:-0}" = "0" ] && [ -f infra/seed/catalog-db.sql ] && [ -f infra/seed/catalog-objects.tar.gz ]; then
  echo "Seeding smartgym_catalog DB and catalog-objects media..."
  WEB_ORIGIN=$(grep -E '^SMARTGYM_WEB_ORIGIN=' .env 2>/dev/null | head -n1 | cut -d= -f2- | tr -d '"\047\r' | sed 's:/*$::' || true)
  WEB_ORIGIN="${WEB_ORIGIN:-https://smartgymvn.me}"
  echo "Using WEB_ORIGIN: ${WEB_ORIGIN}"

  $COMPOSE stop catalog catalog-media-worker catalog-objects || true

  CATALOG_CID=$($COMPOSE ps -aq catalog-objects | head -n1)
  docker run --rm --user 0 --volumes-from "$CATALOG_CID" -v "$(pwd)/infra/seed:/seed:ro" postgres:18 sh -c \
    'find /data -mindepth 1 -delete && tar -xzf /seed/catalog-objects.tar.gz -C /data && chown -R 10001:10001 /data'

  $COMPOSE exec -T postgres sh -c \
    'psql -U "$POSTGRES_USER" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname='\''smartgym_catalog'\'' AND pid <> pg_backend_pid();"' || true

  $COMPOSE exec -T postgres sh -c \
    'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d smartgym_catalog -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"'

  sed "s|https://127.0.0.1:3100|${WEB_ORIGIN}|g" infra/seed/catalog-db.sql \
    | $COMPOSE exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d smartgym_catalog'
fi

# Always ensure smartgym_catalog role owns its schema and all tables/sequences
$COMPOSE exec -T postgres sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d smartgym_catalog' <<'SQL'
ALTER SCHEMA public OWNER TO smartgym_catalog;
GRANT ALL ON SCHEMA public TO smartgym_catalog;
GRANT ALL ON ALL TABLES IN SCHEMA public TO smartgym_catalog;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO smartgym_catalog;
DO $$
DECLARE r RECORD;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I OWNER TO smartgym_catalog', r.tablename);
  END LOOP;
  FOR r IN SELECT sequencename FROM pg_sequences WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER SEQUENCE public.%I OWNER TO smartgym_catalog', r.sequencename);
  END LOOP;
END $$;
SQL

# Always sync catalog_migrations SHA256 checksums with current VPS migration files
for f in backend/apps/catalog/migrations/[0-9][0-9][0-9]_*.sql; do
  [ -f "$f" ] || continue
  ver=$((10#$(basename "$f" | cut -c1-3)))
  sum=$(sha256sum "$f" | awk '{print $1}')
  $COMPOSE exec -T postgres sh -c "psql -U \"\$POSTGRES_USER\" -d smartgym_catalog -c \"UPDATE catalog_migrations SET checksum='${sum}' WHERE version=${ver};\"" >/dev/null
done

$COMPOSE up -d catalog-objects
echo "VPS catalog DB & object restore complete."
