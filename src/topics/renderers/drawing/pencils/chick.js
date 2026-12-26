import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  for (const start of [0.45, 0.68, 4.97, 5.19, 6.52, 6.81]) {
    let phase = 0;
    for (let i = 0; i < 7056; i++) {
      const u = i / 7056;
      phase +=
        (2 *
          Math.PI *
          (2250 + 1150 * Math.sin(u * 3.8) + 170 * Math.sin(30 * start))) /
        44100;
      a[Math.round(start * 44100) + i] =
        0.075 *
        Math.sin(Math.PI * u) ** 2 *
        (Math.sin(phase) + 0.17 * Math.sin(phase * 2));
    }
  }
  return a;
}

export function scene(svg, data, temporary) {
  let restore;
  const N = data.steps.length;
  const l = data;
  function setup() {
    const make = (parent, tag = "g", attrs = {}) => {
      const e = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      parent.append(e);
      return e;
    };
    const original = [...svg.childNodes];
    svg.replaceChildren();
    const bg = structuredClone(data);
    for (const i of [15, 21]) {
      const r = bg.steps[i].regions[0];
      r.d = r.d.split("Z")[0] + "Z";
      bg.steps[i].d = r.d;
    }
    const temp = temporary(svg, bg);
    temp.restore(N);
    const items = [...svg.querySelectorAll("[data-finish-part]")].filter(
      (e) => e.dataset.finishPart !== "leaf",
    );
    const part = (name) => items.filter((e) => e.dataset.finishPart === name);
    const scene = make(svg),
      group = (p, name) => {
        const g = make(p);
        g.append(...part(name));
        return g;
      };
    group(scene, "grass");
    make(scene, "path", {
      d: "M290 266 L309 266 M358 264 L375 264",
      stroke: "#25312c",
      "stroke-width": 4,
    });
    group(scene, "shell");
    const grains = [0, 1, 2].map((i) => group(scene, "g" + i));
    grains.forEach((g, i) => {
      const e = make(g, "path", { d: l.steps[20].regions[i].d, fill: "white" });
      g.prepend(e);
    });
    const bird = make(scene),
      feet = group(bird, "feet"),
      upper = make(bird);
    make(upper, "path", { d: bg.steps[15].d, fill: "white" });
    for (const r of l.steps[19].regions) {
      const e = make(feet, "path", { d: r.d, fill: "white" });
      feet.prepend(e);
    }
    group(upper, "tail");
    group(upper, "body");
    const wing = group(upper, "wing");
    const base = make(wing, "path", {
      d: l.steps[16].regions[0].d,
      fill: "#ffe736",
    });
    wing.prepend(base);
    const eye = group(upper, "eye");
    restore = () => svg.replaceChildren(...original);
    return (t) => {
      const pulse = (at, w) => smooth(1 - Math.abs(t - at) / w);
      let x = 0,
        angle = 0;
      [1.6, 2.9, 4.2].forEach((at, i) => {
        const f = pulse(at, 0.53);
        x += [12, -12, -41][i] * f;
        angle += [-12, -5, -14][i] * f;
        grains[i].style.opacity = 1 - smooth((t - at + 0.045) / 0.09);
      });
      const jump = Math.max(0, 1 - ((t - 5.98) / 0.44) ** 2);
      bird.setAttribute("transform", "translate(" + x + " " + -jump * 35 + ")");
      upper.setAttribute("transform", "rotate(" + angle + " 365 237)");
      wing.setAttribute(
        "transform",
        "rotate(" + -26 * jump * (0.6 + 0.4 * Math.cos(23 * t)) + " 307 161)",
      );
      eye.setAttribute(
        "transform",
        "translate(0 187) scale(1 " +
          (1 -
            0.92 *
              (pulse(0.93, 0.155) + pulse(4.79, 0.15) + pulse(7.25, 0.17))) +
          ") translate(0 -187)",
      );
    };
  }

  const draw = setup();
  return { draw, restore };
}
