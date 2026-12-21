import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFile } from "node:fs/promises";
import { getDb } from "@/core/db";
import { useAppStore } from "@/core/store";
import { writeTopicUiPreview } from "@/core/topicUiPreview";
import { getTopicRecord } from "@/topics/topicLoader";
import { fetchCatalog } from "./catalogService";
import TopicLibraryScreen from "./TopicLibraryScreen";

vi.mock("@/shared/components/TopicCover", () => ({ default: () => <span className="test-cover" /> }));
vi.mock("./catalogService", async (original) => ({ ...(await original()), fetchCatalog: vi.fn(async () => ({ decks: [
  { id: "ordinary", title: "Обычная тема", version: "1", access: "free" },
  { id: "reading", title: "Чтение", version: "1", access: "free" },
  { id: "later", title: "Аист", version: "1", access: "free", comingSoon: true },
] })) }));
vi.mock("./topicLanguageChoice", async (original) => ({ ...(await original()), requestTopicLanguage: vi.fn(async () => false) }));

describe("preview library preserves selection and visibility rules", () => {
  let root, host;
  const scope = "account:preview-library";
  const topic = (id, renderer = "comparison", extra = {}) => ({ meta: { id, renderer, title: id, version: "1", ...extra }, cards: [], modes: [{ id: "first" }, { id: "second" }] });
  beforeEach(() => {
    writeTopicUiPreview(scope, false);
    useAppStore.setState({ screen: "home", account: { id: "preview-library" }, token: "test", activeStudentId: "student",
      students: [{ id: "student", name: "Ученик" }], activeTopicId: null, activeModeId: null,
      sessions: [], activeSessionSnapshot: null, topicRecords: [topic("ordinary"), topic("reading", "reading")],
      ownedTopics: [{ topicId: "ordinary", source: "free" }, { topicId: "reading", source: "free" }],
      studentTopicLinks: {}, builtinVisibility: {}, archivedTopicIds: [],
    });
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); writeTopicUiPreview(scope, false); useAppStore.setState({ account: null, token: null }); });
  async function mount(props) { await act(async () => root.render(<TopicLibraryScreen {...props} />)); }

  it("keeps the legacy topic selection returning to Home by default", async () => {
    await mount();
    expect(host.querySelector(".topic-ui-installed-grid")).toBeNull();
    await act(async () => host.querySelector(".topic-tile-row").click());
    expect(useAppStore.getState().screen).toBe("home");
  });

  it("opens reading through its text picker and ordinary themes through their modes", async () => {
    writeTopicUiPreview(scope, true);
    await mount({ embedded: true });
    await act(async () => host.querySelector('[data-topic-id="reading"] .topic-ui-topic-open').click());
    expect(useAppStore.getState().screen).toBe("texts");
    await act(async () => host.querySelector('[data-topic-id="ordinary"] .topic-ui-topic-open').click());
    expect(useAppStore.getState().screen).toBe("modes");
    expect(useAppStore.getState().activeTopicId).toBe("ordinary");
  });

  it("does not expose unowned or hidden themes and keeps alphabetical order", async () => {
    writeTopicUiPreview(scope, true);
    useAppStore.setState({ topicRecords: [topic("ordinary"), topic("reading", "reading"), topic("private-other-account"), topic("hidden", "comparison", { hidden: true })],
      sessions: [{ studentId: "other", topicId: "reading", completedAt: "2026-11-09T00:00:00Z" },
        { studentId: "student", topicId: "ordinary", completedAt: "2026-11-01T00:00:00Z" }] });
    await mount({ embedded: true });
    expect(host.querySelector('[data-topic-id="private-other-account"]')).toBeNull();
    expect(host.querySelector('[data-topic-id="hidden"]')).toBeNull();
    // The latest topic is in the «Продолжить» card above; the grid does not
    // mark or move it — a topic keeps its alphabetical place («5 из 5», a
    // counter rather than a topic, closes the grid — tested below).
    expect(host.querySelector(".topic-ui-tile--recent")).toBeNull();
    const order = [...host.querySelectorAll(".topic-ui-installed-grid article")].map((tile) => tile.dataset.topicId)
      .filter((id) => id !== "streak_tracker");
    expect(order).toEqual([...order].sort((x, y) => host.querySelector(`[data-topic-id="${x}"] strong`).textContent
      .localeCompare(host.querySelector(`[data-topic-id="${y}"] strong`).textContent, "ru")));
    expect(host.querySelector(".topic-ui-add-tile")).not.toBeNull();
  });

  it("puts the «5 из 5» counter after the topics", async () => {
    writeTopicUiPreview(scope, true);
    const counter = topic("streak_tracker");
    counter.meta.title = { ru: "5 из 5" };
    counter.meta.builtin = true;
    useAppStore.setState({ topicRecords: [counter, topic("ordinary"), topic("reading", "reading")] });
    await mount({ embedded: true });
    const order = [...host.querySelectorAll(".topic-ui-installed-grid article")].map((tile) => tile.dataset.topicId);
    expect(order.at(-1)).toBe("streak_tracker");
  });

  it("opens the «Добавить тему» hint once while only built-in topics are installed", async () => {
    writeTopicUiPreview(scope, true);
    localStorage.removeItem("mirocard:hint:addTopic:seen");
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    useAppStore.setState({ topicRecords: [topic("streak_tracker", "comparison", { builtin: true })], ownedTopics: [] });
    await mount({ embedded: true });
    expect(host.querySelector(".topic-ui-add-tile--spotlight")).not.toBeNull();
    expect(document.querySelector(".screen-hints__card p").textContent).toBe("Добавьте нужную вам тему из каталога");
    await act(async () => document.querySelector(".screen-hints__primary").click());
    expect(document.querySelector(".screen-hints")).toBeNull();
    act(() => root.unmount()); root = createRoot(host);
    await mount({ embedded: true });
    expect(document.querySelector(".screen-hints")).toBeNull();
    useAppStore.setState({ topicRecords: [topic("streak_tracker", "comparison", { builtin: true }), topic("ordinary")],
      ownedTopics: [{ topicId: "ordinary", source: "free" }] });
    await act(async () => {});
    expect(host.querySelector(".topic-ui-add-tile--spotlight")).toBeNull();
    localStorage.removeItem("mirocard:hint:addTopic:seen");
    vi.unstubAllGlobals();
  });

  it("lists only topics not added yet in the catalog, the rest one tap away", async () => {
    writeTopicUiPreview(scope, true);
    useAppStore.setState({ topicRecords: [topic("ordinary")], ownedTopics: [{ topicId: "ordinary", source: "free" }] });
    await mount();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const listed = () => [...host.querySelectorAll(".topic-ui-catalog-list article")].map((row) => row.dataset.topicId);
    expect(listed()).toContain("reading");
    expect(listed()).not.toContain("ordinary");
    await act(async () => host.querySelector(".topic-ui-show-installed").click());
    expect(listed()).toContain("ordinary");
  });

  it("keeps topics still in the works under one «Готовятся» line", async () => {
    writeTopicUiPreview(scope, true);
    useAppStore.setState({ topicRecords: [], ownedTopics: [] });
    await mount();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });
    const listed = () => [...host.querySelectorAll(".topic-ui-catalog-list article")].map((row) => row.dataset.topicId);
    expect(listed()).toEqual(["ordinary", "reading"]);
    const toggle = [...host.querySelectorAll(".topic-ui-show-installed")].find((button) => button.textContent.includes("(1)"));
    await act(async () => toggle.click());
    expect(listed()).toEqual(["ordinary", "reading", "later"]);
  });

  it("installs the published Slovenian deck and offers to open it", async () => {
    const catalog = JSON.parse(await readFile("public/decks/catalog.json", "utf8"));
    const entry = catalog.decks.find(({ id }) => id === "learn_slovene");
    const { url, ...publicEntry } = entry;
    const archive = await readFile(url.replace("./decks/", "public/decks/"));
    vi.mocked(fetchCatalog).mockResolvedValueOnce({ decks: [publicEntry] });
    writeTopicUiPreview(scope, true);
    useAppStore.setState({
      topicRecords: [],
      ownedTopics: [{ topicId: entry.id, source: "paid" }],
    });
    const download = vi.fn(async () => new Response(new Uint8Array(archive), {
      headers: { "Content-Length": String(archive.length) },
    }));
    vi.stubGlobal("fetch", download);
    try {
      await mount();
      const tile = () => host.querySelector('[data-topic-id="learn_slovene"]');
      await vi.waitFor(() => expect(tile()).not.toBeNull());
      await act(async () => tile().querySelector(".topic-ui-get--install").click());
      await vi.waitFor(() => {
        expect(tile().querySelector('[role="alert"]')?.textContent).toBeUndefined();
        expect(tile().querySelector(".topic-ui-get--install")).toBeNull();
      });
      expect(download).toHaveBeenCalledWith(expect.stringContaining("/api/decks/learn_slovene/download"), expect.anything());
      expect((await getTopicRecord(await getDb(), entry.id)).meta.version).toBe(entry.version);
      expect(tile().querySelector(".topic-ui-get--open")).not.toBeNull();
      await mount({ embedded: true });
      expect(tile().closest(".topic-ui-installed-grid")).not.toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("does not navigate into a language package that was not installed", async () => {
    writeTopicUiPreview(scope, true);
    const record = topic("ordinary");
    record.languageContract = { defaultLanguage: "ru", packages: { ru: { modeIds: ["first"] } } };
    useAppStore.setState({ topicRecords: [record] });
    await mount({ embedded: true });
    await act(async () => host.querySelector('[data-topic-id="ordinary"] .topic-ui-topic-open').click());
    expect(useAppStore.getState().screen).toBe("home");
    expect(useAppStore.getState().activeTopicId).toBeNull();
  });
});
