import { describe, expect, it } from "vitest";
import {
  createActiveSessionSnapshot,
  normalizeActiveSessionSnapshot,
  restoreActiveSessionState,
  canResumeActiveSession,
  sessionSettingsChanged,
} from "./activeSession";

describe("activeSession helpers", () => {
  it("normalizes a valid snapshot", () => {
    const snapshot = normalizeActiveSessionSnapshot({
      context: { studentId: "s1", topicId: "t1", modeId: "m1" },
      sessionState: { status: "task_active", topicVersion: "1.0.0" },
    });

    expect(snapshot).toEqual({
      schemaVersion: 1,
      updatedAt: null,
      context: { studentId: "s1", topicId: "t1", textId: null, modeId: "m1" },
      sessionState: { status: "task_active", topicVersion: "1.0.0" },
    });
  });

  it("rejects completed sessions", () => {
    const snapshot = normalizeActiveSessionSnapshot({
      context: { studentId: "s1", topicId: "t1", modeId: "m1" },
      sessionState: { status: "completed", topicVersion: "1.0.0" },
    });

    expect(snapshot).toBeNull();
  });

  it("restores only when context and topic version still match", () => {
    const savedState = { status: "task_active", topicVersion: "1.0.0", taskIndex: 2 };
    const snapshot = createActiveSessionSnapshot(
      { studentId: "s1", topicId: "t1", textId: null, modeId: "m1" },
      savedState,
    );

    expect(restoreActiveSessionState(snapshot, {
      studentId: "s1",
      topicId: "t1",
      textId: null,
      modeId: "m1",
      topicVersion: "1.0.0",
    })).toEqual(savedState);

    expect(restoreActiveSessionState(snapshot, {
      studentId: "s1",
      topicId: "t1",
      textId: null,
      modeId: "m1",
      topicVersion: "2.0.0",
    })).toBeNull();
  });

  it("carries a changed «Строгий подсчёт» and loss rule into the running lesson, stars kept", () => {
    const savedState = { status: "task_active", topicVersion: "1.0.0", taskIndex: 3, streakCount: 2,
      strictStars: true, rewardPolicy: { version: 2, lossMode: "one" } };
    const snapshot = createActiveSessionSnapshot({ studentId: "s1", topicId: "symmetry_draw", textId: null, modeId: "graphic_dictation" }, savedState);
    const restored = restoreActiveSessionState(snapshot, {
      studentId: "s1", topicId: "symmetry_draw", textId: null, modeId: "graphic_dictation", topicVersion: "1.0.0",
      strictStars: false, rewardPolicy: { version: 2, lossMode: "all" },
    });
    expect(restored).toMatchObject({ taskIndex: 3, streakCount: 2, strictStars: false, rewardPolicy: { version: 2, lossMode: "all" } });
  });

  it("does not take «Строгий подсчёт» in the lesson's conditions for a changed task setting", () => {
    const conditions = (strictStars, rewardLossMode) => ({ params: { figureDifficulty: "first", strictStars, rewardPolicyVersion: 2, rewardLossMode } });
    const savedState = { status: "task_active", topicVersion: "1.0.0", taskIndex: 3, streakCount: 2, strictStars: true,
      rewardPolicy: { version: 2, lossMode: "one" }, statistics: { conditions: conditions(true, "one") } };
    const context = { studentId: "s1", topicId: "symmetry_draw", textId: null, modeId: "graphic_dictation", topicVersion: "1.0.0" };
    const snapshot = createActiveSessionSnapshot(context, savedState);
    const restored = restoreActiveSessionState(snapshot, { ...context, strictStars: false, params: conditions(false, "all").params });
    expect(restored).toMatchObject({ streakCount: 2, strictStars: false, statistics: { conditions: conditions(false, "all") } });
    // a real task setting still starts the lesson over
    expect(restoreActiveSessionState(snapshot, { ...context, params: { ...conditions(true, "one").params, figureDifficulty: "all" } })).toBeNull();
  });

  it("keeps a saved grid lesson on an explicitly compatible additive deck upgrade", () => {
    const context = {
      studentId: "s1", topicId: "symmetry_draw", modeId: "repeat_draw",
      topicVersion: "1.13.0", compatibleTopicVersions: ["1.12.20"],
    };
    const original = { status: "task_active", topicVersion: "1.12.20", taskIndex: 3, correctCount: 4 };
    const snapshot = createActiveSessionSnapshot(context, original);
    expect(restoreActiveSessionState(snapshot, context)).toEqual({ ...original, topicVersion: "1.13.0" });
    expect(snapshot.sessionState.topicVersion).toBe("1.12.20");
    expect(restoreActiveSessionState(snapshot, { ...context, compatibleTopicVersions: ["1.12.19"] })).toBeNull();
    expect(restoreActiveSessionState(snapshot, { ...context, modeId: "graphic_matrix" })).toBeNull();
  });

  it("starts a fresh deck when the selected concepts changed", () => {
    const savedState = {
      status: "task_active",
      topicVersion: "1.0.0",
      conceptIds: ["yachta"],
      tasks: [{ id: "yachta-task" }],
    };
    const snapshot = createActiveSessionSnapshot(
      { studentId: "s1", topicId: "symmetry_draw", modeId: "symmetry_draw" },
      savedState,
    );
    const context = {
      studentId: "s1",
      topicId: "symmetry_draw",
      textId: null,
      modeId: "symmetry_draw",
      topicVersion: "1.0.0",
    };

    expect(restoreActiveSessionState(snapshot, { ...context, conceptIds: ["yachta"] })).toEqual(savedState);
    expect(restoreActiveSessionState(snapshot, { ...context, conceptIds: ["symmetry_house", "yachta"] })).toBeNull();
  });

  it("starts a fresh session when the settings it was built with changed", () => {
    const savedState = {
      status: "task_active",
      topicVersion: "1.4.0",
      tasks: [{ type: "person_match" }],
      statistics: { conditions: { params: { sample: "same", fieldSize: 2 } } },
    };
    const context = { studentId: "s1", topicId: "my_people", textId: null, modeId: "match_same", topicVersion: "1.4.0" };
    const snapshot = { context, sessionState: savedState };

    expect(restoreActiveSessionState(snapshot, { ...context, params: { fieldSize: 2, sample: "same" } })).toEqual(savedState);
    expect(restoreActiveSessionState(snapshot, { ...context, params: { sample: "other", fieldSize: 2 } })).toBeNull();
    expect(restoreActiveSessionState(snapshot, { ...context, params: { sample: "same", fieldSize: 2, voice: false } })).toBeNull();
    // A snapshot from before the settings were recorded still resumes.
    const legacy = { context, sessionState: { ...savedState, statistics: {} } };
    expect(restoreActiveSessionState(legacy, { ...context, params: { sample: "other" } })).toEqual(legacy.sessionState);
  });
});

