/** DTOs sent to clients. Advisors are always anonymous (FR06). */
import type { AiEvaluation, Query, Recommendation } from "@prisma/client";
import { prisma } from "../lib/db.js";
import { ANY_LANGUAGE, type Eligibility } from "./matching.js";
import { emitToUser } from "./realtime.js";
import { computeStats } from "./stats.js";

export const photoUrl = (photoPath: string) => `/api/photos/${photoPath}`;

export function ownerQueryDto(q: Query & { recommendations: Recommendation[]; aiEvaluations: AiEvaluation[] }) {
  return {
    id: q.id,
    photoUrl: photoUrl(q.photoPath),
    description: q.description,
    language: q.language,
    answerType: q.answerType,
    waitingMinutes: q.waitingMinutes,
    status: q.status,
    createdAt: q.createdAt,
    deadlineAt: q.deadlineAt,
    stats: computeStats(q.answerType, q.recommendations),
    recommendations: q.recommendations
      .filter((r) => !r.hidden)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((r) => ({ id: r.id, rating: r.rating, comment: r.comment, createdAt: r.createdAt })),
    aiEvaluations: q.aiEvaluations.map((e) => ({
      id: e.id,
      rating: e.rating,
      advice: e.advice,
      isAi: true,
      createdAt: e.createdAt,
    })),
  };
}

export function feedItemDto(q: Query, elig: Exclude<Eligibility, null>) {
  return {
    id: q.id,
    photoUrl: photoUrl(q.photoPath),
    description: q.description,
    language: q.language,
    answerType: q.answerType,
    createdAt: q.createdAt,
    commentAllowed: q.language !== ANY_LANGUAGE,
    match: elig, // "language" | "any" | "fallback"
  };
}

export async function loadOwnerQuery(id: string) {
  return prisma.query.findUnique({ where: { id }, include: { recommendations: true, aiEvaluations: true } });
}

/** Push the fresh query (with live stats) to its author's open clients. */
export async function emitQueryUpdate(id: string) {
  const q = await loadOwnerQuery(id);
  if (q) emitToUser(q.authorId, "query:updated", ownerQueryDto(q));
}
