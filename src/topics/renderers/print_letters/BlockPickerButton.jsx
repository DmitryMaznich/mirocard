import { useEffect, useRef, useState } from "react";
import { usePopupPos } from "./usePopupPos";
import { IconLetterA } from "./icons";
import LetterGlyph from "./LetterGlyph";
import { PlateWords } from "./WordBlock";
import { VOWELS, syllableSuggestions, wordSuggestions } from "./words";
import { ALPHABETS, letterLang } from "./letterSet";
import { tr } from "./ui";

const FAMILY_KEYS = { straight: "familyStraight", slant: "familySlant", oval: "familyOval", mixed: "familyMixed" };
const PANEL_W = 340;
const TABS = [
  { id: "letter", get label() { return tr("letterWord"); } },
  { id: "syllable", get label() { return tr("syllable"); } },
  { id: "word", get label() { return tr("word"); } },
];
const MAX_LEN = 6;

// «Блок» in the top strip (propis2's picker pattern: a button that pops a panel under itself). Three
// tabs (owner, 2026-11-03; docs/mockups/print-letters-words.html): a letter — its grid, as before;
// a syllable or a word — tap letter tiles to build one (only letters the topic has drawn; the rest
// show dashed and can't be tapped, so it's clear why «НА» isn't there yet) or take ready ones from
// the list; several picked become the rows of one block.
// `focusLetters`: the letters of the page's letter blocks — with nothing typed yet, the ready list
// shows the syllables and words with them (all the syllables at once would be 170 chips).
export default function BlockPickerButton({ lang = "ru", families, byId, onPickLetter, onPickWords, focusLetters = [] }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("letter");
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState([]);
  const wrapRef = useRef(null);
  const btnRef = useRef(null);
  const panelStyle = usePopupPos(open, btnRef, PANEL_W, () => setOpen(false));

  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (!wrapRef.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  // English syllables are not a consonant plus a vowel read as written: there the short words do that work
  const tabs = TABS.filter((t) => t.id !== "syllable" || lang !== "en");
  const switchTab = (id) => { setTab(id); setDraft(""); setPicked([]); };
  const close = () => { setOpen(false); setDraft(""); setPicked([]); };
  const toggle = (w) => setPicked((p) => (p.includes(w) ? p.filter((x) => x !== w) : [...p, w]));
  const takeDraft = () => {
    if (draft.length < 2) return;
    setPicked((p) => (p.includes(draft) ? p : [...p, draft]));
    setDraft("");
  };
  const addBlock = () => {
    const words = draft.length >= 2 && !picked.includes(draft) ? [...picked, draft] : picked;
    if (!words.length) return;
    onPickWords(words, tab);
    close();
  };

  const all = tab === "syllable" ? syllableSuggestions(byId, lang) : tab === "word" ? wordSuggestions(byId, lang) : [];
  const focus = focusLetters.filter((id) => byId[id] && letterLang(byId[id]) === lang).map((id) => byId[id].label ?? id);
  const ready = draft
    ? all.filter((w) => w.startsWith(draft) && w !== draft)
    : focus.length
      ? all.filter((w) => [...w].some((ch) => focus.includes(ch)))
      : tab === "word" ? all : [];
  const hint = draft
    ? (ready.length ? tr("startWith", { text: draft }) : tr("noneStart", { text: draft }))
    : focus.length ? tr("withPageLetters", { letters: focus.join(" ") }) : tab === "syllable" ? tr("tapConsonant") : tr("allWords");
  const chips = [...ready, ...picked.filter((w) => !ready.includes(w))];
  const count = picked.length + (draft.length >= 2 && !picked.includes(draft) ? 1 : 0);

  return (
    <div className="pl2-pick" ref={wrapRef}>
      <button
        type="button"
        ref={btnRef}
        className={`pl2-pick-btn pl2-tool${open ? " is-open" : ""}`}
        aria-label={tr("newBlockLabel")}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="pl2-tool-ico"><IconLetterA /><svg viewBox="0 0 24 24" width="9" height="9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></span>
        <span className="pl2-cap">{tr("block")}</span>
      </button>
      {/* drawn only once its place is known: in the first frame, unplaced, the panel stood in the flow of the
          wrapping phone strip, pushed the button down, and usePopupPos took that for a scroll and closed it
          (a tablet held upright, owner 2026-11-10: «моргает… не фиксируется») */}
      {open && panelStyle && (
        <div className="pl-letters-panel pl-blockpick" role="dialog" aria-label={tr("newBlock")} style={{ ...panelStyle, width: PANEL_W, maxHeight: panelStyle?.top != null ? `calc(100dvh - ${panelStyle.top + 8}px)` : undefined }}>
          <div className="pl-bp-tabs" role="tablist">
            {tabs.map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className={tab === t.id ? "is-on" : ""} onClick={() => switchTab(t.id)}>{t.label}</button>
            ))}
          </div>

          {tab === "letter" && families.map(([famId, famLetters]) => (
            <div key={famId}>
              <div className="pl-el-group">{FAMILY_KEYS[famId] ? tr(FAMILY_KEYS[famId]) : famId}</div>
              <div className="pl-letters-grid">
                {famLetters.map((l) => (
                  <button key={l.id} type="button" className="pl-letters-cell" aria-label={tr("letter", { letter: l.label })} onClick={() => { close(); onPickLetter(l.id); }}>
                    <LetterGlyph letter={l} heightMm={7} variant="plain" />
                  </button>
                ))}
              </div>
            </div>
          ))}

          {tab !== "letter" && (
            <>
              <div className="pl-bp-compose">
                <span className="pl-bp-draft" aria-live="polite">
                  {draft ? <PlateWords words={[draft]} byId={byId} heightMm={8} color="#1f3a8a" weight={10} /> : <span className="pl-bp-ph">{tab === "syllable" ? tr("buildSyllable") : tr("buildWord")}</span>}
                </span>
                <button type="button" className="pl-bp-back" onClick={() => setDraft((d) => d.slice(0, -1))} disabled={!draft} aria-label={tr("eraseLast")}>⌫</button>
                <button type="button" className="pl-bp-take" onClick={takeDraft} disabled={draft.length < 2} aria-label={tr("toList")}>＋</button>
              </div>
              <div className="pl-bp-keys">
                {ALPHABETS[lang].map((ch) => {
                  const letter = byId[ch];
                  return (
                    <button key={ch} type="button" className={`pl-bp-key${VOWELS.has(ch) ? " is-vowel" : ""}${letter ? "" : " is-off"}`} disabled={!letter || draft.length >= MAX_LEN}
                      aria-label={letter ? ch : tr("notDrawn", { letter: ch })} onClick={() => setDraft((d) => d + ch)}>
                      {letter ? <LetterGlyph letter={letter} heightMm={5} variant="plain" weight={11} /> : ch}
                    </button>
                  );
                })}
              </div>
              <div className="pl-el-group">{tr("readyMany", { what: tr(tab === "syllable" ? "readySyllables" : "readyWords"), hint })}</div>
              {chips.length ? (
                <div className="pl-bp-chips">
                  {chips.map((w) => (
                    <button key={w} type="button" className={`pl-bp-chip${picked.includes(w) ? " is-on" : ""}`} aria-pressed={picked.includes(w)} aria-label={w} onClick={() => toggle(w)}>
                      <PlateWords words={[w]} byId={byId} heightMm={4.5} color={picked.includes(w) ? "#2a6b60" : "#1f3a8a"} weight={11} />
                    </button>
                  ))}
                </div>
              ) : null}
              <button type="button" className="pl-bp-add" onClick={addBlock} disabled={!count}>
                {count > 1 ? `${tr("addBlock")} · ${count}` : tr("addBlock")}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
