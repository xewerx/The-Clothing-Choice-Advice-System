/**
 * FR07 / NFR02 - periodically finds queries whose waiting time expired without any
 * Advisor answer and asks the AI Tool for evaluations. A sweep runs every few seconds
 * (config ai.sweepIntervalSeconds), which keeps the delay well under 60 s and survives restarts.
 */
import path from "node:path";
import { config, env } from "../lib/config.js";
import { prisma } from "../lib/db.js";
import { type AiProvider, createAiProvider, mockProvider } from "./ai.js";
import { emitQueryUpdate } from "./queryView.js";

const MAX_ATTEMPTS = 3;
const attempts = new Map<string, number>();
let provider: AiProvider;
let running = false;

export function startAiScheduler() {
  provider = createAiProvider();
  console.log(`[ai] provider: ${provider.id}`);
  const tick = async () => {
    if (!running) {
      running = true;
      try {
        await sweep();
      } catch (err) {
        console.error("[ai] sweep failed", err);
      } finally {
        running = false;
      }
    }
    setTimeout(tick, config().ai.sweepIntervalSeconds * 1000);
  };
  void tick();
}

async function sweep() {
  const due = await prisma.query.findMany({
    where: { status: "WAITING", aiProcessedAt: null, deadlineAt: { lte: new Date() } },
    take: 10,
  });
  await Promise.all(due.map(processQuery));
}

async function processQuery(q: { id: string }) {
  // claim the query (safe with several backend instances)
  const claimed = await prisma.query.updateMany({
    where: { id: q.id, status: "WAITING", aiProcessedAt: null },
    data: { aiProcessedAt: new Date() },
  });
  if (claimed.count === 0) return;

  const query = await prisma.query.findUniqueOrThrow({ where: { id: q.id } });
  const n = (attempts.get(q.id) ?? 0) + 1;
  attempts.set(q.id, n);
  // after repeated failures of the external service, fall back to the offline generator so that
  // every query still gets an assessment (G02)
  const use = n > MAX_ATTEMPTS ? mockProvider : provider;

  try {
    const ratings = await use.evaluate({
      photoPath: path.join(env.uploadsDir, query.photoPath),
      description: query.description,
      language: query.language,
      answerType: query.answerType,
      count: config().ai.evaluationsCount,
    });
    await prisma.$transaction([
      prisma.aiEvaluation.createMany({
        data: ratings.map((r) => ({ queryId: query.id, rating: r.rating, advice: r.advice, source: use.id })),
      }),
      // a human may have answered while the AI was working - keep ANSWERED in that case
      prisma.query.updateMany({ where: { id: query.id, status: "WAITING" }, data: { status: "AI_EVALUATED" } }),
    ]);
    attempts.delete(q.id);
    await emitQueryUpdate(query.id);
  } catch (err) {
    console.error(`[ai] evaluation of ${query.id} failed (attempt ${n}):`, err);
    await prisma.query.update({ where: { id: query.id }, data: { aiProcessedAt: null } }); // retry on next sweep
  }
}
