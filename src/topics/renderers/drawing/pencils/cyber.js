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
    const speed = smooth((t - 1.1) / 5.25);
    phase +=
      (2 * Math.PI * (170 + 595 * speed - 360 * smooth((t - 6.1) / 0.9))) /
      44100;
    const chime =
      Math.sin(2 * Math.PI * 740 * t) * Math.exp(-((t - 0.75) ** 2) / 0.024);
    a[i] =
      0.047 * chime +
      smooth((t - 1) / 1.2) *
        (1 - smooth((t - 6.1) / 1.2)) *
        (0.04 * Math.sin(phase) +
          0.014 * Math.sin(phase * 2) +
          (0.09 + 0.45 * speed) * noise);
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
      well = group(car, "well"),
      far = group(car, "far");
    const bases = [0, 1].map((i) => group(car, "base" + i));
    const shell = group(car, "car");
    const tracks = [
      group(far, "tread"),
      group(bases[0], "tread0"),
      group(bases[1], "tread1"),
    ].map((g, i) => {
      const [cx, cy, a, b, start] = [
        [91, 265, 26, 64, 290],
        [380, 265, 26, 64, 276],
        [502, 236, 22, 54, 213],
      ][i];
      const rows = [...g.children];
      if (rows.length) {
        const row = rows[0].cloneNode(true);
        g.prepend(row);
        rows.unshift(row);
      }
      return (travel) =>
        rows.forEach((row, j) => {
          const y = start + 15 * (j - 1) + (travel % 15);
          const left =
            cx - 12 - a * Math.sqrt(Math.max(0, 1 - ((y - cy) / b) ** 2));
          row.style.opacity =
            smooth((y - start + 7) / 6) * smooth((cy + b - y) / 8);
          row.setAttribute("d", "M" + (left - 8) + " " + y + "h16");
        });
    });
    const lights = [0, 1].map((i) => group(car, "lamp" + i));
    const wheels = [0, 1].map((i) => group(car, "wheel" + i));
    const glow = lights.map((g, i) => {
      const paths =
        i === 0
          ? g.childElementCount
            ? ["M33 161 H343 L342.19 172 H33.65Z"]
            : []
          : [...g.querySelectorAll("path[d]")].map((p) => p.getAttribute("d"));
      const e = make(g);
      for (const path of paths)
        make(e, "path", {
          d: path,
          fill: "#f4ffff",
          stroke: "#9feaff",
          "stroke-width": 1.7,
        });
      e.style.filter = "drop-shadow(0 0 5px #3abfff)";
      return e;
    });
    const layers = [...car.children],
      projected = make(car, "g");
    projected.append(...layers);
    projected.style.transformBox = "view-box";
    projected.style.transformOrigin = "33% 46%";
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
      const center = 280 - 92 * smooth((distance - 0.04) / 0.5);
      const f = -1.9 * Math.sin(x / 31) * Math.sin(Math.PI * u),
        r = -1.9 * Math.sin((x - 122) / 31) * Math.sin(Math.PI * u);
      const bounce = 0.55 * f + 0.45 * r - 1.6 * Math.sin(Math.PI * u);
      for (const g of [shell, ...lights, well])
        tr(
          g,
          "translate(0 " +
            bounce +
            ") rotate(" +
            ((r - f) * 0.12 + 0.55 * Math.sin(u * 6)) +
            " 300 225)",
        );
      tr(far, "translate(0 " + f + ")");
      bases.forEach((g, i) => tr(g, "translate(0 " + (i ? r : f) + ")"));
      tracks.forEach((move) => move(x));
      tr(
        car,
        "translate(280 " +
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
        [380, 265, 26, 64],
        [502, 236, 22, 54],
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
