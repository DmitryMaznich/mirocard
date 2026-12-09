import { useState, useCallback, useEffect, useRef } from "react";
import { getDb, topics } from "@/core/db";

const FEEDBACK_SOURCES = {
  correct: "/sounds/correct.wav",
  incorrect: "/sounds/incorrect.wav",
};

function createAudio(src) {
  const audio = new Audio(src);
  audio.preload = "auto";
  audio.playsInline = true;
  audio.load();
  return audio;
}

const FADE_OUT_MS = 180;

function fadeOutAndPause(audio) {
  const startVolume = audio.volume;
  const stopNow = () => { audio.pause(); audio.volume = startVolume; };
  if (audio.paused || audio.ended) return stopNow();
  audio.volume = startVolume / 2;
  if (Math.abs(audio.volume - startVolume / 2) > 0.01) return stopNow();
  const startedAt = performance.now();
  const step = (now) => {
    const left = 1 - (now - startedAt) / FADE_OUT_MS;
    if (left <= 0 || audio.paused) return stopNow();
    audio.volume = startVolume * left;
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function useAudio(initiallyEnabled = true) {
  const [soundEnabled, setSoundEnabled] = useState(initiallyEnabled);
  const [isTopicAudioPlaying, setIsTopicAudioPlaying] = useState(false);
  const currentRef = useRef(null);
  const currentCleanupRef = useRef(null);
  const genRef     = useRef(0);
  const feedbackRef = useRef(null);
  const unlockedRef = useRef(false);

  const getFeedbackAudio = useCallback((kind) => {
    if (!feedbackRef.current) {
      feedbackRef.current = {
        correct: createAudio(FEEDBACK_SOURCES.correct),
        incorrect: createAudio(FEEDBACK_SOURCES.incorrect),
      };
    }
    return feedbackRef.current[kind];
  }, []);

  const unlockFeedbackAudio = useCallback((enableNow) => {
    if (unlockedRef.current || (!soundEnabled && enableNow !== true)) return;
    unlockedRef.current = true;

    for (const kind of Object.keys(FEEDBACK_SOURCES)) {
      const audio = getFeedbackAudio(kind);
      const previousMuted = audio.muted;
      audio.muted = true;
      audio.currentTime = 0;
      audio.play()
        .then(() => {
          if (currentRef.current === audio) return;
          audio.pause();
          audio.currentTime = 0;
          audio.muted = previousMuted;
        })
        .catch(() => {
          if (currentRef.current !== audio) audio.muted = previousMuted;
          unlockedRef.current = false;
        });
    }
  }, [getFeedbackAudio, soundEnabled]);

  useEffect(() => {
    if (!soundEnabled) return;
    getFeedbackAudio("correct");
    getFeedbackAudio("incorrect");
  }, [getFeedbackAudio, soundEnabled]);

  useEffect(() => {
    if (!soundEnabled) return undefined;

    const options = { passive: true, capture: true };
    document.addEventListener("pointerdown", unlockFeedbackAudio, options);
    document.addEventListener("touchstart", unlockFeedbackAudio, options);
    document.addEventListener("click", unlockFeedbackAudio, options);

    return () => {
      document.removeEventListener("pointerdown", unlockFeedbackAudio, options);
      document.removeEventListener("touchstart", unlockFeedbackAudio, options);
      document.removeEventListener("click", unlockFeedbackAudio, options);
    };
  }, [soundEnabled, unlockFeedbackAudio]);

  // `fade`: the next recording starts at once, the one still speaking dies away (~180 ms) instead of
  // being cut mid-word — a graphic dictation moves on as soon as the child draws the line, often
  // before the command ends (owner, 2026-12-09). Where a page cannot set the volume (iPhone/iPad
  // Safari) it stops at once, as before: no overlap at full volume.
  const stop = useCallback((options = {}) => {
    genRef.current++;
    if (currentRef.current) {
      if (options.fade) fadeOutAndPause(currentRef.current);
      else currentRef.current.pause();
      currentRef.current = null;
    }
    currentCleanupRef.current?.();
    currentCleanupRef.current = null;
    setIsTopicAudioPlaying(false);
  }, []);

  const playFeedback = useCallback((kind) => {
    if (!soundEnabled) return;
    stop();
    try {
      unlockFeedbackAudio();
      const audio = getFeedbackAudio(kind === "correct" ? "correct" : "incorrect");
      audio.pause();
      audio.muted = false;
      audio.currentTime = 0;
      currentRef.current = audio;
      audio.play().catch(() => {});
    } catch {
      // Feedback sounds are optional; the visual confirmation remains primary.
    }
  }, [getFeedbackAudio, soundEnabled, stop, unlockFeedbackAudio]);

  // A coordinate can be assembled from a letter recording and a number
  // recording. Loading the whole short sequence before it starts means a
  // missing component cannot leave the child with a half-spoken command.
  const playTopicFiles = useCallback(async (topicId, filePaths) => {
    const paths = (Array.isArray(filePaths) ? filePaths : [filePaths]).filter(Boolean);
    if (!soundEnabled || !topicId || !paths.length) return false;
    stop({ fade: true });
    const myGen = genRef.current;
    try {
      const db = await getDb();
      if (genRef.current !== myGen) return false;
      const blobs = [];
      for (const path of paths) {
        const blob = await topics.getFile(db, topicId, path);
        if (genRef.current !== myGen) return false;
        if (!blob) return false;
        blobs.push(blob);
      }

      for (let index = 0; index < blobs.length; index += 1) {
        if (genRef.current !== myGen) return false;
        const blob = blobs[index];
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.playsInline = true;
        currentRef.current = audio;

        const completed = await new Promise((resolve) => {
          let settled = false;
          let cancelCurrent = null;
          const finish = (played) => {
            if (settled) return;
            settled = true;
            audio.onended = null;
            audio.onerror = null;
            URL.revokeObjectURL(url);
            if (currentRef.current === audio) currentRef.current = null;
            if (currentCleanupRef.current === cancelCurrent) currentCleanupRef.current = null;
            resolve(played);
          };
          cancelCurrent = () => finish(false);
          currentCleanupRef.current = cancelCurrent;
          audio.onended = () => finish(true);
          audio.onerror = () => finish(false);
          audio.play()
            .then(() => {
              if (genRef.current === myGen && currentRef.current === audio) setIsTopicAudioPlaying(true);
            })
            .catch(() => finish(false));
        });
        if (!completed || genRef.current !== myGen) return false;
        if (index + 1 < blobs.length) await new Promise((resolve) => window.setTimeout(resolve, 120));
      }
      return true;
    } catch {
      // Topic audio is best-effort because browsers can still reject playback.
      return false;
    } finally {
      if (genRef.current === myGen) {
        currentRef.current = null;
        currentCleanupRef.current = null;
        setIsTopicAudioPlaying(false);
      }
    }
  }, [soundEnabled, stop]);

  const playTopicFile = useCallback(
    (topicId, filePath) => playTopicFiles(topicId, [filePath]),
    [playTopicFiles],
  );

  const toggleSound = useCallback(() => {
    if (soundEnabled) stop();
    else {
      unlockedRef.current = false;
      unlockFeedbackAudio(true);
    }
    setSoundEnabled(!soundEnabled);
  }, [soundEnabled, stop, unlockFeedbackAudio]);

  const isAudioPlaying = useCallback(() => {
    const a = currentRef.current;
    return Boolean(a && !a.paused && !a.ended);
  }, []);

  return { soundEnabled, toggleSound, stopTopicAudio: stop, playFeedback, playTopicFile, playTopicFiles, isAudioPlaying, isTopicAudioPlaying };
}
