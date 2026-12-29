import { StoryQuizTargetText, getLineText } from "./storyQuizText";
import { reviewScore, firstTry } from "./StoryResult";
import { StoryReviewContext } from "@/features/reading/StoryReviewContext";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { describe, expect, it, vi } from "vitest";
import { generateTasks } from "./engine";
import { getSelectedReadingStories, getStoryQuizTargetMatches, isStoryQuizFunctionWord, mergeStoryQuizText, parseStoryQuizText, validateStoryQuizText } from "./storyQuiz";
import ReadingRenderer from "./index";
import { exercisesFor, nextOrder } from "./useForms";
import { illustratedSentences } from "./illustratedSentences";
import { useAppStore } from "@/core/store";

vi.mock("@/shared/hooks/useTopicFile", () => ({ useTopicFile: (_topic, path) => path ? `/preview/${path}` : null }));
const zip = await JSZip.loadAsync(await readFile("public/decks/reading_short_stories_v2.3.0.zip"));
const topic = JSON.parse(await zip.file("topic.json").async("string"));
const micro = topic.texts.filter((story) => story.storyStage === "micro");
const findTasks = generateTasks({ type: "story_quiz" }, topic, micro[0].id, {});
const readTasks = generateTasks({ type: "read_text" }, topic, micro[0].id, {});
const source = JSON.parse(await readFile("content/reading_short_stories/micro/stories.json", "utf8"));
const stripSyllables = (value) => value.replace(/(\p{L})-(?=\p{L})/gu, "$1");
// Most interaction checks use «Мяч под стулом»; the collection opens on «Книга на полке».
const ballFind = findTasks.filter((task) => task.textId === "micro_ball");
const ballRead = readTasks.find((task) => task.textId === "micro_ball");
const totalQuestions = source.reduce((n, story) => n + story.questions.length + (story.discussion ? 1 : 0), 0);

