// Guard against installed decks with different stories under the same ID.
import captions from "./sentenceCaptions.json";
const cut = /(?<=[.!?])\s+(?=[А-ЯЁ])/u;
export function illustratedSentences(text) {
  const expected = captions[text?.id];
  if (!Array.isArray(expected)) return null;
  const lines = text.lines.flatMap((line) => {
    const parts = line.text?.split(cut) ?? [];
    const syllables = line.syllableText?.split(cut);
    return parts.map((part, index) => ({
      text: part,
      syllableText: syllables?.[index],
    }));
  });
  return lines.length === expected.length &&
    lines.every((l, i) => l.text === expected[i])
    ? lines
    : null;
}
