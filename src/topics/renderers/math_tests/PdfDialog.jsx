import { useMemo, useState } from "react";
import SheetSvg from "./SheetSvg";
import { makeTestPdf, pdfFileName } from "./pdf.js";
import { sheetFileTitle } from "./sheetText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { layoutTest } from "./layout.js";
import { openPdf, pdfSavesOnDevice } from "@/handwriting/printPdf.js";

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Saves a PDF: a real «Save as» where the browser has one (showSaveFilePicker); elsewhere the PDF is
// made first and «Сохранить» — its own tap — opens the share sheet (iPad refuses a share started
// seconds after the first tap) or downloads it. On Android it is downloaded: the share sheet put it nowhere the
// adult could find, «Загрузки» does, and the phone itself offers to open it (owner, 2026-12-07).
// Saved, it is never opened by itself — «Открыть PDF» offers it (`open`, the device's viewer; `canOpen` — not on
// Android, where a blob in a tab shows nothing and opening = downloading a second copy).
export function usePdfSaver() {
  const [job, setJob] = useState(null);
  async function make(name, build) {
    let handle = null;
    if (typeof window.showSaveFilePicker === "function") {
      try {
        handle = await window.showSaveFilePicker({ suggestedName: name, types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }] });
      } catch (e) {
        if (e?.name === "AbortError") return;
      }
    }
    setJob({ status: "making", name });
    try {
      const blob = await build();
      if (handle) {
        const w = await handle.createWritable();
        await w.write(blob);
        await w.close();
        setJob({ status: "saved", name, blob });
      } else {
        setJob({ status: "ready", name, blob });
      }
    } catch (e) {
      console.error("Лист PDF", e);
      setJob({ status: "error", name });
    }
  }
  async function save() {
    const file = new File([job.blob], job.name, { type: "application/pdf" });
    try {
      if (pdfSavesOnDevice()) download(job.blob, job.name);
      else if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: job.name });
      else download(job.blob, job.name);
    } catch (e) {
      if (e?.name === "AbortError") return;
      download(job.blob, job.name);
    }
    setJob({ ...job, status: "saved" });
  }
  const open = () => { openPdf(job.blob, job.name); setJob((j) => ({ ...j, opened: true })); };
  return { job, make, save, open, canOpen: !pdfSavesOnDevice(), onDevice: pdfSavesOnDevice(), reset: () => setJob(null) };
}

// The PDF is the sheet the editor shows, locked or not (owner, 2026-11-30: a new variant per PDF confused —
// the paper differed from the screen); another variant to print — «Новые числа» first.
export default function PdfDialog({ test, onClose }) {
  const { t: tr, language } = useUiTranslation();
  const layout = useMemo(() => layoutTest(test), [test]);
  const fileName = () => pdfFileName(sheetFileTitle(test), language);
  const [answers, setAnswers] = useState(false); // off by default (owner, 2026-12-06): usually only the sheet is printed
  const pdf = usePdfSaver();
  const { job } = pdf;
  const pages = layout.pages.length;
  const totalPages = pages * (answers ? 2 : 1);
  const thumbW = 110;
  return (
    <div className="mt-modal" role="dialog" aria-modal="true" aria-label={tr("mathTests.pdf.title")} onClick={onClose}>
      <div className="mt-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="mt-modal-head">
          <h2>{tr("mathTests.pdf.title")}</h2>
          <button type="button" className="mt-modal-x" onClick={onClose} aria-label={tr("mathTests.close")}>✕</button>
        </div>
        <div className="mt-pdf-previews">
          <span className="mt-thumb"><SheetSvg layout={layout} pageIndex={0} test={test} scale={thumbW / layout.grid.w} /></span>
          {answers && <span className="mt-thumb"><SheetSvg layout={layout} pageIndex={0} test={test} scale={thumbW / layout.grid.w} showAnswers /></span>}
          <span className="mt-pdf-count"><b>{tr("mathTests.pdf.pages", { count: totalPages, format: tr(layout.grid.w > 200 ? "mathTests.paper.a4" : "mathTests.paper.a5") })}</b>{tr(answers ? "mathTests.pdf.sheetAndAnswers" : "mathTests.pdf.sheetOnly")}</span>
        </div>
        <label className="mt-check">
          <span><b>{tr("mathTests.pdf.answers")}</b><span>{tr("mathTests.pdf.answersHint")}</span></span>
          <input type="checkbox" checked={answers} onChange={(e) => { setAnswers(e.target.checked); pdf.reset(); }} />
        </label>
        {job?.status === "ready" ? (
          <div className="mt-pdf-acts">
            <button type="button" className="mt-primary" onClick={pdf.save}>{tr("mathTests.pdf.save")}</button>
            {pdf.canOpen && <button type="button" className="mt-ghost-btn" onClick={pdf.open}>{tr("mathTests.pdf.open")}</button>}
          </div>
        ) : job?.status === "saved" ? (
          <>
            <p className="mt-paper-note">{tr(pdf.onDevice ? "mathTests.pdf.savedDevice" : "mathTests.pdf.saved")}</p>
            <div className="mt-pdf-acts">
              {pdf.canOpen && <button type="button" className="mt-primary" onClick={pdf.open}>{tr("mathTests.pdf.open")}</button>}
              <button type="button" className="mt-ghost-btn" onClick={() => pdf.make(fileName(), () => makeTestPdf(test, { answers }))}>{tr("mathTests.pdf.saveAgain")}</button>
            </div>
          </>
        ) : (
          <button type="button" className="mt-primary" disabled={job?.status === "making"} onClick={() => pdf.make(fileName(), () => makeTestPdf(test, { answers }))}>
            {tr(job?.status === "making" ? "mathTests.pdf.making" : job?.status === "error" ? "mathTests.pdf.retry" : "mathTests.pdf.save")}
          </button>
        )}
      </div>
    </div>
  );
}
