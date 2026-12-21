-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AuctionEventType" ADD VALUE 'AUCTION_COMPLETED';
ALTER TYPE "AuctionEventType" ADD VALUE 'AUCTION_RESET';
ALTER TYPE "AuctionEventType" ADD VALUE 'SALE_REVERSED';
ALTER TYPE "AuctionEventType" ADD VALUE 'PLAYER_REQUEUED';
ALTER TYPE "AuctionEventType" ADD VALUE 'PLAYERS_IMPORTED';
