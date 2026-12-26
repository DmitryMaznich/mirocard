/* global document */
// The cover of the Instagram highlight: «ж» in its three elements, taken from the app's own «Штрихи» window. $OUT/cover.png, 1080x1080;
// Instagram shows it as a small circle, so everything that matters is inside it.
import fs from "node:fs";
import { S, chromium, open } from "./lib.mjs";
const b = await chromium.launch();
const p = await open(b, "ru", 1);
await p.getByText("Новая тетрадь").first().click();
await p.locator('[aria-label="Текст страницы"]').focus();
await p.keyboard.type("ж");
await p.locator(".p2-parts > button").click();
const { parts, box } = await p.evaluate(() => {
  const els = [...document.querySelectorAll(".p2-partpad-ink")];
  const bb = els.map((e) => e.getBBox());
  const x = Math.min(...bb.map((r) => r.x)), y = Math.min(...bb.map((r) => r.y));
  return { parts: els.map((e) => [e.getAttribute("d"), e.getAttribute("stroke")]), box: [x, y, Math.max(...bb.map((r) => r.x + r.width)) - x, Math.max(...bb.map((r) => r.y + r.height)) - y] };
});
const size = box[2] / 0.68; // the letter takes 68 % of the width
const x0 = box[0] + box[2] / 2 - size / 2, y0 = box[1] + box[3] / 2 - size / 2;
const line = (y, w, c) => `<line x1="${x0}" x2="${x0 + size}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="${w}"/>`;
const slant = Array.from({ length: 16 }, (_, i) => { const x = Math.floor(x0 / 30) * 30 - 90 + i * 30, t = Math.tan((25 * Math.PI) / 180); return `<line x1="${x + (64 - y0) * t}" y1="${y0}" x2="${x + (64 - y0 - size) * t}" y2="${y0 + size}" stroke="#b9c4d0" stroke-width=".7"/>`; }).join("");
const q = await b.newPage({ viewport: { width: 1080, height: 1080 } });
await q.setContent(`<body style="margin:0"><svg width="1080" height="1080" viewBox="${x0} ${y0} ${size} ${size}"><rect x="${x0}" y="${y0}" width="${size}" height="${size}" fill="#fffdf8"/>${slant}${line(16, 0.8, "#8a95a1")}${line(64, 1.6, "#2f3842")}${parts.map(([d, c]) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg>`);
await q.screenshot({ path: `${S}/cover.png` });

// The cover of the Reels, $OUT/cover-reels.png, 1080x1920: the profile's grid shows only its middle (3:4, in places a square), so the
// title and the letter are inside the middle square.
const W = box[2] / 0.76, H = (W * 1920) / 1080, X = box[0] + box[2] / 2 - W / 2, Y = 40 - H * 0.6; // the letter's middle at 60 % of the height
const row = (y, w, c) => `<line x1="${X}" x2="${X + W}" y1="${y}" y2="${y}" stroke="${c}" stroke-width="${w}"/>`;
const tan = Math.tan((25 * Math.PI) / 180);
const slants = Array.from({ length: 24 }, (_, i) => { const x = Math.floor(X / 30) * 30 - 240 + i * 30; return `<line x1="${x + (64 - Y) * tan}" y1="${Y}" x2="${x + (64 - Y - H) * tan}" y2="${Y + H}" stroke="#d3dae2" stroke-width=".6"/>`; }).join("");
const font = ["cyrillic", "latin"].map((n) => `@font-face{font-family:N;font-weight:900;src:url(data:font/woff2;base64,${fs.readFileSync(new URL(`../../../landing/fonts/nunito-${n}-900-normal.woff2`, import.meta.url)).toString("base64")});unicode-range:${n === "latin" ? "U+0-FF,U+2000-206F" : "U+400-45F"}}`).join("");
const r = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await r.setContent(`<style>${font}body{margin:0}h1{position:absolute;left:0;right:0;top:520px;margin:0;text-align:center;font:900 124px/1.18 N;color:#1f2d2b}h1 b{background:#ffd84d;border-radius:26px;padding:0 26px}</style><svg width="1080" height="1920" viewBox="${X} ${Y} ${W} ${H}" style="position:absolute"><rect x="${X}" y="${Y}" width="${W}" height="${H}" fill="#fffdf8"/>${slants}${row(16, 0.8, "#8a95a1")}${row(64, 1.6, "#2f3842")}${parts.map(([d, c]) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>`).join("")}</svg><h1>Не получается<br><b>буква</b>?</h1>`);
await r.evaluate(() => document.fonts.ready);
await r.screenshot({ path: `${S}/cover-reels.png` });
await b.close();
