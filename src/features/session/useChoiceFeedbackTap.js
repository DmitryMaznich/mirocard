import { useRef } from "react";

function isReplayControl(target) {
  return Boolean(target.closest?.(".session-audio-icon-button"));
}

export function useChoiceFeedbackTap({ cardKey, feedback, blocked, advance }) {
  const started = useRef(null);
  const consumedTouch = useRef(false);

  function consume(event) {
    event.preventDefault();
    event.stopPropagation();
  }

  return {
    onPointerDownCapture(event) {
      if (!event.isPrimary) return;
      consumedTouch.current = false;
      started.current = event.pointerType === "touch" && !isReplayControl(event.target)
        ? { cardKey, feedback, pointerId: event.pointerId, x: event.clientX, y: event.clientY }
        : null;
    },
    onPointerCancelCapture(event) {
      if (started.current?.pointerId === event.pointerId) started.current = null;
    },
    onPointerUpCapture(event) {
      const touch = started.current;
      if (!touch || touch.pointerId !== event.pointerId) return;
      started.current = null;
      const changedCard = touch.cardKey !== cardKey;
      if (!changedCard && (!touch.feedback || !feedback || isReplayControl(event.target))) return;

      // Some mobile browsers omit a click for a quick second tap. Advance on
      // touch release and consume any compatibility click even after remount.
      consumedTouch.current = true;
      consume(event);
      if (!changedCard && !blocked && Math.hypot(event.clientX - touch.x, event.clientY - touch.y) <= 12) {
        advance(event);
      }
    },
    onClickCapture(event) {
      if (consumedTouch.current && event.detail !== 0) {
        consume(event);
        return;
      }
      if (!feedback || isReplayControl(event.target)) return;
      if (blocked) consume(event);
      else advance(event);
    },
  };
}
