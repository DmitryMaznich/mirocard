import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAppStore } from "@/core/store";
import { saveTopicVisit } from "@/features/topics/topicUiPreviewModel";
import { api } from "@/core/api";
import { pushOp } from "@/core/syncApi";
import PrintPageView from "@/handwriting/PrintPageView";
import { openPdf, pdfFileName, pdfSavesOnDevice, pdfTab, printPdf } from "@/handwriting/printPdf.js";
import { buildPageTask, glyphMapOf } from "@/topics/renderers/propis2/pageTask.js";
import { isPrintPaper } from "@/handwriting/printPapers.js";
import { NOTEBOOK_KEYS, deckPapers, kitToLibraryItems, layoutChange, newId, newPage, newSet, notebookLayout, notebookSections, screenPagesOf as screenPagesOfPage, pageFromPreset, pageFormat, pageGridKind, pageMargin, pageBandFill, pageMidDash, pageNoSlant, pageToLines, mixedSettings, othersDiffer, pickFragment, setToLines, taskGrid } from "@/topics/renderers/propis2/model.js";
import { LATIN_KIT_OLD_TITLES, ladderIndex } from "@/topics/renderers/propis2/data.js";
import { SYNC_PREFIX, diffOps, mergeRemote, snapshotDocs, snapshotFromRemote } from "@/topics/renderers/propis2/syncLib.js";
import { applyLayout, clearDraft, emptyLibrary, isBlankNotebook, loadDraft, loadLibrary, mergeNotebook, migrateToNotebooks, notebookJson, openKitCopies, pagesTakeNotebookRuling, retitleKitCopies, presetsToNotebooks, removePage, removeSet, saveDraft, saveLibrary, setTitleOf, upsertPage, upsertSet } from "@/topics/renderers/propis2/storage.js";
import Propis2Library from "./Propis2Library";
import { Propis2LangSheet, Propis2MyLangsSheet } from "./Propis2LangPicker";
import { getUiLanguage } from "@/shared/i18n/uiLanguage.js";
import { keepMyLanguagesLocal, loadMyLanguagesDoc, myLanguagesOn, newerRemotePrefs, offeredLanguages, resolveMyLanguages, saveMyLanguages } from "@/topics/renderers/propis2/myLanguages.js";
import { deckLanguages, fixLegacyNotebookLangs, langOf, languageView, langStyles, mostUsedLang, pickLanguage, pickStyle, styleOf } from "@/topics/renderers/propis2/languages.js";
import Propis2Editor from "./Propis2Editor";
import Propis2ShowPanel from "./Propis2ShowPanel";
import Propis2SaveDialog from "./Propis2SaveDialog";
import Propis2PrintDialog from "./Propis2PrintDialog";
import CoverSide from "./cover/CoverSide.jsx";
import { migrateLegacy, normalizeCover } from "./cover/coverConfig.js";
import { setBackInterceptor } from "@/shared/navigation/backInterceptor";
import "./propis2.css";

// Home screen of `propis2`: library -> editor -> student view. The library lives in IndexedDB on this device. A notebook that is
// opened or edited is worked on as a SESSION (a draft in memory, mirrored to this device): nothing reaches «Мои тетради» until the
// adult confirms (save button / the question when leaving), so opening an editor never leaves a «Новая тетрадь» behind.
const UNDO_TYPING_MS = 1000;
const UNDO_DEPTH = 200;

