import { getPathEndpoints, transformPathD, samplePath, findClosestApproach, getMidpointTangent, toCubicPathD, stretchKeepSlantPathD, shiftPathEndXD } from "./pathGeometry.js";
import { mapRowInk, scriptKey, scriptPointMap } from "./scriptGeometry.js";
import { handGlyph, handRuns } from "./handWords.js";
import { letterMoves, letterPieces, ownStrokes, splitIntoParts } from "./letterParts.js";
import { americanCapitalShift, americanJoin, americanMarkFollowsWord } from "./americanJoins.js";
import {
  GUIDE_LINES, NATIVE_L2, NATIVE_L3, TEXT_ROW_PITCH, TEXT_ROW_THIN_OFFSET, TEXT_ROW_ELEMENT_DIAGONAL_SPACING,
  TEXT_ROW_WIDE_DIAGONAL_SPACING,
} from "./propisRuling.js";

// Points within this margin of a letter's closest approach to the baseline are treated as
// part of its baseline-contact zone — needed because most letters never sample to a
// distance of exactly 0 (the sampled points hit close to, not exactly on, NATIVE_L3).
// 2.0 (not 1.5) specifically so findClosestApproach's local-minimum search for `last` can
// still recognize a letter's own genuine final approach even when an EARLIER part of its
// stroke happens to swing almost exactly onto the baseline first — see ф: its descender dips
// well past the baseline and crosses back through it (distance ~0.04) on the way up, before
// the pen ever reaches ф's real final loop (whose own bottom sits ~1.8 units farther out,
// at ~86.2) — at the old 1.5 margin that final loop fell just outside tolerance of the
// descender's crossing, so "last" kept landing mid-descender instead of on ф's own finishing
// stroke (confirmed 2026-08-12 on "фото"/"флаг").
const BASELINE_CONTACT_TOLERANCE = 2.0;

// Fallback box width for a letter with no viewBox, and the unit every captured
// letter/connector's canvas already uses (tools/letter_capture/handwriting_capture.html).
const DEFAULT_LETTER_BOX_WIDTH = 100;

export function classifyLine(y) {
  let bestLine = GUIDE_LINES[0].line;
  let bestDist = Infinity;
  for (const g of GUIDE_LINES) {
    const dist = Math.abs(y - g.y);
    if (dist < bestDist) {
      bestDist = dist;
      bestLine = g.line;
    }
  }
  return bestLine;
}

export function getConnectionInfo(item) {
  const strokes = item.strokes ?? [];
  if (strokes.length === 0) {
    throw new Error(`getConnectionInfo: item "${item.id}" has no strokes`);
  }
  const entry = getPathEndpoints(strokes[0].d);
  // Defaults to the last stroke — correct whenever every stroke is a real continuation of
  // the glyph (к's diagonal leg, х's second crossing stroke, в's retrace), which is also
  // the default assumption for й/ё: their trailing mark (breve, two dots) is drawn well
  // away from the letter and isn't meant to be the hand-off point, so `mainStrokeIndex: 0`
  // points back at their own main body instead (confirmed 2026-08-11 on "зайка"/"майка": а
  // following letter rendered detached, floating up by й's hat, when the mark's own
  // endpoint was used). э is the opposite case: its main body curls backward (its own real
  // endpoint sits LEFT of where it started — see topic.json's capture), so its trailing
  // stroke is not decorative at all but the actual rightward-continuing tail a real cursive
  // э needs to hand off cleanly — `mainStrokeIndex: 1` there points forward, not
  // back (confirmed 2026-08-12 on "поэт": with the body's own endpoint used, "т" rendered
  // overlapping back into э instead of following it). `mainStrokeIndex` lets a card name
  // whichever stroke is authoritative for its exit point; unset for every other letter.
  const exitStrokeIndex = item.mainStrokeIndex ?? strokes.length - 1;
  const exit = getPathEndpoints(strokes[exitStrokeIndex].d);
  return {
    entryPoint: entry.start,
    exitPoint: exit.end,
    entryLine: classifyLine(entry.start[1]),
    exitLine: classifyLine(exit.end[1]),
  };
}

// A letter's exit/entry "type" (which numbered guide line its connecting stroke belongs
// to) is a fixed property of the letter itself, per Russian cursive methodology — б, в, ф
// all finish with the same loop-back-to-the-line hook regardless of which specific captured
// sample you look at. It is NOT reliably the guide line closest to where one particular
// hand-drawn sample's stroke happens to end: real captures vary (this exact б sample's own
// stroke ends at line 2, в's at line 3, purely from where each artist's pen lifted), so
// classifying by raw geometry alone put б and в in different connector buckets even though
// they take the same connector. Letters confirmed here override classifyLine's geometric
// guess; anything not listed falls back to it. Keyed by `label` (not `id`) to match how the
// rest of the engine identifies which character a card represents (see WriteWordsView's
// lettersByLabel) — test fixtures below intentionally omit `label` so they never collide
// with this table.
// "э" removed 2026-08-12: it was carried over into this list without ever being checked
// against a real capture (э didn't exist in topic.json until this session). Its own raw
// exit point classifies to line 4 (no connector needed, plain hand-off) — forcing line 5
// made the shared loop-back exit connector (conn_5_4) anchor against э's own baseline-
// contact point, which for э's backward-C shape sits mid-stroke rather than near its real
// end, sending the next letter overlapping back into э's own body instead of following it
// (confirmed on "поэт": "т" rendered landing inside "э" rather than after it).
const EXIT_LINE_OVERRIDES = {
  "б": 5, "в": 5, "ф": 5, "о": 5, "ю": 5, "ь": 5, "ъ": 5, "э": 5,
  // Uppercase methodology group (2026-08-14, user-specified — same reasoning as the
  // lowercase table above, a separate hand capture): Б,В,Г,Д,З,О,Р,У,Ф,Э,Ю all take the
  // same line5->line4 hook-back exit by real cursive methodology, even though several of
  // them (confirmed via classifyLine on the actual 2026-08-14 capture batch) raw-classify
  // to line 2 or 3 — a capture-quality artifact of THIS sample, not a methodology
  // difference (this table exists precisely to correct for that, same as "б"/"в" above).
  // Keying by the uppercase `label` is a SEPARATE lookup from the lowercase entries above
  // (JS object keys are case-sensitive) — does not affect any lowercase letter's own
  // classification. Requires a dedicated uppercase-scoped "5_4" connector (forLetters) to
  // actually take effect; without one, these letters still fall through to the plain
  // no-connector snap using this corrected line. "З" isn't captured yet (topic.json data
  // gap) but is listed here for when it is. П/Т are NOT in this group (deliberately, per
  // 2026-08-14 user correction) — see docs/propis.md's "Data state" for the still-open
  // question on how those two should be fixed.
  "Б": 5, "В": 5, "Г": 5, "Д": 5, "З": 5, "О": 5, "Р": 5, "У": 5, "Ф": 5, "Э": 5, "Ю": 5,
};
// "д" added 2026-08-10: it's in LOWER_ENTRY_LETTERS below (real methodology says it takes
// the same looping entry as а/б/ф) but its own raw capture (entry ~68.67) sits only 0.34
// units closer to line 4 than line 3 — close enough that classifyLine's geometric guess
// missed it, silently skipping conn_4_3 and leaving it as one of the still-uncorrected
// no-connector junctions flagged in docs/propis.md. Not extended to л/м (also in
// LOWER_ENTRY_LETTERS): their own captures already sit almost exactly on line 4 (75.68,
// 75.64), so forcing a connector there would rescale conn_4_3 down to a nearly-flat sliver
// instead of a real loop — a real mismatch to fix by recapturing them with a proper loop, not
// by forcing this override onto a capture that doesn't have one.
const ENTRY_LINE_OVERRIDES = {
  "б": 3, "а": 3, "о": 3, "ф": 3, "д": 3,
};
// 2026-08-12: tried forcing э's entry to line 4 (х's no-connector scheme) on the theory that
// х's own natural entry height already sits at line 4 so skipping the connector costs it
// nothing — but э's own natural entry sits up near line 3 (~67.7, not 75), so a direct snap
// (no connector to absorb the gap) shifted the WHOLE letter to an unnatural height instead
// of just bridging to it. Reverted; э keeps the straight 4->3 connector (conn_4_3_straight).

// о and ю are dual-natured — no fixed connection shape of their own, adapting their own
// entry/exit shape to whichever neighbor requires (this is why о is the only letter with
// multiple captured connection variants — see buildVariantIndex/resolveVariant below).
// Every other letter's behavior is completely unaffected by this.
//
// An earlier version of this file classified a captured variant's entryType (upper/lower)
// and exitType (which neighbor triggers which variant) via three shared height-group tables
// (UPPER/MIDDLE/LOWER_ENTRY_LETTERS) applied to ANY neighboring letter. That model was
// replaced 2026-08-11 after checking it against real captures: entryType turned out to
// depend on nothing but whether the PRECEDING letter is itself dual-nature (see
// resolveVariant's entryType line) — none of б/в/ф/э/ь/ъ force an upper entry the way the
// old model assumed, only о/ю following each other do. And exitType (which neighbor
// triggers which variant) turned out not to reduce to a clean two-way upper/lower split at
// all — the real letter sets per captured variant are irregular (e.g. о_first_l only takes
// л/м/я, not the full old "lower" group) — so each variant card now carries its own explicit
// `nextLetters` list (topic.json) instead of being bucketed through a shared classification.
const DUAL_NATURE_LETTERS = new Set(["о", "ю"]);

// getConnectionInfo plus the fixed per-letter type overrides above, applied only to
// entryLine/exitLine (the classification used to pick a connector) — entryPoint/exitPoint
// stay the letter's own real geometry either way, since bridges must still connect to
// where the pen actually is, not to an abstract type.
export function resolveConnectionInfo(item) {
  const info = getConnectionInfo(item);
  const label = item.label;
  return {
    ...info,
    entryLine: ENTRY_LINE_OVERRIDES[label] ?? info.entryLine,
    exitLine: EXIT_LINE_OVERRIDES[label] ?? info.exitLine,
  };
}

// Where a letter's trajectory last "sits" on the baseline before the previous letter's
// stroke lifts off (last), and where it first sits on the baseline as the next letter's
// stroke touches down (first) — used to anchor a captured exit connector against where the
// previous letter actually sits on the writing line, independent of where the pen happens
// to actually start/end (which can be well above or below the line, mid-loop). Samples
// across ALL of the item's strokes in order, so "first" always comes from the first-drawn
// stroke and "last" from the last, REGARDLESS of `mainStrokeIndex` — which stroke holds the
// letter's real final hand-off point (getConnectionInfo's concern) and which stroke actually
// touches the baseline (this function's concern) are independent questions, and restricting
// to mainStrokeIndex here answered the wrong one for э: its baseline touch is a real dip in
// its OWN main-body stroke (~86.5, about as deep as б's own loop bottom), but mainStrokeIndex
// points at its crossbar (added afterward, for the unrelated question of which stroke's
// endpoint is э's real exit point) — restricting the search to just that stroke hid the
// dip entirely and fell back to the crossbar's own (irrelevant) endpoint instead (confirmed
// 2026-08-12: re-enabling э's loop-back exit connector with the restricted search reproduced
// the original "т overlapping into э" bug; searching every stroke found the real dip and
// fixed it). Harmless for й/ё, whose excluded decorative stroke (breve, dots) was never
// close enough to the baseline to be picked up here either way.
export function getBaselineContacts(item) {
  const strokes = item.strokes ?? [];
  if (strokes.length === 0) {
    throw new Error(`getBaselineContacts: item "${item.id}" has no strokes`);
  }
  const points = strokes.flatMap((s) => samplePath(s.d));
  return findClosestApproach(points, NATIVE_L3, BASELINE_CONTACT_TOLERANCE);
}

function translateStrokes(strokes, dx, dy = 0) {
  return strokes.map((s) => ({ d: transformPathD(s.d, { translateX: dx, translateY: dy }) }));
}

// Marks strokes as part of one continuous pen motion with whatever comes immediately
// before them — the animation player (useLoopingStrokes) skips its usual inter-stroke
// pause for these, since a connecting stroke between letters in a word is never a pen-lift
// the way a letter's own separate strokes are (e.g. "Б"'s crossbar, which stays unmarked
// and keeps the normal pause).
function markContinuous(strokes) {
  return strokes.map((s) => ({ ...s, continuous: true }));
}

// A hand-captured connector's own start point moves to `anchor` (real, measured — where the
// previous letter actually sits) — X stays translate-only, but Y is corrected via an affine
// map so the FAR end always lands exactly on the connector's own canonical toLine, instead of
// wherever its captured shape happens to reach. This used to be translate-only on both axes,
// deliberately, on the theory that any mismatch was a capture-quality problem to fix by
// recapturing — that held up until repeated recaptures (2026-08-09/10) plus an EMA-smoothing
// fix still left every б/в/о-led word ~2 native units off line 4, and comparing captures
// against the reference font path showed why: some letters' own correct shape (e.g. "в")
// never reaches the nominal guide line in the first place (font path's own closest approach
// to L3 is 86.23, not 88) — no amount of better capturing closes that gap, because the
// target line and the letter's real geometry are just not the same number. Scaling Y (not
// stretching to an arbitrary computed point, but to the same canonical ruling line every
// letter without a captured connector already lands on) restores the invariant that mattered
// — "the next piece starts exactly on line 4" — without needing a bridge or a gap. The near
// end (anchor) is untouched; only the reach is corrected, so a bigger anchor/target mismatch
// makes the curve gently more/less steep, not just wrong.
function placeExitConnector(connector, anchor) {
  const info = getConnectionInfo(connector);
  const dx = anchor[0] - info.entryPoint[0];
  const origSpanY = info.exitPoint[1] - info.entryPoint[1];
  const targetLine = GUIDE_LINES.find((g) => g.line === connector.toLine);
  const targetY = targetLine && origSpanY !== 0 ? targetLine.y : info.exitPoint[1] + (anchor[1] - info.entryPoint[1]);
  const scaleY = origSpanY !== 0 ? (targetY - anchor[1]) / origSpanY : 1;
  const translateY = anchor[1] - info.entryPoint[1] * scaleY;
  return {
    strokes: connector.strokes.map((s) => ({ d: transformPathD(s.d, { translateX: dx, scaleY, translateY }) })),
    endPoint: [info.exitPoint[0] + dx, targetY],
  };
}

// connectorsByKey stores an array per line-pair key (see WriteWordsView's grouping) since
// more than one connector can share a fromLine/toLine — e.g. the о/а/б/ф looping entry and
// a straight-diagonal-letters entry (и, к, у...) both go 4→3. A card carries its own
// `forLetters` list (see topic.json) to say which destination letters it's for; a card with
// no `forLetters` is the default for every letter not claimed by a more specific card.
// `letterLabel` is the letter the connector leads into (entry) or out of (exit).
function pickConnector(candidates, letterLabel) {
  if (!candidates) return undefined;
  const specific = candidates.find((c) => c.forLetters?.includes(letterLabel));
  if (specific) return specific;
  return candidates.find((c) => !c.forLetters);
}

// A captured exit connector is keyed by the letter type it attaches to, always ending on
// line 4 (see propisRuling.js's NATIVE_NARROW_MID — the height most letters naturally sit
// at, so it's the universal hand-off point). An entry connector is the mirror case, keyed
// `4_${entryType}` — for letters like о that need their own lead-in stroke from that
// hand-off point rather than starting cold.
function findExitConnector(connectorsByKey, exitType, letterLabel) {
  return pickConnector(connectorsByKey.get(`${exitType}_4`), letterLabel);
}

function findEntryConnector(connectorsByKey, entryType, letterLabel) {
  return pickConnector(connectorsByKey.get(`4_${entryType}`), letterLabel);
}

// Mirrors placeExitConnector's Y-rescale (see its comment), swapped end-for-end: an entry
// connector leads INTO the next letter, so its END must stay exactly on that letter's own
// raw entry point (real, unchanged) — but its START is now corrected to land exactly on the
// connector's own canonical fromLine, instead of wherever its captured shape happens to
// reach. Without this, chaining the same entry-connector letter repeatedly (e.g. "аааааа")
// drifted by a constant ~1 native unit per repetition — confirmed by rebuilding the
// trajectory incrementally letter-by-letter: 69.89, 68.88, 67.87, 66.86, 65.85, 64.84 for
// successive "а"s, each exactly 1.01 apart — because the connector's own start silently
// carried a small mismatch from line 4 into the NEXT junction every single time. X stays
// translate-only, matching placeExitConnector.
function placeEntryConnectorLocal(connector, letterRawEntryPoint) {
  const info = getConnectionInfo(connector);
  const dx = letterRawEntryPoint[0] - info.exitPoint[0];
  const origSpanY = info.exitPoint[1] - info.entryPoint[1];
  const canonicalLine = GUIDE_LINES.find((g) => g.line === connector.fromLine);
  const targetStartY =
    canonicalLine && origSpanY !== 0 ? canonicalLine.y : info.entryPoint[1] + (letterRawEntryPoint[1] - info.exitPoint[1]);
  const scaleY = origSpanY !== 0 ? (letterRawEntryPoint[1] - targetStartY) / origSpanY : 1;
  const translateY = letterRawEntryPoint[1] - info.exitPoint[1] * scaleY;
  return {
    strokes: connector.strokes.map((s) => ({ d: transformPathD(s.d, { translateX: dx, scaleY, translateY }) })),
    startPoint: [info.entryPoint[0] + dx, targetStartY],
  };
}

// Builds baseLabel -> { first: [card...], last: {[entryType]: card}, middle: {lower:
// [card...], upper: [card...]}, any: [card...] } from any cards carrying the
// variantOf/position/entryType/nextLetters metadata (see topic.json's о_middle_*/о_first_*
// cards, added via tools/letter_capture/handwriting_capture.html and merged in by hand). A
// "middle"-position card with no entryType of its own (e.g. о_middle_uu) goes in the
// top-level `any` bucket, not under `middle` — its own entry uses the same generic 4→3
// connector every other letter's plain entry does, so it doesn't care what (if anything)
// precedes о, which makes it just as valid a candidate at position "first" (no preceding
// letter at all) as at "middle" (see resolveVariant). A middle+entryType:"upper" card with
// `alsoFirst: true` (e.g. о_middle_um, captured 2026-08-12) gets pushed into BOTH `middle
// .upper` and `first` — confirmed against real captures: unlike the generic `any` case,
// this one specifically needs о to be either genuinely first (no preceding letter at all)
// OR preceded by о/ю, but must NOT fire for an ordinary preceding letter (entryType
// "lower") the way `any` would, so it can't just be reclassified into `any`. `first`/
// `middle`/`any` arrays are sorted by nextLetters length (shortest/most specific list
// first) so a card with a narrow explicit next-letter list is always tried before a
// broader one, even if two cards' lists happen to overlap. Cards without variantOf are
// ignored, so this is a no-op for every letter that has no variants captured.
function buildVariantIndex(lettersByLabel) {
  const index = new Map();
  for (const card of lettersByLabel.values()) {
    if (!card.variantOf) continue;
    let entry = index.get(card.variantOf);
    if (!entry) {
      entry = { first: [], last: {}, middle: { lower: [], upper: [] }, any: [] };
      index.set(card.variantOf, entry);
    }
    if (card.position === "first") entry.first.push(card);
    else if (card.position === "last") entry.last[card.entryType] = card;
    else if (card.position === "middle") {
      const bucket = card.entryType === "upper" ? entry.middle.upper : card.entryType === "lower" ? entry.middle.lower : entry.any;
      bucket.push(card);
      if (card.alsoFirst) entry.first.push(card);
    }
  }
  const byNextLettersLength = (a, b) => (a.nextLetters?.length ?? Infinity) - (b.nextLetters?.length ?? Infinity);
  for (const entry of index.values()) {
    entry.first.sort(byNextLettersLength);
    entry.middle.lower.sort(byNextLettersLength);
    entry.middle.upper.sort(byNextLettersLength);
    entry.any.sort(byNextLettersLength);
  }
  return index;
}

// A dual-nature letter (о, ю) has no fixed connection shape of its own — resolves to
// whichever captured variant matches its position in the word, its entryType, and (for
// first/middle) whose own `nextLetters` list contains the following letter. entryType is
// "upper" specifically when the PRECEDING letter is itself dual-nature (о or ю) — confirmed
// against real captures 2026-08-11: none of the other letters with their own upper
// EXIT_LINE_OVERRIDES connector (б, в, ф, э, ь, ъ) force an upper entry into о the way an
// earlier version of this function assumed; only handing off from one dual-nature letter
// into another does. An entryType-agnostic card (variants.any, e.g. о_middle_uu) is tried as
// a fallback whenever there's a next letter to match at all — including position "first",
// confirmed 2026-08-11 against "отец": there's no preceding letter for entryType to gate on
// there either, and о_middle_uu's own captured entry already doesn't depend on one, so it's
// just as valid a match for a word-initial о as for one in the middle. Returns null whenever
// no captured variant's nextLetters list matches (or this isn't a dual-nature letter at
// all), letting the caller fall back to the plain isolated card and the ordinary connector
// system exactly as before.
function resolveVariant(variantIndex, label, position, prevLabel, nextLabel) {
  const variants = variantIndex.get(label);
  if (!variants) return null;

  // A run of 2+ consecutive о's (2026-08-14, user-specified rule): every о immediately
  // followed by another о resolves the SAME way regardless of its own word position (first
  // or middle) — whichever first-position variant's nextLetters includes "о" (in practice,
  // о_first_u, repeated as many times as the run needs). The run's LAST о (preceded by о,
  // not itself followed by one) returns null here on purpose, so the caller falls through to
  // the plain card — connected into the previous letter via the ORDINARY non-variant
  // connector system, not the raw same-height snap a resolved variant gets (see
  // buildWordTrajectory's `standardConnectionOverride`). This sidesteps о_middle_uu/
  // о_last_l, whose own hand-offs were only verified against their own declared nextLetters
  // (real letters like т/к, or the generic entryType fallback) — not specifically for
  // chaining an arbitrary number of о's into each other or into a bare final о.
  if (label === "о") {
    if (nextLabel === "о") return variants.first.find((c) => c.nextLetters?.includes("о")) || null;
    if (prevLabel === "о") return null;
  }

  const entryType = prevLabel ? (DUAL_NATURE_LETTERS.has(prevLabel) ? "upper" : "lower") : null;
  const matchesNext = (card) => nextLabel != null && card.nextLetters?.includes(nextLabel);

  if (position === "first") return variants.first.find(matchesNext) || variants.any.find(matchesNext) || null;
  if (position === "last") return variants.last[entryType] || variants.last.lower || null;
  if (position === "middle") {
    if (!entryType) return null;
    return variants.middle[entryType].find(matchesNext) || variants.any.find(matchesNext) || null;
  }
  return null;
}

function letterBoxWidth(letter) {
  const parts = (letter.viewBox || "").split(" ");
  const w = Number(parts[2]);
  return Number.isFinite(w) && w > 0 ? w : DEFAULT_LETTER_BOX_WIDTH;
}

// Every junction — connector-to-connector, connector-to-letter, or letter-to-letter with no
// captured connector on either side — is an exact snap: the incoming piece's own end point
// becomes the outgoing piece's own start point, with no separate bridge stroke and no fixed
// gap distance ever inserted in between. This was deliberately chosen over the earlier
// "letter never moves vertically, a residual bridge absorbs the mismatch" design: a
// residual bridge closes any gap between two independently hand-drawn connector shapes, but
// since real captures rarely match perfectly, some residual is normal — and every prior
// attempt at auto-correcting it (either by shifting the letter, or by drawing a connecting
// stroke) produced its own visible artifact instead (vertical drift across repeated letters,
// or a bridge whose angle doesn't continue the pen's existing direction).
//
// One exception (2026-08-10, see placeExitConnector): an exit connector's far end IS now
// corrected onto its own canonical toLine, because the drift there turned out not to be a
// capture-quality problem at all — some letters' own correct shape never reaches the nominal
// guide line (confirmed against the reference font path itself, not just hand captures), so
// no amount of recapturing could have closed that gap. Every OTHER junction in this function
// is still a pure exact-snap with no correction: if two independently captured pieces
// mismatch anywhere else, that's still on the capture, not the code.
export function buildWordTrajectory(word, lettersByLabel, connectorsByKey) {
  const chars = Array.from(word);
  if (chars.length === 0) {
    return { strokes: [], totalWidthUnits: 0, inkWidthUnits: 0, viewBox: "0 0 0 150" };
  }

  const variantIndex = buildVariantIndex(lettersByLabel);
  const strokes = [];
  let prev = null; // { exitLine, exitPointWorld, baselineContactWorld, usedVariant, label }
  let rightEdge = 0;

  chars.forEach((ch, i) => {
    let letter = lettersByLabel.get(ch);
    if (!letter) {
      throw new Error(`buildWordTrajectory: letter "${ch}" is not in the letter library`);
    }

    // A dual-nature letter's own captured variant already has its connecting tail(s) baked
    // in as part of the same continuous stroke — when one resolves, this letter is treated
    // exactly like the "no connector found" fallback below on BOTH sides of the junction
    // (usedVariant short-circuits findExitConnector/findEntryConnector further down), so the
    // ordinary connector system never also inserts a redundant separate piece.
    //
    // This also has to reach one letter further than usedVariant itself: a variant's own
    // tail is captured all the way out to wherever the NEXT letter needs to start (e.g.
    // о_middle_uu's own raw end point already sits right at line 3, the same height а
    // straight-stroke letter like т enters at) — so that next letter's own entry connector
    // must be skipped too (see `prev.usedVariant` in the entryConnector line below), or its
    // own separate lead-in stroke duplicates the motion о's tail already made and visibly
    // shifts everything after it (confirmed 2026-08-11 on "работа"/"гот": before this fix,
    // т still got its own straight 4→3 connector immediately after о_middle_uu's tail).
    const prevLabel = i > 0 ? chars[i - 1] : null;

    let usedVariant = false;
    if (DUAL_NATURE_LETTERS.has(ch)) {
      const position = chars.length === 1 ? "isolated" : i === 0 ? "first" : i === chars.length - 1 ? "last" : "middle";
      const nextLabel = i < chars.length - 1 ? chars[i + 1] : null;
      const variant = resolveVariant(variantIndex, ch, position, prevLabel, nextLabel);
      if (variant) {
        letter = variant;
        usedVariant = true;
      }
    }

    const info = resolveConnectionInfo(letter);

    let dx = 0;
    let dy = 0;
    const bridging = !!prev; // was anything (connector) placed before this letter?

    if (prev) {
      // "о immediately preceded by о" (2026-08-14, revised same day per user correction):
      // NO canonical connector card is ever inserted between two consecutive о's, however
      // many — every о_first_u used mid-run already has its own connecting tail captured as
      // part of the SAME continuous stroke (see the "dual-nature letter" comment above), so
      // adding a real conn_4_3/conn_5_4 connector on top would draw a second, redundant
      // connecting motion over one that's already there. An earlier version of this fix
      // (same day) explicitly looked up a real connector for every о-after-о junction — wrong
      // per the user, reverted. This junction is treated as plain exact-snap, exactly like
      // any other "no connector" letter pair — no override needed here at all; the ordinary
      // `prev.usedVariant`/`usedVariant` skip conditions already produce that for every
      // variant-resolved о in the run, and the run's tail (the plain "о" card) falls through
      // to the same exact-snap path since `prev.usedVariant` is still true there too.
      const exitConnector = prev.usedVariant ? undefined : findExitConnector(connectorsByKey, prev.exitLine, prev.label);
      const entryConnector = usedVariant || prev.usedVariant ? undefined : findEntryConnector(connectorsByKey, info.entryLine, ch);

      // Any letter directly preceded by a resolved о/ю variant: skip the canonical-line
      // correction below (the "костёр" drift fix) entirely — that correction exists for
      // chains of DIFFERENT, independently-captured letters, where each one's own small
      // classification residual compounds across the word. A variant card's own raw exit
      // point is, by design, exactly where the next letter is meant to continue from (see
      // the "dual-nature letter" comment above) — snapping it instead to the canonical line
      // (y of whichever guide line the raw exit merely classifies nearest to) pulls the join
      // to a DIFFERENT height than the piece's own real geometry.
      //
      // First found 2026-08-14 for "о immediately preceded by о" (в chains like "ооо": о 1,
      // untouched, sitting at its own natural ~69, handing off to о 2 anchored at the
      // canonical line 75 instead — a ~6-unit jump). Generalized same day after a live
      // report (screenshot of "продукты"/"космос") showed the identical jump for EVERY
      // letter following any о variant, not just о-into-о: о_middle_lu/о_first_u's own raw
      // exit (~69) was getting pulled up to line 4 (75) before а/б/ф/д/с/etc, because
      // EXIT_LINE_OVERRIDES only matches a card's plain `label` ("о"), never a variant's own
      // id-as-label ("о_middle_lu") — so a variant's exit always classifies (wrongly, for
      // this purpose) via raw geometry instead of getting о's own line-5 override. Confirmed
      // live: every junction right after a resolved о variant started at y=75.000 exactly,
      // regardless of which letter followed.
      const variantTailReachesHere = prev.usedVariant;

      let anchorPoint;
      if (exitConnector) {
        // Real captured connector: place it as-is against where the previous letter
        // actually sits on the baseline — the connector's own length is the distance
        // (see placeExitConnector).
        const placed = placeExitConnector(exitConnector, prev.baselineContactWorld);
        strokes.push(...markContinuous(placed.strokes));
        anchorPoint = placed.endPoint;
      } else if (variantTailReachesHere) {
        anchorPoint = prev.exitPointWorld;
      } else {
        // No captured connector for this letter's exit type: snap to the previous letter's
        // own CLASSIFIED exit line, not its raw (slightly imprecise) exit point. A real
        // capture's exit rarely lands exactly on the guide line it classifies to — that
        // residual is normally harmless, but with no connector to reset it, it carries
        // straight into the next letter's own placement and compounds across the rest of the
        // word (confirmed 2026-08-12 on "костёр": о→с→т→ё→р, none of which use a captured
        // exit connector, drifted down by ~2.9 units total by the last letter — visibly
        // sinking below where it should sit). Only the Y axis is corrected; X still comes
        // from the real exit point, since horizontal spacing is letter-specific and has no
        // "canonical" value the way a guide line does.
        const canonicalLine = GUIDE_LINES.find((g) => g.line === prev.exitLine);
        anchorPoint = canonicalLine ? [prev.exitPointWorld[0], canonicalLine.y] : prev.exitPointWorld;
      }

      if (entryConnector) {
        // This letter has its own lead-in stroke: placeEntryConnectorLocal already anchored
        // its own end to this letter's real (unshifted) entry point, so the local group
        // (entry connector + letter) shifts by exactly whatever's needed to bring its own
        // start to `anchorPoint` — both axes, no residual left over.
        const localEntry = placeEntryConnectorLocal(entryConnector, info.entryPoint);
        dx = anchorPoint[0] - localEntry.startPoint[0];
        dy = anchorPoint[1] - localEntry.startPoint[1];
        strokes.push(...markContinuous(translateStrokes(localEntry.strokes, dx, dy)));
      } else {
        // No lead-in: the letter's own raw entry point moves to meet `anchorPoint` exactly,
        // both axes.
        dx = anchorPoint[0] - info.entryPoint[0];
        dy = anchorPoint[1] - info.entryPoint[1];
      }
    }

    const placedLetterStrokes = translateStrokes(letter.strokes, dx, dy);
    // Only the letter's own FIRST stroke continues the incoming connector without a pause —
    // any further strokes of this same letter (e.g. "Б"'s separate crossbar) are a genuine
    // pen-lift and keep the normal pause between them.
    if (bridging && placedLetterStrokes.length > 0) {
      placedLetterStrokes[0] = { ...placedLetterStrokes[0], continuous: true };
    }
    strokes.push(...placedLetterStrokes);

    const contacts = getBaselineContacts(letter);
    prev = {
      exitLine: info.exitLine,
      exitPointWorld: [info.exitPoint[0] + dx, info.exitPoint[1] + dy],
      baselineContactWorld: [contacts.last[0] + dx, contacts.last[1] + dy],
      usedVariant,
      label: ch,
    };
    rightEdge = Math.max(rightEdge, dx + letterBoxWidth(letter));
  });

  // A captured letter/connector's own raw geometry can dip a few units below x=0 (hand
  // tremor just before a capture slot's left boundary) — harmless for any letter placed
  // mid-word (dx already shifts it right), but the WORD's first letter renders at dx=0, its
  // own native coordinates untouched, so a negative sliver there clips visibly off the left
  // edge of the SVG viewBox (which always starts at x=0). Confirmed to happen in production
  // for "а"/"д" after a capture upload — topic.json has since been corrected too, but this
  // is the durable fix: shift the whole trajectory right by whatever's needed so nothing
  // ever renders left of x=0, regardless of what any future capture's raw data does.
  let minX = 0;
  let maxX = 0;
  for (const s of strokes) {
    for (const p of samplePath(s.d)) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
    }
  }
  if (minX < 0) {
    const shift = -minX;
    for (let i = 0; i < strokes.length; i += 1) {
      strokes[i] = { ...strokes[i], d: transformPathD(strokes[i].d, { translateX: shift }) };
    }
    rightEdge += shift;
    maxX += shift;
  }

  // totalWidthUnits (rightEdge) is built from each letter's own nominal capture-canvas box
  // width (letterBoxWidth, always 100 — see DEFAULT_LETTER_BOX_WIDTH), not from where its
  // ink actually stops — real captured letters typically only use their box's left third to
  // half (confirmed against topic.json: real ink right edges commonly sit around 15-55 out
  // of a nominal 100). That's harmless for a single word's own viewBox (WordAnimatedCard
  // just shows a bit of blank margin), but layoutTextIntoRows chains the NEXT word starting
  // at this word's own width — using the nominal (box-based) width there was inflating the
  // gap between every pair of words by that same 50-85 unit margin, on top of its own
  // explicit WORD_GAP_UNITS (confirmed 2026-08-13: reported as both "huge gaps between
  // words" and "wraps well before the row is actually full"). inkWidthUnits is the word's
  // true rightmost ink point instead, for exactly that use.
  return { strokes, totalWidthUnits: rightEdge, inkWidthUnits: maxX, viewBox: `0 0 ${rightEdge} 150` };
}

