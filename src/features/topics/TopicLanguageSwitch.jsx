import { useEffect, useRef, useState } from "react";
import { useAppStore } from "@/core/store";
import { persistStudentTopicLink } from "@/core/linkUtils";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { chosenLessonLanguage, lessonLanguage, lessonLanguages } from "@/topics/lessonLanguage.js";
import { nativeLanguageName } from "../../../shared/topic-delivery.mjs";
import "./topicLanguageSwitch.css";

// The switch of a topic's lesson language, in the header of the topic's first screen only (never on the child's screen).
// It follows the app until moved; choosing the app's own language makes the topic follow the app again. Stands in a
// `.screen-header`: the menu hangs from the header itself.
export default function TopicLanguageSwitch({ topic }) {
  const { t, language: ui } = useUiTranslation();
  const studentId = useAppStore((s) => s.activeStudentId);
  const params = useAppStore((s) => s.studentTopicLinks[`${s.activeStudentId}_${topic?.meta.id}`]?.params);
  const [open, setOpen] = useState(false);
  const root = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e) => { if (!root.current?.contains(e.target)) setOpen(false); };
    const escape = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);

  const all = lessonLanguages(topic);
  if (!studentId || all.length < 2) return null;
  const current = lessonLanguage(topic, params);
  const chosen = chosenLessonLanguage(topic, params);
  const options = [...all.filter((l) => l === ui), ...all.filter((l) => l !== ui)];
  function choose(language) {
    setOpen(false);
    const next = language === ui ? null : language;
    if (next !== (params?.topicContentLanguage ?? null)) persistStudentTopicLink(studentId, topic.meta.id, { params: { ...params, topicContentLanguage: next } });
  }

  return <div className="topic-lang" ref={root}>
    <button type="button" className={`topic-lang-btn${chosen && chosen !== ui ? " topic-lang-btn--chosen" : ""}`} aria-expanded={open}
      aria-label={`${t("topicLanguage.lesson")}: ${nativeLanguageName(current)}`} title={t("topicLanguage.lesson")} onClick={() => setOpen(!open)}>
      <b className="topic-lang-wide" aria-hidden="true">Aa</b>
      <span className="topic-lang-wide">{nativeLanguageName(current)}</span>
      <span className="topic-lang-narrow">{current.toUpperCase()}</span>
      <svg width="10" height="6" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
    </button>
    {open && <div className="topic-lang-menu" role="radiogroup" aria-label={t("topicLanguage.lessonTitle")}>
      <h2>{t("topicLanguage.lessonTitle")}</h2>
      <p>{t("topicLanguage.lessonHint")}</p>
      {options.map((l) => <button key={l} type="button" role="radio" aria-checked={l === current} className="topic-lang-option" onClick={() => choose(l)}>
        <span className="topic-lang-dot" aria-hidden="true" />
        <span><span lang={l}>{nativeLanguageName(l)}</span>{l === ui && <small>{t("topicLanguage.asApp")}</small>}</span>
      </button>)}
    </div>}
  </div>;
}
