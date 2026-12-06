import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFileSync,mkdirSync} from 'node:fs';
const lesson=JSON.parse(readFileSync(new URL('../lessons/blue_parrot_perch.json',import.meta.url)));
assert.equal(lesson.steps.length,24);
assert.deepEqual(lesson.palette,['black','red','yellow','green','blue','brown']);
assert.deepEqual(lesson.steps.slice(0,4).map(s=>s.part),['beak-border','head','eye','eye']);
assert(lesson.steps.findIndex(s=>s.part==='tail')>lesson.steps.findIndex(s=>s.part==='body'));
assert(lesson.steps.findIndex(s=>s.part==='branch')>lesson.steps.findIndex(s=>s.part==='feet'));
assert(lesson.steps.every((s,i)=>i===0||s.sourceTime>=lesson.steps[i-1].sourceTime),'Follow the source video order');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium'});
try{
 const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.setContent(readFileSync(process.argv[2]??'/workspace/blue-parrot-steps.html','utf8'));
 await page.waitForFunction(()=>window.__stepReview);
 await page.clock.install();await page.clock.pauseAt(new Date());
 await page.locator('#instant').uncheck();
 for(let i=0;i<lesson.steps.length;i++){
  await page.evaluate(i=>window.__stepReview.show(i),i);
  await page.clock.runFor(90);
  assert.equal((await page.evaluate(()=>window.__stepReview.get())).busy,true,`Animate step ${i+1}`);
  if(i===lesson.steps.length-1){
   const check=await page.evaluate(index=>{
    const region=document.querySelector(`[data-layer=background-colors] [data-region="${index}"]`);
    const clipId=region.getAttribute('clip-path').slice(5,-1);
    const branch=document.getElementById(clipId).querySelector('path');
    const inside=point=>branch.isPointInFill(point)||branch.isPointInStroke(point);
    const commands=[...region.querySelectorAll('g[visibility] > path:first-child')];
    const bad=commands.filter(p=>!inside(p.getPointAtLength(p.getTotalLength()/2))).length;
    const pencil=document.querySelector('[data-pencil]');const m=pencil.transform.baseVal.consolidate().matrix;
    return {commands:commands.length,bad,cursorInside:inside(new DOMPoint(m.e,m.f))};
   },i);
   assert(check.commands>0);assert.equal(check.bad,0,'No invisible pencil strokes outside the branch');
   assert(check.cursorInside,'Last colouring starts directly on the visible branch');
  }
  await page.clock.runFor(Math.max(16000,(lesson.steps[i].paths?.length??lesson.steps[i].regions?.length??1)*7500));
  const state=await page.evaluate(()=>window.__stepReview.get());
  assert.equal(state.index,i+1,`Complete step ${i+1}`);assert(!state.busy);
 }
 await page.locator('#repeat').tap();await page.clock.runFor(16000);
 assert.equal((await page.evaluate(()=>window.__stepReview.get())).index,24);
 const bounds=await page.locator('footer button,select,.board').evaluateAll(nodes=>nodes.map(n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,bottom:b.bottom}}));
 assert(bounds.every(b=>b.left>=0&&b.right<=390&&b.bottom<=844),'Phone controls fit screen');
 await page.screenshot({path:'/workspace/blue-parrot-phone.png'});
 await page.setViewportSize({width:850,height:1050});
 await page.locator('.board svg').screenshot({path:'/workspace/blue-parrot-draft.png'});
 // The branch colour and contour exclude the same foreground silhouette.
 const branch=lesson.steps.find(s=>s.kind==='stroke'&&s.part==='branch');
 const branchColour=lesson.steps.find(s=>s.kind==='color'&&s.part==='branch');
 assert.equal(branch.paths[0].occlusion.afterStep,0);
 assert(branchColour.d.endsWith(branch.paths[0].occlusion.d));
 assert(await page.locator('[data-layer=background-drawing] > path').getAttribute('clip-path'));
 await page.locator('#instant').check();
 mkdirSync('output/blue-parrot-review/frames',{recursive:true});
 for(let i=0;i<24;i++){
  await page.evaluate(i=>window.__stepReview.show(i),i);
  await page.locator('.board svg').screenshot({path:`output/blue-parrot-review/frames/step-${String(i).padStart(2,'0')}.png`});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: 24 progressive steps, source order, six pencils, repeat and phone layout; branch stays behind body and feet');
}finally{await browser.close()}