// Gap between two words on the same grid row, in the same native-unit space as
// inkWidthUnits (150 units = one row's height) — no captured "space" glyph exists to
// measure this from, so it's a fixed constant, chosen to match the median real ink width
// of a single captured letter (33 units, measured across all 46 letter cards in
// topic.json 2026-08-13) so the visible gap between words reads as roughly "one letter
// wide", per how a real notebook gap looks.
const WORD_GAP_UNITS = 33;

// Advance width for one fallback (non-cursive) character — digits/punctuation have no
// captured cursive stroke data at all (only the 32 Cyrillic letters are captured), so they
// render as plain system-font glyphs instead (see buildWordSegments) until they're
// captured for real. A rough fixed estimate, same spirit as WORD_GAP_UNITS: exact
// per-glyph measurement would need a real DOM/canvas, not available in this pure layout
// function (also used from plain vitest).
const FALLBACK_CHAR_WIDTH_UNITS = 24;

// A punctuation mark is captured ink (real hand-drawn stroke), but unlike a letter it never
// takes a connector and is never chained through buildWordTrajectory — it's a standalone
// glyph that just replaces the system-font fallback character for that symbol, positioned
// immediately after whatever comes before it (same idea as a fallback glyph, just real ink
// instead of a font). Mirrors buildWordTrajectory's own minX-shift-to-0 safety net (see the
// comment there) so a raw capture that dips slightly negative doesn't clip off the left edge.
function buildPunctuationGlyph(card) {
  let minX = 0;
  let maxX = 0;
  for (const s of card.strokes) {
    for (const p of samplePath(s.d)) {
      if (p[0] < minX) minX = p[0];
      if (p[0] > maxX) maxX = p[0];
    }
  }
  let strokes = card.strokes;
  if (minX < 0) {
    const shift = -minX;
    strokes = strokes.map((s) => ({ ...s, d: transformPathD(s.d, { translateX: shift }) }));
    maxX += shift;
  }
  return { strokes, inkWidthUnits: maxX };
}

// Splits `word` into runs of consecutive "cursive-capable" (in lettersByLabel) characters —
// a run of real letters goes through buildWordTrajectory exactly as before (so connectors
// within it chain normally) — versus individual punctuation marks (in punctuationByLabel,
// each always its OWN segment, never merged with a neighbor even if two appear back to back,
// since punctuation never chains) versus runs of anything else, which become a fixed-width
// fallback-text placeholder (digits, or any letter run buildWordTrajectory unexpectedly fails
// on) instead of silently deleting that part of the word — letting mixed content like
// "стол1" render "стол" in cursive followed by a plain "1". Returns segments already laid out
// left-to-right within the word (each with its own `xOffset`), plus the word's total width
// for layoutTextIntoRows' own row-fit math.
//
// `cache` (optional, keyed by the literal word text) lets a caller that rebuilds the whole
// text on every keystroke (write_text) skip rebuilding words it has already built before —
// see layoutTextIntoRows. Safe only as long as lettersByLabel/connectorsByKey/punctuationByLabel
// stay the same for the cache's whole lifetime; the caller owns clearing it when those change.
function buildWordSegments(word, lettersByLabel, connectorsByKey, punctuationByLabel, cache) {
  if (cache && cache.has(word)) return cache.get(word);
  const chars = Array.from(word);

  const segments = [];
  let x = 0;
  let i = 0;
  while (i < chars.length) {
    const ch = chars[i];

    if (punctuationByLabel?.has(ch)) {
      const glyph = buildPunctuationGlyph(punctuationByLabel.get(ch));
      segments.push({ type: "glyph", xOffset: x, strokes: glyph.strokes, width: glyph.inkWidthUnits });
      x += glyph.inkWidthUnits;
      i += 1;
      continue;
    }

    if (lettersByLabel.has(ch)) {
      let j = i;
      let text = "";
      while (j < chars.length && lettersByLabel.has(chars[j])) {
        text += chars[j];
        j += 1;
      }
      let trajectory = null;
      try {
        trajectory = buildWordTrajectory(text, lettersByLabel, connectorsByKey);
      } catch {
        // trajectory stays null -> falls through to the fallback-text branch below
      }
      if (trajectory) {
        segments.push({ type: "cursive", xOffset: x, trajectory, width: trajectory.inkWidthUnits });
        x += trajectory.inkWidthUnits;
      } else {
        const width = text.length * FALLBACK_CHAR_WIDTH_UNITS;
        segments.push({ type: "fallback", xOffset: x, text, width });
        x += width;
      }
      i = j;
      continue;
    }

    let j = i;
    let text = "";
    while (j < chars.length && !lettersByLabel.has(chars[j]) && !punctuationByLabel?.has(chars[j])) {
      text += chars[j];
      j += 1;
    }
    const width = text.length * FALLBACK_CHAR_WIDTH_UNITS;
    segments.push({ type: "fallback", xOffset: x, text, width });
    x += width;
    i = j;
  }

  const result = { segments, width: x };
  if (cache) cache.set(word, result);
  return result;
}

// Lays a block of text (words separated by " ", manual line breaks by "\n") onto a
// multi-row writing grid `rowWidthUnits` wide, greedily wrapping a word onto the next row
// whenever it would no longer fit — the notebook-style layout write_text needs, which
// buildWordTrajectory alone doesn't provide (it only ever produces one ever-widening row
// for a single word).
//
// `segmentCache` (optional) is forwarded to buildWordSegments so a caller re-running this
// over the whole text on every keystroke (write_text's own useMemo) doesn't redo the real
// stroke-geometry work for words it already built on an earlier call — see buildWordSegments.
// `punctuationByLabel` (optional) is the same shape as lettersByLabel but for standalone,
// non-chaining punctuation glyphs (see buildWordSegments/buildPunctuationGlyph) — omitted or
// empty just means every punctuation/digit character falls back to the plain system-font glyph,
// same as before this existed.
export function layoutTextIntoRows(text, lettersByLabel, connectorsByKey, rowWidthUnits, segmentCache, punctuationByLabel) {
  const hardLines = (text ?? "").split("\n");
  const placed = [];
  let rowIndex = 0;

  hardLines.forEach((line, lineIdx) => {
    const words = line.split(" ").filter((w) => w.length > 0);
    let x = 0;
    let rowHasContent = false;

    for (const word of words) {
      const { segments, width: wordWidth } = buildWordSegments(word, lettersByLabel, connectorsByKey, punctuationByLabel, segmentCache);
      if (segments.length === 0) continue;

      // The row's first word always lands where it is, even if wider than rowWidthUnits
      // itself — otherwise a single overlong word would push rowIndex forward forever,
      // never finding a row it "fits" on.
      if (rowHasContent && x + WORD_GAP_UNITS + wordWidth > rowWidthUnits) {
        rowIndex += 1;
        x = 0;
        rowHasContent = false;
      }

      if (rowHasContent) x += WORD_GAP_UNITS;
      placed.push({ word, rowIndex, x, segments });
      x += wordWidth;
      rowHasContent = true;
    }

    // A manual line break always starts a fresh row, even after an empty line (two Enters
    // in a row leaves one visibly blank ruled line, matching real notebook behavior).
    if (lineIdx < hardLines.length - 1) rowIndex += 1;
  });

  const rowCount = Math.max(rowIndex + 1, 1);
  return { placed, rowCount };
}

// "Элементы букв" rows reuse EXACTLY the same fixed grid ordinary text rows already draw
// (rowIndex=i, PRINT_ROWS_PER_PAGE, TEXT_ROW_PITCH, the always-on thin/bold ruling pair) --
// confirmed with the user 2026-09-18, sixth round, after every bespoke element-row ruling
// this same day (a combined 4-line block; two separately-sized wide/narrow row types) kept
// missing the same point: "узкие строки это не пустые промежутки, это именно узкие строки
// разлиновки для прописей! эта разлиновка должна оставаться в любом случае есть на ней
// символ или нет" -- the ruling is a FIXED, always-printed feature of the page (like a real
// ruled notebook), not a per-element slot that appears/disappears/resizes with content. The
// simplest way to guarantee that is to not give element rows any ruling of their own at
// all -- literally reuse the text-row grid (see PrintPageView.jsx), and only decide where
// EACH element's own ink lands within its row: anchored, at its real captured size
// whenever that already fits the row's own headroom (see WIDE_HEADROOM/NARROW_HEADROOM
// below -- shrunk only when it doesn't), onto whichever of that row's own two existing
// guide lines matches the element's real family -- the wide family (ascender-zone capture,
// 01/02a/03-06) onto the
// row's thin line (NATIVE_L3 - TEXT_ROW_THIN_OFFSET, the same line a tall letter's ascender
// reaches toward), the narrow family (x-height-zone capture, "_uzkaya" and
// 02b_naklonnaya_korotkaya) onto the row's own bold baseline (NATIVE_L3) -- exactly where a
// letter's own body already sits. Anchored on each element's OWN lowest captured point
// (samplePath, not just raw M/C endpoints -- a bulging curve's real max isn't always at an
// endpoint), not a fixed per-family constant, so real per-card capture variance (60 vs 63,
// 86 vs 88) doesn't leave a visible gap from its target line.
const WIDE_TARGET_LINE = NATIVE_L3 - TEXT_ROW_THIN_OFFSET;
const NARROW_TARGET_LINE = NATIVE_L3;

// How much vertical room a row actually offers ABOVE each target line before running into
// the neighboring content: a wide element's own top has only until the PREVIOUS row's own
// baseline (TEXT_ROW_PITCH - TEXT_ROW_THIN_OFFSET = 48 units) before it starts overlapping
// that row; a narrow element's own top has only until THIS row's own thin line
// (TEXT_ROW_THIN_OFFSET = 24 units) before it starts overlapping the wide zone directly
// above it in the same row. Real captured elements often run slightly over both budgets
// (wide family typically ~49-53 native units tall, narrow family ~23-27 -- see
// elements.json) -- confirmed 2026-09-18 (seventh round): anchoring only the BOTTOM onto
// the target line (as the sixth round's fix did) left the TOP of a too-tall element
// spilling up past its own row's real headroom, into whatever the previous row/zone was
// using. Scaling down ONLY the elements that actually exceed their budget (never scaling an
// already-fitting one UP) keeps every element at its full real size whenever that size
// already fits, and shrinks just enough the few that don't.
const WIDE_HEADROOM = TEXT_ROW_PITCH - TEXT_ROW_THIN_OFFSET; // 48
const NARROW_HEADROOM = TEXT_ROW_THIN_OFFSET; // 24

// Classified from the element's OWN captured data, not its id -- "_uzkaya" names most of
// the narrow family but not all of it: 02b_naklonnaya_korotkaya has no "_uzkaya" suffix at
// all (it's "korotkaya"/short, not "uzkaya"/narrow) yet its own native y-range (~63-86) is
// squarely in the narrow/x-height band, not the wide/ascender one. The midpoint between the
// two bands' own natural anchor lines (NATIVE_L2=62, NATIVE_L3=88) cleanly separates every
// captured element with margin either way.
function isNarrowElement(element) {
  const maxY = Math.max(...element.strokes.flatMap((s) => samplePath(s.d).map((p) => p[1])));
  return maxY > (NATIVE_L2 + NATIVE_L3) / 2;
}

// How far a direction arrow sits off to the side of the stroke it marks (native units) --
// clears the 2-unit-wide ink plus a little breathing room, without wandering far enough to
// read as unrelated to the line next to it.
const ARROW_SIDE_OFFSET = 6;

// Wide-row direction arrow: a long thin arrow with a tail drawn beside the stroke, following its curve, from
// 12.5% to 87.5% of the stroke's length (~75%) and ending in an open V head.
const LONG_ARROW_FROM = 0.125;
const LONG_ARROW_TO = 0.875;
// a stroke cut into several pieces by corners (zigzag/fence): one arrow per piece, but only the middle 50% of it
const LONG_ARROW_FROM_MULTI = 0.25;
const LONG_ARROW_TO_MULTI = 0.75;
const LONG_ARROW_HEAD = 5;
// A stroke is cut at its sharp corners (> LONG_ARROW_CORNER_DEG within a few units), and every piece long enough
// gets its own arrow -- a zigzag stroke would otherwise get one tangled arrow.
const LONG_ARROW_CORNER_DEG = 60;
const LONG_ARROW_MIN_PIECE = 20;
function longArrowsFor(d, scale = 1, span = null) {
  const pts = samplePath(d, 40);
  if (pts.length < 2) return [];
  // glyph-specific: ONE arrow along a given stretch (fractions of the stroke's length), e.g. an oval's first side
  if (span) { const a = longArrowOnPolyline(pts, scale, span[0], span[1]); return a ? [a] : []; }
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const cuts = [0];
  const WIN = 6;
  for (let i = 1; i < pts.length - 1; i++) {
    let a = i; while (a > 0 && cum[i] - cum[a] < WIN) a--;
    let b = i; while (b < pts.length - 1 && cum[b] - cum[i] < WIN) b++;
    if (a === i || b === i) continue;
    const v1 = [pts[i][0] - pts[a][0], pts[i][1] - pts[a][1]];
    const v2 = [pts[b][0] - pts[i][0], pts[b][1] - pts[i][1]];
    const ang = Math.abs((Math.atan2(v1[0] * v2[1] - v1[1] * v2[0], v1[0] * v2[0] + v1[1] * v2[1]) * 180) / Math.PI);
    if (ang > LONG_ARROW_CORNER_DEG && cum[i] - cum[cuts[cuts.length - 1]] > WIN * 2) cuts.push(i);
  }
  cuts.push(pts.length - 1);
  const out = [];
  for (let c = 0; c + 1 < cuts.length; c++) {
    const piece = pts.slice(cuts[c], cuts[c + 1] + 1);
    const multi = cuts.length > 2;
    const arrow = longArrowOnPolyline(piece, scale, multi ? LONG_ARROW_FROM_MULTI : LONG_ARROW_FROM, multi ? LONG_ARROW_TO_MULTI : LONG_ARROW_TO);
    if (arrow) out.push(arrow);
  }
  return out;
}
function longArrowOnPolyline(pts, scale, fromT, toT) {
  if (pts.length < 2) return null;
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const total = cum[cum.length - 1];
  if (total < LONG_ARROW_MIN_PIECE * scale) return null;
  const at = (len) => {
    let i = 1;
    while (i < pts.length - 1 && cum[i] < len) i++;
    const f = (len - cum[i - 1]) / Math.max(1e-9, cum[i] - cum[i - 1]);
    const q = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
    const l = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]) || 1;
    return { q, t: [(pts[i][0] - pts[i - 1][0]) / l, (pts[i][1] - pts[i - 1][1]) / l] };
  };
  const N = 24;
  const line = [];
  let last = null;
  for (let k = 0; k <= N; k++) {
    const { q, t } = at(total * (fromT + (toT - fromT) * (k / N)));
    // same side as the old triangle arrows: (sin, -cos) of the travel direction
    line.push([q[0] + t[1] * ARROW_SIDE_OFFSET * scale, q[1] - t[0] * ARROW_SIDE_OFFSET * scale]);
    last = t;
  }
  const f = (n) => Number(n.toFixed(2));
  const tip = line[line.length - 1];
  const back = (sign) => {
    const a = (sign * 28 * Math.PI) / 180;
    const c = Math.cos(a), sn = Math.sin(a);
    const bx = -last[0], by = -last[1];
    return [tip[0] + (bx * c - by * sn) * LONG_ARROW_HEAD * scale, tip[1] + (bx * sn + by * c) * LONG_ARROW_HEAD * scale];
  };
  const h1 = back(1), h2 = back(-1);
  return {
    long: true,
    d: "M " + line.map((p) => `${f(p[0])} ${f(p[1])}`).join(" L "),
    head: `M ${f(h1[0])} ${f(h1[1])} L ${f(tip[0])} ${f(tip[1])} L ${f(h2[0])} ${f(h2[1])}`,
  };
}

// Minimum horizontal gap (native units) between consecutive "spaced" copies of an element,
// BEFORE rounding up to the grid (see buildRepeatStrokes' own comment) -- not derived from
// any per-element measurement (real captured ink widths for the spaced family range ~10-31
// units, see elements.json), just a floor that keeps copies from crowding each other once
// the real spacing gets rounded up to whatever grid multiple clears it.
const REPEAT_GAP_SPACED = 20;

// Hard ceiling on how many copies buildRepeatChain will ever generate for one row, regardless
// of how wide rowWidthUnits is -- a safety net against a future element whose own captured
// data has near-zero net horizontal advance (a data-entry mistake, not a real element), which
// would otherwise make the row-filling loop below add many thousands of copies before its own
// width check ever catches up.
const MAX_REPEAT_CHAIN = 200;

// One additional copy of an element's own strokes, placed immediately after `strokes` --
// `repeatMode` (elements.json, confirmed per-element with the user) picks how the two relate:
//  - "joined" (заборчики, 03/04 + their _uzkaya variants): the copy's own FIRST-stroke start
//    point snaps onto `strokes`' own LAST-stroke end point on the X axis -- the same "exact
//    snap" pattern buildWordTrajectory already uses for letter-to-letter joins (see its own
//    top-of-file comment). The Y axis is deliberately NOT snapped the same way -- see the
//    "no vertical drift" note below, added 2026-09-18 after the user spotted a real row
//    visibly sagging across its own width.
//  - "spaced" (everything else -- прямая/наклонные lines, крючки): the copy is offset
//    sideways only, keeping the same vertical anchor (translateY) `strokes` already has -- a
//    plain "draw it again over there" copy, not a chain. Every copy is an identical shape
//    (only translated), so its own ink width is the same regardless of which link in the
//    chain `strokes` actually is.
//
// Every "spaced" copy's own start point lands on the dense diagonal grid too, same as the
// PRIMARY's (2026-09-18, user's explicit ask, confirmed via AskUserQuestion: "каждый повтор в
// строке" -- not just the row's own first point). Unlike the primary (snapped at render time
// in PrintPageView.jsx, which alone knows the page/slot geometry -- see its own comment), this
// needs no page awareness at all: since every "spaced" copy shares the EXACT SAME Y as the one
// before it, and the dense grid's own lines recur at a FIXED horizontal period
// (TEXT_ROW_ELEMENT_DIAGONAL_SPACING, independent of Y and of which page slot you're on --
// see diagonalLineX's own comment in PrintPageView.jsx), shifting by any exact multiple of
// that period keeps every copy on A grid line as long as the row's own first point already is
// -- which PrintPageView.jsx's own render-time snap guarantees. So the real gap only needs
// rounding UP to the nearest multiple of that period (never down, to avoid the copies
// overlapping): `dx = ceil((inkWidth + REPEAT_GAP_SPACED) / TEXT_ROW_ELEMENT_DIAGONAL_SPACING)
// * TEXT_ROW_ELEMENT_DIAGONAL_SPACING`.
//
// "joined" copies are NOT snapped this way, deliberately: a заборчик's own repeat copies have
// no start dot of their own at all (see startPointsFor's own comment -- the whole row is ONE
// continuous stroke, collapsed to a single dot for the entire element), so there is no
// per-copy "start" left to align to anything. Forcing "joined"'s own dx to a grid multiple
// would also reopen a solved problem: dx there is fixed to the real captured stroke's own
// exact advance specifically so the chain has NO visible gap or overlap (confirmed earlier
// this same day) -- rounding it to the nearest grid line would reintroduce exactly that seam.
//
// No vertical drift across a chain (2026-09-18): an early version of "joined" also snapped Y
// -- `dy = lastEnd[1] - firstStart[1]`, matched to the previous copy's real endpoint exactly,
// same idea as X. A single joint's own dy is under 1 native unit for every captured заборчик
// variant (confirmed against real elements.json data), imperceptible on its own -- but once
// buildRepeatChain below started chaining MANY copies to fill a whole printed row (not just
// one), that same small per-joint dy compounds every step, since each copy carries the same
// tilt as the one before it. Confirmed on real data: 04_zaborchik_ostrye's own dy=-0.42/step
// over the ~29 copies a real row fits adds up to -12 native units -- roughly a quarter to a
// third of the row's own headroom (24-48 units) -- visibly sagging the whole row downward by
// its right edge (reported by the user from a rendered page). Forcing dy=0 keeps every copy
// on EXACTLY the same horizontal level as the row's own primary example -- consistent with
// this whole feature's governing rule that content anchors to the row's fixed ruling, never
// drifts with it (see layoutElementLinesIntoRows' own top comment) -- at the cost of the same
// sub-1-unit Y mismatch at every single joint that was already judged imperceptible before
// this fix, just no longer compounding across the row.
function buildRepeatStrokes(strokes, repeatMode) {
  if (repeatMode === "joined") {
    const firstStart = getPathEndpoints(strokes[0].d).start;
    const lastEnd = getPathEndpoints(strokes[strokes.length - 1].d).end;
    const dx = lastEnd[0] - firstStart[0];
    return strokes.map((s) => ({ d: transformPathD(s.d, { translateX: dx }) }));
  }
  const xs = strokes.flatMap((s) => samplePath(s.d).map((p) => p[0]));
  const inkWidth = Math.max(...xs) - Math.min(...xs);
  const minDx = inkWidth + REPEAT_GAP_SPACED;
  const dx = Math.ceil(minDx / TEXT_ROW_ELEMENT_DIAGONAL_SPACING) * TEXT_ROW_ELEMENT_DIAGONAL_SPACING;
  return strokes.map((s) => ({ d: transformPathD(s.d, { translateX: dx }) }));
}

// How many "put the pen here" start-dot landmarks a given set of strokes gets (2026-09-18,
// "соедини все штрихи одного элемента чтобы осталась одна точка начала"): "joined" elements
// (заборчики) are captured as several separate strokes purely because they were hand-drawn on
// a phone screen under a straightedge -- lining up a ruler for each straight segment forces a
// pen-lift between them -- not because the real notebook motion has multiple starts. A real
// заборчик is one continuous zigzag with a single "put the pen here", so marking every
// captured stroke's own start (the general rule for genuinely multi-part elements, e.g.
// 01_pryamaya_liniya's two real separate lines) misrepresented it as several disconnected
// pen-lifts. Every "joined" element collapses to just its first stroke's own start; every
// "spaced" element keeps one dot per stroke as before (01_pryamaya_liniya's two lines are a
// real multi-part element and still need both marked).
function startPointsFor(strokes, repeatMode) {
  if (repeatMode === "joined") return [getPathEndpoints(strokes[0].d).start];
  return strokes.map((s) => getPathEndpoints(s.d).start);
}

// A whole row's worth of repeat copies -- 2026-09-18, replacing the earlier "exactly one
// repeat" design after the user decided the real target is a PRINTABLE practice sheet, not an
// on-screen animated demo: a printed row needs the same trace-guide pattern a real prописи
// workbook prints, filled edge to edge, not a single sample copy. Chains buildRepeatStrokes
// repeatedly off of the PREVIOUS copy (not always off the primary) -- for "joined" that's the
// whole point (each new copy continues from where the last one's ink actually ended); for
// "spaced" it's equivalent anyway since every copy has the same ink width. Stops as soon as
// the next candidate copy's own rightmost ink point would fall outside `rowWidthUnits` --
// never emits a copy that would render clipped or spilling past the row's own printable width.
function buildRepeatChain(strokes, repeatMode, rowWidthUnits) {
  const chain = [];
  let current = strokes;
  while (chain.length < MAX_REPEAT_CHAIN) {
    const next = buildRepeatStrokes(current, repeatMode);
    const nextMaxX = Math.max(...next.flatMap((s) => samplePath(s.d).map((p) => p[0])));
    if (nextMaxX > rowWidthUnits) break;
    chain.push({ strokes: next, startPoints: startPointsFor(next, repeatMode) });
    current = next;
  }
  return chain;
}

// read_lines' "Элементы букв" option: one element per row on the SAME dense grid
// layoutTextIntoRows uses (rowIndex=i), at its real captured scale unless that scale would
// overrun the row's own real headroom (WIDE_HEADROOM/NARROW_HEADROOM above), in which case
// it's shrunk just enough to fit. PrintPageView.jsx's ordinary
// paginateRows/PRINT_ROWS_PER_PAGE/ruling apply unchanged, no element-specific case at all.
// `rowWidthUnits` (required, same convention as layoutTextIntoRows) bounds buildRepeatChain --
// see its own comment.
export function layoutElementLinesIntoRows(lines, elementsByLabel, rowWidthUnits) {
  const placed = lines.map((elementId, i) => {
    const rowIndex = i;
    const element = elementsByLabel.get(elementId);
    if (!element) {
      return { word: elementId, rowIndex, x: 0, segments: [] };
    }
    const narrow = isNarrowElement(element);
    const targetLine = narrow ? NARROW_TARGET_LINE : WIDE_TARGET_LINE;
    const headroom = narrow ? NARROW_HEADROOM : WIDE_HEADROOM;
    const ys = element.strokes.flatMap((s) => samplePath(s.d).map((p) => p[1]));
    const elementMinY = Math.min(...ys);
    const elementMaxY = Math.max(...ys);
    // Shrink only if the element's own real height would overrun its row's actual
    // headroom -- never scale an already-fitting element up.
    const scale = Math.min(1, headroom / (elementMaxY - elementMinY));
    const translateY = targetLine - elementMaxY * scale;
    const strokes = element.strokes.map((s) => ({
      d: transformPathD(s.d, { scaleX: scale, scaleY: scale, translateY }),
    }));
    const repeatMode = element.repeatMode ?? "spaced";
    // See startPointsFor's own comment: "joined" elements (заборчики) collapse to a single
    // start dot -- their multiple captured strokes are a hand-capture artifact (drawn under a
    // straightedge on a phone, forcing a pen-lift per segment), not a real multi-part motion.
    const startPoints = startPointsFor(strokes, repeatMode);
    // One small direction arrow per stroke too, at its own midpoint (never the start
    // point, so it never sits on top of the start dot) -- shows which way the pen moves,
    // per the user's explicit ask (2026-09-18): "маленькие красные стрелочки по
    // направлению написания", restored the same day after a brief removal once the user
    // clarified this page is a printed worksheet (no on-screen animation to show direction
    // instead) -- on paper, an arrow is the only way to indicate stroke direction at all.
    // Offset to one side of the stroke (not sitting directly on top of the ink): shifted
    // perpendicular to the travel direction by ARROW_SIDE_OFFSET, always to the SAME
    // relative side (a deterministic function of the angle, not left-or-right at random),
    // so it reads as a consistent convention across every stroke.
    const directionArrows = strokes.map((s) => {
      const tangent = getMidpointTangent(s.d);
      if (!tangent) return null;
      const rad = (tangent.angleDeg * Math.PI) / 180;
      const point = [
        tangent.point[0] + Math.sin(rad) * ARROW_SIDE_OFFSET,
        tangent.point[1] - Math.cos(rad) * ARROW_SIDE_OFFSET,
      ];
      return { point, angleDeg: tangent.angleDeg };
    });
    const repeatChain = buildRepeatChain(strokes, repeatMode, rowWidthUnits);
    // Row's own total ink extent (primary + every repeat copy) -- kept on the segment for
    // any caller that wants it (e.g. debugging/measurement); no longer drives a tap-hit-rect
    // since element rows are no longer interactive (2026-09-18, print-only worksheet target).
    const allXs = [strokes, ...repeatChain.map((c) => c.strokes)]
      .flat()
      .flatMap((s) => samplePath(s.d).map((p) => p[0]));
    const width = allXs.reduce((a, b) => (b > a ? b : a), -Infinity);
    const segment = { type: "element", xOffset: 0, strokes, width, startPoints, directionArrows, repeatChain };
    return { word: elementId, rowIndex, x: 0, segments: [segment] };
  });
  const rowCount = Math.max(lines.length, 1);
  return { placed, rowCount };
}

// "Широкая строка" (методика, часть 1) -- read_lines' `wideRows` option. Glyphs are captured on
// the capture tool's WIDE zone (wide.json: baseline y=62, top y=10, mid y=36 -- the 52-unit L1..L2
// span) and drawn here on THIS page's own wide band (TEXT_ROW_PITCH - TEXT_ROW_THIN_OFFSET = 48
// units: previous row's baseline down to this row's thin line), standing on the thin line. Pure
// affine: uniform scale about the baseline + translate, so slant and shapes are untouched.
// Each line is space-separated tokens; a token is one glyph label (и, й, ш, н, т, к, 5, 6, 7,
// 8, г1, п1) or a word of single-character letter labels joined into one continuous stroke.
const WIDE_CAPTURE_BASELINE = 62;
const WIDE_CAPTURE_SPAN = 52;
export const WIDE_ZONE_UNITS = TEXT_ROW_PITCH - TEXT_ROW_THIN_OFFSET;
// One capture-grid step (18 units = 3mm) -> one sheet-grid step (5mm): see wide.json's note.
export const WIDE_GRID_STRETCH = 1.806;
export const WIDE_SCALE = WIDE_ZONE_UNITS / WIDE_CAPTURE_SPAN;
const WIDE_BASELINE_Y = NATIVE_L3 - TEXT_ROW_THIN_OFFSET;
const WIDE_JOIN_TAN = Math.tan(((90 - 65) * Math.PI) / 180);
const WIDE_TOKEN_GAP = 36;
const WIDE_WORD_MIN_GAP = 28;
const WIDE_WORD_SPACE = 44; // a plain space between two words of a text (ink to ink, row-local units at full scale): no wider gap is left after a wide word // least visible gap between the ink of two words (row-local units at full scale)
// A glyph flagged `noJoin` (punctuation, wide.json kind "punct") stands right after the previous glyph of its token
// with this small gap, in the same pass of the pen but never joined to it by a connector, and nothing joins to it.
const WIDE_PUNCT_GAP = 6;
const WIDE_AFTER_SIGN_GAP = 14; // a letter after a sign inside the word («кое-что»): its lead-in must not read as joined to the hyphen
const STEM_ARRIVE_K = 0.5, STEM_ARRIVE_DEG = 50; // growJoins before a stem: the rebuilt connector's last control point lies this share of the chord from the stem's start, back along STEM_ARRIVE_DEG (shallower than the stem's 65°)
const OVAL_JOIN_ARRIVE_DEG = 35; // topJoins before an oval (joinLeft): the angle the exit arrives at the oval's point (the canonical connector of о ends at 35°)
const GROW_JOIN_MIN = 0.6, GROW_JOIN_MAX = 42; // growJoins: a gap in this range (row units, before the row scale) is closed by a straight piece
const WIDE_NO_EXIT_GAP = 10; // centre line to centre line after a capital with no exit (exactJoins): a clear gap, a bit wider than Boyan's own
// Capitals that follow each other («СССР», «МХАТ», «КГБ», «ИВАН»): no connector between them, each is written on its own. The next capital stands
// CAP_GAP_CELLS slant cells (owner, 2026-11-01: one) from the ink of the one before at the narrowest height, on the nearest slant line that does not
// bring it closer than CAP_GAP_MIN of that.
const CAP_GAP_CELLS = 1;
const CAP_GAP_MIN = 0.75;
const isCapitalLabel = (label) => /^\p{Lu}$/u.test(label);
const EVEN_GAP = 22; // `#v` rows: the gap after a letter (row-local units at full scale), ink to ink
const WIDE_DIGIT_GAP = 10; // between the ink of two digits of one number on a page whose snapping grid is not drawn (row-local units at full scale)
// Largest sideways nudge (native units) allowed when landing a tail on the next letter's stroke.
const WIDE_MAX_CONTACT_NUDGE = 6;
// x where a path first reaches height y (linear between samples), or null if it never does.
function pathXAtY(d, y) {
  const pts = samplePath(d, 40);
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) return x0 + ((x1 - x0) * (y - y0)) / (y1 - y0);
  }
  return null;
}
// Makes the last straight piece of a cubic path lie exactly on a given line: its end moves to the line at its own
// height, its start moves horizontally onto the line (dragging the previous curve's end and last control point along),
// so the exit rise and the next letter's first rise become ONE straight line. Returns null when the start has to
// move further than maxShift (then the caller keeps the plain nudge).
function alignLastPieceD(d, lineX, maxShift, endAt = null) {
  const segs = [];
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  for (let i = 0; i < toks.length;) {
    const c = toks[i];
    const n = c === "M" ? 2 : 6;
    segs.push({ c, v: toks.slice(i + 1, i + 1 + n).map(parseFloat) });
    i += 1 + n;
  }
  if (segs.length < 3 || segs[segs.length - 1].c !== "C") return null;
  const last = segs[segs.length - 1];
  const prev = segs[segs.length - 2];
  const pa = prev.c === "M" ? prev.v : prev.v.slice(-2);
  const end = last.v.slice(-2);
  const paNew = [lineX(pa[1]), pa[1]];
  // `endAt`: the start of the next letter when it lies LOWER than the piece's own end (е ё): the piece ends on that start, not on the
  // letter's stroke above it (owner, 2026-11-21: «соединение не протыкает е, а заканчивается строго на точке начала»)
  const endNew = endAt && endAt[1] > end[1] ? [endAt[0], endAt[1]] : [lineX(end[1]), end[1]];
  if (Math.abs(paNew[0] - pa[0]) > maxShift) return null;
  const dxs = paNew[0] - pa[0];
  if (prev.c === "C") { prev.v[2] += dxs; prev.v[4] += dxs; } else prev.v[0] += dxs;
  last.v = [paNew[0] + (endNew[0] - paNew[0]) / 3, pa[1] + (end[1] - pa[1]) / 3, paNew[0] + ((endNew[0] - paNew[0]) * 2) / 3, pa[1] + ((end[1] - pa[1]) * 2) / 3, endNew[0], endNew[1]];
  const f = (x) => Number(x.toFixed(3));
  return segs.map((sg) => `${sg.c} ${sg.v.map(f).join(" ")}`).join(" ");
}

// A letter that starts HIGH above where the previous tail ends (э, х, ж: start ~1/4 below the top line, tails end just
// over the dashed middle) is reached by bending the tail itself: its last cubic keeps its own launch, but now ends AT the
// next letter's start, arriving along that letter's opening direction -- one line of changing angle, no hop up.
const FLAT_RUN = 0.14; // how far the connection first follows the letter's bottom (fraction of the chord)
function retargetTailEndD(d, target, dirUnit, arrive = 0.5) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const segs = [];
  for (let i = 0; i < toks.length;) {
    const c = toks[i];
    const n = c === "M" ? 2 : 6;
    segs.push({ c, v: toks.slice(i + 1, i + 1 + n).map(parseFloat) });
    i += 1 + n;
  }
  if (segs.length < 2 || segs[segs.length - 1].c !== "C") return null;
  const last = segs[segs.length - 1];
  const prev = segs[segs.length - 2];
  const p0 = prev.c === "M" ? prev.v : prev.v.slice(-2);
  const chord = Math.hypot(target[0] - p0[0], target[1] - p0[1]);
  if (chord < 8 || target[0] < p0[0] + 2) return null;
  // The connection leaves the letter at its own launch point and runs a little way along the letter's bottom (almost
