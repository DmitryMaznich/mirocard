import Modal from "@/shared/components/Modal";
import Button from "@/shared/components/Button";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

export default function IosInstallGuideModal({ visible, onClose, isIosNonSafari }) {
  const { t } = useUiTranslation();
  if (!visible) return null;

  return (
    <Modal
      title={t("installGuide.ios.title")}
      onClose={onClose}
      actions={<Button variant="secondary" onClick={onClose}>{t("common.understood")}</Button>}
    >
      {isIosNonSafari ? (
        <div className="ios-install-guide__safari-note">
          <div className="ios-install-guide__safari-note-icon">🧭</div>
          <div>{t("installGuide.ios.safari")}</div>
        </div>
      ) : (
        <ol className="ios-install-guide__steps">
          <li className="ios-install-guide__step">
            <span className="ios-install-guide__step-num">1</span>
            <span className="ios-install-guide__step-icon" aria-hidden="true">📤</span>
            <span className="ios-install-guide__step-text">
              {t("installGuide.ios.share")}
            </span>
          </li>
          <li className="ios-install-guide__step">
            <span className="ios-install-guide__step-num">2</span>
            <span className="ios-install-guide__step-icon" aria-hidden="true">➕</span>
            <span className="ios-install-guide__step-text">
              {t("installGuide.ios.home")}
            </span>
          </li>
          <li className="ios-install-guide__step">
            <span className="ios-install-guide__step-num">3</span>
            <span className="ios-install-guide__step-icon" aria-hidden="true">✓</span>
            <span className="ios-install-guide__step-text">
              {t("installGuide.ios.add")}
            </span>
          </li>
        </ol>
      )}
    </Modal>
  );
}
