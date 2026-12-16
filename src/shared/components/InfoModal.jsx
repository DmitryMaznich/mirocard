import { setupText } from "@/shared/i18n/setupText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import Modal from "./Modal";
import { getModeGoal, getModeSummary } from "@/shared/utils/methodology";
import { getTopicTitle } from "@/shared/utils/format";

function getText(value) {
  return getTopicTitle(value);
}

function toTextList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.map(getText).filter(Boolean);
  const text = getText(value);
  return text ? [text] : [];
}

export default function InfoModal({ title, about, modes, onClose }) {
  const { t, language } = useUiTranslation();
  about = about?.translations?.[language] ?? about;
  const legacyLines = toTextList(Array.isArray(about) ? about : (about?.ru ?? about?.en));
  const description = getText(about?.description ?? about?.text) || legacyLines[0] || "";
  const goals = toTextList(about?.goals);
  const finalGoal = getText(about?.finalGoal ?? about?.goal);
  const explicitWorkSteps = toTextList(about?.flow ?? about?.tips);
  const workSteps = explicitWorkSteps.length > 0 ? explicitWorkSteps : legacyLines.slice(1);
  const duration = getText(about?.duration);
  const summary = (mode) => {
    if (mode.methodology?.uiLocalized) return getTopicTitle(mode.methodology.text, language);
    if (mode.type === "topic_link" && typeof mode.link?.text === "object") return getTopicTitle(mode.link.text, language);
    return getModeSummary(mode);
  };
  const modesWithSummary = (modes ?? []).filter((mode) => summary(mode) || getModeGoal(mode));
  const isEmpty = !description && goals.length === 0 && !finalGoal && workSteps.length === 0 && modesWithSummary.length === 0;

  return (
    <Modal title={title} onClose={onClose}>
      {description && (
        <section className="info-modal-section">
          <div className="info-modal-section-heading">{t("info.description")}</div>
          <p className="info-modal-text">{description}</p>
        </section>
      )}

      {goals.length > 0 && (
        <section className="info-modal-section">
          <div className="info-modal-section-heading">{t("info.goals")}</div>
          <ul className="info-modal-tips">
            {goals.map((goal, index) => <li key={index}>{goal}</li>)}
          </ul>
        </section>
      )}

      {finalGoal && (
        <section className="info-modal-section info-modal-section--goal">
          <div className="info-modal-section-heading">{t("info.result")}</div>
          <p className="info-modal-text">{finalGoal}</p>
        </section>
      )}

      {workSteps.length > 0 && (
        <section className="info-modal-section">
          <div className="info-modal-section-heading">{t("info.how")}</div>
          <ul className="info-modal-tips">
            {workSteps.map((step, index) => <li key={index}>{step}</li>)}
          </ul>
        </section>
      )}

      {duration && (
        <div className="info-modal-duration">{t("info.duration", { duration })}</div>
      )}

      {isEmpty && (
        <p className="info-modal-text info-modal-text--empty">{t("info.empty")}</p>
      )}

      {modesWithSummary.length > 0 && (
        <div className="info-modal-modes">
          <div className="info-modal-modes-heading">{t("info.modes")}</div>
          {modesWithSummary.map((mode) => (
            <div key={mode.id} className="info-modal-mode-item">
              <div className="info-modal-mode-title">{setupText(mode.ui?.title) || mode.id}</div>
              <div className="info-modal-mode-summary">
                {summary(mode)}
              </div>
              {getModeGoal(mode) && (
                <div className="info-modal-mode-goal">{t("info.goal", { goal: getModeGoal(mode) })}</div>
              )}
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}
