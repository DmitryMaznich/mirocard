// «Листы по математике» (math_tests): the catalogue of blocks.
// A block is one kind of task with its own settings and its own seed, so changing one block never
// changes the examples of another. Each kind says how its examples are made (`build`) and which
// settings its panel shows (`fields`). New areas (comparison, word problems, multiplication…) are
// new entries here with their own builder — the sheet, the solving screen and the PDF only know
// the item tokens:
//   { t: "num", v }  { t: "op", op: "add"|"subtract" }  { t: "eq" }
//   { t: "blank", i, kind: "num"|"sign"|"cmp" }  { t: "arrow", op, d }
// and `answers[i]` (a number, "add"/"subtract", or "<"/">"/"=") for blank i.
import {
  SECTION_INFO, MAX_NUMBERS, COUNT_MIN, COUNT_MAX, allowedChanges, normalizeSection, buildSection, makeRng,
} from "../addition_subtraction/worksheet/sections.js";
import { CMP_MAX_NUMBERS, CMP_NUMS_MAX_NUMBERS, normalizeCompare, buildCompare } from "./compare.js";
import { normalizeColumn, buildColumn } from "./column.js";
import { normalizeMask, buildMaskBlock, formOf, maskInstruction, presetById, FORMS } from "./mask.js";
import { sheetText } from "./sheetText.js";
import { translateUi, getUiLanguage } from "../../../shared/i18n/uiLanguage.js";

// `title` / `label` here are keys of the interface dictionary (src/shared/i18n/mathTestsMessages.js); a kind's
// `title` / `instruction` are sheet text — Russian, looked up in sheetText.js in the sheet's language
export const GROUPS = [
  { id: "expr", title: "mathTests.group.expr" },
  { id: "plusminus", title: "mathTests.group.plusminus" },
  { id: "compare", title: "mathTests.group.compare" },
  { id: "column", title: "mathTests.group.column" },
];

// coming next — shown in the picker as «Скоро»
export const SOON = [
  { id: "word", title: "mathTests.soon.word", sample: "mathTests.soon.wordSample" },
  { id: "multiply", title: "mathTests.soon.multiply", sample: "mathTests.soon.multiplySample" },
  { id: "place", title: "mathTests.soon.place", sample: "mathTests.soon.placeSample" },
];

const UP_TO = (v) => translateUi("mathTests.opt.upTo", { n: v });
const CHANGE_LABEL = (v) => (v === 99 ? translateUi("mathTests.opt.any") : UP_TO(v));

const COMMON = [
  { key: "count", label: "mathTests.field.count", kind: "stepper", min: COUNT_MIN, max: COUNT_MAX },
  { key: "maxNumber", label: "mathTests.field.numbers", kind: "seg", options: () => MAX_NUMBERS.map((v) => ({ value: v, label: UP_TO(v) })) },
  { key: "changeMax", label: "mathTests.field.change", kind: "seg", options: (b) => allowedChanges(b.maxNumber).map((v) => ({ value: v, label: CHANGE_LABEL(v) })) },
];
const OPS = { key: "ops", label: "mathTests.field.ops", kind: "seg", options: () => [{ value: "add", label: "+" }, { value: "subtract", label: "−" }, { value: "both", label: translateUi("mathTests.opt.both") }] };
const STEPS = (label) => ({ key: "steps", label, kind: "seg", options: () => [2, 3, 4].map((v) => ({ value: v, label: String(v) })) });
const ZERO = { key: "includeZero", label: "mathTests.field.zero", kind: "toggle" };
const COLS = { key: "cols", label: "mathTests.field.cols", kind: "seg", options: () => [{ value: "auto", label: translateUi("mathTests.opt.auto") }, { value: 1, label: "1" }, { value: 2, label: "2" }, { value: 3, label: "3" }] };

const sectionKind = (type, extra, sample) => ({
  group: "plusminus",
  title: SECTION_INFO[type].title,
  instruction: SECTION_INFO[type].instruction,
  sample,
  fields: [...COMMON, ...extra, ZERO, COLS],
  normalize: (b) => normalizeSection({ ...b, type }),
  build: (b) => buildSection({ ...b, type }, makeRng(b.seed)),
});

