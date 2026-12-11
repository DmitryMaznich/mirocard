import { shuffle } from "@/shared/utils/shuffle";
import { generateLetterTasks } from "../../../handwriting/letters/lettersEngine.js";
import { letterDictationKey, wordDictationKey, textDictationKey, textSentenceDictationKey, splitIntoSentences, splitSentenceAtCommas, textChunkDictationKey, punctuationDictationKey, syllableDictationKey, CAPITAL_CUE_KEY } from "../../../handwriting/dictationAudio.js";
import { cardLetters, topicAlphabet } from "./alphabet.js";
import { buildGlyphMap } from "./pageTask.js";
import { deckLanguages, languageView, pickLanguage, pickStyle } from "./languages.js";

// `propis2`. The constructor is the topic's home screen (src/features/propis2), its session only hands the renderer one "page" task.
// «Узнай букву», «Строчная и заглавная» and «Диктант» are copied from `propis` («Прописи старые») (2026-10-10): the same tasks, the same pairing data
// (LETTER_DATA, filtered to the deck alphabet) and the same recorded dictation; the renderer draws them with this topic's own letters.
export function generateTasks(mode, deckRecord, sessionSize, sessionParams) {
  // a deck with several writing languages (languages.js): the tasks are of the student's language, and say which (the renderer draws them in it)
  const writingLang = deckLanguages(deckRecord) ? pickLanguage(deckRecord, sessionParams?.writingLang) : null;
  const writingStyle = writingLang ? pickStyle(deckRecord, writingLang, sessionParams?.writingStyle) : null;
  if (writingLang) return generateTasksOf(mode, languageView(deckRecord, writingLang, writingStyle), sessionSize, sessionParams).map((t) => ({ ...t, writingLang, ...(writingStyle ? { writingStyle } : {}) }));
  return generateTasksOf(mode, deckRecord, sessionSize, sessionParams);
}

function generateTasksOf(mode, topicRecord, sessionSize, sessionParams) {
  const letters = ["letters_recognize", "letters_case", "dictation"].includes(mode?.type) ? deckLetters(topicRecord).letters : [];
  if (mode?.type === "letters_recognize") {
    const direction = sessionParams?.direction ?? "print_to_written";
    if (direction === "mix") {
      return shuffle([
        ...generateLetterTasks("match_print_to_written", letters),
        ...generateLetterTasks("match_written_to_print", letters),
      ]);
    }
    return generateLetterTasks(direction === "written_to_print" ? "match_written_to_print" : "match_print_to_written", letters);
  }
  if (mode?.type === "letters_case") {
    return (sessionParams?.variant ?? "sort") === "pair"
      ? generateLetterTasks("match_pair", letters, sessionSize, sessionParams ?? {})
      : generateLetterTasks("sort_case", letters);
  }
  if (mode?.type === "dictation") return [dictationTask(topicRecord, sessionParams, mode)];
  return [{
    id: "propis2_page",
    type: "page",
    cardId: "propis2_page",
    conceptId: "propis2_page",
    lines: sessionParams?.lines ?? [],
  }];
}

