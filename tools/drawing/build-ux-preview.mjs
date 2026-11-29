// Build the self-contained design preview from the current topic ZIP.
// Uses the same player, including restore(), as the app renderer.
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';

const root = new URL('../../', import.meta.url);
const staging = new URL('output/drawing-ux/', root);
await mkdir(staging, { recursive: true });
const manifest = JSON.parse(await readFile(new URL('tools/drawing/topic.json', root), 'utf8'));
const zip = await JSZip.loadAsync(await readFile(new URL(`public/decks/drawing_v${manifest.meta.version}.zip`, root)));
const compiled = JSON.parse(await zip.file('topic.json').async('string'));
// This standalone preview is for paper lessons; First Lines uses the real session.
compiled.cards = compiled.cards.filter(card => card.lesson?.steps?.length);
for (const card of compiled.cards) card.cover = await zip.file(card.image).async('string');
await writeFile(new URL('data.json', staging), JSON.stringify(compiled.cards));
await writeFile(new URL('index.html', staging), await readFile(new URL('tools/drawing/ux-preview.html', root)));
const player = await readFile(new URL('src/topics/renderers/drawing/player.js', root), 'utf8');
await writeFile(new URL('previewPlayer.js', staging), player);
await writeFile(new URL('labels.js', staging), await readFile(new URL('src/topics/renderers/drawing/labels.js', root)));
await writeFile(new URL('finale.js', staging), await readFile(new URL('src/topics/renderers/drawing/finale.js', root)));
await writeFile(new URL('hornSound.js', staging), await readFile(new URL('src/topics/renderers/drawing/hornSound.js', root)));
await writeFile(new URL('meowSound.js', staging), await readFile(new URL('src/topics/renderers/drawing/meowSound.js', root)));
await writeFile(new URL('pencilRecording.js', staging), await readFile(new URL('src/topics/renderers/drawing/pencilRecording.js', root)));
await writeFile(new URL('pencil-writing.pcm', staging), await readFile(new URL('src/topics/renderers/drawing/pencil-writing.pcm', root)));
await writeFile(new URL('pencilSound.js', staging), await readFile(new URL('src/topics/renderers/drawing/pencilSound.js', root)));
await writeFile(new URL('vite.config.mjs', staging), `import { defineConfig } from 'vite';import {viteSingleFile} from 'vite-plugin-singlefile';import {fileURLToPath} from 'node:url';export default defineConfig({root:fileURLToPath(new URL('./',import.meta.url)),publicDir:false,plugins:[viteSingleFile()],build:{outDir:'dist',emptyOutDir:true}});\n`);
execFileSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--config', 'output/drawing-ux/vite.config.mjs'], { cwd: fileURLToPath(root), stdio: 'inherit' });
const html = await readFile(new URL('dist/index.html', staging));
await writeFile(new URL('docs/mockups/drawing/lesson-ux.html', root), html);
console.log('Updated docs/mockups/drawing/lesson-ux.html');
