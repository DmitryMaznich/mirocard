import { useEffect, useRef, useState } from "react";
import Button from "@/shared/components/Button";
import Kitchen from "./Kitchen";
import { productsText } from "./modes";
import { Icon } from "./parts";

const words = {
  hint: ["Показать подсказку", "Pokaži namig", "Show a hint"],
  sound: ["Повторить просьбу", "Ponovi prošnjo", "Repeat the request"],
  finish: ["Готово", "Končano", "Done"],
};
const still = () => globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/**
 * «Достань» (docs/products-review-2026-12-28.md, stage 3): the foods stand in their places, «Достань молоко» sounds, the child
 * taps the milk. «Молоко — в холодильнике» is said while it still stands there; then it moves to the table.
 * Mistakes, no red: 1 — what was tapped is named and the request repeated; 2 — where the food stands is said and the place
 * pulses; 3 — the food lifts up. 💡 gives the last two steps, the answer then counts as assisted.
 * Without recordings (Slovenian, English) the name alone sounds and stands in the corner.
 */
export default function KitchenFetch({
  task, topicId, sessionStatus, interactionDisabled, playTopicFile, playTopicFiles, soundEnabled, stopTopicAudio, playFeedback,
  onCorrect, onMistake, onFinishWardrobe,
}) {
  const { product, language, items } = task;
  const text = key => productsText(words[key], language);
  const answered = sessionStatus === "answer_correct";
  const completed = sessionStatus === "deck_exhausted";
  const voice = product.voice?.[language];
  const prompt = voice?.request?.file ?? product.audio[language];
  const [playing, setPlaying] = useState(false);
  const [help, setHelp] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [other, setOther] = useState(null);
  const [taken, setTaken] = useState(false);
  const submitted = useRef(false);
  const scene = useRef(null);
  const token = useRef(0);
  const timers = useRef([]);
  const flight = useRef(null);

  // The kitchen stays mounted from food to food (ProductsTask): the board resets itself.
  const [board, setBoard] = useState(product.id);
  if (board !== product.id) {
    setBoard(product.id);
    setHelp(0);
    setMistakes(0);
    setOther(null);
    setTaken(false);
  }

  function request(files) {
    const mine = ++token.current;
    return Promise.resolve().then(() => files.length > 1 && playTopicFiles ? playTopicFiles(topicId, files) : playTopicFile(topicId, files.at(-1)))
      .catch(() => false).then(played => {
        if (mine === token.current) setPlaying(false);
        return mine === token.current ? Boolean(played) : null;
      });
  }
  function play(...files) {
    if (!soundEnabled) return Promise.resolve(false);
    setPlaying(true);
    return request(files);
  }

  useEffect(() => {
    if (soundEnabled && !completed) request([prompt]);
    return () => { token.current += 1; stopTopicAudio(); };
  }, [soundEnabled, completed, topicId, product.id, prompt, stopTopicAudio]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    submitted.current = false;
    return () => { timers.current.forEach(clearTimeout); timers.current = []; flight.current?.remove(); };
  }, [product.id]);

  const blocked = interactionDisabled || answered || completed;

  function toTable() {
    const image = scene.current?.querySelector(`[data-food="${product.id}"] img`);
    const table = scene.current?.querySelector(".pk-table-spot")?.getBoundingClientRect();
    if (!image || !table || still() || typeof image.animate !== "function") return;
    const from = image.getBoundingClientRect();
    const copy = image.cloneNode();
    Object.assign(copy.style, { position: "fixed", zIndex: 50, pointerEvents: "none", objectFit: "contain",
      left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
    document.body.append(copy);
    flight.current = copy;
    setTaken(true);
    const x = table.left + table.width / 2 - from.left - from.width / 2;
    const y = table.bottom - from.bottom;
    copy.animate([{ transform: "none" }, { transform: `translate(${x}px, ${y}px) scale(1.15)` }], { duration: 520, easing: "ease-in-out", fill: "forwards" });
  }

  function pick(food) {
    if (blocked || submitted.current) return;
    if (food.id !== product.id) {
      const count = mistakes + 1;
      setMistakes(count);
      setOther(food.id);
      timers.current.push(setTimeout(() => setOther(null), 900));
      onMistake(product.id, product.id);
      // Nothing to hear (sound off): the place already pulses after the first mistake.
      setHelp(level => Math.max(level, Math.min(soundEnabled ? count - 1 : count, 2)));
      const named = food.voice?.[language]?.name;
      if (count === 2 && voice?.where) play(voice.where.file, prompt);
      else if (count === 1 && named) play(named, prompt);
      else play(prompt);
      return;
    }
    submitted.current = true;
    setOther(null);
    stopTopicAudio();
    const where = soundEnabled ? voice?.where : null;
    if (where) play(where.file).then(played => { if (played === false && !help) playFeedback?.("correct"); });
    else if (!help) playFeedback?.("correct");
    const said = where ? Math.round(where.seconds * 1000) : 700;
    timers.current.push(setTimeout(toTable, said + 200));
    onCorrect(product.id, product.id, { assisted: help > 0, holdMs: said + 1000 });
  }

  function giveHint() {
    const level = help + 1;
    setHelp(level);
    if (level === 1 && voice?.where) play(voice.where.file);
  }

  const hint = !completed && <button type="button" className="pk-hint-button" aria-label={text("hint")} title={text("hint")}
    data-used={help > 0} data-spent={help >= 2} disabled={blocked || help >= 2} onClick={giveHint}><Icon name="hint" /></button>;
  const phrase = answered && voice?.where ? voice.where.text : voice?.request?.text ?? productsText(product.packageName ?? product.names, language);
  const bubble = !completed && <>
    <b>{phrase}</b>
    {!answered && <button type="button" className="pk-sound" aria-label={text("sound")} title={text("sound")} data-active={playing}
      disabled={!soundEnabled || blocked} onClick={() => play(prompt)}><Icon name="sound" /></button>}
  </>;
  const done = completed && <><span className="pk-done-check"><Icon name="check" /></span><Button onClick={onFinishWardrobe}>{text("finish")}</Button></>;
  return <div className="session-body products-stage products-stage--kitchen" lang={language}>
    <Kitchen sceneRef={scene} step="fetch" zones={task.zones} veiled={task.veiled} stored={items}
      states={{ [task.zone]: answered || completed ? "correct" : help >= 1 ? "hint" : undefined }}
      raiseId={(answered || help >= 2) && !taken ? product.id : null} pick={pick} disabled={blocked}
      foodStates={{ ...(other ? { [other]: "other" } : {}), ...(taken ? { [product.id]: "taken" } : {}) }}
      topicId={topicId} language={language} hint={hint} request={bubble} done={done} />
  </div>;
}
