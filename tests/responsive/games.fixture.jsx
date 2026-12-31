import React from "react";
import { createRoot } from "react-dom/client";
import { useAppStore } from "../../src/core/store.js";
import ModePickerScreen from "../../src/features/home/ModePickerScreen.jsx";
import HomePreview from "../../src/features/home/HomePreview.jsx";
import GamesScreen from "../../src/features/games/GamesScreen.jsx";
import { buildGamesTopicRecord } from "../../src/topics/builtinGamesTopic.js";
import "../../src/styles.css";

// SHA-256 of the PIN 1234; ?nopin — the adult has not made a PIN yet.
const adultPinHash = new URLSearchParams(location.search).has("nopin") ? null : "03ac674216f3e15c761ee1a5e255f067953623c8b388b4459e13f978d7c846f4";
useAppStore.setState(state => ({ settings: { ...state.settings, adultPinHash } }));
const withPreviousLesson = new URLSearchParams(location.search).has("recent");
const rewardVideos = new URLSearchParams(location.search).has("novideo") ? [] : ["https://youtu.be/aaaaaaaaaaa"];
const previousTopic = { meta: { id: "previous_topic", title: { ru: "Предыдущая тема" } }, modes: [], cards: [] };
useAppStore.setState({
  screen:"modes", activeStudentId:"race-kid", activeTopicId:"games", activeModeId:"dice_race",
  students:[{id:"race-kid",name:"Мирон",sex:"m",rewardSettings:{duration:"60"},rewardVideos}],
  topicRecords:withPreviousLesson?[previousTopic,buildGamesTopicRecord()]:[buildGamesTopicRecord()],
  sessions:withPreviousLesson?[{studentId:"race-kid",topicId:"previous_topic",completedAt:new Date(Date.now()-60_000).toISOString()}]:[],
});
function Fixture() {
  const screen = useAppStore(s => s.screen);
  if (screen === "home") return <HomePreview />;
  return screen === "params" ? <GamesScreen /> : <ModePickerScreen />;
}
createRoot(document.getElementById("root")).render(<Fixture />);
