import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFileSync,mkdirSync} from 'node:fs';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium'});
try{
 const p=await b.newPage({viewport:{width:850,height:1050},hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setContent(readFileSync(process.argv[2]??'/workspace/blue-parrot-animation.html','utf8'));
 await p.waitForFunction(()=>window.__stepReview);
 await p.clock.install();await p.clock.pauseAt(new Date());
 const svg=p.locator('.board svg'),original=await svg.innerHTML();
 const scenery=p.locator('[data-layer=background]'),still=await scenery.innerHTML();
 await p.locator('#animate').click();
 assert.equal(await p.locator('[data-finale=perched-parrot]').count(),1);
 await p.clock.runFor(580);
 assert(Number((await p.locator('[data-parrot-eye]').getAttribute('transform')).match(/scale\(1 ([^)]+)/)[1])<.08,'Eye closes smoothly');
 await svg.screenshot({path:'/workspace/blue-parrot-blink.png'});
 await p.clock.runFor(870);
 const moved=await p.locator('[data-parrot-motion]').evaluateAll(nodes=>nodes.map(n=>{
  const m=n.transform.baseVal.consolidate().matrix;
  return {part:n.dataset.parrotMotion,a:m.a,b:m.b,d:m.d,f:m.f};
 }));
 assert.equal(moved.length,3);assert(moved.filter(n=>n.part.startsWith('crest')).every(n=>n.d>1.70),'Both crest feathers lift');
 const tail=moved.find(n=>n.part==='tail');assert(tail.b<-.4,'Tail rises');
 const anchors=await p.locator('[data-parrot-motion]').evaluateAll(nodes=>nodes.map(n=>{
  const m=n.transform.baseVal.consolidate().matrix;
  const source=n.querySelector('use').getAttribute('clip-path');
  const clip=document.getElementById(source.slice(5,-1)).querySelector('rect');
  const vertical=n.dataset.parrotMotion==='tail';
  const root=vertical?Number(clip.getAttribute('x')):Number(clip.getAttribute('y'))+Number(clip.getAttribute('height'));
  const before=vertical?new DOMPoint(root,760):new DOMPoint(390,root);
  const after=before.matrixTransform(m);return Math.hypot(after.x-before.x,after.y-before.y);
 }));
 assert(anchors.every(d=>d<.001),'Moving free ends stay attached at the fixed seams');
 assert.equal(await scenery.innerHTML(),still,'Branch remains still');
 await svg.screenshot({path:'/workspace/blue-parrot-lifted.png'});
 await p.clock.runFor(1650);
 const returned=await p.locator('[data-parrot-motion]').evaluateAll(ns=>ns.map(n=>{const m=n.transform.baseVal.consolidate().matrix;return Math.abs(m.a-1)+Math.abs(m.b)+Math.abs(m.c)+Math.abs(m.d-1)+Math.abs(m.e)+Math.abs(m.f)}));
 assert(returned.every(v=>v<.001),'Crest and tail settle exactly at their starting shape');
 await p.clock.runFor(1300);assert.equal(await svg.innerHTML(),original,'Exact restoration');
 await p.locator('#animate').click();await p.clock.runFor(800);await p.locator('#animate').click();
 assert.equal(await p.locator('[data-finale]').count(),1,'One animation on replay');
 await p.evaluate(()=>window.__stepReview.show(5));assert.equal(await p.locator('[data-finale]').count(),0,'Step navigation cancels');
 await p.emulateMedia({reducedMotion:'reduce'});await p.locator('#animate').click();assert.equal(await p.locator('[data-finale]').count(),0);
 await p.emulateMedia({reducedMotion:'no-preference'});await p.setViewportSize({width:390,height:844});
 await p.locator('#animate').click();await p.clock.runFor(1450);
 const phoneLift=await p.locator('[data-parrot-motion]').evaluateAll(nodes=>nodes.map(n=>{
  const point=n.dataset.parrotMotion==='tail'?new DOMPoint(660,776):n.dataset.parrotMotion==='crest-tall'?new DOMPoint(360,332):new DOMPoint(431,388);
  const before=point.matrixTransform(n.parentNode.getScreenCTM()),after=point.matrixTransform(n.getScreenCTM());
  return {part:n.dataset.parrotMotion,pixels:before.y-after.y,top:after.y};
 }));
 assert(phoneLift.every(p=>p.pixels>18),'Every moving part visibly lifts on a phone');
 assert(phoneLift.filter(p=>p.part!=='crest-small').every(p=>p.pixels>30),'Long crest and tail lift by more than 30 phone pixels');
 const phoneBox=await svg.boundingBox();assert(phoneLift.every(p=>p.top>phoneBox.y+4),'Raised crest stays inside the drawing');
 console.log('Phone lift:',phoneLift.map(p=>({part:p.part,pixels:Math.round(p.pixels)})));
 await p.screenshot({path:'/workspace/blue-parrot-animation-phone.png'});
 assert.deepEqual(errors,[]);
 // Standalone video is rendered from the same real player and deterministic clock.
 await p.setViewportSize({width:760,height:960});
 await p.locator('#animate').click();
 mkdirSync('output/blue-parrot-review/animation-frames',{recursive:true});
 for(let i=0;i<109;i++){
  await svg.screenshot({path:`output/blue-parrot-review/animation-frames/frame-${String(i).padStart(3,'0')}.png`});
  await p.clock.runFor(1000/24);
 }
 console.log('PASS: blink, both crest feathers and tail lift and return, attached roots, fixed branch, exact restore, replay/cancel/reduced motion and phone; 109 video frames');
}finally{await b.close()}
