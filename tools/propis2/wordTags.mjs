// Теги слов диктанта (docs/propis2-dictation-sound-sets.md, 2026-12-11): every difficult place of a word as a tag, so one word trains
// several things («снег» — Г, К-on-the-end devoicing, С, Н, two consonants together). The owner: tag EVERY word, 30–40 tags, the adult
// picks what to train in a tag cloud. `node tools/propis2/wordTags.mjs` writes `tags` into every word of tools/propis2/topic.json and
// the cloud's groups/labels into the dictation's `wordTags` param; `--check` only prints each tag's words.
//
// The tags come from rules on the written word, plus one hand-made list: the stress of the words (STRESS below, the stressed vowel in
// capitals), which the unstressed-vowel tags need and the letters cannot give. A new word of several syllables without ё needs a line there.
import { readFileSync, writeFileSync } from "node:fs";

const VOICED = "бвгджз";
const VOICELESS = "пфктшсхцчщ";
const VOICING_NEXT = "бгджз"; // a voiced consonant that voices the one before it (в does not: «свет»)
const VOWELS = "аеёиоуыэюя";
const CONSONANTS = "бвгджзйклмнпрстфхцчшщ";

// The letters, groups and labels of the cloud, in its order. Within a group the tags add up (С or Ш), groups narrow each other
// (Г and «звонкий на конце» → «снег», «друг»), as the filter does (src/topics/renderers/propis2/wordTagFilter.js).
export const TAG_GROUPS = [
  { id: "consonants", label: "Согласные", tags: [..."бпвфгкдтзсжшчщцхрлй"].map((ch) => [ch, ch.toUpperCase()]) },
  { id: "assimilation", label: "Слышим одно — пишем другое", tags: [
    ["devoice_end", "Звонкий на конце (снег)"], ["devoice_mid", "Звонкий перед глухим (ложка)"], ["voice_mid", "Глухой перед звонким (футболка)"],
  ] },
  { id: "vowels", label: "Безударные гласные", tags: [["unstressed_o", "Безударная О (молоко)"], ["unstressed_e", "Безударные Е, Я (весна)"]] },
  { id: "softness", label: "Мягкость, Я Ю Е Ё", tags: [
    ["soft_vowel", "Мягкий перед Я Ю Ё (лягушка)"], ["soft_end", "Ь на конце (конь)"], ["soft_mid", "Ь в середине (пальто)"],
    ["soft_separating", "Разделительный Ь (семья)"], ["iot", "Я Ю Е Ё — два звука (яблоко)"],
  ] },
  { id: "rules", label: "Правила и сочетания", tags: [
    ["zhi_shi", "ЖИ ШИ"], ["cha_shcha", "ЧА ЩА"], ["chu_shchu", "ЧУ ЩУ"], ["chk_chn", "ЧК ЧН"], ["sibilant_end", "Шипящий на конце (мяч, мышь)"],
    ["double", "Двойная согласная (класс)"], ["cluster", "Согласные подряд (стол)"],
  ] },
  { id: "word", label: "Слово", tags: [["capital", "Имя (с заглавной)"], ["syl1", "Один слог"], ["syl2", "Два слога"], ["syl3", "Три слога и больше"]] },
];

// the stressed vowel of each word of several syllables without ё (capital); ё is always stressed, one syllable needs none.
// «замок» — замОк (lock), as the word clip says it.
const STRESS = `мАма пАпа лАпа лИпа лЕто мАсло тЕсто осА пилА сИто салАт плитА лАмпа солОма полосА пОле метлА мЕсто лапшА лицО поЭт лАпти
спИца пАста лисА пилОт мАша мИла тОша тимОша сАша мИша грУша банАн ведрО замОк зимА веснА вЕтер рЫба крЫша крылО гнездО лОжка вИлка
чАшка крУжка окнО забОр огОнь водА звездА лунА тУча сАнки конькИ мУха крОлик медвЕдь зАяц бЕлка олЕнь жирАф зЕбра змеЯ лягУшка
бАбочка пчелА муравЕй улИтка кУрица петУх корОва лОшадь свиньЯ собАка кОшка Утка сестрА бАбушка дЕдушка дЯдя семьЯ мАльчик дЕвочка
учИтель вОва кАтя Аня нАстя жЕня вИтя кОля Юра дИма грИша бОря вАся лЕна вЕра нАдя лЮда нИна Ира Юля Оля сОня полИна дАша молокО
яйцО мЯсо картОшка моркОвь капУста огурЕц помидОр Яблоко арбУз вИшня блинЫ пирОг дивАн крЕсло пОлка кровАть подУшка часЫ телефОн
кнИга тетрАдь рУчка очкИ футбОлка плАтье Юбка кУртка пальтО шАпка ботИнки нЕбо Облако грозА мОлния рАдуга морОз рекА Озеро мОре
горА дорОга машИна автОбус пОезд корАбль лОдка велосипЕд мИшка рОбот машИнка кУбики юлА качЕли гОрка самокАт скакАлка головА вОлосы
глазА зУбы язЫк рУки нОги шкОла урОк пАрта доскА дневнИк одИн четЫре вОсемь дЕвять дЕсять Утро вЕчер мЕсяц зАвтра вчерА Осень`
  .split(/\s+/).filter(Boolean);
