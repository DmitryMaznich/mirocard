// Oldest browsers the app must open in. Vite's own default starts at Safari 16.4,
// but iPads stuck on iOS 15 are in use. The target covers syntax and CSS only:
// regex lookbehind and missing APIs are not converted -- see
// src/browserCompatibility.js and src/browserSyntax.test.js.
export const BROWSER_TARGETS = ["safari15", "ios15", "chrome90", "edge90", "firefox90"];
