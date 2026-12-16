import { useRef, useState } from "react";
import Button from "@/shared/components/Button";
import Modal from "@/shared/components/Modal";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

export default function SessionExitPrompt({ onContinue, onFinish }) {
  const { t } = useUiTranslation();
  const savingRef = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);

  async function finish() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError(false);
    try {
      await onFinish();
    } catch {
      setError(true);
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }

  return (
    <Modal
      title={t("session.finishTitle")}
      onClose={saving ? undefined : onContinue}
      closeOnOverlay={false}
      showCloseButton={false}
      actions={
        <>
          <Button variant="secondary" disabled={saving} onClick={onContinue}>{t("session.continue")}</Button>
          <Button disabled={saving} onClick={finish}>{t(saving ? "session.saving" : "session.finish")}</Button>
        </>
      }
    >
      {error ? <span role="alert">{t("session.finishError")}</span> : t("session.finishQuestion")}
    </Modal>
  );
}
