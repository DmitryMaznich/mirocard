// «Буквы и звуки» (phonetic_analysis) — docs/letters-and-sounds.md.
// Cards are letters ({ conceptId: "М", letter: "М" }): the adult picks the
// letters the child has learned, every task is built from them. Words with
// pictures come from mode.words (tools/phonetic_analysis/words.json):
//   targets [{ letter, position }] — letters whose SOUND equals the letter here
//   aligned — one letter = one sound, so the sound scheme's cells can show the word
//   only "letter" | "lotto" — usable only for «which letter does it start with»
import { shuffle } from "@/shared/utils/shuffle";
import { pickDistractorLetters } from "./phoneticDistractors";
import { allSyllables, lookalikeSyllables, syllablesOf } from "./syllables";

// The lesson loops until the adult ends it; a long queue keeps the round from
// coming back to the same words soon (the session cycles the queue).
const DEFAULT_COUNT = 40;
const LOTTO_BOARDS = 10;
const LOTTO_SIZE = 9;
// Words that name the same picture: never on one lotto board.
const SAME_PICTURE = [["кот", "кошка"], ["машина", "такси"], ["мяч", "футбол"], ["шуба", "пальто"], ["чай", "чашка"]];

const needMore = (text) => [{ type: "pa_need_more", text }];
const hasPicture = (w) => Boolean(w.image || w.emoji);

// A shuffled cycle of `length`, never the same item twice in a row.
export function cycle(items, length) {
  const out = [];
  while (out.length < length && items.length) {
    let order = shuffle(items);
    if (order.length > 1 && order[0] === out[out.length - 1]) order = [...order.slice(1), order[0]];
    out.push(...order);
  }
  return out.slice(0, length);
}

export function lettersOf(cards) {
  return [...new Set((cards ?? []).map((c) => c?.letter ?? c?.conceptId).filter(Boolean))];
}

// Wrong letters for a tray: one easily confused with the target (б/п, с/ш),
// the rest from the learned letters, then from the whole alphabet.
export function distractors(target, learned, count) {
  const out = [];
  const add = (l) => { if (l && l !== target && !out.includes(l) && out.length < count) out.push(l); };
  pickDistractorLetters(target.toLowerCase(), 3).map((l) => l.toUpperCase()).filter((l) => learned.includes(l)).forEach(add);
  shuffle(learned).forEach(add);
  pickDistractorLetters(target.toLowerCase(), count + 2).map((l) => l.toUpperCase()).forEach(add);
  return out;
}

const targetOf = (word, letter) => word.targets?.find((t) => t.letter === letter);
const indexOf = (word, letter) => word.word.toUpperCase().indexOf(letter);

function schemeTask(step, kind, word, letter, extra = {}) {
  return {
    type: "pa_scheme",
    step,
    kind, // "chip" — where is the sound; "letter" — which letter; "all" — every letter
    conceptId: letter,
    letter,
    word,
    letters: [...word.word.toUpperCase()],
    ...extra,
  };
}

// «Где звук?» → «Где может быть звук: Начало · Середина · Конец» (owner, 2026-11-19 —
// «Начало или конец» / «Везде» said nothing): a cell for every sound, all open; the
// sound is in one of the chosen places, the places in equal shares, and the child
// taps its cell.
const POSITIONS = ["start", "middle", "end"];
const PLACE_NAME = { start: "в начале", middle: "в середине", end: "в конце" };
// «Для выбранных букв нет слов со звуком в конце. Чтобы он был, добавьте любую из букв: К, Т, А…»
function placesNotice(words, empty) {
  return empty.map((p) => {
    const count = new Map();
    for (const w of words) if (w.aligned) for (const t of w.targets ?? []) if (t.position === p) count.set(t.letter, (count.get(t.letter) ?? 0) + 1);
    const letters = [...count].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([L]) => L).join(", ");
    return `Для выбранных букв нет слов со звуком ${PLACE_NAME[p]}. Чтобы он был, добавьте в «Изменить» любую из букв: ${letters}.`;
  }).join(" ");
}
function positionTasks(words, learned, count, places) {
  const chosen = POSITIONS.filter((p) => places.includes(p));
  const pool = learned.flatMap((L) => words.filter((w) => w.aligned && chosen.includes(targetOf(w, L)?.position)).map((w) => ({ w, L, at: targetOf(w, L).position })));
  const byPlace = chosen.map((p) => [p, pool.filter((x) => x.at === p)]);
  const groups = byPlace.map(([, g]) => g).filter((g) => g.length);
  // A chosen place with no word for the learned letters is said out loud, not
  // skipped silently (owner, 2026-11-19: «Конец» on, and 20 tasks in a row on the
  // start — few letters end a word cleanly, none of Б В Г Д Ж З Е Ё Ю Я do).
  const empty = byPlace.filter(([, g]) => !g.length).map(([p]) => p);
  const notice = empty.length ? [{ type: "pa_need_more", text: placesNotice(words, empty), canContinue: groups.length > 0 }] : [];
  if (!groups.length) return notice;
  const share = Math.ceil(count / groups.length);
  return [...notice, ...shuffle(groups.flatMap((g) => cycle(g, share))).slice(0, count)
    .map(({ w, L }) => schemeTask(4, "chip", w, L, { layout: "cells", answer: indexOf(w, L) }))];
}

