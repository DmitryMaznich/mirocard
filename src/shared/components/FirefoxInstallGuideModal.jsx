import Modal from "@/shared/components/Modal";
import Button from "@/shared/components/Button";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

export default function FirefoxInstallGuideModal({ visible, onClose }) {
  const { t } = useUiTranslation();
  if (!visible) return null;

  return (
    <Modal
      title={t("installGuide.firefox.title")}
      onClose={onClose}
      actions={<Button variant="secondary" onClick={onClose}>{t("common.understood")}</Button>}
    >
      <ol>
        <li>{t("installGuide.firefox.tab")}</li>
        <li>{t("installGuide.firefox.install")}</li>
        <li>{t("installGuide.firefox.open")}</li>
      </ol>
      <p>{t("installGuide.firefox.check")}</p>
      <p>{t("installGuide.firefox.shortcut")}</p>
      <p>{t("installGuide.firefox.help")}</p>
    </Modal>
  );
}
