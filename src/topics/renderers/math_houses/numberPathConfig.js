export const NUMBER_COMPOSITION_TITLE = { ru: "Состав числа", en: "Number Composition" };
export const NUMBER_COMPOSITION_ICON = "media/icons/math_composition.svg";
export const NUMBER_PATH_ICON = "media/icons/number_path.svg";
export const NUMBER_PATH_NUMBERS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const MIN_PATH_NUMBER = 3;
const MAX_PATH_NUMBER = 19;
// The topic is number composition up to 10; 11…19 (crossing ten) is the adult's choice.
const DEFAULT_MAX_PATH_NUMBER = 10;
const SMALL_BOARD_THROUGH = 5;

export const MATH_HOUSE_MODES = [
  {
    id: "math_houses_practice",
    type: "math_houses_practice",
    evaluation: "auto",
    ui: { title: "Домики числа", instruction: "Работай с домиком числа", icon: "media/icons/math_houses.svg" },
    params: {
      subtype: {
        type: "enum", label: { ru: "Задание" }, default: "fill",
        values: ["fill", "read", "recall", "selective"],
        labels: { ru: { fill: "Дополняю", read: "Читаю", recall: "Вспоминаю", selective: "Выборочно" } },
      },
      hiddenWindows: {
        type: "number", min: 1, max: 6, default: 1, label: { ru: "Скрытых окон" },
        showWhen: { subtype: "selective" },
      },
      shufflePairs: {
        type: "boolean", default: false, label: { ru: "Перемешивать пары" },
        hint: { ru: "Не показывать пары подряд по порядку" }, showWhen: { subtype: "selective" },
      },
    },
  },
  {
    id: "math_houses_grow",
    type: "math_houses_grow",
    evaluation: "auto",
    ui: { title: "Растущий домик", instruction: "Вспомни все пары числа", icon: "media/icons/math_houses_grow.svg" },
  },
];

