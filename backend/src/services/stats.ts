/** FR06 - live statistics of a query's ratings. */
export interface RatingStats {
  count: number; // number of ratings (human, not hidden)
  average: number | null; // STARS
  likes: number; // LIKE
  dislikes: number; // LIKE
  comments: number;
}

export function computeStats(
  answerType: "STARS" | "LIKE",
  recs: { rating: number | null; comment: string | null; hidden: boolean }[],
): RatingStats {
  const visible = recs.filter((r) => !r.hidden);
  const ratings = visible.map((r) => r.rating).filter((r): r is number => r !== null);
  const comments = visible.filter((r) => r.comment).length;
  if (answerType === "STARS") {
    const avg = ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null;
    return { count: ratings.length, average: avg === null ? null : Math.round(avg * 100) / 100, likes: 0, dislikes: 0, comments };
  }
  const likes = ratings.filter((r) => r === 1).length;
  return { count: ratings.length, average: null, likes, dislikes: ratings.length - likes, comments };
}
