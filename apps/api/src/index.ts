import "dotenv/config";
import bcrypt from "bcryptjs";
import cors from "cors";
import express from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { createServer } from "http";
import { Server } from "socket.io";
import { z } from "zod";
import { createAdminRouter, UPLOADS_DIR } from "./admin";
import {
  HttpError,
  computeMinReservePerSlot,
  getAuctionSnapshot,
  openPlayer,
  pauseAuction,
  placeBid,
  prisma,
  resumeAuction,
  settlePlayer,
  startAuction,
} from "./auction";
import { assertJwtSecret, requireAdmin, requireAuth, signToken } from "./auth";
import { asyncHandler, errorMiddleware } from "./http";

// Fail fast if JWT_SECRET is missing or insecure.
assertJwtSecret();

const app = express();
const server = createServer(app);
const origins = (process.env.WEB_ORIGIN || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

const io = new Server(server, {
  cors: { origin: origins, methods: ["GET", "POST", "PATCH", "DELETE"] },
});

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: origins, credentials: true }));
app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(UPLOADS_DIR));

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { error: "Too many login attempts. Please wait and try again." },
});

const bidLimiter = rateLimit({
  windowMs: 10 * 1000,
  limit: 25,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => req.user?.userId || ipKeyGenerator(req.ip || "0.0.0.0"),
  message: { error: "Too many bid requests. Please slow down." },
});

app.use(createAdminRouter(io));

app.get(
  "/health",
  asyncHandler(async (_req, res) => {
    try {
      await prisma.$queryRaw`SELECT 1`;
      return res.json({ ok: true, service: "courtside-api", db: "connected" });
    } catch (err: any) {
      console.error("Health check DB error:", err.message);
      return res.status(503).json({ ok: false, service: "courtside-api", db: "disconnected" });
    }
  })
);

app.post(
  "/auth/login",
  loginLimiter,
  asyncHandler(async (req, res) => {
    const parsed = z
      .object({ email: z.string().email(), password: z.string().min(1) })
      .safeParse(req.body);
    if (!parsed.success) {
      throw new HttpError(400, "Valid email and password required");
    }
    const u = await prisma.user.findUnique({
      where: { email: parsed.data.email.toLowerCase() },
    });
    if (!u || !(await bcrypt.compare(parsed.data.password, u.passwordHash))) {
      throw new HttpError(401, "Invalid email or password");
    }
    const token = signToken({ userId: u.id, role: u.role, teamId: u.teamId });
    res.json({
      token,
      user: { id: u.id, name: u.name, email: u.email, role: u.role, teamId: u.teamId },
    });
  })
);

const pStr = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] ?? "" : v ?? "");

app.get(
  "/auctions/:id",
  asyncHandler(async (req, res) => {
    res.json(await getAuctionSnapshot(pStr(req.params.id)));
  })
);

app.post(
  "/auctions/:id/start",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    res.json(await startAuction(io, pStr(req.params.id)));
  })
);

app.post(
  "/auctions/:id/players/:playerId/open",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    res.json(await openPlayer(io, pStr(req.params.id), pStr(req.params.playerId)));
  })
);

app.get(
  "/auctions/:id/catalogue",
  asyncHandler(async (req, res) => {
    const auctionId = pStr(req.params.id);
    const players = await prisma.player.findMany({
      where: { auctionId },
      orderBy: { createdAt: "asc" },
      include: { purchases: { include: { team: { select: { id: true, name: true, shortName: true } } } } },
    });
    res.json(players);
  })
);

app.get(
  "/auctions/:id/players/:playerId/public",
  asyncHandler(async (req, res) => {
    const auctionId = pStr(req.params.id);
    const playerId = pStr(req.params.playerId);
    const player = await prisma.player.findFirst({
      where: { id: playerId, auctionId },
      include: {
        purchases: { include: { team: { select: { id: true, name: true, shortName: true } } } },
        bids: {
          orderBy: { createdAt: "desc" },
          take: 25,
          include: { team: { select: { id: true, name: true, shortName: true } } },
        },
      },
    });
    if (!player) throw new HttpError(404, "Player not found");
    res.json(player);
  })
);

