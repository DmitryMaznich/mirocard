import {test,expect} from '@playwright/test';
import {openSettings,typePin} from './adultPin.mjs';

async function openGame(page,{motion='reduce',boards,step}={}) {
  await page.emulateMedia({reducedMotion:motion});
  await page.goto('/tests/responsive/games.html');
  if(boards)await page.evaluate(goal=>localStorage.setItem('games:prize:race-kid',JSON.stringify({tracks:Object.fromEntries([1,2,3,4,5,6,7].map(step=>['fifteen:'+step,{goal}]))})),boards);
  // The steps are not on the screen: a test opens the one it needs through the saved settings.
  if(step)await page.evaluate(step=>localStorage.setItem('games:fifteen:race-kid',JSON.stringify({step})),step);
  await page.getByRole('button',{name:/^Пятнашки/}).click();
}
async function start(page,step,options) {
  await openGame(page,{...options,step});
  await openSettings(page);
  await page.getByRole('button',{name:'Начать',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
const game=page=>page.locator('.fifteen-game');
async function hintedMove(page) {
  const nudged=page.locator('.fifteen-tile[data-nudge]');
  for(let i=0;i<2&&!await nudged.count();i++)await page.getByRole('button',{name:'Подсказка',exact:true}).click();
  await nudged.tap({force:true});
  await expect(game(page)).not.toHaveAttribute('data-phase','moving');
}
async function solve(page) {
  for(let i=0;i<200&&await game(page).getAttribute('data-phase')==='playing';i++)await hintedMove(page);
  await expect(game(page)).toHaveAttribute('data-phase','ready');
}
const indexOf=(page,tile)=>page.locator(`[data-tile="${tile}"]`).getAttribute('data-index');
const bell=page=>page.getByRole('button',{name:'Колокольчик — всё собрано',exact:true});

test('the track fills board by board, then the bell and one prize video',async({page})=>{
  await start(page,1,{boards:3});
  for(const done of [1,2]) {
    await solve(page);
    await expect(bell(page)).toHaveCount(0);
    await expect(page.getByRole('img',{name:`До видео собрано полей: ${done} из 3`,exact:true})).toBeVisible();
    await page.getByRole('button',{name:'Дальше',exact:true}).click();
  }
  await solve(page);
  await page.waitForTimeout(900);
  await expect(page.locator('.reward-modal-overlay')).toHaveCount(0);
  await bell(page).click();
  await expect.poll(()=>page.locator('.fifteen-game audio').evaluate(sound=>sound.played.length)).toBe(1);
  await expect(page.locator('.reward-modal__title')).toHaveText('Всё по порядку!');
  await page.getByRole('button',{name:'Вернуться к пятнашкам',exact:true}).click();
  await page.getByRole('button',{name:'Играть ещё',exact:true}).click();
  await expect(page.locator('.reward-modal-overlay')).toHaveCount(0);
  await expect(page.locator('.fifteen-tile')).toHaveCount(3);
});

test('tap, pull and keyboard move one tile; far and locked tiles stay',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await start(page,6,{motion:'no-preference'});
  await page.locator('[data-tile="1"]').click({force:true});
  await page.locator('.fifteen-tile[aria-disabled="true"]').last().click({force:true});
  await expect(game(page)).toHaveAttribute('data-moves','0');
  const near=page.locator('.fifteen-tile[aria-disabled="false"]').first(),number=await near.getAttribute('data-tile');
  const tile=page.locator(`[data-tile="${number}"]`),box=await tile.boundingBox(),from=Number(await indexOf(page,number));
  const blank=await page.locator('.fifteen-tile').evaluateAll(tiles=>{
    const taken=tiles.map(item=>Number(item.dataset.index));return Array.from({length:16},(_,i)=>i).find(i=>!taken.includes(i));
  });
  const dx=(blank%4-from%4)*box.width,dy=(Math.floor(blank/4)-Math.floor(from/4))*box.height;
  const x=box.x+box.width/2,y=box.y+box.height/2;
  async function pull(part) {
    await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+dx*part,y+dy*part,{steps:4});await page.mouse.up();
  }
  await pull(.15);await pull(-.6);
  await expect(game(page)).toHaveAttribute('data-moves','0');
  await pull(.7);
  await expect(game(page)).toHaveAttribute('data-moves','1');
  expect(Number(await indexOf(page,number))).toBe(blank);
  await expect(game(page)).toHaveAttribute('data-phase','playing');
  await tile.focus();await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-moves','2');
  expect(Number(await indexOf(page,number))).toBe(from);
});

test('the first hint sends a ghost tile home, the second shows the tile to move',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await start(page,7,{motion:'no-preference'});
  const hint=page.getByRole('button',{name:'Подсказка',exact:true});
  await hint.click();
  await expect(page.locator('.fifteen-ghost')).not.toHaveCount(0);
  await expect(page.locator('.fifteen-tile[data-nudge]')).toHaveCount(0);
  await page.waitForTimeout(1600);
  await page.screenshot({path:'.cache/fifteen-results/goal-1180.png'});
  await hint.click();
  await expect(page.locator('.fifteen-ghost')).toHaveCount(0);
  await expect(page.locator('.fifteen-tile[data-nudge]')).toHaveCount(1);
});

