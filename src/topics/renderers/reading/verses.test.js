import {it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {openDb} from "@/core/db";
import {importTopic} from "@/topics/topicLoader";
import {generateTasks} from "./engine";
import texts from "./verses.json";
import JSZip from "jszip";

it("opens the selected poem and preserves the story collection",async()=>{
  const db=await openDb("verses-"+Date.now());
  const file=readFileSync("public/decks/reading_short_stories_v2.2.0.zip");
  const topic=await importTopic(db,file,"2.0.0");
  const zip=await JSZip.loadAsync(file);
  const old=await JSZip.loadAsync(readFileSync("public/decks/reading_short_stories_v2.1.0.zip"));
  const manifest=async z=>JSON.parse(await z.file("topic.json").async("string"));
  expect((await manifest(zip)).texts).toEqual((await manifest(old)).texts);
  expect(texts).toHaveLength(24);
  const mode=topic.modes.find(m=>m.id==="verses");
  expect(mode.ui.title).toBe("Стихи");
  texts.forEach((text,verseIndex)=>{
    expect(zip.file(text.image)).toBeTruthy();
    expect(generateTasks(mode,topic,null,{verseIndex})).toEqual([{type:"verses",verseIndex}]);
  });
  db.close();
},20000);
