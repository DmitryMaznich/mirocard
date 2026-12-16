import { act } from "react";
import { createRoot } from "react-dom/client";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createContentContext, loadTopicLanguages } from "../../../../shared/topic-language-contract.mjs";
import { setUiLanguage } from "@/shared/i18n/uiLanguage.js";
import { generateTasks, getVerdict } from "./engine.js";
import ComparisonRenderer from "./index.jsx";

const base = resolve("tools/comparison");
const raw = JSON.parse(await readFile(resolve(base, "topic.json"), "utf8"));
const topic = await loadTopicLanguages(raw, (path) => readFile(resolve(base, path), "utf8"));
const languages = ["ru", "sl", "en"];
let root, host;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    save() {}, restore() {}, setTransform() {}, clearRect() {},
  });
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  setUiLanguage("ru");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function generate(mode, language, params, count = 4) {
  const context = createContentContext(topic, mode, { contentLanguage: language });
  return generateTasks(mode, topic.cards, count, params, context, topic.languageResources.content[language]);
}

for (const language of languages) {
  it(`renders all eight modes and the matching exercise in ${language} regardless of UI language`, async () => {
    for (const mode of topic.modes) {
      const tasks = generate(mode, language, { level: 2, visualMode: "pairing", style: "verbal", enough: "on" });
      for (const task of mode.id === "compare_real_life" ? tasks.slice(0, 2) : tasks.slice(0, 1)) {
        const firstView = [];
        for (const ui of languages) {
          setUiLanguage(ui);
          await act(async () => root.render(<ComparisonRenderer
            task={task} mode={mode} sessionStatus="task_active" topicId="comparison"
            loadTopicFileUrl={async () => null}
            onCorrect={vi.fn()} onIncorrect={vi.fn()}
          />));
          const view = host.querySelector(`[lang="${language}"]`);
          expect(view.textContent, `${mode.id} in ${language}/${ui}`).toContain(task.instruction);
          expect(task.languageContext).toMatchObject({ contentLanguage: language, packageId: `comparison.${language}`, audio: "none" });
          if (language !== "ru") expect(view.textContent).not.toMatch(/[А-ЯЁа-яё]/);
          firstView.push(view.textContent);
        }
        expect(new Set(firstView).size).toBe(1);
      }
    }
  });
}

it("keeps scene solutions and one-to-one counts identical across lesson languages", () => {
  const mode = topic.modes.find(({ id }) => id === "compare_real_life");
  const results = languages.map((language) => {
    let seed = 42;
    const random = vi.spyOn(Math, "random").mockImplementation(() => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    });
    try {
      return generate(mode, language, { question: "mix", enough: "on" }, 60);
    } finally {
      random.mockRestore();
    }
  });
  const result = (task) => [task.image, task.mirror, task.left, task.right, task.correctAnswer, task.who, task.things, task.whyRight];
  expect(results[1].map(result)).toEqual(results[0].map(result));
  expect(results[2].map(result)).toEqual(results[0].map(result));
  expect(new Set(results[1].flatMap((t) => t.image ? [t.image] : [])).size).toBe(30);
  expect(results[2].find((t) => t.type === "compare_enough").messages).not.toHaveProperty("scene.item.apples");
});

it("reads the comparison left to right with language-specific number words", () => {
  const mode = topic.modes.find(({ id }) => id === "compare_first_number");
  const spoken = (language) => getVerdict({ ...generate(mode, language, {}, 1)[0], left: 21, right: 107, wordsVerdict: true });
  expect(spoken("en")).toBe("Twenty-one is less than one hundred and seven");
  expect(spoken("sl")).toBe("Enaindvajset je manj kot sto sedem");
});
