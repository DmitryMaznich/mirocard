// «Задачи» (word_problems): the scenes — a painted background (400×200 units) + one cut-out item
// repeated in up to 10 fixed places, and the story text for both directions.
// Design: docs/word-problems-design-brief.md §6, prototype docs/mockups/word-problems-2026-12-10/.
// The task text is lesson material (Russian), not interface text.
import { SPRITES } from "./sceneArt.js";

export const plural = (n, forms) => {
  const m = n % 10, h = n % 100;
  return m === 1 && h !== 11 ? forms[0] : m >= 2 && m <= 4 && (h < 12 || h > 14) ? forms[1] : forms[2];
};
const YEARS = ["год", "года", "лет"];
const P = (x, forms) => `${x} ${plural(x, forms)}`;
/* «Лишнее число» (owner 2026-12-15): a plain fact about a person of the story — age, who lives at home, what is in
   the school bag — never time or anything abstract; several per scene so it is not one memorised line.
   [text(x), min x, max x]: the range keeps the fact believable (2 cats, not 9). */
const age = name => [x => `${name} ${P(x, YEARS)}.`, 5, 9];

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
   extras → lines with a number that is not needed ([text(x), min, max], see age()); q(op) → the question; lbl(op) → the row label of b. */
export const SCENES = {
  branch: {
    item: "bird", k: 1.15, bg: "bg_branch", exit: [250, -170, -12], enter: [250, -150, 0],
    slots: [...on(range(5, 60, 55), branchUp), ...on(range(5, 40, 58), branchLo)],
    extras: [[x => `Мише ${P(x, YEARS)}. Он смотрит в окно.`, 5, 9], [x => `У Миши дома живут ${P(x, ["рыбка", "рыбки", "рыбок"])}.`, 2, 9], [x => `У Миши в портфеле ${P(x, ["карандаш", "карандаша", "карандашей"])}.`, 2, 10]],
    text: (a, b, op, N) => [`На ветках ${V(a, ["сидела", "сидели", "сидели"])} {a} ${N(a)}.`,
      op === "+" ? `${V(b, ["Прилетела", "Прилетели", "Прилетели"])} ещё {b} ${N(b)}.` : `${V(b, ["Улетела", "Улетели", "Улетели"])} {b} ${N(b)}.`],
    q: op => `Сколько птичек ${op === "+" ? "стало" : "осталось"} на ветках?`, lbl: op => op === "+" ? "Сколько прилетело?" : "Сколько улетело?",
  },
  basket: {
    item: "pear", k: 1.1, bg: "bg_basket", front: "bg_basket_front", exit: [0, -210, 0], enter: [0, -200, 0],
    slots: on(range(10, 75, 27.6), x => rimArc(x) + 4),
    extras: [age("Маше"), [x => `У Маши дома живут ${P(x, ["кошка", "кошки", "кошек"])}.`, 2, 4], [x => `У Маши есть ${P(x, ["кукла", "куклы", "кукол"])}.`, 2, 6]],
    text: (a, b, op, N, A) => [`В корзине ${V(a, ["была", "было", "было"])} {a} ${N(a)}.`, op === "+" ? `Мама положила ещё {b} ${A(b)}.` : `Маша взяла {b} ${A(b)}.`],
    q: op => `Сколько груш ${op === "+" ? "стало" : "осталось"} в корзине?`, lbl: op => op === "+" ? "Сколько положила?" : "Сколько взяла?",
  },
  shelf: {
    item: "cube", k: 0.9, bg: "bg_shelf", exit: [0, -220, 0], enter: [0, -210, 0],
    slots: row(range(10, 48, 34), 147),
    extras: [age("Мише"), [x => `У Миши есть ${P(x, ["машинка", "машинки", "машинок"])}.`, 2, 10], [x => `У Миши в портфеле ${P(x, ["тетрадь", "тетради", "тетрадей"])}.`, 2, 8]],
    text: (a, b, op, N) => [`На полке ${V(a, ["стоял", "стояли", "стояли"])} {a} ${N(a)}.`, op === "+" ? `Миша поставил ещё {b} ${N(b)}.` : `Миша взял {b} ${N(b)}.`],
    q: op => `Сколько кубиков ${op === "+" ? "стало" : "осталось"} на полке?`, lbl: op => op === "+" ? "Сколько поставил?" : "Сколько взял?",
  },
  plate: {
    item: "cookie", k: 1, bg: "bg_plate", exit: [0, -210, 0], enter: [0, -200, 0],
    slots: [...row(range(5, 120, 40), 80), ...row(range(5, 120, 40), 114)],
    extras: [age("Оле"), [x => `У бабушки ${P(x, ["внук", "внука", "внуков"])}.`, 2, 6], [x => `У Оли дома живут ${P(x, ["кошка", "кошки", "кошек"])}.`, 2, 4]],
    text: (a, b, op, N) => [`На тарелке было {a} ${N(a)}.`, op === "+" ? `Бабушка положила ещё {b} ${N(b)}.` : `Оля съела {b} ${N(b)}.`],
    q: op => `Сколько печений ${op === "+" ? "стало" : "осталось"} на тарелке?`, lbl: op => op === "+" ? "Сколько положила?" : "Сколько съела?",
  },
  pond: {
    item: "duck", k: 1.15, bg: "bg_pond", exit: [330, 0, 0], enter: [-330, 0, 0],
    slots: [...row(range(5, 64, 68), 100), ...row(range(5, 64, 68), 162)],
    extras: [age("Пете"), [x => `У Пети дома живут ${P(x, ["собака", "собаки", "собак"])}.`, 2, 3], [x => `У Пети в рюкзаке ${P(x, ["яблоко", "яблока", "яблок"])}.`, 2, 6]],
    text: (a, b, op, N) => [`В пруду ${V(a, ["плавала", "плавали", "плавали"])} {a} ${N(a)}.`,
      op === "+" ? `${V(b, ["Приплыла", "Приплыли", "Приплыли"])} ещё {b} ${N(b)}.` : `${V(b, ["Уплыла", "Уплыли", "Уплыли"])} {b} ${N(b)}.`],
    q: op => `Сколько уток ${op === "+" ? "стало" : "осталось"} в пруду?`, lbl: op => op === "+" ? "Сколько приплыло?" : "Сколько уплыло?",
  },
  stickers: {
    // фон 0.8.1: Ира и Дима стоят за столом, каждый за своим ковриком (владелец 2026-12-15: без кружков-портретов);
    // коврики в сцене — x 2…188 и 212…398, y 115…182; имена — на переднем крае стола под ковриками
    item: "sticker", k: 0.95, bg: "bg_stickers", transfer: true, names: [[95, 191, "Ира"], [305, 191, "Дима"]],
    slots: [...row(range(5, 27, 34), 148), ...row(range(5, 27, 34), 177)],
    slotsR: [...row(range(5, 237, 34), 148), ...row(range(5, 237, 34), 177)],
    extras: [age("Ире"), [x => `У Иры дома живут ${P(x, ["кошка", "кошки", "кошек"])}.`, 2, 4], [x => `У Димы в портфеле ${P(x, ["карандаш", "карандаша", "карандашей"])}.`, 2, 10]],
    text: (a, b, op, N, A) => [`У Иры ${V(a, ["была", "было", "было"])} {a} ${N(a)}.`, op === "+" ? `Дима дал ей ещё {b} ${A(b)}.` : `Ира дала Диме {b} ${A(b)}.`],
    q: op => `Сколько наклеек ${op === "+" ? "стало" : "осталось"} у Иры?`, lbl: op => op === "+" ? "Сколько дал Дима?" : "Сколько дала Ира?",
  },
};

export const SCENE_IDS = Object.keys(SCENES);
export const sceneImages = () => [...new Set(Object.values(SCENES).flatMap(s => [s.bg, s.front, s.item, ...(s.names ?? []).map(n => n[3])].filter(Boolean)))]
  .map(name => `media/scenes/${name}.webp`);

/* The story as lines of parts: strings and {tok: "a" | "b" | "x", value} for the tappable numbers. */
export function storyLines({ scene, op, a, b, x, xi = 0, xpos = 0, step, extra }) {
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
  const lines = S.text(a, b, op, N, A).map(line => split(line, [["{a}", "a", a], ["{b}", "b", b]]));
  // the extra line stands first or between «было» and «изменилось» (xpos), never after the question
  if (extra ?? step >= 3) lines.splice(xpos ? 1 : 0, 0, split((S.extras[xi] ?? S.extras[0])[0](x), [[String(x), "x", x]]));
  return lines;
}
