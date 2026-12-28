import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import FlashcardsRenderer from "../../../src/topics/renderers/flashcards/index.jsx";
import "../../../src/styles.css";
import "./preview.css";
import { makeLesson } from "./lessons.js";

const feedback = {
  en: { correct: "Correct", retry: "Try the highlighted picture", assisted: "Found with a hint", wrong: "Look at the highlighted answer", next: "Next", restart: "Start again" },
  sl: { correct: "Pravilno", retry: "Poskusi z označeno sliko", assisted: "Najdeno z namigom", wrong: "Poglej označeni odgovor", next: "Naprej", restart: "Začni znova" },
};
const nothing = () => {};

function Exercise({ language, set, exercise }) {
  const [round, setRound] = useState(0);
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState(null);
  const { mode, tasks, instruction } = useMemo(() => makeLesson(language, set, exercise), [language, set, exercise, round]);
  const words = feedback[language];
  const canAdvance = Boolean(result && result !== "retry");
  const isLast = index === tasks.length - 1;

  function advance() {
    setResult(null);
    if (isLast) {
      setRound((previous) => previous + 1);
      setIndex(0);
    } else {
      setIndex((previous) => previous + 1);
    }
  }

  return (
    <section className="verbs-pilot__lesson" lang={language}>
      {exercise === "word" && <h2 className="session-instruction">{instruction}</h2>}
      <div className="verbs-pilot__task">
        <FlashcardsRenderer
          key={`${round}-${index}`}
          topicId="verbs_localization_pilot"
          task={tasks[index]} mode={mode}
          sessionStatus="task_active" tapToAdvance
          soundEnabled={false} playTopicFile={nothing}
          onCorrect={(_concept, _card, info) => setResult(info?.assisted ? "assisted" : "correct")}
          onIncorrect={() => setResult("wrong")}
          onStreakReset={() => setResult("retry")}
        />
      </div>
      <footer className="verbs-pilot__footer">
        <span>{index + 1} / {tasks.length}</span>
        <span role="status">{result ? words[result] : ""}</span>
        <button type="button" className="btn btn-primary" disabled={!canAdvance} onClick={advance}>
          {isLast ? words.restart : words.next}
        </button>
      </footer>
    </section>
  );
}

function Preview() {
  const [language, setLanguage] = useState(new URLSearchParams(location.search).get("lang") === "en" ? "en" : "sl");
  const [set, setSet] = useState("set1");
  const [exercise, setExercise] = useState("word");
  return (
    <main className="verbs-pilot">
      <header className="verbs-pilot__header">
        <h1>Глаголы</h1>
        <p>Пилот для читающих детей. 13 действий, без озвучки.</p>
        <div className="verbs-pilot__controls">
          <label>Язык задания
            <select value={language} onChange={(event) => setLanguage(event.target.value)}>
              <option value="sl">Slovenščina</option>
              <option value="en">English</option>
            </select>
          </label>
          <label>Набор
            <select value={set} onChange={(event) => setSet(event.target.value)}>
              <option value="set1">Набор 1 · 6 действий</option>
              <option value="set2">Набор 2 · 7 действий</option>
            </select>
          </label>
          <label>Упражнение
            <select value={exercise} onChange={(event) => setExercise(event.target.value)}>
              <option value="word">Картинка → слово</option>
              <option value="picture">Слово → картинка</option>
            </select>
          </label>
        </div>
      </header>
      <Exercise key={`${language}-${set}-${exercise}`} language={language} set={set} exercise={exercise} />
    </main>
  );
}

createRoot(document.getElementById("root")).render(<Preview />);
