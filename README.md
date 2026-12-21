# COURTSIDE — College Basketball Player Auction Platform

A real-time, server-authoritative basketball player auction management platform built for college sports clubs. Designed with a high-contrast editorial broadcast aesthetic (**Bebas Neue** + **Inter**, charcoal surfaces, burnt-orange accent) across desktop, tablet, and mobile.

---

## Features

- **Live Auction Room (`/auction`):** Real-time bidding over HTTP + Socket.IO broadcast, synchronized server-authoritative countdown clock (`serverTime` offset compensation), late-bid timer extensions, automatic expiry settlement, recent bid log, team purse standings, upcoming queue, and a compact mobile portrait layout with a sticky bid bar.
- **Player Catalogue (`/players`) & Details (`/players/[id]`):** Search, position tabs (`PG`, `SG`, `SF`, `PF`, `C`), status filters (`LIVE`, `UPCOMING`, `SOLD`, `UNSOLD`), full player profiles, and complete bid history.
- **Team Dashboard (`/team`):** Live Socket.IO updates, team switcher, remaining purse / spent / starting cap / server-computed max legal bid, position-wise squad composition, acquired player roster, purchase ledger, and full team bidding history (`WON`, `LEADING`, `OUTBID`).
- **Results & Records (`/results`):** Live Socket.IO updates, sold players table with CSV export, unsold list, team expenditure report, and final team rosters.
- **Admin Console (`/admin`):**
  - **Floor Control:** Start, pause, resume, open next/specific lot, close/settle, complete auction, reset rehearsal auction (confirmation-guarded), and reverse accidental sales (transactional refund + audit trail).
  - **Players:** Full CRUD, independent photo upload (`JPEG/PNG/WebP/GIF`, up to 5 MB), re-queue unsold players, and **bulk CSV player import** with dry-run validation & duplicate detection.
  - **Teams & Captains:** Create/edit/delete teams, manage captain accounts, and assign/reassign captains to teams.
  - **Configuration:** Edit auction name, starting purse, min players, squad limit, bid increment, shot clock duration, late-bid window, and late-bid extension.
- **Overview Landing Page (`/`):** Live auction summary metrics and participating teams grid.

---

## Tech Stack

- **Frontend (`apps/web`):** Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, `socket.io-client`
- **Backend (`apps/api`):** Node.js, Express 4, TypeScript, Socket.IO 4, Zod, Helmet, CORS, `express-rate-limit`, `bcryptjs`, `jsonwebtoken`, `multer`
- **Database:** PostgreSQL + Prisma ORM

---

## Project Structure

```text
courtside/
├── apps/
│   ├── api/
│   │   ├── prisma/
│   │   │   ├── schema.prisma       # PostgreSQL schema & enums
│   │   │   ├── migrations/         # Prisma SQL migrations
│   │   │   └── seed.ts             # Demo data seed (local dev only)
│   │   ├── src/
│   │   │   ├── index.ts            # Express server, Socket.IO, public & auction routes
│   │   │   ├── admin.ts            # Admin CRUD, recovery controls, uploads, CSV import
│   │   │   ├── auction.ts          # Transactional bidding, locking, retry & settlement
│   │   │   ├── auth.ts             # Fail-fast JWT secret validation & DB-backed auth
│   │   │   └── http.ts             # asyncHandler & global JSON error middleware
│   │   └── .env.example
│   └── web/
│       ├── app/
│       │   ├── page.tsx            # Landing page
│       │   ├── auction/            # Live auction room (desktop + mobile)
│       │   ├── players/            # Catalogue + /players/[id] details
│       │   ├── team/               # Team dashboard
│       │   ├── results/            # Results & CSV export
│       │   └── admin/              # Admin console & tabs
│       ├── components/             # Shared BroadcastHeader, Footer, MobileBottomNav
│       ├── lib/courtside.ts        # Shared types, API client & formatters
│       ├── public/images/          # Static hero & seeded player portraits
│       └── .env.example
└── package.json                    # npm workspaces root
```

