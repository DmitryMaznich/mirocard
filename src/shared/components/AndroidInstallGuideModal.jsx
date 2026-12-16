import Modal from "@/shared/components/Modal";
import Button from "@/shared/components/Button";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

export default function AndroidInstallGuideModal({ visible, onClose }) {
  const { t } = useUiTranslation();
  if (!visible) return null;

  return (
    <Modal
      title={t("installGuide.android.title")}
      onClose={onClose}
      actions={<Button variant="secondary" onClick={onClose}>{t("common.understood")}</Button>}
    >
      <ol>
        <li>{t("installGuide.android.tab")}</li>
        <li>{t("installGuide.android.menu")}</li>
        <li>{t("installGuide.android.install")}</li>
        <li>{t("installGuide.android.open")}</li>
      </ol>
      <p>{t("installGuide.android.shortcut")}</p>
    </Modal>
  );
}
