import { describe, it, expect } from "vitest";
import { generateTasks, lottoBoard, distractors, pairedExtras, spreadOut, shapeAlikes, SHAPE_ALIKES } from "./engine";
import WORDS_JSON from "../../../../tools/phonetic_analysis/words.json";

const WORDS = WORDS_JSON.words.map((w) => ({ ...w, audio: `audio/${w.id}.mp3` })); // build.mjs adds the recordings
const ALL = "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЫЭЮЯ".split("");
const cards = (letters) => letters.map((L) => ({ id: `letter_${L}`, conceptId: L, letter: L }));
const run = (type, letters = ALL, params = {}) => generateTasks({ type, words: WORDS }, cards(letters), 0, params);

describe("scheme steps", () => {
  it("«Где звук?» Начало или конец: all cells open, the sound is first or last, about half each", () => {
    const tasks = run("pa_where", ALL, { where: ["start", "end"] });
    expect(tasks).toHaveLength(40);
    for (const t of tasks) {
      expect(t.layout).toBe("cells");
      expect(t.closed).toBeUndefined();
      expect([0, t.letters.length - 1]).toContain(t.answer);
      expect(t.letters[t.answer]).toBe(t.letter);
    }
    expect(tasks.filter((t) => t.answer === 0)).toHaveLength(20);
  });

  it("«Где звук?» a chosen place with no word is said, not skipped silently", () => {
    const t = run("pa_where", [..."ЗЖВЕЁЮЯ"], { where: ["start", "end"] });
    expect(t[0].type).toBe("pa_need_more");
    expect(t[0].text).toContain("в конце");
    expect(t[0].text).toMatch(/букв: К, /);
    expect(t.slice(1).every((x) => x.answer === 0)).toBe(true);
  });

  it("«Где звук?» only the chosen places, in equal shares", () => {
    const only = run("pa_where", ALL, { where: ["end"] });
    for (const t of only) expect(t.answer).toBe(t.letters.length - 1);
    const mid = run("pa_where", ALL, { where: ["middle"] });
    for (const t of mid) { expect(t.answer).toBeGreaterThan(0); expect(t.answer).toBeLessThan(t.letters.length - 1); }
    const all = run("pa_where", ALL, { where: ["start", "middle", "end"] });
    const start = all.filter((t) => t.answer === 0).length, end = all.filter((t) => t.answer === t.letters.length - 1).length;
    expect(Math.abs(start - end)).toBeLessThanOrEqual(2);
    expect(all.length - start - end).toBeGreaterThanOrEqual(12);
  });

  it("«Где звук?» carries the letter's sound when the deck has one", () => {
    const mode = { type: "pa_where", words: WORDS, sounds: { А: "sounds/а.mp3" } };
    const tasks = generateTasks(mode, cards(["А", "М"]), 0, { where: ["start", "middle", "end"] });
    for (const t of tasks) expect(t.sound).toBe(t.letter === "А" ? "sounds/а.mp3" : undefined);
  });

  it("lotto «Картинки на буквы»: 9 letter squares, 9 pictures, the squares are exactly the pictures' first letters", () => {
    for (const t of run("pa_lotto", ALL, { direction: "pictures" })) {
      expect(t.type).toBe("pa_lotto_reverse");
      expect(t.pictures).toHaveLength(9);
      expect([...t.letters].sort()).toEqual(t.pictures.map((w) => w.firstLetter).sort());
    }
  });

  it("lotto «Буква: последняя»: each card is the word's last letter, and only clean last sounds", () => {
    for (const direction of ["letters", "pictures"]) {
      for (const t of run("pa_lotto", ALL, { by: "last", direction })) {
        expect(t.by).toBe("last");
        const words = t.board ?? t.pictures;
        for (const w of words) {
          expect(w.lottoLetter).toBe(w.word.at(-1).toUpperCase());
          expect(w.targets.find((x) => x.position === "end")?.letter).toBe(w.lottoLetter);
        }
        expect(words.map((w) => w.word)).not.toContain("мышь");
      }
    }
  });

  it("lotto with only 2 learned letters: the board is full, the letters repeat", () => {
    const t = run("pa_lotto", ["М", "С"])[0];
    expect(t.board).toHaveLength(9);
    expect(new Set(t.cards)).toEqual(new Set(["М", "С"]));
  });

  it("«Буквы в клетки» Последняя буква: the answer is the last cell, where the letter really is", () => {
    for (const t of run("pa_all_letters", ALL, { scope: "last" })) {
      expect(t.answer).toBe(t.letters.length - 1);
      expect(t.letters[t.answer]).toBe(t.letter);
    }
  });

  it("«Где звук?» all places: the chip's cell holds the letter; about a third are inside the word", () => {
    const tasks = run("pa_where", ALL, { where: ["start", "middle", "end"] });
    for (const t of tasks) expect(t.letters[t.answer]).toBe(t.letter);
    expect(tasks.filter((t) => t.answer > 0 && t.answer < t.letters.length - 1).length).toBeGreaterThanOrEqual(12);
  });

  it("only learned letters are asked", () => {
    const learned = ["М", "С", "К"];
    for (const [type, params] of [["pa_where", { where: ["start", "end"] }], ["pa_where", { where: ["start", "middle", "end"] }], ["pa_where", { where: ["middle"] }], ["pa_all_letters", { scope: "last" }]]) {
      for (const t of run(type, learned, params)) {
        if (t.type === "pa_need_more") continue;
        expect(learned).toContain(t.letter);
      }
    }
  });

  it("«Буквы в клетки» Всё слово: words made only of learned letters", () => {
    const learned = ["К", "О", "Т", "С", "М", "Н"];
    for (const t of run("pa_all_letters", learned, { scope: "word" })) {
      expect(t.letters.every((c) => learned.includes(c))).toBe(true);
      for (const c of t.letters) expect(t.tray).toContain(c);
    }
  });

  it("asks for more letters instead of failing silently", () => {
    expect(run("pa_all_letters", ["Б"], { scope: "last" })[0].type).toBe("pa_need_more");
  });
});

