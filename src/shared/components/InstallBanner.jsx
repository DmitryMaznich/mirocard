import { useLayoutEffect, useRef, useState } from "react";
import { useInstallPrompt } from "@/shared/hooks/useInstallPrompt";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import IosInstallGuideModal from "@/shared/components/IosInstallGuideModal";
import FirefoxInstallGuideModal from "@/shared/components/FirefoxInstallGuideModal";
import AndroidInstallGuideModal from "@/shared/components/AndroidInstallGuideModal";

export default function InstallBanner() {
  const { t } = useUiTranslation();
  const { visible, install, dismiss, isIos, isIosNonSafari, isAndroid, isFirefoxAndroid, hasNativePrompt } = useInstallPrompt();
  const [showGuide, setShowGuide] = useState(false);
  const bannerRef = useRef(null);

  // The banner is fixed over the bottom of the screen: it tells the page its
  // height (--install-banner-h) so lists can scroll their last row above it —
  // on a phone it covered the «Добавить тему» tile under «Мои темы».
  useLayoutEffect(() => {
    const root = document.documentElement;
    const node = bannerRef.current;
    if (!visible || !node) return undefined;
    const update = () => root.style.setProperty("--install-banner-h", `${node.offsetHeight}px`);
    update();
    const observer = typeof ResizeObserver === "function" ? new ResizeObserver(update) : null;
    observer?.observe(node);
    return () => { observer?.disconnect(); root.style.removeProperty("--install-banner-h"); };
  }, [visible]);

  if (!visible) return null;

  return (
    <>
      <div ref={bannerRef} className="install-banner" role="complementary" aria-label={t("installBanner.label")}>
        <div className="install-banner__icon">📲</div>
        <div className="install-banner__body">
          <div className="install-banner__title">{t("installBanner.title")}</div>
          <div className="install-banner__hint">{t("installBanner.hint")}</div>
        </div>
        <div className="install-banner__actions">
          <button
            className="install-banner__btn install-banner__btn--primary"
            onClick={hasNativePrompt ? install : () => setShowGuide(true)}
          >
            {t("installBanner.install")}
          </button>
          <button className="install-banner__btn install-banner__btn--dismiss" onClick={dismiss} aria-label={t("common.close")}>
            ✕
          </button>
        </div>
      </div>
      {isIos && (
        <IosInstallGuideModal
          visible={showGuide}
          onClose={() => setShowGuide(false)}
          isIosNonSafari={isIosNonSafari}
        />
      )}
      {isFirefoxAndroid && !hasNativePrompt && (
        <FirefoxInstallGuideModal visible={showGuide} onClose={() => setShowGuide(false)} />
      )}
      {isAndroid && !isFirefoxAndroid && !hasNativePrompt && (
        <AndroidInstallGuideModal visible={showGuide} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
}

