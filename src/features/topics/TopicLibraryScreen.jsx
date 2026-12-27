import { requestTopicLanguage, topicLanguageForStudent } from "./topicLanguageChoice.js";
import { persistStudentTopicLink } from "@/core/linkUtils";
import { getInterfaceTopicTitle } from "@/shared/i18n/topicTitles.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { useCallback, useState, useEffect } from "react";
import { useAppStore } from "@/core/store";
import { getDb, kv } from "@/core/db";
import { atomicUpsertOwnedTopic } from "@/core/bootstrap";
import { deleteTopicRecord } from "@/topics/topicLoader";
import Modal from "@/shared/components/Modal";
import Button from "@/shared/components/Button";
import TopicImport from "./TopicImport";
import InfoModal from "@/shared/components/InfoModal";
import TopicActionSheet from "./TopicActionSheet";
import StatisticsScreen from "@/features/analytics/StatisticsScreen";
import TopicTile from "./TopicTile";
import ContinueStrip from "./ContinueStrip";
import {
  fetchCatalog,
  fetchCatalogTopic,
  claimDeck,
  shouldClaimCatalogDeck,
  isLocalModeProfile,
  isFreeStaticInstall,
} from "./catalogService";
import { hasPaidAccess } from "@/features/billing/entitlement";
import { CATEGORY_ORDER, CATEGORY_LABEL_KEYS, getTopicCategory } from "./topicCategories";
import { getPersonalTopicCaption } from "./topicOrigin";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { isPickableMode } from "@/shared/utils/topicUtils";

import { useTopicUiPreview } from "@/core/topicUiPreview";
import { previewTopicDestination, rememberPreviewChoice } from "./topicUiPreviewModel";
import TopicLibraryPreview from "./TopicLibraryPreview";
import TopicRestoreCard from "./TopicRestoreCard";
import { loadTopicRestore, missingTopicEntries, rememberTopicAdded, rememberTopicDeleted, useTopicRestore } from "./topicRestore";
import "./topicUiPreview.css";