describe("micro-story content and staircase", () => {
  it("publishes exactly the source sentences and questions: search, then comprehension, then the talking point", () => {
    expect(micro.map((story) => story.id)).toEqual(source.map((story) => story.id));
    for (const entry of source) {
      const story = micro.find(s => s.id === entry.id);
      expect(story.lines.map(line => line.text)).toEqual(entry.lines.map(stripSyllables));
      expect(story.microLevel).toBe(entry.level);
      const questions = findTasks.filter(task => task.textId === entry.id).map(task => task.question);
      const expected = [...entry.questions.filter(q => q.kind === "find"), ...entry.questions.filter(q => q.kind === "gist")];
      expect(questions.map(q => q.prompt)).toEqual([...expected.map(q => q.prompt), entry.discussion.prompt]);
      expect(questions.map(q => q.kind)).toEqual([...expected.map(q => q.kind), "discuss"]);
      expected.forEach((q, index) => expect(new Set(questions[index].targets ?? [questions[index].target])).toEqual(new Set(q.targets)));
      expect(findTasks.find(task => task.textId === entry.id && task.type === "story_quiz_discuss").expectedAnswer).toBe(entry.discussion.answer);
    }
  });

  it("offers a search-only set that drops just the comprehension questions", () => {
    const searchOnly = generateTasks({ type: "story_quiz" }, topic, micro[0].id, { questionSet: "find" });
    const gist = source.reduce((n, story) => n + story.questions.filter(q => q.kind === "gist").length, 0);
    expect(gist).toBeGreaterThanOrEqual(30);
    expect(searchOnly).toHaveLength(totalQuestions - gist);
    expect(searchOnly.some(task => task.question.kind === "gist")).toBe(false);
    expect(searchOnly.filter(task => task.type === "story_quiz_discuss")).toHaveLength(16);
  });

  it("parses ?? as a comprehension question that still needs a fragment in the text", () => {
    const parsed = parseStoryQuizText("# Вода для кота\n\n?? Что Петя увидел в начале?\n+ нет воды\n\n?? Без ответа?");
    expect(parsed.groups[0].questions[0]).toMatchObject({ kind: "gist", prompt: "Что Петя увидел в начале?", target: "нет воды" });
    expect(parsed.valid).toBe(false);
    const merged = mergeStoryQuizText(topic.storyQuiz.defaultText, "# Вода для кота\n\n? Как зовут мальчика?\n+ Петя\n\n?? Что Петя увидел?\n+ нет воды");
    expect(merged).toContain("?? Что Петя увидел?\n+ нет воды");
  });
  it("starts with exactly 16 short stories and keeps legacy selection separate", () => {
    expect(getSelectedReadingStories(topic)).toHaveLength(16);
    expect(getSelectedReadingStories(topic, { storyStage: "extended" })).toHaveLength(12);
    expect(getSelectedReadingStories(topic, { selectedStories: ["help_mommy"] })).toHaveLength(16);
    expect(getSelectedReadingStories(topic, { selectedMicroStories: ["micro_book", "micro_ball"] }).map((story) => story.id))
      .toEqual(["micro_book", "micro_ball"]);
    expect(new Set(topic.texts.map((story) => story.title.ru)).size).toBe(28);
  });

  it("ships every question, a name first, valid normal and syllable targets, and 32 real frames", () => {
    expect(findTasks).toHaveLength(totalQuestions);
    const stories = topic.texts.map((story) => ({ ...story, title: story.title.ru }));
    expect(validateStoryQuizText(topic.storyQuiz.defaultText, stories, micro.map((story) => story.id)).errors).toEqual([]);
    const syllableStories = stories.map((story) => ({ ...story, lines: story.lines.map((line) => ({ text: line.syllableText ?? line.text })) }));
    expect(validateStoryQuizText(topic.storyQuiz.defaultText, syllableStories, micro.map((story) => story.id)).valid).toBe(true);
    const files = [];
    for (const story of micro) {
      expect(story.lines.length).toBeGreaterThanOrEqual(4);
      expect(story.lines.length).toBeLessThanOrEqual(5);
      if (story.id === "micro_alina_doll") {
        expect(story.lines[0].text).toBe("У Алины сегодня день рождения.");
      } else {
        expect(story.lines[0].text.startsWith(`${story.character} `)).toBe(true);
      }
      expect(story.images).toHaveLength(2);
      for (const frame of story.images) {
        expect(zip.file(frame.file), frame.file).not.toBeNull();
        if (!frame.crop) {
          expect(story.id).toBe("micro_alina_doll");
          files.push(frame.file);
          continue;
        }
        expect(frame.crop.left).toBeGreaterThanOrEqual(0);
        expect(frame.crop.top).toBeGreaterThanOrEqual(0);
        expect(frame.crop.left + frame.crop.width).toBeLessThanOrEqual(1);
        expect(frame.crop.top + frame.crop.height).toBeLessThanOrEqual(1);
        files.push(frame.file);
      }
      const tasks = findTasks.filter((task) => task.textId === story.id);
      expect(tasks.filter(task => task.question.kind === "find").length).toBeGreaterThanOrEqual(5);
      expect(tasks.filter(task => task.question.kind === "gist").length).toBeGreaterThanOrEqual(2);
      expect(tasks.map(task => task.type)).toEqual([...tasks.slice(0, -1).map(() => "story_quiz"), "story_quiz_discuss"]);
      expect(tasks[0].question.prompt).toMatch(/^Как зовут (мальчика|девочку)\?$/);
      expect(tasks[0].question.target).toBe(story.character);
    }
    expect(new Set(files).size).toBe(32);
  });

  it("rejects deleting or replacing the required first name question", () => {
    const changed = topic.storyQuiz.defaultText.replace("? Как зовут мальчика?\n+ Вова", "? Что Вова достал?\n+ мяч");
    const result = validateStoryQuizText(changed, topic.texts.map((story) => ({ ...story, title: story.title.ru })), ["micro_ball"]);
    expect(result.errors.some((error) => error.message.includes("Первым"))).toBe(true);
  });

  it("adds new default stories without discarding a child's old edited questions", () => {
    const old = "# Помощь маме\n\n? Мой вопрос?\n+ Вова";
    const merged = parseStoryQuizText(mergeStoryQuizText(topic.storyQuiz.defaultText, old));
    expect(merged.groups).toHaveLength(28);
    expect(merged.groups.find((group) => group.title === "Помощь маме").questions[0].prompt).toBe("Мой вопрос?");
    expect(merged.groups.find((group) => group.title === "Мяч под стулом").questions).toHaveLength(8);
    expect(mergeStoryQuizText(topic.storyQuiz.defaultText, "invalid edit")).toBe("invalid edit");
  });

  it("refreshes unchanged questions from the previous edition while keeping a child's edits", () => {
    const saved = topic.storyQuiz.previousDefaultTexts[0].replace("Куда закатился мяч?", "Где лежал мяч?");
    const merged = mergeStoryQuizText(topic.storyQuiz.defaultText, saved, topic.storyQuiz.previousDefaultTexts);
    expect(merged).toContain("Где лежал мяч?");
    expect(merged).toContain("Куда Вова наступил?");
    expect(merged).not.toContain("По какой дорожке гулял Вова?");
    const stories = topic.texts.map((story) => ({ ...story, title: story.title.ru }));
    // An actual three-question custom edit stays visible for adult correction;
    // it cannot silently bypass the new five-question minimum.
    expect(validateStoryQuizText(merged, stories, micro.map((story) => story.id)).valid).toBe(false);
    const tasks = generateTasks({ type: "story_quiz" }, topic, micro[0].id, { storyQuizText: saved });
    // The edited three-question «Мяч под стулом» is below the minimum, so that
    // story is skipped; every other story gets the current questions.
    const ball = source.find((story) => story.id === "micro_ball");
    expect(tasks).toHaveLength(totalQuestions - ball.questions.length - 1);
    expect(tasks.find((task) => task.textId === "micro_boots" && task.question.id === "q3").question.target).toBe("в грязь");
    const customInvalid = saved.replace("по грязной дорожке", "по дорожке");
    const preserved = mergeStoryQuizText(topic.storyQuiz.defaultText, customInvalid, topic.storyQuiz.previousDefaultTexts);
    expect(preserved).toContain("+ по дорожке");
    expect(validateStoryQuizText(preserved, stories, ["micro_boots"]).valid).toBe(false);
  });

  it("refreshes the whole saved default including renamed stories without obsolete headings", () => {
    const saved = topic.storyQuiz.previousDefaultTexts.at(-1);
    const merged = mergeStoryQuizText(topic.storyQuiz.defaultText, saved, topic.storyQuiz.previousDefaultTexts);
    const stories = topic.texts.map(s => ({ ...s, title: s.title.ru }));
    expect(validateStoryQuizText(merged, stories, micro.map(s => s.id)).errors).toEqual([]);
    expect(parseStoryQuizText(merged).groups).toHaveLength(28);
    expect(merged).toContain("# Котёнок");
    expect(merged).not.toContain("# Красный карандаш");
    expect(merged).not.toContain("# Корм для кота");
    expect(generateTasks({ type: "story_quiz" }, topic, micro[0].id, { storyQuizText: saved })).toHaveLength(totalQuestions);
  });
});


