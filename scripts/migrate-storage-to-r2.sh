#!/usr/bin/env bash
set -euo pipefail

# Migrates Replit Object Storage objects into Cloudflare R2.
# Must be run inside the Replit environment (where the Replit sidecar is reachable)
# with R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME set.
# Pass --dry-run first to inspect planned object counts and bytes without writing to R2.

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$REPO_ROOT"

exec pnpm --filter @workspace/api-server exec tsx src/scripts/migrate-storage-to-r2.ts "$@"
