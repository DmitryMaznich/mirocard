// Card media are preserved from the immutable first release. Behaviour and
// mode metadata belong to the bundled renderer; this archive has no renderer.js.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import sharp from 'sharp';
import { productsModes } from '../../src/topics/renderers/products/modes.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = JSON.parse(await readFile(path.join(root, 'tools/products_basic/topic.json'), 'utf8'));
const zip = await JSZip.loadAsync(await readFile(path.join(root, 'test-fixtures/decks/products_basic_v1.0.0.zip')));
const date = new Date('2026-12-03T00:00:00Z');
zip.file('deck.json', JSON.stringify({ ...source, modes: productsModes }, null, 2), { date });
// Scene art: the sources in tools/products_basic/art/ stay lossless and large; the deck gets each picture at
// about twice its biggest size on a tablet screen (Kitchen.jsx, in picture pixels × --k ≤ ~1.05 × DPR 2), lossy
// WebP. kitchen + its overlay are full-width and keep their size. bag and bag-front share a size (they overlap).
const sceneWidths = { kitchen: null, 'kitchen-fridge-detail': null, breadbox: 380, 'fruit-bowl': 380, 'potato-crate': 860, bag: 560, 'bag-front': 560, window: 560 };
for (const [name, width] of Object.entries(sceneWidths)) {
  const original = await readFile(path.join(root, `tools/products_basic/art/${name}.webp`));
  let image = sharp(original);
  if (width) image = image.resize({ width, withoutEnlargement: true });
  const lossy = await image.webp({ quality: 82, alphaQuality: 90, effort: 6, smartSubsample: true }).toBuffer();
  zip.file(`media/scenes/${name}.webp`, lossy.length < original.length ? lossy : original, { date });
}
const iconPath = 'media/icons/products_kitchen.svg';
const icon = await zip.file(iconPath).async('string');
zip.file(iconPath, icon.replace(/#6740ac/gi, '#4a9b8f'), { date });
const destination = `public/decks/products_basic_v${source.meta.version}.zip`;
await writeFile(path.join(root, destination), await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 6 } }));
const catalogPath = path.join(root, 'public/decks/catalog.json');
const catalog = JSON.parse(await readFile(catalogPath, 'utf8'));
const entry = catalog.decks.find(deck => deck.id === source.meta.id);
Object.assign(entry, { version: source.meta.version, description: source.meta.description, url: `./decks/products_basic_v${source.meta.version}.zip` });
await writeFile(catalogPath, JSON.stringify(catalog, null, 2) + '\n');
console.log(`Built ${destination}: ${source.cards.length} foods, ${productsModes.length} modes`);
