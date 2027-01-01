// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { getUiLanguage, setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import FirstLanguageScreen from "./FirstLanguageScreen";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { vi.restoreAllMocks(); setUiLanguage("ru"); });

it("offers each language in its own words, the draft one marked, and keeps the choice", async () => {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["de-DE"]);
  const host = document.createElement("div");
  const root = createRoot(host);
  const onDone = vi.fn();
  await act(async () => root.render(<FirstLanguageScreen onDone={onDone} />));
  const buttons = [...host.querySelectorAll("button")];
  expect(buttons.map((b) => b.querySelector("b").textContent)).toEqual(["English", "Русский", "Slovenščina"]);
  expect(buttons.map((b) => Boolean(b.querySelector("small")))).toEqual([true, false, false]);
  expect(host.querySelector("h1").textContent).toContain("Choose your language");
  await act(async () => buttons[0].click());
  expect(getUiLanguage()).toBe("en");
  expect(onDone).toHaveBeenCalledOnce();
  await act(async () => root.unmount());
});