// Voiced ↔ voiceless pairs (owner, 2026-11-19): the wrong letters in «Буквы в клетки»
// are first the pairs of the word's consonants — КОТ → Г, Д; СУП → З, Б — the mix-up
// a child really makes. Learned pairs come first; an unlearned one only if no learned
// pair is left (a letter the child doesn't know is ruled out without listening).
const PAIR = { Б: "П", П: "Б", В: "Ф", Ф: "В", Г: "К", К: "Г", Д: "Т", Т: "Д", Ж: "Ш", Ш: "Ж", З: "С", С: "З" };
export function pairedExtras(letters, learned, count, fallbackFrom) {
  const pairs = shuffle([...new Set(letters.map((c) => PAIR[c]).filter((p) => p && !letters.includes(p)))]);
  const out = [...pairs.filter((p) => learned.includes(p)), ...pairs.filter((p) => !learned.includes(p))];
  for (const l of distractors(fallbackFrom, learned, count + letters.length)) if (!letters.includes(l) && !out.includes(l)) out.push(l);
  return out.slice(0, count);
}

// «Буквы в клетки» → «Последняя буква»: the last cell only.
function lastLetterTasks(words, learned, count) {
  const pool = learned.flatMap((L) => words.filter((w) => w.aligned && targetOf(w, L)?.position === "end").map((w) => ({ w, L })));
  if (!pool.length) return needMore("Нет слов, которые кончаются на выбранные буквы. Добавьте буквы в «Изменить».");
  return cycle(pool, count).map(({ w, L }) => schemeTask(3, "letter", w, L, {
    layout: "cells", answer: w.word.length - 1, closed: "inner", tray: shuffle([L, ...pairedExtras([L], learned, 2, L)]),
  }));
}

// «Буквы в клетки» → «Всё слово»: short words made only of learned letters.
function allLettersTasks(words, learned, count) {
  const pool = words.filter((w) => w.aligned && w.word.length <= 5 && [...w.word.toUpperCase()].every((c) => learned.includes(c)));
  if (!pool.length) return needMore("Нет коротких слов только из выбранных букв. Добавьте буквы в «Изменить».");
  return cycle(pool, count).map((w) => {
    const letters = [...w.word.toUpperCase()];
    const extra = pairedExtras(letters, learned, 2, letters[0]);
    return schemeTask(6, "all", w, letters[0], { layout: "cells", tray: shuffle([...letters, ...extra]) });
  });
}

// «Набери слово ★» (owner, 2026-11-29): the word is typed on a full ЙЦУКЕН keyboard,
// letter by letter into the cells, made only of learned letters (Ь Ъ are no cards: always allowed).
// «Слова» (2026-12-20): «Как слышим» — spelled as heard (`typeable`, words.src.py: no unstressed
// О Е Я Э, no devoicing — «лодка», «хлеб», no жи ши ци): typed by ear, «сабака» must not be a
// «mistake»; «С ловушками» — only words with a letter not as heard (`traps`: безударная, оглушение,
// ЖИ ШИ, Ь, Е Ё Ю Я = two sounds, a silent consonant). «Длина»: 3–4 → 5–6 → 7+ letters, or all.
// Only words with a recording — the owner wants no speech synthesis here. Words without a
// picture (`typeOnly`, most of the 2026-12-20 bank) come only with «Образец: Только звук».
export const TYPE_LENGTHS = { short: [3, 4], medium: [5, 6], long: [7, 99], all: [1, 99] };
function typeWordTasks(words, learned, count, params) {
  const picture = params.picture !== "no";
  const traps = params.spelling === "traps";
  const [min, max] = TYPE_LENGTHS[params.length] ?? TYPE_LENGTHS.all;
  const known = (c) => c === "Ь" || c === "Ъ" || learned.includes(c);
  const pool = words.filter((w) => w.audio && (traps ? !w.typeable : w.typeable)
    && w.word.length >= min && w.word.length <= max
    && (!picture || hasPicture(w))
    && [...w.word.toUpperCase()].every(known));
  if (!pool.length) {
    const withoutPicture = picture && words.some((w) => w.audio && (traps ? !w.typeable : w.typeable)
      && w.word.length >= min && w.word.length <= max && [...w.word.toUpperCase()].every(known));
    return needMore(withoutPicture
      ? "Для таких слов картинок пока нет. Поставьте «Образец: Только звук» — слово будет звучать."
      : "Нет слов только из выбранных букв. Добавьте буквы или выберите другую длину в «Изменить».");
  }
  return cycle(pool, count).map((w) => {
    const letters = [...w.word.toUpperCase()];
    return { type: "pa_type_word", conceptId: letters[0], letter: letters[0], word: w, letters, picture };
  });
}

