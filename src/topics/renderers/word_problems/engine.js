// «Задачи» (word_problems): task list. Runs from the main bundle (engineRegistry), so it knows only
// numbers and scene ids — the text and the pictures are built by the renderer (scenes.js).
// Mode type word_problem_step<N> → step N of the ladder (docs/word-problems-review.md):
// 1 the slider + the sign fills itself, 2 the slider + the sign by hand, 3 only the sign and a number
// that is not needed, 4 only the example, 5 as 4 + the word of the answer.

export const STEP_TYPES = [1, 2, 3, 4, 5].map(n => `word_problem_step${n}`);
export const stepOf = type => Number(/word_problem_step(\d)$/.exec(type ?? "")?.[1] ?? 1);

const rnd = (lo, hi, random) => lo + Math.floor(random() * (hi - lo + 1));

/* One problem within 10. a: «было», b: the change; x: an age in the extra line, never equal to a or b. */
export function makeProblem(scene, op, step, random = Math.random) {
  let a, b;
  // step 5 is about the form of the word: answers 1–4 (груша / груши) more often than 5+ (груш = the question's word)
  const smallAnswer = step === 5 && random() < 0.6;
  for (;;) {
    if (op === "+") { a = rnd(2, 7, random); b = rnd(1, Math.min(4, 10 - a), random); }
    else { a = rnd(4, 10, random); b = rnd(1, Math.min(5, a - 1), random); }
    const answer = op === "+" ? a + b : a - b;
    if (!smallAnswer || answer <= 4) break;
  }
  let x;
  do { x = rnd(5, 9, random); } while (x === a || x === b);
  return { scene, op, a, b, x, step, answer: op === "+" ? a + b : a - b };
}

export function generateTasks(mode, cards, size, params = {}, _context, _pack, random = Math.random) {
  const step = stepOf(mode.type);
  const actions = params.actions ?? mode.params?.actions?.default ?? "mixed";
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
    tasks.push({ ...makeProblem(scene, op, step, random), type: mode.type, conceptId: card.conceptId ?? card.id, cardId: card.id, index: i });
  }
  return tasks;
}
