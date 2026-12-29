import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const renderer = await readFile(new URL("./renderer.js", import.meta.url), "utf8");
const sessionScreen = await readFile(new URL("../../src/features/session/SessionScreen.jsx", import.meta.url), "utf8");
const paramsScreen = await readFile(new URL("../../src/features/session/ParamsScreen.jsx", import.meta.url), "utf8");
const topic = JSON.parse(await readFile(new URL("./topic.json", import.meta.url), "utf8"));
const vectors = {
  up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0],
  up_left: [-1, -1], up_right: [1, -1], down_left: [-1, 1], down_right: [1, 1],
};

test("the bundled drawing renderer is valid JavaScript", () => {
  assert.doesNotThrow(() => new Function(renderer));
});

test("listening navigator shows the command if neither recording nor speech synthesis can play", () => {
  assert.match(renderer, /const canVoice = canSpeak \|\| canPlayRecording;/);
  assert.match(renderer, /const usesAuditoryPrompt = isListening && canVoice;/);
  assert.match(renderer, /usesAuditoryPrompt\s*\? h\("button"/);
  assert.match(renderer, /Озвучка недоступна — команда показана текстом/);
});

test("navigator keeps a wrong-answer trace visible before retrying the task", () => {
  const feedbackStart = renderer.indexOf('setResult("miss")');
  const retryStart = renderer.indexOf("onMistake?.(task.conceptId, task.card?.id)");
  assert.ok(feedbackStart >= 0, "wrong result is rendered");
  assert.ok(retryStart > feedbackStart, "retry is reported after feedback is rendered");
  assert.match(renderer, /window\.setTimeout\([\s\S]{0,220}onMistake\?\.\(task\.conceptId, task\.card\?\.id\)[\s\S]{0,80}\}, 520\)/);
});

test("learning flash cards start predictably and choice exercises retain four cardinal directions", () => {
  assert.match(renderer, /const BASIC_NAVIGATOR_DIRECTIONS = \["up", "right", "down", "left"\];/);
  assert.match(renderer, /const \[index, setIndex\] = useState\(0\);/);
});

test("a dictation error preserves the completed part of the drawing", () => {
  assert.match(sessionScreen, /const keepsDictationCanvasOnMistake = topicRecord\.meta\.id === "symmetry_draw"/);
  assert.match(sessionScreen, /\["graphic_dictation", "coordinate_dictation"\]\.includes\(currentTask\?\.type\)/);
  assert.match(sessionScreen, /const rendererTaskKey = [^;]*: keepsDictationCanvasOnMistake \|\|[^?;]*\? String\(taskIndex\)\s*:/);
});

test("key and rocket use complete, continuous dictation contours", () => {
  const endOf = (card) => {
    if (card.taskKind === "coordinate") return card.points.at(-1);
    return card.commands.reduce((point, command) => ({
      col: point.col + vectors[command.direction][0] * command.cells,
      row: point.row + vectors[command.direction][1] * command.cells,
    }), { ...card.start });
  };

  for (const id of ["dictation_key", "coordinate_key", "coordinate_rocket"]) {
    const card = topic.cards.find((item) => item.id === id);
    assert.deepEqual(endOf(card), card.start, `${id} closes at its start point`);
  }

  const rocket = topic.cards.find((item) => item.id === "coordinate_rocket");
  assert.deepEqual(rocket.points, [
    { col: 8, row: 4 }, { col: 8, row: 8 }, { col: 9, row: 9 }, { col: 7, row: 9 },
    { col: 6, row: 8 }, { col: 5, row: 9 }, { col: 3, row: 9 }, { col: 4, row: 8 },
    { col: 4, row: 4 }, { col: 6, row: 1 },
  ]);
});

test("every figure-building mode has a complete three-level card pool", () => {
  for (const taskKind of ["mirror", "repeat", "dictation", "coordinate"]) {
    const cards = topic.cards.filter((card) => card.taskKind === taskKind);
    assert.ok(cards.length > 0, `${taskKind} has cards`);
    for (const difficulty of ["starter", "reinforce", "challenge"]) {
      assert.ok(cards.filter((card) => card.difficulty === difficulty).length >= 6, `${taskKind}/${difficulty} has at least six figures`);
    }
  }
});

