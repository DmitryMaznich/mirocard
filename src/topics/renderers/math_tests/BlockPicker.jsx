import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { BLOCK_KINDS, GROUPS, KIND_IDS, LEGACY_KINDS, SOON } from "./blocks.js";
import { MASK_PRESETS, PRESET_GROUPS } from "./mask.js";
import { IconPlus } from "./icons";
import { sheetText, sheetLangFor } from "./sheetText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

// «Блок»: the catalogue of block kinds, by area; areas still to come are listed as «Скоро».
// The menu is drawn in a portal at a fixed place under the button: on a phone and a tablet the button
// sits in a toolbar that scrolls sideways (`.mt-strip`, overflow-x: auto), and an absolute menu inside
// it was clipped to the toolbar's height — the button seemed to do nothing (2026-11-11).
export default function BlockPicker({ onPick, caption }) {
  const { t: tr, language } = useUiTranslation();
  const lang = sheetLangFor(language);
  // a column example's sample says how it is written: «47 + 38 столбиком»
  const sampleOf = (x) => (x.form === "column" ? `${x.sample} ${tr("mathTests.opt.column")}` : x.sample);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [host, setHost] = useState(null);
  const ref = useRef(null);
  const popRef = useRef(null);
  useLayoutEffect(() => {
    if (!open) return undefined;
    const place = () => {
      const r = ref.current?.getBoundingClientRect();
      if (!r) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const width = Math.min(440, vw - 24);
      const top = r.bottom + 6;
      const safeBottom = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--app-safe-bottom")) || 0; // iPhone home indicator
      setPos({ top, left: Math.max(12, Math.min(r.left, vw - width - 12)), width, maxHeight: Math.max(200, Math.min(620, vh - top - 12 - safeBottom)) });
    };
    setHost(ref.current?.closest(".mt-root") ?? document.body);
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const inside = (t) => ref.current?.contains(t) || popRef.current?.contains(t);
    const close = (e) => { if (!inside(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    // the toolbar scrolled sideways: the menu would stay where the button was
    const scrolled = (e) => { if (!popRef.current?.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", esc);
    document.addEventListener("scroll", scrolled, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", esc);
      document.removeEventListener("scroll", scrolled, true);
    };
  }, [open]);
  return (
    <div className="mt-picker" ref={ref}>
      <button type="button" className={`mt-tool${open ? " is-on" : ""}`} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={tr("mathTests.picker.add")}>
        <span className="mt-tool-ico"><IconPlus /></span><span className="mt-cap">{caption ?? tr("mathTests.picker.caption")}</span>
      </button>
      {open && pos && host && createPortal((
        <div className="mt-picker-pop" role="menu" ref={popRef} style={pos}>
          <div className="mt-picker-head"><b>{tr("mathTests.picker.add")}</b><span>{tr("mathTests.picker.toEnd")}</span></div>
          {/* «Пример» (2026-11-30): one block, its ready masks by area are the menu — every one opens the same mask
              editor in the block's panel; the kinds it replaced are not offered */}
          {/* «Свой пример» first (owner, 2026-12-06): an empty «Пример» — the adult builds the mask from scratch */}
          <div className="mt-picker-group">
            <span className="mt-picker-gtitle">{tr("mathTests.picker.own")}</span>
            <button type="button" role="menuitem" className="mt-picker-item mt-picker-item--own" onClick={() => { setOpen(false); onPick("expr"); }}>
              <span className="mt-picker-sample">▢ ± ▢ = ☐</span>
              <span className="mt-picker-text"><b>{tr("mathTests.picker.ownExample")}</b><span>{tr("mathTests.picker.ownHint")}</span></span>
            </button>
          </div>
          {PRESET_GROUPS.map((g) => (
          <div key={g.id} className="mt-picker-group">
            <span className="mt-picker-gtitle">{sheetText(lang, g.title)}</span>
            {MASK_PRESETS.filter((p) => p.group === g.id).map((p) => (
              <button key={p.id} type="button" role="menuitem" className="mt-picker-item" onClick={() => { setOpen(false); onPick("expr", { preset: p.id }); }}>
                <span className="mt-picker-sample">{sampleOf(p)}</span>
                <span className="mt-picker-text"><b>{sheetText(lang, p.title)}</b></span>
              </button>
            ))}
          </div>
          ))}
          {GROUPS.filter((g) => g.id !== "expr").map((g) => KIND_IDS.some((id) => BLOCK_KINDS[id].group === g.id && !LEGACY_KINDS.has(id)) && (
            <div key={g.id} className="mt-picker-group">
              <span className="mt-picker-gtitle">{tr(g.title)}</span>
              {KIND_IDS.filter((id) => BLOCK_KINDS[id].group === g.id && !LEGACY_KINDS.has(id)).map((id) => (
                <button key={id} type="button" role="menuitem" className="mt-picker-item" onClick={() => { setOpen(false); onPick(id); }}>
                  <span className="mt-picker-sample">{sampleOf(BLOCK_KINDS[id])}</span>
                  <span className="mt-picker-text"><b>{sheetText(lang, BLOCK_KINDS[id].title)}</b><span>{sheetText(lang, typeof BLOCK_KINDS[id].instruction === "string" ? BLOCK_KINDS[id].instruction : "")}</span></span>
                </button>
              ))}
            </div>
          ))}
          <span className="mt-picker-gtitle mt-picker-gtitle--soon">{tr("mathTests.picker.soon")}</span>
          <div className="mt-picker-soon">
            {SOON.map((s) => (
              <div key={s.id} className="mt-picker-soon-item"><b>{tr(s.title)}</b><span>{tr(s.sample)}</span></div>
            ))}
          </div>
        </div>
      ), host)}
    </div>
  );
}
