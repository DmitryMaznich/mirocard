import { useId } from "react";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
export default function Modal({
  title,
  children,
  onClose,
  actions,
  closeOnOverlay = true,
  showCloseButton = true,
}) {
  const { t } = useUiTranslation();
  const titleId = useId();
  function handleOverlayClick(e) {
    if (closeOnOverlay && e.target === e.currentTarget) onClose?.();
  }

  return (
    <div className="modal-overlay" onClick={handleOverlayClick}>
      <div className="modal-content" role="dialog" aria-modal="true" aria-labelledby={title ? titleId : undefined}>
        <div className="modal-header">
          {title && <div className="modal-title" id={titleId}>{title}</div>}
          {showCloseButton && (
            <button className="modal-close" type="button" onClick={onClose} aria-label={t("common.close")}>
              ×
            </button>
          )}
        </div>
        <div className="modal-body">{children}</div>
        {actions && <div className="modal-actions">{actions}</div>}
      </div>
    </div>
  );
}
