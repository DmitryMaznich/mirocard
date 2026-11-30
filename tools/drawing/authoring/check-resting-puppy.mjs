/* global document, DOMPoint */
// Geometry regression check for the owner's six touching flattened shapes,
// silhouette-contained spot contours, clean white paws and shared joins.
import { chromium } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const lesson = JSON.parse(await readFile('tools/drawing/lessons/resting_puppy.json', 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium' });
try {
 const page = await browser.newPage(); await page.setContent('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
 const report = await page.evaluate(lesson => {
  const svg = document.querySelector('svg');
  const path = (d, rule = 'nonzero') => { const p = document.createElementNS(svg.namespaceURI, 'path'); p.setAttribute('d', typeof d === 'string' ? d : d.d); p.setAttribute('stroke-width', '.5'); p.setAttribute('stroke', '#000'); p.setAttribute('fill-rule', rule); svg.append(p); return p; };
  const point = (x, y) => new DOMPoint(x, y);
  const headIndex = lesson.steps.findIndex(s => s.part === 'head');
  if (lesson.steps[headIndex].paths.length !== 1 || lesson.steps[headIndex+1].part !== 'left-ear' || lesson.steps[headIndex+2].part !== 'right-ear' || lesson.steps[headIndex+1].paths.length !== 1 || lesson.steps[headIndex+2].paths.length !== 1) throw Error('Draw the whole face, then each outer ear without retracing the face');
  const headBounds = path(lesson.steps[headIndex].paths[0]).getBBox();
  if (headBounds.height < 170 || headBounds.width < 145) throw Error('The face step must include both cheeks, not just the crown');
  const first = lesson.steps[0]; if (first.part !== 'six-round-shapes' || first.paths.length !== 6) throw Error('Six forms must be the first combined step');
  const row = first.paths.map(d => path(d)), bounds = row.map(p => { const b = p.getBBox(); return { x: b.x, y: b.y, width: b.width, height: b.height }; });
  for (let i = 0; i < 6; i++) {
   const b = bounds[i]; if (Math.abs(b.width - 64) > .01 || b.height < 53 || b.height > 56 || b.width / b.height < 1.1) throw Error('Different sizes or insufficient vertical flattening: '+i);
   if (i < 5) { const contact = point(226 + 64*i, 350); if (!row[i].isPointInStroke(contact) || !row[i+1].isPointInStroke(contact)) throw Error('Gap at contact '+i); }
  }
  const spots = lesson.steps.find(s => s.kind === 'color' && s.part === 'spots');
  const masks = Object.fromEntries(spots.regions.map(r => [r.part, path(r.clip)]));
  const checks = [...spots.regions.map(r => ({ d: r.d, part: r.part })), ...lesson.steps.find(s => s.kind === 'stroke' && s.part === 'spots').paths];
  let outside = 0, samples = 0; const leaks = [];
  for (const item of checks) { const p = path(item.d), m = masks[item.part], len = p.getTotalLength();
   for (let i = 0; i <= 1200; i++) { const pt = p.getPointAtLength(len*i/1200); samples++; if (!m.isPointInFill(pt) && !m.isPointInStroke(pt)) { outside++; if (!leaks.some(l => l.d === item.d)) leaks.push({ part: item.part, x: pt.x, y: pt.y, d: item.d }); } }
  }
  if (outside) throw Error('Spot fill/outline outside silhouette: '+outside+' '+JSON.stringify(leaks));
  const joins = lesson.steps.filter(s => s.kind === 'stroke' && ['left-ear','right-ear','body'].includes(s.part));
  const outlinePaths = joins.flatMap(s => s.paths.map(d => path(d)));
  const crown = path(lesson.steps.find(s => s.part === 'head').paths[0]);
  for (const p of outlinePaths) for (const d of [0, p.getTotalLength()]) {
   const pt = p.getPointAtLength(d);
   if (![...row,crown,...outlinePaths.filter(n => n !== p)].some(n => n.isPointInStroke(pt))) throw Error('Floating join '+pt.x+','+pt.y);
  }
  for (const d of lesson.steps.find(s => s.part === 'toes').paths) { const p = path(d); const end = p.getPointAtLength(p.getTotalLength()); if (!row.some(n => n.isPointInStroke(end))) throw Error('Floating toe'); }
  // Actual coloured paint must never enter the white paws/muzzle (not just its
  // clip mask). Keep a small boundary tolerance for shared antialiased edges.
  for (const s of lesson.steps.filter(s => s.kind === 'color' && s.tool !== 'black')) for (const r of s.regions ?? [s]) {
   const d = path(r.d,'evenodd'), clip = r.clip ? path(r.clip) : null;
   for (const white of row) { const b = white.getBBox(); for (let x=b.x+.5;x<b.x+b.width;x+=1.7) for(let y=b.y+.5;y<b.y+b.height;y+=1.7) {
    const pt = point(x,y); if (white.isPointInFill(pt) && !white.isPointInStroke(pt) && d.isPointInFill(pt) && (!clip || clip.isPointInFill(pt))) throw Error('Paint on a white round shape: '+s.tool);
   } }
  }
  return { forms: bounds, contacts: 5, spotBoundarySamples: samples, outsideSpots: outside, joinedToes: 8, cleanWhiteShapes: 6 };
 }, lesson);
 assert.equal(report.outsideSpots,0); console.log('PASS puppy geometry:', JSON.stringify(report));
} finally { await browser.close(); }
