import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 23,
    lo = 0,
    mid = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    const x = seed / 1073741824 - 1;
    const swell = 0.5 + 0.5 * Math.sin(t * 2.7 + 0.35 * Math.sin(4 * t));
    lo += 0.016 * (x - lo);
    mid += (0.065 + 0.09 * swell) * (x - mid);
    a[i] =
      smooth(t / 0.48) *
      smooth((8 - t) / 0.8) *
      (0.39 * lo + (0.045 + 0.14 * swell) * mid + 0.012 * swell * x);
  }
  return a;
}

export function scene(svg, data, temporary) {
  let restore;
  const N = data.steps.length;
  function setup() {
    const make = (parent, tag = "g", attrs = {}) => {
      const e = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
      parent.append(e);
      return e;
    };
    const original = [...svg.childNodes];
    svg.replaceChildren();
    const bg = structuredClone(data),
      h = bg.steps[15];
    h.d = h.regions[0].d =
      "M142 414 L78 284 H422 L358 414Z " + h.d.split("Z").slice(1).join("Z");
    bg.steps[1].paths[0].d = "M78 284 L142 414";
    bg.steps[1].paths[1].d = "M422 284 L358 414";
    temporary(svg, bg).restore(N);
    const items = [...svg.querySelectorAll("[data-finish-part]")];
    const scene = make(svg),
      group = (p, k) => {
        const g = make(p);
        g.append(...items.filter((e) => e.dataset.finishPart === k));
        return g;
      };
    const sun = group(scene, "sun");
    const clip = make(make(scene, "defs"), "clipPath", { id: "horizon" });
    const mask = make(clip, "path", {
      d:
        "M0 0 H520 V392 H484" +
        " c-20 0 -34 -16 -56 -16 s-38 16 -56 16".repeat(4) +
        " H0Z",
    });
    const ship = group(
      make(scene, "g", { "clip-path": "url(#horizon)" }),
      "ship",
    );
    const opaque = make(ship, "path", {
      d: "M142 414 L78 284 H422 L358 414Z M240 284 V28 H256 V284Z M240 84 L96 264 H240Z M256 88 L402 264 H256Z",
      fill: "white",
    });
    ship.prepend(opaque);
    const flag = group(ship, "flag");
    const base = make(flag, "path", {
      d: "M256 30 L331 54 L256 78Z",
      fill: "white",
    });
    flag.prepend(base);
    const waves = [group(scene, "sea0"), group(scene, "sea1")];
    restore = () => svg.replaceChildren(...original);
    const tr = (e, v) => e.setAttribute("transform", v);
    return (t) => {
      const z = smooth(t / 0.65),
        w = t * 2.85,
        dy = 4 * Math.sin(w) * z;
      tr(mask, "translate(0 " + dy + ")");
      tr(waves[0], "translate(0 " + dy + ")");
      tr(waves[1], "translate(0 " + -4 * Math.sin(w + 0.6) * z + ")");
      tr(
        ship,
        "translate(" +
          485 * smooth((t - 1.6) / 6) +
          " " +
          (dy + 2 * Math.sin(w + 0.7) * z) +
          ") rotate(" +
          3.8 * z * Math.sin(w - 0.4) +
          " 250 379)",
      );
      tr(
        flag,
        "translate(256 54) skewY(" +
          z * 8 * Math.sin(10 * t) +
          ") scale(" +
          (1 - 0.13 * z * (1 - Math.cos(10 * t))) +
          " 1) translate(-256 -54)",
      );
      tr(sun, "rotate(" + 5 * z * Math.sin(1.7 * t) + " 423 98)");
    };
  }

  const draw = setup();
  return { draw, restore };
}
