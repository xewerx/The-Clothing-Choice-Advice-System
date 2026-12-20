/**
 * FR08 - priority points for ratings, with NFR12 anti-farming rules:
 *  - daily cap of points per Advisor
 *  - cap of points earned from one author's queries per day (coordinated farming)
 *  - minimum interval between rewarded ratings (scripted rating)
 * Ratings that break the rules are still saved; they simply earn no points.
 */
import type { Prisma } from "@prisma/client";
import { config } from "../lib/config.js";

export async function awardRatingPoints(
  tx: Prisma.TransactionClient,
  advisorId: string,
  queryAuthorId: string,
  withComment: boolean,
): Promise<number> {
  const cfg = config().points;
  const dayAgo = new Date(Date.now() - 24 * 3600_000);

  const [today, fromAuthor, last] = await Promise.all([
    tx.pointsEntry.aggregate({ where: { userId: advisorId, createdAt: { gte: dayAgo } }, _sum: { amount: true } }),
    tx.pointsEntry.aggregate({
      where: { userId: advisorId, sourceUserId: queryAuthorId, createdAt: { gte: dayAgo } },
      _sum: { amount: true },
    }),
    // call BEFORE the new recommendation is stored: `last` is the previous rating of this Advisor
    tx.recommendation.findFirst({ where: { advisorId }, orderBy: { createdAt: "desc" }, select: { createdAt: true } }),
  ]);

  if (last && Date.now() - last.createdAt.getTime() < cfg.minSecondsBetweenRatings * 1000) return 0;

  let amount = cfg.perRating + (withComment ? cfg.bonusForComment : 0);
  amount = Math.min(amount, cfg.dailyCap - (today._sum.amount ?? 0), cfg.maxPerAuthorPerDay - (fromAuthor._sum.amount ?? 0));
  if (amount <= 0) return 0;

  await tx.pointsEntry.create({ data: { userId: advisorId, amount, reason: "rating", sourceUserId: queryAuthorId } });
  await tx.user.update({ where: { id: advisorId }, data: { priorityPoints: { increment: amount } } });
  return amount;
}
