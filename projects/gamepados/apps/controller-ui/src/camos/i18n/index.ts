// CamOS's own words, added to the shared languages (src/kit/i18n).
//
// ./locales is still empty (2026-12-27), so CamOS is in English. As soon as the files hold CamOS's sentences the
// languages and the "Language" row in Settings switch on by themselves, and `npm run build:camos` stops when a sentence
// has no translation. What is left to translate: node i18n-source-scan.test.mjs --app=camos --missing=<file>
import { addWords, currentLang, englishOnly, languagesOn } from "../../kit/i18n";
import { LOCALES } from "./locales";

addWords(LOCALES);
if (!Object.keys(LOCALES["de-DE"]).length) englishOnly();
/** The language for words written in the portal: those come translated, so they follow the phone even now. */
export const portalLang = (): string => (languagesOn() ? currentLang() : navigator.language || "en");
export * from "../../kit/i18n";
