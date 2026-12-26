#!/usr/bin/env bash
# Restores a backup into an EMPTY database and an EMPTY folder, so it can never overwrite live data.
#   DATABASE_URL=... STORAGE_DIR=... scripts/restore.sh /somewhere/safe/propertyos-20260101T020000Z
set -euo pipefail
umask 077
from="${1:?Give the backup folder}"
: "${DATABASE_URL:?Set DATABASE_URL to an empty database}"
(cd "$from" && sha256sum --quiet --check SHA256SUMS)
tables="$(psql "$DATABASE_URL" -Atc "select count(*) from information_schema.tables where table_schema not in ('pg_catalog','information_schema')")"
if [ "$tables" != 0 ]; then
  echo "That database already has $tables tables. Restore into a new, empty one." >&2
  exit 1
fi
if [ -f "$from/files.tar.gz" ]; then
  : "${STORAGE_DIR:?Set STORAGE_DIR to an empty folder}"
  mkdir -p "$STORAGE_DIR"
  if [ -n "$(ls -A "$STORAGE_DIR")" ]; then
    echo "$STORAGE_DIR is not empty. Restore into a new, empty folder." >&2
    exit 1
  fi
fi
# The role that keeps accounts apart belongs to the database server, not to the backup.
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q <<'SQL'
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'propertyos_app') THEN CREATE ROLE propertyos_app NOLOGIN NOSUPERUSER NOBYPASSRLS; END IF;
  EXECUTE format('GRANT propertyos_app TO %I', current_user);
END $$;
SQL
pg_restore --no-owner --exit-on-error --single-transaction --dbname="$DATABASE_URL" "$from/database.dump"
if [ -f "$from/files.tar.gz" ]; then tar -xzf "$from/files.tar.gz" -C "$STORAGE_DIR"; fi
echo "Restored. Now run: npm run db:migrate"
