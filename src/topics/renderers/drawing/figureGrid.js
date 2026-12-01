export const FIGURE_GRID_ID = 'figure_grid';
export const FIGURE_GRID_MODE = 'drawing_figure_grid';
export const FIGURE_GRID_TITLE = 'Учимся делить лист';
export const MAX_GRID_LINES = 3;
export const FIGURE_GRID_COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'];
export const FIGURE_GRID_FORM_SETS = {
  circles: 'Круги',
  simple: 'Круги, овалы и треугольники',
  mixed: 'Разные фигуры',
  face: 'Лицо и фигуры',
};

const defaultColors = FIGURE_GRID_COLORS.slice(0, 3);
const defaults = {
  verticalLines: 1,
  horizontalLines: 1,
  figureCount: 0,
  formSet: 'circles',
  placement: 'center',
  varySize: false,
  coloring: false,
  colors: defaultColors,
};

const moreCells = { ...defaults, verticalLines: 2, horizontalLines: 2, figureCount: 4, formSet: 'simple' };
export const FIGURE_GRID_PRESETS = [
  {
    id: 'divide', label: '1. Четыре равные части',
    hint: 'Найдите середину верхнего края для вертикальной линии и середину левого края для горизонтальной. Сравните четыре части листа.',
    options: defaults,
  },
  {
    id: 'first', label: '2. Круг с зазором',
    hint: 'Круг примерно посередине клетки. Между ним и линиями остаётся место.',
    options: { ...defaults, figureCount: 1 },
  },
  {
    id: 'touch', label: '3. Круг на линии',
    hint: 'Круг того же размера. Теперь он касается нижней линии клетки, как мяч на полу.',
    options: { ...defaults, figureCount: 1, placement: 'bottom' },
  },
  {
    id: 'sizes', label: '4. Большой и маленький круг',
    hint: 'Два круга рядом. На листе должно быть видно, какой круг больше.',
    options: { ...defaults, figureCount: 2, varySize: true },
  },
  {
    id: 'forms', label: '5. Круг, овал и треугольник',
    hint: 'Посмотрите на различия: круг одинаковый в ширину и высоту, овал вытянут, у треугольника есть углы.',
    options: { ...defaults, figureCount: 3, formSet: 'simple' },
  },
  {
    id: 'more', label: '6. Больше клеток',
    hint: 'Фигуры уже знакомы. Попросите ребёнка показать нужную клетку на листе перед тем, как рисовать.',
    options: moreCells,
  },
  {
    id: 'colors', label: '7. Контур и цвет',
    hint: 'Сначала закончите контуры. Затем показ подскажет, какую фигуру и каким карандашом раскрасить.',
    options: { ...moreCells, coloring: true, colors: defaultColors.slice(0, 2) },
  },
  {
    id: 'face', label: '8. Лицо по частям',
    hint: 'Крупный овал становится головой. Добавляйте детали по одной: глаза выше носа, рот ниже.',
    options: { ...defaults, figureCount: 1, formSet: 'face' },
  },
];

const formSets = {
  circles: ['circle'],
  simple: ['circle', 'oval', 'triangle'],
  mixed: ['circle', 'oval', 'triangle', 'square', 'diamond', 'rectangle'],
  face: ['face', 'circle', 'oval', 'triangle', 'square'],
};

