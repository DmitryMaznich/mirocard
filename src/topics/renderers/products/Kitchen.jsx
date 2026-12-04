import { useTopicFile } from "@/shared/hooks/useTopicFile";
import { productsText } from "./modes";
import { isDrawerFood } from "./engine";
import "./kitchen.css";

// One picture of a whole kitchen (docs/products-design-brief.md, 10; art/kitchen-room.webp, 3:2): on the
// left a separate table with a big shopping bag, the purchase is taken out of it onto the table next to the
// bag; in the middle the cupboard with the worktop (bread box, fruit platter), on the right the open fridge.
// Step 1 lays the closed-freezer picture over the open freezer. Step 3 comes closer to the fridge.
// All geometry is in pixels of the picture as generated (5056 × 3392); the shipped file may be smaller.
const W = 5056;
const H = 3392;
const b = (x, y, w, h) => ({ x, y, w, h });
// A place: `box` is what is tapped / dropped on, `shelves` where its foods stand. A shelf: its box, the
// food width (picture px), `max` foods (two rows at most; the rest goes to the next shelf of the place, and
// what fits nowhere onto its last one) and, in the whole fridge, `drawer`: vegetables and berries go into
// the crisper drawers, everything else onto the shelves. A basket is up to 20 purchases (engine.js).
const FRIDGE_TOP = b(3412, 621, 847, 310);
const FRIDGE_SHELF = b(3412, 945, 847, 369);
const CRISPER = b(3415, 1648, 793, 279);
const CUPBOARD_TOP = b(2050, 1840, 1110, 395);
const PLACES = {
  fridge: { box: b(3412, 621, 847, 1330), shelves: [
    { box: CRISPER, size: 150, floor: 30, max: 10, drawer: true },
    { box: FRIDGE_SHELF, size: 190, floor: 18, max: 4, drawer: false },
    { box: FRIDGE_TOP, size: 190, floor: 12, max: 8, drawer: false },
  ] },
  freezer: { box: b(3421, 2085, 820, 668), shelves: [{ box: b(3421, 2085, 820, 668), size: 220, floor: 40, max: 9 }] },
  cupboard: { box: b(2050, 1840, 1110, 860), shelves: [
    { box: CUPBOARD_TOP, size: 185, floor: 0, max: 10 },
    { box: b(2050, 2280, 540, 420), size: 185, floor: 10, max: 4 },
  ] },
  // step 3, inside the fridge
  door: { box: b(4269, 725, 531, 1202), shelves: [{ box: b(4269, 1500, 531, 430), size: 170, floor: 30, max: 3 }] },
  ready: { box: FRIDGE_TOP, shelves: [{ box: FRIDGE_TOP, size: 145, floor: 12, max: 10 }] },
  raw: { box: FRIDGE_SHELF, shelves: [{ box: FRIDGE_SHELF, size: 190, floor: 18, max: 8 }] },
  drawer: { box: CRISPER, shelves: [{ box: CRISPER, size: 150, floor: 30, max: 10 }] },
};
// Step 4, the whole kitchen: the cupboard's upper shelf for grains and cans, the crate on its lower shelf
// for potatoes and onions, the bread box and the fruit platter on the worktop.
const WHOLE_KITCHEN = {
  cupboard: { box: CUPBOARD_TOP, shelves: [{ box: CUPBOARD_TOP, size: 185, floor: 0, max: 10 }] },
  dark: { box: b(2050, 2280, 1110, 420), shelves: [{ box: b(2610, 2375, 495, 300), size: 170, floor: 70, max: 6 }] },
  breadbox: { box: b(1998, 1445, 514, 263), shelves: [{ box: b(1998, 1445, 514, 263), size: 230, floor: -10, max: 2 }] },
  fruitBowl: { box: b(2620, 1440, 615, 268), shelves: [{ box: b(2620, 1420, 615, 290), size: 140, floor: 40, max: 8 }] },
};
const placeOf = (zone, step) => (step === 4 && WHOLE_KITCHEN[zone]) || PLACES[zone];
// The purchase stands on the table to the right of the bag; its word above it. What is still to unpack
// sticks out of the open bag: between the room picture and the bag's front panel (kitchen-room-bag-front).
const TABLE_SPOT = b(1405, 1520, 370, 570);
const IN_BAG = b(250, 740, 1130, 560);
const IN_BAG_SHOWN = 4;
const FREEZER_CLOSED = b(3294, 1996, 1762, 1077);
// The part of the picture each step must show (the rest of the room shows around it when the screen allows).
const VIEWS = {
  room: b(0, 250, W, 2850),
  fridge: b(700, 480, W - 700, 1700),
};

const kitchenWords = {
  fridge: ["Холодильник", "Hladilnik", "Fridge"],
  freezer: ["Морозилка", "Zamrzovalnik", "Freezer"],
  cupboard: ["Шкаф", "Omara", "Cupboard"],
  dark: ["Картофель и лук", "Krompir in čebula", "Potatoes and onions"],
  breadbox: ["Хлебница", "Krušnik", "Bread box"],
  fruitBowl: ["Фрукты", "Sadje", "Fruit"],
  door: ["Дверца", "Vrata", "Door"],
  ready: ["Готовое", "Pripravljeno", "Ready to eat"],
  raw: ["Сырое", "Surovo", "Raw"],
  drawer: ["Овощи", "Zelenjava", "Vegetables"],
  turn: ["Поверните планшет", "Obrnite tablico", "Turn the tablet"],
  turnWhy: ["Раскладка покупок — на горизонтальном экране", "Pospravljanje živil je na vodoravnem zaslonu", "Putting groceries away works with the screen sideways"],
};

