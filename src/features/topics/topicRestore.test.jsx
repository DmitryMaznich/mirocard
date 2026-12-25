import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getDb, kv } from "@/core/db";
import { api } from "@/core/api";
import { useAppStore } from "@/core/store";
import { writeTopicUiPreview } from "@/core/topicUiPreview";
import { fetchCatalogTopic } from "./catalogService";
import { REMOVED_PREFIX, missingTopicEntries, restoreBytes, restoreLanguages, useTopicRestore } from "./topicRestore";
import TopicLibraryScreen from "./TopicLibraryScreen";

const MB = 1024 * 1024;
const entry = (id, extra = {}) => ({ id, title: id, version: "1", access: "free", bytes: MB, ...extra });
const topic = (id, extra = {}) => ({ meta: { id, renderer: "comparison", title: id, version: "1", ...extra }, cards: [], modes: [{ id: "first" }] });
const DECKS = [entry("one"), entry("two", { access: "paid" }), entry("three"), entry("never-added")];

vi.mock("@/shared/components/TopicCover", () => ({ default: () => <span /> }));
vi.mock("@/core/syncApi", async (original) => ({ ...(await original()), pushOp: vi.fn(async () => {}) }));
vi.mock("./catalogService", async (original) => ({ ...(await original()),
  fetchCatalog: vi.fn(async () => ({ decks: DECKS })), fetchCatalogTopic: vi.fn() }));

describe("what can be restored", () => {
  it("takes owned topics the catalog still gives and the device does not have", () => {
    const decks = [...DECKS, entry("soon", { comingSoon: true }), entry("old", { status: "archived" }), entry("secret", { hidden: true })];
    const ownedTopics = ["one", "two", "soon", "old", "secret", "imported"].map((topicId) => ({ topicId, source: "free" }))
      .concat({ topicId: "three", source: "request" });
    expect(missingTopicEntries({ decks, ownedTopics, topicRecords: [topic("one")] }).map((e) => e.id)).toEqual(["two"]);
  });

  it("downloads the languages the students used and counts them", () => {
    const languages = { ru: { bytes: 10 }, sl: { bytes: 20 } };
    const deck = entry("lang", { bytes: undefined, languageDownload: { core: { bytes: 5 }, languages } });
    const link = (studentId, code) => ({ studentId, topicId: "lang", params: { topicContentLanguage: code } });
    const both = { studentTopicLinks: { a: link("a", "sl"), b: link("b", "ru") } };
    expect(restoreLanguages(deck, both)).toEqual(["sl", "ru"]);
    expect(restoreBytes([deck], both)).toBe(35);
    expect(restoreLanguages(deck, { settings: { cardLanguage: "sl" } })).toEqual(["sl"]);
    expect(restoreBytes([entry("x", { bytes: undefined })], {})).toBeNull();
  });
});

describe("«Мои темы» after the browser dropped the storage", () => {
  let root, host, accountId, run = 0;
  beforeEach(() => {
    accountId = `restore-${run += 1}`;
    writeTopicUiPreview(`account:${accountId}`, true);
    localStorage.setItem("mirocard:hint:addTopic:seen", "1");
    vi.spyOn(api, "get").mockResolvedValue({ kv: [] });
    vi.mocked(fetchCatalogTopic).mockReset().mockImplementation(async (deck) => topic(deck.id));
    useTopicRestore.setState({ accountId: null, dismissed: [], removed: [], running: false, failedIds: [], noSpace: false });
    useAppStore.setState({ screen: "home", account: { id: accountId }, token: "t", activeStudentId: "s", topicRecords: [], sessions: [],
      ownedTopics: ["one", "two", "three"].map((topicId) => ({ topicId, source: "free" })), studentTopicLinks: {}, archivedTopicIds: [], builtinVisibility: {} });
    host = document.createElement("div"); document.body.append(host); root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.restoreAllMocks(); useAppStore.setState({ account: null, token: null, topicRecords: [], ownedTopics: [] }); });
  const mount = async (props = { embedded: true }) => {
    await act(async () => root.render(<TopicLibraryScreen {...props} />));
    await vi.waitFor(() => expect(useTopicRestore.getState().accountId).toBe(accountId));
    await act(async () => {});
  };
  const missing = () => [...host.querySelectorAll(".topic-ui-tile--missing")].map((tile) => tile.dataset.topicId).sort();

  it("shows the lost topics and brings them back with one button", async () => {
    await mount();
    expect(missing()).toEqual(["one", "three", "two"]);
    expect(host.querySelector(".topic-restore__primary").textContent).toMatch(/Загрузить все \(3\) · 3/);
    await act(async () => host.querySelector(".topic-restore__primary").click());
    await vi.waitFor(() => expect(useTopicRestore.getState().running).toBe(false));
    expect(fetchCatalogTopic).toHaveBeenCalledTimes(3);
    expect(missing()).toEqual([]);
    expect(host.querySelector(".topic-restore")).toBeNull();
  });

  it("does not bring back a topic deleted on purpose", async () => {
    api.get.mockResolvedValue({ kv: [{ key: `${REMOVED_PREFIX}two`, value: { removed: true } }] });
    await mount();
    expect(missing()).toEqual(["one", "three"]);
  });

  it("does not nag on a healthy device, but the catalog still offers them", async () => {
    useAppStore.setState({ topicRecords: [topic("one")] });
    await mount();
    expect(host.querySelector(".topic-restore")).toBeNull();
    expect(missing()).toEqual([]);
    act(() => root.unmount()); root = createRoot(host);
    await mount({});
    expect(host.querySelector(".topic-restore__primary").textContent).toContain("(2)");
  });

  it("«Не нужны» is remembered on the device", async () => {
    await mount();
    await act(async () => host.querySelector(".topic-restore__secondary").click());
    expect(missing()).toEqual([]);
    await vi.waitFor(async () => expect(await kv.get(await getDb(), `topicRestore:dismissed:${accountId}`)).toHaveLength(3));
  });

  it("keeps going past one failed topic and offers it again", async () => {
    fetchCatalogTopic.mockImplementation(async (deck) => { if (deck.id === "one") throw new Error("network"); return topic(deck.id); });
    await mount();
    await act(async () => host.querySelector(".topic-restore__primary").click());
    await vi.waitFor(() => expect(host.querySelector('.topic-restore [role="alert"]')).not.toBeNull());
    expect(missing()).toEqual(["one"]);
  });

  it("stops when the device is full and says so", async () => {
    fetchCatalogTopic.mockRejectedValue(new DOMException("full", "QuotaExceededError"));
    await mount();
    await act(async () => host.querySelector(".topic-restore__primary").click());
    await vi.waitFor(() => expect(host.querySelector('.topic-restore [role="alert"]')?.textContent).toContain("не хватает места"));
    expect(fetchCatalogTopic).toHaveBeenCalledTimes(1);
  });
});