// merging with its path), then leaves it and goes STRAIGHT to the next start.
  const lv = [last.v[0] - p0[0], last.v[1] - p0[1]];
  const ll = Math.hypot(lv[0], lv[1]) || 1;
  const uL = [lv[0] / ll, lv[1] / ll];
  const run = chord * FLAT_RUN;
  const cd = [(target[0] - p0[0]) / chord, (target[1] - p0[1]) / chord];
  const dm = [uL[0] * 0.7 + cd[0] * 0.3, uL[1] * 0.7 + cd[1] * 0.3];
  const dml = Math.hypot(dm[0], dm[1]) || 1;
  const D = [p0[0] + (dm[0] / dml) * run, p0[1] + (dm[1] / dml) * run];
  const tl = Math.hypot(target[0] - D[0], target[1] - D[1]) || 1;
  const uT = [(target[0] - D[0]) / tl, (target[1] - D[1]) / tl];
  const um = [uL[0] + uT[0], uL[1] + uT[1]];
  const uml = Math.hypot(um[0], um[1]) || 1;
  const k = run * 0.35;
  last.v = [p0[0] + uL[0] * k, p0[1] + uL[1] * k, D[0] - (um[0] / uml) * k, D[1] - (um[1] / uml) * k, D[0], D[1]];
  // a gentle final bend: the last third eases into the opening direction of the next letter instead of arriving dead straight
  // `arrive` (glyph.joinArrive, default 0.5): how much of that bend follows the letter's opening direction rather than the chord; 1 = the
  // connector enters along the opening direction, with its whole curve (ъ: no bend where it meets the flag)
  const ua = dirUnit ? [uT[0] * (1 - arrive) + dirUnit[0] * arrive, uT[1] * (1 - arrive) + dirUnit[1] * arrive] : uT; // no dirUnit: arrive dead straight
  const ual = Math.hypot(ua[0], ua[1]) || 1;
  segs.push({ c: "C", v: [D[0] + (um[0] / uml) * tl * 0.15, D[1] + (um[1] / uml) * tl * 0.15, target[0] - (ua[0] / ual) * tl * 0.4, target[1] - (ua[1] / ual) * tl * 0.4, target[0], target[1]] });
  const f = (x) => Number(x.toFixed(3));
  return segs.map((sg) => `${sg.c} ${sg.v.map(f).join(" ")}`).join(" ");
}

// The first BEND_AT of the last cubic of a connector stays exactly as captured (its straight rise), only the rest bends: it eases from that direction into
// `dirUnit`, so the pen arrives along the opening direction of the next letter (`joinSmooth`, ч). The length of the connector does not change.
const BEND_AT = 0.62; // the larger the turn, the more of the curve is bent (BEND_AT is the share kept as captured at turns up to 30 degrees)
// `meta.script.topJoins` (the Kazakh variant, owner 2026-10-31: «исходящие концы п, р и почти всех, кто выходит снизу до серединного пунктира, делаем вогнутыми, и они приходят
// в верхнюю точку следующей буквы»): the last cubic of an exit that is a part of the letter's stroke (п р и н т к ш …) becomes ONE concave curve from its own start (the foot of
// the letter) up to the top point of the next letter: it leaves the foot flat (LEAVE degrees above the row), then bends up and arrives at ARRIVE degrees, which is flatter than
// the slant of the stem it joins (65), so the curve stays on the left of that stem and never crosses it.
const TOP_JOIN_LEAVE_DEG = 12, TOP_JOIN_ARRIVE_DEG = 50;
function topJoinD(d, target, arriveDir = null, descender = false, straight = false) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const segs = [];
  for (let i = 0; i < toks.length;) {
    const c = toks[i];
    const n = c === "M" ? 2 : 6;
    segs.push({ c, v: toks.slice(i + 1, i + 1 + n).map(parseFloat) });
    i += 1 + n;
  }
  if (segs.length < 2 || segs[segs.length - 1].c !== "C") return null;
  const prev = segs[segs.length - 2];
  const p0 = prev.c === "M" ? prev.v : prev.v.slice(-2);
  const chord = Math.hypot(target[0] - p0[0], target[1] - p0[1]);
  if (chord < 8 || target[0] < p0[0] + 4) return null;
  if (straight) {
    // `meta.script.topJoinsStraight` (ү ұ з, owner 2026-10-31: «выход прямым, без параболы»): a straight line from the start of the last cubic to the top point of the next letter
    const f1 = (x) => Number(x.toFixed(3));
    segs[segs.length - 1].v = [p0[0] + (target[0] - p0[0]) / 3, p0[1] + (target[1] - p0[1]) / 3, p0[0] + (2 * (target[0] - p0[0])) / 3, p0[1] + (2 * (target[1] - p0[1])) / 3, target[0], target[1]];
    return segs.map((sg) => `${sg.c} ${sg.v.map(f1).join(" ")}`).join(" ");
  }
  const rad = (a) => (a * Math.PI) / 180;
  // it leaves along the way the hook of the letter itself arrives at that point (no kink where the two meet: owner 2026-10-31, «без деформирующих изгибов»)
  let ul = [Math.cos(rad(TOP_JOIN_LEAVE_DEG)), -Math.sin(rad(TOP_JOIN_LEAVE_DEG))];
  if (prev.c === "C") {
    const tx = p0[0] - prev.v[2], ty = p0[1] - prev.v[3], tl = Math.hypot(tx, ty);
    if (tl > 1e-6 && tx > 0 && ty < 0) ul = [tx / tl, ty / tl];
    // the tip of a straight descender (ү ұ): the pen turns round at a point and goes back up along the descender itself («сначала идёт снизу почти по наклонной, потом изгибается»)
    else if (tl > 1e-6 && tx < 0 && ty > 0) ul = [-tx / tl, -ty / tl];
    else if (descender) return null; // a loop's own tail (у д з): not rebuilt
  } else if (descender) return null;
  const ua = arriveDir ?? [Math.cos(rad(TOP_JOIN_ARRIVE_DEG)), -Math.sin(rad(TOP_JOIN_ARRIVE_DEG))];
  const k1 = chord * 0.34, k2 = chord * 0.4;
  segs[segs.length - 1].v = [p0[0] + ul[0] * k1, p0[1] + ul[1] * k1, target[0] - ua[0] * k2, target[1] - ua[1] * k2, target[0], target[1]];
  const f = (x) => Number(x.toFixed(3));
  return segs.map((sg) => `${sg.c} ${sg.v.map(f).join(" ")}`).join(" ");
}
// the first top of a stroke (л м: the stroke starts low, at the foot of its first leg, and the first peak is where a join from the letter before is aimed: owner 2026-10-31)
function firstTopOf(d, scale) {
  const ap = samplePath(d, 200);
  let best = ap[0], seen = false;
  for (const q of ap) {
    if (q[1] < best[1]) best = q;
    if (best[1] < ap[0][1] - 10 * scale) seen = true;
    if (seen && q[1] > best[1] + 8 * scale) break;
  }
  return seen ? best : null;
}
// л м (owner 2026-10-31, his sketch): they start with a small stub going down to the foot of their first leg, then go up it. A join from the letter before runs into the first leg
// AT THE HEIGHT `yLevel` (the middle dashed line, where the Russian join ends) and goes up along it: the stroke is cut there, the stub and the lower part of the leg are not written.
// Returns the point on the leg, the direction of the leg and the rest of the path.
function cutLegAtLevel(d, yLevel) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const segs = [];
  for (let i = 0; i < toks.length;) {
    const c = toks[i];
    const n = c === "M" ? 2 : 6;
    segs.push({ c, v: toks.slice(i + 1, i + 1 + n).map(parseFloat) });
    i += 1 + n;
  }
  if (segs.length < 2 || segs[0].c !== "M") return null;
  let p0 = segs[0].v, down = false;
  for (let si = 1; si < segs.length; si += 1) {
    const [x1, y1, x2, y2, x3, y3] = segs[si].v;
    const P = [p0, [x1, y1], [x2, y2], [x3, y3]];
    const at = (t) => { const u = 1 - t; return [u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]]; };
    let prev = at(0);
    for (let k = 1; k <= 48; k += 1) {
      const t = k / 48, q = at(t);
      if (q[1] > yLevel + 3) down = true;                                     // the stub has gone below the level: from here on we look for the way back up
      if (down && prev[1] > yLevel && q[1] <= yLevel) {
        let lo = (k - 1) / 48, hi = t;
        for (let it = 0; it < 24; it += 1) { const mid = (lo + hi) / 2; if (at(mid)[1] > yLevel) lo = mid; else hi = mid; }
        const tk = (lo + hi) / 2;
        const lerp = (a, b) => [a[0] + (b[0] - a[0]) * tk, a[1] + (b[1] - a[1]) * tk];
        const a1 = lerp(P[0], P[1]), a2 = lerp(P[1], P[2]), a3 = lerp(P[2], P[3]);
        const b1 = lerp(a1, a2), b2 = lerp(a2, a3);
        const pt = lerp(b1, b2);
        const f = (x) => String(Number(x.toFixed(3)));
        const rest = `M ${f(pt[0])} ${f(pt[1])} C ${[b2, a3, [x3, y3]].flat().map(f).join(" ")} ${segs.slice(si + 1).map((sg) => `${sg.c} ${sg.v.map(f).join(" ")}`).join(" ")}`.trim();
        const after = samplePath(rest, 60).find((r) => Math.hypot(r[0] - pt[0], r[1] - pt[1]) > 6);
        const dl = after ? Math.hypot(after[0] - pt[0], after[1] - pt[1]) : 1;
        return { pt, dir: after ? [(after[0] - pt[0]) / dl, (after[1] - pt[1]) / dl] : [0.4, -0.9], rest };
      }
      prev = q;
    }
    p0 = [x3, y3];
  }
  return null;
}
// Cuts a path at the point of it that lies nearest to `pt` (the part before that point is dropped): returns { pt, rest }.
// After a capital, into an oval letter (a c d g o …; the Slovene school hand, `meetJoins.capLeadIn`, docs/propis2-sl.md steps 4у–4ф):
// the join runs along the trajectory of the capital's join into u — the lead-in of the `capLeadIn` letter set where it meets the
// capital's exit (end E, direction tE; `prefix`: what of the join is drawn before E, the retrace up a capital's curl) — until it
// crosses the letter's rising left side above the middle of the x-height. Returns where the letter starts and the join, or null.
function capLeadInTrail(glyphsByLabel, scale, E, tE0, prefix, pts, k, start0) {
  const lead = glyphsByLabel?.script?.meetJoins?.capLeadIn;
  if (!lead || !glyphsByLabel.get(lead) || k < 2) return null;
  const xh = WIDE_ZONE_UNITS * scale;
  const up = samplePath(wideGlyphLocal(glyphsByLabel.get(lead), scale).strokes[0].d, 120);
  let uk = 0;
  for (let i = 1; i < up.length; i += 1) { if (up[i][1] > up[uk][1] + 0.5 * scale) break; if (up[i][1] <= up[uk][1]) uk = i; }
  if (!(uk > 0 && E[1] > up[uk][1] + 3 * scale)) return null;
  // where the exit runs into that lead-in — as the mid-exit join finds it (an exit below the line, J: into the lead-in's foot)
  const tE = nlsUnit(...tE0);
  const ang = (v) => Math.atan2(-v[1], v[0]);
  let best = null;
  for (let q = 1; q < uk; q += 1) {
    if (up[q][1] > E[1] - 0.03 * xh) continue;
    const tq = nlsUnit(up[q + 1][0] - up[q - 1][0], up[q + 1][1] - up[q - 1][1]);
    if (tq[1] > -0.2) continue;
    const score = Math.abs(ang(tq) - ang(tE)) + 0.004 * (E[1] - up[q][1]) / scale;
    if (!best || score < best.score) best = { q, tq, score };
  }
  if (!best) return null;
  const sx = E[0] + best.tq[0] * ((E[1] - up[best.q][1]) / -best.tq[1]) - up[best.q][0];
  const trail = [E, ...up.slice(best.q, uk + 1).map((p) => [p[0] + sx, p[1]])];
  const xAt = (y) => {
    for (let i = 1; i < trail.length; i += 1) if (trail[i][1] <= y && trail[i - 1][1] >= y) {
      const t = (trail[i - 1][1] - y) / ((trail[i - 1][1] - trail[i][1]) || 1);
      return { x: trail[i - 1][0] + (trail[i][0] - trail[i - 1][0]) * t, i, d: nlsUnit(trail[i][0] - trail[i - 1][0], trail[i][1] - trail[i - 1][1]) };
    }
    return null;
  };
  // the crossing: on the letter's rising left side, above the middle of the x-height, where the two run most alike
  const base = pts[0][1];
  let pick = null;
  for (let j = 1; j < k; j += 1) {
    const y = pts[j][1];
    if (y > base - 0.5 * xh || y < base - 0.9 * xh) continue;
    const tr = xAt(y);
    if (!tr) continue;
    const tj = nlsUnit(pts[j + 1][0] - pts[j - 1][0], pts[j + 1][1] - pts[j - 1][1]);
    const a = Math.abs(ang(tj) - ang(tr.d));
    if (!pick || a < pick.a) pick = { j, a, tr, tj };
  }
  if (!pick) return null;
  const X = [pick.tr.x, pts[pick.j][1]];
  return { want: X[0] - pts[pick.j][0] + start0, join: { type: "join", P: pts[pick.j], t: pick.tj, path: [...prefix, ...trail.slice(0, pick.tr.i), X], exact: true, from: prefix[0] ?? E } };
}

function cutPathNear(d, pt, firstWithin = null) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const segs = [];
  for (let i = 0; i < toks.length;) {
    const c = toks[i];
    const n = c === "M" ? 2 : 6;
    segs.push({ c, v: toks.slice(i + 1, i + 1 + n).map(parseFloat) });
    i += 1 + n;
  }
  if (segs.length < 2 || segs[0].c !== "M") return null;
  let p0 = segs[0].v, best = null;
  for (let si = 1; si < segs.length; si += 1) {
    const [x1, y1, x2, y2, x3, y3] = segs[si].v;
    const P = [p0, [x1, y1], [x2, y2], [x3, y3]];
    const at = (t) => { const u = 1 - t; return [u * u * u * P[0][0] + 3 * u * u * t * P[1][0] + 3 * u * t * t * P[2][0] + t * t * t * P[3][0], u * u * u * P[0][1] + 3 * u * u * t * P[1][1] + 3 * u * t * t * P[2][1] + t * t * t * P[3][1]]; };
    for (let k = 0; k <= 96; k += 1) {
      const q = at(k / 96), dd = Math.hypot(q[0] - pt[0], q[1] - pt[1]);
      if (!best || dd < best.dd) best = { dd, si, t: k / 96, P };
    }
    // `firstWithin`: the FIRST place along the path that comes that near (a path that passes the same point twice, the Slovene a: its top)
    if (firstWithin != null && best.dd <= firstWithin) break;
    p0 = [x3, y3];
  }
  if (!best) return null;
  const { si, t, P } = best;
  const lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const a1 = lerp(P[0], P[1]), a2 = lerp(P[1], P[2]), a3 = lerp(P[2], P[3]);
  const b1 = lerp(a1, a2), b2 = lerp(a2, a3);
  const q = lerp(b1, b2);
  const f = (x) => String(Number(x.toFixed(3)));
  return { pt: q, rest: `M ${f(q[0])} ${f(q[1])} C ${[b2, a3, P[3]].flat().map(f).join(" ")} ${segs.slice(si + 1).map((sg) => `${sg.c} ${sg.v.map(f).join(" ")}`).join(" ")}`.trim() };
}
function bendTailEndD(d, target, dirUnit) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const n = toks.length;
  if (n < 9 || toks[n - 7] !== "C") return null;
  const v = [...toks.slice(n - 9, n - 7), ...toks.slice(n - 6)].map(parseFloat); // p0 (x y), c1, c2, end
  if (v.length !== 8) return null;
  const [p0, c1, c2] = [[v[0], v[1]], [v[2], v[3]], [v[4], v[5]]];
  const ea = Math.atan2(target[1] - c2[1], target[0] - c2[0]), da = Math.atan2(dirUnit[1], dirUnit[0]);
  const turn = (Math.abs(((ea - da + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 180) / Math.PI; // the corner the captured end would make with the next letter's opening
  const at = Math.min(BEND_AT, Math.max(0.15, BEND_AT - (turn - 30) * 0.012));
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  // de Casteljau at t = BEND_AT: the left part is the captured curve itself
  const e = [target[0], target[1]];
  const a1 = lerp(p0, c1, at), a2 = lerp(c1, c2, at), a3 = lerp(c2, e, at);
  const b1 = lerp(a1, a2, at), b2 = lerp(a2, a3, at);
  const m = lerp(b1, b2, at);
  const tl = Math.hypot(b2[0] - b1[0], b2[1] - b1[1]) || 1;
  const tu = [(b2[0] - b1[0]) / tl, (b2[1] - b1[1]) / tl];
  const rest = Math.hypot(e[0] - m[0], e[1] - m[1]);
  if (rest < 2) return null;
  const f = (x) => String(Number(x.toFixed(3)));
  const head = toks.slice(0, n - 7).join(" ");
  const seg1 = `C ${[a1, b1, m].flat().map(f).join(" ")}`;
  const seg2 = `C ${[[m[0] + tu[0] * rest * 0.3, m[1] + tu[1] * rest * 0.3], [e[0] - dirUnit[0] * rest * 0.4, e[1] - dirUnit[1] * rest * 0.4], e].flat().map(f).join(" ")}`;
  return `${head} ${seg1} ${seg2}`;
}

// The apex of the first rise of a path: where it first stops going up (the top of the stem of ч, the point its flag turns at). Returns the point, the
// direction of the rise into it and the path continued from there (the rise itself is cut off), or null when the path does not rise and turn.
function cutAtApex(d) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const segs = [];
  for (let i = 0; i < toks.length;) {
    const c = toks[i];
    const n = c === "M" ? 2 : 6;
    segs.push({ c, v: toks.slice(i + 1, i + 1 + n).map(parseFloat) });
    i += 1 + n;
  }
  if (segs.length < 2 || segs[0].c !== "M") return null;
  const start = segs[0].v;
  let p0 = start, falling = false;
  for (let si = 1; si < segs.length; si += 1) {
    const [x1, y1, x2, y2, x3, y3] = segs[si].v;
    const at = (t) => { const u = 1 - t; return [u * u * u * p0[0] + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * p0[1] + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]; };
    let prev = at(0);
    for (let k = 1; k <= 24; k += 1) {
      const t = k / 24, q = at(t);
      if (q[1] < prev[1] - 1e-6) falling = true; // y decreasing = going up the page
      else if (falling && q[1] > prev[1] + 1e-6) {
        const tk = (k - 1) / 24, u = 1 - tk;
        const lerp = (a, b) => [a[0] + (b[0] - a[0]) * tk, a[1] + (b[1] - a[1]) * tk];
        const a1 = lerp(p0, [x1, y1]), a2 = lerp([x1, y1], [x2, y2]), a3 = lerp([x2, y2], [x3, y3]);
        const b1 = lerp(a1, a2), b2 = lerp(a2, a3);
        const apex = lerp(b1, b2);
        void u;
        const dl = Math.hypot(apex[0] - start[0], apex[1] - start[1]) || 1;
        const f = (x) => String(Number(x.toFixed(3)));
        const head = `M ${f(apex[0])} ${f(apex[1])} C ${[b2, a3, [x3, y3]].flat().map(f).join(" ")}`;
        const tail = segs.slice(si + 1).map((sg) => `${sg.c} ${sg.v.map(f).join(" ")}`).join(" ");
        return { apex, dir: [(apex[0] - start[0]) / dl, (apex[1] - start[1]) / dl], rest: `${head} ${tail}`.trim() };
      }
      prev = q;
    }
    p0 = [x3, y3];
  }
  return null;
}

// y where the last cubic of a path starts (the loop of a descender: the tail runs from deep under the line to the exit)
function lastCubicStartY(d) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const n = toks.length;
  return toks.length >= 14 && toks[n - 7] === "C" ? parseFloat(toks[n - 8]) : -Infinity;
}

// The last cubic's end (and its second control, by the same amount) moved onto `target`: the shape is kept.
// the last cubic turned and scaled round its own start so that it ends at `target`: the curve keeps its shape (moveTailEndD below drags only
// the end and its handle, which kinks the curve when the end moves far, ь ъ before е)
function swingTailEndD(d, target) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const n = toks.length;
  if (n < 10 || toks[n - 7] !== "C") return null;
  const p0 = [parseFloat(toks[n - 9]), parseFloat(toks[n - 8])];
  const e = [parseFloat(toks[n - 2]), parseFloat(toks[n - 1])];
  const vx = e[0] - p0[0], vy = e[1] - p0[1], wx = target[0] - p0[0], wy = target[1] - p0[1];
  const L2 = vx * vx + vy * vy;
  if (L2 < 1e-9) return null;
  const a = (wx * vx + wy * vy) / L2, b = (wy * vx - wx * vy) / L2; // the complex ratio w / v
  const out = toks.slice();
  const f = (x) => String(Number(x.toFixed(3)));
  for (let k = n - 6; k < n; k += 2) {
    const x = parseFloat(toks[k]) - p0[0], y = parseFloat(toks[k + 1]) - p0[1];
    out[k] = f(p0[0] + a * x - b * y); out[k + 1] = f(p0[1] + b * x + a * y);
  }
  return out.join(" ");
}
function moveTailEndD(d, target) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  if (toks.length < 7 || toks[toks.length - 7] !== "C") return null;
  const n = toks.length;
  const dx = target[0] - parseFloat(toks[n - 2]), dy = target[1] - parseFloat(toks[n - 1]);
  const out = toks.slice();
  const f = (x) => String(Number(x.toFixed(3)));
  out[n - 4] = f(parseFloat(toks[n - 4]) + dx); out[n - 3] = f(parseFloat(toks[n - 3]) + dy);
  out[n - 2] = f(target[0]); out[n - 1] = f(target[1]);
  return out.join(" ");
}

// the first curve of a path alone ("M x y C ..."): a `touchFirstLine` glyph (propis2 т) is met by the connector of the letter before on its first
// stem only. The arch rise of т leaves that stem at the bottom and runs ~1.5 units to the right of it at the height where a connector arrives,
// the connector then ended ON THE RISE, past the stem, and the pen went from there to the top of the stem at a different angle.
function firstCurveD(d) {
  const toks = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  return toks[0] === "M" && toks[3] === "C" ? toks.slice(0, 10).join(" ") : d;
}

// The first line of the grid to the right of the line `x` stands on (probing with growing steps: the grid's step is not known here)
function nextLineRight(snapX, rowIndex, x, y) {
  for (let d = 1; d <= 128; d *= 2) { const b = snapX(rowIndex, x + d, y); if (b > x + 1e-6) return b; }
  return x;
}

// Where a glyph (its `local` strokes) may start to keep `gap` clear of the strokes before it at every height the two share, give or take a
// little. `bandTop`: besides, clear of all the ink before it from that height down to the baseline (a low mark never slips under a letter).
const DIGIT_CLEAR = 12, MARK_CLEAR = 7; // row units at full scale
function clearStart(before, local, gap, bandTop = null) {
  const REACH = 8; // heights this near count as shared
  const rows = new Map();
  let need = -Infinity, minX = Infinity;
  for (const m of local.strokes) for (const [x] of samplePath(m.d, 40)) minX = Math.min(minX, x);
  for (const m of before) for (const [x, y] of samplePath(m.d, 60)) {
    const k = Math.round(y); rows.set(k, Math.max(rows.get(k) ?? -Infinity, x));
    if (bandTop !== null && y >= bandTop && y <= WIDE_BASELINE_Y + 2) need = Math.max(need, x - minX);
  }
  for (const m of local.strokes) for (const [x, y] of samplePath(m.d, 40)) {
    for (let k = Math.round(y) - REACH; k <= Math.round(y) + REACH; k += 1) if (rows.has(k)) need = Math.max(need, rows.get(k) - x);
  }
  return need + gap + local.start[0];
}

function pathXsAtY(d, y) {
  const pts = samplePath(d, 40);
  const xs = [];
  for (let i = 1; i < pts.length; i += 1) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if ((y0 - y) * (y1 - y) <= 0 && y0 !== y1) xs.push(x0 + ((x1 - x0) * (y - y0)) / (y1 - y0));
  }
  return xs;
}
const WIDE_LEFT_PAD = 6;

function wideTransform(d, originX) {
  // origin (stroke start of the glyph) -> x=0 of the glyph's local frame, then scale about the
  // capture baseline and drop onto this page's thin line.
  return transformPathD(d, {
    scaleX: WIDE_SCALE,
    scaleY: WIDE_SCALE,
    translateX: -originX * WIDE_SCALE,
    translateY: WIDE_BASELINE_Y - WIDE_CAPTURE_BASELINE * WIDE_SCALE,
  });
}

// Letters' tops and bottoms must sit ON the band's lines (capture frame: top y=10, baseline y=62). The hand-captured
// outlines stop 0-3 units short, so the whole letter is stretched vertically to fill [10, 62] -- but along the slant
// (x slides with y, x' = x + (y - y') * tan25), so every point stays on its own grid line and the stems stay on the grid.
// Only small corrections are made (otherwise the glyph is left alone); descenders (р) and elements are not touched.
// (exported for the review sheets, tools/propis2/parts-review: they must show a letter as the rows stand it)
const WIDE_CAPTURE_TOP = 10;
const WIDE_CAPTURE_CAP_TOP = -42; // top of a capital letter (and of a digit) in the capture
function mapCubicPoints(d, fn) {
  const t = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  const out = [];
  for (let i = 0; i < t.length;) {
    if (t[i] === "M" || t[i] === "C") { out.push(t[i]); i += 1; continue; }
    const [x, y] = fn(parseFloat(t[i]), parseFloat(t[i + 1]));
    out.push(Number(x.toFixed(3)), Number(y.toFixed(3)));
    i += 2;
  }
  return out.join(" ");
}
export function normalizeLetterExtremes(glyph) {
  const cubic = glyph.strokes.map((s) => toCubicPathD(s.d));
  if (!/^[\u0400-\u04FF]/.test(glyph.label ?? "") || glyph.descender || glyph.label === "р" || glyph.noNormalize) return cubic;
  let top = Infinity, bottom = -Infinity;
  for (const d of cubic) {
    const ys = samplePath(d, 60).map((q) => q[1]);
    const lo = Math.min(...ys), hi = Math.max(...ys);
    if (lo < 8) continue; // accents / breves above the band do not count
    top = Math.min(top, lo); bottom = Math.max(bottom, hi);
  }
  if (!Number.isFinite(top) || Math.abs(top - WIDE_CAPTURE_TOP) > 4 || Math.abs(bottom - WIDE_CAPTURE_BASELINE) > 6) return cubic;
  const a = (WIDE_CAPTURE_BASELINE - WIDE_CAPTURE_TOP) / (bottom - top);
  const b = WIDE_CAPTURE_TOP - top * a;
  const tan = Math.tan((25 * Math.PI) / 180);
  return cubic.map((d) => mapCubicPoints(d, (x, y) => { const y2 = a * y + b; return [x + (y - y2) * tan, y2]; }));
}

// Moves the end of a cubic path up to height targetY by sliding its last control point and end point along the
// end tangent (no-op when it already ends at or above targetY, or does not rise at its end).
function liftEndToD(d, targetY) {
  const tokens = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
  let lastC = -1;
  for (let i = 0; i < tokens.length; i += 1) if (tokens[i] === "C") lastC = i;
  if (lastC < 0) return d;
  const n = tokens.map((t) => (t === "M" || t === "C" ? t : parseFloat(t)));
  const c2 = [n[lastC + 3], n[lastC + 4]];
  const end = [n[lastC + 5], n[lastC + 6]];
  if (end[1] <= targetY) return d;
  const dir = [end[0] - c2[0], end[1] - c2[1]];
  const len = Math.hypot(dir[0], dir[1]);
  if (len < 1e-6 || dir[1] >= -1e-6) return d;
  const t = (end[1] - targetY) / (-dir[1] / len);
  const shift = [(dir[0] / len) * t, (dir[1] / len) * t];
  if (Math.hypot(shift[0], shift[1]) > 8) return d;
  n[lastC + 3] = Number((c2[0] + shift[0]).toFixed(3)); n[lastC + 4] = Number((c2[1] + shift[1]).toFixed(3));
  n[lastC + 5] = Number((end[0] + shift[0]).toFixed(3)); n[lastC + 6] = Number((end[1] + shift[1]).toFixed(3));
  return n.join(" ");
}

// The local geometry of a glyph depends only on the glyph and the scale, and a repeated row asks for it once per copy:
// computed once per (glyph object, scale). Callers must treat the result as read-only.
const WIDE_LOCAL_CACHE = new WeakMap();
export function wideGlyphLocal(glyph, scale = 1) {
  let byScale = WIDE_LOCAL_CACHE.get(glyph);
  if (!byScale) { byScale = new Map(); WIDE_LOCAL_CACHE.set(glyph, byScale); }
  if (!byScale.has(scale)) byScale.set(scale, wideGlyphLocalCompute(glyph, scale));
  return byScale.get(scale);
}

// `propis2`, squared paper: a digit stands in ONE cell, as tall as the cell, with the slant of the copybook (65deg, as the school
// digit «1» runs from the top right corner of its cell to the middle of the bottom side), against the RIGHT side of its cell. The
// glyph as laid out for the row (`scale`) is unslanted, brought down to the cell's height, scaled across the slant and leaned again,
// all about the baseline. How much across the slant: so that the digit spans CELL_DIGIT_SPAN of the cell's width ON PAPER (not across
// the slant: a 7 is mostly its top bar, its stem runs along the slant and adds no width, a 0 is all oval). The signs share one scale,
// so that the bar of +, the minus and the bars of = are equally long (CELL_SIGN_BAR of a cell).
const CELL_DIGIT_SPAN = { default: 0.78, "№1": 0.55, "№4": 0.7, "№7": 0.6 };
const CELL_SIGN_BAR = 0.55;
const isCellSign = (label) => /^№[^0-9]/.test(label ?? "");
const CELL_LOCAL_CACHE = new WeakMap();
export function cellGlyphLocal(glyph, scale, cellSize) {
  let byKey = CELL_LOCAL_CACHE.get(glyph);
  if (!byKey) { byKey = new Map(); CELL_LOCAL_CACHE.set(glyph, byKey); }
  const key = `${scale}|${cellSize}`;
  if (!byKey.has(key)) {
    const base = wideGlyphLocal(glyph, scale);
    // `upright` (the English print digits and signs, tools/latin_letters/glyphs): drawn upright, they are not unslanted and leaned again
    const t0 = glyph.upright ? 0 : Math.tan((25 * Math.PI) / 180);
    const ky = cellSize / ((WIDE_CAPTURE_BASELINE - WIDE_CAPTURE_CAP_TOP) * WIDE_SCALE * scale);
    const mapWith = (k) => (x, y) => { const h = WIDE_BASELINE_Y - y; return [k * (x - h * t0) + ky * h * t0, WIDE_BASELINE_Y - ky * h]; };
    let kx;
    if (isCellSign(glyph.label) && !glyph.upright) {
      // the bars of the signs are two cells of the slant grid long in the glyph data (build_digit_glyphs.py), 60 units at scale 1
      kx = (CELL_SIGN_BAR * cellSize) / (2 * TEXT_ROW_WIDE_DIAGONAL_SPACING * scale);
    } else {
      const pts = base.strokes.flatMap((st) => samplePath(st.d, 60));
      const span = (k) => { const m = mapWith(k); const xs = pts.map(([x, y]) => m(x, y)[0]); return Math.max(...xs) - Math.min(...xs); };
      const want = (glyph.cellSpan ?? CELL_DIGIT_SPAN[glyph.label] ?? CELL_DIGIT_SPAN.default) * cellSize; // `cellSpan`: a language's own digits, as wide as its sample
      let lo = 0.05, hi = 3;
      for (let i = 0; i < 30; i += 1) { const mid = (lo + hi) / 2; if (span(mid) < want) lo = mid; else hi = mid; }
      kx = lo;
    }
    const map = mapWith(kx);
    const strokes = base.strokes.map((st) => ({ ...st, d: mapCubicPoints(st.d, map) }));
    const xs = strokes.flatMap((st) => samplePath(st.d).map((q) => q[0]));
    byKey.set(key, { ...base, strokes, tail: null, start: getPathEndpoints(strokes[0].d).start, end: getPathEndpoints(strokes[base.exitStrokeIndex].d).end, contactDx: 0, minX: Math.min(...xs), maxX: Math.max(...xs) });
  }
  return byKey.get(key);
}

