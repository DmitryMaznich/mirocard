import {useTopicFile} from "@/shared/hooks/useTopicFile";
export default function VersePicture({text}){
  const src=useTopicFile("reading_short_stories",text.image);
  return src ? <img alt={text.title.ru} src={src} draggable={false}/> : null;
}
