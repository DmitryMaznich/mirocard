import { useMemo, useState } from "react";
import { BackArrowIcon } from "@/shared/components/ArrowIcons";
import { useAppStore } from "@/core/store";
import SheetSvg from "./SheetSvg";
import PdfDialog from "./PdfDialog";
import PaperDialog from "./PaperDialog";
import { layoutTest, blanksOf } from "./layout.js";
import { CHECK_MODES, VIDEO_BARS } from "./checkMode.js";
import { structureOf } from "./store.js";
import { useAdultPin } from "./adultPin.jsx";
import { plural, draftProgress } from "./sheetInfo.js";
import { IconCopy, IconPaperDone, IconTrash, IconLock, IconPdf, IconSolve } from "./icons";

// The sheet screen (owner, 2026-12-17: one entry like «Прописи», no «Конструктор» / «Решить лист» modes): a tap on a
// sheet of the list opens it here — the sheet itself, the last result, the student's check settings and what to do:
// «Решать» (never started) or «Продолжить» + «Начать сначала» (a solving left unfinished; restarting asks nothing —
// the dropped solving can be brought back). «Изменить» and «Удалить» are behind the adult PIN; the settings are open.
// Mockup: docs/mockups/math-tests-one-entry-2026-12-17/.

const dateOf = (ts) => {
  const d = new Date(ts), today = new Date();
  const days = Math.round((new Date(today.toDateString()) - new Date(d.toDateString())) / 864e5);
  return days === 0 ? "сегодня" : days === 1 ? "вчера" : d.toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
};
const IconMore = () => (
  <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="19" cy="12" r="1.6" fill="currentColor" /></svg>
);
const IconChev = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export default function SheetScreen({
  test, ready = false, draft = null, dropped = null, checkMode, onCheckMode, videoBar, onVideoBar,
  onBack, onSolve, onRestart, onRestore, onEdit, onCopy, onDelete, onPaper,
}) {
  const layout = useMemo(() => layoutTest(test), [test]);
  // a solving left unfinished: the sheet as the child has it (the attempt's numbers), else the sheet itself
  const shown = draft?.test ?? test;
  const shownLayout = useMemo(() => (shown === test ? layout : layoutTest(shown)), [shown, test, layout]);
  const total = useMemo(() => blanksOf(layout).filter((b) => !b.aux).length, [layout]);
  const progress = useMemo(() => draftProgress(draft), [draft]);
  const students = useAppStore((s) => s.students);
  const studentId = useAppStore((s) => s.activeStudentId);
  const student = students?.find((s) => s.id === studentId) ?? null;
  const pin = useAdultPin();
  const [menu, setMenu] = useState(false);
  const [open, setOpen] = useState(null); // the settings row opened: "check" | "video"
  const [pdf, setPdf] = useState(false);
  const [paper, setPaper] = useState(false);

  const pages = layout.pages.length;
  const over = [
    ready ? "Готовый лист" : null,
    `${test.format === "a5" ? "А5" : "А4"} · ${pages} ${plural(pages, "страница", "страницы", "страниц")}`,
    `${total} ${plural(total, "пример", "примера", "примеров")}`,
  ].filter(Boolean).join(" · ");
  const last = !ready && test.lastResult;
  const lastChanged = last?.structure && last.structure !== structureOf(test);
  const checkLabel = CHECK_MODES.find((m) => m.id === checkMode)?.label ?? "";
  const videoLabel = videoBar === 100 ? "всё верно" : `от ${videoBar}%`;

  return (
    <div className="screen mt-root mt-sh" data-testid="math-tests-sheet">
      <div className="screen-header mt-header">
        <button className="back-btn" onClick={onBack} aria-label="К списку листов"><BackArrowIcon /></button>
        <h1 className="mt-header-title">{test.title || "Без названия"}</h1>
        <button type="button" className="mt-sh-hbtn" aria-label="Ещё" aria-expanded={menu} onClick={() => setMenu((m) => !m)}><IconMore /></button>
      </div>
      {menu && (
        <>
          <div className="mt-sh-scrim" onClick={() => setMenu(false)} />
          <div className="mt-sh-menu" role="menu">
            <button type="button" role="menuitem" onClick={() => { setMenu(false); onCopy(); }}><IconCopy />{ready ? "В мои листы" : "Сделать копию"}</button>
            <button type="button" role="menuitem" onClick={() => { setMenu(false); setPaper(true); }}><IconPaperDone />Решено на бумаге</button>
            {!ready && <>
              <hr />
              <button type="button" role="menuitem" className="is-danger" onClick={() => { setMenu(false); pin.ask(onDelete); }}><IconTrash />Удалить<span className="mt-sh-lock"><IconLock /></span></button>
            </>}
          </div>
        </>
      )}
      <div className="mt-sh-body">
        <div className="mt-sh-desk">
          {shownLayout.pages.map((p, i) => (
            <span key={i} className="mt-sh-paper"><SheetSvg layout={shownLayout} pageIndex={i} test={shown} scale={1} /></span>
          ))}
          {!draft && !test.locked && <p className="mt-sh-caption">Пример листа — при решении числа будут другие</p>}
        </div>
        <div className="mt-sh-pane">
          <div className="mt-sh-pane-in">
            <div className="mt-sh-over">{over}</div>
            <h2 className="mt-sh-title">{test.title || "Без названия"}</h2>
            {!ready && (
              <div className={`mt-sh-last${last ? "" : " is-none"}`}>
                {last ? <>
                  <span className="mt-sh-big">{last.right}<small> / {last.total}</small></span>
                  <p>{last.paper ? "на бумаге" : "с первого раза"}<br />в последний раз, {dateOf(last.at)}{lastChanged ? <><br />лист с тех пор изменён</> : null}</p>
                </> : <p>Этот лист ещё не решали</p>}
              </div>
            )}
            <div className="mt-sh-rows">
              <button type="button" className={`mt-sh-row${open === "check" ? " is-open" : ""}`} aria-expanded={open === "check"} onClick={() => setOpen(open === "check" ? null : "check")}>
                <span className="mt-sh-k">Проверка</span><span className="mt-sh-v">{checkLabel.toLowerCase()}</span><IconChev />
              </button>
              {open === "check" && (
                <div className="mt-sh-opts">
                  <div className="mt-seg" role="radiogroup" aria-label="Проверка">
                    {CHECK_MODES.map((m) => (
                      <button key={m.id} type="button" role="radio" aria-checked={checkMode === m.id} className={checkMode === m.id ? "is-on" : ""} onClick={() => onCheckMode(m.id)}>{m.label}</button>
                    ))}
                  </div>
                </div>
              )}
              <button type="button" className={`mt-sh-row${open === "video" ? " is-open" : ""}`} aria-expanded={open === "video"} onClick={() => setOpen(open === "video" ? null : "video")}>
                <span className="mt-sh-k">Видео</span><span className="mt-sh-v">{videoLabel}</span><IconChev />
              </button>
              {open === "video" && (
                <div className="mt-sh-opts">
                  <div className="mt-seg" role="radiogroup" aria-label="Видео — если верно с первого раза">
                    {VIDEO_BARS.map((v) => (
                      <button key={v} type="button" role="radio" aria-checked={videoBar === v} className={videoBar === v ? "is-on" : ""} onClick={() => onVideoBar(v)}>{v === 100 ? "всё" : `${v}%`}</button>
                    ))}
                  </div>
                  <p>Считаются ответы, верные с первого раза.</p>
                </div>
              )}
            </div>
            <p className="mt-sh-who">{student?.name ? `Для ученика ${student.name} — на всех листах` : "Для ученика — на всех листах"}</p>
            <div className="mt-sh-tools">
              <button type="button" className="mt-sh-tool" onClick={() => pin.ask(onEdit)}><IconSolve />Изменить<span className="mt-sh-lock"><IconLock /></span></button>
              <button type="button" className="mt-sh-tool" onClick={() => setPdf(true)}><IconPdf />PDF</button>
            </div>
            <p className="mt-sh-numbers">{test.locked ? "Числа закреплены: лист решается ровно таким." : "При каждом новом решении — новые числа."}</p>
          </div>
          <div className="mt-sh-foot">
            {dropped && !draft && (
              <button type="button" className="mt-sh-restore" onClick={onRestore}>Вернуть прежнее решение</button>
            )}
            {progress ? <>
              <div className="mt-sh-prog">
                <b>Решение не закончено</b>
                {progress.checked
                  ? <span className="mt-sh-n">проверено, {progress.wrong} {plural(progress.wrong, "ошибка", "ошибки", "ошибок")}</span>
                  : <>
                    <span className="mt-sh-bar"><span style={{ width: `${Math.round((100 * progress.filled) / Math.max(1, progress.total))}%` }} /></span>
                    <span className="mt-sh-n">{progress.filled} из {progress.total}</span>
                  </>}
              </div>
              <div className="mt-sh-btns">
                <button type="button" className="mt-sh-second" onClick={onRestart}>Начать сначала</button>
                <button type="button" className="mt-sh-primary" onClick={onSolve}>Продолжить</button>
              </div>
            </> : (
              <div className="mt-sh-btns">
                <button type="button" className="mt-sh-primary" onClick={onSolve} disabled={total === 0}>
                  <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10-6.5z" fill="currentColor" /></svg>Решать
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      {pdf && <PdfDialog test={test} onClose={() => setPdf(false)} />}
      {paper && (
        <PaperDialog test={test} total={total} onClose={() => setPaper(false)} onRecord={(mistakes) => onPaper(total, mistakes)} />
      )}
      {pin.modal}
    </div>
  );
}
