import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 5,
    noise = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    noise += 0.16 * (seed / 1073741824 - 1 - noise);
    for (let j = 0; j < 6; j++) {
      const u = t - 0.9 - j * 0.49;
      if (u >= 0 && u < 0.32)
        a[i] +=
          (0.1 * Math.sin((1090 + 110 * (j % 2) - 880 * u) * u) +
            0.29 * noise) *
          smooth(u / 0.018) *
          Math.exp(-20 * u);
    }
    for (const hit of [4.42, 5.08, 6.35]) {
      const u = t - hit;
      if (u >= 0 && u < 0.32) a[i] += 0.087 * noise * Math.sin(u * 9.817) ** 2;
    }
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
    group(scene, "plant");
    const turtle = make(scene),
      legs = [0, 1, 2, 3].map((i) => group(turtle, "leg" + i));
    const clip = make(make(scene, "defs"), "clipPath", { id: "neckLimit" });
    const boundary = make(clip, "rect", {
      x: 0,
      y: 0,
      width: 520,
      height: 520,
    });
    const neck = group(
        make(turtle, "g", { "clip-path": "url(#neckLimit)" }),
        "head",
      ),
      shell = group(turtle, "shell");
    if (n >= 3) {
      const base = make(shell, "path", {
        d: data.steps[0].paths[0].d + " L339 285 C356 370 42 374 54 291Z",
        fill: "white",
      });
      shell.prepend(base);
    }
    group(scene, "ground");
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const z = smooth(t / 0.73),
        walk = smooth((t - 0.71) / 2.89),
        size = 1 - 0.195 * z;
      const bend = smooth((t - 3.45) / 1.07) * (1 - smooth((t - 5.45) / 0.7)),
        hide = smooth((t - 6.12) / 0.94);
      const sniff =
        Math.exp(-((t - 4.55) ** 2) / 0.024) +
        Math.exp(-((t - 5.2) ** 2) / 0.024);
      tr(
        turtle,
        "translate(" +
          (16 + 36 * walk) +
          " 389) scale(" +
          size +
          ") translate(-16 -389)",
      );
      const phase = ((t - 0.41) * Math.PI) / 0.49,
        env = smooth((t - 0.36) / 0.3) * (1 - smooth((t - 3.1) / 0.4));
      legs.forEach((g, i) => {
        const sign = [1, -1, -1, 1][i];
        tr(
          g,
          "translate(" +
            sign * 5 * Math.cos(phase) * env +
            " " +
            -8 * env * Math.max(0, sign * Math.sin(phase)) +
            ")",
        );
      });
      tr(shell, "translate(0 " + -1.6 * env * Math.sin(phase) ** 2 + ")");
      boundary.setAttribute("height", 520 - 204 * smooth((t - 6.12) / 0.44));
      tr(
        neck,
        "translate(" +
          (-181 * hide + 3 * sniff) +
          " " +
          (34 * hide + 3 * sniff) +
          ") rotate(" +
          (34 * bend - 2 * env * Math.sin(phase)) +
          " 332 215)",
      );
    };
  }

  const draw = setup();
  return { draw, restore };
}
