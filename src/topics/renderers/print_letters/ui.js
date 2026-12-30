// The interface texts of this topic (src/shared/i18n/printLettersMessages.js), in the app's language; and the texts
// printed on a sheet, in the notebook's own language (letterSet.js `notebookLang`).
//
// The deck ZIP does not carry the dictionaries: vite.config.renderer.mjs leaves the app's i18n modules outside and
// main.jsx hands them over in window.__Mirocard. An app older than that has none — the line below then fails while the
// ZIP's renderer is loading, and the app keeps the copy it was built with (rendererLoader's callers catch it).
import { getUiLanguage, localeFor, translateUi, translateUiMessage } from "@/shared/i18n/uiLanguage.js";

translateUi.call(null, "common.back");

export const tr = (key, values) => translateUi(`printLetters.${key}`, values);
export const sheetText = (lang, key) => translateUiMessage(lang, `printLetters.${key}`);
export const uiLocale = () => localeFor(getUiLanguage());

// The strokes are named in Russian in the data (tools/print_letters/topic.json, latinLetters.js).
export const STROKE_KEYS = {
  "верхний полуовал": "st.bowlTop",
  "верхняя черта": "st.barTop",
  "длинная наклонная": "st.slantLong",
  "короткая наклонная": "st.slantShort",
  "краткая": "st.breve",
  "левая наклонная": "st.slantLeft",
  "левая ножка": "st.footLeft",
  "левая палочка": "st.stickLeft",
  "левая точка": "st.dotLeft",
  "левый полуовал": "st.bowlLeft",
  "наклонная": "st.slant",
  "наклонная вверх": "st.slantUp",
  "наклонная вниз": "st.slantDown",
  "наклонная слева направо": "st.slantLR",
  "наклонная справа налево": "st.slantRL",
  "нижний полуовал": "st.bowlBottom",
  "нижняя черта": "st.barBottom",
  "овал": "st.oval",
  "основание": "st.base",
  "палочка": "st.stick",
  "перекладина": "st.crossbar",
  "полуовал": "st.bowl",
  "правая наклонная": "st.slantRight",
  "правая ножка": "st.footRight",
  "правая палочка": "st.stickRight",
  "правая точка": "st.dotRight",
  "правый полуовал": "st.bowlRight",
  "средняя палочка": "st.stickMiddle",
  "средняя черта": "st.barMiddle",
  "уголок": "st.corner",
  "хвостик": "st.tail",
  "гачек": "st.caron",
  "змейка": "st.snake",
  "полуовал с полочкой": "st.bowlShelf",
  "крючок": "st.hook",
  "дуга": "st.arc",
};
export const strokeName = (name) => (STROKE_KEYS[name] ? tr(STROKE_KEYS[name]) : name ?? "");
