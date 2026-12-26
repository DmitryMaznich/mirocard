import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let phi = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100,
      env = smooth((t - 2.2) / 1.35) * (1 - smooth((t - 4.5) / 1.92));
    phi +=
      (2 *
        Math.PI *
        (116 +
          48 * smooth((t - 2.2) / 1.9) +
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
    const items = [...svg.querySelectorAll("[data-finish-part]")].filter(
      (e) => e.dataset.finishPart !== "leaf",
    );
    const saved = items.map((e) => [e, e.parentNode, e.nextSibling]);
    const part = (name) => items.filter((e) => e.dataset.finishPart === name);
    const original = [...svg.childNodes];
    svg.replaceChildren();
    const scene = make(svg);
    const bg = structuredClone(data);
    const region = bg.steps.at(-1).regions[0];
    region.d = region.d.split("Z")[0] + "Z";
    const paper = document.createElementNS(svg.namespaceURI, "svg");
    scene.append(paper);
    const bgPlayer = temporary(paper, bg);
    bgPlayer.restore(N);
    paper
      .querySelectorAll('[data-finish-part]:not([data-finish-part="leaf"])')
      .forEach((e) => e.remove());
    paper.setAttribute("width", 520);
    paper.setAttribute("height", 520);
    scene.append(paper);
    const bug = make(scene);
    const group = (name, base) => {
      let g = make(bug);
      if (base)
        make(g, "path", {
          d: base,
          fill: "white",
          stroke: "#26352d",
          "stroke-width": 3.5,
        });
      g.append(...part(name));
      return g;
    };
    const legs = [0, 1].map((i) => group("legs" + i));
    const belly = make(bug);
    make(belly, "ellipse", {
      cx: 260,
      cy: 282,
      rx: 103,
      ry: 133,
      fill: "#242b29",
      stroke: "#18211f",
      "stroke-width": 4,
    });
    for (const y of [232, 267, 302, 337, 372]) {
      const w = Math.sqrt(1 - ((y - 282) / 133) ** 2) * 99;
      make(belly, "path", {
        d: "M" + (260 - w) + " " + y + "q" + w + " 30 " + 2 * w + " 0",
        stroke: "#434c49",
        "stroke-width": 4,
        fill: "none",
      });
    }
    const wings = [-1, 1].map((sign) => {
      const g = make(bug),
        f = make(g, "g", {
          transform: "translate(260 195) scale(" + sign + " 1)",
        });
      make(f, "path", {
        d: "M0 0C48 7 211 47 211 107C211 182 81 142 0 0Z",
        fill: "#e5f6ff",
        "fill-opacity": 0.89,
        stroke: "#496b78",
        "stroke-width": 3,
      });
      for (const d of [
        "M0 0Q91 75 203 116",
        "M73 52L145 135",
        "M138 90L191 82",
      ])
        make(f, "path", {
          d,
          stroke: "#88a9b5",
          "stroke-width": 2,
          fill: "none",
        });
      return g;
    });
    const shell = ["left", "right"].map((name) => {
      const wing = l.steps.find(step => step.part === name && step.tool === "bright_red");
      return group(name, wing.d.split("Z")[0] + "Z");
    });
    const seam = group("seam");
    const ants = [0, 1].map((i) => group("ant" + i, l.steps[6 + i].paths[1].d));
    group("head", l.steps[2].paths[0].d);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
      svg.replaceChildren(...original);
    };
    return (t) => {
      const returning = t >= 6.8;
      const u = returning ? 0 : t;
      const open = smooth((u - 1.42) / 1.21),
        flap = smooth((u - 2.06) / 0.83),
        launch = smooth((u - 3.1) / 2.98);
      const scale = 1 - 0.29 * smooth((u - 1.22) / 1.45) - 0.29 * launch;
      const x = 260 + 35 * launch + flap * 12 * Math.sin(u * 3.6);
      const y = 260 - 32 * flap - 475 * launch + flap * 6 * Math.sin(u * 5);
      bug.setAttribute(
        "transform",
        "translate(" +
          x +
          " " +
          y +
          ") rotate(" +
          flap * 5 * Math.sin(u * 4) +
          ") scale(" +
          scale +
          ") translate(-260 -260)",
      );
      bug.setAttribute("opacity", returning ? smooth((t - 6.8) / 1) : 1);
      belly.setAttribute("opacity", smooth(open * 8));
      seam.setAttribute("opacity", 1 - smooth(open * 22));
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1;
        ants[i].setAttribute(
          "transform",
          "rotate(" +
            sign *
              15 *
              Math.sin(u * 8 + i) *
              smooth(u / 0.35) *
              (1 - 0.7 * open) +
            " " +
            (260 + sign * 20) +
            " 104)",
        );
        shell[i].setAttribute(
          "transform",
          "rotate(" + -sign * 61 * open + " 260 179)",
        );
        legs[i].setAttribute(
          "transform",
          "translate(260 280) scale(" +
            (1 - 0.55 * flap) +
            " " +
            (1 - 0.15 * flap) +
            ") translate(-260 -280)",
        );
        const beat = Math.sin(2 * Math.PI * 4.8 * u);
        wings[i].setAttribute(
          "transform",
          "translate(260 195) rotate(" +
            sign * (56 - 40 * flap + 17 * beat * flap) +
            ") scale(" +
            flap * (0.91 + 0.09 * beat) +
            " " +
            (0.55 + 0.35 * beat) +
            ") translate(-260 -195)",
        );
      }
    };
  }

  const draw = setup();
  return { draw, restore };
}
