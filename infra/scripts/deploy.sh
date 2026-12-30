#!/usr/bin/env bash
# Builds and starts, or updates, the whole stack.
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f infra/.env ] || { echo "infra/.env is missing. Copy infra/.env.example and fill it in."; exit 1; }
[ -f backend/.env ] || { echo "backend/.env is missing. Copy backend/.env.example and fill it in."; exit 1; }
chmod 600 backend/.env infra/.env
docker compose --env-file infra/.env up -d --build --remove-orphans
docker compose --env-file infra/.env ps
docker image prune -f >/dev/null
