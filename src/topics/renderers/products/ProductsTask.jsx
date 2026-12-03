import { useEffect, useRef, useState } from "react";
import { useTopicFile } from "@/shared/hooks/useTopicFile";
import { PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_SORT, PRODUCT_WORD, groups, productsText } from "./modes";
import { storageZones } from "./engine";
import "./products.css";

const words = {
  ...groups,
  milk: ["Из молока", "Iz mleka", "From milk"],
  meat: ["Из мяса", "Iz mesa", "From meat"],
  fish: ["Из рыбы", "Iz rib", "From fish"],
  fresh: ["Свежие", "Sveže", "Fresh"],
  frozen: ["Замороженные", "Zamrznjeno", "Frozen"],
  canned: ["Консервы", "Konzerve", "Canned"],
  fridge: ["Холодильник", "Hladilnik", "Fridge"],
  freezer: ["Морозилка", "Zamrzovalnik", "Freezer"],
  cupboard: ["Шкаф", "Omara", "Cupboard"],
  ready: ["Готовые продукты", "Živila za takojšnje uživanje", "Ready-to-eat foods"],
  raw: ["Нижняя полка · сырые мясо и рыба", "Spodnja polica · surovo meso in ribe", "Bottom shelf · raw meat and fish"],
  drawer: ["Ящик для овощей", "Predal za zelenjavo", "Vegetable drawer"],
  chilled: ["Хранить в холодильнике", "Hraniti v hladilniku", "Keep refrigerated"],
  rawSealed: ["Сырое · закрытый лоток", "Surovo · zaprta embalaža", "Raw · sealed tray"],
  sealed: ["Закрытая банка", "Zaprta konzerva", "Unopened can"],
  hint: ["Подсказка", "Namig", "Hint"],
  sound: ["Повторить название", "Ponovi ime", "Repeat the name"],
  done: ["Всё на местах!", "Vse je na svojem mestu!", "Everything is put away!"],
  finish: ["Завершить", "Končaj", "Finish"],
  next: ["Дальше", "Naprej", "Next"],
  prev: ["Назад", "Nazaj", "Back"],
  correct: ["Верно", "Pravilno", "Correct"],
  retry: ["Попробуй ещё раз", "Poskusi znova", "Try again"],
};

const icons = {
  sound: "M3 9h4l5-4v14l-5-4H3V9Zm13 0a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12",
  hint: "M9 18h6m-5 3h4m-2-18a6 6 0 0 0-6 6c0 3 3 4 3 6h6c0-2 3-3 3-6a6 6 0 0 0-6-6Z",
  fridge: "M6 3h12v18H6zM6 9h12m-9 3v3M9 5v1",
  freezer: "M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 4.5l3 2 3-2m-6 15 3-2 3 2",
  cupboard: "M3 4h18v17H3zM12 4v17m-3-10v3m6-3v3",
  ready: "M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0ZM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z",
  raw: "M3 12s4-6 9-6c4 0 6 4 6 4l3-3v10l-3-3s-2 4-6 4c-5 0-9-6-9-6Zm6 0h.01",
  drawer: "M20 4C8 3 4 7 4 13c0 4 3 6 6 6 7 0 10-7 10-15ZM3 21 15 10",
  next: "M4 12h15m-6-6 6 6-6 6",
  prev: "M20 12H5m6-6-6 6 6 6",
  star: "m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z",
};

function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill={name === "star" ? "currentColor" : "none"} stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function Control({ name, label, onClick, disabled, active }) {
  return <button type="button" className="products-control" aria-label={label} title={label} data-active={active}
    disabled={disabled} onClick={onClick}><Icon name={name} /></button>;
}

function ProductPhoto({ product, topicId, language, showLabel = true }) {
  const { variant } = product;
  const src = useTopicFile(topicId, variant.image);
  const position = variant.label;
  const text = productsText(product.packageName ?? product.names, language);
  return <div className="products-photo">
    {src && <img src={src} alt="" draggable={false} />}
    {src && position && showLabel && <span className="products-label" lang={language}
      style={{ "--left": `${position.x}%`, "--top": `${position.y}%`, "--width": `${position.width}%`, "--size": `${position.size}cqw`,
        "--label-ink": position.ink, "--label-paper": position.paper }} aria-hidden="true">{text}</span>}
  </div>;
}

