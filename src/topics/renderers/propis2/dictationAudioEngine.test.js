import { afterEach, beforeEach, expect, it, vi } from "vitest";

let contexts, played;
let clockRuns;
class FakeContext {
  state = "running";
  destination = {};
  constructor() { contexts.push(this); this.t0 = Date.now(); }
  get currentTime() { return clockRuns ? (Date.now() - this.t0) / 1000 : 0; }
  createBuffer() { return {}; }
  createBufferSource() { return { connect() {}, start() {}, stop() {} }; }
  decodeAudioData() { return Promise.resolve({ duration: 1 }); }
  close() { this.closed = true; return Promise.resolve(); }
}
class FakeAudio {
  duration = 1;
  pause() {}
  set src(url) { this.url = url; }
  play() { played.push(this.url); return Promise.resolve(); }
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.resetModules();
  contexts = []; played = [];
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal("fetch", async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) }));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

async function playOne() {
  const { playClip } = await import("./dictationAudioEngine.js");
  const calls = { onStart: vi.fn(), onEnd: vi.fn(), onFail: vi.fn() };
  playClip("/a.mp3", calls);
  await vi.advanceTimersByTimeAsync(200);
  return calls;
}

it("a moving clock is the start of the sound", async () => {
  clockRuns = true;
  const calls = await playOne();
  expect(calls.onStart).toHaveBeenCalledTimes(1);
  expect(played).toEqual([]);
});

it("a «running» context with a frozen clock: no false start, <audio> plays instead", async () => {
  clockRuns = false;
  const calls = await playOne();
  expect(calls.onStart).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(600);
  expect(played).toEqual(["/a.mp3"]);
  expect(calls.onStart).toHaveBeenCalledTimes(1);
  expect(contexts[0].closed).toBe(true);
  await vi.advanceTimersByTimeAsync(3000);
  expect(calls.onEnd).toHaveBeenCalledTimes(1);
  expect(calls.onFail).not.toHaveBeenCalled();
});
