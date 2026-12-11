import { normalizeNumberPathParams, NUMBER_PATH_MODE, NUMBER_PATH_NUMBERS } from "./numberPathConfig.js";

export function arePathNeighbors(a, b, columns) {
  return Math.abs(Math.floor(a / columns) - Math.floor(b / columns)) + Math.abs(a % columns - b % columns) === 1;
}

// Routes are built per task (owner, 2026-12-11): start and finish on the edge
// of the field — never in a corner, on different sides — and every cell in
// between strictly inside it. The route never touches itself, so from every cell
// the child has exactly three free neighbours: one right, two wrong. No corner
// or wall gives the move away, and no second right cell stands next to the walker.
function columnsForSize(size) {
  return size === 14 ? 10 : size;
}

const ROUTE_LENGTHS = { 5: [8, 9], 10: [14, 20], 14: [20, 28] };

function buildRoute(columns, rows, [minLength, maxLength], random) {
  const at = (cell) => [Math.floor(cell / columns), cell % columns];
  const inside = (cell) => { const [r, c] = at(cell); return r > 0 && c > 0 && r < rows - 1 && c < columns - 1; };
  const sideOf = (cell) => {
    const [r, c] = at(cell);
    const sides = [r === 0 && "top", r === rows - 1 && "bottom", c === 0 && "left", c === columns - 1 && "right"].filter(Boolean);
    return sides.length === 1 ? sides[0] : null; // corners and inner cells have no single side
  };
  const neighbours = (cell) => {
    const [r, c] = at(cell);
    return [[r - 1, c], [r + 1, c], [r, c - 1], [r, c + 1]]
      .filter(([y, x]) => y >= 0 && x >= 0 && y < rows && x < columns).map(([y, x]) => y * columns + x);
  };
  const edges = Array.from({ length: rows * columns }, (_, cell) => cell).filter((cell) => sideOf(cell));
  const shuffle = (list) => {
    for (let i = list.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const start = edges[Math.floor(random() * edges.length)];
    const path = [start];
    const used = new Set(path);
    let budget = 20000;
    let result = null;
    const touchesOnlyLast = (cell) => neighbours(cell).every((other) => !used.has(other) || other === path.at(-1));
    const walk = () => {
      if (result || (budget -= 1) < 0) return;
      const last = path.at(-1);
      if (path.length + 1 >= minLength && path.length > 1) {
        const ends = neighbours(last).filter((cell) => sideOf(cell) && sideOf(cell) !== sideOf(start)
          && !used.has(cell) && touchesOnlyLast(cell));
        if (ends.length) {
          result = [...path, ends[Math.floor(random() * ends.length)]];
          return;
        }
      }
      if (path.length + 1 >= maxLength) return;
      for (const cell of shuffle(neighbours(last).filter((next) => inside(next) && !used.has(next) && touchesOnlyLast(next)))) {
        path.push(cell);
        used.add(cell);
        walk();
        if (result) return;
        path.pop();
        used.delete(cell);
      }
    };
    walk();
    if (result) return result;
  }
  throw new Error(`No number path route on a ${columns} × ${rows} board`);
}

// Deterministic per task, so a replayed or restored round builds the same board.
function seededRandom(seed) {
  let state = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

// Pairs for the cells between start and finish. "ordered" moves one unit at a
// time from the first part to the second (n−1 + 1 … 1 + n−1); "shuffled" never
// repeats a pair and never lets "first part + 1" predict the next cell, so the
// path cannot be walked by the pattern alone.
function routePairs(number, count, order, random) {
  const pairs = Array.from({ length: number - 1 }, (_, index) => [number - 1 - index, index + 1]);
  if (order === "ordered") return Array.from({ length: count }, (_, step) => pairs[step % pairs.length]);
  const result = [];
  let previous = [number, 0];
  for (let step = 0; step < count; step += 1) {
    const fits = pairs.filter(([first]) => first !== previous[0] && first !== previous[0] + 1 && first !== previous[0] - 1);
    const pool = fits.length ? fits : pairs.filter(([first]) => first !== previous[0]);
    const pair = (pool.length ? pool : pairs)[Math.floor(random() * (pool.length || pairs.length))];
    result.push(pair);
    previous = pair;
  }
  return result;
}

// A wrong cell must be rejected by adding, not at a glance: no zero and no part
// as big as the number itself (8 + 0 or 1 + 7 next to 7 is rejected without
// counting). Only where no such split exists is a bigger part allowed.
function splitsOf(total, number) {
  const all = Array.from({ length: Math.max(0, total - 1) }, (_, index) => [index + 1, total - index - 1]);
  const fair = all.filter((pair) => Math.max(...pair) < number);
  if (fair.length) return fair;
  const loose = all.filter((pair) => Math.max(...pair) <= number);
  return loose.length ? loose : all;
}

function wrongTotals(number, distractors) {
  const max = NUMBER_PATH_MODE.params.maxNumber.max;
  const deltas = distractors === "far" ? [-3, -2, 2, 3] : [-1, 1];
  return deltas.map((delta) => number + delta).filter((total) => total >= 2 && total <= max);
}

const sameCell = (a, b) => a && b && a[0] === b[0] && a[1] === b[1];

// The two wrong neighbours of each step are chosen together: different sums
// where possible (one bigger, one smaller), never the same expression twice,
// and with close sums one of them keeps a part of the right pair (3 + 4 next to
// 3 + 5), so both parts have to be looked at.
function wrongCellsFor(task, number, distractors, random) {
  const { columns, size: rows, route, cells } = task;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const totals = wrongTotals(number, distractors);
  const onRoute = new Set(route);
  const neighbours = (cell) => [cell - columns, cell + columns, cell % columns ? cell - 1 : -1, (cell + 1) % columns ? cell + 1 : -1]
    .filter((other) => other >= 0 && other < columns * rows);
  for (let step = 0; step < route.length - 1; step += 1) {
    const right = cells[route[step + 1]];
    const free = neighbours(route[step]).filter((cell) => !onRoute.has(cell));
    const taken = free.filter((cell) => cells[cell]);
    for (const cell of free.filter((other) => !cells[other])) {
      const usedTotals = taken.map((other) => cells[other][0] + cells[other][1]);
      const freshTotals = totals.filter((total) => !usedTotals.includes(total));
      const total = pick(freshTotals.length ? freshTotals : totals);
      let options = splitsOf(total, number).filter((pair) => !taken.some((other) => sameCell(cells[other], pair)));
      const sharing = options.filter((pair) => pair[0] === right[0] || pair[1] === right[1]);
      if (distractors !== "far" && taken.length === 0 && sharing.length) options = sharing;
      cells[cell] = pick(options.length ? options : splitsOf(total, number));
      taken.push(cell);
    }
  }
  cells.forEach((pair, cell) => {
    if (!pair) cells[cell] = pick(splitsOf(pick(totals), number));
  });
}

function createTask(card, number, size, seed, { pairOrder = "shuffled", distractors = "near" } = {}) {
  const columns = columnsForSize(size);
  const random = seededRandom(seed);
  // In order, the path holds each pair once: n + 0 … 0 + n, so it is n + 1 cells
  // long whenever the board can hold it.
  const [shortest, longest] = ROUTE_LENGTHS[size];
  const orderedLength = Math.min(longest, Math.max(4, number + 1));
  const lengths = pairOrder === "ordered" ? [orderedLength, orderedLength] : [shortest, longest];
  const route = buildRoute(columns, size, lengths, random);
  const pairs = routePairs(number, route.length - 2, pairOrder, random);
  const cells = Array(columns * size).fill(null);
  route.forEach((cell, step) => {
    cells[cell] = step === 0 ? [number, 0] : step === route.length - 1 ? [0, number] : pairs[step - 1];
  });
  const task = { type: NUMBER_PATH_MODE.type, cardId: card.id, conceptId: card.conceptId, number, size, columns, cells, route, layoutIndex: seed };
  wrongCellsFor(task, number, distractors, random);
  return task;
}

export function generateNumberPath(cards, params, previousRound = []) {
  const { minNumber, maxNumber, boardSize: size, pairOrder, distractors } = normalizeNumberPathParams(params);
  // Only the first round needs randomness. Advancing from saved tasks yields
  // the same next round if the session state update is replayed.
  const seed = previousRound.length ? 0 : Math.floor(Math.random() * 1e9);
  const tasks = [];
  for (let number = minNumber; number <= maxNumber; number += 1) {
    // Sums above the house deck's range belong to this procedural mode only.
    const pathId = `number_path_${number}`;
    const card = cards.find((item) => Number(item.params?.number ?? item.params?.total) === number)
      ?? (number > NUMBER_PATH_NUMBERS.at(-1) ? { id: pathId, conceptId: pathId } : null);
    if (!card) continue;
    const lastSeed = previousRound.find((task) => task.number === number)?.layoutIndex;
    const taskSeed = lastSeed === undefined ? seed + number * 7919 + size : (lastSeed * 48271 + 11) % 2147483646;
    tasks.push(createTask(card, number, size, taskSeed, { pairOrder, distractors }));
  }
  return tasks;
}