// Lotto, like the board game (owner, 2026-11-18): a 3×3 board of pictures and
// a card for every picture — the board closes completely. The pictures are spread
// over the learned letters in turn, so with few letters a letter repeats (two
// «М» cards, two pictures on М — any «М» fits either, the check is the letter).
// «Буква: первая / последняя» (2026-11-19): the key letter is the word's first
// letter, or its last one — only words whose last sound IS that letter (no «дуб»
// with its [п], no «мышь» ending on Ь, no unstressed final vowel: targets "end").
// Each board word carries its key letter as `lottoLetter`.
const lastKey = (w) => w.aligned && w.targets?.find((t) => t.position === "end")?.letter;
export function lottoBoard(words, learned, by = "first") {
  const keyOf = by === "last" ? lastKey : (w) => w.firstLetter;
  const byLetter = new Map();
  for (const w of shuffle(words)) {
    const L = keyOf(w);
    if (L && learned.includes(L)) byLetter.set(L, [...(byLetter.get(L) ?? []), { ...w, lottoLetter: L }]);
  }
  const letters = shuffle([...byLetter.keys()]);
  if (letters.length < 2) return null;
  const clash = (a, b) => SAME_PICTURE.some((g) => g.includes(a.word) && g.includes(b.word));
  const board = [];
  for (let round = 0; board.length < LOTTO_SIZE; round += 1) {
    let added = false;
    for (const L of letters) {
      if (board.length === LOTTO_SIZE) break;
      const w = byLetter.get(L).find((c) => !board.some((b) => b.id === c.id || clash(b, c)));
      if (w) { board.push(w); added = true; }
    }
    if (!added) break;
  }
  const pairs = board.map((w) => ({ letter: w.lottoLetter, wordId: w.id }));
  return { board: shuffle(board), cards: shuffle(board.map((w) => w.lottoLetter)), pairs, by };
}

// «Картинки на буквы» — the same board turned round: 9 letter squares (one per
// picture, so a letter may repeat) and the 9 pictures to put on them.
export function reverseLottoBoard(words, learned, by = "first") {
  const b = lottoBoard(words, learned, by);
  if (!b) return null;
  return { letters: shuffle(b.board.map((w) => w.lottoLetter)), pictures: shuffle(b.board), pairs: b.pairs, by };
}

function lottoTasks(words, learned, direction, by) {
  const reverse = direction === "pictures";
  const boards = [];
  for (let i = 0; i < LOTTO_BOARDS; i += 1) {
    const b = reverse ? reverseLottoBoard(words, learned, by) : lottoBoard(words, learned, by);
    if (b) boards.push({ type: reverse ? "pa_lotto_reverse" : "pa_lotto", conceptId: b.pairs[0].letter, ...b });
  }
  return boards.length ? boards : needMore(by === "last"
    ? "Для лото по последней букве нужно хотя бы 2 буквы, на которые кончаются слова (К, Т, А, Р, С, М…). Добавьте буквы в «Изменить»."
    : "Для лото нужно хотя бы 2 буквы. Добавьте буквы в «Изменить».");
}

