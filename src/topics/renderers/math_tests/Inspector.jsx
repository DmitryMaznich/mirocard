import { useState } from "react";
import { BLOCK_KINDS, blockTitle, blockInstruction, buildBlock } from "./blocks.js";
import { IconCopy, IconUp, IconDown, IconTrash } from "./icons";
import ColumnOperandsParam from "@/features/session/ColumnOperandsParam.jsx";
import { regroupActions, regroupAnyOn, toggleRegroup } from "../column_addition/engine.js";
import { normalizeColumn } from "./column.js";
import MaskEditor from "./MaskEditor.jsx";
import { sheetText } from "./sheetText.js";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";

const REGROUP_LABELS = { carry: "mathTests.insp.carry", borrow: "mathTests.insp.borrow", any: "mathTests.insp.mixed" };

// The number between − and + is typed straight in too (owner, 2026-12-18): taken on Enter or when the field is left,
// kept within min…max; an empty or non-number entry puts the old value back.
export function StepperInput({ value, min, max, label, onChange }) {
  const [text, setText] = useState(null); // null: not being typed, shows the value
  const commit = () => {
    if (text === null) return;
    const n = parseInt(text, 10);
    setText(null);
    if (Number.isFinite(n)) {
      const v = Math.max(min, Math.min(max, n));
      if (v !== value) onChange(v);
    }
  };
  return (
    <input className="mt-stepper-in" type="text" inputMode="numeric" pattern="[0-9]*" enterKeyHint="done" aria-label={label}
      value={text ?? String(value)} onFocus={(e) => { setText(String(value)); e.target.select(); }}
      onChange={(e) => setText(e.target.value.replace(/\D/g, "").slice(0, 3))} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") { setText(null); e.currentTarget.blur(); } }} />
  );
}

