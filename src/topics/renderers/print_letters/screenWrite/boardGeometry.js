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

// How big the letter is (owner, 2026-12-30: «область буквы на планшете маленькая»): as big as the free
// place allows — before, 5½ cells always fitted the height and the letter got only about a third of it.
// The free place: clear of the navigation row (on a low screen its buttons stand at the sides, so the
// letter may go down to the edge) and, on an upright screen, below the sample card. `pad` — room around
// the letter in glyph units: the track's half-width and a little air; more where parts lie outside it.
export const LETTER_MAX_PX = 460; // ≈ 9 cm on an iPad: still one movement of the arm
const LOW_SCREEN = 500;           // as in screen_write.css (.plw-nav on a low screen)
const NAV_PX = 70;
const ABOVE = 20, BELOW = 18;     // Й's breve over the letter, the tails of Д Ц Щ under it
// how far a letter goes right of its own cells (the tails of Ц and Щ)
function overhang(card, gw) {
  const xs = (card.strokes ?? []).flatMap((st) => (String(st.d).match(/-?\d*\.?\d+/g) ?? []).filter((_, i) => i % 2 === 0).map(Number));
  return Math.max(0, ...xs.map((x) => x - gw));
}
export function boardBox(card, size, pad = 18) {
  const gw = glyphWidth(card) + overhang(card, glyphWidth(card));
  const w = size?.w > 0 ? size.w : 1000, h = size?.h > 0 ? size.h : 700;
  const upright = w < h;
  const sampleH = Math.min(136, Math.max(84, 0.14 * Math.min(w, h))) * 1.2; // .plw-sample
  const top = upright ? 12 + sampleH + 24 : 0;
  const bottom = h <= LOW_SCREEN ? 0 : NAV_PX;
  const unitsH = ABOVE + 100 + BELOW + 2 * pad;
  const free = Math.max(40, h - top - bottom);
  const k = Math.min(free / unitsH, w / (gw + 2 * pad), LETTER_MAX_PX / 100); // px per glyph unit
  return {
    x0: gw / 2 - w / (2 * k),
    y0: -(ABOVE + pad) - (top + (free - unitsH * k) / 2) / k,
    w: w / k,
    h: h / k,
  };
}