function Kitchen({ board, zones, placed = [], opening, mark, choose, disabled, topicId, language }) {
  const preview = !choose;
  function renderZone(zone) {
    const items = placed.filter(item => item.zone === zone);
    const label = productsText(words[zone], language);
    const content = <><span className={`products-storage products-storage--${zone}`} data-open={items.length > 0 || opening === zone}>
      {items.map(({ product }) => <span className="products-kept" key={product.id}>
        <ProductPhoto product={product} topicId={topicId} language={language} showLabel={false} /></span>)}
      <span className="products-door"><Icon name={zone} /></span>
    </span><span className="products-zone-title">{label}</span></>;
    return preview
      ? <div className="products-zone" key={zone}>{content}</div>
      : <button type="button" className="products-zone" key={zone} data-zone={zone} data-mark={mark(zone)}
        aria-label={label} disabled={disabled} onClick={() => choose(zone)}>{content}</button>;
  }

  return <div className={`products-kitchen products-kitchen--${board}${preview ? " products-kitchen--preview" : ""}`}>
    {board === "storage" ? <>
      <div className="products-appliance">{renderZone("fridge")}{renderZone("freezer")}</div>
      <div className="products-cabinet">{renderZone("cupboard")}</div>
    </> : zones.map(renderZone)}
  </div>;
}

export function ProductsKitchenPreview({ board, language }) {
  const selected = board === "shelves" ? "shelves" : "storage";
  return <Kitchen board={selected} zones={storageZones[selected]} language={language} />;
}

function flyingCopy(node, left, top) {
  const copy = node.querySelector(".products-photo")?.cloneNode(true);
  if (!copy) return null;
  copy.classList.add("products-fly");
  copy.setAttribute("aria-hidden", "true");
  copy.style.left = `${left}px`;
  copy.style.top = `${top}px`;
  document.body.append(copy);
  return copy;
}

