// `propis2`: the one text field of the constructor. It holds the rows of the page from a chosen row to the end, one row
// per line (Enter = a new row on the sheet). Typing in it rewrites exactly that tail of the page; the rows above are not
// touched. This module is the pure part: rows -> field text, field text -> rows.
import { inheritedRowParams, newRow } from "./model.js";

const isEmptyRow = (r) => r.kind === "blank" || (r.kind !== "passage" && !String(r.text ?? "").trim());

// Rows shown in the field: from `startIndex` on, trailing empty rows left out (`keepEmpty`: kept, the whole page as it is: the full-page
// editor on wide screens shows an empty line for every row, so any row of the sheet has a line to put the caret on).
export function fieldFromRows(rows, startIndex, keepEmpty = false) {
  const tail = rows.slice(Math.max(0, startIndex));
  let end = tail.length;
  while (!keepEmpty && end > 0 && isEmptyRow(tail[end - 1])) end -= 1;
  return tail.slice(0, end).map((r) => (r.kind === "blank" ? "" : String(r.text ?? "").replace(/\s*\n\s*/g, " "))).join("\n");
}

// What one line of the field is on the sheet: empty -> a blank writing row; ANY space (leading too: spaces before the text
// move it to the right, so a word can stand mid-row; a trailing one: the adult is going on to the next word) -> running text,
// wrapped over the rows; otherwise a sample row. `asText` (true / false) is the adult's own choice for the row.
export function inferRowKind(line, glyphMap, page, asText) {
  void glyphMap; void page;
  const t = String(line ?? "");
  if (!t.trim()) return "blank";
  if (asText === true) return "passage";
  if (asText === false) return "text";
  return /\s/.test(t) ? "passage" : "text";
}

const paramsOf = inheritedRowParams;

// Rewrites the tail of the page that starts at row `startId` (null = after the last row with content) from the field's
// text. A line keeps the row that stood at its place (its id and options); a new line gets the options of the row above it;
// rows past the last line are removed.
export function rowsFromField({ rows, startId, value, glyphMap, page }) {
  const lines = String(value ?? "").split(/\r?\n/);
  let startIndex = startId ? rows.findIndex((r) => r.id === startId) : -1;
  if (startIndex < 0) {
    startIndex = rows.length;
    while (startIndex > 0 && isEmptyRow(rows[startIndex - 1])) startIndex -= 1;
  }
  if (!startId && lines.length === 1 && !lines[0].trim()) return { rows, firstId: null };
  const head = rows.slice(0, startIndex);
  const tail = rows.slice(startIndex);
  let prev = head[head.length - 1] ?? null;
  // Lines are matched to the rows that stood there by what did not change: the unchanged lines at the start and at the end
  // keep their rows (and so their options), only the changed stretch in between is rewritten by place. So pressing Enter in
  // the middle of a row, or deleting a line, does not push the rows below out of step with their own options.
  const oldText = tail.map((r) => (r.kind === "blank" ? "" : String(r.text ?? "").replace(/\s*\n\s*/g, " ")));
  let pre = 0;
  while (pre < lines.length && pre < tail.length && lines[pre] === oldText[pre]) pre += 1;
  let suf = 0;
  while (suf < lines.length - pre && suf < tail.length - pre && lines[lines.length - 1 - suf] === oldText[tail.length - 1 - suf]) suf += 1;
  const build = (line, old) => {
    const kind = inferRowKind(line, glyphMap, page, old?.asText);
    const keepKind = old?.kind === "element" && kind === "text" ? "element" : kind;
    const row = old ? { ...old, kind: keepKind, text: line } : { ...newRow({ kind: keepKind, text: line }), ...(prev ? paramsOf(prev) : {}) };
    if (kind === "blank") row.text = "";
    return row;
  };
  const next = [];
  for (let i = 0; i < pre; i += 1) { next.push(tail[i]); prev = tail[i]; }
  for (let i = pre; i < lines.length - suf; i += 1) { const row = build(lines[i], i < tail.length - suf ? tail[i] : undefined); next.push(row); prev = row; }
  for (let j = suf; j > 0; j -= 1) next.push(tail[tail.length - j]);
  return { rows: [...head, ...next], firstId: next[0]?.id ?? null };
}

