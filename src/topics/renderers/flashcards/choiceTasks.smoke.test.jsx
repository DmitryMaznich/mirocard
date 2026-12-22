import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect, afterEach, vi } from "vitest";
import FlashcardsRenderer from "./index.jsx";

// The two choice screens of verbs_v2 (docs/verbs-choice-modes.md): buttons in
// spoken order, НЕТ left / ДА right, and errorless — a miss fades the wrong
// button and the child then taps the right one (an assisted answer).

const card = { id: "eats_1", conceptId: "eats", label: "ест", image: "media/eats_1.webp" };
const pairTask = {
  type: "choose_word_pair", conceptId: "eats", card, targetIndex: 1,
  options: [{ conceptId: "sleeps", label: "спит", isTarget: false }, { conceptId: "eats", label: "ест", isTarget: true }],
  question: "Спит или ест?", promptAudio: null, yesText: "Да, ест!", wordText: "Ест.",
};
const yesNoTask = {
  type: "yes_no_choice", conceptId: "eats", card, isLabelCorrect: false,
  question: "Пьёт?", promptAudio: null, answerText: "Нет, не пьёт. Ест.", answerAudio: null,
};

describe("verbs_v2 choice screens", () => {
  let container = null;
  let root = null;
  afterEach(() => {
    if (root) act(() => root.unmount());
    container?.remove();
    root = null; container = null;
    vi.useRealTimers();
  });

  function mount(task, handlers) {
    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root.render(
      <FlashcardsRenderer task={task} mode={{ type: task.type, evaluation: "auto" }} soundEnabled={false}
        onIncorrect={() => {}} {...handlers} />,
    ));
    return [...container.querySelectorAll(".ch-btn")];
  }

  it("pair: buttons in spoken order; a miss fades it, the right tap is assisted", () => {
    vi.useFakeTimers();
    const onCorrect = vi.fn();
    const onStreakReset = vi.fn();
    const buttons = mount(pairTask, { onCorrect, onStreakReset });
    expect(buttons.map((b) => b.textContent)).toEqual(["спит", "ест"]);
    act(() => buttons[0].click());
    expect(onStreakReset).toHaveBeenCalledOnce();
    expect(buttons[0].className).toContain("ch-btn--faded");
    expect(buttons[1].className).toContain("ch-btn--hint");
    act(() => buttons[1].click());
    act(() => vi.runAllTimers());
    expect(onCorrect).toHaveBeenCalledWith("eats", "eats_1", { assisted: true });
  });

  it("yes/no: НЕТ left, ДА right; right «нет» answers at once", () => {
    vi.useFakeTimers();
    const onCorrect = vi.fn();
    const buttons = mount(yesNoTask, { onCorrect, onStreakReset: () => {} });
    expect(buttons.map((b) => b.textContent)).toEqual(["НЕТ", "ДА"]);
    act(() => buttons[0].click());
    expect(container.textContent).toContain("Нет, не пьёт. Ест.");
    act(() => vi.runAllTimers());
    expect(onCorrect).toHaveBeenCalledWith("eats", "eats_1");
  });
});

describe("verbs_v2 choice screens — voice", () => {
  it("a recorded phrase cut short is not said again by the browser", async () => {
    const speak = vi.fn();
    window.speechSynthesis = { speak, cancel: () => {}, getVoices: () => [] };
    const playTopicFiles = vi.fn(async () => false); // interrupted
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    await act(async () => root.render(
      <FlashcardsRenderer task={{ ...pairTask, promptAudio: ["audio/orh_sleeps.mp3", "audio/ort_eats.mp3"] }}
        mode={{ type: "choose_word_pair", evaluation: "auto" }} topicId="verbs_v2" soundEnabled
        playTopicFiles={playTopicFiles} onCorrect={() => {}} onStreakReset={() => {}} onIncorrect={() => {}} />,
    ));
    expect(playTopicFiles).toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
    act(() => root.unmount());
    container.remove();
  });
});
