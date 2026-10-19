import { createHash } from "crypto";
import prisma from "../config/prisma.js";

/** Shared PostgreSQL-backed fixed-window limiter (safe across API processes). */
export const rateLimit = ({ name, limit, windowMs, message, key }) => async (req, res, next) => {
  const now = Date.now();
  const windowStart = new Date(Math.floor(now / windowMs) * windowMs);
  // Hash the selected identity so rate-limit records do not retain raw IPs or user IDs.
  const identity = String(key ? key(req) : req.ip || "unknown");
  const identityHash = createHash("sha256").update(identity).digest("hex");
  const bucketKey = `${name}:${identityHash}`;

  try {
    const [bucket] = await prisma.$queryRaw`
      INSERT INTO "ApiRateLimit" ("bucket_key", "window_start", "hits")
      VALUES (${bucketKey}, ${windowStart}, 1)
      ON CONFLICT ("bucket_key", "window_start")
      DO UPDATE SET "hits" = "ApiRateLimit"."hits" + 1
      RETURNING "hits"
    `;

    const resetAt = windowStart.getTime() + windowMs;
    res.setHeader("RateLimit-Limit", String(limit));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, limit - bucket.hits)));
    res.setHeader("RateLimit-Reset", String(Math.ceil(resetAt / 1000)));

    if (bucket.hits > limit) {
      res.setHeader("Retry-After", String(Math.max(1, Math.ceil((resetAt - now) / 1000))));
      return res.status(429).json({
        success: false,
        message: message || "Too many attempts. Please wait before trying again.",
      });
    }

    return next();
  } catch (error) {
    // Fail closed: bypassing a security limiter when its shared store is down
    // would silently remove protection from every API worker.
    console.error("Rate limit storage error:", error.message);
    return res.status(503).json({ success: false, message: "This action is temporarily unavailable. Please try again shortly." });
  }
};

export const cleanupRateLimits = async () => {
  try {
    const dayAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await Promise.all([
      prisma.apiRateLimit.deleteMany({ where: { windowStart: { lt: dayAgo } } }),
      prisma.captchaChallenge.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
      prisma.platformAccessTicket.deleteMany({ where: { expiresAt: { lt: new Date() } } }),
    ]);
  } catch (error) {
    console.error("Rate limit cleanup error:", error.message);
  }
};