function mount(task, review = null) {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const callbacks = { onStoryForm: vi.fn(), onCorrect: vi.fn(), onIncorrect: vi.fn(), onQualityAnswer: vi.fn(), onAdvance: vi.fn() };
  act(() => root.render(createElement(StoryReviewContext.Provider, { value: review }, createElement(ReadingRenderer, { task, topicId: topic.meta.id, sessionParams: {}, ...callbacks }))));
  return { container, ...callbacks, close() { act(() => root.unmount()); container.remove(); } };
}

function click(container, label) {
  const button = [...container.querySelectorAll("button")].find((item) => item.textContent.trim() === label || item.getAttribute("aria-label") === label);
  expect(button, label).toBeTruthy();
  act(() => button.click());
}

describe("micro-story reading support", () => {
  it("keeps the full text but renders no pictures until requested", () => {
    const h = mount(ballFind[0]);
    try {
      expect(h.container.textContent).toContain("Вова играл с мячом.");
      expect(h.container.querySelectorAll("img")).toHaveLength(0);
      click(h.container, "Вова");
      click(h.container, "Ответить");
      expect(h.onCorrect).toHaveBeenCalledWith("micro_ball", "q1", expect.objectContaining({ autoAdvance: true }));
      expect(h.onQualityAnswer).not.toHaveBeenCalled();
    } finally { h.close(); }
  });

  it("retains picture assistance after hiding pictures and after a wrong answer", () => {
    const h = mount(ballFind[0]);
    try {
      click(h.container, "Показать картинки");
      expect(h.container.querySelectorAll("img")).toHaveLength(2);
      expect(h.container.querySelectorAll("figcaption")).toHaveLength(0);
      click(h.container, "Скрыть картинки");
      click(h.container, "играл");
      click(h.container, "Ответить");
      expect(h.onIncorrect).toHaveBeenCalled();
      click(h.container, "Вова");
      click(h.container, "Ответить");
      expect(h.onQualityAnswer).toHaveBeenCalledWith("prompted", "micro_ball", "q1");
      expect(h.onCorrect).not.toHaveBeenCalled();
    } finally { h.close(); }
  });

  it("lets the adult record no oral answer without treating it as correct", () => {
    const h = mount({ ...ballFind[0], type: "story_quiz_discuss", question: { id: "oral", kind: "discuss", prompt: "Обсудим рассказ?" } });
    try {
      expect(h.container.querySelectorAll("img")).toHaveLength(0);
      expect(h.container.textContent).toContain("Вова играл с мячом.");
      click(h.container, "Пока нет ответа");
      expect(h.onQualityAnswer).toHaveBeenCalledWith("none", "micro_ball", "oral");
      expect(h.onCorrect).not.toHaveBeenCalled();
    } finally { h.close(); }
  });
});

