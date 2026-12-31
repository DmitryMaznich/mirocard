import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 5,
    noise = 0,
    phase = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    noise += 0.14 * (seed / 1073741824 - 1 - noise);
    const amp = smooth((t - 0.5) / 0.65) * (1 - smooth((t - 6.4) / 1.2));
    phase +=
      (2 *
        Math.PI *
        (539 + 143 * Math.tanh(3 * Math.sin((t - 0.5) * Math.PI * 1.6)))) /
      44100;
    a[i] =
      amp *
      (0.058 * Math.sin(phase) + 0.009 * Math.sin(phase * 2) + 0.003 * noise);
  }
  return a;
}
export function scene(svg) {
  let restore;
  function setup() {
    const make = (parent, tag = "g", attrs = {}) => {
      const e = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      parent.append(e);
      return e;
    };
    const items = [...svg.querySelectorAll("[data-finish-part]")];
    const saved = items.map((e) => [e, e.parentNode, e.nextSibling]);
    const scene = make(svg),
      group = (p, k) => {
        const g = make(p);
        g.append(...items.filter((e) => e.dataset.finishPart === k));
        return g;
      };
    group(scene, "car");
    const ladder = group(scene, "ladder");
    group(scene, "pivot");
    const lamps = ["lamp0", "lamp1", "beacon0", "beacon1"].map((k, i) => {
      const g = group(scene, k),
        path = g.querySelector("path[d]");
      if (!path) return null;
      const e = make(g, "path", {
        d: path.getAttribute("d"),
        fill: i < 2 ? "#ffffea" : "#a7f4ff",
        stroke: i < 2 ? "#ffe25a" : "#2e8dff",
        "stroke-width": 2,
      });
      e.style.filter =
        "drop-shadow(0 0 7px " + (i < 2 ? "#ffcd24" : "#158aff") + ")";
      return e;
    });
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const u = smooth((t - 1.1) / 2.5) * (1 - smooth((t - 4.45) / 2.65));
      const angle = 38 * u;
      const zoom = 316 / (316 + 270 * Math.pow(u, 0.82));
      scene.setAttribute(
        "transform",
        "translate(280 343) scale(" + zoom + ") translate(-280 -343)",
      );
      ladder.setAttribute("transform", "rotate(" + angle + " 487 49)");
      const intensity =
        smooth((t - 0.22) / 0.42) * (1 - smooth((t - 7.3) / 0.6));
      lamps.forEach((g, i) => {
        if (g)
          g.style.opacity =
            intensity *
            (i < 2
              ? 1
              : Math.pow(
                  (1 + Math.cos((t - 0.65) * Math.PI * 3.2 + i * Math.PI)) / 2,
                  1.5,
                ));
      });
    };
  }
  const draw = setup();
  return { draw, restore };
}
