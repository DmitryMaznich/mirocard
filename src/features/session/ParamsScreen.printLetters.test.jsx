import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ParamsScreen from "./ParamsScreen";
import { useAppStore } from "@/core/store";
import { setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import topic from "../../../tools/print_letters/topic.json";

vi.mock("@/core/topicUiPreview", async (original) => ({ ...(await original()), useTopicUiPreview: () => ({ enabled: true, setEnabled: () => true }) }));
const mocks = vi.hoisted(() => ({ persist: vi.fn() }));
vi.mock("@/core/linkUtils", () => ({ persistStudentTopicLink: mocks.persist }));
vi.mock("@/features/timer/TimerContext", () => ({ useTimer: () => ({ markSessionStart: vi.fn() }) }));

let root, host;
const initial = useAppStore.getState();
async function open(language, params) {
  setUiLanguage(language);
  useAppStore.setState({ activeStudentId: "kid", activeTopicId: "print_letters", activeModeId: "screen_write", activeTextId: null,
    students: [{ id: "kid", name: "A" }], topicRecords: [structuredClone(topic)], sessions: [],
    studentTopicLinks: params ? { kid_print_letters: { params } } : {}, screen: "params", sessionReturnScreen: null });
  await act(async () => root.render(<ParamsScreen />));
}
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true; vi.clearAllMocks();
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); setUiLanguage("ru"); useAppStore.setState(initial, true); });

it("«Язык букв» starts as the app's language and shows that language's letters", async () => {
  await open("sl");
  expect(host.textContent).toContain("Jezik črk");
  expect(host.textContent).toContain("ILTEFHAVNMKZŽOCČGSŠDPBRJU");
  expect(host.textContent).not.toMatch(/[А-Яа-я]/);
});

it("settings saved before the choice existed stay Russian", async () => {
  await open("sl", { letters: ["Г", "Т"], level: "gradual" });
  expect(host.textContent).toContain("ГТЧПНИ");
  expect(host.textContent).not.toContain("ILTEFH");
});
