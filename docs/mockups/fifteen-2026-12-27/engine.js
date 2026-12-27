// Чистые правила: работают и в макете, и в build.mjs. Поле — массив, 0 — свободное место.
const goalOf = n => Array.from({ length: n }, (_, i) => (i + 1) % n);
function neighbors(b, C, R) {
  const x = b % C, y = Math.floor(b / C), r = [];
  if (y > 0) r.push(b - C); if (x > 0) r.push(b - 1);
  if (x < C - 1) r.push(b + 1); if (y < R - 1) r.push(b + C);
  return r;
}
const isSolved = a => a.every((v, i) => v === (i + 1) % a.length);
// Порядок сборки: ряд слева направо, две последние вместе; два нижних ряда столбцами; в конце квадрат 2×2.
function stagesOf(C, R, from = 0) {
  const st = [];
  for (let r = from; r < R - 2; r++) {
    for (let c = 0; c < C - 2; c++) st.push([r * C + c + 1]);
    st.push([r * C + C - 1, r * C + C]);
  }
  for (let c = 0; c < C - 2; c++) st.push([(R - 2) * C + c + 1, (R - 1) * C + c + 1]);
  st.push([(R - 2) * C + C - 1, (R - 2) * C + C, (R - 1) * C + C - 1]);
  return st;
}
function solveStage(a, C, R, frozen, tiles) {
  const enc = (b, p) => b + "," + p.join(","), p0 = tiles.map(t => a.indexOf(t)), b0 = a.indexOf(0);
  const prev = new Map([[enc(b0, p0), null]]), q = [[b0, p0]];
  for (let i = 0; i < q.length; i++) {
    const [b, p] = q[i];
    if (p.every((x, j) => x === tiles[j] - 1)) {
      const path = []; let k = enc(b, p);
      while (prev.get(k)) { const [pk, m] = prev.get(k); path.push(m); k = pk; }
      return path.reverse();
    }
    for (const n of neighbors(b, C, R)) {
      if (frozen.has(n)) continue;
      const np = p.map(x => (x === n ? b : x)), e = enc(n, np);
      if (!prev.has(e)) { prev.set(e, [enc(b, p), n]); q.push([n, np]); }
    }
  }
  return null;
}
// Текущая цель и ход к ней: { tiles, path } или null, если собрано.
function planOf(a, C, R) {
  const frozen = new Set();
  for (const tiles of stagesOf(C, R)) {
    if (tiles.every(t => a[t - 1] === t)) { tiles.forEach(t => frozen.add(t - 1)); continue; }
    return { tiles, path: solveStage(a, C, R, frozen, tiles) };
  }
  return null;
}
function slide(a, i) { const n = [...a], b = n.indexOf(0); n[b] = n[i]; n[i] = 0; return n; }
// Сколько верхних рядов закреплено: сверху вниз, ниже всегда остаётся не меньше двух рядов.
function lockedRows(a, C, R) {
  let r = 0;
  while (r < R - 2 && Array.from({ length: C }, (_, c) => a[r * C + c] === r * C + c + 1).every(Boolean)) r++;
  return r;
}
function shuffled(C, R, lock, rnd) {
  const L = C * R, i0 = lock * C;
  for (;;) {
    const a = goalOf(L);
    for (let i = L - 1; i > i0; i--) { const j = i0 + Math.floor(rnd() * (i - i0 + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    let inv = 0; const f = a.filter(Boolean);
    for (let i = 0; i < f.length; i++) for (let j = i + 1; j < f.length; j++) if (f[i] > f[j]) inv++;
    const fromBottom = R - 1 - Math.floor(a.indexOf(0) / C);
    if ((C % 2 ? inv : inv + fromBottom) % 2 === 0 && lockedRows(a, C, R) === lock) return a;
  }
}
