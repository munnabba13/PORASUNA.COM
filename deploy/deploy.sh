#!/usr/bin/env bash
# ==============================================================================
# PORASUNA Live Server Build & Rolling Deploy Script
# Usage (from repository root on VPS):
#   bash deploy/deploy.sh
#   bash deploy/deploy.sh --no-cache   # optional clean image rebuild
#   bash deploy/deploy.sh --skip-pull  # build current checked-out commit only
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$APP_DIR"

COMPOSE_FILE="deploy/docker-compose.prod.yml"
ENV_FILE=".env.production"
BRANCH="${DEPLOY_BRANCH:-main}"
NO_CACHE=0
SKIP_PULL=0

for arg in "$@"; do
  case "$arg" in
    --no-cache) NO_CACHE=1 ;;
    --skip-pull) SKIP_PULL=1 ;;
    *)
      echo "Unknown option: $arg" >&2
      echo "Usage: bash deploy/deploy.sh [--no-cache] [--skip-pull]" >&2
      exit 1
      ;;
  esac
done

if [[ ! -f "$COMPOSE_FILE" ]]; then
  echo "Error: $COMPOSE_FILE not found in $APP_DIR" >&2
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Error: $ENV_FILE not found in $APP_DIR" >&2
  echo "Create it from .env.example before deploying." >&2
  exit 1
fi

COMPOSE=(docker compose --project-directory . -f "$COMPOSE_FILE" --env-file "$ENV_FILE")

echo "[1/6] Validating Docker Compose config..."
"${COMPOSE[@]}" config --quiet

if [[ "$SKIP_PULL" -eq 0 ]]; then
  echo "[2/6] Pulling latest $BRANCH from origin..."
  git fetch origin "$BRANCH"
  git pull origin "$BRANCH" --ff-only
else
  echo "[2/6] Skipping git pull (--skip-pull)"
fi

echo "[3/6] Tagging rollback image (if present)..."
if docker image inspect porasuna-api:latest >/dev/null 2>&1; then
  docker tag porasuna-api:latest porasuna-api:rollback
fi

echo "[4/6] Building production images (api + frontend)..."
BUILD_ARGS=(build api frontend)
if [[ "$NO_CACHE" -eq 1 ]]; then
  BUILD_ARGS=(build --no-cache api frontend)
fi
"${COMPOSE[@]}" "${BUILD_ARGS[@]}"

echo "[5/6] Running database migrations and rolling services..."
"${COMPOSE[@]}" up -d db redis
"${COMPOSE[@]}" run --rm api python manage.py migrate --noinput --settings=config.settings.prod
"${COMPOSE[@]}" up -d --remove-orphans

echo "[6/6] Verifying live service health..."
API_OK=0
for i in $(seq 1 18); do
  if "${COMPOSE[@]}" exec -T api python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/v1/health/ready', timeout=4)" >/dev/null 2>&1; then
    API_OK=1
    break
  fi
  sleep 3
done

WEB_OK=0
for i in $(seq 1 18); do
  if "${COMPOSE[@]}" exec -T frontend node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.status<500?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then
    WEB_OK=1
    break
  fi
  sleep 3
done

"${COMPOSE[@]}" ps

if [[ "$API_OK" -ne 1 || "$WEB_OK" -ne 1 ]]; then
  echo "Health check failed (api=$API_OK, frontend=$WEB_OK)." >&2
  echo "Check logs with:" >&2
  echo "  docker compose --project-directory . -f $COMPOSE_FILE --env-file $ENV_FILE logs --tail=80 api frontend" >&2
  echo "Rollback backend image with:" >&2
  echo "  docker tag porasuna-api:rollback porasuna-api:latest && docker compose --project-directory . -f $COMPOSE_FILE --env-file $ENV_FILE up -d --no-build api worker pdf-worker" >&2
  exit 1
fi

echo "Deploy complete! Commit: $(git rev-parse --short HEAD)"
