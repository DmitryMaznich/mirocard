import { useTopicFile } from "@/shared/hooks/useTopicFile";
import { productsText } from "./modes";
import "./kitchen.css";

// One kitchen room (docs/products-design-brief.md, 9.1 and 10): the kitchen picture (1400×1050, fridge
// standing right against the cupboard) is shown mirrored, so the worktop is on the left and the fridge doors
// open outwards on the right. Around it a wall and a floor, on the wall a window, on the worktop the shopping
// bag the purchases come out of. Every step is the same room; step 3 only comes closer to the fridge.
// All geometry is in picture pixels of the MIRRORED picture (x → 1400 − x − w of the file).
const W = 1400;
const H = 1050;
const mirror = (x, y, w, h, extra = {}) => ({ x: W - x - w, y, w, h, ...extra });
// Places, measured on kitchen.webp (+ the crisper-drawer overlay) and mirrored.
const PLACES = {
  fridge: mirror(245, 94, 406, 505, { floor: 33, keptWidth: 17 }),
  freezer: mirror(245, 672, 406, 268),
  cupboard: mirror(749, 504, 525, 431, { keptWidth: 17 }),
  door: mirror(40, 46, 200, 560, { floor: 6, keptWidth: 62 }),
  ready: mirror(245, 94, 406, 164, { floor: 6, keptWidth: 16 }),
  raw: mirror(245, 270, 406, 170, { floor: 6, keptWidth: 16 }),
  drawer: mirror(258, 451, 394, 152, { floor: 10, keptWidth: 16 }),
};
// Step 4, the whole kitchen: the cupboard's top shelf for grains and cans, a crate on its bottom shelf
// (potatoes, onions), bread box and fruit bowl on the worktop.
const WHOLE_KITCHEN = {
  cupboard: mirror(749, 488, 525, 194, { keptWidth: 17 }),
  dark: mirror(749, 719, 525, 221, { keptWidth: 15, floor: 14 }),
  breadbox: { x: 40, y: 300, w: 200, h: 165, floor: 6, keptWidth: 42 },
  fruitBowl: { x: 245, y: 330, w: 195, h: 135, floor: 20, keptWidth: 30 },
};
const placeOf = (zone, step) => (step === 4 && WHOLE_KITCHEN[zone]) || PLACES[zone];
// What stands in the room. The bag stands on the worktop near the fridge in every step.
const BAG = { x: 455, y: 268, w: 250, h: 194 };
const WINDOW = { x: 70, y: 18, w: 260, h: 223 };
const PROPS = [
  { file: "breadbox", x: 55, y: 330, w: 175 },
  { file: "fruit-bowl", x: 255, y: 388, w: 175 },
  { file: "potato-crate", x: 184, y: 753, w: 409 },
];
// The part of the room each step shows (picture pixels).
const VIEWS = {
  room: { x: 0, y: 0, w: W, h: H + 60 }, // 60 px more below the picture: the floor
  fridge: { x: 250, y: 0, w: W - 250, h: 730 },
};

const kitchenWords = {
  fridge: ["Холодильник", "Hladilnik", "Fridge"],
  freezer: ["Морозилка", "Zamrzovalnik", "Freezer"],
  cupboard: ["Шкаф", "Omara", "Cupboard"],
  dark: ["Картофель и лук", "Krompir in čebula", "Potatoes and onions"],
  breadbox: ["Хлебница", "Krušnik", "Bread box"],
  fruitBowl: ["Ваза для фруктов", "Skleda za sadje", "Fruit bowl"],
  door: ["Дверца", "Vrata", "Door"],
  ready: ["Готовое", "Pripravljeno", "Ready to eat"],
  raw: ["Сырое", "Surovo", "Raw"],
  drawer: ["Овощи", "Zelenjava", "Vegetables"],
  turn: ["Поверните планшет", "Obrnite tablico", "Turn the tablet"],
  turnWhy: ["Раскладка покупок — на горизонтальном экране", "Pospravljanje živil je na vodoravnem zaslonu", "Putting groceries away works with the screen sideways"],
};

const box = ({ x, y, w, h }) => ({ left: `${x / W * 100}%`, top: `${y / H * 100}%`, width: `${w / W * 100}%`, ...(h ? { height: `${h / H * 100}%` } : {}) });

