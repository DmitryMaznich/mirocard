import { lessonText } from "./lesson.js";
// Level 5 «По разрядам», after a mistake: both numbers by places, and which
// place decides — compare from the highest place down. Colours as in «Разряды
// числа» (hundreds green, tens orange, ones blue), copied into comparison.css.
const PLACES = ["hundreds", "tens", "ones"];

export function placeHintText(a, b, task) {
  if (String(a).length !== String(b).length) {
    const [big, small] = a > b ? [a, b] : [b, a];
    return lessonText(task, "place.noHundreds", { big, small });
  }
  const width = String(a).length;
  const da = String(a).padStart(3, "0"), db = String(b).padStart(3, "0");
  const said = [];
  for (let i = 3 - width; i < 3; i++) {
    const place = lessonText(task, `place.${PLACES[i]}`);
    if (da[i] === db[i]) { said.push(lessonText(task, "place.same", { place })); continue; }
    const big = da[i] > db[i] ? a : b;
    said.push(lessonText(task, "place.different", { place, a: da[i], b: db[i], big }));
    break;
  }
  return said.join(" ");
}

export default function PlaceHint({ left, right, task }) {
  const width = Math.max(String(left).length, String(right).length);
  const places = PLACES.slice(3 - width);
  const digits = (n) => String(n).padStart(width, " ").split("");
  const da = digits(left), db = digits(right);
  const decide = places.findIndex((_, i) => da[i] !== db[i]);
  return <div className="cmp-place-hint" aria-live="polite">
    <div className="cmp-place-table" style={{ gridTemplateColumns: `auto repeat(${places.length}, auto)` }}>
      <span />
      {places.map((p, i) => <span key={p} className={`cmp-place-head cmp-place-head--${p}${i === decide ? " cmp-place--decide" : ""}`}>{lessonText(task, `place.${p}`)}</span>)}
      {[[left, da], [right, db]].map(([n, ds]) => [
        <span key={`${n}-n`} className="cmp-place-num">{n}</span>,
        ...places.map((p, i) => <span key={`${n}-${p}`} className={`cmp-place-digit cmp-place-digit--${p}${i === decide ? " cmp-place--decide" : ""}`}>{ds[i].trim() || "—"}</span>),
      ])}
    </div>
    <div className="cmp-place-say">{placeHintText(left, right, task)}</div>
  </div>;
}
