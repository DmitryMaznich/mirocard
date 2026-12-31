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
    const rev =
      0.42 * Math.exp(-((t - 1.6) ** 2) / 0.19) +
      0.76 * smooth((t - 2.36) / 2.3) +
      0.19 * smooth((t - 4.9) / 1.2) -
      0.18 * smooth((t - 4.67) / 0.17) -
      0.48 * smooth((t - 5.98) / 0.81);
    phase += (2 * Math.PI * (54 + 146 * rev + 2 * Math.sin(17 * t))) / 44100;
    a[i] =
      smooth((t - 0.35) / 0.31) *
      (1 - smooth((t - 6.02) / 1.22)) *
      (0.45 + 0.49 * rev) *
      (0.107 * Math.sin(phase) +
        0.055 * Math.sin(phase * 2) +
        0.028 * Math.sin(phase * 3.5) +
        0.19 * noise);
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
    const car = make(scene);
    group(car, "car");
    const lights = [0, 1].map((i) => group(car, "lamp" + i));
    const wheels = [0, 1].map((i) => group(car, "wheel" + i));
    const glow = lights.map((g) => {
      if (!g.childElementCount) return null;
      const path = g.querySelector("path[d]");
      const e = make(g, "path", {
        d: path.getAttribute("d"),
        fill: "#fffdeb",
        stroke: "#ffef93",
        "stroke-width": 1.4,
      });
      e.style.filter = "drop-shadow(0 0 6px #ffdb43)";
      return e;
    });
    const layers = [...car.children],
      projected = make(car, "g");
    projected.append(...layers);
    projected.style.transformBox = "view-box";
    projected.style.transformOrigin = "36.35% 55%";
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      // The virtual camera widens before launch. Travel is measured along the optical axis.
      const reset = t >= 6.94;
      const u = reset ? 0 : Math.min(1, Math.max(0, (t - 1.96) / 4.91));
      const distance = 0.91 * u * u;
      const focal = reset ? 1 : 1 - 0.32 * smooth((t - 0.18) / 1.72);
      const zoom = focal / (1 - distance);
      const x = distance * 1420;
      const horizon = 198 - 155 * smooth((distance - 0.42) / 0.44);
      const center = 260 - 55 * smooth((distance - 0.18) / 0.5);
      const pitch = reset
        ? 0
        : 0.45 * Math.sin(t * 35) * smooth(t / 0.6) * (1 - smooth(u / 0.5));
      tr(
        car,
        "translate(260 " +
          (horizon + pitch) +
          ") scale(" +
          zoom +
          ") translate(" +
          -center +
          " " +
          -horizon +
          ")",
      );
      // Perspective foreshortening increases towards the rear axle.
      const depth = 0.0003 * smooth(distance / 0.69);

      const projection =
        "matrix3d(1,0,0," + depth + ",0,1,0,0,0,0,1,0,0,0,0,1)";
      projected.style.transform = projection;
      scene.style.opacity = reset ? smooth((t - 6.94) / 0.82) : 1;
      glow.forEach((g) => {
        if (g) g.style.opacity = reset ? 0 : smooth((t - 0.62) / 0.26);
      });
      [
        [361, 317, 27, 64],
        [464, 302, 23, 56],
      ].forEach(([cx, cy, a, b], i) => {
        tr(
          wheels[i],
          "translate(" +
            cx +
            " " +
            cy +
            ") scale(" +
            a / b +
            " 1) rotate(" +
            ((-x / 64) * 180) / Math.PI +
            ") scale(" +
            b / a +
            " 1) translate(" +
            -cx +
            " " +
            -cy +
            ")",
        );
      });
    };
  }
  const draw = setup();
  return { draw, restore };
}
