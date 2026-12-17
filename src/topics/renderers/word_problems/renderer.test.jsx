import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import WordProblems from "./index.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("requestAnimationFrame", fn => setTimeout(fn, 0));
  host = document.createElement("div"); document.body.append(host); root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const task = (step, extra = {}) => ({ type: `word_problem_step${step}`, step, scene: "basket", op: "−", a: 7, b: 2, x: 6, conceptId: "basket", cardId: "basket", ...extra });
const $ = sel => host.querySelector(sel);
const click = el => act(() => { el.click(); });
const later = ms => act(() => { vi.advanceTimersByTime(ms); });
async function show(t, props = {}) {
  const cb = { onCorrect: vi.fn(), onStreakReset: vi.fn(), onAdvance: vi.fn() };
  await act(async () => { root.render(<WordProblems task={t} topicId="word_problems" loadTopicFileUrl={async (_id, p) => `x:${p}`} {...cb} {...props} />); });
  await act(async () => { await Promise.resolve(); });
  const go = host.querySelector(".wq-read-go"); // first the problem alone, then «Решить задачу»
  if (go && !props.keepReading) act(() => { go.click(); });
  return cb;
}
const tok = r => $(`[data-tok="${r}"]`);
const chooseLess = () => click($('.wq-pill [data-dir="down"]'));
const type = n => String(n).split("").forEach(d => click($(`[data-digit="${d}"]`)));
const go = () => click([...host.querySelectorAll(".wq-go")].pop());

