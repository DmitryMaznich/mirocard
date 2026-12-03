import { useTopicFile } from "@/shared/hooks/useTopicFile";
import { productsText } from "./modes";
import "./kitchen.css";

// The kitchen on a landscape tablet (docs/products-design-brief.md, 9.1): the fridge takes the whole height
// on the right, the cupboard with its worktop stands on the left, and the purchase card stands on that
// worktop. Both are crops of the one kitchen picture (1400×1050) at the same scale, plinths on one line.
// Step 3 shows the inside of the fridge (fridge-shelves.webp) next to a plain table with the same worktop.
const ART = 1400;
const CROP = {
  fridge: { x0: 0, y0: 20, cw: 670, ch: 995 },
  cupboard: { x0: 670, y0: 245, cw: 730, ch: 770 },
  shelves: { x0: 170, y0: 70, cw: 1010, ch: 925 },
};
// A place in picture pixels → percents of its crop.
function place(crop, x, y, w, h, extra = {}) {
  const c = CROP[crop];
  return { crop, left: (x - c.x0) / c.cw * 100, top: (y - c.y0) / c.ch * 100, width: w / c.cw * 100, height: h / c.ch * 100, ...extra };
}
const PLACES = {
  fridge: place("fridge", 245, 94, 406, 505, { floor: 33, keptWidth: 17 }),
  freezer: place("fridge", 245, 672, 406, 268),
  cupboard: place("cupboard", 749, 504, 525, 431, { keptWidth: 17 }),
  door: place("shelves", 217, 126, 252, 798, { floor: 4, keptWidth: 70 }),
  ready: place("shelves", 497, 157, 672, 231),
  raw: place("shelves", 497, 420, 672, 231),
  drawer: place("shelves", 497, 682, 672, 231),
};
// Step 4, the whole kitchen: the cupboard's top shelf is for grains and cans, a crate stands on its bottom
// shelf (potatoes, onions); bread box and fruit bowl stand at the two ends of the worktop (its line is 29 %
// from the top of the cupboard crop).
const WHOLE_KITCHEN = {
  cupboard: place("cupboard", 749, 488, 525, 194, { keptWidth: 17 }),
  dark: place("cupboard", 749, 719, 525, 221, { keptWidth: 15, floor: 14 }),
  breadbox: { crop: "cupboard", left: 2, top: 9, width: 24, height: 20, floor: 4, keptWidth: 40 },
  fruitBowl: { crop: "cupboard", left: 74, top: 15, width: 24, height: 14, floor: 22, keptWidth: 30 },
};
const PROPS = [
  { file: "breadbox", left: 3.5, top: 14, width: 21 },
  { file: "fruit-bowl", left: 75.5, top: 20.5, width: 21 },
  { file: "potato-crate", left: 18.8, top: 66, width: 56 },
];
const placeOf = (zone, step) => (step === 4 && WHOLE_KITCHEN[zone]) || PLACES[zone];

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

function CropImage({ crop, src, className = "" }) {
  const c = CROP[crop];
  if (!src) return null;
  return <img className={`pk-crop-img ${className}`} src={src} alt="" draggable={false}
    style={{ width: `${ART / c.cw * 100}%`, left: `${-c.x0 / c.cw * 100}%`, top: `${-c.y0 / c.ch * 100}%` }} />;
}

function Kept({ product, topicId, raise }) {
  const src = useTopicFile(topicId, product.variant.image);
  return <span className={`pk-kept-item${raise ? " pk-kept-item--raise" : ""}`}>{src && <img src={src} alt="" draggable={false} />}</span>;
}

function Prop({ file, left, top, width, topicId }) {
  const src = useTopicFile(topicId, `media/scenes/${file}.webp`);
  return src ? <img className="pk-prop" src={src} alt="" draggable={false} style={{ left: `${left}%`, top: `${top}%`, width: `${width}%` }} /> : null;
}

function Place({ zone, step, items, state, veiled, choose, disabled, topicId, language, raiseId }) {
  const p = placeOf(zone, step);
  const label = productsText(kitchenWords[zone], language);
  const style = { "--x": `${p.left}%`, "--y": `${p.top}%`, "--w": `${p.width}%`, "--h": `${p.height}%`,
    ...(p.floor ? { "--floor": `${p.floor}%` } : {}), ...(p.keptWidth ? { "--kw": `${p.keptWidth}%` } : {}) };
  const content = <>
    <span className="pk-kept">{items.map(({ product }) =>
      <Kept key={product.id} product={product} topicId={topicId} raise={raiseId === product.id} />)}</span>
    {!veiled && <span className="pk-tag">{label}</span>}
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
 * One board of the kitchen ladder. `onTop` is what stands on the worktop (the purchase card or «Готово»),
 * `hint` the 💡 button on the wall above it. Without `choose` it is a still picture (the settings preview).
 */
export default function Kitchen({
  scene = "kitchen", step, zones, veiled = [], stored = [], states = {}, raiseId, choose, disabled,
  topicId, language, onTop = null, hint = null, preview = false, sceneRef,
}) {
  const kitchenArt = useTopicFile(topicId, "media/scenes/kitchen.webp");
  const fridgeDetail = useTopicFile(topicId, scene === "kitchen" ? "media/scenes/kitchen-fridge-detail.webp" : null);
  const shelvesArt = useTopicFile(topicId, scene === "fridge" ? "media/scenes/fridge-shelves.webp" : null);
  const tableArt = useTopicFile(topicId, scene === "fridge" ? "media/scenes/table.webp" : null);
  const places = (crop) => [...zones, ...veiled].filter(zone => placeOf(zone, step).crop === crop).map(zone =>
    <Place key={zone} zone={zone} step={step} items={stored.filter(item => item.zone === zone)} state={states[zone]}
      veiled={veiled.includes(zone)} choose={choose} disabled={disabled} topicId={topicId} language={language} raiseId={raiseId} />);
  const worktop = <>
    <div className="pk-on-top">{onTop}</div>
    {hint && <div className="pk-hint">{hint}</div>}
  </>;
  return <>
    <div ref={sceneRef} className={`pk-split pk-split--${scene}${preview ? " pk-split--preview" : ""}`}>
      {scene === "fridge"
        ? <div className="pk-table">
          {tableArt ? <img className="pk-table-art" src={tableArt} alt="" draggable={false} />
            : <><div className="pk-table-top" /><div className="pk-table-legs"><i /><i /></div></>}
          {worktop}
        </div>
        : <div className={`pk-counter${step === 4 ? " pk-counter--whole" : ""}`}>
          <div className="pk-crop pk-crop--cupboard"><CropImage crop="cupboard" src={kitchenArt} /></div>
          {step === 4 && PROPS.map(prop => <Prop key={prop.file} {...prop} topicId={topicId} />)}
          {places("cupboard")}{worktop}
        </div>}
      {scene === "fridge"
        ? <div className="pk-tall pk-tall--open"><div className="pk-crop"><CropImage crop="shelves" src={shelvesArt} /></div>{places("shelves")}</div>
        : <div className="pk-tall">
          <div className="pk-crop"><CropImage crop="fridge" src={kitchenArt} /><CropImage crop="fridge" src={fridgeDetail} className="pk-fridge-detail" /></div>
          {places("fridge")}
        </div>}
    </div>
    {!preview && <Turn language={language} />}
  </>;
}
