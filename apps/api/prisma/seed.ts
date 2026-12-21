import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const hash = await bcrypt.hash("CourtsideDemo!2026", 12);
  const a = await prisma.auction.upsert({
    where: { id: "courtside-demo-auction" },
    update: {},
    create: {
      id: "courtside-demo-auction",
      name: "COURTSIDE College Basketball Auction",
      startingPurse: 10000,
      squadLimit: 8,
      minPlayers: 5,
      bidIncrement: 100,
    },
  });

  const teams = [
    ["Downtown Dunkers", "DUNK"],
    ["Rim Rattlers", "RIM"],
    ["Full Court Press", "FCP"],
  ] as const;

  for (let i = 0; i < teams.length; i++) {
    const t = await prisma.team.upsert({
      where: { auctionId_name: { auctionId: a.id, name: teams[i][0] } },
      update: {},
      create: {
        auctionId: a.id,
        name: teams[i][0],
        shortName: teams[i][1],
        purse: a.startingPurse,
      },
    });
    const email = `captain${i + 1}@courtside.local`;
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: {
        name: `Captain ${i + 1}`,
        email,
        passwordHash: hash,
        role: "CAPTAIN",
        teamId: t.id,
      },
    });
  }

  await prisma.user.upsert({
    where: { email: "admin@courtside.local" },
    update: {},
    create: {
      name: "COURTSIDE Admin",
      email: "admin@courtside.local",
      passwordHash: hash,
      role: "ADMIN",
    },
  });

  const sample = [
    ["Aarav Sen", "PG", 500, 12, 182, "/images/player-1.png"],
    ["Rohan Das", "SG", 600, 7, 188, "/images/player-2.png"],
    ["Kabir Roy", "SF", 700, 23, 193, "/images/player-3.png"],
    ["Ishaan Dutta", "PF", 650, 34, 198, "/images/player-4.png"],
    ["Arjun Bose", "C", 800, 55, 204, "/images/player-5.png"],
    ["Vihaan Paul", "PG", 450, 4, 179, "/images/player-6.png"],
  ] as const;

  for (const [name, position, basePrice, jerseyNo, heightCm, photoUrl] of sample) {
    const id = `demo-${name.toLowerCase().replaceAll(" ", "-")}`;
    await prisma.player.upsert({
      where: { id },
      update: { jerseyNo, heightCm, photoUrl },
      create: {
        id,
        auctionId: a.id,
        name,
        position,
        basePrice,
        jerseyNo,
        heightCm,
        photoUrl,
      },
    });
  }

  console.log("Auction:", a.id);
  console.log("Admin: admin@courtside.local / CourtsideDemo!2026");
  console.log("Captains: captain1..3@courtside.local / CourtsideDemo!2026");
}

main().finally(() => prisma.$disconnect());
