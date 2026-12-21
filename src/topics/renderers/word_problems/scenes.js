// «Задачи» (word_problems): the scenes — a painted background (400×200 units) + one cut-out item
// repeated in up to 10 fixed places, and the story text for both directions.
// Design: docs/word-problems-design-brief.md §6, prototype docs/mockups/word-problems-2026-12-10/.
// The task text is lesson material (Russian), not interface text.
import { SPRITES } from "./sceneArt.js";

export const plural = (n, forms) => {
  const m = n % 10, h = n % 100;
  return m === 1 && h !== 11 ? forms[0] : m >= 2 && m <= 4 && (h < 12 || h > 14) ? forms[1] : forms[2];
};
const P = (x, forms) => `${x} ${plural(x, forms)}`;
/* «Лишнее число» (owner 2026-12-16): a thing that is there, in the same place as the story — «На столе стояли 3 чашки»,
   «Под деревом стояли 2 скамейки». Not a fact from elsewhere (age, pets at home, grandchildren: that turned the text into
   nonsense), never time. Never the same kind of thing as the counted items (no crows on the branch, no apples by the pears —
   that would be a harder distractor for a step of its own), never a word of change («ещё», «прилетели», «съела»).
   [text(x), min x, max x]: the range keeps it believable; the first fact has at least 5 numbers (2–6 and up), so a free number
   that is not a, b or the answer always exists. The verb agrees with the number, plural from 2 up as children say it («стояли 5 чашек»). */
const fact = (lead, verb, noun, lo, hi) => [x => `${lead} ${plural(x, verb)} ${P(x, noun)}.`, lo, hi];
const STOOD = ["стояла", "стояли", "стояли"], LAY = ["лежала", "лежали", "лежали"], LAY_M = ["лежал", "лежали", "лежали"];
const CUP = ["чашка", "чашки", "чашек"];

/* h: drawn height in scene units before the scene's k; shadow: [rx share of width, ry share of height, colour] */
export const ITEMS = {
  bird: { h: 30, unit: ["птичка", "птички", "птичек"] },
  pear: { h: 34, unit: ["груша", "груши", "груш"], acc: ["грушу", "груши", "груш"] },
  cube: { h: 32, unit: ["кубик", "кубика", "кубиков"], shadow: [0.62, 0.09, "rgba(70,45,20,.22)"] },
  cookie: { h: 34, unit: ["печенье", "печенья", "печений"], shadow: [0.52, 0.08, "rgba(80,60,40,.16)"] },
  duck: { h: 30, unit: ["утка", "утки", "уток"], shadow: [0.62, 0.1, "rgba(30,80,110,.20)"] },
  sticker: { h: 28, unit: ["наклейка", "наклейки", "наклеек"], acc: ["наклейку", "наклейки", "наклеек"], shadow: [0.5, 0.06, "rgba(90,70,30,.12)"] },
};
for (const [id, item] of Object.entries(ITEMS)) Object.assign(item, SPRITES[id]);

const range = (n, x0, dx) => Array.from({ length: n }, (_, i) => x0 + i * dx);
const row = (xs, y) => xs.map(x => [x, y]);
const on = (xs, f) => xs.map(x => [x, f(x)]);
const V = (n, f) => plural(n, f);
// measured on the chosen backgrounds (tools/word_problems/scenes/drafts/NOTES.md)
const branchUp = x => x < 200 ? 46 : 46 - (x - 200) * 0.045, branchLo = x => x < 120 ? 165 : 168;
const rimArc = x => 111 + 16 * Math.sqrt(Math.max(0, 1 - ((x - 199) / 138) ** 2)); // inner edge of the basket rim

/* text(a, b, op, N, A) → two lines with {a} {b} placeholders for the tappable numbers;
   extras → lines with a number that is not needed ([text(x), min, max], see fact()); q(op) → the question; lbl(op) → the row label of b. */
