import { useRewardSettings } from "@/features/rewards/useRewardSettings.js";
import { rewardVideoSeconds } from "../../../shared/reward-policy.mjs";
import { useState, useEffect, useEffectEvent, useRef } from "react";
import { flushSync } from "react-dom";
import { pickStoredRewardVideoId, preloadRewardVideoRotation } from "@/shared/utils/rewardVideoPicker";
import { formatRewardTime } from "@/shared/utils/format";
import { recordRewardVideoView } from "@/core/rewardVideoViews";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";


function blockInteraction(event) {
  if (event.target instanceof Element && event.target.closest(".video-reward-close")) return;
  if (event.cancelable) event.preventDefault();
  event.stopPropagation();
}

export default function RewardVideoModal({
  rewardVideos = [],
  studentId,
  settingsOverride,
  onDismiss,
  onPlaybackStart,
  renderWatch,
  title,
  showSeriesStars = true,
  playAfterPin = false,
  continueLabel,
}) {
  const { t } = useUiTranslation();
  const currentSettings = useRewardSettings(studentId);
  // A promised prize keeps its duration even if a remote device edits the student.
  const [rewardSettings] = useState(() => settingsOverride ?? currentSettings);
  const maxSeconds = rewardVideoSeconds(rewardSettings);
  const [videoBudget, setVideoBudget] = useState(maxSeconds);
  const playbackElapsedRef = useRef(0);
  const [videoId, setVideoId] = useState(null);
  const [needsTap, setNeedsTap] = useState(false);
  const [playerReady, setPlayerReady] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [playbackError, setPlaybackError] = useState(null);
  const iframeRef = useRef(null);
  const playerHostRef = useRef(null);
  const playerRef = useRef(null);
  const watchRequestedRef = useRef(false);
  const expiredRef = useRef(false);
  const viewRecordedRef = useRef(false);

  // Continue the student's cycle from the account copy: a restarted app or a
  // device whose local storage loses writes must not start from a stale state.
  useEffect(() => {
    void preloadRewardVideoRotation(`student:${studentId ?? "unknown"}`);
  }, [studentId]);

  useEffect(() => {
    if (!videoId || !hasStarted || viewRecordedRef.current) return;
    viewRecordedRef.current = true;
    onPlaybackStart?.();
    recordRewardVideoView(studentId, videoId).catch((error) => console.error("Не удалось сохранить показ видео", error));
  }, [videoId, hasStarted, studentId, onPlaybackStart]);

  // Some callers (e.g. column_addition's "Контрольная работа") pass an
  // inline onDismiss that's a new function on every one of their renders.
  // Keeping onDismiss out of the interval effect's deps — reading it via a
  // ref instead — means a caller re-rendering faster than once a second
  // can't keep tearing down and restarting this interval before it ever
  // gets a full 1000ms tick in, which used to leave the countdown frozen
  // and the video playing with no time limit.
  const onDismissRef = useRef(onDismiss);
  useEffect(() => { onDismissRef.current = onDismiss; }, [onDismiss]);

  useEffect(() => {
    let disposed = false;
    let player;
    let started = false;
    let poll;
    let timeout;
    const fail = () => {
      if (disposed) return;
      clearInterval(poll);
      clearTimeout(timeout);
      setIsPlaying(false);
      setPlayerReady(false);
      playerRef.current = null;
      if (!window.YT?.Player) document.getElementById("reward-youtube-api")?.remove();
      setPlaybackError(true);
    };
    function handlePlayerState(event) {
      if (disposed || !watchRequestedRef.current) return;
      const playing = event.data === 1;
      setIsPlaying(playing);
      if (playing) {
        setNeedsTap(false);
        clearTimeout(timeout);
        if (!started) {
          const duration = playerRef.current?.getDuration?.();
          if (Number.isFinite(duration) && duration > 0) {
            const budget = Math.min(maxSeconds, Math.ceil(duration));
            setVideoBudget(budget);
            setSecondsLeft(budget);
          }
        }
        started = true;
        setHasStarted(true);
        setPlaybackError(null);
      }
      if (event.data === 0 && started && !expiredRef.current) {
        expiredRef.current = true;
        onDismissRef.current?.();
      }
    }
    function connect() {
      if (disposed || !window.YT?.Player) return;
      clearInterval(poll);
      player = new window.YT.Player(iframeRef.current, {
        events: {
          onReady: (event) => {
            if (disposed) return;
            clearTimeout(timeout);
            playerRef.current = event.target;
            setPlayerReady(true);
          },
          onStateChange: handlePlayerState,
          onError: fail,
          onAutoplayBlocked: () => {
            if (!disposed && !started && watchRequestedRef.current) setNeedsTap(true);
          },
        },
      });
    }
    // Prepare a silent, idle player before Watch is pressed. Creating it in
    // the click handler defers playback until onReady, losing Safari's gesture.
    const iframe = document.createElement("iframe");
    iframe.src = `https://www.youtube.com/embed/?enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}&autoplay=0&playsinline=1&controls=0&rel=0&fs=0&disablekb=1&iv_load_policy=3`;
    iframe.allow = "accelerometer; autoplay; encrypted-media";
    iframe.title = "Reward video";
    iframe.className = "video-reward-iframe";
    iframe.style.pointerEvents = "auto";
    playerHostRef.current.appendChild(iframe);
    iframeRef.current = iframe;
    poll = setInterval(connect, 100);
    timeout = setTimeout(fail, 15000);
    if (!window.YT?.Player && !document.getElementById("reward-youtube-api")) {
      const script = document.createElement("script");
      script.id = "reward-youtube-api";
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }
    connect();
    return () => {
      disposed = true;
      clearInterval(poll);
      clearTimeout(timeout);
      playerRef.current = null;
      player?.destroy();
      iframe.remove();
      iframeRef.current = null;
    };
  }, [maxSeconds]);

  useEffect(() => {
    if (iframeRef.current) iframeRef.current.style.pointerEvents = isPlaying ? "none" : "auto";
  }, [isPlaying]);

  useEffect(() => {
    if (!isPlaying) return undefined;
    const start = performance.now();
    const update = () => setSecondsLeft(Math.max(0, Math.ceil((videoBudget * 1000 - playbackElapsedRef.current - (performance.now() - start)) / 1000)));
    const timer = setInterval(update, 250);
    return () => {
      playbackElapsedRef.current += Math.max(0, performance.now() - start);
      clearInterval(timer);
    };
  }, [isPlaying, videoBudget]);

  useEffect(() => {
    if (!hasStarted || secondsLeft > 0 || expiredRef.current) return;
    expiredRef.current = true;
    onDismissRef.current?.();
  }, [hasStarted, secondsLeft]);

  function startPlayback(fromClick) {
    const player = playerRef.current;
    if (!player || watchRequestedRef.current) return;
    const selectedId = pickStoredRewardVideoId(rewardVideos, `student:${studentId ?? "unknown"}`);
    if (!selectedId) { onDismiss(); return; }
    watchRequestedRef.current = true;
    // Keep ordinary Watch clicks synchronous for Safari.
    const reveal = () => {
      setVideoId(selectedId);
      setSecondsLeft(maxSeconds);
      setPlaybackError(null);
    };
    if (fromClick) flushSync(reveal);
    else reveal();
    player.unMute();
    player.loadVideoById(selectedId);
  }

  function handleWatch() {
    startPlayback(true);
  }

  const startApprovedVideo = useEffectEvent(() => startPlayback(false));
  useEffect(() => {
    if (playAfterPin && playerReady) startApprovedVideo();
  }, [playAfterPin, playerReady]);

  return (
    <>
      <div
        className="video-reward-overlay"
        style={{ visibility: videoId ? "visible" : "hidden" }}
        aria-hidden={!videoId}
        onClickCapture={isPlaying ? blockInteraction : undefined}
        onContextMenu={blockInteraction}
        onPointerDown={isPlaying ? blockInteraction : undefined}
        onPointerMove={isPlaying ? blockInteraction : undefined}
        onPointerUp={isPlaying ? blockInteraction : undefined}
        onTouchStart={isPlaying ? blockInteraction : undefined}
        onTouchMove={isPlaying ? blockInteraction : undefined}
        onTouchEnd={isPlaying ? blockInteraction : undefined}
        onWheel={blockInteraction}
      >
        <button className="video-reward-close" onClick={onDismiss} aria-label={t("common.close")}>✕</button>
        <div className="video-reward-frame">
          <div ref={playerHostRef} />
          {isPlaying && <div className="video-reward-blocker" aria-hidden="true" />}
        </div>
        {playAfterPin && needsTap && !isPlaying && !playbackError && (
          <button type="button" className="reward-modal__btn reward-modal__btn--watch"
            onClick={() => playerRef.current?.playVideo()}>{t("session.watchVideo")}</button>
        )}
        {videoId && playbackError && <div role="alert" style={{ color: "#fff", padding: 12 }}>{t("session.videoError")}</div>}
        <div className="video-reward-progress">
          <div
            className="video-reward-progress__bar"
            style={{ width: `${(secondsLeft / videoBudget) * 100}%` }}
          />
          <span className="video-reward-progress__label">{formatRewardTime(secondsLeft)}</span>
        </div>
      </div>
      {!videoId && renderWatch && renderWatch(handleWatch, playerReady, playbackError)}
      {!videoId && !renderWatch && (
        <div className="reward-modal-overlay" onClick={onDismiss}>
          <div className="reward-modal" onClick={(e) => e.stopPropagation()}>
            <div className="reward-modal__stars" aria-hidden="true">{showSeriesStars ? "⭐⭐⭐⭐⭐" : "🏆"}</div>
            <div className="reward-modal__title">{title ?? t("session.rewardTitle")}</div>
            {playbackError && <div role="alert">{t("session.videoError")}</div>}
            <div className="reward-modal__actions">
              <button className="reward-modal__btn reward-modal__btn--watch" onClick={handleWatch} disabled={!playerReady}>
                {playerReady ? `🎬 ${t("session.watchVideo")}` : t(playbackError ? "session.videoUnavailable" : "session.videoLoading")}
              </button>
              <button className="reward-modal__btn reward-modal__btn--continue" onClick={onDismiss}>
                {continueLabel ?? t("session.keepPlaying")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