// `field.label` is a key of the interface dictionary (blocks.js)
function Field({ field, block, onPatch, onFill, preview, lang }) {
  const { t: tr } = useUiTranslation();
  const label = tr(field.label);
  const value = block[field.key];
  if (field.kind === "stepper") {
    return (
      <div className="mt-field">
        <span className="mt-field-label">{label}</span>
        <div className="mt-stepper">
          <button type="button" aria-label={tr("mathTests.less")} disabled={value <= field.min} onClick={() => onPatch({ [field.key]: value - 1 })}>−</button>
          <StepperInput value={value} min={field.min} max={field.max} label={label} onChange={(v) => onPatch({ [field.key]: v })} />
          <button type="button" aria-label={tr("mathTests.more")} disabled={value >= field.max} onClick={() => onPatch({ [field.key]: value + 1 })}>+</button>
        </div>
        {field.fill && onFill && <button type="button" className="mt-fill-btn" onClick={onFill} title={tr("mathTests.insp.fillPageTip")}>{tr("mathTests.insp.fillPage")}</button>}
      </div>
    );
  }
  if (field.kind === "operands") {
    const b = normalizeColumn(block);
    return (
      <div className="mt-field mt-field--operands">
        <ColumnOperandsParam
          label={label}
          labelNode={<span className="mt-field-label">{label}</span>}
          value={value}
          operation={block.ops === "both" ? "mixed" : block.ops}
          regroup={{ carry: b.carry, borrow: b.borrow }}
          showExample={false}
          exampleOptions={{ newPlace: b.newPlace }}
          onChange={(v) => onPatch({ [field.key]: v })}
          onOperationChange={(op) => onPatch({ ops: op === "mixed" ? "both" : op })}
        />
      </div>
    );
  }
  // «Пример»: the mask editor (mask.js, MaskEditor.jsx)
  if (field.kind === "mask") return <MaskEditor block={block} onPatch={onPatch} preview={preview} lang={lang} />;
  // «Перенос / заём» of the «Столбик» trainer (ParamsScreen RegroupParam): «Перенос» and «Заём» switch
  // on and off, «вперемешку» mixes; the button the sign has no use for is off
  if (field.kind === "regroup") {
    const b = normalizeColumn(block);
    const operation = b.ops === "both" ? "mixed" : b.ops;
    const regroup = { carry: b.carry, borrow: b.borrow };
    const actions = regroupActions(operation);
    const anyOn = regroupAnyOn(regroup, operation);
    const pressed = { carry: !anyOn && regroup.carry === "with", borrow: !anyOn && regroup.borrow === "with", any: anyOn };
    return (
      <div className="mt-field mt-field--seg">
        <span className="mt-field-label">{label}</span>
        <div className="mt-seg mt-seg--toggles" role="group" aria-label={label}>
          {["carry", "borrow", "any"].map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={pressed[k]}
              className={pressed[k] ? "is-on" : ""}
              disabled={k !== "any" && !actions.includes(k)}
              onClick={() => onPatch(toggleRegroup(regroup, operation, k))}
            >
              {tr(REGROUP_LABELS[k])}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (field.kind === "toggle") {
    return (
      <label className="mt-field mt-field--toggle">
        <span className="mt-field-label">{label}</span>
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onPatch({ [field.key]: e.target.checked })} />
      </label>
    );
  }
  const options = field.options(block);
  return (
    <div className="mt-field mt-field--seg">
      <span className="mt-field-label">{label}</span>
      <div className="mt-seg" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} className={o.value === value ? "is-on" : ""} onClick={() => onPatch({ [field.key]: o.value })}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

// The panel of the selected block (right side; at the bottom on a phone): its name and instruction,
// then the settings its kind declares (blocks.js `fields`), then the block's own tools.
// `lang` — the sheet's language: the name and the instruction are shown as they will be printed
export default function Inspector({ block, index, count, onPatch, onDuplicate, onMove, onRemove, onFill, preview = null, compact = false, lang = "ru" }) {
  const { t: tr } = useUiTranslation();
  if (!block) {
    return (
      <div className="mt-insp mt-insp--empty">
        <p><b>{tr("mathTests.insp.pickBlock")}</b> {tr("mathTests.insp.pickBlockTail")}</p>
        <p>{tr("mathTests.insp.addHint")}</p>
      </div>
    );
  }
  const kind = BLOCK_KINDS[block.type];
  const built = buildBlock(block);
  const answers = built.items.reduce((n, it) => n + it.answers.length, 0);
  return (
    <div className={`mt-insp${compact ? " mt-insp--compact" : ""}`}>
      <div className="mt-insp-head">
        <span className="mt-insp-no">{index + 1}</span>
        <div className="mt-insp-kind">
          <b>{sheetText(lang, kind.title)}</b>
          <span>{tr("mathTests.insp.counts", { items: built.items.length, answers })}</span>
        </div>
      </div>
      <div className="mt-insp-acts" role="group" aria-label={tr("mathTests.editor.blockGroup")}>
        <button type="button" onClick={onDuplicate} title={tr("mathTests.insp.copyTip")}><IconCopy /><span>{tr("mathTests.insp.copy")}</span></button>
        <button type="button" onClick={() => onMove(-1)} disabled={index <= 0} title={tr("mathTests.insp.up")}><IconUp /><span>{tr("mathTests.insp.up")}</span></button>
        <button type="button" onClick={() => onMove(1)} disabled={index >= count - 1} title={tr("mathTests.insp.down")}><IconDown /><span>{tr("mathTests.insp.down")}</span></button>
        <button type="button" className="is-danger" onClick={onRemove} title={tr("mathTests.insp.deleteTip")}><IconTrash /><span>{tr("mathTests.insp.delete")}</span></button>
      </div>
      <label className="mt-text">
        <span className="mt-field-label">{tr("mathTests.insp.name")}</span>
        <input value={block.title} placeholder={blockTitle({ ...block, title: "" }, lang)} onChange={(e) => onPatch({ title: e.target.value }, { typing: true })} />
      </label>
      <label className="mt-text">
        <span className="mt-field-label">{tr("mathTests.insp.instruction")}</span>
        <input value={block.instruction} placeholder={blockInstruction({ ...block, instruction: "" }, lang)} onChange={(e) => onPatch({ instruction: e.target.value }, { typing: true })} />
      </label>
      {kind.fields.map((f) => <Field key={f.key} field={f} block={block} onPatch={onPatch} onFill={onFill} preview={preview} lang={lang} />)}
      <label className="mt-field mt-field--toggle">
        <span className="mt-field-label">{tr("mathTests.insp.newPage")}</span>
        <input type="checkbox" checked={Boolean(block.pageBreak)} onChange={(e) => onPatch({ pageBreak: e.target.checked })} disabled={index === 0} />
      </label>
      <p className="mt-insp-note">{tr("mathTests.insp.onSheet", { title: blockTitle(block, lang), instruction: blockInstruction(block, lang).toLowerCase() })}</p>
    </div>
  );
}
