import crypto from "crypto";
import fs from "fs";
import path from "path";
import bcrypt from "bcryptjs";
import { Router, Request, Response } from "express";
import multer from "multer";
import { Server } from "socket.io";
import { z } from "zod";
import {
  completeAuction,
  getAuctionSnapshot,
  prisma,
  requeueUnsoldPlayer,
  resetAuction,
  reversePlayerSale,
} from "./auction";
import { requireAdmin, requireAuth } from "./auth";
import { asyncHandler } from "./http";

export const UPLOADS_DIR = path.resolve(process.cwd(), "uploads");
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const ALLOWED_MIME: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME[file.mimetype] || "bin";
    cb(null, `${Date.now()}-${crypto.randomUUID()}.${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME[file.mimetype]) {
      return cb(new Error("Only JPEG, PNG, WebP, and GIF images are allowed"));
    }
    cb(null, true);
  },
});

const PositionEnum = z.enum(["PG", "SG", "SF", "PF", "C"]);

const photoUrlSchema = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) =>
      v === "" ||
      v.startsWith("/uploads/") ||
      v.startsWith("/images/") ||
      /^https?:\/\//i.test(v),
    "Photo URL must be an uploaded path, local image path, or http(s) URL"
  )
  .nullable()
  .optional()
  .transform((v) => (v === "" ? null : v));

const createPlayerSchema = z.object({
  name: z.string().trim().min(1, "Player name is required").max(100),
  jerseyNo: z.number().int().min(0).max(99).nullable().optional(),
  position: PositionEnum,
  secondaryPosition: PositionEnum.nullable().optional(),
  heightCm: z.number().int().min(120).max(250).nullable().optional(),
  photoUrl: photoUrlSchema,
  basePrice: z.number().int().positive("Base price must be greater than 0").max(1000000),
});

const updatePlayerSchema = createPlayerSchema.partial().extend({
  status: z.enum(["PENDING", "UNSOLD"]).optional(),
});

const createTeamSchema = z.object({
  name: z.string().trim().min(1, "Team name is required").max(80),
  shortName: z
    .string()
    .trim()
    .min(2, "Short name must be at least 2 characters")
    .max(6, "Short name must be at most 6 characters")
    .transform((v) => v.toUpperCase()),
  purse: z.number().int().min(0).max(10000000).optional(),
  logoUrl: photoUrlSchema,
});

const updateTeamSchema = createTeamSchema.partial();

const createCaptainSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(100),
  email: z.string().trim().email("Valid email is required").transform((v) => v.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters").max(128),
  teamId: z.string().trim().nullable().optional().transform((v) => (v === "" ? null : v)),
});

const updateCaptainSchema = z.object({
  name: z.string().trim().min(1).max(100).optional(),
  email: z
    .string()
    .trim()
    .email("Valid email is required")
    .transform((v) => v.toLowerCase())
    .optional(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128)
    .optional()
    .or(z.literal("").transform(() => undefined)),
  teamId: z.string().trim().nullable().optional().transform((v) => (v === "" ? null : v)),
});

const updateAuctionSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  startingPurse: z.number().int().positive().max(10000000).optional(),
  squadLimit: z.number().int().min(1).max(30).optional(),
  minPlayers: z.number().int().min(1).max(30).optional(),
  bidIncrement: z.number().int().positive().max(100000).optional(),
  bidDurationSeconds: z.number().int().min(5).max(300).optional(),
  lateBidWindow: z.number().int().min(0).max(60).optional(),
  lateBidExtension: z.number().int().min(0).max(60).optional(),
});

async function emitSnapshot(io: Server, auctionId: string) {
  try {
    const snap = await getAuctionSnapshot(auctionId);
    io.to(`auction:${auctionId}`).emit("auction:snapshot", snap);
  } catch {
    // ignore if auction does not exist
  }
}

function formatZodError(error: z.ZodError) {
  return error.issues.map((i) => i.message).join(", ");
}

function paramStr(val: string | string[] | undefined): string {
  return Array.isArray(val) ? val[0] ?? "" : val ?? "";
}

export function createAdminRouter(io: Server) {
  const router = Router();

  // ---- Photo Uploads ----
  router.post("/uploads/player-photo", requireAuth, requireAdmin, (req: Request, res: Response) => {
    upload.single("photo")(req, res, (err: any) => {
      if (err) {
        return res.status(400).json({ error: err.message || "Upload failed" });
      }
      if (!req.file) {
        return res.status(400).json({ error: "No image file provided" });
      }
      res.status(201).json({
        url: `/uploads/${req.file.filename}`,
        filename: req.file.filename,
        size: req.file.size,
      });
    });
  });

  // ---- Auction Settings ----
  router.patch("/auctions/:id", requireAuth, requireAdmin, asyncHandler(async (req: Request, res: Response) => {
    const auctionId = paramStr(req.params.id);
    const parsed = updateAuctionSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }
    const existing = await prisma.auction.findUnique({ where: { id: auctionId } });
    if (!existing) return res.status(404).json({ error: "Auction not found" });

    const nextMin = parsed.data.minPlayers ?? existing.minPlayers;
    const nextLimit = parsed.data.squadLimit ?? existing.squadLimit;
    if (nextMin > nextLimit) {
      return res.status(400).json({ error: "Minimum players cannot exceed squad limit" });
    }

    const updated = await prisma.auction.update({
      where: { id: auctionId },
      data: { ...parsed.data, version: { increment: 1 } },
    });
    await emitSnapshot(io, auctionId);
    res.json(updated);
  }));

  // ---- Players CRUD ----
  router.get("/auctions/:id/players", requireAuth, requireAdmin, asyncHandler(async (req: Request, res: Response) => {
    const auctionId = paramStr(req.params.id);
    const players = await prisma.player.findMany({
      where: { auctionId },
      orderBy: [{ status: "asc" }, { createdAt: "asc" }],
      include: {
        purchases: {
          include: { team: { select: { id: true, name: true, shortName: true } } },
        },
        _count: { select: { bids: true } },
      },
    });
    res.json(players);
  }));

  router.post("/auctions/:id/players", requireAuth, requireAdmin, asyncHandler(async (req: Request, res: Response) => {
    const auctionId = paramStr(req.params.id);
    const parsed = createPlayerSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }
    const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
    if (!auction) return res.status(404).json({ error: "Auction not found" });

    const player = await prisma.player.create({
      data: {
        auctionId,
        name: parsed.data.name,
        jerseyNo: parsed.data.jerseyNo ?? null,
        position: parsed.data.position,
        secondaryPosition: parsed.data.secondaryPosition ?? null,
        heightCm: parsed.data.heightCm ?? null,
        photoUrl: parsed.data.photoUrl ?? null,
        basePrice: parsed.data.basePrice,
      },
    });
    await emitSnapshot(io, auctionId);
    res.status(201).json(player);
  }));

  router.patch(
    "/auctions/:id/players/:playerId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const playerId = paramStr(req.params.playerId);
      const parsed = updatePlayerSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: formatZodError(parsed.error) });
      }
      const existing = await prisma.player.findFirst({ where: { id: playerId, auctionId } });
      if (!existing) return res.status(404).json({ error: "Player not found" });

      if (parsed.data.status && existing.status === "SOLD") {
        return res.status(409).json({ error: "Cannot change status of a sold player" });
      }
      if (parsed.data.status && existing.status === "LIVE") {
        return res.status(409).json({ error: "Close the live player before changing status" });
      }

      const updated = await prisma.player.update({
        where: { id: playerId },
        data: parsed.data,
      });
      await emitSnapshot(io, auctionId);
      res.json(updated);
    })
  );

  router.delete(
    "/auctions/:id/players/:playerId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const playerId = paramStr(req.params.playerId);
      const existing = await prisma.player.findFirst({
        where: { id: playerId, auctionId },
        include: { purchases: true },
      });
      if (!existing) return res.status(404).json({ error: "Player not found" });
      if (existing.status === "LIVE") {
        return res.status(409).json({ error: "Cannot delete the player currently on the block" });
      }
      if (existing.status === "SOLD" || existing.purchases.length > 0) {
        return res.status(409).json({ error: "Cannot delete a player who has already been sold" });
      }

      await prisma.$transaction([
        prisma.bid.deleteMany({ where: { playerId } }),
        prisma.player.delete({ where: { id: playerId } }),
      ]);
      await emitSnapshot(io, auctionId);
      res.json({ deleted: true, id: playerId });
    })
  );

  // ---- Teams CRUD ----
  router.get("/auctions/:id/teams", requireAuth, requireAdmin, asyncHandler(async (req: Request, res: Response) => {
    const auctionId = paramStr(req.params.id);
    const teams = await prisma.team.findMany({
      where: { auctionId },
      orderBy: { createdAt: "asc" },
      include: {
        users: { select: { id: true, name: true, email: true, role: true } },
        _count: { select: { purchases: true, bids: true } },
      },
    });
    res.json(teams);
  }));

  router.post("/auctions/:id/teams", requireAuth, requireAdmin, asyncHandler(async (req: Request, res: Response) => {
    const auctionId = paramStr(req.params.id);
    const parsed = createTeamSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }
    const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
    if (!auction) return res.status(404).json({ error: "Auction not found" });

    try {
      const team = await prisma.team.create({
        data: {
          auctionId,
          name: parsed.data.name,
          shortName: parsed.data.shortName,
          purse: parsed.data.purse ?? auction.startingPurse,
          logoUrl: parsed.data.logoUrl ?? null,
        },
        include: {
          users: { select: { id: true, name: true, email: true, role: true } },
          _count: { select: { purchases: true, bids: true } },
        },
      });
      await emitSnapshot(io, auctionId);
      res.status(201).json(team);
    } catch (e: any) {
      if (e?.code === "P2002") {
        return res.status(409).json({ error: "A team with that name already exists" });
      }
      throw e;
    }
  }));

  router.patch(
    "/auctions/:id/teams/:teamId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const teamId = paramStr(req.params.teamId);
      const parsed = updateTeamSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: formatZodError(parsed.error) });
      }
      const existing = await prisma.team.findFirst({ where: { id: teamId, auctionId } });
      if (!existing) return res.status(404).json({ error: "Team not found" });

      try {
        const team = await prisma.team.update({
          where: { id: teamId },
          data: parsed.data,
          include: {
            users: { select: { id: true, name: true, email: true, role: true } },
            _count: { select: { purchases: true, bids: true } },
          },
        });
        await emitSnapshot(io, auctionId);
        res.json(team);
      } catch (e: any) {
        if (e?.code === "P2002") {
          return res.status(409).json({ error: "A team with that name already exists" });
        }
        throw e;
      }
    })
  );

  router.delete(
    "/auctions/:id/teams/:teamId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const teamId = paramStr(req.params.teamId);
      const existing = await prisma.team.findFirst({
        where: { id: teamId, auctionId },
        include: { _count: { select: { purchases: true, bids: true } } },
      });
      if (!existing) return res.status(404).json({ error: "Team not found" });

      const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
      if (auction?.currentLeaderId === teamId) {
        return res.status(409).json({ error: "Cannot delete the team currently leading a live bid" });
      }
      if (existing._count.purchases > 0) {
        return res.status(409).json({ error: "Cannot delete a team that has purchased players" });
      }
      if (existing._count.bids > 0) {
        return res.status(409).json({ error: "Cannot delete a team that has bid history" });
      }

      await prisma.$transaction([
        prisma.user.updateMany({ where: { teamId }, data: { teamId: null } }),
        prisma.team.delete({ where: { id: teamId } }),
      ]);
      await emitSnapshot(io, auctionId);
      res.json({ deleted: true, id: teamId });
    })
  );

  // ---- Captains CRUD ----
  router.get("/auctions/:id/captains", requireAuth, requireAdmin, asyncHandler(async (req: Request, res: Response) => {
    const auctionId = paramStr(req.params.id);
    const captains = await prisma.user.findMany({
      where: {
        role: "CAPTAIN",
        OR: [{ teamId: null }, { team: { auctionId } }],
      },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        teamId: true,
        team: { select: { id: true, name: true, shortName: true } },
        createdAt: true,
      },
    });
    res.json(captains);
  }));

  router.post("/auctions/:id/captains", requireAuth, requireAdmin, asyncHandler(async (req: Request, res: Response) => {
    const auctionId = paramStr(req.params.id);
    const parsed = createCaptainSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({ error: formatZodError(parsed.error) });
    }

    if (parsed.data.teamId) {
      const team = await prisma.team.findFirst({ where: { id: parsed.data.teamId, auctionId } });
      if (!team) return res.status(400).json({ error: "Selected team not found in this auction" });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    try {
      const captain = await prisma.user.create({
        data: {
          name: parsed.data.name,
          email: parsed.data.email,
          passwordHash,
          role: "CAPTAIN",
          teamId: parsed.data.teamId ?? null,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          teamId: true,
          team: { select: { id: true, name: true, shortName: true } },
          createdAt: true,
        },
      });
      res.status(201).json(captain);
    } catch (e: any) {
      if (e?.code === "P2002") {
        return res.status(409).json({ error: "An account with that email already exists" });
      }
      throw e;
    }
  }));

  router.patch(
    "/auctions/:id/captains/:userId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const userId = paramStr(req.params.userId);
      const parsed = updateCaptainSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({ error: formatZodError(parsed.error) });
      }

      const existing = await prisma.user.findUnique({ where: { id: userId } });
      if (!existing || existing.role !== "CAPTAIN") {
        return res.status(404).json({ error: "Captain not found" });
      }

      if (parsed.data.teamId) {
        const team = await prisma.team.findFirst({ where: { id: parsed.data.teamId, auctionId } });
        if (!team) return res.status(400).json({ error: "Selected team not found in this auction" });
      }

      const data: any = {};
      if (parsed.data.name !== undefined) data.name = parsed.data.name;
      if (parsed.data.email !== undefined) data.email = parsed.data.email;
      if (parsed.data.teamId !== undefined) data.teamId = parsed.data.teamId;
      if (parsed.data.password) {
        data.passwordHash = await bcrypt.hash(parsed.data.password, 12);
      }

      try {
        const updated = await prisma.user.update({
          where: { id: userId },
          data,
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            teamId: true,
            team: { select: { id: true, name: true, shortName: true } },
            createdAt: true,
          },
        });
        res.json(updated);
      } catch (e: any) {
        if (e?.code === "P2002") {
          return res.status(409).json({ error: "An account with that email already exists" });
        }
        throw e;
      }
    })
  );

  router.delete(
    "/auctions/:id/captains/:userId",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const userId = paramStr(req.params.userId);
      const existing = await prisma.user.findUnique({ where: { id: userId } });
      if (!existing || existing.role !== "CAPTAIN") {
        return res.status(404).json({ error: "Captain not found" });
      }
      await prisma.user.delete({ where: { id: userId } });
      res.json({ deleted: true, id: userId });
    })
  );

  // ---- Admin Recovery & Lifecycle Controls ----
  router.post(
    "/auctions/:id/players/:playerId/reverse-sale",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const playerId = paramStr(req.params.playerId);
      const reason = typeof req.body?.reason === "string" ? req.body.reason : undefined;
      const outcome = await reversePlayerSale(io, auctionId, playerId, req.user!.userId, reason);
      res.json(outcome);
    })
  );

  router.post(
    "/auctions/:id/players/:playerId/requeue",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const playerId = paramStr(req.params.playerId);
      const player = await requeueUnsoldPlayer(io, auctionId, playerId, req.user!.userId);
      res.json(player);
    })
  );

  router.post(
    "/auctions/:id/complete",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      res.json(await completeAuction(io, auctionId));
    })
  );

  router.post(
    "/auctions/:id/reset",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      if (req.body?.confirm !== "RESET") {
        return res.status(400).json({ error: 'Confirmation required: send { "confirm": "RESET" }' });
      }
      res.json(await resetAuction(io, auctionId, req.user!.userId));
    })
  );

  // ---- Bulk CSV Player Import ----
  const importRequestSchema = z.object({
    dryRun: z.boolean().optional().default(false),
    rows: z.array(z.record(z.any())).min(1, "No rows provided").max(500, "Maximum 500 rows per import"),
  });

  router.post(
    "/auctions/:id/players/import",
    requireAuth,
    requireAdmin,
    asyncHandler(async (req: Request, res: Response) => {
      const auctionId = paramStr(req.params.id);
      const parsedReq = importRequestSchema.safeParse(req.body);
      if (!parsedReq.success) {
        return res.status(400).json({ error: formatZodError(parsedReq.error) });
      }
      const auction = await prisma.auction.findUnique({ where: { id: auctionId } });
      if (!auction) return res.status(404).json({ error: "Auction not found" });

      const existingPlayers = await prisma.player.findMany({
        where: { auctionId },
        select: { name: true },
      });
      const existingNames = new Set(existingPlayers.map((p) => p.name.trim().toLowerCase()));
      const seenInBatch = new Set<string>();

      const validRows: Array<{
        rowNumber: number;
        name: string;
        jerseyNo: number | null;
        position: "PG" | "SG" | "SF" | "PF" | "C";
        secondaryPosition: "PG" | "SG" | "SF" | "PF" | "C" | null;
        heightCm: number | null;
        basePrice: number;
      }> = [];
      const invalidRows: Array<{ rowNumber: number; name?: string; errors: string[] }> = [];
      const duplicateRows: Array<{ rowNumber: number; name: string; reason: string }> = [];

      const posAlias: Record<string, "PG" | "SG" | "SF" | "PF" | "C"> = {
        PG: "PG",
        "POINT GUARD": "PG",
        SG: "SG",
        "SHOOTING GUARD": "SG",
        SF: "SF",
        "SMALL FORWARD": "SF",
        PF: "PF",
        "POWER FORWARD": "PF",
        C: "C",
        CENTER: "C",
      };

      parsedReq.data.rows.forEach((raw, idx) => {
        const rowNumber = idx + 1;
        const errors: string[] = [];
        const name = String(raw.name ?? raw.Name ?? "").trim();
        const rawPos = String(raw.position ?? raw.Position ?? "").trim().toUpperCase();
        const rawSec = String(raw.secondaryPosition ?? raw.secondary_position ?? raw["Secondary Position"] ?? "")
          .trim()
          .toUpperCase();
        const rawJersey = String(raw.jerseyNo ?? raw.jersey_no ?? raw.jersey ?? raw.Jersey ?? "").trim();
        const rawHeight = String(raw.heightCm ?? raw.height_cm ?? raw.height ?? raw.Height ?? "").trim();
        const rawBase = String(raw.basePrice ?? raw.base_price ?? raw["Base Price"] ?? "").trim();

        if (!name) errors.push("Name is required");
        const position = posAlias[rawPos];
        if (!position) errors.push(`Invalid position "${rawPos || "(empty)"}" (use PG, SG, SF, PF, C)`);

        let secondaryPosition: "PG" | "SG" | "SF" | "PF" | "C" | null = null;
        if (rawSec) {
          const mapped = posAlias[rawSec];
          if (!mapped) errors.push(`Invalid secondary position "${rawSec}"`);
          else secondaryPosition = mapped;
        }

        let jerseyNo: number | null = null;
        if (rawJersey !== "") {
          const j = Number(rawJersey);
          if (!Number.isInteger(j) || j < 0 || j > 99) errors.push("Jersey number must be 0–99");
          else jerseyNo = j;
        }

        let heightCm: number | null = null;
        if (rawHeight !== "") {
          const h = Number(rawHeight);
          if (!Number.isInteger(h) || h < 120 || h > 250) errors.push("Height must be 120–250 cm");
          else heightCm = h;
        }

        const basePrice = Number(rawBase);
        if (!rawBase || !Number.isInteger(basePrice) || basePrice <= 0) {
          errors.push("Base price must be a positive whole number");
        }

        if (errors.length > 0) {
          invalidRows.push({ rowNumber, name: name || undefined, errors });
          return;
        }

        const key = name.toLowerCase();
        if (existingNames.has(key)) {
          duplicateRows.push({ rowNumber, name, reason: "Already exists in this auction" });
          return;
        }
        if (seenInBatch.has(key)) {
          duplicateRows.push({ rowNumber, name, reason: "Duplicate within CSV file" });
          return;
        }
        seenInBatch.add(key);

        validRows.push({
          rowNumber,
          name,
          jerseyNo,
          position,
          secondaryPosition,
          heightCm,
          basePrice,
        });
      });

      if (parsedReq.data.dryRun) {
        return res.json({
          dryRun: true,
          validCount: validRows.length,
          invalidCount: invalidRows.length,
          duplicateCount: duplicateRows.length,
          validRows,
          invalidRows,
          duplicateRows,
        });
      }

      if (validRows.length === 0) {
        return res.status(400).json({
          error: "No valid non-duplicate rows to import",
          invalidRows,
          duplicateRows,
        });
      }

      const created = await prisma.$transaction(async (tx) => {
        const list = [];
        for (const r of validRows) {
          const p = await tx.player.create({
            data: {
              auctionId,
              name: r.name,
              jerseyNo: r.jerseyNo,
              position: r.position,
              secondaryPosition: r.secondaryPosition,
              heightCm: r.heightCm,
              basePrice: r.basePrice,
            },
          });
          list.push(p);
        }
        await tx.auctionEvent.create({
          data: {
            auctionId,
            type: "PLAYERS_IMPORTED",
            payload: {
              actorUserId: req.user!.userId,
              importedCount: list.length,
              skippedDuplicates: duplicateRows.length,
              invalidCount: invalidRows.length,
            },
          },
        });
        return list;
      });

      await emitSnapshot(io, auctionId);
      res.status(201).json({
        dryRun: false,
        importedCount: created.length,
        imported: created,
        duplicateRows,
        invalidRows,
      });
    })
  );

  return router;
}