describe("questions inside the micro-story reader", () => {
  it("reads the story on demand but keeps questions and answer feedback silent", () => {
    const clips = [];
    vi.stubGlobal("Audio", class {
      constructor(url) { this.url = url; clips.push(this); }
      play = vi.fn(() => Promise.resolve());
      pause = vi.fn();
    });
    const h = mount(ballRead);
    try {
      click(h.container, "Прочитать вслух");
      expect(clips[0].url).toBe("/audio/micro-stories/micro_ball/1.mp3?v=3");
      expect(clips[0].play).toHaveBeenCalledOnce();
      act(() => clips[0].onended());
      expect(clips[1].url).toBe("/audio/micro-stories/micro_ball/2.mp3?v=3");
      click(h.container, "Вопросы");
      expect(clips[1].pause).toHaveBeenCalled();
      act(() => clips[1].onended());
      expect(h.container.querySelector('[aria-label="Повторить вопрос"]')).toBeNull();
      click(h.container, "Вова");
      click(h.container, "Дальше");
      expect(h.container.querySelector("#micro-current-question").textContent).toBe(ballRead.storyQuestions[1].prompt);
      expect(clips).toHaveLength(2);
    } finally {
      h.close();
      vi.unstubAllGlobals();
    }
  });

  it("grades a single tap and records wrong choices without a submit step", () => {
    const h = mount(ballRead);
    try {
      click(h.container, "Вопросы");
      expect(h.container.textContent).not.toContain("Ответить");
      click(h.container, "мячом");
      expect(h.container.querySelector(".story-quiz__word--miss")).toBeTruthy();
      expect(h.container.querySelectorAll(".micro-answer-history li")).toHaveLength(0);
      click(h.container, "Вова");
      const answer = h.container.querySelector(".micro-answer-history li");
      expect(answer.dataset.attempts).toBe("2");
      expect(answer.dataset.firstAnswer).toBe("мячом");
      expect(answer.dataset.assisted).toBe("false");
      expect(answer.textContent).toContain("первый ответ «мячом»");
      expect(h.container.querySelectorAll(".story-quiz__word--found")).toHaveLength(1);
      click(h.container, "Дальше");
      expect(h.container.querySelector(".story-quiz__word--found")).toBeNull();
      // One tap on the meaningful word records the whole answer phrase.
      click(h.container, "мячом");
      expect(h.container.querySelector(".micro-answer-history li:last-child").dataset.attempts).toBe("1");
      expect(h.container.querySelector(".micro-answer-history li:last-child").dataset.firstAnswer).toBe("с мячом");
      expect([...h.container.querySelectorAll(".story-quiz__word--found")].map((b) => b.textContent)).toEqual(["с", "мячом"]);
    } finally { h.close(); }
  });

  it("shows every word as its own identical button, so the layout never outlines an answer", () => {
    for (const task of readTasks) {
      const h = mount(task);
      try {
        click(h.container, "Вопросы");
        const words = [...h.container.querySelectorAll(".story-quiz__word")];
        expect(words.length).toBeGreaterThan(10);
        expect(words.every((b) => !/\s/.test(b.textContent) && b.className === "story-quiz__word")).toBe(true);
      } finally { h.close(); }
    }
  });

  it("gives a 'you are close' hint for a preposition inside the answer and accepts the noun", () => {
    const h = mount(ballRead);
    try {
      click(h.container, "Вопросы");
      for (let i = 0; i < 2; i += 1) {
        click(h.container, h.container.querySelector("#micro-current-question").textContent === "Как зовут мальчика?" ? "Вова" : "мячом");
        click(h.container, "Дальше");
      }
      expect(h.container.querySelector("#micro-current-question").textContent).toBe("Куда закатился мяч?");
      click(h.container, "под");
      expect(h.container.querySelector("[role=status]").textContent).toBe("Ты рядом. Выбери другое слово здесь же.");
      click(h.container, "стул");
      const answer = h.container.querySelector(".micro-answer-history li:last-child");
      expect(answer.querySelector("strong").textContent).toBe("под стул");
      expect(answer.dataset.attempts).toBe("2");
      expect(answer.dataset.firstAnswer).toBe("под");
    } finally { h.close(); }
  });

  it("adds the questions to an already saved reading task from the previous app version", () => {
    const records = useAppStore.getState().topicRecords;
    useAppStore.setState({ topicRecords: [topic] });
    const cached = { ...ballRead, storyQuestions: undefined };
    const h = mount(cached);
    try {
      click(h.container, "Вопросы");
      expect(h.container.querySelector("#micro-current-question").textContent).toBe("Как зовут мальчика?");
      click(h.container, "Вова");
      expect(h.container.querySelectorAll(".micro-answer-history li")).toHaveLength(1);
    } finally { h.close(); useAppStore.setState({ topicRecords: records }); }
  });
  it("keeps every found question and actual answer through all agreed stories", () => {
    expect(readTasks).toHaveLength(16);
    for (const task of readTasks) {
      const h = mount(task);
      try {
        // One big frame on the reading spread; no pictures during questions.
        expect(h.container.querySelectorAll(".msr-frame img")).toHaveLength(1);
        click(h.container, "Вопросы");
        expect(h.container.querySelectorAll("img")).toHaveLength(0);
        const questions = task.storyQuestions.filter((q) => q.kind !== "discuss");
        expect(questions.length).toBeGreaterThanOrEqual(7);
        const found = [];
        for (const [index, question] of questions.entries()) {
          expect(h.container.querySelector("#micro-current-question").textContent).toBe(question.prompt);
          // Tap one meaningful word that lies inside an accepted answer in the text.
          let button = null;
          for (const para of h.container.querySelectorAll(".story-quiz__text .reading-flow-para")) {
            const [match] = getStoryQuizTargetMatches(para.textContent, question.targets ?? question.target);
            if (!match) continue;
            let offset = 0;
            for (const node of para.childNodes) {
              const length = node.textContent.length;
              if (node.matches?.(".story-quiz__word") && offset >= match.start && offset < match.end && !isStoryQuizFunctionWord(node.textContent)) { button = node; break; }
              offset += length;
            }
            if (button) break;
          }
          expect(button, question.prompt).toBeTruthy();
          const label = button.textContent;
          act(() => button.click());
          found.push([question.prompt, label]);
          expect(h.container.querySelectorAll(".micro-answer-history li")).toHaveLength(index + 1);
          for (const [prompt, answer] of found) {
            expect(h.container.querySelector(".micro-answer-history").textContent).toContain(prompt);
            expect(h.container.querySelector(".micro-answer-history").textContent).toContain(answer);
          }
          expect(h.onAdvance).not.toHaveBeenCalled();
          click(h.container, "Дальше");
        }
        expect(h.container.querySelector(".msr-bubble__kind").textContent).toBe("Поговорим");
        click(h.container, "Окончания");
        expect(h.container.querySelectorAll(".micro-answer-history li")).toHaveLength(questions.length + 1);
        expect(h.container.querySelectorAll(".story-quiz__word")).toHaveLength(0);
        // The end of the story: the found answers as a chain for retelling.
        expect(h.container.querySelector(".msr--done")).toBeNull();
        expect(h.container.querySelectorAll(".msr-options-grid button")).toHaveLength(4);
      } finally { h.close(); }
    }
  });

  it("retains answers and the active question after an incorrect tap and a return to reading", () => {
    const h = mount(ballRead);
    try {
      click(h.container, "Вопросы");
      click(h.container, "играл");
      expect(h.container.querySelector("[role=status]").textContent).toContain("Мы ищем имя мальчика");
      expect(h.container.querySelectorAll(".micro-answer-history li")).toHaveLength(0);
      click(h.container, "Вова");
      click(h.container, "Дальше");
      click(h.container, "Рассказ");
      expect(h.container.querySelectorAll(".micro-answer-history li")).toHaveLength(1);
      click(h.container, "Вопросы");
      expect(h.container.querySelector("#micro-current-question").textContent).toBe("С чем играл Вова?");
      click(h.container, "мячом");
      expect(h.container.querySelectorAll(".micro-answer-history li")).toHaveLength(2);
      expect(h.container.querySelector(".micro-answer-history li:last-child").dataset.assisted).toBe("true");
    } finally { h.close(); }
  });

  it("keeps attempts and help out of the child's screen, in the adult sheet behind the lock", () => {
    const h = mount(ballRead);
    try {
      click(h.container, "Вопросы");
      expect(h.container.querySelectorAll(".msr-track__dot")).toHaveLength(ballRead.storyQuestions.length);
      click(h.container, "играл");
      click(h.container, "Вова");
      const sheet = h.container.querySelector(".msr-adult");
      expect(sheet.hidden).toBe(true);
      click(h.container, "Для взрослого");
      expect(sheet.hidden).toBe(false);
      expect(sheet.textContent).toContain("Попыток: 2");
      expect(sheet.textContent).toContain("Для разговора: «Зачем Вова достал мяч?»");
      click(h.container, "Закрыть");
      expect(sheet.hidden).toBe(true);
    } finally { h.close(); }
  });

  it.each(topic.texts.filter(t => t.storyStage === "extended"))("keeps the original reader for $id", (text) => {
    expect(illustratedSentences(text)).toBeNull();
  });

  it.each(micro)("shows a distinct picture for every sentence in $id", (text) => {
    const h = mount({ type: "read_text", textId: text.id, text, storyQuestions: [] });
    try {
      const lines = [...h.container.querySelectorAll("button.msr-line")];
      expect(lines.map(line => line.textContent).join(" ")).toBe(text.lines.map(line => line.text).join(" "));
      const scene = () => h.container.querySelector(".msr-frame img");
      expect(h.container.querySelector("input[type=range]")).toBeNull();
      const pictures = new Set();
      for (const line of lines) {
        act(() => line.click());
        expect(h.container.querySelector(".msr-line.is-faded")).toBeNull();
        expect(line.getAttribute("aria-pressed")).toBe("true");
        expect(scene().getAttribute("alt")).toBe(line.textContent);
        const file = scene().getAttribute("src").replace("/preview/", "");
        expect(zip.file(file), file).not.toBeNull();
        pictures.add(file);
      }
      expect(pictures.size).toBe(lines.length);
      click(h.container, "Без картинок");
      expect(scene()).toBeNull();
      act(() => lines[0].click());
      expect(scene()).toBeNull();
      click(h.container, "С картинками");
      expect(scene().getAttribute("alt")).toBe(lines[0].textContent);
    } finally { h.close(); }
  });

  it("keeps the reading preference and resets the sentence across stories in syllable mode", () => {
    const container = document.createElement("div");
    const root = createRoot(container);
    const render = (task) => act(() => root.render(createElement(ReadingRenderer, {
      task, topicId: topic.meta.id, sessionParams: { textStyle: "syllables" },
    })));
    try {
      render(ballRead);
      act(() => container.querySelectorAll(".msr-line")[2].click());
      click(container, "Без картинок");
      render(readTasks[0]);
      expect(container.querySelector(".msr-frame img")).toBeNull();
      click(container, "С картинками");
      expect(container.querySelector(".msr-line.is-now").textContent).toBe(micro[0].lines[0].syllableText);
      expect(container.querySelector(".msr-frame img").getAttribute("alt")).toBe(micro[0].lines[0].text);
    } finally { act(() => root.unmount()); }
  });

  it("can enter distraction-free reading and exit from the questions", () => {
    const h = mount(ballRead);
    try {
      click(h.container, "На весь экран");
      expect(h.container.querySelector(".msr-host.is-expanded")).toBeTruthy();
      click(h.container, "Вопросы");
      click(h.container, "Выйти из полноэкранного режима");
      expect(h.container.querySelector(".msr-host.is-expanded")).toBeNull();
      expect(h.container.querySelector("#micro-current-question")).toBeTruthy();
    } finally { h.close(); }
  });

  it("uses the original pictures for an older story under the same id", () => {
    const h = mount({ ...ballRead, text: { ...ballRead.text, lines: ballRead.text.lines.slice(1) } });
    try {
      expect(h.container.querySelector(".msr-frame img").getAttribute("src")).toContain("micro_ball_1");
      expect(h.container.querySelector("input[type=range]")).toBeNull();
      const lines = [...h.container.querySelectorAll(".msr-line")];
      act(() => lines.at(-1).click());
      expect(lines.at(-1).className).toContain("is-now");
      expect(lines[0].className).toBe("msr-line");
      expect(h.container.querySelector(".msr-frame img").getAttribute("src")).toContain("micro_ball_2");
    } finally { h.close(); }
  });
});

