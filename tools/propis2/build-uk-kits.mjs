// Ready notebooks of the Ukrainian language in «Прописи» (docs/propis2-uk.md, «Готовые тетради»): the content list tools/propis2/uk-kits.json,
// which scripts/build-propis2-deck.mjs turns into pages (letterPage in scripts/lib/propis2-latin-kits.mjs, 16 rows of the paper on A5).
// «Літери»: a page per letter in the order of how hard they are to write (sticks → ovals → …), not of the alphabet. A word has only letters
// already met (the owner, 2026-12-23); the first three pages have syllables of the first five letters instead of words. The words are our own.
// [letter, joins, words]. Run: node tools/propis2/build-uk-kits.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const LETTERS = [
  ["и", "ии иш ил", "ши ли ми им"],
  ["і", "іі іш іл", "ші лі мі ім"],
  ["ш", "шш иш іш", "ши ші шл шм"],
  ["л", "ли іл шл", "лиш лили шили лишили"],
  ["м", "мі им мл", "ми милі миші мили"],
  ["н", "ни ін мн", "ні нині млин шини"],
  ["о", "но ол мо", "мило шило лимон шолом"],
  ["а", "ма ан ша", "мама малина машина Аліна"],
  ["с", "со ас сн", "ліс слон сосна Саша"],
  ["п", "по ап пл", "липа піна спина Пилип"],
  ["т", "то ат ст", "тато стіл літо Тіна"],
  ["р", "ро", "рис рот сир Роман"],
  ["к", "ко ак кр", "кіт кіно молоко Клим"],
  ["у", "ус", "рука суп курка Устим"],
  ["г", "го гр аг", "нога книга голос Галина"],
  ["е", "ле ек ем", "море село лелека Емма"],
  ["в", "во ав ві", "вітер ворона сова Вова"],
  ["д", "до", "дім діти садок Данило"],
  ["б", "бр ба об", "риба небо собака Бобик"],
  ["я", "ня ля як", "яблуко ягода пісня Яна"],
  ["ь", "ль нь сь", "день сіль кінь пальто олень"],
  ["й", "ай ой йо", "гай мій лійка Йосип"],
  ["ї", "їм аї її", "їде країна мої Київ"],
  ["ц", "це", "цирк цукор палець сонце"],
  ["щ", "ща", "дощ борщ щука плащ"],
  ["ч", "ча оч чк", "чай очі річка чашка"],
  ["з", "за", "мороз коза ваза Зоя"],
  ["х", "ха ох хл", "хліб хата сміх Хома"],
  ["є", "єм ає оє", "співає має моє Єва"],
  ["ж", "жа ож жу", "жук їжак жаба Жанна"],
  ["ю", "лю юр ою", "люди малюю ключ Юля"],
  ["ф", "фа", "жираф фото шафа Фаїна"],
  ["ґ", "ґа аґ ґу", "ґудзик ґанок ґава аґрус"],
];

// The series (the owner, 2026-12-23: levels of difficulty apart, as in the Russian one; docs/propis2-uk.md, «Серия»). Part 1: letters and
// syllables, two notebooks, a page per letter; a syllable has only letters already met. After five or six letters — a page of revision.
const PART_1 = [[
  [["и", "ии иии"], ["і", "іі иі іи"], ["ш", "ши ші иш іш"], ["л", "ли лі ил шл"], ["м", "ми мі им мл"], ["н", "ни ні ин мн"]],
  [["о", "но мо ол ош"], ["а", "ма на ал ша"], ["с", "са со ас сл"], ["п", "па по оп пл"], ["т", "та то ат ст"], ["р", "ра ро ар тр"]],
  [["к", "ка ко ок кр"], ["у", "ку му ус ру"], ["г", "га го уг гр"], ["е", "не ле ер ме"], ["в", "во ві ав вл"]],
], [
  [["д", "да до ід др"], ["б", "ба бо аб бр"], ["я", "ня ля як яб"], ["ь", "ль нь сь ть дь ось ень"], ["й", "ай ой ий йо"]],
  [["ї", "їм їс аї ої"], ["ц", "ца це ці ец"], ["щ", "ща ще щі ощ"], ["ч", "ча чо оч чк"], ["з", "за зо аз зі"]],
  [["х", "ха хо ух хл"], ["є", "єм ає оє ує"], ["ж", "жа жу ож жи"], ["ю", "лю ню юр ою"], ["ф", "фа фо фі уф"], ["ґ", "ґа ґу ґе аґ"]],
]];
const revision = (group) => {
  const small = group.map(([ch]) => ch), capital = small.filter((ch) => ch !== "ь").map((ch) => ch.toUpperCase());
  const mixed = small.map((ch, i) => (i % 2 && ch !== "ь" ? ch.toUpperCase() : ch)).reverse();
  return {
    title: "Повторення", pairs: small.map((ch) => (ch === "ь" ? ch : ch.toUpperCase() + ch)),
    lines: [small, capital, ...(small.length < 6 ? [mixed] : [])].map((l) => l.join(" ")),
  };
};
const APOSTROPHE = { title: "’", pairs: "п’я м’я в’я б’ю р’я п’є в’ї з’є".split(" "), lines: [] };
const drill = (groups) => groups.flatMap((g) => [...g.map(([letter, syllables]) => ({ title: letter, letter, syllables: syllables.split(" ") })), revision(g)]);

const out = {
  note: "Готовые тетради украинского языка (docs/propis2-uk.md, «Готовые тетради»): собирает tools/propis2/build-uk-kits.mjs (не править руками).",
  page: { gridKind: "uk", format: "a5" },
  kits: [{
    id: "uk-1a", title: "1. Літери та склади, частина 1", group: "Крок за кроком",
    description: "Сторінка на літеру: мала, велика й перші склади. и і ш л м н о а с п т р к у г е в. Після кожних 5–6 літер — повторення.",
    pages: drill(PART_1[0]),
  }, {
    id: "uk-1b", title: "1. Літери та склади, частина 2", group: "Крок за кроком",
    description: "Сторінка на літеру: мала, велика й перші склади. д б я ь й ї ц щ ч з х є ж ю ф ґ та апостроф. Після кожних 5–6 літер — повторення.",
    pages: [...drill(PART_1[1]), APOSTROPHE],
  }, {
    id: "uk-letters", title: "Літери", group: "Абетка",
    description: "Сторінка на кожну літеру, від простих до складних: мала й велика, з’єднання та слова. Обведи, а потім напиши самостійно.",
    pages: LETTERS.map(([letter, joins, words]) => ({ title: letter, letter, joins: joins.split(" "), words: words.split(" ") })),
  }],
};
writeFileSync(fileURLToPath(new URL("./uk-kits.json", import.meta.url)), JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${out.kits.map((k) => k.pages.length).join(" + ")} pages → tools/propis2/uk-kits.json`);
