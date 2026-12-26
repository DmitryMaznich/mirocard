import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 5,
    noise = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    noise = 0.83 * noise + 0.17 * (seed / 1073741824 - 1);
    for (const hit of [2.35, 2.95, 3.55, 4.15]) {
      const u = t - hit;
      if (u > 0 && u < 0.18)
        a[i] += 0.11 * Math.sin(940 * u) * Math.exp(-32 * u) * smooth(u * 150);
    }
    const v = t - 5.62;
    if (v > 0) a[i] += 0.72 * noise * smooth(v * 19) * Math.exp(-3 * v);
    for (let j = 0; j < 13; j++) {
      const u = v - 0.062 * j;
      if (u > 0 && u < 0.22)
        a[i] +=
          0.054 *
          Math.sin((1600 + 700 * (j % 5) + 4100 * u) * u) *
          smooth(u * 180) *
          Math.exp(-23 * u);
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
    const waves = group(scene, "waves"),
      ice = group(scene, "ice");
    const rim = make(ice, "path", {
      d: "M168 385 Q256 369 344 385",
      fill: "none",
      stroke: "#222e2b",
      "stroke-width": 5,
    });
    ice.prepend(rim);
    const sea = make(scene, "path", {
      d: "M249 450 q14 -10 28 0 t28 0 M450 450 q14 -10 28 0 t28 0",
      fill: "none",
      stroke: "#128fe5",
      "stroke-linecap": "round",
      "stroke-width": 6,
    });
    const clip = make(make(scene, "defs"), "clipPath", { id: "waterline" });
    make(clip, "rect", { x: 0, y: 0, width: 520, height: 450 });
    const bird = make(make(scene, "g", { "clip-path": "url(#waterline)" }));
    const feet = [0, 1].map((i) => group(bird, "foot" + i));
    const torso = make(bird),
      wings = [0, 1].map((i) => group(torso, "wing" + i));
    for (const cx of [150, 366])
      make(torso, "ellipse", { cx, cy: 224, rx: 14, ry: 25, fill: "#434645" });
    make(torso, "path", {
      d:
        data.steps[0].paths[0].d +
        " L346 222 L370 277 C410 348 355 388 256 388 C138 390 98 329 157 220Z",
      fill: "white",
    });
    group(torso, "body");
    const eyes = group(torso, "eyes");
    const water = make(scene, "g", {
      stroke: "#159fe9",
      "stroke-width": 5,
      fill: "none",
      "stroke-linecap": "round",
    });
    const ripple = make(water, "ellipse", { cx: 376, cy: 450 });
    const drops = Array.from({ length: 18 }, (_, i) =>
      make(water, "ellipse", {
        fill: "#65cdff",
        rx: 2 + (i % 3),
        ry: 4 + (i % 5),
        "stroke-width": 1.5,
      }),
    );
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const z = smooth((t - 3.55) / 1.2),
        s = 1 - 0.46 * z,
        x = 260 - 121 * z;
      rim.style.opacity = smooth((t - 4.61) * 18);
      sea.style.opacity = z;
      const pose =
        "translate(" + x + " 430) scale(" + s + ") translate(-260 -430)";
      tr(
        ice,
        pose + " rotate(" + 1.2 * Math.sin(t * 5) * smooth(t / 2) + " 260 430)",
      );
      tr(waves, pose + " translate(0 " + 6 * Math.sin(t * 4) + ")");
      const u = Math.max(0, Math.min(1.7, t - 4.65)),
        j = Math.min(1, u);
      const y = 430 - 4 * 115 * u * (1 - u) + 20 * j;
      const crouch = 0.13 * Math.exp(-((t - 4.47) ** 2) / 0.022);
      tr(
        bird,
        "translate(" +
          (x + 237 * smooth(j)) +
          " " +
          y +
          ") scale(" +
          s +
          " " +
          s * (1 - crouch) +
          ") translate(-260 -430)",
      );
      const walk = smooth((t - 1.6) * 4) * (1 - smooth((t - 4.15) * 4)),
        w = Math.sin(((t - 1.75) * Math.PI) / 0.6) * walk;
      tr(torso, "rotate(" + (3 * w - 12 * Math.sin(j * Math.PI)) + " 260 390)");
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1;
        tr(feet[i], "translate(0 " + -21 * Math.max(0, w * sign) + ")");
        const flap =
          43 * (0.5 - 0.5 * Math.cos(t * 7.4)) * (1 - smooth((t - 1.65) * 3)) +
          31 * Math.sin(j * Math.PI);
        tr(
          wings[i],
          "rotate(" + -sign * flap + " " + (i ? 365 : 150) + " 226)",
        );
      }
      tr(
        eyes,
        "translate(0 111) scale(1 " +
          (1 - 0.92 * Math.exp(-((t - 1.8) ** 2) / 0.006)) +
          ") translate(0 -111)",
      );
      const v = t - 5.62;
      water.style.opacity = smooth(v * 9);
      ripple.setAttribute("rx", Math.max(0, Math.min(120, 25 + 65 * v)));
      ripple.setAttribute("ry", 9 + 3 * Math.sin(v * 9));
      ripple.style.opacity = 1 - smooth((v - 1) / 1.25);
      drops.forEach((e, i) => {
        const f = (v - 0.03 * (i % 6)) / (0.63 + 0.11 * (i % 5));
        e.style.opacity = f > 0 && f < 1 ? 1 : 0;
        tr(
          e,
          "translate(" +
            (376 + (i % 2 ? 1 : -1) * (26 + 6 * i) * f) +
            " " +
            (450 - 4 * f * (1 - f) * (46 + 17 * (i % 6))) +
            ") rotate(" +
            (i % 2 ? 22 : -22) +
            ")",
        );
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