export default function Propis2Home({ db }) {
  const setScreen = useAppStore((s) => s.setScreen);
  const activeTopicId = useAppStore((s) => s.activeTopicId);
  const deckRecord = useAppStore((s) => s.topicRecords.find((r) => r.meta.id === activeTopicId));
  // the constructor opened: the topic is the student's latest on «Продолжить» (no lesson is written for it)
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const builderModeId = deckRecord?.modes?.find((m) => m.type === "builder")?.id ?? null;
  useEffect(() => { if (activeTopicId) saveTopicVisit(activeStudentId, { topicId: activeTopicId, modeId: builderModeId }); }, [activeStudentId, activeTopicId, builderModeId]);
  // a deck with several writing languages (propis2/languages.js, docs/propis2-languages.md): the language belongs to the NOTEBOOK —
  // one «student» may be a whole class, a child may write in two languages. Everything below works on the deck as the language of the
  // notebook being worked on; in the list, as the language a new notebook will get (`newLang`, remembered on this device)
  const languages = deckLanguages(deckRecord);
  // (until one is picked on this device: the language most of the library is in, once it is loaded — Bulgarian for the Bulgarian customer)
  const [newLang, setNewLangState] = useState(() => (languages ? pickLanguage(deckRecord, readNewLang(activeTopicId)) : null));
  // (the writing style is not chosen for a new notebook: each page picks its own in the editor, owner 2026-11-10)
  const setNewLang = (id) => { setNewLangState(id); writeNewLang(activeTopicId, id); };
  const [langSheet, setLangSheet] = useState(false);
  const [langFilter, setLangFilterState] = useState("all");
  // «Мои языки» (myLanguages.js; only a deck with `meta.myLanguages`): the account's list, the device's copy first
  const flags = useAppStore((s) => s.account?.featureFlags);
  const myOn = myLanguagesOn(deckRecord);
  const [myDoc, setMyDoc] = useState(null);
  const myDocRef = useRef(null);
  myDocRef.current = myDoc;
  const [mySheet, setMySheet] = useState(false);
  useEffect(() => { if (!myOn) return undefined; let alive = true; loadMyLanguagesDoc(db).then((d) => { if (alive && d) setMyDoc(d); }).catch(() => {}); return () => { alive = false; }; }, [myOn, db]);
  const [library, setLibrary] = useState(emptyLibrary);
  const [loaded, setLoaded] = useState(false);
  const [view, setView] = useState({ name: "library" });
  const [fragment, setFragment] = useState(null);
  const [fragmentStyle, setFragmentStyle] = useState(null); // the style of the row the tapped word is in (`row.style`), null: the part's
  const [shownPage, setShownPage] = useState(0); // the screen page the viewer shows (0-based, whole notebook), to edit exactly that page
  // the student view of a notebook shows one run of pages on the same paper at a time (model.js notebookSections): which run, and on
  // which of its pages it opens (a page index in the run, or "last" when coming back from the next run)
  const [part, setPart] = useState({ index: 0, startAt: 0 });
  const [partPages, setPartPages] = useState({}); // screen pages each run really takes, as the viewer reports them (by its page ids)
  // printing: the dialog (cover, page numbers) first; the choice is remembered per notebook on this device
  const [printAsk, setPrintAsk] = useState(false);
  const [printRun, setPrintRun] = useState(0); // bumped to make the PDF once the chosen cover is on the (hidden) print sheets
  // the PDF (owner, 2026-10-14: no print dialog — the app makes the file): { status: "making" | "ready" | "error", blob, name, progress }
  const [pdfJob, setPdfJob] = useState(null);
  const pdfTabRef = useRef(null); // the tab the PDF opens in, opened at the tap (printPdf.js)
  const [printCfgs, setPrintCfgs] = useState(() => readPrintCfgs());
  const [bundleKits, setKits] = useState([]); // «Методика» kits: a big file, loaded when the topic opens, not with the app
  // the Russian «Методика» kits are bundled; a deck carrying its own (a variant) or with languages only (each its own or the bundled) —
  // loaded anyway for a deck with languages: its Russian takes them
  const deckKits = languages ? null : deckRecord?.kits;
  useEffect(() => { if (deckKits) return undefined; let alive = true; import("@/topics/renderers/propis2/kits.json").then((m) => { if (alive) setKits(m.default?.kits ?? []); }).catch(() => {}); return () => { alive = false; }; }, [deckKits]);
  const kits = deckKits ?? bundleKits;
  const saveTimer = useRef(null);
  const latest = useRef(library);
  latest.current = library;

  // the notebook being worked on: {sid, lib, base, past, future}; lib !== base means unsaved changes. past / future: the undo / redo
  // history of this session, entries {lib, pageId} (the whole notebook as it was, and the page that was open: undo goes back there)
  const [session, setSession] = useState(null);
  const [ask, setAsk] = useState(null); // the confirmation dialog: {mode: "leave" | "save"}
  const [draft, setDraft] = useState(null); // an unsaved notebook a closed app left on this device
  const working = session ? session.lib : library;
  const sessionSet = session ? session.lib.sets.find((st) => st.id === session.sid) : null; // the notebook being worked on
  // «Мои языки»: the languages offered here (the ready notebooks, a new notebook, the filter) — all of the deck's without the flag
  const notebookLangs = useMemo(() => (myOn ? [...new Set(library.sets.map(langOf))] : []), [myOn, library.sets]);
  const myIds = useMemo(
    () => (myOn ? resolveMyLanguages(deckRecord, myDoc?.langs, { uiLanguage: getUiLanguage(), notebookLangs, flags: flags ?? [] }) : null),
    [myOn, deckRecord, myDoc, notebookLangs, flags],
  );
  const listLangs = useMemo(() => (myOn ? languages.filter((l) => myIds.includes(l.id)) : languages), [myOn, languages, myIds]);
  // a new notebook's language is one of mine
  const curNewLang = myOn && !myIds.includes(newLang) ? myIds[0] : newLang;
  const setMyLanguages = (ids) => {
    const next = languages.filter((l) => ids.includes(l.id)).map((l) => l.id);
    if (!next.length) return;
    setMyDoc({ langs: next, updatedAt: Date.now() });
    saveMyLanguages(next, db).then(setMyDoc).catch(() => {});
    if (langFilter !== "all" && !next.includes(langFilter) && !library.sets.some((st) => langOf(st) === langFilter)) setLangFilterState("all");
  };
  // the store shows the modes of my languages (the dictation, the cards' language: myLanguagesView.js)
  const myKey = myIds ? myIds.join() : "";
  useEffect(() => { if (myOn && myKey && myKey !== (useAppStore.getState().myLanguages ?? []).join()) useAppStore.getState().setMyLanguages(myKey.split(",")); }, [myOn, myKey]);
  // picking a language in the filter makes it the language of the next new notebook (one tap, owner 2026-11-16)
  const setLangFilter = (id) => { setLangFilterState(id); if (myOn && id !== "all" && myIds.includes(id)) setNewLang(id); };
  const lang = languages ? (sessionSet ? pickLanguage(deckRecord, langOf(sessionSet)) : curNewLang) : null;
  // the default writing style of the notebook's pages (docs/latin-letters.md): the language's first one — or `set.style` of a notebook that
  // has one (made before styles moved to the pages, or a copy of a ready notebook in its style); null when the language has none
  const writingStyle = languages ? pickStyle(deckRecord, lang, sessionSet ? styleOf(sessionSet) : null) : null;
  const topicRecord = languages ? languageView(deckRecord, lang, writingStyle) : deckRecord;
  // a PAGE may write in a style of its own (`page.style`, docs/propis2-languages.md «Стиль у страницы»): only when the notebook's language
  // has more than one style; a page without one writes in the notebook's. Everything that draws a page takes the record of its style.
  const langStyleList = languages ? langStyles(languages.find((l) => l.id === lang)) : null;
  const multiStyle = Boolean(langStyleList && langStyleList.length > 1);
  const pageStyle = useCallback((p) => (multiStyle ? pickStyle(deckRecord, lang, p?.style ?? writingStyle) : writingStyle), [multiStyle, deckRecord, lang, writingStyle]);
  const recordOfStyle = useCallback((st) => (languages ? languageView(deckRecord, lang, st) : deckRecord), [languages, deckRecord, lang]);
  const recordOfPage = useCallback((p) => recordOfStyle(pageStyle(p)), [recordOfStyle, pageStyle]);
  // the styles the editor offers, each with the papers it writes on: on a print paper (printPapers.js) a row may take only a style that has
  // it; on any other paper every style (the Russian print capitals stand on the copybook ruling too — Propis2Editor rowStyleOptions)
  const styleChoices = useMemo(() => (multiStyle ? langStyleList.map((st) => ({ ...st, paperIds: deckPapers(recordOfStyle(st.id)).map((g) => g.id) })) : null), [multiStyle, langStyleList, recordOfStyle]);
  // the paper button offers the papers of every style (the page has no style button since 2026-11-20: a Russian page goes onto the print
  // letters' cell by its paper); the first style that has the picked paper becomes the page's (refitStyle below)
  const paperChoices = useMemo(() => {
    if (!multiStyle) return null;
    const seen = new Map();
    // each paper under the first style that has it: the list shows the groups («Проп», «Печ») when there is more than one
    for (const st of langStyleList) for (const g of deckPapers(recordOfStyle(st.id))) if (!seen.has(g.id)) seen.set(g.id, { ...g, group: st.short ?? st.title });
    const out = [...seen.values()];
    // two papers of the same name in different styles (the copybook «Клетка» and the print letters' one): the name says whose
    const named = out.map((g) => (out.some((o) => o !== g && o.label === g.label) && g.group !== out.find((o) => o.label === g.label)?.group ? { ...g, label: `${g.label} · ${langStyleList.find((st) => (st.short ?? st.title) === g.group)?.title ?? g.group}` } : g));
    return new Set(named.map((g) => g.group)).size > 1 ? named : named.map(({ group: _g, ...g }) => g);
  }, [multiStyle, langStyleList, recordOfStyle]);
  // runs of the notebook by paper AND style (model.js notebookSections)
  const sectionOpts = useMemo(() => (multiStyle ? { styleOf: pageStyle, glyphMapOf: (st) => glyphMapOf(recordOfStyle(st)) } : undefined), [multiStyle, pageStyle, recordOfStyle]);
  const dirty = Boolean(session && session.lib !== session.base);
  const isNewNb = Boolean(session && !library.sets.some((st) => st.id === session.sid));

  const syncedRef = useRef(new Map()); // what the account is known to hold, per document (see syncLib.js)

  // Autosave: debounced write after every change, flushed when the screen goes away. The same tick sends what changed
  // (pages, sets, presets, deletions) to the account through the offline queue.
  const flush = useCallback(() => {
    saveLibrary(latest.current, db).catch(() => {});
    const { ops, next } = diffOps(syncedRef.current, latest.current);
    syncedRef.current = next;
    for (const op of ops) pushOp("kv.upsert", op).catch(() => {});
  }, [db]);
  const persist = useCallback((next) => {
    setLibrary(next);
    latest.current = next;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(flush, 300);
  }, [flush]);

  // Pull the account's documents (last write wins per document); whatever the account lacks or has older goes up with the next flush.
  const pullRemote = useCallback(async () => {
    try {
      const res = await api.get(`/account/kv?prefix=${encodeURIComponent(SYNC_PREFIX)}`);
      if (!Array.isArray(res?.kv)) return;
      syncedRef.current = snapshotFromRemote(res.kv);
      const remotePrefs = newerRemotePrefs(res.kv, myDocRef.current);
      if (remotePrefs) { setMyDoc(remotePrefs); keepMyLanguagesLocal(remotePrefs, db).catch(() => {}); }
      const before = latest.current;
      const pulled = openKitCopies(pagesTakeNotebookRuling(migrateToNotebooks(presetsToNotebooks(mergeRemote(before, res.kv)))));
      // the Bulgarian customer's old notebooks may arrive only now, on a new device (languages.js)
      const merged = fixLegacyNotebookLangs(pulled, useAppStore.getState().topicRecords.find((r) => r.meta.id === useAppStore.getState().activeTopicId));
      persist(merged);
      // The open notebook works on its own copy of the library: bring what another device changed in it onto the screen. Unsaved
      // edits of this session are carried over onto the new copy; the undo history (made of the old copies) starts over.
      setSession((cur) => {
        if (!cur || !merged.sets.some((st) => st.id === cur.sid) || notebookJson(merged, cur.sid) === notebookJson(before, cur.sid)) return cur;
        const lib = cur.lib === cur.base ? merged : mergeNotebook(merged, cur.lib, cur.sid, cur.base);
        return { ...cur, lib, base: merged, past: [], future: [] };
      });
    } catch {
      // offline or signed out: the local library keeps working, the queue catches up later
    }
  }, [persist, db]);

  useEffect(() => {
    let alive = true;
    loadLibrary(db)
      .then((raw) => {
        if (!alive) return;
        // no page lives outside a notebook: what was saved loose becomes a notebook of one page (and goes up with the next flush)
        const opened = openKitCopies(pagesTakeNotebookRuling(migrateToNotebooks(presetsToNotebooks(raw))));
        // the Bulgarian customer's notebooks, made in `propis2_bg` before «Прописи» had languages, are Bulgarian (languages.js)
        const lib = fixLegacyNotebookLangs(opened, useAppStore.getState().topicRecords.find((r) => r.meta.id === useAppStore.getState().activeTopicId));
        // the language of a new notebook, until one is picked on this device: the language most of the library is in
        const { activeTopicId: topicId, topicRecords } = useAppStore.getState();
        const most = !readNewLang(topicId) && mostUsedLang(lib);
        if (most) setNewLangState((cur) => pickLanguage(topicRecords.find((r) => r.meta.id === topicId), most) ?? cur);
        syncedRef.current = snapshotDocs(raw);
        latest.current = lib;
        setLibrary(lib);
        setLoaded(true);
        if (lib !== raw) persist(lib);
        pullRemote();
        loadDraft(db).then((d) => { if (alive) setDraft(d); }).catch(() => {});
      })
      .catch(() => { if (alive) setLoaded(true); });
    return () => { alive = false; };
  }, [db, pullRemote, persist]);
  useEffect(() => {
    const onVisible = () => { if (document.visibilityState === "visible") pullRemote(); };
    document.addEventListener("visibilitychange", onVisible);
    // two devices both on screen never fire visibilitychange: pull now and then too (like the app-wide sync in App.jsx)
    const timer = setInterval(() => { if (document.visibilityState === "visible") pullRemote(); }, 20_000);
    return () => { document.removeEventListener("visibilitychange", onVisible); clearInterval(timer); };
  }, [pullRemote]);
  useEffect(() => () => { clearTimeout(saveTimer.current); flush(); }, [flush]);

  const glyphMap = glyphMapOf(topicRecord);
  // a variant deck (another alphabet, scripts/build-propis2-deck.mjs --variant) does not take the Russian kits (Russian letters and
  // words): only the ready notebooks its deck carries (`topicRecord.kits`: the digits, with its own text pages)
  const ownKits = topicRecord?.meta?.methodology !== false || Boolean(topicRecord?.kits?.length);
  // a new notebook starts on the deck's first paper (a variant deck: its own ruling, model.js deckPapers)
  const newPaper = useMemo(() => { const id = deckPapers(topicRecord)[0]?.id; return id && id !== "propis" ? { gridKind: id } : {}; }, [topicRecord]);
  // one series (data.js PROPIS2_LADDER), then the digits and the blank notebooks
  const presetsOf = (list) => list.map((k, i) => ({ k, i })).sort((a, b) => ladderIndex(a.k.id) - ladderIndex(b.k.id) || a.i - b.i)
    .map(({ k }) => ({ id: `kit:${k.id}`, title: k.title, description: k.description, kit: k, builtin: true }));
  const readyOf = (ps, lang) => ({ id: lang ? `${lang}|${ps.id}` : ps.id, title: ps.title, description: ps.description, pages: ps.kit ? ps.kit.pages.length : 1, ps, lang });
  // with languages: every language's ready notebooks (its own kits; the bundled Russian ones for a language with the methodology)
  const readyAll = useMemo(() => {
    if (!languages) return presetsOf(ownKits ? kits : []).map((ps) => readyOf(ps, null));
    return listLangs.flatMap((l) => {
      const v = languageView(deckRecord, l.id);
      const own = v.meta?.methodology !== false || Boolean(v.kits?.length);
      return presetsOf(own ? (v.kits ?? bundleKits) : []).map((ps) => readyOf(ps, l.id));
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [languages, listLangs, deckRecord, ownKits, kits, bundleKits]);
  // copies taken before the ready notebooks got their ladder titles follow the new title while they still have the old one
  useEffect(() => {
    if (languages || !loaded || !ownKits || !kits.length) return;
    const next = retitleKitCopies(library, Object.fromEntries(kits.map((k) => [k.id, k.title])));
    if (next !== library) persist(next);
  }, [languages, loaded, ownKits, kits, library, persist]);
  // ...and so do the copies of a deck with languages (the Latin notebooks, Russian titles until 2026-11-10, now English for the cover)
  useEffect(() => {
    if (!languages || !loaded) return;
    const titles = Object.fromEntries(languages.flatMap((l) => (l.kits ?? []).map((k) => [k.id, k.title])));
    const next = retitleKitCopies(library, titles, LATIN_KIT_OLD_TITLES, Date.now(), []);
    if (next !== library) persist(next);
  }, [languages, loaded, library, persist]);
  // a copy of a ready notebook is known by its source (and, with languages, its language: the Bulgarian «Цифры» is not the Russian one)
  const sourceOf = (st) => st.sourceId ?? (st.kit ? `kit:${st.kit}` : null);
  const takenKey = (st) => (languages ? `${langOf(st)}|${sourceOf(st)}` : sourceOf(st));
  const takenIds = useMemo(() => new Set(library.sets.filter(sourceOf).map(takenKey)), [library.sets, languages]); // eslint-disable-line react-hooks/exhaustive-deps
  const ready = useMemo(() => readyAll.filter((r) => !takenIds.has(r.id)), [readyAll, takenIds]);
  const ownCopyOf = (ps, rLang = null) => {
    const key = rLang ? `${rLang}|${ps.id}` : ps.id;
    const existing = library.sets.find((st) => sourceOf(st) && takenKey(st) === key);
    if (existing) return { lib: library, set: existing };
    // (a kit with its own writing style, the Latin series «Британские соединённые»: its copy is written in that style)
    const tag = (st) => (rLang ? { ...st, lang: rLang, ...(ps.kit?.style ? { style: ps.kit.style } : {}) } : st);
    if (ps.kit) {
      const { set: kitSet, pages: nps } = kitToLibraryItems(ps.kit);
      const ns = tag(kitSet);
      return { lib: upsertSet(nps.reduce((lib, pg) => upsertPage(lib, pg), library), ns), set: ns };
    }
    const pg = pageFromPreset(ps);
    const nb = tag(newSet(pg.title, { id: `st_${pg.id}`, ruling: pg.ruling, pageIds: [pg.id], createdAt: pg.createdAt, sourceId: ps.id }));
    return { lib: upsertSet(upsertPage(library, pg), nb), set: nb };
  };
  // the list with languages: one list of every notebook, each with its language's mark, and a filter — both only when the list holds
  // more than one language (the notebooks', the new notebook's, the ready ones'). The filter narrows the notebooks and the ready ones.
  // notebooks of a language this deck does not have (an English notebook made in the test copy `propis2_lang`, whose library is this
  // same one, docs/latin-letters.md) are not listed here — kept, never deleted, waiting for their language
  const knownSets = useMemo(() => (languages ? library.sets.filter((st) => languages.some((l) => l.id === langOf(st))) : library.sets), [languages, library.sets]);
  const usedLangs = useMemo(() => (languages ? new Set([...knownSets.map(langOf), curNewLang, ...(myIds ?? [])]) : null), [languages, knownSets, curNewLang, myIds]);
  // the ready notebooks of every language are always offered (owner, 2026-11-02: the Kazakh ones were hidden until Kazakh was in use),
  // so their languages count for the marks and the filter too
  const shownLangs = useMemo(() => (languages ? new Set([...usedLangs, ...ready.map((r) => r.lang)]) : null), [languages, usedLangs, ready]);
  const multiLang = Boolean(shownLangs && shownLangs.size > 1);
  // «Мои языки»: the filter has a chip per language of mine; the notebooks of a language taken off the list (kept, owner 2026-11-16) are under
  // ONE chip «Другие» (owner, 2026-11-19: a chip of a language that is not mine, while the new notebook offers no choice, is illogical)
  const otherLangs = useMemo(() => (myOn ? new Set(knownSets.map(langOf).filter((id) => !myIds.includes(id))) : null), [myOn, knownSets, myIds]);
  const shownSets = useMemo(() => {
    if (!languages || langFilter === "all") return knownSets;
    if (langFilter === OTHER) return knownSets.filter((st) => otherLangs?.has(langOf(st)));
    return knownSets.filter((st) => langOf(st) === langFilter);
  }, [languages, langFilter, knownSets, otherLangs]);
  const shownReady = useMemo(() => (!languages ? ready : ready.filter((r) => langFilter === "all" || r.lang === langFilter)), [languages, ready, langFilter]);
  const markOf = (id) => { const i = languages?.findIndex((l) => l.id === id) ?? -1; const l = languages?.[i]; return { short: l?.short ?? id?.toUpperCase(), title: l?.title ?? id, tone: Math.max(i, 0) % 4 }; };
  const langCounts = useMemo(() => (languages ? Object.fromEntries(languages.map((l) => [l.id, library.sets.filter((st) => langOf(st) === l.id).length])) : {}), [languages, library.sets]);
  // ---- the session of a notebook: open it, work on it, confirm or drop ----
  const startSession = (sid, lib = library) => setSession({ sid, lib, base: lib, past: [], future: [] });
  // Every change of the notebook goes through here and can be undone. Typing (`typing`: the text field, the title) is ONE step while
  // the keys come less than UNDO_TYPING_MS apart, as in a text editor; anything else is a step of its own.
  const lastTyping = useRef(0);
  const edit = (next, { typing = false } = {}) => {
    const now = Date.now();
    const join = typing && now - lastTyping.current < UNDO_TYPING_MS;
    lastTyping.current = typing ? now : 0;
    const pageId = view.pageId ?? null;
    setSession((cur) => {
      if (!cur || next === cur.lib) return cur;
      const past = join && cur.past.length ? cur.past : [...cur.past, { lib: cur.lib, pageId }].slice(-UNDO_DEPTH);
      return { ...cur, lib: next, past, future: [] };
    });
  };
  // the page to show after a step back/forward: the one open when that change was made, or one that still exists in the notebook
  const pageAfter = (lib, wanted) => {
    if (wanted && lib.pages.some((p) => p.id === wanted)) return wanted;
    return lib.sets.find((st) => st.id === session?.sid)?.pageIds[0] ?? null;
  };
  const undo = () => {
    if (!session?.past.length) return;
    lastTyping.current = 0;
    const { lib, pageId } = session.past[session.past.length - 1];
    setSession({ ...session, lib, past: session.past.slice(0, -1), future: [{ lib: session.lib, pageId: view.pageId ?? null }, ...session.future] });
    const to = pageAfter(lib, pageId);
    if (to && to !== view.pageId) setView({ ...view, pageId: to });
  };
  const redo = () => {
    if (!session?.future.length) return;
    lastTyping.current = 0;
    const { lib, pageId } = session.future[0];
    setSession({ ...session, lib, past: [...session.past, { lib: session.lib, pageId: view.pageId ?? null }], future: session.future.slice(1) });
    const to = pageAfter(lib, pageId);
    if (to && to !== view.pageId) setView({ ...view, pageId: to });
  };
  const endSession = () => { setSession(null); setAsk(null); setFragment(null); setDraft(null); clearDraft(db).catch(() => {}); };
  const toLibrary = () => { endSession(); setView({ name: "library" }); };
  // what the adult confirmed goes into the library as THAT notebook only
  const keepSession = (name) => {
    const lib = name ? setTitleOf(session.lib, session.sid, name) : session.lib;
    persist(mergeNotebook(latest.current, lib, session.sid, session.base));
    return lib;
  };
  const requestLeave = () => { if (dirty) setAsk({ mode: "leave" }); else toLibrary(); };
  // The system Back button does what the on-screen back does: close the question / the show panel, step out of the viewer or
  // the editor (asking to save unsaved work), and only from the library leave the topic.
  useEffect(() => {
    setBackInterceptor(() => {
      if (ask) { setAsk(null); return true; }
      if (fragment) { setFragment(null); return true; }
      if (view.name === "editor") { const bt = view.backTo; if (bt && bt.name !== "library") setView(bt); else requestLeave(); return true; }
      if (view.name === "show" || view.name === "showSet") { if (view.from === "editor") setView({ ...view, name: "editor" }); else requestLeave(); return true; }
      return false;
    });
    return () => setBackInterceptor(null);
  });
  const onSaveClick = () => {
    if (!session || !dirty) return;
    if (isNewNb) { setAsk({ mode: "save" }); return; }
    const lib = keepSession();
    setSession((cur) => (cur ? { ...cur, lib, base: lib } : cur));
    clearDraft(db).catch(() => {});
  };
  const dialog = ask && session ? (
    <Propis2SaveDialog
      mode={ask.mode}
      isNew={isNewNb}
      defaultName={sessionSet?.title ?? ""}
      onSave={(name) => {
        const lib = keepSession(name);
        if (ask.mode === "leave") toLibrary();
        else { setSession((cur) => (cur ? { ...cur, lib, base: lib } : cur)); setAsk(null); clearDraft(db).catch(() => {}); }
      }}
      onDiscard={toLibrary}
      onStay={() => setAsk(null)}
    />
  ) : null;
  // the unsaved notebook is mirrored to this device (not to the account) while it differs from what is saved
  useEffect(() => {
    if (!session || session.lib === session.base) return undefined;
    const t = setTimeout(() => {
      const st = session.lib.sets.find((x) => x.id === session.sid);
      if (st) saveDraft({ sid: session.sid, set: st, pages: st.pageIds.map((id) => session.lib.pages.find((pg) => pg.id === id)).filter(Boolean), savedAt: Date.now() }, db).catch(() => {});
    }, 500);
    return () => clearTimeout(t);
  }, [session, db]);
  const resumeDraft = () => {
    if (!draft) return;
    const lib = pagesTakeNotebookRuling(mergeNotebook(library, { sets: [draft.set], pages: draft.pages }, draft.sid));
    setSession({ sid: draft.sid, lib, base: library, past: [], future: [] });
    setView({ name: "editor", pageId: draft.set.pageIds[0], backTo: { name: "library" } });
  };

  // the student view of a notebook, opened on its first page or on the page `pageId`
  const showNotebook = (st, pagesByIdNow, extra, pageId = null) => {
    const secs = notebookSections(st, pagesByIdNow, glyphMap, sectionOpts);
    const at = Math.max(0, secs.findIndex((sec) => sec.pageIds.includes(pageId)));
    let startAt = 0;
    if (pageId && secs[at]) for (const id of secs[at].pageIds) { if (id === pageId) break; const pg = pagesByIdNow.get(id); startAt += screenPagesOfPage(pg, glyphMapOf(recordOfPage(pg))); }
    setPart({ index: at, startAt });
    setPartPages({});
    setShownPage(0);
    setView({ name: "showSet", setId: st.id, ...extra });
  };
  const openReady = (id) => { const r = readyAll.find((x) => x.id === id); if (!r) return; const { lib, set: st } = ownCopyOf(r.ps, r.lang); startSession(st.id, lib); showNotebook(st, new Map(lib.pages.map((p) => [p.id, p])), { from: "library" }); };
  const editReady = (id) => { const r = readyAll.find((x) => x.id === id); if (!r) return; const { lib, set: st } = ownCopyOf(r.ps, r.lang); startSession(st.id, lib); setView({ name: "editor", pageId: st.pageIds[0], backTo: { name: "library" } }); };
  // a new page is a notebook of one page (there is no page outside a notebook); it is not in the list until it is confirmed
  const createPage = (p) => {
    const nb = newSet(p.title, { id: `st_${p.id}`, ruling: p.ruling, pageIds: [p.id], createdAt: p.createdAt, ...(languages ? { lang: curNewLang } : {}) });
    startSession(nb.id, upsertSet(upsertPage(library, p), nb));
    setView({ name: "editor", pageId: p.id, backTo: { name: "library" } });
  };
  const page = view.pageId ? working.pages.find((p) => p.id === view.pageId) : null;
  const set = view.setId ? working.sets.find((st) => st.id === view.setId) : null;
  const pagesById = useMemo(() => new Map(working.pages.map((p) => [p.id, p])), [working.pages]);
  const blankIds = useMemo(() => {
    const byId = new Map(library.pages.map((p) => [p.id, p]));
    return shownSets.filter((st) => isBlankNotebook(st, byId)).map((st) => st.id);
  }, [shownSets, library.pages]);

  // The student view's layout is heavy (a whole set: hundreds of rows): built once per content, not on every render
  // (turning a page and opening the show panel re-render this screen). A notebook is laid out one run of pages on the same paper at
  // a time (each on its own paper); a notebook on one paper is one run, the whole notebook at once as before.
  const sections = useMemo(() => {
    if (!(view.name === "showSet" && set)) return null;
    const secs = notebookSections(set, pagesById, glyphMap, sectionOpts);
    let start = 0;
    for (const sec of secs) { sec.start = start; start += partPages[sec.pageIds.join()] ?? sec.pages; }
    return { list: secs, total: start };
  }, [view.name, set, pagesById, glyphMap, partPages, sectionOpts]);
  const partIndex = sections ? Math.min(part.index, Math.max(0, sections.list.length - 1)) : 0;
  const partSec = sections?.list[partIndex] ?? null;
  // the runs' pages and paper (not their page counts): the tasks are rebuilt only when these change
  const runsKey = sections ? sections.list.map((sec) => `${sec.key}|${sec.pageIds.join()}`).join("/") : "";
  const taskOf = useCallback((paper, lines, minPages = 0, firstPage = 0, record = topicRecord) => buildPageTask({ topicRecord: record, lines, narrowRows: paper.ruling === "narrow", grid: taskGrid(paper), noSlant: pageNoSlant(paper), midDash: pageMidDash(paper), bandFill: pageBandFill(paper), margin: pageMargin(paper), format: pageFormat(paper), minPages, firstPage }), [topicRecord]);
  // one task per run: the viewer shows the open one, printing prints them all; a run has at least as many pages as it has pages of
  // the notebook (blank pages at its end, or a whole blank notebook, are printed too)
  const runTasks = useMemo(
    () => (sections ? sections.list.map((sec) => { const record = sec.style ? recordOfStyle(sec.style) : topicRecord; return taskOf(sec.paper, setToLines(set, pagesById, glyphMapOf(record), sec.pageIds), sec.pages, sec.start, record); }) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [runsKey, set, pagesById, glyphMap, taskOf, recordOfStyle],
  );
  const showData = useMemo(() => {
    const isSet = view.name === "showSet" && set;
    if (!isSet && !(view.name === "show" && page)) return null;
    if (isSet && !partSec) return null;
    const paper = isSet ? partSec.paper : page;
    // the letters of the shown part: its style's (the panel of a tapped word writes it in that style too)
    const record = isSet ? (partSec.style ? recordOfStyle(partSec.style) : topicRecord) : recordOfPage(page);
    const map = glyphMapOf(record);
    const task = isSet ? runTasks[partIndex] : taskOf(page, pageToLines(page, map), 0, 0, record);
    return { isSet, ruling: paper.ruling, gridSource: paper, task, record, glyphMap: map };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.name, page, set, runTasks, partIndex, glyphMap, taskOf, recordOfStyle, recordOfPage]);
  // the cover: the notebook's own (`set.cover`, synced with it; a notebook printed before keeps the design remembered on this device),
  // drawn with the notebook's name
  const printKey = view.name === "showSet" && set ? set.id : view.name === "show" && page ? page.id : null;
  const printTitle = view.name === "showSet" && set ? set.title : page?.title ?? "";
  const coverFirstPage = view.name === "showSet" && set ? pagesById.get(set.pageIds[0]) : page;
  const coverSet = view.name === "showSet" ? set : page ? working.sets.find((st) => st.pageIds.includes(page.id)) ?? null : null;
  const squaredFirst = Boolean(coverFirstPage) && taskGrid(coverFirstPage) === "square";
  const printCfg = { numbers: true, booklet: false, ...(printKey ? printCfgs[printKey] : null) };
  // the pages printed: the notebook's screen pages, or the one page's
  const printPageCount = view.name === "showSet" && set ? sections?.total ?? 0 : page ? screenPagesOfPage(page, glyphMapOf(recordOfPage(page))) : 0;
  // the cover writes (its back: the alphabet) in the style of the notebook's first page
  const coverRecord = coverFirstPage ? recordOfPage(coverFirstPage) : topicRecord;
  // its first page gives the spine its paper (when the cover says "as in the notebook"); the pages and the print mode give the leaves
  const coverNotebook = useMemo(() => {
    if (!printKey || !coverFirstPage) return null;
    return { title: printTitle, a4: pageFormat(coverFirstPage) === "a4", topicRecord: coverRecord, paper: pageGridKind(coverFirstPage), pages: printPageCount, booklet: Boolean(printCfg.booklet) };
  }, [printKey, printTitle, coverFirstPage, coverRecord, printPageCount, printCfg.booklet]);
  const cover = useMemo(
    () => normalizeCover(coverSet?.cover ?? migrateLegacy(printCfg.cover, { squared: squaredFirst }), { squared: squaredFirst }),
    [coverSet?.cover, printCfg.cover, squaredFirst],
  );
  // the chosen cover goes into the notebook: into the library when the notebook is there, and into the open session (so saving it later
  // keeps it) without making the session unsaved when it was not
  const saveCover = (next) => {
    if (!coverSet) return;
    const withCover = (lib) => ({ ...lib, sets: lib.sets.map((st) => (st.id === coverSet.id ? { ...st, cover: next, updatedAt: Date.now() } : st)) });
    const inLibrary = library.sets.find((st) => st.id === coverSet.id);
    if (inLibrary) persist(upsertSet(library, { ...inLibrary, cover: next }));
    setSession((cur) => {
      if (!cur || !cur.lib.sets.some((st) => st.id === coverSet.id)) return cur;
      const lib = withCover(cur.lib);
      return { ...cur, lib, base: cur.base === cur.lib ? lib : inLibrary ? withCover(cur.base) : cur.base };
    });
  };
  useEffect(() => {
    if (!printRun) return undefined;
    let alive = true;
    const name = pdfFileName(printTitle);
    setPdfJob({ status: "making", progress: 0 });
    // after the print sheets have the chosen cover and mode (the same markup the print used, printPdf.js)
    const t = setTimeout(async () => {
      try {
        const blob = await printPdf(document.querySelector(".propis-print-all"), { onProgress: (progress) => alive && setPdfJob({ status: "making", progress }) });
        if (!alive) return;
        const tab = pdfTabRef.current;
        pdfTabRef.current = null;
        if (!blob) { tab?.close(); setPdfJob({ status: "error" }); return; }
        // the tab opened at the tap shows the PDF; without one (pop-ups blocked, closed meanwhile) — a button to tap
        // the window stays, saying where the PDF went: a tab behind the app looked like nothing happened (2026-11-03)
        if (tab && !tab.closed) { openPdf(blob, name, tab); setPdfJob({ status: "opened", blob, name }); }
        else setPdfJob({ status: "ready", blob, name });
      } catch (e) {
        console.error(e);
        if (alive) { pdfTabRef.current?.close(); pdfTabRef.current = null; setPdfJob({ status: "error" }); }
      }
    }, 60);
    return () => { alive = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printRun]);
  const onPartPages = useCallback((n) => {
    const k = partSec?.pageIds.join();
    if (k) setPartPages((cur) => (cur[k] === n ? cur : { ...cur, [k]: n }));
  }, [partSec]);

  if (!loaded) return <div className="screen propis2-home" data-testid="propis2-loading" />;

  // Student view: one page, or a whole set as one booklet (pages padded to screen-page boundaries).
  if ((view.name === "show" && page) || (view.name === "showSet" && set)) {
    const { isSet, ruling, gridSource, task, record: shownRecord, glyphMap: shownMap } = showData;
    // the page of the notebook on the screen page shown: within the run, by the screen pages each of its pages takes
    let editTarget = isSet ? partSec.pageIds[0] : page.id;
    if (isSet) { let at = partSec.start; for (const id of partSec.pageIds) { if (at > shownPage) break; editTarget = id; at += screenPagesOfPage(pagesById.get(id), shownMap); } }
    if (view.from === "editor") editTarget = null;
    return (
      <div className="propis2-view" data-testid="propis2-view">
        <PrintPageView
          key={isSet ? `${set.id}:${partIndex}:${part.startAt}` : page.id}
          task={task}
          topNav
          onPageIndexChange={setShownPage}
          onPrint={() => setPrintAsk(true)}
          printCover={cover.enabled && coverNotebook ? <CoverSide side="front" cover={cover} notebook={coverNotebook} /> : null}
          printBack={cover.enabled && cover.back.kind !== "none" && coverNotebook ? <CoverSide side="back" cover={cover} notebook={coverNotebook} /> : null}
          pageNumbers={printCfg.numbers}
          booklet={Boolean(printCfg.booklet)}
          brandMarks
          {...(isSet ? {
            pageBase: partSec.start,
            pageTotal: sections.total,
            startAt: part.startAt,
            onPageCount: onPartPages,
            printParts: runTasks.length > 1 ? runTasks : null,
            onEdge: (dir) => { setFragment(null); setPart({ index: partIndex + dir, startAt: dir < 0 ? "last" : 0 }); },
            onJump: (where) => { setFragment(null); setPart(where === "first" ? { index: 0, startAt: 0 } : { index: sections.list.length - 1, startAt: "last" }); },
          } : {})}
          onClose={() => { setFragment(null); if (view.from === "editor") setView({ ...view, name: "editor" }); else requestLeave(); }}
          onFragmentTap={({ row, localX }) => {
            const st = multiStyle ? row.style ?? null : null;
            setFragmentStyle(st);
            if (row.joinedRepeat) setFragment(`${row.joinedRepeat}#J`);
            else {
              const picked = pickFragment(row.word, localX, st ? glyphMapOf(recordOfStyle(st)) : shownMap, ruling);
              setFragment(row.separateElementCopies && picked ? `${picked}#D` : picked);
            }
          }}
        />
        {editTarget && (
          <button type="button" className="propis-ctrl-btn propis2-view-edit" aria-label="Изменить эту страницу" title="Изменить эту страницу" onClick={() => { setFragment(null); setView({ name: "editor", pageId: editTarget, backTo: isSet ? { name: "showSet", setId: set.id, from: view.from } : view.backTo }); }}>✎</button>
        )}
        {pdfJob && (
          <div className="p2-modal" role="dialog" aria-modal="true" aria-label="PDF тетради" data-testid="propis2-pdf">
            <div className="p2-modal-card p2-pdf-card">
              {pdfJob.status === "making" && <p className="p2-pdf-text">Готовлю PDF… {Math.round((pdfJob.progress ?? 0) * 100)}%</p>}
              {pdfJob.status === "error" && <p className="p2-pdf-text">Не получилось собрать PDF. Попробуйте ещё раз.</p>}
              {pdfJob.status === "ready" && <p className="p2-pdf-text">PDF готов: «{pdfJob.name}»</p>}
              {pdfJob.status === "opened" && <p className="p2-pdf-text">PDF открыт в новой вкладке: «{pdfJob.name}»</p>}
              {pdfJob.status === "saved" && (
                <p className="p2-pdf-text">PDF сохранён в «Загрузки»: «{pdfJob.name}». Откройте его из уведомления браузера или из папки «Загрузки».</p>
              )}
              <div className="p2-modal-actions">
                {pdfJob.status !== "making" && pdfJob.status !== "error" && (
                  // a fresh tap opens it (again); the window stays and says where the PDF went (2026-11-03: on Android the tap did
                  // nothing visible and the window was gone)
                  <button type="button" className="p2-modal-btn p2-modal-btn--primary" onClick={() => { const how = openPdf(pdfJob.blob, pdfJob.name); setPdfJob({ ...pdfJob, status: how === "saved" ? "saved" : "opened" }); }}>
                    {pdfSavesOnDevice() ? (pdfJob.status === "saved" ? "Сохранить ещё раз" : "Сохранить PDF") : pdfJob.status === "ready" ? "Открыть PDF" : "Открыть ещё раз"}
                  </button>
                )}
                {pdfJob.status !== "making" && <button type="button" className="p2-modal-btn" onClick={() => setPdfJob(null)}>Закрыть</button>}
              </div>
            </div>
          </div>
        )}
        {printAsk && coverNotebook && (
          <Propis2PrintDialog
            title={printTitle}
            pages={printPageCount}
            cover={cover}
            numbers={printCfg.numbers}
            booklet={printCfg.booklet}
            notebook={coverNotebook}
            onCancel={() => setPrintAsk(false)}
            onPrint={({ cover: chosen, numbers, booklet }) => {
              saveCover(chosen);
              const next = { ...printCfgs, [printKey]: { numbers, booklet } };
              setPrintCfgs(next);
              writePrintCfgs(next);
              setPrintAsk(false);
              pdfTabRef.current?.close();
              pdfTabRef.current = pdfTab(); // now, at the tap: later the browser blocks it
              setPrintRun((n) => n + 1);
            }}
          />
        )}
        {fragment && (
          <Propis2ShowPanel fragment={fragment} topicRecord={fragmentStyle ? recordOfStyle(fragmentStyle) : shownRecord} ruling={ruling} grid={gridSource ? taskGrid(gridSource) : undefined} midDash={gridSource ? pageMidDash(gridSource) : undefined} bandFill={gridSource ? pageBandFill(gridSource) : null} onClose={() => setFragment(null)} />
        )}
        {dialog}
      </div>
    );
  }

  if (view.name === "editor" && page) {
    // every page is in a notebook: the editor pages through its pages, adds / copies / deletes them, and the paper is the notebook's
    const navSet = working.sets.find((st) => st.pageIds.includes(page.id)) ?? null;
    const navIndex = navSet ? navSet.pageIds.indexOf(page.id) : -1;
    const goPage = (id) => id && setView({ ...view, pageId: id });
    const shown = navSet ? { ...page, ...notebookLayout(navSet, pagesById) } : page;
    const shownStyle = pageStyle(shown);
    const navPages = navSet ? navSet.pageIds.map((id) => (id === page.id ? page : pagesById.get(id))).filter(Boolean) : [];
    // a page that changes its style keeps its paper when the new style has it, else takes the style's first paper
    const fitPaper = (p) => {
      const papers = deckPapers(recordOfPage(p)).map((g) => g.id);
      if (!papers.length || papers.includes(pageGridKind(p))) return p;
      return papers[0] === "propis" ? { ...p, gridKind: undefined } : { ...p, gridKind: papers[0] };
    };
    // a new paper on the page: when the page's style has no such paper, the page takes the first style that has it, and its rows keep the
    // letters they were written in (they get the old style as their own, where it may stand); a row whose style cannot stand on the
    // paper — a cursive row on a print paper, whose cell snap splits the word — loses its own style (Propis2Editor rowStyleOptions)
    const fitsPaper = (stId, kind) => { const ids = styleChoices?.find((c) => c.id === stId)?.paperIds; return !ids || ids.includes(kind) || !isPrintPaper(kind); };
    const refitStyle = (prev, next) => {
      const kind = pageGridKind(next);
      if (kind === pageGridKind(prev)) return next;
      const oldStyle = pageStyle(prev);
      let style = next.style;
      const own = styleChoices.find((c) => c.id === oldStyle);
      if (own && !own.paperIds.includes(kind)) style = styleChoices.find((c) => c.paperIds.includes(kind))?.id ?? style;
      const rows = next.rows.map((r) => {
        const rs = r.style ?? (style !== oldStyle && r.text?.trim() ? oldStyle : undefined);
        if (!rs || rs === style || !fitsPaper(rs, kind)) { if (r.style === undefined) return r; const { style: _s, ...rest } = r; return rest; }
        return rs === r.style ? r : { ...r, style: rs };
      });
      return { ...next, ...(style !== undefined ? { style } : {}), rows };
    };
    const nav = navSet && navIndex >= 0 ? {
      index: navIndex,
      total: navSet.pageIds.length,
      // the notebook's pages with its paper (the computer layout shows them as thumbnails to click), and a jump to any of them
      // (the stored page objects themselves, so a thumbnail is laid out again only when its page changed; `layout`: what the notebook imposes)
      pages: navSet.pageIds.map((id) => (id === page.id ? page : pagesById.get(id))).filter(Boolean),
      layout: notebookLayout(navSet, pagesById),
      // each page drawn in its own writing style (`page.style`)
      ...(multiStyle ? { recordOf: recordOfPage } : {}),
      onGo: (i) => goPage(navSet.pageIds[i]),
      onPrev: () => goPage(navSet.pageIds[navIndex - 1]),
      onNext: () => goPage(navSet.pageIds[navIndex + 1]),
      onMoveBefore: () => { const ids = [...navSet.pageIds]; [ids[navIndex - 1], ids[navIndex]] = [ids[navIndex], ids[navIndex - 1]]; edit(upsertSet(working, { ...navSet, pageIds: ids })); },
      onMoveAfter: () => { const ids = [...navSet.pageIds]; [ids[navIndex + 1], ids[navIndex]] = [ids[navIndex], ids[navIndex + 1]]; edit(upsertSet(working, { ...navSet, pageIds: ids })); },
      onAdd: () => {
        // a blank page with the notebook's paper, right after this one
        const { id: _id, title: _t, rows: _r, createdAt: _c, updatedAt: _u, locked: _l, presetId: _p, ...layout } = shown;
        const fresh = newPage(`Страница ${navSet.pageIds.length + 1}`, layout);
        const pageIds = [...navSet.pageIds.slice(0, navIndex + 1), fresh.id, ...navSet.pageIds.slice(navIndex + 1)];
        edit(upsertSet(upsertPage(working, fresh), { ...navSet, pageIds }));
        goPage(fresh.id);
      },
      onDuplicate: () => {
        const copy = { ...page, id: newId("pg"), title: `${page.title} (копия)`, rows: page.rows.map((r) => ({ ...r, id: newId("r") })), createdAt: Date.now() };
        const pageIds = [...navSet.pageIds.slice(0, navIndex + 1), copy.id, ...navSet.pageIds.slice(navIndex + 1)];
        edit(upsertSet(upsertPage(working, copy), { ...navSet, pageIds }));
        goPage(copy.id);
      },
      // a page only (owner 2026-12-13, audit): the notebook itself is deleted in the list, never from the editor. No question —
      // «Отменить» brings the page back
      onDelete: () => {
        if (navSet.pageIds.length <= 1) return;
        const pageIds = navSet.pageIds.filter((id) => id !== page.id);
        edit(upsertSet(removePage(working, page.id), { ...navSet, pageIds }));
        goPage(pageIds[Math.min(navIndex, pageIds.length - 1)]);
      },
    } : null;
    return (
      <>
      <Propis2Editor
        key={page.id}
        nav={nav}
        page={shown}
        title={navSet ? navSet.title : undefined}
        onTitle={navSet ? (t) => edit(upsertSet(working, { ...navSet, title: t }), { typing: true }) : undefined}
        topicRecord={recordOfPage(shown)}
        language={languages ? { ...(languages.find((l) => l.id === lang) ?? {}), tone: markOf(lang).tone } : null}
        // the page's writing style: picked in the page strip like its paper (a page of print letters, the next one in the British hand)
        styles={multiStyle ? { options: styleChoices, papers: paperChoices, value: shownStyle } : null}
        onChange={(next, how) => {
          if (multiStyle) next = refitStyle(shown, next);
          if (multiStyle && next.style !== shown.style) next = fitPaper(next);
          // the format is the whole notebook's (one booklet when printed); the rest of the paper and the rows are this page's
          const change = navSet ? layoutChange(shown, next) : {};
          const patch = Object.fromEntries(Object.entries(change).filter(([k]) => NOTEBOOK_KEYS.includes(k)));
          let lib = Object.keys(patch).length ? applyLayout(working, navSet.id, patch) : working;
          // a one-page notebook is named after its page
          if (navSet && navSet.pageIds.length === 1 && next.title !== shown.title) lib = upsertSet(lib, { ...lib.sets.find((st) => st.id === navSet.id), title: next.title });
          edit(upsertPage(lib, next), how);
        }}
        notebook={navSet && navSet.pageIds.length > 1 ? {
          total: navSet.pageIds.length,
          mixed: { ...mixedSettings(navSet, pagesById), ...(multiStyle && new Set(navPages.map(pageStyle)).size > 1 ? { style: true } : {}) },
          othersDiffer: (key, value) => (key === "style" ? navPages.some((p) => p.id !== page.id && pageStyle(p) !== value) : othersDiffer(navSet, pagesById, page.id, key, value)),
          applyAll: (key, value) => {
            let lib = applyLayout(working, navSet.id, { [key]: value });
            // every page in the new style: a paper it does not have is replaced on the pages that had it
            if (key === "style") for (const id of navSet.pageIds) { const p = lib.pages.find((x) => x.id === id); const fit = p && fitPaper(p); if (fit && fit !== p) lib = upsertPage(lib, fit); }
            // the paper on every page: each page refits its style and rows as when its own paper changes
            if (key === "gridKind" && multiStyle) for (const id of navSet.pageIds) { const was = id === page.id ? page : pagesById.get(id); const p = lib.pages.find((x) => x.id === id); const fit = was && p && refitStyle(was, p); if (fit && fit !== p) lib = upsertPage(lib, fit); }
            edit(lib);
          },
        } : null}
        onUndo={undo}
        onRedo={redo}
        canUndo={Boolean(session?.past.length)}
        canRedo={Boolean(session?.future.length)}
        onBack={() => { const bt = view.backTo; if (bt && bt.name !== "library") setView(bt); else requestLeave(); }}
        dirty={dirty}
        onSave={onSaveClick}
        onShow={() => (navSet ? showNotebook(navSet, pagesById, { pageId: page.id, from: "editor", backTo: view.backTo }, page.id) : setView({ name: "show", pageId: page.id, from: "editor", backTo: view.backTo }))}
      />
      {dialog}
      </>
    );
  }

  // the filter with «Мои языки»: my languages (those with notebooks or ready ones), «Другие» when notebooks of other languages exist, «＋» to
  // change my languages; no filter at all while there is nothing to choose between (the language chip of «Новая тетрадь» opens the list then)
  function myFilterBar() {
    const mine = languages.filter((l) => myIds.includes(l.id) && shownLangs.has(l.id));
    const chips = [...mine, ...(otherLangs.size ? [{ id: OTHER, title: "Другие" }] : [])];
    if (chips.length < 2) return null;
    const value = chips.some((c) => c.id === langFilter) ? langFilter : "all";
    return <LangFilter languages={chips} value={value} onChange={setLangFilter} onEdit={() => setMySheet(true)} />;
  }
  return (
    <>
    <Propis2Library
      sets={shownSets}
      langOf={multiLang ? (item) => markOf(item.lang ?? langOf(item)) : null}
      // a deck with one language («Прописи: латиница») has nothing to choose for a new notebook
      // with «Мои языки» the language of a new notebook is always shown, even with one language (owner, 2026-11-19: where did the choice go?)
      newLang={listLangs && (myOn ? listLangs.length > 0 : listLangs.length > 1) ? { title: languages.find((l) => l.id === curNewLang)?.title, onOpen: () => setLangSheet(true) } : null}
      title={topicRecord?.meta?.title}
      filterBar={myOn
        ? myFilterBar()
        : multiLang ? <LangFilter languages={languages.filter((l) => shownLangs.has(l.id))} value={langFilter} onChange={setLangFilter} /> : null}
      draft={draft}
      blankCount={blankIds.length}
      onResumeDraft={resumeDraft}
      onDropDraft={() => { setDraft(null); clearDraft(db).catch(() => {}); }}
      onDropBlank={() => persist(blankIds.reduce((lib, id) => removeSet(lib, id), library))}
      onBack={() => setScreen((topicRecord?.modes?.length ?? 0) > 1 ? "modes" : "home")} // with the copied modes the topic has a mode list to go back to
      onNew={() => createPage(newPage("Новая тетрадь", newPaper))}
      ready={shownReady}
      onOpenReady={openReady}
      onEditReady={editReady}
      onOpenSet={(id) => { const st = library.sets.find((x) => x.id === id); if (!st) return; startSession(id); showNotebook(st, new Map(library.pages.map((p) => [p.id, p])), { from: "library" }); }}
      onEditSet={(id) => { const st = library.sets.find((x) => x.id === id); if (st?.pageIds[0]) { startSession(id); setView({ name: "editor", pageId: st.pageIds[0], backTo: { name: "library" } }); } }}
      onRenameSet={(id, title) => { const st = library.sets.find((x) => x.id === id); if (st) persist(upsertSet(library, { ...st, title })); }}
      onDuplicateSet={(id) => {
        const src = library.sets.find((st) => st.id === id);
        if (!src) return;
        // a notebook owns its pages: a copy of it gets copies of them
        const copy = { ...src, id: newId("st"), title: `${src.title} (копия)`, createdAt: Date.now() };
        const own = src.pageIds.map((pid) => library.pages.find((p) => p.id === pid)).filter(Boolean);
        const copies = own.map((p) => ({ ...p, id: newId("pg"), kitId: copy.id, rows: p.rows.map((r) => ({ ...r, id: newId("r") })), createdAt: Date.now() }));
        copy.pageIds = copies.map((p) => p.id);
        persist(upsertSet(copies.reduce((l, p) => upsertPage(l, p), library), copy));
      }}
      onDeleteSet={(id) => persist(removeSet(library, id))}
    />
    {langSheet && languages && <Propis2LangSheet title="Язык новой тетради" languages={listLangs} lang={curNewLang} counts={langCounts} onPick={setNewLang} onClose={() => setLangSheet(false)} onEditMine={myOn ? () => { setLangSheet(false); setMySheet(true); } : null} />}
    {mySheet && myOn && <Propis2MyLangsSheet languages={offeredLanguages(deckRecord, flags ?? [])} selected={myIds} counts={langCounts} onSave={setMyLanguages} onClose={() => setMySheet(false)} />}
    </>
  );
}

// the filter of the list by language (only when more than one is in use); with «Мои языки» (`onEdit`): «＋» at its end opens the list of my
// languages (a single language has no filter: the chip of «Новая тетрадь» and its «＋ Другой язык» lead there, owner 2026-11-19)
function LangFilter({ languages, value, onChange, onEdit = null }) {
  return (
    <div className="p2-lang-filter" role="radiogroup" aria-label="Язык тетрадей" data-testid="propis2-lang-filter">
      {languages.length > 0 && [{ id: "all", title: "Все" }, ...languages].map((l) => (
        <button key={l.id} type="button" role="radio" aria-checked={value === l.id} className={`p2-lang-fchip${value === l.id ? " is-on" : ""}`} onClick={() => onChange(l.id)}>{l.title}</button>
      ))}
      {onEdit && (
        <button type="button" className="p2-lang-fchip p2-lang-fchip--edit" onClick={onEdit} aria-label="Мои языки" data-testid="propis2-my-langs">
          ＋
        </button>
      )}
    </div>
  );
}

// the filter's chip of the notebooks whose language is not on «Мои языки»
const OTHER = "__other";

// the language a new notebook gets, remembered on this device per topic (a teacher preparing a Kazakh class keeps it for a while)
const NEW_LANG_KEY = "propis2:newLang";
function readNewLang(topicId, key = NEW_LANG_KEY) {
  try { return JSON.parse(localStorage.getItem(key) ?? "{}")?.[topicId] ?? null; } catch { return null; }
}
function writeNewLang(topicId, id, key = NEW_LANG_KEY) {
  try { const all = JSON.parse(localStorage.getItem(key) ?? "{}") ?? {}; localStorage.setItem(key, JSON.stringify({ ...all, [topicId]: id })); } catch { /* private mode: not remembered */ }
}

// page numbers per notebook: a convenience of this device, not part of the notebook (the cover is the notebook's: `set.cover`;
// the first version kept the cover design here too, `cover`, read once as the cover of a notebook that has none yet)
const PRINT_CFG_KEY = "propis2:print";
function readPrintCfgs() {
  try { return JSON.parse(localStorage.getItem(PRINT_CFG_KEY) ?? "{}") ?? {}; } catch { return {}; }
}
function writePrintCfgs(cfgs) {
  try { localStorage.setItem(PRINT_CFG_KEY, JSON.stringify(cfgs)); } catch { /* private mode: not remembered */ }
}
