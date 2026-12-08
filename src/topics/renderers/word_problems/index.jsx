import { Fragment, useEffect, useRef, useState } from "react";
import MathNumpad from "@/shared/components/math-numpad/MathNumpad.jsx";
import "./wordProblems.css";

const signKinds = new Set(["sign"]);
const signs = { add: "+", subtract: "−" };
const errors = [
  "Проверь, сколько было сначала.",
  "Посмотри, что произошло, и проверь знак.",
  "Проверь, сколько добавили или убрали.",
  "Проверь вычисление.",
];

function StoryLine({ parts, hint, clueRef }) {
  return parts.map((part, index) => typeof part === "string"
    ? <Fragment key={index}>{part}</Fragment>
    : hint === part.field
      ? <mark key={index} ref={clueRef} className="wp-clue">{part.text}</mark>
      : <Fragment key={index}>{part.text}</Fragment>);
}

function StoryScene({ illustration, solved, topicId, loadTopicFileUrl }) {
  const { images } = illustration;
  const [urls, setUrls] = useState([]);
  useEffect(() => {
    let current = true;
    const ownedUrls = [];
    Promise.all(images.map(async path => {
      const url = await loadTopicFileUrl(topicId, path);
      if (url?.startsWith("blob:")) {
        if (current) ownedUrls.push(url);
        else URL.revokeObjectURL(url);
      }
      return url;
    })).then(
      result => { if (current) setUrls(result); },
      () => { if (current) setUrls([]); },
    );
    return () => {
      current = false;
      ownedUrls.forEach(url => URL.revokeObjectURL(url));
    };
  }, [images, topicId, loadTopicFileUrl]);
  return (
    <figure className="wp-figure">
      <div className="wp-scene">
        {urls.map((url, index) => url && (
          <img key={url} src={url} alt={index === 0 ? illustration.before : illustration.after}
            hidden={index !== Number(solved)} />
        ))}
      </div>
      <figcaption>{solved ? "Стало" : "Было"}</figcaption>
    </figure>
  );
}

export default function WordProblemsRenderer({
  task, topicId, loadTopicFileUrl, sessionStatus, interactionDisabled, onCorrect, onStreakReset, onAdvance,
}) {
  const [values, setValues] = useState(["", "", "", ""]);
  const [active, setActive] = useState(0);
  const [hint, setHint] = useState(null);
  const [wrong, setWrong] = useState(-1);
  const fields = useRef([]);
  const submitted = useRef(false);
  const answerLine = useRef(null);
  const clueRef = useRef(null);
  const solved = sessionStatus === "answer_correct";
  const locked = solved || interactionDisabled;
  const exampleReady = values.slice(0, 3).every(Boolean);
  const [start, sign, change, answer] = values;
  useEffect(() => {
    if (active === 3 && exampleReady && !locked) fields.current[3]?.focus();
  }, [active, exampleReady, locked]);
  useEffect(() => {
    if (hint !== null) clueRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [hint]);
  useEffect(() => {
    if (solved) answerLine.current?.scrollIntoView?.({ block: "nearest" });
  }, [solved]);

  function focusField(index, showClue = false) {
    setActive(index);
    fields.current[index]?.focus();
    setHint(showClue ? index : null);
  }

  function writeValue(value) {
    if (locked || submitted.current || (active === 3 && !exampleReady)) return;
    const updated = [...values];
    if (active < 3 && updated[active] !== value) updated[3] = "";
    updated[active] = value;
    setValues(updated);
    setWrong(-1);
    setHint(null);
    if (active !== 3) {
      const firstEmpty = updated.slice(0, 3).indexOf("");
      const next = firstEmpty === -1 ? 3 : firstEmpty;
      // The result field becomes enabled in the same render as the last operand.
      if (next === 3 && !exampleReady) setActive(next);
      else focusField(next);
    }
  }

  function check(event) {
    event.stopPropagation();
    if (interactionDisabled) return;
    if (solved) {
      onAdvance();
      return;
    }
    if (!exampleReady || !answer || submitted.current) return;
    const expected = [String(task.a), task.operator, String(task.b), String(task.answer)];
    const incorrect = expected.findIndex((value, index) => value !== values[index]);
    if (incorrect !== -1) {
      setWrong(incorrect);
      onStreakReset(task.conceptId, task.cardId);
      focusField(incorrect);
      return;
    }
    submitted.current = true;
    setHint(null);
    onCorrect(task.conceptId, task.cardId);
  }

  function handleKey(event) {
    if (event.altKey || event.ctrlKey || event.metaKey || locked) return;
    const key = event.key === "-" ? "−" : event.key;
    if (active === 1 ? ["+", "−"].includes(key) : /^[0-9]$/.test(key)) {
      event.preventDefault();
      writeValue(key);
    }
  }

  function input(index, name, extra = {}) {
    return <input type="text" readOnly inputMode="none" aria-label={name}
      value={values[index]} disabled={locked || (index === 3 && !exampleReady)}
      aria-invalid={wrong === index} data-active={!solved && active === index}
      className="wp-field" ref={element => { fields.current[index] = element; }}
      onFocus={() => { setActive(index); setHint(null); }} {...extra} />;
  }

  return (
    <div className="wp-lesson" onKeyDown={handleKey}>
      <div className="wp-scroll">
        <div className="wp-content">
          <div className="wp-story">
            <p><StoryLine parts={task.before} hint={hint} clueRef={clueRef} /></p>
            <p><StoryLine parts={task.change} hint={hint} clueRef={clueRef} /></p>
            <StoryScene illustration={task.illustration} solved={solved} topicId={topicId} loadTopicFileUrl={loadTopicFileUrl} />
            <p className="wp-question">{task.question}</p>
          </div>
          <section className="wp-solution" aria-label="Решение">
            <h2>Решение</h2>
            {["Было", "Что сделали?", task.changeLabel].map((label, index) => (
              <div className="wp-row" key={label} data-active={!solved && active === index}>
                <button type="button" className="wp-label" disabled={locked} onClick={() => focusField(index, true)}>{label}</button>
                {input(index, label)}
              </div>
            ))}
            <div className="wp-equation" role="group" aria-label="Пример">
              <span>{start || "…"}</span><span>{sign || "…"}</span><span>{change || "…"}</span><span>=</span>
              {input(3, "Ответ", { placeholder: "?" })}
            </div>
            {solved && <p className="wp-answer" ref={answerLine}>Ответ: {task.result}</p>}
          </section>
        </div>
      </div>
      <div className="wp-controls" onClick={event => event.stopPropagation()}>
        <div className="mt-solve--phone">
          <MathNumpad entryKey={active} kind={locked ? null : active === 1 ? "sign" : "num"} kinds={signKinds}
            onDigit={writeValue} onSign={value => writeValue(signs[value])} />
        </div>
        <button type="button" className="wp-check" onClick={check} disabled={interactionDisabled || (!solved && (!exampleReady || !answer))}>
          {solved ? "Дальше" : "Проверить"}
        </button>
      </div>
      <div className="wp-status" role="status">{wrong === -1 ? "" : errors[wrong]}</div>
    </div>
  );
}
