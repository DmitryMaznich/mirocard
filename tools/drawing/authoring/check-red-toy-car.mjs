import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFileSync,mkdirSync} from 'node:fs';
const lesson=JSON.parse(readFileSync(new URL('../lessons/red_toy_car.json',import.meta.url)));
assert.equal(lesson.steps.length,22);const total=lesson.steps.length;assert.deepEqual(lesson.palette,['black','bright_red','gray','yellow']);
const continuous=lesson.steps.find(s=>s.part==='upper-outline');assert.equal(continuous.paths.length,1);assert.equal((continuous.paths[0].match(/M/g)||[]).length,1);assert(continuous.paths[0].startsWith('M20.00000 867.00000'));assert(continuous.paths[0].endsWith('530.00000 708.00000'));
assert(!lesson.steps.some(s=>['rear-body','roof','windshield'].includes(s.part)));
for(const step of lesson.steps.filter(s=>s.kind==='stroke'))for(const item of step.paths){const d=typeof item==='string'?item:item.d;assert.equal((d.match(/M/g)||[]).length,1,'One path per physical line: '+step.title)}
assert.equal(lesson.steps.find(s=>s.kind==='color'&&s.part==='body').fill,'#ed1c24');
assert.deepEqual(lesson.steps.slice(0,5).map(s=>s.part),['window-base','door-divider','rear-wheel','front-wheel','rear-window-pillar']);
assert.equal(lesson.steps.find(s=>s.part==='reflections').paths.length,6);
assert(lesson.steps.every((s,i)=>i===0||s.sourceTime>=lesson.steps[i-1].sourceTime));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium'});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent(readFileSync(process.argv[2]??'/workspace/red-car-steps.html','utf8'));
 await page.waitForFunction(()=>window.__stepReview);
 await page.clock.install();await page.clock.pauseAt(new Date());
 await page.locator('#instant').uncheck();
 for(let i=0;i<total;i++){
  const step=lesson.steps[i];await page.evaluate(i=>window.__stepReview.show(i),i);await page.clock.runFor(90);
  assert((await page.evaluate(()=>window.__stepReview.get())).busy,`Animate step ${i+1}`);
  await page.clock.runFor(Math.max(16000,(step.paths?.length??step.regions?.length??1)*7500));
  const state=await page.evaluate(()=>window.__stepReview.get());assert.equal(state.index,i+1);assert(!state.busy);
  if(step.kind==='color'){
   const check=await page.evaluate(({index,background})=>{
    const layer=document.querySelector(`[data-layer=${background?'background-colors':'colors'}]`);
    let checked=0,bad=0;
    for(const region of layer.querySelectorAll(`[data-region="${index}"],[data-region^="${index}-"]`)){
     const clip=region.getAttribute('clip-path');if(!clip)continue;
     const shape=document.getElementById(clip.slice(5,-1)).querySelector('path');
     for(const p of region.querySelectorAll('g[visibility] > path:first-child')){
      checked++;const point=p.getPointAtLength(p.getTotalLength()/2);
      if(!shape.isPointInFill(point)&&!shape.isPointInStroke(point))bad++;
     }
    }
    return {checked,bad};
   },{index:i,background:!!step.background});
   assert.equal(check.bad,0,`No hidden pencil strokes outside clips in ${step.title}`);
  }
 }
 await page.locator('#repeat').tap();await page.clock.runFor(16000);
 assert.equal((await page.evaluate(()=>window.__stepReview.get())).index,total);
 const bounds=await page.locator('footer button,select,.board').evaluateAll(ns=>ns.map(n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,bottom:b.bottom}}));
 assert(bounds.every(b=>b.left>=0&&b.right<=390&&b.bottom<=844));
 await page.locator('#instant').check();await page.clock.resume();await page.waitForTimeout(120);
 await page.screenshot({path:'/workspace/red-car-phone.png'});
 await page.setViewportSize({width:1000,height:800});await page.waitForTimeout(160);
 await page.locator('.board svg').screenshot({path:'/workspace/red-car-draft.png'});
 mkdirSync('output/red-car-review/revised-frames',{recursive:true});
 for(let i=0;i<total;i++){
  await page.evaluate(i=>window.__stepReview.show(i),i);await page.waitForTimeout(100);
  if(i===lesson.steps.findIndex(s=>s.kind==='stroke'&&s.part==='ground')){
   assert.equal(await page.locator('[data-finish-part=reflections]').count(),6);
   await page.locator('.board svg').screenshot({path:'/workspace/red-car-outline.png'});
  }
  await page.locator('.board svg').screenshot({path:`output/red-car-review/revised-frames/step-${String(i).padStart(2,'0')}.png`});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: 22 progressive steps; continuous rear/roof/windscreen, true red; source order, four ordinary pencils, clipped colour strokes, repeat and phone layout');
}finally{await browser.close()}