// What a «Найди…» / «Что пропало?» task is made of: the learned letters, or the
// syllables built from them (syllables.js) — «Что искать: Буквы / Слоги».
// A syllable is used only if the deck has its recording (mode.syllableSounds), when the
// deck has any: a silent one among voiced ones looks like a fault (owner rejected
// БЕ ХЭ ХЕ ЩО takes, 2026-11-19). Without recordings at all — every syllable.
function unitsOf(learned, unit, voiced) {
  if (unit !== "syllables") return learned;
  const all = syllablesOf(learned);
  return voiced?.size ? all.filter((s) => voiced.has(s)) : all;
}
const NEED_SYLLABLES = "Для слогов нужна хотя бы одна согласная и одна гласная. Добавьте буквы в «Изменить».";

// Capitals alike in print (as on the tiles). «Найди букву» with the letter shown is a match
// by eye, so its lookalikes are by shape (Ш–Щ, П–Н); with «Только звук» — by sound (Ш–Ж,
// Б–П: distractors). Owner, 2026-12-25: Ж next to Ш is no trap for the eye.
export const SHAPE_ALIKES = {
  А: ["Д", "Л", "Я"], Б: ["В", "Ь", "Р"], В: ["Б", "З", "Р"], Г: ["Т", "П", "Е"], Д: ["Л", "А"],
  Е: ["Ё", "Э", "Г"], Ё: ["Е"], Ж: ["Х", "К"], З: ["Э", "В", "Е"], И: ["Й", "Н", "П"], Й: ["И"],
  К: ["Ж", "Х", "Н"], Л: ["Д", "А", "П"], М: ["Л", "Н", "А"], Н: ["П", "И"], О: ["С", "Ю"],
  П: ["Н", "И", "Л", "Г"], Р: ["Ь", "В", "Б", "Я"], С: ["О", "Э", "Е"], Т: ["Г", "П"], У: ["Ч", "Х"],
  Ф: ["О", "Ж", "Ю"], Х: ["Ж", "К", "У"], Ц: ["Щ", "Ш"], Ч: ["У", "Ц"], Ш: ["Щ", "И", "Ц"],
  Щ: ["Ш", "Ц"], Ь: ["Ъ", "Б", "Р"], Ъ: ["Ь", "Б"], Ы: ["Ь"], Э: ["З", "С", "Е"], Ю: ["О", "Ы", "Я"],
  Я: ["Ю", "Р", "А"],
};
// Families of print shapes: the second tier after SHAPE_ALIKES. A match by eye needs no learned
// letter, so lookalikes come from the whole alphabet (owner, 2026-12-27: with 12 learned letters
// Ш got Т А У С Р — nothing alike).
const SHAPE_FAMILIES = [
  "ИЙНПШЩЦМЛД", // upright strokes and bars
  "ОСЭЕЁЗЮФ", // ovals and half-ovals
  "БВРЬЪЫЯ", // an upright with a loop
  "ЖХКУЧА", // slanting strokes
  "ГТПЕ", // a bar on top
];
export function shapeAlikes(target, learned, count) {
  const out = [];
  const add = (l) => { if (l && l !== target && !out.includes(l) && out.length < count) out.push(l); };
  const learnedFirst = (list) => { const sh = shuffle(list); return [...sh.filter((l) => learned.includes(l)), ...sh.filter((l) => !learned.includes(l))]; };
  learnedFirst(SHAPE_ALIKES[target] ?? []).forEach(add);
  learnedFirst([...new Set(SHAPE_FAMILIES.filter((f) => f.includes(target)).join(""))]).forEach(add);
  shuffle(learned).forEach(add);
  shuffle(Object.keys(SHAPE_ALIKES)).forEach(add);
  return out;
}
// Wrong options close to the target: for a letter — alike in shape (the letter is shown) or in
// sound («Только звук»), for a syllable — its reversal, the same consonant or the same vowel.
function lookalikes(target, learned, count, show) {
  if (target.length > 1) return lookalikeSyllables(target, learned, count);
  return show === "sound" ? distractors(target, learned, count) : shapeAlikes(target, learned, count);
}
// Wrong options unlike the target («Легко»): for a syllable, no shared letter.
function unlike(target, units, count) {
  const far = (u) => u !== target && ![...u].some((ch) => target.includes(ch));
  const pool = shuffle(units.filter(far));
  const extra = target.length > 1 ? shuffle(allSyllables().filter(far)) : shuffle("АМСОУХШЛНК".split("").filter(far));
  return [...pool, ...extra].filter((u, i, a) => a.indexOf(u) === i).slice(0, count);
}

