/* global document */
// The captions as transparent pictures, $OUT/cap/<id>.png (1080x1920). The texts are the owner's to approve.
import fs from "node:fs";
import { S, chromium } from "./lib.mjs";
export const CAPTIONS = {
  hook: ["Прописи для вашего<br>ребёнка — <b>за минуты</b>"],
  letter: ["Не получается<br><b>буква</b>?"],
  parts: ["Тренируйте<br><b>по элементам</b>", null, 118],
  words: ["Потом — <b>слова</b><br>и предложения"],
  paper: ["<b>Разлиновка</b> на выбор"],
  ru: ["<span style=font-size:27px>Прописи на <b>кириллице</b></span>", "Русский"],
  uk: ["<span style=font-size:27px>Прописи на <b>кириллице</b></span>", "Українська"],
  bg: ["<span style=font-size:27px>Прописи на <b>кириллице</b></span>", "Български"],
  kk: ["<span style=font-size:27px>Прописи на <b>кириллице</b></span>", "Қазақша"],
  en: ["И красивый<br><b>английский</b>"],
  style0: ["<b>5 стилей</b> письма", "Печатный"],
  style1: ["<b>5 стилей</b> письма", "Раздельный"],
  style2: ["<b>5 стилей</b> письма", "С соединениями"],
  style3: ["<b>5 стилей</b> письма", "С наклоном"],
  style4: ["<b>5 стилей</b> письма", "Американская пропись"],
  print: ["Лист готов,<br>можно <b>печатать</b>"],
  kits: ["А ещё есть<br><b>готовые тетради</b>"],
  staple: ["Распечатайте<br>и <b>скрепите</b>"],
};
const uri = (f, m) => `data:${m};base64,${fs.readFileSync(new URL(`../../../landing/${f}`, import.meta.url)).toString("base64")}`;
const RANGE = { latin: "U+0-FF,U+2000-206F", "latin-ext": "U+100-24F", cyrillic: "U+400-45F,U+490-491", "cyrillic-ext": "U+460-48F,U+492-52F" };
const fonts = Object.keys(RANGE).flatMap((s) => [800, 900].map((w) => `@font-face{font-family:N;font-weight:${w};src:url(${uri(`fonts/nunito-${s}-${w}-normal.woff2`, "font/woff2")});unicode-range:${RANGE[s]}}`)).join("");
const css = `${fonts}*{box-sizing:border-box}body{margin:0;font-family:N}.c{position:absolute;left:0;width:405px;top:500px;display:flex;flex-direction:column;align-items:center;gap:10px;transform:translateY(-50%)}.c p{margin:0;background:#fff;color:#1f2d2b;font-weight:900;font-size:30px;line-height:1.3;text-align:center;padding:13px 20px 15px;border-radius:18px;box-shadow:0 6px 24px rgba(30,40,40,.3);white-space:nowrap}.c b{font-weight:900;background:#ffd84d;border-radius:7px;padding:0 7px;margin:0 -1px}.l{background:#1f3833;color:#fff;font-weight:800;font-size:23px;border-radius:99px;padding:7px 22px}.e{width:405px;height:720px;background:#1f3833;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;color:#fff}.e img{width:270px}.e h1{margin:0;font-size:36px;line-height:1.3;font-weight:900;text-align:center}.e h1 b{background:#ffd84d;color:#1f2d2b;border-radius:9px;padding:0 9px}.e p{margin:0;font-size:24px;font-weight:800;color:#cfe3dd}.e span{font-size:26px;font-weight:800}`;
const b = await chromium.launch();
fs.mkdirSync(`${S}/cap`, { recursive: true });
const shot = async (id, html) => { const p = await b.newPage({ viewport: { width: 405, height: 720 }, deviceScaleFactor: 1080 / 405 }); await p.setContent(`<meta charset=utf-8><style>${css}</style>${html}`); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(150); await p.screenshot({ path: `${S}/cap/${id}.png`, omitBackground: true }); await p.close(); };
await Promise.all([
  ...Object.entries(CAPTIONS).map(([id, [text, label, y = 500]]) => shot(id, `<div class=c style="top:${y}px">${label ? `<div class=l>${label}</div>` : ""}<p>${text}</p></div>`)),
  shot("end", `<div class=e><img src="${uri("mironium-logo-white.svg", "image/svg+xml")}"><h1>Создайте прописи<br>для своего ребёнка<br><b>за несколько минут</b></h1><p>Быстро и просто</p><span>mironium.com</span></div>`),
]);
await b.close();
