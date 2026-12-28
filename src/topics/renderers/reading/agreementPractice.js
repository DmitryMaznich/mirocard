import { POSSESSIVE_FORMS, FORMS_BY_WORD, generateTasks } from "../word_agreement/engine";
import { shuffle } from "@/shared/utils/shuffle";

const groups = {
  case: ["case_agreement"],
  verbs: ["verb_number_agreement", "verb_gender_agreement"],
  numeral: ["numeral_agreement"],
  adjective: ["adjective_agreement"],
  possessive: ["possessive_agreement"],
};

function choices(card, options) {
  if (card.possessive) return shuffle(Object.values(POSSESSIVE_FORMS[card.possessive]));
  if (!["case_agreement", "numeral_agreement"].includes(card.skill)) return options;
  // Keep the intended number for case exercises. The sixth entry is an
  // opposite-number alternative and can also fit ("нет мяча / мячей").
  const forms = FORMS_BY_WORD[card.word];
  const pool = card.skill === "numeral_agreement"
    ? [...forms.singular, ...forms.plural]
    : forms[card.optionSet].slice(0, 5);
  const others = [...new Set(pool)].filter(word => word !== card.answer);
  return shuffle([card.answer, ...shuffle(others).slice(0, 3)]);
}

export function agreementTasks(cards, skill) {
  const skills = groups[skill] ?? Object.values(groups).flat();
  return shuffle(skills.flatMap(type =>
    generateTasks({ type }, cards, undefined, { optionCount: 4, includeAdvancedCards: true })
      .map(({ card, options }) => ({ type: "story_forms", card, options: choices(card, options) }))
  ));
}

export function hintQuestion(card) {
  if (card.question) return card.question;
  if (card.skill === "verb_number_agreement") {
    return /[уюяа]т(ся)?$/.test(card.answer) ? "что делают?" : "что делает?";
  }
  const action = ["lezhat", "stoyat"].includes(card.verb) ? "делал" : "сделал";
  const ending = card.answer.replace(/(ся|сь)$/, "").match(/[аои]$/)?.[0] ?? "";
  return "что " + action + ending + "?";
}

// A zero ending may change the spelling of the stem (окна → окон).
// Keep the stem of the expected form, and show only the ending on each button.
function stemOf(word, card) {
  if (["окон", "кукол", "яиц"].includes(word)) return word;
  if (card.skill === "verb_gender_agreement") {
    return word.replace(/(ся|сь)$/, "").replace(/[аои]$/, "");
  }
  if (card.skill === "verb_number_agreement") {
    return word.replace(/(ся|сь)$/, "").replace(/(ит|ет|ёт|ем|им|ём|[уюая]т|у|ю)$/, "");
  }
  if (card.skill === "adjective_agreement") return word.slice(0, -2);
  if (card.possessive) return word === "наш" ? word : word.slice(0, -1);
  const base = FORMS_BY_WORD[card.word].singular[0];
  return base.replace(/[ао]$/, "");
}

export function splitForms(options, card) {
  const stem = stemOf(card.answer, card);
  const tail = card.verb ? card.answer.match(/(ся|сь)$/)?.[0] ?? "" : "";
  const endings = options.map(word => {
    const bare = card.verb ? word.replace(/(ся|сь)$/, "") : word;
    return bare.slice(stemOf(word, card).length) || "без окончания";
  });
  return { stem, endings, tail };
}
