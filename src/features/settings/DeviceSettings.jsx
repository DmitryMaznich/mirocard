import { useEffect, useState } from "react";
import { useTopicUiPreview } from "@/core/topicUiPreview";
import { useAppStore } from "@/core/store";
import { getStoragePersistenceStatus, requestStoragePersistence, STORAGE_PERSISTENCE_EVENT } from "@/core/storagePersistence";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { useInstallPrompt } from "@/shared/hooks/useInstallPrompt";

// «This device»: the interface choice («Прежний интерфейс»), local data
// protection and the build line. «Настройки приложения»
// shows it under the language; the new interface, which has no such screen
// (the language is in the menu), shows it at the end of «Помощь и поддержка».
export default function DeviceSettings() {
  const { t } = useUiTranslation();
  const buildInfo = useAppStore((s) => s.buildInfo);
  const [storageStatus, setStorageStatus] = useState("checking");
  const { enabled: previewEnabled, setEnabled: setPreviewEnabled } = useTopicUiPreview();
  const [previewSaved, setPreviewSaved] = useState(true);
  const installPrompt = useInstallPrompt();

  useEffect(() => {
    let active = true;
    let changed = false;
    const onStatusChanged = (event) => {
      changed = true;
      setStorageStatus(event.detail);
    };
    window.addEventListener(STORAGE_PERSISTENCE_EVENT, onStatusChanged);
    getStoragePersistenceStatus().then((status) => {
      if (active && !changed) setStorageStatus(status);
    });
    return () => {
      active = false;
      window.removeEventListener(STORAGE_PERSISTENCE_EVENT, onStatusChanged);
    };
  }, []);

  async function handleStorageRequest() {
    setStorageStatus("checking");
    setStorageStatus(await requestStoragePersistence({ force: true }));
  }

  return (
    <>
      {/* The new interface is the default (2026-11-29); the old one stays one
          switch away on this device for the transition — shown in both, so a
          person can always go back either way. */}
      <div className="settings-section" data-testid="interface-choice">
        <div className="settings-section-title">{t("interface.title")}</div>
        <label className="settings-row settings-row--switch">
          <span>{t("interface.legacy")}</span>
          <input type="checkbox" role="switch" className="settings-switch" checked={!previewEnabled}
            onChange={(event) => setPreviewSaved(setPreviewEnabled(!event.target.checked))} />
        </label>
        <p className="settings-section__text">{t("interface.legacyHelp")}</p>
        {!previewSaved && <p className="settings-section__text" role="status">{t("preview.notSaved")}</p>}
      </div>
      {/* The app already asks the browser for this protection on the first tap
          of every visit; the browser decides. Nothing to show while it holds
          (or cannot hold) — only when it refused, and then what helps: the app
          on the home screen (owner, 2026-11-19). */}
      {(storageStatus === "not_granted" || storageStatus === "error") && (
        <StorageAtRisk t={t} install={installPrompt} onRetry={handleStorageRequest} />
      )}
      <p className="settings-build-info">v{buildInfo.version} · {buildInfo.gitSha}</p>
    </>
  );
}

function StorageAtRisk({ t, install, onRetry }) {
  const advice = install.installed ? null
    : install.isIosNonSafari ? t("settings.storageInstallIosOther")
    : install.isIos ? t("settings.storageInstallIos")
    : install.isAndroid ? t("settings.storageInstallAndroid")
    : t("settings.storageInstallDesktop");
  return (
    <div className="settings-section" data-testid="storage-at-risk">
      <div className="settings-section-title">{t("settings.deviceData")}</div>
      <p className="settings-section__text settings-section__text--first">{t("settings.storageAtRisk")}</p>
      {advice && <p className="settings-section__text">{advice}</p>}
      <div className="settings-row settings-row--action">
        {install.hasNativePrompt && !install.installed
          ? <button className="link-btn" onClick={install.install}>{t("settings.storageInstall")}</button>
          : <span />}
        <button className="link-btn" onClick={onRetry}>{t("settings.storageRetry")}</button>
      </div>
    </div>
  );
}
