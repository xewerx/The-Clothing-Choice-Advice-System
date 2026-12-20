/**
 * FR03 send query, FR04/FR05 Advisor feed and rating, FR06 recommendations & stats,
 * NFR13 reporting of comments.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { requireAuth } from "../lib/auth.js";
import { banned, config, env } from "../lib/config.js";
import { prisma } from "../lib/db.js";
import { HttpError } from "../lib/http.js";
import { queryLimiter, ratingLimiter, reportLimiter } from "../lib/rateLimit.js";
import { ANY_LANGUAGE, type AdvisorCtx, buildCoverage, eligibility, rankFeed, visibleUntil } from "../services/matching.js";
import { isCommentAllowed } from "../services/moderation.js";
import { awardRatingPoints } from "../services/points.js";
import { emitQueryUpdate, feedItemDto, loadOwnerQuery, ownerQueryDto } from "../services/queryView.js";
import { availableAdvisors, emitToUser, notifyFeedsChanged } from "../services/realtime.js";

export const queriesRouter = Router();
queriesRouter.use(requireAuth);

const EXT: Record<string, string> = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "image/gif": ".gif" };

fs.mkdirSync(env.uploadsDir, { recursive: true });
const upload = multer({
  storage: multer.diskStorage({
    destination: env.uploadsDir,
    filename: (_req, file, cb) => cb(null, `${crypto.randomUUID()}${EXT[file.mimetype]}`),
  }),
  limits: { fileSize: 8 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) =>
    EXT[file.mimetype] ? cb(null, true) : cb(new HttpError(415, "unsupported_image_type")),
});

async function getUser(id: string) {
  const u = await prisma.user.findUnique({ where: { id } });
  if (!u) throw new HttpError(401, "unauthorized");
  return u;
}

// ---------------------------------------------------------------- FR03: send a query
const CreateQuerySchema = z.object({
  description: z
    .string()
    .trim()
    .optional()
    .transform((s) => (s ? s : null))
    .refine((s) => !s || s.length <= config().descriptionMaxLength, "description too long"),
  language: z.string(),
  answerType: z.enum(["STARS", "LIKE"]).default("STARS"),
  waitingMinutes: z.coerce
    .number()
    .int()
    .refine((m) => config().waitingTimesMinutes.includes(m), "unsupported waiting time"),
});

queriesRouter.post("/queries", queryLimiter, upload.single("photo"), async (req, res) => {
  const file = req.file;
  try {
    if (!file) throw new HttpError(400, "photo_required");
    const data = CreateQuerySchema.parse(req.body);
    const author = await getUser(req.userId!);
    if (data.language !== ANY_LANGUAGE && !author.languages.includes(data.language))
      throw new HttpError(400, "language_not_known", "Query language must be one of your languages or 'any'");

    const now = new Date();
    const query = await prisma.query.create({
      data: {
        authorId: author.id,
        photoPath: file.filename,
        description: data.description,
        language: data.language,
        answerType: data.answerType,
        waitingMinutes: data.waitingMinutes,
        priority: author.priorityPoints,
        createdAt: now,
        deadlineAt: new Date(now.getTime() + data.waitingMinutes * 60_000),
      },
      include: { recommendations: true, aiEvaluations: true },
    });
    await deliverQuery(query.id);
    res.status(201).json(ownerQueryDto(query));
  } catch (err) {
    if (file) fs.rm(file.path, { force: true }, () => {});
    throw err;
  }
});

/** FR04 - push the new query to the eligible available Advisors (they reload their feed). */
async function deliverQuery(queryId: string) {
  const q = await prisma.query.findUniqueOrThrow({ where: { id: queryId }, include: { author: true } });
  const advisors = await availableAdvisors();
  const coverage = buildCoverage(advisors);
  const ctx = { ...q, authorCountry: q.author.country };
  for (const a of advisors) if (eligibility(ctx, a, coverage)) emitToUser(a.id, "feed:changed", { queryId });
}

// ---------------------------------------------------------------- Customer: own queries
queriesRouter.get("/queries/mine", async (req, res) => {
  const queries = await prisma.query.findMany({
    where: { authorId: req.userId! },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { recommendations: true, aiEvaluations: true },
  });
  res.json(queries.map(ownerQueryDto));
});

queriesRouter.get("/queries/:id", async (req, res) => {
  const q = await loadOwnerQuery(String(req.params.id));
  if (!q || q.authorId !== req.userId) throw new HttpError(404, "not_found");
  res.json(ownerQueryDto(q));
});

queriesRouter.delete("/queries/:id", async (req, res) => {
  const q = await prisma.query.findUnique({ where: { id: String(req.params.id) } });
  if (!q || q.authorId !== req.userId) throw new HttpError(404, "not_found");
  await prisma.query.delete({ where: { id: q.id } });
  fs.rm(path.join(env.uploadsDir, q.photoPath), { force: true }, () => {});
  await notifyFeedsChanged(req.userId);
  res.status(204).end();
});

