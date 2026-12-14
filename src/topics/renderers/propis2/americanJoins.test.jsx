import { readFileSync } from "node:fs";
import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PrintPageView, { snapXFor } from "@/handwriting/PrintPageView.jsx";
import { getPathEndpoints, samplePath } from "@/handwriting/pathGeometry.js";
import { cubicSegs } from "@/handwriting/letterParts.js";
import { NATIVE_L3, TEXT_ROW_THIN_OFFSET } from "@/handwriting/propisRuling.js";
import { layoutWideLinesIntoRows, WIDE_ZONE_UNITS } from "@/handwriting/wordEngine.js";
import { languageView } from "./languages.js";
import { deckPapers, newPage, newRow, pageToLines } from "./model.js";
import { buildPageTask, glyphMapOf } from "./pageTask.js";

const read = path => JSON.parse(readFileSync(path, "utf8"));
const english = read("tools/propis2/languages.json").languages.find(l => l.id === "en");
const spec = english.styles.find(s => s.id === "playwrite_us_trad");
const letters = read(spec.glyphsFile).glyphs;
const { version } = read("tools/propis2/topic.json").meta;
const zip = await JSZip.loadAsync(readFileSync(`public/decks/propis2_v${version}.zip`));
const deck = JSON.parse(await zip.file("topic.json").async("string"));
const record = languageView(deck, "en", spec.id);
const bank = glyphMapOf(record);
const alphabet = english.alphabet.lower;
const layout = (text, scale = 1) => layoutWideLinesIntoRows([text + "#1"], bank, undefined, false, scale).placed[0].segments[0];
const close = ([ax, ay], [bx, by]) => Math.hypot(ax - bx, ay - by) < 0.006;
const vector = (a, b) => [b[0] - a[0], b[1] - a[1]];
const turn = ([x, y], [a, b]) => Math.atan2(Math.abs(x * b - y * a), x * a + y * b);

