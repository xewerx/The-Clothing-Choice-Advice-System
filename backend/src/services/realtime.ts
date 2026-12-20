/**
 * Realtime layer (Socket.IO): presence of logged-in users, live feed updates (FR05)
 * and live statistics for Customers (FR06).
 *
 * "Available Advisor" (FR02) = connected (logged in, app open) AND availability switched on.
 * Presence is kept in memory; for horizontal scaling (NFR16) plug in the Socket.IO Redis adapter
 * and move presence to Redis.
 */
import type { Server as HttpServer } from "node:http";
import { Server } from "socket.io";
import { AUTH_COOKIE, parseCookieHeader, verifyToken } from "../lib/auth.js";
import { prisma } from "../lib/db.js";
import type { AvailableAdvisor } from "./matching.js";

let io: Server | null = null;
const connections = new Map<string, number>(); // userId -> open sockets

export function initRealtime(server: HttpServer) {
  io = new Server(server, { path: "/socket.io", cors: { origin: true, credentials: true } });

  io.use((socket, next) => {
    const token =
      (socket.handshake.auth?.token as string | undefined) ??
      parseCookieHeader(socket.handshake.headers.cookie)[AUTH_COOKIE];
    const userId = token ? verifyToken(token) : null;
    if (!userId) return next(new Error("unauthorized"));
    socket.data.userId = userId;
    next();
  });

  io.on("connection", (socket) => {
    const userId = socket.data.userId as string;
    socket.join(userRoom(userId));
    const before = connections.get(userId) ?? 0;
    connections.set(userId, before + 1);
    if (before === 0) void onPresenceChanged(userId);

    socket.on("disconnect", () => {
      const n = (connections.get(userId) ?? 1) - 1;
      if (n <= 0) {
        connections.delete(userId);
        void onPresenceChanged(userId);
      } else connections.set(userId, n);
    });
  });
}

const userRoom = (id: string) => `user:${id}`;

export function isOnline(userId: string) {
  return connections.has(userId);
}

export async function availableAdvisors(): Promise<(AvailableAdvisor & { country: string })[]> {
  const ids = [...connections.keys()];
  if (!ids.length) return [];
  return prisma.user.findMany({
    where: { id: { in: ids }, available: true },
    select: { id: true, languages: true, country: true },
  });
}

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(userRoom(userId)).emit(event, payload);
}

/** Ask every available Advisor's client to reload its feed (cheap; eligibility is computed server-side). */
export async function notifyFeedsChanged(except?: string) {
  const advisors = await availableAdvisors();
  for (const a of advisors) if (a.id !== except) emitToUser(a.id, "feed:changed", {});
}

/** Coverage of languages (and therefore the FR04 fallback) changes whenever an available Advisor comes or goes. */
async function onPresenceChanged(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { available: true } });
  if (user?.available) await notifyFeedsChanged(userId);
}
