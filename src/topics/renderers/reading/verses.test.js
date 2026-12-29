import {it,expect} from "vitest";
import {readFileSync} from "node:fs";
import {openDb} from "@/core/db";
import {importTopic} from "@/topics/topicLoader";
import {generateTasks} from "./engine";
import texts from "./verses.json";
import JSZip from "jszip";

it("opens the selected poem and preserves the story collection",async()=>{
  const db=await openDb("verses-"+Date.now());
  const file=readFileSync("public/decks/reading_short_stories_v2.3.0.zip");
  const topic=await importTopic(db,file,"2.0.0");
  const zip=await JSZip.loadAsync(file);
  const old=await JSZip.loadAsync(readFileSync("public/decks/reading_short_stories_v2.2.2.zip"));
  const manifest=async z=>JSON.parse(await z.file("topic.json").async("string"));
  expect((await manifest(zip)).texts).toEqual((await manifest(old)).texts);
  expect(texts).toHaveLength(31);
  const mode=topic.modes.find(m=>m.id==="verses");
  expect(mode.ui.title).toBe("Стихи");
  texts.forEach((text,verseIndex)=>{
    expect(zip.file(text.image)).toBeTruthy();
    expect(generateTasks(mode,topic,null,{verseIndex})).toEqual([{type:"verses",verseIndex}]);
  });
  db.close();
},20000);

it("keeps the printed readings in both reading modes", () => {
  const line = (number, index) => texts.find(t => t.id.endsWith(number)).lines[index].text;
  // Детский остров, Париж, 1980, с. 31.
  expect(line("08", 5)).toBe("Не растут на кроватке?");
  // И. З. Суриков и поэты-суриковцы, 1966, с. 90.
  expect(line("21", 4)).toBe("Вот свернулись санки,");
  expect(line("26", 1)).toBe("Ты, собака, не лай!");
  for (const {lines} of texts) {
    for (const {text, syllableText} of lines) {
      expect(syllableText.replaceAll("-", "")).toBe(text.replaceAll("-", ""));
    }
  }
});
