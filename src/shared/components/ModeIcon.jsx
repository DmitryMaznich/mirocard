import { useState, useEffect, useRef } from "react";
import { getDb, topics } from "@/core/db";
import { getBuiltinTopicAsset } from "@/topics/builtinAssets";

export default function ModeIcon({ topicId, iconPath, size = "medium" }) {
  const [src, setSrc] = useState(null);
  // As in TopicCover: the blob: URL on screen is revoked only once replaced or
  // on unmount, never while the <img> still shows it.
  const shownUrl = useRef(null);
  useEffect(() => () => { if (shownUrl.current) URL.revokeObjectURL(shownUrl.current); }, []);

  useEffect(() => {
    if (!topicId || !iconPath) return undefined;
    let cancelled = false;
    getDb()
      .then((db) => topics.getFile(db, topicId, iconPath))
      .then((blob) => {
        if (cancelled) return;
        const previous = shownUrl.current;
        const next = blob ? URL.createObjectURL(blob) : null;
        shownUrl.current = next;
        setSrc(next ?? getBuiltinTopicAsset(topicId, iconPath));
        if (previous) URL.revokeObjectURL(previous);
      })
      .catch(() => { /* no icon */ });
    return () => { cancelled = true; };
  }, [topicId, iconPath]);

  if (!src) return null;

  return (
    <img
      className={`mode-icon mode-icon--${size}`}
      src={src}
      alt=""
      aria-hidden="true"
    />
  );
}
