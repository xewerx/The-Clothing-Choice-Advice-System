import fs from "node:fs";
import path from "node:path";
import { z } from "zod";

/**
 * NFR14 - configuration parameters live in JSON files (config/ directory, mounted
 * as a volume in docker compose). They are reloaded automatically on change.
 */
const AppConfigSchema = z.object({
  waitingTimesMinutes: z.array(z.number().int().positive()).min(1),
  defaultWaitingMinutes: z.number().int().positive(),
  descriptionMaxLength: z.number().int().positive(),
  commentMaxLength: z.number().int().positive(),
  feed: z.object({
    baseWindowMinutes: z.number().nonnegative(),
    bonusMinutesPerPriorityPoint: z.number().nonnegative(),
    maxBonusMinutes: z.number().nonnegative(),
    maxItems: z.number().int().positive(),
  }),
  matchingWeights: z.object({
    languageMatch: z.number(),
    sameCountry: z.number(),
    authorPriorityPoint: z.number(),
    maxPriorityBonus: z.number(),
  }),
  points: z.object({
    perRating: z.number().int().nonnegative(),
    bonusForComment: z.number().int().nonnegative(),
    dailyCap: z.number().int().positive(),
    maxPerAuthorPerDay: z.number().int().positive(),
    minSecondsBetweenRatings: z.number().nonnegative(),
  }),
  ai: z.object({
    evaluationsCount: z.number().int().min(1).max(5),
    sweepIntervalSeconds: z.number().positive(),
  }),
  languages: z.array(z.string().length(2)).min(1),
  countries: z.array(z.string().length(2)).min(1),
});

const BannedWordsSchema = z.object({
  stems: z.array(z.string()),
  phrases: z.array(z.string()),
});

export type AppConfig = z.infer<typeof AppConfigSchema>;
export type BannedWords = z.infer<typeof BannedWordsSchema>;

const CONFIG_DIR = process.env.CONFIG_DIR ?? path.resolve(process.cwd(), "config");
const APP_CONFIG_FILE = path.join(CONFIG_DIR, "app-config.json");
const BANNED_WORDS_FILE = path.join(CONFIG_DIR, "banned-words.json");

function readJson<T>(file: string, schema: z.ZodType<T>): T {
  return schema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
}

let appConfig: AppConfig = readJson(APP_CONFIG_FILE, AppConfigSchema);
let bannedWords: BannedWords = readJson(BANNED_WORDS_FILE, BannedWordsSchema);

function watch<T>(file: string, schema: z.ZodType<T>, apply: (v: T) => void) {
  const watcher = fs.watchFile(file, { interval: 2000 }, () => {
    try {
      apply(readJson(file, schema));
      console.log(`[config] reloaded ${path.basename(file)}`);
    } catch (err) {
      console.error(`[config] invalid ${path.basename(file)}, keeping previous values:`, err);
    }
  });
  watcher.unref(); // don't keep one-off scripts (e.g. the seed CLI) alive
}

watch(APP_CONFIG_FILE, AppConfigSchema, (v) => (appConfig = v));
watch(BANNED_WORDS_FILE, BannedWordsSchema, (v) => (bannedWords = v));

export const config = () => appConfig;
export const banned = () => bannedWords;

export const env = {
  port: Number(process.env.PORT ?? 4000),
  jwtSecret: process.env.JWT_SECRET ?? "dev-only-insecure-secret-change-me",
  uploadsDir: process.env.UPLOADS_DIR ?? path.resolve(process.cwd(), "uploads"),
  cookieSecure: process.env.COOKIE_SECURE === "true",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5",
  seedDemo: process.env.SEED_DEMO === "true",
};