---

## Local Setup

### Prerequisites
- Node.js 20+
- PostgreSQL 15+

### 1. Install dependencies
```bash
npm install
```

### 2. Configure environment variables
Copy the templates:
```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

Generate a strong `JWT_SECRET` for `apps/api/.env`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

Set `DATABASE_URL` to your local PostgreSQL database, then create the DB:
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

- **Web:** http://localhost:3000
- **Live Auction Room:** http://localhost:3000/auction
- **Admin Console:** http://localhost:3000/admin
- **API Health:** http://localhost:4000/health

### Local Demo Accounts (from `seed.ts`)
- **Admin:** `admin@courtside.local` / `CourtsideDemo!2026`
- **Captains:** `captain1@courtside.local`, `captain2@courtside.local`, `captain3@courtside.local` / `CourtsideDemo!2026`

> **Security:** Never seed demo accounts into a production database. Rotate all passwords and secrets before deploying.

---

## Production Build

```bash
npm run build
```

Start individually:
```bash
npm run start --workspace @courtside/api
npm run start --workspace @courtside/web
```

---

## Deployment Guide

COURTSIDE uses **persistent Socket.IO connections** and a **server-side expiry worker (`setInterval`)**, so deploy the backend on a persistent Node.js host (not serverless-only functions).

1. **Database (PostgreSQL):**
   - Provision a managed PostgreSQL instance (**Neon**, **Supabase**, **Railway**, or **RDS**) with TLS and automated backups.
2. **Backend (`apps/api` — Railway / Render / Fly.io / VPS):**
   - Build command: `npm install && npm run db:generate && npm run build --workspace @courtside/api`
   - Release/migration command: `cd apps/api && npx prisma migrate deploy`
   - Start command: `npm run start --workspace @courtside/api`
   - Environment variables:
     - `NODE_ENV=production`
     - `DATABASE_URL=<managed-postgres-url>`
     - `JWT_SECRET=<32+-random-char-secret>`
     - `WEB_ORIGIN=https://<your-frontend-domain>`
     - `API_PORT=4000` (or host-assigned port)
   - Verify: `GET https://<api-host>/health` returns `{"ok":true,"service":"courtside-api","db":"connected"}`.
   - *Note:* Attach a persistent volume for `apps/api/uploads/` if deploying on a container platform, or swap local disk storage for S3/R2/Cloudinary.
3. **Frontend (`apps/web` — Vercel / Netlify / Node host):**
   - Root directory: `apps/web`
   - Environment variables:
     - `NEXT_PUBLIC_API_URL=https://<api-host>`
     - `NEXT_PUBLIC_SOCKET_URL=https://<api-host>`
4. **Pre-event backup:**
   ```bash
   pg_dump "$DATABASE_URL" -Fc -f courtside-pre-event.dump
   ```

---

## Security & Reliability Design

- **Server-authoritative auction engine:** Bids submitted over authenticated HTTP; Socket.IO is broadcast-only.
- **Concurrency safety:** All state transitions (`start`, `open`, `pause`, `resume`, `placeBid`, `settlePlayer`, `reversePlayerSale`, `requeueUnsoldPlayer`, `complete`, `reset`) run inside Prisma `Serializable` transactions with `SELECT ... FOR UPDATE` row locks and automatic `P2034` / `40001` retries.
- **Strict bidding rules:** Enforces valid multiples of `bidIncrement`, squad limits, leading-team guard, live status/deadline checks, and minimum purse reservation for `minPlayers`.
- **Auth & API hardening:** Fail-fast `JWT_SECRET` validation, DB-backed `role`/`teamId` verification in `requireAuth`, Helmet headers, trimmed CORS origins, `express-rate-limit` on `/auth/login` and `/auctions/:id/bid`, global JSON error middleware, and MIME/size-restricted photo uploads.
- **Audit trail:** Every state change and admin recovery action is logged to `AuctionEvent`.

---

## License

MIT
