import { useTopicFile } from "@/shared/hooks/useTopicFile";
import { productsText } from "./modes";

const icons = {
  sound: "M3 9h4l5-4v14l-5-4H3V9Zm13 0a4 4 0 0 1 0 6m2.5-9a8 8 0 0 1 0 12",
  hint: "M9 18h6m-5 3h4m-2-18a6 6 0 0 0-6 6c0 3 3 4 3 6h6c0-2 3-3 3-6a6 6 0 0 0-6-6Z",
  next: "M4 12h15m-6-6 6 6-6 6",
  prev: "M20 12H5m6-6-6 6 6 6",
  check: "m5 12 4 4L19 6",
};

export function Icon({ name }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={icons[name]} /></svg>;
}

export function ProductPhoto({ product, topicId, language, showLabel = true }) {
  const { variant } = product;
  const src = useTopicFile(topicId, variant.image);
  const position = variant.label;
  const text = productsText(product.packageName ?? product.names, language);
  return <div className="products-photo">
    {src && <img src={src} alt="" draggable={false} />}
    {src && position && showLabel && <span className="products-label" lang={language}
      style={{ "--left": `${position.x}%`, "--top": `${position.y}%`, "--width": `${position.width}%`, "--size": `${position.size}cqw`,
        "--label-ink": position.ink, "--label-paper": position.paper }} aria-hidden="true">{text}</span>}
  </div>;
}
