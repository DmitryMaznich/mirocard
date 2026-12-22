// Sound for the `propis2` dictation (2026-12-17). On a weak tablet the old player (a new `Audio(url)` per clip) often left the circle
// pulsing in silence: the clip was still loading when «говорю» went on; a load that stalled never sent «ended» or «error», so the screen
// waited forever («Дальше» locked); and old Android stops sounding new media elements once too many were made.
// Now:
// - Web Audio first: one AudioContext, unlocked by the first tap; the clips are fetched and decoded ahead (`preloadClips`, the item now
//   and the next one) and played from memory -- no network and no decoding at the moment a word must sound;
// - the fallback (no Web Audio, a context that would not unlock, a clip that failed to decode): ONE reused <audio> element;
// - the caller learns when the sound really starts (`onStart`), so the animation never runs ahead of the voice;
// - watchdogs: no sound within START_TIMEOUT_MS → the clip counts as failed and the dictation goes on; a clip that started is ended
//   after its length plus a margin even if «ended» never comes.
// - a context may say «running» while its clock stands still (iPad after a call, the background or another app's sound): silence with the
//   circle pulsing. So a clip counts as sounding only once the clock moves; else that context is dropped and <audio> plays (2026-12-22).

const START_TIMEOUT_MS = 4000;
const END_MARGIN_MS = 1500;
const CLOCK_CHECK_MS = 50;
const CLOCK_TIMEOUT_MS = 500;
const CACHE_LIMIT = 60;

let ctx = null;
let ctxFailed = false;
const buffers = new Map(); // url → Promise<AudioBuffer>
let element = null;

function getContext() {
  if (ctx || ctxFailed) return ctx;
  const Ctor = typeof window !== "undefined" ? window.AudioContext ?? window.webkitAudioContext : null;
  if (!Ctor) { ctxFailed = true; return null; }
  // iPhone/iPad: Web Audio obeys the silent switch, an <audio> element does not; «playback» makes the voice sound like before (Safari 16.4+)
  // (set before the context is made, so it never starts in the muted session).
  try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch { /* older Safari */ }
  try { ctx = new Ctor(); } catch { ctxFailed = true; }
  return ctx;
}

function dropContext(dead) {
  if (ctx === dead) ctx = null; // decoded buffers stay: they do not belong to a context
  try { dead.close?.()?.catch?.(() => {}); } catch { /* already closed */ }
}

// Called from a tap (and from the first tap anywhere): a context made or resumed inside a gesture may sound on every browser.
export function unlockDictationAudio() {
  const c = getContext();
  if (!c) return;
  if (c.state !== "running") c.resume?.().catch(() => {});
  try {
    const src = c.createBufferSource();
    src.buffer = c.createBuffer(1, 1, 22050);
    src.connect(c.destination);
    src.start(0);
  } catch { /* nothing to unlock */ }
}

if (typeof document !== "undefined") {
  const options = { capture: true, passive: true };
  // stays on: iOS stops the context again after a call or the background, and only a tap brings it back
  const unlock = () => { if (ctx?.state !== "running") unlockDictationAudio(); };
  for (const e of ["pointerdown", "touchend", "click"]) document.addEventListener(e, unlock, options);
}

function decode(c, data) {
  return new Promise((resolve, reject) => {
    const p = c.decodeAudioData(data, resolve, reject); // the callback form for old Safari; new browsers also return a promise
    p?.then?.(resolve, reject);
  });
}

function loadBuffer(url) {
  const c = getContext();
  if (!c) return Promise.reject(new Error("no Web Audio"));
  let p = buffers.get(url);
  if (!p) {
    p = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return r.arrayBuffer();
    }).then((data) => decode(c, data));
    p.catch(() => buffers.delete(url)); // a failed load is tried again next time
    buffers.set(url, p);
    while (buffers.size > CACHE_LIMIT) buffers.delete(buffers.keys().next().value);
  } else {
    buffers.delete(url); // most recently used goes last
    buffers.set(url, p);
  }
  return p;
}

export function preloadClips(urls) {
  if (!getContext()) return;
  for (const url of urls) loadBuffer(url).catch(() => {});
}

const withTimeout = (p, ms) => new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("timeout")), ms);
  p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
});

// Plays one clip. `onStart` when it really sounds, then exactly one of `onEnd` (it finished) / `onFail` (no sound). Returns a stop().
export function playClip(url, { onStart, onEnd, onFail }) {
  let over = false;
  let stopNow = () => {};
  let endTimer = null;
  let startTimer = null;
  const finish = (cb) => {
    if (over) return;
    over = true;
    clearTimeout(endTimer);
    clearTimeout(startTimer);
    cb?.();
  };
  let isStarted = false;
  const started = (seconds) => {
    if (over || isStarted) return;
    isStarted = true;
    clearTimeout(startTimer);
    onStart?.();
    endTimer = setTimeout(() => finish(onEnd), (Number.isFinite(seconds) && seconds > 0 ? seconds * 1000 : 15000) + END_MARGIN_MS);
  };
  startTimer = setTimeout(() => { stopNow(); finish(onFail); }, START_TIMEOUT_MS);

  const viaElement = () => {
    if (over) return;
    if (!element) {
      element = new Audio();
      element.preload = "auto";
      element.playsInline = true;
    }
    const el = element;
    el.pause();
    el.onplaying = () => started(el.duration);
    el.onended = () => finish(onEnd);
    el.onerror = () => finish(onFail);
    el.src = url;
    stopNow = () => { el.onplaying = el.onended = el.onerror = null; el.pause(); };
    const p = el.play();
    // a browser (or a test double) that does not send «playing»: a resolved play() is the start
    p?.then?.(() => started(el.duration), () => finish(onFail));
  };

  const c = getContext();
  if (!c) { viaElement(); return () => { stopNow(); finish(); }; }
  if (c.state !== "running") c.resume?.().catch(() => {});
  withTimeout(loadBuffer(url), START_TIMEOUT_MS - 500).then((buffer) => {
    if (over) return;
    if (c.state !== "running") { viaElement(); return; } // the context would not unlock: no gesture yet on this browser
    const src = c.createBufferSource();
    src.buffer = buffer;
    src.connect(c.destination);
    src.onended = () => finish(onEnd);
    let clockTimer = null;
    stopNow = () => { clearInterval(clockTimer); src.onended = null; try { src.stop(); } catch { /* not started */ } };
    const from = c.currentTime;
    const askedAt = Date.now();
    src.start();
    clockTimer = setInterval(() => {
      if (c.currentTime > from) { clearInterval(clockTimer); started(buffer.duration); return; }
      if (Date.now() - askedAt < CLOCK_TIMEOUT_MS) return;
      stopNow();
      dropContext(c);
      viaElement();
    }, CLOCK_CHECK_MS);
  }, () => viaElement());

  return () => { stopNow(); finish(); };
}