export const SCENES = {
  branch: {
    item: "bird", k: 1.15, bg: "bg_branch", exit: [250, -170, -12], enter: [250, -150, 0],
    slots: [...on(range(5, 60, 55), branchUp), ...on(range(5, 40, 58), branchLo)],
    extras: [fact("Во дворе", ["росло", "росли", "росли"], ["дерево", "дерева", "деревьев"], 2, 9),
      fact("Под деревом", STOOD, ["скамейка", "скамейки", "скамеек"], 2, 4), fact("Рядом", ["рос", "росли", "росли"], ["цветок", "цветка", "цветов"], 2, 6)],
    text: (a, b, op, N) => [`На ветках ${V(a, ["сидела", "сидели", "сидели"])} {a} ${N(a)}.`,
      op === "+" ? `${V(b, ["Прилетела", "Прилетели", "Прилетели"])} ещё {b} ${N(b)}.` : `${V(b, ["Улетела", "Улетели", "Улетели"])} {b} ${N(b)}.`],
    q: op => `Сколько птичек ${op === "+" ? "стало" : "осталось"} на ветках?`, lbl: op => op === "+" ? "Сколько прилетело?" : "Сколько улетело?",
    delta: { change: op => op === "+" ? "Прилетели ещё несколько птичек." : "Улетели несколько птичек.", q: op => `Сколько птичек ${op === "+" ? "прилетело" : "улетело"}?` },
    start: { first: "На ветках сидели несколько птичек.", q: "Сколько птичек сидело на ветках сначала?" },
    // «сколько всего»: the upper branch and the lower one (the first five places and the last five)
    total: { caps: [5, 5], zones: [[0, 5], [5, 10]], text: (a, b, N) => [`На верхней ветке ${V(a, ["сидела", "сидели", "сидели"])} {a} ${N(a)}.`, `На нижней ветке ${V(b, ["сидела", "сидели", "сидели"])} {b} ${N(b)}.`],
      q: "Сколько всего птичек на ветках?", lbl: ["Сколько на верхней ветке?", "Сколько на нижней ветке?"] },
  },
  basket: {
    item: "pear", k: 1.1, bg: "bg_basket", front: "bg_basket_front", exit: [0, -210, 0], enter: [0, -200, 0],
    slots: on(range(10, 75, 27.6), x => rimArc(x) + 4),
    extras: [fact("В вазе", STOOD, ["ромашка", "ромашки", "ромашек"], 2, 9),
      fact("На столе", STOOD, CUP, 2, 5), fact("Рядом с корзиной", LAY, ["салфетка", "салфетки", "салфеток"], 2, 6)],
    text: (a, b, op, N, A) => [`В корзине ${V(a, ["была", "было", "было"])} {a} ${N(a)}.`, op === "+" ? `Мама положила ещё {b} ${A(b)}.` : `Маша взяла {b} ${A(b)}.`],
    q: op => `Сколько груш ${op === "+" ? "стало" : "осталось"} в корзине?`, lbl: op => op === "+" ? "Сколько положила?" : "Сколько взяла?",
    delta: { change: op => op === "+" ? "Мама положила ещё несколько груш." : "Маша взяла несколько груш.", q: op => op === "+" ? "Сколько груш положила мама?" : "Сколько груш взяла Маша?" },
    start: { first: "В корзине было несколько груш.", q: "Сколько груш было в корзине сначала?" },
  },
  shelf: {
    item: "cube", k: 0.9, bg: "bg_shelf", exit: [0, -220, 0], enter: [0, -210, 0],
    slots: row(range(10, 48, 34), 147),
    extras: [fact("На нижней полке", STOOD, ["книга", "книги", "книг"], 2, 9),
      fact("В комнате", ["было", "было", "было"], ["окно", "окна", "окон"], 2, 3), fact("У стены", STOOD, ["коробка", "коробки", "коробок"], 2, 5)],
    text: (a, b, op, N) => [`На полке ${V(a, ["стоял", "стояли", "стояли"])} {a} ${N(a)}.`, op === "+" ? `Миша поставил ещё {b} ${N(b)}.` : `Миша взял {b} ${N(b)}.`],
    q: op => `Сколько кубиков ${op === "+" ? "стало" : "осталось"} на полке?`, lbl: op => op === "+" ? "Сколько поставил?" : "Сколько взял?",
    delta: { change: op => op === "+" ? "Миша поставил ещё несколько кубиков." : "Миша взял несколько кубиков.", q: op => op === "+" ? "Сколько кубиков поставил Миша?" : "Сколько кубиков взял Миша?" },
    start: { first: "На полке стояли несколько кубиков.", q: "Сколько кубиков стояло на полке сначала?" },
  },
  plate: {
    item: "cookie", k: 1, bg: "bg_plate", exit: [0, -210, 0], enter: [0, -200, 0],
    slots: [...row(range(5, 120, 40), 80), ...row(range(5, 120, 40), 114)],
    extras: [fact("На столе", STOOD, CUP, 2, 6),
      fact("Рядом с тарелкой", LAY, ["ложка", "ложки", "ложек"], 2, 6), fact("В вазе", STOOD, ["ромашка", "ромашки", "ромашек"], 2, 7)],
    text: (a, b, op, N) => [`На тарелке было {a} ${N(a)}.`, op === "+" ? `Бабушка положила ещё {b} ${N(b)}.` : `Оля съела {b} ${N(b)}.`],
    q: op => `Сколько печений ${op === "+" ? "стало" : "осталось"} на тарелке?`, lbl: op => op === "+" ? "Сколько положила?" : "Сколько съела?",
    delta: { change: op => op === "+" ? "Бабушка положила ещё несколько печений." : "Оля съела несколько печений.", q: op => op === "+" ? "Сколько печений положила бабушка?" : "Сколько печений съела Оля?" },
    start: { first: "На тарелке было несколько печений.", q: "Сколько печений было на тарелке сначала?" },
  },
  pond: {
    item: "duck", k: 1.15, bg: "bg_pond", exit: [330, 0, 0], enter: [-330, 0, 0],
    slots: [...row(range(5, 64, 68), 100), ...row(range(5, 64, 68), 162)],
    extras: [fact("Над озером", ["летала", "летали", "летали"], ["бабочка", "бабочки", "бабочек"], 2, 9),
      fact("На берегу", STOOD, ["скамейка", "скамейки", "скамеек"], 2, 4), fact("На берегу", ["сидела", "сидели", "сидели"], ["лягушка", "лягушки", "лягушек"], 2, 6)],
    text: (a, b, op, N) => [`В озере ${V(a, ["плавала", "плавали", "плавали"])} {a} ${N(a)}.`,
      op === "+" ? `${V(b, ["Приплыла", "Приплыли", "Приплыли"])} ещё {b} ${N(b)}.` : `${V(b, ["Уплыла", "Уплыли", "Уплыли"])} {b} ${N(b)}.`],
    q: op => `Сколько уток ${op === "+" ? "стало" : "осталось"} в озере?`, lbl: op => op === "+" ? "Сколько приплыло?" : "Сколько уплыло?",
    delta: { change: op => op === "+" ? "Приплыли ещё несколько уток." : "Уплыли несколько уток.", q: op => `Сколько уток ${op === "+" ? "приплыло" : "уплыло"}?` },
    start: { first: "В озере плавали несколько уток.", q: "Сколько уток плавало в озере сначала?" },
    // «сколько всего»: ducks by the reeds (top left, by the shore) and in the middle of the pond (right), own places
    total: { caps: [5, 5], slots: [...row([42, 92, 142], 98), ...row([62, 112], 146), ...row([238, 290, 342], 128), ...row([262, 314], 176)], zones: [[0, 5], [5, 10]],
      text: (a, b, N) => [`С одной стороны озера ${V(a, ["плавала", "плавали", "плавали"])} {a} ${N(a)}.`, `С другой стороны озера ${V(b, ["плавала", "плавали", "плавали"])} {b} ${N(b)}.`],
      q: "Сколько всего уток в озере?", lbl: ["Сколько с одной стороны?", "Сколько с другой стороны?"] },
  },
  stickers: {
    // фон 0.8.1: Ира и Дима стоят за столом, каждый за своим ковриком (владелец 2026-12-15: без кружков-портретов);
    // коврики в сцене — x 2…188 и 212…398, y 115…182; имена — на переднем крае стола под ковриками
    item: "sticker", k: 0.95, bg: "bg_stickers", transfer: true, names: [[95, 191, "Ира"], [305, 191, "Дима"]],
    slots: [...row(range(5, 27, 34), 148), ...row(range(5, 27, 34), 177)],
    slotsR: [...row(range(5, 237, 34), 148), ...row(range(5, 237, 34), 177)],
    extras: [fact("На столе", LAY_M, ["фломастер", "фломастера", "фломастеров"], 2, 9),
      fact("Рядом", LAY, ["книга", "книги", "книг"], 2, 5), fact("На стене", ["висела", "висели", "висели"], ["картина", "картины", "картин"], 2, 4)],
    text: (a, b, op, N, A) => [`У Иры ${V(a, ["была", "было", "было"])} {a} ${N(a)}.`, op === "+" ? `Дима дал Ире ещё {b} ${A(b)}.` : `Ира дала Диме {b} ${A(b)}.`],
    q: op => `Сколько наклеек ${op === "+" ? "стало" : "осталось"} у Иры?`, lbl: op => op === "+" ? "Сколько дал Дима?" : "Сколько дала Ира?",
    delta: { change: op => op === "+" ? "Дима дал Ире ещё несколько наклеек." : "Ира дала Диме несколько наклеек.", now: op => op === "+" ? "Стало у Иры" : "Осталось у Иры", q: op => op === "+" ? "Сколько наклеек дал Дима?" : "Сколько наклеек дала Ира?" },
    start: { first: "У Иры было несколько наклеек.", q: "Сколько наклеек было у Иры сначала?" },
    // «сколько всего»: Ира's mat and Дима's mat
    total: { caps: [9, 9], zones: [[0, 10], [10, 20]], text: (a, b, N) => [`У Иры {a} ${N(a)}.`, `У Димы {b} ${N(b)}.`],
      q: "Сколько всего наклеек у Иры и Димы?", lbl: ["Сколько у Иры?", "Сколько у Димы?"] },
  },
};

