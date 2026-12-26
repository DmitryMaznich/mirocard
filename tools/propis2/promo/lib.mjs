/* global document, window, WheelEvent, process */
import { createRequire } from "module"; const require=createRequire("/opt/x/"); 
export const { chromium } = require("playwright");
export const S=process.env.OUT; // the output folder
export async function open(b, lang="ru", dsf=1.5){ const c = await b.newContext({ viewport:{width:405,height:720}, deviceScaleFactor:dsf, hasTouch:true, isMobile:true, locale:"ru-RU" });
const p = await c.newPage(); p.on("pageerror",e=>console.log("ERR",e.message));
await p.goto("http://127.0.0.1:5199/tools/propis2/promo/stand.html"); await p.waitForFunction(()=>window.__start,null,{timeout:60000});
await p.addStyleTag({content:":root{--app-safe-top:40px !important;--app-safe-bottom:24px !important}"});
await p.evaluate(s=>window.__start(s),lang); await p.waitForTimeout(1500); return p; }
export async function fresh(p){ await p.getByText("Новая тетрадь").first().click(); await p.waitForTimeout(900); await p.locator('[aria-label="Текст страницы"]').focus(); }
export async function lines(p,a){ for(let i=0;i<a.length;i++){ if(i) await p.keyboard.press("Enter"); if(a[i]) await p.keyboard.type(a[i]); await p.waitForTimeout(150);} await p.waitForTimeout(600);}
