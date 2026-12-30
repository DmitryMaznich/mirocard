import { describe, it, expect } from "vitest";
import { endVideoAvailable } from "./endVideo";
import { computeSessionRecord, createSessionState, handleAdvance, handleInstantCorrect, withWork } from "./sessionEngine";
import { sessionEndsOnItsOwn } from "@/shared/utils/topicUtils";

const student = { id: "s", rewardVideos: [{ id: "v" }] };
const done = { paramsSnapshot: { videoAtEnd: true }, completionReason: "series_completed", reward: { videoEnabled: true } };

describe("«Видео в конце занятия»", () => {
  it("offers the video for a session gone through to the end", () => {
    expect(endVideoAvailable(done, student)).toBe(true);
  });
  it("not when stopped early, switched off, rewards off, or the student has no videos", () => {
    expect(endVideoAvailable({ ...done, completionReason: "manual" }, student)).toBe(false);
    expect(endVideoAvailable({ ...done, paramsSnapshot: {} }, student)).toBe(false);
    expect(endVideoAvailable({ ...done, reward: { videoEnabled: false } }, student)).toBe(false);
    expect(endVideoAvailable(done, { id: "s", rewardVideos: [] })).toBe(false);
  });
  it("not when letters of «Пишу на экране» were skipped with «›»", () => {
    const mode = { id: "screen_write", type: "screen_write", evaluation: "instant", finite: true };
    const start = () => createSessionState([{ type: "pl_screen_write" }, { type: "pl_screen_write" }], mode, "s", "print_letters", "1", []);
    const work = { kind: "print_letter", letter: "Г", strokes: [] };
    const video = (state) => endVideoAvailable({ ...computeSessionRecord(state, "s", "print_letters", "1"), paramsSnapshot: { videoAtEnd: true } }, student);
    expect(video(handleAdvance(handleAdvance(start())))).toBe(false);
    expect(video(handleAdvance(handleInstantCorrect(withWork(start(), work))))).toBe(false);
    expect(video(handleInstantCorrect(withWork(handleInstantCorrect(withWork(start(), work)), work)))).toBe(true);
  });
  it("is offered only for modes that end on their own", () => {
    expect(sessionEndsOnItsOwn({ evaluation: "instant" }, "x")).toBe(false);
    expect(sessionEndsOnItsOwn({ evaluation: "instant", finite: true }, "x")).toBe(true);
    expect(sessionEndsOnItsOwn({ evaluation: "instant" }, "flashcards")).toBe(true);
    expect(sessionEndsOnItsOwn({ evaluation: "adult" }, "x")).toBe(true);
    expect(sessionEndsOnItsOwn({ evaluation: "adult", loop: true }, "x")).toBe(false);
  });
});
