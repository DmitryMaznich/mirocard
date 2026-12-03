import assert from 'node:assert/strict';
import {chromium} from '@playwright/test';
const base=process.env.DRAWING_PREVIEW_URL??'http://localhost:3000/tools/drawing/preview.html';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH??'/usr/bin/chromium'});
try{
 for(const [id,title,duration] of [['smiling_shark','Улыбчивая акула',6000],['friendly_crocodile','Крокодил у воды',5500]]){
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://www.youtube.com/**',r=>r.fulfill({contentType:'text/html',body:''}));
  await page.goto(`${base}?lesson=${id}&bonus=1&enabled=1`);
  await page.getByRole('button',{name:title,exact:true}).tap();
  await page.getByRole('button',{name:'Начать рисовать',exact:true}).tap();
  await page.evaluate(()=>{document.querySelector('.preview-header').style.display='none';document.getElementById('root').style.height='100dvh'});
  await page.clock.install();await page.clock.pauseAt(new Date());
  const count=await page.evaluate(()=>window.lesson.steps.length);
  for(let i=0;i<count;i++){
   await page.locator('.drawing-primary[aria-label="Дальше"]').tap();await page.clock.runFor(20000);
  }
  assert.equal(await page.locator('.pin-gate-overlay').count(),0,'No PIN before finishing');
  await page.locator('.drawing-primary[aria-label="Дальше"]').tap();
  const bonus=page.getByRole('button',{name:'Дальше — бонус',exact:true});
  assert.equal(await page.locator('[data-finale]').count(),1,'Start the actual finale');
  assert(await bonus.isDisabled(),'Bonus must wait for the full finale: '+id);
  for(const ms of [600,duration-800]){
   await bonus.tap({force:true});await page.clock.runFor(ms);
   assert.equal(await page.locator('.pin-gate-overlay').count(),0,'Fast repeated taps must not open the PIN');
   assert.equal(await page.locator('[data-finale]').count(),1,'Repeated taps must not stop the finale');
   assert(await bonus.isDisabled(),'Still animating');
  }
  await page.clock.runFor(500);
  assert.equal(await page.locator('[data-finale]').count(),0,'Finale finishes naturally');
  assert(await bonus.isEnabled(),'Bonus unlocks when finale finishes');
  assert.equal(await page.locator('.pin-gate-overlay').count(),0,'Completion alone never opens the PIN');
  await bonus.tap();assert.equal(await page.locator('.pin-gate-overlay').count(),1);
  assert.equal(await page.evaluate(()=>window.bonusRequests),1);
  await page.locator('.pin-gate__cancel').tap();assert(await bonus.isEnabled());
  await page.locator('.drawing-back[aria-label="Начать сначала"]').tap();
  assert.equal(await page.locator('.drawing-back').count(),0,'Restart resets lesson');
  assert.deepEqual(errors,[]);await page.close();
  console.log('PASS finale before PIN:',id,'rapid taps, natural completion, explicit bonus, cancel and restart');
 }
}finally{await browser.close()}
