// One page to listen to all the clips and mark the bad ones: node tools/products_basic/voice/listen-page.mjs <out.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { baseName, cards, fetchPhrases, questions, rules, where, zonesOf } from './phrases.mjs';

const clips = JSON.parse(readFileSync(new URL('clips.json', import.meta.url), 'utf8'));
const button = text => `<span class="c"><button data-t="${text}" data-a="${readFileSync(new URL(`ru/${clips[text].file}`, import.meta.url)).toString('base64')}">▶ ${text}</button><label><input type="checkbox" value="${text}">плохо</label></span>`;
const seen = new Set();
const rows = cards.filter(card => zonesOf(card).length && !seen.has(baseName(card)) && seen.add(baseName(card))).map(card => {
  const word = baseName(card);
  const zones = new Set(cards.filter(other => baseName(other) === word).flatMap(zonesOf));
  return `<div class="r">${[`${word}.`, ...new Set([...zones].map(zone => `${word} — ${where[zone]}.`))].map(button).join('')}</div>`;
});
const fetch = cards.filter(card => card.fetch).map(card => `<div class="r">${Object.values(fetchPhrases(card)).map(button).join('')}</div>`);
writeFileSync(process.argv[2], `<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Голос кухни</title>
<style>body{font:17px/1.4 system-ui,sans-serif;max-width:1000px;margin:0 auto;padding:16px 16px 110px;color:#24323a;background:#fff}h2{margin:26px 0 8px;font-size:20px}
.r{display:flex;flex-wrap:wrap;gap:8px 18px;padding:8px 0;border-bottom:1px solid #e3e8ea}.c{display:inline-flex;align-items:center;gap:8px}
button{font:inherit;min-height:44px;padding:6px 14px;border:1px solid #b9c7cc;border-radius:10px;background:#f3f7f8;color:inherit}button.on{background:#cfe8e3}label{font-size:14px;color:#5b6a71}
footer{position:fixed;inset:auto 0 0;background:#fff;border-top:1px solid #b9c7cc;padding:10px 16px}</style>
<h1>Голос кухни: послушать</h1><p>«Всё подряд» играет от последней нажатой фразы. Отметьте плохие, список появится внизу.</p>
<h2>«Достань»</h2>${fetch.join('')}
<h2>Вопрос и правила мест</h2><div class="r">${[...questions, ...new Set(Object.values(rules))].map(button).join('')}</div>
<h2>Названия и ответы</h2>${rows.join('')}
<footer><button id="all">▶ Всё подряд</button> <span id="bad">Плохих: 0</span></footer>
<script>const B=[...document.querySelectorAll('[data-a]')];let a=new Audio(),run=false,at=0;
function play(i){B.forEach(b=>b.classList.remove('on'));const b=B[i];if(!b){run=false;return}at=i;b.classList.add('on');b.scrollIntoView({block:'nearest'});a.src='data:audio/mpeg;base64,'+b.dataset.a;a.play();a.onended=()=>{if(run)setTimeout(()=>run&&play(i+1),500)}}
B.forEach((b,i)=>b.onclick=()=>{run=false;play(i)});document.getElementById('all').onclick=()=>{run=!run;run?play(at):a.pause()};
document.onchange=()=>{const x=[...document.querySelectorAll(':checked')].map(c=>c.value);document.getElementById('bad').textContent='Плохих: '+x.length+(x.length?' — '+x.join(' '):'')}</script></html>`);
