// «Проверка» (owner, 2026-12-03): when the solving is checked — a step of the student's ladder, not of the sheet
// (the same «Каждый день А» for every child, the check is each child's own):
//   now   — «Сразу»: an answer is checked when the child leaves its box (the default: the whole app answers at once);
//   block — «После блока»: a block is checked when all its answers are written and the child goes on;
//   end   — «В конце»: the school way, «Проверить» at the end.
// Chosen by the adult over the list in «Решить контрольную» and kept per student, on this device and in the account
// (`math_tests:check:<studentId>`, newer wins). The child can't change it on the solving screen.
export const CHECK_MODES = [
  { id: "now", key: "mathTests.check.now" }, // «Сразу»
  { id: "block", key: "mathTests.check.block" }, // «После блока»
  { id: "end", key: "mathTests.check.end" }, // «В конце»
];
export const DEFAULT_CHECK = "now";
const KEY = "mirocard:math_tests:check";
export const CHECK_PREFIX = "math_tests:check:";
const isMode = (m) => CHECK_MODES.some((x) => x.id === m);
// «Видео» (owner, 2026-12-09): the reward video only for a sheet solved well enough at the first try — a child who
// tries every sign of a comparison until it turns green does not earn it. Kept with the check, per student.
export const VIDEO_BARS = [70, 80, 90, 100];
export const DEFAULT_VIDEO_BAR = 90;
const isBar = (v) => VIDEO_BARS.includes(v);

function readAll() {
  try {
    const map = JSON.parse(window.localStorage.getItem(KEY) ?? "null");
    return map && typeof map === "object" ? map : {};
  } catch {
    return {};
  }
}
function writeAll(map) {
  try { window.localStorage.setItem(KEY, JSON.stringify(map)); } catch { /* storage blocked: the account copy remains */ }
}
const who = (studentId) => studentId ?? "-";

export function loadCheckMode(studentId) {
  const m = readAll()[who(studentId)]?.mode;
  return isMode(m) ? m : DEFAULT_CHECK;
}
export function loadVideoBar(studentId) {
  const v = readAll()[who(studentId)]?.video;
  return isBar(v) ? v : DEFAULT_VIDEO_BAR;
}
// `patch`: { mode } and / or { video }; the other one is kept
export function saveCheckSettings(studentId, patch, accountKv) {
  const map = readAll();
  const cur = map[who(studentId)] ?? {};
  const mode = isMode(patch.mode) ? patch.mode : isMode(cur.mode) ? cur.mode : DEFAULT_CHECK;
  const video = isBar(patch.video) ? patch.video : isBar(cur.video) ? cur.video : DEFAULT_VIDEO_BAR;
  const doc = { mode, video, at: Date.now() };
  map[who(studentId)] = doc;
  writeAll(map);
  try { accountKv?.put?.(`${CHECK_PREFIX}${who(studentId)}`, doc); } catch { /* offline: queued by the app */ }
}
export function saveCheckMode(studentId, mode, accountKv) {
  if (!isMode(mode)) return;
  const doc = { mode, video: loadVideoBar(studentId), at: Date.now() };
  const map = readAll();
  map[who(studentId)] = doc;
  writeAll(map);
  try { accountKv?.put?.(`${CHECK_PREFIX}${who(studentId)}`, doc); } catch { /* offline: queued by the app */ }
}
// the account's choice if it is newer (chosen on another device): { mode, video }
export async function syncCheckSettings(studentId, accountKv) {
  await syncCheckMode(studentId, accountKv);
  return { mode: loadCheckMode(studentId), video: loadVideoBar(studentId) };
}
export async function syncCheckMode(studentId, accountKv) {
  const local = readAll()[who(studentId)];
  try {
    const remote = ((await accountKv?.list?.(`${CHECK_PREFIX}${who(studentId)}`)) ?? [])
      .find((r) => r.key === `${CHECK_PREFIX}${who(studentId)}`)?.value;
    if (remote && isMode(remote.mode) && (!local || (remote.at ?? 0) > (local.at ?? 0))) {
      const map = readAll();
      map[who(studentId)] = remote;
      writeAll(map);
      return remote.mode;
    }
  } catch { /* offline: this device's choice */ }
  return isMode(local?.mode) ? local.mode : DEFAULT_CHECK;
}
