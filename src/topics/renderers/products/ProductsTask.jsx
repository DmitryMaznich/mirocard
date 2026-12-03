import { useEffect, useRef, useState } from "react";
import { useTopicFile } from "@/shared/hooks/useTopicFile";
import Button from "@/shared/components/Button";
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
  raw: ["Сырые мясо и рыба", "Surovo meso in ribe", "Raw meat and fish"],
  drawer: ["Овощи", "Zelenjava", "Vegetables"],
  readyPlace: ["Верхняя полка", "Zgornja polica", "Top shelf"],
  rawPlace: ["Нижняя полка", "Spodnja polica", "Bottom shelf"],
  drawerPlace: ["Ящик", "Predal", "Drawer"],
  chilled: ["Охлаждённый · закрытая упаковка", "Ohlajeno · zaprta embalaža", "Chilled · unopened package"],
  rawSealed: ["Сырое · закрытый лоток", "Surovo · zaprta embalaža", "Raw · sealed tray"],
  sealed: ["Закрытая банка", "Zaprta konzerva", "Unopened can"],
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
  kitchen: ["Куда положим покупку?", "Kam pospravimo živilo?", "Where does this food go?"],
  tap: ["Нажми на место или перетащи продукт", "Tapni mesto ali povleci živilo", "Tap a place or drag the food"],
  done: ["Всё на местах!", "Vse je na svojem mestu!", "Everything is put away!"],
  transfer: ["Теперь можно разложить настоящие покупки вместе со взрослым.", "Zdaj lahko skupaj z odraslim pospravita prava živila.", "Now put real groceries away together with an adult."],
  finish: ["Завершить", "Končaj", "Finish"],
  next: ["Дальше", "Naprej", "Next"],
  prev: ["Назад", "Nazaj", "Back"],
  correct: ["Верно", "Pravilno", "Correct"],
  retry: ["Посмотри ещё раз", "Poglej še enkrat", "Take another look"],
  picture: ["Картинка", "Slika", "Picture"],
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
  check: "m5 12 4 4L19 6",
};

function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

