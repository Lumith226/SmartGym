#!/bin/sh
# Runs once, when the shared PostgreSQL volume is empty (docker-entrypoint-initdb.d).
# Database-per-service on one server: each service gets its own login role and its
# own database. A role can connect only to its own database (ADR 0030).
set -eu

for service in catalog identity notification workout progress pose chat; do
  upper=$(printf '%s' "$service" | tr '[:lower:]' '[:upper:]')
  eval "password=\${${upper}_DB_PASSWORD:?Set ${upper}_DB_PASSWORD}"
  role="smartgym_${service}"
  psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname postgres \
    -v role="$role" -v password="$password" <<'SQL'
CREATE ROLE :"role" LOGIN PASSWORD :'password';
CREATE DATABASE :"role" OWNER :"role";
REVOKE ALL ON DATABASE :"role" FROM PUBLIC;
GRANT CONNECT, TEMPORARY ON DATABASE :"role" TO :"role";
SQL
done
