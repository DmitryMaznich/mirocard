// Card media are preserved from the immutable first release. Behaviour and
// mode metadata belong to the bundled renderer; this archive has no renderer.js.
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { productsModes } from '../../src/topics/renderers/products/modes.js';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const source = JSON.parse(await readFile(path.join(root, 'tools/products_basic/topic.json'), 'utf8'));
const zip = await JSZip.loadAsync(await readFile(path.join(root, 'test-fixtures/decks/products_basic_v1.0.0.zip')));
const date = new Date('2026-12-03T00:00:00Z');
zip.file('deck.json', JSON.stringify({ ...source, modes: productsModes }, null, 2), { date });
for (const name of ['kitchen', 'kitchen-fridge-detail', 'breadbox', 'fruit-bowl', 'potato-crate', 'bag', 'bag-front', 'window']) {
  zip.file(`media/scenes/${name}.webp`, await readFile(path.join(root, `tools/products_basic/art/${name}.webp`)), { date });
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
