import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium'});
try{
 const p=await b.newPage({viewport:{width:1000,height:800},hasTouch:true});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.setContent(readFileSync(process.argv[2]??'/workspace/red-car-animation.html','utf8'));await p.waitForFunction(()=>window.__stepReview);
 await p.clock.install();await p.clock.pauseAt(new Date());
 const svg=p.locator('.board svg'),original=await svg.innerHTML();
 const ground=svg.locator(':scope > [data-layer=background]'),still=await ground.innerHTML();
 await p.locator('#animate').click();
 const layer=p.locator('[data-finale=car-drive]');
 const flash=()=>p.locator('[data-car-lights]').evaluate(n=>Number(n.getAttribute('opacity')));
 const dx=()=>layer.evaluate(n=>n.transform.baseVal.consolidate().matrix.e);
 await p.clock.runFor(150);assert(await flash()>.9);assert.equal(await dx(),0);
 await svg.screenshot({path:'/workspace/red-car-flashing.png'});
 await p.clock.runFor(210);assert.equal(await flash(),0);
 await p.clock.runFor(200);assert(await flash()>.9);
 await p.clock.runFor(210);assert.equal(await flash(),0);assert.equal(await dx(),0);
 await p.clock.runFor(400);
 assert(Number(await p.locator('[data-car-honk]').getAttribute('opacity'))>.9);assert.equal(await dx(),0);
 await p.clock.runFor(1330);
 assert(await dx()>0);
 assert(await layer.evaluate(n=>{const m=n.transform.baseVal.consolidate().matrix;return m.a>0&&m.d>0&&m.b===0&&m.c===0}),'Drive right without mirroring');
 for(const prefix of ['rear','front']){
  const hubs=await p.locator(`[data-finish-part=${prefix}-hub]`).evaluateAll(ns=>ns.map(n=>n.getAttribute('transform')));
  assert.equal(hubs.length,2);assert.equal(new Set(hubs).size,1);assert(hubs[0].startsWith('rotate('));
  assert.equal(await p.locator(`[data-finish-part=${prefix}-wheel]`).getAttribute('transform'),null,'Keep original tire and body joins intact');
 }
 assert.equal(await ground.innerHTML(),still,'Drawn ground remains stationary');
 assert.equal(await p.locator('[data-car-ground-patch]').getAttribute('transform'),null);
 await svg.screenshot({path:'/workspace/red-car-driving.png'});
 await p.clock.runFor(2400);
 assert(await layer.evaluate(n=>n.getBoundingClientRect().left>n.ownerSVGElement.getBoundingClientRect().right),'Whole car exits the physical right edge');
 await p.clock.runFor(1300);assert.equal(await svg.innerHTML(),original,'Exact restoration');
 await p.locator('#animate').click();await p.clock.runFor(900);await p.locator('#animate').click();assert.equal(await layer.count(),1);
 await p.evaluate(()=>window.__stepReview.show(4));assert.equal(await layer.count(),0);assert.equal(await p.locator('[data-car-ground-patch]').count(),0);
 await p.emulateMedia({reducedMotion:'reduce'});await p.locator('#animate').click();assert.equal(await layer.count(),0);
 await p.emulateMedia({reducedMotion:'no-preference'});await p.setViewportSize({width:390,height:844});
 await p.locator('#animate').click();await p.clock.runFor(560);await p.screenshot({path:'/workspace/red-car-animation-phone.png'});
 // Render the same horn offline, including its delay, for the downloadable MP4.
 const audioSource=readFileSync('src/topics/renderers/drawing/hornSound.js','utf8');
 const audio=await p.evaluate(async source=>{
  const {createCarHorn}=await import(URL.createObjectURL(new Blob([source],{type:'text/javascript'})));
  const context=new OfflineAudioContext(1,Math.round(6.4*44100),44100);
  const horn=createCarHorn({contextFactory:()=>context,visibilityTarget:{hidden:false}});
  const played=horn.play(.85),buffer=await context.startRendering();horn.dispose();
  return {played,samples:Array.from(buffer.getChannelData(0))};
 },audioSource);
 assert(audio.played);
 const rms=(a,z)=>Math.sqrt(audio.samples.slice(Math.floor(a*44100),Math.floor(z*44100)).reduce((sum,v)=>sum+v*v,0)/((z-a)*44100));
 assert(rms(.05,.7)<.00001,'Silence while the headlights flash');assert(rms(.89,.99)>.01);assert(rms(1.16,1.26)>.01);assert(rms(1.5,2)<.00001);
 const wav=Buffer.alloc(44+audio.samples.length*2);wav.write('RIFF',0);wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(44100,24);wav.writeUInt32LE(88200,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(audio.samples.length*2,40);
 audio.samples.forEach((v,i)=>wav.writeInt16LE(Math.round(Math.max(-1,Math.min(1,v))*32767),44+i*2));
 mkdirSync('output/red-car-review/animation-frames',{recursive:true});writeFileSync('output/red-car-review/horn.wav',wav);
 await p.locator('#effects').uncheck();await p.setViewportSize({width:960,height:760});await p.locator('#animate').click();
 for(let i=0;i<153;i++){
  await svg.screenshot({path:`output/red-car-review/animation-frames/frame-${String(i).padStart(3,'0')}.png`});
  await p.clock.runFor(1000/24);
 }
 assert.deepEqual(errors,[]);
 console.log('PASS: two headlight flashes, then delayed horn, then rightward drive; spinning hubs, fixed ground and tire joints, full exit, restore/replay/cancel/reduced motion and phone; 153 frames plus horn WAV');
}finally{await b.close()}
