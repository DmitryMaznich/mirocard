// «Задачи» (word_problems): task list. Runs from the main bundle (engineRegistry), so it knows only
// numbers and scene ids — the text and the pictures are built by the renderer (scenes.js).
import { levelFlags } from "../../../shared/utils/levelsParam.js";
import { SCENES } from "./scenes.js";

// Three kinds of problems (owner 2026-12-16), each its own mode, named by what is unknown:
//   result  «Сколько стало?»   (type word_problem_change, the first mode):  было a, изменилось на b, стало ?   a ± b = □
//   delta   «Как изменилось?»  (type word_problem_delta):  было a, изменилось на несколько, стало c       a ± □ = c
//   total   «Сколько всего?»   (type word_problem_total):  two groups a and b at once, no change            a + b = □
//   start   «Сколько было?»    (type word_problem_start):  было несколько, изменилось на b, стало c       x ± b = c
// The task carries `kind`; a, b and the sign are the same numbers for all three (c = a ± b), only the unknown moves.
// The first mode «было — изменилось — стало» (type word_problem_change). Its difficulty is the «Сложность» table
// (param `difficulty`, type "levels", deck 0.4.0): rows five / ten (one of), sign, nocircle, extra, bare, word.
// Before 0.4.0 the same was five separate params (docs/word-problems-review.md) — still read when no table:
//   support  s1 the slider + the sign fills itself, s2 the slider + the sign by hand, s3 only the sign,
//            s4 only the example, no hints;
//   actions  add / subtract / mixed;   numbers  5 / 10;   extra  a line with a number that is not needed;
//   answer   number / word (after the example, the word of the answer: груша / груши / груш).
// The old per-step types word_problem_step<N> (deck 0.2.x) still map onto these settings.

export const KINDS = { word_problem_change: "result", word_problem_delta: "delta", word_problem_total: "total", word_problem_start: "start" };
export const kindOf = type => KINDS[type] ?? "result";
export const stepOf = type => Number(/word_problem_step(\d)$/.exec(type ?? "")?.[1] ?? 1);
const pick = (params, mode, key, fallback) => params[key] ?? mode.params?.[key]?.default ?? fallback;

export function settingsOf(mode = {}, params = {}) {
  const old = /word_problem_step(\d)$/.exec(mode.type ?? "");
  if (old) { const n = Number(old[1]); return { step: Math.min(n, 4), word: n === 5, extra: n >= 3, max: 10 }; }
  const table = mode.params?.difficulty;
  if (table?.type === "levels") {
    const f = levelFlags(table, params.difficulty ?? table.default);
    return { step: f.bare ? 4 : f.nocircle ? 3 : f.sign ? 2 : 1, word: !!f.word, extra: !!f.extra, max: f.five ? 5 : 10 };
  }
  const support = String(pick(params, mode, "support", "s1"));
  return {
    step: Math.min(4, Math.max(1, Number(support.replace(/\D/g, "")) || 1)),
    word: pick(params, mode, "answer", "number") === "word",
    extra: pick(params, mode, "extra", "off") === "on",
    max: Number(pick(params, mode, "numbers", "10")) === 5 ? 5 : 10,
  };
}

const rnd = (lo, hi, random) => lo + Math.floor(random() * (hi - lo + 1));

/* One problem within 10 (or 5). a: «было» (total: the first group), b: the change (total: the second group);
   x: the extra line's number (fact xi of the scene, line position xpos), never equal to a, b or the answer.
   opts: { step 1–4, word, extra, max 5|10, kind } (a bare step number is the old call: step 5 = 4 + word). */
