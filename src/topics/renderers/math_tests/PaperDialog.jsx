import { useState } from "react";
import { useAppStore } from "@/core/store";
import RewardVideoModal from "@/shared/components/RewardVideoModal";

// «Сделано на бумаге» (owner, 2026-12-01): the child solved the printed sheet, the adult checked it — the same video
// prize as on the screen, and the lesson goes into the student's history (`paper: true`). The number of mistakes is
// optional («Не считал»): asking for it would only hold the prize back. `total` — the answers on the sheet.
export default function PaperDialog({ test, total, onClose, onRecord }) {
  const [mistakes, setMistakes] = useState(null); // null — not counted
  const [watching, setWatching] = useState(false);
  const students = useAppStore((s) => s.students);
  const activeStudentId = useAppStore((s) => s.activeStudentId);
  const student = students?.find((s) => s.id === activeStudentId) ?? null;
  const video = test.videoPrize && (student?.rewardVideos?.length ?? 0) > 0;

  if (watching) {
    return (
      <RewardVideoModal
        rewardVideos={student?.rewardVideos ?? []}
        studentId={student?.id}
        title="Контрольная решена — молодец!"
        continueLabel="Готово"
        onDismiss={onClose}
      />
    );
  }
  const done = () => {
    onRecord(mistakes);
    if (video) setWatching(true);
    else onClose();
  };
  const step = (d) => setMistakes((m) => Math.max(0, Math.min(total, (m ?? 0) + d)));
  return (
    <div className="mt-modal" role="dialog" aria-modal="true" aria-label="Сделано на бумаге" onClick={onClose}>
      <div className="mt-modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="mt-modal-head">
          <h2>Сделано на бумаге</h2>
          <button type="button" className="mt-modal-x" onClick={onClose} aria-label="Закрыть">✕</button>
        </div>
        <p className="mt-paper-note">Ученик решил распечатанный лист, вы проверили. Занятие запишется в историю{video ? ", ученик посмотрит видео" : ""}.</p>
        <div className="mt-paper-row">
          <span><b>Ошибок</b><span>можно не считать</span></span>
          <div className="mt-paper-count" role="group" aria-label="Ошибок">
            <button type="button" className={mistakes === null ? "is-on" : ""} onClick={() => setMistakes(null)}>Не считал</button>
            <button type="button" onClick={() => step(-1)} disabled={!mistakes} aria-label="Меньше">−</button>
            <b aria-live="polite">{mistakes ?? "—"}</b>
            <button type="button" onClick={() => step(1)} disabled={mistakes !== null && mistakes >= total} aria-label="Больше">+</button>
          </div>
        </div>
        <button type="button" className="mt-primary" onClick={done}>{video ? "Смотреть видео" : "Записать"}</button>
        {test.videoPrize && !video && <p className="mt-paper-note">Видео для награды у ученика не добавлены.</p>}
      </div>
    </div>
  );
}
