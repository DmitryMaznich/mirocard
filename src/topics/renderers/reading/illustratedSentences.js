// Older decks have just the two quiz pictures. Keep their original spread.
export function illustratedSentences(text) {
  if (text?.storyStage !== "micro" || !text.sentenceLayout) return null;
  const { lines, sentenceImages } = text;
  if (!lines?.length || sentenceImages?.length !== lines.length) return null;
  return sentenceImages.every((frame, i) => frame?.file && frame.alt === lines[i].text)
    ? sentenceImages : null;
}
