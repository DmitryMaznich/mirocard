// The cover of the Instagram highlight: an ear with a letter where its inner fold is. node highlight.cjs <outdir> → <outdir>/highlight.png, 1080x1080,
// and highlight-story.png, 1080x1920, the same for a story. Instagram shows it as a small circle: keep it bold and inside the circle.
const { chromium } = require("playwright");
const INK = "#1d2b3a", RED = "#ec5547", PAPER = "#fffdf8";
const line = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const ear = line("M322 640C268 560 262 470 285 395C322 275 425 205 545 205C705 205 812 320 812 470C812 575 765 635 705 690C655 736 650 775 632 812C605 868 550 885 498 872C455 861 425 832 412 795", INK, 76);
const letter = `<g transform="translate(462 372)">${line("M168 0H0V292H86A84 84 0 0 0 86 124H0", RED, 72)}</g>`;
(async () => {
  const b = await chromium.launch();
  for (const [name, h] of [["highlight", 1080], ["highlight-story", 1920]]) {
    const p = await b.newPage({ viewport: { width: 1080, height: h } });
    await p.setContent(`<body style="margin:0;background:${PAPER};display:grid;place-items:center;height:100vh"><svg width="1080" height="1080" viewBox="0 0 1080 1080">${ear}${letter}</svg>`);
    await p.screenshot({ path: `${process.argv[2]}/${name}.png` });
  }
  await b.close();
})();
