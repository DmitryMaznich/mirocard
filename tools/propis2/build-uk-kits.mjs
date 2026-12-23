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
// after the revision, a page of syllables of all the letters met so far (24 pages: six A4 sheets folded in half — the owner, 2026-12-23)
const drill = (groups, syllables) => groups.flatMap((g, i) => [
  ...g.map(([letter, own]) => ({ title: letter, letter, syllables: own.split(" ") })), revision(g), { title: "Склади", only: syllables[i].split(" ") },
]);
const APOSTROPHE = { title: "’", pairs: "п’я м’я в’я б’ю р’я п’є в’ї з’є".split(" "), lines: [] };
const inRows = (text) => ({ title: "Підсумок", pairs: [], lines: text.split("|") });

// Syllables and words, after part 1 (every letter is known): a page per consonant — its four syllables, then six words with them. The words
// are checked with a dictionary (dictionary-uk); a word stands in the notebook once. No capitals: they come with the sentences.
const WORDS = `
ш: ша шо ши шу | каша шуба груша шолом шапка машина
л: ла ло лу лі | ліс лапа коло голуб літак молоко
м: ма мо му мі | мама море муха міст зима замок
н: на но ну ні | ніс нота вікно онук сніг весна
с: са со су сі | сад сон сік коса сіно сукня
п: па по пу пі | піч пух парк поле лопата палець
т: та то ту ті | хата торт тато місто тітка туман
р: ра ро ру рі | рак рот рука гора річка сорока
к: ка ко ку кі | кіт кущ казка кошик корова кубик
г: га го гу гі | гай нога голка гуска гілка ягода
в: ва ве ви ві | ваза вечір вишня вітер віник диван
д: да до ду ді | дах дім дуб дощ диня дорога
б: ба бо би бі | бик риба бочка білка банан собака
ь й: ль нь ай ій | сіль день край змій олень чайка
ц: ца це ци ці | цап ціна серце цирк цукор цегла
щ: ща ще щі що | щока щітка щеня площа щастя ящик
ч: ча чо чи чі | чай час очі човен чобіт хлопчик
з: за зо зу зі | зірка коза зуб зошит заєць мороз
х: ха хо ху хі | хліб хід халат хмара холод хутро
ж: жа жо жу жі | жук жаба їжак ложка жінка жолудь
ф ґ: фа фо ґа ґу | фото шафа фарба ґава ґанок ґудзик
я ю: ля ня лю ню | няня земля юшка меню малюк яблуко
є ї: ає оє їж їз | має моє їжа єнот поїзд країна
’: п’я м’я в’ю р’я | м’яч в’юн п’ять сім’я пір’я м’ята`.trim().split("\n").map((l) => {
  const [, title, from, words] = l.match(/^(.+): (.+) \| (.+)$/);
  return { title, from: from.split(" "), words: words.split(" ") };
});

