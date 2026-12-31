// The fixture's adult PIN is 1234 (games.fixture.jsx).
export async function typePin(page,pin='1234') {
  for(const digit of pin)await page.locator('.pin-key',{hasText:new RegExp(`^${digit}$`)}).click();
}
export async function openSettings(page) {
  await page.getByRole('button',{name:'Настройки',exact:true}).click();
  await typePin(page);
}
