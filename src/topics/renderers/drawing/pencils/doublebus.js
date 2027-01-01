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
    for (const start of [0.35, 1.9]) {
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
  const chassis = make(scene),
    car = make(chassis);
  car.append(
    ...items.filter(
      (e) =>
        e.dataset.finishPart === "car" || e.dataset.finishPart === "lights",
    ),
  );
  const pairs = data.doors.map(([x, y, w, h], j) => {
    make(car, "rect", {
      x,
      y,
      width: w * 2,
      height: h,
      fill: "#243444",
      rx: 2,
    });
    const g = group(car, "door" + j);
    const leaves = [-1, 1].map((side) => {
      const panel = make(car);
      const clip = make(panel, "clipPath", { id: "leaf" + j + "x" + side });
      const x0 = side < 0 ? x : x + w;
      make(clip, "rect", {
        x: x0 - 1.3,
        y: y - 2,
        width: w + 2.6,
        height: h + 4,
      });
      make(panel, "rect", { x: x0, y, width: w, height: h, fill: "white" });
      const c = g.cloneNode(true);
      c.setAttribute("clip-path", "url(#" + clip.id + ")");
      c.querySelectorAll("[id]").forEach((e) => {
        const old = e.id,
          id = old + "copy" + j + "s" + side;
        e.id = id;
        c.querySelectorAll("[clip-path]").forEach((n) => {
          if (n.getAttribute("clip-path") === "url(#" + old + ")")
            n.setAttribute("clip-path", "url(#" + id + ")");
        });
      });
      panel.append(c);
      const hinge = side < 0 ? x : x + 2 * w;
      return (u) =>
        panel.setAttribute(
          "transform",
          `translate(${hinge} 0) scale(${1 - 0.85 * u} 1) translate(${-hinge} 0)`,
        );
    });
    g.style.display = "none";
    return (u) => leaves.forEach((f) => f(u));
  });
  group(chassis, "rubber");
  const wheels = data.wheels.map(([x, y, r], i) => {
    const g = make(chassis);
    make(g, "ellipse", { cx: x, cy: y, rx: r * 0.79, ry: r, fill: "white" });
    group(g, "wheel" + i);
    return (d) =>
      g.setAttribute(
        "transform",
        `translate(${x} ${y}) scale(.79 1) rotate(${(-d * 57) / r}) scale(${1 / 0.79} 1) translate(${-x} ${-y})`,
      );
  });
  const lamps = make(car);
  for (const p of data.steps.find((s) => s.part === "lights").paths)
    make(lamps, "path", {
      d: p.d,
      fill: "#fffcd0",
      style: "filter:drop-shadow(0 0 5px #ffcf00)",
    });
  return (t) => {
    pairs.forEach((f) =>
      f(smooth((t - 0.35) / 0.8) - smooth((t - 1.9) / 0.75)),
    );
    const dip = smooth((t - 0.18) / 0.77) - smooth((t - 2.55) / 0.67);
    car.setAttribute("transform", "translate(0 " + 3.2 * dip + ")");
    const d = 42 * Math.max(0, t - 3.18) ** 2,
      k = 1 + d / 1560;
    chassis.setAttribute(
      "transform",
      `matrix(${k} 0 0 ${k} ${-d} ${236 * (1 - k)})`,
    );
    wheels.forEach((f) => f(d));
    lamps.style.opacity = smooth((t - 2.6) / 0.45);
  };
}