it("supports the legacy 2.0.8 independent series with shared story frames", async () => {
  const zip = await JSZip.loadAsync(await readFile("public/decks/reading_short_stories_v2.0.8.zip"));
  const topic = JSON.parse(await zip.file("topic.json").async("string"));
  const mode = topic.modes.find((item) => item.id === "story_forms");
  const tasks = generateTasks(mode, topic, null, { selectedMicroStories: ["micro_cookies"] });
  expect(tasks).toHaveLength(8);
  expect(new Set(tasks.map((task) => task.card.storyId)).size).toBe(5);
  expect(tasks.every((task, index) => task.card.storyId !== tasks[index - 1]?.card.storyId)).toBe(true);
  for (const { card, frame } of tasks) {
    const story = topic.texts.find((text) => text.id === card.storyId);
    expect(frame).toBe(story.images[card.frame]);
    expect(story.lines.map((line) => line.text)).toContain(card.sentence.replace("{blank}", card.answer));
  }
  expect(zip.file(tasks.find((task) => task.card.id === "doll_alina").card.audio)).not.toBeNull();
  const cases = generateTasks(mode, topic, null, { formsSkill: "case" });
  expect(cases).toHaveLength(6);
  expect(cases.every((task) => task.card.skill === "case")).toBe(true);
});

