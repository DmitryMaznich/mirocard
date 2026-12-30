import { useState } from "react";
import LetterGlyph, { letterFrame } from "./LetterGlyph";
import { SIZES, LINES, GUIDES, DOTS, rowStyle, describeStyle, allElements, elementName, isFull, letterCells, toggleElement } from "./model";
import OptionPicker from "./OptionPicker";
import { PlateWords } from "./WordBlock";
import { allLetterIdx, plateWords } from "./words";
import { TASKS, MISS_HINTS, rowTask, missHint, missParts, canMiss, similarTo } from "./tasks";
import {
  IconUp, IconDown, IconLadder, IconAddRow, IconTrash,
  IconLineTone, IconLineDash, IconGuideFull, IconGuideFade, IconGuideNone, IconDotsSample, IconDotsAll, IconDotsNone, IconArrows, IconSampleToggle,
} from "./icons";
import { tr } from "./ui";

const LINE_ICONS = { tone: IconLineTone, dash: IconLineDash };
const GUIDE_ICONS = { full: IconGuideFull, fade: IconGuideFade, none: IconGuideNone };
const DOT_ICONS = { sample: IconDotsSample, all: IconDotsAll, none: IconDotsNone };
const withIcons = (list, icons) => list.map((o) => ({ ...o, Icon: icons[o.id] }));

const PAD_CELL = 52; // px per notebook cell in the element pad — the only element control (owner, 2026-11-03)
const INK = "#2a6b60";
const IDLE = "#b8bfc9";

// Only the strokes — no dots, numbers or arrows (owner, 2026-11-03); the sheet's sample shows those.
// The letter drawn large on its own grid; each element is a tap target that
// toggles whether that element goes into the selected row. Any number of
// elements can be on — they keep their places inside the letter's frame.
function ElementPad({ letter, elements, onToggle }) {
  const [x, y, vw, vh] = letterFrame(letter);
  const w = letterCells(letter);
  const on = new Set(elements);
  return (
    <div className="pl-elpad" style={{ width: (w + 2) * PAD_CELL, height: 4 * PAD_CELL, backgroundSize: `${PAD_CELL}px ${PAD_CELL}px` }}>
      <svg
        viewBox={`${x} ${y} ${vw} ${vh}`}
        width={w * PAD_CELL}
        height={2 * PAD_CELL}
        style={{ position: "absolute", left: PAD_CELL, top: PAD_CELL, overflow: "visible" }}
        aria-label={tr("partsOf", { letter: letter.label })}
      >
        {letter.strokes.map((s, i) => (
          <path key={`v${i}`} d={s.d} fill="none" stroke={on.has(i) ? INK : IDLE} strokeWidth={on.has(i) ? 9 : 6}
            strokeDasharray={on.has(i) ? undefined : "1 8"} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
        ))}
        {letter.strokes.map((s, i) => (
          <path
            key={`h${i}`}
            d={s.d}
            fill="none"
            stroke="transparent"
            strokeWidth={30}
            strokeLinecap="butt"
            strokeLinejoin="round"
            className="pl-elpad-hit"
            role="button"
            tabIndex={0}
            aria-pressed={on.has(i)}
            aria-label={`${i + 1}: ${elementName(letter, i)}`}
            onClick={() => onToggle(i)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(i); } }}
          />
        ))}
      </svg>
    </div>
  );
}

// «Допиши штрих»: the letter large, its parts as tap targets. No part chosen — the missing stroke goes
// in turn; a tapped part is always the missing one (grey dotted), a second tap goes back to «in turn».
function MissPad({ letter, fixed, onFix }) {
  const [x, y, vw, vh] = letterFrame(letter);
  const w = letterCells(letter);
  const parts = missParts(letter);
  return (
    <div className="pl-elpad" style={{ width: (w + 2) * PAD_CELL, height: 4 * PAD_CELL, backgroundSize: `${PAD_CELL}px ${PAD_CELL}px` }}>
      <svg viewBox={`${x} ${y} ${vw} ${vh}`} width={w * PAD_CELL} height={2 * PAD_CELL}
        style={{ position: "absolute", left: PAD_CELL, top: PAD_CELL, overflow: "visible" }} aria-label={tr("strokesOf", { letter: letter.label })}>
        {parts.map((p, i) => (
          <path key={`v${i}`} d={p.d} fill="none" stroke={i === fixed ? IDLE : INK} strokeWidth={i === fixed ? 6 : 9}
            strokeDasharray={i === fixed ? "1 8" : undefined} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />
        ))}
        {parts.map((p, i) => (
          <path key={`h${i}`} d={p.d} fill="none" stroke="transparent" strokeWidth={30} strokeLinecap="butt" strokeLinejoin="round"
            className="pl-elpad-hit" role="button" tabIndex={0} aria-pressed={i === fixed}
            aria-label={`${p.name}: ${i === fixed ? tr("alwaysMissing") : tr("alwaysMiss")}`}
            onClick={() => onFix(i === fixed ? undefined : i)}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFix(i === fixed ? undefined : i); } }} />
        ))}
      </svg>
    </div>
  );
}