test("worksheet references add the complete complex repeat figure set", () => {
  const ids = ["repeat_duck_worksheet", "repeat_seahorse_worksheet", "repeat_crocodile_worksheet", "repeat_cactus_worksheet", "repeat_person_worksheet", "repeat_squirrel_worksheet", "repeat_elephant_worksheet", "repeat_bull_worksheet"];
  for (const id of ids) {
    const card = topic.cards.find((item) => item.id === id);
    assert.equal(card?.taskKind, "repeat", `${id} is a repeat card`);
    assert.equal(card?.difficulty, "challenge", `${id} stays in the advanced pool`);
    assert.ok(card.sourcePaths.flat().length >= 6, `${id} contains a drawable trace`);
  }
  assert.equal(topic.cards.find((card) => card.id === "repeat_seahorse_worksheet")?.label, "Утка с хвостом");
});

test("repeat worksheets use the standard vector grid style without numbered hint points", () => {
  assert.doesNotMatch(renderer, /BLACK_LINE_TRACES|traceImage|__MirocardTraceImages/);
  assert.match(renderer, /sourcePaths\.map\(\(path, index\) => h\("path", \{ key: `source-\$\{index\}`/);
  assert.match(renderer, /showHint \? targetPaths\.map\(\(path, index\) => h\("path", \{ key: `hint-line-\$\{index\}`/);
  assert.match(renderer, /showHint \? hintPoints\.map\(\(point, index\) => h\("circle", \{ key: `hint-point-\$\{index\}`/);
});

test("the figure difficulty control is shown in every specialized drawing settings screen", () => {
  assert.match(paramsScreen, /function FigureDifficultyParam/);
  assert.equal((paramsScreen.match(/<FigureDifficultyParam\b/g) ?? []).length, 2);
  assert.match(paramsScreen, /<SymmetryDrawPrintParams topicRecord=\{topicRecord\} mode=\{mode\} params=\{params\} \/>/);
  assert.match(paramsScreen, /figureCountLabel\(count\)/);
  assert.match(paramsScreen, /figure-difficulty-option__count/);
  assert.match(paramsScreen, /getFigureDifficultyRecommendation/);
});

test("all figure geometry stays inside its printable grid", () => {
  for (const card of topic.cards) {
    if (card.taskKind === "repeat") {
      for (const point of card.sourcePaths.flat()) {
        assert.ok(point.col >= 0 && point.col <= card.axisCol && point.row >= 0 && point.row <= card.rows, `${card.id} repeat point is in bounds`);
      }
    }
    if (card.taskKind === "coordinate") {
      for (const point of card.points) {
        assert.ok(point.col >= 0 && point.col <= card.columns && point.row >= 0 && point.row <= card.rows, `${card.id} coordinate is in bounds`);
      }
    }
    if (card.taskKind === "dictation") {
      let point = { ...card.start };
      for (const command of card.commands) {
        const vector = vectors[command.direction];
        assert.ok(vector, `${card.id} has a supported direction`);
        point = { col: point.col + vector[0] * command.cells, row: point.row + vector[1] * command.cells };
        assert.ok(point.col >= 0 && point.col <= card.columns && point.row >= 0 && point.row <= card.rows, `${card.id} command endpoint is in bounds`);
      }
    }
  }
});

test("drawing grids do not end a stroke on pointerleave (iPad Safari fires it mid-stroke)", () => {
  assert.doesNotMatch(renderer, /onPointerLeave:/);
  assert.match(renderer, /onPointerCancel: cancelGesture/);
});

test("the dictation shows no step counter and does not give the figure away before the end", () => {
  assert.doesNotMatch(renderer, /Шаг \$\{|dictation-card__title|dictation__hint-fab/);
  assert.match(renderer, /finished\s*\? `Получился рисунок: \$\{shape\.label\}`/);
});

test("a tap or a system cancel in the navigator is not an answer", () => {
  const navigator = renderer.slice(renderer.indexOf("function NavigatorPracticeTask"), renderer.indexOf("function NavigatorLearningArrow"));
  assert.match(navigator, /if \(moveLength < \(isGridRoute \? \.5 : 1\)\) \{\s*setTrail\(null\);\s*return;/);
  assert.match(navigator, /onPointerCancel: cancelGesture/);
  const cancel = navigator.slice(navigator.indexOf("function cancelGesture"), navigator.indexOf("function finishGesture"));
  assert.doesNotMatch(cancel, /resolve\(|retryAfterMistake/);
});

test("the child's navigator screens carry no second streak and no notes for the adult", () => {
  assert.doesNotMatch(renderer, /navigator__star|добавить диагонали|Когда запомнишь/);
});

test("the dictation shows how many lines are left away from the command", () => {
  assert.match(renderer, /className: "dictation__feedback" \},\s*h\(LinesLeft, \{ done: completed\.length, total: steps\.length \}\)/);
  assert.match(renderer, /Осталось линий: \$\{left\}/);
});
