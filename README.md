<div align="center">

# INTRA BASKETBALL LEAGUE (IBL) — Player Auction

**COURTSIDE** is a real-time, server-authoritative basketball player auction platform built for college sports clubs. Designed with a high-contrast sports broadcast aesthetic (**Bebas Neue** + **Inter**, charcoal surfaces, burnt-orange accents) and spring-physics micro-interactions powered by **d3motion**.

[![Next.js](https://img.shields.io/badge/Next.js-15-000000?style=flat-square&logo=next.js&logoColor=white)](https://nextjs.org/)
[![React](https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-0F172A?style=flat-square&logo=tailwindcss&logoColor=38BDF8)](https://tailwindcss.com/)
[![Express](https://img.shields.io/badge/Express-4-111111?style=flat-square&logo=express&logoColor=white)](https://expressjs.com/)
[![Socket.IO](https://img.shields.io/badge/Socket.IO-4-010101?style=flat-square&logo=socket.io&logoColor=white)](https://socket.io/)
[![Prisma](https://img.shields.io/badge/Prisma-ORM-2D3748?style=flat-square&logo=prisma&logoColor=white)](https://www.prisma.io/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-4169E1?style=flat-square&logo=postgresql&logoColor=white)](https://neon.tech/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F46131?style=flat-square)](https://opensource.org/licenses/MIT)

[Features](#-features) • [Screenshots](#-screenshots) • [Architecture](#-architecture) • [Local Setup](#-local-setup) • [Deployment](#-deployment-guide) • [Security](#-security--reliability)

</div>

---

## 📸 Screenshots

### Landing Page (`/` — Desktop)
![IBL Landing Page](docs/screenshots/landing-desktop.jpg)

### Live Auction Room (`/auction` — Desktop)
![IBL Live Auction Room](docs/screenshots/live-room-desktop.jpg)

### Player Catalogue (`/players` — Desktop)
![IBL Player Catalogue](docs/screenshots/catalogue-desktop.jpg)

### Mobile Live Auction Experience (`/auction` — Mobile)
<div align="center">
  <img src="docs/screenshots/live-room-mobile.jpg" alt="IBL Live Auction Room Mobile" width="320" />
</div>

---

## ✨ Features

| Area | Route | Highlights |
| :--- | :--- | :--- |
| **Overview Landing** | `/` | Full-bleed arena hero, magnetic CTAs, animated KPI overview cards (`TEAMS`, `PLAYERS`, `STATUS`, `PURSE`), active lot strip, draft pool & participating teams. |
| **Live Auction Room** | `/auction` | Real-time bidding over HTTP + Socket.IO broadcast, `serverTime`-synchronized countdown clock, late-bid timer extensions, automatic expiry settlement, spring odometer bid pop, bid history, purse standings, upcoming queue, and compact mobile portrait layout with sticky bid bar. |
| **Player Catalogue** | `/players` | Search, position & status filters, sorting, live Socket.IO updates, and player cards. |
| **Player Profile** | `/players/[id]` | Full profile, portrait, acquisition status, and complete lot bid history. |
| **Team Dashboard** | `/team` | Live Socket.IO updates, team switcher, remaining purse / spent / server-computed max legal bid, position-wise squad composition, acquired roster, purchase ledger, and team bidding history (`WON`, `LEADING`, `OUTBID`). |
| **Results & Records** | `/results` | Live sold players table with CSV export, unsold list, team expenditure report, and final team rosters. |
| **Admin Console** | `/admin` | **Floor Control** (start, pause, resume, open lot, settle, complete, reset rehearsal, reverse sale with transactional refund & audit trail), **Players** (CRUD, photo upload, re-queue, bulk CSV import with dry-run validation), **Teams & Captains** CRUD, and **Configuration**. |

### Motion & Interaction Layer (`d3motion`)
- Zero-dependency TypeScript spring physics engine ([`d3motion.ts`](apps/web/lib/d3motion.ts)) with sub-stepped semi-implicit Euler integration.
- Reusable React primitives ([`D3Motion.tsx`](apps/web/components/D3Motion.tsx)): `D3Reveal`, `D3Odometer`, `D3Magnetic`, `D3LiveDot`, and `D3ProgressBar`.
- Dual-edge rubber-band spring underline indicator on desktop header and mobile bottom navigation.
- Smooth route transitions (`template.tsx`), tab switches, urgent countdown pulse (`<= 5s`), `SOLD`/`UNSOLD` stamp reveal, loading shimmers, and full `prefers-reduced-motion` support.

---

## 🏗 Architecture

- **Frontend (`apps/web`):** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 3.4, `socket.io-client`
- **Backend (`apps/api`):** Node.js, Express 4, TypeScript, Socket.IO 4, Zod, Helmet, CORS, `express-rate-limit`, `bcryptjs`, `jsonwebtoken`, `multer`
- **Database:** PostgreSQL (Neon Serverless Postgres in production) + Prisma ORM

```text
courtside/
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # PostgreSQL schema & enums (directUrl for Neon)
│   │   │   ├── migrations/         # Prisma SQL migrations
│   │   │   └── seed.ts             # Demo data seed (local dev only)
│   │   ├── src/
│   │   │   ├── index.ts            # Express server, Socket.IO, IPv6-safe rate limiting
│   │   │   ├── admin.ts            # Admin CRUD, recovery controls, uploads, CSV import
│   │   │   ├── auction.ts          # Transactional bidding, locking, retry & settlement
│   │   │   ├── auth.ts             # Fail-fast JWT secret validation & DB-backed auth
│   │   │   └── http.ts             # asyncHandler & global JSON error middleware
│   │   └── .env.example
│   └── web/
│       ├── app/
│       │   ├── page.tsx            # IBL Landing page
│       │   ├── template.tsx        # Route transition wrapper
│       │   ├── auction/            # Live auction room (desktop + mobile)
│       │   ├── players/            # Catalogue + /players/[id] details
│       │   ├── team/               # Team dashboard
│       │   ├── results/            # Results & CSV export
│       │   └── admin/              # Commissioner console & tabs
│       ├── components/             # BroadcastHeader, Footer, MobileBottomNav, D3Motion
│       ├── lib/
│       │   ├── courtside.ts        # Shared types, API client & formatters
│       │   └── d3motion.ts         # Spring physics solver & easing curves
│       ├── public/images/          # Static hero banner & portrait assets
│       └── .env.example
├── docs/screenshots/               # README UI screenshots
├── neon.ts                         # Neon service definition
└── package.json                    # npm workspaces root
```

---

## 🚀 Local Setup

### Prerequisites
- Node.js 20+
- PostgreSQL 15+

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Generate a strong `JWT_SECRET` for `apps/api/.env`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Create a local database and set `DATABASE_URL` / `DATABASE_URL_UNPOOLED` in `apps/api/.env`:
```bash
createdb courtside
```

### 3. Initialize the database
```bash
npm run db:generate
npm run db:migrate --workspace @courtside/api
npm run db:seed
```

### 4. Start development servers
```bash
npm run dev
```

| Service | URL |
| :--- | :--- |
| **Web App** | http://localhost:3000 |
| **Live Auction Room** | http://localhost:3000/auction |
| **Admin Console** | http://localhost:3000/admin |
| **API Health** | http://localhost:4000/health |

### Local Demo Accounts (from `seed.ts`)
- **Admin:** `admin@courtside.local` / `CourtsideDemo!2026`
- **Captains:** `captain1@courtside.local`, `captain2@courtside.local`, `captain3@courtside.local` / `CourtsideDemo!2026`

> **Security:** Never seed demo accounts into a production database. Rotate all passwords and secrets before deploying.

---

## 🏭 Production Build

```bash
npm run build
```

Run individually:
```bash
npm run start --workspace @courtside/api
npm run start --workspace @courtside/web
```

---

## ☁️ Deployment Guide

COURTSIDE uses **persistent Socket.IO connections** and a **server-side expiry worker (`setInterval`)**, so deploy the backend on a persistent Node.js host (not serverless-only functions).

1. **Database — Neon PostgreSQL**
   - Link via `neon.ts` and provision Postgres with pooled (`DATABASE_URL`) and direct (`DATABASE_URL_UNPOOLED`) connection strings.
   - Run migrations: `cd apps/api && npx prisma migrate deploy`.
2. **Backend (`apps/api`) — Render Web Service**
   - **Build command:** `npm install --include=dev && npm run db:generate && npm run build --workspace @courtside/api`
   - **Start command:** `API_PORT=${PORT:-4000} npm run start --workspace @courtside/api`
   - **Health check path:** `/health`
   - **Environment variables:**
     - `NODE_ENV=production`
     - `DATABASE_URL=<neon-pooled-url>`
     - `DATABASE_URL_UNPOOLED=<neon-direct-url>`
     - `JWT_SECRET=<32+-random-char-secret>`
     - `WEB_ORIGIN=https://<your-frontend-domain>`
3. **Frontend (`apps/web`) — Render / Vercel**
   - **Root directory:** `apps/web`
   - **Build-time environment variables:**
     - `NEXT_PUBLIC_API_URL=https://<api-host>`
     - `NEXT_PUBLIC_SOCKET_URL=https://<api-host>`
4. **Pre-event backup:**
   ```bash
   pg_dump "$DATABASE_URL_UNPOOLED" -Fc -f ibl-pre-event.dump
   ```

---

## 🔒 Security & Reliability

- **Server-authoritative engine:** Bids are validated and placed over authenticated HTTP; Socket.IO is broadcast-only.
- **Concurrency safety:** All state transitions (`start`, `open`, `pause`, `resume`, `placeBid`, `settlePlayer`, `reversePlayerSale`, `requeueUnsoldPlayer`, `complete`, `reset`) run inside Prisma `Serializable` transactions with `SELECT ... FOR UPDATE` row locks and automatic `P2034` / `40001` retries.
- **Strict bidding rules:** Enforces exact multiples of `bidIncrement`, squad limits, leading-team guard, live status/deadline checks, and minimum purse reservation for `minPlayers`.
- **Auth & API hardening:** Fail-fast `JWT_SECRET` validation, DB-backed `role`/`teamId` verification in `requireAuth`, Helmet headers, trimmed CORS origins, IPv6-safe `express-rate-limit` (`ipKeyGenerator`) on login and bidding, global JSON error middleware, and MIME/size-restricted uploads.
- **Audit trail:** Every auction state change and admin recovery action is persisted in `AuctionEvent`.

---

## 📄 License

This project is licensed under the [MIT License](https://opensource.org/licenses/MIT).
