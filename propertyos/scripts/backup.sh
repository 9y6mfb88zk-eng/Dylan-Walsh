#!/usr/bin/env bash
# Saves the database and, when files are kept on disk, the uploaded files. Needs pg_dump, version 16 or newer.
#   DATABASE_URL=... STORAGE_DIR=... scripts/backup.sh /somewhere/safe
# Set KEEP_DAYS to delete backups older than that from the same folder.
set -euo pipefail
umask 077
to="${1:?Give a folder for the backups}"
: "${DATABASE_URL:?Set DATABASE_URL}"
mkdir -p "$to"
name="propertyos-$(date -u +%Y%m%dT%H%M%SZ)"
work="$(mktemp -d "$to/.partial.XXXXXX")"
trap 'rm -rf "$work"' EXIT
# The database first: a file added in between is then an extra file, not a missing one.
pg_dump --format=custom --no-owner --file="$work/database.dump" "$DATABASE_URL"
pg_restore --list "$work/database.dump" >/dev/null
if [ "${STORAGE_DRIVER:-disk}" = disk ] && [ -d "${STORAGE_DIR:-./storage}" ]; then
  tar -czf "$work/files.tar.gz" -C "${STORAGE_DIR:-./storage}" .
fi
(cd "$work" && sha256sum -- * >SHA256SUMS)
mv "$work" "$to/$name"
trap - EXIT
if [ -n "${KEEP_DAYS:-}" ]; then
  find "$to" -mindepth 1 -maxdepth 1 -type d -name 'propertyos-*T*Z' -mtime "+$KEEP_DAYS" -exec rm -rf {} +
fi
echo "Saved $to/$name"