test('an unfinished board survives a reload; a finished round does not come back',async({page})=>{
  await start(page,5,{boards:1});
  await hintedMove(page);await hintedMove(page);
  const read=()=>page.locator('.fifteen-tile').evaluateAll(tiles=>tiles.map(item=>`${item.dataset.tile}:${item.dataset.index}`).join());
  const before=await read();
  await openGame(page);
  await expect(page.getByRole('heading',{name:'Продолжим?'})).toBeVisible();
  await page.screenshot({path:'.cache/fifteen-results/resume.png'});
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  expect(await read()).toBe(before);
  await solve(page);
  await openGame(page);
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await bell(page).click();
  await expect(page.locator('.reward-modal__title')).toHaveText('Всё по порядку!');
  await openGame(page);
  await openSettings(page);
  await expect(page.getByRole('radio',{name:/^Знаток/})).toHaveAttribute('aria-checked','true');
});

test('the standard board is solved by hints and pauses on the way',async({page})=>{
  await start(page,7);
  await hintedMove(page);
  await page.getByRole('button',{name:'К играм',exact:true}).click();
  await expect(page.getByRole('heading',{name:'Пауза'})).toBeVisible();
  await page.getByRole('button',{name:'Продолжить',exact:true}).click();
  await expect(game(page)).toHaveAttribute('data-moves','1');
  await solve(page);
  await expect(bell(page)).toBeVisible();
});

test('every step fits tablets and phones with safe areas',async({page})=>{
  for(const step of [1,2,4,7]) {
    await start(page,step,{boards:20});
    await page.evaluate(()=>{for(const [side,size] of [['top',44],['right',20],['bottom',24],['left',20]])document.documentElement.style.setProperty('--app-safe-'+side,size+'px');});
    for(const size of [{width:1180,height:820},{width:1024,height:768},{width:768,height:1024},{width:390,height:844},{width:844,height:390}]) {
      await page.setViewportSize(size);
      const boxes=await page.evaluate(()=>['.fifteen-back','.fifteen-sample','.fifteen-board','.fifteen-hint','.prize-track'].map(name=>{
        const {left,top,right,bottom}=document.querySelector(name).getBoundingClientRect();return {name,left,top,right,bottom};
      }));
      for(const box of boxes) {
        expect(box.left,`${step} ${size.width} ${box.name}`).toBeGreaterThanOrEqual(19);
        expect(box.top,`${step} ${size.width} ${box.name}`).toBeGreaterThanOrEqual(43);
        expect(box.right,`${step} ${size.width} ${box.name}`).toBeLessThanOrEqual(size.width-19);
        expect(box.bottom,`${step} ${size.width} ${box.name}`).toBeLessThanOrEqual(size.height-23);
        for(const other of boxes)if(other!==box)
          expect(box.left<other.right&&other.left<box.right&&box.top<other.bottom&&other.top<box.bottom,`${step} ${size.width} ${box.name}/${other.name}`).toBe(false);
      }
      expect((await page.locator('.fifteen-tile').first().boundingBox()).width).toBeGreaterThanOrEqual(64);
      if(step===7)await page.screenshot({path:`.cache/fifteen-results/step7-${size.width}.png`});
    }
  }
});

test('the start dialog and the library tile fit the screen',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/tests/responsive/games.html');
  await page.setViewportSize({width:1180,height:820});
  await page.getByRole('button',{name:/^Пятнашки/}).scrollIntoViewIfNeeded();
  await page.screenshot({path:'.cache/fifteen-results/library.png'});
  await page.getByRole('button',{name:/^Пятнашки/}).click();
  await openSettings(page);
  await page.getByRole('radio',{name:/^Мастер/}).click();
  await expect(page.getByRole('switch',{name:'Закреплять готовые ряды',exact:true})).toHaveAttribute('aria-checked','true');
  for(const size of [{width:1180,height:820},{width:390,height:844},{width:844,height:390}]) {
    await page.setViewportSize(size);
    const button=await page.getByRole('button',{name:'Начать',exact:true}).boundingBox();
    expect(button.y+button.height).toBeLessThanOrEqual(size.height);
    await page.screenshot({path:`.cache/fifteen-results/start-${size.width}.png`});
  }
});

