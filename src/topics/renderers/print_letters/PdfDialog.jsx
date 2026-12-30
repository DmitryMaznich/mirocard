import { useState } from "react";
import { bookletBlocked, bookletPageCount } from "./booklet";
import { loadOpts } from "./pdfOptions";
import { tr } from "./ui";



// «Тетрадь в PDF» — propis2's print dialog (Propis2PrintDialog), its markup and look, with this topic's
// options: a simple cover or none, «По порядку» / «Тетрадью» (А5 only, up to BOOKLET_MAX_PAGES pages),
// page numbers. The choice is remembered on this device.
export default function PdfDialog({ notebook, onSave, onCancel }) {
  const [opts, setOpts] = useState(loadOpts);
  const why = bookletBlocked(notebook);
  const booklet = opts.booklet && !why;
  const pages = notebook.pages.length;
  const padded = bookletPageCount(pages) - pages;
  const a5 = (notebook.format ?? "a4") === "a5";
  const set = (patch) => setOpts((o) => ({ ...o, ...patch }));
  return (
    <div className="pl2-modal no-print" role="dialog" aria-modal="true" aria-label={tr("pdfTitle")}>
      <div className="pl2-modal-card pl2-print-card">
        <h2 className="pl2-modal-title">{tr("pdfTitle")}</h2>
        <p className="pl2-print-sub">{notebook.title?.trim() || tr("notebook")} · {tr("pages", { n: pages })} · {a5 ? "A5" : "A4"}</p>
        <div className="pl2-print-opt">
          <div className="pl2-print-opt-label">{tr("cover")}</div>
          <div className="pl2-chips" role="radiogroup" aria-label={tr("cover")}>
            <button type="button" role="radio" aria-checked={!opts.cover} className={`pl2-chip${!opts.cover ? " is-on" : ""}`} onClick={() => set({ cover: false })}>{tr("noCover")}</button>
            <button type="button" role="radio" aria-checked={opts.cover} className={`pl2-chip${opts.cover ? " is-on" : ""}`} onClick={() => set({ cover: true })}>{tr("withCover")}</button>
          </div>
        </div>
        {opts.cover && <p className="pl2-print-note">{a5
          ? tr("coverA5")
          : tr("coverA4")}</p>}
        <div className="pl2-print-opt">
          <div className="pl2-print-opt-label">{tr("howToPrint")}</div>
          <div className="pl2-chips" role="radiogroup" aria-label={tr("howToPrint")}>
            <button type="button" role="radio" aria-checked={!booklet} className={`pl2-chip${!booklet ? " is-on" : ""}`} onClick={() => set({ booklet: false })}>{tr("inOrder")}</button>
            <button type="button" role="radio" aria-checked={booklet} disabled={Boolean(why)} className={`pl2-chip${booklet ? " is-on" : ""}`} onClick={() => set({ booklet: true })}>{tr("asBooklet")}</button>
          </div>
        </div>
        <p className="pl2-print-note">{why && opts.booklet ? why : booklet
          ? `${tr("bookletText")}${padded ? ` ${tr("padded", { count: padded })}` : ""}`
          : a5 ? tr("orderA5") : `${tr("orderA4")}${why ? ` ${why}` : ""}`}</p>
        <label className="pl2-print-switch">
          <input type="checkbox" checked={opts.numbers} onChange={(e) => set({ numbers: e.target.checked })} />
          <span className="pl2-print-sw" aria-hidden="true" />
          {tr("pageNumbers")}
        </label>
        <p className="pl2-print-note pl2-print-note--sw">{tr("pageNumbersNote")}</p>
        <div className="pl2-modal-actions">
          <button type="button" className="pl2-modal-btn pl2-modal-btn--primary" onClick={() => onSave({ ...opts, booklet })}>{tr("savePdfDo")}</button>
          <button type="button" className="pl2-modal-btn" onClick={onCancel}>{tr("cancel")}</button>
        </div>
      </div>
    </div>
  );
}

