// The sentences built around a verb in «Выбери слово» and «Да / Нет», from a language's templates
// (tools/verbs_v2/content/<lang>.json, `phrases`): {A} — the word at the start of a sentence, {b} — inside it.
// A verb may carry its own sentence (`no: "Ні, не йде."`) where the template gives a wrong form.
const cap = (s) => (s ? s[0].toLocaleUpperCase() + s.slice(1) : s);

export function choiceTexts(content, id) {
  const verb = content.verbs[id];
  const fill = (key) => verb[key] ?? content.phrases[key].replace("{A}", cap(verb.label)).replace("{b}", verb.label);
  return { question: fill("question"), yes: fill("yes"), no: fill("no") };
}

export const eitherText = (content, first, second) =>
  content.phrases.either.replace("{A}", cap(content.verbs[first].label)).replace("{b}", content.verbs[second].label);
