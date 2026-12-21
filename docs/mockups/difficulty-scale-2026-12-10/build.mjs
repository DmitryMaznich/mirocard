// Собирает макет: настоящие стили приложения (src/styles.css) + шкала. node docs/mockups/difficulty-scale-2026-12-10/build.mjs
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const dir = path.dirname(fileURLToPath(import.meta.url)), repo = path.resolve(dir, "../../..");
const r = f => fs.readFileSync(path.join(dir, f), "utf8");
const app = fs.readFileSync(path.join(repo, "src/styles.css"), "utf8").replace(/url\([^)]*\.(ttf|woff2?)[^)]*\)/g, "local('Nunito')");
const fonts = [400, 600, 700, 800, 900].map(w => `@font-face{font-family:"Nunito";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(repo, `node_modules/@fontsource/nunito/files/nunito-cyrillic-${w}-normal.woff2`)).toString("base64")}) format("woff2")}`).join("\n");
const page = (css, body, js) => `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Шкала сложности — макет</title>
<style>${fonts}\n${app}\n${r(css)}</style><body>${r(body)}<script>${r(js)}</script></body></html>`;
fs.writeFileSync(path.join(dir, "v1.html"), page("scale.css", "body.html", "scale.js"));
fs.writeFileSync(path.join(dir, "index.html"), page("scale2.css", "body2.html", "scale2.js"));
if (0) fs.writeFileSync(path.join(dir, "index.html"), `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Шкала сложности — макет</title>
<style>${fonts}\n${app}\n${r("scale.css")}</style><body>${r("body.html")}<script>${r("scale.js")}</script></body></html>`);
console.log("ok");
