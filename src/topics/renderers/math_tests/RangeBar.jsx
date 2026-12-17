// The digit of a mask cell as a span on a bar 0…9 with two thumbs (owner, 2026-12-12; mockup
// docs/mockups/math-tests-range-bar-2026-12-12/). Drag a thumb; tap a digit — the nearer thumb goes there; a quick
// second tap on the same digit puts both thumbs on it (one digit only). Digits below `min` / above `max` are out of
// reach (a lead place has no 0, a place with a limit from «=» no larger digits). The span is kept here while a thumb
// moves and handed up when the finger lifts — a step of a drag doesn't re-lay the sheet.
import { useRef, useState } from "react";
import { translateUi } from "../../../shared/i18n/uiLanguage.js";

const DIGITS = Array.from({ length: 10 }, (_, d) => d);

export default function RangeBar({ lo, hi, min = 0, max = 9, onChange }) {
  const [live, setLive] = useState(null); // [lo, hi] while dragging
  const bar = useRef(null);
  const drag = useRef(null);
  const lastTap = useRef(null);
  const [a, b] = live ?? [lo, hi];
  const pos = (d) => `${(d / 9) * 100}%`;
  const clamp = (d) => Math.max(min, Math.min(max, d));
  const digitAt = (e) => {
    const r = bar.current.getBoundingClientRect();
    return clamp(Math.round(((e.clientX - r.left) / r.width) * 9));
  };
  const moveSide = (side, d, span) => (side === "lo" ? [Math.min(d, span[1]), span[1]] : [span[0], Math.max(d, span[0])]);

  const down = (e) => {
    if (e.button > 0) return;
    e.preventDefault();
    const d = digitAt(e);
    const onThumb = e.target.closest?.("[data-thumb]")?.dataset.thumb;
    const now = Date.now();
    const again = !onThumb && lastTap.current && lastTap.current.d === d && now - lastTap.current.t < 450;
    lastTap.current = onThumb ? null : { d, t: now };
    let span = [a, b];
    let side = onThumb ?? null;
    if (again) { span = [d, d]; lastTap.current = null; }
    else if (!side) {
      side = span[0] === span[1] ? (d < span[0] ? "lo" : "hi") : Math.abs(d - span[0]) < Math.abs(d - span[1]) ? "lo" : "hi";
      span = moveSide(side, d, span);
    }
    drag.current = { side: again ? null : side, span };
    setLive(span);
    bar.current.setPointerCapture?.(e.pointerId);
  };
  const move = (e) => {
    const g = drag.current;
    if (!g || !g.side) return;
    const d = digitAt(e);
    let side = g.side;
    if (g.span[0] === g.span[1] && d !== g.span[0]) side = d < g.span[0] ? "lo" : "hi";
    const span = moveSide(side, d, g.span);
    if (span[0] === g.span[0] && span[1] === g.span[1]) return;
    drag.current = { side, span };
    setLive(span);
  };
  const up = () => {
    const g = drag.current;
    drag.current = null;
    if (!g) return;
    setLive(null);
    if (g.span[0] !== lo || g.span[1] !== hi) onChange(g.span[0], g.span[1]);
  };

  return (
    <div className="mx-range" ref={bar} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      role="group" aria-label={a === b ? translateUi("mathTests.mask.only", { n: a }) : translateUi("mathTests.mask.fromTo", { lo: a, hi: b })}>
      <div className="mx-range-track" />
      <div className="mx-range-fill" style={{ left: pos(a), width: `calc(${pos(b)} - ${pos(a)})` }} />
      {DIGITS.map((d) => (
        <div key={d} className={`mx-range-tick${d < min || d > max ? " is-no" : d >= a && d <= b ? " is-in" : ""}`} style={{ left: pos(d) }} data-digit={d}>
          <i /><b>{d}</b>
        </div>
      ))}
      {a === b
        ? <div className="mx-range-thumb is-one" data-thumb="lo" style={{ left: pos(a) }} />
        : <>
          <div className="mx-range-thumb" data-thumb="lo" style={{ left: pos(a) }} />
          <div className="mx-range-thumb" data-thumb="hi" style={{ left: pos(b) }} />
        </>}
    </div>
  );
}
