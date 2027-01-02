import {mkdirSync} from 'node:fs';
import {test,expect} from '@playwright/test';
import {openSettings,typePin} from './adultPin.mjs';

const SHOTS='.cache/kohs-shots/';
mkdirSync(SHOTS,{recursive:true});
const LEVELS={'Начинающий':['beginner',1],'Любитель':['amateur',6],'Знаток':['expert',9],'Мастер':['master',12],'Грандмастер':['grandmaster',15]};
const game=page=>page.locator('.kohs-game');
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const bell=page=>button(page,'Колокольчик — узор готов');
async function openGame(page,{goal,level,step,motion='reduce'}={}) {
  await page.emulateMedia({reducedMotion:motion});
  await page.goto('/tests/responsive/games.html');
  if(goal)await page.evaluate(goal=>localStorage.setItem('games:prize:race-kid',JSON.stringify({tracks:Object.fromEntries(['beginner','amateur','expert','master','grandmaster'].map(level=>['kohs:'+level,{goal}]))})),goal);
  // The steps inside a level are not on the screen: a test opens the one it needs through the saved progress.
  if(step>1)await page.evaluate(([id,step])=>localStorage.setItem('games:kohs:race-kid',JSON.stringify({steps:{[id]:step}})),[LEVELS[level][0],LEVELS[level][1]+step-1]);
  await button(page,/^Узоры из кубиков/).click();
}
async function choose(page,level) {
  await page.getByRole('radio',{name:new RegExp('^'+level)}).click();
}
async function start(page,level,step,options) {
  await openGame(page,{level,step,...options});
  await openSettings(page);
  await choose(page,level);
  await button(page,'Начать').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
const cell=(page,index)=>page.locator(`.kohs-cell[data-index="${index}"]`);
async function solve(page) {
  const pattern=await game(page).getAttribute('data-pattern');
  for(const [index,code] of [...pattern].entries()) {
    const turns='abcd'.indexOf(code);
    await page.locator(`[data-pick="${turns<0?code:'t'}"]`).tap();
    await cell(page,index).tap();
    for(let i=0;i<turns;i++)await cell(page,index).tap();
  }
  await expect(game(page)).toHaveAttribute('data-phase','ready');
}
// The same through the keyboard path, all in the page: a 5 × 5 pattern is fifty taps.
async function solveFast(page) {
  await game(page).evaluate(async root=>{
    const press=async selector=>{root.querySelector(selector).click();await new Promise(requestAnimationFrame);};
    for(const [index,code] of [...root.dataset.pattern].entries()) {
      const turns='abcd'.indexOf(code);
      await press(`[data-pick="${turns<0?code:'t'}"]`);
      for(let i=0;i<=Math.max(0,turns);i++)await press(`.kohs-cell[data-index="${index}"]`);
    }
  });
  await expect(game(page)).toHaveAttribute('data-phase','ready');
}
async function drag(page,from,to) {
  const box=await from.boundingBox(),end=to.x===undefined?await to.boundingBox():{...to,width:0,height:0};
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
  await page.mouse.move(end.x+end.width/2,end.y+end.height/2,{steps:5});await page.mouse.up();
}
const kinds=page=>page.locator('.kohs-cell').evaluateAll(cells=>cells.map(item=>item.querySelector('.kohs-cube')?.dataset.kind??'').join());

test('the track fills pattern by pattern, then the bell and one prize video',async({page})=>{
  await start(page,'Начинающий',1,{goal:3});
  for(const done of [1,2]) {
    await solve(page);
    await expect(bell(page)).toHaveCount(0);
    await expect(page.getByRole('img',{name:`До видео собрано узоров: ${done} из 3`,exact:true})).toBeVisible();
    await button(page,'Дальше').click();
  }
  await solve(page);
  await bell(page).click();
  await expect.poll(()=>page.locator('.fifteen-game audio').evaluate(sound=>sound.played.length)).toBe(1);
  await expect(page.locator('.reward-modal__title')).toHaveText('Узор готов!');
  await button(page,'Вернуться к узорам').click();
  await button(page,'Играть ещё').click();
  await expect(page.locator('.reward-modal-overlay')).toHaveCount(0);
  await expect(page.getByRole('img',{name:'До видео собрано узоров: 0 из 3',exact:true})).toBeVisible();
});

test('a cube is dragged, moved, replaced, taken away; keyboard and taps work too',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await start(page,'Знаток',1,{motion:'no-preference'});
  const pick=kind=>page.locator(`[data-pick="${kind}"]`);
  await drag(page,pick('t'),cell(page,8));
  expect(await kinds(page)).toBe(',,,,,,,,t');
  await drag(page,cell(page,8),cell(page,0));
  expect(await kinds(page)).toBe('t,,,,,,,,');
  await drag(page,pick('1'),cell(page,0));
  expect(await kinds(page)).toBe('1,,,,,,,,');
  await drag(page,pick('0'),{x:5,y:810});
  expect(await kinds(page)).toBe('1,,,,,,,,');
  await drag(page,cell(page,0),{x:5,y:810});
  expect(await kinds(page)).toBe(',,,,,,,,');
  await expect(page.locator('.kohs-ghost')).toHaveCount(0);
  await pick('t').focus();await page.keyboard.press('Enter');
  await expect(pick('t')).toHaveAttribute('aria-pressed','true');
  await cell(page,4).focus();await page.keyboard.press('Enter');await page.keyboard.press('Enter');
  await expect(cell(page,4).locator('.kohs-face')).toHaveAttribute('style',/rotate\(90deg\)/);
});

