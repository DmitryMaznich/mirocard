import {expect} from "@playwright/test";

// What the adult chose earlier is kept on the device; the child only presses «Играть».
export async function openGame(page,name,settings={}){
  await page.goto("/tests/responsive/games.html");
  await page.evaluate(value=>localStorage.setItem("games:settings:race-kid",JSON.stringify(value)),settings);
  await page.getByRole("button",{name}).click();
}
export const play=page=>page.getByRole("button",{name:"Играть",exact:true}).click();
export async function openSettings(page){
  await page.getByRole("button",{name:"Настройки для взрослого",exact:true}).click();
  await enterPin(page);
}
export async function enterPin(page){
  for(const digit of "1234")await page.locator(".pin-key").filter({hasText:digit}).click();
  await expect(page.getByRole("button",{name:"Готово",exact:true})).toBeVisible();
}
export const done=page=>page.getByRole("button",{name:"Готово",exact:true}).click();
// The video never opens by itself: the child presses the lit screen.
export async function watchPrize(page,title,back){
  const screen=page.getByRole("button",{name:"Смотреть видео",exact:true});
  await expect(screen).toBeEnabled({timeout:10000});
  await expect(page.locator(".reward-modal-overlay")).toHaveCount(0);
  await expect(page.getByRole("button",{name:"Сыграем ещё",exact:true})).toHaveCount(0);
  await screen.click();
  await expect(page.locator(".reward-modal__title")).toHaveText(title);
  await page.getByRole("button",{name:back,exact:true}).click();
  await expect(page.locator(".reward-modal-overlay")).toHaveCount(0);
  await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible();
}
export async function expectNoPrize(page,title){
  await expect(page.getByRole("heading",{name:title,exact:true})).toBeVisible({timeout:10000});
  await expect(page.locator(".reward-modal-overlay")).toHaveCount(0);
  await expect(page.locator(".scene-prize")).toBeDisabled();
  await expect(page.locator(".scene-prize")).toHaveAttribute("data-state","off");
}
export const again=page=>page.getByRole("button",{name:"Сыграем ещё",exact:true}).click();

export async function expectSideDice(page,viewport){
  if(viewport.width<=viewport.height) return;
  const cards=page.locator('.race-card');
  await expect(page.getByRole("button",{name:"Пауза",exact:true})).toHaveCount(0);
  const dice=page.locator(".race-card .race-die");
  for(let i=0;i<2;i++){const box=await dice.nth(i).boundingBox();expect(box.width).toBeGreaterThanOrEqual(viewport.height<=530 ? 44 : 56);}
  const scene=await page.locator('.tower-scene,.water-scene-wrap,.race-course,.tug-scene').boundingBox();
  const left=await cards.nth(0).boundingBox(),right=await cards.nth(1).boundingBox();
  expect(left.x+left.width).toBeLessThanOrEqual(scene.x);
  expect(right.x).toBeGreaterThanOrEqual(scene.x+scene.width);
  expect(scene.height).toBeGreaterThan(viewport.height*.4);
  for(let i=0;i<2;i++){
    const buttons=await cards.nth(i).locator('.race-numbers button').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,h:r.height};}));
    expect(buttons).toHaveLength(6);
    for(let n=0;n<6;n++){
      expect(buttons[n].x).toBeCloseTo(buttons[0].x,1);
      expect(buttons[n].h).toBeGreaterThanOrEqual(30);
      if(n) expect(buttons[n].y).toBeGreaterThanOrEqual(buttons[n-1].y+buttons[n-1].h);
    }
  }
}
