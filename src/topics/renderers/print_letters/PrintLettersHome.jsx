import { useEffect, useMemo, useRef, useState } from "react";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import ConstructorView from "./ConstructorView";
import PrintPages from "./PrintPages";
import usePdfExport from "./usePdfExport";
import {
  OPEN_KEY, SYNC_PREFIX, clearDraft, copyNotebook, docFor, docKey, loadDraft, loadLocal, mergeRemote, newNotebook, notebookJson,
  putNotebook, READY_SECTIONS, readyNotebooks, reflowNotebook, removeNotebook, saveDraft, saveLocal, sortedNotebooks,
} from "./library";
import { IconAddPage, IconDuplicate, IconEditPage, IconNotebook, IconPdf, IconTrash } from "./icons";
import { tr, uiLocale } from "./ui";
import { NOTEBOOK_LANGS, langForUi, letterLang, lettersFor, notebookLang } from "./letterSet";

const UNDO_DEPTH = 200;
const UNDO_TYPING_MS = 1000;

function dateLabel(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  const today = new Date();
  const day = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(today) - day(d)) / 86400000);
  if (diff === 0) return tr("today");
  if (diff === 1) return tr("yesterday");
  return d.toLocaleDateString(uiLocale(), { day: "numeric", month: "short" });
}

// the language is written only on a notebook of another language than the topic's
const metaLine = (nb, lang) => [tr("pages", { n: nb.pages.length }), (nb.format ?? "a4") === "a5" ? "A5" : "A4", ...(notebookLang(nb) === lang ? [] : [notebookLang(nb).toUpperCase()])].join(" · ");

// A library tool: propis2's own (Propis2Library's Tool — an icon over its caption).
function Tool({ label, caption, tone = "", onClick, children }) {
  return (
    <button type="button" className={`pl2-ib pl2-tool ${tone}`} aria-label={label} title={label} onClick={onClick}>
      <span className="pl2-tool-ico">{children}</span>
      <span className="pl2-cap">{caption}</span>
    </button>
  );
}