export default function TopicLibraryScreen({ embedded = false } = {}) {
  const { t, language } = useUiTranslation();
  const { enabled: preview } = useTopicUiPreview();
  const activeStudentId = useAppStore((state) => state.activeStudentId);
  const setScreen         = useAppStore((s) => s.setScreen);
  const topicRecords      = useAppStore((s) => s.topicRecords);
  const setTopicRecords   = useAppStore((s) => s.setTopicRecords);
  const upsertTopicRecord = useAppStore((s) => s.upsertTopicRecord);
  const upsertOwnedTopic  = useAppStore((s) => s.upsertOwnedTopic);
  const buildInfo         = useAppStore((s) => s.buildInfo);
  const activeTopicId     = useAppStore((s) => s.activeTopicId);
  const setActiveTopicId  = useAppStore((s) => s.setActiveTopicId);
  const ownedTopics       = useAppStore((s) => s.ownedTopics);
  const account           = useAppStore((s) => s.account);
  const token             = useAppStore((s) => s.token);
  const subscription      = useAppStore((s) => s.subscription);
  const studentTopicLinks = useAppStore((s) => s.studentTopicLinks);

  const [catalog,           setCatalog]           = useState(null);
  const [catalogError,      setCatalogError]      = useState(false);
  // a search handed over by TopicLinkScreen looks for a topic not installed yet — in all topics, not «mine»
  const [filter,             setFilter]           = useState(preview || useAppStore.getState().topicLibraryQuery ? "all" : "mine");
  const [query,              setQuery]            = useState(() => useAppStore.getState().topicLibraryQuery ?? "");
  useEffect(() => { if (useAppStore.getState().topicLibraryQuery) useAppStore.getState().setTopicLibraryQuery(""); }, []);
  const [deleting,          setDeleting]          = useState(null);
  const [infoTopic,         setInfoTopic]         = useState(null);
  const [actionSheetRecord, setActionSheetRecord] = useState(null);
  const [statisticsTopic, setStatisticsTopic] = useState(null);

  const loadCatalog = useCallback(() => {
    fetchCatalog()
      .then(async (c) => {
        const archivedTopicIds = c.archivedTopicIds ?? [];
        await kv.set(await getDb(), "archivedTopicIds", archivedTopicIds);
        useAppStore.getState().setArchivedTopicIds(archivedTopicIds);
        setCatalog(c); setCatalogError(false);
      })
      .catch(() => setCatalogError(true));
  }, []);

  useEffect(() => {
    if (catalog === null) loadCatalog();
  }, [catalog, loadCatalog]);

  // Topics of the account whose files are not on this device (docs/topic-restore.md).
  const restore = useTopicRestore();
  const missing = account?.id && token && catalog
    ? missingTopicEntries({ decks: catalog.decks, ownedTopics, topicRecords, account, subscription }) : [];
  const canRestore = Boolean(account?.id && token && catalog);
  useEffect(() => {
    if (!canRestore) return;
    const state = useAppStore.getState();
    const ownedIds = new Set(state.ownedTopics.filter((o) => o.source !== "request").map((o) => o.topicId));
    loadTopicRestore({
      accountId: account.id,
      missingIds: missingTopicEntries({ ...state, decks: catalog.decks }).map((entry) => entry.id),
      hasDownloaded: state.topicRecords.some((r) => !r.meta.builtin && ownedIds.has(r.meta.id)),
    }).catch(() => { /* nothing is offered; the catalog still works */ });
  }, [canRestore, account?.id, catalog]);
  const restorable = restore.accountId === account?.id ? missing.filter((entry) => !restore.removed.includes(entry.id)) : [];
  const offered = restorable.filter((entry) => !restore.dismissed.includes(entry.id));
  const offeredIds = new Set(offered.map((entry) => entry.id));

  const installCatalogEntry = useCallback(async (entry, { onProgress } = {}) => {
    const owned = (ownedTopics ?? []).find((o) => o.topicId === entry.id);
    const isGranted = owned != null && owned.source !== "request";
    const isFreeStaticDeck = isFreeStaticInstall(entry);
    if (entry.languageDownload) {
      if ((entry.access ?? "free") !== "free" && !hasPaidAccess(account, subscription)) { setScreen("subscription"); return; }
      const installed = await requestTopicLanguage({ entry, record: topicRecords.find((r) => r.meta.id === entry.id) });
      if (installed) await rememberTopicAdded(entry.id).catch(() => {});
      return installed;
    }

    // A free deck is a self-contained public file. Download it first, rather
    // than making installation depend on an account call that may be stale or
    // temporarily unavailable. For signed-in users we still record ownership
    // afterwards, but that bookkeeping must never prevent use of the topic.
    // Persisted to IndexedDB immediately too — the topic content itself
    // becomes durable the moment it's imported, so the ownership flag that
    // gates its visibility must not depend on a later server round-trip
    // surviving the app being closed in between.
    if (isFreeStaticDeck && !isGranted) {
      upsertOwnedTopic({ topicId: entry.id, source: "free" });
      const db = await getDb();
      await atomicUpsertOwnedTopic(db, { topicId: entry.id, source: "free" });
    }

    if (!isFreeStaticDeck && !isGranted && shouldClaimCatalogDeck(entry)) {
      // Local mode has no backend account to claim a paid deck with -- there
      // is no entitlement it could ever hold, so a paid entry simply stays
      // locked (prompting sign-up/subscribe) instead of firing a claim call
      // that can only ever come back 401. This is the actual paywall gate
      // for local mode; it must never be bypassed by treating the entry as
      // free the way it used to be.
      if (isLocalModeProfile(account, token)) {
        setScreen("subscription");
        return;
      }
      const result = await claimDeck(entry.id);
      if (result.status === "locked") {
        setScreen("subscription");
        return;
      }
      const source = result.status !== "granted" ? "request"
        : entry.access === "free" ? "free"
          : entry.status === "individual" ? "assigned" : "paid";
      upsertOwnedTopic({ topicId: entry.id, source });
      if (result.status !== "granted") return; // pending — don't download yet
    }
    const record = await fetchCatalogTopic(entry, buildInfo.version, { onProgress });
    upsertTopicRecord(record);
    await rememberTopicAdded(entry.id).catch(() => {});

    // Keep the account library in sync when possible, without turning a free
    // installation into a no-op if the API is unavailable.
    if (isFreeStaticDeck && token && !isGranted) {
      try {
        const result = await claimDeck(entry.id);
        upsertOwnedTopic({ topicId: entry.id, source: result.status === "granted" ? "free" : "request" });
      } catch {
        // The downloaded topic remains available on this device. We will try
        // again on the next installation/update once the connection returns.
      }
    }
    return record;
  }, [topicRecords, subscription, buildInfo.version, token, account, upsertTopicRecord, upsertOwnedTopic, ownedTopics, setScreen]);

  async function handleSelectTopic(record) {
    if (record.languageContract) {
      const language = topicLanguageForStudent(record);
      if (!record.languageResources?.content?.[language]) {
        if (!await requestTopicLanguage({ record })) return;
      } else {
        const state = useAppStore.getState();
        const link = state.studentTopicLinks[`${state.activeStudentId}_${record.meta.id}`] ?? {};
        if (!link.params?.topicContentLanguage) await persistStudentTopicLink(state.activeStudentId, record.meta.id, { params: { ...link.params, topicContentLanguage: language } });
      }
    }
    setActiveTopicId(record.meta.id);
    if (preview) rememberPreviewChoice(activeStudentId, "topic");
    setScreen(preview ? previewTopicDestination(record) : "home");
  }

  async function handleDelete() {
    const db = await getDb();
    await deleteTopicRecord(db, deleting.meta.id);
    await rememberTopicDeleted(deleting.meta.id).catch(() => {});
    setTopicRecords(topicRecords.filter((r) => r.meta.id !== deleting.meta.id));
    setDeleting(null);
  }

  // Library always shows only what the current user owns — so topics from a previous
  // user logged in on the same device don't bleed through.
  // Builtin topics are always visible. Local mode (no account) shows everything.
  const isLocalMode = isLocalModeProfile(account, token);
  const ownedById = Object.fromEntries((ownedTopics ?? []).map((o) => [o.topicId, o]));
  const ownedNonPendingIds = new Set(
    (ownedTopics ?? []).filter((o) => o.source !== "request").map((o) => o.topicId)
  );

  // The API returns public releases plus topics explicitly assigned to this
  // account. A developer with catalog_all_access receives every entry,
  // including internal hidden ones. Reconcile cached copies against this
  // response so an unassigned beta/individual deck cannot reappear from
  // IndexedDB.
  const hasCatalogAllAccess = (account?.featureFlags ?? []).includes("catalog_all_access");
  const visibleDecks = catalog
    ? catalog.decks.filter((entry) => entry.status !== "archived" && (hasCatalogAllAccess || !entry.hidden))
    : [];
  const visibleCatalogDeckIds = new Set(visibleDecks.map((entry) => entry.id));
  const visibleRecords = (account && !isLocalMode
    ? topicRecords.filter((r) => r.meta.builtin || ownedNonPendingIds.has(r.meta.id))
    : topicRecords
  ).filter((r) => !r.meta.hidden && (
    !account || isLocalMode || catalog === null || r.meta.builtin || r.meta.origin === "imported"
      || visibleCatalogDeckIds.has(r.meta.id)
  ));

  const activeRecord = visibleRecords.find((r) => r.meta.id === activeTopicId);

  const itemsById = new Map();
  for (const entry of visibleDecks) {
    itemsById.set(entry.id, {
      id: entry.id,
      title: getInterfaceTopicTitle(entry.id, entry.title) || entry.id,
      category: getTopicCategory(entry.id),
      entry,
      installedRecord: null,
    });
  }
  for (const record of visibleRecords) {
    const existing = itemsById.get(record.meta.id) ?? {
      id: record.meta.id,
      title: getInterfaceTopicTitle(record.meta.id, record.meta.title),
      category: getTopicCategory(record.meta.id),
      entry: null,
    };
    existing.installedRecord = record;
    itemsById.set(record.meta.id, existing);
  }
  const allItems = [...itemsById.values()];
  const installedCount = allItems.filter((item) => item.installedRecord != null).length;

  // "Coming soon" teasers go after everything that can actually be opened.
  const isSoonItem = (item) => Boolean(item.entry?.comingSoon) && !item.installedRecord;
  const byTitle = (a, b) => (isSoonItem(a) - isSoonItem(b)) || a.title.localeCompare(b.title, language);

  const trimmedQuery = query.trim().toLowerCase();
  const searchResults = trimmedQuery
    ? allItems.filter((item) => item.title.toLowerCase().includes(trimmedQuery)).sort(byTitle)
    : null;

  // "Мои темы" is everything already on the device (builtin, downloaded,
  // imported, granted) — the other chips filter the full catalog instead.
  // Category is a filter, not a grouping: the list itself stays flat and
  // alphabetical, same as the connector picker in Claude Desktop — no
  // per-category headers, just chips to narrow the one list down.
  const filteredItems = (filter === "mine"
    ? allItems.filter((item) => item.installedRecord != null || offeredIds.has(item.id))
    : filter === "all"
      ? allItems
      : allItems.filter((item) => item.category === filter)
  ).sort(byTitle);

  function renderItem(item) {
    const owned = ownedById[item.id] ?? null;
    // A "paid" claim recorded locally can be stale -- the subscription/
    // trial/promo period that earned it may have ended since. The backend
    // re-checks this independently on every claim/download call regardless
    // (see handleClaimDeck/handleDownloadDeck); this only decides whether
    // the UI still offers to open an already-downloaded copy or shows it
    // locked instead.
    const entitlementExpired = ["paid", "assigned", "grant"].includes(owned?.source)
      && !hasPaidAccess(account, subscription);
    const personalCaption = item.installedRecord
      ? getPersonalTopicCaption(item.installedRecord.meta, ownedTopics)
      : null;
    return (
      <TopicTile
        key={item.id}
        title={item.title}
        category={preview ? t(CATEGORY_LABEL_KEYS[item.category]) : item.category}
        presentation={preview ? (embedded ? "installed" : "catalog") : "legacy"}
        entry={item.entry}
        installedRecord={item.installedRecord}
        isActive={item.installedRecord?.meta.id === activeTopicId}
        access={item.entry?.access ?? "free"}
        claimSource={owned?.source ?? null}
        entitlementExpired={entitlementExpired}
        hasAccess={hasPaidAccess(account, subscription)}
        onLockedTap={() => setScreen("subscription")}
        materialLanguages={item.entry?.materialLanguages ?? (item.installedRecord?.meta.language ? [item.installedRecord.meta.language] : null)}
        materialLanguage={item.installedRecord?.languageContract ? topicLanguageForStudent(item.installedRecord, { activeStudentId, studentTopicLinks }) : null}
        personalCaption={personalCaption}
        disabled={restore.running && !item.installedRecord}
        onInstall={installCatalogEntry}
        onSelect={handleSelectTopic}
        onMenu={setActionSheetRecord}
        onInfo={setInfoTopic}
      />
    );
  }

  // Embedded in the new Home the library is only a part of that screen: the
  // topic's statistics open over the whole screen, not inside the grid.
  if (statisticsTopic) {
    const statistics = <StatisticsScreen initialTopicId={statisticsTopic.meta.id} onClose={() => setStatisticsTopic(null)} />;
    return embedded ? <div className="topic-ui-fullscreen">{statistics}</div> : statistics;
  }

  return (
    <div className={preview ? `topic-ui-library${embedded ? " topic-ui-library--embedded" : " screen topic-ui-library--catalog"}` : "screen"}>
      {preview ? <TopicLibraryPreview embedded={embedded} items={allItems} missingIds={offeredIds}
        newcomer={!ownedNonPendingIds.size} restoreCard={<TopicRestoreCard entries={embedded ? offered : restorable} dismissible={embedded} />} renderItem={renderItem}
        query={query} onQuery={setQuery} filter={filter} onFilter={setFilter}
        loading={!catalog && !catalogError} error={catalogError} onRetry={loadCatalog}
        onHome={() => setScreen("home")} onCatalog={() => setScreen("topics")} /> : <>
      <div className="screen-header">
        <button className="back-btn" onClick={() => setScreen("home")}><BackArrowIcon /></button>
        <h1 className="screen-title">{t("topics.title")}</h1>
      </div>

      <div className="topics-search">
        <input
          type="text"
          inputMode="search"
          placeholder={t("topics.search")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="topics-screen-body">
        {!trimmedQuery && <TopicRestoreCard entries={offered} dismissible />}

        {!trimmedQuery && activeRecord && (
          <ContinueStrip record={activeRecord} onContinue={() => setScreen("home")} />
        )}

        {!trimmedQuery && (
          <nav className="topic-filter-chips">
            <button
              className={`topic-chip topic-chip--mine${filter === "mine" ? " is-active" : ""}`}
              onClick={() => setFilter("mine")}
            >{t("topics.mine")}{installedCount > 0 && <span className="topic-chip__count">{installedCount}</span>}
            </button>
            <button
              className={`topic-chip${filter === "all" ? " is-active" : ""}`}
              onClick={() => setFilter("all")}
            >{t("topics.all")}</button>
            {CATEGORY_ORDER.map((label) => (
              <button
                key={label}
                className={`topic-chip${filter === label ? " is-active" : ""}`}
                onClick={() => setFilter(label)}
              >
                {t(CATEGORY_LABEL_KEYS[label])}
              </button>
            ))}
          </nav>
        )}

        {trimmedQuery ? (
          <section className="topics-section">
            <div className="topics-section__head"><h2>{t("topics.results")}</h2></div>
            {searchResults.length > 0 ? (
              <div className="topics-grid">{searchResults.map(renderItem)}</div>
            ) : (
              <div className="empty-state"><div className="empty-state__text">{t("topics.noResults")}</div></div>
            )}
          </section>
        ) : (
          <>
            {filteredItems.length > 0 && (
              <section className="topics-section">
                <div className="topics-grid">{filteredItems.map(renderItem)}</div>
              </section>
            )}

            {!catalog && !catalogError && (
              <div className="empty-state"><div className="empty-state__text">{t("topics.loading")}</div></div>
            )}
            {catalogError && (
              <div className="empty-state">
                <div className="empty-state__text">{t("topics.loadError")}</div>
                <Button variant="secondary" onClick={loadCatalog}>{t("common.retry")}</Button>
              </div>
            )}

            <TopicImport compact />
          </>
        )}
      </div>

      </>}
      {/* Overlays */}
      {actionSheetRecord && (
        <TopicActionSheet
          showVersion={preview}
          record={actionSheetRecord}
          onClose={() => setActionSheetRecord(null)}
          onInfo={(r) => { setInfoTopic(r); }}
          onStatistics={setStatisticsTopic}
          onLanguage={(record) => requestTopicLanguage({ record })}
          onDelete={(r) => setDeleting(r)}
        />
      )}

      {infoTopic && (
        <InfoModal
          title={getInterfaceTopicTitle(infoTopic.meta.id, infoTopic.meta.title)}
          about={infoTopic.meta.about}
          modes={infoTopic.modes?.filter(isPickableMode)}
          onClose={() => setInfoTopic(null)}
        />
      )}

      {deleting && (
        <Modal
          title={t("topics.deleteTitle")}
          onClose={() => setDeleting(null)}
          actions={
            <>
              <Button variant="secondary" onClick={() => setDeleting(null)}>{t("common.cancel")}</Button>
              <Button variant="danger" onClick={handleDelete}>{t("common.delete")}</Button>
            </>
          }
        >{t("topics.deleteConfirm", { title: getInterfaceTopicTitle(deleting.meta.id, deleting.meta.title) })}
        </Modal>
      )}

    </div>
  );
}