// As `propis` builds it (propis/engine.js): a random set of items, letters / words / texts (a text dictated sentence by sentence),
// never the same letter twice in a row (А then а); the audio keys are the same recordings.
function dictationTask(topicRecord, sessionParams, mode) {
  // a level the deck switched off (`disabledValues`: «Тексты» since deck 0.8.3, 2026-12-11 — words first) falls back to the default,
  // as the settings screen shows it, even when it was saved before
  const levelDef = mode?.params?.level;
  const asked = sessionParams?.level ?? levelDef?.default ?? "letters";
  const level = levelDef?.disabledValues?.includes(asked) ? (levelDef.default ?? "letters") : asked;
  const repeatLimit = sessionParams?.unlimitedRepeats ? null : (sessionParams?.repeatLimit ?? 3);
  const videoRewardEnabled = Boolean(sessionParams?.videoRewardEnabled);
  const punctuation = Boolean(sessionParams?.punctuation);
  let pool;
  // «Повтор по слогам» (param `syllables`, on by default): only for words
  const syllablesOn = level === "words" && sessionParams?.syllables !== false;
  if (level === "words") {
    pool = (topicRecord?.words ?? []).map((w) => ({ key: wordDictationKey(w), display: w.word, soundSets: w.soundSets, ...(syllablesOn ? { syllableAudio: syllableAudio(w) } : {}) }));
  } else if (level === "texts") {
    pool = (topicRecord?.texts ?? []).map((t) => ({
      key: textDictationKey(t),
      display: t.text,
      sentences: splitIntoSentences(t.text).map((s, i) => ({ key: textSentenceDictationKey(t, i), display: s, chunks: splitSentenceAtCommas(s).map((c, j) => ({ key: textChunkDictationKey(t, i, j), display: c })) })),
    }));
  } else {
    pool = cardLetters(deckLetters(topicRecord)).map((label) => ({ key: letterDictationKey({ label }), display: label }));
  }
  // «Звуки» (param `soundSet`, words only, 2026-12-11; docs/propis2-dictation-sound-sets.md): the words of one contrast
  // (`words[].soundSets`, tools/propis2/soundSets.mjs) — «Какие слова» (`soundSide`): the first side, the second, or both mixed half and half
  const soundSet = level === "words" && sessionParams?.soundSet && sessionParams.soundSet !== "all" ? sessionParams.soundSet : null;
  const askedCount = sessionParams?.itemCount ?? 10;
  let picked;
  if (soundSet) {
    const sides = SOUND_SET_SIDES[soundSet] ?? [];
    const side = sessionParams?.soundSide ?? "mixed";
    const sideWords = (s) => shuffle(pool.filter((item) => item.soundSets?.[soundSet] === s));
    const lists = side === "first" ? [sideWords(sides[0])] : side === "second" ? [sideWords(sides[1])] : sides.map(sideWords);
    picked = interleave(lists, askedCount);
    picked = picked.length > 1 ? shuffle(picked) : picked;
  } else {
    picked = shuffle(pool).slice(0, Math.max(1, Math.min(askedCount, pool.length || 1)));
  }
  const items = noAdjacentRepeats(picked, (item) => (item.display ?? "").toLowerCase()).map(({ soundSets, ...item }) => item);
  if (punctuation) voiceSigns(items, level);
  // «Говорить „с заглавной буквы“» (param `capitalCue`, off by default, 2026-12-06): before a word that starts with a capital the voice
  // says «С заглавной буквы.»; no cue means lowercase (owner: only the capital is announced, there is no «со строчной» clip). Words only:
  // a letter's own clip already says «Заглавная Б», a text's sentence always starts with a capital. A repeat plays the cue again.
  const capitalCue = level === "words" && Boolean(sessionParams?.capitalCue);
  if (capitalCue) cueCapitals(items);
  return { type: "dictation", level, items, repeatLimit, videoRewardEnabled, signsVoiced: punctuation, syllablesOn, capitalCue }; // not `punctuation`: the shared review screen reads that as a list of glyphs
}

// «По слогам» (2026-10-29): the second repeat button plays the word one syllable clip after another (owner's choice over one clip per
// word: the same «ко» in молоко and яблоко). No button for a one-syllable word, nor for a word the deck has no split for (a variant).
const SYLLABLE_PAUSE_MS = 450;
function syllableAudio(word) {
  if ((word.syllables?.length ?? 0) < 2) return undefined;
  return word.syllables.map((syl, i) => ({ key: syllableDictationKey(syl), letters: syl.length, pauseAfterMs: i < word.syllables.length - 1 ? SYLLABLE_PAUSE_MS : 0 }));
}