test('a board with a shown move can be left out of the track',async({page})=>{
  await openGame(page,{step:2});
  await openSettings(page);
  await page.getByRole('switch',{name:'Засчитывать поля с подсказкой хода',exact:true}).click();
  await page.getByRole('button',{name:'Начать',exact:true}).click();
  await expect(page.locator('.prize-track [data-state=now]')).toHaveCount(1);
  await hintedMove(page);
  await expect(page.locator('.prize-track [data-state=now]')).toHaveCount(0);
  await solve(page);
  await expect(page.getByRole('img',{name:'До видео собрано полей: 0 из 5',exact:true})).toBeVisible();
  await page.getByRole('button',{name:'Дальше',exact:true}).click();
  await expect(page.locator('.prize-track [data-state=now]')).toHaveCount(1);
});

test('the child starts the last step without the PIN, the settings ask for it',async({page})=>{
  await start(page,4,{boards:3});
  await hintedMove(page);
  await openGame(page);
  await page.getByRole('button',{name:'Начать заново',exact:true}).click();
  await expect(page.getByRole('radio')).toHaveCount(0);
  for(const size of [{width:1180,height:820},{width:390,height:844},{width:844,height:390}]) {
    await page.setViewportSize(size);
    const box=await page.getByRole('button',{name:'Настройки',exact:true}).boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(size.height);
    await page.screenshot({path:`.cache/fifteen-results/child-${size.width}.png`});
  }
  await page.getByRole('button',{name:'Настройки',exact:true}).click();
  await typePin(page,'1111');
  await expect(page.getByText('Неверный PIN')).toBeVisible();
  await page.getByRole('button',{name:'Отмена',exact:true}).click();
  await page.getByRole('button',{name:'Играть',exact:true}).click();
  await expect(game(page)).toHaveAttribute('data-step','4');
  await expect(game(page)).toHaveAttribute('data-moves','0');
});

// The shortest way on a small board, without the game's own hints.
async function solveAlone(page,columns,rows) {
  const size=columns*rows,goal=Array.from({length:size},(_,i)=>(i+1)%size).join();
  const first=await page.locator('.fifteen-tile').evaluateAll((tiles,size)=>{const board=Array(size).fill(0);for(const tile of tiles)board[tile.dataset.index]=Number(tile.dataset.tile);return board;},size);
  const seen=new Set([first.join()]),queue=[[first,[]]];
  for(const [board,path] of queue) {
    if(board.join()===goal) {
      for(const tile of path){await page.locator(`[data-tile="${tile}"]`).tap();await expect(game(page)).not.toHaveAttribute('data-phase','moving');}
      return;
    }
    const blank=board.indexOf(0),x=blank%columns;
    for(const from of [x>0&&blank-1,x<columns-1&&blank+1,blank>=columns&&blank-columns,blank+columns<size&&blank+columns])if(from!==false) {
      const next=[...board];next[blank]=board[from];next[from]=0;
      if(!seen.has(next.join())){seen.add(next.join());queue.push([next,[...path,board[from]]]);}
    }
  }
}
test('three boards without a shown move open the next step after the bell, but never the next level',async({page})=>{
  await start(page,1,{boards:3});
  for(const step of ['1','2']) {
    await expect(game(page)).toHaveAttribute('data-step',step);
    for(let i=0;i<3;i++) {
      await solveAlone(page,step==='1'?2:3,2);
      if(i<2)await page.getByRole('button',{name:'Дальше',exact:true}).click();
    }
    await bell(page).click();
    await page.getByRole('button',{name:'Вернуться к пятнашкам',exact:true}).click();
    if(step==='1')await page.getByRole('button',{name:'Играть ещё',exact:true}).click();
  }
  await openGame(page);
  await openSettings(page);
  await expect(page.getByRole('radio',{name:/^Начинающий/})).toHaveAttribute('aria-checked','true');
  await expect(page.getByText(/Ступень/)).toHaveCount(0);
  await expect(page.getByText('Освоено: пора на уровень «Любитель»')).toBeVisible();
  await page.setViewportSize({width:1180,height:820});
  await page.screenshot({path:'.cache/fifteen-results/mastered.png'});
});

test('the number belongs to the whole level; a level left by mistake keeps its place',async({page})=>{
  await openGame(page,{step:2});
  await openSettings(page);
  await page.getByRole('button',{name:'Меньше полей',exact:true}).click();
  await page.getByRole('radio',{name:/^Знаток/}).click();
  await page.getByRole('radio',{name:/^Начинающий/}).click();
  const goal=page.locator('.prize-settings output');
  await expect(goal).toHaveText('4');
  await page.getByRole('button',{name:'Начать уровень сначала',exact:true}).click();
  await expect(goal).toHaveText('4');
  await page.getByRole('button',{name:'Начать',exact:true}).click();
  await expect(game(page)).toHaveAttribute('data-step','1');
});
