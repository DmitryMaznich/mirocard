import { useCallback, useRef } from "react";

// Helpers of the board shared by «Пишу на экране» and «Почини букву» (the drawing itself is board.jsx):
// a quiet tone, the letter's width, the board's viewBox around the letter.

export function useTone(enabled) {
  const ctxRef = useRef(null);
  return useCallback((freqs, dur = 0.09) => {
    if (!enabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      const ctx = ctxRef.current ?? (ctxRef.current = new Ctx());
      freqs.forEach((f, i) => {
        const o = ctx.createOscillator(), g = ctx.createGain(), t0 = ctx.currentTime + i * 0.09;
        o.type = "sine"; o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.015);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        o.connect(g).connect(ctx.destination); o.start(t0); o.stop(t0 + dur + 0.02);
      });
    } catch { /* no audio — silent */ }
  }, [enabled]);
}

export function glyphWidth(card) {
  return Number(String(card.viewBox ?? "0 0 50 100").split(/\s+/)[2]) || 50;
}

// The board is the ordinary notebook grid edge to edge (owner, 2026-11-04: «мы же можем спокойно
// использовать обычную клетку»): a letter is 2 cells tall, a regular one 1 cell wide, a wide one 1½
// (screenGlyph), standing on cell lines.
export const CELL = 50;

// How big the letter is — three sizes (owner, 2026-12-30: «сделать 3 опции»):
//  - «small»: up to 460 px, the letter clear of the navigation row, the same for every letter;
//  - «large»: all the height there is — the board's edges are the limit, not a number. A regular letter is
//    twice as tall as wide, so on a tablet on its side the height decides: with its track it takes about a
//    third of the width. Only the marks this very letter has (Й's breve, Щ's tail) take room from it;
//  - «mid»: halfway between the two.
// On a wide screen the buttons stand at the sides (.plw-nav), so a large letter goes down to the edge; on an
// upright one it stays between the sample card and the buttons.
export const BOARD_SIZES = ["large", "mid", "small"];
export const LETTER_MAX_PX = 460; // «small» only
const LOW_SCREEN = 500;           // a phone on its side
const NAV_PX = 70;
const SIDE_PX = 190;              // the sample card and the buttons at the sides of a wide screen
const ABOVE = 20, BELOW = 18;     // Й's breve over the letter, the tails of Д Ц Щ under it
const TRACK_PAD = 15;             // the wide track's half-width and a hair

// how far the letter's lines go: right of its cells (Ц, Щ), above them (Й, Ё), below (Д, Ц, Щ)
function extent(card) {
  const gw = glyphWidth(card);
  let right = gw, top = 0, bottom = 100;
  for (const st of card.strokes ?? []) {
    (String(st.d).match(/-?\d*\.?\d+/g) ?? []).map(Number).forEach((v, i) => {
      if (i % 2 === 0) right = Math.max(right, v);
      else { top = Math.min(top, v); bottom = Math.max(bottom, v); }
    });
  }
  return { right, top, bottom };
}

// The places a letter takes outside its own cells — the frame goes round them too (owner, 2026-12-30: «разметка
// не распространяется на штрихи для Ц и Щ»). Under the line: Ц Щ — the pocket right of the letter, the tail is its
// right side; Д — the strip under the letter, the feet are its sides. Above: Й Ё — a strip as wide as the letter.
export function outerPlaces(card) {
  const w = glyphWidth(card), { right, top, bottom } = extent(card);
  const places = [];
  if (top < 0) places.push({ side: "top", x: 0, y: top, w, h: -top });
  if (bottom > 100) {
    const x = right > w + 1 ? w : 0;
    places.push({ side: "bottom", x, y: 100, w: right - x, h: bottom - 100 });
  }
  return places;
}

export function boardBox(card, size, pad = 18, letterSize = "small") {
  const { right: gw, top: y1, bottom: y2 } = extent(card);
  const w = size?.w > 0 ? size.w : 1000, h = size?.h > 0 ? size.h : 700;
  const upright = w < h;
  const sampleH = Math.min(136, Math.max(84, 0.14 * Math.min(w, h))) * 1.2; // .plw-sample
  const top = upright ? 12 + sampleH + 24 : 0;

  // small: k — px per glyph unit, y — where the letter's top line stands, px
  const free = Math.max(40, h - top - (h <= LOW_SCREEN ? 0 : NAV_PX));
  const unitsH = ABOVE + 100 + BELOW + 2 * pad;
  const small = { k: Math.min(free / unitsH, w / (gw + 2 * pad), LETTER_MAX_PX / 100) };
  small.y = top + (free - unitsH * small.k) / 2 + (ABOVE + pad) * small.k;

  let fit = small;
  if (letterSize !== "small") {
    const freeL = Math.max(40, h - top - (upright ? NAV_PX : 0));
    const unitsL = y2 - y1 + 2 * TRACK_PAD;
    const large = { k: Math.max(small.k, Math.min(freeL / unitsL, upright ? w / (gw + 2 * pad) : (w - 2 * SIDE_PX) / (gw + 2 * TRACK_PAD))) };
    large.y = top + (freeL - unitsL * large.k) / 2 + (TRACK_PAD - y1) * large.k;
    fit = letterSize === "large" ? large : { k: (small.k + large.k) / 2, y: (small.y + large.y) / 2 };
  }
  return { x0: gw / 2 - w / (2 * fit.k), y0: -fit.y / fit.k, w: w / fit.k, h: h / fit.k };
}
