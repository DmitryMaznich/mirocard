import { Fragment, useEffect, useRef, useState, useLayoutEffect } from "react";
import { useHint } from "./Propis2Hint";
import { PopupLayer, inside, usePopupPos } from "./usePopupPos";

// A mini-picker: one button showing the current value as a pictogram, a list of the variants drops down under it.
// The button's name is the group's `label`; the variants are named by their own labels (aria-label only). A variant with `disabled` is
// shown but cannot be picked (it does not apply to this paper). A variant with `sample` (a writing style, Propis2StyleSample) is drawn by its
// own handwriting instead of an icon or a name. `toggle` adds a switch under the variants that leaves the list open («Слитно» in «Копии»:
// { label, caption, on, disabled, onClick, sample }); while it is on, the button shows its sample.
const Caret = () => (
  <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M2 3.5l3 3 3-3" /></svg>
);

function Option({ id, name, Icon, text, short, sample, on, onPick, disabled = false }) {
  const { bind, tip } = useHint(name, "right");
  const asText = text && !sample;
  return (
    <button type="button" role="option" aria-selected={on} aria-pressed={on} aria-label={name} aria-disabled={disabled || undefined} disabled={disabled} className={`p2-pick-opt${asText ? " p2-pick-opt--text" : ""}${sample ? " p2-pick-opt--sample" : ""}${on ? " is-on" : ""}`} onClick={() => onPick(id)} {...(asText ? {} : bind)}>
      {sample ?? (asText ? <span className="p2-pick-text">{short && <b className="p2-pick-text-short">{short}</b>}{text}</span> : <Icon />)}
      {!asText && tip}
    </button>
  );
}

export default function Propis2Picker({ label, caption, value, options, onChange, disabled = false, mixed = false, kind, nameFirst = false, toggle = null }) {
  const [openRaw, setOpen] = useState(false);
  const open = openRaw && !disabled;
  const ref = useRef(null);
  const btnRef = useRef(null);
  const listStyle = usePopupPos(open, btnRef, 62, () => setOpen(false));
  // a list of names (the writing styles) is wider than the 62px usePopupPos keeps on the screen: measured, it is moved back left so
  // its right edge stays on the screen (a phone cut «Британские соединённые» and «… наклонные» to the same «Британские соединён…»)
  const listRef = useRef(null);
  useLayoutEffect(() => {
    const el = listRef.current;
    if (!open || !el || !listStyle) return;
    const r = el.getBoundingClientRect();
    const over = r.right - (window.innerWidth - 8);
    if (over > 0) el.style.left = `${Math.max(8, r.left - over)}px`;
  }, [open, listStyle]);
  const current = options.find((o) => o.id === value) ?? options[0];

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!inside([ref, listRef], e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const { bind, tip } = useHint(label);
  const CurrentIcon = current.Icon;
  const shown = toggle?.on && !toggle.disabled ? toggle.sample : current.sample;
  return (
    <div className="p2-pick" ref={ref}>
      <button type="button" ref={btnRef} className={`p2-pick-btn p2-tool${open ? " is-open" : ""}`} aria-label={label} aria-haspopup="listbox" aria-expanded={open} aria-description={mixed ? "в тетради по-разному" : undefined} data-value={current.id} data-kind={kind} disabled={disabled} onClick={() => setOpen((o) => !o)} {...bind}>
        {mixed && <span className="p2-mixed" aria-hidden="true" />}
        {/* `nameFirst` (a phone row strip, owner 2026-12-13): the setting's name big, the chosen value small under it — not the other way */}
        {shown ? <><span className="p2-tool-ico p2-tool-ico--sample">{shown}<Caret /></span>{caption && <span className="p2-cap">{caption}</span>}</> : nameFirst && current.short ? <><span className="p2-tool-ico"><span className="p2-pick-short">{caption}</span><Caret /></span><span className="p2-cap p2-cap--value">{current.short}</span></> : <>
        <span className="p2-tool-ico">{current.short ? <span className="p2-pick-short">{current.short}</span> : current.text ? <span className="p2-pick-current-text">{current.text}</span> : <CurrentIcon />}<Caret /></span>
        {caption && <span className="p2-cap">{caption}</span>}</>}
        {tip}
      </button>
      {open && (
        <PopupLayer>
        <div className="p2-pick-list" ref={listRef} role="listbox" aria-label={label} style={listStyle ?? undefined}>
          {options.map(({ id, label: name, Icon, text, short, sample, disabled: off, group }, i) => (
            <Fragment key={id}>
              {/* a variant with `group` opens a group when it differs from the one above (the papers of each writing style: «Проп», «Печ») */}
              {group && group !== options[i - 1]?.group && <span className="p2-pick-group" aria-hidden="true">{group}</span>}
              <Option id={id} name={name} Icon={Icon} text={text} short={short} sample={sample} disabled={off} on={id === current.id} onPick={(v) => { setOpen(false); onChange(v); }} />
            </Fragment>
          ))}
          {toggle && <>
            <span className="p2-pick-div" aria-hidden="true" />
            <button type="button" role="switch" aria-checked={toggle.on} aria-label={toggle.label} disabled={toggle.disabled} className={`p2-pick-opt p2-pick-toggle${toggle.on ? " is-on" : ""}`} onClick={toggle.onClick} data-testid={toggle.testId}>
              <span className="p2-pick-sample">{toggle.sample}</span><span className="p2-pick-toggle-cap">{toggle.caption}</span>
            </button>
          </>}
        </div>
        </PopupLayer>
      )}
    </div>
  );
}