describe("«Буквы в клетки»: voiced/voiceless pairs as wrong letters", () => {
  it("КОТ → Г and Д, learned pairs first", () => {
    expect(pairedExtras([..."КОТ"], [..."КОТГД"], 2, "К").sort()).toEqual(["Г", "Д"]);
    const one = pairedExtras([..."КОТ"], [..."КОТГ"], 1, "К");
    expect(one).toEqual(["Г"]);
  });
  it("no paired consonant: the usual lookalikes", () => {
    const e = pairedExtras([..."МАМА"], [..."МАО"], 2, "М");
    expect(e).toHaveLength(2);
    for (const l of e) expect("МА").not.toContain(l);
  });
  it("the whole word: the tray holds a pair of one of its consonants when it has one", () => {
    for (const t of run("pa_all_letters", [..."КОТСУПНМА"], { scope: "word" })) {
      const pairs = t.letters.map((c) => ({ Б: "П", П: "Б", Г: "К", К: "Г", Д: "Т", Т: "Д", З: "С", С: "З" })[c]).filter(Boolean).filter((p) => !t.letters.includes(p));
      if (pairs.length) expect(t.tray.some((l) => pairs.includes(l))).toBe(true);
    }
  });
});

describe("lotto", () => {
  it("9 pictures and a card for each: the cards are exactly the pictures' first letters", () => {
    for (let i = 0; i < 20; i += 1) {
      const b = lottoBoard(WORDS.filter((w) => w.emoji), ALL);
      expect(b.board).toHaveLength(9);
      expect(new Set(b.board.map((w) => w.id)).size).toBe(9);
      expect([...b.cards].sort()).toEqual(b.board.map((w) => w.firstLetter).sort());
    }
  });
});

