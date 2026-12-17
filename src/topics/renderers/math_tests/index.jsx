import "./math_tests.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Home from "./Home";
import Editor from "./Editor";
import SolveView from "./SolveView";
import SheetScreen from "./SheetScreen";
import { loadTests, loadLocalTests, saveTest, deleteTest, newTest, testFromLibrary, libraryTest, normalizeTest, variantOf, sheetSignature, firstSaveTitle, structureOf, uniqueTitle, LIBRARY } from "./store.js";
import { newId, newSeed } from "./blocks.js";
import { saveTopicVisit } from "@/features/topics/topicUiPreviewModel";
import { loadDrafts, saveDraft, clearDraft, syncDrafts, draftHasWork, draftSolved } from "./draft.js";
import { setBackInterceptor } from "@/shared/navigation/backInterceptor";
import { useAppStore } from "@/core/store";
import { loadCheckMode, loadVideoBar, saveCheckSettings, syncCheckSettings } from "./checkMode.js";
import { sheetText, sheetTitle, sheetLangFor } from "./sheetText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

const HISTORY_MAX = 80;
const TYPING_MERGE_MS = 1200;

// «Листы по математике» (math_tests): a full screen of its own, like «Печатные буквы»
// (App's ParamsRoute → PrintLettersScreen, which passes accountKv). Home («Мои контрольные» and
// «Готовые листы») → the editor (blocks on a notebook sheet) → «Решать на экране» (keypad, check
// all at once, video prize). Every change is saved at once (device + account); undo/redo live in
// the editor session. Docs: docs/math-tests.md.
// One entry (deck 0.3.0, owner 2026-12-17; before — two modes «Конструктор листов» / «Решить лист»): the list →
// the sheet screen (SheetScreen: «Решать» / «Продолжить» + «Начать сначала», «Изменить» and «Удалить» behind the PIN,
// PDF, «Решено на бумаге») → solving or the editor. Every «Проверить» is reported to the host as a lesson
// (`onSessionResult`, PrintLettersScreen → the student's history and «Продолжить» on the home screen).
// The sheet a lesson was solved on, kept in the lesson record (2026-12-03): the test may be edited later, and
// rebuilding the sheet from its current blocks would show another sheet. Blocks with the attempt's own seeds.
const sheetSnapshot = (t) => ({ format: t.format, paper: t.paper, nameLine: t.nameLine, blocks: t.blocks });

const libraryEntryOf = (id) => (String(id ?? "").startsWith("lib:") ? LIBRARY.find((e) => `lib:${e.id}` === id) ?? null : null);

