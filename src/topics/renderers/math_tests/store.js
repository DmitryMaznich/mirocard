// «Листы по математике»: a test document, where it is kept, and the ready sheets.
// A test is { id, title, lang, format, paper, nameLine, videoPrize, blocks, updatedAt, lastResult, basedOn }.
// `lang` — the language of the text on the sheet (sheetText.js); a test saved before it has none and is Russian.
// It is kept on this device (localStorage) and in the account (`math_tests:t:<id>` kv documents via
// the `accountKv` prop); the newer copy wins. A deleted test stays as { id, deleted: true } so the
// deletion reaches the other devices.
import { normalizeBlock, newBlock, newId } from "./blocks.js";
import { num, sign, cAny, cDig, cOpt } from "./mask.js";
import { DAILY } from "./daily.js";
import { FORMATS, PAPERS } from "./layout.js";
import { sheetText, normalizeSheetLang, isVariantTitle } from "./sheetText.js";

export const KV_PREFIX = "math_tests:t:";
const LOCAL_KEY = "mirocard:math_tests:tests";

export function normalizeTest(t) {
  return {
    id: t?.id ?? newId("t"),
    title: typeof t?.title === "string" ? t.title.slice(0, 60) : "Лист по математике",
    lang: normalizeSheetLang(t?.lang),
    format: FORMATS[t?.format] ? t.format : "a4",
    paper: PAPERS[t?.paper] ? t.paper : "cell",
    nameLine: t?.nameLine !== false,
    videoPrize: t?.videoPrize !== false,
    blocks: Array.isArray(t?.blocks) ? t.blocks.map(normalizeBlock) : [],
    updatedAt: Number(t?.updatedAt) || Date.now(),
    lastResult: t?.lastResult && Number.isFinite(t.lastResult.right) ? t.lastResult : null,
    // the ready sheet it was made from («на основе: …» on the card), or null
    basedOn: typeof t?.basedOn === "string" && t.basedOn ? t.basedOn.slice(0, 60) : null,
    // «Закрепить числа» (2026-11-30): locked — solved exactly as made; open — new numbers at every new
    // attempt (`variantOf`). A test saved before has none and stays as it was made: locked.
    locked: t?.locked !== false,
  };
}

// A copy of a ready sheet is never saved under the sheet's own name (owner, 2026-12-03: the same names in both
// tabs confused): «Каждый день А — мой вариант», then «… мой вариант 2». «Мой» agrees with «вариант», whatever
// the gender of the sheet's name. `uniqueTitle` — any other name taken twice gets « (2)». In the sheet's language
// («Vsak dan A — moja različica»).
export const isAutoTitle = isVariantTitle;
export function myVariantTitle(base, tests, lang = "ru") {
  const taken = new Set(tests.filter((t) => !t.deleted).map((t) => t.title));
  const mine = sheetText(lang, "мой вариант");
  let n = 1;
  while (taken.has(`${base} — ${mine}${n > 1 ? ` ${n}` : ""}`)) n += 1;
  return `${base} — ${mine}${n > 1 ? ` ${n}` : ""}`;
}
export function uniqueTitle(title, tests) {
  const taken = new Set(tests.filter((t) => !t.deleted).map((t) => t.title));
  if (!taken.has(title)) return title;
  let n = 2;
  while (taken.has(`${title} (${n})`)) n += 1;
  return `${title} (${n})`;
}
// The first save of a test that isn't in the list yet: a ready sheet's copy — «мой вариант», another — unique.
export const firstSaveTitle = (t, tests) => (t.basedOn && t.title === t.basedOn ? myVariantTitle(t.basedOn, tests, t.lang) : uniqueTitle(t.title, tests));

// What the sheet is, without the numbers: an edit changes it, «Новые числа» / another attempt doesn't. Kept with
// the last result — the card says «изменена после решения» when they differ (2026-12-03).
export function structureOf(test) {
  return JSON.stringify([test.format, test.blocks.map(({ id, seed, ...rest }) => rest)]);
}

// A new test is an empty sheet (owner, 2026-12-06: it opened with a block of an old kind, «Одно действие», that the
// «Блок» menu no longer offers) — the adult adds the first block from the menu.
// `patch.lang` — the sheet's language (the app's language for a new one, sheetLangFor).
export function newTest(patch = {}) {
  return normalizeTest({ title: sheetText(patch.lang, "Новый лист"), blocks: [], locked: false, ...patch, id: newId("t"), updatedAt: Date.now() });
}

