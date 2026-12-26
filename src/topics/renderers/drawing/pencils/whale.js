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
    lo += 0.026 * (x - lo);
    mid += 0.19 * (x - mid);
    for (const hit of [1.05, 2.77, 5.25]) {
      const u = t - hit;
      if (u < 0) continue;
      const splash = hit > 5;
      a[i] +=
        smooth(u / 0.16) *
        Math.exp(-u * (splash ? 1.55 : 3.3)) *
        (splash ? 0.7 * lo + 0.35 * mid : 0.47 * mid + 0.075 * x);
      if (splash)
        for (let j = 0; j < 12; j++) {
          const v = u - j * 0.095;
          if (v > 0 && v < 0.23)
            a[i] +=
              0.036 *
              Math.sin((1600 + 430 * (j % 4) + 4100 * v) * v) *
              smooth(v * 130) *
              Math.exp(-19 * v);
        }
    }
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
    const items = [...svg.querySelectorAll("[data-finish-part]")];
    const saved = items.map((e) => [e, e.parentNode, e.nextSibling]);
    const scene = make(svg),
      group = (p, k) => {
        const g = make(p);
        g.append(...items.filter((e) => e.dataset.finishPart === k));
        return g;
      };
    const clip = make(make(scene, "defs"), "clipPath", { id: "line" });
    make(clip, "path", {
      d: "M0 0 H520 V397 H470 Q447 412 425 397 C391 374 374 412 353 398 C321 375 304 425 277 405 Q252 397 228 401 Q205 412 186 398 C154 377 142 421 119 398 C89 375 78 418 50 400 H0Z",
    });
    const whale = make(make(scene, "g", { "clip-path": "url(#line)" }));
    const tail = group(whale, "tail");
    group(whale, "body");
    make(whale, "ellipse", {
      cx: 135,
      cy: 255,
      rx: 17,
      ry: 20,
      fill: "#4487d7",
    });
    const eye = group(whale, "eye");
    const white = make(eye, "path", {
      d: data.steps.find((step) => step.part === "eye").paths[0].d,
      fill: "white",
    });
    eye.prepend(white);
    const drops = [0, 1, 2].map((i) => group(whale, "drop" + i));
    const waves = [0, 1].map((i) => group(scene, "wave" + i));
    const bubbles = Array.from({ length: 15 }, (_, i) =>
      make(scene, "circle", {
        r: 3 + (i % 5),
        stroke: "#1681bd",
        fill: "#88def1",
        "stroke-width": 2,
      }),
    );
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const z = smooth(t / 0.6),
        d = smooth((t - 4.45) / 2.45),
        rise = Math.sin(d * Math.PI);
      tr(
        whale,
        "translate(" +
          -84 * d +
          " " +
          (365 * d - 5 * z * Math.sin(3 * t)) +
          ") rotate(" +
          -30 * rise +
          " 246 300)",
      );
      tr(
        eye,
        "translate(0 255) scale(1 " +
          (1 -
            0.94 *
              (Math.exp(-((t - 0.75) ** 2) / 0.012) +
                Math.exp(-((t - 4.2) ** 2) / 0.015))) +
          ") translate(0 -255)",
      );
      tr(
        tail,
        "translate(0 241) skewX(" +
          (5 + 10 * smooth((t - 3.6) / 0.7)) * z * Math.sin(t * 5) +
          ") translate(0 -241)",
      );
      drops.forEach((g, i) => {
        const u = t - (t < 2.66 ? 1.05 : 2.77) - i * 0.035;
        const f = smooth(u / 0.32) * (1 - smooth((u - 0.75) / 0.65));
        const size = 1 - smooth((t - 0.15) / 0.48) + f;
        g.style.opacity = smooth(size / 0.32);
        tr(
          g,
          "translate(177 183) scale(" +
            Math.max(0.001, size) +
            " " +
            Math.max(0.001, size * (1 + 0.36 * f)) +
            ") translate(-177 -183)",
        );
      });
      waves.forEach((g, i) =>
        tr(
          g,
          "translate(0 " + (4 + 6 * rise) * z * Math.sin(4 * t + i * 3) + ")",
        ),
      );
      bubbles.forEach((g, i) => {
        const u = (t - 5.22 - i * 0.077) / 0.85;
        g.style.opacity = u > 0 && u < 1 ? Math.sin(Math.PI * u) : 0;
        tr(
          g,
          "translate(" +
            (145 + i * 13 + (i % 2 ? 1 : -1) * 60 * u) +
            " " +
            (404 - 4 * u * (1 - u) * (34 + 12 * (i % 5))) +
            ")",
        );
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
