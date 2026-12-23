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

// The notebooks after the copybook's system (the owner, 2026-12-23; docs/propis2-uk.md, «Зошити»): a spread per letter — the small one, then the
// capital with sentences — and four pages of revision. [letter, small: joins, words; capital: joins, words, sentences to copy].
// Only letters already met; the first three spreads take syllables of the first five letters. A page is 16 rows: letter 3, a join 1, the rest 2.
const NOTEBOOK_1 = [
  ["и", "ии иии ил", "ли ши ми им иш", "иии", "Ии Ил Иш Им лили лиш", []],
  ["і", "іі иі іи", "лі ші мі іл ім", "Іі", "Іл Іш Ім Іи милі миші", []],
  ["ш", "ши ші иш", "іш шл шм шил лиш", "Ши", "Ші Шл Шм шил шили миші", []],
  ["л", "ли лі іл", "лиш лили шили мили лишили", "Ли", "Лі Лиш Лілі лили шили лишили", []],
  ["м", "ми мі им", "мили милі миші милим імлі", "Мл", "Ми Мі", ["Ми шили.", "Ми мили.", "Миші милі.", "Лілі і миші."]],
  ["н", "ни ні ин", "нині млин шини лини інші", "Ни", "Ні Ніл", ["Ми мили шини.", "Нині ми шили.", "Ніл і Лілі.", "Миші і млин."]],
  ["о", "но ол мо", "лом мило шило лимон шолом", "Ол", "Он Ом", ["Он лимон.", "Ми мололи.", "Он шило і мило.", "Он миші і млин."]],
  ["а", "ма ан ша", "мама лама шина малина машина", "Ам", "Анна Аліна", ["Мама шила.", "Алла мала лимон.", "Аліна мила шини.", "Он наша машина."]],
];
const REVISION_1 = [
  { words: "млин шини мило лимон шолом шина малина машина".split(" ") },
  { words: "Лілі Ніл Анна Алла Ніна Аліна Ілона Мілана".split(" ") },
  { copy: ["Ніна і Анна.", "Он мила лама.", "Ми шили мамі.", "Мама мала лимони.", "Миші мали млин.", "Ілона мала шолом.", "Аліна мила лимон.", "Наша машина мала."] },
  { joins: ["Аа"], copy2: ["Он наша мама.", "Ми мали лимони.", "Анна шила мамі.", "Лілі і Ніл малі.", "Ніна мила машини."] },
];
const spreads = (letters, revision) => [
  ...letters.flatMap(([letter, joins, words, capJoins, capWords, copy]) => [
    { spread: true, title: letter, main: letter, joins: joins.split(" "), words: words.split(" ") },
    { spread: true, title: letter.toUpperCase(), main: letter.toUpperCase(), joins: capJoins.split(" "), words: capWords.split(" "), copy },
  ]),
  ...revision.map((p) => ({ spread: true, title: "Повторення", ...p })),
];

const out = {
  note: "Готовые тетради украинского языка (docs/propis2-uk.md, «Готовые тетради»): собирает tools/propis2/build-uk-kits.mjs (не править руками).",
  page: { gridKind: "uk", format: "a5" },
  kits: [{
    id: "uk-1", title: "Зошит 1: и і ш л м н о а", group: "Крок за кроком",
    description: "Розворот на кожну літеру: мала з’єднується в склади та слова, велика — в імена й перші речення. Наприкінці чотири сторінки повторення.",
    pages: spreads(NOTEBOOK_1, REVISION_1),
  }, {
    id: "uk-letters", title: "Літери", group: "Абетка",
    description: "Сторінка на кожну літеру, від простих до складних: мала й велика, з’єднання та слова. Обведи, а потім напиши самостійно.",
    pages: LETTERS.map(([letter, joins, words]) => ({ title: letter, letter, joins: joins.split(" "), words: words.split(" ") })),
  }],
};
writeFileSync(fileURLToPath(new URL("./uk-kits.json", import.meta.url)), JSON.stringify(out, null, 1) + "\n");
console.log(`wrote ${out.kits.map((k) => k.pages.length).join(" + ")} pages → tools/propis2/uk-kits.json`);
