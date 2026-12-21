import { describe, it, expect } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { generateTasks } from "./engine.js";
import { dictationAudioUrl, sentenceUnits } from "../../../handwriting/dictationAudio.js";

// Every letter and every word the dictation can ask for has its recorded clip. Was the archived
// `propis` topic's own test (archive/propis); the same recordings now serve `propis2`.
const wide = JSON.parse(readFileSync("tools/handwriting/cyrillic/wide.json", "utf-8"));
const topic = JSON.parse(readFileSync("tools/propis2/topic.json", "utf-8"));
const rec = { ...topic, wide: wide.glyphs, elements: JSON.parse(readFileSync("tools/handwriting/cyrillic/elements.json", "utf-8")).elements };
const mode = topic.modes.find((m) => m.type === "dictation");
const clips = (item) => (item.audio?.length ? item.audio.map((a) => a.key) : [item.key]);

describe("propis2 dictation audio", () => {
  it("plays one shipped clip per letter («Заглавная Б.» / «Строчная б.»)", () => {
    const [task] = generateTasks(mode, rec, 1000, { level: "letters", itemCount: 1000 });
    // 33 small letters + 30 capitals: ъ ы ь have no capital in school cursive (alphabet.js RU_NO_CAPITAL)
    expect(task.items.length).toBe(63);
    for (const item of task.items) {
      expect(item.key).toMatch(/^(up|lo)_[а-яё]$/);
      for (const key of clips(item)) expect(existsSync(`public${dictationAudioUrl(key)}`), key).toBe(true);
    }
  });

  it("plays one shipped clip per dictation word", () => {
    const [task] = generateTasks(mode, rec, 1000, { level: "words", itemCount: 1000 });
    expect(task.items.length).toBe(topic.words.length);
    for (const item of task.items) {
      expect(item.key).toMatch(/^word_w\d{3}$/);
      for (const key of clips(item)) expect(existsSync(`public${dictationAudioUrl(key)}`), key).toBe(true);
    }
  });

  it("sentences: every clip of every sentence is shipped — whole, each word, signs", () => {
    const [task] = generateTasks(mode, rec, 1000, { level: "sentences", itemCount: 1000, punctuation: true, capitalCue: true });
    expect(task.items.length).toBe(topic.sentences.length);
    for (const item of task.items) {
      for (const key of clips(item)) expect(existsSync(`public${dictationAudioUrl(key)}`), key).toBe(true);
      for (const unit of item.unitAudio) for (const a of unit) expect(existsSync(`public${dictationAudioUrl(a.key)}`), a.key).toBe(true);
    }
  });
});

describe("sentenceUnits", () => {
  it("joins в/к/с with the next word, keeps bank words' own clips, marks commas", () => {
    const bank = [{ id: "w001", word: "мама" }];
    const units = sentenceUnits("Мама и Вася идут к реке, в лес.", bank);
    expect(units.map((u) => u.key)).toEqual(["word_w001", "sw_и", "sw_вася", "sw_идут", "sw_к_реке", "sw_в_лес"]);
    expect(units.find((u) => u.key === "sw_к_реке")).toMatchObject({ words: ["к", "реке"], comma: true });
  });
});

describe("sentence playback order", () => {
  it("whole → each word with a pause by its length → the end sign → whole again", () => {
    const [task] = generateTasks(mode, rec, 1000, { level: "sentences", itemCount: 1000, punctuation: true, capitalCue: false });
    const item = task.items.find((i) => i.display === "Вася спит.");
    const keys = item.audio.map((a) => a.key);
    expect(keys[0]).toBe("sent_n01");
    expect(keys.at(-1)).toBe("sent_n01");
    expect(keys.slice(1, 3)).toEqual(["word_w136", "sw_спит"]); // «Вася» is a bank word: its own clip
    expect(item.audio.slice(1, 3).map((a) => a.pauseAfterMs)).toEqual([1000 + 700 * 4, 1000 + 700 * 4]); // base + «Обычная» × letters
    expect(item.audio[3]).toMatchObject({ key: "punct_period", sign: true });
  });

  it("without «по словам» the sentence is said once more after the pause, no single words", () => {
    const [task] = generateTasks(mode, rec, 1000, { level: "sentences", itemCount: 1000, sentenceByWords: false, punctuation: false });
    const item = task.items.find((i) => i.display === "Вася спит.");
    expect(item.audio.map((a) => a.key)).toEqual(["sent_n01", "sent_n01"]);
  });
});

describe("sentences go by story", () => {
  it("a story's sentences come in their own order; standalone ones alone; taken-out stories never", () => {
    for (let run = 0; run < 20; run++) {
      const [task] = generateTasks(mode, rec, 1000, { level: "sentences", itemCount: 40, sentenceStoriesExcluded: ["t01", "standalone"] });
      expect(task.items.length).toBe(40);
      const ids = task.items.map((i) => topic.sentences.find((s) => s.text === i.display).id);
      expect(ids.some((id) => id.startsWith("t01_") || id.startsWith("n"))).toBe(false);
      // every story starts at its first sentence and goes on one by one
      ids.forEach((id, i) => {
        const [story, n] = id.split("_s");
        if (n !== "1") expect(ids[i - 1]).toBe(`${story}_s${Number(n) - 1}`);
      });
    }
  });
});
