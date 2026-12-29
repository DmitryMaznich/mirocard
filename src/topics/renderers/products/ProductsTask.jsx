import { useEffect, useRef, useState } from "react";
import Button from "@/shared/components/Button";
import { PRODUCT_FETCH, PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_NAME, PRODUCT_SORT, PRODUCT_WORD, groups, productsText } from "./modes";
import { fetchStep, fetchSteps, isDrawerFood, kitchenStep, kitchenSteps } from "./engine";
import Kitchen from "./Kitchen";
import KitchenFetch from "./KitchenFetch";
import KitchenHost from "./KitchenHost";
import ProductName from "./ProductName";
import { Icon, ProductPhoto } from "./parts";
import "./products.css";

const words = {
  ...groups,
  milk: ["Из молока", "Iz mleka", "From milk"],
  meat: ["Из мяса", "Iz mesa", "From meat"],
  fish: ["Из рыбы", "Iz rib", "From fish"],
  fresh: ["Свежие", "Sveže", "Fresh"],
  frozen: ["Замороженные", "Zamrznjeno", "Frozen"],
  canned: ["Консервы", "Konzerve", "Canned"],
  hint: ["Показать подсказку", "Pokaži namig", "Show a hint"],
  helped: ["С подсказкой", "Z namigom", "With help"],
  labelSupport: ["С опорой на подписи", "Z oporo na napise", "With name support"],
  sound: ["Повторить название", "Ponovi ime", "Repeat the name"],
  listen: ["Послушай название", "Poslušaj ime", "Listen to the name"],
  unavailable: ["Звук недоступен. Название показано как помощь.", "Zvok ni na voljo. Ime je prikazano kot pomoč.", "Audio is unavailable. The name is shown as help."],
  intro: ["Посмотри и послушай", "Poglej in poslušaj", "Look and listen"],
  find: ["Покажи продукт", "Pokaži živilo", "Find the food"],
  word: ["Выбери слово", "Izberi besedo", "Choose the word"],
  sort: ["К какой группе относится?", "V katero skupino spada?", "Which group does it belong to?"],
  pack: ["В каком виде продукт?", "V kakšni obliki je živilo?", "How is this food prepared?"],
  origin: ["Из чего сделан продукт?", "Iz česa je živilo narejeno?", "What is this food made from?"],
  finish: ["Готово", "Končano", "Done"],
  next: ["Дальше", "Naprej", "Next"],
  prev: ["Назад", "Nazaj", "Back"],
  correct: ["Верно", "Pravilno", "Correct"],
  retry: ["Посмотри ещё раз", "Poglej še enkrat", "Take another look"],
  picture: ["Картинка", "Slika", "Picture"],
};

function Control({ name, label, onClick, disabled, active, caption = false }) {
  return <button type="button" className={`products-control${caption ? " products-control--caption" : ""}`}
    aria-label={label} title={label} data-active={active} disabled={disabled} onClick={onClick}>
    <Icon name={name} />{caption && <span>{label}</span>}
  </button>;
}

export function ProductsKitchenPreview({ params, language, topicId }) {
  if (params.fetchStep) {
    const { zones, veiled } = fetchSteps[fetchStep(params)];
    return <Kitchen preview step="fetch" zones={zones} veiled={veiled} language={language} topicId={topicId} />;
  }
  const board = kitchenSteps[kitchenStep(params)];
  return <Kitchen preview step={kitchenStep(params)} scene={board.scene} zones={board.zones} veiled={board.veiled} language={language} topicId={topicId} />;
}

// The flight to the shelf takes 480 ms; then the next purchase appears.
const NEXT_OUT_MS = 650;

function flyingCopy(node, left, top) {
  const photo = node.querySelector(".products-photo");
  const copy = photo?.cloneNode(true);
  if (!copy) return null;
  const width = photo.getBoundingClientRect().width;
  if (width) copy.style.width = `${Math.min(Math.max(width * .6, 90), 140)}px`;
  copy.classList.add("products-fly");
  if (node.classList.contains("pk-on-table--cut")) copy.classList.add("products-fly--cut");
  copy.setAttribute("aria-hidden", "true");
  copy.style.left = `${left}px`;
  copy.style.top = `${top}px`;
  document.body.append(copy);
  return copy;
}

export default function ProductsTask(props) {
  const { task } = props;
  // No key per food: the kitchen stays on the screen for the whole lesson, only what changed is redrawn (owner,
  // 2026-12-28: the whole screen blinked after every food). The board resets itself when the food changes.
  if (task.type === PRODUCT_FETCH) return <KitchenHost {...props}><KitchenFetch {...props} /></KitchenHost>;
  if (task.type === PRODUCT_KITCHEN) return <KitchenHost {...props}><Exercise {...props} /></KitchenHost>;
  if (task.type === PRODUCT_NAME) return <ProductName {...props} />;
  return <Exercise {...props} />;
}

