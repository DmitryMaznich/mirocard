// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import topic from "../../../../tools/print_letters/topic.json";
import { setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import { PRINT_LETTERS_MESSAGES } from "@/shared/i18n/printLettersMessages.js";
import PrintLettersHome from "./PrintLettersHome";
import PdfPages from "./PdfPages";
import { ALL_LATIN } from "./latinLetters";
import { ALPHABETS, lettersFor, notebookLang } from "./letterSet";
import { ladderRows, starterRows } from "./model";
import { lessonNotebook, newNotebook } from "./library";
import { canMiss, similarTo } from "./tasks";
import { canWrite, syllableSuggestions, wordSuggestions } from "./words";
import { STROKE_KEYS } from "./ui";

const CYRILLIC = /[А-Яа-яЁё]/;
const letters = [...topic.cards, ...ALL_LATIN];
const byId = Object.fromEntries(letters.map((l) => [l.id, l]));

// everything a person can read or hear on the screen
const texts = (root) => [root.textContent, ...[...root.querySelectorAll("*")].flatMap((el) => ["aria-label", "title", "placeholder"].map((a) => el.getAttribute(a) ?? ""))];

window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };

SVGElement.prototype.getTotalLength ??= () => 100;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const roots = [];
function render(node) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  roots.push(() => { act(() => root.unmount()); container.remove(); });
  act(() => root.render(node));
  return { container };
}
const nameOf = (el) => (el.getAttribute("aria-label") ?? el.textContent).trim();
const find = (role, name) => [...document.querySelectorAll(role === "button" ? "button" : `[role=${role}]`)].find((el) => (name instanceof RegExp ? name.test(nameOf(el)) : nameOf(el) === name)) ?? null;
function tap(role, name) {
  const el = find(role, name);
  if (!el) throw new Error(`no ${role} «${name}»`);
  act(() => el.click());
}

afterEach(() => { roots.splice(0).forEach((f) => f()); setUiLanguage("ru"); window.localStorage.clear(); vi.restoreAllMocks(); });

