import type { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { env } from "./config.js";
import { HttpError } from "./http.js";

export const AUTH_COOKIE = "ccas_token";
const TOKEN_TTL_SECONDS = 7 * 24 * 3600;

export interface AuthPayload {
  sub: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      userId?: string;
    }
  }
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId } satisfies AuthPayload, env.jwtSecret, { expiresIn: TOKEN_TTL_SECONDS });
}

export function verifyToken(token: string): string | null {
  try {
    const payload = jwt.verify(token, env.jwtSecret) as AuthPayload;
    return payload.sub;
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, token: string) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.cookieSecure,
    maxAge: TOKEN_TTL_SECONDS * 1000,
    path: "/",
  });
}

/** Extracts a token from `Authorization: Bearer` (REST/mobile clients, NFR03) or the httpOnly cookie (web). */
export function tokenFromRequest(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return (req.cookies?.[AUTH_COOKIE] as string | undefined) ?? null;
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const token = tokenFromRequest(req);
  const userId = token ? verifyToken(token) : null;
  if (!userId) return next(new HttpError(401, "unauthorized"));
  req.userId = userId;
  next();
}

export function parseCookieHeader(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    out[part.slice(0, idx).trim()] = decodeURIComponent(part.slice(idx + 1).trim());
  }
  return out;
}
