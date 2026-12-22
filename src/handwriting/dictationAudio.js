import { splitAfter } from "../shared/utils/splitAfter.js";

// Audio-key scheme for the "Диктант" mode. Recordings are static assets shipped with the
// app itself (like addition_subtraction's number words), not part of propis's own deck zip --
// propis's renderer is already code-bundled, and this mode's audio has nothing to do with the
// print PDFs build-propis-deck.mjs bundles, so there's no reason to route it through that zip.
// Words/texts: scripts/generate-propis-dictation-audio.mjs. Letters: see letterDictationKey.
export function dictationAudioUrl(key) {
  return `/audio/propis-dictation/${key}.mp3`;
}

// One clip per letter card: "up_б" plays "Заглавная Б.", "lo_б" plays "Строчная б." (Ъ/Ь
// have only lowercase cards: "lo_ъ" = "Твёрдый знак.", "lo_ь" = "Мягкий знак."). Recorded
// 2026-10-10 in the owner's ElevenLabs voice, "calm teacher dictating to a class" -- see
// scripts/lib/propis-elevenlabs-bank.mjs and docs/testing/propis-phoneme-review.md. This
// replaced the earlier two-clip scheme (case word + the letter's sound, 2026-09-24..10-10).
// Keying on an upper/lower PREFIX plus the letter's own lowercase form, rather than on the
// letter's actual case, is deliberate: Windows/macOS filesystems case-fold Cyrillic same as
// Latin, so bare "А"/"а" ids would collide on the build machine (CLAUDE.md: build runs on
// Windows). "up_а" and "lo_а" differ in their ASCII prefix regardless of what case-folding
// does to the Cyrillic part, so they can never collide.
export function letterDictationKey(letterCard) {
  const ch = letterCard.label ?? letterCard.id;
  const isUpper = ch === ch.toUpperCase() && ch !== ch.toLowerCase();
  return `${isUpper ? "up" : "lo"}_${ch.toLowerCase()}`;
}

// Words/texts are keyed on their own topic.json id ("w001", "t01") -- already ASCII and
// unique, no case-collision risk, no need to touch the Cyrillic word/text itself for the key.
export function wordDictationKey(wordEntry) {
  return `word_${wordEntry.id}`;
}

export function textDictationKey(textEntry) {
  return `text_${textEntry.id}`;
}

// Texts are dictated sentence by sentence, with a pause between sentences (user's explicit
// call, 2026-09-17) -- a whole 5-sentence text read in one breath is unrealistic for a child
// writing it by hand. Splitting on "period then whitespace" is safe for this bank specifically:
// texts.py's own generation rule is "exactly 5 short declarative sentences, periods only (no
// commas, dashes, or quotes)" -- confirmed against all 24 real texts in topic.json (every one
// splits to exactly 5 sentences), not assumed from the docstring alone.
export function splitIntoSentences(text) {
  return splitAfter(text.trim(), /([.!?])\s+/g).filter(Boolean);
}

export function textSentenceDictationKey(textEntry, sentenceIndex) {
  return `text_${textEntry.id}_s${sentenceIndex + 1}`;
}

// `propis2`, «Диктовать знаки препинания»: the signs are spoken by their own clips ("Запятая.", "Точка." ...), a sentence with commas is
// dictated in chunks (one clip per piece up to a comma) so the sign can be voiced between them.
const PUNCT_KEYS = { ",": "punct_comma", ".": "punct_period", "!": "punct_excl", "?": "punct_question" };
export const punctuationDictationKey = (sign) => PUNCT_KEYS[sign] ?? null;
export const PUNCT_SIGNS = Object.keys(PUNCT_KEYS);

export function splitSentenceAtCommas(sentence) {
  return splitAfter(sentence, /(,)\s+/g).filter(Boolean);
}

export function textChunkDictationKey(textEntry, sentenceIndex, chunkIndex) {
  return `text_${textEntry.id}_s${sentenceIndex + 1}_c${chunkIndex + 1}`;
}

// `propis2`, «По слогам»: one clip per distinct syllable (lowercase, so the same file serves "Ма" of Маша and "ма" of мама).
export const syllableDictationKey = (syllable) => `syl_${syllable.toLowerCase()}`;

// `propis2`, «Говорить „с заглавной буквы“»: one clip «С заглавной буквы.», played before a word that starts with a capital.
export const CAPITAL_CUE_KEY = "cue_capital";

// `propis2`, level «Предложения» (2026-12-18): one clip per sentence (`sentence.audio`: a text's sentence keeps its `text_tNN_sN` clip,
// a new one is `sent_<id>`), then the sentence word by word on tiles. A word the bank has plays the bank's own clip (`word_<id>`), any other
// `sw_<word>` (lowercase; Cyrillic file names, as `syl_`). A one-letter consonant preposition (в, к, с) is no unit of its own: alone the
// voice reads it as a letter's name («эс», «ка»), and a teacher dictates it with its word anyway — `sw_с_собакой` is one clip, two tiles.
const JOINED_PREPOSITIONS = new Set(["в", "к", "с"]);
export const sentenceDictationKey = (sentence) => sentence.audio ?? `sent_${sentence.id}`;

export function sentenceUnits(text, bankWords = []) {
  const bank = new Map(bankWords.map((w) => [w.word.toLowerCase(), w]));
  const tokens = text.trim().split(/\s+/).map((raw) => {
    const word = raw.replace(/[.,!?…:;«»"]/g, "");
    return { word, comma: raw.includes(",") };
  }).filter((t) => t.word);
  const units = [];
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    const next = tokens[i + 1];
    if (JOINED_PREPOSITIONS.has(t.word.toLowerCase()) && next && !t.comma) {
      units.push({ key: `sw_${t.word.toLowerCase()}_${next.word.toLowerCase()}`, words: [t.word, next.word], comma: next.comma });
      i += 1;
      continue;
    }
    const inBank = bank.get(t.word.toLowerCase());
    units.push({ key: inBank ? wordDictationKey(inBank) : `sw_${t.word.toLowerCase()}`, words: [t.word], comma: t.comma });
  }
  return units;
}

// «Предложения» go by story (owner, 2026-12-18): a text's sentences (`t01_s1` …) belong to story `t01` and are dictated in their own order —
// «Он спасён!» means nothing without the sentence before it. Sentences of no text (`n01` …, the ones with names) are one standalone group:
// each stands alone and may come anywhere. Stories keep the deck's order; the label of a story is its first sentence.
export const STANDALONE_STORY = "standalone";
export function sentenceStories(sentences = []) {
  const stories = new Map();
  for (const s of sentences) {
    const id = /^(t\d+)_s\d+$/.exec(s.id)?.[1] ?? STANDALONE_STORY;
    if (!stories.has(id)) stories.set(id, { id, standalone: id === STANDALONE_STORY, sentences: [] });
    stories.get(id).sentences.push(s);
  }
  return [...stories.values()];
}
