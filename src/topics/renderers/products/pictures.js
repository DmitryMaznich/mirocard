import { createContext, useContext } from "react";
import { useTopicFile } from "@/shared/hooks/useTopicFile";

export const sceneFile = name => `media/scenes/${name}.webp`;
export const SCENES = ["kitchen-room", "bag-front", "freezer-closed"].map(sceneFile);

// Pictures already loaded for the lesson (KitchenHost): file → URL. Without it every picture loads by itself.
export const Pictures = createContext(null);
export function usePicture(topicId, file) {
  const loaded = useContext(Pictures);
  const own = useTopicFile(loaded ? null : topicId, file);
  return loaded ? loaded[file] ?? null : own;
}
