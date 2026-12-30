import { getUiLanguage } from "@/shared/i18n/uiLanguage.js";

// `defaultFromUi`: the language of the material is the app's own — never asked for, never read from saved settings;
// English where the topic has no letters of the app's language
export function uiLanguageDefault(def) {
  const ui = getUiLanguage();
  return [ui, "en"].find((l) => def.values?.includes(l)) ?? def.default;
}

export function computeDefaultParams(topicRecord, mode) {
  const renderer = topicRecord?.meta?.renderer;
  if (renderer === "comparison") {
    // «Сравни и нажми» starts with pairs at level 1, and pairs come with «поровну».
    const isVisual = mode?.id === "compare_visual";
    const isTest = mode?.id === "compare_test";
    return { level: isVisual ? 1 : 2, question: "more", showEqual: isVisual, wordsVerdict: false,
             visualMode: isVisual ? "pairing" : "dots", dotLayout: "rows", phrase: "full", enough: "off", examplesCount: isTest ? 8 : 1, showLabels: true, style: "sign",
             ...(isTest ? { testRange: 20 } : {}) };
  }
  const out = {};
  for (const [key, def] of Object.entries(mode?.params ?? {})) {
    if (def.type === "concept_selector" || def.type === "sentence_list") continue;
    if (def.defaultFromUi) { out[key] = uiLanguageDefault(def); continue; }
    out[key] = def.default ?? (def.type === "number" ? def.min : (def.values?.[0] ?? null));
  }
  return out;
}
