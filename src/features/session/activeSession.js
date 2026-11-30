import { kv } from "@/core/db";
import { effectiveRewardSettings } from "../../../shared/reward-policy.mjs";
import { GRAPHIC_MATRIX_MODE } from "./graphicMatrix/model.js";

export const ACTIVE_SESSION_KEY = "activeSession";
export const ACTIVE_SESSION_SCHEMA_VERSION = 1;

export function normalizeActiveSessionSnapshot(raw) {
  if (!raw || typeof raw !== "object") return null;

  const sessionState = raw.sessionState;
  const context = raw.context;

  if (!sessionState || typeof sessionState !== "object") return null;
  if (!context || typeof context !== "object") return null;
  if (!context.studentId || !context.topicId || !context.modeId) return null;
  if (sessionState.status === "completed") return null;
  if (Array.isArray(sessionState.tasks) && sessionState.tasks.length === 0) return null;

  return {
    schemaVersion: Number(raw.schemaVersion) || ACTIVE_SESSION_SCHEMA_VERSION,
    updatedAt: raw.updatedAt ?? null,
    context: {
      studentId: context.studentId,
      topicId: context.topicId,
      textId: context.textId ?? null,
      modeId: context.modeId,
    },
    sessionState,
  };
}

export function createActiveSessionSnapshot(context, sessionState) {
  return normalizeActiveSessionSnapshot({
    schemaVersion: ACTIVE_SESSION_SCHEMA_VERSION,
    updatedAt: new Date().toISOString(),
    context,
    sessionState,
  });
}

export function restoreActiveSessionState(snapshot, context) {
  const normalized = normalizeActiveSessionSnapshot(snapshot);
  if (!normalized) return null;

  if (normalized.context.studentId !== context.studentId) return null;
  if (normalized.context.topicId !== context.topicId) return null;
  if ((normalized.context.textId ?? null) !== (context.textId ?? null)) return null;
  if (normalized.context.modeId !== context.modeId) return null;
  const savedVersion = normalized.sessionState.topicVersion;
  const versionChanged = savedVersion !== context.topicVersion;
  if (versionChanged && (!Array.isArray(context.compatibleTopicVersions)
      || !context.compatibleTopicVersions.includes(savedVersion))) return null;
  if (Object.hasOwn(context, "rewardPolicy")) {
    const saved = normalized.sessionState.rewardPolicy;
    if ((saved?.version ?? 1) !== (context.rewardPolicy?.version ?? 1)) return null;
    if (saved?.version === 2 && saved.lossMode !== context.rewardPolicy.lossMode) return null;
  }
  if (context.strictStars !== undefined && normalized.sessionState.strictStars !== context.strictStars) return null;
  if (context.rewardSettings && JSON.stringify(effectiveRewardSettings(normalized.sessionState.rewardSettings)) !== JSON.stringify(context.rewardSettings)) return null;
  if (context.languageContext) {
    const saved = normalized.sessionState.languageContext;
    if (!saved || Object.entries(context.languageContext).some(([key, value]) => saved[key] !== value)) return null;
  }
  // A parent can alter a mode's selected concepts without changing the topic
  // version. Never revive an earlier queue in that case: it would make the
  // picker show the new selection while the child still sees the old cards.
  if (Array.isArray(context.conceptIds) && !sameConceptIds(normalized.sessionState.conceptIds, context.conceptIds)) return null;
  // Nor one built with other settings: the tasks were generated from them
  // («Найди лицо» resumed on «Одинаковое фото» while «Другое фото» was
  // chosen). Snapshots from before conditions were recorded still resume.
  const savedParams = normalized.sessionState.statistics?.conditions?.params;
  if (context.params && savedParams && !sameParams(savedParams, context.params)) return null;

  const state = normalized.sessionState;
  if (state.mode?.type === GRAPHIC_MATRIX_MODE && state.answersPerStar > 1) {
    // Keep the stars already displayed when resuming under the new rule.
    return { ...state, topicVersion: context.topicVersion, answersPerStar: 1, streakCount: Math.floor((state.streakCount ?? 0) / state.answersPerStar) };
  }
  return versionChanged ? { ...state, topicVersion: context.topicVersion } : state;
}

function sameParams(saved, expected) {
  const keys = new Set([...Object.keys(saved), ...Object.keys(expected)]);
  return [...keys].every((key) => JSON.stringify(saved[key]) === JSON.stringify(expected[key]));
}

function sameConceptIds(saved, expected) {
  if (!Array.isArray(saved)) return false;
  const normalize = (ids) => [...new Set(ids.filter(Boolean))].sort();
  const left = normalize(saved);
  const right = normalize(expected);
  return left.length === right.length && left.every((id, index) => id === right[index]);
}

// restoreActiveSessionState checks the identity, topic version, and (when a
// caller supplies it) the selected concept set. Settings remain outside that
// snapshot identity, so callers use this helper to decide whether a changed
// setting needs a fresh session.
export function sessionSettingsChanged(current, baseline) {
  if (!current || !baseline) return true;
  if (current.videoRewardEnabled !== baseline.videoRewardEnabled) return true;
  if (current.answersPerStar !== baseline.answersPerStar) return true;
  if (current.strictStars !== baseline.strictStars) return true;
  if (current.rewardLossMode !== baseline.rewardLossMode) return true;

  const currentParams = current.params ?? {};
  const baselineParams = baseline.params ?? {};
  const keys = new Set([...Object.keys(currentParams), ...Object.keys(baselineParams)]);
  for (const key of keys) {
    if (JSON.stringify(currentParams[key]) !== JSON.stringify(baselineParams[key])) return true;
  }
  return false;
}

export async function persistActiveSessionSnapshot(db, snapshot) {
  const normalized = normalizeActiveSessionSnapshot(snapshot);
  if (!normalized) {
    await kv.del(db, ACTIVE_SESSION_KEY);
    return;
  }
  await kv.set(db, ACTIVE_SESSION_KEY, normalized);
}

export async function clearActiveSessionSnapshot(db) {
  await kv.del(db, ACTIVE_SESSION_KEY);
}

// A persisted snapshot can be arbitrarily stale (e.g. the app crashed/
// reloaded before the user picked anything new, leaving whatever topic/text
// was active from an unrelated earlier session). Booting straight into
// "session" for a topic/text that no longer resolves used to silently fall
// back to the first topic and its first text — this checks the snapshot's
// topic and text still exist in the current topicRecords before trusting it.
export function canResumeActiveSession(activeSession, topicRecords) {
  if (!activeSession?.sessionState) return false;
  // Recipe cooking (follow_instruction) must never auto-resume — always
  // started intentionally from the planner, not on any app restart.
  if (activeSession.context?.modeId === "follow_instruction") return false;
  const { topicId, textId } = activeSession.context;
  const record = (topicRecords ?? []).find((r) => r.meta?.id === topicId);
  if (!record) return false;
  if (textId && !(record.texts ?? []).some((t) => t.id === textId)) return false;
  return true;
}
