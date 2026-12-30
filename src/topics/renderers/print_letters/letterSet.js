// The language of a notebook: which letters, syllables and words the constructor offers and in which language the sheet's
// own text («Имя», «Дата», the cover) is printed (docs/print-letters-languages.md). `notebook.lang`; a notebook saved
// before there were languages has none — it is Russian. A letter block holds the card's id («Ж», «sl:Č»), so blocks made
// before the language was changed keep their letters.
export const NOTEBOOK_LANGS = ["ru", "sl", "en"];
export const LANG_NAMES = { ru: "Русский", sl: "Slovenščina", en: "English" };

export const notebookLang = (notebook) => (NOTEBOOK_LANGS.includes(notebook?.lang) ? notebook.lang : "ru");
// a new notebook: the app's language, English for one the topic has no letters of
export const langForUi = (language) => (NOTEBOOK_LANGS.includes(language) ? language : "en");
export const letterLang = (letter) => letter?.lang ?? "ru";

export const ALPHABETS = {
  ru: [..."АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ"],
  sl: [..."ABCČDEFGHIJKLMNOPRSŠTUVZŽ"],
  en: [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"],
};

// A word is a string of characters looked up in `byId` (words.js), and a Latin letter's id is «sl:M»: for a notebook the
// Latin characters are added to the map, drawn as its language draws them (a Russian notebook with a Latin word left in it
// from before the language was changed takes any language that has the letter). Cyrillic ids are the characters already.
const cache = new WeakMap();
export function lettersFor(byId, lang) {
  let perLang = cache.get(byId);
  if (!perLang) cache.set(byId, (perLang = {}));
  if (!perLang[lang]) {
    const map = { ...byId };
    for (const l of [...NOTEBOOK_LANGS.filter((x) => x !== lang), lang]) {
      if (l === "ru") continue;
      for (const ch of ALPHABETS[l]) if (byId[`${l}:${ch}`]) map[ch] = byId[`${l}:${ch}`];
    }
    perLang[lang] = map;
  }
  return perLang[lang];
}
