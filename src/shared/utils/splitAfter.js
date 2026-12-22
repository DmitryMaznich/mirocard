// Splits text at a separator that FOLLOWS a kept character, e.g. "A. B" -> ["A.", "B"].
// `re` is global and captures the kept part in group 1; the rest of the match is dropped.
// Same result as split(/(?<=[.!])\s+/), but without a lookbehind: Safari before 16.4 fails
// to PARSE a lookbehind, and since the app is one script, a single such regex anywhere
// leaves the whole app on the splash screen (iPad on iOS 15, 2026-12-22).
export function splitAfter(text, re) {
  const parts = [];
  let start = 0;
  for (const match of text.matchAll(re)) {
    parts.push(text.slice(start, match.index + match[1].length));
    start = match.index + match[0].length;
  }
  parts.push(text.slice(start));
  return parts;
}
