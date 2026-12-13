import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, afterEach, vi } from "vitest";
import { useAppStore } from "@/core/store";
import SubscriptionScreen from "./SubscriptionScreen.jsx";

// Every purchase goes through Paddle (PaddleSubscriptionScreen.test.jsx covers that
// screen and that only billing-preview accounts see it while plans are paused).
describe("SubscriptionScreen", () => {
  let container = null;
  let root = null;

  afterEach(() => {
    if (root) act(() => root.unmount());
    if (container) container.remove();
    root = null; container = null;
    vi.restoreAllMocks();
  });

  it("while paid plans are paused shows «free for now» and nothing to pay with", () => {
    useAppStore.setState({ account: { id: "a1", featureFlags: [] }, pendingCheckoutPlan: "annual", subscription: null, setScreen: vi.fn() });
    container = document.createElement("div"); document.body.appendChild(container); root = createRoot(container);
    act(() => root.render(<SubscriptionScreen />));
    expect(container.textContent).toContain("Сейчас Mironium бесплатный");
    expect(container.querySelector(".plan")).toBe(null);
    expect(useAppStore.getState().pendingCheckoutPlan).toBe(null);
  });
});
