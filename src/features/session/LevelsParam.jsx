// «Сложность» — the "levels" mode param (src/shared/utils/levelsParam.js): one folded line (mini bars to tap,
// the level's name, what is on); «Подробно» opens the table — levels × difficulties with ticks, the chosen
// column editable, rows changed by hand marked. Folded by default every time (owner, 2026-12-10).
import { useState } from "react";
import { changedRows, chooseLevel, levelCount, levelRows, normalizeLevels, toggleRow } from "@/shared/utils/levelsParam.js";
import { setupText } from "@/shared/i18n/setupText.js";
import { translateUi as tr } from "@/shared/i18n/uiLanguage.js";

const lower = text => text ? text.charAt(0).toLocaleLowerCase() + text.slice(1) : text;

export default function LevelsParam({ def, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState(null);
  const v = normalizeLevels(def, value), n = levelCount(def), rows = def.rows ?? [];
  const on = new Set(v.on), own = new Set(levelRows(def, v.level)), changed = changedRows(def, v);
  const label = row => setupText(row.label) || row.id;
  const name = n === 5 ? tr(`setup.levels.name${v.level}`) : "";
  const levels = Array.from({ length: n }, (_, i) => i + 1);
  const bar = (k, size) => <i style={{ height: `${size.base + (k - 1) * size.step}px` }} />;
  const pick = k => onChange(chooseLevel(def, k));
  const list = rows.filter(row => on.has(row.id)).map(row => row.group ? label(row) : lower(label(row))).join(" · ") || tr("setup.levels.none");

  return (
    <div className={`param-row param-row--block lvp${open ? " lvp--open" : ""}`}>
      <div className="lvp-head">
        <span className="param-label">{setupText(def.label)}</span>
        <span className={`lvp-now${changed.length ? " lvp-now--changed" : ""}`}>
          {tr("setup.levels.level", { n: v.level })}{name ? ` · ${name}` : ""}{changed.length ? ` · ${tr("setup.levels.changed")}` : ""}
        </span>
      </div>
      <div className="lvp-sum">
        {!open && <div className="lvp-mini" role="radiogroup" aria-label={setupText(def.label)}>
          {levels.map(k => (
            <button key={k} type="button" role="radio" aria-checked={k === v.level} aria-label={tr("setup.levels.level", { n: k })}
              className={`lvp-col lvp-col--mini${k <= v.level ? " on" : ""}`} onClick={() => pick(k)}>{bar(k, { base: 8, step: 6 })}</button>
          ))}
        </div>}
        {!open && <div className="lvp-list">{list}</div>}
        <button type="button" className="lvp-more" aria-expanded={open} onClick={() => setOpen(o => !o)}>{tr("setup.levels.more")}</button>
      </div>
      {open && <>
        <table className="lvp-t">
          <thead><tr><th />{levels.map(k => (
            <th key={k} className={k === v.level ? "cur" : ""}>
              <button type="button" className={`lvp-col${k <= v.level ? " on" : ""}${k === v.level ? " cur" : ""}`} onClick={() => pick(k)}
                aria-label={tr("setup.levels.level", { n: k })}>{bar(k, { base: 14, step: 12 })}<b>{k}</b></button>
            </th>))}</tr></thead>
          <tbody>{rows.flatMap((row, ri) => {
            const hint = setupText(row.hint);
            const tr0 = (
              <tr key={row.id} className={row.group && rows[ri + 1]?.group === row.group ? "lvp-pair" : ""}>
                <td><button type="button" className={`lvp-name${info === row.id ? " open" : ""}`} disabled={!hint}
                  onClick={() => setInfo(i => i === row.id ? null : row.id)}>{label(row)}{hint ? <span className="lvp-i">i</span> : null}</button></td>
                {levels.map(k => {
                  const mine = k === v.level, has = mine ? on.has(row.id) : (row.from ?? 1) <= k && (row.to ?? Infinity) >= k;
                  const cls = `lvp-cell${row.group ? " radio" : ""}${mine ? " box" : ""}${has ? " has" : ""}${mine && on.has(row.id) !== own.has(row.id) ? " diff" : ""}`;
                  return <td key={k} className={mine ? "cur" : ""}>
                    {mine ? <button type="button" className={cls} aria-pressed={has} aria-label={label(row)} onClick={() => onChange(toggleRow(def, v, row.id))}>✓</button>
                      : has ? <span className={cls} aria-hidden="true">✓</span> : null}
                  </td>;
                })}
              </tr>
            );
            return info === row.id && hint
              ? [tr0, <tr key={`${row.id}-i`} className="lvp-info"><td colSpan={n + 1}><div>{hint}</div></td></tr>]
              : [tr0];
          })}</tbody>
        </table>
        <div className="param-hint lvp-note">{changed.length
          ? tr("setup.levels.changedNote", { list: rows.filter(row => changed.includes(row.id)).map(row => `${on.has(row.id) ? "+" : "−"} ${row.group ? label(row) : lower(label(row))}`).join(", ") })
          : tr("setup.levels.note")}</div>
      </>}
    </div>
  );
}