export default function MathTestsRenderer({ accountKv, onBack, onSessionResult }) {
  const solveStartedAt = useRef(null);
  const solveBack = useRef(null); // SolveView's own answer to the system Back
  const [drafts, setDrafts] = useState(() => loadDrafts());
  const studentId = useAppStore((s) => s.activeStudentId) ?? null;
  // a new sheet and the ready ones are in the app's language (sheetText.js); a saved sheet keeps its own `lang`
  const { language } = useUiTranslation();
  const sheetLang = sheetLangFor(language);
  // the topic opened is the student's latest on «Продолжить» even when nothing is solved (a sheet built or printed is
  // not a lesson) — like the «Прописи» constructor (owner, 2026-12-07: the topic did not stay in the recent ones)
  useEffect(() => { saveTopicVisit(studentId, { topicId: "math_tests", modeId: "constructor" }); }, [studentId]);
  // «Проверка: сразу / после блока / в конце» — the student's, chosen by the adult over the list (checkMode.js)
  const [chosen, setChosen] = useState(null); // { sid, mode, video } — this session's choice or the account's, for that student
  const checkMode = chosen?.sid === studentId ? chosen.mode : loadCheckMode(studentId);
  const videoBar = chosen?.sid === studentId ? chosen.video : loadVideoBar(studentId);
  const setCheckSettings = (patch) => {
    setChosen({ sid: studentId, mode: checkMode, video: videoBar, ...patch });
    saveCheckSettings(studentId, patch, accountKv);
  };
  useEffect(() => {
    let alive = true;
    syncCheckSettings(studentId, accountKv).then(({ mode, video }) => { if (alive) setChosen({ sid: studentId, mode, video }); });
    return () => { alive = false; };
  }, [studentId, accountKv]);
  // drafts dropped with «Сбросить» on the list, kept to be brought back («Вернуть») until that sheet is solved again
  // or the topic is closed
  const [droppedDrafts, setDroppedDrafts] = useState({});
  const [attempt, setAttempt] = useState(null); // the draft being solved (draft.js)
  const [tests, setTests] = useState(() => loadLocalTests().filter((t) => !t.deleted).map(normalizeTest).sort((a, b) => b.updatedAt - a.updatedAt));
  const [loading, setLoading] = useState(true);
  const [screen, setScreen] = useState("home"); // home | sheet | edit | solve
  const [test, setTest] = useState(null);
  // the sheet screen's sheet: one of «Мои листы» (by id — its saved copy is always the latest), a ready sheet
  // (`entry`), or — a draft whose test is gone — the draft's own sheet (`fallback`)
  const [sheetRef, setSheetRef] = useState(null);
  const solveFrom = useRef("sheet"); // where solving goes back to: the sheet screen or the editor
  const editFrom = useRef(null); // the sheet screen the editor was opened from
  const history = useRef({ past: [], future: [], lastTyping: 0 });
  const [hist, setHist] = useState({ undo: false, redo: false }); // what undo/redo can do, for the editor's buttons
  const bump = () => setHist(() => ({ undo: history.current.past.length > 0, redo: history.current.future.length > 0 }));
  const saveTimer = useRef(null);
  const testsRef = useRef(tests);
  useEffect(() => { testsRef.current = tests; }, [tests]);

  useEffect(() => {
    let alive = true;
    loadTests(accountKv).then((list) => { if (alive) { setTests(list); setLoading(false); } });
    syncDrafts(accountKv).then((map) => { if (alive) setDrafts(map); });
    return () => { alive = false; };
  }, [accountKv]);

  const persist = useCallback((t) => {
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      // a ready sheet opened in the constructor is saved only at its first change (owner, 2026-12-03: just
      // looking created copies) — under a name no other test of «Мои контрольные» has
      const list = testsRef.current;
      const fresh = !list.some((x) => x.id === t.id);
      const saved = saveTest(fresh ? { ...t, title: firstSaveTitle(t, list) } : t, accountKv);
      if (fresh && saved.title !== t.title) setTest((cur) => (cur?.id === saved.id ? { ...cur, title: saved.title } : cur));
      setTests((l) => [saved, ...l.filter((x) => x.id !== saved.id)]);
    }, 400);
  }, [accountKv]);
  useEffect(() => () => clearTimeout(saveTimer.current), []);

  const sheetTest = useMemo(() => {
    if (!sheetRef) return null;
    return tests.find((x) => x.id === sheetRef.id) ?? (sheetRef.entry ? libraryTest(sheetRef.entry, sheetLang) : sheetRef.fallback ?? null);
  }, [sheetRef, tests, sheetLang]);
  function openSheet(ref) {
    setSheetRef(ref);
    setTest(null);
    setAttempt(null);
    setScreen("sheet");
  }
  function openTest(t) {
    history.current = { past: [], future: [], lastTyping: 0 };
    bump();
    setTest(t);
    setScreen("edit");
  }
  // The attempt: its numbers are drawn once, when it starts, and kept in the test's draft at once —
  // Back, a reload, another test opened in between, another device all come back to the same sheet.
  // New numbers (an open test) only after the sheet was solved without a mistake, or the adult changed
  // the test («Новые числа», an edit: the draft's `base` no longer matches).
  function startSolve(t, { fresh = false } = {}) {
    const base = sheetSignature(t);
    let d = fresh ? null : loadDrafts()[t.id] ?? drafts[t.id];
    if (!d || d.base !== base) {
      d = saveDraft({ test: variantOf(t, t.locked ? 0 : newSeed()), base, values: {}, locked: [], marks: null }, accountKv);
      setDrafts((m) => ({ ...m, [t.id]: d }));
    }
    if (!fresh) setDroppedDrafts((m) => { if (!m[t.id]) return m; const n = { ...m }; delete n[t.id]; return n; });
    solveStartedAt.current = Date.now();
    setAttempt(d);
    setScreen("solve");
  }
  // «Новый лист» is saved at its first change, like a ready sheet (owner, 2026-12-06: opened and closed at once,
  // it stayed in «Мои листы» as an empty test) — persist() adds it to the list then
  function create(t) {
    editFrom.current = null;
    openTest(t);
  }
  // the editor's Back: to the sheet's screen when the sheet is (or is about to be) saved, else where it came from
  function leaveEdit() {
    const t = test;
    const saved = t && (history.current.past.length > 0 || testsRef.current.some((x) => x.id === t.id));
    if (saved) openSheet({ id: t.id, fallback: t });
    else if (editFrom.current) openSheet(editFrom.current);
    else { setScreen("home"); setTest(null); }
  }

  const change = useCallback((updater, { typing = false } = {}) => {
    setTest((prev) => {
      const next = normalizeTest(updater(prev));
      const h = history.current;
      const now = Date.now();
      if (!(typing && now - h.lastTyping < TYPING_MERGE_MS)) {
        h.past.push(prev);
        if (h.past.length > HISTORY_MAX) h.past.shift();
      }
      h.lastTyping = typing ? now : 0;
      h.future = [];
      persist(next);
      return next;
    });
    bump();
  }, [persist]);
  const undo = () => {
    const h = history.current;
    if (!h.past.length) return;
    setTest((cur) => { h.future.push(cur); const prev = h.past.pop(); persist(prev); return prev; });
    bump();
  };
  const redo = () => {
    const h = history.current;
    if (!h.future.length) return;
    setTest((cur) => { h.past.push(cur); const next = h.future.pop(); persist(next); return next; });
    bump();
  };

  // The system Back (Android: right under the keypad on some tablets): never leaves the solving at once
  // (SolveView asks first, the work is kept), steps from the editor back to the list, and only from the
  // list leaves the topic.
  useEffect(() => {
    setBackInterceptor(() => {
      if (screen === "solve") return solveBack.current ? solveBack.current() : true;
      if (screen === "edit") { leaveEdit(); return true; }
      if (screen === "sheet") { setScreen("home"); setSheetRef(null); return true; }
      return false;
    });
    return () => setBackInterceptor(null);
  });

  useEffect(() => {
    if (screen !== "edit") return undefined;
    const onKey = (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      if (e.target instanceof HTMLElement && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.key.toLowerCase() === "z" && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) { e.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // «Сбросить» (owner, 2026-12-03): the half-solved sheet is dropped, not kept as «Не дорешана» — the next
  // solving starts afresh (new numbers unless the test is locked)
  function dropDraft(id) {
    clearDraft(id, accountKv);
    setDrafts((m) => { const n = { ...m }; delete n[id]; return n; });
  }
  function leaveSolve() {
    setAttempt(null);
    if (solveFrom.current === "edit") { setScreen("edit"); return; }
    openSheet(sheetRef ?? { id: test.id, fallback: test });
  }
  function solveSheet(t, { restart = false } = {}) {
    if (restart && drafts[t.id]) {
      // «Начать сначала» asks nothing (owner, 2026-12-17): the dropped solving can be brought back
      const d = drafts[t.id];
      dropDraft(t.id);
      setDroppedDrafts((m) => ({ ...m, [t.id]: d }));
      setDrafts((m) => { const n = { ...m }; delete n[t.id]; return n; });
    }
    history.current = { past: [], future: [], lastTyping: 0 };
    solveFrom.current = "sheet";
    setTest(t);
    startSolve(t, { fresh: restart });
  }
  function restoreDraft(d) {
    const back = saveDraft(d, accountKv);
    setDrafts((m) => ({ ...m, [d.test.id]: back }));
    setDroppedDrafts((m) => { const n = { ...m }; delete n[d.test.id]; return n; });
  }

  // «Решён на бумаге» (owner, 2026-12-01; moved from the constructor to «Решить контрольную» 2026-12-06 — the sheet is
  // printed in the constructor, but done a day or two later, on the child's side): the lesson goes into the history
  // (`paper: true`), the video prize as on the screen. A sheet of «Мои контрольные» gets its score on the card; a ready
  // sheet stays a ready sheet. Mistakes not counted — no score.
  function recordPaper(t, total, mistakes) {
    const at = Date.now();
    const counted = mistakes != null;
    onSessionResult?.({ paper: true, right: counted ? total - mistakes : 0, total: counted ? total : 0, at, startedAt: at, testId: t.id, testTitle: sheetTitle(t.lang, t.title), attempt: null, locked: t.locked, mistakes: [], sheet: sheetSnapshot(t) });
    if (!counted || !tests.some((x) => x.id === t.id)) return;
    const saved = saveTest({ ...t, lastResult: { right: total - mistakes, total, at, paper: true, structure: structureOf(t) } }, accountKv);
    setTests((list) => [saved, ...list.filter((x) => x.id !== saved.id)]);
  }

  if (screen === "solve" && test && attempt) {
    // the attempt's numbers, the test's own name and switches
    const sheet = { ...attempt.test, title: test.title, lang: test.lang, videoPrize: test.videoPrize };
    return (
      <SolveView
        key={`${test.id}:${attempt.test.attempt ?? 0}`}
        test={sheet}
        backRef={solveBack}
        initial={attempt}
        checkMode={checkMode}
        videoBar={videoBar}
        onProgress={(state) => {
          // solved without a mistake: the attempt is over, the next solving gets new numbers
          if (draftSolved(state)) { dropDraft(test.id); return; }
          const d = saveDraft({ ...attempt, ...state }, accountKv);
          setDrafts((m) => ({ ...m, [test.id]: d }));
        }}
        onBack={leaveSolve}
        onResult={(r) => {
          onSessionResult?.({ ...r, startedAt: solveStartedAt.current ?? r.at, testId: test.id, testTitle: sheetTitle(test.lang, test.title), attempt: attempt.test.attempt ?? null, locked: test.locked, sheet: sheetSnapshot(attempt.test) });
          solveStartedAt.current = Date.now();
          // a ready sheet solved in «Решить контрольную» is not one of «Мои контрольные»: nothing to save
          if (!tests.some((x) => x.id === test.id)) return;
          const next = { ...test, lastResult: { right: r.right, total: r.total, at: r.at, structure: structureOf(test) } };
          setTest(next);
          const saved = saveTest(next, accountKv);
          setTests((list) => [saved, ...list.filter((x) => x.id !== saved.id)]);
        }}
      />
    );
  }
  if (screen === "edit" && test) {
    return (
      <Editor
        test={test}
        onChange={change}
        onUndo={undo}
        onRedo={redo}
        canUndo={hist.undo}
        canRedo={hist.redo}
        onBack={leaveEdit}
        onSolve={() => { solveFrom.current = "edit"; startSolve(test); }}
        // only while the half-solved sheet is still this test's: after an edit or «Новые числа» it is no longer
        // continued (startSolve draws a new sheet), so there is nothing left to warn about (owner, 2026-12-07)
        draftNote={draftHasWork(drafts[test.id]) && drafts[test.id].base === sheetSignature(test)}
      />
    );
  }
  if (screen === "sheet" && sheetTest) {
    const t = sheetTest;
    const entry = sheetRef.entry ?? libraryEntryOf(t.id);
    const draft = draftHasWork(drafts[t.id]) && drafts[t.id].base === sheetSignature(t) ? drafts[t.id] : null;
    return (
      <SheetScreen
        test={t}
        ready={Boolean(entry)}
        draft={draft}
        dropped={droppedDrafts[t.id] ?? null}
        checkMode={checkMode}
        onCheckMode={(m) => setCheckSettings({ mode: m })}
        videoBar={videoBar}
        onVideoBar={(v) => setCheckSettings({ video: v })}
        onBack={() => { setScreen("home"); setSheetRef(null); }}
        onSolve={() => solveSheet(t)}
        onRestart={() => solveSheet(t, { restart: true })}
        onRestore={() => restoreDraft(droppedDrafts[t.id])}
        onEdit={() => {
          // a ready sheet: edited as a copy, saved into «Мои листы» at its first change
          editFrom.current = sheetRef;
          openTest(entry ? testFromLibrary(entry, sheetLang) : t);
        }}
        onCopy={() => {
          const base = entry ? testFromLibrary(entry, sheetLang) : { ...t, id: newId("t"), title: `${t.title} (${sheetText(t.lang, "копия")})`, blocks: t.blocks.map((b) => ({ ...b, id: newId(), seed: newSeed() })), lastResult: null };
          const copy = normalizeTest({ ...base, title: entry ? firstSaveTitle(base, tests) : uniqueTitle(base.title, tests), updatedAt: Date.now() });
          const saved = saveTest(copy, accountKv);
          setTests((list) => [saved, ...list]);
          openSheet({ id: saved.id, fallback: saved });
        }}
        onDelete={() => { deleteTest(t.id, accountKv); setTests((list) => list.filter((x) => x.id !== t.id)); setScreen("home"); setSheetRef(null); }}
        onPaper={(total, mistakes) => recordPaper(t, total, mistakes)}
      />
    );
  }
  return (
    <Home
      tests={tests}
      loading={loading}
      dropped={Object.values(droppedDrafts)}
      onRestoreDraft={restoreDraft}
      drafts={Object.values(drafts).filter(draftHasWork).sort((x, y) => y.at - x.at)}
      onOpenDraft={(d) => {
        const own = tests.find((x) => x.id === d.test.id);
        const entry = libraryEntryOf(d.test.id);
        openSheet(own ? { id: own.id } : entry ? { id: d.test.id, entry } : { id: d.test.id, fallback: normalizeTest({ ...d.test, locked: true }) });
      }}
      onBack={onBack}
      onNew={() => create(newTest({ lang: sheetLang }))}
      onOpen={(t) => openSheet({ id: t.id })}
      onFromLibrary={(entry) => openSheet({ id: `lib:${entry.id}`, entry })}
    />
  );
}
