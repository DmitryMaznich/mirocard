import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let phi = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100,
      env = smooth((0.8 * t) / 1.35) * (1 - smooth((t - 5.7) / 1.15));
    phi +=
      (2 *
        Math.PI *
        (116 +
          48 * smooth((0.8 * t) / 1.9) +
          6 * Math.sin(t * 7) +
          3 * Math.sin(t * 15))) /
      44100;
    a[i] =
      env *
      (0.038 + 0.006 * Math.sin(t * 29)) *
      (Math.sin(phi) +
        0.42 * Math.sin(2 * phi) +
        0.17 * Math.sin(3 * phi) +
        0.08 * Math.sin(5 * phi));
  }
  return a;
}

export function scene(svg, data) {
  let restore;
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
    group(scene, "flower");
    const bee = make(scene),
      far = group(bee, "far"),
      near = group(bee, "near");
    for (const [g, i] of [
      [near, 6],
      [far, 7],
    ])
      if (g.childElementCount) {
        const base = make(g, "path", {
          d: data.steps[28].regions[i - 6].d,
          fill: "white",
        });
        g.prepend(base);
      }
    const body = group(bee, "bee");
    for (const i of [0, 1]) {
      const e = body.querySelector(
        'path[d="' + data.steps[i].paths[0].d + '"]',
      );
      if (e) {
        const base = make(body, "path", {
          d: e.getAttribute("d") + "Z",
          fill: "white",
        });
        body.prepend(base);
      }
    }
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const f = smooth((t - 0.35) / 1.35),
        flight = f * (1 - smooth((t - 5.7) / 1.1)),
        a = 6.28 * smooth((t - 1.6) / 4.1);
      const land = smooth((t - 5.55) / 1.3),
        radius = 1 - land;
      const x = 145 + 211 * f - 100 * Math.cos(a) * f * radius;
      const y =
        197 +
        55 * f -
        136 * Math.sin(a) * radius +
        6 * Math.sin(t * 5) * flight -
        28 * land;
      const scale = 1 - 0.56 * f;
      tr(
        bee,
        "translate(" +
          x +
          " " +
          y +
          ") rotate(" +
          (flight * 10 * Math.sin(3 * t) + 10 * land) +
          ") scale(" +
          scale +
          ") translate(-145 -197)",
      );
      const beat = flight * (0.5 - 0.5 * Math.cos(t * 38));
      tr(
        far,
        "translate(151 161) scale(1 " +
          (1 - 0.55 * beat) +
          ") translate(-151 -161)",
      );
      tr(
        near,
        "translate(151 161) scale(1 " +
          (1 - 0.63 * beat) +
          ") translate(-151 -161)",
      );
    };
  }

  const draw = setup();
  return { draw, restore };
}