const box = ({ x, y, w, h }) => ({ left: `${x / W * 100}%`, top: `${y / H * 100}%`, width: `${w / W * 100}%`, height: `${h / H * 100}%` });

function Art({ file, topicId, className, style }) {
  const src = useTopicFile(topicId, `media/scenes/${file}.webp`);
  return src ? <img className={className} src={src} alt="" draggable={false} style={style} /> : null;
}

function Kept({ product, topicId, raise, lean }) {
  const src = useTopicFile(topicId, product.variant.image);
  return <span className={`pk-kept-item${raise ? " pk-kept-item--raise" : ""}`} style={lean === undefined ? undefined : { "--lift": [40, 0, 70, 20][lean % 4], "--tilt": `${[-5, 3, -2, 5][lean % 4]}deg` }}>
    {src && <img src={src} alt="" draggable={false} />}</span>;
}

// Where a food stands inside its place.
// Which shelf each stored food stands on, in the order they were put away.
function onShelves(place, items) {
  const counts = new Map();
  return items.map(item => {
    const fits = place.shelves.filter(shelf => shelf.drawer === undefined || shelf.drawer === isDrawerFood(item.product));
    const options = fits.length ? fits : place.shelves;
    const shelf = options.find(option => (counts.get(option) ?? 0) < option.max) ?? options.at(-1);
    counts.set(shelf, (counts.get(shelf) ?? 0) + 1);
    return { ...item, shelf };
  });
}

function Place({ zone, step, items, state, choose, disabled, topicId, language, raiseId }) {
  const place = placeOf(zone, step);
  const label = productsText(kitchenWords[zone], language);
  const placed = onShelves(place, items);
  const shelves = place.shelves.map((shelf, index) =>
    <span key={index} className="pk-kept" data-kept={zone} data-drawer={shelf.drawer} style={{ ...box(shelf.box), "--size": shelf.size, "--floor": shelf.floor ?? 0 }}>
      {placed.filter(item => item.shelf === shelf).map(({ product }) =>
        <Kept key={product.id} product={product} topicId={topicId} raise={raiseId === product.id} />)}
    </span>);
  const tag = <span className="pk-tag" style={{ left: `${(place.box.x + place.box.w / 2) / W * 100}%`, top: `${place.box.y / H * 100}%` }}>{label}</span>;
  const frame = choose
    ? <button type="button" className="pk-place" style={box(place.box)} data-zone={zone} data-state={state}
      aria-label={label} disabled={disabled} onClick={() => choose(zone)} />
    : <span className="pk-place pk-place--preview" style={box(place.box)} />;
  return <>{frame}{shelves}{tag}</>;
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
 * One board of the kitchen ladder. `onTable` is the purchase standing on the table (dragged from there),
 * `word` its word and sound button above it, `done` what stands there at the end, `hint` the 💡 button.
 * Without `choose` it is a still picture (the settings preview). `veiled` places are not on the board:
 * for the freezer that means its door is closed.
 */
export default function Kitchen({
  scene = "kitchen", step, zones, veiled = [], stored = [], states = {}, raiseId, choose, disabled,
  topicId, language, onTable = null, word = null, done = null, hint = null, preview = false, sceneRef, inBag = [],
}) {
  const view = VIEWS[scene === "fridge" ? "fridge" : "room"];
  const style = { "--vx": view.x, "--vy": view.y, "--vw": view.w, "--vh": view.h };
  return <>
    <div ref={sceneRef} className={`pk-room pk-room--${scene}${preview ? " pk-room--preview" : ""}`} style={style}>
      <div className="pk-scene">
        <Art file="kitchen-room" topicId={topicId} className="pk-art" />
        {veiled.includes("freezer") && <Art file="freezer-closed" topicId={topicId} className="pk-art-part" style={box(FREEZER_CLOSED)} />}
        <span className="pk-in-bag" style={box(IN_BAG)}>
          {inBag.slice(0, IN_BAG_SHOWN).map((product, index) => <Kept key={product.id} product={product} topicId={topicId} raise={false} lean={index} />)}
        </span>
        <Art file="bag-front" topicId={topicId} className="pk-art" />
        {zones.map(zone =>
          <Place key={zone} zone={zone} step={step} items={stored.filter(item => item.zone === zone)} state={states[zone]}
            choose={choose} disabled={disabled} topicId={topicId} language={language} raiseId={raiseId} />)}
        <div className="pk-table-spot" style={box(TABLE_SPOT)}>
          {onTable}
          {word && <div className="pk-word">{word}</div>}
          {done && <div className="pk-done">{done}</div>}
        </div>
      </div>
      {hint && <div className="pk-hint">{hint}</div>}
    </div>
    {!preview && <Turn language={language} />}
  </>;
}
