// Card media are preserved from the immutable first release. Behaviour and
// mode metadata belong to the bundled renderer; this archive has no renderer.js.
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import sharp from 'sharp';
import { cutBackground } from './cut-background.mjs';
import { groupPicture, groups } from './group-picture.mjs';
import { baseName, fetchPhrases, questions, rules, where, zonesOf } from './voice/phrases.mjs';
import { productsModes } from '../../src/topics/renderers/products/modes.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = JSON.parse(await readFile(path.join(root, 'tools/products_basic/topic.json'), 'utf8'));
const zip = await JSZip.loadAsync(await readFile(path.join(root, 'test-fixtures/decks/products_basic_v1.0.0.zip')));
const clips = JSON.parse(await readFile(path.join(root, 'tools/products_basic/voice/clips.json'), 'utf8'));
const date = new Date('2026-12-03T00:00:00Z');
for (const card of source.cards) for (const variant of card.variants) {
  // art/foods/<id>.webp replaces the picture of the first release; it has no background already.
  const own = path.join(root, 'tools/products_basic/art/foods', path.basename(variant.image));
  variant.cut = true;
  if (existsSync(own)) { zip.file(variant.image, await readFile(own), { date }); continue; }
  const file = zip.file(variant.image);
  zip.file(variant.image, await cutBackground(await file.async('nodebuffer'), path.basename(variant.image, '.webp')), { date });
}
// Renamed since the first release: the full name of the other modes, recorded anew.
zip.file('audio/ru/mix.mp3', await readFile(path.join(root, 'tools/products_basic/voice/ru', clips['Замороженные овощи.'].file)), { date });
for (const [id, layout] of Object.entries(groups)) {
  const [variant] = source.cards.find(card => card.id === id).variants;
  variant.group = `media/groups/${id}.webp`;
  zip.file(variant.group, await groupPicture(await zip.file(variant.image).async('nodebuffer'), layout), { date });
}
// The voice of the kitchen: voice/ru/*.mp3 (texts — voice/phrases.mjs, cutting — voice/cut.mjs).
const clip = async text => {
  const { file, seconds } = clips[text];
  const target = `audio/ru/kitchen/${file}`;
  if (!zip.file(target)) zip.file(target, await readFile(path.join(root, 'tools/products_basic/voice/ru', file)), { date });
  return { file: target, seconds };
};
for (const card of source.cards) {
  const zones = zonesOf(card);
  if (!zones.length) continue;
  const word = baseName(card);
  const places = {};
  for (const zone of zones) {
    const answer = await clip(`${word} — ${where[zone]}.`);
    places[zone] = { answer: answer.file, seconds: answer.seconds, rule: (await clip(rules[zone])).file };
  }
  const fetch = fetchPhrases(card);
  const spoken = fetch && Object.fromEntries(await Promise.all(Object.entries(fetch).map(async ([key, text]) => [key, { text: text.slice(0, -1), ...await clip(text) }])));
  card.voice = { ru: { word, name: (await clip(`${word}.`)).file, questions: await Promise.all(questions.map(async text => (await clip(text)).file)), places, ...spoken } };
}
zip.file('deck.json', JSON.stringify({ ...source, modes: productsModes }, null, 2), { date });
// Scene art: the kitchen is one picture (art/kitchen-room.webp, 5056 × 3392, lossless source). The deck gets
// it at SCENE_WIDTH — about twice its biggest size on a tablet screen — as lossy WebP, plus the closed
// freezer cut out of art/kitchen-room-freezer-closed.webp at the same scale (Kitchen.jsx, FREEZER_CLOSED).
const SCENE_WIDTH = 2600;
const art = name => path.join(root, `tools/products_basic/art/${name}.webp`);
const scale = SCENE_WIDTH / 5056;
const webp = image => image.webp({ quality: 80, effort: 6, smartSubsample: true }).toBuffer();
zip.file('media/scenes/kitchen-room.webp', await webp(sharp(art('kitchen-room')).resize({ width: SCENE_WIDTH })), { date });
zip.file('media/scenes/bag-front.webp', await webp(sharp(art('kitchen-room-bag-front')).resize({ width: SCENE_WIDTH })), { date });
const freezer = { left: 3294, top: 1996, width: 1762, height: 1077 };
const closed = await sharp(art('kitchen-room-freezer-closed')).extract(freezer).toBuffer();
zip.file('media/scenes/freezer-closed.webp', await webp(sharp(closed).resize({ width: Math.round(freezer.width * scale) })), { date });
const iconPath = 'media/icons/products_kitchen.svg';
const icon = await zip.file(iconPath).async('string');
zip.file(iconPath, icon.replace(/#6740ac/gi, '#4a9b8f'), { date });
const line = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#4a9b8f" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
// an open fridge with an arrow out of it; a speech bubble with an apple
zip.file('media/icons/products_fetch.svg', line('<rect x="3" y="2.5" width="11" height="19" rx="2"/><path d="M3 9h11M6 5v1M8.500 15h12m-3.5-3.5 3.5 3.5-3.5 3.5"/>'), { date });
zip.file('media/icons/products_name.svg', line('<path d="M4 3h16a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2h-8l-5 4v-4H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M12 8c-1.5-1.200-4-.6-4 2 0 2.300 1.700 4 2.700 4 .5 0 .8-.3 1.300-.3s.8.3 1.300.3c1 0 2.700-1.700 2.700-4 0-2.600-2.500-3.200-4-2Zm0 0c0-1 .5-1.800 1.300-2.200"/>'), { date });
const destination = `public/decks/products_basic_v${source.meta.version}.zip`;
await writeFile(path.join(root, destination), await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } }));
const catalogPath = path.join(root, 'public/decks/catalog.json');
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const entry = catalog.decks.find(deck => deck.id === source.meta.id);
Object.assign(entry, { version: source.meta.version, description: source.meta.description, url: `./decks/products_basic_v${source.meta.version}.zip` });
await writeFile(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
console.log(`Built ${destination}: ${source.cards.length} foods, ${productsModes.length} modes`);