describe("letter games", () => {
  it("find letter: easy has 3 options, medium 6", () => {
    expect(run("pa_find_letter", ALL, { difficulty: "easy" })[0].options).toHaveLength(3);
    const t = run("pa_find_letter", ALL, { difficulty: "medium" })[0];
    expect(t.options).toContain(t.letter);
    expect(t.options).toHaveLength(6);
    expect(new Set(t.options).size).toBe(6);
  });

  it("shape lookalikes come from the whole alphabet: Ш gets Щ И Ц even if they are not learned", () => {
    const learned = [..."АОУМСТКЛРНПШ"];
    for (let i = 0; i < 20; i += 1) {
      const out = shapeAlikes("Ш", learned, 5);
      expect(out).toEqual(expect.arrayContaining(["Щ", "И", "Ц"]));
      expect(out).not.toContain("Ш");
      expect(new Set(out).size).toBe(5);
    }
  });

  it("find letter with the letter shown: lookalikes by shape (Ш → Щ/И/Ц), not by sound (Ж)", () => {
    expect(SHAPE_ALIKES.Ш).toEqual(expect.arrayContaining(["Щ", "И", "Ц"]));
    const learned = [..."ШЩИЦЖАОУ"];
    for (let i = 0; i < 20; i += 1) expect(shapeAlikes("Ш", learned, 3)).toEqual(expect.arrayContaining(["Щ", "И", "Ц"]));
    const t = generateTasks({ type: "pa_find_letter" }, cards([..."ШЩ"]), 0, { difficulty: "medium" })[0];
    expect(t.show).toBeUndefined();
  });

  it("find letter «Только звук»: only letters with a recording, the task says so", () => {
    const mode = { type: "pa_find_letter", sounds: { Ш: "sounds/ш.mp3", Ж: "sounds/ж.mp3" } };
    const tasks = generateTasks(mode, cards([..."ШЖЬ"]), 0, { show: "sound", difficulty: "medium" });
    expect(tasks.length).toBeGreaterThan(0);
    for (const t of tasks) { expect(t.show).toBe("sound"); expect(["Ш", "Ж"]).toContain(t.letter); expect(t.sound).toBeTruthy(); }
    const hard = generateTasks(mode, cards([..."ШЖЬ"]), 0, { show: "sound", difficulty: "hard" });
    for (const t of hard) { expect(t.type).toBe("pa_find_all"); expect(t.show).toBe("sound"); }
    expect(generateTasks({ type: "pa_find_letter" }, cards([..."ШЖ"]), 0, { show: "sound" })[0].type).toBe("pa_need_more");
  });

  it("find letter «Трудно» is the 5×5 field with exactly `total` copies", () => {
    for (const t of run("pa_find_letter", ALL, { difficulty: "hard" })) {
      expect(t.type).toBe("pa_find_all");
      expect(t.field).toHaveLength(25);
      expect(t.field.filter((c) => c === t.letter)).toHaveLength(t.total);
    }
  });

  it("distractors never repeat the target", () => {
    expect(distractors("Б", ALL, 5)).not.toContain("Б");
    expect(distractors("Б", ["Б"], 2)).toHaveLength(2);
  });
});

