import { Prisma, PrismaClient } from "@prisma/client";
import { Server } from "socket.io";

export const prisma = new PrismaClient();

export class HttpError extends Error {
  statusCode: number;
  constructor(statusCode: number, message: string) {
    super(message);
    this.statusCode = statusCode;
  }
}

function isRetryableTxError(err: any): boolean {
  if (!err) return false;
  if (err.code === "P2034") return true;
  if (err?.meta?.code === "40001" || err?.meta?.code === "40P01") return true;
  const msg = String(err.message || "");
  return /could not serialize access|deadlock detected|write conflict/i.test(msg);
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withSerializableRetry<T>(
  operation: () => Promise<T>,
  maxRetries = 5
): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await operation();
    } catch (err: any) {
      if (attempt >= maxRetries || !isRetryableTxError(err)) {
        throw err;
      }
      attempt += 1;
      const backoffMs = 15 * attempt + Math.floor(Math.random() * 25);
      await sleep(backoffMs);
    }
  }
}

export async function computeMinReservePerSlot(
  tx: Prisma.TransactionClient | PrismaClient,
  auctionId: string,
  excludePlayerId?: string | null
): Promise<number> {
  const minPending = await tx.player.aggregate({
    where: {
      auctionId,
      status: "PENDING",
      ...(excludePlayerId ? { id: { not: excludePlayerId } } : {}),
    },
    _min: { basePrice: true },
  });
  return minPending._min.basePrice ?? 0;
}

