import { useRef } from "react";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import "./mathNumpad.css";

const SIGN_KEYS = [{ v: "add", label: "+", aria: "numpad.plus" }, { v: "subtract", label: "−", aria: "numpad.minus" }];
const CMP_KEYS = [{ v: "<", label: "<", aria: "numpad.less" }, { v: "=", label: "=", aria: "numpad.equal" }, { v: ">", label: ">", aria: "numpad.more" }];
// The keypad (owner, 2026-12-01: modern keys, pictograms instead of words, no «↑ сверху» — a mark over a column
// is reached by a tap on its cell). Fixed places: the digits as a ten-frame, 1 2 3 4 5 / 6 7 8 9 0 (Nunito,
// upright — Primo is the sheet's); then the sign block if the sheet has signs (+ − / < = >); then the two
// service keys — «Дальше» (teal, a solid arrow) on top, «Стереть» (light, the delete-left pictogram) under it.
// Keys that don't fit the focused box stay in place, dimmed. The pad stands clear of the bottom edge: the
// system Back of some Android tablets is right under it.
// the same key again within this time is ignored: perseverative double taps, tremor, the edge of a palm
const REPEAT_MS = 250;
const IconNext = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true">
    <path fill="currentColor" d="M4.5 10.4h10.3l-3.7-3.7a1.6 1.6 0 0 1 2.26-2.26l6.43 6.43a1.6 1.6 0 0 1 0 2.26l-6.43 6.43a1.6 1.6 0 0 1-2.26-2.26l3.7-3.7H4.5a1.6 1.6 0 0 1 0-3.2z" />
  </svg>
);
const IconErase = () => (
  <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9.6 5h9.9A2.5 2.5 0 0 1 22 7.5v9a2.5 2.5 0 0 1-2.5 2.5H9.6a2 2 0 0 1-1.48-.66L2.6 12.67a1 1 0 0 1 0-1.34l5.52-6.67A2 2 0 0 1 9.6 5z" fill="currentColor" fillOpacity=".08" />
    <path d="m12.5 9.5 5 5m0-5-5 5" />
  </svg>
);
export default function MathNumpad({ kind, kinds, onDigit, onSign, onErase, onNext, entryKey }) {
  const { t } = useUiTranslation();
  const last = useRef({ id: null, entryKey: null, at: -Infinity });
  // called from a click only; the time is the event's own
  function press(e, id, fn, arg) {
    const now = e.timeStamp;
    if (last.current.entryKey === entryKey && last.current.id === id && now - last.current.at < REPEAT_MS) return;
    last.current = { id, entryKey, at: now };
    fn(arg);
  }
  const showCmp = kinds.has("cmp");
  const showSign = kinds.has("sign");
  const signs = [...(showSign ? SIGN_KEYS.map((k) => ({ ...k, kind: "sign" })) : []), ...(showCmp ? CMP_KEYS.map((k) => ({ ...k, kind: "cmp" })) : [])];
  return (
    <div className={`mt-pad${onErase || onNext ? "" : " mt-pad--without-actions"}${kind !== "num" ? " is-sign" : ""}`} role="group" aria-label={t("numpad.keyboard")}>
      <div className="mt-pad-digits">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((d) => (
          <button key={d} type="button" className="mt-key mt-key--digit" disabled={kind !== "num"} onClick={(e) => press(e, `d${d}`, onDigit, String(d))}>{d}</button>
        ))}
      </div>
      {signs.length > 0 && (
        <div className="mt-pad-signs" style={{ "--mt-sign-cols": Math.min(signs.length, 3) }}>
          {signs.map((k) => (
            <button key={k.v} type="button" className={`mt-key mt-key--sign${kind === k.kind ? " is-active" : ""}`} disabled={kind !== k.kind} onClick={(e) => press(e, `s${k.v}`, onSign, k.v)} aria-label={t(k.aria)}>{k.label}</button>
          ))}
        </div>
      )}
      {(onErase || onNext) && <div className="mt-pad-side">
        {onErase && <button type="button" className="mt-key mt-key--erase" onClick={(e) => press(e, "erase", onErase)} aria-label={t("numpad.erase")} title={t("numpad.erase")}><IconErase /></button>}
        {onNext && <button type="button" className="mt-key mt-key--next" onClick={(e) => press(e, "next", onNext)} aria-label={t("numpad.next")} title={t("numpad.next")}><IconNext /></button>}
      </div>}
    </div>
  );
}