describe("print_letters notebooks in Slovenian and English", () => {
  it("every stroke name has a text", () => {
    for (const l of letters) for (const s of l.strokes) if (s.name) expect(PRINT_LETTERS_MESSAGES.sl[`printLetters.${STROKE_KEYS[s.name]}`], `${l.id}: ${s.name}`).toBeTruthy();
  });

  it.each(["sl", "en"])("%s: words and lookalikes only of the language's own letters", (lang) => {
    const map = lettersFor(byId, lang);
    const own = new Set(ALPHABETS[lang]);
    expect(ALPHABETS[lang].every((ch) => map[ch]?.lang === lang)).toBe(true);
    const words = wordSuggestions(map, lang);
    expect(words.length).toBeGreaterThan(40);
    expect(new Set(words).size).toBe(words.length);
    for (const w of words) expect([...w].every((ch) => own.has(ch)) && w.length <= 6 && canWrite(w, map), w).toBe(true);
    for (const ch of ALPHABETS[lang]) {
      const near = similarTo(map[ch], map);
      expect(near.length, ch).toBeGreaterThan(0);
      expect(near.every((l) => l.lang === lang && l.label !== ch), ch).toBe(true);
    }
  });

  it("no Slovenian word is lost for a letter the alphabet lacks, syllables are consonant + vowel", () => {
    expect(wordSuggestions(lettersFor(byId, "sl"), "sl")).toContain("ČRV");
    expect(syllableSuggestions(lettersFor(byId, "sl"), "sl")).toContain("ŠA");
    expect(syllableSuggestions(lettersFor(byId, "ru"), "ru")).toContain("НИ");
  });

  it("Č: the caron can be the missing stroke, and never makes a row of its own", () => {
    const c = byId["sl:Č"];
    expect(canMiss(c)).toBe(true);
    expect(starterRows(c).map((r) => r.elements)).toEqual([[0], [0, 1]]);
    expect(ladderRows(c).some((r) => r.elements.length === 1 && r.elements[0] === 1)).toBe(false);
  });

  it("a notebook saved before languages is Russian; a lesson's notebook takes its letters' language", () => {
    expect(notebookLang({})).toBe("ru");
    expect(notebookLang(lessonNotebook([byId["sl:Č"]], "Č"))).toBe("sl");
    expect(notebookLang(lessonNotebook([byId["Ж"]], "Ж"))).toBe("ru");
  });

  it.each(["sl", "en"])("%s: the list, the editor, every picker and row panel have no Russian text", (lang) => {
    setUiLanguage(lang);
    const task = { letters };
    const { container } = render(<PrintLettersHome task={task} onBack={() => {}} makePdf={() => {}} />);
    const M = (key) => PRINT_LETTERS_MESSAGES[lang][`printLetters.${key}`];
    // the ready course is of Russian letters: not offered here
    expect(container.querySelectorAll(".pl-ready-sec").length).toBe(0);
    for (const t of texts(container)) expect(t, t.slice(0, 120)).not.toMatch(CYRILLIC);

    tap("button", M("newNotebook"));
    const clean = () => { for (const t of texts(document.body)) expect(t, t.slice(0, 200)).not.toMatch(CYRILLIC); };
    clean();
    tap("button", M("newBlockLabel"));
    clean();
    expect(find("tab", M("syllable")) !== null).toBe(lang === "sl");
    tap("tab", M("word"));
    clean();
    tap("tab", M("letterWord"));
    tap("button", M("letter").replace("{{letter}}", "E"));
    clean();
    for (const task of ["taskMiss", "taskFind"]) {
      tap("radio", M(task));
      clean();
    }
    // the language is not asked for anywhere (owner, 2026-12-30)
    expect(find("button", /Русский|Slovenščina|English|Jezik|Language/)).toBeNull();
  });

  it("the topic in Russian keeps the ready course; a notebook of another language says which", () => {
    const at = Date.now();
    window.localStorage.setItem("print_letters:library", JSON.stringify({ notebooks: [
      { id: "a", title: "A", pages: [], updatedAt: at }, { id: "b", title: "B", lang: "sl", pages: [], updatedAt: at - 1 },
    ], deleted: {} }));
    const metas = () => [...render(<PrintLettersHome task={{ letters }} onBack={() => {}} makePdf={() => {}} />).container.querySelectorAll(".pl2-nb:not(.pl2-nb--ready) .pl2-nb-meta")].map((el) => /RU|SL|EN/.exec(el.textContent)?.[0] ?? "");
    expect(metas()).toEqual(["", "SL"]);
    expect(document.querySelectorAll(".pl-ready-sec").length).toBeGreaterThan(0);
    setUiLanguage("sl");
    expect(metas()).toEqual(["RU", ""]);
  });

  it("the lesson's language can differ from the app's: Slovenian notebooks under Russian buttons, the Russian course under English ones", () => {
    const { container } = render(<PrintLettersHome task={{ letters, lang: "sl" }} onBack={() => {}} makePdf={() => {}} />);
    expect(container.querySelectorAll(".pl-ready-sec").length).toBe(0);
    tap("button", "Новая тетрадь");
    tap("button", PRINT_LETTERS_MESSAGES.ru["printLetters.newBlockLabel"]);
    expect(find("button", "Буква Č")).toBeTruthy();
    expect(find("button", "Буква Ж")).toBeNull();
    roots.splice(0).forEach((f) => f());
    window.localStorage.clear();
    setUiLanguage("en");
    const en = render(<PrintLettersHome task={{ letters, lang: "ru" }} onBack={() => {}} makePdf={() => {}} />).container;
    expect(en.querySelectorAll(".pl-ready-sec").length).toBeGreaterThan(0);
    // only the letters, syllables and words of the course are Russian there
    for (const t of texts(en)) expect(t.match(/[А-Яа-яЁё]*[а-яё][А-Яа-яЁё]*/g), t.slice(0, 120)).toBeNull();
  });

  it("the sheet and the cover speak the notebook's language, not the app's", () => {
    const nb = (lang) => ({ ...newNotebook("X", "a4", lang), pages: [{ id: "p", paper: "cell", blocks: [{ id: "b", letterId: lang === "ru" ? "А" : `${lang}:A`, color: "#000", size: 2, rows: [] }] }] });
    const text = (lang) => render(<PdfPages notebook={nb(lang)} byId={byId} opts={{ cover: true }} />).container.textContent;
    expect(text("sl")).toMatch(/DELOVNI ZVEZEK.*TISKANA ABECEDA.*ImeDatum/);
    expect(text("en")).toMatch(/WORKBOOK.*NameDate/);
    expect(text("ru")).toMatch(/РАБОЧАЯ ТЕТРАДЬ.*ИмяДата/);
  });
});
