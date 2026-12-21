import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
import DictationReview from "./DictationReview";
import { dictationAudioUrl } from "../../../handwriting/dictationAudio";
import { useDictationVoice } from "./useDictationVoice";
import { preloadClips } from "./dictationAudioEngine";

// «Диктант» in `propis2` (2026-10-29; until then the screen of `propis`, `propis/DictationView.jsx`). Same flow and audio, laid out for
// the child who writes on paper, not on the screen:
// - the circle is the only signal of the phase: waves and bars while the voice sounds; in the silence after it (the time to write, also
//   the pauses between the sentences of a text) nothing moves and the circle steps back, so the eyes go to the paper. No «Слушай/Пиши»
//   labels: tried (2026-10-29), they looked like buttons that do nothing -- the owner's call to drop them;
// - «Диктант» on top, on its own: the child should know what he is doing (owner, 2026-10-29); the level under it. No «2 из 10» counter:
//   the cells say it (the cell of now carries its number);
// - the session as notebook cells (done / now / left), in rows of ten: how much is left is seen, not read;
// - a text shows which of its sentences sounds; a repeat limit shows the listens left as dots under the circle;
// - words: «по слогам» under the circle -- the word as blank syllable tiles with hyphens, lit in time as they sound; the same repeat limit as the circle;
//   it wakes once the word has sounded whole (it is a prompt: the word first, then its syllables); a one-syllable word has no button,
//   but its place stays, so nothing under the circle jumps from word to word;
// - any screen: one composition drawn in the px of a reference screen and scaled by one unit (--u, dictation.css); portrait = one
//   column, landscape = the circle | a panel as tall as it (the head, cells and «Дальше» inside `.p2d-panel`, `display: contents` in portrait).
// After the last item: this topic's review (DictationReview.jsx), with its answer sheet (`Answers`, index.jsx).

// Gap after each sentence of a text without the signs voiced (as in `propis/DictationView.jsx`).
const SENTENCE_PAUSE_MS = 2500;

const LEVEL_LABEL = { letters: "Буквы", words: "Слова", sentences: "Предложения", texts: "Текст" };