export const NUMBER_PATH_MODE = {
  id: "number_path",
  type: "number_path",
  evaluation: "auto",
  loop: true,
  allCards: true,
  hideConceptPicker: true,
  paramsScope: "mode",
  ui: {
    title: "Числовая дорожка",
    instruction: "Нажимай на соседние клетки с нужной суммой.",
    icon: NUMBER_PATH_ICON,
  },
  params: {
    minNumber: {
      type: "number", min: MIN_PATH_NUMBER, max: MAX_PATH_NUMBER, default: MIN_PATH_NUMBER,
      label: { ru: "Минимальное число", sl: "Najmanjše število", en: "Smallest number" },
    },
    maxNumber: {
      type: "number", min: MIN_PATH_NUMBER, max: MAX_PATH_NUMBER, default: DEFAULT_MAX_PATH_NUMBER,
      label: { ru: "Максимальное число", sl: "Največje število", en: "Largest number" },
    },
    boardSize: {
      type: "enum",
      label: { ru: "Сложность" },
      values: [5, 10, 14],
      labels: {
        ru: { 5: "Начальная · 5 × 5", 10: "Средняя · 10 × 10", 14: "Продвинутая · 10 × 14 / 14 × 10" },
        sl: { 5: "Začetna · 5 × 5", 10: "Srednja · 10 × 10", 14: "Zahtevna · 10 × 14 / 14 × 10" },
        en: { 5: "Beginner · 5 × 5", 10: "Medium · 10 × 10", 14: "Advanced · 10 × 14 / 14 × 10" },
      },
      default: 5,
      hint: { ru: "Для больших полей минимальное число — 6.", sl: "Pri večjih mrežah je najmanjše število 6." },
    },
    mistakeBehavior: {
      type: "enum",
      label: { ru: "После ошибки", sl: "Po napaki", en: "After a mistake" },
      values: ["retry", "restart"],
      labels: {
        ru: { retry: "Повторить ход", restart: "Начать дорожку заново" },
        sl: { retry: "Ponovi potezo", restart: "Začni pot znova" },
        en: { retry: "Try the move again", restart: "Start the path again" },
      },
      default: "retry",
    },
    pairOrder: {
      type: "enum",
      label: { ru: "Пары на дорожке", sl: "Pari na poti", en: "Pairs on the path" },
      values: ["shuffled", "ordered"],
      labels: {
        ru: { shuffled: "Вразброс", ordered: "По порядку" },
        sl: { shuffled: "Premešani", ordered: "Po vrsti" },
        en: { shuffled: "Mixed", ordered: "In order" },
      },
      default: "shuffled",
      hint: {
        ru: "«По порядку» — короткая дорожка: 5 + 0, 4 + 1, 3 + 2 … 0 + 5.",
        sl: "»Po vrsti« — kratka pot: 5 + 0, 4 + 1, 3 + 2 … 0 + 5.",
        en: "“In order” is a short path: 5 + 0, 4 + 1, 3 + 2 … 0 + 5.",
      },
    },
    distractors: {
      type: "enum",
      label: { ru: "Лишние клетки", sl: "Odvečna polja", en: "Other cells" },
      values: ["far", "near"],
      labels: {
        ru: { far: "Далёкие суммы", near: "Близкие суммы (±1)" },
        sl: { far: "Oddaljene vsote", near: "Bližnje vsote (±1)" },
        en: { far: "Far sums", near: "Close sums (±1)" },
      },
      default: "near",
      hint: {
        ru: "Далёкие — на 2–3 больше или меньше, их легче отличить.",
        sl: "Oddaljene so za 2–3 večje ali manjše, lažje jih je ločiti.",
        en: "Far sums differ by 2–3 and are easier to tell apart.",
      },
    },
    walker: {
      type: "enum",
      label: { ru: "Кто идёт домой", sl: "Kdo gre domov", en: "Who walks home" },
      values: ["bunny", "boy", "girl", "car", "cat"],
      labels: {
        ru: { bunny: "Зайчик", boy: "Мальчик", girl: "Девочка", car: "Машинка", cat: "Котик" },
        sl: { bunny: "Zajček", boy: "Deček", girl: "Deklica", car: "Avtomobilček", cat: "Muca" },
        en: { bunny: "Bunny", boy: "Boy", girl: "Girl", car: "Car", cat: "Kitten" },
      },
      default: "bunny",
    },
    hint: {
      type: "enum",
      label: { ru: "Подсказка, куда идти", sl: "Namig, kam naprej", en: "Hint where to go" },
      values: ["always", "onNeed", "never"],
      labels: {
        ru: { always: "Всегда", onNeed: "После ошибки или паузы", never: "Нет" },
        sl: { always: "Vedno", onNeed: "Po napaki ali premoru", never: "Ne" },
        en: { always: "Always", onNeed: "After a mistake or a pause", never: "None" },
      },
      default: "onNeed",
      hint: {
        ru: "Рука показывает следующую клетку дорожки. «После паузы» — если ребёнок думает дольше 6 секунд.",
        sl: "Roka pokaže naslednje polje poti. »Po premoru« — če otrok razmišlja dlje kot 6 sekund.",
        en: "A hand points at the next cell. “After a pause” means the child has been thinking for over 6 seconds.",
      },
    },
    focusMoves: {
      type: "boolean", default: true,
      label: { ru: "Приглушать недоступные клетки", sl: "Zatemni nedosegljiva polja", en: "Dim unreachable cells" },
    },
    moveArrows: {
      type: "boolean", default: true,
      label: { ru: "Стрелки от фигурки", sl: "Puščice od figure", en: "Arrows from the walker" },
    },
    targetDots: {
      type: "boolean", default: false,
      label: { ru: "Точки под числом", sl: "Pike pod številom", en: "Dots under the number" },
    },
  },
};

function normalizeNumberPathSize(value) {
  const { values, default: defaultSize } = NUMBER_PATH_MODE.params.boardSize;
  const size = Number(value);
  if (size === 15) return 14;
  return values.includes(size) ? size : defaultSize;
}

export function numberPathBoardSizes(number) {
  const { values } = NUMBER_PATH_MODE.params.boardSize;
  return number <= SMALL_BOARD_THROUGH ? values.slice(0, 1) : values;
}

export function numberPathMinForBoard(boardSize) {
  return boardSize === NUMBER_PATH_MODE.params.boardSize.default ? MIN_PATH_NUMBER : SMALL_BOARD_THROUGH + 1;
}

export function numberPathRewardPerCard(boardSize) {
  return boardSize > NUMBER_PATH_MODE.params.boardSize.default;
}

export function normalizeNumberPathParams(params = {}) {
  const definitions = NUMBER_PATH_MODE.params;
  function clampNumber(key) {
    const { min, max, default: fallback } = definitions[key];
    const value = Number(params[key] ?? fallback);
    return Number.isFinite(value) ? Math.max(min, Math.min(max, Math.round(value))) : fallback;
  }
  const maxNumber = clampNumber("maxNumber");
  const boardSize = Math.min(normalizeNumberPathSize(params.boardSize), numberPathBoardSizes(maxNumber).at(-1));
  const minNumber = Math.max(numberPathMinForBoard(boardSize), Math.min(clampNumber("minNumber"), maxNumber));
  return { ...params, minNumber, maxNumber, boardSize };
}
