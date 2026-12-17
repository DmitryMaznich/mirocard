const { chromium } = require('playwright');
const dir = '/tmp/claude-0/s/613310458630/scratchpad/rec';
(async () => {
  const b = await chromium.launch({ headless: false, env: { ...process.env, LANGUAGE: 'ru', LANG: 'ru_RU.UTF-8' }, args: ['--force-device-scale-factor=2.16','--window-position=0,0','--window-size=500,889','--disable-features=Translate,TranslateUI','--lang=ru','--hide-crash-restore-bubble','--disable-infobars','--no-first-run','--autoplay-policy=no-user-gesture-required'], proxy: { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } });
  const ctx = await b.newContext({ viewport: null, locale: 'ru-RU' });
  // app: keep the splash on screen (never let it exit)
  await ctx.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = 'html{scrollbar-width:none}::-webkit-scrollbar{display:none}'; document.head.appendChild(st); });
    if (location.port !== '8792') return;
    const add = DOMTokenList.prototype.add;
    DOMTokenList.prototype.add = function (...c) { if (c.includes('splash--exit')) return; return add.apply(this, c); };
    const rm = Element.prototype.remove;
    Element.prototype.remove = function () { if (this.id === 'splash') return; return rm.call(this); };
    document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#splash{opacity:1!important;visibility:visible!important;display:grid!important;z-index:2147483647!important}'; document.head.appendChild(st); });
  });
  const t0 = Date.now();
  const p = await ctx.newPage();
  { const c = await ctx.newCDPSession(p); const { windowId } = await c.send('Browser.getWindowForTarget'); await c.send('Browser.setWindowBounds', { windowId, bounds: { windowState: 'fullscreen' } }); }
  await p.goto('http://127.0.0.1:8791/', { waitUntil: 'networkidle' });
  await p.evaluate(() => { try { localStorage.setItem('mironium-hero-lang', 'ru'); } catch (e) {} });
  // preload lazy images: scroll through the page once
  await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise(r => setTimeout(r, 120)); } scrollTo(0, 0); });
  await p.evaluate(() => document.querySelectorAll('a[href^="https://app.mironium.com"]').forEach(a => a.href = 'http://127.0.0.1:8792/'));
  await p.waitForTimeout(1500);
  const start = (Date.now() - t0) / 1000; console.log('START', Date.now());
  await p.evaluate(() => {
    window.__target = (k) => {
      const top = (el) => el.getBoundingClientRect().top + scrollY;
      if (k === 'reward') return top([...document.querySelectorAll('h2,h3')].find(e => e.textContent.includes('Любимое видео'))) - 24;
      if (k === 'topics') return top(document.querySelector('#topics')) - 12;
      if (k === 'price') return top(document.querySelector('#price')) - 12;
      if (k === 'final') { const ps = [...document.querySelectorAll('.pill--sun')]; return top(ps[ps.length - 1]) - 520; }
    };
  });
  const scroll = (k, ms) => p.evaluate(([k, ms]) => new Promise(res => {
    const from = scrollY, t1 = performance.now();
    const ease = t => -(Math.cos(Math.PI * t) - 1) / 2;
    (function step(now) { const t = Math.min(1, (now - t1) / ms); const to = window.__target(k); scrollTo(0, from + (to - from) * ease(t)); t < 1 ? requestAnimationFrame(step) : res(); })(t1);
  }), [k, ms]);
  await p.mouse.move(499, 5);
  await p.waitForTimeout(1800);
  // screen by screen, like a finger: ~80% of a screen per swipe, 1.1 s swipe, 1.6 s to read
  for (let i = 0; i < 40; i++) {
    const done = await p.evaluate(() => new Promise(res => {
      const target = window.__target('final'); const from = scrollY;
      if (from >= target - 2) return res(true);
      const to = Math.min(target, from + Math.round(innerHeight * 0.8));
      const ms = 1100, t1 = performance.now(); const ease = t => 1 - Math.pow(1 - t, 3);
      (function step(now) { const t = Math.min(1, (now - t1) / ms); scrollTo(0, from + (to - from) * ease(t)); t < 1 ? requestAnimationFrame(step) : res(false); })(t1);
    }));
    if (done) break;
    await p.waitForTimeout(1600);
  }
  const box = await p.locator('.pill--sun').last().boundingBox();
  const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
  await p.evaluate(([x, y]) => {
    const d = document.createElement('div');
    d.style.cssText = `position:fixed;left:${x-28}px;top:${y-28}px;width:56px;height:56px;border-radius:50%;background:rgba(255,255,255,.75);box-shadow:0 0 0 2px rgba(0,0,0,.08);z-index:99999;pointer-events:none;transform:scale(.4);opacity:0;transition:transform .35s ease-out,opacity .2s`;
    document.body.appendChild(d); requestAnimationFrame(() => { d.style.opacity = '1'; d.style.transform = 'scale(1)'; });
  }, [cx, cy]);
  await p.waitForTimeout(400);
  await Promise.all([p.waitForURL('http://127.0.0.1:8792/**'), p.evaluate(() => { location.href = 'http://127.0.0.1:8792/'; })]);
  await p.waitForTimeout(3600);
  console.log('END', Date.now());
  await ctx.close(); await b.close();
})();
