// A hand written word by word from its own data (`script.hand`, the Ukrainian one: tools/propis2/variants/uk/build_variant.py,
// docs/propis2-uk.md). A letter has several forms — at the start, in the middle, at the end of a word, after a letter that ends at the
// top — and every pair of forms has its own ready-made join; nothing is computed here but the choice of the forms and their places.
// A run of such letters is handed to the row layout (wordEngine.js) as ONE glyph, so the spaces, the copies, the start dot and the
// wrapping are the engine's own. The other languages have no `script.hand` and never come here.
import { getPathEndpoints, samplePath, transformPathD } from "./pathGeometry.js";

const APOSTROPHE = /['’ʼ]/;
const SLANT_TAN = Math.tan((25 * Math.PI) / 180);

// [{ letter, form, last, gap }]: `last` ends a run of the pen (the end of the word, or an apostrophe after it: `gap`)
export function handForms(word, hand) {
  const letters = [];
  for (const ch of word) {
    if (APOSTROPHE.test(ch)) { if (letters.length) letters[letters.length - 1].gap = true; } else letters.push({ letter: ch, gap: false });
  }
  letters.forEach((it, i) => {
    const prev = letters[i - 1], next = letters[i + 1];
    const first = !prev || prev.gap;
    const last = !next || it.gap;
    const low = !last && hand.lowEntry.includes(next.letter);
    const [start, middle, end] = hand.set[it.letter];
    let form = first && !last ? start : last ? end ?? (first ? start : middle) : middle;
    if (low && hand.bottom[it.letter]) form = it.letter === "в" && !first ? "в*" : hand.bottom[it.letter];
    if (!first && prev.top) form = form === "о-гол" && low ? "о*" : hand.afterTop[it.letter] ?? form;
    if (it.letter === "б" && prev && "іо".includes(prev.letter)) form = "б-101";
    Object.assign(it, { form, last, top: !last && Boolean(hand.forms[form].top) });
  });
  return letters;
}

const dotAt = (x, y) => ({ d: `M ${x - 0.2} ${y} L ${x + 0.2} ${y}`, dot: true });

// { strokes: [{ d, continuous?, dot? }], stems: [x on the baseline] } in the hand's units: baseline y = 0, x-height -hand.xHeight.
// The dots of і ї and the breve of й are written after the word.
export function handWord(word, hand) {
  const strokes = [], late = [], stems = [];
  const put = (d, x) => {
    const moved = transformPathD(d, { translateX: x });
    const prev = strokes.at(-1);
    const from = prev && getPathEndpoints(prev.d).end, to = getPathEndpoints(moved).start;
    strokes.push({ d: moved, ...(from && Math.hypot(to[0] - from[0], to[1] - from[1]) < 0.6 ? { continuous: true } : {}) });
  };
  const letters = handForms(word, hand);
  let x = 0;
  letters.forEach((it, i) => {
    const g = hand.forms[it.form];
    for (const d of g.s) put(d, x);
    if (it.last && g.tail) put(g.tail, x);
    for (const d of g.late ?? []) late.push({ d: transformPathD(d, { translateX: x }) });
    for (const [dx, y] of g.dots ?? []) late.push(dotAt(dx + x, y));
    for (const s of g.stems) stems.push(s + x);
    const next = letters[i + 1];
    if (!next) return;
    if (it.last) {
      // the apostrophe: the pen lifted, a comma under the upper line, the next letter half a cell further
      const q = x + g.right + (it.letter === "б" ? 22 : 12);
      strokes.push({ d: `M ${q} -31 C ${q + 4.5} -31 ${q + 5.5} -24.5 ${q - 2.5} -21` }, dotAt(q, -31));
      x = q + 9 - hand.forms[next.form].left;
      return;
    }
    const [step, d] = hand.joins[`${it.form}>${next.form}`];
    put(d, x);
    x += step;
  });
  return { strokes: [...strokes, ...late], stems };
}

// How far right of x = 0 the slant lines stand (on the baseline) when most stems of the word lie on them. The middle stem of ж stands
// between two lines in the copybook too, so the lines go by the majority, not by the average.
export function slantPhase(stems, step) {
  const off = (x, f) => Math.abs(((((x - f + step / 2) % step) + step) % step) - step / 2);
  let best = 0, bestScore = -1;
  for (let i = 0; i < 200; i += 1) {
    const f = (i * step) / 200;
    const score = stems.reduce((n, x) => n + Math.max(0, 4 - off(x, f)), 0);
    if (score > bestScore + 1e-9) { best = f; bestScore = score; }
  }
  return best;
}

// a capital only ever STARTS a run: written after another letter (МАМА) it stands apart, there are no joins into it
const isCapital = (label) => label !== label.toLowerCase();
const isHandLetter = (label, hand) => Object.hasOwn(hand.set, label);

// The labels of a token with every run of hand letters (an apostrophe between two of them included) as one label; a capital starts a new one.
export function handRuns(labels, hand) {
  const out = [];
  let run = null;
  labels.forEach((label, i) => {
    const inside = isHandLetter(label, hand) || (run !== null && APOSTROPHE.test(label) && i + 1 < labels.length && isHandLetter(labels[i + 1], hand));
    if (!inside) { run = null; out.push(label); return; }
    if (run === null || isCapital(label)) { run = out.length; out.push(label); } else out[run] += label;
  });
  return out;
}

// The run as a glyph for the row layout. `place`: { zone: the x-height of a row at scale 1, baseline: its y }
const GLYPHS = new WeakMap(); // hand -> Map(run -> glyph)
export function handGlyph(run, hand, place) {
  if (!isHandLetter([...run][0], hand)) return null;
  let byRun = GLYPHS.get(hand);
  if (!byRun) { byRun = new Map(); GLYPHS.set(hand, byRun); }
  if (!byRun.has(run)) {
    const { strokes, stems } = handWord(run, hand);
    const at = (test) => strokes.flatMap((s, i) => (test(s) ? [i] : []));
    byRun.set(run, {
      label: run, kind: "letter", strokes: strokes.map((s) => ({ d: s.d })),
      continuousStrokes: at((s) => s.continuous), dotStrokes: at((s) => s.dot), dotWidth: 2.8,
      local: (scale) => {
        const k = (place.zone * scale) / hand.xHeight;
        const placed = strokes.map((s) => ({ d: transformPathD(s.d, { scaleX: k, scaleY: k, translateY: place.baseline }) }));
        const ends = placed.map((s) => getPathEndpoints(s.d));
        const xs = placed.flatMap((s) => samplePath(s.d).map((q) => q[0]));
        const start = ends[0].start;
        const exitStrokeIndex = strokes.findLastIndex((s) => !s.dot);
        // the slant line the start is put on the grid by, at the start's own height (wordEngine.js `stemDx`)
        const line = (stems.length ? slantPhase(stems, hand.slantStep) * k : start[0]) + (stems.length ? (place.baseline - start[1]) * SLANT_TAN : 0);
        return { strokes: placed, tail: null, start, end: ends[exitStrokeIndex].end, exitStrokeIndex, contactDx: 0, minX: Math.min(...xs), maxX: Math.max(...xs), stemDx: line - start[0] };
      },
    });
  }
  return byRun.get(run);
}
