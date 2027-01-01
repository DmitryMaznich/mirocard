// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { getUiLanguage, setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import FirstLanguageScreen from "./FirstLanguageScreen";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => { vi.restoreAllMocks(); setUiLanguage("ru"); });

async function open(props) {
  const host = document.createElement("div");
  const root = createRoot(host);
  const onDone = vi.fn();
  await act(async () => root.render(<FirstLanguageScreen onDone={onDone} {...props} />));
  const text = (selector) => host.querySelector(selector).textContent;
  return { host, root, onDone, text, rows: [...host.querySelectorAll("[role=option]")], selected: () => text("[aria-selected=true]") };
}

it("starts on the likeliest language, speaks the one in the middle and keeps the choice", async () => {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(["de-DE"]);
  const { host, root, onDone, text, rows, selected } = await open();
  expect(rows.map((r) => r.textContent)).toEqual(["Русский", "English", "Slovenščina"]);
  expect(selected()).toBe("English");
  expect(text("h1")).toBe("Hello!");
  expect(text(".first-lang__note")).toContain("Early version");
  await act(async () => rows[2].click());
  expect([selected(), text("h1"), text("button"), text(".first-lang__note")]).toEqual(["Slovenščina", "Pozdravljeni!", "Nadaljuj", ""]);
  await act(async () => host.querySelector("button").click());
  expect(getUiLanguage()).toBe("sl");
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce());
  await act(async () => root.unmount());
});

it("a long list is alphabetical; arrows and typing move along it", async () => {
  const languages = ["Svenska", "Deutsch", "English", "Español", "Français", "Italiano", "Polski"].map((nativeName, i) => ({ code: `x${i}`, nativeName }));
  const { host, root, rows, selected } = await open({ languages });
  expect(rows[0].textContent).toBe("Deutsch");
  expect(selected()).toBe("Svenska");
  const press = (key) => act(async () => host.querySelector("[role=listbox]").dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
  await press("f");
  expect(selected()).toBe("Français");
  await press("ArrowUp");
  expect(selected()).toBe("Español");
  await act(async () => root.unmount());
});