export default function ProductsTask({
  task, topicId, sessionStatus, interactionDisabled, playTopicFile, soundEnabled, stopTopicAudio,
  adultConfirmAdvance, tapToAdvance,
  onCorrect, onMistake, onAdvance, onPrevious, onFinishWardrobe,
}) {
  const { product, language, type } = task;
  const text = key => productsText(words[key], language);
  const title = productsText(product.names, language);
  const sorting = type === PRODUCT_SORT;
  const kitchen = type === PRODUCT_KITCHEN;
  const intro = type === PRODUCT_INTRO;
  const pictureChoice = type === PRODUCT_FIND;
  const answerStatus = sessionStatus === "answer_correct";
  const completed = kitchen && sessionStatus === "deck_exhausted";
  const audioFile = product.audio[language];
  const [heard, setHeard] = useState(!sorting);
  const [playing, setPlaying] = useState(false);
  const [mistake, setMistake] = useState({ count: 0, zone: null });
  const [hint, setHint] = useState(false);
  const submitted = useRef(false);
  const scene = useRef(null);
  const current = useRef(null);
  const drag = useRef(null);
  const flight = useRef(null);
  const audioRequest = useRef(0);

  useEffect(() => {
    if (!sorting || !soundEnabled) return undefined;
    const token = ++audioRequest.current;
    playTopicFile(topicId, audioFile).then(played => {
      if (played && audioRequest.current === token) setHeard(true);
    });
    return () => { audioRequest.current += 1; stopTopicAudio(); };
  }, [sorting, soundEnabled, topicId, audioFile, playTopicFile, stopTopicAudio]);

  useEffect(() => () => {
    audioRequest.current += 1;
    if (!sorting) stopTopicAudio();
    drag.current?.copy?.remove();
    flight.current?.remove();
  }, [sorting, stopTopicAudio]);

  const blocked = interactionDisabled || answerStatus || completed || (sorting && soundEnabled && !heard);
  const mark = zone => zone === task.correct && (answerStatus || completed) ? "correct"
    : zone === task.correct && hint ? "hint" : mistake.zone === zone ? "wrong" : undefined;

  function repeat() {
    const token = ++audioRequest.current;
    setPlaying(true);
    playTopicFile(topicId, audioFile).then(played => {
      if (token !== audioRequest.current) return;
      if (played) setHeard(true);
      setPlaying(false);
    });
  }

  function fly(zone, from) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const target = scene.current?.querySelector(`[data-zone="${zone}"] .products-storage`);
    const source = current.current;
    if (!target || !source) return;
    const origin = from ?? source.getBoundingClientRect();
    const destination = target.getBoundingClientRect();
    const x = origin.left + origin.width / 2;
    const y = origin.top + origin.height / 2;
    const copy = flyingCopy(source, x, y);
    if (!copy) return;
    flight.current = copy;
    copy.animate([
      { transform: "translate(-50%, -50%) scale(1.05)" },
      { transform: `translate(calc(-50% + ${destination.left + destination.width * .55 - x}px), calc(-50% + ${destination.top + destination.height * .64 - y}px)) scale(.48)`, opacity: .8 },
    ], { duration: 480, easing: "ease-in-out", fill: "forwards" }).onfinish = () => copy.remove();
  }

  function choose(zone, from) {
    if (blocked || submitted.current) return;
    if (zone !== task.correct) {
      setMistake(previous => ({ count: previous.count + 1, zone }));
      onMistake(product.id, product.id);
      return;
    }
    submitted.current = true;
    if (kitchen) fly(zone, from);
    onCorrect(product.id, product.id, sorting ? { autoAdvance: true, autoAdvanceDelayMs: 480 } : {});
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
    }
    if (!moving.copy) return;
    moving.copy.style.left = `${event.clientX}px`;
    moving.copy.style.top = `${event.clientY}px`;
  }
  function endDrag(event) {
    const moving = drag.current;
    if (moving?.id !== event.pointerId) return;
    const origin = moving.copy?.getBoundingClientRect();
    drag.current = null;
    moving.copy?.remove();
    if (!origin || event.type === "pointercancel") return;
    const zone = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-zone]");
    if (zone && scene.current?.contains(zone)) choose(zone.dataset.zone, origin);
  }

  const nameControl = type !== PRODUCT_WORD && <Control name="sound" label={text("sound")} onClick={repeat}
    active={playing || (sorting && soundEnabled && !heard)} disabled={!soundEnabled || interactionDisabled || answerStatus} />;
  const hintControl = !intro && <Control name="hint" label={text("hint")} onClick={() => setHint(true)}
    disabled={blocked || hint || mistake.count < 2} />;
  const controls = <div className="products-controls">{nameControl}{hintControl}</div>;

  if (kitchen) return <div ref={scene} className={`session-body products-stage products-stage--kitchen products-stage--${task.board}`} lang={language}>
    {completed ? <div className="products-reward"><Icon name="star" /><strong>{text("done")}</strong>
      <button className="btn btn--secondary" type="button" onClick={onFinishWardrobe}>{text("finish")}</button></div>
      : <div className="products-current" data-chosen={answerStatus}>
        <div ref={current} className="products-drag" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
          <ProductPhoto product={product} topicId={topicId} language={language} />
        </div>
        <strong>{title}</strong>{task.note && <small>{text(task.note)}</small>}{controls}
      </div>}
    <Kitchen board={task.board} zones={task.zones} placed={completed ? [...task.placed, { product, zone: task.correct }] : task.placed}
      opening={answerStatus ? task.correct : undefined} choose={choose} mark={mark} disabled={blocked} topicId={topicId} language={language} />
  </div>;

  if (intro) return <div className="session-body products-stage products-intro" lang={language}>
    <ProductPhoto product={product} topicId={topicId} language={language} />
    <strong>{title}</strong>
    <div className="products-controls">
      <Control name="prev" label={text("prev")} onClick={(event) => { stopTopicAudio(); onPrevious(event); }} />
      {nameControl}
      <Control name="next" label={text("next")} onClick={(event) => { stopTopicAudio(); onAdvance(event); }} />
    </div>
  </div>;

  const options = sorting ? task.zones.map(id => ({ id, label: text(id) }))
    : task.choices.map(card => ({ id: card.id, label: productsText(card.names, language), card }));
  return <div className={`session-body products-stage products-challenge${pictureChoice ? " products-challenge--picture" : ""}`} lang={language}>
    {pictureChoice ? <strong className="products-prompt">{title}</strong>
      : <ProductPhoto product={product} topicId={topicId} language={language} showLabel={sorting} />}
    <div className="products-options">
      <div className="products-answers">{options.map(({ id, label, card }) =>
        <button type="button" className="products-answer" data-mark={mark(id)} key={id}
          disabled={blocked} aria-label={pictureChoice ? undefined : label} onClick={() => choose(id)}>
          {pictureChoice ? <ProductPhoto product={card} topicId={topicId} language={language} /> : label}
        </button>)}</div>
      {answerStatus ? ((adultConfirmAdvance || (!sorting && tapToAdvance)) &&
        <Control name="next" label={text("next")} onClick={onAdvance} disabled={interactionDisabled} />) : controls}
      <span className="products-sr" role="status">{answerStatus ? text("correct") : mistake.count ? text("retry") : ""}</span>
    </div>
  </div>;
}
