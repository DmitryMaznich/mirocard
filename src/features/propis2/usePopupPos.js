import { createElement, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

// The popups of the tool strips live at the end of <body>, not inside the strip (owner, 2026-11-30: on the iPad the strip's «Штрихи»,
// «Образец», «Точки» did nothing). `position: fixed` alone was meant to let a popup out of the horizontally scrolling strip — Chrome does,
// but iOS Safari scrolls such a strip as a layer of its own and clips its fixed children to it: the list opened, invisible inside a strip
// one button high. The wrapper keeps the editor's colours and rules (`.propis2-editor2`), adds no box (`display: contents`) and lifts the
// popups over the editor itself, which is a fixed layer (z-index 800) while a tablet's keyboard is open. A popup in it is no longer inside
// its button's wrapper in the DOM: a «tap elsewhere closes» check must look at the popup too (`inside`).
export function PopupLayer({ children }) {
  if (typeof document === "undefined") return children;
  return createPortal(createElement("div", { className: "propis2-editor2 p2-popup-layer", style: { display: "contents" } }, children), document.body);
}
export const inside = (refs, target) => refs.some((r) => r.current?.contains(target));

// A popup opened from a button inside a horizontally scrolling tool strip must not live inside the strip (it would be
// clipped by it), so it is fixed to the screen under the button: `top`/`left` come from the button's rect, `left` is kept
// on the screen for a popup of `width` px. It closes when the button really moves (the strip is scrolled); a change of the screen's size
// (the keyboard) moves it back under the button instead.
export function usePopupPos(open, anchorRef, width, onClose, fitVertically = false) {
  const [style, setStyle] = useState(null);
  const closeRef = useRef(onClose);
  useLayoutEffect(() => { closeRef.current = onClose; }); // always the latest, without re-running the main effect on every render
  useLayoutEffect(() => {
    if (!open || !anchorRef.current) { setStyle((s) => (s === null ? s : null)); return undefined; }
    let rect = anchorRef.current.getBoundingClientRect();
    const vv = window.visualViewport;
    const place = () => {
      if (!anchorRef.current) return;
      rect = anchorRef.current.getBoundingClientRect();
      const style = { position: "fixed", top: rect.bottom + 6, left: `max(8px, min(${rect.left}px, calc(100vw - ${width + 8}px)))` };
      if (fitVertically) {
        const viewportTop = vv?.offsetTop ?? 0;
        const viewportHeight = vv?.height ?? window.innerHeight;
        const above = rect.top - viewportTop - 14;
        const below = viewportTop + viewportHeight - rect.bottom - 14;
        const preferred = viewportHeight * 0.45;
        // The phone's tray sits at the bottom, or just above the keyboard.
        // Open towards the available part of the sheet and let the list scroll.
        if (below < preferred && above > below) {
          style.top = "auto";
          style.bottom = window.innerHeight - rect.top + 6;
          style.maxHeight = Math.max(0, Math.min(preferred, above));
        } else {
          style.maxHeight = Math.max(0, Math.min(preferred, below));
        }
      }
      setStyle(style);
    };
    place();
    // not a scroll-snap settle, a page scroll from a focused input, or the popup's own scroll: only a moved button
    // …and only one the user moved: a finger or a wheel since the popup opened. The strip also shifts by itself as the popup goes into it
    // (on a tablet it scrolled 49 px sideways 10 ms after «Элемент» / «Штрихи» opened, and the popup closed at once — owner, 2026-11-21:
    // «панели мигают»): then the popup follows its button
    let userMoved = false;
    const moved = () => { userMoved = true; };
    const onScroll = (e) => {
      if (!e?.target || e.target === document || !e.target.contains?.(anchorRef.current)) return;
      if (!userMoved) { place(); return; }
      const now = anchorRef.current.getBoundingClientRect();
      // the strip scrolled sideways: the button left its place — close; moved up or down (the screen scrolled for the keyboard): follow it
      if (Math.abs(now.left - rect.left) > 8) closeRef.current();
      else if (Math.abs(now.top - rect.top) > 1) place();
    };
    // the screen changing size — on a tablet the keyboard going away or coming up as the button is tapped (owner, 2026-11-21: «панели
    // мигают, быстро появляются и исчезают») — moves the popup back under its button; it used to close it
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    vv?.addEventListener("resize", place);
    window.addEventListener("touchmove", moved, { capture: true, passive: true });
    window.addEventListener("wheel", moved, { capture: true, passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", place); vv?.removeEventListener("resize", place);
      window.removeEventListener("touchmove", moved, { capture: true }); window.removeEventListener("wheel", moved, { capture: true });
    };
  }, [open, anchorRef, width, fitVertically]);
  return style;
}
