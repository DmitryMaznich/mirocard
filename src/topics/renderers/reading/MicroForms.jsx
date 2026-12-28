import { StoryFrame } from "./StoryPictures";
import { getLineText } from "./storyQuizText";

export function FormExercise({ forms, task, topicId, sentences, picturesVisible }) {
  const { item, trial, answer, endings, unavailable } = forms;
  const { stem, ends, line, cue, hint } = item;
  const word = stem + ends[0];
  const parts = getLineText(task.text.lines[line]).split(/([а-яё]+)/iu);
  return <div className={"msr-spread msr-spread--sentences msr-practice" + (picturesVisible ? "" : " msr-spread--plain")}>
    {picturesVisible && <div className="msr-frame">
      <StoryFrame key={line} topicId={topicId} frame={sentences[line]} />
    </div>}
    <div className="msr-page">
      <h2 className="msr-title">Как сказать правильно?</h2>
      <p className="msr-phrase" aria-live="polite">
        {parts.map((part, i) => {
          if (part === word) return trial.solved ? <mark key={i}>{word}</mark> :
            <span key={i} style={{ whiteSpace: "nowrap" }}>{endings && stem}<span className="msr-blank" aria-label="пропуск" /></span>;
          if (!trial.solved && trial.hint >= 2 && part === cue) return <mark key={i}>{part}</mark>;
          return part;
        })}
      </p>
      <div className="msr-options-grid">
        {trial.order.map(option =>
          <button type="button" key={option} disabled={trial.wrong !== null || trial.solved}
            className={trial.wrong === option ? "is-miss" : trial.solved && option === 0 ? "is-correct" : ""}
            onClick={() => answer(option)}>
            {!endings && stem}{trial.hint >= 3 && !trial.solved ? <mark>{ends[option]}</mark> : ends[option]}
          </button>)}
      </div>
      <div className="msr-form-hint" role="status">{unavailable ? "Запись недоступна" : trial.solved && forms.last ? "Все задания выполнены" : trial.hint > 0 && !trial.solved ? hint : ""}</div>
    </div>
  </div>;
}
