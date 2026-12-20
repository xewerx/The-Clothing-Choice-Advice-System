/**
 * FR04 / FR05 - pure query-routing logic (no I/O, unit tested).
 *
 *  - language "any": every available Advisor may see the query
 *  - otherwise: Advisors who know the query language
 *  - fallback: if no *available* Advisor (other than the author) knows the language,
 *    the query goes to available Advisors speaking other languages
 *  - own queries are never shown to the author
 *  - ordering: language match, same country as the author, author's priority (FR08), then time
 */
import type { AppConfig } from "../lib/config.js";

export const ANY_LANGUAGE = "any";

export interface AdvisorCtx {
  id: string;
  country: string;
  languages: string[];
}

export interface QueryCtx {
  id: string;
  authorId: string;
  authorCountry: string;
  language: string;
  priority: number;
  createdAt: Date;
}

export interface AvailableAdvisor {
  id: string;
  languages: string[];
}

/** language -> ids of available Advisors who know it */
export type LanguageCoverage = Map<string, Set<string>>;

export function buildCoverage(available: AvailableAdvisor[]): LanguageCoverage {
  const coverage: LanguageCoverage = new Map();
  for (const a of available) {
    for (const lang of a.languages) {
      if (!coverage.has(lang)) coverage.set(lang, new Set());
      coverage.get(lang)!.add(a.id);
    }
  }
  return coverage;
}

/** True when some available Advisor other than the author knows the language. */
export function languageCovered(coverage: LanguageCoverage, language: string, authorId: string): boolean {
  const ids = coverage.get(language);
  if (!ids) return false;
  for (const id of ids) if (id !== authorId) return true;
  return false;
}

export type Eligibility = "language" | "any" | "fallback" | null;

export function eligibility(query: QueryCtx, advisor: AdvisorCtx, coverage: LanguageCoverage): Eligibility {
  if (query.authorId === advisor.id) return null;
  if (query.language === ANY_LANGUAGE) return "any";
  if (advisor.languages.includes(query.language)) return "language";
  return languageCovered(coverage, query.language, query.authorId) ? null : "fallback";
}

export function score(query: QueryCtx, advisor: AdvisorCtx, elig: Exclude<Eligibility, null>, cfg: AppConfig): number {
  const w = cfg.matchingWeights;
  let s = 0;
  if (elig === "language" || (elig === "any" && advisor.languages.length > 0)) s += w.languageMatch;
  if (query.authorCountry === advisor.country) s += w.sameCountry;
  s += Math.min(w.maxPriorityBonus, Math.max(0, query.priority) * w.authorPriorityPoint);
  return s;
}

/** Feed visibility window grows with the author's priority, so their queries are shown "more often" (FR08). */
export function visibleUntil(query: Pick<QueryCtx, "createdAt" | "priority">, cfg: AppConfig): Date {
  const f = cfg.feed;
  const bonus = Math.min(f.maxBonusMinutes, Math.max(0, query.priority) * f.bonusMinutesPerPriorityPoint);
  return new Date(query.createdAt.getTime() + (f.baseWindowMinutes + bonus) * 60_000);
}

export interface RankedQuery<Q extends QueryCtx> {
  query: Q;
  eligibility: Exclude<Eligibility, null>;
  score: number;
}

export function rankFeed<Q extends QueryCtx>(
  queries: Q[],
  advisor: AdvisorCtx,
  coverage: LanguageCoverage,
  cfg: AppConfig,
  now = new Date(),
): RankedQuery<Q>[] {
  const ranked: RankedQuery<Q>[] = [];
  for (const q of queries) {
    if (visibleUntil(q, cfg) < now) continue;
    const e = eligibility(q, advisor, coverage);
    if (!e) continue;
    ranked.push({ query: q, eligibility: e, score: score(q, advisor, e, cfg) });
  }
  ranked.sort((a, b) => b.score - a.score || b.query.createdAt.getTime() - a.query.createdAt.getTime());
  return ranked.slice(0, cfg.feed.maxItems);
}