function Control({ name, label, onClick, disabled, active, caption = false }) {
  return <button type="button" className={`products-control${caption ? " products-control--caption" : ""}`}
    aria-label={label} title={label} data-active={active} disabled={disabled} onClick={onClick}>
    <Icon name={name} />{caption && <span>{label}</span>}
  </button>;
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

function Kitchen({ board, zones, placed = [], opening, hovering, mark, choose, disabled, topicId, language }) {
  const preview = !choose;
  const sceneImage = useTopicFile(topicId, `media/scenes/${board === "shelves" ? "fridge-shelves" : "kitchen"}.webp`);
  const fridgeDetail = useTopicFile(topicId, board === "storage" ? "media/scenes/kitchen-fridge-detail.webp" : null);
  function renderZone(zone) {
    const items = placed.filter(item => item.zone === zone);
    const label = productsText(words[zone], language);
    const place = words[`${zone}Place`];
    const content = <><span className={`products-storage products-storage--${zone}`} data-open={items.length > 0 || opening === zone}>
      {items.map(({ product }) => <span className="products-kept" key={product.id}>
        <ProductPhoto product={product} topicId={topicId} language={language} showLabel={false} /></span>)}
    </span><span className="products-zone-title">{place && <small>{productsText(place, language)}</small>}{label}</span></>;
    return preview
      ? <div className="products-zone" key={zone}>{content}</div>
      : <button type="button" className="products-zone" key={zone} data-zone={zone} data-mark={mark(zone)} data-over={hovering === zone}
        aria-label={place ? `${productsText(place, language)} · ${label}` : label} disabled={disabled} onClick={() => choose(zone)}>{content}</button>;
  }
  return <div className={`products-kitchen products-kitchen--${board}${preview ? " products-kitchen--preview" : ""}`}>
    {sceneImage && <img className="products-kitchen-art" src={sceneImage} alt="" draggable={false} />}
    {fridgeDetail && <img className="products-kitchen-art products-fridge-detail" src={fridgeDetail} alt="" draggable={false} />}
    {zones.map(renderZone)}
  </div>;
}

export function ProductsKitchenPreview({ board, language, topicId }) {
  const selected = board === "shelves" ? "shelves" : "storage";
  return <Kitchen board={selected} zones={storageZones[selected]} language={language} topicId={topicId} />;
}

function ShoppingBag({ topicId, children }) {
  const src = useTopicFile(topicId, "media/scenes/shopping-bag.webp");
  return <div className="products-shopping-bag">
    {src && <img className="products-bag-art" src={src} alt="" draggable={false} />}
    {children}
    {src && <img className="products-bag-front" src={src} alt="" draggable={false} />}
  </div>;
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
  task, topicId, sessionStatus, interactionDisabled, playTopicFile, soundEnabled, stopTopicAudio, playFeedback,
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
  const audioFile = product.audio[language];
  const [audioStatus, setAudioStatus] = useState(autoplay && soundEnabled ? "playing" : "idle");
  const [mistake, setMistake] = useState({ count: 0, zone: null });
  const [hint, setHint] = useState(false);
  const [assisted, setAssisted] = useState(false);
  const [hovering, setHovering] = useState(null);
  const submitted = useRef(false);
  const scene = useRef(null);
  const current = useRef(null);
  const drag = useRef(null);
  const flight = useRef(null);
  const audioRequest = useRef(0);

  // Playback failure must never leave the answer controls locked. In a
  // listening task the visible fallback is explicitly counted as assistance.
  useEffect(() => {
    if (!autoplay || !soundEnabled || completed) return undefined;
    const token = ++audioRequest.current;
    Promise.resolve().then(() => playTopicFile(topicId, audioFile)).then(played => {
      if (audioRequest.current === token) setAudioStatus(played ? "ready" : "unavailable");
    }).catch(() => {
      if (audioRequest.current === token) setAudioStatus("unavailable");
    });
    return () => { audioRequest.current += 1; stopTopicAudio(); };
  }, [autoplay, soundEnabled, completed, topicId, audioFile, playTopicFile, stopTopicAudio]);

  useEffect(() => () => {
    audioRequest.current += 1;
    stopTopicAudio();
    drag.current?.copy?.remove();
    flight.current?.remove();
  }, [stopTopicAudio]);

  const blocked = interactionDisabled || answerStatus || completed;
  const fallback = listening && (!soundEnabled || audioStatus === "unavailable");
  const withHelp = Boolean(assisted || hint || fallback || task.labelSupport);
  const mark = zone => zone === task.correct && (answerStatus || completed) ? "correct"
    : zone === task.correct && hint ? "hint" : mistake.zone === zone ? "wrong" : undefined;

  function repeat() {
    if (pictureChoice && !listening) setAssisted(true);
    const token = ++audioRequest.current;
    setAudioStatus("playing");
    Promise.resolve().then(() => playTopicFile(topicId, audioFile)).then(played => {
      if (token === audioRequest.current) setAudioStatus(played ? "ready" : "unavailable");
    }).catch(() => {
      if (token === audioRequest.current) setAudioStatus("unavailable");
    });
  }

  function fly(zone, from) {
    if (globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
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
    stopTopicAudio();
    if (kitchen) fly(zone, from);
    if (!withHelp) playFeedback?.("correct");
    onCorrect(product.id, product.id, { assisted: withHelp, ...(sorting ? { autoAdvance: true, autoAdvanceDelayMs: 900 } : {}) });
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
    if (!origin || event.type === "pointercancel") return;
    const zone = document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-zone]");
    if (zone && scene.current?.contains(zone)) choose(zone.dataset.zone, origin);
  }

  const nameControl = type !== PRODUCT_WORD && <Control name="sound" label={text("sound")} onClick={repeat}
    active={audioStatus === "playing"} disabled={!soundEnabled || blocked} />;
  const hintControl = !intro && <Control name="hint" label={text("hint")} caption onClick={() => { stopTopicAudio(); setHint(true); setAssisted(true); }}
    disabled={blocked || hint} />;
  const feedback = <div className="products-feedback" role="status" aria-live="polite" data-state={answerStatus ? "correct" : mistake.count && !hint ? "retry" : "help"}>
    {answerStatus ? <><Icon name="check" />{text("correct")}</> : hint || assisted || fallback ? text("helped") : mistake.count ? text("retry") : task.labelSupport ? text("labelSupport") : ""}
  </div>;
  const controls = <div className="products-controls">{nameControl}{hintControl}</div>;

  if (kitchen) {
    const stored = answerStatus || completed ? [...task.placed, { product, zone: task.correct }] : task.placed;
    return <div ref={scene} className={`session-body products-stage products-stage--kitchen products-stage--${task.board}`} lang={language}>
      <header className="products-instruction"><h2>{text(completed ? "done" : "kitchen")}</h2><p>{text(completed ? "transfer" : "tap")}</p></header>
      <div className="products-kitchen-layout">
        {completed ? <div className="products-reward"><span className="products-reward-icon"><Icon name="check" /></span>
          <Button onClick={onFinishWardrobe}>{text("finish")}</Button></div>
          : <div className="products-current" data-chosen={answerStatus}>
            <ShoppingBag topicId={topicId}><div ref={current} className="products-drag" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
              <ProductPhoto product={product} topicId={topicId} language={language} />
            </div></ShoppingBag>
            <strong>{title}</strong>{task.note && <small className="products-condition">{text(task.note)}</small>}{controls}{feedback}
          </div>}
        <Kitchen board={task.board} zones={task.zones} placed={stored} hovering={hovering}
          opening={answerStatus ? task.correct : undefined} choose={choose} mark={mark} disabled={blocked} topicId={topicId} language={language} />
      </div>
    </div>;
  }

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