function Seg({ label, options, value, onChange, disabledIds = [] }) {
  return (
    <div className="pl-seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={value === o.id ? "is-on" : ""}
          disabled={disabledIds.includes(o.id)} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

// The panel's top: which block / row this is, and everything done to the row itself — add one
// below, move it, delete it. These used to sit in the top tool bar; the bottom panel now owns the
// row, the top bar only the block (owner, 2026-11-03: «нелогичное разделение»).
function Head({ letter, tile = null, color, title, rowActions = null }) {
  return (
    <div className="pl-insp-head">
      <div className="pl-insp-head-line">
        <span className={`pl-insp-tile${tile ? " pl-insp-tile--word" : ""}`} style={{ "--pl-block-color": color }}>
          {tile ?? <LetterGlyph letter={letter} heightMm={4.2} variant="plain" color="#ffffff" weight={15} />}
        </span>
        <span className="pl-insp-title">{title}</span>
      </div>
      {rowActions && (
        <div className="pl-insp-acts" role="group" aria-label={tr("row")}>
          <button type="button" onClick={rowActions.onAdd} aria-label={tr("addRowBelow")}><IconAddRow /><span>{tr("row")}</span></button>
          {rowActions.onMove && <>
            <button type="button" onClick={() => rowActions.onMove(-1)} disabled={!rowActions.canUp} aria-label={tr("rowUp")}><IconUp /><span>{tr("up")}</span></button>
            <button type="button" onClick={() => rowActions.onMove(1)} disabled={!rowActions.canDown} aria-label={tr("rowDown")}><IconDown /><span>{tr("down")}</span></button>
            <button type="button" className="is-danger" onClick={rowActions.onRemove} aria-label={tr("deleteRow")}><IconTrash /><span>{tr("delete")}</span></button>
          </>}
        </div>
      )}
    </div>
  );
}

function LadderButton({ onLadder, word = false }) {
  const [asking, setAsking] = useState(false);
  if (asking) {
    return (
      <div className="pl-ladder-ask" role="group" aria-label={tr("ladderAsk")}>
        <span>{tr("ladderAskText")}</span>
        <button type="button" className="pl-ladder-yes" onClick={() => { setAsking(false); onLadder(); }}>{tr("replace")}</button>
        <button type="button" className="pl-ladder-no" onClick={() => setAsking(false)}>{tr("cancel")}</button>
      </div>
    );
  }
  return (
    <button type="button" className="pl-ladder" onClick={() => setAsking(true)}>
      <IconLadder /> {word ? tr("ladderWord") : tr("ladderLetter")}
    </button>
  );
}

// Block-wide size switch: normal (2 cells) or large (4 cells).
const FIXED_SIZE_HINT = {
  bigcell: tr("bigcellHint"),
  line: tr("lineHint"),
};

function SizeSwitch({ size, onSetSize, paper }) {
  if (!onSetSize) return null;
  if (FIXED_SIZE_HINT[paper]) return <span className="pl-insp-hint">{FIXED_SIZE_HINT[paper]}</span>;
  return (
    <>
      <div className="pl-seg" role="radiogroup" aria-label={tr("sizeInBlock")}>
        {SIZES.map((s) => (
          <button key={s.id} type="button" role="radio" aria-checked={size === s.id} title={s.hint}
            className={size === s.id ? "is-on" : ""} onClick={() => onSetSize(s.id)}>
            {s.label}
          </button>
        ))}
      </div>
      <span className="pl-insp-hint">{SIZES.find((s) => s.id === size)?.hint}</span>
    </>
  );
}

// The row's look: three pickers like the strips above (propis2's icon + drop-down list).
function LookPickers({ row, blank, onSetStyle, word = false }) {
  const st = rowStyle(row);
  return (
    <section className="pl-insp-sec" aria-label={tr("contoursLook")}>
      <span className="pl-insp-lbl">{tr("contours")}</span>
      <div className="pl-insp-picks" role="group" aria-label={tr("contoursLook")}>
        <OptionPicker label={tr("contourLine")} caption={tr("lineCap")} options={withIcons(LINES, LINE_ICONS)} value={st.line} disabled={blank || st.guide === "none"} onChange={(line) => onSetStyle({ line })} />
        <OptionPicker label={tr("contoursAfter")} caption={tr("contours")} options={withIcons(GUIDES, GUIDE_ICONS)} value={st.guide} disabled={blank} onChange={(guide) => onSetStyle({ guide })} />
        <OptionPicker label={tr("startDots")} caption={tr("dots")} options={withIcons(DOTS, DOT_ICONS)} value={st.dots} disabled={blank} onChange={(dots) => onSetStyle({ dots })} />
        <div className="pl2-pick">
          <button type="button" className={`pl2-pick-btn pl2-tool pl-toggle${st.arrows ? " is-on" : ""}`} role="switch" aria-checked={st.arrows}
            aria-label={tr(st.arrows ? "arrowsOn" : "arrowsOff")} title={st.arrows ? tr("arrowsOnTip") : tr("arrowsOffTip")}
            disabled={blank} onClick={() => onSetStyle({ arrows: !st.arrows })}>
            <span className="pl2-tool-ico"><IconArrows /></span>
            <span className="pl2-cap">{tr("arrows")}</span>
          </button>
        </div>
        {/* syllables and words: the sample at the row's start is optional — the word is the same in
            every row (a «sample only» row keeps it) */}
        {word && (() => {
          const on = row.sample !== false || st.guide === "none";
          return (
            <div className="pl2-pick">
              <button type="button" className={`pl2-pick-btn pl2-tool pl-toggle${on ? " is-on" : ""}`} role="switch" aria-checked={on}
                aria-label={tr(on ? "sampleOn" : "sampleOff")} title={st.guide === "none" ? tr("sampleNeeded") : on ? tr("sampleOn") : tr("sampleOff")}
                disabled={blank || st.guide === "none"} onClick={() => onSetStyle({ sample: !on })}>
                <span className="pl2-tool-ico"><IconSampleToggle /></span>
                <span className="pl2-cap">{tr("sample")}</span>
              </button>
            </div>
          );
        })()}
      </div>
      <span className="pl-insp-hint">{blank ? tr("blankRowHint") : describeStyle(row)}</span>
    </section>
  );
}

function BlockSection({ size, onSetSize, paper, onLadder, word }) {
  return (
    <section className="pl-insp-sec pl-insp-sec--block" aria-label={tr("wholeBlock")}>
      <span className="pl-insp-lbl">{tr("wholeBlock")}</span>
      <SizeSwitch size={size} onSetSize={onSetSize} paper={paper} />
      <LadderButton onLadder={onLadder} word={word} />
      <span className="pl-insp-hint">{word
        ? tr("wordLadderHint")
        : tr("letterLadderHint")}</span>
    </section>
  );
}

// The word drawn large: each letter a tile; tapping one leaves it out of the contours after the
// sample (its letter-cell stays blank — «впиши пропущенную»). The sample keeps the whole word.
function WordPad({ text, byId, elements, onToggle }) {
  const on = new Set(elements);
  return (
    <div className="pl-wordpad">
      {[...text].map((ch, i) => {
        const letter = byId[ch];
        if (!letter) return null;
        return (
          <button key={i} type="button" className={`pl-wordpad-l${on.has(i) ? " is-on" : ""}`} aria-pressed={on.has(i)}
            aria-label={tr(on.has(i) ? "inOutline" : "leftOut", { letter: ch })} onClick={() => onToggle(i)}>
            <LetterGlyph letter={letter} heightMm={11} variant="plain" color={on.has(i) ? "#1f3a8a" : "#b8c0cc"} weight={10} />
          </button>
        );
      })}
    </div>
  );
}

// A syllable / word block's row (words.js): which word, which letters stay on the contours, the
// look — and the block's size and ladder.
function WordInspector({ block, byId, color, row, rowIndex, rowCount, size, paper, onSetSize, onSetElements, onSetText, onSetStyle, onMoveRow, onAddRow, onRemoveRow, onLadder }) {
  const tile = <PlateWords words={plateWords(block)} byId={byId} heightMm={4.2} />;
  const label = block.words.join(" ");
  if (!row) {
    return (
      <div className="pl-insp">
        <Head tile={tile} color={color} title={label} rowActions={{ onAdd: onAddRow }} />
        <p className="pl-insp-hint">{tr("pickRowWord")}</p>
        <BlockSection size={size} onSetSize={onSetSize} paper={paper} onLadder={onLadder} word />
      </div>
    );
  }
  const text = row.text ?? block.words[0];
  const elements = row.elements;
  const blank = elements.length === 0;
  const all = allLetterIdx(text);
  const toggle = (i) => onSetElements(toggleElement(elements, i));
  return (
    <div className="pl-insp">
      <Head tile={tile} color={color} title={tr("rowOf", { n: rowIndex + 1, total: rowCount })}
        rowActions={{ onAdd: onAddRow, onMove: onMoveRow, onRemove: onRemoveRow, canUp: rowIndex > 0, canDown: rowIndex < rowCount - 1 }} />

      {block.words.length > 1 && (
        <section className="pl-insp-sec" aria-label={tr("whatRowWrites")}>
          <span className="pl-insp-lbl">{tr("whatWrite")}</span>
          <div className="pl-seg" role="radiogroup" aria-label={tr("rowText")}>
            {block.words.map((w) => (
              <button key={w} type="button" role="radio" aria-checked={text === w} className={text === w ? "is-on" : ""} onClick={() => onSetText(w)}>{w}</button>
            ))}
          </div>
        </section>
      )}

      <section className="pl-insp-sec" aria-label={tr("letters")}>
        <span className="pl-insp-lbl">{tr("lettersSkip")}</span>
        <WordPad text={text} byId={byId} elements={elements} onToggle={toggle} />
        <div className="pl-insp-row">
          <button type="button" className={`pl-el pl-el--grow${elements.length === all.length ? " is-on" : ""}`} onClick={() => onSetElements(all)}>{text.length > 2 ? tr("wholeWord") : tr("wholeSyllable")}</button>
          <button type="button" className={`pl-el pl-el--grow${blank ? " is-on" : ""}`} onClick={() => onSetElements([])}>{tr("blankRow")}</button>
        </div>
      </section>

      <LookPickers row={row} blank={blank} onSetStyle={onSetStyle} word />
      <BlockSection size={size} onSetSize={onSetSize} paper={paper} onLadder={onLadder} word />
    </div>
  );
}

// The selected row's own settings — a right-hand panel on a computer, the
// docked panel at the bottom on a phone. Elements are picked only on the big
// letter (ElementPad) — no duplicate list beside it (owner, 2026-11-03).
export default function RowInspector(props) {
  const { letter, wordBlock, byId, color, row, rowIndex, rowCount, size = 2, paper = "cell", onSetSize, onSetElements, onSetStyle, onPatchRow, onMoveRow, onAddRow, onRemoveRow, onLadder } = props;
  if (wordBlock) return <WordInspector {...props} block={wordBlock} size={size} paper={paper} />;
  if (!letter) {
    return (
      <div className="pl-insp pl-insp--empty">
        <p>{tr("emptyPanel1")}</p>
        <p>{tr("emptyPanel2")}</p>
      </div>
    );
  }

  if (!row) {
    return (
      <div className="pl-insp">
        <Head letter={letter} color={color} title={tr("letter", { letter: letter.label })} rowActions={{ onAdd: onAddRow }} />
        <p className="pl-insp-hint">{tr("pickRowLetter")}</p>
        <BlockSection size={size} onSetSize={onSetSize} paper={paper} onLadder={onLadder} word={false} />
      </div>
    );
  }

  const elements = row.elements;
  const blank = elements.length === 0;
  const full = isFull(letter, elements);
  const toggle = (i) => onSetElements(toggleElement(elements, i));
  const task = rowTask(row);
  const all = allElements(letter);
  const setTask = (t) => {
    if (t === task) return;
    if (t === "write") onPatchRow({ task: undefined, hint: undefined, stroke: undefined, seed: undefined, elements: all });
    else if (t === "miss") onPatchRow({ task: "miss", hint: missHint(row), seed: undefined, elements: all });
    else onPatchRow({ task: "find", hint: undefined, stroke: undefined, elements: all, seed: Math.random().toString(36).slice(2, 8) });
  };
  const head = (
    <Head letter={letter} color={color} title={tr("rowOf", { n: rowIndex + 1, total: rowCount })}
      rowActions={{ onAdd: onAddRow, onMove: onMoveRow, onRemove: onRemoveRow, canUp: rowIndex > 0, canDown: rowIndex < rowCount - 1 }} />
  );
  const taskSec = (
    <section className="pl-insp-sec" aria-label={tr("rowTask")}>
      <span className="pl-insp-lbl">{tr("task")}</span>
      <Seg label={tr("rowTask")} options={TASKS} value={task} onChange={setTask}
        disabledIds={[...(canMiss(letter) ? [] : ["miss"]), ...(similarTo(letter, byId).length ? [] : ["find"])]} />
    </section>
  );

  if (task === "miss") {
    const fixed = Number.isInteger(row.stroke) ? row.stroke : undefined;
    return (
      <div className="pl-insp">
        {head}
        {taskSec}
        <section className="pl-insp-sec" aria-label={tr("hint")}>
          <span className="pl-insp-lbl">{tr("hintMissing")}</span>
          <Seg label={tr("hintMissing")} options={MISS_HINTS} value={missHint(row)} onChange={(hint) => onPatchRow({ hint })} />
          <span className="pl-insp-hint">{missHint(row) === "dot"
            ? tr("hintDotText")
            : tr("hintNoneText")}</span>
        </section>
        <section className="pl-insp-sec" aria-label={tr("whichMissing")}>
          <span className="pl-insp-lbl">{tr("whichMissing")}</span>
          <div className="pl-insp-els"><MissPad letter={letter} fixed={fixed} onFix={(stroke) => onPatchRow({ stroke })} /></div>
          <div className="pl-insp-row">
            <button type="button" className={`pl-el pl-el--grow${fixed === undefined ? " is-on" : ""}`} onClick={() => onPatchRow({ stroke: undefined })}>{tr("inTurn")}</button>
          </div>
          <span className="pl-insp-hint">{fixed === undefined
            ? tr("inTurnHint")
            : tr("missingIs", { name: missParts(letter)[fixed]?.name ?? "" })}</span>
        </section>
        <BlockSection size={size} onSetSize={onSetSize} paper={paper} onLadder={onLadder} word={false} />
      </div>
    );
  }

  if (task === "find") {
    const others = similarTo(letter, byId).map((l) => l.label).join(", ");
    return (
      <div className="pl-insp">
        {head}
        {taskSec}
        <section className="pl-insp-sec" aria-label={tr("taskFind")}>
          <span className="pl-insp-lbl">{tr("rowLetters")}</span>
          <span className="pl-insp-hint">{tr("findText", { letter: letter.label, others })}</span>
          <div className="pl-insp-row">
            <button type="button" className="pl-el pl-el--grow" onClick={() => onPatchRow({ seed: Math.random().toString(36).slice(2, 8) })}>{tr("shuffle")}</button>
          </div>
        </section>
        <BlockSection size={size} onSetSize={onSetSize} paper={paper} onLadder={onLadder} word={false} />
      </div>
    );
  }

  return (
    <div className="pl-insp">
      {head}
      {taskSec}

      <section className="pl-insp-sec" aria-label={tr("elements")}>
        <span className="pl-insp-lbl">{tr("elementsTap")}</span>
        <div className="pl-insp-els">
          <ElementPad letter={letter} elements={elements} onToggle={toggle} />
        </div>
        <div className="pl-insp-row">
          <button type="button" className={`pl-el pl-el--grow${full ? " is-on" : ""}`} onClick={() => onSetElements(allElements(letter))}>{tr("wholeLetter")}</button>
          <button type="button" className={`pl-el pl-el--grow${blank ? " is-on" : ""}`} onClick={() => onSetElements([])}>{tr("blankRow")}</button>
        </div>
      </section>

      <LookPickers row={row} blank={blank} onSetStyle={onSetStyle} />

      <BlockSection size={size} onSetSize={onSetSize} paper={paper} onLadder={onLadder} word={false} />
    </div>
  );
}
