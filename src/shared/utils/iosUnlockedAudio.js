// iPhone/iPad only: a NEW <audio> element may sound only straight from a tap. A word that plays
// by itself when the task appears, or after its file was read from the device's storage, is refused
// (NotAllowedError) -- on iOS 15 «Буквы и звуки» was silent for that reason (2026-12-30).
// An element once played inside a tap stays allowed, whatever is put into it later. So one spare
// element is started with silence on the first tap; useAudio plays through it when a new one is refused.
// Other systems never get here: `getUnlockedAudio()` is null there.
let spare = null;
let unlocked = false;

function isIos() {
  if (typeof navigator === "undefined") return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent || "")
    || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

// 0.05 s of silence, 8 kHz, 8 bit, mono
function silentWav() {
  const samples = 400;
  const bytes = new Uint8Array(44 + samples).fill(128, 44);
  const view = new DataView(bytes.buffer);
  const text = (at, s) => [...s].forEach((c, i) => { bytes[at + i] = c.charCodeAt(0); });
  text(0, "RIFF"); view.setUint32(4, 36 + samples, true); text(8, "WAVEfmt ");
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, 8000, true); view.setUint32(28, 8000, true);
  view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  text(36, "data"); view.setUint32(40, samples, true);
  return `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
}

const EVENTS = ["touchend", "click"]; // what iOS counts as a tap; pointerdown and touchstart are not

function unlock() {
  if (unlocked) return;
  if (!spare) {
    spare = new Audio(silentWav());
    spare.playsInline = true;
  }
  spare.play()?.then(() => {
    unlocked = true;
    for (const type of EVENTS) document.removeEventListener(type, unlock, true);
  }).catch(() => { /* the next tap tries again */ });
}

export function installIosAudioUnlock() {
  if (typeof document === "undefined" || !isIos()) return;
  for (const type of EVENTS) document.addEventListener(type, unlock, { capture: true, passive: true });
}

export function getUnlockedAudio() {
  return unlocked ? spare : null;
}

installIosAudioUnlock();
