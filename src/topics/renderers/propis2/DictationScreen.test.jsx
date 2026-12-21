import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import DictationScreen from "./DictationScreen.jsx";

// The phase follows the voice: "listen" while a clip sounds, "write" in the pause after it (the circle goes still); a text shows its sentence.
// jsdom has no Web Audio, so the engine's fallback plays: one reused <audio> element (dictationAudioEngine.js); `url` is the clip set last.
class FakeAudio {
  constructor(url) { this.url = url; FakeAudio.el = this; } // made once per test file: the engine keeps its element
  set src(v) { this.url = v; FakeAudio.played.push(v); }
  play() { return Promise.resolve(); }
  pause() {}
  end() { this.onended?.(); }
}

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => { vi.useFakeTimers(); FakeAudio.played = []; vi.stubGlobal("Audio", FakeAudio); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); });

const phase = () => host.querySelector(".p2d-stage").className.match(/p2d-stage--(\w+)/)[1];

describe("propis2 dictation screen", () => {
  it("listen while the clip sounds, write after it; «Дальше» waits for the end", () => {
    const task = { type: "dictation", level: "words", items: [{ key: "w1", display: "дом" }, { key: "w2", display: "кот" }], repeatLimit: 2 };
    act(() => root.render(<DictationScreen task={task} onClose={() => {}} />));
    expect(phase()).toBe("listen");
    expect(host.querySelector(".p2d-next").disabled).toBe(true);
    act(() => FakeAudio.el.end());
    act(() => vi.runAllTimers());
    expect(phase()).toBe("write");
    expect(host.querySelector(".p2d-next").disabled).toBe(false);
    expect(host.querySelectorAll(".p2d-listen.is-left")).toHaveLength(2);
    act(() => host.querySelector(".p2d-next").click());
    expect(phase()).toBe("listen");
    expect(host.querySelectorAll(".p2d-cell.is-done")).toHaveLength(1);
    expect(host.querySelector(".p2d-next").textContent).toBe("Готово");
  });

  it("a clip that never starts does not lock the screen: after the watchdog the dictation goes on", () => {
    const task = { type: "dictation", level: "words", items: [{ key: "w1", display: "дом" }, { key: "w2", display: "кот" }], repeatLimit: 2 };
    const play = FakeAudio.prototype.play;
    FakeAudio.prototype.play = () => new Promise(() => {}); // a stalled load: neither «playing» nor «ended» nor «error»
    try {
      act(() => root.render(<DictationScreen task={task} onClose={() => {}} />));
      expect(host.querySelector(".p2d-diktor-wrap.is-speaking")).toBeNull(); // no pulsing in silence
      expect(host.querySelector(".p2d-next").disabled).toBe(true);
      act(() => vi.advanceTimersByTime(4000));
      act(() => vi.advanceTimersByTime(1)); // the zero pause after the failed clip
      expect(host.querySelector(".p2d-next").disabled).toBe(false);
    } finally { FakeAudio.prototype.play = play; }
  });

  it("a text: write in the pause between sentences, the sentence marker moves on", () => {
    const sentences = [0, 1, 2].map((i) => ({ key: `s${i}`, display: "x" }));
    const task = { type: "dictation", level: "texts", items: [{ key: "t", display: "x", sentences }], repeatLimit: null };
    act(() => root.render(<DictationScreen task={task} onClose={() => {}} />));
    expect(host.querySelectorAll(".p2d-sentence")).toHaveLength(3);
    act(() => FakeAudio.el.end());
    expect(phase()).toBe("write");
    expect(host.querySelector(".p2d-next").disabled).toBe(true); // the text is not over
    act(() => vi.advanceTimersByTime(2500));
    expect(phase()).toBe("listen");
    expect([...host.querySelectorAll(".p2d-sentence")].map((s) => s.className)).toEqual(["p2d-sentence is-done", "p2d-sentence is-now", "p2d-sentence"]);
  });

  it("words: «по слогам» wakes after the word, plays one clip per syllable, takes from the same limit", async () => {
    const sounds = () => act(async () => {}); // the clip «sounds» once play() resolves (a microtask)
    const syllableAudio = ["мо", "ло", "ко"].map((sy, i) => ({ key: `syl_${sy}`, pauseAfterMs: i < 2 ? 450 : 0 }));
    const task = { type: "dictation", level: "words", items: [{ key: "w1", display: "молоко", syllableAudio }], repeatLimit: 2, syllablesOn: true };
    act(() => root.render(<DictationScreen task={task} onClose={() => {}} />));
    const syl = () => host.querySelector(".p2d-syl");
    expect(host.querySelectorAll(".p2d-tile")).toHaveLength(3);
    expect(syl().disabled).toBe(true); // the word sounds first
    act(() => FakeAudio.el.end());
    act(() => vi.runAllTimers());
    expect(syl().disabled).toBe(false);
    act(() => syl().click());
    await sounds();
    expect(FakeAudio.played.at(-1)).toContain("syl_мо");
    expect(host.querySelector(".p2d-tile.is-now")).toBe(host.querySelectorAll(".p2d-tile")[0]);
    act(() => FakeAudio.el.end());
    act(() => vi.advanceTimersByTime(450));
    await sounds();
    expect(FakeAudio.played.at(-1)).toContain("syl_ло");
    expect(host.querySelector(".p2d-tile.is-now")).toBe(host.querySelectorAll(".p2d-tile")[1]);
    expect(host.querySelectorAll(".p2d-listen.is-left")).toHaveLength(1); // one of two listens spent
  });

  it("a one-syllable word: no «по слогам», its place kept", () => {
    const task = { type: "dictation", level: "words", items: [{ key: "w1", display: "дом" }], repeatLimit: null, syllablesOn: true };
    act(() => root.render(<DictationScreen task={task} onClose={() => {}} />));
    expect(host.querySelector("button.p2d-syl")).toBeNull();
    expect(host.querySelector(".p2d-syl--none")).not.toBeNull();
  });
});
