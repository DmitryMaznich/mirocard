import JSZip from "jszip";
import { execFileSync } from "node:child_process";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { planLesson } from "../../src/topics/renderers/drawing/lessonPlan.js";
import { drawingLabelAttributes, svgAttributeName } from "../../src/topics/renderers/drawing/labels.js";
import { createFigureGridLesson, FIGURE_GRID_COLORS, FIGURE_GRID_ID } from "../../src/topics/renderers/drawing/figureGrid.js";

const base = new URL("./", import.meta.url);
const root = fileURLToPath(new URL("../../", base));
const manifest = JSON.parse(await readFile(new URL("topic.json", base), "utf8"));
const pencils = JSON.parse(await readFile(new URL("pencils.json", base), "utf8"));
const gridPencils = ['black', ...FIGURE_GRID_COLORS].map(color => pencils[color]);
for (const card of manifest.cards) {
  if (card.firstLines?.kind === 'short_line') continue;
  card.lesson = card.id === FIGURE_GRID_ID
    ? { ...createFigureGridLesson(undefined, gridPencils), availablePencils: gridPencils }
    : planLesson(JSON.parse(await readFile(new URL(card.lessonFile, base), "utf8")), pencils);
  if (card.lesson.id !== card.id || !card.lesson.steps?.length) throw new Error(`Invalid drawing lesson: ${card.id}`);
  delete card.lessonFile;
}
execFileSync("npm", ["run", "build:renderer"], { cwd: root, env: { ...process.env, RENDERER: "drawing" }, stdio: "inherit" });
const zip = new JSZip();
zip.file("topic.json", JSON.stringify(manifest, null, 2));
zip.file("renderer", await readFile(new URL("dist/renderer", base)));
zip.file("mirocard2.css", await readFile(new URL("dist/mirocard2.css", base)));
zip.file("media/avatar.svg", await readFile(new URL("media/avatar.svg", base)));
zip.file("media/portrait.svg", await readFile(new URL("media/portrait.svg", base)));
// Covers are generated from the same lesson paths; no separate artwork to maintain.
const escape = value => String(value).replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
for (const card of manifest.cards) {
  if (card.firstLines?.kind === 'short_line') {
    zip.file(card.image, await readFile(new URL('media/first-lines.svg', base)));
    continue;
  }
  const parts = [], strokes = [], overlays = [], defs = [], backgroundParts = [], backgroundStrokes = [];
  card.lesson.steps.forEach((step, i) => {
    if (step.kind === "stroke") for (const item of step.paths) {
      const path = typeof item === "string" ? { d: item } : item;
      const ink = step.tool !== 'black' ? card.lesson.palette.find(tool => tool.id === step.tool)?.color : null;
      let occlusion = '';
      if (path.occlusion && path.occlusion.afterStep <= card.lesson.steps.length) {
        const clipId = `occlusion-${defs.length}`;
        const [x, y, w, h] = card.lesson.viewBox.split(/\s+/).map(Number);
        const outside = `M${x-8} ${y-8} h${w+16} v${h+16} h${-w-16} Z ${path.occlusion.d}`;
        defs.push(`<clipPath id="${clipId}" clipPathUnits="userSpaceOnUse"><path d="${escape(outside)}" clip-rule="evenodd" fill-rule="evenodd"/></clipPath>`);
        occlusion = ` clip-path="url(#${clipId})"`;
      }
      (step.background ? backgroundStrokes : strokes).push(`<path d="${escape(path.d)}" fill="${escape(path.fill ?? "none")}"${ink ? ` stroke="${escape(ink)}"` : ''}${path.strokeWidth ? ` stroke-width="${escape(path.strokeWidth)}"` : ''}${occlusion}/>`);
    } else {
      for (const [j, region] of (step.regions ?? [{}]).entries()) {
        const part = { ...step, ...region }, clipId = `clip-${i}-${j}`;
        if (part.clip) defs.push(`<clipPath id="${clipId}"><path d="${escape(part.clip)}"/></clipPath>`);
        const shape = `<path d="${escape(part.d)}" fill="${escape(part.fill)}" fill-rule="evenodd" stroke="none"${Number.isFinite(part.opacity) ? ` opacity="${escape(part.opacity)}"` : ''}${part.clip ? ` clip-path="url(#${clipId})"` : ""}/>`;
        (part.background ? backgroundParts : part.overlay ? overlays : parts).push(shape);
      }
    }
  });
  const labels = (card.lesson.labels ?? []).map(label => {
    const attrs = Object.entries(drawingLabelAttributes(label)).map(([name, value]) => `${svgAttributeName(name)}="${escape(value)}"`).join(' ');
    return `<text ${attrs}>${escape(label.text)}</text>`;
  }).join('');
  const background = backgroundParts.length || backgroundStrokes.length ? `<g data-layer="background"><g>${backgroundParts.join('')}</g><g stroke="#26352d" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${backgroundStrokes.join('')}</g></g>` : '';
  const frame = card.lesson.paperFrame;
  const paper = frame ? `<rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" fill="#fffefa" stroke="#bbbfb4" stroke-width="2"/>` : '';
  const cover = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${escape(card.lesson.viewBox)}"><defs>${defs.join("")}</defs>${paper}${background}<g>${parts.join("")}</g><g stroke="#26352d" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${strokes.join("")}</g>${overlays.join("")}${labels}</svg>`;
  zip.file(card.image, cover);
}
const output = new URL(`../../public/decks/drawing_v${manifest.meta.version}.zip`, base);
await mkdir(new URL("./", output), { recursive: true });
await writeFile(output, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(`Built ${fileURLToPath(output)}: ${manifest.cards.filter(card => card.lesson).length} paper lessons, ${manifest.cards.filter(card => card.firstLines).length} first-lines card(s)`);
