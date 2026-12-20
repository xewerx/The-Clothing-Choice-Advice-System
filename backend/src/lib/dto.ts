import type { User } from "@prisma/client";
import { z } from "zod";
import { config } from "./config.js";

export const languagesSchema = z
  .array(z.string())
  .min(1, "at least one language required")
  .refine((ls) => ls.every((l) => config().languages.includes(l)), "unsupported language")
  .transform((ls) => [...new Set(ls)]);

export const countrySchema = z.string().refine((c) => config().countries.includes(c), "unsupported country");

export function meDto(u: User) {
  return {
    id: u.id,
    email: u.email,
    username: u.username,
    country: u.country,
    languages: u.languages,
    available: u.available,
    priorityPoints: u.priorityPoints,
    createdAt: u.createdAt,
  };
}
