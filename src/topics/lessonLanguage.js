import { getUiLanguage } from "@/shared/i18n/uiLanguage.js";

// The language of a topic's lessons — what the child reads, hears and writes, and the words printed on the sheets — for a
// topic that carries several (`meta.lessonLanguages: { ru: { sample }, sl: … }`). Owner, 2026-12-30: it is the app's own
// language until the adult moves the switch in the topic's header (features/topics/TopicLanguageSwitch.jsx); the choice is
// kept per student and topic in the link's `topicContentLanguage`, empty while the topic follows the app.
// docs/localization/lesson-language-switch.md
export const lessonLanguages = (topic) => Object.keys(topic?.meta?.lessonLanguages ?? {});

export const lessonLanguageSample = (topic, language) => topic?.meta?.lessonLanguages?.[language]?.sample ?? null;

// The language chosen by hand, null while the topic follows the app
export function chosenLessonLanguage(topic, linkParams) {
  const chosen = linkParams?.topicContentLanguage;
  return lessonLanguages(topic).includes(chosen) ? chosen : null;
}

// English for an app language the topic has no material in; `values` — the languages of a deck that has no
// `lessonLanguages` yet
export function lessonLanguage(topic, linkParams, values = []) {
  const all = lessonLanguages(topic);
  const offered = all.length ? all : values;
  return chosenLessonLanguage(topic, linkParams) ?? [getUiLanguage(), "en"].find((l) => offered.includes(l)) ?? offered[0] ?? getUiLanguage();
}

// Settings of a mode with the topic's language put in (a parameter marked `defaultFromUi`), whatever was saved there
export function withLessonLanguage(topic, mode, params, linkParams) {
  const own = Object.entries(mode?.params ?? {}).filter(([, def]) => def.defaultFromUi);
  if (!own.length) return params;
  return { ...params, ...Object.fromEntries(own.map(([key, def]) => [key, lessonLanguage(topic, linkParams, def.values)])) };
}