export const SCENE_IDS = Object.keys(SCENES);
export const TOTAL_SCENE_IDS = SCENE_IDS.filter(id => SCENES[id].total);
export const sceneImages = () => [...new Set(Object.values(SCENES).flatMap(s => [s.bg, s.front, s.item].filter(Boolean)))]
  .map(name => `media/scenes/${name}.webp`);

/* The story as lines of parts: strings and {tok, value} for the numbers of the text; tok is the example's cell the number
   goes to — "a", "b", "ans" («как изменилось»: «стало» → "c", the cell after x) — or "x" (the extra number). */
export function storyLines({ scene, op, a, b, x, xi = 0, xpos = 0, step, extra, kind = "result" }) {
  const S = SCENES[scene], I = ITEMS[S.item];
  const N = n => plural(n, I.unit), A = n => plural(n, I.acc || I.unit);
  const split = (line, marks) => {
    const parts = [];
    let rest = line;
    for (const [mark, tok, value] of marks) {
      const i = rest.indexOf(mark);
      if (i < 0) continue;
      if (i) parts.push(rest.slice(0, i));
      parts.push({ tok, value });
      rest = rest.slice(i + mark.length);
    }
    if (rest) parts.push(rest);
    return parts;
  };
  const c = op === "+" ? a + b : a - b;
  const texts = kind === "total" ? S.total.text(a, b, N)
    : kind === "delta" ? [S.text(a, b, op, N, A)[0], S.delta.change(op),
      S.delta.now ? `${S.delta.now(op)} {c} ${N(c)}.` : `${op === "+" ? "Стало" : "Осталось"} {c} ${N(c)}.`]
    : kind === "start" ? [S.start.first, S.text(a, b, op, N, A)[1],
      S.delta.now ? `${S.delta.now(op)} {c} ${N(c)}.` : `${op === "+" ? "Стало" : "Осталось"} {c} ${N(c)}.`]
    : S.text(a, b, op, N, A);
  const lines = texts.map(line => split(line, [["{a}", "a", a], ["{b}", "b", b], ["{c}", kind === "delta" || kind === "start" ? "c" : "ans", c]]));
  // the extra line stands first or after the first line (xpos), never after the question
  if (extra ?? step >= 3) lines.splice(xpos ? 1 : 0, 0, split((S.extras[xi] ?? S.extras[0])[0](x), [[String(x), "x", x]]));
  return lines;
}