export const BLOCK_KINDS = {
  one: sectionKind("one", [OPS], "7 + 2 = ☐"),
  multi: sectionKind("multi", [OPS, STEPS("mathTests.field.opsInExample")], "5 + 2 − 1 = ☐"),
  missing: sectionKind("missing", [OPS, { key: "unknown", label: "mathTests.field.unknown", kind: "seg", options: () => [{ value: "right", label: translateUi("mathTests.opt.right") }, { value: "left", label: translateUi("mathTests.opt.left") }, { value: "mixed", label: translateUi("mathTests.opt.mixed") }] }], "3 + ☐ = 8"),
  sign: sectionKind("sign", [], "6 ☐ 2 = 8"),
  chain: sectionKind("chain", [OPS, STEPS("mathTests.field.steps")], "4 →+3 ☐ →−2 ☐"),
};
const CMP_NUMBERS = { key: "maxNumber", label: "mathTests.field.numbers", kind: "seg", options: () => CMP_MAX_NUMBERS.map((v) => ({ value: v, label: UP_TO(v) })) };
const compareKind = (what, title, sample, extra) => ({
  group: "compare",
  title,
  instruction: "Поставь знак >, < или =",
  sample,
  fields: [COMMON[0], CMP_NUMBERS, ...extra, COLS],
  normalize: (b) => normalizeCompare(b, what),
  build: (b) => buildCompare(b, what),
});
BLOCK_KINDS.cmp_nums = compareKind("nums", "Сравни числа", "7 ○ 5", []);
// «Сравни числа» also up to 1000 (the place-value traps)
BLOCK_KINDS.cmp_nums.fields = BLOCK_KINDS.cmp_nums.fields.map((f) => (f.key === "maxNumber"
  ? { ...f, options: () => CMP_NUMS_MAX_NUMBERS.map((v) => ({ value: v, label: UP_TO(v) })) }
  : f));
BLOCK_KINDS.cmp_expr = compareKind("expr", "Сравни пример и число", "3 + 2 ○ 6", [OPS]);
BLOCK_KINDS.cmp_two = compareKind("two", "Сравни два примера", "3 + 2 ○ 4 + 1", [OPS]);

BLOCK_KINDS.column = {
  group: "column",
  title: "Реши в столбик",
  instruction: (b) => (b.form === "line" ? "Реши столбиком в тетради" : "Переносы и займы пиши сверху"),
  sample: "47 + 38", form: "column",
  fields: [
    { ...COMMON[0], label: "mathTests.field.examples" },
    // the example as cells — sign and numbers, the same setting as the «Столбик» trainer (2026-11-16;
    // the sign is a cell since 2026-11-26, no «Действие» row of its own)
    { key: "operands", label: "mathTests.field.example", kind: "operands" },
    // as in the trainer (2026-11-29), right under the example: «Перенос» / «Заём» on or off, «вперемешку»;
    // values in `carry` / `borrow`
    { key: "regroup", label: "mathTests.field.regroup", kind: "regroup" },
    { key: "form", label: "mathTests.field.form", kind: "seg", options: () => [{ value: "column", label: translateUi("mathTests.opt.column") }, { value: "line", label: translateUi("mathTests.opt.line") }] },
    { key: "newPlace", label: "mathTests.field.newPlace", kind: "toggle" },
    COLS,
  ],
  normalize: (b) => normalizeColumn(b),
  build: (b) => buildColumn(b),
};

