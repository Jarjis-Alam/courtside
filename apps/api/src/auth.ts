import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "./auction";

export type AuthUser = {
  userId: string;
  role: "ADMIN" | "CAPTAIN";
  teamId: string | null;
};

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

const INSECURE_DEFAULTS = new Set([
  "development-only-change-me",
  "replace-with-a-long-random-secret",
  "changeme",
  "secret",
]);

function readJwtSecret(): string {
  const value = (process.env.JWT_SECRET || "").trim();
  if (!value) {
    throw new Error("JWT_SECRET environment variable is required.");
  }
  if (INSECURE_DEFAULTS.has(value.toLowerCase())) {
    throw new Error("JWT_SECRET is set to an insecure placeholder value. Generate a strong random secret.");
  }
  if (process.env.NODE_ENV === "production" && value.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters long in production.");
  }
  return value;
}

let cachedSecret: string | null = null;

export function assertJwtSecret(): void {
  cachedSecret = readJwtSecret();
}

function getSecret(): string {
  if (!cachedSecret) {
    cachedSecret = readJwtSecret();
  }
  return cachedSecret;
}

export const signToken = (u: AuthUser) =>
  jwt.sign(u, getSecret(), { expiresIn: "12h" });

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !/^Bearer\s+/i.test(authHeader)) {
    return res.status(401).json({ error: "Authentication required" });
  }
  const token = authHeader.replace(/^Bearer\s+/i, "").trim();
  if (!token) {
    return res.status(401).json({ error: "Authentication required" });
  }

  let payload: AuthUser;
  try {
    payload = jwt.verify(token, getSecret()) as AuthUser;
  } catch {
    return res.status(401).json({ error: "Invalid or expired session" });
  }

  if (!payload?.userId) {
    return res.status(401).json({ error: "Invalid session token" });
  }

  try {
    // Re-validate authoritative role and team assignment against PostgreSQL.
    const dbUser = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, role: true, teamId: true },
    });
    if (!dbUser) {
      return res.status(401).json({ error: "Account no longer exists" });
    }
    req.user = {
      userId: dbUser.id,
      role: dbUser.role,
      teamId: dbUser.teamId,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.user?.role !== "ADMIN") {
    return res.status(403).json({ error: "Admin access required" });
  }
  return next();
}
