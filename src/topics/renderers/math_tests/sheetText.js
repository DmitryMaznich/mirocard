// «Листы по математике»: the text printed on a sheet, in the sheet's own language (`test.lang`).
// Sheet text is learning material, not the interface: a Slovenian child's sheet says «Izračunaj» even
// when the adult's app is in Russian. The interface (buttons, panels) is in src/shared/i18n/mathTestsMessages.js.
//
// Every phrase is written in Russian first (blocks.js, mask.js, store.js, daily.js keep the Russian text, saved
// tests too) and looked up here by any of its languages, so a title or an instruction saved in one language
// shows in another when the adult switches the sheet's language. Text the adult wrote themselves isn't in the
// table and stays as written.
//
// Slovenian follows the wording of Slovenian primary-school maths books (Izračunaj, Vstavi znak, Podpiši in
// izračunaj, desetiške enote, pisno računanje); English — British primary school (Work out, written method).
import { UI_LANGUAGE_REGISTRY, UI_FALLBACK_LANGUAGES, uiLanguageEntry } from "../../../../shared/ui-languages.mjs";

// [ru, sl, en]
const ROWS = [
  // the sheet's header
  ["Лист по математике", "Delovni list", "Maths worksheet"],
  ["Новый лист", "Nov list", "New worksheet"],
  ["Имя", "Ime", "Name"],
  ["Дата", "Datum", "Date"],
  ["Ответы", "Rešitve", "Answers"],
  ["продолжение", "nadaljevanje", "continued"],
  ["Образец", "Primer", "Example"],
  ["Через десяток по частям", "Prehod čez desetico po delih", "Bridging ten in steps"],
  ["мой вариант", "moja različica", "my version"],
  ["копия", "kopija", "copy"],

  // instructions
  ["Реши примеры", "Izračunaj", "Work out the answers"],
  ["Реши примеры. Считай по порядку", "Izračunaj. Računaj po vrsti", "Work out the answers. Go from left to right"],
  ["Впиши пропущенное число", "Vpiši manjkajoče število", "Write the missing number"],
  ["Впиши пропущенные числа", "Vpiši manjkajoča števila", "Write the missing numbers"],
  ["Поставь знак + или −", "Vstavi znak + ali −", "Write + or −"],
  ["Заполни цепочку", "Dopolni verigo", "Complete the chain"],
  ["Поставь знак >, < или =", "Vstavi znak >, < ali =", "Write >, < or ="],
  ["Впиши число, чтобы было верно", "Vpiši število, da bo pravilno", "Write a number to make it true"],
  ["Реши столбиком, переносы и займы пиши сверху", "Izračunaj pisno. Pomožne števke piši zgoraj", "Use the written method. Write carried and exchanged digits at the top"],
  ["Переносы и займы пиши сверху", "Pomožne števke piši zgoraj", "Write carried and exchanged digits at the top"],
  ["Реши столбиком в тетради", "Podpiši in izračunaj v zvezek", "Set out in columns and work out in your book"],
  ["Разложи на десятки и единицы", "Razstavi na desetice in enice", "Split into tens and ones"],
  ["Разложи на сотни, десятки и единицы", "Razstavi na stotice, desetice in enice", "Split into hundreds, tens and ones"],

  // kinds of blocks
  ["Пример", "Račun", "Calculation"],
  ["Пример в одно действие", "Račun v enem koraku", "One-step calculations"],
  ["Пример в несколько действий", "Račun v več korakih", "Calculations in several steps"],
  ["Найди неизвестное", "Poišči neznano število", "Find the missing number"],
  ["Поставь знак", "Vstavi znak", "Write the sign"],
  ["Числовая цепочка", "Računska veriga", "Number chain"],
  ["Реши в столбик", "Pisno računanje", "Written method"],
  ["Сравни числа", "Primerjaj števila", "Compare the numbers"],
  ["Сравни пример и число", "Primerjaj račun in število", "Compare a calculation and a number"],
  ["Сравни два примера", "Primerjaj dva računa", "Compare two calculations"],
  ["Сравни", "Primerjaj", "Compare"],

  // ready masks («Типовые задачи»)
  ["Досчитывание до 10", "Prištevanje do 10", "Counting on to 10"],
  ["Пример до 10", "Računi do 10", "Calculations to 10"],
  ["Двузначные", "Dvomestna števila", "Two-digit numbers"],
  ["Найди число", "Poišči število", "Find the number"],
  ["Состав числа 10", "Razčleni število 10", "Number bonds to 10"],
  ["Несколько действий", "Več korakov", "Several steps"],
  ["Выбери больше", "Izberi večje število", "Choose a bigger number"],
  ["Выбери меньше", "Izberi manjše število", "Choose a smaller number"],
  ["Выбери знак: числа", "Izberi znak: števila", "Choose the sign: numbers"],
  ["Столбик до 100", "Pisno računanje do 100", "Written method to 100"],
  ["Столбик с переносом и заёмом", "Pisno računanje s prehodom", "Written method with carrying and exchanging"],
  ["Столбик до 1000", "Pisno računanje do 1000", "Written method to 1000"],
  ["Столбик с нулём", "Pisno računanje z ničlo", "Written method with zero"],
  ["Разложи на разряды", "Razstavi na desetiške enote", "Split into place values"],
  ["Разложи, с нулём", "Razstavi, z ničlo", "Split, with zero"],

  // blocks of the ready sheets
  ["Разминка", "Ogrevanje", "Warm-up"],
  ["Через десяток", "Prehod čez desetico", "Bridging ten"],
  ["Через десяток: плюс", "Prehod čez desetico: seštevanje", "Bridging ten: adding"],
  ["Через десяток: минус", "Prehod čez desetico: odštevanje", "Bridging ten: subtracting"],
  ["Круглые числа", "Cele desetice", "Multiples of ten"],
  ["Минус один", "Minus ena", "Minus one"],
  ["Плюс один", "Plus ena", "Plus one"],
  ["Минус десять", "Minus deset", "Minus ten"],
  ["Плюс десять", "Plus deset", "Plus ten"],
  ["Десятки минус один", "Cele desetice minus ena", "Tens minus one"],
  ["Сотни минус один", "Cele stotice minus ena", "Hundreds minus one"],
  ["Плюс один через круглое", "Plus ena čez desetico", "Plus one across a ten"],
  ["Разложи двузначное", "Razstavi dvomestno število", "Split a two-digit number"],
  ["Разложи трёхзначное", "Razstavi trimestno število", "Split a three-digit number"],
  ["Столбик: сложение", "Pisno seštevanje", "Written addition"],
  ["Столбик: вычитание через ноль", "Pisno odštevanje: ničla v zmanjševancu", "Written subtraction: zero in the number"],
  ["Из круглых сотен", "Odštevanje od celih stotic", "Subtracting from hundreds"],
  ["Столбик вперемешку", "Pisno seštevanje in odštevanje", "Written addition and subtraction"],

  // ready sheets
  ["Каждый день А", "Vsak dan A", "Every day A"],
  ["Каждый день Б", "Vsak dan B", "Every day B"],
  ["Каждый день В", "Vsak dan C", "Every day C"],
  ["Итоговая до 1000", "Končno preverjanje do 1000", "End-of-year check to 1000"],
  ["Разминка до 5", "Ogrevanje do 5", "Warm-up to 5"],
  ["Проверочная до 10", "Preverjanje do 10", "Check to 10"],
  ["Цепочки до 20", "Verige do 20", "Chains to 20"],
  ["Неизвестное и знак до 10", "Neznano število in znak do 10", "Missing number and sign to 10"],
  ["Запиши в столбик до 100", "Podpiši in izračunaj do 100", "Set out in columns to 100"],
  ["Запиши в столбик до 1000", "Podpiši in izračunaj do 1000", "Set out in columns to 1000"],
  ["Столбик: круглые и с нулём", "Pisno računanje: cele desetice in ničle", "Written method: tens and zeros"],
  ["Сравни до 10", "Primerjaj do 10", "Compare to 10"],
  ["Сравни до 20", "Primerjaj do 20", "Compare to 20"],
  ["Сравни до 100", "Primerjaj do 100", "Compare to 100"],
  ["Сравни до 1000", "Primerjaj do 1000", "Compare to 1000"],

  // groups of the ready sheets and of the ready masks
  ["Каждый день", "Vsak dan", "Every day"],
  ["Итоговые", "Preverjanja", "Checks"],
  ["Плюс и минус", "Seštevanje in odštevanje", "Adding and subtracting"],
  ["В столбик", "Pisno računanje", "Written method"],
  ["Сравнение", "Primerjanje", "Comparing"],
  ["Сложение и вычитание", "Seštevanje in odštevanje", "Adding and subtracting"],
  ["Столбик", "Pisno računanje", "Written method"],
  ["Разряды", "Desetiške enote", "Place value"],

  // notes of the ready sheets
  ["плюс и минус, ±1 у круглых, разряды, столбик, сравнение — 2 листа", "seštevanje in odštevanje, ±1 ob celih deseticah, desetiške enote, pisno računanje, primerjanje — 2 lista", "adding and subtracting, ±1 at tens, place value, written method, comparing — 2 sheets"],
  ["одно действие, знак", "en korak, znak", "one step, the sign"],
  ["все пять видов заданий", "vseh pet vrst nalog", "all five kinds of tasks"],
  ["несколько действий, цепочка", "več korakov, veriga", "several steps, a chain"],
  ["найди число, поставь знак", "poišči število, vstavi znak", "find the number, write the sign"],
  ["сложение и вычитание, с переносом и без", "seštevanje in odštevanje, s prehodom in brez", "adding and subtracting, with and without carrying"],
  ["трёхзначные, переносы и займы", "trimestna števila, s prehodom", "three-digit numbers, carrying and exchanging"],
  ["пример строкой — столбик в тетради", "račun v vrstici — pisno v zvezek", "a calculation in a line — columns in the book"],
  ["трёхзначные строкой — столбик в тетради", "trimestni računi v vrstici — pisno v zvezek", "three-digit calculations in a line — columns in the book"],
  ["числа, пример и число, два примера", "števila, račun in število, dva računa", "numbers, a calculation and a number, two calculations"],
  ["двузначные числа и примеры до 20", "dvomestna števila in računi do 20", "two-digit numbers and calculations to 20"],
  ["числа до 10 и до 20, примеры до 20", "števila do 10 in do 20, računi do 20", "numbers to 10 and to 20, calculations to 20"],
  ["двузначные и трёхзначные, 305 и 350, 99 и 100", "dvomestna in trimestna števila, 305 in 350, 99 in 100", "two- and three-digit numbers, 305 and 350, 99 and 100"],
  ["≈15 мин, лист А4 с двух сторон · акцент: сложение столбиком", "≈15 min, list A4 z obeh strani · poudarek: pisno seštevanje", "≈15 min, an A4 sheet, both sides · focus: written addition"],
  ["≈15 мин, лист А4 с двух сторон · акцент: вычитание через ноль", "≈15 min, list A4 z obeh strani · poudarek: odštevanje z ničlo", "≈15 min, an A4 sheet, both sides · focus: subtracting across zero"],
  ["≈15 мин, лист А4 с двух сторон · акцент: столбик вперемешку", "≈15 min, list A4 z obeh strani · poudarek: pisno seštevanje in odštevanje", "≈15 min, an A4 sheet, both sides · focus: mixed written method"],
];