test('hints: lines, the cell, the cube; a shown cube can be left out of the track',async({page})=>{
  await openGame(page,{level:'Любитель',step:3});
  await openSettings(page);
  await choose(page,'Любитель');
  await page.getByRole('switch',{name:'Засчитывать узоры, где подсказка показала кубик',exact:true}).click();
  await button(page,'Начать').click();
  const cuts=page.locator('.kohs-sample path[stroke="#36505b"]');
  await expect(cuts).toHaveCount(0);
  await button(page,'Подсказка').click();
  await expect(cuts).toHaveCount(1);
  await button(page,'Подсказка').click();
  await expect(page.locator('.kohs-mark')).toHaveCount(2);
  await expect(page.locator('.prize-track [data-state=now]')).toHaveCount(1);
  await button(page,'Подсказка').click();
  await expect(page.locator('.kohs-mark .kohs-cube')).toHaveCount(1);
  await page.screenshot({path:SHOTS+'hint.png'});
  await expect(page.locator('.prize-track [data-state=now]')).toHaveCount(0);
  await solve(page);
  await expect(page.getByRole('img',{name:'До видео собрано узоров: 0 из 5',exact:true})).toBeVisible();
});

test('an unfinished pattern survives a reload, a finished prize is given once',async({page})=>{
  await start(page,'Знаток',2,{goal:1});
  await page.locator('[data-pick="1"]').tap();await cell(page,3).tap();
  await openGame(page);
  await page.screenshot({path:SHOTS+'resume.png'});
  await button(page,'Продолжить').click();
  expect(await kinds(page)).toBe(',,,1,,,,,');
  await solve(page);
  await openGame(page);
  await button(page,'Продолжить').click();
  await expect(bell(page)).toBeVisible();
  // The adult starts anew without the bell: the prize still waits.
  await openGame(page);
  await button(page,'Начать заново').click();
  await button(page,'Играть').click();
  await bell(page).click();
  await expect(page.locator('.reward-modal__title')).toBeVisible();
  await openGame(page);
  await button(page,'Играть').click();
  await expect(game(page)).toHaveAttribute('data-phase','playing');
  await expect(page.getByRole('img',{name:'До видео собрано узоров: 0 из 1',exact:true})).toBeVisible();
});

test('every five patterns get harder by themselves; the level changes only behind the PIN',async({page})=>{
  await start(page,'Начинающий',4,{goal:20});
  for(let i=0;i<10;i++) {
    await expect(game(page)).toHaveAttribute('data-step',i<5?'4':'5');
    await solve(page);
    await button(page,'Дальше').click();
  }
  await expect(game(page)).toHaveAttribute('data-step','5');
  await expect(page.getByRole('img',{name:'До видео собрано узоров: 10 из 20',exact:true})).toBeVisible();
  await openGame(page);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.screenshot({path:SHOTS+'child.png'});
  await button(page,'Настройки').click();
  await typePin(page,'1111');
  await expect(page.getByText('Неверный PIN')).toBeVisible();
  await typePin(page);
  await expect(page.getByText('Освоено: пора на уровень «Любитель»')).toBeVisible();
  await expect(page.getByText(/Ступень/)).toHaveCount(0);
  await page.screenshot({path:SHOTS+'mastered.png'});
  await button(page,'Начать уровень сначала').click();
  await expect(button(page,'Начать уровень сначала')).toHaveCount(0);
  await button(page,'Начать').click();
  await expect(game(page)).toHaveAttribute('data-step','1');
});

test('every level fits tablets and phones with safe areas',async({page})=>{
  for(const level of Object.keys(LEVELS)) {
    await start(page,level,1,{goal:20});
    await page.evaluate(()=>{for(const [side,size] of [['top',44],['right',20],['bottom',24],['left',20]])document.documentElement.style.setProperty('--app-safe-'+side,size+'px');});
    for(const size of [{width:1180,height:820},{width:1024,height:768},{width:768,height:1024},{width:390,height:844},{width:844,height:390}]) {
      await page.setViewportSize(size);
      const boxes=await page.evaluate(()=>['.fifteen-back','.kohs-sample','.kohs-board','.kohs-tray','.fifteen-hint','.prize-track'].map(name=>{
        const {left,top,right,bottom}=document.querySelector(name).getBoundingClientRect();return {name,left,top,right,bottom};
      }));
      for(const box of boxes) {
        const where=`${level} ${size.width} ${box.name}`;
        expect(box.left,where).toBeGreaterThanOrEqual(19);
        expect(box.top,where).toBeGreaterThanOrEqual(43);
        expect(box.right,where).toBeLessThanOrEqual(size.width-19);
        expect(box.bottom,where).toBeLessThanOrEqual(size.height-23);
        for(const other of boxes)if(other!==box)
          expect(box.left<other.right&&other.left<box.right&&box.top<other.bottom&&other.top<box.bottom,`${where}/${other.name}`).toBe(false);
      }
      expect((await cell(page,0).boundingBox()).width,`${level} ${size.width}`).toBeGreaterThanOrEqual(48);
      if(level==='Грандмастер')await page.screenshot({path:`${SHOTS}grandmaster-${size.width}.png`});
    }
  }
});

