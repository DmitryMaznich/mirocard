import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { taskGrid, pageRuling, paperKey, methodNotebooks, kitToLibraryItems, PAGE_FORMATS, pageFormat, pageAspect, rowsPerPage, MARGINS, pageMargin, rowMaxX, rowParams, multipliesByDefault, clearPage, isLocked, pageFromPreset, presetFromPage, replaceSymbol, selectRowAt, findOutsideRow, appendTile, dropTile, lineOwners, analyzePage, analyzeRow, duplicateRow, findUnsupported, moveRow, newPage, newRow, pageFromLines, pageFromMarked, newSet, pageToLines, pickFragment, rowToLine, setPageStarts, setToLines, ROWS_PER_PAGE, wrapPassage, notebookSections, notebookLayout, mixedSettings, othersDiffer, followingSameRows, rowSetting, mixedRowSettings, pageBandFill, bandFillId } from "./model.js";
import { layoutWideLinesIntoRows } from "../../../handwriting/wordEngine.js";
import { PROPIS2_LADDER, ladderIndex } from "./data.js";
import { outsideRowLabels } from "./glyphReach.js";
import { buildGlyphMap } from "./pageTask.js";
import { rowAtSvgY } from "../../../handwriting/PrintPageView.jsx";

function record() {
  const wide = JSON.parse(readFileSync("tools/handwriting/cyrillic/wide.json", "utf-8"));
  const elements = JSON.parse(readFileSync("tools/handwriting/cyrillic/elements.json", "utf-8")).elements;
  return { wide: wide.glyphs, wideSheets: wide.sheets, elements, wideElementRepeat: wide.elementRepeat };
}
const map = buildGlyphMap(record());

// rows as the ready sheets / older pages have them: no explicit repeat, the engine's own rule
const oldRow = (patch = {}) => newRow({ repeat: "auto", ...patch });

