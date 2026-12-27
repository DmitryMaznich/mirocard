import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 5,
    noise = 0,
    phase = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    noise += 0.12 * (seed / 1073741824 - 1 - noise);
    phase +=
      (2 * Math.PI * (6 + 4 * smooth((t - 1.6) / 2) + 0.18 * Math.sin(t * 9))) /
      44100;
    const beat = (0.5 + 0.5 * Math.cos(phase)) ** 3;
    a[i] =
      smooth(t / 0.45) *
      (1 - smooth((t - 4.9) / 2.75)) *
      (0.32 + 0.68 * beat) *
      (0.09 * Math.sin(phase * 12) +
        0.047 * Math.sin(phase * 18) +
        0.21 * noise);
  }
  return a;
}

export function scene(svg, data) {
  let restore;
  const n = data.steps.length;
  function setup() {
    const make = (parent, tag = "g", attrs = {}) => {
      const e = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      parent.append(e);
      return e;
    };
    const items = [
      ...svg.querySelectorAll(
        "[data-finish-part]:not([data-finish-part=grass])",
      ),
    ];
    const saved = items.map((e) => [e, e.parentNode, e.nextSibling]);
    const scene = make(svg),
      group = (p, k) => {
        const g = make(p);
        g.append(...items.filter((e) => e.dataset.finishPart === k));
        return g;
      };

    const car = make(scene),
      frame = group(car, "frame"),
      wheels = [0, 1].map((i) => group(car, "wheel" + i));
    const smoke = Array.from({ length: n >= 7 ? 13 : 0 }, () =>
      make(scene, "path", {
        d: "M-16 0 C-20 -7 -12 -13 -6 -11 C-2 -20 11 -16 11 -9 C24 -9 24 6 13 7 C11 16 -1 16 -6 11 C-16 16 -23 5 -16 0Z",
        fill: "#b1bbc4",
        stroke: "#87949f",
        "stroke-width": 1.4,
      }),
    );
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    const distance = (t) => {
      const u = Math.max(0, t - 1.65);
      return u < 2 ? 27 * u * u : 108 * (u - 1);
    };
    return (t) => {
      const x = distance(t);
      tr(car, "translate(" + -x + " 0)");
      tr(
        frame,
        "translate(0 " +
          smooth(t / 0.4) * (1.3 * Math.sin(38 * t) + 0.7 * Math.sin(16 * t)) +
          ")",
      );
      [
        [116, 359, 54],
        [356, 329, 90],
      ].forEach(([cx, cy, r], i) =>
        tr(
          wheels[i],
          "rotate(" + ((-x / r) * 180) / Math.PI + " " + cx + " " + cy + ")",
        ),
      );
      smoke.forEach((g, i) => {
        const start = 0.26 + i * 0.41,
          u = (t - start) / 1.56;
        g.style.opacity =
          u > 0 && u < 1
            ? 0.75 * smooth(u / 0.15) * (1 - smooth((u - 0.35) / 0.65))
            : 0;
        tr(
          g,
          "translate(" +
            (132 - distance(start) - 23 * Math.sin(u * 3.2) + 43 * u * u) +
            " " +
            (144 - 109 * u) +
            ") scale(" +
            Math.max(0.01, 0.12 + u * 1.52) +
            ")",
        );
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