function wideGlyphLocalCompute(glyph, scale = 1) {
  if (glyph.local) return glyph.local(scale); // a run of a hand with its own forms and joins (handWords.js)
  // Per-glyph horizontal stretch (wide.json `stretch`, default 1): the captured letters are
  // narrower than the workbook's (measured ~1.5x on п/т), widened with the slant kept at 65deg.
  const stretch = glyph.stretch ?? 1;
  const cubic = normalizeLetterExtremes(glyph).map((d) =>
    stretchKeepSlantPathD(d, stretch, 90 - 65, WIDE_CAPTURE_BASELINE));
  const originX = getPathEndpoints(cubic[0]).start[0];
  // narrow rows: the same glyph scaled about its baseline (slants keep their angle, cell shrinks with it)
  const strokes = cubic.map((d) => ({ d: scale === 1 ? wideTransform(d, originX) : transformPathD(wideTransform(d, originX), { scaleX: scale, scaleY: scale, translateY: WIDE_BASELINE_Y * (1 - scale) }) }));
  // `tailStroke`: a connector that exists only when another letter follows in the word (Г, Р: it leaves the
  // lowest point of the stem). Split off here so the standalone glyph is unchanged; the layout appends it on demand.
  let tail = null;
  if (Number.isInteger(glyph.tailStroke) && strokes[glyph.tailStroke]) tail = strokes.splice(glyph.tailStroke, 1)[0];
  // `tailSplit` (stroke index): the stroke's LAST cubic is the connector rise appended to the letter (о, с, ю...): it is cut off and
  // handled like a `tailStroke`, so the letter alone is written without it and with it only when another letter follows.
  if (!tail && Number.isInteger(glyph.tailSplit) && strokes[glyph.tailSplit]) {
    const tokens = strokes[glyph.tailSplit].d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
    // `tailSplitCount` (default 1): how many of the last cubics make up the connector (ь: the whole rise from the bottom of its loop)
    const cs = [];
    for (let i = 0; i < tokens.length; i += 1) if (tokens[i] === "C") cs.push(i);
    const lastC = cs.length ? cs[Math.max(0, cs.length - (glyph.tailSplitCount ?? 1))] : -1;
    if (lastC > 3) {
      const from = tokens.slice(lastC - 2, lastC).join(" "); // the end point of the body = the start of the connector
      tail = { d: `M ${from} ${tokens.slice(lastC).join(" ")}` };
      strokes[glyph.tailSplit] = { d: tokens.slice(0, lastC).join(" ") };
    }
  }
  const liftTail = Boolean(tail) && Boolean(glyph.tailLift);
  // Letters' exit rises must end ABOVE the dashed middle line (as in the workbook), never on or under it:
  // the last cubic of the exit stroke is carried further along its own end tangent up to that height.
  if (liftTail && !glyph.noLiftExit) {
    // the connector is what the exit rise is: lift IT, not the letter's body
    const dashY = WIDE_BASELINE_Y - (WIDE_ZONE_UNITS / 2) * scale;
    tail = { d: liftEndToD(tail.d, dashY - 2.2 * scale) };
  } else if (/^[\u0400-\u04FF]/.test(glyph.label ?? "") && !glyph.noLiftExit) {
    const dashY = WIDE_BASELINE_Y - (WIDE_ZONE_UNITS / 2) * scale;
    const targetY = dashY - 2.2 * scale;
    let bi = 0, bx = -Infinity;
    strokes.forEach((st, si) => { const e = getPathEndpoints(st.d).end; if (e[0] > bx) { bx = e[0]; bi = si; } });
    if (Number.isInteger(glyph.exitStroke) && strokes[glyph.exitStroke]) bi = glyph.exitStroke; // б: the exit is its own stroke, not the flag
    strokes[bi] = { d: liftEndToD(strokes[bi].d, targetY) };
  }
  // `joinFrom` {stroke} + `joinLike` (a glyph with a connector, о) + `joinEndLike` (a glyph with the same start whose exit is the grid point
  // every connector of that kind arrives at: the mid dashed line x the next slant line): the letter is whole and ends on its own side
  // (У: the lower hook curls up-left and is part of the letter, never cut), so the connector to the next letter is a stroke of its own that
  // leaves the LOWEST point of that stroke, runs right along the bottom like о's and ends at that grid point. It exists only when a letter follows.
  if (!tail && glyph.joinFrom && glyph.joinLike && strokes[glyph.joinFrom.stroke]) {
    const like = wideGlyphLocal(glyph.joinLike, scale);
    const samples = samplePath(strokes[glyph.joinFrom.stroke].d, 80);
    let iLow = 0;
    samples.forEach((q, i) => { if (q[1] > samples[iLow][1] + 1e-6) iLow = i; });
    const low = samples[iLow];
    if (like.tail) {
      const likeStart = getPathEndpoints(like.tail.d).start;
      const likeEnd = getPathEndpoints(like.tail.d).end;
      // the curve of the borrowed connector, its end moved onto the grid point (the same for every letter that starts like this one)
      const endX = glyph.joinEndLike ? wideGlyphLocal(glyph.joinEndLike, scale).end[0] : low[0] + (likeEnd[0] - likeStart[0]);
      const k = Math.max(0.2, (endX - low[0]) / (likeEnd[0] - likeStart[0]));
      tail = { d: transformPathD(like.tail.d, { scaleX: k, translateX: low[0] - k * likeStart[0], translateY: low[1] - likeStart[1] }) };
    }
  }
  let start = getPathEndpoints(strokes[0].d).start;
  // `anchorY` (`propis2`, г): the drawn start was moved up the letter's opening line (glyphOverrides.js `startLift`); the letter is
  // still set on the grid by its captured start, on the same line further down at that capture height, so it keeps its place and so do
  // the letters after it. `start` is that anchor; the strokes keep the lifted start.
  if (Number.isFinite(glyph.anchorY)) {
    const ay = WIDE_BASELINE_Y - (WIDE_CAPTURE_BASELINE - glyph.anchorY) * WIDE_SCALE * scale;
    const q = samplePath(strokes[0].d, 40)[1];
    if (q && Math.abs(q[1] - start[1]) > 1e-6) start = [start[0] + ((ay - start[1]) * (q[0] - start[0])) / (q[1] - start[1]), ay];
  }
  // Exit = end of the stroke that reaches furthest right ("й": the main stroke, not the breve;
  // "к": the second stroke) -- the real continuation point of the pen.
  let end = getPathEndpoints(strokes[0].d).end;
  let exitStrokeIndex = 0;
  strokes.forEach((s, si) => {
    if (si > 0 && glyph.noDotStrokes?.includes(si)) return; // the dots of ё are never the exit, wherever they stand
    const e = getPathEndpoints(s.d).end;
    if (e[0] > end[0]) { end = e; exitStrokeIndex = si; }
  });
  if (Number.isInteger(glyph.exitStroke) && strokes[glyph.exitStroke]) {
    exitStrokeIndex = glyph.exitStroke;
    end = getPathEndpoints(strokes[exitStrokeIndex].d).end;
  }
  const xs = strokes.flatMap((s) => samplePath(s.d).map((p) => p[0]));
  // Glyphs that are entered from the LEFT side of their body (а, с): where the previous tail meets them is the
  // leftmost crossing of the first stroke with the dashed middle line, not the start point.
  let contactDx = 0;
  if (glyph.joinLeft) {
    const dashY = WIDE_BASELINE_Y - (WIDE_ZONE_UNITS / 2) * scale;
    const crossings = pathXsAtY(strokes[0].d, dashY);
    if (crossings.length) contactDx = Math.min(...crossings) - start[0];
  }
  // `stemAnchor` (propis2 glyphOverrides.js `stemOnLine`): how far right of the start the slanted line through the stem lies, at the start's height
  // — the layout snaps that line to the grid instead of the start's own
  let stemDx = 0;
  if (Array.isArray(glyph.stemAnchor)) {
    const c = stretchKeepSlantPathD(`M ${glyph.stemAnchor[0]} ${glyph.stemAnchor[1]}`, stretch, 90 - 65, WIDE_CAPTURE_BASELINE);
    const t = wideTransform(c, originX);
    const a = getPathEndpoints(scale === 1 ? t : transformPathD(t, { scaleX: scale, scaleY: scale, translateY: WIDE_BASELINE_Y * (1 - scale) })).start;
    stemDx = a[0] + (a[1] - start[1]) * WIDE_JOIN_TAN - start[0];
  }
  // `spaceAboveBase` (the British f, owner 2026-11-09): written apart, the gap before it is measured from its ink above the baseline
  // (the left end of its bar), not from its tail, which reaches far left under the line and left the letter standing off on its own
  let apartMinX;
  if (glyph.spaceAboveBase) {
    const above = strokes.flatMap((s) => samplePath(s.d)).filter((p) => p[1] <= WIDE_BASELINE_Y + 0.5 * scale).map((p) => p[0]);
    if (above.length) apartMinX = Math.min(...above);
  }
  return { strokes, tail, start, end, exitStrokeIndex, contactDx, minX: Math.min(...xs), maxX: Math.max(...xs), stemDx, apartMinX };
}

// `snapX(rowIndex, x, y)` -> x of the nearest slant-grid line at row-local point (x, y), supplied by
// PrintPageView (the only place that knows the page slot / ruling phase). EVERY glyph's start
// point is put on a grid line, not just the row's first one -- the letters were captured on the
// slant grid with each downstroke one cell from the next, and WIDE_LETTER_STRETCH (below) maps
// that capture cell onto the sheet's cell, so landing the start on a line puts every
// downstroke of the glyph on a line too.
// Glyph labels a token spells: "a+b" joins whole labels (needed for long element ids); a plain
// label is one glyph; anything else is read as letters, greedy longest-match so a multi-char
// label ("г1") still wins over its first character. Unknown characters are skipped.
// A character with no shape in the hand is dropped from the row — unless the bank has this glyph (`propis2`: a red box, see
// propis2/glyphOverrides.js missingGlyph): it then stands in the character's place, so the adult sees on the sheet WHERE it is.
// The label can't be typed (longer than the 4 characters the lookup tries).
export const MISSING_GLYPH_LABEL = "¤missing";
export function wideTokenToLabels(token, glyphsByLabel) {
  const flat = (labels) => labels.flatMap((l) => glyphsByLabel.get(l)?.compose ?? [l]);
  return flat(wideTokenToLabelsRaw(token, glyphsByLabel));
}

export function canJoinRepeatedLetter(letter, glyphMap) {
  const script = glyphMap?.script;
  const label = letter?.normalize("NFC");
  return /^\p{Ll}$/u.test(label) && Boolean(glyphMap?.has(label))
    && (script?.joins !== false || Boolean(script.americanJoins || script.joinRules || script.meetJoins));
}

export function canJoinRepeatedElement(text, glyphMap, scale = 1) {
  const glyph = glyphMap?.get(text);
  if (/^\p{L}$/u.test(text) || glyph?.kind !== "element" || glyph.repeatContinuous === false || glyph.strokes?.length !== 1) return false;
  const { start, end } = wideGlyphLocal(glyph, scale);
  return end[0] > start[0] && Math.abs(end[1] - start[1]) < 1;
}

function wideTokenToLabelsRaw(token, glyphsByLabel) {
  if (token.includes("+") && !token.includes("№")) return token.split("+").filter((l) => glyphsByLabel.has(l)); // «+» chains letters; «№+» is the plus sign
  if (glyphsByLabel.has(token)) return [token];
  const out = [];
  let i = 0;
  while (i < token.length) {
    let hit = null;
    for (let len = Math.min(token.length - i, 4); len >= 1; len -= 1) {
      const cand = token.slice(i, i + len);
      if (glyphsByLabel.has(cand)) { hit = cand; break; }
    }
    if (hit) { out.push(hit); i += hit.length; } else { if (glyphsByLabel.has(MISSING_GLYPH_LABEL)) out.push(MISSING_GLYPH_LABEL); i += 1; }
  }
  return out;
}

// Right edge (row-local units) the "multiplied" copies of a repeated token may reach: page 891 wide,
// 30 units (5 mm) of inset on each side.
// Direction arrows on the first copy of a letter/element are switched off for now (2026-10-02, by the methodologist's
// decision: the start dots are enough); flip to bring them back.
const WIDE_DIRECTION_ARROWS = false;
export const WIDE_ROW_MAX_X = 831;
// Every page: copies after the first are dashed at one constant intensity, and single words / alternating
// patterns are multiplied across the row.
const WIDE_FLAT_COPY_OPACITY = 0.6;
// Row option "fade" (#f): copies fade linearly from the sample to nothing at the row's middle (row-local x), only their
// start dots remain. Option "solid copies" (#s): copies are pale solid lines instead of dashed ones.
const WIDE_FADE_END_X = 415;
const WIDE_SOLID_COPY_OPACITY = 0.35;

// A row made of one token repeated ("5 5", "и и") is multiplied across the whole row: as many copies as fit.
// Row marks (sheet "capitals" page): "И#d" = the letter plus two extra red dots to its right where the next copies start
// (the methodology's marked row), "И#c" = the clean row (no dots at all).
const WIDE_MARK_COPY_CELLS = 6;
// Rows are laid out independently of each other (a row only depends on its own line, its index, the grid and the glyphs), so with a
// grid function that is stable for the page (`snapX.cacheable`: snapXFor gives the same function for the same page parameters) every
// finished row is kept and reused: typing in one row of a page lays out only that row again, not the whole page.
const WIDE_ROW_CACHE = new WeakMap(); // glyphsByLabel -> WeakMap(snapX) -> Map(key -> row)
const WIDE_ROW_CACHE_MAX = 4000;
// A glyph bank with a writing geometry of its own (`glyphsByLabel.script`, a variant deck's meta.script: another slant, other heights
// above and below the lowercase band — scriptGeometry.js) gets every finished row mapped to it; the layout itself is the Russian one.
// Joins of a print style written apart (docs/latin-letters.md, the Nelson joins, owner 2026-11-09): `script.joinRules` of the style says
// which letters join and how; the letters themselves stay as drawn (the style's own glyphs, with their exit flicks), the join is a
// stroke of its own from the end of one letter to the next one, and the next letter stands where that join rises at the style's angle.
//   diagonalFrom: letters joined FROM with a diagonal join (their exit flick, Nelson's groups 1: a c d e h i k l m n s t u)
//   levelFrom:    letters joined FROM with a level join (they end at the top of the x-height, group 4: f o r v w); any other letter
//                 (b g j p q x y z, the capitals, the signs) is never joined from
//   noJoinTo:     letters never joined TO (z)
//   oval:         letters starting at the top right of their oval (a c d g o q s): a diagonal join merges with their upper left arc,
//                 a level one comes to their top
//   ascender:     tall letters (b f h k l t): a join comes to their stem where it crosses the x-line, not up to its top
//   toTop:        letters a join comes to at their top, not at their start
//   exitStroke:   { letter: stroke index } the join leaves from the end of that stroke (f: its bar); default the first stroke
//   exitFromBottom: letters the join leaves from the bottom of their first stroke, going right (s: it ends low on the left)
//   exitCut:      { letter: k } before a join the exit stroke ends `k` (of the x-height) past where the letter's first stroke crosses the
//                 x-line (f: its bar stops just past the stem and the join goes on from there into the next letter, which stands close —
//                 Nelson's «football», «fantastic»; owner, 2026-11-09: «эти соединения все неправильные» on fi fo fa fe)
//   exitTrim:     { letter: n } before a join the letter's last n cubics are not written (r: its little wave after the arch — the
//                 join's own sag takes its place)
//   run:          horizontal run of a join per unit of its rise (0.45: the Nelson angle)
//   minRun:       the least run of a diagonal join; edge: the least gap between the ink before and the next letter's left side (row
//                 units at full scale); levelGap: the gap a level join leaves between the letters (of the x-height);
//                 levelSag: how deep (of the x-height) a level join to a letter of the x-height sags between the two tops;
//                 levelEntry: the slope (rise per run) at which a level join comes up out of its sag into an oval's arc;
//                 levelReachFrom: { letter: reach } (with exitCut) the next letter of the x-height stands where its join's entry is `reach`
//                 (of the x-height) after the stem (f: 0.7, Nelson's «from» 0.76 to r's stem top);
//                 ovalReachFrom: { letter: k } (with exitCut) an oval after it has its left side `k` (of the x-height) after the stem,
//                 the join on along the bar into the oval's arc, sagging `ovalSag` over the oval's left side, coming
//                 into the arc where it rises at `ovalEntry` (near its top) (f: Nelson's «fantastic», «football»);
//                 levelSagFrom: { letter: sag } its own levelSag (f: its bar already lies on the x-line and runs on into the next letter
//                 level — Nelson's «from», owner 2026-11-09: «ошибка соединения в fr»);
//                 levelGapFrom: { letter: gap } its own levelGap before a letter of the x-height (r: its arch is short, Nelson's r–r stems
//                 are a whole x-height apart; f: its bar runs on into the next letter, Nelson's «from»);
//                 levelInto: { letter: depth } a level join comes into the letter's first stroke that far (of the x-height) under the
//                 x-line, its bar rebuilt from there (e: into the middle of its bar, as Nelson's «grey», «cream»)
//   diagInto:     { letter: gap } a DIAGONAL join leaves the foot of the letter before (its flick not written) rising at once (it goes
//                 along the foot only `diagLeave` of its length) and runs up into the letter's loop at its right side, `diagMeet` (of the x-height) under the
//                 x-line (e: no bar from its lower left, the loop rebuilt round — owner's drawings over Nelson's «lelele»); the letter's
//                 left side stands `gap` (of the x-height) after that foot
const nlsSet = (s) => new Set([...(s ?? "")]);
const NLS_CACHE = new WeakMap();
function nelsonRules(rules) {
  if (!rules) return null;
  if (!NLS_CACHE.has(rules)) {
    NLS_CACHE.set(rules, {
      diag: nlsSet(rules.diagonalFrom), level: nlsSet(rules.levelFrom), noTo: nlsSet(rules.noJoinTo), oval: nlsSet(rules.oval), toTop: nlsSet(rules.toTop), ascender: nlsSet(rules.ascender),
      exitStroke: rules.exitStroke ?? {}, fromBottom: nlsSet(rules.exitFromBottom), exitTrim: rules.exitTrim ?? {}, exitCut: rules.exitCut ?? {},
      run: rules.run ?? 0.45, minRun: rules.minRun ?? 6, edge: rules.edge ?? 3,
      levelGap: rules.levelGap ?? 0.4, levelSag: rules.levelSag ?? 0.18, levelEntry: rules.levelEntry ?? 0.6,
      levelGapFrom: rules.levelGapFrom ?? {}, levelReachFrom: rules.levelReachFrom ?? {}, ovalReachFrom: rules.ovalReachFrom ?? {}, edgeFrom: rules.edgeFrom ?? {}, bowlArc: rules.bowlArc ?? null, levelToStem: rules.levelToStem ?? null, levelToStemFrom: rules.levelToStemFrom ?? {}, entryStroke: rules.entryStroke ?? {}, joinedForm: rules.joinedForm ?? {}, ovalSag: rules.ovalSag ?? 0, ovalEntry: rules.ovalEntry ?? null, diagUpInto: rules.diagUpInto ?? {}, levelSagFrom: rules.levelSagFrom ?? {}, levelInto: rules.levelInto ?? {}, diagInto: rules.diagInto ?? {}, diagMeet: rules.diagMeet ?? 0.2, diagLeave: rules.diagLeave ?? 0.15,
    });
  }
  return NLS_CACHE.get(rules);
}
const CLEAR_INK = 0.08; // the least gap between the inks of two letters written apart or joined by the Nelson rules (of the x-height)
function nelsonJoinKind(R, a, b) {
  if (!R || !a || !b || R.noTo.has(b) || R.noTo.has(a)) return null;
  return R.diag.has(a) ? "d" : R.level.has(a) ? "h" : null;
}
const nlsUnit = (x, y) => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
// where a join leaves the letter (placed strokes) and the direction it goes on in
function nelsonExit(R, label, strokes, extraTrim = 0, scale = 1, cutK = null) {
  const first = strokes[0]?.d;
  if (!first) return null;
  if (R.fromBottom.has(label)) {
    const p = samplePath(first, 160);
    let ib = 0;
    for (let i = 0; i < p.length; i += 1) if (p[i][1] > p[ib][1]) ib = i;
    return { p: p[ib], t: [1, 0] };
  }
  const si = R.exitStroke[label] ?? 0;
  let st = strokes[si]?.d;
  if (!st) return null;
  // `exitTrim` (r): the letter's own tail — its last cubics — is not written before a join; the join leaves where the rest ends
  let trim = null;
  const kt = (R.exitTrim[label] ?? 0) + extraTrim;
  if (kt > 0) {
    const tok = st.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g);
    const cs = tok.filter((t) => t === "C").length;
    if (tok[0] === "M" && tok.every((t) => t === "M" || t === "C" || !Number.isNaN(Number(t))) && cs > kt) {
      const keep = 3 + (cs - kt) * 7; // "M x y" + 7 tokens per "C …"
      st = tok.slice(0, keep).join(" ");
      trim = { si, d: st };
    }
  }
  if (R.exitCut[label] != null && !trim) {
    // cut the exit stroke (one cubic: f's bar) where x reaches the stem's x-line crossing + exitCut
    const xLine = WIDE_BASELINE_Y - WIDE_ZONE_UNITS * scale;
    const p0 = samplePath(first, 160);
    let sx = null;
    for (let i = 1; i < p0.length; i += 1) if ((p0[i - 1][1] - xLine) * (p0[i][1] - xLine) <= 0) { sx = p0[i][0]; break; }
    const nb = st.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g).map(Number);
    if (sx != null && nb.length === 8) {
      const c = [[nb[0], nb[1]], [nb[2], nb[3]], [nb[4], nb[5]], [nb[6], nb[7]]];
      const xc = sx + (cutK ?? R.exitCut[label]) * WIDE_ZONE_UNITS * scale;
      const at = (t) => { const u = 1 - t; return [0, 1].map((q) => u * u * u * c[0][q] + 3 * u * u * t * c[1][q] + 3 * u * t * t * c[2][q] + t * t * t * c[3][q]); };
      if (at(0)[0] < xc && at(1)[0] > xc) {
        let lo = 0, hi = 1;
        for (let q = 0; q < 40; q += 1) { const m = (lo + hi) / 2; if (at(m)[0] < xc) lo = m; else hi = m; }
        const t = (lo + hi) / 2, lerp = (a, b) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const p01 = lerp(c[0], c[1]), p12 = lerp(c[1], c[2]), p012 = lerp(p01, p12), p123 = lerp(p12, lerp(c[2], c[3])), m = lerp(p012, p123);
        const f3 = (v) => v.toFixed(3);
        st = `M ${f3(c[0][0])} ${f3(c[0][1])} C ${f3(p01[0])} ${f3(p01[1])} ${f3(p012[0])} ${f3(p012[1])} ${f3(m[0])} ${f3(m[1])}`;
        trim = { si, d: st };
      }
    }
  }
  const n = st.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g).map(Number);
  const k = n.length;
  let t = nlsUnit(n[k - 2] - n[k - 4], n[k - 1] - n[k - 3]);
  if (!Number.isFinite(t[0]) || (n[k - 2] === n[k - 4] && n[k - 1] === n[k - 3])) t = nlsUnit(n[k - 2] - n[k - 6], n[k - 1] - n[k - 5]);
  return { p: [n[k - 2], n[k - 1]], t, trim };
}
// The path with its first `n` cubics replaced by one from `m`: leaving level (to the right), arriving at the end of the n-th cubic as that
// cubic did (the rest of the letter goes on unchanged) — e's bar when a level join runs into it.
function nelsonRebuildStart(d, m, n) {
  const tok = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g);
  if (!tok || tok[0] !== "M") return d;
  const segs = [];
  for (let i = 3; i + 6 < tok.length; i += 7) {
    if (tok[i] !== "C") return d;
    segs.push([[Number(tok[i + 1]), Number(tok[i + 2])], [Number(tok[i + 3]), Number(tok[i + 4])], [Number(tok[i + 5]), Number(tok[i + 6])]]);
  }
  if (segs.length <= n) return d;
  const [, c2, e] = segs[n - 1];
  const len = Math.hypot(e[0] - m[0], e[1] - m[1]);
  const tIn = nlsUnit(e[0] - c2[0], e[1] - c2[1]);
  const f = (v) => v.toFixed(3);
  const first = [[m[0] + len * 0.45, m[1]], [e[0] - tIn[0] * len * 0.45, e[1] - tIn[1] * len * 0.45], e];
  return `M ${f(m[0])} ${f(m[1])} ` + [first, ...segs.slice(n)].map((sg) => `C ${sg.map((q) => `${f(q[0])} ${f(q[1])}`).join(" ")}`).join(" ");
}
// The path without its first cubic (it starts where that cubic ended): the join has drawn it.
// e after a diagonal join (nelsonTarget `intoLoop`): from `m` on its right side (leaving along `t`) round over the top `top` to its left
// side `left` — two quarters of an ellipse — then its own cubics from the left side on (the 4th on: down to the bottom, the exit).
function nelsonLoopRound(d, m, t, top, left) {
  const tok = d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g);
  if (!tok || tok[0] !== "M" || tok.length < 31) return d;
  const K = 0.5523, f = (v) => v.toFixed(3);
  const ry = m[1] - top[1], rx = m[0] - top[0], lx = top[0] - left[0], ly = left[1] - top[1];
  const k1 = (ry * K) / Math.max(0.5, -t[1]);
  return `M ${f(m[0])} ${f(m[1])} C ${f(m[0] + t[0] * k1)} ${f(m[1] + t[1] * k1)} ${f(top[0] + rx * K)} ${f(top[1])} ${f(top[0])} ${f(top[1])} ` +
    `C ${f(top[0] - lx * K)} ${f(top[1])} ${f(left[0])} ${f(left[1] - ly * K)} ${f(left[0])} ${f(left[1])} ` + tok.slice(24).join(" ");
}
// where a join comes into the next letter (local strokes) and the direction it arrives in (null: along its own chord)
// `joinedForm` { letter: path }: the letter as it is written when a join comes into it, in the glyph's own units (x-line 10, baseline 62),
// put where the letter's own stroke is (tail end on tail end, x-line on x-line, scaled as the letter is)
function nelsonJoinedForm(form, own) {
  const ys = samplePath(own, 80).map((q) => q[1]);
  const k = (Math.max(...ys) - Math.min(...ys)) / 52, top = Math.min(...ys);
  const ex = getPathEndpoints(own).end[0], fe = getPathEndpoints(form).end;
  const n = form.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g);
  let xy = 0;
  return n.map((t) => {
    if (t === "M" || t === "C") return t;
    const v = Number(t), isX = xy++ % 2 === 0;
    return (isX ? ex + (v - fe[0]) * k : top + (v - 10) * k).toFixed(3);
  }).join(" ");
}
function nelsonTarget(R, label, kind, strokes, scale, entry = null) {
  // (joined into, s is another letter — Nelson's joined s, scanned off the vector font of his upright «is» (Book 1B): the join comes up to
  // a point on the x-line, the pen comes back down along it a little and turns down to the right side of the bowl, no upper bow; first in
  // a word, or after a letter that does not join, s is whole; owner, 2026-11-09: «изменяется вся верхняя часть буквы»)
  const jf = R.joinedForm[label];
  if (jf && strokes[0]) {
    const d = nelsonJoinedForm(jf, strokes[0].d);
    // (the join comes in along the s's own first piece, gone backwards: one straight line up to the point — owner, 2026-11-09: «s чуть
    // дальше от предыдущей буквы, и поэтому соединение подходит к ней под тем же углом, что и верхний кусочек короткой s»)
    const n = d.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g).map(Number);
    return { p: [n[0], n[1]], t: nlsUnit(n[0] - n[2], n[1] - n[3]), joinedForm: d };
  }
  const first = strokes[0]?.d;
  const p = samplePath(first, 160);
  // a DIAGONAL join to a tall letter (b f h k l t) comes to its stem's middle, where the stem crosses the x-line, as to a letter of the
  // x-height (owner, 2026-11-09, on Nelson's own lines: «соединения типа ab, ch идут так, как будто это an — до середины стойки»;
  // measured on the guide: a–b meets the stem just under the x-line). A LEVEL join (wh, ob) rises to the stem's top (the guide: w's top,
  // then up to the top of h).
  // (a level join into f too, Nelson's «offer»: o–f and f–f run into f's stem just above the x-line, as i–f does — not up to its top,
  // across the letter; owner, 2026-11-09: «вижу ужас соединения off»)
  if ((kind === "d" || R.diagUpInto[label] != null) && R.ascender.has(label)) {
    // (`diagUpInto` { letter: k }: the join flows into the stem k of the x-height ABOVE the x-line, arriving up along it — Nelson's
    // «if», «ef»: the line curves up into f's stem, no corner; owner, 2026-11-09: «плавно вливаться чуть выше линии строки»)
    const up = R.diagUpInto[label];
    const xLine = WIDE_BASELINE_Y - WIDE_ZONE_UNITS * scale - (up ?? 0) * WIDE_ZONE_UNITS * scale;
    for (let i = 1; i < p.length; i += 1) {
      if ((p[i - 1][1] - xLine) * (p[i][1] - xLine) <= 0 && p[i][1] > p[i - 1][1]) { // going down through the x-line
        const t = (xLine - p[i - 1][1]) / ((p[i][1] - p[i - 1][1]) || 1);
        const j = Math.min(p.length - 1, i + 3), h = Math.max(0, i - 4);
        return { p: [p[i - 1][0] + t * (p[i][0] - p[i - 1][0]), xLine], t: up != null ? nlsUnit(p[h][0] - p[j][0], p[h][1] - p[j][1]) : null };
      }
    }
  }
  if (kind === "d" && R.diagInto[label] != null) {
    // into e from below (owner's drawing over Nelson's «lelele», 2026-11-09: «от l линия идёт вправо вверх на петлю, вверху
    // поворачивает влево, формируя петлю, и идёт вниз и на выход»): no bar from the lower left — the line runs up into the loop's RIGHT
    // side, `diagMeet` of the x-height under the x-line, upright there; the loop is rebuilt round from that point over the top to its
    // left side (two quarters of an ellipse, as wide as e's own loop), then on as drawn (nelsonLoopRound)
    const n = first.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g).map(Number); // M p0  C · · B  C · · top  C · · left  C …
    if (n.length >= 20) {
      const B = [n[6], n[7]], top = [n[12], n[13]], left = [n[18], n[19]];
      const xLine = WIDE_BASELINE_Y - WIDE_ZONE_UNITS * scale;
      const Mp = [B[0], xLine + R.diagMeet * WIDE_ZONE_UNITS * scale];
      return { p: Mp, t: nlsUnit(0.25, -1), intoLoop: { top: [(left[0] + B[0]) / 2 + 0.04 * WIDE_ZONE_UNITS * scale, top[1]], left }, gap: R.diagInto[label] };
    }
  }
  if (kind === "h" && R.levelInto[label] != null) {
    // a level join into e (Nelson's «cream», «grey»): it comes down from the arch in one smooth S and runs into e's bar at the LEFT of
    // the letter, half way down the x-height, going right; the bar there is rebuilt (nelsonRebuildStart): from that point, leaving level,
    // up into the loop as the letter's own bar arrives there
    const yT = WIDE_BASELINE_Y - WIDE_ZONE_UNITS * scale + R.levelInto[label] * WIDE_ZONE_UNITS * scale;
    const all = strokes.flatMap((st) => samplePath(st.d, 120));
    const near = all.filter((q) => Math.abs(q[1] - yT) < 3 * scale);
    const x = near.length ? Math.min(...near.map((q) => q[0])) : Math.min(...all.map((q) => q[0]));
    return { p: [x, yT], t: [1, 0], rebuild: 1 };
  }
  if (R.oval.has(label) && (kind === "d" || !R.toTop.has(label))) {
    // the point of the upper left arc (between its top and its left side) where the arc, gone backwards, rises at the join's angle:
    // the join merges into the arc there and goes on along it (a level join, after its sag, comes up into it at `levelEntry` —
    // owner, 2026-11-09: «соединение заходит в следующую букву и не идёт по её траектории, а немножко пересекает»)
    let iLeft = 0;
    for (let i = 0; i < p.length / 2; i += 1) if (p[i][0] < p[iLeft][0]) iLeft = i;
    let iTop = 0;
    for (let i = 0; i <= iLeft; i += 1) if (p[i][1] < p[iTop][1]) iTop = i;
    const want = kind === "d" ? nlsUnit(R.run, -1) : nlsUnit(1, -(entry ?? R.levelEntry));
    let best = -2, bi = iTop, bt = null;
    for (let i = iTop + 1; i < iLeft; i += 1) {
      const r = nlsUnit(p[i - 1][0] - p[i + 1][0], p[i - 1][1] - p[i + 1][1]);
      const dot = r[0] * want[0] + r[1] * want[1];
      if (dot > best) { best = dot; bi = i; bt = r; }
    }
    return { p: p[bi], t: bt };
  }
  if (R.oval.has(label) || R.toTop.has(label)) {
    let top = p[0];
    for (let i = 0; i < p.length / 4; i += 1) if (p[i][1] < top[1]) top = p[i];
    return { p: top, t: null };
  }
  // (`entryStroke` { letter: k }: a join comes to the start of its k-th stroke, which is then written first; x had it until its own
  // stroke order became the left arm first, 2026-11-09)
  const k = R.entryStroke[label];
  if (k != null && strokes[k]) return { p: getPathEndpoints(strokes[k].d).start, t: null, entry: k };
  return { p: getPathEndpoints(first).start, t: null };
}

