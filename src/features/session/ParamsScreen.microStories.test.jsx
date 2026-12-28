import { act } from "react";
import { createRoot } from "react-dom/client";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import ParamsScreen from "./ParamsScreen";
import { useAppStore } from "@/core/store";
import { setUiLanguage } from "@/shared/i18n/uiLanguage.js";

const mocks = vi.hoisted(() => ({ persist: vi.fn(), start: vi.fn() }));
vi.mock("@/core/linkUtils", () => ({ persistStudentTopicLink: mocks.persist }));
vi.mock("@/features/timer/TimerContext", () => ({ useTimer: () => ({ markSessionStart: mocks.start }) }));
const zip = await JSZip.loadAsync(await readFile("public/decks/reading_short_stories_v2.1.0.zip"));
const topic = JSON.parse(await zip.file("topic.json").async("string"));
const initial = useAppStore.getState();
let root, host;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.clearAllMocks(); setUiLanguage("ru");
  useAppStore.setState({ activeStudentId: "kid", activeTopicId: topic.meta.id, activeModeId: "story_quiz", activeTextId: topic.texts[0].id,
    students: [{ id: "kid", name: "Миша" }], topicRecords: [structuredClone(topic)], sessions: [],
    studentTopicLinks: { [`kid_${topic.meta.id}`]: { params: {}, videoRewardEnabled: false } }, screen: "params", sessionReturnScreen: null });
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); useAppStore.setState(initial, true); });

it("opens the real micro-story settings and starts the default sixteen stories with valid name-first questions", async () => {
  await act(async () => root.render(<ParamsScreen />));
  // The micro-stories are a shelf of covers in three levels, not a list.
  expect(host.querySelectorAll('.mss-cover input')).toHaveLength(16);
  expect([...host.querySelectorAll('.mss-level__head b')].map((b) => b.textContent)).toEqual(["Шаг за шагом", "Что-то случилось", "Вдвоём"]);
  expect(host.textContent).toContain("Мяч под стулом");
  expect(host.textContent).not.toContain("Понятия");
  expect(host.querySelector('.story-quiz-param__invalid')).toBeNull();
  const start = [...host.querySelectorAll('button')].find(button => button.textContent.trim() === "Начать занятие");
  expect(start).toBeTruthy(); expect(start.disabled).toBe(false);
  await act(async () => start.click());
  expect(mocks.persist).toHaveBeenCalledWith("kid", topic.meta.id, expect.objectContaining({
    params: expect.objectContaining({ storyStage: "micro", selectedMicroStories: [] }),
  }));
  expect(useAppStore.getState().screen).toBe("session");
});

it("switches to the twelve previous stories without the three-question rule breaking them", async () => {
  await act(async () => root.render(<ParamsScreen />));
  const extended = [...host.querySelectorAll('button')].find(button => button.textContent.trim() === "Прежние рассказы: подлиннее");
  expect(extended).toBeTruthy();
  await act(async () => extended.click());
  expect(host.querySelectorAll('.story-selection-options input')).toHaveLength(13);
  expect(host.querySelector('.story-quiz-param__invalid')).toBeNull();
});

it("selects one hero's stories from the shelf and keeps [] for all", async () => {
  await act(async () => root.render(<ParamsScreen />));
  const hero = [...host.querySelectorAll('.mss-hero')].find((button) => button.textContent.endsWith("Вова"));
  await act(async () => hero.click());
  const checked = [...host.querySelectorAll('.mss-cover input')].filter((input) => input.checked).map((input) => input.getAttribute("aria-label"));
  expect(checked).toEqual(["Мяч под стулом", "Грязные сапоги", "Лужа на дорожке", "Игра с папой"]);
  expect(host.querySelector('.mss-summary').textContent).toBe("Выбрано: 4 рассказа");
  await act(async () => [...host.querySelectorAll('.mss-hero')][0].click());
  expect(host.querySelector('.mss-summary').textContent).toBe("Все 16 рассказов");
});

it("starts integrated reading with the chosen micro stories and reading options", async () => {
  useAppStore.setState({ activeModeId: "read_stories" });
  await act(async () => root.render(<ParamsScreen />));
  const click = async selector => act(async () => host.querySelector(selector).click());
  const dialog = host.querySelector("dialog");
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; };
  expect(host.querySelector(".count").textContent).toBe("Все 16");
  expect(host.querySelector(".mss-cover")).toBeNull();
  await click(".pick");
  await click(".bulk");
  expect(host.querySelector("dialog .primary").disabled).toBe(true);
  await click("dialog label:nth-child(4) input");
  await click("dialog .primary");
  await click("fieldset:first-child button:last-child");
  await click("fieldset:nth-child(2) button:first-child");
  await click("main .primary");
  expect(mocks.persist).toHaveBeenCalledWith("kid", topic.meta.id, expect.objectContaining({
    params: expect.objectContaining({ storyStage: "micro", selectedMicroStories: ["micro_ball"],
      questionSet: "find", textStyle: "syllables" }),
  }));
});

it("saves the standalone exercise settings and prize independently of the reader", async () => {
  useAppStore.setState({
    activeModeId: "story_forms",
    students: [{ id: "kid", name: "Миша", rewardVideos: [{ id: "test" }] }],
  });
  await act(async () => root.render(<ParamsScreen />));
  const select = host.querySelector(".forms-category select");
  expect(select.options).toHaveLength(6);
  expect(host.textContent).not.toContain("Количество заданий");
  expect(host.querySelector(".video-prize-card")).toBeTruthy();
  await act(async () => {
    select.value = "verbs";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await act(async () => host.querySelector(".pair button:last-child").click());
  await act(async () => host.querySelector(".video-prize-card__head .param-toggle").click());
  await act(async () => host.querySelector(".video-prize-card .enum-btn:last-child").click());
  await act(async () => host.querySelector(".video-prize-card__head .param-toggle").click());
  await act(async () => host.querySelector("main .primary").click());
  expect(mocks.persist).toHaveBeenCalledWith("kid", topic.meta.id, expect.objectContaining({
    answersPerStar: 3, videoRewardEnabled: false,
    params: expect.objectContaining({ byMode: expect.objectContaining({
      story_forms: { formsSkill: "verbs", formsAnswer: "ending" },
    }) }),
  }));
});

it("requires adult approval before starting a story with a video reward", async () => {
  useAppStore.setState({ activeModeId: "read_stories", students: [{ id: "kid", rewardVideos: ["video"] }] });
  await act(async () => root.render(<ParamsScreen />));
  const button = label => [...host.querySelectorAll("button")].find(b => b.textContent.trim() === label);
  await act(async () => button("Вкл").click());
  expect(button("80%").getAttribute("aria-pressed")).toBe("true");
  await act(async () => button("Начать занятие").click());
  expect(mocks.persist).not.toHaveBeenCalled();
  expect(useAppStore.getState().screen).toBe("params");
  expect(host.textContent).toContain("PIN");
});