// «Пример» (2026-11-30): one block for every arithmetic example — the mask (mask.js) says what the example
// looks like, which places are fixed, where the child writes, and how it is written (line, chain, column).
// The older kinds stay so saved tests open as they were; the «Блок» menu offers this one with its ready masks.
// up to a whole sheet of one kind (owner, 2026-12-06: 12 was the old worksheet sections' limit, inherited by chance);
// a block longer than a page goes on on the next one (layout.js)
export const EXPR_COUNT_MAX = 60;
BLOCK_KINDS.expr = {
  group: "expr",
  title: "Пример",
  instruction: (b) => maskInstruction(b.mask, b.form),
  sample: "▢ ± ▢ = ☐",
  fields: [
    { ...COMMON[0], label: "mathTests.field.examples", max: EXPR_COUNT_MAX, fill: true },
    { key: "mask", label: "mathTests.field.example", kind: "mask" }, // «Запись» and «Столбцы» are in the mask's «Вид примера»
  ],
  normalize: (b) => {
    const count = Math.max(COUNT_MIN, Math.min(EXPR_COUNT_MAX, Math.round(Number(b.count) || 8)));
    const mask = normalizeMask(b.mask ?? presetById(b.preset).mask);
    // `label` — the ready mask it started from («Досчитывание до 10»), the block's name on the sheet until the
    // adult writes their own; it stays when the mask is edited
    const label = typeof b.label === "string" ? b.label.slice(0, 60) : b.preset ? presetById(b.preset).title : "";
    const form0 = FORMS.includes(b.form) ? b.form : b.preset ? presetById(b.preset).form ?? "line" : "line";
    // `worked`: one more example, solved, over the block — «Образец» (owner, 2026-12-19); not the child's, not checked
    return { type: "expr", count, mask, form: formOf(mask, form0), preset: typeof b.preset === "string" ? b.preset : null, label, ...(b.worked === true ? { worked: true } : {}) };
  },
  build: (b) => buildMaskBlock(b),
};
// kinds the «Блок» menu no longer offers — the «Пример» masks cover them; saved blocks still open
export const LEGACY_KINDS = new Set(["one", "multi", "missing", "sign", "chain", "cmp_nums", "cmp_expr", "cmp_two", "column"]);

export const KIND_IDS = Object.keys(BLOCK_KINDS);

let idCounter = 0;
export function newId(prefix = "b") {
  idCounter += 1;
  return `${prefix}${Date.now().toString(36)}${idCounter.toString(36)}${Math.floor(Math.random() * 1e4).toString(36)}`;
}
export const newSeed = () => 1 + Math.floor(Math.random() * 2 ** 30);

export function normalizeBlock(block) {
  const type = BLOCK_KINDS[block?.type] ? block.type : "one";
  const kind = BLOCK_KINDS[type];
  const b = { ...kind.normalize(block ?? {}), id: block?.id ?? newId(), seed: Number.isInteger(block?.seed) ? block.seed : newSeed() };
  b.cols = [1, 2, 3].includes(block?.cols) ? block.cols : "auto";
  b.title = typeof block?.title === "string" ? block.title.slice(0, 60) : "";
  b.instruction = typeof block?.instruction === "string" ? block.instruction.slice(0, 80) : "";
  if (block?.pageBreak === true) b.pageBreak = true; // starts a new page (a notebook's topic)
  return b;
}

export function newBlock(type, patch = {}) {
  return normalizeBlock({ type, ...patch, id: newId(), seed: newSeed() });
}

// on the sheet, in the sheet's language (`test.lang`; sheetText.js) — the adult's own words stay as written
export const blockTitle = (b, lang = "ru") => sheetText(lang, b.title || b.label || BLOCK_KINDS[b.type]?.title || "");
export const blockInstruction = (b, lang = "ru") => {
  const own = BLOCK_KINDS[b.type]?.instruction;
  return sheetText(lang, b.instruction || (typeof own === "function" ? own(b) : own) || "");
};

// built examples are cached by the block's settings (the same object is reused while nothing changed)
const cache = new Map();
export function buildBlock(block) {
  const key = `${getUiLanguage()}|${JSON.stringify(block)}`; // `why` (mask.js) is in the app's language
  let built = cache.get(key);
  if (!built) {
    built = BLOCK_KINDS[block.type].build(block);
    if (cache.size > 400) cache.clear();
    cache.set(key, built);
  }
  return built;
}

export function isAnswerRight(answer, value) {
  if (value == null || value === "") return false;
  if (typeof answer === "number") return Number(value) === answer;
  return value === answer;
}
