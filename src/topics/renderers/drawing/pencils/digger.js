import { smooth } from "./smooth.js";
import { vehicleScene } from "./vehicleScene.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 5,
    noise = 0,
    phase = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    noise += 0.14 * (seed / 1073741824 - 1 - noise);
    const speed = smooth((t - 3) / 3),
      amp = (0.15 + 0.85 * speed) * (1 - smooth((t - 6) / 1.7));
    phase += 0.009 + 0.011 * speed;
    a[i] =
      amp *
      (0.045 * Math.sin(phase) + 0.022 * Math.sin(phase * 2) + 0.18 * noise);
    for (const start of [0.4, 2.1, 3.3, 5.6, 6.8]) {
      const u = t - start;
      if (u > 0 && u < 0.8)
        a[i] += 0.32 * noise * Math.sin((u * Math.PI) / 0.8);
      if (u > 0.75)
        a[i] += 0.09 * Math.exp(-32 * (u - 0.75)) * Math.sin(610 * u);
    }
  }
  return a;
}

export const scene = vehicleScene(animate);
function animate(svg, data, make) {
  const items = [...svg.querySelectorAll("[data-finish-part]")];
  const scene = make(svg);
  function group(k) {
    const g = make(scene);
    g.append(...items.filter((e) => e.dataset.finishPart === k));
    return g;
  }
  const ground = group("soil"),
    boom = group("boom"),
    arm = group("arm");
  function back(g, d, fill = "white") {
    const p = make(g, "path", { d, fill });
    g.prepend(p);
  }
  back(arm, data.arm);
  make(boom, "path", {
    d: "M345 151 L365 185 L325 248 L314 246 L317 236 L320 218Z",
    fill: "#ffce25",
  });
  make(boom, "path", {
    d: "M346 153 L365 185",
    stroke: "#27302c",
    "stroke-width": 3,
    fill: "none",
  });
  const load = make(scene, "path", {
    d: "M78 219 Q104 205 128 247 L115 263 L83 257Z",
    fill: data.pencilColors.brown,
    stroke: "#67462b",
    "stroke-width": 2,
  });
  const bucket = group("bucket");
  back(bucket, data.bucket);
  const jointPath = bucket.querySelector(
    'path[data-finish-part="bucket"]:last-child',
  );
  if (jointPath)
    bucket.append(
      make(bucket, "circle", {
        cx: 72,
        cy: 202,
        r: 5,
        fill: data.pencilColors.gray,
      }),
    );
  const pistons = data.cyls.map(([x, y, X, Y], i) => {
    const tube = group("tube" + i),
      rod = group("rod" + i);
    const L = Math.hypot(X - x, Y - y),
      a = (Math.atan2(Y - y, X - x) * 180) / Math.PI;
    const first = group("pin" + i),
      last = group("end" + i);
    for (const [g, k] of [
      [tube, "tube"],
      [rod, "rod"],
    ])
      back(
        g,
        data.moving.find((s) => s.kind === "color" && s.part === k + i).d,
      );
    for (const [g, p, q] of [
      [first, x, y],
      [last, X, Y],
    ])
      g.prepend(make(g, "circle", { cx: p, cy: q, r: 4.2, fill: "white" }));
    return ([u, v], [p, q]) => {
      first.setAttribute("transform", `translate(${u - x} ${v - y})`);
      last.setAttribute("transform", `translate(${p - X} ${q - Y})`);
      const b = (Math.atan2(q - v, p - u) * 180) / Math.PI,
        l = Math.hypot(p - u, q - v);
      tube.setAttribute(
        "transform",
        `translate(${u} ${v}) rotate(${b - a}) translate(${-x} ${-y})`,
      );
      rod.setAttribute(
        "transform",
        `translate(${p} ${q}) rotate(${b}) scale(${(l - L * 0.57) / (0.43 * L)} 1) rotate(${-a}) translate(${-X} ${-Y})`,
      );
    };
  });
  make(scene, "path", { d: data.cab, fill: "white" });
  make(scene, "path", {
    d: "M303 258 Q287 237 307 237 H454 V258Z",
    fill: "white",
  });
  group("car");
  group("base");
  const chunks = Array.from({ length: 24 }, (_, i) =>
    make(scene, "circle", { fill: data.pencilColors.brown, r: 2 + (i % 4) }),
  );
  const shift = ([x, y], [a, b], [u, v], r) => {
    r *= Math.PI / 180;
    return [
      u + (x - a) * Math.cos(r) - (y - b) * Math.sin(r),
      v + (x - a) * Math.sin(r) + (y - b) * Math.cos(r),
    ];
  };
  const pose = (g, [x, y], [u, v], a) =>
    g.setAttribute(
      "transform",
      `translate(${u} ${v}) rotate(${a}) translate(${-x} ${-y})`,
    );
  return (t) => {
    const f = (t0, h) => smooth((t - t0) / h);
    const down = f(0.25, 1.8),
      curl = f(2, 1.25),
      lift = f(3.12, 1.85),
      tip = f(5.35, 1.15),
      back = f(6.65, 1.32);
    const a = (-11 * down + 16 * lift) * (1 - back),
      b = (-9 * down - 10 * curl + 13 * lift) * (1 - back),
      c = (16 * down - 46 * curl + 62 * tip) * (1 - back);
    const A = [314, 246],
      B = [135, 58],
      C = [72, 202],
      E = shift(B, A, A, a),
      F = shift(C, B, E, b);
    pose(boom, A, A, a);
    pose(arm, B, E, b);
    pose(bucket, C, F, c);
    pose(load, C, F, c);
    pistons[0]([297, 240], shift([238, 108], A, A, a));
    pistons[1](shift([267, 68], A, A, a), shift([135, 36], B, E, b));
    pistons[2](shift([99, 111], B, E, b), shift([42, 220], C, F, c));
    const amount = f(2.15, 1.02) * (1 - f(5.86, 0.8)),
      left = 1 - 0.46 * f(2.15, 1.02) * (1 - f(6.2, 0.88));
    ground.setAttribute(
      "transform",
      `translate(0 342) scale(1 ${left}) translate(0 -342)`,
    );
    load.style.opacity = amount;
    chunks.forEach((g, i) => {
      const u = (t - 5.86 - (0.65 * i) / 24) / 0.54;
      g.style.opacity = u > 0 && u < 1 ? 1 : 0;
      const [x, y] = shift([116, 242], C, F, c);
      g.setAttribute("cx", x + (58 + ((i * 29) % 65) - x) * u);
      g.setAttribute("cy", y + (321 - y) * u * u);
    });
  };
}
