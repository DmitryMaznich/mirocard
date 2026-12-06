import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import SettingsScreen from "./SettingsScreen";
import { useAppStore } from "@/core/store";
import { readTopicUiPreview, writeTopicUiPreview, topicUiPreviewScope } from "@/core/topicUiPreview";

// The new interface is the default since 2026-11-29; «Прежний интерфейс» is a
// visible, device-local switch for the transition.
describe("interface choice", () => {
  let root, host;
  const scope = "account:preview-owner";
  const key = "mirocard.topic-ui-preview.v1:" + scope;
  beforeEach(() => {
    localStorage.removeItem(key);
    writeTopicUiPreview(scope, true);
    useAppStore.setState({ account: { id: "preview-owner" }, token: "test", screen: "settings" });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    localStorage.removeItem(key);
    useAppStore.setState({ account: null, token: null });
  });
  const mount = () => act(async () => root.render(<SettingsScreen />));
  const legacySwitch = () => host.querySelector('[data-testid="interface-choice"] [role="switch"]');

  it("starts everyone, new accounts and old opt-ins alike, in the new interface", () => {
    expect(readTopicUiPreview("account:never-chose")).toBe(true);
    localStorage.setItem("mirocard.topic-ui-preview.v1:account:old-opt-in", "enabled");
    expect(readTopicUiPreview("account:old-opt-in")).toBe(true);
    expect(topicUiPreviewScope(null, "still-hydrating")).toBeNull();
    expect(readTopicUiPreview(null)).toBe(true);
  });

  it("shows «Прежний интерфейс» to everyone, off, without a secret gesture", async () => {
    await mount();
    expect(host.textContent).toContain("Прежний интерфейс");
    expect(legacySwitch()?.checked).toBe(false);
  });

  it("goes back and forth without touching lesson data or synced settings", async () => {
    const before = useAppStore.getState();
    const snapshot = { context: { studentId: "child", topicId: "topic", modeId: "mode" }, sessionState: { tasks: [1] } };
    useAppStore.setState({ activeSessionSnapshot: snapshot });
    await mount();
    act(() => legacySwitch().click());
    expect(readTopicUiPreview(scope)).toBe(false);
    expect(localStorage.getItem(key)).toBe("legacy");
    expect(legacySwitch()?.checked).toBe(true);
    expect(useAppStore.getState().settings).toBe(before.settings);
    expect(useAppStore.getState().topicRecords).toBe(before.topicRecords);
    expect(useAppStore.getState().sessions).toBe(before.sessions);
    expect(useAppStore.getState().activeSessionSnapshot).toBe(snapshot);
    act(() => legacySwitch().click());
    expect(readTopicUiPreview(scope)).toBe(true);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("keeps the choice per account on this device", async () => {
    writeTopicUiPreview(scope, false);
    await mount();
    expect(legacySwitch()?.checked).toBe(true);
    act(() => useAppStore.setState({ account: { id: "different-account" } }));
    expect(legacySwitch()?.checked).toBe(false);
    expect(readTopicUiPreview("account:different-account")).toBe(true);
  });
});
