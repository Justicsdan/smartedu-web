#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if docker compose version >/dev/null 2>&1; then COMPOSE=(docker compose); else COMPOSE=(docker-compose); fi
mkdir -p backups
stamp="$(date +%Y%m%d_%H%M%S)"
file="backups/smartedu_${stamp}.dump"
"${COMPOSE[@]}" exec -T postgres pg_dump -U smartedu -d smartedu -Fc > "$file"
ls -lh "$file"
echo "Backup written: $file"
echo "Next: copy this file to Cloudflare R2 or another off server location."
