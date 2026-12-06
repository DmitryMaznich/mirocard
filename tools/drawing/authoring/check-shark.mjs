import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFileSync} from 'node:fs';
const lesson=JSON.parse(readFileSync(new URL('../lessons/smiling_shark.json',import.meta.url)));
const bellyStep=lesson.steps.findIndex(s=>s.part==='belly');
const finStep=lesson.steps.findIndex(s=>s.kind==='stroke'&&s.part==='side-fin');
const belly=lesson.steps[bellyStep];
assert.equal(belly.paths.length,1);
assert.equal((belly.paths[0].d.match(/M/g)||[]).length,1);
assert(belly.paths[0].d.startsWith('M170.00000 360.00000'));
assert(belly.paths[0].d.endsWith('650.00000 308.00000'));
assert.equal(belly.paths[0].occlusion.afterStep,finStep+1);
const browser=await chromium.launch({executablePath:'/usr/bin/chromium'});
try{
 const page=await browser.newPage({viewport:{width:1000,height:750}});
 await page.setContent(readFileSync(process.argv[2]??'/workspace/shark-continuous-bottom.html','utf8'));
 await page.waitForFunction(()=>window.__stepReview);
 const bottom=page.locator('[data-layer=drawing]>path[data-finish-part=belly]');
 await page.evaluate(i=>window.__stepReview.show(i),bellyStep);
 assert.equal(await bottom.getAttribute('clip-path'),null);
 await page.locator('.board svg').screenshot({path:'/workspace/shark-bottom-before-fins.png'});
 await page.evaluate(i=>window.__stepReview.show(i),finStep-1);
 assert.equal(await bottom.getAttribute('clip-path'),null);
 await page.locator('.board svg').screenshot({path:'/workspace/shark-before-fin.png'});
 await page.evaluate(i=>window.__stepReview.show(i),finStep);
 assert.match(await bottom.getAttribute('clip-path'),/^url\(#/);
 await page.locator('.board svg').screenshot({path:'/workspace/shark-after-fin.png'});
 // The drawing never loses the continuous path: only its covered portion is clipped.
 assert.equal(await bottom.getAttribute('d'),belly.paths[0].d);
 await page.evaluate(i=>window.__stepReview.show(i),finStep-1);
 assert.equal(await bottom.getAttribute('clip-path'),null);
 // During the later fin stroke the belly still stays intact, until completion.
 await page.clock.install();await page.clock.pauseAt(new Date());
 await page.locator('#instant').uncheck();
 await page.evaluate(i=>window.__stepReview.show(i),finStep);
 await page.clock.runFor(200);
 assert.equal(await bottom.getAttribute('clip-path'),null);
 await page.clock.runFor(15000);
 assert.match(await bottom.getAttribute('clip-path'),/^url\(#/);
 await page.locator('#animate').click();
 await page.locator('.board svg').screenshot({path:'/workspace/shark-draft.png'});
 console.log('PASS: one continuous mouth-to-tail stroke; fin occlusion starts only when its later outline completes; back/replay restores whole earlier stroke');
}finally{await browser.close()}
