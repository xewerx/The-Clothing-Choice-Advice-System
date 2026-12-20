import http from "node:http";
import cookieParser from "cookie-parser";
import express from "express";
import helmet from "helmet";
import { config, env } from "./lib/config.js";
import { prisma } from "./lib/db.js";
import { errorHandler, HttpError } from "./lib/http.js";
import { apiLimiter } from "./lib/rateLimit.js";
import { authRouter } from "./routes/auth.js";
import { meRouter } from "./routes/me.js";
import { queriesRouter } from "./routes/queries.js";
import { seedDemoData } from "./seed.js";
import { startAiScheduler } from "./services/aiScheduler.js";
import { initRealtime } from "./services/realtime.js";

const app = express();
app.set("trust proxy", 1);
app.use(helmet());
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.get("/api/health", async (_req, res) => {
  await prisma.$queryRaw`SELECT 1`;
  res.json({ status: "ok" });
});

/** Public, non-secret configuration for clients (NFR14). */
app.get("/api/config", (_req, res) => {
  const c = config();
  res.json({
    waitingTimesMinutes: c.waitingTimesMinutes,
    defaultWaitingMinutes: c.defaultWaitingMinutes,
    descriptionMaxLength: c.descriptionMaxLength,
    commentMaxLength: c.commentMaxLength,
    languages: c.languages,
    countries: c.countries,
  });
});

app.use("/api", apiLimiter);
app.use("/api/auth", authRouter);
app.use("/api/me", meRouter);
app.use("/api", queriesRouter);
app.use("/api", (_req, _res, next) => next(new HttpError(404, "not_found")));
app.use(errorHandler);

const server = http.createServer(app);
initRealtime(server);

async function main() {
  if (env.seedDemo) await seedDemoData();
  startAiScheduler();
  server.listen(env.port, () => console.log(`[api] listening on :${env.port}`));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
