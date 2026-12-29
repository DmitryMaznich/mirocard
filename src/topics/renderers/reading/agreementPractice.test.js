import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { generateTasks } from "./engine";
import { splitForms, hintQuestion } from "./agreementPractice";

const zip = await JSZip.loadAsync(await readFile("public/decks/reading_short_stories_v2.3.0.zip"));
const topic = JSON.parse(await zip.file("topic.json").async("string"));
const mode = topic.modes.find(m => m.id === "story_forms");
it("keeps all text exercises and identical audio, without the spatial tasks", async () => {
  const old = await JSZip.loadAsync(await readFile("public/decks/word_agreement_ru_v1.8.8.zip"));
  const tasks = generateTasks(mode, topic);
  expect(mode.loop).toBe(true);
  expect(mode.hideVideoReward).toBeFalsy();
  expect(new Set(tasks.map(t => t.card.id)).size).toBe(220);
  for (const {card} of tasks) {
    expect(card.label.ru).toBe([card.context, card.sentence.replace("{blank}",card.answer)].filter(Boolean).join(" "));
    expect((await zip.file(card.audio).async("nodebuffer")).equals(await old.file(card.audio).async("nodebuffer"))).toBe(true);
  }
});
it.each(Object.entries({mixed:220,case:115,verbs:44,numeral:18,adjective:18,possessive:25}))("offers four distinct choices in %s", (formsSkill, count) => {
  const tasks = generateTasks(mode,topic,null,{formsSkill});
  expect(tasks).toHaveLength(count);
  for (const {card,options} of tasks) {
    expect(options,card.id).toContain(card.answer);
    expect(new Set(options).size,card.id).toBe(4);
    expect(options,card.id).toHaveLength(4);
    const {stem,endings,tail}=splitForms(options,card);
    const suffix=endings[options.indexOf(card.answer)];
    expect(stem + (suffix==="без окончания" ? "" : suffix) + tail, card.id).toBe(card.answer);
    expect(stem,card.id).toBeTruthy();
    expect(new Set(endings).size).toBe(4);
    expect(hintQuestion(card)).toMatch(/\?$/);
  }
});
