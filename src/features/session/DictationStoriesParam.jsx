import { useEffect, useRef, useState } from "react";
import { useUiTranslation } from "@/shared/i18n/useUiTranslation.js";
import { setupText } from "@/shared/i18n/setupText.js";
import { dictationAudioUrl, sentenceDictationKey, sentenceStories, sentenceUnits } from "@/handwriting/dictationAudio.js";
import { playClip, unlockDictationAudio } from "@/topics/renderers/propis2/dictationAudioEngine.js";

// `story_picker` (propis2 dictation, level «Предложения», owner 2026-12-18): the stories the sentences come from, each with a tick
// (taken out = its id in the param's list, so a story added to the deck later is on) and, unfolded, its sentences to listen to before
// the lesson: ▶ plays the whole sentence, a word plays the very clip the child will hear for it (its bank word, or the `sw_` clip).
export default function DictationStoriesParam({ def, params, setParams, topicRecord, label, info, onShowInfo, ParamLabel }) {
  const { t: tr } = useUiTranslation();
  const [open, setOpen] = useState(false);
  const [openStory, setOpenStory] = useState(null);
  const [playing, setPlaying] = useState(null);
  const stopRef = useRef(null);
  useEffect(() => () => stopRef.current?.(), []);

  const stories = sentenceStories(topicRecord?.sentences);
  const words = topicRecord?.words ?? [];
  const excluded = new Set(params[def.key] ?? def.default ?? []);
  const onCount = stories.filter((s) => !excluded.has(s.id)).length;
  const setExcluded = (ids) => setParams((p) => ({ ...p, [def.key]: ids }));
  const toggle = (id) => setExcluded(excluded.has(id) ? [...excluded].filter((x) => x !== id) : [...excluded, id]);

  const play = (key) => {
    stopRef.current?.();
    unlockDictationAudio();
    setPlaying(key);
    const done = () => setPlaying((k) => (k === key ? null : k));
    stopRef.current = playClip(dictationAudioUrl(key), { onEnd: done, onFail: done });
  };

  const storyTitle = (s) => (s.standalone ? setupText(def.standaloneLabel) : s.sentences[0]?.text);

  return (
    <div className={`param-row param-row--block param-tag-cloud${open ? " param-tag-cloud--open" : ""}`}>
      <div className="param-tag-cloud__head">
        <ParamLabel label={label} info={info} onShowInfo={onShowInfo} />
      </div>
      <button type="button" className="param-tag-cloud__toggle" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span className="param-tag-cloud__summary">{tr("setup.storiesSummary", { on: onCount, count: stories.length })}</span>
        <span className="param-tag-cloud__chevron" aria-hidden="true" />
      </button>
      {open && (
        <>
          <div className="param-tag-cloud__actions">
            <button type="button" className="link-btn" onClick={() => setExcluded([])}>{tr("setup.tagsAll")}</button>
            <button type="button" className="link-btn" onClick={() => setExcluded(stories.map((s) => s.id))}>{tr("setup.tagsNone")}</button>
          </div>
          <div className="param-stories">
            {stories.map((story) => {
              const on = !excluded.has(story.id);
              const unfolded = openStory === story.id;
              return (
                <div key={story.id} className={`param-story${unfolded ? " param-story--open" : ""}`}>
                  <div className="param-story__row">
                    <button type="button" role="checkbox" aria-checked={on} aria-label={storyTitle(story)} className={`param-check param-story__check${on ? " param-check--on" : ""}`} onClick={() => toggle(story.id)}>
                      <span className="param-check__box" aria-hidden="true" />
                    </button>
                    <button type="button" className="param-story__title" aria-expanded={unfolded} aria-label={tr("setup.openStory")} onClick={() => setOpenStory(unfolded ? null : story.id)}>
                      <span className="param-story__text">{storyTitle(story)}</span>
                      <span className="param-story__n">{story.sentences.length}</span>
                      <span className="param-story__chevron" aria-hidden="true" />
                    </button>
                  </div>
                  {unfolded && (
                    <ol className="param-story__sentences">
                      {story.sentences.map((s) => {
                        const key = sentenceDictationKey(s);
                        const end = /[.!?…]$/.exec(s.text.trim())?.[0] ?? "";
                        return (
                          <li key={s.id} className="param-story__sentence">
                            <button type="button" className={`param-story__play${playing === key ? " is-playing" : ""}`} aria-label={tr("setup.playSentence")} onClick={() => play(key)}>
                              <span aria-hidden="true" />
                            </button>
                            <span className="param-story__words">
                              {sentenceUnits(s.text, words).map((u, i, all) => (
                                <button key={`${u.key}-${i}`} type="button" className={`param-story__word${playing === u.key ? " is-playing" : ""}`} onClick={() => play(u.key)}>
                                  {u.words.join(" ")}{u.comma ? "," : ""}{i === all.length - 1 ? end : ""}
                                </button>
                              ))}
                            </span>
                          </li>
                        );
                      })}
                    </ol>
                  )}
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