const STRESS_AT = new Map(STRESS.map((s) => [s.toLowerCase(), [...s].findIndex((ch) => ch !== ch.toLowerCase())]));

// index of the stressed vowel, or -1 when the word has one syllable
export function stressIndex(w) {
  const vowels = [...w].map((ch, i) => (VOWELS.includes(ch) ? i : -1)).filter((i) => i >= 0);
  if (vowels.length < 2) return vowels[0] ?? -1;
  const yo = w.indexOf("ё");
  if (yo >= 0) return yo;
  if (!STRESS_AT.has(w)) throw new Error(`no stress for «${w}»: add it to STRESS in tools/propis2/wordTags.mjs`);
  return STRESS_AT.get(w);
}

// the paired consonant at `i`: is it heard as written?
function strong(w, i) {
  const ch = w[i];
  let j = i + 1;
  while (w[j] === "ь" || w[j] === "ъ") j++;
  const next = w[j];
  if (VOICED.includes(ch)) return next !== undefined && !VOICELESS.includes(next);
  if (VOICELESS.includes(ch)) return !(next && VOICING_NEXT.includes(next));
  return true;
}

export function tagsOf(entry) {
  const word = entry.word;
  const w = word.toLowerCase();
  const tags = new Set();
  for (const ch of "бпвфгкдтзсжшчщцхрлй") if (w.includes(ch)) tags.add(ch);
  [...w].forEach((ch, i) => {
    if (strong(w, i)) return;
    if (VOICED.includes(ch)) tags.add(w.slice(i + 1).replace(/[ьъ]/g, "") === "" ? "devoice_end" : "devoice_mid");
    else tags.add("voice_mid");
  });
  const stress = stressIndex(w);
  [...w].forEach((ch, i) => {
    if (i === stress) return;
    if (ch === "о") tags.add("unstressed_o");
    if (ch === "е" || ch === "я") tags.add("unstressed_e");
  });
  if (/[бвгдзклмнпрстфх][яюё]/.test(w)) tags.add("soft_vowel");
  if (/[бвгдзклмнпрстфх]ь$/.test(w)) tags.add("soft_end");
  if (/ь[бвгджзклмнпрстфхцчшщ]/.test(w)) tags.add("soft_mid");
  if (/[ьъ][еёюя]/.test(w)) tags.add("soft_separating");
  if (/(^|[аеёиоуыэюяьъ])[яюеё]/.test(w)) tags.add("iot");
  if (/[жш]и/.test(w)) tags.add("zhi_shi");
  if (/[чщ]а/.test(w)) tags.add("cha_shcha");
  if (/[чщ]у/.test(w)) tags.add("chu_shchu");
  if (/ч[кн]/.test(w)) tags.add("chk_chn");
  if (/[жшчщ]ь?$/.test(w)) tags.add("sibilant_end");
  if (/([бвгджзклмнпрстфхцчшщ])\1/.test(w)) tags.add("double");
  if (new RegExp(`[${CONSONANTS}]ь?[${CONSONANTS}]`).test(w)) tags.add("cluster");
  if (word[0] !== w[0]) tags.add("capital");
  const syllables = [...w].filter((ch) => VOWELS.includes(ch)).length;
  tags.add(syllables <= 1 ? "syl1" : syllables === 2 ? "syl2" : "syl3");
  const order = TAG_GROUPS.flatMap((g) => g.tags.map(([id]) => id));
  return [...tags].sort((a, b) => order.indexOf(a) - order.indexOf(b));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const path = "tools/propis2/topic.json";
  const topic = JSON.parse(readFileSync(path, "utf8"));
  const byTag = {};
  for (const w of topic.words) {
    const tags = tagsOf(w);
    for (const t of tags) (byTag[t] ??= []).push(w.word);
    if (!process.argv.includes("--check")) w.tags = tags;
  }
  for (const g of TAG_GROUPS) for (const [id, label] of g.tags) console.log(`${label} (${byTag[id]?.length ?? 0}): ${(byTag[id] ?? []).join(" ")}`);
  if (!process.argv.includes("--check")) {
    const param = topic.modes.find((m) => m.type === "dictation")?.params?.wordTags;
    if (param) param.groups = TAG_GROUPS.map((g) => ({ id: g.id, label: { ru: g.label }, tags: g.tags.map(([id, label]) => ({ id, label: { ru: label } })) }));
    const json = JSON.stringify(topic, null, 2)
      .replace(/"syllables": \[[^\]]*\]/g, (m) => m.replace(/\s+/g, " ").replace("[ ", "[").replace(" ]", "]"))
      .replace(/"tags": \[\s*"[^\]]*\]/g, (m) => m.replace(/\s+/g, " ").replace("[ ", "[").replace(" ]", "]"));
    writeFileSync(path, `${json}\n`);
  }
}