// Which row of the page the caret is on, given the field's text, the caret offset and the row the field starts at.
export function rowIdAtCaret(rows, startId, value, caret) {
  const start = Math.max(0, startId ? rows.findIndex((r) => r.id === startId) : rows.length);
  const line = String(value ?? "").slice(0, caret).split("\n").length - 1;
  return rows[start + line]?.id ?? null;
}

// Text pasted into the field (Ctrl+V, the «Вставить» button), from a document, a web page, a messenger: what it carries that
// the copybook has no use for is taken out, so the paste lands as rows the way typed text does. Line breaks of any kind -> Enter;
// tabs and the wide / non-breaking spaces -> a space; soft hyphens and zero-width marks dropped (unseen, they'd break a word into
// «нет начертания»); «…» -> «...» (the hand has the dot); the typographic hyphens -> «-» (a carried-over word «ра-», «кое-что»); a line's indent and trailing spaces dropped (a leading space moves the
// text right on its row, a trailing one makes a word running text), runs of spaces -> one; blank lines between paragraphs kept
// as ONE empty row, none at the start or the end. `singleLine`: a closed page edits one row, the lines are joined by a space.
// Letters with no shape in the hand (quotes, dashes, Latin) are kept: a red box stands in their place on the sheet, the adult decides.
// Hard line breaks inside a sentence (a PDF) are kept too: the adult joins the lines or keeps them.
export function cleanPastedText(text, { singleLine = false } = {}) {
  const lines = String(text ?? "")
    .replace(/\r\n?|[\u2028\u2029\v\f\u0085]/g, "\n")
    .replace(/[\u00AD\u200B-\u200D\u2060\uFEFF]/g, "")
    .replace(/[\t\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]/g, " ")
    .replace(/\u2026/g, "...")
    .replace(/[\u2010\u2011]/g, "-")
    .normalize("NFC")
    .split("\n")
    .map((l) => l.replace(/ {2,}/g, " ").trim());
  if (singleLine) return lines.filter(Boolean).join(" ");
  const out = [];
  for (const l of lines) if (l || (out.length && out[out.length - 1])) out.push(l);
  while (out.length && !out[out.length - 1]) out.pop();
  return out.join("\n");
}

// Puts `token` (an element's id) into the field AT THE CARET, as a word of its own: spaces are added where it touches other
// text, none at the end of the line (a trailing space would turn the row into running text). Returns the new text and the caret.
export function insertToken(value, caret, token) {
  const text = String(value ?? "");
  const at = Math.max(0, Math.min(text.length, caret));
  const left = text.slice(0, at);
  const right = text.slice(at);
  const spaceBefore = left && !/[\s]$/.test(left) ? " " : "";
  const spaceAfter = right && !/^[\s]/.test(right) ? " " : "";
  const before = left + spaceBefore + token;
  return { value: before + spaceAfter + right, caret: before.length + spaceAfter.length };
}

// The field shows an element by a short code in curly braces, {э1}, so the adult sees it is a symbol from the list, not a
// typed letter; the rows keep the real id (what the engine reads, e.g. «5» or «01_pryamaya_liniya»), the code is only a
// layer of display. `codes` is a Map id -> code. `bracesIn` wraps whole-word ids, `bracesOut` turns {code} (or a hand-typed
// {id}) back into the id.
export function bracesIn(text, codes) {
  const ids = [...(codes?.keys() ?? [])].filter(Boolean).sort((a, b) => b.length - a.length);
  const wrapped = ids.length
    ? String(text ?? "").replace(new RegExp(`(^|\\s)(${ids.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?=\\s|$)`, "g"), (_m, pre, id) => `${pre}{${codes.get(id)}}`)
    : String(text ?? "");
  return digitsIn(wrapped);
}
export function bracesOut(text, codes) {
  const byCode = new Map([...(codes ?? [])].map(([id, code]) => [code, id]));
  // digits first: a braced element ({э1}) is not a bare word, so only what was typed as a digit becomes one
  return digitsOut(String(text ?? "")).replace(/\{([^{}\s]+)\}/g, (_m, inner) => byCode.get(inner) ?? inner);
}

