import { smooth } from "./smooth.js";
const bites = [1.28, 3.04, 4.87];
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 513;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (const t of bites) {
    for (let j = 0; j < 52; j++) {
      const off = Math.floor(44100 * (t + rand() ** 2 * 0.31)),
        v = 0.012 + 0.078 * rand(),
        f = 250 + rand() * 2000;
      let low = 0;
      for (let i = 0; i < 2200; i++) {
        const u = i / 44100;
        low += 0.44 * (rand() * 2 - 1 - low);
        a[off + i] +=
          v *
          smooth(u / 0.001) *
          Math.exp(-u * (j % 3 ? 190 : 94)) *
          (low + 0.36 * Math.sin(6.283 * f * u * (1 - u * 4)));
      }
    }
  }
  return a;
}

export function scene(svg) {
  let restore;
  function setup() {
    const nodes = [...svg.querySelectorAll('[data-finish-part="slice"]')];
    const saved = nodes.map((e) => [e, e.parentNode, e.nextSibling]);
    function make(parent, tag, attrs = {}) {
      const el = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
      parent.append(el);
      return el;
    }
    const scene = make(svg, "g"),
      defs = make(scene, "defs");
    const clip = make(make(defs, "clipPath", { id: "bite-mask" }), "path");
    const piece = make(scene, "g", { "clip-path": "url(#bite-mask)" });
    piece.append(...nodes);
    const edge = make(scene, "path", {
      fill: "none",
      stroke: "#26352d",
      "stroke-width": 3.7,
      "stroke-linecap": "round",
    });
    const cuts = [
      "M320 45H540",
      "M403.73 150 Q411 163 420 155 Q428 170 437 155 Q446 162 452.27 150",
      "M379.47 202 Q385 223 395 224 Q405 240 417 227 Q428 240 439 227 Q451 240 461 224 Q471 223 476.53 202",
      "M359.4 245Q428 280 496.6 245",
    ];
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const stage = t >= 6.84 ? 0 : bites.filter((v) => t >= v).length;
      const d = cuts[stage];
      clip.setAttribute(
        "d",
        d +
          " L540 " +
          [45, 150, 202, 245][stage] +
          " V330 H320 V" +
          [45, 150, 202, 245][stage] +
          "Z",
      );
      edge.setAttribute("d", stage ? d : "");
      const rise = smooth((t - 0.36) / 0.72) * (1 - smooth((t - 5.22) / 0.86));
      const bounce = bites.reduce(
        (v, b) => v + Math.sin(Math.PI * smooth((t - b) / 0.38)),
        0,
      );
      const angle = rise * 3.4 * Math.sin((t - 0.25) * 3.7);
      scene.setAttribute(
        "transform",
        "translate(0 " +
          (-rise * 23 + 7 * bounce) +
          ") rotate(" +
          angle +
          " 428 280)",
      );
      scene.setAttribute(
        "opacity",
        1 - smooth((t - 6.25) / 0.57) + smooth((t - 6.84) / 0.88),
      );
    };
  }

  const draw = setup();
  return { draw, restore };
}
