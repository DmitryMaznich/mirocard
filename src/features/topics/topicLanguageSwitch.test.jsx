import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ModePickerScreen from "@/features/home/ModePickerScreen";
import { resolveModeSelection } from "@/features/session/useSessionEngine.js";
import { lessonLanguage } from "@/topics/lessonLanguage.js";
import { useAppStore } from "@/core/store";
import { setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import topic from "../../../tools/print_letters/topic.json";

const mocks = vi.hoisted(() => ({ preview: true }));
vi.mock("@/core/topicUiPreview", async (original) => ({ ...(await original()), useTopicUiPreview: () => ({ enabled: mocks.preview, setEnabled: () => true }) }));
vi.mock("@/core/linkUtils", async () => {
  const { useAppStore: store } = await import("@/core/store");
  return { persistStudentTopicLink: async (s, t, patch) => store.getState().upsertStudentTopicLink(s, t, patch) };
});

let root, host;
const initial = useAppStore.getState();
const params = () => useAppStore.getState().studentTopicLinks.kid_print_letters?.params ?? {};
const button = () => host.querySelector(".topic-lang-btn");
const sample = () => host.querySelector(".topic-lang-sample")?.textContent;
const tap = (el) => act(async () => el.click());
const pick = async (name) => { await tap(button()); await tap([...host.querySelectorAll(".topic-lang-option")].find((el) => el.textContent.includes(name))); };
async function open(record = topic, student = "kid") {
  useAppStore.setState({ activeStudentId: student, activeTopicId: record.meta.id, activeTextId: null, students: [{ id: "kid", name: "A" }, { id: "other", name: "B" }],
    topicRecords: [structuredClone(record)], sessions: [], studentTopicLinks: { kid_print_letters: { params: { level: "free" } } } });
  await act(async () => root.render(<ModePickerScreen />));
}
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true; mocks.preview = true;
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setUiLanguage("ru"); useAppStore.setState(initial, true); });

it("follows the app until moved, then stays; the app's own language makes it follow again", async () => {
  await open();
  expect(button().textContent).toContain("Русский");
  expect(sample()).toBe("ГТ");
  // «Пишу на экране» is where learning starts, not a test
  expect([...host.querySelectorAll(".topic-ui-exercise strong")].map((el) => el.textContent)).toEqual(["Пишу на экране", "Конструктор", "Почини букву"]);
  expect(host.querySelector(".topic-ui-exercise-section, .topic-ui-exercise--test")).toBeNull();
  await act(async () => setUiLanguage("en"));
  expect(button().textContent).toContain("English");
  expect(sample()).toBe("AW");

  await pick("Slovenščina");
  expect(params()).toEqual({ level: "free", topicContentLanguage: "sl" });
  expect(host.querySelector(".topic-lang-menu")).toBeNull();
  expect(button().className).toContain("--chosen");
  expect(sample()).toBe("ČŠ");
  await act(async () => setUiLanguage("ru"));
  expect(button().textContent).toContain("Slovenščina");

  await tap(button());
  expect([...host.querySelectorAll(".topic-lang-option")].map((el) => el.textContent)).toEqual(["Русскийкак в приложении", "Slovenščina", "English"]);
  await tap(host.querySelectorAll(".topic-lang-option")[0]);
  expect(params().topicContentLanguage).toBeNull();
  await act(async () => setUiLanguage("en"));
  expect(button().textContent).toContain("English");
});

it("is kept per student, and a lesson starts in it whatever the mode's settings hold", async () => {
  await open();
  await pick("Slovenščina");
  const link = useAppStore.getState().studentTopicLinks.kid_print_letters;
  const mode = topic.modes.find((m) => m.id === "screen_write");
  expect(resolveModeSelection(topic, mode, { params: { ...link.params, writingLang: "en" } }, false, null).sessionParams.writingLang).toBe("sl");
  expect(resolveModeSelection(topic, mode, { params: { writingLang: "en" } }, false, null).sessionParams.writingLang).toBe("ru");
  await act(async () => useAppStore.setState({ activeStudentId: "other" }));
  expect(button().textContent).toContain("Русский");
});

it("closes on a tap outside and on Escape; stands in the older header too", async () => {
  mocks.preview = false;
  await open();
  for (const close of [() => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })), () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }))]) {
    await tap(button());
    expect(host.querySelector(".topic-lang-menu")).toBeTruthy();
    await act(async () => close());
    expect(host.querySelector(".topic-lang-menu")).toBeNull();
  }
});

it("is not shown for a topic of one language or without a student; an unknown language reads as English", async () => {
  const one = structuredClone(topic);
  delete one.meta.lessonLanguages;
  await open(one);
  expect(button()).toBeNull();
  await open(topic, null);
  expect(button()).toBeNull();
  setUiLanguage("sl");
  expect(lessonLanguage({ meta: { lessonLanguages: { ru: {}, en: {} } } }, {})).toBe("en");
  expect(lessonLanguage(topic, { topicContentLanguage: "xx" })).toBe("sl");
});
