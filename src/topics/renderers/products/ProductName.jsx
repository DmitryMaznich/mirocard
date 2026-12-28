import { useEffect, useRef, useState } from "react";
import { productsText } from "./modes";
import { Icon, ProductPhoto } from "./parts";

const words = {
  question: ["Что это?", "Kaj je to?", "What is it?"],
  prompt: ["Подсказать", "Namigni", "Prompt"],
  fail: ["Не ответил", "Brez odgovora", "No answer"],
  prompted: ["С помощью", "S pomočjo", "With help"],
  easy: ["Без помощи", "Brez pomoči", "Without help"],
};

/**
 * «Назови» with an adult: a picture, the adult asks, waits and marks the answer (the same three outcomes as in «Глаголы»).
 * «Подсказать» says and shows the word; after it the answer can no longer be marked «Без помощи».
 * After the mark the word is shown and spoken once as a model, then the next food comes.
 */
export default function ProductName({
  task, topicId, interactionDisabled, soundEnabled, playTopicFile, stopTopicAudio, onQualityAnswer, onQuality, onCardShown,
}) {
  const { product, language } = task;
  const text = key => productsText(words[key], language);
  const [helped, setHelped] = useState(false);
  const [rated, setRated] = useState(null);
  const timer = useRef(null);

  useEffect(() => {
    onCardShown?.(product.id, product.id);
    return () => { clearTimeout(timer.current); stopTopicAudio(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const say = () => soundEnabled && Promise.resolve(playTopicFile(topicId, product.audio[language])).catch(() => false);
  function rate(value) {
    if (rated || interactionDisabled) return;
    setRated(value);
    onQuality?.(value, product.id, product.id);
    // with help the word has just been heard
    const speaks = soundEnabled && !helped;
    if (speaks) say();
    timer.current = setTimeout(() => onQualityAnswer(value, product.id, product.id), speaks ? 1900 : 800);
  }

  return <div className="session-body ao-body ao-body--picture products-name" lang={language}>
    <div className="ao-visual"><ProductPhoto product={product} topicId={topicId} language={language} showLabel={false} /></div>
    <div className="ao-middle">
      <div className="ao-command">{text("question")}</div>
      <div className={`ao-reveal${rated || helped ? " ao-reveal--shown" : ""}`} aria-hidden={!(rated || helped)}>{rated || helped ? productsText(product.names, language) : "\u00a0"}</div>
    </div>
    <div className="ao-controls">
      <button type="button" className="products-control products-control--caption" disabled={Boolean(rated) || interactionDisabled}
        onClick={() => { setHelped(true); say(); }}><Icon name="sound" /><span>{text("prompt")}</span></button>
      <div className="rating-row">
        {["fail", "prompted", "easy"].map(value => <button key={value} type="button" className={`rating-btn rating-btn--${value}`}
          data-chosen={rated === value} disabled={Boolean(rated) || interactionDisabled || (value === "easy" && helped)} onClick={() => rate(value)}>{text(value)}</button>)}
      </div>
    </div>
  </div>;
}
