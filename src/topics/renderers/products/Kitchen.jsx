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
// food width (picture px) and, in the whole fridge, `drawer`: vegetables and berries go into the crisper
// drawers, everything else onto the shelf.
const FRIDGE_SHELF = b(3412, 945, 847, 369);
const CRISPER = b(3415, 1648, 793, 279);
const PLACES = {
  fridge: { box: b(3412, 621, 847, 1330), shelves: [
    { box: CRISPER, size: 215, floor: 30, drawer: true },
    { box: FRIDGE_SHELF, size: 215, floor: 18, drawer: false },
  ] },
  freezer: { box: b(3421, 2085, 820, 668), shelves: [{ box: b(3421, 2085, 820, 668), size: 240, floor: 40 }] },
  cupboard: { box: b(2050, 1840, 1110, 860), shelves: [{ box: b(2050, 1840, 1110, 395), size: 240, floor: 0 }] },
  // step 3, inside the fridge
  door: { box: b(4269, 725, 531, 1202), shelves: [{ box: b(4269, 1500, 531, 430), size: 190, floor: 30 }] },
  ready: { box: b(3412, 621, 847, 310), shelves: [{ box: b(3412, 621, 847, 310), size: 215, floor: 12 }] },
  raw: { box: FRIDGE_SHELF, shelves: [{ box: FRIDGE_SHELF, size: 215, floor: 18 }] },
  drawer: { box: CRISPER, shelves: [{ box: CRISPER, size: 215, floor: 30 }] },
};
// Step 4, the whole kitchen: the cupboard's upper shelf for grains and cans, the crate on its lower shelf
// for potatoes and onions, the bread box and the fruit platter on the worktop.
const WHOLE_KITCHEN = {
  cupboard: { box: b(2050, 1840, 1110, 395), shelves: [{ box: b(2050, 1840, 1110, 395), size: 240, floor: 0 }] },
  dark: { box: b(2050, 2280, 1110, 420), shelves: [{ box: b(2610, 2375, 495, 300), size: 200, floor: 70 }] },
  breadbox: { box: b(1998, 1445, 514, 263), shelves: [{ box: b(1998, 1445, 514, 263), size: 230, floor: -10 }] },
  fruitBowl: { box: b(2640, 1325, 575, 383), shelves: [{ box: b(2660, 1400, 535, 270), size: 200, floor: 40 }] },
};
// «Достань» (KitchenFetch.jsx): the foods themselves are tapped, so they are fewer and bigger.
const FETCH_KITCHEN = {
  fridge: { box: b(3412, 621, 847, 1330), shelves: [
    { box: CRISPER, size: 270, floor: 20, drawer: true },
    { box: FRIDGE_SHELF, size: 350, floor: 18, drawer: false },
  ] },
  freezer: { box: b(3421, 2085, 820, 668), shelves: [{ box: b(3421, 2085, 820, 668), size: 370, floor: 60 }] },
  cupboard: { box: b(2050, 1840, 1110, 395), shelves: [{ box: b(2050, 1840, 1110, 395), size: 350, floor: 0 }] },
  dark: { box: b(2050, 2280, 1110, 420), shelves: [{ box: b(2610, 2375, 495, 300), size: 290, floor: 40 }] },
  breadbox: { box: b(1998, 1445, 514, 263), shelves: [{ box: b(1998, 1445, 514, 263), size: 270, floor: -10 }] },
  fruitBowl: { box: b(2640, 1325, 575, 383), shelves: [{ box: b(2640, 1400, 575, 270), size: 255, floor: 40 }] },
};
const placeOf = (zone, step) => (step === "fetch" && FETCH_KITCHEN[zone]) || (step === 4 && WHOLE_KITCHEN[zone]) || PLACES[zone];
// The purchase stands on the table to the right of the bag; its word above it. What is still to unpack
// sticks out of the open bag: between the room picture and the bag's front panel (kitchen-room-bag-front).
// Bigger than life on purpose: at the scale of the room the child could not tell what it is.
const TABLE_SPOT = b(1330, 1390, 700, 700);
const IN_BAG = b(250, 740, 1130, 560);
const IN_BAG_SHOWN = 4;
const BAG = b(200, 700, 1130, 1580);
const FREEZER_CLOSED = b(3294, 1996, 1762, 1077);
// The part of the picture each step must show (the rest of the room shows around it when the screen allows).
const VIEWS = {
  room: b(0, 250, W, 2850),
  fridge: b(700, 480, W - 700, 1700),
  fetch: b(1330, 520, W - 1330, 2290),
};

