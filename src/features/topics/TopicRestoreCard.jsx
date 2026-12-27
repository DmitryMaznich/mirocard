import { useAppStore } from "@/core/store";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { getInterfaceTopicTitle } from "@/shared/i18n/topicTitles.js";
import { dismissMissingTopics, restoreBytes, restoreTopics, useTopicRestore } from "./topicRestore";
import { formatSize } from "./topicSize";
import "./topicRestore.css";

// «Темы не загружены на это устройство» + one button for all of them (docs/topic-restore.md).
export default function TopicRestoreCard({ entries, dismissible = false }) {
  const { t, language } = useUiTranslation();
  const accountId = useAppStore((s) => s.account?.id);
  const studentTopicLinks = useAppStore((s) => s.studentTopicLinks);
  const settings = useAppStore((s) => s.settings);
  const { running, done, total, currentId, failedIds, noSpace } = useTopicRestore();
  if (!running && !entries.length) return null;

  if (running) {
    const current = entries.find((entry) => entry.id === currentId);
    return <section className="topic-restore" role="status">
      <h2>{t("restore.progress", { current: Math.min(done + 1, total), total })}</h2>
      <p>{current ? getInterfaceTopicTitle(current.id, current.title) : t("common.loading")}</p>
      <div className="topic-restore__bar" role="progressbar" aria-label={t("topics.download")}
        aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <span style={{ width: `${Math.max(done / total, 0.03) * 100}%` }} />
      </div>
      <p className="topic-restore__note">{t("restore.keepOpen")}</p>
    </section>;
  }

  const failed = entries.some((entry) => failedIds.includes(entry.id));
  const bytes = restoreBytes(entries, { studentTopicLinks, settings });
  return <section className="topic-restore">
    <h2>{t("restore.title")}</h2>
    <p>{t("restore.text")}</p>
    {failed && <p className="topic-restore__error" role="alert">{t(noSpace ? "restore.noSpace" : "restore.failed")}</p>}
    <button type="button" className="topic-restore__primary" onClick={() => restoreTopics(entries)}>
      {t("restore.all", { count: entries.length })}{bytes ? ` · ${formatSize(bytes, language)}` : ""}
    </button>
    {dismissible && <button type="button" className="topic-restore__secondary"
      onClick={() => dismissMissingTopics(accountId, entries.map((entry) => entry.id))}>{t("restore.dismiss")}</button>}
  </section>;
}