// A row in another writing style than its page (`propis2`, docs/propis2-languages.md «Стиль у строки»): its line ends with `#y<style id>`
// and `glyphsByLabel.styles` (Map(id -> glyph map with its own `.script`)) has that style's letters. Every style present is laid out on its
// own copy of the page's lines — the lines of the other styles left blank, so each row keeps its place (rowIndex: the slant grid, the
// cells) — and each row is taken from its style's layout (`row.style`). Without a `#y` flag nothing changes.
const STYLE_FLAG = /#y([a-z0-9_]+)$/;
// The PARTS of a letter a row trains (`propis2` row panel, owner 2026-11-16: «всю букву, или только одну петельку, или один штрих»): its line
// carries `#p<i>.<j>…` — the indices of the letter's PARTS that are written (letterParts.js: a print letter's strokes; a copybook letter's
// line cut where an element begins), before a `#y` flag if any. The row is laid out with a glyph map in which every letter of several parts
// has the others as `hiddenParts`: the letter is placed as always (a part stands where it stands in the letter, on the cell lines of the print
// papers), cut into its parts, and the hidden ones get no start dot and are left out of the row (layoutWideLinesIntoRowsNow). Nothing is drawn
// in their place (owner, 2026-11-16).
const PARTS_FLAG = /#p(\d+(?:\.\d+)*)(?=(?:#y[a-z0-9_]+)?$)/;
const PARTS_MAPS = new WeakMap(); // glyph map -> Map(parts key -> glyph map)
function partsGlyphMap(map, key) {
  let byKey = PARTS_MAPS.get(map);
  if (!byKey) { byKey = new Map(); PARTS_MAPS.set(map, byKey); }
  if (byKey.has(key)) return byKey.get(key);
  const keep = new Set(key.split(".").map(Number));
  const swapped = new Map();
  const swap = (g) => {
    if (!g || (g.kind !== "letter" && g.kind !== "element") || g.compose) return g;
    if (!swapped.has(g)) {
      const n = letterPieces(g).length;
      const hidden = Array.from({ length: n }, (_, i) => i).filter((i) => !keep.has(i));
      swapped.set(g, n > 1 && hidden.length && hidden.length < n ? { ...g, hiddenParts: new Set(hidden) } : g);
    }
    return swapped.get(g);
  };
  const out = new Map([...map].map(([k, g]) => [k, swap(g)]));
  for (const p of ["script", "styleId"]) if (map[p] !== undefined) out[p] = map[p];
  if (map.styles) { const st = map.styles; Object.defineProperty(out, "styles", { get: () => new Map([...st].map(([id, m]) => [id, m === map ? out : partsGlyphMap(m, key)])) }); }
  byKey.set(key, out);
  return out;
}
// The pen of a row in the LIFTED technique (row flag `#L`, the show panel's «С отрывом», docs/propis2-letter-parts.md): a marked letter is
// written element by element (letterMoves "lifted": the way back over ink already drawn is left out), its exit to the next letter is a
// piece of its own, and every other stroke — a join, a dot, a letter not marked — too; no stroke goes on from the one before (no join
// transitions), and the player puts the pen down at each one without showing its way through the air (trajectory `lifted`). The ink on
// the sheet is the same strokes as ever: only the animation changes.
// (a stroke as its commands: "M x y", "C …", "L …"; a placed stroke keeps the commands of its glyph's, a join may add or take some at its end)
const pathCommands = (d) => String(d).trim().split(/\s*(?=[LQC])/); // (a command may follow a number with no space: «58.04L 143.6 36»)
// A marked letter's own strokes as the row placed them: each the first as many commands as the glyph's own stroke has; what a stroke has
// beyond them is its exit (tailSplit — and a join that changed the end: о before т), the stroke left out (`tailStroke`) is the exit whole.
// null when the placed strokes do not fit the glyph's (ч entered at the top of its stem).
function placedOwnStrokes(g, placed) {
  const mine = ownStrokes(g);
  const keep = placed.map((_, k) => k).filter((k) => !(Number.isInteger(g.tailStroke) && k === g.tailStroke));
  if (keep.length !== mine.length) return null;
  const own = [], tails = [];
  for (const [j, k] of keep.entries()) {
    const cmds = pathCommands(placed[k].d), n = pathCommands(mine[j].d).length;
    if (cmds.length < n) return null;
    own.push({ ...placed[k], d: cmds.slice(0, n).join(" ") });
    if (cmds.length > n) { const from = getPathEndpoints(own[own.length - 1].d).end; tails.push(`M ${from[0]} ${from[1]} ${cmds.slice(n).join(" ")}`); }
  }
  return { own, tails };
}
// «Каждый штрих» (row flag `#k`): where the pen starts each ELEMENT of a marked letter (letter_elements.json — the lifted technique's
// touch-downs), joins left out; null for a letter not marked (the caller then dots the start of each of its strokes) or one that does not fit
function elementStartPoints(glyph, placed) {
  if (!glyph?.trajectory || glyph.upright || glyph.hiddenParts) return null;
  const split = placedOwnStrokes(glyph, placed.filter((s) => !s.hidden));
  if (!split) return null;
  try {
    const pts = letterMoves(glyph, "lifted", split.own).filter((m) => m.kind === "ink" && m.startDot).map((m) => getPathEndpoints(m.d).start);
    return pts.length ? pts : null;
  } catch { return null; }
}
function liftedAnimStrokes(strokes, markedRuns, keepJoins) {
  const out = [];
  for (let i = 0; i < strokes.length; i += 1) {
    const run = markedRuns.get(i);
    if (!run) {
      const { continuous: _c, ...st } = strokes[i];
      out.push(keepJoins ? strokes[i] : st);
      continue;
    }
    const placed = strokes.slice(i, i + run.count);
    i += run.count - 1;
    const g = run.glyph;
    const split = placedOwnStrokes(g, placed);
    const own = split?.own, tails = split?.tails ?? [];
    let moves = null;
    if (split) { try { moves = letterMoves(g, "lifted", own); } catch { moves = null; } }
    // (a letter its strokes do not fit: written stroke by stroke, as it is)
    if (!moves) { for (const st of placed) { const { continuous: _c, ...rest } = st; out.push(rest); } continue; }
    for (const m of moves) if (m.kind === "ink") out.push({ d: m.d, ...(m.continues ? { continuous: true } : {}) });
    for (const d of tails) out.push({ d });
    if (Number.isInteger(g.tailStroke) && placed[g.tailStroke]) out.push({ d: placed[g.tailStroke].d });
  }
  return out;
}
// The PEN COLOUR of a row (`propis2` row panel «Цвет пера», owner 2026-11-27: the print samples in one colour, the copybook ones in
// another): its line ends with `#n<colour id>`, after every other flag. Taken off before anything else reads the line; the laid-out row
// gets `ink` (the id, PrintPageView draws it with INK_COLORS[id]). Without the flag nothing changes. One row object per (row, colour), so
// the sheet keeps skipping rows that did not change.
const INK_FLAG = /#n([a-z]+)$/;
const INK_ROWS = new WeakMap(); // laid-out row -> Map(colour -> the same row with `ink`)
function inkRow(row, ink) {
  if (!row || !ink) return row;
  let byInk = INK_ROWS.get(row);
  if (!byInk) { byInk = new Map(); INK_ROWS.set(row, byInk); }
  if (!byInk.has(ink)) byInk.set(ink, { ...row, ink });
  return byInk.get(ink);
}
export function layoutWideLinesIntoRows(lines, glyphsByLabel, snapX, multiply = true, scale = 1, maxX = WIDE_ROW_MAX_X) {
  // Match composed glyph labels before detecting repeated letters or converting a row to capitals.
  lines = lines.map((line) => line.normalize("NFC"));
  if (!lines.some((l) => INK_FLAG.test(l))) return layoutWideLinesIntoRowsParts(lines, glyphsByLabel, snapX, multiply, scale, maxX);
  const inks = lines.map((l) => INK_FLAG.exec(l)?.[1] ?? null);
  const res = layoutWideLinesIntoRowsParts(lines.map((l) => l.replace(INK_FLAG, "")), glyphsByLabel, snapX, multiply, scale, maxX);
  return { ...res, placed: res.placed.map((row, i) => inkRow(row, inks[i])) };
}
function layoutWideLinesIntoRowsParts(lines, glyphsByLabel, snapX, multiply = true, scale = 1, maxX = WIDE_ROW_MAX_X) {
  if (!glyphsByLabel || !lines.some((l) => PARTS_FLAG.test(l))) return layoutWideLinesIntoRowsStyled(lines, glyphsByLabel, snapX, multiply, scale, maxX);
  const parts = lines.map((l) => PARTS_FLAG.exec(l)?.[1] ?? null);
  const bare = lines.map((l) => l.replace(PARTS_FLAG, ""));
  const base = layoutWideLinesIntoRowsStyled(bare.map((l, i) => (parts[i] ? "" : l)), glyphsByLabel, snapX, multiply, scale, maxX);
  const placed = [...base.placed];
  for (const key of new Set(parts.filter(Boolean))) {
    const res = layoutWideLinesIntoRowsStyled(bare.map((l, i) => (parts[i] === key ? l : "")), partsGlyphMap(glyphsByLabel, key), snapX, multiply, scale, maxX);
    parts.forEach((p, i) => { if (p === key) placed[i] = res.placed[i]; });
  }
  return { ...base, placed };
}
function layoutWideLinesIntoRowsStyled(lines, glyphsByLabel, snapX, multiply = true, scale = 1, maxX = WIDE_ROW_MAX_X) {
  const styles = glyphsByLabel?.styles;
  if (!styles || !lines.some((l) => STYLE_FLAG.test(l))) return layoutWideLinesIntoRowsOne(lines, glyphsByLabel, snapX, multiply, scale, maxX);
  const own = lines.map((l) => { const m = STYLE_FLAG.exec(l); return m && styles.has(m[1]) && styles.get(m[1]) !== glyphsByLabel ? m[1] : null; });
  const bare = lines.map((l) => l.replace(STYLE_FLAG, ""));
  const base = layoutWideLinesIntoRowsOne(bare.map((l, i) => (own[i] ? "" : l)), glyphsByLabel, snapX, multiply, scale, maxX);
  const placed = [...base.placed];
  for (const id of new Set(own.filter(Boolean))) {
    const res = layoutWideLinesIntoRowsOne(bare.map((l, i) => (own[i] === id ? l : "")), styles.get(id), snapX, multiply, scale, maxX);
    own.forEach((o, i) => { if (o === id) placed[i] = { ...res.placed[i], style: id }; });
  }
  return { ...base, placed };
}
function layoutWideLinesIntoRowsOne(lines, glyphsByLabel, snapX, multiply = true, scale = 1, maxX = WIDE_ROW_MAX_X) {
  const key = scriptKey(glyphsByLabel?.script);
  if (key === null) return layoutWideLinesIntoRowsRu(lines, glyphsByLabel, snapX, multiply, scale, maxX);
  const own = layoutWideLinesIntoRowsRu(lines, glyphsByLabel, snapX, multiply, scale, maxX);
  // the scale the rows were really laid out at (squared / ruled paper set their own, as layoutWideLinesIntoRowsNow does)
  const rowScale = snapX?.cell?.scale ?? snapX?.letterScale ?? scale;
  const fn = scriptPointMap(glyphsByLabel.script, { baseline: WIDE_BASELINE_Y, xHeight: WIDE_ZONE_UNITS * rowScale });
  return { ...own, placed: own.placed.map((row) => scriptRow(row, `${key}|${rowScale}`, fn)) };
}
const SCRIPT_ROW_CACHE = new WeakMap(); // laid-out row -> Map(script|scale -> mapped row)
function scriptRow(row, key, fn) {
  let byKey = SCRIPT_ROW_CACHE.get(row);
  if (!byKey) { byKey = new Map(); SCRIPT_ROW_CACHE.set(row, byKey); }
  if (!byKey.has(key)) byKey.set(key, mapRowInk(row, fn));
  return byKey.get(key);
}

function layoutWideLinesIntoRowsRu(lines, glyphsByLabel, snapX, multiply, scale, maxX) {
  if (!snapX?.cacheable || !glyphsByLabel) return layoutWideLinesIntoRowsNow(lines, glyphsByLabel, snapX, multiply, scale, maxX);
  let bySnap = WIDE_ROW_CACHE.get(glyphsByLabel);
  if (!bySnap) { bySnap = new WeakMap(); WIDE_ROW_CACHE.set(glyphsByLabel, bySnap); }
  let rows = bySnap.get(snapX);
  if (!rows) { rows = new Map(); bySnap.set(snapX, rows); }
  if (rows.size > WIDE_ROW_CACHE_MAX) rows.clear();
  const placed = lines.map((line, rowIndex) => {
    const key = `${multiply ? 1 : 0}|${scale}|${maxX}|${rowIndex}|${line}`;
    let row = rows.get(key);
    if (!row) {
      // the row alone, with the grid of ITS place on the page
      const own = Object.assign((_r, x, y) => snapX(rowIndex, x, y), snapX.cell ? { cell: { ...snapX.cell, origin: () => snapX.cell.origin(rowIndex) } } : {}, snapX.hidden ? { hidden: true } : {}, snapX.drawn ? { drawn: true } : {}, snapX.letterScale ? { letterScale: snapX.letterScale } : {});
      row = { ...layoutWideLinesIntoRowsNow([line], glyphsByLabel, own, multiply, scale, maxX).placed[0], rowIndex };
      rows.set(key, row);
    }
    return row;
  });
  return { placed, rowCount: Math.max(lines.length, 1) };
}

function repeatLink(from, to) {
  const dx = (to[0] - from[0]) / 3;
  return `M ${from.join(" ")} C ${from[0] + dx} ${from[1]} ${to[0] - dx} ${to[1]} ${to.join(" ")}`;
}

// A style can join into the middle of an oval or leave from a point on a stem.
// Follow that ink back to the start of the next stroke in the pen animation.
function completeRepeatTrajectory(animation, ink, scale) {
  const marks = animation.filter(st => st.repeatMark);
  const chain = [];
  const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  function retrace(d, contact, prefix) {
    const points = samplePath(d, 90);
    let best = 0;
    for (let i = 1; i < points.length; i++) if (distance(points[i], contact) < distance(points[best], contact)) best = i;
    if (distance(points[best], contact) > 1.1 * scale) return null;
    return (prefix ? points.slice(0, best + 1) : points.slice(best)).reverse();
  }
  for (const stroke of animation) {
    if (stroke.repeatMark) continue;
    const previous = chain.at(-1);
    if (stroke.continuous && previous) {
      const { end: from } = getPathEndpoints(previous.d);
      const { start: to } = getPathEndpoints(stroke.d);
      if (distance(from, to) > 0.006) {
        const trail = retrace(stroke.d, from, true) ?? retrace(previous.d, to, false);
        const d = trail ? `M ${[from, ...trail, to].map(p => p.join(" ")).join(" L ")}` : repeatLink(from, to);
        const { dashed, opacity, copyX } = stroke;
        const bridge = { d: toCubicPathD(d), continuous: true, join: true, dashed, opacity, copyX };
        if (!trail) {
          const at = ink.indexOf(stroke);
          ink.splice(at < 0 ? ink.length : at, 0, bridge);
        }
        chain.push(bridge);
      }
    }
    chain.push(stroke);
  }
  return [...chain, ...marks.map(stroke => ({ ...stroke, continuous: false }))];
}

