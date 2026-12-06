import { useState, useEffect, useRef } from "react";
import { getDb, topics } from "@/core/db";
import { getInitials, getTopicTitle } from "@/shared/utils/format";
import { getBuiltinTopicAsset } from "@/topics/builtinAssets";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { CATALOG_COVER_PATH, catalogCoverUrl } from "@/features/topics/catalogCovers";

export default function TopicCover({ topicId, avatarPath, title, size = "medium" }) {
  const [src, setSrc] = useState(null);
  // a cover may be drawn per interface language (builtinAssets.js, TOPIC_AVATAR_BY_LANGUAGE)
  const { language } = useUiTranslation();
  // The blob: URL on screen. It is revoked only once its replacement is set
  // (or on unmount): revoking it as soon as the topic record changed left the
  // <img> pointing at a dead URL until the new one loaded — a broken picture
  // and net::ERR_FILE_NOT_FOUND whenever a sync refreshed the topic.
  const shownUrl = useRef(null);
  useEffect(() => () => { if (shownUrl.current) URL.revokeObjectURL(shownUrl.current); }, []);

  useEffect(() => {
    if (!topicId || !avatarPath) return undefined;
    if (avatarPath === CATALOG_COVER_PATH) return undefined;
    let cancelled = false;
    getDb()
      .then((db) => topics.getFile(db, topicId, avatarPath))
      .then((blob) => {
        if (cancelled) return;
        const previous = shownUrl.current;
        const next = blob ? URL.createObjectURL(blob) : null;
        shownUrl.current = next;
        setSrc(next ?? getBuiltinTopicAsset(topicId, avatarPath, language));
        if (previous) URL.revokeObjectURL(previous);
      })
      .catch(() => { /* the placeholder stays */ });
    return () => { cancelled = true; };
  }, [topicId, avatarPath, language]);

  const cls = `topic-cover topic-cover--${size}`;
  // A catalog cover is bundled; no IndexedDB lookup (topic UI preview only).
  const shown = avatarPath === CATALOG_COVER_PATH ? catalogCoverUrl(topicId) : src;

  if (!shown) {
    return (
      <div className={`${cls} topic-cover--placeholder`}>
        {getInitials(getTopicTitle(title))}
      </div>
    );
  }

  return <img className={cls} src={shown} alt={getTopicTitle(title)} />;
}
