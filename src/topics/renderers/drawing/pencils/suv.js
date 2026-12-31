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
    phase += (2 * Math.PI * (44 + 113 * rev + 2 * Math.sin(17 * t))) / 44100;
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
    const car = make(scene),
      rightArm = group(car, "rightArm"),
      rearArm = group(car, "rearArm"),
      well = group(car, "well"),
      far = group(car, "far"),
      tread = group(far, "tread");
    const leftArm = group(car, "leftArm");
    const bases = [0, 1].map((i) => group(car, "base" + i));
    const shell = group(car, "car");
    const tracks = [
      tread,
      group(bases[0], "tread0"),
      group(bases[1], "tread1"),
    ].map((g, i) => {
      const [cx, cy, a, start] = [
        [105, 265, 32, 251],
        [342, 265, 32, 251],
        [466, 245, 28, 221],
      ][i];
      const clip = make(make(scene, "defs"), "clipPath", { id: "track" + i });
      make(clip, "rect", {
        x: cx - a - 23,
        y: start + 1,
        width: a + 23,
        height: cy + 2 * a - start - 2,
      });
      g.setAttribute("clip-path", "url(#track" + i + ")");
      const rows = [...g.children];
      if (rows.length)
        while (rows.length < 7) {
          const row = rows[0].cloneNode(true);
          g.append(row);
          rows.push(row);
        }
      return (travel) =>
        rows.forEach((row, j) => {
          const y = 260 + 16 * (j - (i === 2 ? 3 : 1)) + (travel % 16);
          const left = (q) =>
            cx -
            11.5 -
            a * Math.sqrt(Math.max(0, 1 - ((q - cy) / (2 * a)) ** 2));
          row.style.display = y > cy + 2 * a - 4 ? "none" : "";
          row.setAttribute(
            "d",
            "M" +
              (left(y) - 8) +
              " " +
              y +
              " L" +
              left(y + 4) +
              " " +
              (y + 4) +
              " L" +
              (left(y) + 8) +
              " " +
              y,
          );
        });
    });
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
    projected.style.transformOrigin = "33% 50%";
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      // The virtual camera widens before launch. Travel is measured along the optical axis.
      const reset = t >= 6.94;
      const u = reset ? 0 : Math.min(1, Math.max(0, (t - 1.13) / 5.68));
      const distance = 0.91 * u ** 4;
      const zoom = (1 - 0.2 * (reset ? 0 : smooth(t / 1.35))) / (1 - distance);
      const x = 660 * u * u + 330 * u ** 4;
      const horizon = 177 - 240 * smooth((distance - 0.14) / 0.65);
      const center = 260 - 87 * smooth((distance - 0.04) / 0.5);
      const pitch = reset
        ? 0
        : 0.65 * Math.sin(t * 35) * smooth(t / 0.6) * (1 - smooth(u / 0.38));
      const road = (v) =>
        -5 * Math.exp(-(((v - 135) / 34) ** 2)) -
        3 * Math.exp(-(((v - 320) / 29) ** 2));
      const f = road(x),
        r = road(x - 145);
      const bounce =
        pitch +
        0.6 * f +
        0.35 * r +
        2.6 * Math.sin(u * 29) * Math.sin(Math.PI * u);
      for (const g of [shell, ...lights, well])
        tr(
          g,
          "translate(0 " +
            bounce +
            ") rotate(" +
            ((r - f) * 0.23 + Math.sin(25 * u) * 0.45 * Math.sin(Math.PI * u)) +
            " 300 225)",
        );
      tr(far, "translate(0 " + f + ")");
      const tilt =
        (((r - f) * 0.23 + Math.sin(25 * u) * 0.45 * Math.sin(Math.PI * u)) *
          Math.PI) /
        180;
      function arm(g, bodyX, hubX, dy) {
        const mount = bounce + Math.sin(tilt) * (bodyX - 300);
        if (g !== rearArm) {
          const k = (dy - mount) / 20;
          tr(
            g,
            "matrix(1 " +
              Math.sin(tilt) +
              " 0 " +
              (1 + k) +
              " 0 " +
              (mount - 251 * k - bodyX * Math.sin(tilt)) +
              ")",
          );
          return;
        }
        const k = (dy - mount) / (hubX - bodyX);
        tr(g, "matrix(1 " + k + " 0 1 0 " + (dy - k * hubX) + ")");
      }
      arm(leftArm, 157, 105, f);
      arm(rightArm, 239, 287, f);
      arm(rearArm, 393, 415, r);
      bases.forEach((g, i) => tr(g, "translate(0 " + (i ? r : f) + ")"));
      tracks.forEach((move) => move(x));
      tr(
        car,
        "translate(260 " +
          horizon +
          ") scale(" +
          zoom +
          ") translate(" +
          -center +
          " " +
          -horizon +
          ")",
      );
      const depth = 0.00054 * smooth(distance / 0.69);
      const projection =
        "matrix3d(1,0,0," + depth + ",0,1,0,0,0,0,1,0,0,0,0,1)";
      projected.style.transform = projection;
      scene.style.opacity = reset ? smooth((t - 6.94) / 0.82) : 1;
      glow.forEach((g) => {
        if (g) g.style.opacity = reset ? 0 : smooth((t - 0.62) / 0.26);
      });
      [
        [342, 265, 32, 64],
        [466, 245, 28, 56],
      ].forEach(([cx, cy, a, b], i) => {
        tr(
          wheels[i],
          "translate(" +
            cx +
            " " +
            (cy + (i ? r : f)) +
            ") scale(" +
            a / b +
            " 1) rotate(" +
            ((-x / b) * 180) / Math.PI +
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
