import { useCallback, useEffect, useRef, useState } from "react";
import { playClip, unlockDictationAudio } from "./dictationAudioEngine";

// The dictation's player in `propis2`: clips back to back, a pause after each, a clip that fails still advances. What the screen needs:
// - `waiting`: a clip is asked for but does not sound yet (loading) -- still the «listen» phase, but nothing pulses;
// - `speaking`: true only while a clip really sounds (from the sound's start, dictationAudioEngine.js), so the animation never runs in
//   silence; false in the pause after it -- that pause is the time to write;
// - `failed`: the last play stopped on a clip that gave no sound (a repeat after it is free);
// - `clip`: the index of the clip that sounds or was last heard.
// (Since 2026-10-29 an own copy of `propis/useDictationPlayer.js`; since 2026-12-17 on the Web Audio engine, see there why.)
export function useDictationVoice() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [clip, setClip] = useState(-1);
  const [failed, setFailed] = useState(false); // the last play stopped because a clip gave no sound
  const stopClipRef = useRef(null);
  const timeoutRef = useRef(null);
  const tokenRef = useRef(0);

  const stop = useCallback(() => {
    tokenRef.current += 1;
    clearTimeout(timeoutRef.current);
    stopClipRef.current?.();
    stopClipRef.current = null;
    setIsPlaying(false);
    setWaiting(false);
    setSpeaking(false);
  }, []);

  useEffect(() => stop, [stop]);

  const play = useCallback((items) => {
    stop();
    setFailed(false);
    unlockDictationAudio(); // a tap's play (repeat, «по слогам», «Дальше») unlocks the sound on browsers that need a gesture
    setClip(-1);
    if (!items?.length) return;
    const myToken = tokenRef.current;
    setIsPlaying(true);

    function playAt(index) {
      if (tokenRef.current !== myToken) return;
      if (index >= items.length) {
        setIsPlaying(false);
        return;
      }
      const { url, pauseAfterMs = 0 } = items[index];
      setClip(index);
      setWaiting(true);
      const next = () => {
        if (tokenRef.current !== myToken) return;
        stopClipRef.current = null;
        setWaiting(false);
        setSpeaking(false);
        timeoutRef.current = setTimeout(() => playAt(index + 1), pauseAfterMs);
      };
      stopClipRef.current = playClip(url, {
        onStart: () => {
          if (tokenRef.current !== myToken) return;
          setWaiting(false);
          setSpeaking(true);
        },
        onEnd: next,
        // no sound: the rest of the item stops too (a comma after a word that never sounded means nothing); the screen is free again
        onFail: () => {
          if (tokenRef.current !== myToken) return;
          stopClipRef.current = null;
          setWaiting(false);
          setSpeaking(false);
          setIsPlaying(false);
          setFailed(true);
        },
      });
    }

    playAt(0);
  }, [stop]);

  return { isPlaying, waiting, speaking, failed, clip, play, stop };
}