describe("«Набери слово ★»", () => {
  it("words of the chosen length, only learned letters, spelled as heard; picture on by default", () => {
    const learned = [..."СОБАКТЛНИМУРЫ"];
    const tasks = run("pa_type_word", learned, { length: "medium" });
    expect(tasks).toHaveLength(40);
    for (const t of tasks) {
      expect(t.type).toBe("pa_type_word");
      expect(t.letters.length).toBeGreaterThanOrEqual(5);
      expect(t.letters.length).toBeLessThanOrEqual(6);
      expect(t.letters.every((c) => learned.includes(c))).toBe(true);
      expect(t.word.typeable).toBe(true);
      expect(t.picture).toBe(true);
    }
    expect(run("pa_type_word", learned, { picture: "no" }).every((t) => t.picture === false)).toBe(true);
  });

  it("no word a child would type as heard and be told it's wrong", () => {
    // the whole pool: 40 tasks drawn from it would miss words at random
    const words = new Set(WORDS.filter((w) => w.typeable).map((w) => w.word));
    for (const trap of ["собака", "молоко", "сова", "лодка", "хлеб", "арбуз", "машина", "цирк", "часы"]) expect(words.has(trap), trap).toBe(false);
    expect(new Set(run("pa_type_word", [..."КОШКА"]).map((t) => t.word.word))).toEqual(new Set(["кошка"]));
  });

  it("«С ловушками»: only words spelled not as heard; Ь needs no card; no picture → only by ear", () => {
    const tasks = run("pa_type_word", ALL, { spelling: "traps", length: "short", picture: "no" });
    for (const t of tasks) {
      expect(t.word.typeable).toBe(false);
      expect(t.word.traps.length).toBeGreaterThan(0);
      expect(t.letters.length).toBeLessThanOrEqual(4);
    }
    expect(run("pa_type_word", [..."ЛСО"], { spelling: "traps", picture: "no" }).map((t) => t.word.word)).toContain("соль");
    expect(run("pa_type_word", ALL).every((t) => !t.word.typeOnly)).toBe(true);
  });

  it("a word without a recording is never asked — no speech synthesis", () => {
    const silent = WORDS.map(({ audio, ...w }) => w);
    const tasks = generateTasks({ type: "pa_type_word", words: silent }, cards(ALL), 0, {});
    expect(tasks[0].type).toBe("pa_need_more");
  });
});

describe("spreadOut", () => {
  it("leaves no item twice in a row, keeps every item", () => {
    for (let n = 0; n < 300; n += 1) {
      const list = Array.from({ length: 40 }, (_, i) => "абвгд"[i % 5]).sort(() => Math.random() - 0.5);
      const out = spreadOut(list);
      expect([...out].sort()).toEqual([...list].sort());
      for (let i = 1; i < out.length; i += 1) expect(out[i]).not.toBe(out[i - 1]);
    }
  });
});

describe("pa_voice_pair (mode 7)", () => {
  const words = WORDS_JSON.words.filter((w) => w.check).map((w) => ({ ...w, image: `media/${w.id}.webp` }));
  const mode = { type: "pa_voice_pair", words };
  it("takes only the chosen pairs, about a third control words, no word twice in a row", () => {
    for (let run = 0; run < 50; run += 1) {
      const t2 = generateTasks(mode, [], 0, { pairs: ["ЗС", "БП"] });
      for (let i = 1; i < t2.length; i += 1) expect(t2[i].word.id).not.toBe(t2[i - 1].word.id);
    }
    const tasks = generateTasks(mode, [], 0, { pairs: ["ЗС"] });
    expect(tasks.length).toBe(40);
    expect(tasks.every((t) => t.check.pair === "ЗС" && t.pair.join("") === "ЗС" && !t.check.holdout)).toBe(true);
    const controls = tasks.filter((t) => !t.check.trap).length;
    expect(controls).toBeGreaterThan(10);
    expect(controls).toBeLessThan(17);
    for (let i = 1; i < tasks.length; i += 1) expect(tasks[i].word.id).not.toBe(tasks[i - 1].word.id);
  });
  it("puts the empty cell before a final Ь, and the right letter is in the pair", () => {
    const tasks = generateTasks(mode, [], 0, { pairs: ["ДТ"] });
    const horse = tasks.find((t) => t.word.id === "лошадь");
    expect(horse.at).toBe(4);
    expect(horse.letters[horse.at]).toBe("Д");
    for (const t of tasks) {
      expect(t.letters[t.at]).toBe(t.letter);
      expect(t.pair).toContain(t.letter);
      expect(t.check.word.toUpperCase().startsWith(t.word.word.toUpperCase().replace(/Ь$/, ""))).toBe(true);
    }
  });
  it("«Новые» — only the held-out words", () => {
    const tasks = generateTasks(mode, [], 0, { pairs: ["ЗС", "БП", "ГК", "ДТ", "ЖШ", "ВФ"], words: "new" });
    expect(new Set(tasks.map((t) => t.word.id))).toEqual(new Set(words.filter((w) => w.check.holdout).map((w) => w.id)));
  });
});