function layoutWideLinesIntoRowsNow(lines, glyphsByLabel, snapX = (_row, x) => x, multiply = true, scale = 1, maxX = WIDE_ROW_MAX_X) {
  // squared paper: digits go into the cells of the grid (see cellGlyphLocal); letters are the copybook's letters, only smaller
  // (`cell.scale`: a lowercase letter 3/4 of a cell, a capital 1.5 cells), placed freely; `cell.origin(row)` = a vertical grid line, row-local x
  const cellGrid = snapX.cell ?? null;
  if (cellGrid?.scale) scale = cellGrid.scale;
  else if (snapX.letterScale) scale = snapX.letterScale; // ruled paper: the letters smaller, no cells
  const CELL = TEXT_ROW_WIDE_DIAGONAL_SPACING * scale;
  const rowSnap = (row) => Object.assign((_r, x, y) => snapX(row, x, y), cellGrid ? { cell: { ...cellGrid, origin: () => cellGrid.origin(row) } } : {}, snapX.hidden ? { hidden: true } : {}, snapX.drawn ? { drawn: true } : {});
  // Row flags, any combination as a trailing "#x" chain: d = sample + extra dots where copies start, c = no dots, o = dot at the
  // sample only, 1 = write once, f = fade the copies out, s = copies as pale solid lines.
  // L = the pen animated in the LIFTED technique (docs/propis2-letter-parts.md): every element of a marked letter, every join, on its own
  const rowFlags = /(?:#(?:[dc1fsorxvLkJED]|[igw]\d+|[bB][^#\s]))+$/;
  const flags = lines.map((l) => rowFlags.exec(l)?.[0] ?? "");
  const liftedRows = flags.map((f) => f.includes("#L"));
  // k = the start dots of every element of the sample letter (propis2 «Каждый штрих»); its copies keep one dot at their start
  const strokeDotRows = flags.map((f) => f.includes("#k"));
  // bX / BX = the row has a printed letter X (propis2 «буквица», drawn by PrintPageView) at its left / right end: a flag of the row, no ink of its own
  const dropMarks = flags.map((f) => /#([bB])([^#\s])/.exec(f));
  const drops = dropMarks.map((m) => (m ? m[2] : null));
  const dropSides = dropMarks.map((m) => (m && m[1] === "B" ? "right" : "left"));
  // wN = the row ends N slant cells before the usual right edge (a letter at its right end, no margin there to take it): the copies and the wrapping stop there
  const cuts = flags.map((f) => Number(/#w(\d+)/.exec(f)?.[1] ?? 0));
  const marks = flags.map((f) => (/#([dco])/.exec(f) ?? [])[1] ?? null);
  const fades = flags.map((f) => f.includes("#f"));
  // r = fill the row with copies of the row's content even when it is a single letter or a mixed sequence (the default
  // only multiplies a word or a group that already repeats); f (fade) implies it. x = copies are not drawn, only their
  // start dots stay (the places where the child starts writing).
  const forced = flags.map((f) => f.includes("#r") || f.includes("#f"));
  const hideCopies = flags.map((f) => f.includes("#x"));
  // iN = the row starts N slant cells in from its left edge (the spaces an adult typed before the text)
  const indents = flags.map((f) => Number(/#i(\d+)/.exec(f)?.[1] ?? 0));
  // gN = N extra slant cells between the repeated units of a multiplied row (a pair «Аа» repeated across the row stays a pair)
  const unitGaps = flags.map((f) => Number(/#g(\d+)/.exec(f)?.[1] ?? 0));
  // v = even spacing (the alphabet on the back of a `propis2` cover): every token stands a fixed gap after the INK of the one before,
  // off the slant grid — single letters that never join, whose cell-counted steps came out uneven (А а / Г  г). One space: EVEN_GAP;
  // every extra space typed (`pendingGap`) adds a cell.
  const evens = flags.map((f) => f.includes("#v"));
  const solids = flags.map((f) => f.includes("#s"));
  // "#1" = write the row exactly once (no multiplying across the line): running text that was wrapped
  // into rows ends on a one-word row, which must not be repeated to fill the line.
  const once = flags.map((f) => f.includes("#1"));
  lines = lines.map((l) => l.replace(rowFlags, ""));
  // One connected word, but the original letter is still the unit for the ink and the start dots.
  const joinedRepeats = lines.map((l, i) => {
    const [letter, ...rest] = l.trim();
    return flags[i].includes("#J") && canJoinRepeatedLetter(letter, glyphsByLabel)
      && rest.every(ch => ch === letter) ? letter : null;
  });
  // An explicit choice for a rhythm leaves earlier worksheets' default behaviour intact.
  const elementRepeats = lines.map((l, i) => {
    if (!flags[i].includes("#D") && !flags[i].includes("#E")) return undefined;
    const [element, ...rest] = l.trim().split(/\s+/);
    if (!rest.every(token => token === element) || !canJoinRepeatedElement(element, glyphsByLabel, scale)) return undefined;
    return !flags[i].includes("#D");
  });
  // `script.caps` (the Slovenian «Velike tiskane črke», docs/propis2-sl.md): a style of capitals only, as the first school year writes —
  // whatever the adult typed is written in capitals («mama» → MAMA; digits and signs have no case)
  if (glyphsByLabel?.script?.caps) lines = lines.map((l) => l.toLocaleUpperCase("sl"));
  if (multiply) {
    lines = lines.map((line, rowIndex) => {
      if (once[rowIndex] || (elementRepeats[rowIndex] ?? glyphsByLabel.get(line.trim())?.repeatContinuous)) return line;
      const toks = line.split(/\s+/).filter(Boolean);
      // the repeating unit: one spelled-out word, or the shortest token group the whole row is made of ("7 | 7 |" -> "7 |")
      const isWord = toks.length === 1 && !glyphsByLabel.has(toks[0]) && wideTokenToLabels(toks[0], glyphsByLabel).length > 1;
      let unit = null;
      if (isWord) unit = toks;
      else if (toks.length >= 2) {
        for (let p = 1; p <= toks.length / 2; p++) {
          if (toks.length % p === 0 && toks.every((t, i) => t === toks[i % p])) { unit = toks.slice(0, p); break; }
        }
      }
      if (!unit && forced[rowIndex] && toks.length) unit = toks;
      if (!unit) return line;
      const gap = unitGaps[rowIndex];
      const joined = joinedRepeats[rowIndex];
      const rowOf = (n) => joined ? joined.repeat(n) : Array.from({ length: n }, (_, k) => (k && gap ? [`_${gap}`, ...unit] : unit)).flat().join(" ");
      // how many units fit. A probe is a whole layout, so estimate from the pitch of two copies and check the neighbours
      // (the width only grows with the count)
      const widthOf = (n) => layoutWideLinesIntoRowsRu([`${rowOf(n)}${joined ? "#J" : elementRepeats[rowIndex] === false ? "#D" : ""}${evens[rowIndex] ? "#v" : ""}`], glyphsByLabel, rowSnap(rowIndex), false, scale, WIDE_ROW_MAX_X).placed[0].segments[0]?.width ?? 0;
      // the room of the row: the right edge less what a letter at the right end takes, and less the cells the row starts in (`#iN`)
      const room = maxX - (cuts[rowIndex] + indents[rowIndex]) * CELL;
      const memo = new Map();
      const fits = (n) => { if (!memo.has(n)) memo.set(n, widthOf(n) <= room); return memo.get(n); };
      const start = Math.max(1, toks.length / unit.length); // the row as typed is taken as fitting
      let n = start;
      if (start < 60) {
        const w1 = widthOf(start);
        const w2 = widthOf(start + 1);
        if (w2 > room) return rowOf(start);
        memo.set(start + 1, true);
        const pitch = Math.max(1, w2 - w1);
        n = Math.min(60, Math.max(start + 1, start + Math.floor((room - w1) / pitch)));
      }
      while (n < 60 && fits(n + 1)) n++;
      while (n > start && !fits(n)) n--;
      return rowOf(n);
    });
  }
  const american = glyphsByLabel?.script?.joins === false && glyphsByLabel.script.americanJoins === true;
  const placed = lines.map((line, rowIndex) => {
    const joined = joinedRepeats[rowIndex];
    // A single closed-pattern element (the fence rows: one stroke that ends at the height it started) is copied to the end of the row END TO START, with no gaps, so tracing it all gives one unbroken line.
    const chainToks = line.split(/\s+/).filter(Boolean);
    const chainLabels = chainToks.length ? wideTokenToLabels(chainToks[0], glyphsByLabel) : [];
    const chainGlyph = chainLabels.length === 1 ? glyphsByLabel.get(chainLabels[0]) : null;
    const explicitRhythm = chainGlyph?.repeatContinuous && chainToks.length > 1 && chainToks.every((token) => token === chainToks[0]);
    // A row written once stays one element. The animation panel may ask for a fixed number of joined periods.
    if (elementRepeats[rowIndex] !== false && (!once[rowIndex] || explicitRhythm) && (chainToks.length === 1 || explicitRhythm) && chainGlyph?.kind === "element" && chainGlyph.repeatContinuous !== false && chainGlyph.strokes.length === 1) {
      const local = wideGlyphLocal(chainGlyph, scale);
      if (Math.abs(local.end[1] - local.start[1]) < 1) {
        const startX = snapX(rowIndex, WIDE_LEFT_PAD + indents[rowIndex] * CELL - local.minX + local.start[0], local.start[1]);
        const dx0 = startX - local.start[0];
        // On ungridded American paper the pattern keeps its natural pitch, including the tangent at the join.
        const naturalPitch = local.end[0] - local.start[0];
        const pitch = chainGlyph.repeatContinuous ? naturalPitch : Math.max(1, Math.round(naturalPitch / CELL)) * CELL;
        const overhang = chainGlyph.repeatContinuous ? Math.max(0, local.maxX - local.end[0]) : 0;
        const strokes = [];
        const startPoints = [];
        const periods = once[rowIndex] ? chainToks.length : Infinity;
        for (let k = 0; k < periods && pitch > 0 && startX + (k + 1) * pitch + overhang <= maxX - cuts[rowIndex] * CELL; k++) {
          const dx = dx0 + k * pitch;
          let d = transformPathD(local.strokes[0].d, { translateX: dx });
          // the copy's last point lands exactly where the next copy starts
          d = shiftPathEndXD(d, startX + (k + 1) * pitch - (local.end[0] + dx));
          strokes.push({ d, ...(k > 0 && !once[rowIndex] ? { dashed: true, opacity: WIDE_FLAT_COPY_OPACITY, copyX: startX + k * pitch } : {}) });
          startPoints.push(getPathEndpoints(d).start);
        }
        if (strokes.length) {
          const directionArrows = WIDE_DIRECTION_ARROWS ? longArrowsFor(strokes[0].d, scale) : [];
          const animStrokes = strokes.map((st, i) => (i ? { ...st, continuous: true } : st));
          const width = strokes.flatMap((st) => samplePath(st.d).map((q) => q[0])).reduce((a, b) => (b > a ? b : a), -Infinity);
          return { word: line, rowIndex, x: 0, segments: [{ type: "element", xOffset: 0, strokes, width, startPoints, directionArrows, repeatChain: [], trajectory: { strokes: animStrokes } }] };
        }
      }
    }
    const strokes = [];
    // Pen order for the tap-to-animate view: same strokes, plus a `transition` after every joined
    // letter -- the pen going from the contact point back UP the next letter's own stem to that
    // letter's captured start point (retraces ink that is already drawn, so the static page
    // doesn't need it), flagged `continuous` together with the stroke it feeds so the pen
    // doesn't lift between them.
    const joins = new Map(); // first stroke index of a joined letter -> index of the stroke it continues from
    const joinLeftAt = new Set(); // first stroke indexes of joined glyphs that are entered from the left of their oval (а, с)
    const markedRuns = new Map(); // `#L`: first stroke index of a marked letter (letter_elements.json) -> { count, glyph }
    const startPoints = [];
    const directionArrows = [];
    let cursorX = null;
    let prevExit = null;
    let prevExitStroke = -1;
    let firstGlyph = true;
    const tokenSeen = new Map(); // token text -> how many times already placed on this row
    let prevToken = null; // { isElement, isWord, startX, startY, width, repeatCells } of the previous token
    let pendingGap = 0; // extra spaces typed between words ("_N" pseudo tokens), in slant cells, for the next word
    let cellNext = null; // squared paper: the next free cell after a digit (a number fills cells one after another)
    const cellRun = []; // squared paper: what was placed in cells, in order ({ first, count, minX, maxX, sign, dotFrom, dotTo }; null = anything else)
    for (const token of line.split(/\s+/).filter(Boolean)) {
      const spacer = /^_(\d+)$/.exec(token);
      if (spacer) { pendingGap += Number(spacer[1]); continue; }
      const rawLabels = joined ? [...token] : wideTokenToLabelsRaw(token, glyphsByLabel);
      const labels = rawLabels.flatMap(label => glyphsByLabel.get(label)?.compose ?? [label]);
      prevExit = null;
      // every copy after the first of the same token on a row is a dashed trace-over guide
      // (a «written once» row, running text, has no copies: a word that merely occurs twice in it, «я … я», «и и», is written in full)
      const tokenCopy = !once[rowIndex] && (tokenSeen.get(token) ?? 0) >= 1;
      tokenSeen.set(token, (tokenSeen.get(token) ?? 0) + 1);
      const isElement = labels.length === 1 && glyphsByLabel.get(labels[0])?.kind === "element";
      const isLetters = labels.length > 0 && /^[\u0400-\u04FF]/.test(token); // a letter or a word, by the text typed (in the bank «р» «л» «м» are marked as elements and «ш» is built of parts named «6»; the sticks and hooks are not letters)
      const isWordToken = !glyphsByLabel.has(token) && labels.length > 1; // a spelled-out word, not a letter/element (ш, ии are glyphs)
      // how far the NEXT token starts from this one's start, in sheet cells (wide.json `repeatCells`, measured
      // off the workbook photos); a token without one takes the next whole cell past its ink + ~0.4 cell
      const repeatCells = glyphsByLabel.get(token)?.repeatCells ?? (labels.length === 1 ? glyphsByLabel.get(labels[0])?.repeatCells : undefined);
      let tokenStartY = null;
      let tokenStartX = null;
      let tokenMinX = Infinity;
      let tokenMaxX = -Infinity;
      let tokenPhase = 0; // how far this token's own slant lattice is shifted from the page's: a token stood by the word-space rule on a paper with no drawn lines is not on the hidden lattice, its letters keep their places on THEIR lattice
      let tokenStrokeFrom = -1; // index of the token's first stroke in `strokes` (the right edge of the token in the narrow row is taken from its strokes)
      let pendingNudge = WIDE_MAX_CONTACT_NUDGE; // how far (units) the pending connector's end may be moved to reach the next letter (glyph.exitNudge)
      let curNudge = WIDE_MAX_CONTACT_NUDGE;
      let pendingNoAlign = false; // glyph.tailNoAlign: the pending connector is not straightened onto the next letter's rise (see alignLastPieceD)
      let curNoAlign = false;
      let prevLabel = null; // the label of the glyph whose exit is being joined
      let prevExitIsTail = false; // growJoins: the exit being joined is a connector stroke of its own (о ә …), not a part of the letter's stroke (п и …)
      let pendingTail = null; // connector of the previous glyph (glyph.tailStroke), drawn only once a letter follows it
      let pendingTouchX = null; // meta.script.exactJoins: x of the previous glyph's right side at its connector's end height
      // the previous glyph has no exit (`noExit`: it ends on its own left side, Boyan's Ф): the next one stands after its ink, not joined
      let afterNoExit = false;
      // the previous glyph is a capital letter: a capital right after it is written apart (CAP_GAP_CELLS), never joined to it
      let prevCapital = false;
      // the previous glyph is a sign (`noJoin`) INSIDE the token («кое-что», a red «нет начертания» box, «к@т»): the next letter stands
      // after its ink with the small gap of a sign, not where a new token would start (it was drawn over the start of the word)
      let afterSign = false;
      let prevGlyphStrokes = null; // the last glyph's strokes as placed (meta.script.exactJoins: the gap after a noExit capital)
      let prevGlyphOrigin = null;
      // meta.script.joins === false (a print style, docs/latin-letters.md step 3.3): the letters of a word are written apart — every one
      // stands after the ink of the one before at `script.letterGap` (row units at full scale), no connector is drawn, nothing joins.
      // Absent / true: the cursive engine exactly as before.
      const unjoined = glyphsByLabel?.script?.joins === false;
      const wordMarks = [];
      // ...and joined after all by the style's own rules (script.joinRules, the Nelson joins)
      const nelson = unjoined ? nelsonRules(glyphsByLabel?.script?.joinRules) : null;
      // ...or by meeting (script.meetJoins, the Slovene school hand, docs/propis2-sl.md step 4): the exit of a letter IS the lead-in of the
      // next — the next letter stands where its rising lead-in passes through the end of the exit, and what of the lead-in lies below that
      // point is not written; from an exit at the top (o v b r) a short join goes on to the top of the next letter (into e: down to its
      // loop). `noExitFrom`: letters that end on their left side (the capitals B D F I N P S Š T): the next letter after them keeps its
      // whole lead-in, not joined.
      const meet = unjoined && glyphsByLabel?.script?.meetJoins
        ? { noExit: new Set([...(glyphsByLabel.script.meetJoins.noExitFrom ?? "")]), loopInto: new Set([...(glyphsByLabel.script.meetJoins.loopInto ?? "")]), ovalInto: new Set([...(glyphsByLabel.script.meetJoins.ovalInto ?? "")]), hookFrom: new Set([...(glyphsByLabel.script.meetJoins.hookFrom ?? "")]), riseInto: new Set([...(glyphsByLabel.script.meetJoins.riseInto ?? "")]) }
        : null;
      let prevMeetExit = null; // the end of the previous letter's exit stroke, row coordinates, with its direction: { p, t }
      // the pieces of ONE composed letter (ш = three hooks, ы = ь + ы2, ии): they are written as the letter itself, never joined by a variant's own connector (`topJoins`)
      const innerPiece = new Set();
      { let at = 0; for (const raw of rawLabels) { const n = glyphsByLabel.get(raw)?.compose?.length ?? 1; for (let k = 1; k < n; k += 1) innerPiece.add(at + k); at += n; } }
      let pieceIndex = -1;
      let copyStartX = null;
      let repeatExit = -1;
      // `script.hand` (Ukrainian, handWords.js): a run of its letters is one glyph, written with the hand's own forms and joins. (Not a
      // letter written in part, `#p`: that one is taken from the map, cut into its parts.)
      const hand = labels.some((l) => glyphsByLabel.get(l)?.hiddenParts) ? null : glyphsByLabel?.script?.hand ?? null;
      for (const label of hand ? handRuns(labels, hand) : labels) {
        pieceIndex += 1;
        const glyph = (hand && handGlyph(label, hand, { zone: WIDE_ZONE_UNITS, baseline: WIDE_BASELINE_Y })) ?? glyphsByLabel.get(label);
        if (!glyph) continue;
        const copyBoundary = joined && pieceIndex > 0 && !innerPiece.has(pieceIndex);
        const dashed = joined ? !once[rowIndex] && (copyBoundary || copyStartX !== null) : tokenCopy;
        const firstJoinStroke = strokes.length;
        // (the print style's papers, `cell.onLines`: a digit is written as the letters are, on their lines, not into a cell of its own)
        const inCell = Boolean(cellGrid) && !cellGrid.onLines && glyph.kind === "digit";
        let local = inCell ? cellGlyphLocal(glyph, scale, cellGrid.size) : wideGlyphLocal(glyph, scale);
        const isCap = !inCell && glyph.kind === "letter" && isCapitalLabel(label);
        // (not in a print style — letters written apart, no joins of any kind: there every letter, a capital too, stands `script.letterGap`
        // after the ink before it; the slant-grid gap of a capital after a capital made the all-capitals «Velike tiskane» uneven, owner 2026-11-15)
        const capAfterCap = prevCapital && isCap && tokenStartX !== null && !(unjoined && !meet && !nelson);
        // the connector the capital before it would have drawn to it is not drawn
        if (capAfterCap) { pendingTail = null; prevExit = null; prevExitStroke = -1; }
        // meta.script.exactJoins (the Bulgarian о б в ю): the connector is drawn only before a letter that starts on its oval; a
        // letter with a lead-in hook from the middle starts right on the oval's side there, the pen lifted, no connector
        let liftJoin = false;
        // apart: this glyph starts a new letter (the pieces of ONE composed letter — ш, ы — stay joined as the letter is written)
        const apart = unjoined && !innerPiece.has(pieceIndex);
        if (apart) pendingTail = null;
        if (pendingTail && !glyph.noJoin && glyphsByLabel?.script?.exactJoins && pendingTouchX !== null && !inCell) {
          const te = getPathEndpoints(pendingTail.d).end;
          // a lead-in HOOK (rising steeply, as every exit: 55°), not a start on an arc (е starts on its loop, flat: it gets the connector)
          const q0 = samplePath(local.strokes[0].d, 40).find((q) => Math.hypot(q[0] - local.start[0], q[1] - local.start[1]) > 3 * scale);
          const rise = q0 ? Math.atan2(local.start[1] - q0[1], q0[0] - local.start[0]) * (180 / Math.PI) : 0;
          if (Math.abs(te[1] - local.start[1]) < 0.75 * scale && rise > 40 && rise < 80) {
            prevExit = [pendingTouchX, te[1]];
            prevExitStroke = -1;
            liftJoin = true;
            pendingTail = null;
          }
        }
        if (pendingTail && !glyph.noJoin) {
          delete pendingTail.always;
          strokes.push(pendingTail);
          prevExit = getPathEndpoints(pendingTail.d).end;
          prevExitStroke = strokes.length - 1;
          prevExitIsTail = true;
          curNudge = pendingNudge;
          curNoAlign = pendingNoAlign;
          pendingTail = null;
        }
        const loose = (Boolean(glyph.noJoin) || afterNoExit || afterSign || apart) && tokenStartX !== null; // punctuation inside a word: after the ink so far
        if (loose) { prevExit = null; prevExitStroke = -1; }
        // `pushNextCells: n` (Ғ, owner 2026-11-01: its bar ends on the upper line of the narrow row, exactly where the connector climbs to the top of the next stem, the two and the top of the stem fused): a letter that STARTS AT THE TOP
        // after it (и п р т …) stands n cells further right, so that the connector comes up to the right of the end of the bar
        const prevGlyph = prevLabel ? glyphsByLabel.get(prevLabel) : null;
        const pushNext = prevExit && prevGlyph?.pushNextCells && !glyph.joinLeft && local.start[1] < prevExit[1] - 18 * scale ? prevGlyph.pushNextCells * CELL : 0;
        // script.joins === false: a new word starts after the ink of the word before at `script.wordGap` (row units at full scale), not
        // on the slant grid — the grid's lean would pull a word that starts high (D, L, M) back over the one before it
        const freeWord = unjoined && !loose && !prevExit && Boolean(prevToken) && tokenStartX === null && Number.isFinite(prevToken?.inkMaxX);
        // the gap between letters written apart: `script.letterGap`; off the print papers' cells (no `cell.onLines` to space them out — the
        // Russian print capitals on the copybook ruling, owner 2026-11-21: «слишком близко») `script.freeLetterGap` when the style has one.
        // (the space between words there is the two cells of THE WORD SPACE below, whatever `wordGap` says: past ~45 the words run together)
        const apartGap = (!cellGrid?.onLines ? glyphsByLabel.script?.freeLetterGap : undefined) ?? glyphsByLabel.script?.letterGap ?? WIDE_AFTER_SIGN_GAP;
        // Where the glyph's start WOULD go without a grid, then moved onto the nearest line.
        let wantStartX = freeWord
          ? prevToken.inkMaxX + (glyphsByLabel.script.wordGap ?? WIDE_WORD_SPACE) * scale + pendingGap * CELL - local.minX + local.start[0]
          : loose
          ? cursorX + (apart ? apartGap : afterSign && !glyph.noJoin ? WIDE_AFTER_SIGN_GAP : WIDE_PUNCT_GAP) * scale - (apart ? local.apartMinX ?? local.minX : local.minX) + local.start[0]
          : prevExit
          ? prevExit[0] + Math.abs(prevExit[1] - local.start[1]) * WIDE_JOIN_TAN - local.contactDx + pushNext
          : prevToken
            // next token: a whole number of cells after the previous token's start, along the slant lines
            ? prevToken.startX + ((prevToken.repeatCells ?? Math.max(prevToken.isElement ? 2 : 1, Math.ceil(prevToken.width / CELL + (prevToken.isWord ? 0.6 : 0.4) - 1e-6))) + pendingGap) * CELL - (local.start[1] - prevToken.startY) * WIDE_JOIN_TAN
            : (cursorX === null ? WIDE_LEFT_PAD + (indents[rowIndex] + pendingGap) * CELL - local.minX + local.start[0] : cursorX + WIDE_TOKEN_GAP * scale - local.minX + local.start[0]);
        // a Nelson join from the letter before (script.joinRules): the next letter stands a little after the ink before it (`edge`) and
        // far enough on that the join rises at the style's angle (`run` per unit of rise); the join itself is drawn below, once placed
        let nelsonJoin = null;
        if (nelson && apart && loose && !afterSign && !inCell && prevGlyphStrokes && glyph.kind === "letter") {
          const kind = nelsonJoinKind(nelson, prevLabel, label);
          // (into e's loop: the letter's own short flick is not written — the join leaves its foot and RISES at once, one smooth line up
          // to the loop's right side, never laid along the line: owner, 2026-11-09, drawing over our «candle», and Nelson's «lelele»)
          const intoLoop = kind === "d" && nelson.diagInto[label] != null;
          // (f before an oval: its bar cut at its lowest point, under the stem — the join goes on from there, level, sagging on)
          const ovalNext = kind === "h" && nelson.ovalReachFrom[prevLabel] != null && nelson.oval.has(label);
          const cutK = ovalNext ? 0 : null;
          const ex = kind ? nelsonExit(nelson, prevLabel, prevGlyphStrokes, intoLoop ? 1 : 0, scale, cutK) : null;

          if (ex) {
            const tg = nelsonTarget(nelson, label, kind, local.strokes, scale, ovalNext ? nelson.ovalEntry : null);
            const rise = Math.abs(ex.p[1] - tg.p[1]);
            // (a diagonal join into a tall letter goes in at its stem: f's bar, sticking out on the left, is crossed by the join, as in
            // Nelson's «if», «ef» — the letter stands by its stem, as l does in «el»: owner, 2026-11-09)
            // (where the stem crosses the x-line: f's hook below sticks out on the left too)
            const stemLeft = (kind === "d" || nelson.diagUpInto[label] != null) && nelson.ascender.has(label) ? tg.p[0] : null;
            const left = stemLeft ?? local.apartMinX ?? local.minX;
            // a diagonal join: the letter where the join rises at `run`; a level join: the letter `levelGap` (of the x-height) after the
            // ink before (measured on the guide, centre lines: o–a 0.52, w–o 0.77, w–h 0.73, o–b 0.61 — owner, 2026-11-09: «oa и wo —
            // соединения слишком короткие, буквы слишком близко», then «слишком длинное»: 0.5)
            // (a trimmed letter, r: the gap counts from what is left of it)
            // (f, its bar cut past the stem: the gap counts from the cut — its hook stands out above, the next letter goes under it)
            const prevRight = nelson.exitCut[prevLabel] != null && ex.trim ? ex.p[0] : ex.trim ? Math.max(...prevGlyphStrokes.flatMap((m, i) => samplePath(i === ex.trim.si ? ex.trim.d : m.d, 40).map((q) => q[0]))) : cursorX;
            // (into e's loop: its left side where the flick ends — the line from there up to its right side is e's bar, as in Nelson's
            // «lelele» and the owner's drawing)
            // f: its bar (cut past the stem) reaches the next letter's entry `levelReachFrom` (of the x-height) after the stem — Nelson's
            // «from»: to the top of r's stem 0.76, «football»: to the top of o, o itself tucked close to f's stem
            const reach = kind === "h" && nelson.levelReachFrom[prevLabel] != null && nelson.exitCut[prevLabel] != null && ex.trim && !nelson.ascender.has(label)
              ? ex.p[0] - nelson.exitCut[prevLabel] * WIDE_ZONE_UNITS * scale + nelson.levelReachFrom[prevLabel] * WIDE_ZONE_UNITS * scale - tg.p[0] : null;
            // f into an oval (a o c d g q s): the oval tucks in under f's bar, its left side `ovalReachFrom` (of the x-height) after f's
            // stem — Nelson's «fantastic», «football»: a's / o's left side 0.3 after the stem, the bar sagging over it and rising into
            // its top (owner, 2026-11-09: «a подлазит ближе к f, перемычка, выходя из прогиба, плавно входит в траекторию a»)
            const ovalIn = ovalNext && ex.trim && tg.t;
            const ovalReach = ovalIn ? ex.p[0] + nelson.ovalReachFrom[prevLabel] * WIDE_ZONE_UNITS * scale - local.minX : null;
            // (a level join into f's stem: its stem `levelToStem` (of the x-height) after the ink before — Nelson's «offer»: o's right side
            // to f's stem 0.6; from f, `levelToStemFrom` — its cut bar to the next f's stem: upright, the two tails must not touch)
            const toStem = kind === "h" && stemLeft != null && nelson.levelToStem != null ? prevRight + (nelson.levelToStemFrom[prevLabel] ?? nelson.levelToStem) * WIDE_ZONE_UNITS * scale - left : null;
            // (into the joined s along its first piece: s stands where the join, at that slant, reaches its point)
            const formNeed = kind === "d" && tg.joinedForm && tg.t[1] < 0 ? ex.p[0] + (ex.p[1] - tg.p[1]) * (tg.t[0] / -tg.t[1]) - tg.p[0] : null;
            const need = formNeed != null ? formNeed : toStem != null ? toStem : ovalReach != null ? ovalReach : reach != null ? reach : tg.intoLoop
              ? ex.p[0] + tg.gap * WIDE_ZONE_UNITS * scale - left
              : kind === "h"
              ? prevRight + ((nelson.ascender.has(label) ? null : nelson.levelGapFrom[prevLabel]) ?? nelson.levelGap) * WIDE_ZONE_UNITS * scale - (tg.rebuild ? tg.p[0] : left)
              : ex.p[0] + Math.max(nelson.minRun * scale, nelson.run * rise) - tg.p[0];
            // (from the bottom of s: the next letter stands `edgeFrom` (of the x-height) clear of the letter before — the join from s's
            // foot then runs up long and slanting, as Nelson's «spin», «guess», not steep into a letter crowding the s: owner, 2026-11-09)
            // (not before e's loop: s–e rises from s's foot straight into it, e close by — Nelson's upright «house», «because»)
            const edge = nelson.edgeFrom[prevLabel] != null && !tg.intoLoop ? nelson.edgeFrom[prevLabel] * WIDE_ZONE_UNITS * scale : nelson.edge * scale;
            const dxJ = Math.max(prevRight + edge - left, need);
            wantStartX = dxJ + local.start[0];
            // (from under s up to the x-line (s–p, s–i, s–t …): one parabola-like arc — it leaves s's foot level, under the bowl, and
            // bends up to the next letter's top, Nelson's «spin», «spill»; owner, 2026-11-09: «выходит из-под s и идёт немного по
            // параболической траектории к верху p»)
            const bowlArc = kind === "d" && nelson.fromBottom.has(prevLabel) && !nelson.oval.has(label) && !tg.intoLoop && nelson.bowlArc != null;
            nelsonJoin = { kind, ex, tg, ovalIn, bowlArc };
          }
        }
        const usPair = american && loose && !afterSign && !inCell && !glyph.noJoin
          && glyph.kind === "letter" && !glyph.hiddenParts && !prevGlyph?.hiddenParts;
        const usJoin = usPair ? americanJoin(
          prevGlyphStrokes, prevLabel, local, label, WIDE_ZONE_UNITS * scale, prevGlyphOrigin, labels[pieceIndex - 2],
        ) : null;
        const usShift = usJoin?.dx ?? (usPair && prevCapital && !isCap
          ? americanCapitalShift(prevGlyphStrokes, prevLabel, local, label, WIDE_ZONE_UNITS * scale) : null);
        let meetJoin = null;
        if (meet && apart && loose && !afterSign && !inCell && prevMeetExit && glyph.kind === "letter" && !isCap) {
          // after a capital, a straight lead-in (i j p) is written bowed like u's — the join then runs exactly as M–u does (owner,
          // 2026-11-14: «соединение Mi … точно как соединение Mu»): the same control points as u's lead-in, as shares of the lead-in (only a lead-in that is one straight line up to the x-height:
          // not a c d g o, whose straight piece ends on the oval)
          if (prevLabel && prevLabel !== prevLabel.toLowerCase()) {
            const tk = local.strokes[0].d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
            if (tk[0] === "M" && tk[3] === "C") {
              const [x0, y0, ax, ay, bx, by, x1, y1] = [1, 2, 4, 5, 6, 7, 8, 9].map((i) => Number(tk[i]));
              const dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy;
              const off = (x, y) => Math.abs((x - x0) * dy - (y - y0) * dx) / Math.sqrt(L2 || 1);
              if (dy < -0.85 * WIDE_ZONE_UNITS * scale && dx > 0 && off(ax, ay) < 0.3 * scale && off(bx, by) < 0.3 * scale) {
                const f = (v) => v.toFixed(3);
                tk[4] = f(x0 + 0.375 * dx); tk[5] = f(y0 + 0.175 * dy); tk[6] = f(x1 - 0.153 * dx); tk[7] = f(y1 - 0.412 * dy);
                local = { ...local, strokes: [{ ...local.strokes[0], d: tk.join(" ") }, ...local.strokes.slice(1)] };
              }
            }
          }
          const pts = samplePath(local.strokes[0].d, 60);
          // into e (owner, 2026-11-13: c–e, s–e, j–e in «jelka» stood almost touching): e's eye at least `gap` of the x-height clear of
          // the ink before it at the same height — the join gets longer instead. The exit's own top (where the join comes out of it) is
          // left out of the measure.
          const eyeClear = (fromIdx, gap) => {
            if (!meet.loopInto.has(label)) return -Infinity;
            const xh0 = WIDE_ZONE_UNITS * scale;
            const rows = new Map();
            for (const m of prevGlyphStrokes) {
              const sp = samplePath(m.d, 40);
              let cutAt = sp.length;
              if (m === prevMeetExit?.ref) { cutAt = sp.length - 1; while (cutAt > 0 && sp[cutAt - 1][1] >= sp[cutAt][1] && sp[cutAt - 1][1] < prevMeetExit.p[1] + 0.3 * xh0) cutAt -= 1; }
              for (const [x, y] of sp.slice(0, cutAt)) { const r = Math.round(y); rows.set(r, Math.max(rows.get(r) ?? -Infinity, x)); }
            }
            // the eye: the part of e above the exit's end
            let need = -Infinity;
            for (const [x, y] of pts.slice(fromIdx)) { if (y > prevMeetExit.p[1]) continue; for (const r of [Math.round(y) - 1, Math.round(y), Math.round(y) + 1]) if (rows.has(r)) need = Math.max(need, rows.get(r) + gap * xh0 - x); }
            return Number.isFinite(need) ? need + local.start[0] : -Infinity;
          };
          // the lead-in: from the start for as long as the pen rises
          let k = 0;
          for (let i = 1; i < pts.length; i += 1) { if (pts[i][1] > pts[k][1] + 0.5 * scale) break; if (pts[i][1] <= pts[k][1]) k = i; }
          const E = prevMeetExit.p;
          // an exit that ends INSIDE the letter, not on its right (s: its little curl at the bottom left): the next letter stands clear of
          // its ink and the join runs from the curl out under the bowl, level, into the lead-in at that height
          const prevRight = Math.max(...prevGlyphStrokes.flatMap((m) => samplePath(m.d, 30).map((q) => q[0])));
          const inside = E[0] < prevRight - 0.2 * WIDE_ZONE_UNITS * scale;
          // after a capital, into an oval letter (a c d g o …): the join runs along the very trajectory of the capital's join into u / i
          // (`meetJoins.capLeadIn`, the letter whose lead-in it is) until it crosses the letter's left side above the middle of the
          // x-height; the letter stands where that crossing falls and is written on from there (owner, 2026-11-14: «Ma … соединение от M
          // идёт по этой же траектории что и Mi до пересечения с a выше середины рабочей строки»)
          const capTrail = prevLabel && prevLabel !== prevLabel.toLowerCase() && meet.ovalInto.has(label)
            ? capLeadInTrail(glyphsByLabel, scale, E, prevMeetExit.t, [], pts, k, local.start[0]) : null;
          if (capTrail) {
            wantStartX = capTrail.want;
            meetJoin = capTrail.join;
          } else if (inside && k > 0 && E[1] < pts[0][1] + 0.5 * scale) {
            let i = 1;
            while (i < k && pts[i][1] > E[1]) i += 1;
            const T = pts[Math.max(1, i)];
            wantStartX = Math.max(prevRight + 0.15 * WIDE_ZONE_UNITS * scale - T[0] + local.start[0], eyeClear(Math.max(1, i), 0.42));
            meetJoin = { type: "join", P: T, t: [pts[Math.min(k, i + 2)][0] - T[0], pts[Math.min(k, i + 2)][1] - T[1]], level: true };
            // (owner, 2026-11-13: «соединение от s должно выходить снизу без петли»): the join leaves from the bowl's lowest point, level,
            // to the right — not from the end of the curl, which made a loop under the bowl; the curl itself stays written
            if (prevMeetExit.ref) {
              const hp = samplePath(prevMeetExit.ref.d, 240);
              let lo = hp.length - 1;
              while (lo > 1 && hp[lo - 1][1] >= hp[lo][1]) lo -= 1; // back down the curl to the bowl's bottom
              if (lo < hp.length - 1) meetJoin.start = hp[lo]; // s itself keeps its curl (owner: «ты обрезал конец s, верни»)
            }
          } else if (k > 0 && E[1] > pts[k][1] + 3 * scale && E[1] < pts[0][1]) {
            // an exit half-way up (or lower, s) into a rising lead-in (owner, 2026-11-13: «два соединения … должны образовывать в средней
            // части прямую линию без изгибов» — l–e, i–i …): the join is ONE straight line — from the exit's end, along the lead-in's own
            // direction at the point it is met (the point above the exit's end whose direction is closest to the exit's), the exit's end
            // turned onto that direction; what of the lead-in lies below that point is not written
            const xh = WIDE_ZONE_UNITS * scale;
            const tE = nlsUnit(...prevMeetExit.t);
            const ang = (v) => Math.atan2(-v[1], v[0]);
            let best = null;
            for (let q = 1; q < k; q += 1) {
              if (pts[q][1] > E[1] - 0.03 * xh) continue;
              const tq = nlsUnit(pts[q + 1][0] - pts[q - 1][0], pts[q + 1][1] - pts[q - 1][1]);
              if (tq[1] > -0.2) continue;
              const score = Math.abs(ang(tq) - ang(tE)) + 0.004 * (E[1] - pts[q][1]) / scale;
              if (!best || score < best.score) best = { q, tq, score };
            }
            if (best) {
              const Pl = pts[best.q], u = best.tq;
              // an exit that ends steeper (or flatter) than the lead-in it runs into (a capital's exit — M A U Ž … — into i u n m:
              // owner, 2026-11-14: «горб на соединении Mi»): the line starts lower down the exit, at the point whose own direction is
              // the lead-in's, and the letter stands where its lead-in runs on from there — exit, line and lead-in one smooth stroke
              // (after capitals, and the small letters in `meetJoins.exitCutFrom` — f, whose exit is its own short steep stroke: owner,
              // 2026-11-14, «дефект у соединения fi … в том же стиле, что ti»; the other small letters' exits already end on the slant)
              let Es = E, tangentCut = null;
              if (prevMeetExit.ref && prevLabel && (prevLabel !== prevLabel.toLowerCase() || (glyphsByLabel.script.meetJoins.exitCutFrom ?? "").includes(prevLabel)) && Math.abs(ang(u) - ang(tE)) > 0.12) {
                const hp = samplePath(prevMeetExit.ref.d, 160);
                let bh = -1, ba = Infinity;
                for (let h = hp.length - 2; h > 0; h -= 1) {
                  if (hp[h - 1][1] < hp[h][1]) break; // the exit's last rising run only
                  const a = Math.abs(ang(nlsUnit(hp[h + 1][0] - hp[h - 1][0], hp[h + 1][1] - hp[h - 1][1])) - ang(u));
                  if (a < ba) { ba = a; bh = h; }
                }
                if (bh > 0 && ba < 0.06 && hp[bh][1] > Pl[1]) { Es = hp[bh]; tangentCut = { trimExitTo: bh, hp, lineFrom: hp[bh] }; }
              }
              const d = (Es[1] - Pl[1]) / (-u[1]);
              const natural = Es[0] + u[0] * d - Pl[0] + local.start[0];
              wantStartX = Math.max(natural, eyeClear(best.q, 0.42));
              meetJoin = { type: "line", P: Pl, u, ...(tangentCut && wantStartX <= natural + 0.5 * scale ? tangentCut : {}) };
              // e moved on to stay clear (c č s j g): the straight join keeps the lead-in's direction, as k–e does, and starts lower — the
              // exit is cut where that line meets it (owner, 2026-11-13: «c, č с e — так же плавно, как k с e»), not flattened
              if (wantStartX > natural + 0.5 * scale && prevMeetExit.ref) {
                const PlRow = [wantStartX - local.start[0] + Pl[0], Pl[1]];
                const hp = samplePath(prevMeetExit.ref.d, 120);
                // (the line's direction can't stay the lead-in's — it would run parallel to the exit: it goes from the exit point whose own
                // direction points best at e's meeting point, so the exit bends into it without a kink)
                let cut = -1, bestA = Infinity;
                const ang = (v) => Math.atan2(-v[1], v[0]);
                for (let h = hp.length - 2; h > 0; h -= 1) {
                  if (hp[h - 1][1] < hp[h][1]) break; // the exit's last rising run only
                  if (hp[h][1] > E[1] + 0.6 * xh) break;
                  const th = nlsUnit(hp[h + 1][0] - hp[h - 1][0], hp[h + 1][1] - hp[h - 1][1]);
                  const tv = nlsUnit(PlRow[0] - hp[h][0], PlRow[1] - hp[h][1]);
                  const a = Math.abs(ang(th) - ang(tv));
                  if (a < bestA) { bestA = a; cut = h; }
                }
                if (cut > 0 && bestA < 0.35) meetJoin = { type: "line", P: Pl, u, trimExitTo: cut, hp, lineFrom: hp[cut] };
              }
            } else {
              let i = 1;
              while (i < k && pts[i][1] > E[1]) i += 1;
              const a0 = pts[i - 1], a1 = pts[i], uu = (a0[1] - E[1]) / ((a0[1] - a1[1]) || 1);
              const P = [a0[0] + (a1[0] - a0[0]) * uu, E[1]];
              wantStartX = E[0] - P[0] + local.start[0];
              meetJoin = { type: "meet", P };
            }
          } else if (k > 0) {
            // an exit at the top: a short join to the top of the lead-in (into e: to its lead-in a little below, the loop's right side)
            const into = meet.loopInto.has(label);
            let j = k;
            // into e: the join IS e's bar — it runs across, dipping a little, to the eye's right side (its rightmost point on the way up)
            // and the eye goes on round from there; the eye stands clear right of the exit (owner, 2026-11-13: «re» came out as «ρ» when
            // the join came down into the eye's left side)
            if (into) { j = 1; for (let q = 1; q < k; q += 1) if (pts[q][1] < pts[0][1] - 0.3 * WIDE_ZONE_UNITS * scale && pts[q][0] >= pts[j][0]) j = q; }
            const T = pts[j], T0 = pts[Math.max(0, j - 2)];
            const eyeLeft = into ? Math.min(...pts.slice(k).filter((q) => q[1] < pts[0][1] - 0.35 * WIDE_ZONE_UNITS * scale).map((q) => q[0])) : null;
            // into an oval letter (a c d g o …, `ovalInto`): the hook of r v o b runs straight on over into the oval's top, the oval right
            // up against the letter before (owner, 2026-11-13, «ra»: «a своим овалом подходит вплотную к r»); only as far as its ink allows
            // (owner, 2026-11-13, a teacher's «...erica»: from the hook of r — and the top exits of v o b — there is no join line at all:
            // the next letter starts right where the hook ends, its lead-in is not written. «ri»: i's stem comes down from the hook's end;
            // «ra»: the hook runs straight into the top of a's oval, the pen going on round the oval from there)
            if (!into) {
              // (into an oval: the hook lands on the oval's upper left, a little below its top, where the oval's first pass is still
              // rising to the right — the hook runs on along it, over the top, and the oval goes round from there; met at the top itself,
              // the oval's left half cut through the hook)
              let done = false;
              if (meet.ovalInto.has(label) && prevMeetExit.ref) {
                // (into an oval, owner 2026-11-13: «крючок соединяется с буквой a, дальше перо идёт до начала буквы a и потом стандартная
                // траектория»): the hook and the oval's first pass meet at the height where their directions are closest — the hook is
                // cut there, the oval goes on from there over its top; no spike of the hook above the oval, no extra line)
                const xh = WIDE_ZONE_UNITS * scale;
                const hp = samplePath(prevMeetExit.ref.d, 80);
                const ang = (v) => Math.atan2(-v[1], v[0]);
                let best = null;
                for (let h = hp.length - 2; h > 0; h -= 1) {
                  if (hp[h - 1][1] < hp[h][1]) break; // only the hook's last rising run
                  const y = hp[h][1];
                  if (y < pts[k][1] + 0.1 * xh || y > pts[k][1] + 0.6 * xh) continue;
                  let c = 0; while (c < k && pts[c][1] > y) c += 1;
                  if (c < 1 || c >= k) continue;
                  const th = nlsUnit(hp[h + 1][0] - hp[h - 1][0], hp[h + 1][1] - hp[h - 1][1]);
                  const tc = nlsUnit(pts[c + 1][0] - pts[c - 1][0], pts[c + 1][1] - pts[c - 1][1]);
                  const score = Math.abs(ang(th) - ang(tc));
                  if (!best || score < best.score) best = { h, c, score };
                }
                if (best) {
                  const H = hp[best.h], C = pts[best.c];
                  wantStartX = H[0] - C[0] + local.start[0];
                  meetJoin = { type: "meet", P: C, trimExitTo: best.h, hp };
                  done = true;
                }
              }
              // into r (`riseInto`; owner, 2026-11-13, the sheet's «nabral»: «после нижней точки поднимается и переходит в r без изломов
              // и стыков»): the hook of b v o r is cut at its lowest point and from there one smooth line rises into the rounded top of
              // r's lead-in, arriving level with it — no corner where the hook ends and r begins
              if (!done && meet.riseInto.has(label) && prevMeetExit.ref) {
                const xh = WIDE_ZONE_UNITS * scale;
                const hp = samplePath(prevMeetExit.ref.d, 240);
                let lo = hp.length - 1;
                while (lo > 1 && hp[lo - 1][1] >= hp[lo][1]) lo -= 1;
                if (lo < hp.length - 1) {
                  const H = hp[lo], T = pts[k];
                  const tT = nlsUnit(pts[Math.min(k + 1, pts.length - 1)][0] - pts[k - 1][0], pts[Math.min(k + 1, pts.length - 1)][1] - pts[k - 1][1]);
                  wantStartX = H[0] + 0.45 * xh - T[0] + local.start[0];
                  meetJoin = { type: "join", P: T, t: tT, rise: true, trimExitTo: lo, hp, start: H, startT: nlsUnit(hp[lo + 1][0] - hp[lo - 1][0], hp[lo + 1][1] - hp[lo - 1][1]) };
                  done = true;
                }
              }
              if (!done) {
                const C = pts[k];
                wantStartX = E[0] - C[0] + local.start[0];
                meetJoin = { type: "meet", P: C };
              }
            }
            const oval = meet.ovalInto.has(label);
            let ovalX = null;
            if (oval) {
              const xh = WIDE_ZONE_UNITS * scale;
              const rows = new Map();
              for (const m of prevGlyphStrokes) for (const [x, y] of samplePath(m.d, 40)) { const r = Math.round(y); rows.set(r, Math.max(rows.get(r) ?? -Infinity, x)); }
              let need = -Infinity;
              for (const [x, y] of pts.slice(k)) for (const r of [Math.round(y) - 1, Math.round(y), Math.round(y) + 1]) if (rows.has(r)) need = Math.max(need, rows.get(r) + 0.05 * xh - x);
              ovalX = Math.max(E[0] + 0.06 * xh - T[0], Number.isFinite(need) ? need : -Infinity) + local.start[0];
            }
            if (into) wantStartX = into && Number.isFinite(eyeLeft)
              ? E[0] + 0.22 * WIDE_ZONE_UNITS * scale - eyeLeft + local.start[0]
              : oval ? ovalX : E[0] + 0.2 * WIDE_ZONE_UNITS * scale - T[0] + local.start[0];
            if (into) meetJoin = { type: "join", P: T, t: [T[0] - T0[0], T[1] - T0[1]], into, oval };
            // into e from the top exit of r v o b (owner, 2026-11-13, the worksheets' «reže», «vesel», «veverica»: e looked squeezed, like
            // a loop; then «no extra join line»): the letter's own hook does not rise back to the top — it goes on down, deeper than it
            // dips alone, and enters e below the crossing of e's loop, so the whole e is written. The hook is cut at the top of its way down (
            // owner: like r, from the very top — v and b do not go back down their stem first) and that one line carries on into e — no second
            // line from the top of the hook
            if (into) {
              const xh = WIDE_ZONE_UNITS * scale;
              const yP = pts[0][1] - 0.33 * xh;
              let q = 1;
              while (q < k && pts[q][1] > yP) q += 1;
              const P = pts[q];
              let start = null;
              if (prevMeetExit.ref) {
                const hp = samplePath(prevMeetExit.ref.d, 240);
                let lo = hp.length - 1;
                while (lo > 1 && hp[lo - 1][1] >= hp[lo][1]) lo -= 1; // back down the hook's last rise to its bottom
                let h = lo;
                while (h > 0 && hp[h - 1][1] < hp[h][1]) h -= 1; // up the hook's whole way down: to the top of the stem (v b) or of r's hook
                if (h > 0 && h < hp.length - 1) start = { h, hp, p: hp[h], t: nlsUnit(hp[h + 1][0] - hp[h][0], hp[h + 1][1] - hp[h][1]) };
              }
              if (meet.hookFrom.has(prevLabel)) start = null; // r o: `hookFrom`
              // r and o (`hookFrom`; their hook is part of the letter, not a way down): the hook stays whole, up to the top line, and the line into e drops from
              // its peak — the worksheet's «reže» (owner, 2026-11-13: «ve» good, «re» not yet)
              if (!start && prevMeetExit.ref) {
                // round over the top: the hook cut a little before its end, the line turning over from its rising direction
                const hp = samplePath(prevMeetExit.ref.d, 240);
                let h = hp.length - 1;
                while (h > 1 && hp[h][1] < E[1] + 0.04 * xh) h -= 1;
                start = { h, hp, p: hp[h], t: nlsUnit(hp[h + 1][0] - hp[h - 1][0], hp[h + 1][1] - hp[h - 1][1]), peak: true };
              }
              if (!start) start = { p: E, t: nlsUnit(0.3, 1), peak: true };
              const S = start.p;
              wantStartX = S[0] + (start.peak ? 0.55 : 0.65) * xh - P[0] + local.start[0];
              meetJoin = { type: "join", P, t: nlsUnit(1, -0.25), valley: true,
                ...(start.hp ? { trimExitTo: start.h, hp: start.hp } : {}), start: start.p, startT: start.t, peak: start.peak };
            }
          }
        }
        // after a capital that ends on its left (B D F I N P S Š T …, `noExitFrom`): no pen lift either — the next letter's whole lead-in
        // rises from the BOTTOM of the capital (its lowest ink; of the points about as low, the rightmost — N: the foot of its slant),
        // as on the teacher's «IMENA» sheet: Izak, David, Primož, Bor, Tanja (owner, 2026-11-13: «изак — и соединено с з»)
        if (meet && apart && loose && !afterSign && !inCell && !meetJoin && prevGlyphStrokes && glyph.kind === "letter" && !isCap && meet.noExit.has(prevLabel)) {
          const q = prevGlyphStrokes.flatMap((m) => samplePath(m.d, 40));
          const low = Math.max(...q.map((p) => p[1]));
          const foot = q.filter((p) => p[1] > low - 0.1 * WIDE_ZONE_UNITS * scale).reduce((a, p) => (p[0] > a[0] ? p : a), [-Infinity, 0]);
          // the join (owner, 2026-11-13, drawing over «Primož»): from that lowest point a few points back along the capital's own curve
          // (the way x grows: up its curl towards the stem), then off it in a STRAIGHT line into the lead-in of the letter, along the
          // lead-in's own direction, met at a little over half the x-height (what of the lead-in lies below is not written); the letter's
          // body stays clear of the capital's ink («Da»: a ran into D's bowl)
          if (Number.isFinite(foot[0])) {
            const xh = WIDE_ZONE_UNITS * scale;
            // the retrace: along the stroke that holds the foot
            let path = [foot];
            for (const m of prevGlyphStrokes) {
              const sp = samplePath(m.d, 60);
              const fi = sp.findIndex((p) => p[0] === foot[0] && p[1] === foot[1]);
              if (fi < 0) continue;
              const dir = (sp[fi + 1]?.[0] ?? -Infinity) > (sp[fi - 1]?.[0] ?? -Infinity) ? 1 : -1;
              let len = 0;
              for (let t = fi + dir; t >= 0 && t < sp.length; t += dir) {
                const a = path[path.length - 1], b = sp[t];
                if (b[0] < a[0] - 0.01) break;
                len += Math.hypot(b[0] - a[0], b[1] - a[1]);
                path.push(b);
                if (len > 0.5 * xh) break; // (the join's drawing keeps only as much of it as runs into the line)
              }
              break;
            }
            const A = path[path.length - 1];
            const lp = samplePath(local.strokes[0].d, 60);
            let iT = 1;
            while (iT < lp.length - 2 && lp[iT][1] > lp[0][1] - 0.55 * xh) iT += 1;
            const T = lp[iT], Tn = lp[iT + 1];
            const tl = nlsUnit(Tn[0] - T[0], Tn[1] - T[1]);
            // the straight line along the lead-in's direction at T: where T must stand for it to start at A
            let dxL = A[0] + (A[1] - T[1]) * (tl[0] / (-tl[1] || 1)) - T[0];
            const rows = new Map();
            for (const p of q) { const k = Math.round(p[1]); rows.set(k, Math.max(rows.get(k) ?? -Infinity, p[0])); }
            const body = [...lp.slice(iT), ...local.strokes.slice(1).flatMap((m) => samplePath(m.d, 40))];
            let need = -Infinity;
            for (const [x, y] of body) for (const k of [Math.round(y) - 1, Math.round(y), Math.round(y) + 1]) if (rows.has(k)) need = Math.max(need, rows.get(k) + 0.18 * xh - x);
            if (Number.isFinite(need)) dxL = Math.max(dxL, need);
            wantStartX = local.start[0] + dxL;
            meetJoin = { type: "join", P: T, t: [tl[0], tl[1]], from: foot, path };
            // into an oval letter: along the capital → u trajectory (`capLeadIn`), from the point of the retrace up the curl where the
            // curl already runs at that lead-in's starting slope (owner, 2026-11-14: «такие соединения в парах Ia, Da, Ja и подобных»)
            // (`meetJoins.footTrailSkip`: capitals whose join stays the straight one — N: owner, 2026-11-14, «Na ты сделал хуже»)
            if (meet.ovalInto.has(label) && !(glyphsByLabel.script.meetJoins.footTrailSkip ?? "").includes(prevLabel)) {
              const lead = glyphsByLabel.script.meetJoins.capLeadIn && glyphsByLabel.get(glyphsByLabel.script.meetJoins.capLeadIn);
              if (lead) {
                const u0 = samplePath(wideGlyphLocal(lead, scale).strokes[0].d, 120);
                const a0 = Math.atan2(-(u0[2][1] - u0[0][1]), u0[2][0] - u0[0][0]);
                // (no retrace — I: its foot is the rightmost low point — the trail leaves the foot level)
                let ie = path.length - 1;
                for (let i = 1; i < path.length; i += 1) if (Math.atan2(-(path[i][1] - path[i - 1][1]), path[i][0] - path[i - 1][0]) >= a0) { ie = i; break; }
                const dE = ie > 0 ? [path[ie][0] - path[ie - 1][0], path[ie][1] - path[ie - 1][1]] : [1, 0];
                let kk = 0;
                for (let i = 1; i < lp.length; i += 1) { if (lp[i][1] > lp[kk][1] + 0.5 * scale) break; if (lp[i][1] <= lp[kk][1]) kk = i; }
                const ct = capLeadInTrail(glyphsByLabel, scale, path[ie], dE, path.slice(0, ie), lp, kk, local.start[0]);
                    if (ct) { wantStartX = ct.want; meetJoin = ct.join; }
              }
            }
          }
        }
        // after a capital, an oval letter (a c d g o …) stands further off (`meetJoins.capOvalGap`, share of the x-height; owner,
        // 2026-11-13, the sheet «IMENA»: «соединение от заглавной к буквам с овалами длиннее, строчная дальше от заглавной»): the
        // join is drawn to the letter where it now stands — longer, not bent. So does e after a capital whose exit runs into it
        // (L M A U H …; owner, 2026-11-14: «L соединялась со e под углом как с a» — e stood close up, the join steep)
        if (meet && meetJoin && prevLabel && prevLabel !== prevLabel.toLowerCase() && !meetJoin.exact && (meet.ovalInto.has(label) || (meet.loopInto.has(label) && meetJoin.type === "line")) && Number.isFinite(wantStartX))
        {
          wantStartX += (glyphsByLabel.script.meetJoins.capOvalGap ?? 0) * WIDE_ZONE_UNITS * scale;
          // (the letter moved on: the exit's cut is found again when the join is drawn, pointing at where the letter now stands)
          if (meetJoin.type === "line" && meetJoin.lineFrom) { delete meetJoin.trimExitTo; delete meetJoin.hp; delete meetJoin.lineFrom; }
        }
        const even = evens[rowIndex] && !loose && !prevExit && prevToken && tokenStartX === null && Number.isFinite(prevToken.inkMaxX);
        // a deck whose exits and lead-ins already meet (meta.script.exactJoins, the Bulgarian variant: every exit ends and every
        // lead-in starts halfway up the x-band at the same angle): the next letter starts exactly where the last one ended, off
        // the grid, and the tail is left as drawn (snapping the start and nudging the tail onto it bent the join)
        const exactJoin = Boolean(glyphsByLabel?.script?.exactJoins) && Boolean(prevExit) && !loose && !inCell && Math.abs(prevExit[1] - local.start[1]) < 0.75 * scale;
        // ...and a letter that starts elsewhere (on its oval: о а д с б ф) just touches the exit's end with its left side at that
        // height; the pen lifts there and writes the letter from its own start (the Bulgarian way: «просто контактом»)
        let touchDx = null;
        if (!exactJoin && glyphsByLabel?.script?.exactJoins && prevExit && !loose && !inCell && local.start[1] < prevExit[1] - 3 * scale) {
          const xs = pathXsAtY(local.strokes[0].d, prevExit[1]);
          if (xs.length) touchDx = local.start[0] - Math.min(...xs);
        }
        const exactTouch = touchDx !== null;
        // a letter placed by its stem (`local.stemDx`, ъ): the point `stemDx` right of its start is the one snapped to a line
        // `snapNotRight` (ъ, after a letter that joins it): not the NEAREST line but the one at or left of the point (with that share of a cell of
        // leeway to the right): the connector from the letter before then rises at least as steeply as the join angle, never flatter, and the
        // letter stands one cell closer to it than the nearest line would put it (owner, 2026-10-28)
        const notRight = prevExit && Number.isFinite(glyph.snapNotRight) ? CELL * (glyph.snapNotRight - 0.5) : 0;
        const snapStart = (x) => snapX(rowIndex, x - tokenPhase + (local.stemDx ?? 0) + notRight, local.start[1]) + tokenPhase - (local.stemDx ?? 0);
        let startX = exactJoin ? prevExit[0] : exactTouch ? prevExit[0] + touchDx : even
          ? prevToken.inkMaxX + EVEN_GAP * scale + pendingGap * CELL + (local.start[0] - local.minX)
          : loose || freeWord ? wantStartX : snapStart(wantStartX);
        // `#v` on a DRAWN slant grid (`propis2`, the dense paper: snapX.drawn): the letter still stands a fixed gap after the ink before it, but
        // on the nearest line — the stems of a letter lie on the lines (the capture was made on the grid), so a letter set between two lines
        // by the gap alone has all its stems between them (owner, 2026-10-28: «к» and «у» of the pairs «К к» / «У у» off the grid, tetrad 10).
        // On a hidden grid (the methodology paper) the even gap stays as it was. If the line is nearer than the half of the gap, the next one.
        if (even && snapX.drawn && !exactJoin && !exactTouch) {
          const lead = local.start[0] - local.minX;
          let cand = snapStart(startX);
          if (cand - lead < prevToken.inkMaxX + EVEN_GAP * scale * 0.6) cand = nextLineRight(snapX, rowIndex, cand, local.start[1]);
          startX = cand;
        }
        // meta.script.exactJoins (Boyan's Б В Г Д З Ъ О У Ф Ю): after a capital with no exit the next letter stands one steady gap
        // from its ink at the narrowest height, not from its box (и goes under Г's bar, Д's and Ъ's bellies no longer touch it)
        if (loose && afterNoExit && !glyph.noJoin && glyphsByLabel?.script?.exactJoins && prevGlyphStrokes && !inCell) {
          const rows = new Map();
          for (const m of prevGlyphStrokes) for (const [x, y] of samplePath(m.d, 40)) { const k = Math.round(y); rows.set(k, Math.max(rows.get(k) ?? -Infinity, x)); }
          let need = -Infinity;
          for (const m of local.strokes) for (const [x, y] of samplePath(m.d, 40)) {
            for (const k of [Math.round(y) - 1, Math.round(y), Math.round(y) + 1]) if (rows.has(k)) need = Math.max(need, rows.get(k) - x);
          }
          if (Number.isFinite(need)) startX = need + WIDE_NO_EXIT_GAP * scale + local.start[0];
        }
        // written apart or by the Nelson joins: never closer than CLEAR_INK (of the x-height) to the ink of the letter before, whatever
        // else placed it — f's tail under the line touched q's and s's (the pair check, owner, 2026-11-09: «как нам комплексно проверить
        // все соединения»)
        // (not before e's loop: the flick of the letter before is cut off there, e stands where it was)
        if (unjoined && loose && prevGlyphStrokes && !inCell && !afterSign && glyph.kind === "letter" && usShift === null && !nelsonJoin?.tg.intoLoop && meetJoin?.type !== "meet" && meetJoin?.type !== "line" && !meetJoin?.from && !meetJoin?.alongExit && !meetJoin?.exact) {
          const rows = new Map();
          for (const m of prevGlyphStrokes) for (const [x, y] of samplePath(m.d, 60)) { const k = Math.round(y); rows.set(k, Math.max(rows.get(k) ?? -Infinity, x)); }
          let need = -Infinity;
          for (const m of local.strokes) for (const [x, y] of samplePath(m.d, 60)) {
            for (const k of [Math.round(y) - 1, Math.round(y), Math.round(y) + 1]) if (rows.has(k)) need = Math.max(need, rows.get(k) - x);
          }
          const least = need + CLEAR_INK * WIDE_ZONE_UNITS * scale + local.start[0];
          if (Number.isFinite(need) && startX < least) startX = least;
        }
        // a capital after a capital: CAP_GAP_CELLS cells from the ink of the one before at the narrowest height (the same measure as after a capital
        // with no exit), then on the nearest slant line that keeps at least CAP_GAP_MIN of that gap
        if (capAfterCap && prevGlyphStrokes && !inCell) {
          const rows = new Map();
          for (const m of prevGlyphStrokes) for (const [x, y] of samplePath(m.d, 40)) { const k = Math.round(y); rows.set(k, Math.max(rows.get(k) ?? -Infinity, x)); }
          let need = -Infinity;
          for (const m of local.strokes) for (const [x, y] of samplePath(m.d, 40)) {
            for (const k of [Math.round(y) - 1, Math.round(y), Math.round(y) + 1]) if (rows.has(k)) need = Math.max(need, rows.get(k) - x);
          }
          const want = (Number.isFinite(need) ? need : cursorX - local.minX) + CAP_GAP_CELLS * CELL + local.start[0];
          let cand = snapStart(want);
          if (cand < want - (1 - CAP_GAP_MIN) * CELL) cand = nextLineRight(snapX, rowIndex, cand, local.start[1]);
          startX = cand;
        }
        // a digit inside a number («25») is set on the grid too, on the first slant line not left of where it would go (a sign is never written between lines)
        if (inCell) {
          // the cell: the next one inside a number, one cell skipped before a new token, the first whole cell after anything else
          const S = cellGrid.size;
          const o = cellGrid.origin(rowIndex);
          const firstFree = (x) => Math.ceil((x - o) / S - 1e-6);
          let k;
          if (tokenStartX !== null) k = cellNext ?? firstFree(cursorX + WIDE_PUNCT_GAP * scale);
          else if (prevToken) k = (prevToken.cellNext ?? firstFree(prevToken.inkMaxX + WIDE_PUNCT_GAP * scale)) + 1 + pendingGap;
          else k = firstFree(WIDE_LEFT_PAD + (indents[rowIndex] + pendingGap) * CELL);
          // a digit touches the RIGHT side of its cell (as in the school cell: the «1» from the top right corner); a sign stands in the middle
          const isSign = isCellSign(label);
          startX = (isSign ? o + k * S + (S - (local.maxX - local.minX)) / 2 - local.minX : o + (k + 1) * S - local.maxX) + local.start[0];
          cellNext = k + 1;
        } else if (loose && glyph.kind === "digit") {
          if (snapX.hidden) {
            // the grid is not drawn: the digits of a number stand a steady gap apart («20», not «2 0» when the next line is far)
            startX = wantStartX + (WIDE_DIGIT_GAP - WIDE_PUNCT_GAP) * scale;
          } else {
            startX = snapStart(wantStartX);
            if (startX < wantStartX - 1e-6) startX = snapStart(startX + CELL);
            // dense slants (`script.hand`, the Ukrainian paper): the digit takes the first drawn line that keeps it clear of the digit before at
            // every height, not the box of that digit: «2026» fell apart into «2 0 2 6» (owner, 2026-12-23)
            if (glyphsByLabel.script?.hand && snapX.drawn && prevGlyphStrokes) {
              const least = clearStart(prevGlyphStrokes, local, DIGIT_CLEAR * scale);
              if (Number.isFinite(least)) { startX = snapStart(least); if (startX < least - 1e-6) startX = nextLineRight(snapX, rowIndex, startX, local.start[1]); }
            }
          }
        }
        // A word is placed by the START of its first letter, but some letters (с а о д ...) have their ink to the LEFT of the start:
        // "любит спать" then touched ("любитспать"). The ink of the new word must stay clear of the previous word by a visible gap:
        // otherwise it moves on to the next slant line. Signs repeated in a row (samples, mixed sequences) keep their measured step: only a word next to something is checked.
        if (!even && !inCell && !loose && !prevExit && prevToken && tokenStartX === null && prevToken.token !== token && (labels.length > 1 || prevToken.isWord || glyph.kind === "digit") && Number.isFinite(prevToken.inkMaxX)) {
          const lead = local.start[0] - local.minX;
          // after a comma / full stop the next word or number stands a word space off the MARK, not huddled against it
          // («1 кот, 2 кота», «в 7 утра, в 9 вечера»): the mark is small, the gap to it reads as no gap at all
          const afterMark = /[.,!?;:]$/.test(prevToken.token);
          // (a plain word space here is ~2x WIDE_WORD_MIN_GAP; after a mark at least 1.8x, measured from the mark's ink)
          const minGap = WIDE_WORD_MIN_GAP * (afterMark ? 1.8 : glyph.kind === "digit" ? 1.2 : 1) * scale;
          for (let k = 0; k < 4 && startX - lead < prevToken.inkMaxX + minGap; k += 1) startX = snapStart(startX + CELL);
          // ...and not much further than a word space either: the step in cells counts from the START of the previous word, so after a
          // wide one-letter word («В классе», «У меня») the gap came out twice a word space. Moved back line by line while the gap stays
          // at least a plain word space (spaces typed on purpose, `pendingGap`, are kept).
          const plain = Math.max(minGap, WIDE_WORD_SPACE * scale);
          for (let k = 0; k < 4 && pendingGap === 0; k += 1) {
            const back = snapStart(startX - CELL);
            if (back >= startX - 1e-6 || back - lead < prevToken.inkMaxX + plain) break;
            startX = back;
          }
        }
        // THE WORD SPACE (owner, 2026-10-29): between two tokens (letters, words, a pair «Р р») the LEFT EDGE of the next one (the start of its letter, or its ink in the narrow row when that reaches further left) stands TWO CELLS (2 x 5 mm = 10 mm on any
        // paper) after the rightmost point of the ink of the one before (all of it, bars and tails too); the start of the letter keeps its place on its slanted line relative to that edge (`lead`). On the drawn slant grid (dense paper) the edge is counted from the slanted line it lies on
        // (the nearest line within `tol`: the drawings end a little off their line), else from the next line to the right of it, so the next start is on a line again; on
        // any other paper there is no line to keep to: the start is exactly 2 cells after the edge. The same everywhere: between letters, between words, in the pairs of the
        // alphabet rows (`#v`). Not for: samples of one sign repeated across a row (they keep their own step), the elements (sticks, hooks), digits, punctuation. The Bulgarian deck (`meta.script`) is laid out in the same frame as the Russian one and its ink leaned afterwards as one piece (scriptGeometry.js), so
        // the gap stays two cells along ITS slanted lines too.
        if (!inCell && !loose && !prevExit && !exactJoin && !exactTouch && prevToken && tokenStartX === null && isLetters && prevToken.isLetters && (prevToken.token !== token || once[rowIndex]) && !glyph.noJoin && glyph.kind !== "digit" && Number.isFinite(prevToken.bandX)) {
          let edgeX = prevToken.bandX;
          if (snapX.drawn) {
            const near = snapX(rowIndex, prevToken.bandX, prevToken.bandY);
            edgeX = near >= prevToken.bandX - 3 * scale ? near : nextLineRight(snapX, rowIndex, near, prevToken.bandY);
          }
          // how far the start of the letter is right of its own left edge in the narrow row (the left tangent of its ink: a round letter, «а» «о» «с», begins on its right side)
          let leftU = Infinity;
          const bTop = WIDE_BASELINE_Y - (WIDE_ZONE_UNITS / 2) * scale;
          for (const st of local.strokes) for (const q of samplePath(st.d, 60)) if (q[1] >= bTop - 1e-6 && q[1] <= WIDE_BASELINE_Y + 1e-6) leftU = Math.min(leftU, q[0] + q[1] * WIDE_JOIN_TAN);
          const lead = Number.isFinite(leftU) ? Math.max(0, local.start[0] + local.start[1] * WIDE_JOIN_TAN - leftU) : 0; // the left edge is the start or, when the ink in the row reaches further left, that (г and ч begin LEFT of their ink in the row: their flag is above it)
          startX = edgeX + (prevToken.bandY - local.start[1]) * WIDE_JOIN_TAN + (2 + pendingGap) * CELL + lead; // every extra space typed (`_N`, the gap of the units of a multiplied row) adds a cell
          if (snapX.drawn) startX = snapStart(startX);
          else { tokenPhase = 0; tokenPhase = startX - snapStart(startX); } // no drawn lines: exactly two cells, and the rest of the word is joined on the lattice shifted by that
        }
        // the print style's papers (`cell.onLines`, src/handwriting/printPapers.js, Ilyukhina's cells): wherever the rules above put it, a letter
        // written apart starts ON a line of the paper's cells — its ink moves on to the first line at or right of where it would begin. A letter
        // is half its 1 cm letter-cell wide (two thirds when wide), so with a small `letterGap` the letters of a word stand one letter-cell apart;
        // a `wordGap` of a letter's height leaves two cells clear between words.
        // (a mark — comma, full stop — stays where it is, against the letter before it)
        if (cellGrid?.onLines && !inCell && (glyph.kind === "letter" || glyph.kind === "digit")) {
          const S = cellGrid.size;
          const o = cellGrid.origin(rowIndex);
          const lead = local.start[0] - (local.apartMinX ?? local.minX);
          startX = o + Math.ceil((startX - lead - o) / S - 1e-6) * S + lead;
        }
        // a printed sample on a paper of dense slants (`script.evenWords`, the Ukrainian «Друковані»): its upright words keep to no slant line — every
        // word stands exactly `wordGap` after the ink of the one before; snapped, the spaces came out from half a letter to two
        if (glyphsByLabel.script?.evenWords && !inCell && prevToken && tokenStartX === null && Number.isFinite(prevToken.inkMaxX) && (glyph.kind === "letter" || glyph.kind === "digit")) {
          startX = prevToken.inkMaxX + (glyphsByLabel.script.wordGap ?? WIDE_WORD_SPACE) * scale + pendingGap * CELL - (local.apartMinX ?? local.minX) + local.start[0];
        }
        // `script.hand`: a mark after a word stands off the ink AT ITS OWN HEIGHT, not off the furthest point of the word: under the flag of a
        // final «б» the full stop stood a letter away («хліб .», owner, 2026-12-23)
        // (the other joined hands: only after «б» itself, «хлеб.» — the marks after every other letter stay where they were; owner, 2026-12-23)
        if (loose && glyph.kind === "punct" && (glyphsByLabel.script?.hand || (prevLabel === "б" && !unjoined)) && !inCell && prevGlyphStrokes) {
          const least = clearStart(prevGlyphStrokes, local, MARK_CLEAR * scale, WIDE_BASELINE_Y - WIDE_ZONE_UNITS * scale);
          if (Number.isFinite(least) && least < startX) startX = least;
        }
        if (usShift !== null) startX = local.start[0] + usShift;
        // a hand's run on a paper whose slants are drawn: its stems go onto the lines, at the first place not left of where it would stand
        if (glyph.local && snapX.drawn) {
          let wanted = startX;
          // after an opening mark («(», «"») the word stands off the mark's ink at its own heights, not off the leaning mark's box
          if (loose && afterSign && prevGlyph?.opens && prevGlyphStrokes) {
            const least = clearStart(prevGlyphStrokes, local, DIGIT_CLEAR * scale);
            if (Number.isFinite(least) && least < wanted) wanted = least;
          }
          // a word after a number: the space is measured at the heights they share; from the leaning top of the digit to the foot of the word it
          // came out twice a word space («5   риб»)
          if (tokenStartX === null && /№\d$/.test(prevToken?.token ?? "") && pendingGap === 0) {
            const least = clearStart(strokes.filter((m) => m.d && !m.dot), local, 1.2 * (glyphsByLabel.script.wordGap ?? WIDE_WORD_SPACE) * scale);
            if (Number.isFinite(least) && least < wanted) wanted = least;
          }
          startX = snapStart(wanted);
          if (startX < wanted - 0.5 * scale) startX = nextLineRight(snapX, rowIndex, startX + local.stemDx, local.start[1]) - local.stemDx;
        }
        if (copyBoundary) copyStartX = startX;
        const dx = startX - local.start[0];
        const copyInk = dashed ? { dashed: true, opacity: WIDE_FLAT_COPY_OPACITY, copyX: copyStartX ?? tokenStartX ?? startX } : {};
        const moved = local.strokes.map((s, si) => ({ d: transformPathD(s.d, { translateX: dx }), ...(glyph.missing ? { missing: true } : {}), ...(glyph.continuousStrokes?.includes(si) ? { continuous: true } : {}), ...(glyph.dotWidth && glyph.dotStrokes?.includes(si) ? { width: glyph.dotWidth } : {}), ...copyInk }));
        if (joined) moved.forEach((s, si) => {
          if (si > 0 && (si > local.exitStrokeIndex || glyph.dotStrokes?.includes(si) || glyph.noDotStrokes?.includes(si)
            || (american || nelson) && americanMarkFollowsWord(label, si)
            || /точка|черта|гачек/.test(glyph.strokes?.[si]?.name ?? ""))) s.repeatMark = true;
        });
        let highJoined = false;
        if (prevExit && !exactJoin && !exactTouch) {
          // No connector stroke in this method: the previous letter's tail ends ON the next
          // letter's first stroke, where that stroke crosses the tail's own height. The tail's
          // end is nudged (by the sub-grid slack left after snapping the start) to land exactly
          // there, so nothing sticks out past the contact point and the next letter then runs
          // its own captured path from its start point (it retraces the stem above the contact).
          // candidates: every place the next stroke crosses the tail's height, plus (when the stroke starts lower than
          // that) the slant line of its start point carried on above it; the nearest one to the tail's end wins
          let st0h = getPathEndpoints(moved[0].d).start;
          // `joinToApex` (ч): joined to the letter before, it begins at the TOP of its stem (the flag): the connector goes up there by itself and the stem
          // is not written again from the middle line. Alone, ч keeps its start on the middle line
          const apexCut = glyph.joinToApex ? cutAtApex(moved[0].d) : null;
          if (apexCut) { moved[0] = { ...moved[0], d: apexCut.rest }; st0h = apexCut.apex; }
          // the tail of a descender (у д з) is ONE long cubic from the loop under the line: rebuilding it from its start (retargetTailEndD), or pulling its last piece onto the next stem (alignLastPieceD), swallowed the loop (з before е ё), so only its end is moved
          const descTail = lastCubicStartY(strokes[prevExitStroke].d) > WIDE_BASELINE_Y + 4 * scale;
          const riseToStart = prevExit[1] - st0h[1];
          // (a variant's straight exit — ү ұ, `topJoinsStraight` — is built below, by its own rule: this move of the old tail's end would keep the tail's curve)
          const ownStraight = glyphsByLabel?.script?.topJoinsStraight?.includes(prevLabel);
          if (!ownStraight && !glyph.joinLeft && !glyph.touchFirstLine && ((riseToStart > 5 * scale && riseToStart < 16 * scale) || glyph.joinAtStart)) {
            const q = samplePath(moved[0].d, 40).find((p) => Math.hypot(p[0] - st0h[0], p[1] - st0h[1]) > 4 * scale);
            if (q) {
              const dl = Math.hypot(q[0] - st0h[0], q[1] - st0h[1]);
              // the tail already ends (almost) at that start (`propis2` г starts where exits end): keep the tail's own shape, only
              // move its end there; reshaping it from its launch flattened о's connector into a long low line
              // `joinReverse` (ы2): the letter opens DOWNWARDS (a stem from its top), the connector comes from below: the arrival direction is the opening direction turned round
              const near = !glyph.joinSmooth && Math.hypot(prevExit[0] - st0h[0], prevExit[1] - st0h[1]) < 3 * scale; // `joinSmooth` (ч): even a tail that already ends on the start is bent to enter along the opening direction
              const d3 = apexCut && !descTail ? retargetTailEndD(strokes[prevExitStroke].d, st0h, apexCut.dir, glyph.joinArrive) : glyph.joinSmooth && !descTail ? bendTailEndD(strokes[prevExitStroke].d, st0h, [(q[0] - st0h[0]) / dl, (q[1] - st0h[1]) / dl]) : near || descTail ? moveTailEndD(strokes[prevExitStroke].d, st0h) : retargetTailEndD(strokes[prevExitStroke].d, st0h, glyph.joinStraight ? null : [((glyph.joinReverse ? -1 : 1) * (q[0] - st0h[0])) / dl, ((glyph.joinReverse ? -1 : 1) * (q[1] - st0h[1])) / dl], glyph.joinArrive);
              if (d3) { strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: d3 }; highJoined = true; }
            }
          }
          if (glyphsByLabel?.script?.topJoins && !highJoined && !prevExitIsTail && !inCell && !loose && !innerPiece.has(pieceIndex)) {
            const straightExit = Boolean(glyphsByLabel.script.topJoinsStraight?.includes(prevLabel));
            // the line goes to the START of the next letter (top for п р т н и к, the middle line for з о е я л м …: owner 2026-10-31, «должна точно воткнуться в начало з»). Only а с д ф б, which are
            // entered from the left of their oval, are aimed at the point of the oval where the Russian join lands
            let tgt = st0h;
            // (owner 2026-11-01: «слегка изогнуто, как у ө»: before an oval entered from the left, а с д ф б е ё, the exit is bent like that of о: it leaves along the hook and arrives at the oval's point at 35°, not the short straight rise of the Russian deck)
            const ovalJoin = Boolean(glyph.joinLeft) && !straightExit;
            if (glyph.joinLeft) {
              const xs = pathXsAtY(glyph.touchFirstLine ? firstCurveD(moved[0].d) : moved[0].d, prevExit[1]);
              const cx = xs.length ? xs.reduce((m, c) => (Math.abs(c - prevExit[0]) < Math.abs(m - prevExit[0]) ? c : m)) : null;
              tgt = [cx !== null && Math.abs(cx - prevExit[0]) < curNudge * scale ? cx : prevExit[0], prevExit[1]];
            }
            if (straightExit || ovalJoin || tgt[1] < prevExit[1] - 10 * scale) {   // ү ұ з: to the start of ANY next letter (top, middle line), one rule for all
              // it arrives along the stem of the next letter (the way the letter itself goes down from its start, turned round), so the two lie on one line and there is no wedge between them
              const aft = samplePath(moved[0].d, 60).find((q) => Math.hypot(q[0] - st0h[0], q[1] - st0h[1]) > 6 * scale);
              const al = aft ? Math.hypot(aft[0] - st0h[0], aft[1] - st0h[1]) : 0;
              // a straight exit meets the next letter's start at an angle (з: the line comes up at ~50° and the hat of з leaves its start another way): the little piece at the start is not
              // written and the line runs into the hat where it continues the line's own direction (owner 2026-10-31: «без излома»)
              let join = tgt, rest = null;
              if (straightExit && tgt === st0h && aft && aft[1] <= st0h[1] + 1) {
                const p0e = (() => { const nn = strokes[prevExitStroke].d.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g).map(Number); return [nn[nn.length - 8], nn[nn.length - 7]]; })();
                const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]);
                const lead = ang(st0h, aft), line = ang(p0e, st0h);
                let turn = ((lead - line) * 180) / Math.PI; while (turn > 180) turn -= 360; while (turn < -180) turn += 360;
                if (Math.abs(turn) > 12 && Math.abs(turn) < 100) {
                  const pts = samplePath(moved[0].d, 80);
                  for (let i = 3; i < Math.min(pts.length, 50); i += 1) {
                    const tq = ang(pts[i - 1], pts[i + 1] ?? pts[i]);
                    const cd = ang(p0e, pts[i]);
                    let df = ((tq - cd) * 180) / Math.PI; while (df > 180) df -= 360; while (df < -180) df += 360;
                    if (Math.abs(df) < 8) { const cut = cutPathNear(moved[0].d, pts[i]); if (cut) { join = cut.pt; rest = cut.rest; } break; }
                  }
                }
              }
              const d4 = topJoinD(strokes[prevExitStroke].d, join, ovalJoin ? [Math.cos((OVAL_JOIN_ARRIVE_DEG * Math.PI) / 180), -Math.sin((OVAL_JOIN_ARRIVE_DEG * Math.PI) / 180)] : tgt === st0h && aft && aft[1] > st0h[1] ? [(st0h[0] - aft[0]) / al, (st0h[1] - aft[1]) / al] : null, descTail, straightExit);
              if (d4) { strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: d4 }; if (rest) moved[0] = { ...moved[0], d: rest }; highJoined = true; }
            }
          }
          const candidates = highJoined ? [] : pathXsAtY(glyph.touchFirstLine ? firstCurveD(moved[0].d) : moved[0].d, prevExit[1]);
          const st0 = getPathEndpoints(moved[0].d).start;
          if (!highJoined && st0[1] > prevExit[1]) candidates.push(st0[0] + (st0[1] - prevExit[1]) * WIDE_JOIN_TAN);
          const contactX = candidates.length ? candidates.reduce((b, c) => (Math.abs(c - prevExit[0]) < Math.abs(b - prevExit[0]) ? c : b)) : null;
          // next stroke opens with a straight rise (г): the tail and that rise must be ONE straight line
          let aligned = false;
          const sampled = samplePath(moved[0].d, 30);
          const rp = sampled.find((q) => Math.hypot(q[0] - st0[0], q[1] - st0[1]) > 6);
          // (`curNoAlign`, ъ: its connector begins with the second pass over the bottom of the belly, which this would drag sideways off the first pass)
          if (!highJoined && !curNoAlign && !descTail && rp && rp[0] > st0[0] && rp[1] < st0[1] && Math.abs(st0[1] - prevExit[1]) < 8 * scale) {
            const slope = (rp[0] - st0[0]) / (st0[1] - rp[1]); // dx per unit of rise
            const rising = Math.atan2(st0[1] - rp[1], rp[0] - st0[0]) * (180 / Math.PI);
            if (rising > 30 && rising < 70) {
              const lineX = (y) => st0[0] + (st0[1] - y) * slope;
              const d2 = alignLastPieceD(strokes[prevExitStroke].d, lineX, 9 * scale, glyph.joinOntoStart ? st0 : null);
              if (d2) { strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: d2 }; aligned = true; }
            }
          }
          // a letter that starts LOWER than the tail ends and goes up from its start (е ё о): the contact at the tail's height lies on the
          // letter's own stroke past its start, so the tail ran into the letter and the pen came back to the start; the tail ends ON the start
          // (owner, 2026-11-21: «соединение не протыкает е, а заканчивается строго на точке начала»). Only a glyph marked `joinOntoStart` (the data of the
          // copybook letters since then): a deck built before keeps its joins exactly
          let ontoStart = false;
          const onStroke = contactX !== null && pathXsAtY(moved[0].d, prevExit[1]).some((x) => Math.abs(x - contactX) < 0.5 * scale);
          if (glyph.joinOntoStart && !aligned && !highJoined && onStroke && st0[1] > prevExit[1] + 0.3 * scale && Math.hypot(st0[0] - prevExit[0], st0[1] - prevExit[1]) < 12 * scale) {
            const d5 = swingTailEndD(strokes[prevExitStroke].d, st0) ?? moveTailEndD(strokes[prevExitStroke].d, st0);
            if (d5) { strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: d5 }; ontoStart = true; }
          }
          if (!aligned && !ontoStart && contactX !== null && Math.abs(contactX - prevExit[0]) < curNudge * scale) {
            strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: shiftPathEndXD(strokes[prevExitStroke].d, contactX - prevExit[0]) };
          }
          // `meta.script.growJoins` (the Kazakh variant, owner 2026-10-31: «соединяем с верхней точкой следующей буквы»; only for a connector that is a stroke of its own: the exits that are part of a letter (п и …) are left as in the Russian deck): the connector is carried on to the START of the next
          // letter when it has not reached it. After и п р т н … the nudges above end it on the stem at the middle line; it is grown up the stem to its top. After a round letter
          // (о а д …), which starts on the middle line, nothing is left to grow. Only upwards or level, and only a short way (more than a hair, less than `GROW_JOIN_MAX`)
          // (a letter entered from the LEFT of its oval, joinLeft: а с ф д б, owner 2026-10-31 «соединяем с левой крайней точкой овала, не с точкой начала»: the connector already ends there, nothing to grow)
          if (glyphsByLabel?.script?.growJoins && prevExitIsTail && !inCell && !loose && !glyph.joinLeft) {
            const tailEnd = getPathEndpoints(strokes[prevExitStroke].d).end;
            let target = getPathEndpoints(moved[0].d).start;
            // `growToApex` (л м in the Kazakh variant, owner 2026-10-31; the copybook's «Бол»: the connector runs into the left leg of л and up to its top, the little stub at the
            // bottom of the Russian л is not written): the target is the FIRST top of the letter's first stroke
            if (glyph.growToApex) {
              const ap = samplePath(moved[0].d, 200); let best = ap[0], seen = false;
              for (const q of ap) { if (q[1] < best[1]) best = q; if (best[1] < target[1] - 10 * scale) seen = true; if (seen && q[1] > best[1] + 8 * scale) break; }
              // (on a narrow row the connector may end well short of that top: then it is only carried to the start, as the stub's top)
              if (seen && Math.hypot(best[0] - tailEnd[0], best[1] - tailEnd[1]) < GROW_JOIN_MAX * scale) target = best;
            }
            const dist = Math.hypot(target[0] - tailEnd[0], target[1] - tailEnd[1]);
            // (owner 2026-11-01, Бш Бц …: «соединение сначала пересекает штрих, потом идёт кверху с другой стороны»: a connector that is one cubic (M C, from under the oval) met the first stem of the next letter at the angle of the stem
            // itself (65°) and crossed its lower hook.) Before a STEM the connector is rebuilt as one cubic that keeps its own start and arrives at the stem's start / top at STEM_ARRIVE_DEG, shallower than the stem, so it stays on the left
            // of the stem line all the way.
            let stemRebuilt = false;
            {
              const aft2 = samplePath(moved[0].d, 40).find((q) => Math.hypot(q[0] - target[0], q[1] - target[1]) > 4 * scale);
              const dd0 = strokes[prevExitStroke].d.match(/[MC]|-?\d*\.?\d+(?:[eE][+-]?\d+)?/g) || [];
              if (aft2 && dd0[0] === "M") {
                let ux = aft2[0] - target[0], uy = aft2[1] - target[1];
                if (uy > 0) { ux = -ux; uy = -uy; }
                const stemDeg = (Math.atan2(-uy, ux) * 180) / Math.PI;                       // the stem's own angle (up along it), degrees from the horizontal
                // the connector may be several cubics (Э В Р …: the loop under the oval, then the rise): it is kept up to its LOWEST point and rebuilt from there
                const segs = []; { let i = 0; while (i < dd0.length) { const c = dd0[i], m = c === "M" ? 2 : 6; segs.push({ c, v: dd0.slice(i + 1, i + 1 + m).map(parseFloat) }); i += 1 + m; } }
                let low = 0; segs.forEach((sg, i) => { const e = sg.v.slice(-2); if (e[1] >= segs[low].v.slice(-2)[1] - 1e-6) low = i; });
                const p0 = segs[low].v.slice(-2);
                if (low < segs.length - 1 && stemDeg > 55 && stemDeg < 85 && target[0] > p0[0] + 4 && target[1] < p0[1] - 4 * scale) {
                  const chord = Math.hypot(target[0] - p0[0], target[1] - p0[1]), kk2 = chord * STEM_ARRIVE_K, kk1 = low === 0 ? 0 : chord * 0.3;
                  const f3 = (v) => v.toFixed(3);
                  const th = (STEM_ARRIVE_DEG * Math.PI) / 180;
                  const c1 = low === 0 ? [segs[1].v[0], segs[1].v[1]] : [p0[0] + kk1, p0[1]];  // a single cubic keeps its own first control point, a longer path leaves its lowest point horizontally
                  const head = segs.slice(0, low + 1).map((sg) => `${sg.c} ${sg.v.map(f3).join(" ")}`).join(" ");
                  strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: `${head} C ${f3(c1[0])} ${f3(c1[1])} ${f3(target[0] - Math.cos(th) * kk2)} ${f3(target[1] + Math.sin(th) * kk2)} ${f3(target[0])} ${f3(target[1])}` };
                  stemRebuilt = true;
                }
              }
            }
            // (a letter that starts a little LOWER than the connector ends, л м я: it starts on the middle line; the connector comes within a hair of that start and is carried to it,
            // owner 2026-10-31: «соединение от ә идёт в начало л». A start well below the connector's end is not reached.)
            if (!stemRebuilt && dist > GROW_JOIN_MIN * scale && dist < GROW_JOIN_MAX * scale && (target[1] <= tailEnd[1] + 1 * scale || dist < 5 * scale)) {
              const f2 = (v) => v.toFixed(3);
              // a SMOOTH piece (owner 2026-10-31: «плавный изгиб вверх или по прямой», not a vertical stub): it leaves along the direction the connector was going and arrives
              // along the way the next letter goes from its start (a stem written downwards is entered from below, so the direction is turned round)
              const dTail = strokes[prevExitStroke].d.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?/g).map(Number);
              const tdx = dTail[dTail.length - 2] - dTail[dTail.length - 4], tdy = dTail[dTail.length - 1] - dTail[dTail.length - 3];
              const tl = Math.hypot(tdx, tdy) || 1;
              const after = samplePath(moved[0].d, 40).find((q) => Math.hypot(q[0] - target[0], q[1] - target[1]) > 4 * scale);
              let adx = after ? after[0] - target[0] : 0, ady = after ? after[1] - target[1] : -1;
              if (ady > 0) { adx = -adx; ady = -ady; }
              const al = Math.hypot(adx, ady) || 1;
              const k1 = dist * 0.4, k2 = dist * 0.4;
              strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: `${strokes[prevExitStroke].d} C ${f2(tailEnd[0] + (tdx / tl) * k1)} ${f2(tailEnd[1] + (tdy / tl) * k1)} ${f2(target[0] - (adx / al) * k2)} ${f2(target[1] - (ady / al) * k2)} ${f2(target[0])} ${f2(target[1])}` };
            }
          }
        }
        if (nelsonJoin) {
          const { kind, ex, tg } = nelsonJoin;
          if (ex.trim) {
            const at = strokes.indexOf(prevGlyphStrokes[ex.trim.si]);
            if (at >= 0) strokes[at] = { ...strokes[at], d: ex.trim.d };
          }
          const pe = ex.p, ns = [tg.p[0] + dx, tg.p[1]];
          const L = Math.hypot(ns[0] - pe[0], ns[1] - pe[1]);
          const ch = nlsUnit(ns[0] - pe[0], ns[1] - pe[1]);
          let c1, c2;
          // a level join to a letter of the x-height SAGS: it leaves the top of the letter, dips under the x-line and comes up to the next
          // letter's top (owner, 2026-11-09: «третье соединение … нет прогиба, как в оригинале»; the guide's o–a, w–o: 0.18 of the
          // x-height deep, a Bézier's middle is 3/4 of its control points' offset)
          // down from the arch in one S, level into e's bar; from a letter that ends going UP (v w o: Nelson's «over»), first on up and over
          // in a little hook, then the S
          // (from under s: leaving level, its first handle `bowlArc` of the way along, arriving steep — one parabola up to the letter's top)
          if (nelsonJoin.bowlArc) { const up = nlsUnit(0.3, -1); c1 = [pe[0] + (ns[0] - pe[0]) * nelson.bowlArc, pe[1]]; c2 = [ns[0] - up[0] * L * 0.35, ns[1] - up[1] * L * 0.35]; }
          // (f into an oval: on along the bar's own curve, rising out of its sag, and along the oval's arc into it; leaving level, as the
          // bar was going at its lowest point; `ovalSag` of the x-height more under the oval's left side, as Nelson's)
          else if (nelsonJoin.ovalIn) { const sg = (nelson.ovalSag * WIDE_ZONE_UNITS * scale) / 0.75; c1 = [pe[0] + L * 0.4, pe[1]]; c2 = [ns[0] - tg.t[0] * L * 0.4, ns[1] - tg.t[1] * L * 0.4 + sg]; }
          else if (tg.rebuild) { c1 = ex.t[1] < -0.3 ? [pe[0] + ex.t[0] * L * 0.35, pe[1] + ex.t[1] * L * 0.35] : [pe[0] + L * 0.45, pe[1]]; c2 = [ns[0] - L * 0.45, ns[1]]; }
          else if (kind === "h" && Math.abs(ns[1] - pe[1]) < 12 * scale) {
            const sag = ((nelson.levelSagFrom[prevLabel] ?? nelson.levelSag) * WIDE_ZONE_UNITS * scale) / 0.75;
            c1 = [pe[0] + L / 3, pe[1] + sag];
            // into an oval: along its arc (tg.t, rising out of the sag); into a letter starting at the top left (n i r …): level
            c2 = tg.t ? [ns[0] - tg.t[0] * L / 3, ns[1] - tg.t[1] * L / 3] : [ns[0] - L / 3, ns[1] + sag];
          }
          else if (kind === "h" && ns[1] < pe[1]) { c1 = [pe[0] + L / 2.5, pe[1]]; c2 = [ns[0], ns[1] + L / 3]; } // up to an ascender: leaves level, arrives rising
          else if (kind === "h") { c1 = [pe[0] + L / 3, pe[1]]; c2 = [ns[0] - ch[0] * L / 3, ns[1] - ch[1] * L / 3]; } // down to a low start (e): leaves level, goes down to it
          // (into e as its bar: one long diagonal — it arrives at the loop half along its own chord, half as e's bar did, so it neither
          // waves on the way nor turns hard at the loop)
          // right and up into the loop's right side: leaving the foot along it (level, so the foot stays round) for a short way only,
          // so that it rises at once, and arriving upright
          else if (tg.intoLoop) { c1 = [pe[0] + ex.t[0] * L * nelson.diagLeave, pe[1] + ex.t[1] * L * nelson.diagLeave]; c2 = [ns[0] - tg.t[0] * L * 0.45, ns[1] - tg.t[1] * L * 0.45]; }
          else { const a = tg.t ?? ch; c1 = [pe[0] + ex.t[0] * L / 3, pe[1] + ex.t[1] * L / 3]; c2 = [ns[0] - a[0] * L / 3, ns[1] - a[1] * L / 3]; }
          const f3 = (v) => v.toFixed(3);
          strokes.push({ d: `M ${f3(pe[0])} ${f3(pe[1])} C ${f3(c1[0])} ${f3(c1[1])} ${f3(c2[0])} ${f3(c2[1])} ${f3(ns[0])} ${f3(ns[1])}`, join: true, ...(dashed ? { dashed: true, opacity: WIDE_FLAT_COPY_OPACITY, copyX: tokenStartX ?? startX } : {}) });
        }
        if (meetJoin && meetJoin.P && moved[0]) {
          const at = [meetJoin.P[0] + dx, meetJoin.P[1]];
          const cut = cutPathNear(toCubicPathD(moved[0].d), at, 0.6 * scale);
          if (cut) moved[0] = { ...moved[0], d: cut.rest };
          const ei = prevMeetExit?.ref ? strokes.indexOf(prevMeetExit.ref) : -1;
          const f3 = (v) => v.toFixed(3);
          if (meetJoin.trimExitTo != null && ei >= 0) {
            // the hook cut where the oval takes over
            const hp = meetJoin.hp.slice(0, meetJoin.trimExitTo + 1);
            strokes[ei] = { ...strokes[ei], d: `M ${hp.map((q) => `${f3(q[0])} ${f3(q[1])}`).join(" L ")}` };
          }
          if (meetJoin.type === "line" && ei >= 0 && !meetJoin.lineFrom && meetJoin.trimExitTo == null && prevMeetExit.ref) {
            // the exit rising more steeply than the line it runs into (a capital's exit into a letter set further off, `capOvalGap`;
            // owner, 2026-11-13: «линия соединения стала горбатой»): the exit is cut where its own direction points at the letter, and
            // the straight line goes on from there — no knee
            const hp = samplePath(prevMeetExit.ref.d, 160);
            const ang = (v) => Math.atan2(-v[1], v[0]);
            const off = (h) => Math.abs(ang(nlsUnit(hp[h + 1][0] - hp[h - 1][0], hp[h + 1][1] - hp[h - 1][1])) - ang(nlsUnit(at[0] - hp[h][0], at[1] - hp[h][1])));
            const last = hp.length - 2;
            if (off(last) > 0.12) {
              let cut = last, bestA = off(last);
              for (let h = last - 1; h > 0; h -= 1) {
                if (hp[h - 1][1] < hp[h][1]) break; // the exit's last rising run only
                const a = off(h);
                if (a < bestA) { bestA = a; cut = h; }
              }
              if (cut < last) {
                strokes[ei] = { ...strokes[ei], d: `M ${hp.slice(0, cut + 1).map((q) => `${f3(q[0])} ${f3(q[1])}`).join(" L ")}` };
                meetJoin.lineFrom = hp[cut];
              }
            }
          }
          if (meetJoin.type === "line" && ei >= 0) {
            // the exit's end turned onto the join's direction, then the straight join
            const d0 = toCubicPathD(strokes[ei].d);
            const tk = d0.match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?|[MC]/g);
            const n = tk.length;
            if (!meetJoin.lineFrom && n >= 7 && tk[n - 7] === "C") {
              const ex = Number(tk[n - 2]), ey = Number(tk[n - 1]), cx2 = Number(tk[n - 4]), cy2 = Number(tk[n - 3]);
              const len = Math.max(Math.hypot(ex - cx2, ey - cy2), 4 * scale);
              const ln = Math.hypot(at[0] - ex, at[1] - ey) > 0.5 * scale ? nlsUnit(at[0] - ex, at[1] - ey) : meetJoin.u;
              tk[n - 4] = f3(ex - ln[0] * len); tk[n - 3] = f3(ey - ln[1] * len);
              strokes[ei] = { ...strokes[ei], d: tk.join(" ") };
            }
            const E = meetJoin.lineFrom ?? prevMeetExit.p;
            if (Math.hypot(at[0] - E[0], at[1] - E[1]) > 0.5 * scale) strokes.push({ d: `M ${f3(E[0])} ${f3(E[1])} L ${f3(at[0])} ${f3(at[1])}`, join: true, ...(dashed ? { dashed: true, opacity: WIDE_FLAT_COPY_OPACITY, copyX: tokenStartX ?? startX } : {}) });
          }
          if (meetJoin.type === "join") {
            const E = meetJoin.start ?? meetJoin.from ?? prevMeetExit.p, L = Math.hypot(at[0] - E[0], at[1] - E[1]);
            // leaving LEVEL: from the top of o v b r (their exit ends rising: a hook up at the join otherwise) and from under s
            // (into e: across, dipping a little — e's bar)
            // (from a mid exit into e, and from a hook into an oval: on along the exit's own direction, no bend at the joint)
            const tE = meetJoin.valley || meetJoin.rise ? nlsUnit(...(meetJoin.startT ?? [0.6, 1])) : meetJoin.alongExit || meetJoin.oval ? nlsUnit(...prevMeetExit.t) : meetJoin.into ? nlsUnit(1, 0.3) : [1, 0], tT = nlsUnit(...meetJoin.t);
            const k2 = meetJoin.rise ? 0.5 : meetJoin.valley ? 0.6 : meetJoin.alongExit ? 0.3 : meetJoin.into ? 0.3 : meetJoin.from ? 0.35 : 0.4;
            const k1 = meetJoin.rise ? 0.5 : meetJoin.peak ? 0.3 : meetJoin.from || meetJoin.valley ? 0.5 : 0.4;
            const c1 = [E[0] + tE[0] * L * k1, E[1] + tE[1] * L * (meetJoin.rise ? 0.5 : meetJoin.peak ? 0.3 : meetJoin.valley ? 0.5 : 0.4)], c2 = [at[0] - tT[0] * L * k2, at[1] - tT[1] * L * k2];
            const f3 = (v) => v.toFixed(3);
            // (the retrace along the capital's curl stops where the curl's own direction points at the letter — the straight line goes
            // on from there without a bend; owner, 2026-11-13: «линия соединения стала горбатой» once the letter stood further off)
            let rp = meetJoin.path;
            if (meetJoin.exact && ei >= 0 && rp.length > 1) {
              // the exit's end turned onto the trail's first straight piece, as the capital's join into i / u does
              const tk = toCubicPathD(strokes[ei].d).match(/-?\d*\.?\d+(?:[eE][+-]?\d+)?|[MC]/g);
              const n = tk.length;
              if (n >= 7 && tk[n - 7] === "C") {
                const ex = Number(tk[n - 2]), ey = Number(tk[n - 1]), len = Math.max(Math.hypot(ex - Number(tk[n - 4]), ey - Number(tk[n - 3])), 4 * scale);
                const ln = nlsUnit(rp[1][0] - rp[0][0], rp[1][1] - rp[0][1]);
                tk[n - 4] = f3(ex - ln[0] * len); tk[n - 3] = f3(ey - ln[1] * len);
                strokes[ei] = { ...strokes[ei], d: tk.join(" ") };
              }
            }
            if (rp && rp.length > 2 && !meetJoin.exact) {
              const ang = (v) => Math.atan2(-v[1], v[0]);
              let j = rp.length - 1, bestA = Infinity;
              for (let i = 1; i < rp.length; i += 1) {
                const a = Math.abs(ang(nlsUnit(rp[i][0] - rp[i - 1][0], rp[i][1] - rp[i - 1][1])) - ang(nlsUnit(at[0] - rp[i][0], at[1] - rp[i][1])));
                if (a < bestA) { bestA = a; j = i; }
              }
              rp = rp.slice(0, j + 1);
            }
            const joinD = rp
              ? `M ${rp.map((p) => `${f3(p[0])} ${f3(p[1])}`).join(" L ")} L ${f3(at[0])} ${f3(at[1])}`
              : `M ${f3(E[0])} ${f3(E[1])} C ${f3(c1[0])} ${f3(c1[1])} ${f3(c2[0])} ${f3(c2[1])} ${f3(at[0])} ${f3(at[1])}`;
            strokes.push({ d: joinD, join: true, ...(dashed ? { dashed: true, opacity: WIDE_FLAT_COPY_OPACITY, copyX: tokenStartX ?? startX } : {}) });
          }
          if (!joined && !liftedRows[rowIndex]) {
            // A drawn connection can start away from the previous pen position (F's bar → its foot).
            // Continue on contact, ignoring dots and carons that are written after the word.
            let previousIndex = firstJoinStroke - 1;
            while (strokes[previousIndex]?.afterWord) previousIndex -= 1;
            let end = strokes[previousIndex] ? getPathEndpoints(strokes[previousIndex].d).end : null;
            for (const stroke of [...strokes.slice(firstJoinStroke), moved[0]]) {
              const { start, end: nextEnd } = getPathEndpoints(stroke.d);
              if (end && Math.hypot(start[0] - end[0], start[1] - end[1]) <= 0.6 * scale) stroke.continuous = true;
              end = nextEnd;
            }
          }
        }
        if (nelsonJoin?.tg.joinedForm && moved[0]) moved[0] = { ...moved[0], d: transformPathD(nelsonJoin.tg.joinedForm, { translateX: dx }) };
        if (nelsonJoin?.tg.entry && moved[nelsonJoin.tg.entry]) moved.unshift(...moved.splice(nelsonJoin.tg.entry, 1)); // (that stroke first)
        if (nelsonJoin?.tg.rebuild && moved[0]) moved[0] = { ...moved[0], d: nelsonRebuildStart(moved[0].d, [nelsonJoin.tg.p[0] + dx, nelsonJoin.tg.p[1]], nelsonJoin.tg.rebuild) };
        if (nelsonJoin?.tg.intoLoop && moved[0]) {
          const { top: T, left: Lp } = nelsonJoin.tg.intoLoop;
          moved[0] = { ...moved[0], d: nelsonLoopRound(moved[0].d, [nelsonJoin.tg.p[0] + dx, nelsonJoin.tg.p[1]], nelsonJoin.tg.t, [T[0] + dx, T[1]], [Lp[0] + dx, Lp[1]]) };
        }
        if (meet) (glyph.strokes ?? []).forEach((st, si) => { if (moved[si] && (st.name === "точка" || st.name === "гачек" || st.name === "черточка")) moved[si] = { ...moved[si], afterWord: true }; });
        if (american && (glyph.noJoin || isCap) && wordMarks.length) strokes.push(...wordMarks.splice(0));
        if (usJoin) {
          prevGlyphStrokes[usJoin.exitIndex].d = usJoin.exitD;
          strokes.push({ ...moved[0], d: usJoin.connector, join: true, continuous: true });
          moved[0] = { ...moved[0], d: transformPathD(usJoin.body, { translateX: dx }), continuous: true };
        }
        if (copyBoundary && repeatExit >= 0) {
          // Style joins sometimes meet directly on the next stroke or intentionally lift in a word.
          // In this exercise bridge any remaining gap and write it in the ink of the incoming copy.
          if (strokes.length > firstJoinStroke) {
            for (let i = firstJoinStroke; i < strokes.length; i++) {
              strokes[i] = { ...strokes[i], ...copyInk, continuous: true };
            }
            if (!prevExit || exactTouch || liftJoin || usJoin) moved[0] = { ...moved[0], continuous: true };
          } else if (!prevExit || exactTouch || liftJoin) {
            const from = getPathEndpoints(strokes[repeatExit].d).end;
            const to = getPathEndpoints(moved[0].d).start;
            if (Math.hypot(to[0] - from[0], to[1] - from[1]) > 0.006) {
              strokes.push({ d: repeatLink(from, to), join: true, continuous: true, ...copyInk });
            }
            moved[0] = { ...moved[0], continuous: true };
          }
        }
        const firstMovedIndex = strokes.length;
        // a letter written only in part (`#p`, partsGlyphMap): its strokes cut into its parts (letterParts.js), the ones not written marked hidden
        const movedOut = glyph.hiddenParts ? splitIntoParts(moved, glyph, glyph.hiddenParts) : moved;
        if (american && !glyph.hiddenParts) {
          movedOut.forEach((s, i) => (americanMarkFollowsWord(label, i) ? wordMarks : strokes).push(s));
        } else strokes.push(...movedOut);
        if (liftedRows[rowIndex] && glyph.trajectory && !glyph.upright && !glyph.hiddenParts && !dashed) markedRuns.set(firstMovedIndex, { count: movedOut.length, glyph });
        const cellRec = inCell ? { first: firstMovedIndex, count: moved.length, minX: local.minX + dx, maxX: local.maxX + dx, sign: isCellSign(label), dotFrom: startPoints.length, dotTo: startPoints.length } : null;
        cellRun.push(cellRec);
        if (prevExit && !exactTouch && !liftJoin) { joins.set(firstMovedIndex, prevExitStroke); if (glyph.joinLeft) joinLeftAt.add(firstMovedIndex); }
        if (joined) repeatExit = strokes.indexOf(movedOut[local.exitStrokeIndex]);
        if (tokenStartX === null || capAfterCap || copyBoundary) {
          // every token's first glyph gets ONE red start dot (owner, 2026-11-22: one per sample / copy — the bar of Э, the dots of ё get
          // theirs only in «Каждый штрих»), and so does a capital written apart after a capital; only the very first one also gets
          // direction arrows. `#k` («Каждый штрих»): the SAMPLE of a one-letter row has a dot at every element of its letter.
          const everyElement = strokeDotRows[rowIndex] && !dashed && (joined ? pieceIndex === 0 : labels.length === 1);
          const elementDots = everyElement ? elementStartPoints(glyph, movedOut) : null;
          if (elementDots) startPoints.push(...elementDots);
          let dotted = Boolean(elementDots);
          for (const [si, s] of movedOut.entries()) {
            if (!glyph.hiddenParts && glyph.noDotStrokes?.includes(si)) continue; // pen-lifts that need no "start here" mark (э's bar and exit tail)
            if (s.hidden) continue; // a part of the letter not written in this row (`#p`): no dot where it would start
            if (dotted && !everyElement) continue;
            if (!elementDots) startPoints.push(getPathEndpoints(s.d).start);
            dotted = true;
            if (!WIDE_DIRECTION_ARROWS || dashed || isWordToken) continue; // arrows: first copy of each element / letter only, never on words
            directionArrows.push(...longArrowsFor(s.d, scale, glyph.arrowSpan ?? null));
          }
          firstGlyph = false;
          if (cellRec) cellRec.dotTo = startPoints.length;
        }
        prevExit = [local.end[0] + dx, local.end[1]];
        prevExitIsTail = false;
        prevLabel = label;
        curNudge = WIDE_MAX_CONTACT_NUDGE;
        curNoAlign = false;
        prevExitStroke = firstMovedIndex + local.exitStrokeIndex;
        if (glyph.noJoin || glyph.noExit) { prevExit = null; prevExitStroke = -1; }
        // written apart (script.joins === false): no exit to join or to pull towards the next letter or word — unless the next glyph is the
        // next piece of this same composed letter (ш, ы), which is written joined
        if (unjoined && !innerPiece.has(pieceIndex + 1)) { prevExit = null; prevExitStroke = -1; }
        afterNoExit = Boolean(glyph.noExit);
        afterSign = Boolean(glyph.noJoin);
        prevCapital = isCap;
        prevGlyphStrokes = moved;
        prevGlyphOrigin = dx;
        prevMeetExit = null;
        if (meet && !inCell && glyph.kind === "letter" && !meet.noExit.has(label)) {
          // the exit: the last stroke that is not a lift (the dot of i j, the bar of t, a caron)
          const ei = (glyph.strokes ?? []).map((st) => st.name).findLastIndex((n) => !["точка", "черта", "гачек", "черточка"].includes(n));
          if (ei >= 0 && moved[ei]) {
            const q = samplePath(moved[ei].d, 40);
            const e1 = q[q.length - 1], e0 = q[Math.max(0, q.length - 4)];
            prevMeetExit = { p: e1, t: [e1[0] - e0[0], e1[1] - e0[1]], ref: moved[ei] };
          }
        }
        pendingTouchX = null;
        if (local.tail) {
          if (glyphsByLabel?.script?.exactJoins) {
            const ty = getPathEndpoints(local.tail.d).end[1];
            const xs = moved.flatMap((m) => pathXsAtY(m.d, ty));
            if (xs.length) pendingTouchX = Math.max(...xs);
          }
          pendingNudge = glyph.exitNudge ?? WIDE_MAX_CONTACT_NUDGE;
          pendingNoAlign = Boolean(glyph.tailNoAlign);
          pendingTail = { d: transformPathD(local.tail.d, { translateX: dx }), always: !!glyph.tailAlways, ...(glyph.tailContinuous ? { continuous: true } : {}), ...(dashed ? { dashed: true, opacity: WIDE_FLAT_COPY_OPACITY, copyX: tokenStartX ?? startX } : {}) };
          prevExit = null;
          prevExitStroke = -1;
        }
        cursorX = local.maxX + dx;
        if (!inCell) cellNext = null;
        if (tokenStartX === null) { tokenStartX = startX; tokenStartY = local.start[1]; tokenStrokeFrom = firstMovedIndex; }
        tokenMinX = Math.min(tokenMinX, local.minX + dx);
        tokenMaxX = Math.max(tokenMaxX, local.maxX + dx);
      }
      if (wordMarks.length) strokes.push(...wordMarks);
      // tailAlways glyphs (П, Т: the connector is drawn after the bar) keep their tail when nothing follows
      if (unjoined) pendingTail = null;
      if (pendingTail?.always) {
        delete pendingTail.always;
        strokes.push(pendingTail);
        prevExit = getPathEndpoints(pendingTail.d).end;
        prevExitStroke = strokes.length - 1;
      }
      // a free tail (end of a word / before a space) is cut by the nearest slant line as well
      if (prevExit && prevExitStroke >= 0) {
        const snapped = snapX(rowIndex, prevExit[0] - tokenPhase, prevExit[1]) + tokenPhase;
        if (Math.abs(snapped - prevExit[0]) < WIDE_MAX_CONTACT_NUDGE * scale) strokes[prevExitStroke] = { ...strokes[prevExitStroke], d: shiftPathEndXD(strokes[prevExitStroke].d, snapped - prevExit[0]) };
      }
      // meetJoins (the Slovene school hand): the dots of i j (and of ä ö ü), the carons of č š ž and the acute of ć are written after the whole word («pike na i in
      // strešice na ž naredi na koncu», Naša ulica 2; owner, 2026-11-13) — those strokes go to the end of the word, in their order
      if (meet && tokenStrokeFrom >= 0) {
        const own = strokes.slice(tokenStrokeFrom);
        const lifts = own.filter((st) => st.afterWord);
        if (lifts.length) strokes.splice(tokenStrokeFrom, own.length, ...own.filter((st) => !st.afterWord), ...lifts);
      }
      pendingGap = 0;
      if (tokenStartX !== null) {
        // the rightmost point of the token's ink (along the slant: the largest `x + tan·y`, the capitals' bars and the tails included): the gap to the next token is counted from it
        // (owner, 2026-10-29: first the narrow row only was tried, the bars of Г П Т and the bowl of Р then stood close to the next letter)
        let bandX = -Infinity, bandY = WIDE_BASELINE_Y, bestU = -Infinity;
        for (let si = tokenStrokeFrom; si >= 0 && si < strokes.length; si += 1) {
          for (const q of samplePath(strokes[si].d, 60)) { const u = q[0] + q[1] * WIDE_JOIN_TAN; if (u > bestU) { bestU = u; bandX = q[0]; bandY = q[1]; } }
        }
        prevToken = { isElement, isLetters, isWord: labels.length > 1, startX: tokenStartX, startY: tokenStartY, width: tokenMaxX - tokenMinX, repeatCells, inkMaxX: tokenMaxX, token, cellNext, bandX, bandY };
      }
      cellNext = null;
    }
    // squared paper: a sign between two digits stands in the middle between their ink (the digits stand against the right side of their
    // cells, so the middle of the sign's own cell is off-centre: the gap to the digit before is smaller than to the digit after)
    cellRun.forEach((rec, i) => {
      const prev = cellRun[i - 1], next = cellRun[i + 1];
      if (!rec?.sign || !prev || !next || prev.sign || next.sign) return;
      const shift = (prev.maxX + next.minX) / 2 - (rec.minX + rec.maxX) / 2;
      for (let j = rec.first; j < rec.first + rec.count; j += 1) strokes[j] = { ...strokes[j], d: transformPathD(strokes[j].d, { translateX: shift }) };
      for (let j = rec.dotFrom; j < rec.dotTo; j += 1) startPoints[j] = [startPoints[j][0] + shift, startPoints[j][1]];
    });
    const animStrokes = liftedRows[rowIndex] ? liftedAnimStrokes(strokes, markedRuns, american) : [];
    if (!liftedRows[rowIndex]) strokes.forEach((st, i) => {
      if (!joins.has(i)) { animStrokes.push(st); return; }
      const contact = getPathEndpoints(strokes[joins.get(i)].d).end;
      const start = getPathEndpoints(st.d).start;
      let transition = `M ${contact[0]} ${contact[1]} L ${start[0]} ${start[1]}`;
      if (joinLeftAt.has(i)) {
        // entered from the left of an oval: from the contact the pen runs CLOCKWISE round the oval -- the writing path
        // from its start to the contact, backwards -- to the letter's start point, and only then writes it as usual
        const pts = samplePath(st.d, 80);
        const limit = Math.max(2, Math.floor(pts.length * 0.7));
        let j = 0, best = Infinity;
        for (let k = 0; k < limit; k += 1) {
          const dd = Math.hypot(pts[k][0] - contact[0], pts[k][1] - contact[1]);
          if (dd < best) { best = dd; j = k; }
        }
        const back = [];
        for (let k = j; k >= 0; k -= 1) back.push(pts[k]);
        transition = `M ${contact[0]} ${contact[1]} ` + back.map((q) => `L ${q[0].toFixed(2)} ${q[1].toFixed(2)}`).join(" ");
      }
      animStrokes.push({ d: toCubicPathD(transition), continuous: true, ...(joined && st.dashed ? { dashed: true } : {}) });
      animStrokes.push({ ...st, continuous: true });
    });
    const trajectory = joined ? completeRepeatTrajectory(animStrokes, strokes, scale) : animStrokes;
    const width = strokes.length ? strokes.flatMap((s) => samplePath(s.d).map((p) => p[0])).reduce((a, b) => (b > a ? b : a), -Infinity) : 0;
    // `type: "element"` on purpose: PrintPageView already renders those as static ink with start
    // dots + direction arrows (no tap/animation).
    const segments = strokes.length
      ? [{ type: "element", xOffset: 0, strokes, width, startPoints, directionArrows, repeatChain: [], trajectory: { strokes: trajectory, ...(liftedRows[rowIndex] ? { lifted: true } : {}) } }]
      : [];
    return { word: line, rowIndex, x: 0, segments, ...(joined ? { joinedRepeat: joined } : {}),
      ...(elementRepeats[rowIndex] === false ? { separateElementCopies: true } : {}) };
  });
  placed.forEach((row, i) => { if (drops[i]) { row.drop = drops[i]; row.dropSide = dropSides[i]; } });
  placed.forEach((row, i) => {
    const seg = row.segments[0];
    if (!seg) return;
    const firstX = seg.strokes[0] ? getPathEndpoints(seg.strokes[0].d).start[0] : 0;
    seg.strokes = seg.strokes.map(({ copyX, ...st }) => {
      if (!st.dashed) return st;
      let out = st;
      if (solids[i]) { const { dashed, ...rest } = st; out = { ...rest, opacity: WIDE_SOLID_COPY_OPACITY }; }
      if (fades[i] && copyX !== undefined) out = { ...out, opacity: Math.round(Math.max(0, 1 - (copyX - firstX) / Math.max(1, WIDE_FADE_END_X - firstX)) * 100) / 100 };
      return out;
    });
    // the parts of a letter not written in this row (`#p`, layoutWideLinesIntoRows): laid out in their place, then left out
    if (seg.strokes?.some((st) => st.hidden)) {
      seg.strokes = seg.strokes.filter((st) => !st.hidden);
      if (seg.trajectory) seg.trajectory = { ...seg.trajectory, strokes: seg.trajectory.strokes.filter((st) => !st.hidden) };
    }
    if (hideCopies[i]) {
      seg.strokes = seg.strokes.filter((st) => !st.dashed && st.opacity === undefined);
      if (seg.trajectory) seg.trajectory = { ...seg.trajectory, strokes: seg.trajectory.strokes.filter((st) => !st.dashed) };
    }
    if (!marks[i]) return;
    if (marks[i] === "c") { seg.startPoints = []; return; }
    const base = seg.startPoints?.[0];
    if (marks[i] === "o") { seg.startPoints = base ? [base] : []; return; }
    if (base) seg.startPoints = [base, ...[1, 2].map((k) => [base[0] + WIDE_MARK_COPY_CELLS * CELL * k, base[1]])];
  });
  return { placed, rowCount: Math.max(lines.length, 1) };
}