// ---------------------------------------------------------------- FR05: Advisor feed
async function advisorFeed(advisor: AdvisorCtx) {
  const cfg = config();
  const maxWindowMs = (cfg.feed.baseWindowMinutes + cfg.feed.maxBonusMinutes) * 60_000;
  const candidates = await prisma.query.findMany({
    where: {
      authorId: { not: advisor.id }, // own queries never shown (FR04)
      createdAt: { gte: new Date(Date.now() - maxWindowMs) },
      recommendations: { none: { advisorId: advisor.id } }, // already rated -> gone
    },
    include: { author: { select: { country: true } } },
    orderBy: { createdAt: "desc" },
    take: 500,
  });
  const coverage = buildCoverage(await availableAdvisors());
  return rankFeed(
    candidates.map((c) => ({ ...c, authorCountry: c.author.country })),
    advisor,
    coverage,
    cfg,
  );
}

queriesRouter.get("/feed", async (req, res) => {
  const me = await getUser(req.userId!);
  // FR02: an unavailable Advisor receives no queries
  if (!me.available) return void res.json({ available: false, items: [] });
  const ranked = await advisorFeed(me);
  res.json({ available: true, items: ranked.map((r) => feedItemDto(r.query, r.eligibility)) });
});

// ---------------------------------------------------------------- FR05: rate a query
const RateSchema = z.object({
  rating: z.number().int().nullable().optional(),
  comment: z
    .string()
    .trim()
    .nullable()
    .optional()
    .transform((s) => (s ? s : null)),
});

queriesRouter.post("/queries/:id/recommendations", ratingLimiter, async (req, res) => {
  const body = RateSchema.parse(req.body);
  const rating = body.rating ?? null;
  const comment = body.comment;
  const me = await getUser(req.userId!);
  if (!me.available) throw new HttpError(403, "advisor_unavailable");

  const q = await prisma.query.findUnique({ where: { id: String(req.params.id) }, include: { author: true } });
  if (!q) throw new HttpError(404, "not_found");
  if (q.authorId === me.id) throw new HttpError(403, "own_query");
  if (visibleUntil(q, config()) < new Date()) throw new HttpError(410, "query_expired");
  const coverage = buildCoverage(await availableAdvisors());
  if (!eligibility({ ...q, authorCountry: q.author.country }, me, coverage)) throw new HttpError(403, "not_eligible");

  // rating and/or comment, at least one
  if (rating === null && !comment) throw new HttpError(400, "rating_or_comment_required");
  if (rating !== null) {
    const ok = q.answerType === "STARS" ? rating >= 1 && rating <= 5 : rating === 0 || rating === 1;
    if (!ok) throw new HttpError(400, "invalid_rating");
  }
  if (comment) {
    if (q.language === ANY_LANGUAGE) throw new HttpError(400, "comment_not_allowed"); // rating only for "any"
    if (comment.length > config().commentMaxLength) throw new HttpError(400, "comment_too_long");
    if (!isCommentAllowed(comment, banned())) throw new HttpError(422, "comment_rejected"); // NFR13
  }

  const existing = await prisma.recommendation.findUnique({
    where: { queryId_advisorId: { queryId: q.id, advisorId: me.id } },
  });
  if (existing) throw new HttpError(409, "already_rated");

  const points = await prisma.$transaction(async (tx) => {
    const awarded = await awardRatingPoints(tx, me.id, q.authorId, Boolean(comment)); // FR08
    await tx.recommendation.create({ data: { queryId: q.id, advisorId: me.id, rating, comment } });
    if (q.status === "WAITING") await tx.query.updateMany({ where: { id: q.id, status: "WAITING" }, data: { status: "ANSWERED" } });
    return awarded;
  });

  await emitQueryUpdate(q.id); // FR06 live statistics
  const updated = await getUser(me.id);
  res.status(201).json({ pointsAwarded: points, priorityPoints: updated.priorityPoints });
});

// ---------------------------------------------------------------- NFR13: report a comment
queriesRouter.post("/recommendations/:id/report", reportLimiter, async (req, res) => {
  const rec = await prisma.recommendation.findUnique({ where: { id: String(req.params.id) }, include: { query: true } });
  // only the Customer who received the recommendation can report it
  if (!rec || rec.query.authorId !== req.userId) throw new HttpError(404, "not_found");
  await prisma.report.upsert({
    where: { recommendationId_reporterId: { recommendationId: rec.id, reporterId: req.userId! } },
    create: { recommendationId: rec.id, reporterId: req.userId! },
    update: {},
  });
  // Only the receiving Customer can see the comment, so their report hides it at once.
  // Reports are stored for later review by moderators.
  await prisma.recommendation.update({ where: { id: rec.id }, data: { hidden: true } });
  await emitQueryUpdate(rec.queryId);
  res.status(204).end();
});

// ---------------------------------------------------------------- photos (authenticated)
queriesRouter.get("/photos/:file", async (req, res) => {
  const name = path.basename(String(req.params.file));
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp|gif)$/.test(name)) throw new HttpError(404, "not_found");
  const q = await prisma.query.findFirst({ where: { photoPath: name }, select: { authorId: true } });
  if (!q) throw new HttpError(404, "not_found");
  res.setHeader("Cache-Control", "private, max-age=86400");
  res.sendFile(path.join(env.uploadsDir, name));
});
