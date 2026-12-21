import { useState } from "react";
import { useAppStore } from "@/core/store";
import { useAdultVideoBonus } from "@/features/rewards/useAdultVideoBonus";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

// «Сделано на бумаге» (owner, 2026-12-01): the child solved the printed sheet, the adult checked it — the same video
// prize as on the screen, and the lesson goes into the student's history (`paper: true`). The number of mistakes is
// optional («Не считал»): asking for it would only hold the prize back. `total` — the answers on the sheet.
export default function PaperDialog({ total, onClose, onRecord }) {
  const { t: tr } = useUiTranslation();
  const [mistakes, setMistakes] = useState(null); // null — not counted
  const students = useAppStore((s) => s.students);
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const student = students?.find((s) => s.id === activeStudentId) ?? null;
  // the video behind the adult PIN, as on the screen (owner, 2026-12-07); no per-test switch
  const video = (student?.rewardVideos?.length ?? 0) > 0;
  const videoBonus = useAdultVideoBonus({ student, enabled: true });

  if (videoBonus.modal) return videoBonus.modal;
  const done = () => {
    onRecord(mistakes);
    if (!video || !videoBonus.request({ title: tr("mathTests.solvedWellDone"), onComplete: onClose, onCancel: onClose })) onClose();
  };
  const step = (d) => setMistakes((m) => Math.max(0, Math.min(total, (m ?? 0) + d)));
  return (
    <div className="mt-modal" role="dialog" aria-modal="true" aria-label={tr("mathTests.paperDone.title")} onClick={onClose}>
      <div className="mt-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="mt-modal-head">
          <h2>{tr("mathTests.paperDone.title")}</h2>
          <button type="button" className="mt-modal-x" onClick={onClose} aria-label={tr("mathTests.close")}>✕</button>
        </div>
        <p className="mt-paper-note">{tr(video ? "mathTests.paperDone.noteVideo" : "mathTests.paperDone.note")}</p>
        <div className="mt-paper-row">
          <span><b>{tr("mathTests.paperDone.mistakes")}</b><span>{tr("mathTests.paperDone.mayNotCount")}</span></span>
          <div className="mt-paper-count" role="group" aria-label={tr("mathTests.paperDone.mistakes")}>
            <button type="button" className={mistakes === null ? "is-on" : ""} onClick={() => setMistakes(null)}>{tr("mathTests.paperDone.notCounted")}</button>
            <button type="button" onClick={() => step(-1)} disabled={!mistakes} aria-label={tr("mathTests.less")}>−</button>
            <b aria-live="polite">{mistakes ?? "—"}</b>
            <button type="button" onClick={() => step(1)} disabled={mistakes !== null && mistakes >= total} aria-label={tr("mathTests.more")}>+</button>
          </div>
        </div>
        <button type="button" className="mt-primary" onClick={done}>{tr(video ? "mathTests.watchVideo" : "mathTests.paperDone.record")}</button>
        {!video && <p className="mt-paper-note">{tr("mathTests.paperDone.noVideos")}</p>}
      </div>
    </div>
  );
}
