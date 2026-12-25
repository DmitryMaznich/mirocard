// Stand for the promo video (README.md here): the real «Прописи» screen with the published deck, without an account.
// window.__start(lang): the notebooks list; the next new notebook is in `lang`.
import React from "react";
import { createRoot } from "react-dom/client";
import "@fontsource/nunito/400.css";
import "@fontsource/nunito/700.css";
import "@fontsource/nunito/800.css";
import "@fontsource/nunito/900.css";
import "@/styles.css";
import { openDb } from "@/core/db";
import { useAppStore } from "@/core/store";
import { saveMyLanguages } from "@/topics/renderers/propis2/myLanguages.js";
import "@/handwriting/propis.css";
import Propis2Home from "@/features/propis2/Propis2Home.jsx";

window.__start = async (lang = "ru") => {
  const topic = await (await fetch("/__deck/topic.json")).json();
  const db = await openDb("promo-" + Date.now());
  localStorage.setItem("propis2:newLang", JSON.stringify({ propis2: lang }));
  await saveMyLanguages(topic.languages.map((l) => l.id), db);
  useAppStore.setState({ topicRecords: [{ ...topic, id: topic.meta.id, installedAt: "promo" }], activeTopicId: "propis2", screen: "params" });
  createRoot(document.getElementById("root")).render(<Propis2Home db={db} />);
};