// Pauses of the dictation with the signs voiced (ms). A text: the child writes the piece, then hears the sign. A letter or word: the sign
// follows its item at once, one unit «кот, запятая» (owner, 2026-12-06: after a 2.2 s pause the sign sounded as if it belonged to the
// NEXT word, since «Дальше» starts that one right after it). The clips carry ~0.5 s of their own edge silence on top of SIGN_GAP_MS.
const WRITE_PAUSE_MS = 2200;
const SIGN_GAP_MS = 80;
const COMMA_PAUSE_MS = 600;
const SIGN_PAUSE_MS = 1500;

// «Диктовать знаки препинания» (2026-10-15). Letters and words are written in a row through commas, the last one ends with a period
// ("А, б, в."): each item gets `punct` (what stands after it on the answer sheet) and `audio` (its clip, then the sign's clip). A text keeps its
// own signs: a sentence is dictated piece by piece up to each comma (sign voiced between), then the sign that ends it. A text's clip
// carries `sentence` (its index), so the screen shows which sentence of the text sounds.
function voiceSigns(items, level) {
  if (level === "texts") {
    for (const item of items) {
      const audio = [];
      item.sentences.forEach((sentence, si) => {
        const end = sentence.display.slice(-1);
        const hasCommas = sentence.chunks.length > 1;
        if (hasCommas) {
          sentence.chunks.forEach((chunk, j) => {
            audio.push({ key: chunk.key, pauseAfterMs: WRITE_PAUSE_MS, sentence: si });
            if (j < sentence.chunks.length - 1) audio.push({ key: punctuationDictationKey(","), pauseAfterMs: COMMA_PAUSE_MS, sentence: si });
          });
        } else {
          audio.push({ key: sentence.key, pauseAfterMs: WRITE_PAUSE_MS, sentence: si });
        }
        audio.push({ key: punctuationDictationKey(punctuationDictationKey(end) ? end : "."), pauseAfterMs: SIGN_PAUSE_MS, sentence: si });
      });
      item.audio = audio;
    }
    return;
  }
  items.forEach((item, i) => {
    const sign = i < items.length - 1 ? "," : ".";
    item.punct = sign;
    item.audio = [{ key: item.key, pauseAfterMs: SIGN_GAP_MS }, { key: punctuationDictationKey(sign), pauseAfterMs: 0 }];
  });
}

const CUE_GAP_MS = 250;
function cueCapitals(items) {
  for (const item of items) {
    const first = item.display?.[0] ?? "";
    if (first === first.toLowerCase()) continue; // lowercase or not a letter
    item.audio = [{ key: CAPITAL_CUE_KEY, pauseAfterMs: CUE_GAP_MS }, ...(item.audio ?? [{ key: item.key, pauseAfterMs: 0 }])];
  }
}

// The two sides of each «Звуки» set, in the order of its name («С — Ш»: first С, then Ш); the values of `words[].soundSets`.
export const SOUND_SET_SIDES = {
  s_sh: ["с", "ш"], b_p: ["б", "п"], d_t: ["д", "т"], g_k: ["г", "к"], l_soft: ["hard", "soft"], soft_sign: ["hard", "soft"], z_zh: ["з", "ж"], r_l: ["р", "л"],
};

// one from each list in turn, up to `count` (a side with fewer words ends early, the others go on)
function interleave(lists, count) {
  const out = [];
  for (let i = 0; out.length < count && lists.some((l) => i < l.length); i++) for (const l of lists) if (i < l.length && out.length < count) out.push(l[i]);
  return out;
}

// the alphabet with the capitals the deck really has ink for (no empty card)
const deckLetters = (topicRecord) => topicAlphabet(topicRecord, buildGlyphMap(topicRecord));

function noAdjacentRepeats(picked, keyFn) {
  const buckets = new Map();
  for (const item of picked) {
    const k = keyFn(item);
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(item);
  }
  const list = shuffle([...buckets.values()]).sort((a, b) => b.length - a.length);
  const out = [];
  while (out.length < picked.length) for (const b of list) if (b.length) out.push(b.shift());
  return out;
}
