# PORASUNA (পড়াশোনা)
> **Next-Generation Bangladeshi EdTech LMS + Education Commerce OS**  
> High-concurrency, double-entry accounting compliant, live exam enabled education platform.

---

## 🏛️ System Architecture Overview
- **Backend:** Python 3.12+ / Django 5.x + Django Ninja ASGI (`apps/api`)
- **Frontend:** Next.js 15 (App Router), React 19, Tailwind CSS v4, shadcn/ui (`apps/web`)
- **Primary Database:** PostgreSQL 16 via PgBouncer transaction connection pooler
- **In-Memory Cache & State:** Redis 7 (DB 0: Cache/Locks, DB 1: Exam Realtime State with `noeviction` policy)
- **Background Workers:** ARQ Async Workers (Queue 1: `high_priority`, Queue 2: `bulk_evaluation`)
- **PDF Engine:** WeasyPrint (HTML5/CSS3 + Pango + HarfBuzz Bengali typography)
- **Reverse Proxy:** Traefik Edge Router with automated Let's Encrypt SSL
- **Deployment:** Containerized deployment via Coolify VPS

---

## 📁 Monorepo Structure

```text
PORASUNA/
├── apps/
│   ├── api/                      # Django Ninja ASGI Backend
│   │   ├── apps/
│   │   │   ├── users_auth/       # Dual-auth, 2-device lock, anti-DoS, parent portal
│   │   │   ├── academics/        # Courses, chapters, lessons, custom player, live classes
│   │   │   ├── exams/            # Live MCQ, written exams, tie-breaking leaderboard
│   │   │   ├── finance/          # Double-entry ledger, MFS reconciliation, maker-checker
│   │   │   ├── commerce/         # Cart, orders, installments, coupons, COD delivery
│   │   │   ├── notifications/    # SSE, FCM, SMS, transactional email
│   │   │   └── migration/        # Legacy CodeIgniter MySQL ETL pipelines
│   │   ├── core/                 # Django settings, asgi, exception handlers, middlewares
│   │   ├── manage.py
│   │   └── requirements.txt
│   └── web/                      # Next.js 15 Frontend
│       ├── src/
│       │   ├── app/              # Next.js App Router (student, teacher, parent, admin)
│       │   ├── components/       # UI & reusable domain widgets (shadcn/ui)
│       │   ├── hooks/            # Custom React hooks (realtime SSE, device lock)
│       │   ├── lib/              # API clients, utils, Bengali date formatters
│       │   └── types/            # TypeScript contracts
│       ├── package.json
│       └── tsconfig.json
├── docker/                       # Container orchestration & configs
│   ├── docker-compose.yml
│   ├── Dockerfile.api
│   ├── Dockerfile.web
│   ├── pgbouncer/
│   └── traefik/
├── scripts/                      # DB seeding, ETL migration & load test scripts
├── .env.example                  # Enterprise environment specification
├── PRD.md                        # Product Requirements Document (v2.2.0)
├── architecture.md               # Architecture Specification Document (v3.1.0)
└── plan.md                       # Master Engineering Playbook (v1.1.0)
```

---

## 🚀 Quick Start (Development)

### Backend Setup:
```bash
cd apps/api
python -m venv venv
# Windows:
.\venv\Scripts\activate
# Linux/macOS:
source venv/bin/activate
pip install -r requirements.txt
python manage.py migrate
python manage.py runserver 0.0.0.0:8000
```

### Frontend Setup:
```bash
cd apps/web
npm install
npm run dev
```

---

## 🔒 Security & Quality Standards
1. **Zero Global Student Lockout:** Anti-DoS rate limiting targets attacker IPs, not student accounts.
2. **Maker-Checker Constraint:** Financial vouchers created by `FINANCE_MAKER` require approval by `FINANCE_CHECKER`.
3. **Double-Entry Balance:** Every transaction strictly enforces $\sum \text{Debit} = \sum \text{Credit}$.
4. **Bengali Conjunct Preservation:** PDF generation strictly uses WeasyPrint + HarfBuzz + Kalpurush font.