// The elements of the letters, before part 1 (variants/uk/build_elements.mjs): sticks and hooks → arches → ovals → legs and loops → the
// tall ones of the capitals. `null` — an empty row; «=id» — once, the row is the child's.
const E = (title, ...elements) => ({ title, elements: elements.map((id) => `uk-${id}`) });
const M = (title, list) => ({ title, mix: list.split("|").map((r) => (r === "" ? null : r)) });
const again = (...ids) => ids.flatMap((id) => [`uk-${id}`, `=uk-${id}`]).join("|");
const turn = (a, b) => `uk-${a} uk-${b}|=uk-${a} uk-${b}`;
const ELEMENTS = [
  E("Паличка", "stick"), E("Паличка", "stick"), E("Гачок унизу", "hook-down"), E("Гачок унизу", "hook-down"), E("Гірлянда", "garland"),
  M("Повторення", [again("stick", "hook-down", "garland"), turn("stick", "hook-down"), turn("hook-down", "stick"), again("stick", "hook-down", "garland")].join("|")),
  E("Гачок угорі", "hook-up"), E("Арка", "arch"), E("Аркада", "arcade"), E("Гачок угорі й унизу", "hooks"),
  M("Повторення", [again("hook-up", "arch", "hooks", "arcade"), turn("stick", "arch"), turn("hook-up", "hook-down"), turn("hooks", "stick"), again("garland")].join("|")),
  E("Лінія вгору", "rise"), E("Півовал", "half-oval"), E("Овал", "oval"),
  M("Повторення", [again("rise", "half-oval", "oval"), turn("half-oval", "hook-down"), turn("oval", "stick"), turn("rise", "hook-down"), again("hooks", "arch")].join("|")),
  E("Довга паличка", "stick-long"), E("Петля вниз", "loop-down"), E("Петля вгору", "loop-up"),
  M("Повторення", [again("loop-up", "stick-long", "loop-down"), turn("stick-long", "arch"), turn("hook-down", "loop-down"), turn("oval", "hook-down"), again("stick", "garland")].join("|")),
  E("Високі палички", "tall", "tall-hook-up"), E("Високі гачки", "tall-left", "tall-right"), E("Шапочка і півовал", "cap", "tall-half-oval"), E("Великий овал", "tall-oval"),
  M("Підсумок", [again("tall", "tall-left", "tall-right", "stick", "hook-down", "arch", "oval", "loop-down")].join("|")),
];

const out = {
  note: "Готовые тетради украинского языка (docs/propis2-uk.md, «Готовые тетради»): собирает tools/propis2/build-uk-kits.mjs (не править руками).",
  page: { gridKind: "uk", format: "a5" },
  kits: [{
    id: "uk-0", title: "1. Палички, гачки, петлі", group: "Крок за кроком",
    description: "Елементи, з яких складаються літери: палички, гачки, арки, овали, петлі та високі елементи великих літер.",
    pages: ELEMENTS,
  }, {
    id: "uk-1a", title: "2. Літери та склади, частина 1", group: "Крок за кроком",
    description: "Сторінка на літеру: мала, велика й перші склади. и і ш л м н о а с п т р к у г е в. Після кожних 5–6 літер — повторення.",
    pages: [
      ...drill(PART_1[0], ["ни ми ши лі ні мі ин ил", "со но са ма ра то по ро", "ку ту ге ме ка га ве не"]),
      inRows("и і ш л м н|И І Ш Л М Н|о а с п т р|О А С П Т Р|к у г е в|К У Г Е В|ма но лі шу|ве ка то пі"),
    ],
  }, {
    id: "uk-1b", title: "3. Літери та склади, частина 2", group: "Крок за кроком",
    description: "Сторінка на літеру: мала, велика й перші склади. д б я ь й ї ц щ ч з х є ж ю ф ґ та апостроф. Після кожних 5–6 літер — повторення.",
    pages: [
      ...drill(PART_1[1], ["бо би де дя ль бі ой ня", "ці че ще їм ча за зе щу", "хо жо же ює фе хи ґа жі"]), APOSTROPHE,
      inRows("а б в г ґ д е є|ж з и і ї й к л|м н о п р с т у|ф х ц ч ш щ ь ю я|А Б В Г Ґ Д Е Є|Ж З И І Ї Й К Л|М Н О П Р С Т У|Ф Х Ц Ч Ш Щ Ю Я"),
    ],
  }, {
    id: "uk-2", title: "4. Склади та слова", group: "Крок за кроком",
    description: "Сторінка на приголосну: чотири склади й шість слів із ними. Для дитини, яка вже пише всі малі літери.",
    pages: WORDS,
  }, {
    id: "uk-letters", title: "Літери", group: "Абетка",
    description: "Сторінка на кожну літеру, від простих до складних: мала й велика, з’єднання та слова. Обведи, а потім напиши самостійно.",
    pages: LETTERS.map(([letter, joins, words]) => ({ title: letter, letter, joins: joins.split(" "), words: words.split(" ") })),
  }],
};
writeFileSync(fileURLToPath(new URL("./uk-kits.json", import.meta.url)), JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${out.kits.map((k) => k.pages.length).join(" + ")} pages → tools/propis2/uk-kits.json`);