function Art({ file, topicId, className, style }) {
  const src = useTopicFile(topicId, `media/scenes/${file}.webp`);
  return src ? <img className={className} src={src} alt="" draggable={false} style={style} /> : null;
}

function Kept({ product, topicId, raise }) {
  const src = useTopicFile(topicId, product.variant.image);
  return <span className={`pk-kept-item${raise ? " pk-kept-item--raise" : ""}`}>{src && <img src={src} alt="" draggable={false} />}</span>;
}

function Place({ zone, step, items, state, veiled, choose, disabled, topicId, language, raiseId }) {
  const p = placeOf(zone, step);
  const label = productsText(kitchenWords[zone], language);
  const style = { ...box(p), ...(p.floor ? { "--floor": `${p.floor}%` } : {}), ...(p.keptWidth ? { "--kw": `${p.keptWidth}%` } : {}) };
  const content = <>
    <span className="pk-kept">{items.map(({ product }) =>
      <Kept key={product.id} product={product} topicId={topicId} raise={raiseId === product.id} />)}</span>
    <span className="pk-tag">{label}</span>
  </>;
  if (veiled) return <span className="pk-place pk-place--veiled" style={style} aria-hidden="true" />;
  if (!choose) return <span className="pk-place pk-place--preview" style={style}>{content}</span>;
  return <button type="button" className="pk-place" style={style} data-zone={zone} data-state={state}
    aria-label={label} disabled={disabled} onClick={() => choose(zone)}>{content}</button>;
}

function Turn({ language }) {
  return <div className="pk-turn" role="status">
    <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="20" y="6" width="24" height="40" rx="4" /><path d="M10 40a24 24 0 0 0 26 18m0 0-6-5m6 5-5 6" />
    </svg>
    <b>{productsText(kitchenWords.turn, language)}</b><span>{productsText(kitchenWords.turnWhy, language)}</span>
  </div>;
}

/**
 * One board of the kitchen ladder. `inBag` is what sticks out of the bag (the purchase), `onBag` the label
 * on its front (word and sound), `aboveBag` what replaces them at the end, `hint` the 💡 button.
 * Without `choose` it is a still picture (the settings preview).
 */
export default function Kitchen({
  scene = "kitchen", step, zones, veiled = [], stored = [], states = {}, raiseId, choose, disabled,
  topicId, language, inBag = null, onBag = null, aboveBag = null, hint = null, preview = false, sceneRef,
}) {
  const view = VIEWS[scene === "fridge" ? "fridge" : "room"];
  const style = { "--vx": view.x, "--vy": view.y, "--vw": view.w, "--vh": view.h };
  return <>
    <div ref={sceneRef} className={`pk-room pk-room--${scene}${preview ? " pk-room--preview" : ""}`} style={style}>
      <div className="pk-floor" />
      <div className="pk-scene">
        <Art file="window" topicId={topicId} className="pk-window" style={box(WINDOW)} />
        <Art file="kitchen" topicId={topicId} className="pk-art" />
        <Art file="kitchen-fridge-detail" topicId={topicId} className="pk-art pk-fridge-detail" />
        {step === 4 && PROPS.map(prop => <Art key={prop.file} file={prop.file} topicId={topicId} className="pk-prop" style={box(prop)} />)}
        {[...zones, ...veiled].map(zone =>
          <Place key={zone} zone={zone} step={step} items={stored.filter(item => item.zone === zone)} state={states[zone]}
            veiled={veiled.includes(zone)} choose={choose} disabled={disabled} topicId={topicId} language={language} raiseId={raiseId} />)}
        <div className="pk-bag" style={box(BAG)}>
          <Art file="bag" topicId={topicId} className="pk-bag-back" />
          <div className="pk-bag-item">{inBag}</div>
          <Art file="bag-front" topicId={topicId} className="pk-bag-front" />
          {onBag && <div className="pk-bag-label">{onBag}</div>}
          {aboveBag && <div className="pk-bag-above">{aboveBag}</div>}
        </div>
      </div>
      {hint && <div className="pk-hint">{hint}</div>}
    </div>
    {!preview && <Turn language={language} />}
  </>;
}

