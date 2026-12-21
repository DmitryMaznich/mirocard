// @vitest-environment jsdom
// The yellow «Ученик начал решать…» over the constructor (owner, 2026-12-07): it can be closed, and it is shown
// only while the half-solved sheet still belongs to the test — after an edit or «Новые числа» it is gone.
import { describe, expect, it } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import Editor from "./Editor.jsx";
import { LIBRARY, libraryTest, sheetSignature } from "./store.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };

describe("math_tests: the half-solved note in the constructor", () => {
  it("closes with ×", async () => {
    const test = libraryTest(LIBRARY.find((e) => e.id === "dailyA"));
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(<Editor test={test} onChange={() => {}} onBack={() => {}} onSolve={() => {}} draftNote />));
    expect(el.textContent).toContain("Ученик начал решать");
    await act(async () => el.querySelector('[aria-label="Закрыть"]').click());
    expect(el.textContent).not.toContain("Ученик начал решать");
    act(() => root.unmount());
  });

  it("«Новые числа» or an edit make the draft another sheet's (the note's condition in index.jsx)", () => {
    const test = libraryTest(LIBRARY.find((e) => e.id === "dailyA"));
    const base = sheetSignature(test);
    expect(sheetSignature({ ...test, blocks: test.blocks.map((b, i) => (i === 0 ? { ...b, seed: b.seed + 1 } : b)) })).not.toBe(base);
    expect(sheetSignature({ ...test, blocks: test.blocks.slice(1) })).not.toBe(base);
    expect(sheetSignature({ ...test, title: "Другое имя" })).toBe(base); // a new name keeps the sheet: the note stays
  });
});