app.get(
  "/auctions/:id/teams/:teamId/public",
  asyncHandler(async (req, res) => {
    const auctionId = pStr(req.params.id);
    const teamId = pStr(req.params.teamId);
    const auction = await prisma.auction.findUnique({
      where: { id: auctionId },
      select: {
        id: true,
        name: true,
        status: true,
        startingPurse: true,
        squadLimit: true,
        minPlayers: true,
        bidIncrement: true,
        currentPlayerId: true,
        currentLeaderId: true,
      },
    });
    if (!auction) throw new HttpError(404, "Auction not found");
    const team = await prisma.team.findFirst({
      where: { id: teamId, auctionId },
      include: {
        users: { where: { role: "CAPTAIN" }, select: { id: true, name: true, email: true } },
        purchases: { orderBy: { createdAt: "desc" }, include: { player: true } },
      },
    });
    if (!team) throw new HttpError(404, "Team not found");

    const [bids, minReservePerSlot] = await Promise.all([
      prisma.bid.findMany({
        where: { auctionId, teamId },
        orderBy: { createdAt: "desc" },
        take: 50,
        include: {
          player: {
            select: {
              id: true,
              name: true,
              jerseyNo: true,
              position: true,
              status: true,
              purchases: { select: { teamId: true, amount: true } },
            },
          },
        },
      }),
      computeMinReservePerSlot(prisma, auctionId, auction.currentPlayerId),
    ]);

    const bidHistory = bids.map((b) => {
      const winPurchase = b.player.purchases[0];
      let outcome: "WON" | "LEADING" | "OUTBID" = "OUTBID";
      if (winPurchase && winPurchase.teamId === teamId && winPurchase.amount === b.amount) {
        outcome = "WON";
      } else if (
        b.player.id === auction.currentPlayerId &&
        auction.currentLeaderId === teamId &&
        !winPurchase
      ) {
        outcome = "LEADING";
      }
      return {
        id: b.id,
        amount: b.amount,
        createdAt: b.createdAt,
        outcome,
        player: {
          id: b.player.id,
          name: b.player.name,
          jerseyNo: b.player.jerseyNo,
          position: b.player.position,
          status: b.player.status,
        },
      };
    });

    const totalSpent = team.purchases.reduce((sum, p) => sum + p.amount, 0);
    const byPosition: Record<string, number> = { PG: 0, SG: 0, SF: 0, PF: 0, C: 0 };
    for (const p of team.purchases) {
      byPosition[p.player.position] = (byPosition[p.player.position] || 0) + 1;
    }

    const neededAfterNext = Math.max(0, auction.minPlayers - (team.purchases.length + 1));
    const reserveRequired = neededAfterNext * minReservePerSlot;
    const maxLegalBid = Math.max(0, team.purse - reserveRequired);

    res.json({
      auction,
      team,
      totalSpent,
      byPosition,
      reserveRequired,
      maxLegalBid,
      bidHistory,
      serverTime: new Date().toISOString(),
    });
  })
);

