#!/usr/bin/env bash
set -euo pipefail

# Runs read-only post-deploy smoke checks against a Render PTU/PU or custom-domain URL.
# Usage: ./scripts/smoke-check-render.sh https://salaryman-ptu.onrender.com [--expect-auth=clerk|replit]

REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec node "$REPO_ROOT/scripts/smoke-check-render.mjs" "$@"