describe("propis2 model", () => {
  it("turns rows into engine lines, an empty row is an empty ruled row, marks are kept", () => {
    const page = newPage("Т", { rows: [oldRow({ text: " Н " , mark: "d" }), oldRow({ text: "" }), oldRow({ text: "кот" })] });
    expect(pageToLines(page)).toEqual(["Н#d", "", "кот"]);
    expect(rowToLine(oldRow({ text: "а  б", mark: "c" }))).toBe("а _1 б#c");
  });

  it("round-trips a ready sheet through pageFromLines/pageToLines", () => {
    const lines = record().wideSheets.page18;
    const page = pageFromLines("Н Ю К", lines, "narrow", new Set());
    expect(page.rows.map((r) => r.mark)).toEqual(["d", "c", "d", "c", "d", "c"]);
    expect(pageToLines(page)).toEqual(lines);
  });

  it("recognises element rows when they are known element ids", () => {
    const page = pageFromLines("э", ["5 5", "кот"], "narrow", new Set(["5 5"]));
    expect(page.rows[0].kind).toBe("element");
    expect(page.rows[1].kind).toBe("text");
  });

  it("moves and duplicates rows", () => {
    const rows = [oldRow({ text: "а" }), oldRow({ text: "б" }), oldRow({ text: "в" })];
    expect(moveRow(rows, 0, 1).map((r) => r.text)).toEqual(["б", "а", "в"]);
    expect(moveRow(rows, 0, -1)).toBe(rows);
    const dup = duplicateRow(rows, 1);
    expect(dup.map((r) => r.text)).toEqual(["а", "б", "б", "в"]);
    expect(new Set(dup.map((r) => r.id)).size).toBe(4);
  });

  it("reports characters without a glyph instead of dropping them silently", () => {
    expect(findUnsupported("кот", map)).toEqual([]);
    expect(findUnsupported("кот@", map)).toEqual(["@"]);
    expect(findUnsupported("a1", map)).toContain("a");
    expect(analyzeRow(oldRow({ text: "кот~" }), map).unsupported).toEqual(["~"]);
    expect(analyzeRow(oldRow({ text: "" }), map).empty).toBe(true);
  });

  it("flags a row that is too wide for the line", () => {
    expect(analyzeRow(oldRow({ text: "кот" }), map, "narrow").overflow).toBe(false);
    expect(analyzeRow(oldRow({ text: "молоко молоко молоко молоко молоко молоко" }), map, "narrow").overflow).toBe(true);
    const page = newPage("p", { rows: [oldRow({ text: "кот" }), oldRow({ text: "кот@" })] });
    expect(analyzePage(page, map).problems).toBe(1);
  });

  it("wraps running text into rows that fit, writes each wrapped line once, drops nothing", () => {
    const text = "мама мыла раму папа читал книгу кот спит на окне";
    const lines = wrapPassage(text, map, "narrow");
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.join(" ")).toBe(text);
    for (const l of lines) expect(analyzeRow(oldRow({ text: l }), map, "narrow").overflow).toBe(false);
    const page = newPage("t", { rows: [oldRow({ kind: "passage", text })] });
    const out = pageToLines(page, map);
    expect(out.every((l) => l.endsWith("#1"))).toBe(true);
    expect(out.map((l) => l.replace(/#1$/, "")).join(" ")).toBe(text);
    // a single wrapped word is not multiplied across the row
    const { placed } = layoutWideLinesIntoRows(["кот#1", "кот"], map, undefined, true, 0.5);
    expect(placed[0].word.split(/\s+/).length).toBe(1);
    expect(placed[1].word.split(/\s+/).length).toBeGreaterThan(1);
  });

  it("blank rows and the write-after option become empty ruled rows, numbered the same everywhere", () => {
    const rows = [oldRow({ text: "Н", mark: "d" }), oldRow({ kind: "blank" }), oldRow({ text: "кот" })];
    expect(pageToLines(newPage("a", { rows }), map)).toEqual(["Н#d", "", "кот"]);
    expect(pageToLines(newPage("a", { rows, writeAfter: true }), map)).toEqual(["Н#d", "", "", "кот", ""]);
    const { placed } = layoutWideLinesIntoRows(["кот", "", "кот"], map, undefined, true, 0.5);
    expect(placed.map((p) => p.segments.length)).toEqual([1, 0, 1]);
  });

  it("builds a new editable page from the rows marked for repetition (copies, source untouched)", () => {
    const src = newPage("Урок", { rows: [oldRow({ text: "а", marked: true }), oldRow({ text: "б" }), oldRow({ text: "в", marked: true })] });
    const next = pageFromMarked(src);
    expect(next.title).toBe("Урок: повторение");
    expect(next.rows.map((r) => r.text)).toEqual(["а", "в"]);
    expect(next.rows.every((r) => !r.marked)).toBe(true);
    expect(next.rows.map((r) => r.id).some((id) => src.rows.some((r) => r.id === id))).toBe(false);
    expect(src.rows.filter((r) => r.marked)).toHaveLength(2);
    expect(pageFromMarked(newPage("пусто"))).toBeNull();
  });

  it("picks the tapped word of a row (first word for a single word or an unmeasured tap)", () => {
    expect(pickFragment("кот", 500, map)).toBe("кот");
    expect(pickFragment("кот кот кот", 0, map)).toBe("кот");
    const line = "мама мыла раму";
    expect(pickFragment(line, 0, map)).toBe("мама");
    expect(pickFragment(line, 100000, map)).toBe("раму");
    expect(pickFragment("", 5, map)).toBe("");
  });

  it("a set pads every page to a whole screen page, so each page of the set starts a fresh page", () => {
    const RPP = rowsPerPage(newPage("x", { ruling: "narrow" })); // 17 rows on the narrow ruling
    const a = newPage("A", { rows: [oldRow({ text: "а" }), oldRow({ text: "б" })] });
    const b = newPage("B", { rows: [oldRow({ text: "в" })] });
    const long = newPage("L", { rows: Array.from({ length: RPP + 3 }, (_, i) => oldRow({ text: `к${i % 2 ? "о" : "а"}т` })) });
    const byId = new Map([a, b, long].map((p) => [p.id, p]));
    const set = newSet("S", { pageIds: [a.id, b.id, long.id, "gone"] });
    const lines = setToLines(set, byId, map);
    // A: 2 lines + padding to RPP, B: 1 line + padding, L: no trailing padding (last page)
    expect(lines.slice(0, 2)).toEqual(["а", "б"]);
    expect(lines.slice(2, RPP).every((l) => l === "")).toBe(true);
    expect(lines[RPP]).toBe("в");
    expect(lines[RPP * 2]).toBe("кат");
    expect(lines).toHaveLength(RPP * 2 + RPP + 3);
    expect(setPageStarts(set, byId, map)).toEqual([1, 2, 3, null]);
  });

  it("a row in another style of its page (row.style) gets its style's letters: `#y<style>` on its line, the other lines as before", () => {
    // two «styles» of one language: the page's (map) and another, written apart
    const other = new Map(map);
    other.script = { joins: false, letterGap: 12, wordGap: 56 };
    const styled = new Map(map);
    styled.styleId = "a";
    styled.styles = new Map([["a", styled], ["b", other]]);
    const page = newPage("P", { rows: [newRow({ text: "мама" }), newRow({ text: "мама", style: "b" }), newRow({ text: "мама", style: "a" }), newRow({ kind: "passage", text: "мама мыла раму", style: "b" })] });
    const lines = pageToLines(page, styled);
    const plain = pageToLines({ ...page, rows: page.rows.map(({ style: _s, ...r }) => r) }, map);
    expect(lines[0]).toBe(plain[0]);
    expect(lines[1]).toBe(`${plain[1]}#yb`);
    expect(lines[2]).toBe(plain[2]); // the page's own style: no flag
    expect(lines[3].endsWith("#yb")).toBe(true);
    expect(pageToLines(page, map)).toEqual(plain); // a map without styles: row.style means nothing
    expect(rowSetting(page.rows[1], "style", styled)).toBe("b");
    expect(rowSetting(page.rows[0], "style", styled)).toBe("a");
    expect(mixedRowSettings(page.rows, styled).style).toBe(true);
    expect(mixedRowSettings(page.rows, map).style).toBeUndefined();
    // the engine: the flagged rows with the other style's geometry, each in its place; the rest exactly as without them
    const snap = (_r, x) => x;
    const both = layoutWideLinesIntoRows(lines.slice(0, 3), styled, snap, true, 0.5);
    const alone = layoutWideLinesIntoRows([plain[0], "", plain[2]], styled, snap, true, 0.5);
    expect(both.placed.map((r) => r.style ?? null)).toEqual([null, "b", null]);
    expect(JSON.stringify(both.placed[0])).toBe(JSON.stringify(alone.placed[0]));
    expect(JSON.stringify(both.placed[2])).toBe(JSON.stringify(alone.placed[2]));
    const asOther = layoutWideLinesIntoRows(["", plain[1], ""], other, snap, true, 0.5);
    expect(JSON.stringify({ ...both.placed[1], style: undefined })).toBe(JSON.stringify(asOther.placed[1]));
    expect(JSON.stringify(both.placed[1].pieces ?? both.placed[1])).not.toBe(JSON.stringify(both.placed[0].pieces ?? both.placed[0]));
  });
  it("a page in a writing style of its own starts a new run (page.style); without styleOf the runs are by paper only", () => {
    const a = newPage("A", { gridKind: "en_gb", rows: [newRow({ text: "cat" })] });
    const b = newPage("B", { gridKind: "en_gb", rows: [newRow({ text: "dog" })], style: "british" });
    const c = newPage("C", { gridKind: "en_gb", rows: [newRow({ text: "pig" })], style: "print" });
    const byId = new Map([a, b, c].map((p) => [p.id, p]));
    const set = newSet("S", { pageIds: [a.id, b.id, c.id] });
    expect(notebookSections(set, byId, map).map((x) => x.pageIds.length)).toEqual([3]); // as before
    const asked = [];
    const secs = notebookSections(set, byId, map, { styleOf: (p) => p.style ?? "print", glyphMapOf: (st) => { asked.push(st); return map; } });
    expect(secs.map((x) => [x.style, x.pageIds])).toEqual([["print", [a.id]], ["british", [b.id]], ["print", [c.id]]]);
    expect(secs.map((x) => x.start)).toEqual([0, 1, 2]);
    expect(asked).toEqual(["print", "british", "print"]); // each run counted with its style's letters
  });
  it("every page on its own paper: a page is padded to its own rows per page, runs of pages on the same paper", () => {
    const sq = newPage("Кл", { gridKind: "square", rows: [newRow({ text: "1" })] });
    const sq2 = newPage("Кл2", { gridKind: "square", rows: [newRow({ text: "2" })], writeAfter: true });
    const wide = newPage("Ш", { ruling: "wide", rows: [newRow({ text: "а" })] });
    const narrow = newPage("У", { ruling: "narrow", rows: [newRow({ text: "б" })] });
    const byId = new Map([sq, sq2, wide, narrow].map((p) => [p.id, p]));
    const set = newSet("S", { ruling: "wide", pageIds: [sq.id, sq2.id, wide.id, narrow.id] });
    // the set's ruling no longer overrides: each page is padded by its own paper
    const lines = setToLines(set, byId, map);
    expect(lines[0]).toBe(pageToLines(sq, map)[0]);
    expect(lines[rowsPerPage(sq)]).toBe(pageToLines(sq2, map)[0]);
    // runs: the two squared pages (they differ only in «писать после», which is not paper), then the wide one, then the narrow one
    const secs = notebookSections(set, byId, map);
    expect(secs.map((x) => x.pageIds)).toEqual([[sq.id, sq2.id], [wide.id], [narrow.id]]);
    expect(secs.map((x) => x.start)).toEqual([0, 2, 3]);
    expect(setToLines(set, byId, map, secs[1].pageIds)).toEqual(pageToLines(wide, map));
    // the dots of the strip: paper and «писать» differ; the ruling counts on the copybook pages only (wide / narrow: differs)
    expect(mixedSettings(set, byId)).toEqual({ gridKind: true, ruling: true, writeAfter: true });
    expect(mixedSettings(newSet("one", { pageIds: [wide.id] }), byId)).toEqual({});
    expect(mixedSettings(newSet("sq", { pageIds: [sq.id, wide.id] }), byId)).toEqual({ gridKind: true }); // the squared page has no ruling
    // the offer for the whole notebook: only when another page would change
    expect(othersDiffer(set, byId, wide.id, "ruling", "wide")).toBe(true); // the narrow page
    expect(othersDiffer(newSet("w", { pageIds: [wide.id, sq.id] }), byId, wide.id, "ruling", "wide")).toBe(false);
    expect(othersDiffer(set, byId, wide.id, "midDash", true)).toBe(false); // the default everywhere
    // only the format is the notebook's
    expect(notebookLayout(newSet("x", { pageIds: [narrow.id] }), new Map([[narrow.id, { ...narrow, format: "a4" }]]))).toEqual({ format: "a4" });
  });

  it("drag and drop: a tile on a filled row replaces it, keeps its mark; below the page it fills the gap with blank rows", () => {
    const page = newPage("Д", { rows: [oldRow({ text: "Н", mark: "d" }), oldRow({ text: "Ю" })] });
    const a = dropTile(page, map, 0, { kind: "text", text: "К" });
    expect(pageToLines(a.page, map)).toEqual(["К#d", "Ю"]);
    expect(a.page.rows[0].id).toBe(page.rows[0].id);
    expect(a.rowId).toBe(page.rows[0].id);
    const b = dropTile(page, map, 4, { kind: "element", text: "г1" });
    expect(pageToLines(b.page, map)).toEqual(["Н#d", "Ю", "", "", "г1#r"]);
    expect(b.page.rows.find((r) => r.id === b.rowId).kind).toBe("element");
  });

  it("drag and drop onto an empty page and onto rows the engine added (writeAfter)", () => {
    const empty = newPage("П");
    const first = dropTile(empty, map, 0, { kind: "text", text: "а" });
    expect(first.page.rows).toHaveLength(1);
    expect(pageToLines(first.page, map)).toEqual(["а#r"]);

    const wa = { ...newPage("W", { rows: [oldRow({ text: "а" }), oldRow({ text: "б" })] }), writeAfter: true };
    expect(lineOwners(wa, map)).toEqual([0, null, 1, null]);
    const mid = dropTile(wa, map, 1, { kind: "text", text: "в" }); // the auto blank under "а": a new row goes there
    expect(pageToLines(mid.page, map)).toEqual(["а", "", "в#r", "", "б", ""]);
    const end = dropTile(wa, map, 9, { kind: "text", text: "г" }); // below: just appended, no gap filling
    expect(pageToLines(end.page, map).filter(Boolean)).toEqual(["а", "б", "г#r"]);
  });

  it("tap on a tile appends below the last row and drops rows without text", () => {
    const page = newPage("Т", { rows: [oldRow({ text: "а" }), oldRow({ text: "" })] });
    const r = appendTile(page, map, { kind: "text", text: "б" });
    expect(r.page.rows.map((x) => x.text)).toEqual(["а", "б"]);
    expect(pageToLines(r.page, map)).toEqual(["а", "б#r"]);
  });

  it("punctuation: supported, stands after the word and is not joined to the last letter", () => {
    expect(findUnsupported("кот. Кот, кот! кот?", map)).toEqual([]);
    const lay = (line) => layoutWideLinesIntoRows([line], map, undefined, false, 0.5).placed[0].segments[0];
    const word = lay("кот");
    const marked = lay("кот.");
    expect(marked.strokes.length).toBe(word.strokes.length + 1);
    // no connector (transition) is added for the dot: the pen lifts, so the animation gains exactly one stroke
    expect(marked.trajectory.strokes.length).toBe(word.trajectory.strokes.length + 1);
    expect(marked.width).toBeGreaterThan(word.width);
    for (const mark of [",", "!", "?"]) expect(lay(`кот${mark}`).strokes.length).toBeGreaterThan(word.strokes.length);
  });

  it("wide ruling: only letters inside the row; capitals, б в д з р у ф ц щ and ! ? are outside, . , are fine", () => {
    expect(findOutsideRow("мама ими кот. нет,", map)).toEqual([]);
    expect(findOutsideRow("Мама", map)).toEqual(["М"]);
    expect(findOutsideRow("рыба", map).sort()).toEqual(["б", "р"].sort());
    expect(findOutsideRow("как!", map)).toEqual(["!"]);
    expect(findOutsideRow("кто?", map)).toEqual(["?"]);
    const bad = oldRow({ text: "Фея" });
    expect(analyzeRow(bad, map, "wide").outside).toEqual(["Ф"]);
    expect(analyzeRow(bad, map, "narrow").outside).toEqual([]);
    const page = newPage("w", { ruling: "wide", rows: [oldRow({ text: "мама" }), bad] });
    expect(analyzePage(page, map).problems).toBe(1);
  });

  it("tap on the sheet: an existing row is selected, an empty place gets a new row (blank rows fill the gap)", () => {
    const page = newPage("T", { rows: [oldRow({ text: "а" })] });
    const same = selectRowAt(page, map, 0);
    expect(same.page).toBe(page);
    expect(same.rowId).toBe(page.rows[0].id);
    const below = selectRowAt(page, map, 3);
    expect(below.page.rows).toHaveLength(4);
    expect(below.page.rows.slice(1, 3).every((r) => r.kind === "blank")).toBe(true);
    expect(below.page.rows[3].id).toBe(below.rowId);
    expect(lineOwners(below.page, map)[3]).toBe(3); // the empty row stands on the row that was tapped
    // an empty page: the first tap on the first row selects the page's own empty row
    const empty = newPage("E");
    const first = selectRowAt(empty, map, 0);
    expect(first.rowId).toBe(empty.rows[0].id);
    // the writing space under a "write after" row is not a row: nothing is selected, nothing is added
    const wa = { ...newPage("W", { rows: [oldRow({ text: "а" })] }), writeAfter: true };
    const under = selectRowAt(wa, map, 1);
    expect(under.page).toBe(wa);
    expect(under.rowId).toBeNull();
    // and below it a new row appears on the tapped place
    const beyond = selectRowAt(wa, map, 4);
    expect(lineOwners(beyond.page, map)[4]).toBe(beyond.page.rows.length - 1);
  });
});

describe("row params -> engine flags", () => {
  const row = (p) => newRow({ text: "и", ...p });
  it("a new row repeats across the row with a dot at every copy; old rows keep the sheet's marks", () => {
    expect(rowToLine(row({}))).toBe("и#r");
    expect(rowToLine(newRow({ text: "и", repeat: "auto", mark: "c" }))).toBe("и#c");
    expect(rowToLine(newRow({ text: "и", repeat: "auto", mark: "d" }))).toBe("и#d");
    expect(rowToLine(newRow({ text: "и", repeat: "auto" }))).toBe("и");
    expect(rowParams({ text: "и", mark: "c" })).toMatchObject({ repeat: "auto", dots: "none" });
  });
  it("repeat, dots and copies style translate", () => {
    expect(rowToLine(row({ repeat: "one", dots: "none" }))).toBe("и#1#c");
    expect(rowToLine(row({ repeat: "one", dots: "one" }))).toBe("и#1#o");
    expect(rowToLine(row({ repeat: "one" }))).toBe("и#r#x"); // the sample alone, dots mark every place the child starts
    expect(rowToLine(row({ repeat: "fade", dots: "one", copies: "solid" }))).toBe("и#f#o#s");
    expect(rowToLine(row({ repeat: "all", dots: "none" }))).toBe("и#r#c");
  });
  it("an explicit dots choice on an old row replaces its mark", () => {
    expect(rowToLine(newRow({ text: "и", repeat: "auto", mark: "d", dots: "none" }))).toBe("и#c");
  });
});

describe("engine row flags", () => {
  const seg = (line) => layoutWideLinesIntoRows([line], map).placed[0].segments[0];
  it("fade lowers copy opacity along the row and reaches zero by the middle", () => {
    const ops = seg("и и#f").strokes.slice(1).map((s) => s.opacity);
    expect(ops.length).toBeGreaterThan(3);
    for (let i = 1; i < ops.length; i++) expect(ops[i]).toBeLessThanOrEqual(ops[i - 1]);
    expect(ops[0]).toBeLessThan(1);
    expect(ops.at(-1)).toBe(0);
    expect(seg("и и#f").strokes.some((s) => "copyX" in s)).toBe(false);
  });
  it("flat by default, solid copies are not dashed", () => {
    expect(new Set(seg("и и").strokes.slice(1).map((s) => s.opacity)).size).toBe(1);
    const solid = seg("и и#s").strokes.slice(1);
    expect(solid.every((s) => !s.dashed && s.opacity < 0.6)).toBe(true);
  });
  it("dots: all copies / sample only / none", () => {
    expect(seg("и и").startPoints.length).toBeGreaterThan(2);
    expect(seg("и и#o").startPoints).toHaveLength(1);
    expect(seg("и и#c").startPoints).toHaveLength(0);
  });
});

describe("presets", () => {
  it("a page from a preset is locked, with fresh row ids and the preset's options; clearing opens it", () => {
    const src = newPage("Урок", { ruling: "wide", rows: [newRow({ text: "и", repeat: "fade", dots: "one" }), newRow({ text: "ини" })] });
    const ps = presetFromPage(src, "Мой");
    expect(ps.title).toBe("Мой");
    const page = pageFromPreset(ps);
    expect(isLocked(page)).toBe(true);
    expect(page.ruling).toBe("wide");
    expect(page.rows.map((r) => r.id)).not.toContain(src.rows[0].id);
    expect(page.rows[0]).toMatchObject({ text: "и", repeat: "fade", dots: "one" });
    const cleared = clearPage(page);
    expect(isLocked(cleared)).toBe(false);
    expect(cleared.rows).toHaveLength(1);
    expect(cleared.rows[0].text).toBe("");
  });
  it("on a locked page a symbol replaces the row's text and never adds rows", () => {
    const page = pageFromPreset(presetFromPage(newPage("x", { rows: [newRow({ text: "и" })] })));
    const id = page.rows[0].id;
    const next = replaceSymbol(page, id, { kind: "letter", text: "м" });
    expect(next.rows).toHaveLength(1);
    expect(next.rows[0].text).toBe("м");
    expect(replaceSymbol(page, "nope", { kind: "letter", text: "м" })).toBe(page);
  });
});

describe("margins", () => {
  it("a margin narrows the row by 15 mm and alternates; no margin keeps the full width", () => {
    expect(MARGINS.map((m) => m.id)).toEqual(["off", "left", "right"]);
    expect(pageMargin(newPage())).toBe("off");
    expect(rowMaxX(newPage("x", { margin: "left" }))).toBe(rowMaxX(newPage()) - 90);
    expect(rowMaxX(newPage("x", { margin: "right" }))).toBe(rowMaxX(newPage("x", { margin: "left" })));
  });
  it("fewer copies fit on a narrower row", () => {
    const full = layoutWideLinesIntoRows(["и и"], map, undefined, true, 1).placed[0].segments[0].strokes.length;
    const narrow = layoutWideLinesIntoRows(["и и"], map, undefined, true, 1, rowMaxX(newPage("x", { margin: "left" }))).placed[0].segments[0].strokes.length;
    expect(narrow).toBeLessThan(full);
  });
  it("the margin survives a preset", () => {
    expect(pageFromPreset(presetFromPage(newPage("x", { margin: "right", rows: [newRow({ text: "и" })] }))).margin).toBe("right");
  });
});

describe("page formats", () => {
  it("A5 is the default; A4 has more rows and a wider line, the margin still takes 15 mm", () => {
    expect(PAGE_FORMATS.map((f) => f.id)).toEqual(["a5", "a4"]);
    const a5 = newPage("x");
    const a4 = newPage("x", { format: "a4" });
    expect(pageFormat(a5)).toBe("a5");
    expect(rowsPerPage(a5)).toBe(17); // narrow: all 17 ruling rows of the printed notebook
    expect(rowsPerPage(a4)).toBe(24);
    expect(rowsPerPage(newPage("x", { ruling: "wide" }))).toBe(16); // wide: the first ruling row is the top edge of the first band
    expect(rowsPerPage(newPage("x", { ruling: "wide", format: "a4" }))).toBe(23);
    expect(pageAspect(a4)).toBeCloseTo(210 / 297, 5);
    expect(rowMaxX(a4)).toBeGreaterThan(rowMaxX(a5) + 300);
    expect(rowMaxX(newPage("x", { format: "a4", margin: "left" }))).toBe(rowMaxX(a4) - 90);
  });
  it("sets pad pages to whole A4 pages", () => {
    const a = newPage("a", { format: "a4", rows: [newRow({ text: "и" })] });
    const b = newPage("b", { format: "a4", rows: [newRow({ text: "м" })] });
    const lines = setToLines(newSet("s", { pageIds: [a.id, b.id] }), new Map([[a.id, a], [b.id, b]]), map);
    expect(lines.length).toBe(rowsPerPage(a) + 1);
  });
});

describe("row options act on a single symbol and on mixed rows", () => {
  const seg = (line) => layoutWideLinesIntoRows([line], map, undefined, true, 1).placed[0].segments[0];
  it("a single letter is multiplied across the row (all) and fades (fade); «one» stays single", () => {
    expect(seg("и").strokes.length).toBe(1);
    expect(seg("и#r").strokes.length).toBeGreaterThan(5);
    const ops = seg("и#f").strokes.slice(1).map((s) => s.opacity);
    expect(ops.length).toBeGreaterThan(5);
    expect(ops[0]).toBeLessThan(1);
    expect(ops.at(-1)).toBe(0);
    expect(seg("и#1").strokes.length).toBe(1);
  });
  it("a mixed sequence repeats as a whole", () => {
    const toks = layoutWideLinesIntoRows(["и м#r"], map, undefined, true, 1).placed[0];
    expect(toks.segments[0].strokes.length).toBeGreaterThanOrEqual(6); // the word space is 2 cells (2026-10-29): fewer units fit the row than with the old step
  });
  it("dots «all» with a single sample: no copies drawn, a dot at every place across the row", () => {
    const s = seg("и#r#x");
    expect(s.strokes.length).toBe(1);
    expect(s.strokes.some((st) => st.dashed)).toBe(false);
    expect(s.startPoints.length).toBe(seg("и#r").startPoints.length);
    expect(s.startPoints.length).toBeGreaterThan(5);
  });
  it("dots «sample only» and «none» on a multiplied row", () => {
    expect(seg("и#r#o").startPoints).toHaveLength(1);
    expect(seg("и#r#c").startPoints).toHaveLength(0);
  });
  it("solid copies are not dashed, also while fading", () => {
    const st = seg("и#f#s").strokes.slice(1);
    expect(st.every((x) => !x.dashed)).toBe(true);
    expect(st[0].opacity).toBeLessThan(1);
  });
  it("what the sheet's own rule multiplies is shown as «all», the rest as «one»", () => {
    expect(multipliesByDefault("мама", map)).toBe(true);
    expect(multipliesByDefault("и и", map)).toBe(true);
    expect(multipliesByDefault("и", map)).toBe(false);
    expect(multipliesByDefault("и м", map)).toBe(false);
  });
});

describe("spaces before running text", () => {
  it("leading spaces become an indent flag on the first line only", () => {
    const rows = [newRow({ kind: "passage", text: "   мама мыла раму" })];
    const lines = pageToLines({ ...newPage("x"), rows }, map);
    expect(lines[0]).toMatch(/#1#i3$/);
    const wrapped = pageToLines({ ...newPage("x"), rows: [newRow({ kind: "passage", text: "  " + Array(40).fill("мама").join(" ") })] }, map);
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped[0]).toMatch(/#i2$/);
    expect(wrapped[1]).not.toMatch(/#i/);
  });
  it("the engine starts the row that many slant cells in", () => {
    const x0 = (line) => {
      const st = layoutWideLinesIntoRows([line], map, undefined, true, 1).placed[0].segments[0].startPoints[0];
      return st[0];
    };
    const shift = x0("и#1#i3") - x0("и#1");
    expect(shift).toBeGreaterThan(80);
    expect(Math.abs(shift - 3 * 30)).toBeLessThan(2);
  });
});

describe("extra spaces between words of running text", () => {
  const x1 = (line) => layoutWideLinesIntoRows([line], map, undefined, true, 1).placed[0].segments[0].startPoints.map((p) => p[0]);
  it("every space beyond the first adds a slant cell; the first one is the usual gap", () => {
    expect(wrapPassage("мама мыла", map, "wide")).toEqual(["мама мыла"]);
    expect(wrapPassage("мама  мыла", map, "wide")).toEqual(["мама _1 мыла"]);
    expect(wrapPassage("мама    мыла раму", map, "narrow")).toEqual(["мама _3 мыла раму"]);
    expect(wrapPassage("   мама мыла", map, "wide")).toEqual(["мама мыла"]); // leading spaces are the indent
  });
  it("the engine moves the next word right by that many cells", () => {
    const gap = (line) => { const [a, b] = x1(line); return b - a; };
    // (the plain gap itself is kept at a visible minimum, so extra cells are compared with each other)
    expect(gap("мама _3 мыла#1") - gap("мама _1 мыла#1")).toBeCloseTo(60, 0);
  });
  it("a tap on the row still finds the words, not the spacers", () => {
    expect(pickFragment("мама _2 мыла", 5, map, "wide")).toBe("мама");
  });
  it("the row's lines carry the spacers into the page", () => {
    const rows = [newRow({ kind: "passage", text: "мама   мыла" })];
    expect(pageToLines({ ...newPage("x", { ruling: "wide" }), rows }, map)[0]).toMatch(/^мама _2 мыла#1$/);
  });
});

describe("long text wraps by the grid the page is drawn with", () => {
  it("no wrapped line is wider than the row, whatever the slant frequency, ruling and margin", async () => {
    const { snapXFor } = await import("../../../handwriting/PrintPageView.jsx");
    const text = "мама мыла раму и  пошла  гулять в лес  собирать грибы и ягоды, а потом пришла домой и стала варить кашу для всей большой семьи";
    for (const ruling of ["narrow", "wide"]) for (const grid of ["regular", "dense"]) for (const margin of ["off", "left"]) {
      const page = newPage("p", { ruling, grid, margin, rows: [newRow({ kind: "passage", text })] });
      const snap = snapXFor({ narrowRows: ruling === "narrow", simpleGrid: grid, margin, format: "a5" });
      const lines = pageToLines(page, map);
      expect(lines.length).toBeGreaterThan(1);
      lines.forEach((l, i) => {
        for (const idx of [i, i + 16]) {
          const { placed } = layoutWideLinesIntoRows([l], map, (r, x, y) => snap(idx, x, y), false, ruling === "narrow" ? 0.5 : 1);
          expect(placed[0].segments[0].width, `${ruling} ${grid} ${margin} row ${idx}`).toBeLessThanOrEqual(rowMaxX(page));
        }
      });
    }
  });
});

describe("ready notebooks (kits.json): one series of 16 notebooks × 24 pages, then the digits and the blank notebooks", () => {
  const kits = JSON.parse(readFileSync("src/topics/renderers/propis2/kits.json", "utf-8")).kits;
  const series = PROPIS2_LADDER.map((id) => kits.find((k) => k.id === id));
  const kitOf = (id) => kits.find((k) => k.id === id);
  const rowsOf = (k) => k.pages.flatMap((pg) => pg.rows);
  it("the notebooks are there in order, every page fits one page and every symbol has a glyph", () => {
    expect(kits.map((k) => k.id)).toEqual([...PROPIS2_LADDER, "digits", "print-to-cursive", "print-to-cursive-2", "blank-narrow", "blank-wide", "blank-dense", "blank-square", "blank-ruled"]);
    for (const k of kits) {
      for (const pg of k.pages) {
        expect(pg.rows.length, `${k.id} ${pg.title}`).toBeLessThanOrEqual(rowsPerPage({ ...k.page, ...pg.paper }));
        for (const r of pg.rows) expect(findUnsupported(r.text, map), `${k.id} «${r.text}»`).toEqual([]);
      }
    }
  });
  it("every notebook of the series is 24 A5 pages (12 leaves, a booklet that needs no trimming), a numbered step with a description", () => {
    expect(series.every(Boolean)).toBe(true);
    for (const k of series) expect(k.pages, k.id).toHaveLength(24);
    expect(series.map((k) => k.title.match(/^(\d+)\. /)?.[1])).toEqual(series.map((_, i) => String(i + 1)));
    expect(series.every((k) => k.description?.length > 20)).toBe(true);
    expect(kitOf("digits").title).toBe("Цифры"); // not a step
    expect(ladderIndex("digits")).toBe(PROPIS2_LADDER.length);
  });
  it("the wide row holds only what stays inside the row; no capital before the capitals notebooks", () => {
    const outside = outsideRowLabels(map);
    for (const id of PROPIS2_LADDER.slice(0, 5)) {
      const k = kitOf(id);
      expect(k.pages.every((pg) => (pg.paper ?? k.page).ruling === "wide"), id).toBe(true);
      for (const r of rowsOf(k)) if (r.kind !== "element") expect([...r.text].filter((ch) => outside.has(ch)), `${id} «${r.text}»`).toEqual([]);
    }
    for (const id of PROPIS2_LADDER.slice(0, 9)) for (const r of rowsOf(kitOf(id))) if (r.kind !== "element") expect(/[А-ЯЁ]/.test(r.text), `${id} «${r.text}»`).toBe(false);
  });
  it("letters and words never run ahead of the child: only the letters learnt so far", () => {
    const learnt = ["", "", "ийшнптгк", "лмяоаюс", "еёэхжчьыъ", "", "", "руздцщ", "бвф"];
    let have = "";
    learnt.forEach((add, i) => {
      have += add;
      if (!add) return;
      const letters = new Set(rowsOf(series[i]).filter((r) => r.kind !== "element").flatMap((r) => [...r.text.replace(/\s/g, "")]));
      expect([...letters].filter((ch) => !have.includes(ch)), series[i].id).toEqual([]);
    });
  });
  it("pages are built the same way, help going down the page: the whole row traced, fading copies, start dots, then the model alone", () => {
    const shape = (pg) => pg.rows.map((r) => (r.repeat === "one" ? `one/${r.dots}` : r.repeat));
    const first = kitOf("s03-letters-i").pages[0];
    expect(first.title).toBe("и");
    expect(shape(first)).toEqual([...Array(4).fill("all"), ...Array(4).fill("fade"), ...Array(4).fill("one/all"), ...Array(4).fill("one/one")]);
    // on every letter/element page of the series the help never goes up again further down the page
    const level = { all: 0, auto: 0, fade: 1, "one/all": 2, "one/one": 3 };
    for (const k of series.slice(0, 14)) for (const pg of k.pages) {
      if (new Set(pg.rows.map((r) => r.text)).size > 1) continue; // pages of several items (words, reviews, two letters) go item by item
      const lv = shape(pg).map((x) => level[x]);
      expect(lv, `${k.id} ${pg.title}`).toEqual([...lv].sort((a, b) => a - b));
    }
    // fences are traced as one unbroken line (the engine's own rule), a fading copy would cut them into pieces
    expect(rowsOf(kitOf("s01-sticks")).filter((r) => r.text === "заборчик" && r.repeat !== "one").every((r) => r.repeat === "auto")).toBe(true);
  });
  it("a kit becomes a set of the user's own pages (open to edit) that belong to it", () => {
    const { set, pages } = kitToLibraryItems(kits[0]);
    expect(set.pageIds).toHaveLength(kits[0].pages.length);
    expect(pages.every((p) => !p.locked && p.kitId === set.id && p.ruling === "wide" && p.grid === "dense" && p.margin === "left")).toBe(true);
    expect(new Set(pages.flatMap((p) => p.rows.map((r) => r.id))).size).toBe(pages.reduce((n, p) => n + p.rows.length, 0));
    expect(pageToLines(pages[0], map)[0]).toBe("|#r#g1"); // the whole row to trace first, a stick every other slant line
  });
  it("the blank notebooks: 12 leaves (24 pages) of empty rows, a whole page each: copybook narrow / wide / frequent slants, squared, ruled", () => {
    for (const [id, grid] of [["blank-narrow", "regular"], ["blank-wide", "regular"], ["blank-dense", "dense"], ["blank-square", "square"], ["blank-ruled", "ruled"]]) {
      const k = kits.find((x) => x.id === id);
      expect(k.pages).toHaveLength(24);
      expect(taskGrid(k.page)).toBe(grid);
      for (const pg of k.pages) {
        expect(pg.rows.every((r) => r.kind === "blank" && r.text === "")).toBe(true);
        expect(pg.rows).toHaveLength(rowsPerPage(k.page));
      }
      const { set, pages } = kitToLibraryItems(k);
      expect(set.pageIds).toHaveLength(24);
      expect(pages.some((p) => p.locked)).toBe(false);
    }
  });
  it("the digits kit: squared pages, then digits in text on the copybook ruling, each page on its own paper", () => {
    const k = kits.find((x) => x.id === "digits");
    expect(k.pages).toHaveLength(24);
    const { set, pages } = kitToLibraryItems(k);
    expect(pages.slice(0, 20).every((p) => p.gridKind === "square")).toBe(true);
    expect(pages.slice(20).every((p) => p.gridKind === "propis" && p.ruling === "narrow")).toBe(true);
    const byId = new Map(pages.map((p) => [p.id, p]));
    expect(notebookSections(set, byId, map).map((x) => x.pageIds.length)).toEqual([20, 4]);
    // digits are kept as glyph labels, also before a comma or a full stop
    expect(k.pages[0].rows[0]).toMatchObject({ text: "№1", repeat: "fade" });
    expect(k.pages[21].rows.some((r) => r.text === "Мне №5 лет, а Оле №3.")).toBe(true);
  });
  it("the punctuation kit: the 24 pages of the printed workbook, the rhythm pages on the frequent slants", () => {
    const k = kits.find((x) => x.id === "punctuation");
    expect(k.pages).toHaveLength(24);
    const { pages } = kitToLibraryItems(k);
    expect(pages.map((p, i) => (p.grid === "dense" ? i + 1 : 0)).filter(Boolean)).toEqual([1, 2, 3, 8, 9, 10, 13, 14]);
    expect(k.pages[0].rows[1]).toMatchObject({ text: ".", repeat: "all", dots: "none" }); // no start dot on top of a full stop
    expect(k.pages[5].rows.slice(0, 2).map((r) => r.kind)).toEqual(["text", "blank"]); // model, then the row to copy it into
    expect(k.pages.flatMap((p) => p.rows).some((r) => r.text === "Где мяч? Вот он, Оля!")).toBe(true);
  });
});

describe("the connector to the next letter is not part of о б ю э ф в", () => {
  const strokes = (line) => layoutWideLinesIntoRows([line], map, undefined, false, 1).placed[0].segments[0].strokes.length;
  it("written alone these letters have no connector; with a letter after them they get it", () => {
    for (const L of ["о", "б", "ю", "э", "ф", "в"]) {
      expect(strokes(`${L}и`) - strokes(L), L).toBe(2); // и itself + the connector
    }
  });
  it("letters whose final hook is their own stroke keep it alone and add nothing when followed", () => {
    for (const L of ["г", "п", "т", "и", "н", "к", "л", "м", "я", "ш", "с", "х", "ж"]) { // с х ж: the same curve, but it is part of the letter
      expect(strokes(`${L}и`) - strokes(L), L).toBe(1);
    }
  });
  it("the capitals that already had a separate connector are unchanged", () => {
    for (const L of ["Г", "Р", "О", "Б", "Ю", "Э"]) expect(strokes(`${L}и`) - strokes(L), L).toBe(2);
  });

});

describe("pairs «Аа»: capital first, a gap inside the pair, a bigger one between pairs", () => {
  const xs = (line) => layoutWideLinesIntoRows([line], map, undefined, true, 0.5).placed[0].segments[0].startPoints.map((p) => p[0]);
  it("extra spaces of a sample row become slant cells", () => {
    expect(rowToLine(newRow({ text: "И  и", repeat: "one", dots: "none" }))).toBe("И _1 и#1#c");
    expect(rowToLine(newRow({ text: "И   и", repeat: "all", gap: 2 }))).toBe("И _2 и#r#g2");
  });
  it("the units of a multiplied row are told apart by the unit gap", () => {
    const plain = xs("И _1 и#r");
    const apart = xs("И _1 и#r#g2");
    expect(plain.length).toBeGreaterThan(5);
    // within a pair the same distance, the next pair starts 2 cells (30 units at the narrow scale) later each time
    expect(apart[1] - apart[0]).toBeCloseTo(plain[1] - plain[0], 0);
    expect(apart[2] - apart[1]).toBeGreaterThan(plain[2] - plain[1] + 20);
  });
  it("kit pairs: the lowercase stands as far from a wide capital as from a narrow one (the same two cells in the narrow row, `even` -> #v)", () => {
    expect(rowToLine(newRow({ text: "Г г", repeat: "fade", gap: 2, even: true }))).toBe("Г г#f#g2#v");
    const gaps = ["Ии", "Гг", "Бб", "Дд", "Жж", "Фф", "Яя", "Рр"].map(([U, l]) => {
      const st = (line) => layoutWideLinesIntoRows([line], map, undefined, false, 0.5).placed[0].segments[0].strokes;
      const nU = st(`${U}#1#c#v`).length, all = st(`${U} ${l}#1#c#v`);
      const sec = all.slice(all.length - st(`${l}#1#c#v`).length), f = samplePts(sec[0].d)[0];
      return (Math.min(bandU(sec, 0.5)[0], f[0] + f[1] * TAN25) - allU(all.slice(0, nU))) / 15;
    });
    gaps.forEach((g) => expect(g).toBeCloseTo(2, 1));
    // a pair row of a kit keeps the same gap in every copy across the row
    const kits = JSON.parse(readFileSync("src/topics/renderers/propis2/kits.json", "utf-8")).kits;
    const pairs = kits.flatMap((k) => k.pages.flatMap((pg) => pg.rows)).filter((r) => /^\p{Lu} \p{Ll}$/u.test(r.text));
    expect(pairs.length).toBeGreaterThan(40);
    expect(pairs.every((r) => r.even)).toBe(true);
  });
});

describe("a fence row", () => {
  const strokes = (line) => layoutWideLinesIntoRows([line], map, undefined, true, 0.5).placed[0].segments[0].strokes.length;
  it("is one unbroken line across the row when traced, but written once it stays one element (the child goes on alone)", () => {
    expect(strokes("заборчик")).toBeGreaterThan(5);
    expect(strokes("заборчик#1#o")).toBe(1);
  });
});

describe("fade copies", () => {
  it("the connector inside a faded copy fades with it (never stays at full opacity)", () => {
    const seg = layoutWideLinesIntoRows(["ба#f"], map, undefined, true, 0.5).placed[0].segments[0];
    const copies = seg.strokes.filter((s) => s.opacity !== undefined);
    expect(copies.length).toBeGreaterThan(3);
    expect(copies.every((s) => s.opacity >= 0 && s.opacity <= 1)).toBe(true);
    // the last copies are fully faded, connector included
    expect(copies.slice(-3).every((s) => s.opacity === 0)).toBe(true);
  });

  it("the methodology workbook: part 1 (part1, page3..7) is on the first Mazina step (paper m1; it was the WIDE ruling), part 2 (part2, page8..18) on the NARROW one, every sheet is there", () => {
    const rec = record();
    const labels = new Set([...rec.elements.map((e) => e.id), ...rec.wide.filter((g) => g.kind === "element").map((g) => g.label)]);
    const [one, two] = methodNotebooks(rec.wideSheets, labels);
    expect(one.page.gridKind).toBe("m1");
    expect(two.page.ruling).toBe("narrow");
    expect(one.pages.map((p) => p.title)).toEqual(["Лист 1", "Лист с л, м, я", "Лист с о", "Лист с а, ю, с", "Лист с е, ё, э, х, ж", "Лист с ч, ь, ы, ъ"]);
    expect(two.pages).toHaveLength(12);
    expect(two.pages.at(-1).title).toBe("Заглавные Н, Ю, К");
    // the rows are the transcribed workbook rows: nothing lost
    expect(one.pages[1].rows.map((r) => r.text)).toEqual(rec.wideSheets.page3.map((l) => l.replace(/#[dc]$/, "")));
    const { set, pages } = kitToLibraryItems(one);
    expect(pages.every((p) => p.gridKind === "m1" && taskGrid(p) === "m1" && !p.locked)).toBe(true);
  });

describe("words never touch", () => {
  const inkEnds = (line) => {
    const xs = (d) => (d.match(/-?\d+\.?\d*/g) || []).map(Number).filter((_, i) => i % 2 === 0);
    const seg = (l) => layoutWideLinesIntoRows([l + "#1"], map, undefined, false, 0.5).placed[0].segments[0];
    const [a, b] = line.split(" ");
    const first = seg(a);
    const both = seg(line);
    const aMax = Math.max(...first.strokes.flatMap((s) => xs(s.d)));
    const bMin = Math.min(...both.strokes.slice(first.strokes.length).flatMap((s) => xs(s.d)));
    return bMin - aMax;
  };
  it("a word whose first letter has its ink left of its start point (с а о д) keeps a visible gap from the word before", () => {
    for (const pair of ["любит спать", "ест спать", "мят спать", "в стол", "и дом", "тепло и", "кот отдых"]) expect(inkEnds(pair), pair).toBeGreaterThanOrEqual(12);
  });
  it("signs repeated in a row keep their measured step", () => {
    const strokes = layoutWideLinesIntoRows(["с с с"], map, undefined, true, 0.5).placed[0].segments[0].strokes;
    expect(strokes.length).toBeGreaterThan(5);
  });
});

describe("capital У joins like о", () => {
  // (У is two strokes since 2026-11-20: its first element up to the stem, and the stem with its hook — Т's first element; the connector
  // to the next letter is the stroke after them)
  const seg = (l) => layoutWideLinesIntoRows([l + "#1"], map, undefined, false, 0.5).placed[0].segments[0];
  const nums = (d) => (d.match(/-?\d+\.?\d*/g) || []).map(Number);
  const cubics = (st) => (st.d.match(/C/g) || []).length;
  const own = () => seg("У").strokes.length;
  it("the letter is whole with its hook (the hook is a stroke of the letter, not a connector); the connector is a stroke of its own", () => {
    const alone = seg("У");
    const joined = seg("Ут");
    alone.strokes.forEach((st, i) => expect(joined.strokes[i].d).toBe(st.d)); // not cut
    expect(cubics(joined.strokes[own()])).toBeLessThanOrEqual(2);
    expect(joined.strokes.length).toBe(alone.strokes.length + 1 + seg("т").strokes.length);
  });
  it("the connector leaves the LOWEST point of the stem and rises to the right", () => {
    const joined = seg("Ут");
    const body = nums(joined.strokes[own() - 1].d);
    let low = -Infinity;
    for (let i = 1; i < body.length; i += 2) low = Math.max(low, body[i]);
    const conn = nums(joined.strokes[own()].d);
    expect(conn[1]).toBeCloseTo(low, 0);
    expect(conn[conn.length - 2]).toBeGreaterThan(conn[0] + 15);
    expect(conn[conn.length - 1]).toBeLessThan(conn[1] - 10);
  });
  it("arrives at the same grid point as the exit of Ч (У starts like Ч): the end of every connector of this kind", () => {
    const endOf = (st) => { const n = nums(st.d); return [n[n.length - 2], n[n.length - 1]]; };
    const u = seg("Ут");
    const ch = seg("Чт");
    const uEnd = endOf(u.strokes[own()]);
    const chExit = endOf(ch.strokes[ch.strokes.length - 1 - seg("т").strokes.length]); // the last stroke of Ч itself is its exit
    expect(uEnd[0]).toBeCloseTo(chExit[0], 0);
    expect(uEnd[1]).toBeCloseTo(chExit[1], 0);
  });
});
});

describe("running text writes a repeated word in full", () => {
  it("a word that occurs twice in a once-written row is not a dashed copy", () => {
    const { placed } = layoutWideLinesIntoRows(["я не но я#1", "я я"], map, undefined, true, 0.5);
    const dashedIn = (r) => placed[r].segments.flatMap((s) => s.strokes).filter((st) => st.dashed).length;
    expect(dashedIn(0)).toBe(0);
    expect(dashedIn(1)).toBeGreaterThan(0); // a sample row keeps its copies
  });
});

describe("layout cache (typing in one row lays out only that row)", () => {
  it("a page laid out with the cached rows is exactly the page laid out from scratch, on every grid; snapXFor is stable", async () => {
    const { snapXFor } = await import("../../../handwriting/PrintPageView.jsx");
    const lines = ["мама мыла раму", "", "Жора#d", "№2№+№3№=№5", "и и и", "жуки#f", "уж#1#i2"];
    for (const args of [{ narrowRows: true, simpleGrid: "dense", narrow17: true }, { narrowRows: true, simpleGrid: "regular", narrow17: true }, { narrowRows: false, simpleGrid: "dense" }, { narrowRows: true, simpleGrid: "square", narrow17: true }]) {
      const snap = snapXFor(args);
      expect(snapXFor({ ...args })).toBe(snap);
      const scale = args.narrowRows ? 0.5 : 1;
      const fresh = layoutWideLinesIntoRows(lines, map, Object.assign((r, x, y) => snap(r, x, y), snap.cell ? { cell: snap.cell } : {}, snap.hidden ? { hidden: true } : {}, snap.drawn ? { drawn: true } : {}), true, scale);
      const cached = layoutWideLinesIntoRows(lines, map, snap, true, scale);
      const again = layoutWideLinesIntoRows(lines, map, snap, true, scale);
      expect(JSON.parse(JSON.stringify(cached))).toEqual(JSON.parse(JSON.stringify(fresh)));
      expect(again.placed[2]).toBe(cached.placed[2]); // the same row object: not laid out again
    }
  });
});

// the narrow row (between the middle dashed line and the baseline) of a laid-out row: the rightmost / leftmost reach of its ink along the slant, in units of `x + tan25°·y`
const TAN25 = Math.tan((25 * Math.PI) / 180);
const samplePts = (d) => {
  const t = String(d).match(/[MCL]|-?\d*\.?\d+/g) ?? []; const out = []; let i = 0, p = null;
  while (i < t.length) {
    const c = t[i++];
    if (c === "M" || c === "L") { p = [Number(t[i++]), Number(t[i++])]; out.push(p); }
    else if (c === "C") { const a = [Number(t[i++]), Number(t[i++])], b = [Number(t[i++]), Number(t[i++])], e = [Number(t[i++]), Number(t[i++])]; for (let k = 1; k <= 30; k += 1) { const u = k / 30, m = 1 - u; out.push([m * m * m * p[0] + 3 * m * m * u * a[0] + 3 * m * u * u * b[0] + u * u * u * e[0], m * m * m * p[1] + 3 * m * m * u * a[1] + 3 * m * u * u * b[1] + u * u * u * e[1]]); } p = e; }
  }
  return out;
};
const bandU = (strokes, scale) => { const u = strokes.flatMap((st) => samplePts(st.d)).filter((q) => q[1] >= 64 - 24 * scale - 1e-6 && q[1] <= 64 + 1e-6).map((q) => q[0] + q[1] * TAN25); return [Math.min(...u), Math.max(...u)]; };
const allU = (strokes) => { const u = strokes.flatMap((st) => samplePts(st.d)).map((q) => q[0] + q[1] * TAN25); return Math.max(...u); }; // the rightmost point of the whole ink, along the slant

describe("a sample multiplied across the row", () => {
  it("two letters typed with a space stand TWO CELLS apart: from the rightmost point of the first to the leftmost of the second (the word space, 2026-10-29): the same for every letter, never a step smaller than the letter", () => {
    const off = [];
    for (const l of "абвгдеёжзийклмнопрстуфхцчшщъыьэюяАБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЭЮЯ") {
      if (!map.has(l)) continue;
      const n = layoutWideLinesIntoRows([`${l}#1`], map, undefined, false, 0.5).placed[0].segments[0].strokes.length;
      const two = layoutWideLinesIntoRows([`${l} ${l}#1`], map, undefined, false, 0.5).placed[0].segments[0].strokes;
      const second = two.slice(n), f = samplePts(second[0].d)[0];
      const gap = (Math.min(bandU(second, 0.5)[0], f[0] + f[1] * TAN25) - allU(two.slice(0, n))) / 15; // the left edge: the start of the letter or its ink in the row, whichever is further left
      if (Math.abs(gap - 2) > 0.06) off.push(`${l} ${gap.toFixed(2)}`);
    }
    expect(off).toEqual([]);
  });
});

describe("digits and signs (captured 2026-10-06)", () => {
  it("are glyphs of their own (№-labels), never joined, never reported as unsupported, and do not clash with elements 5-8", () => {
    expect(findUnsupported("№1№5 №+ №= №- №< №> №0", map)).toEqual([]);
    expect(map.get("5").kind).toBe("element"); // the methodology element keeps its name
    expect(map.get("№5").kind).toBe("digit");
    // as tall as a capital letter: on the wide ruling they leave the band like capitals do
    expect(findOutsideRow("№1 №5", map)).toEqual(["№1", "№5"]);
    expect(findOutsideRow("мама", map)).toEqual([]);
    const { placed } = layoutWideLinesIntoRows(["№2 №+ №3 №= №5#1"], map, undefined, true, 0.5);
    expect(placed[0].segments[0].strokes.length).toBeGreaterThan(5);
  });

  it("stand on the slant grid like the letters: every start dot (but the bar of 7) on a line, also the digits inside a number; minus at the height of the bar of plus", () => {
    const TAN = Math.tan((25 * Math.PI) / 180);
    const CELL = 30;
    const snap = (_r, x, y) => CELL * Math.round((x + y * TAN) / CELL) - y * TAN;
    const offGrid = (d) => { const [x, y] = d.match(/-?\d*\.?\d+/g).map(Number); const u = (x + y * TAN) / CELL; return Math.abs(u - Math.round(u)); };
    const strokes = layoutWideLinesIntoRows(["№1№4 №2№5 №6№9 №+ №= №0№8#1"], map, snap).placed[0].segments.flatMap((s) => s.strokes);
    expect(strokes.length).toBe(14);
    for (const s of strokes) expect(offGrid(s.d)).toBeLessThan(0.01);
    const yOf = (label) => map.get(label).strokes.map((s) => s.d.match(/-?\d*\.?\d+/g).map(Number)[1]);
    expect(yOf("№-")[0]).toBeCloseTo(yOf("№+")[0], 1);
  });

  it("on squared paper: one digit per cell, a cell tall, against the right side of the cell; a number in neighbouring cells, the next token one cell further", () => {
    const S = 30; // 5 mm
    const snap = Object.assign((_r, x) => x, { cell: { size: S, origin: () => 0 } });
    const seg = layoutWideLinesIntoRows(["№2№5 №3#1"], map, snap, false, 0.5).placed[0].segments[0];
    const boxes = seg.strokes.map((s) => { const v = s.d.match(/-?\d*\.?\d+/g).map(Number); const xs = v.filter((_, i) => i % 2 === 0), ys = v.filter((_, i) => i % 2); return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]; });
    // 2, 5, 3: one stroke 2, two strokes 5, one stroke 3
    const glyphs = [[boxes[0]], [boxes[1], boxes[2]], [boxes[3]]].map((bs) => [Math.min(...bs.map((b) => b[0])), Math.max(...bs.map((b) => b[1])), Math.min(...bs.map((b) => b[2])), Math.max(...bs.map((b) => b[3]))]);
    const cells = glyphs.map(([x0, x1]) => Math.floor((x0 + x1) / 2 / S));
    expect(cells[1] - cells[0]).toBe(1); // «25»: neighbouring cells
    expect(cells[2] - cells[1]).toBe(2); // «3»: one cell skipped
    for (const [x0, x1, y0, y1] of glyphs) {
      const c = Math.floor((x0 + x1) / 2 / S);
      expect(x0).toBeGreaterThanOrEqual(c * S); // inside its cell
      expect(x1).toBeCloseTo((c + 1) * S, 0); // and touching its RIGHT side
      expect(y1 - y0).toBeGreaterThan(0.9 * S); expect(y1 - y0).toBeLessThan(1.05 * S); // a cell tall
    }
    // every digit: inside its cell, touching the right side
    const all = layoutWideLinesIntoRows(["№1 №2 №3 №4 №5 №6 №7 №8 №9 №0#1"], map, snap, false, 0.5).placed[0].segments[0].strokes;
    const byCell = new Map();
    for (const st of all) {
      const v = st.d.match(/-?\d*\.?\d+/g).map(Number); const xs = v.filter((_, i) => i % 2 === 0);
      const c = Math.floor((Math.min(...xs) + Math.max(...xs)) / 2 / S);
      const [lo, hi] = byCell.get(c) ?? [Infinity, -Infinity];
      byCell.set(c, [Math.min(lo, ...xs), Math.max(hi, ...xs)]);
    }
    expect(byCell.size).toBe(10);
    for (const [c, [lo, hi]] of byCell) { expect(lo).toBeGreaterThanOrEqual(c * S); expect(hi).toBeCloseTo((c + 1) * S, 0); }
    // a sign stands in the middle between the ink of its digits; the minus is as long as the bar of the plus
    const xsOf = (st) => st.d.match(/-?\d*\.?\d+/g).map(Number).filter((_, i) => i % 2 === 0);
    const sum = layoutWideLinesIntoRows(["№2№+№3#1"], map, snap, false, 0.5).placed[0].segments[0].strokes.map(xsOf); // 2 | bar, upright | 3
    const gapL = Math.min(...sum[1], ...sum[2]) - Math.max(...sum[0]);
    const gapR = Math.min(...sum[3]) - Math.max(...sum[1], ...sum[2]);
    expect(Math.abs(gapL - gapR)).toBeLessThan(0.5);
    const minus = layoutWideLinesIntoRows(["№-#1"], map, snap, false, 0.5).placed[0].segments[0].strokes.map(xsOf)[0];
    expect(Math.max(...minus) - Math.min(...minus)).toBeCloseTo(Math.max(...sum[1]) - Math.min(...sum[1]), 1);
  });

  it("on squared paper the letters keep the copybook's proportions: a lowercase letter 3/4 of a cell, a capital 1.5 cells, a tail 3/4; words placed freely", () => {
    const S = 30;
    const snap = Object.assign((_r, x) => x, { cell: { size: S, origin: () => 0, scale: (0.75 * S) / 48 } });
    const BASE = 64; // the row's baseline, row-local
    const seg = (line) => layoutWideLinesIntoRows([line], map, snap, false).placed[0].segments[0];
    const ys = (sg) => sg.strokes.flatMap((st) => st.d.match(/-?\d*\.?\d+/g).map(Number).filter((_, i) => i % 2));
    const xs = (sg) => sg.strokes.flatMap((st) => st.d.match(/-?\d*\.?\d+/g).map(Number).filter((_, i) => i % 2 === 0));
    expect(BASE - Math.min(...ys(seg("мама#1")))).toBeCloseTo(0.75 * S, -0.5);
    expect(BASE - Math.min(...ys(seg("Б#1")))).toBeCloseTo(1.5 * S, -0.5);
    expect(Math.max(...ys(seg("р#1"))) - BASE).toBeCloseTo(0.75 * S, -0.5);
    // words are placed freely (no grid line), with the copybook's gap between them
    const two = seg("мама мама#1");
    expect(two.startPoints.length).toBe(2);
    expect(two.startPoints[1][0] - Math.max(...xs(seg("мама#1")))).toBeGreaterThan(0);
  });

  it("on squared paper a word is the copybook's word, only smaller: the letters snap to an undrawn slant grid of their own cell (joins of э ж о as on the copybook)", async () => {
    const { snapXFor } = await import("../../../handwriting/PrintPageView.jsx");
    const xs = (sg) => sg.strokes.flatMap((st) => st.d.match(/-?\d*\.?\d+/g).map(Number).filter((_, i) => i % 2 === 0));
    const width = (snap, w) => { const sg = layoutWideLinesIntoRows([w + "#1"], map, snap, false, 0.5).placed[0].segments[0]; return Math.max(...xs(sg)) - Math.min(...xs(sg)); };
    const slant = snapXFor({ narrowRows: true, simpleGrid: "dense", narrow17: true });
    const square = snapXFor({ narrowRows: true, simpleGrid: "square", narrow17: true });
    for (const w of ["этаж", "эхо", "жуки", "мама", "Жора"]) expect(width(square, w) / width(slant, w)).toBeCloseTo(square.cell.scale / 0.5, 2);
  });

  it("squared paper has its own rows: a writing cell and an empty one (10 mm), and the editor finds them", () => {
    const sq = { ...newPage("x"), gridKind: "square" };
    expect(rowsPerPage(sq)).toBe(20);
    expect(rowsPerPage({ ...sq, format: "a4" })).toBe(29);
    expect(rowAtSvgY(55, "a5", true, true)).toBe(0); // the writing cell of row 0: 5-10 mm (30-60 units)
    expect(rowAtSvgY(115, "a5", true, true)).toBe(1);
    expect(rowAtSvgY(-5, "a5", true, true)).toBe(-1);
  });
});

describe("a fence fills the row up to the page's edge: that is not an overflow", () => {
  it("a lone fence element is not flagged on a page with margins or on A4", () => {
    for (const patch of [{ margin: "left" }, { margin: "right" }, { format: "a4", margin: "left" }]) {
      for (const ruling of ["narrow", "wide"]) {
        const page = newPage("t", { ruling, ...patch, rows: [oldRow({ text: "заборчик" }), oldRow({ text: "22_zaborchik_peremennyy" })] });
        const a = analyzePage(page, map);
        expect(a.rows.map((r) => r.overflow), JSON.stringify([patch, ruling])).toEqual([false, false]);
      }
    }
  });
});

describe("ruled paper: the school ruled notebook (owner, 2026-10-14)", () => {
  it("its own rows: 24 lines every 8 mm on an A5 page, rows at the narrow size; one paper whatever the ruling says", () => {
    const ruled = { gridKind: "ruled", ruling: "narrow", format: "a5" };
    expect(rowsPerPage(ruled)).toBe(24);
    expect(rowsPerPage({ ...ruled, ruling: "wide" })).toBe(24);
    expect(pageRuling({ ...ruled, ruling: "wide" })).toBe("narrow");
    expect(paperKey(ruled)).toBe(paperKey({ ...ruled, ruling: "wide" }));
  });
});

describe("row settings over the next rows (owner, 2026-10-24)", () => {
  const r = (text, patch = {}) => newRow({ kind: "text", text, ...patch });
  it("the rows below set as the row was, down to the first row set otherwise; blank and running-text rows passed over", () => {
    const rows = [r("и"), r("и"), newRow({ kind: "blank", text: "" }), r("мама мыла", { kind: "passage" }), r("и"), r("и", { repeat: "one" }), r("и")];
    expect(followingSameRows(rows, 0, "repeat", "all", map)).toEqual([rows[1].id, rows[4].id]);
    expect(followingSameRows(rows, 0, "dots", "all", map)).toEqual([rows[1].id, rows[4].id, rows[5].id, rows[6].id]);
    expect(followingSameRows(rows, 6, "repeat", "all", map)).toEqual([]);
  });
  it("«Повтор бледной линией» is a setting of its own; the engine's own rule is resolved", () => {
    expect(rowSetting(r("и", { copies: "solid" }), "repeat", map)).toBe("all-solid");
    expect(rowSetting(r("и"), "repeat", map)).toBe("all");
    expect(mixedRowSettings([r("и"), r("и", { copies: "solid" })], map)).toEqual({ repeat: true });
    expect(mixedRowSettings([r("и"), newRow({ kind: "blank", text: "" })], map)).toEqual({});
  });
  it("a row made by a tap below the last one takes the options of the last row with something on it", () => {
    const page = newPage("x", { rows: [r("и", { repeat: "fade", dots: "one" })] });
    const { page: next, rowId } = selectRowAt(page, map, 5);
    const made = next.rows.find((x) => x.id === rowId);
    expect([made.repeat, made.dots]).toEqual(["fade", "one"]);
  });
});

// The Bulgarian paper's own middle dash (owner, 2026-10-25): off by default, apart from the copybook's `midDash`.
describe("pageMidDash", () => {
  it("copybook: on unless turned off; Bulgarian: off unless turned on", async () => {
    const { pageMidDash, paperKey } = await import("./model.js");
    expect(pageMidDash({ gridKind: "propis" })).toBe(true);
    expect(pageMidDash({ gridKind: "propis", midDash: false })).toBe(false);
    expect(pageMidDash({ gridKind: "bg", midDash: true })).toBe(false);
    expect(pageMidDash({ gridKind: "bg", bgDash: true })).toBe(true);
    expect(paperKey({ gridKind: "bg", bgDash: true })).not.toBe(paperKey({ gridKind: "bg" }));
  });
});

describe("the word space on a paper with no drawn lines (2026-10-30)", () => {
  it("a word stood by the two-cell rule keeps its letters joined: it is the same word as at the start of the row, only moved", () => {
    const snap = Object.assign((_r, x, y) => Math.round((x + y * TAN25) / 30) * 30 - y * TAN25, {}); // the hidden lattice, no drawn lines
    const strokes = (line) => layoutWideLinesIntoRows([line], map, snap, false, 1).placed[0].segments[0].strokes.map((st) => st.d);
    const nums = (d) => d.match(/-?\d*\.?\d+/g).map(Number);
    for (const [first, word] of [["а", "помогал"], ["мы", "по"], ["с", "путешествие"], ["я", "мальчик"], ["В", "ч"]]) {
      const alone = strokes(word), after = strokes(`${first} ${word}`).slice(-alone.length);
      expect(after.length).toBe(alone.length);
      // every point of every stroke is moved by the SAME amount: the letters stand on one lattice, the joins are as laid out at the start of a row
      const dx = nums(after[0])[0] - nums(alone[0])[0];
      alone.forEach((d, i) => nums(d).forEach((v, k) => { if (k % 2 === 0) expect(nums(after[i])[k] - v, `${word} stroke ${i}`).toBeCloseTo(dx, 1); }));
    }
  });
});


describe("«Писать» after the last row of a full page (2026-10-29)", () => {
  it("the blank row added after the last row does not start a sheet of its own", () => {
    const rpp = rowsPerPage(newPage("p"));
    // enough rows for the last one to stand on the last line of the sheet (2 * rows - 1 = rpp): its blank row would be the first of the next sheet
    const full = Array.from({ length: (rpp + 1) / 2 }, () => newRow({ text: "мама" }));
    expect(full.length * 2 - 1).toBe(rpp);
    const p1 = newPage("p1", { writeAfter: true, rows: full });
    const p2 = newPage("p2", { writeAfter: true, rows: [newRow({ text: "папа" })] });
    const set = newSet("s", { pageIds: [p1.id, p2.id] });
    const byId = new Map([[p1.id, p1], [p2.id, p2]]);
    // the editor shows the first page whole and then the second one: two sheets, not a blank one between them
    expect(notebookSections(set, byId, map)[0].pages).toBe(2);
    const lines = setToLines(set, byId, map);
    expect(lines[rpp]).toMatch(/папа/); // the second page starts right after the first sheet
    expect(lines.slice(0, rpp).filter(Boolean).length).toBe(full.length);
  });
});

describe("«Подсветка» of the narrow rows (owner, 2026-11-01)", () => {
  it("a tint on the copybook paper with the narrow ruling only; `true` (the first version) is grey", () => {
    expect(pageBandFill(newPage("p", { bandFill: "grey" }))).toBe("#e9ebef");
    expect(pageBandFill(newPage("p", { bandFill: true }))).toBe("#e9ebef");
    expect(bandFillId(newPage("p", { bandFill: true }))).toBe("grey");
    expect(pageBandFill(newPage("p", { bandFill: "pink" }))).toBe("#fbe2ea");
    expect(pageBandFill(newPage("p"))).toBe(null);
    expect(pageBandFill(newPage("p", { bandFill: "nope" }))).toBe(null);
    expect(pageBandFill(newPage("p", { bandFill: "grey", ruling: "wide" }))).toBe(null);
    expect(pageBandFill(newPage("p", { bandFill: "grey", gridKind: "square" }))).toBe(null);
  });
  it("on the Bulgarian paper too, whatever ruling the page keeps (2026-11-02: it was unavailable there)", () => {
    expect(pageBandFill(newPage("p", { bandFill: "green", gridKind: "bg" }))).toBe("#e1f1de");
    expect(pageBandFill(newPage("p", { bandFill: "green", gridKind: "bg", ruling: "wide" }))).toBe("#e1f1de");
    expect(pageBandFill(newPage("p", { gridKind: "bg" }))).toBe(null);
    const a = newPage("a", { gridKind: "bg" }), b = newPage("b", { gridKind: "bg", bandFill: "grey" });
    const set = { ...newSet("t"), pageIds: [a.id, b.id] };
    const byId = new Map([[a.id, a], [b.id, b]]);
    expect(mixedSettings(set, byId).bandFill).toBe(true);
    expect(othersDiffer(set, byId, b.id, "bandFill", "grey")).toBe(true);
  });
  it("is part of the paper (a run of the notebook), is offered for the other pages and shows the «differs» dot", () => {
    const a = newPage("a"), b = newPage("b", { bandFill: "grey" });
    expect(paperKey(a)).not.toBe(paperKey(b));
    expect(paperKey(b)).not.toBe(paperKey({ ...b, bandFill: "green" }));
    const set = { ...newSet("t"), pageIds: [a.id, b.id] };
    const byId = new Map([[a.id, a], [b.id, b]]);
    expect(mixedSettings(set, byId).bandFill).toBe(true);
    expect(othersDiffer(set, byId, b.id, "bandFill", "grey")).toBe(true);
    expect(othersDiffer(set, byId, a.id, "bandFill", "grey")).toBe(false); // the other page has it already
    expect(othersDiffer(set, byId, a.id, "bandFill", "green")).toBe(true);
  });
});

describe("a join into е ё о ends on the start of the letter (owner, 2026-11-21: «соединение не протыкает е»)", () => {
  const strokesOf = (w) => layoutWideLinesIntoRows([w], map, undefined, false).placed[0].segments.flatMap((s) => s.strokes ?? []).filter((s) => !s.hidden);
  const ends = (d) => { const n = d.match(/-?\d*\.?\d+(?:e-?\d+)?/g).map(Number); return [n.slice(0, 2), n.slice(-2)]; };
  it.each(["ве", "ие", "ье", "ъе", "зе", "Се", "Хе", "вё", "во", "уо", "До"])("%s: the pen lifts exactly where the next letter starts", (w) => {
    const st = strokesOf(w);
    const lifts = st.map((s, i) => [s, i]).filter(([s, i]) => i > 0 && !s.continuous).map(([s, i]) => Math.hypot(ends(st[i - 1].d)[1][0] - ends(s.d)[0][0], ends(st[i - 1].d)[1][1] - ends(s.d)[0][1]));
    expect(Math.min(...lifts)).toBeLessThan(0.01);
  });
  it("a deck built before (no `joinOntoStart` on its glyphs) keeps its joins", () => {
    const old = buildGlyphMap({ ...record(), wide: record().wide.map(({ joinOntoStart, ...g }) => g) });
    const st = layoutWideLinesIntoRows(["ве"], old, undefined, false).placed[0].segments.flatMap((s) => s.strokes ?? []);
    expect(Math.hypot(ends(st[1].d)[1][0] - ends(st[2].d)[0][0], ends(st[1].d)[1][1] - ends(st[2].d)[0][1])).toBeGreaterThan(3);
  });
});
