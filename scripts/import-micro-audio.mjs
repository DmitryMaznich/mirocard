// Run from the repo root with the approved prototype media directory.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const source = process.argv[2];
if (!source) throw new Error("Usage: node scripts/import-micro-audio.mjs <prototype-root>");
const stories = JSON.parse(await readFile("content/reading_short_stories/micro/stories.json", "utf8"));
const order = "book hands red_pencil ball tower water pencil boots puddle watering cat pass cookies napkin bag alina_doll".split(" ");
const clips = [];
for (const [index, name] of order.entries()) {
  const story = stories.find(s => s.id === "micro_" + name);
  if (!story) throw new Error(name);
  for (const line of story.lines.keys()) {
    const file = name === "alina_doll" ? `alina/${line + 3}.mp3` : `micro/${index}-${line}.mp3`;
    const bytes = await readFile(join(source, file));
    if (bytes.length < 1000 || (bytes.toString("ascii", 0, 3) !== "ID3" && !(bytes[0] === 255 && (bytes[1] & 224) === 224))) throw new Error(file);
    clips.push({ directory: join("public/audio/micro-stories", story.id), file: `${line+1}.mp3`, bytes });
  }
}
if (clips.length !== 76) throw new Error("Unexpected sentence count");
for (const { directory, file, bytes } of clips) {
  await mkdir(directory, { recursive: true });
  await writeFile(join(directory, file), bytes);
}
