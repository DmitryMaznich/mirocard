import { contentMessage } from "../../../../shared/topic-language-contract.mjs";
import legacyRussian from "../../../../tools/comparison/content/ru.json" with { type: "json" };

export function lessonText(task, key, values) {
  // Old installations and saved tasks predate the language contract.
  return contentMessage(task?.messages ? task : legacyRussian, key, values);
}

const EN_UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN_TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function englishNumber(n) {
  if (n < 20) return EN_UNITS[n];
  if (n < 100) return [EN_TENS[Math.floor(n / 10)], n % 10 ? EN_UNITS[n % 10] : ""].filter(Boolean).join("-");
  const hundreds = `${EN_UNITS[Math.floor(n / 100)]} hundred`;
  return n % 100 ? `${hundreds} and ${englishNumber(n % 100)}` : hundreds;
}

const SL_UNITS = ["nič", "ena", "dve", "tri", "štiri", "pet", "šest", "sedem", "osem", "devet", "deset", "enajst", "dvanajst", "trinajst", "štirinajst", "petnajst", "šestnajst", "sedemnajst", "osemnajst", "devetnajst"];
const SL_TENS = ["", "", "dvajset", "trideset", "štirideset", "petdeset", "šestdeset", "sedemdeset", "osemdeset", "devetdeset"];
const SL_HUNDREDS = ["", "sto", "dvesto", "tristo", "štiristo", "petsto", "šeststo", "sedemsto", "osemsto", "devetsto"];
function sloveneNumber(n) {
  if (n < 20) return SL_UNITS[n];
  if (n < 100) {
    const unit = n % 10;
    const tens = SL_TENS[Math.floor(n / 10)];
    return unit ? `${unit === 1 ? "ena" : unit === 2 ? "dva" : SL_UNITS[unit]}in${tens}` : tens;
  }
  const hundreds = SL_HUNDREDS[Math.floor(n / 100)];
  return n % 100 ? `${hundreds} ${sloveneNumber(n % 100)}` : hundreds;
}

const NUMBER_WORDS = { en: englishNumber, sl: sloveneNumber };
export function comparisonNumberInWords(language, n) {
  if (!Number.isInteger(n) || n < 0 || n >= 1000) return String(n);
  return NUMBER_WORDS[language](n);
}
