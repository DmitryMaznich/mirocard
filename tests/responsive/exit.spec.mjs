import {mkdirSync} from 'node:fs';
import {test,expect} from '@playwright/test';
import {openSettings,typePin} from './adultPin.mjs';
import {exitItem,exitRange,solveExit} from '../../src/features/games/exitEngine.js';

const SHOTS='.cache/exit-shots/';
mkdirSync(SHOTS,{recursive:true});
const LEVELS={'Начинающий':['beginner',1],'Любитель':['amateur',4],'Знаток':['expert',6],'Мастер':['master',8]};
const game=page=>page.locator('.exit-game');
const button=(page,name)=>page.getByRole('button',{name,exact:true});
const bell=page=>button(page,'Колокольчик — такси выехало');
const car=(page,index)=>page.locator(`.exit-car[data-car="${index}"]`);
async function openGame(page,{goal,level,step,motion='reduce'}={}) {
  await page.emulateMedia({reducedMotion:motion});
  await page.goto('/tests/responsive/games.html');
  if(goal)await page.evaluate(goal=>localStorage.setItem('games:prize:race-kid',JSON.stringify({tracks:Object.fromEntries(['beginner','amateur','expert','master'].map(level=>['exit:'+level,{goal}]))})),goal);
  // The steps inside a level are not on the screen: a test opens the one it needs through the saved progress.
  if(step>1)await page.evaluate(([id,step])=>localStorage.setItem('games:exit:race-kid',JSON.stringify({steps:{[id]:step}})),[LEVELS[level][0],LEVELS[level][1]+step-1]);
  await button(page,/^Выезд/).click();
}
const choose=(page,level)=>page.getByRole('radio',{name:new RegExp('^'+level)}).click();
async function start(page,level,step,options) {
  await openGame(page,{level,step,...options});
  await openSettings(page);
  await choose(page,level);
  await button(page,'Начать').click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
async function look(page) {
  const [step,index]=await game(page).evaluate(item=>[Number(item.dataset.step),Number(item.dataset.index)]);
  return {board:exitItem(step,index),places:await page.locator('.exit-car').evaluateAll(cars=>cars.map(item=>Number(item.dataset.at)))};
}
async function dragCar(page,index,cells) {
  const {board}=await look(page),{across}=board.cars[index];
  const box=await car(page,index).boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  const way=cells*(across?box.height:box.width);
  await page.mouse.move(x,y);await page.mouse.down();
  await page.mouse.move(x+(across?way:0),y+(across?0:way),{steps:4});await page.mouse.up();
}
// Every other move by the arrows, the rest by dragging.
async function solve(page) {
  for(let turn=0;await game(page).getAttribute('data-phase')==='playing';turn++) {
    const {board,places}=await look(page),{car:index,at}=solveExit(board,places),way=at-places[index];
    if(turn%2)await dragCar(page,index,way);
    else {
      await car(page,index).tap();
      const name=board.cars[index].across?way<0?'Влево':'Вправо':way<0?'Вверх':'Вниз';
      for(let i=0;i<Math.abs(way);i++)await button(page,name).tap();
    }
    if(index||at!==board.size-2)await expect(car(page,index)).toHaveAttribute('data-at',String(at));
  }
  await expect(game(page)).toHaveAttribute('data-phase','ready');
}

test('the track fills lot by lot, then the bell and one prize video',async({page})=>{
  await start(page,'Начинающий',1,{goal:3});
  for(const done of [1,2]) {
    await solve(page);
    await expect(bell(page)).toHaveCount(0);
    await expect(page.getByRole('img',{name:`До видео решено стоянок: ${done} из 3`,exact:true})).toBeVisible();
    await button(page,'Дальше').click();
  }
  await solve(page);
  await page.screenshot({path:SHOTS+'bell.png'});
  await bell(page).click();
  await expect(page.locator('.reward-modal__title')).toHaveText('Такси выехало!');
  await button(page,'Вернуться к стоянкам').click();
  await button(page,'Играть ещё').click();
  await expect(page.locator('.reward-modal-overlay')).toHaveCount(0);
  await expect(page.getByRole('img',{name:'До видео решено стоянок: 0 из 3',exact:true})).toBeVisible();
});

test('the hardest level is solved to the end',async({page})=>{
  await start(page,'Мастер',2,{goal:1});
  await solve(page);
  await expect(bell(page)).toBeVisible();
});

test('a car stops at its neighbours, a locked one only shakes, the keyboard works',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await start(page,'Мастер',1,{motion:'no-preference'});
  const {board,places}=await look(page),ranges=board.cars.map((_,i)=>exitRange(board,places,i));
  const locked=ranges.findIndex(([a,b])=>a===b),free=ranges.findIndex(([a,b],i)=>i&&a!==b);
  await car(page,locked).click();
  await expect(page.locator('.exit-arrow')).toHaveCount(0);
  await dragCar(page,free,9);
  await expect(car(page,free)).toHaveAttribute('data-at',String(ranges[free][1]));
  await dragCar(page,free,-9);
  await expect(car(page,free)).toHaveAttribute('data-at',String(ranges[free][0]));
  await car(page,free).focus();await page.keyboard.press('Enter');
  await expect(page.locator('.exit-arrow')).toHaveCount(1);
  await page.locator('.exit-arrow').focus();await page.keyboard.press('Enter');
  await expect(car(page,free)).toHaveAttribute('data-at',String(ranges[free][0]+1));
});

