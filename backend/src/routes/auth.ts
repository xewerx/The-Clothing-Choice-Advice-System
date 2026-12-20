/** FR01 - registration and login (one account for both roles). Passwords hashed with bcrypt (NFR10). */
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";
import { AUTH_COOKIE, setAuthCookie, signToken } from "../lib/auth.js";
import { prisma } from "../lib/db.js";
import { HttpError } from "../lib/http.js";
import { authLimiter } from "../lib/rateLimit.js";
import { countrySchema, languagesSchema, meDto } from "../lib/dto.js";

export const authRouter = Router();

export const RegisterSchema = z.object({
  email: z.email().transform((e) => e.toLowerCase().trim()),
  password: z.string().min(8).max(128),
  username: z.string().trim().min(2).max(40),
  country: countrySchema,
  languages: languagesSchema,
});

authRouter.post("/register", authLimiter, async (req, res) => {
  const data = RegisterSchema.parse(req.body);
  if (await prisma.user.findUnique({ where: { email: data.email } })) throw new HttpError(409, "email_taken");
  const user = await prisma.user.create({
    data: {
      email: data.email,
      passwordHash: await bcrypt.hash(data.password, 12),
      username: data.username,
      country: data.country,
      languages: data.languages,
    },
  });
  const token = signToken(user.id);
  setAuthCookie(res, token);
  res.status(201).json({ token, user: meDto(user) });
});

const LoginSchema = z.object({ email: z.string().transform((e) => e.toLowerCase().trim()), password: z.string() });

authRouter.post("/login", authLimiter, async (req, res) => {
  const { email, password } = LoginSchema.parse(req.body);
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) throw new HttpError(401, "invalid_credentials");
  const token = signToken(user.id);
  setAuthCookie(res, token);
  res.json({ token, user: meDto(user) });
});

authRouter.post("/logout", async (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { path: "/" });
  res.status(204).end();
});