const icon = { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": true, focusable: "false" };
const IconArrow = () => <svg {...icon}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
const IconCheck = () => <svg {...icon} strokeWidth={3}><path d="M5.5 12.5l4 4 9-9" /></svg>;
const IconClose = () => <svg {...icon} strokeWidth={2.4}><path d="M6 6l12 12M18 6L6 18" /></svg>;

// The cells go in rows of ten with a gap after the fifth, like the beads of an abacus: 40 items are four even rows and "a row and a half
// left" is seen without counting (a plain wrap cut the rows wherever the width ended: 17 + 17 + 6 on a phone).
const cellColumns = (total) => {
  const cols = Math.min(total, 10);
  return cols > 5 ? `repeat(5, var(--cell)) var(--group) repeat(${cols - 5}, var(--cell))` : `repeat(${cols}, var(--cell))`;
};
const cellColumn = (i) => (i % 10 < 5 ? i % 10 + 1 : i % 10 + 2);

export default function DictationScreen({ task, onClose, Answers = null }) {
  const items = task?.items ?? [];
  const total = items.length;
  const level = task?.level ?? "letters";

  const [index, setIndex] = useState(0);
  const [repeatsUsed, setRepeatsUsed] = useState(0);
  const [done, setDone] = useState(false);
  const { isPlaying, waiting, speaking, failed, clip, play } = useDictationVoice();
  const [voice, setVoice] = useState("word"); // what the player plays now: "word" (the item), "syllables" or "unit" (a sentence's tile)

  const item = items[index];

  // One clip per sentence for a text, the voiced signs when the task has them (`item.audio`), else one clip. `sentence` = which
  // sentence of the text the clip belongs to.
  const playbackItems = useMemo(() => {
    if (!item) return [];
    if (item.audio?.length) return item.audio.map((a) => ({ url: dictationAudioUrl(a.key), pauseAfterMs: a.pauseAfterMs ?? 0, sentence: a.sentence ?? 0, unit: a.unit, sign: a.sign }));
    if (item.sentences?.length) return item.sentences.map((s, i) => ({ url: dictationAudioUrl(s.key), pauseAfterMs: SENTENCE_PAUSE_MS, sentence: i }));
    return [{ url: dictationAudioUrl(item.key), sentence: 0 }];
  }, [item]);

  const playCurrent = useCallback(() => {
    if (playbackItems.length) play(playbackItems);
  }, [play, playbackItems]);

  // «По слогам» (words): the clips of the word's syllables with their pauses, built by engine.js (`syllableAudio`)
  const syllables = item?.syllableAudio ?? [];
  const playSyllables = () => {
    setVoice("syllables");
    play(syllables.map((a) => ({ url: dictationAudioUrl(a.key), pauseAfterMs: a.pauseAfterMs ?? 0 })));
  };

  // «Предложения»: a tile plays its word (or preposition + word), «С заглавной буквы» first for a name when the cue is on (engine.js)
  const units = item?.units ?? [];
  const [tapped, setTapped] = useState(-1);
  const playUnit = (i) => {
    setVoice("unit");
    setTapped(i);
    play((item.unitAudio?.[i] ?? []).map((a) => ({ url: dictationAudioUrl(a.key), pauseAfterMs: a.pauseAfterMs ?? 0 })));
  };

  // The clips of this item and the next one are fetched and decoded ahead (dictationAudioEngine.js): on a weak tablet a word then sounds
  // the moment it is asked for.
  useEffect(() => {
    const urlsOf = (it) => !it ? [] : [
      ...(it.audio?.length ? it.audio.map((a) => a.key) : it.sentences?.length ? it.sentences.map((s) => s.key) : [it.key]),
      ...(it.syllableAudio ?? []).map((a) => a.key),
      ...(it.unitAudio ?? []).flat().map((a) => a.key),
    ].map(dictationAudioUrl);
    preloadClips([...urlsOf(items[index]), ...urlsOf(items[index + 1])]);
  }, [items, index]);

  // Auto-play on a real item advance only (a mid-playback re-render must not restart it). A layout effect: the new item never paints
  // in the last item's silence.
  useLayoutEffect(() => {
    playCurrent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);

  const repeatLimit = task?.repeatLimit ?? null;
  // a play that gave no sound (dictationAudioEngine.js) is not a listen: the repeat after it is free
  const canRepeat = failed || repeatLimit == null || repeatsUsed < repeatLimit;

  // Both repeats -- the whole word (the circle) and «по слогам» -- take from the same limit (owner, 2026-10-29).
  function handleRepeat() {
    if (!canRepeat || isPlaying) return;
    // a sentence: the circle repeats the sentence whole, not the whole dictation of it again
    if (item?.units?.length) {
      if (!failed) setRepeatsUsed((n) => n + 1);
      setVoice("word");
      play([{ url: dictationAudioUrl(item.key), pauseAfterMs: 0, sentence: 0 }]);
      return;
    }
    if (!failed) setRepeatsUsed((n) => n + 1);
    setVoice("word");
    playCurrent();
  }
  function handleSyllables() {
    if (!canRepeat || isPlaying || !syllables.length) return;
    if (!failed) setRepeatsUsed((n) => n + 1);
    playSyllables();
  }

  function handleUnit(i) {
    if (!canRepeat || isPlaying) return;
    if (!failed) setRepeatsUsed((n) => n + 1);
    playUnit(i);
  }

  function handleNext() {
    if (isPlaying) return;
    if (index + 1 >= total) setDone(true);
    else {
      setRepeatsUsed(0);
      setVoice("word");
      setTapped(-1);
      setIndex((i) => i + 1);
    }
  }

  if (!total) {
    return (
      <div className="p2d-stage">
        <button type="button" className="p2d-close" onClick={onClose} aria-label="Закрыть"><IconClose /></button>
        <div className="p2d-empty">Нет элементов для диктанта — проверьте настройки режима.</div>
      </div>
    );
  }

  if (done) return <DictationReview task={task} onClose={onClose} Answers={Answers} />;

  const phase = speaking || waiting || clip < 0 ? "listen" : "write";
  const sentenceCount = item.sentences?.length ?? 0;
  const sentenceNow = voice === "word" && clip >= 0 ? (playbackItems[clip]?.sentence ?? 0) : 0;
  const sylNow = voice === "syllables" && isPlaying ? clip : -1;
  // a sentence's tiles: the one that sounds is lifted, the ones dictated before it are written (pale); the end sign lights as it sounds
  const nowClip = voice === "word" && isPlaying && clip >= 0 ? playbackItems[clip] : null;
  const unitNow = voice === "unit" && isPlaying ? tapped : (nowClip?.unit ?? -1);
  const signNow = Boolean(nowClip?.sign);
  const unitsDone = voice === "word" && isPlaying ? (nowClip?.sign ? units.length : Math.max(0, unitNow)) : 0; // the syllable that sounds (or last sounded) in «по слогам»
  const last = index + 1 >= total;
  const dense = total > 20;

  return (
    <div className={`p2d-stage p2d-stage--${phase}`}>
      <button type="button" className="p2d-close" onClick={onClose} aria-label="Закрыть"><IconClose /></button>

      <div className="p2d-frame">
        <div className="p2d-voice">
          <div className={`p2d-diktor-wrap${speaking ? " is-speaking" : ""}${!isPlaying && !canRepeat ? " is-exhausted" : ""}`}>
            <span className="p2d-ripple" />
            <span className="p2d-ripple" />
            <span className="p2d-ripple" />
            <button type="button" className="p2d-diktor" onClick={handleRepeat} disabled={isPlaying || !canRepeat} aria-label="Слушать ещё раз">
              <span className="p2d-bar" />
              <span className="p2d-bar" />
              <span className="p2d-bar" />
              <span className="p2d-bar" />
            </button>
          </div>
          <div className="p2d-under">
            {units.length > 0 && (
              // «Предложения» (2026-12-18, docs/mockups/propis2-dictation-sentences-2026-12-17): the sentence as blank word tiles, as wide as
              // the word has letters; a one-letter preposition shares a button with its word. A tile is a button once the sentence has been
              // dictated: it plays that word, from the same repeat limit as the circle.
              <div className={`p2d-words${!isPlaying && !canRepeat ? " is-exhausted" : ""}`}>
                {units.map((u, i) => (
                  <Fragment key={i}>
                    <button type="button" className={`p2d-wunit${i === unitNow ? " is-now" : i < unitsDone ? " is-done" : ""}${task?.capitalCue && i > 0 && /^[A-ZА-ЯЁ]/.test(u.words[0]) ? " is-cap" : ""}`}
                      onClick={() => handleUnit(i)} disabled={isPlaying || !canRepeat} aria-label={`Слово ${i + 1}`}>
                      {u.words.map((w, j) => <span key={j} className="p2d-tile" style={{ "--n": w.length }} />)}
                    </button>
                    {u.comma && <span className="p2d-mark" aria-hidden="true">,</span>}
                  </Fragment>
                ))}
                <span className={`p2d-mark p2d-mark--end${signNow ? " is-now" : ""}`} aria-hidden="true">{/[?!]$/.test(item.display.trim()) ? item.display.trim().slice(-1) : <i className="p2d-dot" />}</span>
              </div>
            )}
            {syllables.length > 0 ? (
              // «по слогам» (2026-12-06, variant A of docs/mockups/propis2-dictation-syllables-2026-12-06): the word cut into blank tiles
              // with hyphens, a tile as wide as its syllable has letters (no letters shown: it is a dictation), a small sound icon in front;
              // the tiles light one by one as they sound. Replaced the speech therapist's syllable arcs: the child never tapped them.
              <button type="button" className={`p2d-syl${sylNow >= 0 ? " is-playing" : ""}`} onClick={handleSyllables} disabled={isPlaying || !canRepeat} aria-label="Повторить по слогам">
                <span className="p2d-syl-ico" aria-hidden="true"><i /><i /><i /></span>
                {syllables.map((s, i) => (
                  <Fragment key={i}>
                    {i > 0 && <span className="p2d-hy" aria-hidden="true" />}
                    <span className={`p2d-tile${i === sylNow && speaking ? " is-now" : i <= sylNow ? " is-done" : ""}`} style={{ "--n": s.letters ?? 2 }} />
                  </Fragment>
                ))}
              </button>
            ) : task?.syllablesOn ? <span className="p2d-syl p2d-syl--none" aria-hidden="true" /> /* a one-syllable word: no button, its place kept */ : null}
            {repeatLimit != null && repeatLimit > 0 && (
              <div className="p2d-listens" aria-label={`Повторов осталось: ${repeatLimit - repeatsUsed}`}>
                {Array.from({ length: repeatLimit }, (_, i) => <span key={i} className={`p2d-listen${i < repeatLimit - repeatsUsed ? " is-left" : ""}`} />)}
              </div>
            )}
          </div>
        </div>

        <div className="p2d-panel">
          <header className="p2d-head">
            <h1 className="p2d-title">Диктант</h1>
            <span className="p2d-level">{LEVEL_LABEL[level] ?? ""}</span>
          </header>

          <ol className={`p2d-cells${dense ? " p2d-cells--dense" : ""}`} style={{ gridTemplateColumns: cellColumns(total) }} aria-label={`${index + 1} из ${total}`}>
            {items.map((_, i) => (
              <li key={i} className={`p2d-cell${i < index ? " is-done" : i === index ? " is-now" : ""}`} style={{ gridColumn: cellColumn(i) }}>
                {i < index ? <IconCheck /> : i === index ? i + 1 : null}
              </li>
            ))}
          </ol>

          <div className="p2d-side">
            {sentenceCount > 1 && (
              <div className="p2d-sentences" aria-label={`Предложение ${sentenceNow + 1} из ${sentenceCount}`}>
                <span className="p2d-sentences-label">Предложение</span>
                {Array.from({ length: sentenceCount }, (_, i) => (
                  <span key={i} className={`p2d-sentence${i < sentenceNow ? " is-done" : i === sentenceNow ? " is-now" : ""}`} />
                ))}
              </div>
            )}

            <button type="button" className={`p2d-next${last ? " p2d-next--last" : ""}`} onClick={handleNext} disabled={isPlaying}>
              {last ? "Готово" : "Дальше"}
              {!last && <IconArrow />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
