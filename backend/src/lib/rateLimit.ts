/** NFR12 - request rate limiting (brute force on login, scripted rating / spamming). */
import type { Request } from "express";
import { ipKeyGenerator, rateLimit } from "express-rate-limit";

const keyByUserOrIp = (req: Request) => req.userId ?? ipKeyGenerator(req.ip ?? "unknown");

export const authLimiter = rateLimit({ windowMs: 15 * 60_000, limit: 30, standardHeaders: "draft-8", legacyHeaders: false });

export const apiLimiter = rateLimit({ windowMs: 60_000, limit: 300, standardHeaders: "draft-8", legacyHeaders: false });

export const ratingLimiter = rateLimit({
  windowMs: 60_000,
  limit: 15,
  keyGenerator: keyByUserOrIp,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "too_many_ratings" },
});

export const queryLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 30,
  keyGenerator: keyByUserOrIp,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "too_many_queries" },
});

export const reportLimiter = rateLimit({
  windowMs: 60 * 60_000,
  limit: 30,
  keyGenerator: keyByUserOrIp,
  standardHeaders: "draft-8",
  legacyHeaders: false,
});