describe("word_problems renderer", () => {
  it("step 1: numbers from the text, the pill brings the sign, the answer ends the task", async () => {
    const cb = await show(task(1));
    expect($(".wq-sol-h").textContent).toBe("Решение:");
    expect($(".wq-wp-h").textContent).toBe("Задача"); // the problem keeps its heading while solving
    expect($(".wq-bub").textContent).toBe("Сколько было?");
    expect($(".wq-wp-scene svg image")).not.toBeNull();
    expect($('[data-tok="a"]').tagName).toBe("B"); // numbers in the text are not buttons (0.4.1): typed on the keypad
    type(2); // not «было»: the field greys for a moment, the right number lights up in the text, then it empties
    expect($('[data-k="a"]').className).toContain("wq-nope");
    expect(tok("a").className).toContain("wq-here");
    later(800);
    expect($('[data-k="a"]').textContent).toBe("");
    type(7);
    expect($(".wq-bub")).toBeNull(); // the question and the pill are on the keypad's place, the sign's cell is lit
    expect($(".wq-ask").textContent).toContain("Стало больше или меньше?");
    expect($('[data-k="sign"]').className).toContain("wq-on");
    click($('.wq-pill [data-dir="up"]')); // wrong half: greys, then «меньше» is outlined
    expect($('.wq-pill [data-dir="up"]').className).toContain("wq-nope");
    later(800);
    expect($('.wq-pill [data-dir="down"]').className).toContain("wq-hint");
    chooseLess();
    expect($('.wq-pill')).toBeNull(); // the pill's bubble left, the sign is in its cell, the bubble asks the next question
    expect($('[data-k="sign"]').textContent).toBe("−");
    expect($(".wq-bub").textContent).toBe("Сколько взяла?");
    type(2);
    type(6); go(); // wrong answer: cleared, counted on the scene, the streak resets
    expect(cb.onStreakReset).toHaveBeenCalled();
    expect($(".wq-wp-scene").className).toContain("wq-count");
    expect(cb.onCorrect).not.toHaveBeenCalled();
    type(5); go();
    expect(cb.onCorrect).toHaveBeenCalledWith("basket", "basket");
    expect($(".wq-ans").textContent.replace(/\s/g, " ")).toContain("5 груш.");
    go();
    expect(cb.onAdvance).toHaveBeenCalled();
  });

  it("first the problem alone: «Задача», text, picture and «Решить задачу», no example and no keys; the problem stays put", async () => {
    await show(task(1), { keepReading: true });
    expect($(".wq-reading .wq-wp-h").textContent).toBe("Задача");
    const scene = $(".wq-reading .wq-wp-scene svg"), text = $(".wq-wp-text");
    expect(scene).not.toBeNull();
    expect($(".wq-ex")).toBeNull();
    expect($("[data-digit]")).toBeNull();
    click($(".wq-read-go"));
    expect($(".wq-reading")).toBeNull();
    expect($(".wq-wp-scene svg")).toBe(scene); // the same nodes: the picture and the text do not move or redraw
    expect($(".wq-wp-text")).toBe(text);
    expect($(".wq-bub").textContent).toBe("Сколько было?");
  });

  it("step 5: after the right example the child picks the word of the answer", async () => {
    const cb = await show(task(5, { op: "+", a: 2, b: 1 }));
    type(2); click($('[data-sign="+"]')); type(1); type(3); go();
    expect(cb.onCorrect).not.toHaveBeenCalled();
    expect([...host.querySelectorAll("[data-word]")].map(b => b.textContent)).toEqual(["груша", "груши", "груш"]);
    click($('[data-word="груш"]')); later(800);
    click($('[data-word="груша"]')); later(800);
    expect($('[data-word="груши"]').className).toContain("wq-hint");
    click($('[data-word="груши"]'));
    expect(cb.onCorrect).toHaveBeenCalledTimes(1);
    expect($(".wq-ans").textContent.replace(/\s/g, " ")).toContain("3 груши.");
  });

  it("one mode: «Только знак» with the word answer and the extra number", async () => {
    const cb = await show({ type: "word_problem_change", step: 3, word: true, extra: true, scene: "basket", op: "+", a: 2, b: 1, x: 6, conceptId: "basket", cardId: "basket" });
    expect(host.querySelectorAll(".wq-wp-text .wq-ln")).toHaveLength(3);
    type(2); click($('[data-sign="+"]')); type(1); type(3); go();
    expect(cb.onCorrect).not.toHaveBeenCalled();
    click($('[data-word="груши"]'));
    expect(cb.onCorrect).toHaveBeenCalledTimes(1);
  });

  it("step 4: no bubble, the example is filled directly", async () => {
    await show(task(4));
    expect(host.querySelector(".wq-bub")).toBeNull();
    type(7);
    expect($('.wq-ex [data-k="a"]').textContent).toBe("7");
    expect($('.wq-ex [data-k="sign"]').className).toContain("wq-on"); // moved on by itself
  });

  it("«Как изменилось?» (прилетели): ? — сколько прилетело; 4 + ? = 7; ? = 7 − 4 = 3", async () => {
    const cb = await show({ type: "word_problem_delta", kind: "delta", step: 1, scene: "branch", op: "+", a: 4, b: 3, x: 6, conceptId: "branch", cardId: "branch" });
    expect($(".wq-wp-q").textContent).toBe("Сколько птичек прилетело?");
    expect($(".wq-wp-text").textContent).toContain("Прилетели ещё несколько птичек.");
    expect(host.querySelectorAll(".wq-ex")).toHaveLength(2);
    expect($('.wq-ex [data-cell="x"]').textContent).toBe("?"); // not a Latin letter yet
    // first: what we look for
    expect($(".wq-what").textContent.replace(/\s/g, " ")).toBe("? — сколько ");
    click($('[data-what="было"]')); // wrong: greys, the right word is outlined
    expect($('[data-what="прилетело"]').className).toContain("wq-hint");
    expect($(".wq-what .wq-wslot").textContent).toBe("");
    click($('[data-what="прилетело"]'));
    expect($(".wq-what").textContent.replace(/\s/g, " ")).toBe("? — сколько прилетело");
    expect($('[data-k="sign2"]').textContent).toBe(""); // the x line's sign is always the child's
    type(4);
    click($('.wq-pill [data-dir="up"]'));
    expect($('[data-k="sign"]').textContent).toBe("+"); // the equation follows the story
    expect($(".wq-bub").textContent).toBe("Сколько стало?");
    type(7);
    expect($(".wq-bub").textContent).toBe("Сколько стало?"); // x = 7 …
    type(4); // not the bigger number: greys, «7» lights in the text
    expect(tok("c").className).toContain("wq-here");
    later(800);
    type(7);
    click($('.wq-signs [data-sign="−"]'));
    expect($(".wq-bub").textContent).toBe("Сколько было?");
    type(4);
    expect($(".wq-bub").textContent).toBe("Сколько прилетело?");
    expect($('[data-k="ans"]').className).toContain("wq-on");
    type(2); go(); // wrong: counted on the scene, not solved
    expect(cb.onStreakReset).toHaveBeenCalled();
    expect($(".wq-wp-scene").className).toContain("wq-count");
    type(3); go();
    expect(cb.onCorrect).toHaveBeenCalledWith("branch", "branch");
    expect($(".wq-ans").textContent.replace(/\s/g, " ")).toContain("3 птички.");
  });

  it("«Как изменилось?» (улетели, step 3): 7 − ? = 4, ? = 7 − 4, both signs picked by the child", async () => {
    const cb = await show({ type: "word_problem_delta", kind: "delta", step: 3, scene: "branch", op: "−", a: 7, b: 3, x: 6, conceptId: "branch", cardId: "branch" });
    click($('[data-what="улетело"]'));
    expect($(".wq-bub").textContent).toBe("Сколько было?");
    type(7);
    click($('.wq-signs [data-sign="−"]'));
    expect($(".wq-bub").textContent).toBe("Сколько осталось?");
    type(4);
    expect($(".wq-bub").textContent).toBe("Сколько было?");
    type(7);
    click($('.wq-signs [data-sign="+"]'));
    expect($('.wq-signs [data-sign="−"]').className).toContain("wq-hint");
    click($('.wq-signs [data-sign="−"]'));
    expect($(".wq-bub").textContent).toBe("Сколько осталось?");
    type(4);
    expect($(".wq-bub").textContent).toBe("Сколько улетело?");
    type(3); go();
    expect(cb.onCorrect).toHaveBeenCalledWith("branch", "branch");
  });

  it("«Сколько было?» (уплыли): ? − 2 = 4, then ? = 4 + 2 — the child picks «+»", async () => {
    const cb = await show({ type: "word_problem_start", kind: "start", step: 1, scene: "pond", op: "−", a: 6, b: 2, x: 7, conceptId: "pond", cardId: "pond" });
    expect($(".wq-wp-q").textContent.replace(/\s/g, " ")).toBe("Сколько уток плавало в озере сначала?");
    expect($(".wq-wp-text").textContent.replace(/\s/g, " ")).toContain("В озере плавали несколько уток.");
    expect($(".wq-again")).toBeNull();
    expect([...host.querySelectorAll("[data-what]")].map(b => b.textContent)).toEqual(["было", "уплыло", "осталось"]);
    click($('[data-what="было"]'));
    expect($(".wq-ask")).not.toBeNull(); // «стало больше или меньше?» first
    click($('.wq-pill [data-dir="down"]'));
    expect($('[data-k="sign"]').textContent).toBe("−");
    expect($(".wq-bub").textContent).toBe("Сколько уплыло?");
    type(2);
    expect($(".wq-bub").textContent).toBe("Сколько осталось?");
    type(4); type(4);
    click($('.wq-signs [data-sign="−"]'));
    expect($('.wq-signs [data-sign="+"]').className).toContain("wq-hint");
    click($('.wq-signs [data-sign="+"]'));
    type(2);
    expect($(".wq-bub").textContent).toBe("Сколько было?");
    type(6); go();
    expect(cb.onCorrect).toHaveBeenCalledWith("pond", "pond");
    expect($(".wq-ans").textContent.replace(/\s/g, " ")).toContain("6 уток.");
  });

  it("the picture never shows the unknown before the answer", async () => {
    // «как изменилось», Дима дал: his mat is empty before, the 3 stickers appear as they fly
    await show({ type: "word_problem_delta", kind: "delta", step: 1, scene: "stickers", op: "+", a: 1, b: 3, x: 6, conceptId: "stickers", cardId: "stickers" });
    const hidden = [...host.querySelectorAll(".wq-it")].filter(g => g.dataset.b.split(",")[2] === "0");
    expect(hidden).toHaveLength(3);
    // «сколько было», уплыли: the outlines of what left show only with the numbers after a wrong answer
    await show({ type: "word_problem_start", kind: "start", step: 1, scene: "pond", op: "−", a: 6, b: 2, x: 7, conceptId: "pond", cardId: "pond" });
    expect(host.querySelectorAll(".wq-gh")).toHaveLength(2);
    expect(host.querySelectorAll(".wq-gh.wq-ghc")).toHaveLength(2);
  });

  it("«Сколько всего?»: two groups, the sign stands by itself on step 1, the sum is the answer", async () => {
    const cb = await show({ type: "word_problem_total", kind: "total", step: 1, scene: "stickers", op: "+", a: 3, b: 4, x: 6, conceptId: "stickers", cardId: "stickers" });
    expect($(".wq-wp-q").textContent.replace(/\s/g, " ")).toBe("Сколько всего наклеек у Иры и Димы?");
    expect($('[data-k="sign"]').textContent).toBe("+");
    expect($(".wq-ask")).toBeNull();
    expect($(".wq-bub").textContent).toBe("Сколько у Иры?");
    type(3);
    expect($(".wq-bub").textContent).toBe("Сколько у Димы?");
    type(4);
    expect($(".wq-bub").textContent).toBe("Сколько всего?");
    type(7); go();
    expect(cb.onCorrect).toHaveBeenCalledTimes(1);
    expect($(".wq-ans").textContent.replace(/\s/g, " ")).toContain("7 наклеек.");
  });

  it("«Сколько всего?» from step 2: the child sets the sign", async () => {
    await show({ type: "word_problem_total", kind: "total", step: 3, scene: "branch", op: "+", a: 2, b: 3, x: 6, conceptId: "branch", cardId: "branch" });
    expect($('[data-k="sign"]').textContent).toBe("");
    type(2);
    expect($(".wq-bub").textContent).toBe("Какой знак?");
    click($('[data-sign="−"]'));
    expect($('[data-sign="+"]').className).toContain("wq-hint");
    click($('[data-sign="+"]'));
    expect($(".wq-bub").textContent).toBe("Сколько на нижней ветке?");
  });
});
