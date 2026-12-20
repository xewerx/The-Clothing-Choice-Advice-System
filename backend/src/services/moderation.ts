/** NFR13 - automated moderation filter for Advisor comments. */
import type { BannedWords } from "../lib/config.js";

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Light normalisation against obvious obfuscation (f.u.c.k, sh1t, a$$). */
function normalise(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[0@]/g, "o")
    .replace(/[1!|]/g, "i")
    .replace(/3/g, "e")
    .replace(/\$/g, "s")
    .replace(/(\p{L})[.\-_*](?=\p{L})/gu, "$1");
}

export function isCommentAllowed(text: string, words: BannedWords): boolean {
  const t = normalise(text);
  for (const stem of words.stems) {
    // stem at the start of a word
    if (new RegExp(`(^|[^\\p{L}])${escapeRegex(stem.toLowerCase())}`, "u").test(t)) return false;
  }
  for (const phrase of words.phrases) {
    if (new RegExp(`(^|[^\\p{L}])${escapeRegex(phrase.toLowerCase())}($|[^\\p{L}])`, "u").test(t)) return false;
  }
  return true;
}