app.get(
  "/auctions/:id/results",
  asyncHandler(async (req, res) => {
    const auctionId = pStr(req.params.id);
    const auction = await prisma.auction.findUnique({
      where: { id: auctionId },
      select: { id: true, name: true, status: true, startingPurse: true, squadLimit: true },
    });
    if (!auction) throw new HttpError(404, "Auction not found");
    const [sold, unsold, teams] = await Promise.all([
      prisma.purchase.findMany({
        where: { player: { auctionId } },
        orderBy: { amount: "desc" },
        include: { player: true, team: { select: { id: true, name: true, shortName: true } } },
      }),
      prisma.player.findMany({ where: { auctionId, status: "UNSOLD" }, orderBy: { name: "asc" } }),
      prisma.team.findMany({
        where: { auctionId },
        orderBy: { name: "asc" },
        include: {
          purchases: { orderBy: { amount: "desc" }, include: { player: true } },
          users: { where: { role: "CAPTAIN" }, select: { id: true, name: true } },
        },
      }),
    ]);
    const teamSummaries = teams.map((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      purse: t.purse,
      captainName: t.users[0]?.name || null,
      playerCount: t.purchases.length,
      totalSpent: t.purchases.reduce((s, p) => s + p.amount, 0),
      roster: t.purchases.map((p) => ({
        purchaseId: p.id,
        playerId: p.player.id,
        name: p.player.name,
        jerseyNo: p.player.jerseyNo,
        position: p.player.position,
        amount: p.amount,
      })),
    }));
    const totalSpent = sold.reduce((s, p) => s + p.amount, 0);
    res.json({
      auction,
      sold,
      unsold,
      teamSummaries,
      totalSpent,
      serverTime: new Date().toISOString(),
    });
  })
);

app.post(
  "/auctions/:id/bid",
  requireAuth,
  bidLimiter,
  asyncHandler(async (req, res) => {
    if (req.user?.role !== "CAPTAIN" || !req.user.teamId) {
      throw new HttpError(403, "Only team captains can bid");
    }
    const playerId = String(req.body?.playerId || "").trim();
    if (!playerId) {
      throw new HttpError(400, "playerId is required");
    }
    const incRaw = req.body?.increment;
    const increment =
      incRaw !== undefined && incRaw !== null && incRaw !== ""
        ? Number(incRaw)
        : undefined;
    if (increment !== undefined && !Number.isFinite(increment)) {
      throw new HttpError(400, "increment must be a valid number");
    }
    res.json(
      await placeBid(io, {
        auctionId: pStr(req.params.id),
        teamId: req.user.teamId,
        playerId,
        increment,
      })
    );
  })
);

app.post(
  "/auctions/:id/players/:playerId/close",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    const result = await settlePlayer(io, pStr(req.params.id), pStr(req.params.playerId), true);
    if (!result) throw new HttpError(409, "Player is not active");
    res.json(result);
  })
);

app.post(
  "/auctions/:id/pause",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    res.json(await pauseAuction(io, pStr(req.params.id)));
  })
);

app.post(
  "/auctions/:id/resume",
  requireAuth,
  requireAdmin,
  asyncHandler(async (req, res) => {
    res.json(await resumeAuction(io, pStr(req.params.id)));
  })
);

app.use((_req, res) => {
  res.status(404).json({ error: "Route not found" });
});

app.use(errorMiddleware);

io.on("connection", (socket) => {
  socket.on("auction:join", async (id: string) => {
    if (typeof id !== "string" || !id.trim()) return;
    socket.join(`auction:${id}`);
    try {
      socket.emit("auction:snapshot", await getAuctionSnapshot(id));
    } catch {
      // unknown auction
    }
  });
});

// Server-side expiry is authoritative; overlap guard prevents stacked ticks under slow DB calls.
let expiryRunning = false;
setInterval(async () => {
  if (expiryRunning) return;
  expiryRunning = true;
  try {
    const expired = await prisma.auction.findMany({
      where: { status: "LIVE", currentPlayerId: { not: null }, deadline: { lte: new Date() } },
      select: { id: true, currentPlayerId: true },
    });
    for (const a of expired) {
      if (a.currentPlayerId) {
        await settlePlayer(io, a.id, a.currentPlayerId, false);
      }
    }
  } catch (error) {
    console.error("Auction expiry worker error", error);
  } finally {
    expiryRunning = false;
  }
}, 500);

const port = Number(process.env.API_PORT || 4000);
server.listen(port, () => console.log(`COURTSIDE API listening on :${port}`));
