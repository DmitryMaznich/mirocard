// «Задачи» (word_problems): task list. Runs from the main bundle (engineRegistry), so it knows only
// numbers and scene ids — the text and the pictures are built by the renderer (scenes.js).
import { levelFlags } from "../../../shared/utils/levelsParam.js";
import { SCENES } from "./scenes.js";

// One mode «было — изменилось — стало» (type word_problem_change). Its difficulty is the «Сложность» table
// (param `difficulty`, type "levels", deck 0.4.0): rows five / ten (one of), sign, nocircle, extra, bare, word.
// Before 0.4.0 the same was five separate params (docs/word-problems-review.md) — still read when no table:
//   support  s1 the slider + the sign fills itself, s2 the slider + the sign by hand, s3 only the sign,
//            s4 only the example, no hints;
//   actions  add / subtract / mixed;   numbers  5 / 10;   extra  a line with a number that is not needed;
//   answer   number / word (after the example, the word of the answer: груша / груши / груш).
// The old per-step types word_problem_step<N> (deck 0.2.x) still map onto these settings.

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

/* One problem within 10 (or 5). a: «было», b: the change; x: the extra line's number (fact xi of the scene,
   line position xpos), never equal to a, b or the answer.
   opts: { step 1–4, word, extra, max 5|10 } (a bare step number is the old call: step 5 = 4 + word). */
export function makeProblem(scene, op, opts, random = Math.random) {
  const o = typeof opts === "number" ? { step: Math.min(opts, 4), word: opts === 5, extra: opts >= 3, max: 10 } : { step: 1, word: false, extra: false, max: 10, ...opts };
  let a, b;
  // the word answer is about the form of the word: answers 1–4 (груша / груши) more often than 5+ (груш = the question's word)
  const smallAnswer = o.word && o.max > 5 && random() < 0.6;
  for (;;) {
    if (o.max === 5) {
      if (op === "+") { a = rnd(1, 4, random); b = rnd(1, 5 - a, random); }
      else { a = rnd(2, 5, random); b = rnd(1, a - 1, random); }
    } else if (op === "+") { a = rnd(2, 7, random); b = rnd(1, Math.min(4, 10 - a), random); }
    else { a = rnd(4, 10, random); b = rnd(1, Math.min(5, a - 1), random); }
    const answer = op === "+" ? a + b : a - b;
    // two children (stickers, owner 2026-12-14): their piles are never equal — «было» Ира 2 and Дима 2 was ambiguous
    const twoEqual = SCENES[scene]?.transfer && (op === "+" ? a === b : b === a - b);
    if ((!smallAnswer || answer <= 4) && !twoEqual) break;
  }
  // the extra number: one of the scene's facts, a number in its range that is none of a, b, the answer
  const answer = op === "+" ? a + b : a - b, extras = SCENES[scene]?.extras ?? [[null, 5, 9]];
  const free = ([, lo, hi]) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).filter(v => v !== a && v !== b && v !== answer);
  let xi = Math.floor(random() * extras.length);
  if (!free(extras[xi]).length) xi = 0;
  const xs = free(extras[xi]);
  const x = xs[Math.floor(random() * xs.length)];
  const xpos = random() < 0.5 ? 0 : 1;
  return { scene, op, a, b, x, xi, xpos, step: o.step, word: o.word, extra: o.extra, answer: op === "+" ? a + b : a - b };
}

export function generateTasks(mode, cards, size, params = {}, _context, _pack, random = Math.random) {
  const opts = settingsOf(mode, params);
  const actions = pick(params, mode, "actions", "mixed");
  const scenes = cards.map(card => card.id);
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
  const o = settingsOf(mode, params);
  const a = o.max === 5 ? 5 : 7;
  return { scene: "basket", op: "−", a, b: 2, x: 6, answer: a - 2, step: o.step, word: o.word, extra: o.extra,
    type: mode.type, conceptId: "basket", cardId: "basket", index: 0 };
}
