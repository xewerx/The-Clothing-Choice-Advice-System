/**
 * ACT-003 AI Tool (FR07). Two providers:
 *  - "claude": Claude vision via the Anthropic SDK (used when ANTHROPIC_API_KEY is set)
 *  - "mock":   offline generator for local development / demos
 * Select with AI_PROVIDER=auto|claude|mock (default auto).
 */
import fs from "node:fs/promises";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { config, env } from "../lib/config.js";

export interface AiInput {
  photoPath: string; // absolute path
  description: string | null;
  language: string; // ISO code or "any"
  answerType: "STARS" | "LIKE";
  count: number;
}

export interface AiRating {
  rating: number; // STARS 1..5, LIKE 1/0
  advice: string;
}

export interface AiProvider {
  id: string;
  evaluate(input: AiInput): Promise<AiRating[]>;
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: "English", pl: "Polish", de: "German", fr: "French", es: "Spanish", it: "Italian",
  uk: "Ukrainian", pt: "Portuguese", nl: "Dutch", cs: "Czech",
};

const MEDIA_TYPES: Record<string, "image/jpeg" | "image/png" | "image/webp" | "image/gif"> = {
  ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".gif": "image/gif",
};

const MAX_IMAGE_BYTES = 3_700_000; // ~5 MB once base64-encoded

const ResultSchema = z.object({
  evaluations: z.array(z.object({ rating: z.number().int(), advice: z.string() })).min(1),
});

class ClaudeProvider implements AiProvider {
  readonly id = `claude:${env.anthropicModel}`;
  private client = new Anthropic(); // reads ANTHROPIC_API_KEY

  async evaluate(input: AiInput): Promise<AiRating[]> {
    const lang = LANGUAGE_NAMES[input.language] ?? "English";
    const scale =
      input.answerType === "STARS"
        ? "an integer from 1 (does not suit the occasion at all) to 5 (suits it perfectly)"
        : "1 if the outfit suits the occasion (like) or 0 if it does not (dislike)";

    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    const image = await fs.readFile(input.photoPath);
    const mediaType = MEDIA_TYPES[path.extname(input.photoPath).toLowerCase()];
    if (mediaType && image.byteLength <= MAX_IMAGE_BYTES) {
      content.push({ type: "image", source: { type: "base64", media_type: mediaType, data: image.toString("base64") } });
    }
    content.push({
      type: "text",
      text: [
        `Occasion / description from the person: ${input.description?.trim() || "(none given - judge general everyday suitability)"}`,
        `Give ${input.count} independent evaluations of the outfit in the photo, each from a different perspective`,
        `(e.g. fit and proportions, colours and style, appropriateness for the occasion).`,
        `Each evaluation has a rating that is ${scale}, and short, kind, concrete advice (max 200 characters) written in ${lang}.`,
      ].join(" "),
    });

    const response = await this.client.beta.messages.create({
      model: env.anthropicModel,
      max_tokens: 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system:
        "You are a friendly fashion advisor in a clothing advice app. People send a photo of an outfit and the occasion, " +
        "and you assess whether the outfit suits it. Comment only on the clothes and styling, never on the person's body, " +
        "appearance, age or other personal traits.",
      output_config: {
        effort: "low",
        format: {
          type: "json_schema",
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["evaluations"],
            properties: {
              evaluations: {
                type: "array",
                items: {
                  type: "object",
                  additionalProperties: false,
                  required: ["rating", "advice"],
                  properties: { rating: { type: "integer" }, advice: { type: "string" } },
                },
              },
            },
          },
        },
      },
      messages: [{ role: "user", content }],
    });

    if (response.stop_reason === "refusal") throw new Error("AI Tool declined the request");
    const text = response.content.find((b) => b.type === "text");
    if (!text || text.type !== "text") throw new Error("AI Tool returned no text");
    const parsed = ResultSchema.parse(JSON.parse(text.text));
    return parsed.evaluations.slice(0, input.count).map((e) => ({
      rating: input.answerType === "STARS" ? Math.min(5, Math.max(1, e.rating)) : e.rating >= 1 ? 1 : 0,
      advice: e.advice.slice(0, config().commentMaxLength),
    }));
  }
}

const MOCK_ADVICE: Record<string, string[]> = {
  en: [
    "The colours work well together; a belt or simple accessory would finish the look.",
    "The cut fits the occasion. Consider shoes in a darker shade for a more formal feel.",
    "A neat, coherent outfit. A lighter top layer could make it a bit fresher.",
    "Good proportions overall - make sure the trousers are the right length.",
  ],
  pl: [
    "Kolory dobrze do siebie pasują; pasek lub prosty dodatek dopełni całość.",
    "Krój pasuje do okazji. Ciemniejsze buty dodałyby elegancji.",
    "Spójny, schludny zestaw. Jaśniejsza warstwa wierzchnia mogłaby go odświeżyć.",
    "Dobre proporcje - zwróć uwagę na długość spodni.",
  ],
};

class MockProvider implements AiProvider {
  readonly id = "mock";
  async evaluate(input: AiInput): Promise<AiRating[]> {
    const pool = MOCK_ADVICE[input.language] ?? MOCK_ADVICE.en;
    return Array.from({ length: input.count }, (_, i) => ({
      rating: input.answerType === "STARS" ? 3 + Math.floor(Math.random() * 3) : Math.random() < 0.7 ? 1 : 0,
      advice: pool[i % pool.length],
    }));
  }
}

export const mockProvider = new MockProvider();

export function createAiProvider(): AiProvider {
  const mode = (process.env.AI_PROVIDER ?? "auto").toLowerCase();
  const hasKey = Boolean(process.env.ANTHROPIC_API_KEY);
  if (mode === "claude" || (mode === "auto" && hasKey)) {
    if (!hasKey) console.warn("[ai] AI_PROVIDER=claude but ANTHROPIC_API_KEY is empty - requests will fail");
    return new ClaudeProvider();
  }
  return mockProvider;
}
