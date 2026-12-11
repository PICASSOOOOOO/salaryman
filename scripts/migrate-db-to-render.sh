#!/usr/bin/env bash
set -euo pipefail

# Migrates the current Replit PostgreSQL database ($SOURCE_DATABASE_URL or $DATABASE_URL)
# into a target Render PostgreSQL database passed as $1.
# - Never prints connection strings, credentials, or row contents.
# - Fails immediately on any dump, restore, or row-count verification mismatch.

if [[ $# -ne 1 || -z "${1:-}" ]]; then
  echo "Usage: $0 <target-database-url>" >&2
  echo "Source database is read from SOURCE_DATABASE_URL (or DATABASE_URL)." >&2
  exit 1
fi

SOURCE_URL="${SOURCE_DATABASE_URL:-${DATABASE_URL:-}}"
TARGET_URL="$1"

if [[ -z "$SOURCE_URL" ]]; then
  echo "ERROR: SOURCE_DATABASE_URL or DATABASE_URL must be set in the environment." >&2
  exit 1
fi

if [[ "$SOURCE_URL" == "$TARGET_URL" ]]; then
  echo "ERROR: Source and target database URLs are identical. Aborting." >&2
  exit 1
fi

for cmd in pg_dump pg_restore psql mktemp diff; do
  if ! command -v "$cmd" >/dev/null 2>&1; then
    echo "ERROR: Required command '$cmd' is not installed." >&2
    exit 1
  fi
done

TMP_DIR="$(mktemp -d)"
chmod 700 "$TMP_DIR"
DUMP_FILE="$TMP_DIR/replit.dump"
SRC_COUNTS="$TMP_DIR/source-counts.txt"
TGT_COUNTS="$TMP_DIR/target-counts.txt"

cleanup() {
  rm -rf "$TMP_DIR"
}
trap cleanup EXIT

count_tables() {
  local db_url="$1"
  local out_file="$2"

  local tables
  tables="$(psql "$db_url" -v ON_ERROR_STOP=1 -Atc "
    SELECT quote_ident(tablename)
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename;
  ")"

  : > "$out_file"
  while IFS= read -r tbl; do
    [[ -z "$tbl" ]] && continue
    local cnt
    cnt="$(psql "$db_url" -v ON_ERROR_STOP=1 -Atc "SELECT count(*) FROM public.${tbl};")"
    printf '%s\t%s\n' "$tbl" "$cnt" >> "$out_file"
  done <<< "$tables"
}

echo "[1/4] Checking connectivity to source and target databases..."
psql "$SOURCE_URL" -v ON_ERROR_STOP=1 -Atc "SELECT 1;" >/dev/null
psql "$TARGET_URL" -v ON_ERROR_STOP=1 -Atc "SELECT 1;" >/dev/null

echo "[2/4] Dumping source database (custom format, no owner/privileges)..."
pg_dump \
  --format=custom \
  --no-owner \
  --no-privileges \
  --file="$DUMP_FILE" \
  "$SOURCE_URL"

echo "[3/4] Restoring into target database..."
pg_restore \
  --clean \
  --if-exists \
  --no-owner \
  --no-privileges \
  --exit-on-error \
  --single-transaction \
  --dbname="$TARGET_URL" \
  "$DUMP_FILE"

echo "[4/4] Verifying row counts per public table..."
count_tables "$SOURCE_URL" "$SRC_COUNTS"
count_tables "$TARGET_URL" "$TGT_COUNTS"

if ! diff -u "$SRC_COUNTS" "$TGT_COUNTS" >/dev/null; then
  echo "ERROR: Row count mismatch between source and target databases:" >&2
  diff -u "$SRC_COUNTS" "$TGT_COUNTS" >&2 || true
  exit 1
fi

TABLE_COUNT="$(wc -l < "$TGT_COUNTS" | tr -d ' ')"
echo "OK: Verified matching row counts across ${TABLE_COUNT} public tables."
