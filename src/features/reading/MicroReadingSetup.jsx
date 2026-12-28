import { useRef, useState } from "react";
import "./MicroReadingSetup.css";

function SetupBook() {
  return <svg aria-hidden="true" className="setup-book" width="66" height="54" viewBox="0 0 66 54" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"><path d="M33 18Q22 10 5 13V43Q21 40 33 48Q45 40 61 43V13Q44 10 33 18V48" fill="#dfefe8"/><path d="M33 9V3M21 7L18 3M45 7L48 3" stroke="#d59e48"/></svg>;
}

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
      <button type="button" className="setup-back" aria-label="Назад" onClick={onBack}>{children}</button>
      <SetupBook />
      <h1>Короткие рассказы</h1>
      <section>
        <Choice title="Вид текста" options={{ normal: "Обычный", syllables: "По слогам" }}
          value={params.textStyle} onChange={change("textStyle")} />
        <Choice title="Вопросы" options={{ find: "Поиск в тексте", find_gist: "Поиск и понимание" }}
          value={params.questionSet} onChange={change("questionSet")} />
        <button type="button" className="pick" aria-haspopup="dialog" onClick={openPicker}>
          Рассказы<span className="count">{all ? `Все ${ids.length}` : `${selected.length} из ${ids.length}`}</span>
        </button>
      </section>
      <button type="button" className="primary" onClick={onStart} disabled={disabled}>Начать занятие</button>
    </main>
    <dialog ref={picker} aria-label="Рассказы">
      <header>Рассказы<button type="button" aria-label="Закрыть" onClick={() => picker.current.close()}>×</button></header>
      <button type="button" className="bulk" onClick={() => setDraft(draft.length === ids.length ? [] : ids)}>
        {draft.length === ids.length ? "Снять все отметки" : "Выбрать все"}
      </button>
      <div className="story-list">
        {ids.map(id => <label key={id}>
          <input type="checkbox" checked={draft.includes(id)} onChange={event =>
            setDraft(event.target.checked ? [...draft, id] : draft.filter(item => item !== id))} />
          {definition.labels.ru[id]}
        </label>)}
      </div>
      <button type="button" className="primary" disabled={!draft.length} onClick={apply}>
        Готово · {draft.length} из {ids.length}
      </button>
    </dialog>
  </div>;
}

export function FormsSetup({ definitions, params, setParams, onBack, onStart, disabled, reward, children }) {
  const change = key => value => setParams(previous => ({ ...previous, [key]: value }));
  const skills = definitions.formsSkill;
  return <div className="screen micro-setup forms-setup">
    <main>
      <button type="button" className="setup-back" aria-label="Назад" onClick={onBack}>{children}</button>
      <SetupBook />
      <h1>Тренировка окончаний</h1>
      <section>
        <label className="forms-category">Что тренируем
          <select value={params.formsSkill} onChange={event => change("formsSkill")(event.target.value)}>
            {skills.values.map(id => <option key={id} value={id}>{skills.labels.ru[id]}</option>)}
          </select>
        </label>
        <Choice title="Что выбираем" options={definitions.formsAnswer.labels.ru}
          value={params.formsAnswer} onChange={change("formsAnswer")} />
      </section>
      {reward}
      <button type="button" className="primary" onClick={onStart} disabled={disabled}>Начать занятие</button>
    </main>
  </div>;
}