function boundedInteger(value, min, max, fallback) {
  return Number.isInteger(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

export function gridCapacity({ verticalLines, horizontalLines }) {
  return (verticalLines + 1) * (horizontalLines + 1);
}

export function normalizeFigureGrid(input) {
  const verticalLines = boundedInteger(input?.verticalLines, 1, MAX_GRID_LINES, defaults.verticalLines);
  const horizontalLines = boundedInteger(input?.horizontalLines, 1, MAX_GRID_LINES, defaults.horizontalLines);
  const capacity = gridCapacity({ verticalLines, horizontalLines });
  const formSet = Object.hasOwn(formSets, input?.formSet) ? input.formSet : defaults.formSet;
  const colors = FIGURE_GRID_COLORS.filter(color => Array.isArray(input?.colors) && input.colors.includes(color));
  return {
    verticalLines,
    horizontalLines,
    figureCount: boundedInteger(input?.figureCount, 0, capacity, defaults.figureCount),
    formSet,
    placement: formSet === 'circles' && input?.placement === 'bottom' ? 'bottom' : 'center',
    varySize: input?.varySize === true,
    coloring: input?.coloring === true,
    colors: colors.length ? colors : [...defaultColors],
  };
}

const sheet = { x: 20, y: 20, width: 600, height: 420 };
const number = value => Math.round(value * 10) / 10;

function ellipse(x, y, rx, ry) {
  return `M ${number(x + rx)} ${number(y)} A ${number(rx)} ${number(ry)} 0 1 0 ${number(x - rx)} ${number(y)} A ${number(rx)} ${number(ry)} 0 1 0 ${number(x + rx)} ${number(y)} Z`;
}

function polygon(x, y, radius, points) {
  return `M ${points.map(([dx, dy]) => `${number(x + dx * radius)} ${number(y + dy * radius)}`).join(' L ')} Z`;
}

function figurePaths(kind, x, y, radius) {
  switch (kind) {
    case 'oval': return [ellipse(x, y, radius, radius * .63)];
    case 'triangle': return [polygon(x, y, radius, [[0, -1], [1, .8], [-1, .8]])];
    case 'square': return [polygon(x, y, radius, [[-1, -1], [1, -1], [1, 1], [-1, 1]])];
    case 'diamond': return [polygon(x, y, radius, [[0, -1], [1, 0], [0, 1], [-1, 0]])];
    case 'rectangle': return [polygon(x, y, radius, [[-1, -.6], [1, -.6], [1, .6], [-1, .6]])];
    case 'face': return [
      ellipse(x, y, radius * .82, radius),
      ellipse(x - radius * .31, y - radius * .22, radius * .09, radius * .13),
      ellipse(x + radius * .31, y - radius * .22, radius * .09, radius * .13),
      `M ${number(x)} ${number(y - radius * .08)} L ${number(x - radius * .08)} ${number(y + radius * .15)} L ${number(x + radius * .04)} ${number(y + radius * .15)}`,
      `M ${number(x - radius * .32)} ${number(y + radius * .36)} Q ${number(x)} ${number(y + radius * .68)} ${number(x + radius * .32)} ${number(y + radius * .36)}`,
    ];
    default: return [ellipse(x, y, radius, radius)];
  }
}

export function createFigureGridLesson(input, availablePencils) {
  const { verticalLines, horizontalLines, figureCount, formSet, placement, varySize, coloring, colors } = normalizeFigureGrid(input);
  const columns = verticalLines + 1;
  const rows = horizontalLines + 1;
  const cellWidth = sheet.width / columns;
  const cellHeight = sheet.height / rows;
  const steps = [];
  const outline = d => steps.push({ kind: 'stroke', tool: 'black', paths: [d] });

  for (let column = 1; column < columns; column++) {
    const x = number(sheet.x + column * cellWidth);
    outline(`M ${x} ${sheet.y} V ${sheet.y + sheet.height}`);
  }
  for (let row = 1; row < rows; row++) {
    const y = number(sheet.y + row * cellHeight);
    outline(`M ${sheet.x} ${y} H ${sheet.x + sheet.width}`);
  }

  const center = Math.floor(rows / 2) * columns + Math.floor(columns / 2);
  const referenceCells = [...new Set([0, columns - 1, rows * columns - 1, center, (rows - 1) * columns])];
  const cells = [...referenceCells, ...Array.from({ length: rows * columns }, (_, index) => index).filter(index => !referenceCells.includes(index))];
  const baseRadius = Math.min(cellWidth, cellHeight) * .32;
  const kinds = formSets[formSet];
  const fills = [];
  for (const [index, cell] of cells.slice(0, figureCount).entries()) {
    const x = sheet.x + (cell % columns + .5) * cellWidth;
    const rowTop = sheet.y + Math.floor(cell / columns) * cellHeight;
    const radius = number(baseRadius * (varySize && index % 2 ? .55 : 1));
    const y = placement === 'bottom' ? number(rowTop + cellHeight) - radius : rowTop + cellHeight / 2;
    const paths = figurePaths(kinds[index % kinds.length], x, y, radius);
    paths.forEach(outline);
    fills.push(paths[0]);
  }
  if (coloring) {
    const byColor = new Map(availablePencils.map(pencil => [pencil.id, pencil]));
    const pencils = colors.map(color => byColor.get(color)).filter(Boolean);
    if (pencils.length) {
      fills.forEach((d, index) => {
        const pencil = pencils[index % pencils.length];
        steps.push({ kind: 'color', tool: pencil.id, d, fill: pencil.color });
      });
    }
  }

  const usedPencils = new Set(steps.map(step => step.tool));
  return {
    id: FIGURE_GRID_ID,
    title: FIGURE_GRID_TITLE,
    viewBox: '0 0 640 460',
    paperOrientation: 'landscape',
    paperFrame: sheet,
    palette: availablePencils.filter(pencil => usedPencils.has(pencil.id)),
    steps,
  };
}
