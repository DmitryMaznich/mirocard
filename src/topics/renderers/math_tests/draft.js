// «Контрольные по математике»: the solving in progress — an attempt. Kept so it is never lost and never
// swapped for other numbers behind the adult's back: the Android Back button (right under the keypad on
// some tablets), a reload, the app closed, another test opened in between, another device.
// One draft per test (since 2026-11-30; before — one per device, and opening another test lost it):
//   { test — the sheet of this attempt (an open test's own numbers, store.js variantOf),
//     base — sheetSignature of the test it was made from (an adult's edit makes it stale),
//     values, locked (boxes kept as right after «Исправить ошибки»), marks, at }
// Saved on every change, on this device and in the account (`math_tests:d:<testId>`, newer wins);
// cleared when the sheet is solved without a mistake — only then the next solving gets new numbers.
const KEY = "mirocard:math_tests:drafts";
const OLD_KEY = "mirocard:math_tests:draft";
export const DRAFT_PREFIX = "math_tests:d:";

function readAll() {
  try {
    const map = JSON.parse(window.localStorage.getItem(KEY) ?? "null") ?? {};
    // the one draft of before: carried over once
    const old = JSON.parse(window.localStorage.getItem(OLD_KEY) ?? "null");
    if (old?.test?.id && !map[old.test.id]) map[old.test.id] = old;
    if (old) window.localStorage.removeItem(OLD_KEY);
    return map && typeof map === "object" ? map : {};
  } catch {
    return {};
  }
}
function writeAll(map) {
  try { window.localStorage.setItem(KEY, JSON.stringify(map)); } catch { /* storage full or blocked: the account copy remains */ }
}
const valid = (d) => Boolean(d && !d.cleared && d.test && d.test.id);

export function loadDrafts() {
  return Object.fromEntries(Object.entries(readAll()).filter(([, d]) => valid(d)));
}

export function loadDraft(testId) {
  return loadDrafts()[testId] ?? null;
}

export function saveDraft(draft, accountKv) {
  const d = { ...draft, at: Date.now() };
  const map = readAll();
  map[d.test.id] = d;
  writeAll(map);
  try { accountKv?.put?.(`${DRAFT_PREFIX}${d.test.id}`, d); } catch { /* offline: the app's queue */ }
  return d;
}

// a cleared draft stays as a mark (like a deleted test), so the account's older copy doesn't come back
export function clearDraft(testId, accountKv) {
  const mark = { cleared: true, at: Date.now() };
  const map = readAll();
  map[testId] = mark;
  writeAll(map);
  try { accountKv?.put?.(`${DRAFT_PREFIX}${testId}`, mark); } catch { /* offline */ }
}

// this device's drafts merged with the account's, newer wins
export async function syncDrafts(accountKv) {
  const map = readAll();
  try {
    const remote = (await accountKv?.list?.(DRAFT_PREFIX)) ?? [];
    let changed = false;
    for (const { key, value } of remote) {
      const id = String(key).slice(DRAFT_PREFIX.length);
      if (!id || !value) continue;
      if ((Number(value.at) || 0) > (Number(map[id]?.at) || 0)) { map[id] = value; changed = true; }
    }
    if (changed) writeAll(map);
  } catch { /* offline or signed out: this device's drafts */ }
  return Object.fromEntries(Object.entries(map).filter(([, d]) => valid(d)));
}

// is there anything worth showing as «Не дорешано» (something written, or a check)?
export const draftHasWork = (d) => Boolean(d && (d.marks || Object.values(d.values ?? {}).some((v) => v !== "" && v != null)));

// solved without a mistake: the attempt is over
export const draftSolved = (d) => Boolean(d?.marks && Object.values(d.marks).length && Object.values(d.marks).every((m) => m === "right"));