// «Найди букву»: the letter (or syllable) is shown, find it — «Легко» among 3 unlike,
// «Средне» among 6 with lookalikes, «Трудно» every copy on a field (the former mode
// «Найди все», merged in as a level by the owner, 2026-11-18).
// «Образец: Только звук» (owner, 2026-12-25): no letter on top, only its sound — find the letter
// by ear. Only units with a recording (the owner's own, tools/phonetic_analysis/sounds).
const NEED_SOUNDS = "Для «Только звук» нужны буквы со звуком — Ъ и Ь звука не имеют. Добавьте буквы в «Изменить».";
function findLetterTasks(learned, count, difficulty, unit, voiced, show, hasVoice) {
  let units = unitsOf(learned, unit, voiced);
  if (!units.length) return needMore(NEED_SYLLABLES);
  const bySound = show === "sound";
  if (bySound) { units = units.filter(hasVoice); if (!units.length) return needMore(NEED_SOUNDS); }
  const extra = bySound ? { show: "sound" } : {};
  if (difficulty === "hard") return findAllTasks(units, learned, count, show).map((t) => ({ ...t, ...extra }));
  const medium = difficulty === "medium";
  return cycle(units, count).map((L) => ({
    type: "pa_find_letter", conceptId: L, letter: L, ...extra,
    options: shuffle([L, ...(medium ? lookalikes(L, learned, 5, show) : unlike(L, units, 2))]),
  }));
}

// «Найди все»: a field (5×5 letters, 4×4 syllables), find every copy.
function findAllTasks(units, learned, count, show) {
  return cycle(units, Math.min(count, 15)).map((L) => {
    const syllable = L.length > 1;
    const size = syllable ? 16 : 25;
    const n = (syllable ? 3 : 4) + Math.floor(Math.random() * 2);
    const others = lookalikes(L, learned, 4, show);
    const field = shuffle([...Array(n).fill(L), ...Array.from({ length: size - n }, (_, i) => others[i % others.length])]);
    return { type: "pa_find_all", conceptId: L, letter: L, field, total: n, cols: syllable ? 4 : 5 };
  });
}

// «Что пропало?» (owner, 2026-11-19): a row of 3, 4 or 5 cards to look at, they turn over,
// one is gone — pick it among 3 options (it and two lookalikes not in the row).
const MISSING_SIZE = { easy: 3, medium: 4, hard: 5 };
function missingTasks(learned, count, difficulty, unit, voiced) {
  const units = unitsOf(learned, unit, voiced);
  if (unit === "syllables" && !units.length) return needMore(NEED_SYLLABLES);
  if (units.length < 3) return needMore("Для «Что пропало?» нужно хотя бы 3 разных карточки. Добавьте буквы в «Изменить».");
  const n = Math.min(MISSING_SIZE[difficulty] ?? 3, units.length);
  return cycle(units, count).map((gone) => {
    const row = shuffle([gone, ...shuffle(units.filter((u) => u !== gone)).slice(0, n - 1)]);
    const wrong = lookalikes(gone, learned, 8).filter((u) => !row.includes(u)).slice(0, 2);
    return { type: "pa_missing", conceptId: gone, letter: gone, row, missing: row.indexOf(gone), options: shuffle([gone, ...wrong]) };
  });
}

// The same item never twice in a row: each repeat is swapped with an item elsewhere whose move
// makes no new repeat on either side (2026-12-24: a one-pass swap left «мороз, мороз» now and then).
export function spreadOut(list, key = (x) => x) {
  const out = [...list];
  const ok = (i, item) => (i === 0 || key(out[i - 1]) !== key(item)) && (i === out.length - 1 || key(out[i + 1]) !== key(item));
  for (let i = 1; i < out.length; i += 1) {
    if (key(out[i]) !== key(out[i - 1])) continue;
    for (let j = 0; j < out.length; j += 1) {
      if (Math.abs(j - i) <= 1 || key(out[j]) === key(out[i])) continue;
      const a = out[i], b = out[j];
      out[i] = b; out[j] = a;
      if (ok(i, b) && ok(j, a)) break;
      out[i] = a; out[j] = b;
    }
  }
  return out;
}

