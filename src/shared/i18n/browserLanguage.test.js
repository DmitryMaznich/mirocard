import { describe, expect, it, vi } from "vitest";
import { uiLanguageForBrowser } from "../../../shared/ui-languages.mjs";
import { createUiLanguageController, readBrowserLanguages } from "./uiLanguage.js";
import { createAccountLanguages } from "./accountLanguages.js";

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); }, removeItem: (k) => { delete data[k]; }, data };
}

describe("first launch in the browser's language", () => {
  it("maps browser languages to a published interface language, in order", () => {
    expect(uiLanguageForBrowser(["sl-SI", "en"])).toBe("sl");
    expect(uiLanguageForBrowser(["de-DE", "sl"])).toBe("sl");
    expect(uiLanguageForBrowser(["uk-UA"])).toBe("ru");
    expect(uiLanguageForBrowser(["ru"])).toBe("ru");
    // English is a draft: not offered, so anything else falls to Russian for now
    expect(uiLanguageForBrowser(["en-US"])).toBe("ru");
    expect(uiLanguageForBrowser(["de"])).toBe("ru");
    expect(uiLanguageForBrowser([])).toBe("ru");
    expect(uiLanguageForBrowser(undefined)).toBe("ru");
  });

  it("reads navigator.languages, else navigator.language", () => {
    expect(readBrowserLanguages({ languages: ["sl-SI", "en"] })).toEqual(["sl-SI", "en"]);
    expect(readBrowserLanguages({ languages: [], language: "sl" })).toEqual(["sl"]);
    expect(readBrowserLanguages({})).toEqual([]);
  });

  it("opens in the browser's language only when nothing is saved on the device", () => {
    expect(createUiLanguageController({ storage: memoryStorage(), browserLanguages: ["sl-SI"] }).getSnapshot().language).toBe("sl");
    const saved = memoryStorage({ "mironium.uiLanguage": "ru" });
    expect(createUiLanguageController({ storage: saved, browserLanguages: ["sl-SI"] }).getSnapshot().language).toBe("ru");
  });

  it("a new account keeps the browser's language; an older one keeps its own", () => {
    for (const [createdAt, expected] of [["2026-12-16T10:00:00Z", { uiLanguage: "sl" }], ["2026-11-01T10:00:00Z", null]]) {
      const request = vi.fn(async () => new Promise(() => {}));
      const applied = [];
      const langs = createAccountLanguages({ storage: memoryStorage(), applyLanguage: (l) => applied.push(l), request, browserLanguage: () => "sl", makeId: () => "op1" });
      langs.reconcile({ accountId: "a1", token: "t", settings: { languageRevision: 0, uiLanguage: "ru" }, accountCreatedAt: createdAt });
      if (expected) {
        expect(request).toHaveBeenCalledWith("t", expect.objectContaining({ patch: expected, initializeOnly: true }));
        expect(applied.at(-1)).toBe("sl");
      } else {
        expect(request).not.toHaveBeenCalled();
        expect(applied.at(-1)).toBe("ru");
      }
    }
  });

  it("an account that already chose a language is not changed", () => {
    const request = vi.fn(async () => new Promise(() => {}));
    const applied = [];
    const langs = createAccountLanguages({ storage: memoryStorage(), applyLanguage: (l) => applied.push(l), request, browserLanguage: () => "sl" });
    langs.reconcile({ accountId: "a1", token: "t", settings: { languageRevision: 3, uiLanguage: "ru" }, accountCreatedAt: "2026-12-20T00:00:00Z" });
    expect(request).not.toHaveBeenCalled();
    expect(applied.at(-1)).toBe("ru");
  });
});
