// node cover.cjs <outdir> → cover.png (1080x1080, the highlight's circle) and cover-reels.png (1080x1920, the profile grid shows its middle). No stand needed.
const { chromium } = require("playwright"); const fs = require("fs"); const path = require("path");
const root = path.resolve(__dirname, "../../.."); const out = process.argv[2];
const uri = (f, m) => `data:${m};base64,${fs.readFileSync(path.join(root, f)).toString("base64")}`;
const font = [["cyrillic", "U+400-45F"], ["latin", "U+0-FF,U+2000-206F"]].map(([n, r]) => `@font-face{font-family:N;font-weight:900;src:url(${uri(`landing/fonts/nunito-${n}-900-normal.woff2`, "font/woff2")});unicode-range:${r}}`).join("");
const css = `${font}*{box-sizing:border-box}body{margin:0;background:#fffdf8;font-family:N;font-weight:900;color:#1f2d2b;display:flex;flex-direction:column;align-items:center;justify-content:center;height:100vh}
.w{display:flex;border:var(--b) solid #1f3833;border-radius:calc(var(--c)*.17);overflow:hidden;background:#fff}.w i{font-style:normal;width:var(--c);height:calc(var(--c)*1.12);display:flex;align-items:center;justify-content:center;font-size:calc(var(--c)*.74);line-height:1}.w i+i{border-left:var(--b) solid #1f3833}.w .on{background:#ffd84d}
h1{margin:0 0 44px;font-size:112px;line-height:1.22;text-align:center}h1 b{background:#ffd84d;border-radius:26px;padding:0 26px}img{width:560px;height:480px;object-fit:cover;object-position:50% 12%;border-radius:44px;margin-bottom:40px}`;
(async () => {
  const b = await chromium.launch();
  const shot = async (f, h, html) => { const p = await b.newPage({ viewport: { width: 1080, height: h } }); await p.setContent(`<meta charset=utf-8><style>${css}</style>${html}`); await p.evaluate(() => document.fonts.ready); await p.screenshot({ path: path.join(out, f) }); };
  await shot("cover.png", 1080, `<div class=w style="--c:236px;--b:12px"><i class=on>К</i><i>О</i><i>Т</i></div>`);
  await shot("cover-reels.png", 1920, `<h1>Знает буквы,<br>но <b>не читает</b>?</h1><img src="${uri("tools/phonetic_analysis/media/кот.webp", "image/webp")}"><div class=w style="--c:150px;--b:8px"><i class=on>К</i><i></i><i></i></div>`);
  await b.close();
})();
