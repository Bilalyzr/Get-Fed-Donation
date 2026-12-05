<div align="center">

<img src="public/branding/get-fed-logo-shield.jpg" alt="Get Fed Logo" width="120" />

# Get Fed

**A real-time, location-aware surplus food coordination and recovery platform connecting institutions with verified community recipients before pickup windows expire.**

[![Next.js](https://img.shields.io/badge/Next.js-14-000000?style=flat&logo=next.js&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=flat&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?style=flat&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?style=flat&logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](#-contributing)

[**Report Bug**](https://github.com/Bilalyzr/Get-Fed/issues/new?labels=bug) · [**Request Feature**](https://github.com/Bilalyzr/Get-Fed/issues/new?labels=enhancement) · [**Architecture**](#-architecture) · [**Getting Started**](#-getting-started)

<img src="gui-test-screenshots/cinematic-landing.png" alt="Get Fed Landing Page" width="700" />

</div>

---

## 📑 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [Tech Stack](#-tech-stack)
- [Architecture](#-architecture)
- [Getting Started](#-getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Environment Variables](#environment-variables)
- [Usage](#-usage)
- [Project Structure](#-project-structure)
- [Testing](#-testing)
- [Deployment](#-deployment)
- [Roadmap](#-roadmap)
- [Contributing](#-contributing)
- [License](#-license)
- [Contact](#-contact)
- [Acknowledgments](#-acknowledgments)

---

## 🔍 Overview

### The Problem
College events, campus canteens, and hostels regularly end up with safe, usable surplus food while local shelters and community kitchens lack timely visibility into what is available. Because surplus is discovered late, quantities and pickup deadlines are unclear, and multiple organizations can unknowingly claim the same batch, edible food goes to waste before anyone can collect it.

### The Solution
Get Fed is a **real-time allocation engine** — not a static donation-posting board. It manages the entire surplus lifecycle end to end:

```text
SURPLUS IDENTIFIED → LISTING CREATED → VALIDATED → PUBLISHED → MATCHED
→ CLAIMED → RESERVED → PICKUP → QR VERIFIED → COLLECTED → IMPACT RECORDED
```

Providers publish time-bound listings, verified recipients discover nearby food and claim partial or full quantities under database row-level locks, live pickup tracking provides road-route ETAs, and HMAC-signed QR codes verify physical handoff.

### Impact / Results
- ⚡ **Zero overbooking** under concurrent load via PostgreSQL `SELECT ... FOR UPDATE` row locking and guarded conditional updates
- ⏱ **1-minute automated expiry & reminder cycle** via Vercel Cron (`/api/cron/expiry`) plus lazy deadline filtering on discovery
- 🧪 **10 critical PRD edge cases** verified in integration tests (race conditions, double-scans, tampering, cancellation recovery, and role boundaries)
- 🔒 **4-role RBAC** (`PROVIDER`, `RECIPIENT`, `ADMIN`, `SYSTEM`) with server-side session enforcement and full `AuditLog` traceability

---

## ✨ Key Features

| Feature | Description |
|---|---|
| 🔐 **Role-Based Auth & Verification** | NextAuth v4 JWT sessions, bcrypt (cost 12) password hashing, and admin verification gating so only `VERIFIED` recipients can claim food |
| 📦 **Transaction-Safe Partial Claims** | Multiple recipients can claim portions of a single listing (`PARTIALLY_RESERVED`) without race conditions or negative inventory |
| 🗺️ **Location-Aware Discovery** | Interactive Leaflet + OpenStreetMap discovery with distance, category, quantity, and deadline-window filters |
| 📱 **Signed QR Handoff Verification** | 256-bit random claim tokens wrapped in HMAC-signed envelopes, verified server-side with constant-time comparison to prevent double-scans or tampering |
| 📍 **Live Pickup Tracking** | Consent-first `watchPosition` sharing with OSRM road-route ETAs, hysteresis-based arrival detection, delay alerts, and automatic coordinate deletion on completion |
| 📊 **Role Dashboards & Analytics** | Dedicated Provider, Recipient, and Admin workspaces with Recharts impact metrics, no-show handling, and CSV/audit reporting |

---

## 🛠 Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend** | Next.js 14 (App Router), React 18, TypeScript 5, Tailwind CSS, Framer Motion, React Hook Form, Zod, Lucide React, Recharts |
| **Backend** | Next.js Route Handlers (Node.js runtime), Auth.js (`next-auth` v4), `bcryptjs` |
| **Database** | PostgreSQL 16, Prisma ORM (`@prisma/client`) |
| **Maps, QR & Tracking** | Leaflet, `react-leaflet`, OpenStreetMap, OSRM routing, `qrcode`, `html5-qrcode` |
| **DevOps & Scheduling** | Docker (local Postgres), Vercel, Vercel Cron (`/api/cron/expiry`) |
| **Testing** | Vitest (unit, integration, and tracking suites), ESLint, TypeScript (`tsc --noEmit`) |

---

## 🏗 Architecture

Get Fed is built as a **modular monolith** in Next.js — prioritizing transactional correctness, low operational overhead, and clear layered boundaries (`UI → API → Validation → Services → DB`).

```mermaid
flowchart LR
    Client["Next.js 14 App Router UI\n(Mobile-first React + Tailwind)"] -->|HTTPS| API["Next.js Route Handlers\n(Auth.js · Zod · RBAC · Rate Limit)"]
    API --> Services["Domain Services\n(listing · claim · matching · tracking · qr)"]
    Services --> DB[("PostgreSQL + Prisma\n(SELECT ... FOR UPDATE)")]
    Services --> Notif["Notifications & AuditLog\n(In-app + optional FCM)"]
    Services --> OSRM["OSRM Routing\n(Road ETA & Geometry)"]
    Cron["Vercel Cron\n(Every minute)"] -->|/api/cron/expiry| Services
```

### Layered Separation

| Layer | Location | Responsibility |
|---|---|---|
| **UI** | `app/**/page.tsx`, `components/` | Mobile-first screens, maps, QR scanner/generator, loading & error states |
| **API** | `app/api/**/route.ts` | Session extraction, RBAC checks, rate limiting, standardized `{ success, data }` responses |
| **Validation** | `lib/validators.ts` | Shared Zod schemas used across client forms and server handlers |
| **Services** | `services/` | Transactional business logic, state machines, matching, analytics, QR & tracking |
| **Engine Libs** | `lib/` | Prisma client, auth config, distance/matching math, expiry worker, audit logging |

**Key design decisions:**
- **Why a modular monolith over microservices?** Surplus allocation requires atomic coordination between listing inventory, claim state, and audit logs. Keeping everything in one Next.js + PostgreSQL deployment eliminates distributed transaction complexity.
- **Why `SELECT ... FOR UPDATE` + guarded `UPDATE`?** Optimistic locking alone fails noisily under bursty hackathon/event claims. Row-level locking inside a Prisma transaction guarantees inventory can never go negative or overbook.
- **Why ephemeral live-tracking storage?** Only the latest GPS fix is persisted during an active pickup, and coordinates are wiped immediately upon collection, cancellation, expiry, or stale auto-stop to protect recipient privacy.

---

## 🚀 Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) `>= 18.x`
- [Docker](https://www.docker.com/) (recommended for local PostgreSQL) or [PostgreSQL](https://www.postgresql.org/) `>= 14.x`

### Installation

```bash
# 1. Clone the repository
git clone https://github.com/Bilalyzr/Get-Fed.git
cd Get-Fed

# 2. Install dependencies (also runs `prisma generate` via postinstall)
npm install

# 3. Set up environment variables
cp .env.example .env
# Update DATABASE_URL if needed, and generate a strong AUTH_SECRET:
#   openssl rand -base64 32

# 4. Start local PostgreSQL via Docker (safe to re-run)
npm run db:up

# 5. Run database migrations and seed demo data
npm run db:migrate
npm run db:seed

# 6. Start the development server
npm run dev
```

The app will be available at `http://localhost:7777`.

**Production mode locally:**

```bash
npm run build
npm run start:7777
```

> Stop the dev server (`Ctrl+C`) before running `npm run build`.

### Environment Variables

| Variable | Description | Required | Default |
|---|---|:---:|---|
| `DATABASE_URL` | PostgreSQL connection string | ✅ | — |
| `AUTH_SECRET` | Auth.js JWT signing secret & QR payload HMAC key | ✅ | — |
| `NEXTAUTH_URL` | Base URL of the application | ✅ | `http://localhost:3000` |
| `CRON_SECRET` | Bearer token protecting `/api/cron/expiry` | Recommended | — |
| `FCM_PROJECT_ID` | Firebase project ID for push notifications | ❌ | — |
| `FCM_SERVICE_ACCOUNT_JSON` | Firebase service account JSON string | ❌ | — |
| `ROUTING_PROVIDER_URL` | OSRM-compatible routing endpoint for live tracking | ❌ | `https://router.project-osrm.org` |
| `TRACKING_ARRIVAL_RADIUS_M` | Metres from pickup that counts as arrived | ❌ | `100` |
| `TRACKING_MAX_ACCURACY_M` | Maximum GPS accuracy (metres) accepted for arrival | ❌ | `50` |
| `TRACKING_STALE_SECONDS` | Seconds without a GPS fix before marking stale | ❌ | `30` |
| `TRACKING_PICKUP_BUFFER_MIN` | Safety buffer (minutes) for deadline delay alerts | ❌ | `10` |
| `TRACKING_AUTO_STOP_STALE_MIN` | Minutes before cron auto-stops silent tracking sessions | ❌ | `15` |

> ⚠️ Never commit your `.env` file. Use `.env.example` as the reference.

---

## 💻 Usage

### Seeded Demo Accounts

All seeded accounts share the password `Password123!`:

| Role | Email | Notes |
|---|---|---|
| `ADMIN` | `admin@getfed.dev` | Verify pending recipients at `/admin/recipients` |
| `PROVIDER` | `events@college.edu` | Manages the 60-meal Vegetable Biryani listing |
| `PROVIDER` | `canteen@college.edu` | Sandwich platters (partially reserved) |
| `PROVIDER` | `mess@hostel.edu` | Bakery surplus |
| `RECIPIENT` | `hope@kitchen.org` | **Verified** — primary demo claimer |
| `RECIPIENT` | `contact@greenplate.org` | **Verified** |
| `RECIPIENT` | `hello@annashelter.org` | **Verified** |
| `RECIPIENT` | `new@ngo.org` | **Pending** — for testing admin verification |

### API Example

All API routes return `{ success: true, data }` or `{ success: false, code, message }`:

```bash
# Discover active surplus food listings within 5 km
curl "http://localhost:7777/api/listings?maxDistanceKm=5"
```

<details>
<summary><b>📸 More Screenshots</b></summary>

| Dashboard | Login |
|---|---|
| <img src="gui-test-screenshots/palette-dashboard.png" alt="Dashboard" width="350" /> | <img src="gui-test-screenshots/login-redesign.png" alt="Login" width="350" /> |

| Admin Overview | Hero View |
|---|---|
| <img src="gui-test-screenshots/admin-overview-fixed.png" alt="Admin Overview" width="350" /> | <img src="gui-test-screenshots/landing-redesign-hero.png" alt="Landing Hero" width="350" /> |

</details>

<details>
<summary><b>📡 API Endpoints Overview</b></summary>

- **Auth:** `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- **Listings:** `POST /api/listings`, `GET /api/listings`, `GET /api/listings/:id`, `PATCH /api/listings/:id`, `POST /api/listings/:id/cancel`, `GET /api/listings/:id/matches`
- **Claims & QR:** `POST /api/listings/:id/claims`, `GET /api/claims/me`, `POST /api/claims/:id/cancel`, `POST /api/claims/:id/pickup`, `GET /api/claims/:id/qr`, `POST /api/claims/scan/verify`, `POST /api/claims/:id/confirm`, `POST /api/claims/:id/noshow`
- **Live Tracking:** `POST /api/claims/:id/tracking/start`, `POST /api/claims/:id/tracking/location`, `GET /api/claims/:id/tracking`, `POST /api/claims/:id/tracking/stop`
- **Dashboards & Admin:** `GET /api/dashboard/provider`, `GET /api/dashboard/recipient`, `GET /api/dashboard/admin`, `GET /api/provider/*`, `GET /api/admin/*`, `POST /api/admin/users/:id/verify`, `GET/PATCH /api/notifications`, `GET /api/cron/expiry`

</details>

---

## 📁 Project Structure

```text
food-worth-saving/
├── app/
│   ├── api/                  # Route Handlers (auth, listings, claims, tracking, dashboards, admin, cron)
│   ├── provider/             # Provider workspace (dashboard, listings, claims, scanner, analytics)
│   ├── recipient/            # Recipient workspace (dashboard, discovery, claims, qr, profile)
│   ├── admin/                # Admin console (overview, users, providers, recipients, listings, claims, analytics, reports)
│   ├── login/ · register/    # Public authentication pages
│   └── about/ · how-it-works/
├── components/               # FoodCard, ClaimModal, MapView, QRGenerator, QRScanner, MetricCard, StatusBadge, CountdownTimer, AppShell
├── services/                 # Transactional core (listing, claim, matching, analytics, dashboard, discovery, qr, tracking)
├── lib/                      # Auth, Prisma client, API error/rate-limit helpers, Zod validators, state machines, expiry, audit
├── prisma/
│   ├── schema.prisma         # Database schema
│   ├── migrations/           # SQL migrations
│   └── seed.ts               # Demo accounts, listings, and analytics seed
├── public/                   # Brand assets, fonts, favicon
├── scripts/                  # verify-demo.mjs, stop.mjs, install-hooks.mjs
├── tests/
│   ├── unit.test.ts          # State machines, matching, QR crypto, validation
│   ├── integration.test.ts   # 10 PRD edge cases & end-to-end demo scenario
│   └── tracking.test.ts      # Live pickup tracking, hysteresis, and privacy rules
├── .env.example
├── package.json
└── vercel.json               # Cron schedule for /api/cron/expiry
```

---

## 🧪 Testing

```bash
npm test                  # Run all Vitest suites
npm run test:unit         # Unit tests (state machines, matching, QR, validation)
npm run test:integration  # Integration tests (10 PRD edge cases — requires DB)
npm run lint              # Run ESLint
npm run typecheck         # Run TypeScript type checking (tsc --noEmit)
npm run verify:demo       # Live HTTP end-to-end check (requires running server)
```

---

## 📦 Deployment

Get Fed is configured for **Vercel + Neon/Supabase PostgreSQL**:

1. Create a PostgreSQL database on [Neon](https://neon.tech) or [Supabase](https://supabase.com) and copy the pooled connection string.
2. Import `Bilalyzr/Get-Fed` into Vercel and configure `DATABASE_URL`, `AUTH_SECRET`, `NEXTAUTH_URL`, and `CRON_SECRET` in **Settings → Environment Variables**.
3. Apply production migrations from your machine:
   ```bash
   DATABASE_URL="postgresql://..." npx prisma migrate deploy
   ```
4. Deploy — `vercel.json` automatically schedules `/api/cron/expiry` every minute with `Authorization: Bearer <CRON_SECRET>`.

---

## 🗺 Roadmap

- [x] Role-based authentication & admin recipient verification
- [x] Transaction-safe partial claims with PostgreSQL row locking
- [x] Map-based surplus discovery & ranked recipient matching
- [x] HMAC-signed QR verification & audit logging
- [x] Live pickup tracking with OSRM road-route ETAs & privacy auto-wipe
- [ ] Optional Firebase Cloud Messaging (FCM) push notifications enabled in production
- [ ] Multi-language (i18n) support
- [ ] Automated CI/CD test workflow via GitHub Actions

See [open issues](https://github.com/Bilalyzr/Get-Fed/issues) for the full list of proposed features and known issues.

---

## 🤝 Contributing

Contributions are welcome! Here's how to get started:

1. Fork the project
2. Create your feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m "feat: add amazing feature"`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

---

## 📄 License

This repository does not currently include a `LICENSE` file. Contact the repository owner for licensing terms before commercial redistribution.

---

## 📬 Contact

Project Link: [https://github.com/Bilalyzr/Get-Fed](https://github.com/Bilalyzr/Get-Fed)

---

## 🙏 Acknowledgments

- [Next.js](https://nextjs.org/) & [Prisma](https://www.prisma.io/)
- [Leaflet](https://leafletjs.com/) & [OpenStreetMap](https://www.openstreetmap.org/)
- [Project OSRM](https://project-osrm.org/) for open-source road routing
- [Recharts](https://recharts.org/) & [Lucide Icons](https://lucide.dev/)

<div align="center">

⭐ **If you found this useful, consider giving it a star!** ⭐

</div>
