// The one list of interface languages (app and server). Adding a language:
// add a row here as "draft", add its dictionaries (src/shared/i18n/*Messages.js),
// then switch it to "published" once uiLanguages.test.js finds every key —
// see docs/localization/adding-a-language.md. Nothing else in the code should
// name a language: no `language === "sl"` branches.
//
//   status  published — offered in the language menu, its dictionaries must be
//                       complete; draft — accepted (account, server, tests) but
//                       not offered (unless `offered`), missing strings fall back.
//   offered a draft people may choose all the same: in the first-launch question,
//           on the sign-in screens and in the menus, marked as an early version.
//           It is never opened on its own: many Russian-speaking families have a
//           phone in English.
//   locale  for dates, numbers and plural forms (Intl).
//   dir     "ltr" / "rtl" — written to <html dir>.
//   legal   the terms and privacy policy exist in this language
//           (backend/legal/<code>/, the root folder is Russian). Legal text
//           never falls back to another language's wording on its own.
//   browser browser language codes (navigator.languages, without region)
//           that open the app in this language on a first launch.
export const UI_LANGUAGE_REGISTRY = Object.freeze([
  Object.freeze({ code: "ru", nativeName: "Русский", locale: "ru-RU", dir: "ltr", status: "published", legal: true, browser: Object.freeze(["ru", "uk", "be", "kk"]) }),
  Object.freeze({ code: "sl", nativeName: "Slovenščina", locale: "sl-SI", dir: "ltr", status: "published", legal: true, browser: Object.freeze(["sl"]) }),
  Object.freeze({ code: "en", nativeName: "English", locale: "en-GB", dir: "ltr", status: "draft", offered: true, legal: true, browser: Object.freeze(["en"]) }),
]);

// A string missing in the chosen language: English first (owner, 2026-11-19),
// then Russian, the language every string is written in first.
export const UI_FALLBACK_LANGUAGES = Object.freeze(["en", "ru"]);
export const SOURCE_UI_LANGUAGE = "ru";

const byCode = new Map(UI_LANGUAGE_REGISTRY.map((entry) => [entry.code, entry]));

export const isKnownUiLanguage = (code) => byCode.has(code);
export const uiLanguageEntry = (code) => byCode.get(code) ?? byCode.get(SOURCE_UI_LANGUAGE);
export const publishedUiLanguages = () => UI_LANGUAGE_REGISTRY.filter((entry) => entry.status === "published");
export const offeredUiLanguages = () => UI_LANGUAGE_REGISTRY.filter((entry) => entry.status === "published" || entry.offered);
export const legalUiLanguages = () => UI_LANGUAGE_REGISTRY.filter((entry) => entry.legal);
export const localeFor = (code) => uiLanguageEntry(code).locale;

// The interface language for a first launch from the browser's preferred
// languages (navigator.languages), in their order: the first one a published
// language claims; none — the first published language of the fallback chain
// (English once it is published, Russian until then).
export function uiLanguageForBrowser(languages) {
  const published = publishedUiLanguages();
  for (const tag of Array.isArray(languages) ? languages : []) {
    const base = String(tag ?? "").toLowerCase().split(/[-_]/)[0];
    const match = published.find((entry) => (entry.browser ?? [entry.code]).includes(base));
    if (match) return match.code;
  }
  return UI_FALLBACK_LANGUAGES.find((code) => published.some((entry) => entry.code === code)) ?? SOURCE_UI_LANGUAGE;
}

const baseCode = (tag) => String(tag ?? "").toLowerCase().split(/[-_]/)[0];

// A first launch asks for the language when the browser's first language is not
// itself a published one: a German phone may belong to a Russian-speaking
// family, so neither Russian nor English is opened silently.
export function needsUiLanguageQuestion(languages) {
  const first = baseCode(Array.isArray(languages) ? languages[0] : "");
  return Boolean(first) && !publishedUiLanguages().some(({ code }) => code === first);
}

// What that question offers: languages the browser's own list points at first,
// then the fallback chain, then the rest.
export function firstLaunchUiLanguages(languages) {
  const offered = offeredUiLanguages();
  const claimed = (Array.isArray(languages) ? languages : []).map(baseCode)
    .map((base) => offered.find((entry) => entry.browser.includes(base)));
  const chain = UI_FALLBACK_LANGUAGES.map((code) => offered.find((entry) => entry.code === code));
  return [...new Set([...claimed, ...chain, ...offered].filter(Boolean))];
}

// [chosen, en, ru] without repeats — the order to look a string up in.
export function uiFallbackChain(code) {
  return [...new Set([isKnownUiLanguage(code) ? code : SOURCE_UI_LANGUAGE, ...UI_FALLBACK_LANGUAGES])];
}

// The language legal text is shown in: the chosen one if the documents exist
// in it, else the first of the fallback chain that has them.
export function legalLanguageFor(code) {
  return uiFallbackChain(code).find((candidate) => uiLanguageEntry(candidate).legal && isKnownUiLanguage(candidate)) ?? SOURCE_UI_LANGUAGE;
}

// A localized value ({ ru, sl, en, … } or a plain string) in the chosen
// interface language, with the same fallback. Interface text only — lesson
// material keeps its own language and never goes through this.
export function pickUiText(value, code) {
  if (value == null) return "";
  if (typeof value !== "object" || Array.isArray(value)) return value;
  for (const candidate of uiFallbackChain(code)) {
    if (value[candidate] != null && value[candidate] !== "") return value[candidate];
  }
  const first = Object.values(value).find((item) => item != null && item !== "");
  return first ?? "";
}