test('the taxi drives off the screen and never comes back',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await start(page,'Начинающий',1,{motion:'no-preference'});
  const {board,places}=await look(page),{car:index,at}=solveExit(board,places);
  await dragCar(page,index,at-places[index]);
  await dragCar(page,0,9);
  const path=[];
  for(let i=0;i<16;i++){path.push((await car(page,0).boundingBox()).x);await page.waitForTimeout(120);}
  expect(path).toEqual([...path].sort((a,b)=>a-b));
  expect(path.at(-1)).toBeGreaterThan(1180);
  await button(page,'Дальше').click();
  expect((await car(page,0).boundingBox()).x).toBeLessThan(900);
});

test('hints: the car, then the place; a shown move can be left out of the track',async({page})=>{
  await openGame(page);
  await openSettings(page);
  await choose(page,'Любитель');
  await page.getByRole('switch',{name:'Засчитывать стоянки, где подсказка показала ход',exact:true}).click();
  await button(page,'Начать').click();
  await button(page,'Подсказка').click();
  await expect(page.locator('.exit-car[data-hint]')).toHaveCount(1);
  await expect(page.locator('.exit-place')).toHaveCount(0);
  await expect(page.locator('.prize-track [data-state=now]')).toHaveCount(1);
  await button(page,'Подсказка').click();
  await expect(page.locator('.exit-place')).toHaveCount(1);
  await page.screenshot({path:SHOTS+'hint.png'});
  await expect(page.locator('.prize-track [data-state=now]')).toHaveCount(0);
  await solve(page);
  await expect(page.getByRole('img',{name:'До видео решено стоянок: 0 из 5',exact:true})).toBeVisible();
});

test('an unfinished lot survives a reload, a finished prize is given once',async({page})=>{
  await start(page,'Знаток',1,{goal:1});
  const before=await look(page),{car:index,at}=solveExit(before.board,before.places);
  await dragCar(page,index,at-before.places[index]);
  await openGame(page);
  await page.screenshot({path:SHOTS+'resume.png'});
  await button(page,'Продолжить').click();
  await expect(car(page,index)).toHaveAttribute('data-at',String(at));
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
  await expect(page.getByRole('img',{name:'До видео решено стоянок: 0 из 1',exact:true})).toBeVisible();
});

test('lots get harder by themselves; the level and the sound are behind the PIN',async({page})=>{
  await start(page,'Начинающий',1,{goal:20});
  let steps='';
  for(let i=0;i<11;i++) {
    steps+=await game(page).getAttribute('data-step');
    await solve(page);
    await button(page,'Дальше').click();
  }
  expect(steps).toBe('11222233333');
  await openGame(page);
  await expect(page.getByRole('radio')).toHaveCount(0);
  await page.screenshot({path:SHOTS+'child.png'});
  await button(page,'Настройки').click();
  await typePin(page,'1111');
  await expect(page.getByText('Неверный PIN')).toBeVisible();
  await typePin(page);
  await expect(page.getByText('Освоено: пора на уровень «Любитель»')).toBeVisible();
  await button(page,'Начать уровень сначала').click();
  await expect(button(page,'Начать уровень сначала')).toHaveCount(0);
  const sound=page.getByRole('switch',{name:'Звуки машин и звонка',exact:true});
  await expect(sound).toHaveAttribute('aria-checked','true');
  await sound.click();
  await button(page,'Начать').click();
  await expect(game(page)).toHaveAttribute('data-step','1');
  await openGame(page);await openSettings(page);
  await expect(sound).toHaveAttribute('aria-checked','false');
});

