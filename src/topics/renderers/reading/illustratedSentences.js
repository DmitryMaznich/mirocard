// Some installed decks use the same story ID for a different text.
import captions from "./sentenceCaptions.json";

export function illustratedSentences(text) {
  if (text?.storyStage !== "micro" || !text.sentenceLayout) return null;
  const expected = captions[text.id];
  const lines = text.lines;
  return Array.isArray(expected) && lines?.length === expected.length &&
    lines.every((line, i) => line.text === expected[i]) ? lines : null;
}
