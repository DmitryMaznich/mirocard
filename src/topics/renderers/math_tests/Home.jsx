import { useEffect, useMemo, useState } from "react";
import { CHECK_MODES, VIDEO_BARS } from "./checkMode.js";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import SheetSvg from "./SheetSvg";
import PaperDialog from "./PaperDialog";
import { layoutTest, blanksOf } from "./layout.js";
import { LIBRARY, libraryPreview, structureOf } from "./store.js";

const THUMB_W = 168; // px

function Thumb({ test }) {
  const layout = useMemo(() => layoutTest(test), [test]);
  return (
    <span className="mt-thumb" style={{ width: THUMB_W, height: THUMB_W * (layout.grid.h / layout.grid.w) }}>
      <SheetSvg layout={layout} pageIndex={0} test={test} scale={THUMB_W / layout.grid.w} />
    </span>
  );
}

const dateOf = (ts) => new Date(ts).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

function summary(test) {
  const layout = layoutTest(test);
  const n = blanksOf(layout).filter((b) => !b.aux).length;
  const blocks = test.blocks.length;
  const bw = blocks % 10 === 1 && blocks % 100 !== 11 ? "блок" : [2, 3, 4].includes(blocks % 10) && ![12, 13, 14].includes(blocks % 100) ? "блока" : "блоков";
  return `${blocks} ${bw} · ${n} ответов · ${layout.pages.length > 1 ? `${layout.pages.length} стр. ` : ""}${test.format === "a5" ? "А5" : "А4"}`;
}

