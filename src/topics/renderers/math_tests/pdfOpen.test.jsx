// @vitest-environment jsdom
// After «Сохранить PDF» the file is not opened by itself: «Открыть PDF» offers it (owner, 2026-12-07); on Android it
// goes to «Загрузки» (the phone offers to open it) and there is no «Открыть» (it would download a second copy).
import { describe, expect, it, vi, beforeEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
const opened = vi.fn();
let android = false;
vi.mock("@/handwriting/printPdf.js", () => ({ openPdf: (...a) => opened(...a), pdfSavesOnDevice: () => android }));
vi.mock("./pdf.js", () => ({ makeTestPdf: async () => new Blob(["%PDF"], { type: "application/pdf" }), pdfFileName: (t) => `${t}.pdf` }));
import PdfDialog from "./PdfDialog.jsx";
import { LIBRARY, libraryTest } from "./store.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.ResizeObserver ??= class { observe() {} disconnect() {} };
URL.createObjectURL ??= () => "blob:x";
URL.revokeObjectURL ??= () => {};
const button = (el, text) => [...el.querySelectorAll("button")].find((b) => b.textContent === text);

async function flow() {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => root.render(<PdfDialog test={libraryTest(LIBRARY.find((e) => e.id === "dailyA"))} onClose={() => {}} />));
  await act(async () => button(el, "Сохранить PDF").click()); // made
  await act(async () => button(el, "Сохранить PDF").click()); // saved
  return { el, root };
}

describe("math_tests: the PDF after saving", () => {
  beforeEach(() => { opened.mockClear(); delete navigator.canShare; });
  it("offers «Открыть PDF» and opens only on that tap", async () => {
    android = false;
    const { el, root } = await flow();
    expect(opened).not.toHaveBeenCalled();
    await act(async () => button(el, "Открыть PDF").click());
    expect(opened).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });
  it("Android: into «Загрузки», no «Открыть PDF»", async () => {
    android = true;
    const { el, root } = await flow();
    expect(el.textContent).toContain("«Загрузки»");
    expect(button(el, "Открыть PDF")).toBeUndefined();
    act(() => root.unmount());
  });
});