const kitchenWords = {
  fridge: ["Холодильник", "Hladilnik", "Fridge"],
  freezer: ["Морозилка", "Zamrzovalnik", "Freezer"],
  cupboard: ["Шкаф", "Omara", "Cupboard"],
  dark: ["Ящик", "Zaboj", "Crate"],
  breadbox: ["Хлебница", "Krušnik", "Bread box"],
  fruitBowl: ["Ваза", "Skleda", "Bowl"],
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

function Kept({ product, topicId, raise, lean, pick, label, state, disabled }) {
  const src = useTopicFile(topicId, product.variant.image);
  if (pick) return <button type="button" className={`pk-kept-item pk-kept-item--pick${product.variant.cut ? " pk-kept-item--cut" : ""}${raise ? " pk-kept-item--raise" : ""}`}
    data-food={product.id} data-state={state} aria-label={label} disabled={disabled} onClick={() => pick(product)}>
    {src && <img src={src} alt="" draggable={false} />}</button>;
  return <span className={`pk-kept-item${product.variant.cut ? " pk-kept-item--cut" : ""}${raise ? " pk-kept-item--raise" : ""}`} style={lean === undefined ? undefined : { "--lift": [40, 0, 70, 20][lean % 4], "--tilt": `${[-5, 3, -2, 5][lean % 4]}deg` }}>
    {src && <img src={src} alt="" draggable={false} />}</span>;
}

// Where a food stands inside its place.
function shelfOf(place, product) {
  return place.shelves.find(shelf => shelf.drawer === undefined || shelf.drawer === isDrawerFood(product)) ?? place.shelves[0];
}

function Place({ zone, step, items, state, choose, disabled, topicId, language, raiseId, pick, foodStates = {} }) {
  const place = placeOf(zone, step);
  const label = productsText(kitchenWords[zone], language);
  const shelves = place.shelves.map((shelf, index) =>
    <span key={index} className="pk-kept" data-kept={zone} data-drawer={shelf.drawer} style={{ ...box(shelf.box), "--size": shelf.size, "--floor": shelf.floor ?? 0 }}>
      {items.filter(({ product }) => shelfOf(place, product) === shelf).map(({ product }) =>
        <Kept key={product.id} product={product} topicId={topicId} raise={raiseId === product.id}
          pick={pick} label={productsText(product.packageName ?? product.names, language)} state={foodStates[product.id]} disabled={disabled} />)}
    </span>);
  const tag = <span className="pk-tag" style={{ left: `${(place.box.x + place.box.w / 2) / W * 100}%`, top: `${place.box.y / H * 100}%` }}>{label}</span>;
  const frame = choose
    ? <button type="button" className="pk-place" style={box(place.box)} data-zone={zone} data-state={state}
      aria-label={label} disabled={disabled} onClick={() => choose(zone)} />
    : <span className={`pk-place pk-place--${pick ? "still" : "preview"}`} data-state={state} style={box(place.box)} />;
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
 * for the freezer that means its door is closed. «Достань» (step "fetch"): `pick(product)` makes the standing foods buttons,
 * `request` is the phrase in the corner. `onBag`: a tap on the bag; `inviting`: a purchase is in the hand, the places light up.
 */
export default function Kitchen({
  scene = "kitchen", step, zones, veiled = [], stored = [], states = {}, raiseId, choose, disabled,
  topicId, language, onTable = null, word = null, done = null, hint = null, preview = false, sceneRef, inBag = [], pick, foodStates, request = null, onBag = null, inviting = false,
}) {
  const view = VIEWS[step === "fetch" ? "fetch" : scene === "fridge" ? "fridge" : "room"];
  const style = { "--vx": view.x, "--vy": view.y, "--vw": view.w, "--vh": view.h };
  return <>
    <div ref={sceneRef} className={`pk-room pk-room--${scene}${preview ? " pk-room--preview" : ""}${inviting ? " pk-room--inviting" : ""}`} style={style}>
      <div className="pk-scene">
        <Art file="kitchen-room" topicId={topicId} className="pk-art" />
        {veiled.includes("freezer") && <Art file="freezer-closed" topicId={topicId} className="pk-art-part" style={box(FREEZER_CLOSED)} />}
        <span className="pk-in-bag" style={box(IN_BAG)}>
          {inBag.slice(0, IN_BAG_SHOWN).map((product, index) => <Kept key={product.id} product={product} topicId={topicId} raise={false} lean={index} />)}
        </span>
        <Art file="bag-front" topicId={topicId} className="pk-art" />
        {onBag && <span className="pk-bag" style={box(BAG)} onClick={onBag} />}
        {zones.map(zone =>
          <Place key={zone} zone={zone} step={step} items={stored.filter(item => item.zone === zone)} state={states[zone]}
            choose={choose} disabled={disabled} topicId={topicId} language={language} raiseId={raiseId} pick={pick} foodStates={foodStates} />)}
        <div className="pk-table-spot" style={box(TABLE_SPOT)}>
          {onTable}
          {word && <div className="pk-word">{word}</div>}
          {done && <div className="pk-done">{done}</div>}
        </div>
      </div>
      {hint && <div className="pk-hint">{hint}</div>}
      {request && <div className="pk-word pk-request">{request}</div>}
    </div>
    {!preview && <Turn language={language} />}
  </>;
}
