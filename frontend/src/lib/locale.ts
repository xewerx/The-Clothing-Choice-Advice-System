/** NFR06 - languages and countries are shown as flags/codes rather than words. */

const LANGUAGE_FLAG_COUNTRY: Record<string, string> = {
  en: "GB", pl: "PL", de: "DE", fr: "FR", es: "ES", it: "IT", uk: "UA", pt: "PT", nl: "NL", cs: "CZ",
};

export function flag(countryCode: string): string {
  return countryCode
    .toUpperCase()
    .replace(/./g, (c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65));
}

export function languageFlag(lang: string): string {
  if (lang === "any") return "🌐";
  const c = LANGUAGE_FLAG_COUNTRY[lang];
  return c ? flag(c) : "🏳️";
}

const displayLang = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(undefined, { type: "language" }) : null;
const displayRegion = typeof Intl !== "undefined" && "DisplayNames" in Intl ? new Intl.DisplayNames(undefined, { type: "region" }) : null;

/** Native-language tooltip text (browser locale), used only as title/aria-label. */
export const languageName = (lang: string) => (lang === "any" ? "*" : (displayLang?.of(lang) ?? lang));
export const countryName = (c: string) => displayRegion?.of(c) ?? c;