test('the dialogs, the library tile and a ready pattern fit the screen',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/tests/responsive/games.html');
  await button(page,/^Узоры из кубиков/).scrollIntoViewIfNeeded();
  await page.screenshot({path:SHOTS+'library.png'});
  await button(page,/^Узоры из кубиков/).click();
  const sizes=[{width:1180,height:820},{width:390,height:844},{width:844,height:390}];
  for(const size of sizes) {
    await page.setViewportSize(size);
    const box=await button(page,'Настройки').boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(size.height);
  }
  await openSettings(page);
  for(const size of sizes) {
    await page.setViewportSize(size);
    const box=await button(page,'Начать').boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(size.height);
    expect(await page.locator('.fifteen-dialog-body').evaluate(body=>body.scrollWidth-body.clientWidth),`${size.width}`).toBeLessThanOrEqual(0);
    await page.screenshot({path:`${SHOTS}settings-${size.width}.png`});
  }
  await page.setViewportSize(sizes[0]);
  await choose(page,'Начинающий');
  await button(page,'Начать').click();
  for(let i=0;i<7;i++){await solve(page);await button(page,'Дальше').click();}
  await solve(page);
  await expect(page.getByText('Дом',{exact:true})).toBeVisible();
  await page.screenshot({path:SHOTS+'ready.png'});
});

test('the hardest level is built to the end, the summary tells how',async({page})=>{
  await start(page,'Грандмастер',1,{goal:20});
  for(let i=0;i<9;i++) {
    await expect(game(page)).toHaveAttribute('data-step',String(15+Math.floor(i/3)));
    await solveFast(page);
    if(i%3===2)await page.screenshot({path:`${SHOTS}grandmaster-step${15+Math.floor(i/3)}.png`});
    await button(page,'Дальше').click();
  }
  await button(page,'Подсказка').click();
  await solveFast(page);
  await button(page,'Дальше').click();
  await openGame(page);
  await expect(button(page,'Как собирает ребёнок')).toHaveCount(0);
  await openSettings(page);
  await button(page,'Как собирает ребёнок').click();
  await expect(page.getByText('Собрано без подсказок: 9. С подсказкой: 1.')).toBeVisible();
  await expect(page.getByText(/^Лишних ходов почти нет \(поле 5\s×\s5\)/)).toBeVisible();
  await expect(page.getByText(/^Без линий .*\(поле 5\s×\s5\)/)).toBeVisible();
  await expect(page.locator('.kohs-summary tbody tr')).toHaveCount(1);
  await expect(page.locator('.kohs-summary tbody td').last()).toHaveText('0');
  for(const size of [{width:1180,height:820},{width:390,height:844},{width:844,height:390}]) {
    await page.setViewportSize(size);
    const box=await button(page,'К настройкам').boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(size.height);
    expect(await page.locator('.fifteen-dialog-body').evaluate(body=>body.scrollWidth-body.clientWidth),`${size.width}`).toBeLessThanOrEqual(0);
    await page.screenshot({path:`${SHOTS}summary-${size.width}.png`});
  }
  await button(page,'Начать сводку заново').click();
  await button(page,'Оставить').click();
  await expect(page.getByText(/Собрано без подсказок: 9/)).toBeVisible();
  await button(page,'Начать сводку заново').click();
  await button(page,'Стереть').click();
  await expect(page.getByText(/Пока показывать нечего/)).toBeVisible();
  await button(page,'К настройкам').click();
  await button(page,'Начать').click();
  await openGame(page);await openSettings(page);
  await button(page,'Как собирает ребёнок').click();
  await expect(page.getByText(/Пока показывать нечего/)).toBeVisible();
});

test('the summary clock stops on a pause and takes a long break for a minute',async({page})=>{
  await page.clock.install();
  await start(page,'Знаток',1);
  const first=page.locator('[data-pick="1"]'),time=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('games:kohs:race-kid')).round.ms);
  await first.tap();await cell(page,0).tap();
  const before=await time();
  await button(page,'К играм').click();
  await page.clock.runFor(600000);
  await button(page,'Продолжить').click();
  await first.tap();await cell(page,1).tap();
  expect(await time()-before).toBeLessThan(20000);
  await page.clock.runFor(600000);
  await first.tap();
  const long=await time()-before;
  expect(long).toBeGreaterThanOrEqual(60000);
  expect(long).toBeLessThan(80000);
});
