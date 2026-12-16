import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import AndroidInstallGuideModal from "./AndroidInstallGuideModal";
import FirefoxInstallGuideModal from "./FirefoxInstallGuideModal";
import IosInstallGuideModal from "./IosInstallGuideModal";

it.each(["sl", "en"])("renders the installation guides in %s", async (language) => {
  const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  const onClose = vi.fn();
  setUiLanguage(language);
  try {
    for (const guide of [
      <AndroidInstallGuideModal visible onClose={onClose} />,
      <FirefoxInstallGuideModal visible onClose={onClose} />,
      <IosInstallGuideModal visible onClose={onClose} />,
      <IosInstallGuideModal visible isIosNonSafari onClose={onClose} />,
    ]) {
      await act(async () => root.render(guide));
      const dialog = host.querySelector('[role="dialog"]');
      const title = document.getElementById(dialog.getAttribute("aria-labelledby"));
      expect(title.textContent).toBeTruthy();
      expect(dialog.textContent).not.toMatch(/[А-ЯЁа-яё]/);
      expect(dialog.querySelector("button[aria-label]").getAttribute("aria-label")).not.toMatch(/[А-ЯЁа-яё]/);
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
    setUiLanguage("ru");
    globalThis.IS_REACT_ACT_ENVIRONMENT = previousActEnvironment;
  }
});
