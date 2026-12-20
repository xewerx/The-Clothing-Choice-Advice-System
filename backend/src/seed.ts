/**
 * Demo data: users from several countries/languages, outfit queries with photos
 * (backend/seed/images), Advisor ratings and comments, AI evaluations and points history.
 *
 *  - On startup with SEED_DEMO=true: runs only when the database has no users.
 *  - CLI: `npm run seed` (in Docker: `docker compose exec backend npm run seed`)
 *    creates missing demo users and adds the sample queries unless they were added before;
 *    `npm run seed -- --force` adds the sample queries again.
 *
 * All demo accounts use the password "password123".
 */
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { AnswerType, QueryStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import { env } from "./lib/config.js";
import { prisma } from "./lib/db.js";

const SEED_IMAGES_DIR = process.env.SEED_IMAGES_DIR ?? path.resolve(process.cwd(), "seed/images");
const PASSWORD = "password123";

type Who = "anna" | "piotr" | "john" | "marie" | "lukas" | "sofia" | "giulia" | "olena" | "tomas" | "emma" | "jan" | "kasia";

const USERS: Record<Who, { username: string; country: string; languages: string[]; available?: boolean }> = {
  anna: { username: "Anna", country: "PL", languages: ["pl", "en"], available: true },
  piotr: { username: "Piotr", country: "PL", languages: ["pl"], available: true },
  john: { username: "John", country: "GB", languages: ["en"], available: true },
  marie: { username: "Marie", country: "FR", languages: ["fr", "en"] },
  lukas: { username: "Lukas", country: "DE", languages: ["de"] },
  sofia: { username: "Sofía", country: "ES", languages: ["es", "en"] },
  giulia: { username: "Giulia", country: "IT", languages: ["it", "en"] },
  olena: { username: "Olena", country: "UA", languages: ["uk", "pl", "en"] },
  tomas: { username: "Tomáš", country: "CZ", languages: ["cs", "de"] },
  emma: { username: "Emma", country: "GB", languages: ["en", "fr"] },
  jan: { username: "Jan", country: "NL", languages: ["nl", "en", "de"] },
  kasia: { username: "Kasia", country: "PL", languages: ["pl", "en", "de"] },
};

/** Older activity, so users start with different priority points (FR08). */
const PAST_POINTS: Partial<Record<Who, number>> = {
  anna: 34, olena: 52, emma: 27, kasia: 18, marie: 12, jan: 9, piotr: 6, sofia: 21, tomas: 4,
};

interface SampleQuery {
  author: Who;
  image: string;
  description: string | null;
  language: string;
  answerType: AnswerType;
  waitingMinutes: number;
  ageMinutes: number;
  ratings?: { by: Who; rating: number | null; comment?: string; afterMinutes: number }[];
  ai?: { rating: number; advice: string }[]; // AI evaluations after the waiting time expired
}

const QUERIES: SampleQuery[] = [
  // --- waiting for Advisors (visible in feeds right now)
  { author: "anna", image: "white-shirt-navy-trousers", description: "Studniówka w sobotę – czy ta koszula i spodnie pasują?", language: "pl", answerType: "STARS", waitingMinutes: 15, ageMinutes: 2 },
  { author: "sofia", image: "camel-coat", description: null, language: "any", answerType: "LIKE", waitingMinutes: 15, ageMinutes: 4 },
  { author: "kasia", image: "little-black-dress", description: "Wesele kuzynki – czarna sukienka ze złotym paskiem, ok?", language: "pl", answerType: "STARS", waitingMinutes: 10, ageMinutes: 1 },
  { author: "tomas", image: "black-tuxedo", description: "Ples v divadle – je smoking moc?", language: "cs", answerType: "STARS", waitingMinutes: 15, ageMinutes: 3 },
  { author: "john", image: "burgundy-sweater-chinos", description: "Meeting my partner's parents for Sunday lunch", language: "en", answerType: "STARS", waitingMinutes: 15, ageMinutes: 5 },

  // --- answered by Advisors
  {
    author: "piotr", image: "grey-suit-blue-tie", description: "Rozmowa o pracę w banku w poniedziałek", language: "pl", answerType: "STARS", waitingMinutes: 10, ageMinutes: 26,
    ratings: [
      { by: "anna", rating: 5, comment: "Bardzo elegancko, krawat idealnie pasuje do garnituru.", afterMinutes: 2 },
      { by: "kasia", rating: 4, comment: "Super, tylko buty mogłyby być ciemniejsze.", afterMinutes: 4 },
      { by: "olena", rating: 4, afterMinutes: 7 },
    ],
  },
  {
    author: "john", image: "grey-hoodie-jeans", description: "Casual Friday at the office – is a hoodie too much?", language: "en", answerType: "LIKE", waitingMinutes: 5, ageMinutes: 16,
    ratings: [
      { by: "emma", rating: 0, comment: "A bit too casual for most offices – a knit jumper would work better.", afterMinutes: 1 },
      { by: "jan", rating: 1, comment: "Totally fine for a tech company!", afterMinutes: 2 },
      { by: "marie", rating: 1, afterMinutes: 3 },
      { by: "anna", rating: 0, afterMinutes: 4 },
    ],
  },
  {
    author: "marie", image: "red-evening-dress", description: "Mariage d'une amie samedi soir – trop voyant ?", language: "fr", answerType: "STARS", waitingMinutes: 10, ageMinutes: 42,
    ratings: [
      { by: "emma", rating: 5, comment: "Superbe couleur, parfait pour une soirée !", afterMinutes: 3 },
      { by: "anna", rating: 4, afterMinutes: 5 },
    ],
  },
  {
    author: "lukas", image: "green-christmas-sweater", description: "Weihnachtsessen mit der Familie", language: "de", answerType: "STARS", waitingMinutes: 10, ageMinutes: 9,
    ratings: [
      { by: "tomas", rating: 4, comment: "Passt gut, sehr gemütlich und festlich.", afterMinutes: 2 },
      { by: "kasia", rating: 5, comment: "Perfekt für Weihnachten!", afterMinutes: 3 },
    ],
  },
  {
    author: "giulia", image: "navy-blazer-pencil-skirt", description: "Presentazione all'università domani mattina", language: "it", answerType: "LIKE", waitingMinutes: 10, ageMinutes: 31,
    ratings: [
      { by: "sofia", rating: 1, afterMinutes: 4 }, // no Italian-speaking Advisor was available -> fallback, rating only
      { by: "marie", rating: 1, afterMinutes: 6 },
      { by: "john", rating: 1, afterMinutes: 8 },
    ],
  },
  {
    author: "jan", image: "striped-shirt-shorts", description: "Zomerse barbecue bij vrienden", language: "nl", answerType: "LIKE", waitingMinutes: 5, ageMinutes: 13,
    ratings: [{ by: "lukas", rating: 1, afterMinutes: 3 }],
  },
  {
    author: "olena", image: "polka-dot-dress", description: "Urodziny przyjaciółki w kawiarni", language: "pl", answerType: "STARS", waitingMinutes: 5, ageMinutes: 22,
    ratings: [
      { by: "piotr", rating: 5, comment: "Śliczna sukienka, idealna na kawiarnię.", afterMinutes: 1 },
      { by: "anna", rating: 5, afterMinutes: 2 },
      { by: "kasia", rating: 4, comment: "Ładnie! Może jaśniejsza torebka?", afterMinutes: 3 },
    ],
  },

  // --- nobody answered in time -> AI evaluation (FR07), sometimes followed by a human rating
  {
    author: "emma", image: "checked-skirt-cream-sweater", description: "First date at a cosy wine bar – too much?", language: "en", answerType: "STARS", waitingMinutes: 5, ageMinutes: 68,
    ai: [
      { rating: 4, advice: "The cream knit softens the bold check – a relaxed but put-together look for a wine bar." },
      { rating: 5, advice: "Warm, coordinated colours; ankle boots or loafers would complete it nicely." },
      { rating: 4, advice: "Not too much at all. A delicate necklace could lift the neckline." },
    ],
    ratings: [{ by: "john", rating: 4, comment: "Looks lovely, not too much at all!", afterMinutes: 14 }],
  },
  {
    author: "olena", image: "white-tee-jeans", description: "Прогулянка містом з друзями", language: "uk", answerType: "STARS", waitingMinutes: 10, ageMinutes: 125,
    ai: [
      { rating: 5, advice: "Класичне поєднання білої футболки та джинсів – зручно і стильно для прогулянки." },
      { rating: 4, advice: "Сумка через плече – чудовий акцент. Можна додати легку куртку на вечір." },
    ],
  },
  {
    author: "anna", image: "camel-coat", description: "Spacer po Starym Mieście w grudniu", language: "pl", answerType: "LIKE", waitingMinutes: 5, ageMinutes: 2 * 24 * 60,
    ai: [
      { rating: 1, advice: "Płaszcz w kolorze camel jest ponadczasowy i dobrze pasuje do ciemnych spodni." },
      { rating: 1, advice: "Na mróz warto dodać szalik i rękawiczki w podobnej tonacji." },
    ],
    ratings: [{ by: "olena", rating: 1, comment: "Bardzo elegancko i ciepło!", afterMinutes: 30 }],
  },
];

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

async function ensureUsers(): Promise<Record<Who, string>> {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  const ids = {} as Record<Who, string>;
  for (const [key, u] of Object.entries(USERS) as [Who, (typeof USERS)[Who]][]) {
    const email = `${key}@demo.local`;
    const existing = await prisma.user.findUnique({ where: { email } });
    const user =
      existing ??
      (await prisma.user.create({
        data: { email, passwordHash, username: u.username, country: u.country, languages: u.languages, available: u.available ?? false },
      }));
    ids[key] = user.id;
    const past = PAST_POINTS[key];
    if (!existing && past) {
      await prisma.pointsEntry.create({ data: { userId: user.id, amount: past, reason: "rating", createdAt: minutesAgo(7 * 24 * 60) } });
      await prisma.user.update({ where: { id: user.id }, data: { priorityPoints: { increment: past } } });
    }
  }
  return ids;
}

async function copyPhoto(image: string): Promise<string> {
  const name = `${crypto.randomUUID()}.jpg`;
  await fs.mkdir(env.uploadsDir, { recursive: true });
  await fs.copyFile(path.join(SEED_IMAGES_DIR, `${image}.jpg`), path.join(env.uploadsDir, name));
  return name;
}

async function seedQueries(ids: Record<Who, string>) {
  for (const s of QUERIES) {
    const createdAt = minutesAgo(s.ageMinutes);
    const deadlineAt = new Date(createdAt.getTime() + s.waitingMinutes * 60_000);
    const author = await prisma.user.findUniqueOrThrow({ where: { id: ids[s.author] } });
    const firstHuman = Math.min(...(s.ratings ?? []).map((r) => r.afterMinutes), Infinity);
    const status: QueryStatus = s.ai && firstHuman > s.waitingMinutes ? "AI_EVALUATED" : s.ratings?.length ? "ANSWERED" : "WAITING";

    const query = await prisma.query.create({
      data: {
        authorId: author.id,
        photoPath: await copyPhoto(s.image),
        description: s.description,
        language: s.language,
        answerType: s.answerType,
        waitingMinutes: s.waitingMinutes,
        priority: author.priorityPoints,
        status,
        createdAt,
        deadlineAt,
        aiProcessedAt: s.ai ? new Date(deadlineAt.getTime() + 5_000) : null,
      },
    });

    if (s.ai) {
      await prisma.aiEvaluation.createMany({
        data: s.ai.map((e) => ({
          queryId: query.id,
          rating: e.rating,
          advice: e.advice,
          source: "seed",
          createdAt: new Date(deadlineAt.getTime() + 5_000),
        })),
      });
    }

    for (const r of s.ratings ?? []) {
      const at = new Date(createdAt.getTime() + r.afterMinutes * 60_000);
      await prisma.recommendation.create({
        data: { queryId: query.id, advisorId: ids[r.by], rating: r.rating, comment: r.comment ?? null, createdAt: at },
      });
      const amount = 1 + (r.comment ? 1 : 0);
      await prisma.pointsEntry.create({ data: { userId: ids[r.by], amount, reason: "rating", sourceUserId: author.id, createdAt: at } });
      await prisma.user.update({ where: { id: ids[r.by] }, data: { priorityPoints: { increment: amount } } });
    }
  }
}

const SEED_MARKER = "seed";

/** Startup hook: only for an empty database. */
export async function seedDemoData() {
  if ((await prisma.user.count()) > 0) return;
  await runSeed(false);
}

export async function runSeed(force: boolean) {
  const ids = await ensureUsers();
  const alreadySeeded = (await prisma.aiEvaluation.count({ where: { source: SEED_MARKER } })) > 0;
  if (alreadySeeded && !force) {
    console.log("[seed] sample queries already present (use --force to add them again)");
    return;
  }
  await seedQueries(ids);
  console.log(`[seed] ${Object.keys(USERS).length} demo users (password: ${PASSWORD}), ${QUERIES.length} sample queries`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  runSeed(process.argv.includes("--force"))
    .then(() => prisma.$disconnect())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
