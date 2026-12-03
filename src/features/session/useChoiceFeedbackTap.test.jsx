import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useChoiceFeedbackTap } from "./useChoiceFeedbackTap";

describe("choice-card feedback tap", () => {
  let container;
  let root;
  let advance;
  let answer;
  let replay;

  beforeEach(() => {
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    advance = vi.fn(event => event.stopPropagation());
    answer = vi.fn();
    replay = vi.fn();
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function Board({ cardKey, feedback }) {
    const handlers = useChoiceFeedbackTap({ cardKey, feedback, advance });
    return <div {...handlers}>
      <button type="button" onClick={answer}>{cardKey}</button>
      <button type="button" className="session-audio-icon-button" onClick={replay}>Replay</button>
    </div>;
  }

  function show(cardKey, feedback = false) {
    act(() => root.render(<Board cardKey={cardKey} feedback={feedback} />));
  }

  function pointer(type, clientX = 25) {
    act(() => container.querySelector("button").dispatchEvent(new PointerEvent(type, {
      bubbles: true, cancelable: true, pointerId: 1, pointerType: "touch", isPrimary: true, clientX,
    })));
  }

  function click(selector = "button") {
    act(() => container.querySelector(selector).dispatchEvent(new MouseEvent("click", {
      bubbles: true, cancelable: true, detail: 1,
    })));
  }

  it("uses a click during feedback only to advance and leaves replay available", () => {
    show("first", true);
    click(".session-audio-icon-button");
    expect(replay).toHaveBeenCalledOnce();
    expect(advance).not.toHaveBeenCalled();
    click();
    expect(advance).toHaveBeenCalledOnce();
    expect(answer).not.toHaveBeenCalled();
  });

  it("swallows a compatibility click after touch advance and accepts the next physical tap", () => {
    show("first", true);
    pointer("pointerdown");
    pointer("pointerup");
    expect(advance).toHaveBeenCalledOnce();

    show("second");
    click();
    expect(answer).not.toHaveBeenCalled();

    pointer("pointerdown");
    pointer("pointerup");
    click();
    expect(answer).toHaveBeenCalledOnce();
    expect(advance).toHaveBeenCalledOnce();
  });

  it("ignores a touch that spanned a card change or moved more than a tap", () => {
    show("first");
    pointer("pointerdown");
    show("second");
    pointer("pointerup");
    click();

    show("second", true);
    pointer("pointerdown");
    pointer("pointerup", 60);
    click();

    expect(answer).not.toHaveBeenCalled();
    expect(advance).not.toHaveBeenCalled();
  });
});
