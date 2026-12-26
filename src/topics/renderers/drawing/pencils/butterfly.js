import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 5,
    wind = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    wind += 0.055 * (seed / 1073741824 - 1 - wind);
    let v = 0.085 * wind * (0.8 + 0.23 * Math.sin(t * 2.35));
    for (const start of [0.52, 0.82, 1.2, 3.54, 3.76, 5.25, 6.99, 7.23]) {
      const u = (t - start) / 0.24;
      if (u > 0 && u < 1)
        v +=
          0.028 *
          Math.sin(Math.PI * u) ** 2 *
          Math.sin(
            6.283 *
              0.24 *
              ((2490 + 410 * Math.sin(start * 4)) * u +
                620 * u * u -
                780 * u ** 3),
          );
    }
    a[i] = v * smooth(t / 0.4) * smooth((8 - t) / 0.6);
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
    const items = [...svg.querySelectorAll("[data-finish-part]")].filter(
      (e) => e.dataset.finishPart !== "leaf",
    );
    const saved = items.map((e) => [e, e.parentNode, e.nextSibling]);
    const part = (name) => items.filter((e) => e.dataset.finishPart === name);
    const scene = make(svg),
      group = (p, k) => {
        const g = make(p);
        g.append(...part(k));
        return g;
      };
    group(scene, "garden");
    const butterfly = make(scene),
      wings = [0, 1].map((i) => group(butterfly, "side" + i));
    const body = group(butterfly, "body");
    function paper(g, step, d) {
      if (n > step) {
        const bg = make(g, "path", { d, fill: "white" });
        g.prepend(bg);
      }
    }
    paper(body, 0, data.steps[0].paths[0].d);
    paper(body, 1, data.steps[1].paths[0].d + "Z");
    wings.forEach((g, i) => {
      paper(g, 4 + 2 * i, data.steps[25 + i].d.split("Z")[0] + "Z");
      paper(g, 5 + 2 * i, data.steps[27].regions[i].d.split("Z")[0] + "Z");
    });
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const a = smooth((t - 1.15) / 2.15),
        b = smooth((t - 4.1) / 2.6);
      const arc = Math.sin(Math.PI * b),
        lift = Math.sin(Math.PI * a);
      const x = 260 - 194 * a + 388 * b + 15 * lift;
      const y = 218 + 137 * a - 188 * arc - 45 * lift;
      const size = 1 - 0.73 * smooth((t - 1.05) / 1.92) + 0.24 * arc;
      const flying = lift + arc;
      const flap = 0.5 - 0.5 * Math.cos(t * 13.4);
      const fold =
        0.86 * Math.exp(-((t - 0.72) ** 2) / 0.075) +
        0.77 * flap * flying +
        0.48 * (a - arc * 0.85) * (0.5 + 0.5 * Math.cos(t * 4.8));
      tr(
        butterfly,
        "translate(" +
          x +
          " " +
          y +
          ") rotate(" +
          (-22 * lift + 26 * arc) +
          ") scale(" +
          size +
          ") translate(-260 -218)",
      );
      wings.forEach((g, i) => {
        const hinge = i ? 278 : 242;
        tr(
          g,
          "translate(" +
            hinge +
            " 240) skewY(" +
            (i ? -1 : 1) * fold * 14 +
            ") scale(" +
            Math.max(0.15, Math.cos(fold * 1.52)) +
            " 1) translate(" +
            -hinge +
            " -240)",
        );
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
