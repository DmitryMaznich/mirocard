import { useMemo, useState } from "react";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import SheetSvg from "./SheetSvg";
import { layoutTest } from "./layout.js";
import { LIBRARY, libraryPreview } from "./store.js";
import { draftProgress } from "./sheetInfo.js";
import { IconPlus } from "./icons";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { localeFor } from "@/shared/i18n/uiLanguage.js";
import { sheetText, sheetTitle, sheetLangFor } from "./sheetText.js";

function Paper({ test, className = "mt-paper" }) {
  const layout = useMemo(() => layoutTest(test), [test]);
  return <span className={className}><SheetSvg layout={layout} pageIndex={0} test={test} scale={1} /></span>;
}

const IconChev = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

// The entry of the topic (one entry since 2026-12-17, like «Прописи»): «Мои листы» / «Готовые», the solvings left
// unfinished on top. A tap on a sheet opens its screen (SheetScreen) — solving, editing, PDF and the rest are there.
export default function Home({ tests, loading, onBack, onNew, onOpen, onFromLibrary, drafts = [], onOpenDraft, dropped = [], onRestoreDraft }) {
  const [chosenTab, setTab] = useState(null);
  // no sheets of one's own yet: «Готовые» first
  const tab = chosenTab ?? (!loading && tests.length === 0 ? "library" : "mine");
  const { t: tr, language } = useUiTranslation();
  const lang = sheetLangFor(language);
  const dateOf = (ts) => new Date(ts).toLocaleDateString(localeFor(language), { day: "numeric", month: "long" });
  // ready sheets in the app's language: their names and notes from sheetText.js
  const previews = useMemo(() => LIBRARY.map((e) => ({ entry: e, test: libraryPreview(e, lang) })), [lang]);
  const draftOf = useMemo(() => Object.fromEntries(drafts.map((d) => [d.test.id, d])), [drafts]);
  // a sheet's name in its own language (a saved «Новый лист» shows as «Nov list» on a Slovenian sheet)
  const nameOf = (t) => (t?.title ? sheetTitle(t.lang, t.title) : "");
  const titleOf = (d) => nameOf(tests.find((t) => t.id === d.test.id)) || nameOf(d.test) || tr("mathTests.sheet");

  return (
    <div className="screen mt-root mt-home" data-testid="math-tests-home">
      <div className="screen-header mt-header">
        <button className="back-btn" onClick={onBack} aria-label={tr("mathTests.back")}><BackArrowIcon /></button>
        <h1 className="mt-header-title">{tr("mathTests.title")}</h1>
      </div>
      <div className="mt-home-body"><div className="mt-home-wrap">
        <div className="mt-home-top">
          <div className="mt-seg mt-home-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "is-on" : ""} onClick={() => setTab("mine")}>{tr("mathTests.home.mine")}<span className="mt-tab-n">{tests.length}</span></button>
            <button type="button" role="tab" aria-selected={tab === "library"} className={tab === "library" ? "is-on" : ""} onClick={() => setTab("library")}>{tr("mathTests.home.library")}<span className="mt-tab-n">{LIBRARY.length}</span></button>
          </div>
          <span className="mt-home-sp" />
          <button type="button" className="mt-home-new" onClick={onNew}><IconPlus />{tr("mathTests.home.new")}</button>
        </div>

        {dropped.map((d) => (
          <div key={`x${d.test.id}`} className="mt-dropped" role="status">
            <span>{tr("mathTests.home.dropped")} <b>{titleOf(d)}</b></span>
            <button type="button" onClick={() => onRestoreDraft?.(d)}>{tr("mathTests.home.restore")}</button>
          </div>
        ))}
        {drafts.length > 0 && <>
          <p className="mt-home-h">{tr("mathTests.unfinished")}</p>
          <div className="mt-resume">
            {drafts.slice(0, 4).map((d) => {
              const p = draftProgress(d);
              return (
                <button key={d.test.id} type="button" className="mt-resume-card" onClick={() => onOpenDraft(d)} aria-label={tr("mathTests.home.unfinishedOf", { title: titleOf(d) })}>
                  <Paper test={d.test} className="mt-resume-mini" />
                  <span className="mt-resume-tx">
                    <b>{titleOf(d)}</b>
                    <small>{p.checked ? tr("mathTests.home.checkedWithMistakes") : tr("mathTests.home.filled", { filled: p.filled, total: p.total })}</small>
                    {!p.checked && <span className="mt-sh-bar"><span style={{ width: `${Math.round((100 * p.filled) / Math.max(1, p.total))}%` }} /></span>}
                  </span>
                  <IconChev />
                </button>
              );
            })}
          </div>
        </>}

        {tab === "mine" ? (
          <>
            {drafts.length > 0 && <p className="mt-home-h">{tr("mathTests.home.mine")}</p>}
            {!loading && tests.length === 0 && <p className="mt-muted mt-lib-hint">{tr("mathTests.home.empty")}</p>}
            <div className="mt-grid">
              {tests.map((t) => (
                <button key={t.id} type="button" className="mt-gcard" onClick={() => onOpen(t)} aria-label={tr("mathTests.home.open", { title: nameOf(t) })}>
                  <Paper test={t} />
                  <span className="mt-gcard-t">{nameOf(t) || tr("mathTests.untitled")}</span>
                  {draftOf[t.id] ? <span className="mt-gcard-st">{tr("mathTests.home.unfinishedShort")}</span>
                    : t.lastResult ? <span className="mt-gcard-m">{tr("mathTests.home.result", { right: t.lastResult.right, total: t.lastResult.total, date: dateOf(t.lastResult.at) })}</span>
                      : <span className="mt-gcard-m">{tr("mathTests.home.notSolved")}</span>}
                </button>
              ))}
              {loading && <span className="mt-muted">{tr("mathTests.home.loading")}</span>}
            </div>
          </>
        ) : (
          <>
            {drafts.length > 0 && <p className="mt-home-h">{tr("mathTests.home.libraryTitle")}</p>}
            <div className="mt-grid">
              {previews.map(({ entry, test }) => (
                <button key={entry.id} type="button" className="mt-gcard" onClick={() => onFromLibrary(entry)} aria-label={tr("mathTests.home.open", { title: test.title })}>
                  <Paper test={test} />
                  <span className="mt-gcard-g">{sheetText(lang, entry.group)}</span>
                  <span className="mt-gcard-t">{test.title}</span>
                  {draftOf[test.id] ? <span className="mt-gcard-st">{tr("mathTests.home.unfinishedShort")}</span> : entry.note ? <span className="mt-gcard-m">{sheetText(lang, entry.note)}</span> : null}
                </button>
              ))}
            </div>
          </>
        )}
      </div></div>
    </div>
  );
}
