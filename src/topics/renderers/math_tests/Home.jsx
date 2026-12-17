import { useMemo, useState } from "react";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import SheetSvg from "./SheetSvg";
import { layoutTest } from "./layout.js";
import { LIBRARY, libraryPreview } from "./store.js";
import { draftProgress } from "./sheetInfo.js";
import { IconPlus } from "./icons";

function Paper({ test, className = "mt-paper" }) {
  const layout = useMemo(() => layoutTest(test), [test]);
  return <span className={className}><SheetSvg layout={layout} pageIndex={0} test={test} scale={1} /></span>;
}

const IconChev = () => (
  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);
const dateOf = (ts) => new Date(ts).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

// The entry of the topic (one entry since 2026-12-17, like «Прописи»): «Мои листы» / «Готовые», the solvings left
// unfinished on top. A tap on a sheet opens its screen (SheetScreen) — solving, editing, PDF and the rest are there.
export default function Home({ tests, loading, onBack, onNew, onOpen, onFromLibrary, drafts = [], onOpenDraft, dropped = [], onRestoreDraft }) {
  const [chosenTab, setTab] = useState(null);
  // no sheets of one's own yet: «Готовые» first
  const tab = chosenTab ?? (!loading && tests.length === 0 ? "library" : "mine");
  const previews = useMemo(() => LIBRARY.map((e) => ({ entry: e, test: libraryPreview(e) })), []);
  const draftOf = useMemo(() => Object.fromEntries(drafts.map((d) => [d.test.id, d])), [drafts]);
  const titleOf = (d) => tests.find((t) => t.id === d.test.id)?.title || d.test.title || "Лист";

  return (
    <div className="screen mt-root mt-home" data-testid="math-tests-home">
      <div className="screen-header mt-header">
        <button className="back-btn" onClick={onBack} aria-label="Назад"><BackArrowIcon /></button>
        <h1 className="mt-header-title">Листы по математике</h1>
      </div>
      <div className="mt-home-body"><div className="mt-home-wrap">
        <div className="mt-home-top">
          <div className="mt-seg mt-home-tabs" role="tablist">
            <button type="button" role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "is-on" : ""} onClick={() => setTab("mine")}>Мои листы<span className="mt-tab-n">{tests.length}</span></button>
            <button type="button" role="tab" aria-selected={tab === "library"} className={tab === "library" ? "is-on" : ""} onClick={() => setTab("library")}>Готовые<span className="mt-tab-n">{LIBRARY.length}</span></button>
          </div>
          <span className="mt-home-sp" />
          <button type="button" className="mt-home-new" onClick={onNew}><IconPlus />Новый лист</button>
        </div>

        {dropped.map((d) => (
          <div key={`x${d.test.id}`} className="mt-dropped" role="status">
            <span>Сброшено: <b>{titleOf(d)}</b></span>
            <button type="button" onClick={() => onRestoreDraft?.(d)}>Вернуть</button>
          </div>
        ))}
        {drafts.length > 0 && <>
          <p className="mt-home-h">Решение не закончено</p>
          <div className="mt-resume">
            {drafts.slice(0, 4).map((d) => {
              const p = draftProgress(d);
              return (
                <button key={d.test.id} type="button" className="mt-resume-card" onClick={() => onOpenDraft(d)} aria-label={`Решение не закончено: «${titleOf(d)}»`}>
                  <Paper test={d.test} className="mt-resume-mini" />
                  <span className="mt-resume-tx">
                    <b>{titleOf(d)}</b>
                    <small>{p.checked ? `проверено, есть ошибки` : `заполнено ${p.filled} из ${p.total}`}</small>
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
            {drafts.length > 0 && <p className="mt-home-h">Мои листы</p>}
            {!loading && tests.length === 0 && <p className="mt-muted mt-lib-hint">Своих листов пока нет — нажмите «Новый лист» или откройте готовый.</p>}
            <div className="mt-grid">
              {tests.map((t) => (
                <button key={t.id} type="button" className="mt-gcard" onClick={() => onOpen(t)} aria-label={`Открыть «${t.title}»`}>
                  <Paper test={t} />
                  <span className="mt-gcard-t">{t.title || "Без названия"}</span>
                  {draftOf[t.id] ? <span className="mt-gcard-st">решение не закончено</span>
                    : t.lastResult ? <span className="mt-gcard-m">{t.lastResult.right} из {t.lastResult.total} · {dateOf(t.lastResult.at)}</span>
                      : <span className="mt-gcard-m">ещё не решали</span>}
                </button>
              ))}
              {loading && <span className="mt-muted">Загружаю…</span>}
            </div>
          </>
        ) : (
          <>
            {drafts.length > 0 && <p className="mt-home-h">Готовые листы</p>}
            <div className="mt-grid">
              {previews.map(({ entry, test }) => (
                <button key={entry.id} type="button" className="mt-gcard" onClick={() => onFromLibrary(entry)} aria-label={`Открыть «${entry.title}»`}>
                  <Paper test={test} />
                  <span className="mt-gcard-g">{entry.group}</span>
                  <span className="mt-gcard-t">{entry.title}</span>
                  {draftOf[test.id] ? <span className="mt-gcard-st">решение не закончено</span> : entry.note ? <span className="mt-gcard-m">{entry.note}</span> : null}
                </button>
              ))}
            </div>
          </>
        )}
      </div></div>
    </div>
  );
}