describe("American cursive joins", () => {
  it("installs the style with American papers and keeps the English default available", () => {
    expect(record.meta.writingStyle).toBe(spec.id);
    expect(deckPapers(record).map(p => p.id)).toEqual(spec.papers);
    expect(languageView(deck, "en").meta.writingStyle).toBe("print");
    for (const ch of [...alphabet, ...alphabet.toUpperCase(), "№0", "’", "!", "?"]) expect(bank.has(ch), ch).toBe(true);
  });

  it("fits the two letter-derived rhythms to the American ruling at every paper size", () => {
    const baseline = NATIVE_L3 - TEXT_ROW_THIN_OFFSET;
    for (const paper of ["en_us", "en_us_6", "en_us_8"]) {
      const snap = snapXFor({ narrowRows: true, simpleGrid: paper, narrow17: true });
      const xHeight = WIDE_ZONE_UNITS * snap.letterScale;
      for (const [label, descends] of [["eng-descender-rhythm", true], ["eng-open-oval-rhythm", false]]) {
        const { trajectory: { strokes } } = layoutWideLinesIntoRows(
          [`${label} ${label}#1`], bank, snap, true, 0.5,
        ).placed[0].segments[0];
        const { start, end } = getPathEndpoints(strokes[0].d);
        expect(start[1], paper + label).toBeCloseTo(baseline, 2);
        expect(close(end, getPathEndpoints(strokes[1].d).start), paper + label).toBe(true);
        const cubics = cubicSegs(strokes[0].d);
        expect(turn(vector(cubics.at(-1)[2], cubics.at(-1)[3]), vector(cubics[0][0], cubics[0][1]))).toBeLessThan(0.01);
        const ys = samplePath(strokes[0].d, 30).map(([, y]) => y);
        expect(Math.min(...ys)).toBeGreaterThanOrEqual(baseline - xHeight - 0.01);
        expect(Math.min(...ys)).toBeLessThan(baseline - xHeight * 0.9);
        if (descends) {
          expect(Math.max(...ys)).toBeLessThanOrEqual(baseline + xHeight + 0.01);
          expect(Math.max(...ys)).toBeGreaterThan(baseline + xHeight * 0.9);
        } else {
          expect(Math.max(...ys)).toBeCloseTo(baseline, 2);
        }
      }
    }
  });

  it("covers the nine combinations of exit and entry described by Zaner-Bloser", () => {
    // Undercurve, overcurve and checkstroke exits, each into undercurve,
    // downcurve and overcurve entries.
    for (const prefix of ["i", "o", "w"]) {
      for (const suffix of ["t", "a", "n"]) {
        expect(layout(prefix + suffix).strokes.filter(st => st.join), prefix + suffix).toHaveLength(1);
      }
    }
  });

  it("writes each of the 676 lower-case pairs as an unbroken main stroke", () => {
    for (const a of alphabet) for (const b of alphabet) {
      const pair = a + b;
      for (const scale of [0.58, 1]) {
        const { strokes, trajectory, width } = layout(pair, scale);
        const i = strokes.findIndex(s => s.join);
        expect(i, pair).toBe(1);
        expect(strokes.filter(s => s.join), pair).toHaveLength(1);
        expect(Number.isFinite(width) && width > 0, pair).toBe(true);
        expect(samplePath(strokes[i].d).every(p => p.every(Number.isFinite)), pair).toBe(true);
        expect(trajectory.strokes[i].continuous && trajectory.strokes[i + 1].continuous, pair).toBe(true);
        expect(close(getPathEndpoints(strokes[i - 1].d).end, getPathEndpoints(strokes[i].d).start), pair).toBe(true);
        expect(close(getPathEndpoints(strokes[i].d).end, getPathEndpoints(strokes[i + 1].d).start), pair).toBe(true);
        const tail = cubicSegs(strokes[i - 1].d).at(-1);
        const [bridge, retrace] = cubicSegs(strokes[i].d);
        const lead = retrace ?? cubicSegs(strokes[i + 1].d)[0];
        expect(turn(vector(tail[2], tail[3]), vector(bridge[0], bridge[1])), pair).toBeLessThan(0.055);
        expect(turn(vector(bridge[2], bridge[3]), vector(lead[0], lead[1])), pair).toBeLessThan(0.055);
        expect(strokes.at(-1).join, pair).toBeUndefined();
      }
    }
  }, 15_000);

  it("handles all capital-to-lowercase pairs and keeps capitals apart from other capitals", () => {
    for (const cap of alphabet.toUpperCase()) {
      for (const lower of alphabet) {
        const pair = cap + lower;
        const { strokes } = layout(pair);
        const join = strokes.findIndex(s => s.join);
        if (join >= 0) {
          expect(close(getPathEndpoints(strokes[join - 1].d).end, getPathEndpoints(strokes[join].d).start), pair).toBe(true);
          expect(close(getPathEndpoints(strokes[join].d).end, getPathEndpoints(strokes[join + 1].d).start), pair).toBe(true);
        }
        expect(strokes.some(stroke => stroke.missing), pair).toBe(false);
      }
    }
    expect(layout("USA").strokes.some(s => s.join)).toBe(false);
    expect(layout("Ma").strokes.filter(s => s.join)).toHaveLength(1);
    expect(layout("Do").strokes.filter(s => s.join)).toHaveLength(0);
  });

  it("sets detached lowercase under capital flourishes and keeps word spaces open", () => {
    const points = strokes => strokes.flatMap(s => samplePath(s.d, 32));
    for (const pair of ["Da", "De", "Do", "Th", "Fe", "La", "Wh", "Br", "Pa", "So", "Is"]) {
      const [capital, lower] = pair;
      for (const scale of [0.58, 1]) {
        const n = layout(capital, scale).strokes.length;
        const { strokes } = layout(pair, scale);
        const upper = points(strokes.slice(0, n));
        const following = points(strokes.slice(n));
        const wordBreak = points(layout(`${capital} ${lower}`, scale).strokes.slice(n));
        const right = Math.max(...upper.map(p => p[0]));
        expect(Math.min(...following.map(p => p[0])), pair).toBeLessThan(right);
        expect(Math.min(...wordBreak.map(p => p[0])), pair).toBeGreaterThan(right);
        const clearance = Math.min(...upper.map(([x, y]) => Math.min(
          ...following.map(([u, v]) => Math.hypot(u - x, v - y)),
        )));
        expect(clearance, pair).toBeGreaterThan(3 * scale);
        expect(strokes[n].continuous, pair).toBeFalsy();
      }
    }
    expect(layout("Rh").strokes.filter(s => s.join)).toHaveLength(1);
    expect(layout("D-a").strokes.some(s => s.join)).toBe(false);
  });

  it("matches the spacing in Oo and starts the Al rise at the foot of A", () => {
    for (const scale of [0.58, 1]) {
      const { strokes: [cap, lower] } = layout("Oo", scale);
      const ovalOffset = getPathEndpoints(lower.d).start[0] - getPathEndpoints(cap.d).start[0];
      expect(ovalOffset / (WIDE_ZONE_UNITS * scale)).toBeCloseTo(1.54, 2);
      expect(lower.continuous).toBeFalsy();

      const { strokes: [capital, connector, loop] } = layout("Al", scale);
      const [bridge] = cubicSegs(connector.d);
      const tail = cubicSegs(capital.d).at(-1);
      const [lead] = cubicSegs(loop.d);
      expect(connector.join && connector.continuous && loop.continuous).toBe(true);
      expect(close(tail[3], bridge[0]) && close(bridge[3], lead[0])).toBe(true);
      expect(bridge[1][1]).toBeCloseTo(bridge[0][1], 2);
      expect(turn(vector(tail[2], tail[3]), vector(bridge[0], bridge[1]))).toBeLessThan(0.01);
      expect(turn(vector(bridge[2], bridge[3]), vector(lead[0], lead[1]))).toBeLessThan(0.01);
      expect(bridge[0][1] - bridge[3][1]).toBeGreaterThan(WIDE_ZONE_UNITS * scale);
    }
  });

  it("keeps the workbook spacing in oo and the ink width of Alexandria", () => {
    for (const scale of [0.58, 1]) {
      const { strokes: [first, bridge, second] } = layout("oo", scale);
      const delta = getPathEndpoints(second.d).start[0] - getPathEndpoints(first.d).start[0];
      expect(delta / (WIDE_ZONE_UNITS * scale)).toBeCloseTo(1.413, 2);
      const dip = samplePath(bridge.d, 32).slice(0, 33);
      expect(Math.max(...dip.map(p => p[1]))).toBeGreaterThan(dip[0][1] + scale);

      const ink = layout("Alexandria", scale).strokes.flatMap(s => samplePath(s.d, 32).map(p => p[0]));
      const width = (Math.max(...ink) - Math.min(...ink)) / (WIDE_ZONE_UNITS * scale);
      expect(Math.abs(width - 16.79)).toBeLessThan(0.13);
    }
  });

  it("leaves the foot before rising in an, nd, dr, ri and ia", () => {
    for (const pair of ["an", "nd", "dr", "ri", "ia"]) {
      const { strokes: [first, connector] } = layout(pair);
      const [from, control, , to] = cubicSegs(connector.d)[0];
      const lowest = Math.max(...samplePath(first.d, 32).map(p => p[1]));
      expect(from[1], pair).toBeGreaterThan(lowest - 0.04 * WIDE_ZONE_UNITS);
      expect(Math.abs(control[1] - from[1]), pair).toBeLessThan(0.16 * (control[0] - from[0]));
      expect(from[1] - to[1], pair).toBeGreaterThan(0.55 * WIDE_ZONE_UNITS);
      expect(to[0] - from[0], pair).toBeGreaterThan(WIDE_ZONE_UNITS);
    }
  });

  it("keeps the spacing of Dakota, Sophie and The and joins into the e loop", () => {
    for (const [word, widthInXHeights] of [["Dakota", 11.03], ["Sophie", 10.06], ["The", 6.10]]) {
      for (const scale of [0.58, 1]) {
        const { strokes } = layout(word, scale);
        const xs = strokes.flatMap(s => samplePath(s.d, 32).map(p => p[0]));
        const width = (Math.max(...xs) - Math.min(...xs)) / (WIDE_ZONE_UNITS * scale);
        expect(Math.abs(width - widthInXHeights), word).toBeLessThan(0.13);
      }
    }
    for (const pair of ["he", "ie", "ce", "ge", "ue", "le", "de", "me"]) {
      const { strokes: [, connector, e] } = layout(pair);
      const curves = cubicSegs(connector.d);
      expect(curves, pair).toHaveLength(3);
      expect(curves[1][3][0], pair).toBeGreaterThan(curves[2][3][0]);
      expect(close(curves[2][3], getPathEndpoints(e.d).start), pair).toBe(true);
    }
  });

  it("rounds the foot of d before its rising exit", () => {
    for (const scale of [0.58, 1]) {
      const { strokes: [d] } = layout("d", scale);
      const [foot, rise] = cubicSegs(d.d).slice(-2);
      expect(close(foot[3], rise[0])).toBe(true);
      expect(turn(vector(foot[2], foot[3]), vector(rise[0], rise[1]))).toBeLessThan(0.01);
      expect((rise[0][1] - rise[3][1]) / (WIDE_ZONE_UNITS * scale)).toBeCloseTo(0.933, 2);
    }
  });

  it("uses a single rise from the preceding foot in ty, ac and ci", () => {
    for (const pair of ["ty", "ac", "ci"]) {
      for (const scale of [0.58, 1]) {
        const connector = layout(pair, scale).strokes.find(s => s.join);
        const [rise] = cubicSegs(connector.d);
        expect(rise[2][1], pair).toBeLessThan(rise[0][1]);
        const curve = samplePath(connector.d, 32).slice(0, 33);
        expect(curve.slice(1).every(([x, y], i) => x > curve[i][0] && y <= curve[i][1] + 0.003), pair).toBe(true);
      }
    }
  });

  it("keeps the descending stroke of q straight and rounds it into its right-hand loop", () => {
    for (const scale of [0.58, 1]) {
      const { strokes: [q] } = layout("q", scale);
      const [, , , , , , stem, corner, loopBottom, loopRight] = cubicSegs(q.d);
      const axis = vector(stem[0], stem[3]);
      expect(turn(axis, vector(stem[0], stem[1]))).toBeLessThan(0.01);
      expect(turn(axis, vector(stem[2], stem[3]))).toBeLessThan(0.01);
      expect(turn(axis, vector(corner[0], corner[1]))).toBeLessThan(0.01);
      expect(turn(vector(corner[2], corner[3]), vector(loopBottom[0], loopBottom[1]))).toBeLessThan(0.01);
      expect(loopRight[3][0]).toBeGreaterThan(loopBottom[3][0]);
    }
  });

  it("keeps the terminal e and the word width aligned in Grace and Bridge", () => {
    // The workbook's filled outlines include roughly four units of edge ink
    // at a 52-unit x-height. Compare the centerline width here.
    for (const [word, widthInXHeights] of [["Grace", 8.73], ["Bridge", 9.84]]) {
      for (const scale of [0.58, 1]) {
        const { strokes } = layout(word, scale);
        const xs = strokes.flatMap(s => samplePath(s.d, 32).map(p => p[0]));
        const width = (Math.max(...xs) - Math.min(...xs)) / (WIDE_ZONE_UNITS * scale);
        expect(Math.abs(width - widthInXHeights), word).toBeLessThan(0.13);
      }
    }
  });

  it("matches the word spacing of Brooks, Paris and Ferris and uses the same joins in Ferries", () => {
    for (const [word, widthInXHeights] of [["Brooks", 10.48], ["Paris", 8.25], ["Ferris", 9.66]]) {
      const { strokes } = layout(word);
      const xs = strokes.flatMap(s => samplePath(s.d, 32).map(p => p[0]));
      const width = (Math.max(...xs) - Math.min(...xs)) / WIDE_ZONE_UNITS;
      expect(Math.abs(width - widthInXHeights), word).toBeLessThan(0.13);
    }
    const ferries = layout("Ferries").strokes;
    expect(ferries.filter(s => s.join)).toHaveLength(5);
    expect(ferries.slice(0, 10)).toEqual(layout("Ferris").strokes.slice(0, 10));
  });

  it("keeps the workbook spacing in Dear, Rhode and Pastries", () => {
    for (const [word, widthInXHeights] of [["Dear", 7.79], ["Rhode", 9.04], ["Pastries", 12.16]]) {
      for (const scale of [0.58, 1]) {
        const { strokes } = layout(word, scale);
        const xs = strokes.flatMap(s => samplePath(s.d, 32).map(p => p[0]));
        const width = (Math.max(...xs) - Math.min(...xs)) / (WIDE_ZONE_UNITS * scale);
        expect(Math.abs(width - widthInXHeights), word).toBeLessThan(0.13);
      }
    }
    const { strokes: [, capitalExit, connector, h] } = layout("Rh");
    expect(connector.join && connector.continuous && h.continuous).toBe(true);
    expect(close(getPathEndpoints(capitalExit.d).end, getPathEndpoints(connector.d).start)).toBe(true);
    expect(close(getPathEndpoints(connector.d).end, getPathEndpoints(h.d).start)).toBe(true);
    expect(layout("De").strokes.some(s => s.join)).toBe(false);
  });

  it("keeps the initial lift and spaces the lowercase joins in Lake and Papa", () => {
    for (const [word, widthInXHeights] of [["Lake", 6.64], ["Papa", 7.77]]) {
      for (const scale of [0.58, 1]) {
        const { strokes } = layout(word, scale);
        const capitalLength = layout(word[0], scale).strokes.length;
        expect(strokes[capitalLength].continuous, word).toBeFalsy();
        expect(strokes.filter(s => s.join), word).toHaveLength(2);
        const xs = strokes.flatMap(s => samplePath(s.d, 32).map(p => p[0]));
        expect(Math.abs((Math.max(...xs) - Math.min(...xs)) / (WIDE_ZONE_UNITS * scale) - widthInXHeights), word).toBeLessThan(0.13);
      }
    }
    expect(cubicSegs(layout("ke").strokes[1].d)).toHaveLength(3);
  });

  it("uses the upper dip into e and keeps the spacing of the following letters", () => {
    for (const pair of ["be", "ve", "we", "oe"]) {
      const { strokes: [, connector] } = layout(pair);
      const curves = cubicSegs(connector.d);
      expect(curves, pair).toHaveLength(3);
      expect(curves[0][3][1] - curves[2][3][1], pair).toBeGreaterThan(0.42 * WIDE_ZONE_UNITS);
    }
    for (const [word, widthInXHeights] of [["tweet", 8.78], ["goes", 6.28], ["keep", 7.32], ["peep", 7.24]]) {
      const xs = layout(word).strokes.flatMap(s => samplePath(s.d, 32).map(p => p[0]));
      expect(Math.abs((Math.max(...xs) - Math.min(...xs)) / WIDE_ZONE_UNITS - widthInXHeights), word).toBeLessThan(0.14);
    }
  });

  it("uses the workbook's early dip from o into e inside words", () => {
    for (const word of ["oe", "goes", "Phoenix", "does", "potatoes"]) {
      const { strokes } = layout(word);
      const ovalIndex = strokes.reduce((letters, stroke, index) => {
        if (!stroke.join) letters.push(index);
        return letters;
      }, [])[word.indexOf("oe") + Number(word.startsWith("P"))];
      const bridge = strokes[ovalIndex + 1];
      expect(bridge.join, word).toBe(true);
      const samples = samplePath(bridge.d, 128).slice(0, 129);
      const [x, y] = samples[0];
      const at = x + 0.182 * WIDE_ZONE_UNITS;
      const nearest = samples.reduce((a, b) => Math.abs(a[0] - at) < Math.abs(b[0] - at) ? a : b);
      expect(Math.abs((nearest[1] - y) / WIDE_ZONE_UNITS - 0.20), word).toBeLessThan(0.012);
      const apex = getPathEndpoints(bridge.d).end;
      expect((apex[0] - x) / WIDE_ZONE_UNITS, word).toBeCloseTo(1.008, 2);
    }
  });

  it("uses different measured dips for checkstrokes into o and for exits from o", () => {
    for (const pair of ["bo", "vo", "wo"]) {
      const { strokes: [, connector] } = layout(pair);
      const firstCurve = cubicSegs(connector.d)[0];
      const [x, y] = firstCurve[0];
      const [bottomX, bottomY] = firstCurve[3];
      expect((bottomX - x) / WIDE_ZONE_UNITS, pair).toBeCloseTo(0.345, 2);
      expect((bottomY - y) / WIDE_ZONE_UNITS, pair).toBeCloseTo(0.214, 2);
    }
    for (const [pair, drop] of [["oa", 0.12], ["ol", 0.08], ["on", 0.056]]) {
      const { strokes: [, connector] } = layout(pair);
      const samples = samplePath(connector.d, 128).slice(0, 129);
      const delta = (Math.max(...samples.map(([, y]) => y)) - samples[0][1]) / WIDE_ZONE_UNITS;
      expect(Math.abs(delta - drop), pair).toBeLessThan(0.025);
    }
  });

  it("places the top of l at the workbook distance from e's foot", () => {
    for (const word of ["el", "wheel", "tell", "umbrella"]) {
      const { strokes } = layout(word);
      const bridge = strokes.filter(s => s.join)[word.indexOf("el")];
      const ascender = strokes[strokes.indexOf(bridge) + 1];
      const topX = samplePath(ascender.d, 64).reduce((a, b) => a[1] < b[1] ? a : b)[0];
      const footX = getPathEndpoints(bridge.d).start[0];
      expect(Math.abs((topX - footX) / WIDE_ZONE_UNITS - 2.185), word).toBeLessThan(0.02);
    }
  });

  it("uses the distinct upper dips in wh and wr from the workbook", () => {
    for (const [pair, depth] of [["wh", 0.172], ["wr", 0.239]]) {
      const { strokes: [, connector] } = layout(pair);
      const [dip, rise] = cubicSegs(connector.d);
      expect((dip[3][1] - dip[0][1]) / WIDE_ZONE_UNITS, pair).toBeCloseTo(depth, 2);
      expect(dip[3][1], pair).toBeGreaterThan(rise[3][1]);
      expect(turn(vector(dip[2], dip[3]), vector(rise[0], rise[1])), pair).toBeLessThan(0.01);
    }
  });

  it("draws ix and ll as one rising curve starting at the previous foot", () => {
    for (const [pair, rise] of [["ix", 0.916], ["ll", 0.880]]) {
      const { strokes: [first, connector] } = layout(pair);
      const curves = cubicSegs(connector.d);
      expect(curves, pair).toHaveLength(1);
      const [from, , , to] = curves[0];
      expect(from[1] / WIDE_ZONE_UNITS, pair).toBeCloseTo(
        getPathEndpoints(first.d).end[1] / WIDE_ZONE_UNITS, 3,
      );
      expect((from[1] - to[1]) / WIDE_ZONE_UNITS, pair).toBeCloseTo(rise, 2);
      const samples = samplePath(connector.d, 48);
      expect(samples.slice(1).every((p, i) => p[0] > samples[i][0] && p[1] <= samples[i][1]), pair).toBe(true);
    }
  });

  it("keeps all 26 exits from i rising forward both alone and inside words", () => {
    for (const lower of alphabet) {
      for (const prefix of ["", "w"]) {
        const word = `${prefix}i${lower}`;
        for (const scale of [0.58, 1]) {
          const { strokes } = layout(word, scale);
          const connector = strokes.filter(s => s.join)[prefix.length];
          const points = samplePath(connector.d, 40).slice(0, 41);
          expect(points.slice(1).every(([x, y], i) => x > points[i][0] && y <= points[i][1] + 0.003), word).toBe(true);
        }
      }
    }
  });

  it("rises from the foot of i to the rounded top in im, in, iv and iz", () => {
    for (const pair of ["im", "in", "iv", "iz"]) {
      const { strokes: [i, connector, next] } = layout(pair);
      const curves = cubicSegs(connector.d);
      expect(curves, pair).toHaveLength(1);
      const [from, , , apex] = curves[0];
      const bottom = Math.max(...samplePath(i.d, 48).map(([, y]) => y));
      expect((bottom - from[1]) / WIDE_ZONE_UNITS, pair).toBeLessThan(0.012);
      expect((from[1] - apex[1]) / WIDE_ZONE_UNITS, pair).toBeCloseTo(0.919, 2);
      expect(close(apex, getPathEndpoints(next.d).start), pair).toBe(true);
    }
  });

  it("keeps the original line width in organize and wind at both writing sizes", () => {
    for (const [word, widthInXHeights] of [["organize", 12.36], ["wind", 8.75]]) {
      for (const scale of [0.58, 1]) {
        const { strokes } = layout(word, scale);
        const xs = strokes.flatMap(s => samplePath(s.d, 48).map(p => p[0]));
        const width = (Math.max(...xs) - Math.min(...xs)) / (WIDE_ZONE_UNITS * scale);
        expect(Math.abs(width - widthInXHeights), word).toBeLessThan(0.06);
      }
    }
    const { strokes: [z, connector, e] } = layout("ze");
    const from = getPathEndpoints(z.d).end;
    const apex = getPathEndpoints(e.d).start;
    expect(close(from, getPathEndpoints(connector.d).start)).toBe(true);
    expect((apex[0] - from[0]) / WIDE_ZONE_UNITS).toBeCloseTo(1.445, 2);
    expect(Math.max(...samplePath(z.d, 40).map(([, y]) => y)) - from[1]).toBeGreaterThan(0.9 * WIDE_ZONE_UNITS);
  });

  it("uses the wide checkstroke into s seen in newspaper and browse", () => {
    const { strokes: [, connector, s] } = layout("ws");
    const [dip, rise] = cubicSegs(connector.d);
    expect((dip[3][1] - dip[0][1]) / WIDE_ZONE_UNITS).toBeCloseTo(0.313, 2);
    expect((rise[3][0] - dip[0][0]) / WIDE_ZONE_UNITS).toBeCloseTo(1.385, 2);
    expect(close(rise[3], getPathEndpoints(s.d).start)).toBe(true);
  });

  it("keeps the workbook widths of the reviewed words at both writing sizes", () => {
    const widths = {
      winning: 13.89, newspaper: 16.25, browse: 10.54, again: 8.89,
      Georgia: 11.51, Gettysburg: 16.62, Sydney: 11.89, websites: 13.10,
      jumps: 10.02, square: 10.62, Lexington: 14.41, Kayak: 9.68,
      Seuss: 8.83, Boulder: 11.61, touchpad: 14.93,
      Pennsylvania: 20.66, basketball: 15.75, gymnasium: 17.81, Savannah: 15.57,
      Buffalo: 11.24, Rafael: 9.82, individual: 17.18, Cyprus: 10.60,
      involved: 13.66, cloudier: 12.15, punctual: 14.81, taxicab: 11.64,
      warbler: 12.40, luxury: 11.85, lazy: 7.59, width: 9.92,
      equipment: 16.07, Coach: 8.87,
    };
    for (const [word, reference] of Object.entries(widths)) {
      for (const scale of [0.58, 1]) {
        const xs = layout(word, scale).strokes.flatMap(s => samplePath(s.d, 48).map(([x]) => x));
        const width = (Math.max(...xs) - Math.min(...xs)) / (WIDE_ZONE_UNITS * scale);
        expect(Math.abs(width - reference), word).toBeLessThan(0.13);
      }
    }
  });

  it("uses measured body spacing inside words at both writing sizes", () => {
    const topX = stroke => samplePath(stroke.d, 48).reduce((a, b) => a[1] < b[1] ? a : b)[0];
    const startX = stroke => getPathEndpoints(stroke.d).start[0];
    for (const scale of [0.58, 1]) {
      const { strokes: [plainH] } = layout("h", scale);
      for (const word of ["wharf", "wheel"]) {
        const { strokes: [w, , h] } = layout(word, scale);
        const advance = topX(h) - startX(w) - (topX(plainH) - startX(plainH));
        expect(advance / (WIDE_ZONE_UNITS * scale), word).toBeCloseTo(2.55, 2);
      }
      const { strokes: [plainL] } = layout("l", scale);
      const { strokes } = layout("pool", scale);
      const advance = topX(strokes.at(-1)) - startX(strokes[4]) - (topX(plainL) - startX(plainL));
      expect(advance / (WIDE_ZONE_UNITS * scale)).toBeCloseTo(-0.402, 2);
    }
  });

  it("defers dots and crossings until the word is written, then writes its punctuation", () => {
    const { strokes } = layout("jixit!");
    expect(strokes.slice(0, 9).filter(s => s.join)).toHaveLength(4);
    expect(strokes.slice(1, 9).every(s => s.continuous)).toBe(true);
    expect(strokes.slice(9).every(s => !s.continuous)).toBe(true);
    expect(strokes.slice(9, 14).map(s => s.width ?? 0)).toEqual([2.9, 2.9, 0, 2.9, 0]);
    expect(layout("i t").strokes.some(s => s.join)).toBe(false);
    expect(layout("a-b").strokes.some(s => s.join)).toBe(false);
    expect(layout("a'b").strokes.some(s => s.join)).toBe(false);
    for (const { label, strokes: own } of letters) {
      const alone = layout(label).strokes;
      expect(alone, label).toHaveLength(own.length);
      expect(alone.some(s => s.join), label).toBe(false);
    }
  });

  it("renders arbitrary English sentences on the American paper for print and vector animation", () => {
    const text = "The quick brown fox jumps over the lazy dog. Don’t quit, Jack!";
    const page = newPage("American cursive", { gridKind: "en_us", rows: [
      newRow({ kind: "passage", text, repeat: "one", asText: true }),
    ] });
    const lines = pageToLines(page, bank);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.map(line => line.replace(/#.*$/, "")).join(" ")).toBe(text);
    expect(layout(text).strokes.some(s => s.missing)).toBe(false);
    const task = buildPageTask({ topicRecord: record, lines, grid: "en_us" });
    const markup = focus => renderToStaticMarkup(<PrintPageView task={task} bare focus={focus} />);
    expect(markup(false)).toContain('data-simple-grid="en_us"');
    expect(markup(true)).toContain('data-pr-continuous="1"');
    expect(markup(true)).not.toContain('data-missing="1"');
  });
});
