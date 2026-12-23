// The elements of the Ukrainian letters (docs/propis2-uk.md, «Елементи»): every one is a piece of a letter's own path (variant.json,
// script.hand), so what the child trains is exactly what the letter is made of. Written by the copybook's direction of the pen.
// Run: node tools/propis2/variants/uk/build_elements.mjs → elements.json (languages.json `elementSetFile`)
import { readFileSync, writeFileSync } from "node:fs";
const here = (f) => new URL(f, import.meta.url);
const { forms } = JSON.parse(readFileSync(here("variant.json"), "utf-8")).meta.script.hand;
const K = 52 / 30; // hand unit → bank unit, as in build_variant.py: the x-height 52, the base line y = 62
const TAN = Math.tan((25 * Math.PI) / 180);
const nums = (d) => d.match(/-?\d*\.?\d+(?:e-?\d+)?/g).map(Number);
// the cubics `from`..`to` of a letter's stroke as a flat list of points
const piece = (form, stroke, from = 0, to = Infinity) => {
  const n = nums(stroke === "tail" ? forms[form].tail : forms[form].s[stroke]);
  return n.slice(from * 6, to === Infinity ? undefined : to * 6 + 2);
};
const line = (p, x, y) => { const [a, b] = p.slice(-2); return [...p, a + (x - a) / 3, b + (y - b) / 3, a + (2 * (x - a)) / 3, b + (2 * (y - b)) / 3, x, y]; };
const down = (p, y = 0) => { const [a, b] = p.slice(-2); return line(p, a - (y - b) * TAN, y); }; // straight on along the slant
const tail = (p, form) => [...p, ...piece(form, "tail").slice(2)];
const endAt = (p, x, y) => [...p.slice(0, -2), x, y];
const STEP = 19.25; // one cell of the ruling

// [id, title, points, the point that lies on a slant line of the ruling, more]
const LOW = [
  ["uk-stick", "Паличка", piece("п-пий", 0, 0, 1), [0, -30]],
  ["uk-hook-down", "Гачок унизу", piece("і-нині", 0), [0, -30]],
  ["uk-garland", "Гірлянда", endAt(piece("и-ними#1", 0, 0, 3), STEP, -30), [0, -30], { repeatContinuous: true, tileRepeat: 2 }],
  ["uk-hook-up", "Гачок угорі", down(piece("г-глина", 0, 0, 2)), [15.95, -21]],
  ["uk-arch", "Арка", piece("п-п’ять", 0, 1), [-13.99, 0]],
  ["uk-arcade", "Аркада", endAt(down(piece("п-пий", 0, 1, 3)), STEP - 13.99, 0), [-13.99, 0], { repeatContinuous: true, tileRepeat: 2 }],
  ["uk-hooks", "Гачок угорі й унизу", tail(piece("г-глина", 0), "г-глина"), [15.95, -21]],
  ["uk-rise", "Лінія вгору", piece("л-ліга", 0, 0, 2), [29.99, -30]],
  ["uk-half-oval", "Півовал", tail(piece("с-ясна", 0), "с-ясна"), [forms["с-ясна"].anchor, 0]],
  ["uk-oval", "Овал", piece("о-ноги", 0), [forms["о-ноги"].anchor, 0]],
];
const LEGS = [
  ["uk-stick-long", "Довга паличка", piece("р-бурулька", 0), [0, -30]],
  ["uk-loop-down", "Петля вниз", tail(piece("у-папуга", 0, 3), "у-папуга"), [19.25, -30]],
  ["uk-loop-up", "Петля вгору", down(piece("в-лев107", 0, 0, 3)), [-13.99, 0]],
];
const TALL = [
  ["uk-tall", "Висока паличка", down([0, -60]), [0, -60]],
  ["uk-tall-hook-up", "Висока з гачком угорі", down(piece("И", 0, 0, 2)), [-2.91, -9.35]],
  ["uk-tall-left", "Висока з гачком уліво", piece("Г", 0), [-0.9, -60.64]],
  ["uk-tall-right", "Висока з гачком управо", piece("И", 1), [38.32, -59.54]],
  ["uk-cap", "Шапочка", piece("Г", 1), [-23.92, -45.41]],
  ["uk-tall-half-oval", "Великий півовал", piece("С", 0), [forms["С"].anchor, 0]],
  ["uk-tall-oval", "Великий овал", piece("О", 0), [forms["О"].anchor, 0]],
];
const num = (v) => String(+v.toFixed(2));
const glyph = ([label, labelRu, p, at, more]) => {
  const fx = (x) => (x - p[0]) * K + 100, fy = (y) => y * K + 62;
  const q = p.map((v, i) => num(i % 2 ? fy(v) : fx(v)));
  let d = `M ${q[0]} ${q[1]}`;
  for (let i = 2; i < q.length; i += 6) d += ` C ${q.slice(i, i + 6).join(" ")}`;
  return { label, labelRu, noLiftExit: true, noOverrides: true, stemAnchor: [+num(fx(at[0])), +num(fy(at[1]))], ...more, strokes: [{ d }] };
};
const all = [...LOW, ...LEGS, ...TALL];
const ids = (list) => list.map(([id]) => id);
writeFileSync(here("elements.json"), `${JSON.stringify({
  papers: ["uk", "square", "ruled"],
  // (numbers are given once and never reused, as in tools/propis2/element_numbers.json; the English set has 101–117)
  numbers: Object.fromEntries(ids(all).map((id, i) => [id, 201 + i])),
  groups: [
    { title: "Палочки, крючки, овалы", ids: ids(LOW) },
    { title: "Длинные и петли", ids: ids(LEGS) },
    { title: "Для заглавных", ids: ids(TALL) },
  ],
  glyphs: all.map(glyph),
}, null, 1)}\n`);
console.log(`wrote ${all.length} elements → elements.json`);
