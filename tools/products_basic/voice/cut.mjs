// Cuts the recorded batches into clips. A batch is one ElevenLabs generation (owner's cloned voice R2G2Gb9OjCtLhIBQErXd,
// eleven_v4, tag [calm, clear, like a teacher dictating to a class]) with the texts of allTexts() in order, « [long pause] »
// between them; made through the ElevenLabs connector, api.elevenlabs.io itself is closed to cloud sessions.
// Usage: node tools/products_basic/voice/cut.mjs <batches.json>   [{ "file": "b0.mp3", "texts": ["Яблоко.", …] }]
// The batch is split at its longest pauses; the shortest of them must be clearly longer than any pause inside a phrase.
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(dir, 'ru');
const listPath = path.join(dir, 'clips.json');
mkdirSync(out, { recursive: true });
const clips = existsSync(listPath) ? JSON.parse(readFileSync(listPath, 'utf8')) : {};
const letters = Object.fromEntries([...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'].map((letter, i) => [letter,
  ['a', 'b', 'v', 'g', 'd', 'e', 'e', 'zh', 'z', 'i', 'y', 'k', 'l', 'm', 'n', 'o', 'p', 'r', 's', 't', 'u', 'f', 'h', 'c', 'ch', 'sh', 'sch', '', 'y', '', 'e', 'yu', 'ya'][i]]));
const slug = text => text.toLowerCase().replace(/[а-яё]/g, letter => letters[letter]).replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
const ffmpeg = args => spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...args], { encoding: 'utf8' }).stderr;
const source = path.resolve(process.argv[2]);
let bad = 0;

for (const { file, texts } of JSON.parse(readFileSync(source, 'utf8'))) {
  const input = path.resolve(path.dirname(source), file);
  const total = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', input], { encoding: 'utf8' }));
  const log = ffmpeg(['-i', input, '-af', 'silencedetect=noise=-38dB:d=0.08', '-f', 'null', '-']);
  const pauses = [...log.matchAll(/silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g)].map(([, a, b]) => [Number(a), Number(b)])
    .filter(([a, b]) => a > .15 && b < total - .1).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
  const length = pause => pause ? pause[1] - pause[0] : 0;
  const shortest = length(pauses[texts.length - 2]);
  const inside = length(pauses[texts.length - 1]);
  const sure = texts.length === 1 || shortest > inside * 1.15;
  if (!sure) bad++;
  console.log(`${sure ? 'ok  ' : 'BAD '} ${file}: ${texts.length} texts, pause between ≥ ${shortest.toFixed(2)} s, inside ≤ ${inside.toFixed(2)} s`);
  if (!sure) continue;
  const cuts = pauses.slice(0, texts.length - 1).map(([a, b]) => (a + b) / 2).sort((a, b) => a - b);
  texts.forEach((text, index) => {
    const name = `${slug(text)}.mp3`;
    const from = cuts[index - 1] ?? 0;
    const target = path.join(out, name);
    const part = ['-ss', String(from), '-t', String((cuts[index] ?? total) - from), '-i', input];
    const edge = keep => `silenceremove=start_periods=1:start_duration=0.01:start_threshold=-50dB:start_silence=${keep}`;
    const trim = `${edge(.05)},areverse,${edge(.18)},afade=t=in:d=0.06,areverse`;
    const volume = ffmpeg([...part, '-af', `${trim},volumedetect`, '-f', 'null', '-']);
    const gain = Math.min(-16 - Number(volume.match(/mean_volume: (-?[\d.]+)/)[1]), -1 - Number(volume.match(/max_volume: (-?[\d.]+)/)[1]));
    execFileSync('ffmpeg', ['-y', '-v', 'error', ...part, '-af', `${trim},volume=${gain.toFixed(1)}dB`, '-ac', '1', '-ar', '32000', '-c:a', 'libmp3lame', '-b:a', '48k', target]);
    const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', target], { encoding: 'utf8' }));
    clips[text] = { file: name, seconds: Math.round(seconds * 100) / 100 };
  });
}
writeFileSync(listPath, `${JSON.stringify(clips, null, 1)}\n`);
console.log(`${Object.keys(clips).length} clips`);
if (bad) process.exitCode = 1;