function Exercise({
  task, topicId, sessionStatus, interactionDisabled, playTopicFile, playTopicFiles, soundEnabled, stopTopicAudio, playFeedback,
  adultConfirmAdvance, tapToAdvance, onCorrect, onMistake, onAdvance, onPrevious, onFinishWardrobe,
}) {
  const { product, language, type } = task;
  const text = key => productsText(words[key], language);
  const title = productsText(product.names, language);
  const sorting = type === PRODUCT_SORT;
  const kitchen = type === PRODUCT_KITCHEN;
  const intro = type === PRODUCT_INTRO;
  const pictureChoice = type === PRODUCT_FIND;
  const listening = pictureChoice && task.cue !== "read";
  const autoplay = intro || sorting || kitchen || listening;
  const answerStatus = sessionStatus === "answer_correct";
  const completed = kitchen && sessionStatus === "deck_exhausted";
  // The kitchen has its own recordings (deck 1.4.0, Russian): «Рис. Куда?», «Рис — в шкаф», the rule of the place.
  const voice = kitchen && playTopicFiles ? product.voice?.[language] : null;
  // The question changes from food to food and stays the same while one food is being put away (deck 1.5.2; one before).
  const questions = voice?.questions ?? [voice?.question];
  const promptFiles = voice ? `${voice.name}|${questions[task.placed.length % questions.length]}` : product.audio[language];
  const [audioStatus, setAudioStatus] = useState(autoplay && soundEnabled ? "playing" : "idle");
  const [mistake, setMistake] = useState({ count: 0, zone: null });
  const [hint, setHint] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [hovering, setHovering] = useState(null);
  const [hintLevel, setHintLevel] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [returning, setReturning] = useState(false);
  // Tapped, not dragged: the purchase is «in the hand», the places invite.
  const [picked, setPicked] = useState(false);
  // The next purchase comes out of the bag while the answer for this one is still being said (`shown`), so the table is
  // never empty; taken at once, it ends the phrase and goes on with the same finger (`pointerRef`).
  const [shown, setShown] = useState(null);
  const pointerRef = useRef(null);
  const submitted = useRef(false);
  const scene = useRef(null);
  const current = useRef(null);
  const drag = useRef(null);
  const flight = useRef(null);
  const audioRequest = useRef(0);

  const [board, setBoard] = useState(product.id);
  if (kitchen && board !== product.id) {
    setBoard(product.id);
    setAudioStatus(soundEnabled ? "playing" : "idle");
    setMistake({ count: 0, zone: null });
    setAssisted(false);
    setHovering(null);
    setHintLevel(0);
    setDragging(false);
    setReturning(false);
    setPicked(false);
  }
  useEffect(() => { submitted.current = false; }, [product.id]);

  // One file or several joined with «|». Resolves to null when something newer has taken over.
  function request(files) {
    const token = ++audioRequest.current;
    return Promise.resolve().then(() => files.includes("|") ? playTopicFiles(topicId, files.split("|")) : playTopicFile(topicId, files))
      .catch(() => false).then(played => {
        if (token !== audioRequest.current) return null;
        setAudioStatus(played ? "ready" : "unavailable");
        return Boolean(played);
      });
  }

  function play(files) {
    setAudioStatus("playing");
    return request(files);
  }

  // Playback failure must never leave the answer controls locked. In a
  // listening task the visible fallback is explicitly counted as assistance.
  useEffect(() => {
    if (!autoplay || !soundEnabled || completed) return undefined;
    request(promptFiles);
    return () => { audioRequest.current += 1; stopTopicAudio(); };
  }, [autoplay, soundEnabled, completed, topicId, product.id, promptFiles, playTopicFile, playTopicFiles, stopTopicAudio]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => () => {
    audioRequest.current += 1;
    stopTopicAudio();
    drag.current?.copy?.remove();
    flight.current?.remove();
  }, [stopTopicAudio]);

  const next = kitchen && answerStatus ? task.inBag?.[0] : null;
  useEffect(() => {
    if (!next) return undefined;
    const timer = setTimeout(() => setShown(next.id), NEXT_OUT_MS);
    return () => clearTimeout(timer);
  }, [next]);
  const nextOut = Boolean(next) && shown === next.id;
  useEffect(() => {
    const pointer = pointerRef.current;
    if (!pointer) return;
    pointerRef.current = null;
    try { current.current.setPointerCapture(pointer.id); drag.current = pointer; } catch { /* already lifted */ }
  }, [product.id]);

  const blocked = interactionDisabled || answerStatus || completed;
  const fallback = listening && (!soundEnabled || audioStatus === "unavailable");
  const withHelp = Boolean(assisted || hint || hintLevel || fallback || task.labelSupport);
  // What already stands in the right place — the first step of the kitchen hint.
  const sample = kitchen ? [...(task.seed ?? []), ...task.placed].reverse()
    .find(item => item.zone === task.correct && item.product.id !== product.id) : null;
  const maxHint = sample ? 2 : 1;
  const mark = zone => zone === task.correct && (answerStatus || completed) ? "correct"
    : zone === task.correct && hint ? "hint" : mistake.zone === zone ? "wrong" : undefined;

  function repeat() {
    if (pictureChoice && !listening) setAssisted(true);
    play(promptFiles);
  }

  function fly(zone, from) {
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const shelves = [...(scene.current?.querySelectorAll(`[data-kept="${zone}"]`) ?? [])];
    const target = shelves.find(shelf => !shelf.dataset.drawer || (shelf.dataset.drawer === "true") === isDrawerFood(product)) ?? shelves[0];
    const source = current.current;
    if (!target || !source) return;
    const origin = from ?? source.getBoundingClientRect();
    const destination = target.getBoundingClientRect();
    const x = origin.left + origin.width / 2;
    const y = origin.top + origin.height / 2;
    const copy = flyingCopy(source, x, y);
    if (!copy) return;
    if (typeof copy.animate !== "function") { copy.remove(); return; }
    flight.current = copy;
    copy.animate([
      { transform: "translate(-50%, -50%) scale(1.05)" },
      { transform: `translate(calc(-50% + ${destination.left + destination.width * .5 - x}px), calc(-50% + ${destination.bottom - destination.height * .2 - y}px)) scale(.5)`, opacity: .8 },
    ], { duration: 480, easing: "ease-in-out", fill: "forwards" }).onfinish = () => copy.remove();
  }

  // A wrong place: the purchase comes back from there to the table. False when nothing moved.
  function flyBack(zone, from) {
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return false;
    const source = current.current;
    const origin = from ?? scene.current?.querySelector(`[data-zone="${zone}"]`)?.getBoundingClientRect();
    if (!source || !origin) return false;
    const x = origin.left + origin.width / 2;
    const y = origin.top + origin.height / 2;
    const table = source.getBoundingClientRect();
    flight.current?.remove();
    const copy = flyingCopy(source, x, y);
    if (!copy) return false;
    if (typeof copy.animate !== "function") { copy.remove(); return false; }
    flight.current = copy;
    setReturning(true);
    copy.animate([
      { transform: "translate(-50%, -50%) scale(.7)" },
      { transform: "translate(-50%, -50%) scale(.7)", offset: .3 },
      { transform: `translate(calc(-50% + ${table.left + table.width / 2 - x}px), calc(-50% + ${table.top + table.height / 2 - y}px)) scale(1.2)` },
    ], { duration: 750, easing: "ease-in-out", fill: "forwards" }).onfinish = () => {
      copy.remove();
      if (flight.current === copy) setReturning(false);
    };
    return true;
  }

  // Help grows with every mistake, without red. In the kitchen the first one is answered by the rule of the right place
  // («Холодное — в холодильник»); otherwise the name sounds again (not where reading is the task: there it is the answer); then, in the kitchen, the sample lifts up and the place pulses, elsewhere the answer is shown.
  function helpAfterMistake(count, zone, from) {
    const rule = count === 1 && voice?.places[task.correct]?.rule;
    if (autoplay && soundEnabled) play(rule || promptFiles);
    if (kitchen) {
      // Neither movement nor sound (both switched off): the first mistake already lifts the sample.
      const answered = flyBack(zone, from) || soundEnabled;
      setHintLevel(level => Math.max(level, Math.min(answered ? count - 1 : count, maxHint)));
    } else if (count >= 2) setHint(true);
  }

  function choose(zone, from) {
    if (blocked || submitted.current) return;
    if (zone !== task.correct) {
      setMistake(previous => ({ count: previous.count + 1, zone }));
      onMistake(product.id, product.id);
      helpAfterMistake(mistake.count + 1, zone, from);
      return;
    }
    submitted.current = true;
    setPicked(false);
    stopTopicAudio();
    if (kitchen) fly(zone, from);
    // The phrase «Рис — в шкаф» is the model to repeat, so it stands instead of the chime, after help as well.
    // holdMs: the next purchase waits for its end plus a moment to repeat it.
    const answer = soundEnabled ? voice?.places[task.correct] : null;
    if (answer) play(answer.answer).then(played => { if (played === false && !withHelp) playFeedback?.("correct"); });
    else if (!withHelp) playFeedback?.("correct");
    onCorrect(product.id, product.id, { assisted: withHelp, ...(answer ? { holdMs: Math.round(answer.seconds * 1000) + 700 } : {}), ...(sorting ? { autoAdvance: true, autoAdvanceDelayMs: 900 } : {}) });
  }

  // A tap on the purchase or on the bag: «this one, where to?» — the question again, the places light up.
  function pickUp() {
    if (blocked || submitted.current) return;
    setPicked(true);
    if (soundEnabled) play(promptFiles);
  }
  function takeNext(event) {
    if (interactionDisabled || event.button !== 0 || !event.isPrimary) return;
    pointerRef.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    onAdvance();
  }

  function startDrag(event) {
    if (blocked || event.button !== 0 || !event.isPrimary) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function moveDrag(event) {
    const moving = drag.current;
    if (moving?.id !== event.pointerId) return;
    if (!moving.copy && Math.hypot(event.clientX - moving.x, event.clientY - moving.y) > 8) {
      moving.copy = flyingCopy(event.currentTarget, event.clientX, event.clientY);
      if (moving.copy) setDragging(true);
    }
    if (!moving.copy) return;
    moving.copy.style.left = `${event.clientX}px`;
    moving.copy.style.top = `${event.clientY}px`;
    const zone = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-zone]");
    setHovering(zone && scene.current?.contains(zone) ? zone.dataset.zone : null);
  }
  function endDrag(event) {
    const moving = drag.current;
    if (moving?.id !== event.pointerId) return;
    const origin = moving.copy?.getBoundingClientRect();
    drag.current = null;
    moving.copy?.remove();
    setHovering(null);
    setDragging(false);
    if (event.type === "pointercancel") return;
    if (!origin) { pickUp(); return; }
    const zone = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-zone]");
    if (zone && scene.current?.contains(zone)) choose(zone.dataset.zone, origin);
  }

  // The kitchen: the purchase comes out of the bag onto the table, its word above it, 💡 in the corner. The
  // hint has steps — first the food already standing in the right place lifts up, then the place itself
  // pulses. After a mistake (no red) the purchase comes back to the table; see helpAfterMistake.
  function renderKitchen() {
    // A session saved before deck 1.2.0 has no seed / scene.
    const before = [...(task.seed ?? []), ...task.placed];
    const stored = answerStatus || completed ? [...before, { product, zone: task.correct }] : before;
    const pulse = hintLevel >= (sample ? 2 : 1);
    const states = Object.fromEntries(task.zones.map(zone => [zone,
      zone === task.correct && (answerStatus || completed) ? "correct"
        : hovering === zone ? "over"
          : zone === task.correct && pulse ? "hint" : undefined]));
    const hintButton = !completed && <button type="button" className="pk-hint-button" aria-label={text("hint")} title={text("hint")}
      data-used={hintLevel > 0} data-spent={hintLevel >= maxHint} disabled={blocked || hintLevel >= maxHint}
      onClick={() => { setHintLevel(level => Math.min(level + 1, maxHint)); setAssisted(true); }}>
      <Icon name="hint" /></button>;
    const onTable = !completed && (nextOut ? <div key={next.id} data-next={next.id}
      className={`pk-on-table${next.variant.cut ? " pk-on-table--cut" : ""}`} onPointerDown={takeNext}>
      <ProductPhoto product={next} topicId={topicId} language={language} />
    </div> : <div ref={current} key={product.id}
      className={`pk-on-table${product.variant.cut ? " pk-on-table--cut" : ""}${dragging || returning ? " pk-on-table--ghost" : ""}${answerStatus ? " pk-on-table--gone" : ""}${shown === product.id ? " pk-on-table--still" : ""}${picked ? " pk-on-table--picked" : ""}`}
      onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
      <ProductPhoto product={product} topicId={topicId} language={language} />
    </div>);
    const word = !completed && !answerStatus && <>
      <b>{voice?.word ?? productsText(product.packageName ?? product.names, language)}</b>
      <button type="button" className="pk-sound" aria-label={text("sound")} title={text("sound")} data-active={audioStatus === "playing"}
        disabled={!soundEnabled || blocked} onClick={repeat}><Icon name="sound" /></button>
    </>;
    const done = completed && <><span className="pk-done-check"><Icon name="check" /></span><Button onClick={onFinishWardrobe}>{text("finish")}</Button></>;
    return <div className="session-body products-stage products-stage--kitchen" lang={language}>
      <Kitchen sceneRef={scene} step={task.step} scene={task.scene ?? (task.board === "shelves" ? "fridge" : "kitchen")} zones={task.zones} veiled={task.veiled ?? []} stored={stored} states={states}
        raiseId={hintLevel >= 1 && sample && !answerStatus ? sample.product.id : null} choose={choose} disabled={blocked}
        topicId={topicId} language={language} onTable={onTable} word={word} done={done} hint={hintButton}
        inBag={(task.inBag ?? []).slice(nextOut ? 1 : 0)} onBag={completed ? null : pickUp} inviting={!blocked && (picked || dragging)} />
    </div>;
  }

  const nameControl = type !== PRODUCT_WORD && <Control name="sound" label={text("sound")} onClick={repeat}
    active={audioStatus === "playing"} disabled={!soundEnabled || blocked} />;
  const hintControl = !intro && <Control name="hint" label={text("hint")} caption onClick={() => { stopTopicAudio(); setHint(true); setAssisted(true); }}
    disabled={blocked || hint} />;
  const feedback = <div className="products-feedback" role="status" aria-live="polite" data-state={answerStatus ? "correct" : mistake.count && !hint ? "retry" : "help"}>
    {answerStatus ? <><Icon name="check" />{text("correct")}</> : hint || assisted || fallback ? text("helped") : mistake.count ? text("retry") : task.labelSupport ? text("labelSupport") : ""}
  </div>;
  const controls = <div className="products-controls">{nameControl}{hintControl}</div>;

  if (kitchen) return renderKitchen();

  if (intro) return <div className="session-body products-stage products-intro" lang={language}>
    <header className="products-instruction"><h2>{text("intro")}</h2></header>
    <div className="products-display"><ProductPhoto product={product} topicId={topicId} language={language} /><strong>{title}</strong></div>
    <div className="products-controls products-controls--navigation">
      <Control name="prev" label={text("prev")} disabled={interactionDisabled} onClick={(event) => { stopTopicAudio(); onPrevious(event); }} />
      {nameControl}
      <Control name="next" label={text("next")} disabled={interactionDisabled} onClick={(event) => { stopTopicAudio(); onAdvance(event); }} />
    </div>
  </div>;

  const options = sorting ? task.zones.map(id => ({ id, label: text(id), card: task.support ? task.examples?.[id] : null }))
    : task.choices.map(card => ({ id: card.id, label: productsText(card.names, language), card }));
  const instruction = sorting ? ["origin", "pack"].includes(task.rule) ? task.rule : "sort" : pictureChoice ? "find" : "word";
  return <div className={`session-body products-stage products-challenge${pictureChoice ? " products-challenge--picture" : ""}${sorting ? " products-challenge--sort" : ""}`} lang={language}>
    <header className="products-instruction"><h2>{text(instruction)}</h2>
      {pictureChoice && (listening && !fallback
        ? <button className="products-listen" type="button" onClick={repeat} disabled={!soundEnabled || blocked}><Icon name="sound" />{text("listen")}</button>
        : <strong className="products-prompt">{title}</strong>)}
      {fallback && <p className="products-audio-notice">{text("unavailable")}</p>}
    </header>
    <div className="products-challenge-layout">
      {!pictureChoice && <div className="products-display"><ProductPhoto product={product} topicId={topicId} language={language} showLabel={sorting} />
        {sorting && <strong>{title}</strong>}</div>}
      <div className="products-options">
        <div className="products-answers" style={{ "--choices": options.length }}>{options.map(({ id, label, card }, index) =>
          <button type="button" className="products-answer" data-mark={mark(id)} key={id}
            disabled={blocked} aria-label={pictureChoice ? `${text("picture")} ${index + 1}` : label} onClick={() => choose(id)}>
            {card && (pictureChoice || sorting) && <ProductPhoto product={card} topicId={topicId} language={language} showLabel={Boolean(pictureChoice && task.labelSupport)} />}
            {pictureChoice && task.labelSupport && <span className="products-choice-label">{label}</span>}
            {!pictureChoice && <span>{label}</span>}
            {mark(id) === "correct" && <span className="products-answer-check"><Icon name="check" /></span>}
          </button>)}</div>
        {feedback}
        {answerStatus ? ((adultConfirmAdvance || (!sorting && tapToAdvance)) &&
          <Control name="next" label={text("next")} caption onClick={onAdvance} disabled={interactionDisabled} />) : controls}
      </div>
    </div>
  </div>;
}