// «Печатные буквы» home: «Мои тетради» → the editor of one notebook — propis2's own home
// (Propis2Home / Propis2Library), its look copied class for class (propis2-style.css), without its
// options. A notebook opened for editing is a SESSION: a working copy with the saved version
// beside it and its own undo/redo; nothing reaches «Мои тетради» until «Сохранить» (or the
// question when leaving), and the working copy is mirrored to this device as a draft.
export default function PrintLettersHome({ task, onBack, onAdvance, accountKv, makePdf }) {
  const letters = useMemo(() => task?.letters ?? [], [task]);
  const byId = useMemo(() => Object.fromEntries(letters.map((l) => [l.id, l])), [letters]);
  const { language } = useUiTranslation(); // the whole topic is drawn again when the app's language changes
  const familiesOf = useMemo(() => Object.fromEntries(NOTEBOOK_LANGS.map((lang) => {
    const map = new Map();
    for (const l of letters) {
      if (letterLang(l) !== lang) continue;
      const famId = l.family ?? "other";
      if (!map.has(famId)) map.set(famId, []);
      map.get(famId).push(l);
    }
    return [lang, Array.from(map.entries())];
  })), [letters]);
  // the topic's lesson language (engine.js `lang`): of the new notebooks and the ready ones
  const lang = task?.lang ?? langForUi(language);
  // the ready course is of Russian letters: offered only where the lessons are in Russian
  const ready = useMemo(() => (lang === "ru" ? readyNotebooks(byId) : []), [byId, language, lang]);

  const [lib, setLibState] = useState(loadLocal);
  const libRef = useRef(lib);
  const setLib = (next) => { libRef.current = next; setLibState(next); saveLocal(next); };

  // the notebook being edited: { nb, base, past, future } — base: the saved version's JSON (null: never saved)
  // «Лист для тетради» at the end of a «Пишу на экране» lesson saves a notebook and asks for it here
  // (library.js OPEN_KEY): the constructor opens straight on it.
  const [session, setSession] = useState(() => {
    let id = null;
    try { id = window.sessionStorage.getItem(OPEN_KEY); window.sessionStorage.removeItem(OPEN_KEY); } catch { /* blocked */ }
    const nb = id ? lib.notebooks.find((n) => n.id === id) : null;
    return nb ? { nb, base: notebookJson(nb), past: [], future: [] } : null;
  });
  const lastTyping = useRef(0);
  const [leaveAsk, setLeaveAsk] = useState(false);
  const [draft, setDraft] = useState(() => {
    const d = loadDraft();
    if (!d) return null;
    const saved = loadLocal().notebooks.find((n) => n.id === d.nb.id);
    if (!d.isNew && saved && notebookJson(saved) === notebookJson(d.nb)) { clearDraft(); return null; }
    return d;
  });
  const [printNb, setPrintNb] = useState(null);

  const dirty = Boolean(session && notebookJson(session.nb) !== session.base);

  const push = (id, l = libRef.current) => {
    const doc = docFor(l, id);
    if (doc && accountKv?.put) Promise.resolve(accountKv.put(docKey(id), doc)).catch(() => {});
  };

  // Pull the account's notebooks once (last write wins per notebook); send up what the account lacks.
  useEffect(() => {
    if (!accountKv?.list) return undefined;
    let alive = true;
    accountKv.list(SYNC_PREFIX).then((items) => {
      if (!alive) return;
      const { lib: merged, push: ids } = mergeRemote(libRef.current, items);
      setLib(merged);
      ids.forEach((id) => push(id, merged));
    }).catch(() => {}); // offline or signed out: the device copy keeps working
    return () => { alive = false; };
  }, [accountKv]); // eslint-disable-line react-hooks/exhaustive-deps

  // The working copy goes to this device as a draft on every change.
  useEffect(() => {
    if (!session) return;
    if (dirty) saveDraft({ nb: session.nb, isNew: session.base === null });
    else clearDraft();
  }, [session, dirty]);

  // Printing (the browser's print, only when the app has no PDF maker): render that notebook's
  // sheets, print, drop them.
  useEffect(() => {
    if (!printNb) return undefined;
    const t = setTimeout(() => { window.print(); setPrintNb(null); }, 50);
    return () => clearTimeout(t);
  }, [printNb]);
  const pdf = usePdfExport({ makePdf, byId });
  const toPdf = (nb) => (makePdf ? pdf.start(nb) : setPrintNb(nb));

  function open(nb, isNew = false) {
    setSession({ nb, base: isNew ? null : notebookJson(nb), past: [], future: [] });
    setDraft(null);
  }
  function close() {
    setSession(null);
    setLeaveAsk(false);
    clearDraft();
  }
  // A change: one undo step, except typing the name (one step per pause, like propis2).
  function change(fn, { typing = false } = {}) {
    const now = Date.now();
    const merge = typing && now - lastTyping.current < UNDO_TYPING_MS;
    lastTyping.current = typing ? now : 0;
    setSession((s) => {
      if (!s) return s;
      // every change ends with the automatic page breaks (library.js reflowNotebook) — one undo step
      const nb = reflowNotebook(fn(s.nb));
      if (nb === s.nb) return s;
      return { ...s, nb, past: merge ? s.past : [...s.past, s.nb].slice(-UNDO_DEPTH), future: [] };
    });
  }
  const undo = () => setSession((s) => (s && s.past.length ? { ...s, nb: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.nb, ...s.future] } : s));
  const redo = () => setSession((s) => (s && s.future.length ? { ...s, nb: s.future[0], past: [...s.past, s.nb], future: s.future.slice(1) } : s));
  function save() {
    if (!session) return null;
    const nb = { ...session.nb, title: session.nb.title.trim() || tr("untitled"), updatedAt: Date.now() };
    const next = putNotebook(libRef.current, nb);
    setLib(next);
    push(nb.id, next);
    setSession((s) => ({ ...s, nb, base: notebookJson(nb) }));
    clearDraft();
    return nb;
  }
  function back() {
    if (dirty) setLeaveAsk(true);
    else close();
  }
  function copy(nb) {
    const cp = copyNotebook(nb, tr("copyTitle", { title: nb.title }));
    const next = putNotebook(libRef.current, cp);
    setLib(next);
    push(cp.id, next);
  }
  function remove(nb) {
    if (!window.confirm(tr("deleteConfirm", { title: nb.title }))) return;
    const next = removeNotebook(libRef.current, nb.id);
    setLib(next);
    push(nb.id, next);
  }
  // A ready notebook opens as an editable copy — it reaches «Мои тетради» when saved (propis2: «Править»).
  const editReady = (r) => open(copyNotebook(r), true);
  function resumeDraft() {
    const saved = libRef.current.notebooks.find((n) => n.id === draft.nb.id);
    setSession({ nb: draft.nb, base: !draft.isNew && saved ? notebookJson(saved) : null, past: [], future: [] });
    setDraft(null);
  }
  function dropDraft() {
    clearDraft();
    setDraft(null);
  }

  if (session) {
    return (
      <>
        <ConstructorView
          key={session.nb.id}
          notebook={session.nb}
          onChange={change}
          byId={lettersFor(byId, notebookLang(session.nb))}
          families={familiesOf[notebookLang(session.nb)]}
          dirty={dirty}
          onSave={save}
          onBack={back}
          onUndo={undo}
          onRedo={redo}
          canUndo={session.past.length > 0}
          canRedo={session.future.length > 0}
          onPdf={() => toPdf(session.nb)}
          pdfBusy={pdf.busy}
        />
        {pdf.node}
        {leaveAsk && (
          <div className="pl-modal no-print" role="presentation">
            <div className="pl-dialog" role="dialog" aria-modal="true" aria-labelledby="pl-leave-title">
              <h2 id="pl-leave-title">{tr("saveAsk", { title: session.nb.title.trim() || tr("untitled") })}</h2>
              <p>{tr("leaveText")}</p>
              <button type="button" className="pl-dialog-primary" onClick={() => { save(); close(); }}>{tr("save")}</button>
              <button type="button" className="pl-dialog-danger" onClick={close}>{tr("dontSave")}</button>
              <button type="button" className="pl-dialog-plain" onClick={() => setLeaveAsk(false)}>{tr("leaveCancel")}</button>
            </div>
          </div>
        )}
      </>
    );
  }

  const mine = sortedNotebooks(lib);
  const leave = onBack ?? onAdvance;

  return (
    <div className="screen plb-home plb-lib pl-lib2" data-testid="print-letters-library">
      <div className="screen-header no-print">
        {leave && <button className="back-btn" onClick={leave} aria-label={tr("back")}><BackArrowIcon /></button>}
        <h1 className="screen-title">{tr("title")}</h1>
      </div>
      <div className="plb-body no-print">
        {draft && (
          <div className="pl2-banner" role="status">
            <span className="pl2-banner-text">{tr("unsaved", { title: draft.nb.title.trim() || tr("untitled") })}</span>
            <span className="pl2-banner-actions">
              <button type="button" aria-label={tr("resumeDraft")} onClick={resumeDraft}>{tr("continue")}</button>
              <button type="button" aria-label={tr("dropDraft")} onClick={dropDraft}>{tr("delete")}</button>
            </span>
          </div>
        )}
        <div className="pl2-nb-start">
          <button type="button" className="pl2-tile pl2-tile--primary pl2-tile--wide" aria-label={tr("newNotebook")} onClick={() => open(newNotebook(tr("newNotebook"), "a4", lang), true)}>
            <span className="pl2-tile-ico"><IconAddPage /></span>
            <span className="pl2-tile-cap">{tr("newNotebook")}</span>
          </button>
        </div>

        {mine.length > 0 && <h2 className="plb-h2">{tr("myNotebooks")}</h2>}
        {mine.length > 0 && (
          <ul className="plb-pages">
            {mine.map((nb) => (
              <li key={nb.id} className="pl2-nb">
                <div className="pl2-nb-head">
                  <span className="pl2-nb-ico"><IconNotebook /></span>
                  <div className="pl2-nb-main">
                    <div className="pl2-nb-name">{nb.title}</div>
                    <div className="pl2-nb-meta">{metaLine(nb, lang)} · {dateLabel(nb.updatedAt)}</div>
                  </div>
                </div>
                <div className="pl2-nb-tools" role="group" aria-label={tr("notebookActions")}>
                  <Tool label={tr("editLabel", { title: nb.title })} caption={tr("edit")} tone="pl2-tool--go" onClick={() => open(nb)}><IconEditPage /></Tool>
                  <Tool label={tr("pdfLabel", { title: nb.title })} caption="PDF" onClick={() => toPdf(nb)}><IconPdf /></Tool>
                  <Tool label={tr("copyLabel", { title: nb.title })} caption={tr("copy")} onClick={() => copy(nb)}><IconDuplicate /></Tool>
                  <Tool label={tr("deleteLabel", { title: nb.title })} caption={tr("delete")} tone="pl2-ib--danger" onClick={() => remove(nb)}><IconTrash /></Tool>
                </div>
              </li>
            ))}
          </ul>
        )}

        {ready.length > 0 && (
          <>
            <h2 className="plb-h2">{tr("readyNotebooks")}</h2>
            <p className="pl-ready-intro">{tr("readyIntro")}</p>
            {READY_SECTIONS.map((sectionKey) => {
              const list = ready.filter((r) => r.section === sectionKey);
              if (!list.length) return null;
              return (
                <section key={sectionKey} className="pl-ready-sec" aria-label={tr(sectionKey)}>
                  <h3 className="pl-ready-h3">{tr(sectionKey)}</h3>
                  <ul className="plb-pages">
                    {list.map((r) => (
                      <li key={r.id} className="pl2-nb pl2-nb--ready">
                        <div className="pl2-nb-head">
                          <span className="pl2-nb-ico"><IconNotebook /></span>
                          <div className="pl2-nb-main">
                            <div className="pl2-nb-name">{r.title}</div>
                            <div className="pl2-nb-meta">{metaLine(r, lang)}</div>
                            {r.description && <div className="pl2-nb-desc">{r.description}</div>}
                          </div>
                        </div>
                        <div className="pl2-nb-tools" role="group" aria-label={tr("notebookActions")}>
                          <Tool label={tr("editLabel", { title: r.title })} caption={tr("edit")} tone="pl2-tool--go" onClick={() => editReady(r)}><IconEditPage /></Tool>
                          <Tool label={tr("pdfLabel", { title: r.title })} caption="PDF" onClick={() => toPdf(r)}><IconPdf /></Tool>
                        </div>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </>
        )}
      </div>

      <PrintPages notebook={printNb} byId={byId} />
      {pdf.node}
    </div>
  );
}
