import { BLOCK_KINDS, blockTitle, blockInstruction, buildBlock } from "./blocks.js";
import { IconCopy, IconUp, IconDown, IconTrash } from "./icons";
import ColumnOperandsParam from "@/features/session/ColumnOperandsParam.jsx";
import { regroupActions, regroupAnyOn, toggleRegroup } from "../column_addition/engine.js";
import { normalizeColumn } from "./column.js";
import MaskEditor from "./MaskEditor.jsx";

const REGROUP_LABELS = { carry: "Перенос", borrow: "Заём", any: "вперемешку" };

function Field({ field, block, onPatch, onFill, preview }) {
  const value = block[field.key];
  if (field.kind === "stepper") {
    return (
      <div className="mt-field">
        <span className="mt-field-label">{field.label}</span>
        <div className="mt-stepper">
          <button type="button" aria-label="Меньше" disabled={value <= field.min} onClick={() => onPatch({ [field.key]: value - 1 })}>−</button>
          <b aria-live="polite">{value}</b>
          <button type="button" aria-label="Больше" disabled={value >= field.max} onClick={() => onPatch({ [field.key]: value + 1 })}>+</button>
        </div>
        {field.fill && onFill && <button type="button" className="mt-fill-btn" onClick={onFill} title="Столько примеров, чтобы блок занял страницу до конца">До конца страницы</button>}
      </div>
    );
  }
  if (field.kind === "operands") {
    const b = normalizeColumn(block);
    return (
      <div className="mt-field mt-field--operands">
        <ColumnOperandsParam
          label={field.label}
          labelNode={<span className="mt-field-label">{field.label}</span>}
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
  if (field.kind === "mask") return <MaskEditor block={block} onPatch={onPatch} preview={preview} />;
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
        <span className="mt-field-label">{field.label}</span>
        <div className="mt-seg mt-seg--toggles" role="group" aria-label={field.label}>
          {["carry", "borrow", "any"].map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={pressed[k]}
              className={pressed[k] ? "is-on" : ""}
              disabled={k !== "any" && !actions.includes(k)}
              onClick={() => onPatch(toggleRegroup(regroup, operation, k))}
            >
              {REGROUP_LABELS[k]}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (field.kind === "toggle") {
    return (
      <label className="mt-field mt-field--toggle">
        <span className="mt-field-label">{field.label}</span>
        <input type="checkbox" checked={Boolean(value)} onChange={(e) => onPatch({ [field.key]: e.target.checked })} />
      </label>
    );
  }
  const options = field.options(block);
  return (
    <div className="mt-field mt-field--seg">
      <span className="mt-field-label">{field.label}</span>
      <div className="mt-seg" role="radiogroup" aria-label={field.label}>
        {options.map((o) => (
          <button key={String(o.value)} type="button" role="radio" aria-checked={o.value === value} className={o.value === value ? "is-on" : ""} onClick={() => onPatch({ [field.key]: o.value })}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}

// The panel of the selected block (right side; at the bottom on a phone): its name and instruction,
// then the settings its kind declares (blocks.js `fields`), then the block's own tools.
export default function Inspector({ block, index, count, onPatch, onDuplicate, onMove, onRemove, onFill, preview = null, compact = false }) {
  if (!block) {
    return (
      <div className="mt-insp mt-insp--empty">
        <p><b>Нажмите на блок на листе</b> — здесь появятся его настройки.</p>
        <p>«Блок» в панели сверху добавляет новое задание в конец листа.</p>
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
          <b>{kind.title}</b>
          <span>{built.items.length} заданий · {answers} ответов</span>
        </div>
      </div>
      <div className="mt-insp-acts" role="group" aria-label="Блок">
        <button type="button" onClick={onDuplicate} title="Копия блока"><IconCopy /><span>Копия</span></button>
        <button type="button" onClick={() => onMove(-1)} disabled={index <= 0} title="Выше"><IconUp /><span>Выше</span></button>
        <button type="button" onClick={() => onMove(1)} disabled={index >= count - 1} title="Ниже"><IconDown /><span>Ниже</span></button>
        <button type="button" className="is-danger" onClick={onRemove} title="Удалить блок"><IconTrash /><span>Удалить</span></button>
      </div>
      <label className="mt-text">
        <span className="mt-field-label">Название</span>
        <input value={block.title} placeholder={block.label || kind.title} onChange={(e) => onPatch({ title: e.target.value }, { typing: true })} />
      </label>
      <label className="mt-text">
        <span className="mt-field-label">Инструкция</span>
        <input value={block.instruction} placeholder={typeof kind.instruction === "function" ? kind.instruction(block) : kind.instruction} onChange={(e) => onPatch({ instruction: e.target.value }, { typing: true })} />
      </label>
      {kind.fields.map((f) => <Field key={f.key} field={f} block={block} onPatch={onPatch} onFill={onFill} preview={preview} />)}
      <label className="mt-field mt-field--toggle">
        <span className="mt-field-label">С новой страницы</span>
        <input type="checkbox" checked={Boolean(block.pageBreak)} onChange={(e) => onPatch({ pageBreak: e.target.checked })} disabled={index === 0} />
      </label>
      <p className="mt-insp-note">На листе: «{blockTitle(block)}» — {blockInstruction(block).toLowerCase()}.</p>
    </div>
  );
}