// Groups a layoutTextIntoRows() result into fixed-size print pages -- PrintPageView.jsx's
// "Тетрадный лист" mode, where the on-screen/PDF page count and row-per-page capacity must
// match the real print geometry (PRINT_ROWS_PER_PAGE=17, propisRuling.js) exactly, not
// whatever happens to fit a scrollable on-screen container.
//
// Always returns an EVEN number of pages, minimum 2 -- confirmed with the user 2026-09-13:
// pages come from real physical A4 sheets, each printing 2 (a left slot + a right slot), so
// a "sheet" is the real unit, not a single page; content that doesn't fill even the first
// page still gets a second, blank one (just the ruling + margin), and content needing a 3rd
// page always gets a 4th too, rather than leaving an odd sheet half-used.
export function paginateRows(layout, rowsPerPage, { exact = false, minPages = 0 } = {}) {
  // `propis` default: at least 2 pages, always even (double-sided print). `exact` (`propis2`): just what's needed.
  // `minPages` (`propis2`): the notebook's own page count — its blank pages at the end (a whole blank notebook) are pages too.
  const needed = Math.max(Math.ceil(layout.rowCount / rowsPerPage), minPages);
  const neededPages = exact ? Math.max(1, needed) : Math.max(2, needed);
  const pageCount = exact || neededPages % 2 === 0 ? neededPages : neededPages + 1;
  const pages = Array.from({ length: pageCount }, () => []);
  for (const p of layout.placed) {
    const pageIndex = Math.floor(p.rowIndex / rowsPerPage);
    pages[pageIndex].push({ ...p, rowIndex: p.rowIndex % rowsPerPage });
  }
  return pages;
}