// Digits and signs: the field holds ordinary characters (what the keyboard types), the rows hold glyph labels «№5», «№+»
// (see glyphOverrides.js). A word made only of digits and + - = < > is a number / a sum; a lone 5 6 7 8 typed bare is the digit
// (the ELEMENTS with those names are the ones shown in braces, {э1}...). Words with letters are never touched ("п+и", "кое-что").
// A lone - – — between words is the DASH (the «–» glyph, «мама – папа»), unless a number stands next to it: then it is the
// minus («5 - 3», «- 2»). A hyphen typed alone becomes «–», so the row keeps the dash; «—» stays as typed (an alias of «–»).
const MATH_WORD = /^[0-9+\-=<>−–]+$/;
const DASH_WORD = /^[-–—]$/;
// A number with a mark against it («7,» «10.» «(5)» «12:30» «2+3=5.»), or with an ending after a hyphen («7-й», «10-річний»): its digits are
// digits too. They stayed bare before 2026-12-23: 5 6 7 8 came out as the ELEMENTS of those names, the other digits as red boxes. In
// such a word the hyphen before letters stays the hyphen of the letters. Words with letters in any other place are still not touched.
const MARKS = ".,!?:;()«»„“”\"…%/";
const NUMBER_AND_MARKS = new RegExp(`^[${MARKS}]*[0-9][0-9+\\-=<>−–${MARKS}]*$`);
const NUMBER_ENDING = new RegExp(`^([${MARKS}]*[0-9]+)([-‑]\\p{L}[\\p{L}’'ʼ]*[${MARKS}]*)$`, "u");
const labelled = (w) => [...w].map((c) => (/[0-9+\-=<>−–]/.test(c) ? `№${SIGN[c] ?? c}` : c)).join("");
export function numberWordOut(w) {
  if (NUMBER_AND_MARKS.test(w)) return labelled(w);
  const m = NUMBER_ENDING.exec(w);
  return m ? labelled(m[1]) + m[2] : w;
}
const NUMBER_WORD = /^[0-9+\-=<>−–]*[0-9][0-9+\-=<>−–]*$/;
const SIGN = { "−": "-", "–": "-" };
export function digitsOut(text) {
  const parts = String(text ?? "").split(/(\s+)/);
  const near = (i, step) => { for (let j = i + step; j >= 0 && j < parts.length; j += step) if (parts[j]) return parts[j]; return ""; };
  return parts.map((w, i) => {
    if (i % 2 === 1 || !w) return w;
    if (DASH_WORD.test(w) && !NUMBER_WORD.test(near(i, -2)) && !NUMBER_WORD.test(near(i, 2))) return w === "—" ? w : "–";
    return MATH_WORD.test(w) ? [...w].map((c) => `№${SIGN[c] ?? c}`).join("") : numberWordOut(w);
  }).join("");
}
export function digitsIn(text) {
  return String(text ?? "").replace(/№(?=[0-9+\-=<>])/g, "");
}

// Is the caret at the very start of a line of the field text (offset 0 of its row)? The printed letter of a row can be put only there.
export const caretAtLineStart = (value, caret) => {
  const pos = Math.max(0, Math.min(String(value ?? "").length, caret ?? 0));
  return pos === 0 || String(value)[pos - 1] === "\n";
};

// ...or at the very end of a line (just before a newline or the end of the text)? An empty line is both its start and its end.
export const caretAtLineEnd = (value, caret) => {
  const text = String(value ?? "");
  const pos = Math.max(0, Math.min(text.length, caret ?? 0));
  return pos === text.length || text[pos] === "\n";
};
