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
    const amp = smooth((t - 3.1) / 2.8) * (1 - smooth((t - 5.8) / 1.8));
    phase += 0.007 + 0.009 * amp;
    a[i] =
      amp *
      (0.035 * Math.sin(phase) +
        0.22 * noise +
        0.04 * Math.sin(phase * 2) * Math.pow(Math.cos(t * t * 4), 10));
    for (const start of [2.41, 2.77]) {
      const u = t - start;
      if (u > 0)
        a[i] +=
          0.12 *
          Math.exp(-4 * u) *
          (Math.sin(u * 5600) +
            0.46 * Math.sin(u * 11330) +
            0.2 * Math.sin(u * 16530));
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
  const car = make(scene);
  const shell = data.shell;
  make(car, "path", { d: shell, fill: "white" });
  car.append(
    ...items.filter(
      (e) =>
        !["wire", "rail", "door0", "door1"].includes(e.dataset.finishPart) &&
        !e.dataset.finishPart.startsWith("wheel"),
    ),
  );
  const pairs = [
    [236, 150, 29, 116],
    [433, 166, 19, 87],
  ].map(([x, y, w, h], j) => {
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
      return (u) =>
        panel.setAttribute(
          "transform",
          "translate(" + side * w * 0.88 * u + " 0)",
        );
    });
    g.style.display = "none";
    return (u) => leaves.forEach((f) => f(u));
  });
  const wheels = data.wheels.map(([x, y, r], i) => {
    const g = make(car);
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
    const d = 40 * Math.max(0, t - 3.05) ** 2,
      k = 1 + (0.105 * d) / 286;
    car.setAttribute(
      "transform",
      `matrix(${k} 0 0 ${k} ${-d} ${29 * (1 - k)})`,
    );
    wheels.forEach((f) => f(d));
    lamps.style.opacity = smooth((t - 2.6) / 0.45);
  };
}