/* The question under the problem and the bubbles over the example's cells, by the kind of problem. */
export function questionOf({ scene, op, kind = "result" }) {
  const S = SCENES[scene];
  return kind === "total" ? S.total.q : kind === "delta" ? S.delta.q(op) : kind === "start" ? S.start.q : S.q(op);
}
export function bubblesOf({ scene, op, kind = "result" }) {
  const S = SCENES[scene];
  if (kind === "total") return { a: S.total.lbl[0], sign: "Какой знак?", b: S.total.lbl[1], ans: "Сколько всего?" };
  // «сколько было»: x ± b = стало, then x = стало ∓ b
  if (kind === "start") {
    const now = op === "+" ? "Сколько стало?" : "Сколько осталось?";
    return { sign: "Какой знак?", b: S.lbl(op), c: now, p: now, sign2: "Какой знак?", q: S.lbl(op), ans: "Сколько было?" };
  }
  // «как изменилось»: the equation (было ± x = стало), then x = the bigger − the smaller
  if (kind === "delta") {
    const now = op === "+" ? "Сколько стало?" : "Сколько осталось?";
    return { a: "Сколько было?", sign: "Какой знак?", c: now, p: op === "+" ? now : "Сколько было?", sign2: "Какой знак?",
      q: op === "+" ? "Сколько было?" : now, ans: S.lbl(op) };
  }
  return { a: "Сколько было?", sign: "Какой знак?", b: S.lbl(op), ans: op === "+" ? "Сколько стало?" : "Сколько осталось?" };
}
