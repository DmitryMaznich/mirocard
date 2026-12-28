// node docs/mockups/newsletter-2026-12-28/build.mjs — one self-contained index.html
import { readFileSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
const root = new URL("../../../", import.meta.url), here = new URL("./", import.meta.url);
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 150, height: 40 }, deviceScaleFactor: 2 });
await p.setContent(`<body style="margin:0;background:transparent"><div style="width:150px">${readFileSync(new URL("landing/mironium-logo.svg", root), "utf8")}</div>`);
const logo = `data:image/png;base64,${(await p.locator("svg").screenshot({ omitBackground: true })).toString("base64")}`;
await b.close();
const image = `data:image/webp;base64,${readFileSync(new URL("landing/screen-print-letters-v1.webp", root)).toString("base64")}`;
writeFileSync(new URL("index.html", here), readFileSync(new URL("page.html", here), "utf8")
  .replace("/*MODULE*/", () => readFileSync(new URL("newsletter-email.mjs", here), "utf8").replaceAll("export ", ""))
  .replace("/*IMAGES*/", () => JSON.stringify({ "print-letters": image })).replace("/*LOGO*/", () => JSON.stringify(logo)));
