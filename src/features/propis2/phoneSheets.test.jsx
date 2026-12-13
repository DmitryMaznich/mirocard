import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { api } from "@/core/api";
import { openDb } from "@/core/db";
import { useAppStore } from "@/core/store";
import Propis2Home from "./Propis2Home.jsx";

// Step 4 of the builder audit (owner 2026-12-13, docs/mockups/propis2-builder-2026-12-13): on a phone the strip above the keyboard keeps
// only what types at the caret and «Строка N»; the row and the page settings open as sheets from the bottom.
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

describe("propis2 constructor on a phone: sheets", () => {
  let mm;
  beforeEach(() => {
    vi.spyOn(api, "get").mockRejectedValue(new Error("offline"));
    useAppStore.setState({ topicRecords: [deckRecord()], activeTopicId: "propis2", screen: "params" });
    mm = window.matchMedia;
    // a phone: the phone query matches, the computer one does not
    window.matchMedia = (q) => ({ matches: q.includes("max-width: 640px"), addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} });
    return () => { window.matchMedia = mm; };
  });

  it("the page settings are in the «Страница» sheet, the row settings in the «Строка N» sheet", async () => {
    const db = await openDb("p2phone-" + Date.now() + Math.random());
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => { root.render(<Propis2Home db={db} />); await tick(); });
    await click(host.querySelector('[aria-label="Новая тетрадь"]'));
    expect(host.querySelector('[data-testid="propis2-editor"]').className).toContain("propis2-editor2--phone");

    // no page setting on the screen until the sheet is open
    expect(host.querySelector('[aria-label="Тип бумаги"]')).toBeNull();
    await click(host.querySelector('[data-testid="propis2-page-sheet-btn"]'));
    const sheet = () => host.querySelector('[data-testid="propis2-sheet"]');
    expect(sheet()).not.toBeNull();
    expect(sheet().querySelector('[aria-label="Тип бумаги"]')).not.toBeNull();
    expect(sheet().querySelector('[aria-label="Формат"]')).not.toBeNull();
    // a toggle is a switch: its state is aria-checked
    const after = () => sheet().querySelector('[role="switch"][aria-label="Строка для письма после каждой строки"]');
    expect(after().getAttribute("aria-checked")).toBe("false");
    await click(after());
    expect(after().getAttribute("aria-checked")).toBe("true");
    // the last page cannot be deleted from the editor
    expect(sheet().querySelector('[aria-label="Удалить страницу из тетради"]').disabled).toBe(true);
    await click(sheet().querySelector('[aria-label="Закрыть"]'));
    expect(sheet()).toBeNull();

    // above the keyboard: what types at the caret, and «Строка» — off until a row is chosen
    const rowBtn = () => host.querySelector('[data-testid="propis2-row-sheet-btn"]');
    expect(rowBtn().disabled).toBe(true);
    expect(host.querySelector('button[aria-label="Повтор"]')).toBeNull(); // the row settings left the strip
    await typeInField(host, "мама");
    expect(rowBtn().disabled).toBe(false);
    expect(rowBtn().textContent).toContain("Строка 1");
    await click(rowBtn());
    expect(sheet().querySelector('[data-testid="propis2-row-panel"]')).not.toBeNull();
    expect(sheet().querySelector('[role="radiogroup"][aria-label="Повтор"]')).not.toBeNull();
    // a tap on the dimmed page closes it
    await click(host.querySelector(".p2-sheet-bg"));
    expect(sheet()).toBeNull();

    await act(async () => { root.unmount(); await tick(300); });
    host.remove();
  });
});