export function makeProblem(scene, op, opts, random = Math.random) {
  const o = typeof opts === "number" ? { step: Math.min(opts, 4), word: opts === 5, extra: opts >= 3, max: 10 } : { step: 1, word: false, extra: false, max: 10, ...opts };
  const kind = o.kind ?? "result";
  if (kind === "total") op = "+";
  let a, b;
  // the word answer is about the form of the word: answers 1–4 (груша / груши) more often than 5+ (груш = the question's word)
  const smallAnswer = o.word && o.max > 5 && random() < 0.6;
  const caps = SCENES[scene]?.total?.caps ?? [5, 5];
  for (;;) {
    if (kind === "total") { // two groups, each fits its place in the picture, the sum within the range
      a = rnd(1, Math.min(caps[0], o.max - 1), random);
      b = rnd(1, Math.min(caps[1], o.max - a), random);
    } else if (o.max === 5) {
      if (op === "+") { a = rnd(1, 4, random); b = rnd(1, 5 - a, random); }
      else { a = rnd(2, 5, random); b = rnd(1, a - 1, random); }
    } else if (op === "+") { a = rnd(2, 7, random); b = rnd(1, Math.min(4, 10 - a), random); }
    else { a = rnd(4, 10, random); b = rnd(1, Math.min(5, a - 1), random); }
    const c = op === "+" ? a + b : a - b, answer = kind === "delta" ? b : kind === "start" ? a : c;
    // two children (stickers, owner 2026-12-14): their piles are never equal — «было» Ира 2 and Дима 2 was ambiguous
    const twoEqual = SCENES[scene]?.transfer && kind !== "total" && (op === "+" ? a === b : b === a - b);
    // «как изменилось»: «осталось» is never 1 (Осталась 1 птичка / Остался 1 кубик — the verb would change with the item)
    const oneLeft = (kind === "delta" || kind === "start") && c < 2;
    if ((!smallAnswer || answer <= 4) && !twoEqual && !oneLeft) break;
  }
  // the extra number: one of the scene's facts, a number in its range that is none of a, b, the answer
  const c = op === "+" ? a + b : a - b, extras = SCENES[scene]?.extras ?? [[null, 5, 9]];
  const free = ([, lo, hi]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter(v => v !== a && v !== b && v !== c);
  let xi = Math.floor(random() * extras.length);
  if (!free(extras[xi]).length) xi = 0;
  const xs = free(extras[xi]);
  const x = xs[Math.floor(random() * xs.length)];
  const xpos = random() < 0.5 ? 0 : 1;
  return { scene, op, a, b, x, xi, xpos, kind, step: o.step, word: o.word, extra: o.extra, answer: kind === "delta" ? b : kind === "start" ? a : c };
}

export function generateTasks(mode, cards, size, params = {}, _context, _pack, random = Math.random) {
  const kind = kindOf(mode.type);
  const opts = { ...settingsOf(mode, params), kind };
  const actions = kind === "total" ? "add" : pick(params, mode, "actions", "mixed");
  // «сколько всего» only in scenes with two places for two groups (scenes.js `total`)
  const scenes = cards.map(card => card.id).filter(id => kind !== "total" || SCENES[id]?.total);
  const count = Math.max(1, Number(size) || 10);
  const tasks = [];
  let lastScene = null, lastOps = [];
  for (let i = 0; i < count; i++) {
    // never the same scene twice in a row; «вперемешку» never three of one action in a row
    const pool = scenes.length > 1 ? scenes.filter(s => s !== lastScene) : scenes;
    const scene = pool[Math.floor(random() * pool.length)];
    let op = actions === "add" ? "+" : actions === "subtract" ? "−" : random() < 0.5 ? "+" : "−";
    if (actions === "mixed" && lastOps.length === 2 && lastOps[0] === lastOps[1] && lastOps[0] === op) op = op === "+" ? "−" : "+";
    lastScene = scene; lastOps = [op, ...lastOps].slice(0, 2);
    const card = cards.find(c => c.id === scene);
    tasks.push({ ...makeProblem(scene, op, opts, random), type: mode.type, conceptId: card.conceptId ?? card.id, cardId: card.id, index: i });
  }
  return tasks;
}

/* The setup screen's preview (engineRegistry PREVIEW_REGISTRY): one fixed problem, «Маша взяла 2 груши». */
export function previewTask(mode, params = {}) {
  const o = settingsOf(mode, params), kind = kindOf(mode.type);
  if (kind === "total") { // «На верхней ветке сидели 3 птички, на нижней 2»
    const [a, b] = o.max === 5 ? [3, 2] : [4, 3];
    return { scene: "branch", op: "+", a, b, x: 6, answer: a + b, kind, step: o.step, word: o.word, extra: o.extra,
      type: mode.type, conceptId: "branch", cardId: "branch", index: 0 };
  }
  const a = o.max === 5 ? 5 : 7;
  return { scene: "basket", op: "−", a, b: 2, x: 6, answer: kind === "delta" ? 2 : kind === "start" ? a : a - 2, kind, step: o.step, word: o.word, extra: o.extra,
    type: mode.type, conceptId: "basket", cardId: "basket", index: 0 };
}