// «Какую букву пишем?» (mode 7, docs/letters-and-sounds.md §4а): the last letter of the word is
// a paired consonant, the child picks it between the pair (З/С …). Words carry `check`
// (words.src.py CHECK): the check word «один — много», `trap` — written voiced though heard
// voiceless (глаз), else a control word written as heard (нос). About a third are control
// words, always: without them the child learns «press the one you don't hear».
// «Пары»: which pairs; «Слова: Новые» — only the held-out words (`check.holdout`), the test
// that the child checks by the rule and doesn't just remember the word.
export const VOICE_PAIRS = ["ЗС", "БП", "ГК", "ДТ", "ЖШ", "ВФ"];
export function voicePairTasks(words, count, params = {}) {
  const pairs = Array.isArray(params.pairs) && params.pairs.length ? params.pairs : ["ЗС"];
  const fresh = params.words === "new";
  const pool = words.filter((w) => w.check && pairs.includes(w.check.pair) && Boolean(w.check.holdout) === fresh);
  if (!pool.length) return needMore(fresh
    ? "Для выбранных пар новых слов нет. Добавьте пары в «Изменить»."
    : "Для выбранных пар нет слов. Добавьте пары в «Изменить».");
  const traps = pool.filter((w) => w.check.trap);
  const controls = pool.filter((w) => !w.check.trap);
  const nControls = traps.length ? (controls.length ? Math.round(count / 3) : 0) : count;
  const picked = [...cycle(traps, count - nControls), ...cycle(controls, nControls)];
  const order = spreadOut(shuffle(picked), (w) => w.id);
  const hint = params.hint === "always" ? "always" : "after_error";
  return order.map((w) => {
    const letters = [...w.word.toUpperCase()];
    const at = w.word.replace(/ь$/, "").length - 1;
    return {
      type: "pa_voice_pair", conceptId: w.check.letter, letter: w.check.letter, word: w, letters, at,
      pair: [...w.check.pair], check: w.check, hint,
    };
  });
}

export function generateTasks(mode, cards, _sessionSize, params = {}) {
  const learned = lettersOf(cards);
  // Mode 7 is built from its pairs, not from the learned letters.
  if (!learned.length && mode?.type !== "pa_voice_pair") return [];
  const count = DEFAULT_COUNT; // a stored «Заданий в занятии» from deck ≤ 2.4 is ignored
  // Every other mode shows the picture; «Набери слово ★» also takes words without one.
  const words = (mode?.words ?? []).filter((w) => mode?.type === "pa_type_word" || hasPicture(w));
  // The letter's sound (mode.sounds: letter → file) goes with «Где звук?»: it plays
  // before the word, and a tap on the letter in the question repeats it.
  // A letter's or a syllable's recording (mode.sounds / mode.syllableSounds: text → file).
  const voiceOf = (u) => (u?.length > 1 ? mode?.syllableSounds?.[u] : mode?.sounds?.[u]);
  const voiced = new Set(Object.keys(mode?.syllableSounds ?? {}));
  const hasVoice = (u) => !!voiceOf(u);
  const tasks = build(mode?.type, words, learned, count, params, voiced, hasVoice).map((t) => {
    if (t.kind === "chip" || t.type === "pa_find_letter" || t.type === "pa_find_all") return voiceOf(t.letter) ? { ...t, sound: voiceOf(t.letter) } : t;
    if (t.type === "pa_missing") return { ...t, sounds: Object.fromEntries([...t.row, ...t.options].map((u) => [u, voiceOf(u)]).filter(([, f]) => f)) };
    return t;
  });
  const run = Math.random().toString(36).slice(2, 7);
  return tasks.map((t, i) => ({ ...t, taskId: `${t.type}_${run}_${i}` }));
}

function build(type, words, learned, count, params, voiced, hasVoice) {
  switch (type) {
    // «Где звук?» (owner, 2026-11-18): one mode, the place set before the lesson.
    case "pa_where":
      // Older decks stored `position`: «all» = every place, anything else = start and end.
      return positionTasks(words, learned, count, Array.isArray(params.where) && params.where.length ? params.where
        : params.position === "all" ? POSITIONS : ["start", "end"]);
    // «Буквы в клетки»: the last letter only, or the whole word.
    case "pa_all_letters":
      return params.scope === "word" ? allLettersTasks(words, learned, count) : lastLetterTasks(words, learned, count);
    case "pa_type_word": return typeWordTasks(words, learned, count, params);
    case "pa_lotto": return lottoTasks(words, learned, params.direction, params.by === "last" ? "last" : "first");
    case "pa_find_letter": return findLetterTasks(learned, count, params.difficulty, params.unit, voiced, params.show, hasVoice);
    case "pa_missing": return missingTasks(learned, count, params.difficulty, params.unit, voiced);
    case "pa_find_all": return findAllTasks(learned, learned, count);
    case "pa_voice_pair": return voicePairTasks(words, count, params);
    default: return [];
  }
}