describe("Micro story forms inside the existing reader", () => {
  it("uses every sentence and offers four distinct answers per item", () => {
    const stories = readTasks.filter(task => task.text?.storyStage === "micro");
    expect(stories).toHaveLength(16);
    for (const task of stories) {
      const items = exercisesFor(task);
      expect(items, task.textId).toHaveLength(6);
      expect(new Set(items.map(item => item.line)).size).toBe(task.text.lines.length);
      for (const item of items) {
        expect(new Set(item.ends).size).toBe(4);
        expect(task.text.lines[item.line].text).toContain(item.cue);
      }
    }
  });

  it("ships an MP3 asset for each illustrated sentence", async () => {
    const paths = micro.flatMap(story => story.lines.map((_, i) =>
      `public/audio/micro-stories/${story.id}/${i + 1}.mp3`));
    expect(new Set(paths).size).toBe(76);
    for (const path of paths) {
      const file = await readFile(path);
      expect(file.length, path).toBeGreaterThan(1000);
      const tag = file.toString("ascii", 0, 3) === "ID3";
      const frame = file[0] === 255 && (file[1] & 224) === 224;
      expect(tag || frame, path).toBe(true);
    }
  });

  it("moves all four options after each miss", () => {
    let order = nextOrder();
    for (let i = 0; i < 50; i++) {
      const next = nextOrder(order);
      expect([...next].sort()).toEqual([0, 1, 2, 3]);
      expect(next.every((n, j) => order[j] !== n)).toBe(true);
      order = next;
    }
  });

  it("can go straight to grammar, records attempts, and speaks only on success", () => {
    vi.useFakeTimers();
    const play = vi.fn(() => Promise.resolve());
    vi.stubGlobal("Audio", class { play = play; pause() {} });
    const h = mount(ballRead);
    try {
      click(h.container, "Тренировка окончаний");
      const labels = () => [...h.container.querySelectorAll(".msr-options-grid button")].map(b => b.textContent);
      const before = labels();
      expect(before).toHaveLength(4);
      click(h.container, "мячу");
      expect(play).not.toHaveBeenCalled();
      act(() => vi.advanceTimersByTime(350));
      expect(labels().every((s, i) => s !== before[i])).toBe(true);
      click(h.container, "мячом");
      expect(play).toHaveBeenCalledOnce();
      expect(h.onStoryForm.mock.calls.map(([attempt]) => attempt.correct)).toEqual([false, true]);
      expect(h.onAdvance).not.toHaveBeenCalled();
      click(h.container, "Дальше");
      click(h.container, "Только окончания");
      expect(labels()).toContain("л");
      click(h.container, "Читать рассказ");
      expect(h.container.querySelector(".msr-lines")).toBeTruthy();
    } finally {
      h.close();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    }
  });
});

