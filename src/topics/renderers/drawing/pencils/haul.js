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
    const speed = smooth((t - 5) / 2),
      amp = (0.15 + 0.85 * speed) * (1 - smooth((t - 6) / 1.7));
    phase += 0.009 + 0.011 * speed;
    a[i] =
      amp *
      (0.045 * Math.sin(phase) + 0.022 * Math.sin(phase * 2) + 0.18 * noise);
    for (const start of [0.55, 1.4, 4.35, 5.25]) {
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
  const scene = make(svg),
    group = (p, k) => {
      const g = make(p);
      g.append(...items.filter((e) => e.dataset.finishPart === k));
      return g;
    };
  const truck = make(scene),
    cargo = make(scene);
  const lift = make(truck);
  const mount = make(truck, "path", {
    d: "M298 209 L303 187 H320 L323 209Z",
    fill: "#888",
    stroke: "#222",
    "stroke-width": 2,
  });
  const bars = [17, 13, 9, 6].map((w, i) =>
    make(lift, "line", {
      "stroke-width": w,
      stroke: ["#20221f", "#555", "#888", "#aaa"][i],
      "stroke-linecap": "round",
    }),
  );
  const pivotPlate = make(truck, "path", {
    d: "M446 165 H466 L457 193 H451Z",
    fill: "#888",
    stroke: "#222",
    "stroke-width": 2,
  });
  group(truck, "car");
  const wheels = data.wheels.map((_, i) => group(truck, "wheel" + i));
  wheels.forEach((g, i) =>
    g.prepend(
      make(g, "circle", {
        cx: data.wheels[i][0],
        cy: 266,
        r: 69,
        fill: "white",
      }),
    ),
  );
  const old = group(truck, "lift");
  const box = group(truck, "bed");
  box.prepend(make(box, "path", { d: data.bed, fill: "white" }));
  group(truck, "hinge");
  const rocks = [
    [248, 70, 2.95, 641, 319],
    [339, 57, 2.58, 580, 306],
    [441, 70, 1.95, 515, 319],
    [353, 77, 2.25, 565, 287],
  ].map(([x, y, start, X, Y], i) => {
    const g = group(cargo, "rock" + i);
    const shape = [
      "M204 86 L224 61 L263 50 L292 61.2 L298 86Z",
      "M277 86 L300 48 L339 27 L380 43 L402 86Z",
      "M388 86 L393 68.4 L435 48 L467 60 L490 86Z",
      "M316 86 L337 69 L366 64 L390 86Z",
    ][i];
    g.prepend(make(g, "path", { d: shape, fill: "#bd8c68" }));
    const rim = make(g, "path", {
      d: shape,
      fill: "none",
      stroke: "#342c24",
      "stroke-width": 2,
    });
    return (t, a) => {
      const u = smooth((t - start) / 0.84),
        v = Math.min(1, Math.max(0, (t - start - 0.84) / 0.62));
      const rad = (a * Math.PI) / 180,
        dx = x + (565 - x) * u - 457,
        dy = y - 166 - 16 * u;
      let px = 457 + dx * Math.cos(rad) - dy * Math.sin(rad),
        py = 166 + dx * Math.sin(rad) + dy * Math.cos(rad);
      const drop = (58 * Math.PI) / 180,
        rx = 457 + 108 * Math.cos(drop) - (y - 182) * Math.sin(drop),
        ry = 166 + 108 * Math.sin(drop) + (y - 182) * Math.cos(drop);
      if (v > 0) {
        px = rx + (X - rx) * v;
        py = ry + (Y - ry) * v * v;
      }
      rim.style.opacity = smooth(u * 6);
      g.setAttribute(
        "transform",
        `translate(${px} ${py}) rotate(${(v > 0 ? 58 : a) + v * 302}) translate(${-x} ${-y})`,
      );
    };
  });
  cargo.prepend(cargo.children[2]);
  scene.append(truck);
  return (t) => {
    const f = (a, h) => smooth((t - a) / h);
    const angle = 58 * (f(0.55, 2.15) - f(4.52, 1.53)),
      a = (angle * Math.PI) / 180;
    const zoom = 1 - 0.46 * f(0.05, 1.56) + 0.19 * f(5.15, 1.4);
    scene.setAttribute(
      "transform",
      `translate(${280 - 60 * f(5.15, 1.4)} 335) scale(${zoom}) translate(-280 -335)`,
    );
    const d = 240 * Math.max(0, t - 6.02) ** 2;
    truck.setAttribute("transform", `translate(${-d} 0)`);
    wheels.forEach((g, i) =>
      g.setAttribute(
        "transform",
        `rotate(${(-d * 180) / Math.PI / 69} ${data.wheels[i][0]} 266)`,
      ),
    );
    box.setAttribute("transform", `rotate(${angle} 457 166)`);
    const x = 457 - 220 * Math.cos(a) - 11 * Math.sin(a),
      y = 166 - 220 * Math.sin(a) + 11 * Math.cos(a);
    const L = Math.hypot(x - 315, y - 192);
    lift.setAttribute(
      "transform",
      `translate(315 192) rotate(${(Math.atan2(y - 192, x - 315) * 180) / Math.PI})`,
    );
    bars.forEach((b, i) => {
      b.setAttribute("x1", (i * L) / 4);
      b.setAttribute("x2", ((i + 1) * L) / 4);
    });
    pivotPlate.style.opacity =
      mount.style.opacity =
      lift.style.opacity =
        smooth(angle / 4);
    old.style.opacity = 1 - smooth(angle / 4);
    rocks.forEach((r) => r(t, angle));
  };
}
