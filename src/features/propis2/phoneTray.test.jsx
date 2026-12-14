import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { api } from "@/core/api";
import { openDb } from "@/core/db";
import { useAppStore } from "@/core/store";
import Propis2Home from "./Propis2Home.jsx";

// The phone's tool tray (owner 2026-12-13, docs/mockups/propis2-builder-2026-12-13/phone-v2.html — as in Edits): one tray; a tool opens
// its variants in the tray itself, the sheet stays in sight; a switch flips with one tap.
vi.mock("@/core/syncApi", async (orig) => ({ ...(await orig()), pushOp: vi.fn(() => Promise.resolve()) }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} };
SVGElement.prototype.getTotalLength ??= () => 100;
SVGElement.prototype.getPointAtLength ??= () => ({ x: 0, y: 0 });

function deckRecord() {
  const topic = JSON.parse(readFileSync("tools/propis2/topic.json", "utf-8"));
  const wide = JSON.parse(readFileSync("tools/handwriting/cyrillic/wide.json", "utf-8"));
  topic.elements = JSON.parse(readFileSync("tools/handwriting/cyrillic/elements.json", "utf-8")).elements;
  topic.wide = wide.glyphs;
  topic.wideSheets = wide.sheets;
  topic.wideElementRepeat = wide.elementRepeat ?? {};
  return { ...topic, id: topic.meta.id, installedAt: "test" };
}
const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const click = async (el) => { await act(async () => { el.click(); await tick(); }); };
const typeInField = async (host, value) => {
  const field = host.querySelector('[aria-label="Текст страницы"]');
  await act(async () => {
    field.focus();
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set.call(field, value);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    await tick();
  });
};

describe("propis2 constructor on a phone: the tool tray", () => {
  let mm;
  beforeEach(() => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("offline"));
    useAppStore.setState({ topicRecords: [deckRecord()], activeTopicId: "propis2", screen: "params" });
    mm = window.matchMedia;
    // a phone: the phone query matches, the computer one does not
    window.matchMedia = (q) => ({ matches: q.includes("max-width: 640px"), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    return () => { window.matchMedia = mm; };
  });

  it("page tools, then the row's: a tool opens its variants in the tray, a switch flips at once", async () => {
    const db = await openDb("p2phone-" + Date.now() + Math.random());
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<Propis2Home db={db} />); await tick(); });
    await click(host.querySelector('[aria-label="Новая тетрадь"]'));
    expect(host.querySelector('[data-testid="propis2-editor"]').className).toContain("propis2-editor2--phone");
    const tray = () => host.querySelector('[data-testid="propis2-tray"]');
    expect(tray().getAttribute("aria-label")).toBe("Страница"); // no row chosen: the page's tools, no tabs
    // a new, empty page: the hint sits on the sheet's first row, no hint bar under the sheet
    expect(host.querySelector('[data-overlay="hint"]')?.textContent).toBe("Нажмите на строку и печатайте");
    expect(host.querySelector('[data-testid="propis2-keys-hint"]')).toBeNull();
    expect(tray().querySelector('[role="tablist"]')).toBeNull();

    // «Бумага»: its variants replace the tools; a pick applies, the variants stay; «‹» goes back
    await click(tray().querySelector('button[aria-label="Тип бумаги"]'));
    const opts = () => tray().querySelector('[role="radiogroup"][aria-label="Тип бумаги"]');
    expect(opts()).not.toBeNull();
    const other = [...opts().querySelectorAll('[role="radio"]')].find((b) => b.getAttribute("aria-checked") === "false" && !b.disabled);
    await click(other);
    expect(other.getAttribute("aria-checked")).toBe("true");
    expect(opts()).not.toBeNull();
    await click(tray().querySelector(".p2-tray-back"));
    expect(opts()).toBeNull();

    // a switch: one tap, its state in aria-checked
    const after = () => tray().querySelector('[role="switch"][aria-label="Строка для письма после каждой строки"]');
    expect(after().getAttribute("aria-checked")).toBe("false");
    await click(after());
    expect(after().getAttribute("aria-checked")).toBe("true");

    // the page's own actions come first, straight in the tray; the last page cannot be deleted from the editor
    const tools = [...tray().querySelectorAll(".p2-tray-tools > button")].map((b) => b.getAttribute("aria-label"));
    expect(tools.slice(0, 3)).toEqual(["Добавить страницу", "Копия страницы", "Удалить страницу из тетради"]);
    expect(tray().querySelector('[aria-label="Удалить страницу из тетради"]').disabled).toBe(true);
    // the page is chosen: its tab is on, the label says so; the floating zoom pill is gone, the bar has undo and «по странице»
    expect(host.querySelector('[data-testid="propis2-page-tab"]').getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector('[data-testid="propis2-tray-label"]').textContent).toBe("Страница 1 из 1");
    expect(host.querySelector(".p2-zoom")).toBeNull();
    expect(host.querySelector('.p2-bar [aria-label="Отменить"]')).not.toBeNull();

    // a row chosen while typing: the insert tools and the row's tools
    await typeInField(host, "мама");
    expect(host.querySelector('[data-overlay="hint"]')).toBeNull(); // gone once typing
    expect(tray().getAttribute("aria-label")).toBe("Строка 1");
    expect(tray().querySelector('[aria-label="Вставить текст из буфера обмена"]')).not.toBeNull();
    await click(tray().querySelector('button[aria-label="Повтор"]'));
    expect(tray().querySelector('[role="radiogroup"][aria-label="Повтор"]')).not.toBeNull();
    await click(tray().querySelector(".p2-tray-back"));
    // the row is marked on the sheet (tint + bar), the label names it, the page tab is off
    expect(host.querySelector('[data-overlay="block"]')).not.toBeNull();
    expect(host.querySelector('[data-testid="propis2-tray-label"]').textContent).toBe("Образец · строка 1");
    expect(host.querySelector('[data-testid="propis2-page-tab"]').getAttribute("aria-pressed")).toBe("false");
    // the page tab chooses the page again: the page's tools are back
    await click(host.querySelector('[data-testid="propis2-page-tab"]'));
    expect(tray().getAttribute("aria-label")).toBe("Страница");
    expect(host.querySelector('[data-overlay="block"]')).toBeNull();

    await act(async () => { root.unmount(); await tick(300); });
    host.remove();
  });
});
