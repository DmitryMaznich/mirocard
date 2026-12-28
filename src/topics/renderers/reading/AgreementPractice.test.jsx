import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import AgreementPractice from "./AgreementPractice";
import { createSessionState, handleAnswer, handleAdvance } from "@/features/session/sessionEngine";

vi.mock("@/shared/hooks/useTopicFile", () => ({ loadTopicFileUrl: async () => "blob:test" }));

it("credits the fifth answer only after playback, never on a failed clip or replay, then loops", async () => {
  const host = document.createElement("div");
  const root = createRoot(host);
  const task = { type: "story_forms", options: ["мяч", "мяча", "мячу", "мячом"],
    card: { id: "ball", skill: "case_agreement", word: "myach", sentence: "У Ивана один {blank}.",
      answer: "мяч", question: "что?", audio: "audio/ball.mp3" } };
  let session = createSessionState([task], { type: "story_forms", evaluation: "auto", loop: true },
    "kid", "reading_short_stories", "2.1.0", []);
  session.streakCount = 4;
  let clip;
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("Audio", class {
    constructor() { clip = this; }
    play() { return Promise.resolve(); }
    pause() {}
  });
  vi.stubGlobal("URL", { revokeObjectURL: vi.fn() });
  function render() {
    root.render(<AgreementPractice task={task} sessionStatus={session.status}
      onCorrect={() => { session = handleAnswer(session, true, "ball", "ball"); render(); }}
      onAdvance={() => { session = handleAdvance(session); }} />);
  }
  const next = () => host.querySelector(".ap-next");
  const replay = () => host.querySelector(".ap-actions button");
  try {
    await act(async () => render());
    await act(async () => [...host.querySelectorAll(".ap-choices button")].find(b => b.textContent === "мяч").click());
    expect(next().disabled).toBe(true);
    expect(session.rewardEarnedCount).toBe(0);
    await act(async () => clip.onerror());
    expect(next().disabled).toBe(true);
    await act(async () => replay().click());
    expect(session.rewardEarnedCount).toBe(0);
    await act(async () => clip.onended());
    expect(session.rewardEarnedCount).toBe(1);
    expect(next().disabled).toBe(false);
    await act(async () => replay().click());
    expect(next().disabled).toBe(true);
    await act(async () => clip.onended());
    expect(session.correctCount).toBe(1);
    await act(async () => next().click());
    expect(session.status).toBe("task_active");
    expect(session.taskIndex).toBe(0);
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  }
});
