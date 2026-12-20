/** Profile: FR02 (languages, availability), FR08 (points balance), NFR11 (GDPR account deletion). */
import fs from "node:fs/promises";
import path from "node:path";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { AUTH_COOKIE, requireAuth } from "../lib/auth.js";
import { env } from "../lib/config.js";
import { prisma } from "../lib/db.js";
import { HttpError } from "../lib/http.js";
import { isOnline, notifyFeedsChanged } from "../services/realtime.js";
import { countrySchema, languagesSchema, meDto } from "../lib/dto.js";

export const meRouter = Router();
meRouter.use(requireAuth);

async function currentUser(id: string) {
  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) throw new HttpError(401, "unauthorized");
  return user;
}

meRouter.get("/", async (req, res) => {
  res.json(meDto(await currentUser(req.userId!)));
});

const UpdateSchema = z.object({
  username: z.string().trim().min(2).max(40).optional(),
  country: countrySchema.optional(),
  languages: languagesSchema.optional(),
});

meRouter.patch("/", async (req, res) => {
  const data = UpdateSchema.parse(req.body);
  const user = await prisma.user.update({ where: { id: req.userId! }, data });
  if (user.available && data.languages) await notifyFeedsChanged(user.id);
  res.json(meDto(user));
});

meRouter.put("/availability", async (req, res) => {
  const { available } = z.object({ available: z.boolean() }).parse(req.body);
  const user = await prisma.user.update({ where: { id: req.userId! }, data: { available } });
  if (isOnline(user.id)) await notifyFeedsChanged(user.id); // language coverage changed (FR04 fallback)
  res.json(meDto(user));
});

meRouter.get("/points", async (req, res) => {
  const user = await currentUser(req.userId!);
  const history = await prisma.pointsEntry.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 20,
    select: { amount: true, reason: true, createdAt: true },
  });
  res.json({ balance: user.priorityPoints, history });
});

/** NFR11 - delete the account with all personal data and uploaded photos. */
meRouter.delete("/", async (req, res) => {
  const { password } = z.object({ password: z.string() }).parse(req.body ?? {});
  const user = await currentUser(req.userId!);
  if (!(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(403, "invalid_password");

  const photos = await prisma.query.findMany({ where: { authorId: user.id }, select: { photoPath: true } });
  await prisma.user.delete({ where: { id: user.id } }); // cascades to queries, ratings, reports, points
  await Promise.all(photos.map((p) => fs.rm(path.join(env.uploadsDir, p.photoPath), { force: true })));
  res.clearCookie(AUTH_COOKIE, { path: "/" });
  res.status(204).end();
});