export async function startAuction(io: Server, auctionId: string) {
  const auction = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const current = rows[0];
        if (!current) throw new HttpError(404, "Auction not found");
        if (current.status === "COMPLETED") {
          throw new HttpError(409, "Completed auction cannot be restarted without resetting");
        }
        const updated = await tx.auction.update({
          where: { id: auctionId },
          data: { status: "LIVE", version: { increment: 1 } },
        });
        await tx.auctionEvent.create({
          data: { auctionId, type: "AUCTION_STARTED", payload: { previousStatus: current.status } },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );
  io.to(`auction:${auction.id}`).emit("auction:status", {
    status: auction.status,
    version: auction.version,
    serverTime: new Date().toISOString(),
  });
  return auction;
}

export async function openPlayer(io: Server, auctionId: string, playerId: string) {
  await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const a = rows[0];
        if (!a) throw new HttpError(404, "Auction not found");
        if (!["LIVE", "PAUSED"].includes(a.status)) {
          throw new HttpError(400, "Auction must be live or paused");
        }
        if (a.currentPlayerId) {
          throw new HttpError(409, "Close the current player before opening another");
        }

        const player = await tx.player.findFirst({
          where: { id: playerId, auctionId, status: "PENDING" },
        });
        if (!player) {
          throw new HttpError(400, "Player is not pending");
        }

        const deadline = new Date(Date.now() + Number(a.bidDurationSeconds) * 1000);
        await tx.player.update({ where: { id: playerId }, data: { status: "LIVE" } });
        await tx.auction.update({
          where: { id: auctionId },
          data: {
            status: "LIVE",
            currentPlayerId: playerId,
            currentBid: null,
            currentLeaderId: null,
            deadline,
            pausedRemainingMs: null,
            version: { increment: 1 },
          },
        });
        await tx.auctionEvent.create({
          data: { auctionId, type: "PLAYER_OPENED", payload: { playerId } },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  const snap = await getAuctionSnapshot(auctionId);
  io.to(`auction:${auctionId}`).emit("auction:player", snap);
  return snap;
}

export async function pauseAuction(io: Server, auctionId: string) {
  const auction = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const current = rows[0];
        if (!current) throw new HttpError(404, "Auction not found");
        if (current.status !== "LIVE") {
          throw new HttpError(409, "Only a live auction can be paused");
        }

        const remaining = current.deadline
          ? Math.max(0, new Date(current.deadline).getTime() - Date.now())
          : null;
        const updated = await tx.auction.update({
          where: { id: auctionId },
          data: {
            status: "PAUSED",
            pausedRemainingMs: remaining,
            version: { increment: 1 },
          },
        });
        await tx.auctionEvent.create({
          data: { auctionId, type: "AUCTION_PAUSED", payload: { remainingMs: remaining } },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  io.to(`auction:${auction.id}`).emit("auction:status", {
    status: auction.status,
    version: auction.version,
    serverTime: new Date().toISOString(),
  });
  return auction;
}

export async function resumeAuction(io: Server, auctionId: string) {
  const auction = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const current = rows[0];
        if (!current) throw new HttpError(404, "Auction not found");
        if (current.status !== "PAUSED") {
          throw new HttpError(409, "Only a paused auction can be resumed");
        }

        const deadline = current.currentPlayerId
          ? new Date(Date.now() + Math.max(0, Number(current.pausedRemainingMs ?? 0)))
          : null;
        const updated = await tx.auction.update({
          where: { id: auctionId },
          data: {
            status: "LIVE",
            deadline,
            pausedRemainingMs: null,
            version: { increment: 1 },
          },
        });
        await tx.auctionEvent.create({
          data: { auctionId, type: "AUCTION_RESUMED", payload: { deadline } },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  const serverTime = new Date().toISOString();
  io.to(`auction:${auction.id}`).emit("auction:status", {
    status: auction.status,
    version: auction.version,
    serverTime,
  });
  if (auction.currentPlayerId) {
    io.to(`auction:${auction.id}`).emit("auction:timer", {
      deadline: auction.deadline,
      serverTime,
    });
  }
  return auction;
}

export async function completeAuction(io: Server, auctionId: string) {
  const auction = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const current = rows[0];
        if (!current) throw new HttpError(404, "Auction not found");
        if (current.currentPlayerId) {
          throw new HttpError(409, "Close the active player before completing the auction");
        }
        if (current.status === "COMPLETED") {
          throw new HttpError(409, "Auction is already completed");
        }
        const updated = await tx.auction.update({
          where: { id: auctionId },
          data: { status: "COMPLETED", deadline: null, pausedRemainingMs: null, version: { increment: 1 } },
        });
        await tx.auctionEvent.create({
          data: { auctionId, type: "AUCTION_COMPLETED", payload: { previousStatus: current.status } },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  const snap = await getAuctionSnapshot(auctionId);
  io.to(`auction:${auction.id}`).emit("auction:status", {
    status: auction.status,
    version: auction.version,
    serverTime: snap.serverTime,
  });
  io.to(`auction:${auction.id}`).emit("auction:snapshot", snap);
  return auction;
}

export async function resetAuction(io: Server, auctionId: string, actorUserId: string) {
  const result = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const current = rows[0];
        if (!current) throw new HttpError(404, "Auction not found");

        const [deletedPurchases, deletedBids] = await Promise.all([
          tx.purchase.deleteMany({ where: { player: { auctionId } } }),
          tx.bid.deleteMany({ where: { auctionId } }),
        ]);

        await tx.team.updateMany({
          where: { auctionId },
          data: { purse: Number(current.startingPurse) },
        });
        await tx.player.updateMany({
          where: { auctionId },
          data: { status: "PENDING" },
        });
        const updated = await tx.auction.update({
          where: { id: auctionId },
          data: {
            status: "DRAFT",
            currentPlayerId: null,
            currentBid: null,
            currentLeaderId: null,
            deadline: null,
            pausedRemainingMs: null,
            version: { increment: 1 },
          },
        });
        await tx.auctionEvent.create({
          data: {
            auctionId,
            type: "AUCTION_RESET",
            payload: {
              actorUserId,
              clearedPurchases: deletedPurchases.count,
              clearedBids: deletedBids.count,
              startingPurse: Number(current.startingPurse),
            },
          },
        });
        return {
          auction: updated,
          clearedPurchases: deletedPurchases.count,
          clearedBids: deletedBids.count,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  const snap = await getAuctionSnapshot(auctionId);
  io.to(`auction:${auctionId}`).emit("auction:snapshot", snap);
  return result;
}

export async function reversePlayerSale(
  io: Server,
  auctionId: string,
  playerId: string,
  actorUserId: string,
  reason?: string
) {
  const outcome = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const a = rows[0];
        if (!a) throw new HttpError(404, "Auction not found");

        const player = await tx.player.findFirst({
          where: { id: playerId, auctionId },
        });
        if (!player) throw new HttpError(404, "Player not found");
        if (player.status !== "SOLD") {
          throw new HttpError(409, "Only a sold player can have their sale reversed");
        }

        const purchase = await tx.purchase.findUnique({
          where: { playerId },
          include: { team: { select: { id: true, name: true, shortName: true } } },
        });
        if (!purchase) {
          throw new HttpError(409, "No purchase record found for this player (already reversed?)");
        }

        await tx.purchase.delete({ where: { id: purchase.id } });
        const refundedTeam = await tx.team.update({
          where: { id: purchase.teamId },
          data: { purse: { increment: purchase.amount } },
          select: { id: true, name: true, shortName: true, purse: true },
        });
        await tx.player.update({
          where: { id: playerId },
          data: { status: "PENDING" },
        });
        await tx.auction.update({
          where: { id: auctionId },
          data: { version: { increment: 1 } },
        });
        await tx.auctionEvent.create({
          data: {
            auctionId,
            type: "SALE_REVERSED",
            payload: {
              actorUserId,
              playerId,
              playerName: player.name,
              purchaseId: purchase.id,
              teamId: purchase.teamId,
              teamName: purchase.team.name,
              refundedAmount: purchase.amount,
              reason: reason?.trim() || "Admin correction",
            },
          },
        });

        return {
          reversed: true,
          playerId,
          playerName: player.name,
          team: refundedTeam,
          refundedAmount: purchase.amount,
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  const snap = await getAuctionSnapshot(auctionId);
  io.to(`auction:${auctionId}`).emit("auction:snapshot", snap);
  return outcome;
}

export async function requeueUnsoldPlayer(
  io: Server,
  auctionId: string,
  playerId: string,
  actorUserId: string
) {
  const outcome = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        if (!rows[0]) throw new HttpError(404, "Auction not found");

        const player = await tx.player.findFirst({ where: { id: playerId, auctionId } });
        if (!player) throw new HttpError(404, "Player not found");
        if (player.status !== "UNSOLD") {
          throw new HttpError(409, "Only an unsold player can be re-queued");
        }

        const updated = await tx.player.update({
          where: { id: playerId },
          data: { status: "PENDING" },
        });
        await tx.auction.update({
          where: { id: auctionId },
          data: { version: { increment: 1 } },
        });
        await tx.auctionEvent.create({
          data: {
            auctionId,
            type: "PLAYER_REQUEUED",
            payload: { actorUserId, playerId, playerName: player.name },
          },
        });
        return updated;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  const snap = await getAuctionSnapshot(auctionId);
  io.to(`auction:${auctionId}`).emit("auction:snapshot", snap);
  return outcome;
}

export async function placeBid(
  io: Server,
  input: { auctionId: string; teamId: string; playerId: string; increment?: number }
) {
  const result = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${input.auctionId} FOR UPDATE`;
        const a = rows[0];
        if (!a || a.status !== "LIVE") throw new HttpError(409, "Auction is not live");
        if (a.currentPlayerId !== input.playerId) {
          throw new HttpError(409, "This player is no longer active");
        }
        if (!a.deadline || new Date(a.deadline).getTime() <= Date.now()) {
          throw new HttpError(409, "Bidding has closed");
        }

        const team = await tx.team.findFirst({
          where: { id: input.teamId, auctionId: input.auctionId },
        });
        if (!team) throw new HttpError(404, "Team not found");

        const player = await tx.player.findFirst({
          where: { id: input.playerId, auctionId: input.auctionId, status: "LIVE" },
        });
        if (!player) throw new HttpError(409, "Player is not available");
        if (a.currentLeaderId === team.id) {
          throw new HttpError(409, "Your team already leads this player");
        }

        const minStep = Number(a.bidIncrement);
        let requestedStep = minStep;
        if (input.increment !== undefined) {
          if (
            !Number.isInteger(input.increment) ||
            input.increment < minStep ||
            input.increment % minStep !== 0
          ) {
            throw new HttpError(
              400,
              `Invalid bid increment. Must be a positive multiple of ${minStep}.`
            );
          }
          requestedStep = input.increment;
        }

        const amount =
          a.currentBid === null
            ? Number(player.basePrice) + (requestedStep > minStep ? requestedStep - minStep : 0)
            : Number(a.currentBid) + requestedStep;

        const currentCount = await tx.purchase.count({ where: { teamId: team.id } });
        if (currentCount >= Number(a.squadLimit)) {
          throw new HttpError(409, "Your squad is full");
        }
        if (team.purse < amount) {
          throw new HttpError(409, "Insufficient purse");
        }

        // Minimum remaining purse reservation so team can still legally reach minPlayers.
        const neededAfterWin = Math.max(0, Number(a.minPlayers) - (currentCount + 1));
        if (neededAfterWin > 0) {
          const minReservePerSlot = await computeMinReservePerSlot(
            tx,
            input.auctionId,
            input.playerId
          );
          const reserveRequired = neededAfterWin * minReservePerSlot;
          if (team.purse - amount < reserveRequired) {
            throw new HttpError(
              409,
              `Bid exceeds max allowed (${Math.max(0, team.purse - reserveRequired)} CR). You must reserve ${reserveRequired} CR for ${neededAfterWin} remaining minimum squad slot(s).`
            );
          }
        }

        const now = new Date();
        const deadline = new Date(a.deadline);
        const nextDeadline =
          deadline.getTime() - now.getTime() <= Number(a.lateBidWindow) * 1000
            ? new Date(now.getTime() + Number(a.lateBidExtension) * 1000)
            : deadline;

        const bid = await tx.bid.create({
          data: {
            auctionId: input.auctionId,
            playerId: input.playerId,
            teamId: team.id,
            amount,
          },
          include: {
            team: { select: { id: true, name: true, shortName: true } },
          },
        });

        const auction = await tx.auction.update({
          where: { id: input.auctionId },
          data: {
            currentBid: amount,
            currentLeaderId: team.id,
            deadline: nextDeadline,
            version: { increment: 1 },
          },
        });

        await tx.auctionEvent.create({
          data: {
            auctionId: input.auctionId,
            type: "BID_PLACED",
            payload: { bidId: bid.id, playerId: input.playerId, teamId: team.id, amount },
          },
        });

        return {
          bid,
          auction,
          team: { id: team.id, name: team.name, shortName: team.shortName, purse: team.purse },
        };
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  const serverTime = new Date().toISOString();
  io.to(`auction:${input.auctionId}`).emit("auction:bid", {
    bid: result.bid,
    currentBid: result.auction.currentBid,
    leader: result.team,
    deadline: result.auction.deadline,
    version: result.auction.version,
    serverTime,
  });

  return { ...result, serverTime };
}

export async function getAuctionSnapshot(id: string) {
  const a = await prisma.auction.findUnique({
    where: { id },
    include: {
      teams: {
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          shortName: true,
          logoUrl: true,
          purse: true,
          users: {
            where: { role: "CAPTAIN" },
            select: { id: true, name: true },
          },
          _count: { select: { purchases: true } },
        },
      },
      players: {
        where: { status: { in: ["PENDING", "LIVE"] } },
        orderBy: { createdAt: "asc" },
      },
      events: {
        where: { type: "BID_PLACED" },
        orderBy: { createdAt: "desc" },
        take: 10,
      },
    },
  });

  if (!a) throw new HttpError(404, "Auction not found");

  const [currentPlayer, leader, totalPlayers, soldCount, unsoldCount, pendingCount, recentBids] =
    await Promise.all([
      a.currentPlayerId ? prisma.player.findUnique({ where: { id: a.currentPlayerId } }) : null,
      a.currentLeaderId
        ? prisma.team.findUnique({
            where: { id: a.currentLeaderId },
            select: { id: true, name: true, shortName: true, _count: { select: { purchases: true } } },
          })
        : null,
      prisma.player.count({ where: { auctionId: id } }),
      prisma.player.count({ where: { auctionId: id, status: "SOLD" } }),
      prisma.player.count({ where: { auctionId: id, status: "UNSOLD" } }),
      prisma.player.count({ where: { auctionId: id, status: "PENDING" } }),
      a.currentPlayerId
        ? prisma.bid.findMany({
            where: { auctionId: id, playerId: a.currentPlayerId },
            orderBy: { createdAt: "desc" },
            take: 15,
            include: { team: { select: { id: true, name: true, shortName: true } } },
          })
        : prisma.bid.findMany({
            where: { auctionId: id },
            orderBy: { createdAt: "desc" },
            take: 10,
            include: { team: { select: { id: true, name: true, shortName: true } } },
          }),
    ]);

  const lotNumber = soldCount + unsoldCount + (currentPlayer ? 1 : 0);

  return {
    ...a,
    serverTime: new Date().toISOString(),
    currentPlayer,
    leader,
    recentBids,
    stats: {
      totalPlayers,
      soldCount,
      unsoldCount,
      pendingCount,
      lotNumber,
    },
  };
}

export async function settlePlayer(
  io: Server,
  auctionId: string,
  playerId: string,
  force = false
) {
  const outcome = await withSerializableRetry(() =>
    prisma.$transaction(
      async (tx) => {
        const rows = await tx.$queryRaw<any[]>`SELECT * FROM "Auction" WHERE id=${auctionId} FOR UPDATE`;
        const a = rows[0];
        if (!a || a.currentPlayerId !== playerId) return null;
        if (!force && a.status !== "LIVE") return null;
        if (!force && (!a.deadline || new Date(a.deadline).getTime() > Date.now())) return null;

        let result: any;
        if (a.currentLeaderId && a.currentBid !== null) {
          const existingPurchase = await tx.purchase.findUnique({ where: { playerId } });
          if (existingPurchase) return null;

          await tx.purchase.create({
            data: { playerId, teamId: a.currentLeaderId, amount: a.currentBid },
          });
          const winningTeam = await tx.team.update({
            where: { id: a.currentLeaderId },
            data: { purse: { decrement: a.currentBid } },
            select: { id: true, name: true, shortName: true },
          });
          const soldPlayer = await tx.player.update({
            where: { id: playerId },
            data: { status: "SOLD" },
            select: { id: true, name: true },
          });
          await tx.auctionEvent.create({
            data: {
              auctionId,
              type: "PLAYER_SOLD",
              payload: { playerId, teamId: a.currentLeaderId, amount: a.currentBid },
            },
          });
          result = {
            status: "SOLD",
            playerId,
            playerName: soldPlayer.name,
            teamId: winningTeam.id,
            teamName: winningTeam.name,
            teamShortName: winningTeam.shortName,
            amount: a.currentBid,
          };
        } else {
          const unsoldPlayer = await tx.player.update({
            where: { id: playerId },
            data: { status: "UNSOLD" },
            select: { id: true, name: true },
          });
          await tx.auctionEvent.create({
            data: { auctionId, type: "PLAYER_UNSOLD", payload: { playerId } },
          });
          result = { status: "UNSOLD", playerId, playerName: unsoldPlayer.name };
        }

        await tx.auction.update({
          where: { id: auctionId },
          data: {
            currentPlayerId: null,
            currentBid: null,
            currentLeaderId: null,
            deadline: null,
            pausedRemainingMs: null,
            version: { increment: 1 },
          },
        });
        return result;
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable }
    )
  );

  if (outcome) {
    io.to(`auction:${auctionId}`).emit("auction:closed", {
      ...outcome,
      serverTime: new Date().toISOString(),
    });
  }
  return outcome;
}