test('a car is heard only while it moves; the switch silences everything',async({page})=>{
  // Listen at the exit of the audio graph.
  await page.addInitScript(()=>{
    window.heard=[];
    const connect=AudioNode.prototype.connect;
    AudioNode.prototype.connect=function(target,...rest) {
      if(target instanceof AudioDestinationNode) {
        const meter=this.context.createAnalyser(),data=new Float32Array(2048);
        connect.call(this,meter);
        setInterval(()=>{meter.getFloatTimeDomainData(data);window.heard.push([performance.now(),Math.hypot(...data)/45]);},20);
      }
      return connect.call(this,target,...rest);
    };
  });
  await page.setViewportSize({width:1180,height:820});
  await start(page,'Начинающий',1,{goal:1,motion:'no-preference'});
  await page.waitForTimeout(500);
  const loudest=async(action,tail)=>{
    const from=await page.evaluate(()=>performance.now());
    await action();await page.waitForTimeout(tail);
    return page.evaluate(from=>Math.max(0,...window.heard.filter(([time])=>time>=from).map(([,level])=>level)),from);
  };
  const box=await car(page,1).boundingBox(),x=box.x+box.width/2,y=box.y+box.height/2;
  await page.mouse.move(x,y);await page.mouse.down();
  expect(await loudest(async()=>{for(let i=1;i<=25;i++){await page.mouse.move(x,y+i*5);await page.waitForTimeout(16);}},0)).toBeGreaterThan(.01);
  await page.waitForTimeout(700);
  expect(await loudest(async()=>{},300)).toBeLessThan(.001);
  for(let i=25;i>=0;i--)await page.mouse.move(x,y+i*5);
  await page.mouse.up();
  await page.waitForTimeout(700);
  const {board,places}=await look(page),{car:index,at}=solveExit(board,places);
  await dragCar(page,index,at-places[index]);
  await page.waitForTimeout(700);
  expect(await loudest(()=>dragCar(page,0,9),1500)).toBeGreaterThan(.05);
  await page.waitForTimeout(1300);
  expect(await loudest(()=>bell(page).click(),500)).toBeGreaterThan(.03);

  await openGame(page,{motion:'no-preference'});
  await openSettings(page);
  await page.getByRole('switch',{name:'Звуки машин и звонка',exact:true}).click();
  await button(page,'Начать').click();
  const now=await look(page),move=solveExit(now.board,now.places);
  expect(await loudest(()=>dragCar(page,move.car,move.at-now.places[move.car]),300)).toBeLessThan(.001);
});

test('every level fits tablets and phones with safe areas',async({page})=>{
  for(const level of Object.keys(LEVELS)) {
    await start(page,level,1,{goal:20});
    await page.evaluate(()=>{for(const [side,size] of [['top',44],['right',20],['bottom',24],['left',20]])document.documentElement.style.setProperty('--app-safe-'+side,size+'px');});
    for(const size of [{width:1180,height:820},{width:1024,height:768},{width:768,height:1024},{width:390,height:844},{width:844,height:390}]) {
      await page.setViewportSize(size);
      const boxes=await page.evaluate(()=>['.exit-back','.exit-board','.exit-hint','.exit-side .prize-track'].map(name=>{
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
      const taxi=await car(page,0).boundingBox();
      expect(taxi.height,`${level} ${size.width}`).toBeGreaterThanOrEqual(44);
      await page.screenshot({path:`${SHOTS}${LEVELS[level][0]}-${size.width}.png`});
    }
  }
});

test('the dialogs and the library tile fit the screen',async({page})=>{
  await page.setViewportSize({width:1180,height:820});
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/tests/responsive/games.html');
  await button(page,/^Выезд/).scrollIntoViewIfNeeded();
  await page.screenshot({path:SHOTS+'library.png'});
  await button(page,/^Выезд/).click();
  const sizes=[{width:1180,height:820},{width:390,height:844},{width:844,height:390}];
  for(const size of sizes) {
    await page.setViewportSize(size);
    const box=await button(page,'Настройки').boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(size.height);
    await page.screenshot({path:`${SHOTS}start-${size.width}.png`});
  }
  await openSettings(page);
  for(const size of sizes) {
    await page.setViewportSize(size);
    const box=await button(page,'Начать').boundingBox();
    expect(box.y+box.height).toBeLessThanOrEqual(size.height);
    expect(await page.locator('.fifteen-dialog-body').evaluate(body=>body.scrollWidth-body.clientWidth),`${size.width}`).toBeLessThanOrEqual(0);
    await page.screenshot({path:`${SHOTS}settings-${size.width}.png`});
  }
});