// The sheet one attempt is solved on: a locked test as it is; an open one with every block's seed mixed
// with the attempt's — the same settings, other numbers, one block's change still leaving the others.
const mix = (a, b) => {
  let h = (Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
  return 1 + (((h ^ (h >>> 13)) >>> 0) % 2 ** 30);
};
export function variantOf(test, attempt) {
  if (test.locked || !attempt) return test;
  return { ...test, blocks: test.blocks.map((b, i) => normalizeBlock({ ...b, seed: mix(b.seed + i, attempt) })), attempt };
}

// What a draft was made from: the blocks' settings and seeds, the lock. An adult's edit, «Новые числа»
// or the lock changes it — then the draft is of another sheet and the next solving starts anew (with an
// open test: a new variant). The name, the switches and the last result don't.
export function sheetSignature(test) {
  return JSON.stringify([test.locked, test.blocks.map(({ id, ...rest }) => rest)]);
}

// ready sheets — a copy is made when one is opened, the original stays as it is
// «Итоговая до 1000» (owner, 2026-11-30): for a child who adds, subtracts (also in a column) and compares up to
// 1000 with supports on the tablet — a check of the same on paper, two A4 pages. Built from «Пример» masks:
// warm-up → crossing ten → the hard spots of ±1 at round numbers (30 − 1, 300 − 1, 99 + 1) → place-value split →
// column → comparing; one kind of task and one instruction per block, an easy block at the end of each page.
const X = (label, instruction, count, mask, form = "line", cols = "auto") => ({ type: "expr", label, instruction, count, mask, form, cols });
export const FINAL_1000 = [
  X("Разминка", "Реши примеры", 8, { rows: [num(cAny()), sign("±", "none"), num(cAny()), sign("="), num(cAny())], seeks: [4] }),
  X("Через десяток: плюс", "Реши примеры", 4, { rows: [num(cAny()), sign("+", "with"), num(cAny()), sign("="), num(cDig(1), cAny())], seeks: [4] }),
  X("Через десяток: минус", "Реши примеры", 4, { rows: [num(cDig(1), cAny()), sign("−", "with"), num(cAny()), sign("="), num(cAny())], seeks: [4] }),
  X("Разложи двузначное", "Разложи на десятки и единицы", 6, { rows: [num(cAny(), cAny()), sign("="), num(cAny(), cDig(0)), sign("+"), num(cAny())], seeks: [2, 4] }, "line", 3),
  X("Разложи трёхзначное", "Разложи на сотни, десятки и единицы", 4, { rows: [num(cAny(), cAny(), cAny()), sign("="), num(cAny(), cDig(0), cDig(0)), sign("+"), num(cAny(), cDig(0)), sign("+"), num(cAny())], seeks: [2, 4, 6] }),
  X("Сравни числа", "Поставь знак >, < или =", 6, { rows: [num(cOpt(), cAny(), cAny()), sign("≶"), num(cOpt(), cAny(), cAny())], seeks: [1] }),
  X("Десятки минус один", "Реши примеры", 6, { rows: [num(cAny(), cDig(0)), sign("−"), num(cDig(1)), sign("="), num(cAny(), cAny())], seeks: [4] }, "line", 3),
  X("Сотни минус один", "Реши примеры", 6, { rows: [num(cAny(), cDig(0), cDig(0)), sign("−"), num(cDig(1)), sign("="), num(cOpt(), cAny(), cAny())], seeks: [4] }, "line", 3),
  X("Плюс один через круглое", "Реши примеры", 6, { rows: [num(cOpt(), cDig(8, "ge"), cDig(9)), sign("+"), num(cDig(1)), sign("="), num(cOpt(), cAny(), cAny(), cAny())], seeks: [4] }, "line", 3),
  X("Столбик до 100", "Реши столбиком, переносы и займы пиши сверху", 4, { rows: [num(cAny(), cAny()), sign("±", "with"), num(cAny(), cAny()), sign("="), num(cOpt(), cAny())], seeks: [4] }, "column"),
  X("Столбик до 1000", "Реши столбиком, переносы и займы пиши сверху", 4, { rows: [num(cAny(), cAny(), cAny()), sign("±"), num(cOpt(), cAny(), cAny()), sign("="), num(cOpt(), cAny(), cAny())], seeks: [4] }, "column"),
  X("Сравни пример и число", "Поставь знак >, < или =", 4, { rows: [num(cAny(), cAny()), sign("±"), num(cAny()), sign("≶"), num(cAny(), cAny())], seeks: [3] }),
];

export const LIBRARY = [
  ...DAILY,
  {
    id: "final1000", group: "Итоговые", title: "Итоговая до 1000", note: "плюс и минус, ±1 у круглых, разряды, столбик, сравнение — 2 листа",
    pages: 2,
    blocks: FINAL_1000,
  },
  {
    id: "warmup5", group: "Плюс и минус", title: "Разминка до 5", note: "одно действие, знак",
    blocks: [{ type: "one", maxNumber: 5, changeMax: 3, count: 8 }, { type: "sign", maxNumber: 5, changeMax: 3, count: 6 }],
  },
  {
    id: "check10", group: "Плюс и минус", title: "Проверочная до 10", note: "все пять видов заданий",
    blocks: [
      { type: "one", maxNumber: 10, changeMax: 5, count: 8 },
      { type: "multi", maxNumber: 10, changeMax: 3, count: 6, steps: 2 },
      { type: "missing", maxNumber: 10, changeMax: 5, count: 6 },
      { type: "chain", maxNumber: 10, changeMax: 3, count: 3, steps: 3 },
      { type: "sign", maxNumber: 10, changeMax: 5, count: 6 },
    ],
  },
  {
    id: "chains20", group: "Плюс и минус", title: "Цепочки до 20", note: "несколько действий, цепочка",
    blocks: [
      { type: "multi", maxNumber: 20, changeMax: 5, count: 8, steps: 3 },
      { type: "chain", maxNumber: 20, changeMax: 5, count: 4, steps: 4 },
    ],
  },
  {
    id: "unknown10", group: "Плюс и минус", title: "Неизвестное и знак до 10", note: "найди число, поставь знак",
    blocks: [
      { type: "missing", maxNumber: 10, changeMax: 5, count: 8, unknown: "mixed" },
      { type: "sign", maxNumber: 10, changeMax: 5, count: 8 },
    ],
  },
  {
    id: "column100", group: "В столбик", title: "Столбик до 100", note: "сложение и вычитание, с переносом и без",
    blocks: [{ type: "column", operands: { top: 2, bottom: 2 }, ops: "both", regroup: "mixed", count: 8, newPlace: false }],
  },
  {
    id: "column1000", group: "В столбик", title: "Столбик до 1000", note: "трёхзначные, переносы и займы",
    blocks: [
      { type: "column", operands: { top: 3, bottom: 3 }, ops: "add", regroup: "with", count: 4, newPlace: false },
      { type: "column", operands: { top: 3, bottom: 2 }, ops: "subtract", regroup: "with", count: 4 },
    ],
  },
  // from «Контрольная работа» of the «Столбик» topic (moved here 2026-11-16): the example in a line,
  // the child sets it up in a column in the notebook
  {
    id: "columnCopy100", group: "В столбик", title: "Запиши в столбик до 100", note: "пример строкой — столбик в тетради",
    blocks: [
      { type: "column", form: "line", operands: { top: 2, bottom: 2 }, ops: "both", regroup: "mixed", count: 6, newPlace: false },
      { type: "column", form: "line", operands: { top: 2, bottom: 1 }, ops: "both", regroup: "mixed", count: 4, newPlace: false },
    ],
  },
  {
    id: "columnCopy1000", group: "В столбик", title: "Запиши в столбик до 1000", note: "трёхзначные строкой — столбик в тетради",
    blocks: [
      { type: "column", form: "line", operands: { top: 3, bottom: 3 }, ops: "both", regroup: "mixed", count: 4, newPlace: false },
      { type: "column", form: "line", operands: { top: 3, bottom: 2 }, ops: "both", regroup: "mixed", count: 4 },
      { type: "column", form: "line", operands: { top: 3, bottom: 1 }, ops: "both", regroup: "mixed", count: 2 },
    ],
  },
  {
    id: "columnZeros", group: "В столбик", title: "Столбик: круглые и с нулём", note: "340 + 50, 305 − 7, 400 − 126",
    blocks: [
      { type: "column", operands: { top: 3, topZeros: [0], bottom: 2, bottomZeros: [0] }, ops: "both", regroup: "mixed", count: 4 },
      { type: "column", operands: { top: 3, topZeros: [1], bottom: 1 }, ops: "subtract", regroup: "with", count: 2 },
      { type: "column", operands: { top: 3, topZeros: [0, 1], bottom: 3 }, ops: "subtract", regroup: "with", count: 2 },
    ],
  },
  {
    id: "compare10", group: "Сравнение", title: "Сравни до 10", note: "числа, пример и число, два примера",
    blocks: [
      { type: "cmp_nums", maxNumber: 10, count: 6 },
      { type: "cmp_expr", maxNumber: 10, count: 8 },
      { type: "cmp_two", maxNumber: 10, count: 6 },
    ],
  },
  {
    id: "compare100", group: "Сравнение", title: "Сравни до 100", note: "двузначные числа и примеры до 20",
    blocks: [
      { type: "cmp_nums", maxNumber: 100, count: 9 },
      { type: "cmp_expr", maxNumber: 20, count: 8 },
      { type: "cmp_two", maxNumber: 20, count: 6 },
    ],
  },
  // from «7. Контрольная работа» of «Сравнение» (moved here 2026-11-16): a sheet mixes the steps up
  // to its ceiling, so «до 1000» still checks numbers up to 20 and 100
  {
    id: "compare20", group: "Сравнение", title: "Сравни до 20", note: "числа до 10 и до 20, примеры до 20",
    blocks: [
      { type: "cmp_nums", maxNumber: 10, count: 4 },
      { type: "cmp_nums", maxNumber: 20, count: 6 },
      { type: "cmp_expr", maxNumber: 20, count: 6 },
    ],
  },
  {
    id: "compare1000", group: "Сравнение", title: "Сравни до 1000", note: "двузначные и трёхзначные, 305 и 350, 99 и 100",
    blocks: [
      { type: "cmp_nums", maxNumber: 20, count: 3 },
      { type: "cmp_nums", maxNumber: 100, count: 6 },
      { type: "cmp_nums", maxNumber: 1000, count: 9 },
    ],
  },
];

// a ready sheet is in the app's language (`lang`): its names are looked up in sheetText.js
export function testFromLibrary(entry, lang = "ru") {
  const title = sheetText(lang, entry.title);
  return newTest({ title, basedOn: title, lang, ...(entry.format ? { format: entry.format } : {}), blocks: entry.blocks.map((b) => newBlock(b.type, b)) });
}

// a ready sheet solved as it is («Решить контрольную»): one stable id, so its draft is found again and
// tapping the sheet once more doesn't give the child other numbers; open — a new variant per attempt
export function libraryTest(entry, lang = "ru") {
  return { ...libraryPreview(entry, lang), locked: false };
}

export function libraryPreview(entry, lang = "ru") {
  // a stable preview (fixed seeds) for the «Готовые листы» thumbnails
  return normalizeTest({ id: `lib:${entry.id}`, title: sheetText(lang, entry.title), lang, ...(entry.format ? { format: entry.format } : {}), blocks: entry.blocks.map((b, i) => normalizeBlock({ ...b, id: `lib${i}`, seed: 1000 + i })) });
}

function readLocal() {
  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}
function writeLocal(map) {
  try { window.localStorage.setItem(LOCAL_KEY, JSON.stringify(map)); } catch { /* full or private: the account copy remains */ }
}

export function loadLocalTests() {
  return Object.values(readLocal());
}

export function saveTest(test, accountKv) {
  const doc = { ...test, updatedAt: Date.now() };
  const map = readLocal();
  map[doc.id] = doc;
  writeLocal(map);
  try { accountKv?.put?.(`${KV_PREFIX}${doc.id}`, doc); } catch { /* offline: the app's queue */ }
  return doc;
}

export function deleteTest(id, accountKv) {
  const doc = { id, deleted: true, updatedAt: Date.now() };
  const map = readLocal();
  map[id] = doc;
  writeLocal(map);
  try { accountKv?.put?.(`${KV_PREFIX}${id}`, doc); } catch { /* offline */ }
}

// device copies merged with the account's (newer wins); deleted ones dropped
export async function loadTests(accountKv) {
  const map = readLocal();
  try {
    const remote = (await accountKv?.list?.(KV_PREFIX)) ?? [];
    let changed = false;
    for (const { value } of remote) {
      if (!value?.id) continue;
      const mine = map[value.id];
      if (!mine || (Number(value.updatedAt) || 0) > (Number(mine.updatedAt) || 0)) {
        map[value.id] = value;
        changed = true;
      }
    }
    if (changed) writeLocal(map);
  } catch { /* offline or signed out: this device's tests */ }
  return Object.values(map).filter((t) => !t.deleted).map(normalizeTest).sort((a, b) => b.updatedAt - a.updatedAt);
}
