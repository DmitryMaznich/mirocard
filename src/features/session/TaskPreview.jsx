// «Как выглядит задача» on the setup screen (owner, 2026-12-10): the topic's real renderer drawing one fixed task
// (engineRegistry PREVIEW_REGISTRY) as a still frame (`demo` prop), redrawn on every settings change. The renderer
// is read from the deck already on the device (loadRenderer), like the session does; only topics with a preview
// task get one. Drawn at phone width (390px) and scaled to the box.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PREVIEW_REGISTRY } from "@/topics/renderers/engineRegistry";
import { RENDERER_REGISTRY } from "@/topics/registry";
import { loadRenderer } from "@/topics/rendererLoader";
import { loadTopicFileUrl } from "@/shared/hooks/useTopicFile";
import { translateUi as tr } from "@/shared/i18n/uiLanguage.js";

const FRAME = 390;

export function hasTaskPreview(topicRecord) {
  return !!PREVIEW_REGISTRY[topicRecord?.meta?.renderer];
}

export default function TaskPreview({ topicRecord, mode, params }) {
  const rendererId = topicRecord?.meta?.renderer, topicId = topicRecord?.meta?.id;
  const make = PREVIEW_REGISTRY[rendererId];
  const [Renderer, setRenderer] = useState(null);
  const box = useRef(null), inner = useRef(null);
  const [scale, setScale] = useState(1), [height, setHeight] = useState(0);

  useEffect(() => {
    if (!make || !topicId) return undefined;
    let live = true;
    loadRenderer(topicId).catch(() => null)
      .then(Dynamic => { if (live) setRenderer(() => Dynamic ?? RENDERER_REGISTRY[rendererId] ?? null); });
    return () => { live = false; };
  }, [make, topicId, rendererId]);

  const task = useMemo(() => (make && mode ? make(mode, params ?? {}) : null), [make, mode, params]);

  useLayoutEffect(() => {
    const b = box.current, i = inner.current;
    if (!b || !i) return undefined;
    const fit = () => { setScale(b.clientWidth / FRAME); setHeight(i.offsetHeight); };
    fit();
    const ro = typeof ResizeObserver === "function" ? new ResizeObserver(fit) : null;
    ro?.observe(b); ro?.observe(i);
    return () => ro?.disconnect();
  }, [Renderer]);

  if (!make || !task) return null;
  return (
    <div className="task-preview">
      <div className="task-preview__cap">{tr("setup.preview")}</div>
      <div ref={box} className="task-preview__frame" style={{ height: Math.ceil(height * scale) || undefined }} aria-hidden="true">
        <div ref={inner} className="task-preview__inner" style={{ width: FRAME, transform: `scale(${scale})` }}>
          {Renderer && <Renderer key={JSON.stringify(task)} task={task} mode={mode} topicId={topicId} topicRecord={topicRecord}
            loadTopicFileUrl={loadTopicFileUrl} interactionDisabled demo sessionStatus="idle" />}
        </div>
      </div>
    </div>
  );
}