const COLUMN = { ru: 0, sl: 1, en: 2 };
// the languages a sheet can be printed in — those with a column above, in the order of the app's languages
export const SHEET_LANGS = UI_LANGUAGE_REGISTRY.map((l) => l.code).filter((code) => code in COLUMN);
export const sheetLangName = (code) => uiLanguageEntry(code).nativeName;

// a new sheet is in the app's language; an app language with no sheet text — the app's fallback language
export function sheetLangFor(uiLanguage) {
  return [uiLanguage, ...UI_FALLBACK_LANGUAGES].find((code) => SHEET_LANGS.includes(code)) ?? "ru";
}
export const normalizeSheetLang = (lang) => (SHEET_LANGS.includes(lang) ? lang : "ru");

const INDEX = new Map();
for (const row of ROWS) for (const s of row) if (!INDEX.has(s)) INDEX.set(s, row);

// a known phrase in `lang`; anything else as it is
export function sheetText(lang, s) {
  if (typeof s !== "string" || !s) return s ?? "";
  const row = INDEX.get(s);
  return row ? row[COLUMN[normalizeSheetLang(lang)]] : s;
}

// The name of a sheet: a known name with the endings the app adds — « — мой вариант 2», « (2)», « (копия)».
const VARIANT = new RegExp(`^(.*) — (${ROWS.find((r) => r[0] === "мой вариант").join("|")})( \\d+)?$`);
const COPY = new RegExp(`^(.*) \\((${ROWS.find((r) => r[0] === "копия").join("|")})\\)$`);
export function sheetTitle(lang, title) {
  const t = typeof title === "string" ? title : "";
  let m = VARIANT.exec(t);
  if (m) return `${sheetTitle(lang, m[1])} — ${sheetText(lang, "мой вариант")}${m[3] ?? ""}`;
  m = COPY.exec(t);
  if (m) return `${sheetTitle(lang, m[1])} (${sheetText(lang, "копия")})`;
  m = /^(.*) \((\d+)\)$/.exec(t);
  if (m && INDEX.has(m[1])) return `${sheetText(lang, m[1])} (${m[2]})`;
  return sheetText(lang, t);
}
export const isVariantTitle = (title) => VARIANT.test(title ?? "");
// the name a PDF is saved under
export const sheetFileTitle = (test) => sheetTitle(test.lang, test.title || "Лист по математике");