// «Мои контрольные» and «Готовые листы»: the entry of the topic. `solving` — the mode «Решить
// контрольную»: a tap opens a sheet for solving, no «Новая контрольная», no copy/delete menu, and a
// ready sheet is solved as it is (not copied into «Мои контрольные»).
export default function Home({ tests, loading, onBack, onNew, onOpen, onFromLibrary, onDelete, onDuplicate, solving = false, drafts = [], onContinueDraft, onDropDraft, onPaperDone, dropped = [], onRestoreDraft, checkMode = "now", onCheckMode, videoBar = 90, onVideoBar }) {
  const [tab, setTab] = useState("mine");
  const [menuFor, setMenuFor] = useState(null);
  // «Решён на бумаге» (2026-12-06, from the constructor): the adult records a printed sheet the child solved
  const [paperFor, setPaperFor] = useState(null);
  const paperItem = (t) => (
    <div className="mt-card-menu" role="menu">
      <button type="button" role="menuitem" onClick={() => { setMenuFor(null); setPaperFor(t); }}>Решён на бумаге</button>
    </div>
  );
  useEffect(() => { if (!loading && tests.length === 0) setTab(solving ? "library" : "mine"); }, [loading, tests.length, solving]);
  const previews = useMemo(() => LIBRARY.map((e) => ({ entry: e, test: libraryPreview(e) })), []);

  return (
    <div className="screen mt-root mt-home" data-testid="math-tests-home">
      <div className="screen-header mt-header">
        <button className="back-btn" onClick={onBack} aria-label="Назад"><BackArrowIcon /></button>
        <h1 className="mt-header-title">{solving ? "Решить лист" : "Листы по математике"}</h1>
      </div>
      <div className="mt-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "mine"} className={tab === "mine" ? "is-on" : ""} onClick={() => setTab("mine")}>Мои листы<span className="mt-tab-n">{tests.length}</span></button>
        <button type="button" role="tab" aria-selected={tab === "library"} className={tab === "library" ? "is-on" : ""} onClick={() => setTab("library")}>Готовые листы<span className="mt-tab-n">{LIBRARY.length}</span></button>
      </div>
      <div className="mt-home-body">
        {solving && onCheckMode && (
          // the adult's choice, kept for this student (checkMode.js); the child can't change it while solving
          <div className="mt-check-mode">
            <span className="mt-field-label">Проверка</span>
            <div className="mt-seg" role="radiogroup" aria-label="Проверка">
              {CHECK_MODES.map((m) => (
                <button key={m.id} type="button" role="radio" aria-checked={checkMode === m.id} className={checkMode === m.id ? "is-on" : ""} onClick={() => onCheckMode(m.id)}>{m.label}</button>
              ))}
            </div>
            {onVideoBar && <>
              {/* the reward video only for this share right at the first try (owner, 2026-12-09) */}
              <span className="mt-field-label">Видео — если верно с первого раза</span>
              <div className="mt-seg" role="radiogroup" aria-label="Видео — если верно с первого раза">
                {VIDEO_BARS.map((v) => (
                  <button key={v} type="button" role="radio" aria-checked={videoBar === v} className={videoBar === v ? "is-on" : ""} onClick={() => onVideoBar(v)}>{v === 100 ? "всё" : `от ${v}%`}</button>
                ))}
              </div>
            </>}
          </div>
        )}
        {solving && dropped.map((d) => (
          <div key={`x${d.test.id}`} className="mt-draft mt-draft--dropped" role="status">
            <div className="mt-draft-text">
              <span className="mt-card-group">Сброшено</span>
              <b>{tests.find((t) => t.id === d.test.id)?.title || d.test.title || "Контрольная"}</b>
            </div>
            <button type="button" className="mt-ghost-btn" onClick={() => onRestoreDraft?.(d)}>Вернуть</button>
          </div>
        ))}
        {solving && drafts.slice(0, 3).map((d) => (
          // a sheet left half-solved (Back, a reload, another test opened): it goes on from where it
          // stopped, with the same numbers (draft.js) — one per test
          <div key={d.test.id} className="mt-draft" role="status">
            <div className="mt-draft-text">
              <span className="mt-card-group">{d.marks ? "Проверено, есть ошибки" : "Не дорешано"}</span>
              <b>{tests.find((t) => t.id === d.test.id)?.title || d.test.title || "Контрольная"}</b>
            </div>
            <button type="button" className="mt-ghost-btn mt-draft-drop" onClick={() => onDropDraft?.(d)}>Сбросить</button>
            <button type="button" className="mt-solve-btn" onClick={() => onContinueDraft(d)}>Продолжить</button>
          </div>
        ))}
        {tab === "mine" ? (
          <div className="mt-cards">
            {!solving && (
              <button type="button" className="mt-card mt-card--new" onClick={onNew}>
                <span className="mt-new-plus" aria-hidden="true">+</span>
                Новый лист
              </button>
            )}
            {solving && !loading && tests.length === 0 && (
              <p className="mt-muted mt-lib-hint">Своих листов пока нет — соберите лист в «Конструкторе листов» или откройте готовый.</p>
            )}
            {tests.map((t) => {
              const draft = !solving && drafts.find((d) => d.test.id === t.id);
              return (
                <div key={t.id} className="mt-card">
                  {/* the picture and its caption are one framed button: a tap on a caption never opens the card below it (owner, 2026-12-03) */}
                  <button type="button" className="mt-card-open" onClick={() => onOpen(t)} aria-label={`${solving ? "Решать" : "Открыть"} «${t.title}»`}>
                    <Thumb test={t} />
                    <span className="mt-card-meta">
                      {draft && <span className="mt-card-draft" title="Ученик начал решать и не закончил. Если изменить лист, следующее решение начнётся заново.">{draft.marks ? "Проверена, есть ошибки" : "Не дорешана"}</span>}
                      <b>{t.title || "Без названия"}</b>
                      <span>{summary(t)}</span>
                      {t.basedOn && <span className="mt-card-base">на основе: {t.basedOn}</span>}
                      <span>
                        {dateOf(t.updatedAt)}
                        {t.lastResult ? <> · решено <b className="mt-card-score">{t.lastResult.right} из {t.lastResult.total}</b></> : null}
                      </span>
                      {t.lastResult?.structure && t.lastResult.structure !== structureOf(t) && <span className="mt-card-changed" title="Последний результат — по прежнему листу">изменена после решения</span>}
                    </span>
                  </button>
                  <button type="button" className="mt-card-more" aria-label="Ещё" onClick={() => setMenuFor(menuFor === t.id ? null : t.id)}>⋯</button>
                  {solving && menuFor === t.id && paperItem(t)}
                  {!solving && menuFor === t.id && (
                    <div className="mt-card-menu" role="menu">
                      <button type="button" role="menuitem" onClick={() => { setMenuFor(null); onDuplicate(t); }}>Копия</button>
                      <button type="button" role="menuitem" className="is-danger" onClick={() => { setMenuFor(null); if (window.confirm(`Удалить «${t.title}»?`)) onDelete(t); }}>Удалить</button>
                    </div>
                  )}
                </div>
              );
            })}
            {loading && <span className="mt-muted">Загружаю…</span>}
          </div>
        ) : (
          <>
            <p className="mt-muted mt-lib-hint">{solving ? "Нажмите на лист — он откроется для решения." : "Откройте готовый лист, чтобы посмотреть, напечатать или решить. В «Мои листы» он попадёт, только если вы что-то в нём измените."}</p>
            <div className="mt-cards">
              {previews.map(({ entry, test }) => (
                <div key={entry.id} className="mt-card">
                  <button type="button" className="mt-card-open" onClick={() => onFromLibrary(entry)} aria-label={`${solving ? "Решать" : "Открыть"} «${entry.title}»`}>
                    <Thumb test={test} />
                    <span className="mt-card-meta">
                      <span className="mt-card-group">{entry.group}</span>
                      <b>{entry.title}</b>
                      <span>{entry.note}</span>
                    </span>
                  </button>
                  {solving && onPaperDone && <button type="button" className="mt-card-more" aria-label="Ещё" onClick={() => setMenuFor(menuFor === entry.id ? null : entry.id)}>⋯</button>}
                  {solving && menuFor === entry.id && paperItem(test)}
                </div>
              ))}
              {!solving && <div className="mt-card mt-card--soon">
                <span className="mt-card-group">Задачи · скоро</span>
                <b>Задачи в одно действие</b>
                <span>с картинкой и коротким текстом</span>
              </div>}
            </div>
          </>
        )}
      </div>
      {paperFor && (
        <PaperDialog
          test={paperFor}
          total={blanksOf(layoutTest(paperFor)).filter((b) => !b.aux).length}
          onClose={() => setPaperFor(null)}
          onRecord={(mistakes) => onPaperDone?.(paperFor, blanksOf(layoutTest(paperFor)).filter((b) => !b.aux).length, mistakes)}
        />
      )}
    </div>
  );
}
