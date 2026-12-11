// Звуковые наборы диктанта слов (docs/propis2-dictation-sound-sets.md, 2026-12-11): which side of which contrast a word of the
// bank trains. `node tools/propis2/soundSets.mjs` writes `soundSets` into every word of tools/propis2/topic.json
// (`{ "s_sh": "s" }` = the word is on the «С» side of «С — Ш»); `--check` only prints the sets.
//
// A word goes to a side when (docs, «Как отбирались слова»):
// - the side's letter is in the word and EVERY occurrence of it is written as heard (a paired consonant: not at the end, not before a
//   consonant of the other voicing — «зуб», «лёд», «флаг» are out);
// - the other letter of the pair is not in the word at all («сушка» is in neither side of «С — Ш»);
// - for the voicing sets, neither letter of the pair stands in a weak position anywhere in the word.
// A hand-made exception goes to MANUAL below (word → { setId: side | null }), never into the rules.
import { readFileSync, writeFileSync } from "node:fs";

const VOICED = "бвгджз";
const VOICELESS = "пфктшсхцчщ";
const OBSTRUENT_VOICED_NO_V = "бгджз"; // в does not voice the consonant before it («свет»)
const VOWELS = "аеёиоуыэюя";

// is the paired consonant at `i` written as heard?
function strong(word, i) {
  const ch = word[i];
  const next = word[i + 1];
  if (VOICED.includes(ch)) {
    if (next === undefined) return false; // devoiced at the end: зуб, лёд
    if (next === "ь" || next === "ъ") return strong(word.slice(0, i + 1) + word.slice(i + 2), i);
    return !VOICELESS.includes(next); // devoiced before a voiceless one: ложка
  }
  if (VOICELESS.includes(ch)) {
    if (next === "ь" || next === "ъ") return strong(word.slice(0, i + 1) + word.slice(i + 2), i);
    return !(next && OBSTRUENT_VOICED_NO_V.includes(next)); // voiced before a voiced one: сделать, вокзал
  }
  return true;
}
const allStrong = (word, letter) => [...word].every((ch, i) => ch !== letter || strong(word, i));

// a contrast of two letters: the word trains `a` or `b`
// `exclude`: letters that must not be in the word at all (for «С — Ш» the other hissing and whistling ones: «часы», «спица»)
function contrast(a, b, { checkBoth = false, exclude = "" } = {}) {
  return (w) => {
    if ([...exclude].some((ch) => w.includes(ch))) return null;
    const hasA = w.includes(a), hasB = w.includes(b);
    if (hasA === hasB) return null; // neither, or both
    const letter = hasA ? a : b;
    if (!allStrong(w, letter)) return null;
    if (checkBoth && !allStrong(w, hasA ? b : a)) return null;
    return hasA ? a : b;
  };
}

// «ла — ля»: the soft or hard Л before a vowel; a word with both is out (лилия, ладья)
function softL(w) {
  const hard = /л[аоуыэ]/.test(w), soft = /л[яюёеи]/.test(w);
  if (hard === soft) return null;
  return hard ? "hard" : "soft";
}
// мягкий знак на конце: a word ending in a consonant + ь or in a bare consonant with no ь anywhere; only consonants written as heard
// at the end (sonorants and voiceless), never ж ш ч щ (there ь is grammar, not softness: «мышь», «мяч»)
// (devoiced at the end -- «лошадь», «гриб», «снег» -- are out: the child hears another consonant than the one to write)
function softSign(w) {
  if (/[клмнпрстфх]ь$/.test(w)) return "soft";
  if (!w.includes("ь") && /[клмнпрстфх]$/.test(w)) return "hard";
  return null;
}

export const SOUND_SETS = {
  s_sh: contrast("с", "ш", { exclude: "зжчщц" }),
  b_p: contrast("б", "п", { checkBoth: true }),
  d_t: contrast("д", "т", { checkBoth: true }),
  g_k: contrast("г", "к", { checkBoth: true }),
  l_soft: softL,
  soft_sign: softSign,
  z_zh: contrast("з", "ж", { exclude: "сшчщц" }),
  r_l: contrast("р", "л"),
};

// hand corrections after reading the lists (word → { set: side | null })
export const MANUAL = {
  "мышь": { s_sh: null }, // ь after ш is grammar, a trap of its own
};

// every consonant of the word is written as heard (no «снег», «ложка», «автобус» [афтобус]): the only trap left is an unstressed vowel
export const clean = (w) => [...w].every((ch, i) => !(VOICED + VOICELESS).includes(ch) || strong(w, i));

export function soundSetsOf(word) {
  const w = word.toLowerCase();
  const out = {};
  if (!clean(w)) return out;
  for (const [id, rule] of Object.entries(SOUND_SETS)) {
    const side = MANUAL[w] && id in MANUAL[w] ? MANUAL[w][id] : rule(w);
    if (side) out[id] = side;
  }
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = "tools/propis2/topic.json";
  const topic = JSON.parse(readFileSync(path, "utf8"));
  const lists = {};
  for (const w of topic.words) {
    const sets = soundSetsOf(w.word);
    for (const [id, side] of Object.entries(sets)) ((lists[id] ??= {})[side] ??= []).push(w.word);
    if (!process.argv.includes("--check")) {
      if (Object.keys(sets).length) w.soundSets = sets; else delete w.soundSets;
    }
  }
  for (const [id, sides] of Object.entries(lists)) for (const [side, words] of Object.entries(sides)) console.log(`${id}.${side} (${words.length}): ${words.join(" ")}`);
  if (!process.argv.includes("--check")) {
    const json = JSON.stringify(topic, null, 2)
      .replace(/"syllables": \[[^\]]*\]/g, (m) => m.replace(/\s+/g, " ").replace("[ ", "[").replace(" ]", "]"))
      .replace(/"soundSets": \{[^}]*\}/g, (m) => m.replace(/\s+/g, " ").replace("{ ", "{").replace(" }", "}"));
    writeFileSync(path, `${json}\n`);
  }
}
