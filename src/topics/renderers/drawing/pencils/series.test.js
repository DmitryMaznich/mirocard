import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { pencilScene } from "./index.js";

it("ships the 15 pencil lessons with grouped tools, artwork and finite soundtracks", async () => {
  const { meta } = JSON.parse(await readFile("tools/drawing/topic.json", "utf8"));
  const zip = await JSZip.loadAsync(await readFile(`public/decks/drawing_v${meta.version}.zip`));
  const { cards } = JSON.parse(await zip.file("topic.json").async("string"));
  const series = cards.filter(card => card.lesson?.finale?.type === "pencil-series");
  expect(series).toHaveLength(15);
  for (const { id, lesson, image } of series) {
    expect(zip.file(image)).toBeTruthy();
    const tools = lesson.steps.map(step => step.tool);
    expect(tools.filter((tool, i) => tool !== tools[i-1])).toEqual(lesson.palette.map(tool => tool.id));
    const animation = pencilScene(id);
    expect(animation.scene).toBeTypeOf("function");
    const samples = animation.soundtrack();
    expect(samples.length).toBe(44100 * lesson.finale.duration);
    expect(samples.every(Number.isFinite)).toBe(true);
    expect(samples.some(value => value !== 0)).toBe(true);
  }
});