it("waits for an explicit next-story action on the last solved form", () => {
  vi.stubGlobal("Audio", class { play() { return Promise.resolve(); } pause() {} });
  const h = mount(ballRead);
  try {
    click(h.container, "Тренировка окончаний");
    for (const [i, item] of exercisesFor(ballRead).entries()) {
      click(h.container, item.stem + item.ends[0]);
      if (i < 5) click(h.container, "Дальше");
    }
    expect(h.onAdvance).not.toHaveBeenCalled();
    const next = h.container.querySelector(".msr-complete .msr-btn");
    expect(next.textContent).toContain("Следующий рассказ");
    act(() => next.click());
    expect(h.onAdvance).toHaveBeenCalledOnce();
  } finally { h.close(); vi.unstubAllGlobals(); }
});

it("counts each first answer once and rounds the video threshold up", () => {
  const questions = [...Array.from({ length: 7 }, (_, id) => ({ id })), { kind: "discuss" }];
  let progress = firstTry("questions", 1, false)({});
  for (let i = 0; i < 7; i++) progress = firstTry("questions", i, true)(progress);
  for (let i = 0; i < 6; i++) progress = firstTry("forms", i, i !== 0)(progress);
  expect(reviewScore(progress, questions, 6, 80)).toEqual({ correct: 11, total: 13, needed: 11 });
});

