import { useRef, useState } from "react";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import "./MicroReadingSetup.css";

function Choice({ title, options, value, onChange }) {
  return <fieldset>
    <legend>{title}</legend>
    <div className="pair">
      {Object.entries(options).map(([id, label]) =>
        <button type="button" key={id} aria-pressed={id === value} onClick={() => onChange(id)}>{label}</button>)}
    </div>
  </fieldset>;
}

export default function MicroReadingSetup({ definition, params, setParams, onBack, onStart, disabled, children }) {
  const { t } = useUiTranslation();
  const picker = useRef(null);
  const [draft, setDraft] = useState([]);
  const ids = definition.values;
  const selected = ids.filter(id => params.selectedMicroStories?.includes(id));
  const all = !selected.length || selected.length === ids.length;
  const change = key => value => setParams(previous => ({ ...previous, [key]: value }));

  function openPicker() {
    setDraft(all ? ids : selected);
    picker.current.showModal();
    picker.current.querySelector(".story-list").scrollTop = 0;
  }
  function apply() {
    change("selectedMicroStories")(draft.length === ids.length ? [] : ids.filter(id => draft.includes(id)));
    picker.current.close();
  }

  return <div className="screen micro-setup">
    <main>
      <button type="button" className="setup-back" aria-label={t("common.back")} onClick={onBack}>{children}</button>
      <svg aria-hidden="true" className="setup-book" width="66" height="54" viewBox="0 0 66 54" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"><path d="M33 18Q22 10 5 13V43Q21 40 33 48Q45 40 61 43V13Q44 10 33 18V48" fill="#dfefe8"/><path d="M33 9V3M21 7L18 3M45 7L48 3" stroke="#d59e48"/></svg>
      <h1>{t("reading.micro.title")}</h1>
      <section>
        <Choice title={t("reading.micro.textStyle")} options={{ normal: t("reading.micro.textNormal"), syllables: t("reading.micro.textSyllables") }}
          value={params.textStyle} onChange={change("textStyle")} />
        <Choice title={t("reading.micro.questions")} options={{ find: t("reading.micro.questionsFind"), find_gist: t("reading.micro.questionsFindGist") }}
          value={params.questionSet} onChange={change("questionSet")} />
        <button type="button" className="pick" aria-haspopup="dialog" onClick={openPicker}>
          {t("reading.micro.stories")}<span className="count">{all ? t("reading.micro.allStories", { count: ids.length }) : t("reading.micro.storiesOf", { selected: selected.length, total: ids.length })}</span>
        </button>
      </section>
      <button type="button" className="primary" onClick={onStart} disabled={disabled}>{t("setup.start")}</button>
    </main>
    <dialog ref={picker} aria-label={t("reading.micro.stories")}>
      <header>{t("reading.micro.stories")}<button type="button" aria-label={t("common.close")} onClick={() => picker.current.close()}>×</button></header>
      <button type="button" className="bulk" onClick={() => setDraft(draft.length === ids.length ? [] : ids)}>
        {draft.length === ids.length ? t("reading.micro.clearAll") : t("reading.micro.selectAll")}
      </button>
      <div className="story-list">
        {ids.map(id => <label key={id}>
          <input type="checkbox" checked={draft.includes(id)} onChange={event =>
            setDraft(event.target.checked ? [...draft, id] : draft.filter(item => item !== id))} />
          {definition.labels.ru[id]}
        </label>)}
      </div>
      <button type="button" className="primary" disabled={!draft.length} onClick={apply}>
        {t("reading.micro.done", { selected: draft.length, total: ids.length })}
      </button>
    </dialog>
  </div>;
}
