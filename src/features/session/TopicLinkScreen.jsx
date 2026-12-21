import { useAppStore } from "@/core/store";
import Button from "@/shared/components/Button";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { getTopicTitle } from "@/shared/utils/format";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { pickUiText } from "../../../shared/ui-languages.mjs";
import "./topicLinkScreen.css";

// A mode that lives in another topic (`type: "topic_link"`, `link: { topicId, title, heading, text }`):
// the checks of «Столбик», «Плюс и минус», «Сравнение» moved to «Листы по математике»
// (owner, 2026-11-16). Whatever opened the mode (the mode list, the home screen, a plan) lands
// here instead of a session: the other topic opens if it is installed, otherwise the catalog opens
// on it, with its «установить» button.
export default function TopicLinkScreen({ mode, onBack }) {
  const { t, language } = useUiTranslation();
  const topicRecords = useAppStore((s) => s.topicRecords);
  const setActiveTopicId = useAppStore((s) => s.setActiveTopicId);
  const setScreen = useAppStore((s) => s.setScreen);
  const setTopicLibraryQuery = useAppStore((s) => s.setTopicLibraryQuery);
  const { topicId, title: targetTitle, heading, text } = mode.link ?? {};
  const title = pickUiText(targetTitle, language);
  const installed = topicRecords.some((r) => r.meta.id === topicId);

  function go() {
    if (installed) {
      // straight to the topic's own mode list — what the catalog does on a tap (previewTopicDestination);
      // «home» showed whatever the home screen chose, not necessarily this topic
      setActiveTopicId(topicId);
      setScreen("modes");
      return;
    }
    setTopicLibraryQuery(title ?? "");
    setScreen("topics");
  }

  return (
    <div className="screen topic-link-screen">
      <div className="screen-header">
        <button type="button" className="back-btn" onClick={onBack} aria-label={t("common.back")}><BackArrowIcon /></button>
        <h1 className="screen-title">{getTopicTitle(mode.ui?.title, language)}</h1>
      </div>
      <div className="topic-link-card">
        <div className="topic-link-icon" aria-hidden="true">📝</div>
        {/* no «теперь» / «переехала»: a new user never saw it anywhere else (owner) */}
        <h2>{getTopicTitle(heading, language) || title}</h2>
        <p>{getTopicTitle(text, language)}</p>
        {!installed && <p className="topic-link-hint">{t("topics.linkCatalogHint")}</p>}
        <Button onClick={go}>{installed ? t("topics.linkOpen", { title }) : t("topics.linkInstall")}</Button>
      </div>
    </div>
  );
}
