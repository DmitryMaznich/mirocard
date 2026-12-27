// «Буквы и звуки» (phonetic_analysis) deck — docs/letters-and-sounds.md.
// Cards are letters; words with pictures come from words.json (built from
// words.src.py). Pictures: media/<word>.webp when generated, emoji until then.
// Usage: node tools/phonetic_analysis/build.mjs
// Then copy phonetic_analysis.zip to public/decks/phonetic_analysis_v<version>.zip
// and point public/decks/catalog.json at it (CLAUDE.md, "Deck-zip topics").
import JSZip from "jszip";
import { allSyllables } from "../../src/topics/renderers/phonetic_analysis/syllables.js";
import { execSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = join(DIR, "..", "..");
const VERSION = "2.15.0";

// Pictures in a frame / pasted as a small square / with a tiny subject never reach the deck
// (2026-12-21); --skip-picture-check only to build while a reshoot is pending.
if (!process.argv.includes("--skip-picture-check")) {
  try {
    execSync(`node ${JSON.stringify(join(DIR, "check-pictures.mjs"))}`, { stdio: "inherit" });
  } catch {
    console.error("picture check failed — fix or reshoot the pictures above");
    process.exit(1);
  }
}

const words = JSON.parse(readFileSync(join(DIR, "words.json"), "utf8")).words.map((w) => {
  const image = `media/${w.id}.webp`;
  const audio = `audio/${w.id}.mp3`;
  // Mode 7: the check word's recording (generate-check-audio.mjs).
  const checkAudio = w.check && `audio/check/${w.check.word}.mp3`;
  const check = w.check && { ...w.check, audio: existsSync(join(DIR, checkAudio)) ? checkAudio : undefined };
  return { ...w, image: existsSync(join(DIR, image)) ? image : undefined, audio: existsSync(join(DIR, audio)) ? audio : undefined, ...(check ? { check } : {}) };
});

const GROUPS = [
  { id: "vowels", title: "Гласные", letters: "А О У И Ы Э" },
  { id: "iot", title: "Е Ё Ю Я", letters: "Е Ё Ю Я" },
  { id: "consonants", title: "Согласные", letters: "Б В Г Д Ж З Й К Л М Н П Р С Т Ф Х Ц Ч Ш Щ" },
];
const cards = GROUPS.flatMap((g) => g.letters.split(" ").map((L) => ({
  id: `letter_${L}`, conceptId: L, letter: L, label: L, group: g.id, primary: true,
})));

// Mode icons (owner, 2026-11-18): src/topics/renderers/phonetic_analysis/media/icons/<mode id>.svg.
const ICONS = join(ROOT, "src/topics/renderers/phonetic_analysis/media/icons");
const iconOf = (id) => (existsSync(join(ICONS, `${id}.svg`)) ? `media/icons/${id}.svg` : undefined);
const mode = (id, title, methodology, extra = {}) => ({
  // No `finite` and no «Заданий в занятии»: the lesson goes round until the adult
  // ends it, as in the other topics (owner, 2026-11-18).
  id, type: id, evaluation: "instant", paramsScope: "mode",
  ui: { title, ...(iconOf(id) ? { icon: iconOf(id) } : {}) }, methodology, params: {}, ...extra,
});
const withWords = { words };
// Letter sounds (sounds/<letter>.mp3) for «Где звук?», «Найди букву» (incl. «Только звук») and
// «Что пропало?»: the owner's own recording, 2026-12-27, all 31 letters (sound-review/own,
// cut by sound-review/own/cut.py; dictation cuts and generated takes were rejected).
// A letter without a file: only the word is voiced.
// Syllable voice (syllables/<слог>.mp3, generate-syllables.mjs) for «Найди букву» and «Что пропало?».
const syllableSounds = Object.fromEntries(allSyllables()
  .map((S) => [S, `syllables/${S.toLowerCase()}.mp3`]).filter(([, f]) => existsSync(join(DIR, f))));
const UNIT = (label) => ({ type: "enum", label: { ru: label }, values: ["letters", "syllables"], labels: { ru: { letters: "Буквы", syllables: "Слоги" } }, default: "letters" });
const sounds = Object.fromEntries([..."АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЫЭЮЯ"]
  .map((L) => [L, `sounds/${L.toLowerCase()}.mp3`]).filter(([, f]) => existsSync(join(DIR, f))));

const topic = {
  meta: {
    id: "phonetic_analysis",
    version: VERSION,
    renderer: "phonetic_analysis",
    conceptNoun: "letters", // the launch screen says «Буквы», not «Карточки» / «Понятия» (owner, 2026-11-19)
    showSelectedConcepts: true, // the launch screen shows the chosen letters themselves, not progress dots (2026-11-19)
    numberedModes: true, // mode titles carry their numbers; the mode list shows them (owner, 2026-11-18)
    title: { ru: "Буквы и звуки", en: "Letters and Sounds" },
    avatar: "media/avatar.svg",
    groups: Object.fromEntries(GROUPS.map((g) => [g.id, { ru: g.title }])),
    about: {
      description: "Повторение пройденных букв и звуков. Узнать букву, найти её среди других; услышать звук в слове и показать, где он: в начале, в конце, в середине. Под картинкой — звуковая схема: одна клетка = один звук.",
      goals: [
        "Узнавать пройденные буквы среди похожих.",
        "Слышать звук в начале, в конце и в середине слова.",
        "Знать, с какой буквы начинается и какой кончается слово (основа диктанта).",
      ],
      finalGoal: "Ребёнок слышит, где в слове звук, и знает, какая это буква.",
      flow: [
        "В «Изменить» отметьте пройденные буквы — все задания строятся только из них.",
        "1 — повтор букв и слогов, 5 «Что пропало?» — тоже. 2 «Где звук?»: начало → конец → середина (кнопки «Где может быть звук»). 3 «Лото» — первая буква. 4 «Буквы в клетки»: Последняя буква → Всё слово. 6 «Какую букву пишем?» — звонкая или глухая на конце слова. 7 «Набери слово ★» — потом: слово на полной клавиатуре, с картинкой → на слух, короткие → длинные, как слышим → с ловушками (после режима 6).",
        "Слово звучит само; нажать на картинку — ещё раз. В «Где звук?» перед словом звучит сам звук (пока у гласных), нажать на букву в вопросе — ещё раз.",
      ],
    },
  },
  cards,
  modes: [
    mode("pa_find_letter", "1. Найди букву", {
      summary: "Буква или слог показаны (или только звучат) — найти такие же: среди 3, среди 6 или все на поле.",
      text: "«Что искать»: буквы или слоги (слоги собираются сами из пройденных букв: согласная + гласная — МА, МО, СУ…). «Образец»: «Буква и звук» — сверху буква, она звучит (нажать — ещё раз), ребёнок находит такую же глазами; «Только звук» — сверху только кнопка со звуком, букву надо найти на слух (после неверного нажатия звук повторяется). «Легко» — найти среди 3 непохожих. «Средне» — среди 6, есть похожие: когда буква показана — похожие по написанию (Ш — Щ, П — Н), когда только звучит — по звучанию (Ш — Ж, Б — П); для слогов — перевёртыш (АМ), та же согласная (МО), та же гласная (НА). «Трудно» — поле, найти все такие; кружки сверху показывают, сколько осталось. Неверная карточка вздрагивает и бледнеет, верная зеленеет.",
      goal: "Узнавать пройденные буквы и слоги целиком и по звуку, различать похожие.",
      tips: ["Сначала «Буква и звук», потом «Только звук» на «Легко»: на слух найти букву труднее, чем глазами."],
      duration: "2–3 минуты",
    }, { sounds, syllableSounds, params: { unit: UNIT("Что искать"), show: { type: "enum", label: { ru: "Образец" }, values: ["letter", "sound"], labels: { ru: { letter: "Буква и звук", sound: "Только звук" } }, default: "letter" }, difficulty: { type: "enum", label: { ru: "Сложность" }, values: ["easy", "medium", "hard"], labels: { ru: { easy: "Легко", medium: "Средне", hard: "Трудно" } }, default: "easy" } } }),
    mode("pa_where", "2. Где звук?", {
      summary: "Нажать на клетку, где в слове звук.",
      text: "Сначала звучит звук, потом слово (нажать на букву в вопросе — звук ещё раз, на картинку — слово). Под картинкой клетка на каждый звук слова, все открыты; ребёнок нажимает на клетку, где звук, — там появляется фишка. «Где может быть звук» — включите места: начало, середина, конец (можно несколько); задания делятся между ними поровну. Начинают с начала, потом конец, середина — последней. После ответа в клетках появляется слово: видно, где эта буква. Ошибка — палец показывает, где звук, ребёнок нажимает ещё раз.",
      goal: "Слышать, где в слове звук: начало, конец, середина.",
      duration: "2–3 минуты",
    }, { ...withWords, sounds, params: { where: { type: "multi", label: { ru: "Где может быть звук" }, values: ["start", "middle", "end"], labels: { ru: { start: "Начало", middle: "Середина", end: "Конец" } }, default: ["start", "end"] } } }),
    mode("pa_lotto", "3. Лото", {
      summary: "Буквы на картинки или картинки на буквы — направление выбирается перед занятием.",
      text: "Как настольное лото: поле 3×3 закрывается целиком. «Буквы на картинки»: 9 картинок на поле и по букве на каждую — букву кладут на картинку, которая с неё начинается. «Картинки на буквы»: 9 букв на поле и 9 картинок — картинку кладут на её первую букву. Если пройдено мало букв, буква повторяется: любая «М» подходит к любой картинке на М. «Буква: последняя» — то же по последней букве слова: только слова, где последний звук и есть эта буква (без «дуб», где слышится [п], без мягкого знака и безударной гласной на конце); разложенная буква ложится в правый нижний угол картинки — «конец», первая — в левый верхний. Нажать на картинку — услышать слово. Поле за полем, пока взрослый не закончит занятие.",
      goal: "Сравнивать первые звуки слов и находить слово на заданную букву.",
      duration: "3 минуты",
    }, { ...withWords, params: {
      by: { type: "enum", label: { ru: "Буква" }, values: ["first", "last"], labels: { ru: { first: "Первая", last: "Последняя" } }, default: "first" },
      direction: { type: "enum", label: { ru: "Направление" }, values: ["letters", "pictures"], labels: { ru: { letters: "Буквы на картинки", pictures: "Картинки на буквы" } }, default: "letters" },
    } }),
    mode("pa_all_letters", "4. Буквы в клетки", {
      summary: "Перетащить буквы в клетки звуковой схемы: последнюю букву или всё слово.",
      text: "«Последняя буква»: клетка на каждый звук, внутренние закрыты — перетащить последнюю букву в последнюю клетку; только слова, где последний звук совпадает с буквой (без «дуб» — там слышится [п]). «Всё слово»: короткие слова только из пройденных букв, плюс 1–2 лишние буквы — в первую очередь парные к согласным слова (звонкая ↔ глухая: к «КОТ» — Г и Д), то же для последней буквы; можно нажимать на буквы по порядку или перетаскивать в нужную клетку.",
      goal: "Слышать звук и знать его букву — от последнего звука к полному анализу слова.",
      duration: "3 минуты",
    }, { ...withWords, params: { scope: { type: "enum", label: { ru: "Что вставлять" }, values: ["last", "word"], labels: { ru: { last: "Последняя буква", word: "Всё слово" } }, default: "last" } } }),
    mode("pa_missing", "5. Что пропало?", {
      summary: "Запомнить ряд карточек — одна пропадёт, найти её среди трёх.",
      text: "Буквы или слоги из пройденных. Ряд карточек звучит по очереди, через несколько секунд карточки переворачиваются, и одна исчезает. Ребёнок выбирает пропавшую из трёх вариантов (два других похожи на неё и в ряду не было). Ошибка — вариант вздрагивает и бледнеет; после двух ошибок ряд на секунду открывается снова. «Сколько запомнить» — 3, 4 или 5 карточек в ряду.",
      goal: "Узнавать букву и слог целиком и удерживать в памяти ряд из 3–5 карточек.",
      duration: "3 минуты",
    }, { sounds, syllableSounds, params: { unit: UNIT("Что"), difficulty: { type: "enum", label: { ru: "Сколько запомнить" }, values: ["easy", "medium", "hard"], labels: { ru: { easy: "3", medium: "4", hard: "5" } }, default: "easy" } } }),
    // «Какую букву пишем?» goes before the star task (owner, 2026-12-24): it prepares «С ловушками».
    mode("pa_voice_pair", "6. Какую букву пишем?", {
      summary: "Последняя буква слова — звонкая или глухая: выбрать из пары (З или С, Б или П…). Ошибся — подсказка «скажи: много».",
      text: "Слово звучит само; под картинкой слово клетками, последняя согласная пустая, внизу две кнопки — только пара (З С, Б П, Г К, Д Т, Ж Ш, В Ф). Глаз — слышим [с], пишем З: проверка «один — много» — глаза. Около трети заданий — слова, где пишем как слышим (нос — носы): без них ребёнок выучит «жми не то, что слышишь». Подсказки до ответа нет. Ошибка: буква краснеет и гаснет, появляется и звучит проверочное слово с выделенной буквой, нужная кнопка светится — ребёнок нажимает её сам; звезды за это задание нет, слово вернётся через 3 задания. Верно сразу — слово и проверочное звучат всё равно. «Подсказка: Сразу» — проверочное слово видно с начала: только первые 1–2 занятия, чтобы показать правило. «Пары»: начинайте с З–С, потом Б–П, Г–К, потом остальные. «Слова: Новые» — 10 слов, которых не было в занятиях: решает их с первого раза — значит проверяет, а не помнит. Потом — «Набери слово ★ → С ловушками».",
      goal: "Знать, что на конце слова звонкая согласная слышится глухой, и проверять букву словом «много».",
      duration: "3 минуты",
    }, { words: words.filter((w) => w.check), params: {
      pairs: { type: "multi", label: { ru: "Пары" }, values: ["ЗС", "БП", "ГК", "ДТ", "ЖШ", "ВФ"], labels: { ru: { ЗС: "З–С", БП: "Б–П", ГК: "Г–К", ДТ: "Д–Т", ЖШ: "Ж–Ш", ВФ: "В–Ф" } }, default: ["ЗС"] },
      hint: { type: "enum", label: { ru: "Подсказка" }, values: ["after_error", "always"], labels: { ru: { after_error: "После ошибки", always: "Сразу" } }, default: "after_error" },
      words: { type: "enum", label: { ru: "Слова" }, values: ["known", "new"], labels: { ru: { known: "Обычные", new: "Новые" } }, default: "known" },
    } }),
    mode("pa_type_word", "7. Набери слово ★", {
      summary: "Набрать слово на полной клавиатуре, буква за буквой в клетки; можно без картинки — на слух.",
      text: "Задача со звёздочкой — после «Буквы в клетки». Слово звучит само; под картинкой клетка на каждую букву, ниже клавиатура ЙЦУКЕН со всеми 33 буквами (пройденные не выделяются). Нажатая буква встаёт в следующую клетку, слева направо; набрав слово, ребёнок нажимает большую синюю клавишу Enter (если не нажимает 2 секунды — она начинает пульсировать; нажатая раньше времени — вздрагивает, это не ошибка). Неверная клавиша вздрагивает, клетка остаётся пустой — стирать нечего; после двух ошибок на одной клетке нужная клавиша подсвечивается. Слова только из пройденных букв (Ь и Ъ — всегда). «Слова: Как слышим» — каждая буква читается как звук (без «дуб», безударных гласных); «С ловушками» — в каждом слове есть буква не такая, как слышится: безударная гласная (сова), звонкая на конце (дуб), ЖИ ШИ, мягкий знак, Е Ё Ю Я в начале (ёж — два звука). «Длина»: начинайте с 3–4 букв, потом 5–6 и 7 и больше. «Образец: Только звук» — вместо картинки кнопка «послушать», слово набирают на слух; у большинства новых слов картинок пока нет, они приходят только так.",
      goal: "Вспомнить букву по звуку и найти её на настоящей клавиатуре; потом — заметить, где буква пишется не так, как слышится.",
      duration: "3–5 минут",
    }, { ...withWords, params: {
      spelling: { type: "enum", label: { ru: "Слова" }, values: ["heard", "traps"], labels: { ru: { heard: "Как слышим", traps: "С ловушками" } }, default: "heard" },
      length: { type: "enum", label: { ru: "Длина" }, values: ["short", "medium", "long", "all"], labels: { ru: { short: "3–4 буквы", medium: "5–6 букв", long: "7 и больше", all: "Любая" } }, default: "all" },
      picture: { type: "enum", label: { ru: "Образец" }, values: ["yes", "no"], labels: { ru: { yes: "Картинка", no: "Только звук" } }, default: "yes" },
    } }),
  ],
};

const files = new Set(["media/avatar.svg", ...words.flatMap((w) => [w.image, w.audio, w.check?.audio].filter(Boolean)), ...Object.values(sounds), ...Object.values(syllableSounds)]);
writeFileSync(join(DIR, "topic.json"), `${JSON.stringify(topic, null, 2)}\n`);

console.log("Building renderer…");
execSync("npm run build:renderer", { cwd: ROOT, env: { ...process.env, RENDERER: "phonetic_analysis" }, stdio: "inherit", shell: true });
const dist = join(DIR, "dist");

const zip = new JSZip();
zip.file("topic.json", readFileSync(join(DIR, "topic.json"), "utf8"));
zip.file("renderer", readFileSync(join(dist, "renderer")));
if (existsSync(join(dist, "mirocard2.css"))) zip.file("mirocard2.css", readFileSync(join(dist, "mirocard2.css")));
for (const f of files) zip.file(f, readFileSync(join(DIR, f)));
for (const m of topic.modes) if (m.ui.icon) zip.file(m.ui.icon, readFileSync(join(ICONS, m.ui.icon.replace("media/icons/", ""))));

const out = join(DIR, "phonetic_analysis.zip");
writeFileSync(out, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(`✓ ${out} — v${VERSION}, ${cards.length} letters, ${words.length} words, ${files.size} files`);
