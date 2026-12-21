// «Сложность» — a mode param of type "levels" (owner, 2026-12-10; mockup docs/mockups/difficulty-scale-2026-12-10/):
// a scale of N levels; each row is one difficulty, switched on from level `from` (and off after `to`).
// A tap on a level ticks its rows; the rows can then be changed by hand. Rows sharing `group` are one-of
// (exactly one on: «до 5» / «до 10»); `needs` — rows switched on with this one, and off when this one goes.
//   def:   { type: "levels", levels: 5, default: { level: 1 }, names: { ru: [...] }, rows: [{ id, label, hint, from, to?, group?, needs? }] }
//   value: { level, on: [row ids] }   (`on` missing → the level's own rows)
// Plain functions: the topic engines (main bundle) and the deck renderers read the same value.

const rowsOf = def => Array.isArray(def?.rows) ? def.rows : [];
export const levelCount = def => Math.max(1, Number(def?.levels) || 5);
const inLevel = (row, n) => (row.from ?? 1) <= n && (row.to ?? Infinity) >= n;

export function levelRows(def, level) {
  return rowsOf(def).filter(row => inLevel(row, level)).map(row => row.id);
}

export function normalizeLevels(def, value) {
  const max = levelCount(def);
  const raw = value && typeof value === "object" ? value : {};
  const level = Math.min(max, Math.max(1, Math.round(Number(raw.level ?? def?.default?.level ?? 1)) || 1));
  const ids = new Set(rowsOf(def).map(row => row.id));
  const on = Array.isArray(raw.on) ? raw.on.filter(id => ids.has(id)) : levelRows(def, level);
  return { level, on: fixGroups(def, on, level) };
}

// every group keeps exactly one row on (the level's own one when none or several are)
function fixGroups(def, on, level) {
  const set = new Set(on);
  const groups = new Map();
  rowsOf(def).forEach(row => { if (row.group) groups.set(row.group, [...(groups.get(row.group) ?? []), row]); });
  for (const rows of groups.values()) {
    const picked = rows.filter(row => set.has(row.id));
    if (picked.length === 1) continue;
    const keep = rows.find(row => inLevel(row, level)) ?? rows[0];
    rows.forEach(row => set.delete(row.id));
    set.add(keep.id);
  }
  return rowsOf(def).map(row => row.id).filter(id => set.has(id));
}

export const chooseLevel = (def, level) => normalizeLevels(def, { level });

export function toggleRow(def, value, id) {
  const cur = normalizeLevels(def, value);
  const rows = rowsOf(def), row = rows.find(r => r.id === id);
  if (!row) return cur;
  const set = new Set(cur.on);
  if (row.group) {
    if (set.has(id)) return cur; // a one-of row goes off only by choosing another
    rows.filter(r => r.group === row.group).forEach(r => set.delete(r.id));
    set.add(id);
  } else if (set.has(id)) {
    set.delete(id);
    // rows that need this one go too (transitively)
    let changed = true;
    while (changed) { changed = false; rows.forEach(r => { if (set.has(r.id) && (r.needs ?? []).some(n => !set.has(n))) { set.delete(r.id); changed = true; } }); }
  } else {
    const add = rid => { set.add(rid); (rows.find(r => r.id === rid)?.needs ?? []).forEach(n => { if (!set.has(n)) add(n); }); };
    add(id);
  }
  return { level: cur.level, on: rows.map(r => r.id).filter(rid => set.has(rid)) };
}

/** rows whose state differs from the level's own */
export function changedRows(def, value) {
  const cur = normalizeLevels(def, value), own = new Set(levelRows(def, cur.level)), on = new Set(cur.on);
  return rowsOf(def).filter(row => own.has(row.id) !== on.has(row.id)).map(row => row.id);
}

/** `on` as an object { rowId: true|false } — what an engine reads */
export function levelFlags(def, value) {
  const on = new Set(normalizeLevels(def, value).on);
  return Object.fromEntries(rowsOf(def).map(row => [row.id, on.has(row.id)]));
}
