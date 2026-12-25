import { useCallback, useRef, useState } from "react";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation";
import { CATEGORY_ORDER, CATEGORY_LABEL_KEYS } from "./topicCategories";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import TopicImport from "./TopicImport";
import ScreenHints from "@/shared/components/ScreenHints";

// Shown once per device: after «Готово» or «×» the hint does not open again.
const ADD_TOPIC_HINT_KEY = "mirocard:hint:addTopic:seen";
function addTopicHintSeen() {
  try { return localStorage.getItem(ADD_TOPIC_HINT_KEY) === "1"; } catch { return false; }
}

const TOOL_TOPIC_IDS = new Set(["streak_tracker"]);

// embedded — «Мои темы» on Home: installed topics in a stable alphabetical
// grid (the latest one is marked, not moved — a topic keeps its place), and
// «Добавить тему» as the last tile: a rare action, so not at the top.
// catalog — «Добавить тему»: only what is not added yet; the added ones are
// one tap away under the list. A search looks through everything.
export default function TopicLibraryPreview({ embedded, items, missingIds = new Set(), newcomer = true, restoreCard = null, renderItem, query, onQuery,
  filter, onFilter, loading, error, onRetry, onHome, onCatalog }) {
  const { t, language } = useUiTranslation();
  const [showInstalled, setShowInstalled] = useState(false);
  const [showSoon, setShowSoon] = useState(false);
  // A topic added on this visit stays in its row (now with «Открыть»), so its
  // sheet does not vanish mid-download and the list does not jump.
  const [offered, setOffered] = useState(() => new Set());
  const addTileRef = useRef(null);
  const [addHintSeen, setAddHintSeen] = useState(addTopicHintSeen);
  const closeAddHint = useCallback(() => {
    try { localStorage.setItem(ADD_TOPIC_HINT_KEY, "1"); } catch { /* private mode: hide for this visit only */ }
    setAddHintSeen(true);
  }, []);
  const unseen = items.filter((item) => !item.installedRecord && !offered.has(item.id));
  if (unseen.length) setOffered(new Set([...offered, ...unseen.map((item) => item.id)]));
  const isNew = (item) => !item.installedRecord || offered.has(item.id);
  const byTitle = (a, b) => a.title.localeCompare(b.title, language);
  // «5 из 5» is a counter for any lesson, not a topic of its own: it closes the
  // grid instead of standing first among the topics.
  const toolLast = (a, b) => Number(TOOL_TOPIC_IDS.has(a.id)) - Number(TOOL_TOPIC_IDS.has(b.id));
  const installed = items.filter((item) => item.installedRecord).sort((a, b) => toolLast(a, b) || byTitle(a, b));

  if (embedded) {
    // A newcomer has only the topics built into the app: the «Добавить тему»
    // tile breathes like the old Home's onboarding spotlight until the first
    // topic from the catalog is added, and the first time the screen's hint
    // card (the 💡 hints) opens by itself next to it.
    // An account that already has topics is no newcomer, even when none are on this device.
    const onlyBuiltin = newcomer && installed.every((item) => item.installedRecord.meta.builtin);
    const addHintSteps = [{ targetRef: addTileRef, title: t("preview.addTopic"), text: t("preview.addTopicHint") }];
    const tiles = items.filter((item) => item.installedRecord || missingIds.has(item.id)).sort((a, b) => toolLast(a, b) || byTitle(a, b));
    return <>
      {restoreCard}
      <div className="topic-ui-section-title"><h2>{t("preview.myTopics")}</h2><span>{installed.length}</span></div>
      <div className="topic-ui-installed-grid">
        {tiles.map(renderItem)}
        <button ref={addTileRef} className={`topic-ui-add-tile${onlyBuiltin ? " topic-ui-add-tile--spotlight" : ""}`}
          onClick={() => { closeAddHint(); onCatalog(); }}>
          <span aria-hidden="true">+</span>{t("preview.addTopic")}
        </button>
      </div>
      {onlyBuiltin && !addHintSeen && <ScreenHints steps={addHintSteps} onClose={closeAddHint} />}
      {tiles.length === 0 && <div className="topic-ui-empty"><h2>{t("preview.emptyTitle")}</h2><p>{t("preview.emptyHelp")}</p></div>}
    </>;
  }

  const searching = query.trim() !== "";
  const needle = query.trim().toLocaleLowerCase(language);
  const inFilter = items.filter((item) => (filter === "all" || item.category === filter)
    && (!searching || item.title.toLocaleLowerCase(language).includes(needle)));
  // Topics still in the works («Скоро») would be two thirds of the list for a
  // newcomer: they wait under one «Готовятся» line at the end. A search still
  // finds them.
  const notInstalled = inFilter.filter(isNew).sort(byTitle);
  const ready = notInstalled.filter((item) => !item.entry?.comingSoon);
  const soon = notInstalled.filter((item) => item.entry?.comingSoon);
  const installedInFilter = inFilter.filter((item) => !isNew(item)).sort(byTitle);
  const listed = searching ? [...ready, ...soon, ...installedInFilter]
    : [...ready, ...(showInstalled ? installedInFilter : []), ...(showSoon ? soon : [])];

  return <>
    <div className="screen-header topic-ui-screen-header">
      <button className="back-btn" aria-label={t("preview.backTopics")} onClick={onHome}><BackArrowIcon /></button>
      <h1 className="screen-title">{t("preview.addTopic")}</h1>
    </div>
    <div className="topic-ui-catalog-body">
    <label className="topic-ui-search">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><circle cx="10" cy="10" r="6.5" /><path d="m15 15 6 6" /></svg>
      <input type="search" aria-label={t("preview.search")} placeholder={t("preview.search")}
        value={query} onChange={(event) => onQuery(event.target.value)} />
    </label>
    <nav className="topic-ui-filters" aria-label={t("topics.title")}>
      {["all", ...CATEGORY_ORDER].map((category) => <button key={category} aria-pressed={filter === category}
        onClick={() => onFilter(category)}>{category === "all" ? t("topics.all") : t(CATEGORY_LABEL_KEYS[category])}</button>)}
    </nav>
    {!searching && restoreCard}
    <div className="topic-ui-catalog-list">{listed.map(renderItem)}</div>
    {!searching && !loading && !error && ready.length === 0 && !showInstalled && !showSoon && <p className="topic-ui-empty">{t("preview.nothingNew")}</p>}
    {searching && !listed.length && !loading && !error && <p className="topic-ui-empty">{t("topics.noResults")}</p>}
    {!searching && installedInFilter.length > 0 && <button className="topic-ui-show-installed" onClick={() => setShowInstalled((value) => !value)}>
      {showInstalled ? t("preview.hideInstalled") : t("preview.showInstalled", { count: installedInFilter.length })}
    </button>}
    {!searching && soon.length > 0 && <button className="topic-ui-show-installed" aria-expanded={showSoon} onClick={() => setShowSoon((value) => !value)}>
      {showSoon ? t("preview.hideSoon") : t("preview.showSoon", { count: soon.length })}
    </button>}
    {loading && <p role="status">{t("topics.loading")}</p>}
    {error && <div className="topic-ui-catalog-error" role="status"><p>{t("topics.loadError")}</p><button onClick={onRetry}>{t("common.retry")}</button></div>}
    <TopicImport compact />
    </div>
  </>;
}
