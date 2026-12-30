import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

vi.mock("@/core/db", () => ({ getDb: async () => ({}), topics: { getFile: async () => new Blob(["x"], { type: "audio/mpeg" }) } }));

// iOS's rule: an element may play only inside a tap, or once it has played inside one.
let inTap, sounded, made;
class IosAudio {
  constructor(src) { this.src = src; this.paused = true; this.currentTime = 0; made += 1; }
  load() {}
  pause() { this.paused = true; }
  play() {
    if (inTap) this.allowed = true;
    if (!this.allowed) return Promise.reject(new DOMException("no gesture", "NotAllowedError"));
    if (String(this.src).startsWith("blob:")) { sounded.push(this.src); queueMicrotask(() => queueMicrotask(() => this.onended?.())); }
    return Promise.resolve();
  }
}

let root, host, audio;
async function mount(userAgent) {
  vi.resetModules();
  vi.stubGlobal("navigator", { userAgent, platform: "", maxTouchPoints: 5 });
  const { useAudio } = await import("./useAudio.js");
  function Probe() { audio = useAudio(); return null; }
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  await act(async () => root.render(<Probe />));
}
async function tap() {
  inTap = true;
  document.body.dispatchEvent(new Event("click", { bubbles: true }));
  inTap = false;
  await act(async () => {});
}
const play = async () => { let result; await act(async () => { result = await audio.playTopicFile("t", "a.mp3"); }); return result; };

beforeEach(() => {
  inTap = false; sounded = []; made = 0;
  vi.stubGlobal("Audio", IosAudio);
  URL.createObjectURL = () => "blob:word";
  URL.revokeObjectURL = () => {};
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

it("iPad: a word asked for away from a tap sounds once any tap has unlocked the spare element", async () => {
  await mount("Mozilla/5.0 (iPad; CPU OS 15_6 like Mac OS X)");
  expect(await play()).toBe(false); // nobody has touched the screen yet
  await tap();
  expect(await play()).toBe(true);
  expect(await play()).toBe(true); // word after word
  expect(sounded).toEqual(["blob:word", "blob:word"]);
});

it("other systems: no spare element, the old way only", async () => {
  await mount("Mozilla/5.0 (Linux; Android 10; K)");
  const before = made;
  await tap();
  expect(made).toBe(before);
  expect(await play()).toBe(false);
});
