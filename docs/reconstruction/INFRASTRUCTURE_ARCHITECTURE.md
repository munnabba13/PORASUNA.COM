# PORASUNA — Infrastructure & Network Topology (`INFRASTRUCTURE_ARCHITECTURE.md`)

> **Verified Files:** `porasuna.com/deploy/{Caddyfile,docker-compose.prod.yml,docker-compose.dev.yml,Dockerfile.api,Dockerfile.web,Dockerfile.web.prod,pgbouncer.ini}`, `.github/workflows/ci.yml`.

---

## 1. Production Deployment & Traffic Flow Diagram

```mermaid
flowchart LR
    Browser["User Browser / Mobile PWA"] -->|HTTPS / HTTP3 QUIC\n:80 -> :443| Caddy["caddy:2.8-alpine\n(Edge TLS + CSP + HSTS)"]

    subgraph ProdNet ["Docker Bridge: porasuna_prod_net"]
        Caddy -->|"/api/*, /admin*, /static/*,\n/media/*, /health*, /config/*, /verify/*,\n/notifications/stream"| API["api: Uvicorn ASGI\n4 workers (:8000)"]
        Caddy -->|"/_next/static/* (1y cache)\n& SSR routes"| Web["frontend: Next.js 15.1\nStandalone Node 20 (:3000)"]

        Web -->|Internal SSR/Client REST| API
        API --> DB[(db: postgres:16-alpine\nVolume: postgres_prod_data)]
        API --> Redis[(redis:7-alpine AOF\n2GB volatile-lru\nVolume: redis_prod_data)]
        Worker["worker: ARQ high_priority\n(max_jobs=10, timeout=60)"] --> DB & Redis
        Bulk["pdf-worker: ARQ bulk_evaluation\n(max_jobs=4, timeout=300)"] --> DB & Redis
    end
```

---

## 2. Reverse Proxy Routing Rules (`deploy/caddy/Caddyfile`)

- **TLS & Protocol:** HTTP/3 experimental QUIC enabled (`443/udp`), `admin off`, apex redirect `www.porasuna.com -> https://porasuna.com{uri}` permanent (`301`), local HTTP `:80` block importing `porasuna_routes`.
- **Path Proxying:**
  - `/notifications/stream` -> `api:8000` with `flush_interval -1` (zero buffering SSE).
  - `/api/*`, `/static/*`, `/media/*`, `/admin*`, `/config/*`, `/health/*`, `/verify/*` -> `api:8000` forwarding `X-Real-IP`, `X-Forwarded-For`, `X-Forwarded-Proto`, `Host`.
  - `/_next/static/*` -> `frontend:3000` (`Cache-Control: public, max-age=31536000, immutable`).
  - Default `handle` -> `frontend:3000`.
- **Trust Boundary Caution:** Because Caddy forwards `X-Real-IP` / `X-Forwarded-For` across `porasuna_prod_net`, `TRUSTED_PROXY_IPS` in Django `.env.production` must include the Docker bridge subnet (e.g., `172.16.0.0/12`) so `get_trusted_client_ip()` resolves real visitor IPs cleanly while ignoring client-spoofed left-hand hops.
- **Residual Routes in Caddyfile:** `Caddyfile` still proxies legacy `/config/*`, `/verify/*`, and `/notifications/stream` to `api:8000` (which currently have no active Ninja endpoints on those root prefixes).

---

## 3. Container Build Specifications

- **Backend Image (`deploy/Dockerfile.api`):** `python:3.12-slim` with system libraries (`build-essential`, `libpq-dev`, `libcairo2`, `libpango-1.0-0`, `libpangocairo-1.0-0`, `libgdk-pixbuf-2.0-0`, `libffi-dev`, `shared-mime-info`, `fonts-noto-core`), `pip install -r requirements.txt`, default command `uvicorn config.asgi:application --host 0.0.0.0 --port 8000`.
- **Frontend Production Image (`deploy/Dockerfile.web.prod`):**
  1. Stage `deps`: `node:20-alpine`, `npm install`.
  2. Stage `builder`: copies `apps/web`, sets `NEXT_TELEMETRY_DISABLED=1`, `NODE_ENV=production`, runs `npm run build` producing Next standalone output (`next.config.ts`).
  3. Stage `runner`: copies minimal `.next/standalone`, `.next/static`, and `public/`, starts `node server.js` on port `3000`.
- **Database Pooling (`deploy/pgbouncer.ini`, Dev Cluster):** Configured for `pool_mode = transaction`, `listen_port = 6432`, `max_client_conn = 1000`, `default_pool_size = 100`, `min_pool_size = 10`, matching Django `CONN_MAX_AGE = 0`. *(Note: `docker-compose.prod.yml` currently connects `api` directly to `db:5432` rather than inserting a `pgbouncer` service; `.env.example` sets `DB_PORT=6432`.)*

---

## 4. CI/CD Pipeline (`.github/workflows/ci.yml`)

Triggered on push/PR to `main`, `master`, `develop`:
1. **`backend-test` job (`ubuntu-latest`, Python 3.12):** Installs `apps/api/requirements.txt`, runs `python manage.py check --deploy`, `python manage.py migrate`, and test checks under `DJANGO_SETTINGS_MODULE=config.settings.test` (`USE_SQLITE=True`, `USE_LOCMEM_CACHE=True`, `TESTING=1`). *(Note: `check --deploy` under SQLite/test intentionally warns on SSL/cookie settings unless silenced or tuned cleanly.)*
2. **`frontend-build` job (`ubuntu-latest`, Node 20):** Installs via `npm ci`, runs `npx tsc --noEmit` and `npm run build` inside `porasuna.com/apps/web` with `NEXT_PUBLIC_API_URL=http://127.0.0.1:8000/api/v1`.