it("waits for the last recording, allows retry, and keeps a below-threshold result after PIN cancellation", () => {
  let audio;
  vi.stubGlobal("Audio", class { constructor() { audio = this; } play() { return Promise.resolve(); } pause() {} });
  const review = { progress: {}, bar: 100, approved: true, student: { id: "kid", rewardVideos: ["video"] },
    record: (_, update) => { review.progress = update(review.progress); } };
  const h = mount({ ...ballRead, storyQuestions: [ballRead.storyQuestions[0], ballRead.storyQuestions.at(-1)] }, review);
  try {
    for (const label of ["Вопросы", "играл", "Вова", "Дальше", "Окончания"]) click(h.container, label);
    for (const [i, item] of exercisesFor(ballRead).entries()) {
      click(h.container, item.stem + item.ends[0]);
      if (i < 5) click(h.container, "Дальше");
    }
    expect(h.container.querySelector(".msr-result")).toBeNull();
    expect(h.container.querySelector('.msr-controls [aria-label="Следующий рассказ"]').disabled).toBe(true);
    act(() => audio.onerror());
    click(h.container, "Повторить");
    act(() => audio.onended());
    expect(h.container.querySelector(".msr-result strong").textContent).toBe("6 из 7");
    click(h.container, "Включить видео по PIN");
    click(h.container, "Отмена");
    expect(review.progress.used).toBeUndefined();
    expect(h.onAdvance).not.toHaveBeenCalled();
    click(h.container, "Следующий рассказ");
    expect(h.onAdvance).toHaveBeenCalledOnce();
  } finally { h.close(); vi.unstubAllGlobals(); }
});

it.each(["normal", "syllables"])("highlights the entire answer from every meaningful word (%s)", textStyle => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement("div");
  const root = createRoot(container);
  try {
    for (const { storyQuestions, text } of readTasks) {
      for (const question of storyQuestions.filter(q => q.kind !== "discuss")) {
        const targets = question.targets ?? [question.target];
        expect(targets, question.prompt).toHaveLength(1);
        const expected = targets[0].toLowerCase().replace(/!$/, "");
        let hits = 0;
        for (const line of text.lines) {
          const value = getLineText(line, textStyle);
          for (const match of getStoryQuizTargetMatches(value, targets)) {
            let selection;
            const render = answered => act(() => root.render(<StoryQuizTargetText
              lines={[line]} target={targets} textStyle={textStyle} answered={answered}
              selection={selection} onSelect={candidate => { selection = candidate; }} />));
            render(false);
            let offset = 0;
            for (const node of [...container.querySelector("p").childNodes]) {
              const start = offset;
              offset += node.textContent.length;
              if (node.tagName !== "BUTTON" || start < match.start || start >= match.end || isStoryQuizFunctionWord(node.textContent)) continue;
              selection = null;
              render(false);
              act(() => node.click());
              expect(selection?.isTarget, question.prompt).toBe(true);
              expect(stripSyllables(selection.answerText).toLowerCase()).toBe(expected);
              render(true);
              const highlighted = [...container.querySelectorAll(".story-quiz__word--found, .story-quiz__gap--found")]
                .map(el => el.textContent).join("");
              expect(stripSyllables(highlighted).toLowerCase(), question.prompt).toBe(expected);
              hits++;
            }
          }
        }
        expect(hits, question.prompt).toBeGreaterThan(0);
      }
    }
  } finally { act(() => root.unmount()); }
});

it("toggles the text and advances from reading to gaps, ordering and the next poem", () => {
  const {container, close} = mount({type: "verses", verseIndex: 0});
  const get = selector => container.querySelector(selector);
  const click = selector => act(() => get(selector).click());
  try {
    expect(get(".msr-title").textContent).toBe("Кукла");
    expect(get(".vp-excerpt").textContent).toBe("Отрывок");
    click('[aria-label="Скрыть текст"]');
    expect(get(".msr-page")).toBeNull();
    expect(get(".vp-art img")).toBeTruthy();
    click('[aria-label="Показать текст"]');
    expect(get(".vp-line")).toBeTruthy();
    click(".msr-btn");
    expect(get(".verse-gap")).toBeTruthy();
    click(".msr-btn");
    expect(get(".verse-choice")).toBeTruthy();
    click(".msr-btn");
    expect(get(".msr-title").textContent).toBe("Петушок");
    expect(get(".vp-eye")).toBeTruthy();
  } finally {
    close();
  }
});
