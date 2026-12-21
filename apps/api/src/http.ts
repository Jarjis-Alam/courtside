import { Request, Response, NextFunction, RequestHandler } from "express";
import { HttpError } from "./auction";

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<any>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function errorMiddleware(
  err: any,
  _req: Request,
  res: Response,
  _next: NextFunction
) {
  if (res.headersSent) {
    return;
  }

  if (err instanceof HttpError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  // Malformed JSON payload from express.json()
  if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && "body" in err)) {
    return res.status(400).json({ error: "Invalid JSON payload" });
  }

  // Payload too large
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Request payload too large" });
  }

  // Prisma known errors
  if (err?.code === "P2002") {
    return res.status(409).json({ error: "A record with that unique value already exists" });
  }
  if (err?.code === "P2025") {
    return res.status(404).json({ error: "Record not found" });
  }
  if (err?.code === "P2034") {
    return res.status(409).json({ error: "Concurrent update conflict. Please try again." });
  }
  if (
    err?.name === "PrismaClientInitializationError" ||
    err?.code === "P1001" ||
    err?.code === "P1002"
  ) {
    console.error("Database connectivity error:", err.message);
    return res.status(503).json({ error: "Database temporarily unavailable" });
  }

  console.error("Unhandled API error:", err);
  return res.status(500).json({ error: "Internal server error" });
}
