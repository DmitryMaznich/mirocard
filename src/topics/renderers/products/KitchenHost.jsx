import { useEffect, useRef, useState } from "react";
import { productsText } from "./modes";

const words = {
  open: ["На весь экран", "Čez cel zaslon", "Full screen"],
  close: ["Выйти из полноэкранного режима", "Zapri celozaslonski način", "Exit full screen"],
};

/**
 * Stays mounted for the whole lesson (one key per session in SessionScreen) while the boards inside change, so «На весь
 * экран» survives the next food. The page itself goes full screen, not this element: the reward video, dialogs and flying
 * pictures live outside of it. Without the Fullscreen API the fixed layout alone covers the session header.
 * `children` gets what one board hands to the next: `shown`, the food already put on the table, and `pointerRef`, the finger
 * that has taken it (ProductsTask).
 */
export default function KitchenHost({ language, children }) {
  const [expanded, setExpanded] = useState(false);
  const [shown, setShown] = useState(null);
  const pointerRef = useRef(null);
  const native = useRef(false);

  useEffect(() => {
    if (!expanded) return undefined;
    // Esc or a system gesture leaves the native full screen: the layout follows.
    const sync = () => {
      if (document.fullscreenElement) native.current = true;
      else if (native.current) { native.current = false; setExpanded(false); }
    };
    const escape = event => { if (event.key === "Escape" && !document.fullscreenElement) setExpanded(false); };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("keydown", escape);
      if (native.current && document.fullscreenElement) document.exitFullscreen?.()?.catch?.(() => {});
      native.current = false;
    };
  }, [expanded]);

  function toggle() {
    if (!expanded && !document.fullscreenElement) document.documentElement.requestFullscreen?.({ navigationUI: "hide" })?.catch?.(() => {});
    setExpanded(!expanded);
  }

  const label = productsText(words[expanded ? "close" : "open"], language);
  return <div className={`pk-host${expanded ? " pk-host--expanded" : ""}`}>
    {children({ shown, setShown, pointerRef })}
    <button type="button" className="pk-screen-button" aria-label={label} title={label} aria-pressed={expanded} onClick={toggle}>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={expanded ? "M3 8h5V3m8 0v5h5m0 8h-5v5m-8 0v-5H3" : "M8 3H3v5m18 0V3h-5m0 18h5v-5M3 16v5h5"} />
      </svg>
    </button>
  </div>;
}