describe("canResumeActiveSession", () => {
  const topicRecords = [
    { meta: { id: "reading_topic" }, texts: [{ id: "recipe_a" }, { id: "recipe_b" }] },
    { meta: { id: "flashcards_topic" } },
  ];

  it("is false when there is no session state at all", () => {
    expect(canResumeActiveSession(null, topicRecords)).toBe(false);
    expect(canResumeActiveSession({ context: { topicId: "reading_topic" } }, topicRecords)).toBe(false);
  });

  it("is true when the topic and text both still exist", () => {
    const snapshot = createActiveSessionSnapshot(
      { studentId: "s1", topicId: "reading_topic", textId: "recipe_a", modeId: "read_text" },
      { status: "task_active", topicVersion: "1.0.0" },
    );
    expect(canResumeActiveSession(snapshot, topicRecords)).toBe(true);
  });

  it("is false for recipe cooking (follow_instruction) even when topic and text exist", () => {
    const snapshot = createActiveSessionSnapshot(
      { studentId: "s1", topicId: "reading_topic", textId: "recipe_a", modeId: "follow_instruction" },
      { status: "task_active", topicVersion: "1.0.0" },
    );
    expect(canResumeActiveSession(snapshot, topicRecords)).toBe(false);
  });

  it("is true for a non-reading topic with no textId to check", () => {
    const snapshot = createActiveSessionSnapshot(
      { studentId: "s1", topicId: "flashcards_topic", modeId: "flashcards" },
      { status: "task_active", topicVersion: "1.0.0" },
    );
    expect(canResumeActiveSession(snapshot, topicRecords)).toBe(true);
  });

  it("is false when the topic no longer exists in topicRecords", () => {
    const snapshot = createActiveSessionSnapshot(
      { studentId: "s1", topicId: "deleted_topic", textId: "recipe_a", modeId: "read_text" },
      { status: "task_active", topicVersion: "1.0.0" },
    );
    expect(canResumeActiveSession(snapshot, topicRecords)).toBe(false);
  });

  it("is false when the topic exists but the text no longer does (the bug's actual symptom)", () => {
    const snapshot = createActiveSessionSnapshot(
      { studentId: "s1", topicId: "reading_topic", textId: "recipe_deleted", modeId: "read_text" },
      { status: "task_active", topicVersion: "1.0.0" },
    );
    expect(canResumeActiveSession(snapshot, topicRecords)).toBe(false);
  });
});

describe("sessionSettingsChanged", () => {
  // Mid-session, opening Настройки and hitting «Начать занятие» must only skip the
  // resume-snapshot (and regenerate tasks) when the parent actually changed something —
  // otherwise navigating to Настройки and back with no edits would lose progress.
  const baseline = {
    params: { operation: "add", carryMode: "none", digits: 2 },
    videoRewardEnabled: true,
    answersPerStar: 1,
    strictStars: false,
  };

  it("is false when nothing changed", () => {
    const current = { ...baseline, params: { ...baseline.params } };
    expect(sessionSettingsChanged(current, baseline)).toBe(false);
  });

  it("is true when a mode param changed", () => {
    const current = { ...baseline, params: { ...baseline.params, digits: 3 } };
    expect(sessionSettingsChanged(current, baseline)).toBe(true);
  });

  it("is true when a mode param was added or removed", () => {
    const current = { ...baseline, params: { operation: "add", carryMode: "none" } };
    expect(sessionSettingsChanged(current, baseline)).toBe(true);
  });

  // «Строгий подсчёт» changes no task: the running lesson keeps its stars and takes the new
  // rule (restoreActiveSessionState). It used to start the lesson over, stars gone.
  it("is false when only strictStars or the loss rule changed", () => {
    expect(sessionSettingsChanged({ ...baseline, strictStars: true }, baseline)).toBe(false);
    expect(sessionSettingsChanged({ ...baseline, rewardLossMode: "all" }, { ...baseline, rewardLossMode: "one" })).toBe(false);
  });

  it("is true when answersPerStar changed", () => {
    const current = { ...baseline, answersPerStar: 2 };
    expect(sessionSettingsChanged(current, baseline)).toBe(true);
  });

  it("is true when videoRewardEnabled changed", () => {
    const current = { ...baseline, videoRewardEnabled: false };
    expect(sessionSettingsChanged(current, baseline)).toBe(true);
  });

  it("is true when either side is missing", () => {
    expect(sessionSettingsChanged(null, baseline)).toBe(true);
    expect(sessionSettingsChanged(baseline, null)).toBe(true);
  });
});
