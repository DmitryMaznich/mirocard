import {useTopicFile} from "@/shared/hooks/useTopicFile";

// The app can update before the downloaded reading deck.
const bundled = import.meta.glob("./media/verse_*.webp", {
  eager: true, query: "?inline", import: "default",
});

export default function VersePicture({text}){
  const local = bundled["./" + text.image];
  const src = useTopicFile("reading_short_stories", local ? null : text.image);
  return local || src ? <img alt={text.title.ru} src={local || src} draggable={false}/> : null;
}
