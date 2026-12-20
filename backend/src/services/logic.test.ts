import { describe, expect, it } from "vitest";
import type { AppConfig } from "../lib/config.js";
import { buildCoverage, eligibility, rankFeed, type QueryCtx } from "./matching.js";
import { isCommentAllowed } from "./moderation.js";
import { computeStats } from "./stats.js";

const cfg = {
  feed: { baseWindowMinutes: 60, bonusMinutesPerPriorityPoint: 1, maxBonusMinutes: 120, maxItems: 50 },
  matchingWeights: { languageMatch: 100, sameCountry: 50, authorPriorityPoint: 1, maxPriorityBonus: 200 },
} as unknown as AppConfig;

const now = new Date("2026-12-20T12:00:00Z");
const q = (over: Partial<QueryCtx>): QueryCtx => ({
  id: "q",
  authorId: "author",
  authorCountry: "PL",
  language: "pl",
  priority: 0,
  createdAt: new Date(now.getTime() - 60_000),
  ...over,
});

const pl = { id: "pl", country: "PL", languages: ["pl"] };
const en = { id: "en", country: "GB", languages: ["en"] };

describe("FR04 routing", () => {
  it("never shows own queries", () => {
    const cov = buildCoverage([pl, en]);
    expect(eligibility(q({ authorId: "pl" }), pl, cov)).toBeNull();
  });

  it("routes by language when an Advisor knowing it is available", () => {
    const cov = buildCoverage([pl, en]);
    expect(eligibility(q({}), pl, cov)).toBe("language");
    expect(eligibility(q({}), en, cov)).toBeNull();
  });

  it("falls back to other languages when nobody available knows the query language", () => {
    const cov = buildCoverage([en]);
    expect(eligibility(q({}), en, cov)).toBe("fallback");
  });

  it("the author alone does not count as coverage", () => {
    const cov = buildCoverage([{ id: "author", languages: ["pl"] }, en]);
    expect(eligibility(q({}), en, cov)).toBe("fallback");
  });

  it("language any goes to everyone", () => {
    const cov = buildCoverage([pl, en]);
    expect(eligibility(q({ language: "any" }), en, cov)).toBe("any");
  });
});

describe("FR05 ordering", () => {
  it("orders by country, then author priority, then time", () => {
    const advisor = { id: "x", country: "PL", languages: ["pl", "en"] };
    const cov = buildCoverage([advisor]);
    const items = [
      q({ id: "old-pl", createdAt: new Date(now.getTime() - 120_000) }),
      q({ id: "new-pl" }),
      q({ id: "gb", authorCountry: "GB", language: "en" }),
      q({ id: "rich-gb", authorCountry: "GB", language: "en", priority: 80 }),
    ];
    expect(rankFeed(items, advisor, cov, cfg, now).map((r) => r.query.id)).toEqual(["rich-gb", "new-pl", "old-pl", "gb"]);
  });

  it("hides queries older than the feed window, longer window for higher priority", () => {
    const advisor = { id: "x", country: "PL", languages: ["pl"] };
    const cov = buildCoverage([advisor]);
    const old = new Date(now.getTime() - 90 * 60_000);
    const ids = rankFeed([q({ id: "a", createdAt: old }), q({ id: "b", createdAt: old, priority: 40 })], advisor, cov, cfg, now).map(
      (r) => r.query.id,
    );
    expect(ids).toEqual(["b"]);
  });
});

describe("FR06 stats", () => {
  it("averages stars and ignores hidden / comment-only", () => {
    const s = computeStats("STARS", [
      { rating: 5, comment: null, hidden: false },
      { rating: 4, comment: "ok", hidden: false },
      { rating: null, comment: "nice", hidden: false },
      { rating: 1, comment: "bad", hidden: true },
    ]);
    expect(s).toMatchObject({ count: 2, average: 4.5, comments: 2 });
  });

  it("counts likes and dislikes", () => {
    const s = computeStats("LIKE", [
      { rating: 1, comment: null, hidden: false },
      { rating: 0, comment: null, hidden: false },
      { rating: 1, comment: null, hidden: false },
    ]);
    expect(s).toMatchObject({ count: 3, likes: 2, dislikes: 1, average: null });
  });
});

describe("NFR13 moderation", () => {
  const words = { stems: ["fuck", "kurw"], phrases: ["kill yourself"] };
  it("accepts normal comments", () => {
    expect(isCommentAllowed("Looks great, maybe darker shoes", words)).toBe(true);
    expect(isCommentAllowed("Świetnie wygląda!", words)).toBe(true);
  });
  it("rejects profanity, obfuscation and harassment", () => {
    expect(isCommentAllowed("what the FUCK", words)).toBe(false);
    expect(isCommentAllowed("f.u.c.k this", words)).toBe(false);
    expect(isCommentAllowed("kurwa", words)).toBe(false);
    expect(isCommentAllowed("just kill yourself", words)).toBe(false);
  });
});
