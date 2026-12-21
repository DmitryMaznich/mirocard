import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

const LEVEL_COLORS = ["#bdbdbd", "#ef5350", "#ffa726", "#66bb6a"];
const LEVEL_TITLES = ["progress.unseen", "progress.learning", "progress.recognises", "progress.mastered"];

export default function ConceptDot({ level = 0, size = 12 }) {
  const { t } = useUiTranslation();
  return (
    <span
      className="concept-dot"
      title={LEVEL_TITLES[level] ? t(LEVEL_TITLES[level]) : ""}
      style={{
        width:  size,
        height: size,
        background: LEVEL_COLORS[level] ?? LEVEL_COLORS[0],
      }}
    />
  );
}
