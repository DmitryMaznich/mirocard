import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import { useAppStore } from "@/core/store";
import * as apiModule from "@/core/api";
import SubscriptionScreen from "./SubscriptionScreen.jsx";

const pause = vi.hoisted(() => ({ value: true }));
vi.mock("./entitlement", async (importOriginal) => {
  const actual = await importOriginal();
  return { ...actual, get PAID_PLANS_PAUSED() { return pause.value; } };
});

describe("SubscriptionScreen", () => {
  let container = null;
  let root = null;

  beforeEach(() => {
    pause.value = true;
    vi.spyOn(apiModule.api, "get").mockResolvedValue(null);
    useAppStore.setState({ account: { id: "a1", featureFlags: [] }, pendingCheckoutPlan: "annual", subscription: null, setScreen: vi.fn() });
  });

  afterEach(() => {
    if (root) act(() => root.unmount());
    if (container) container.remove();
    root = null; container = null;
    vi.restoreAllMocks();
  });

  function mount() {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => { root.render(<SubscriptionScreen />); });
  }

  it("while paid plans are paused shows «free for now» and nothing to pay with", () => {
    mount();
    expect(container.textContent).toContain("Сейчас Mironium бесплатный");
    expect(container.querySelector(".subscription-cta")).toBe(null);
    expect(useAppStore.getState().pendingCheckoutPlan).toBe(null);
  });

  it("once paid plans return, everyone gets the Paddle subscription screen", () => {
    pause.value = false;
    mount();
    expect(container.querySelector(".plan-list")).not.toBe(null);
    expect(container.textContent).not.toContain("Сейчас Mironium бесплатный");
  });
});
