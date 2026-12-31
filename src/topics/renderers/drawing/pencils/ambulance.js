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
    const amp = smooth((t - 0.5) / 0.65) * (1 - smooth((t - 5.98) / 1.15));
    phase +=
      (2 *
        Math.PI *
        (620 +
          190 * Math.sin((t - 0.5) * Math.PI * 1.25) -
          145 * smooth((t - 5.8) / 0.8))) /
      44100;
    a[i] =
      amp *
      (0.058 * Math.sin(phase) + 0.009 * Math.sin(phase * 2) + 0.003 * noise);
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
    const chassis = make(scene);
    group(chassis, "far");
    [0, 1].forEach((i) => group(chassis, "base" + i));
    const tracks = [
      [102, 288, 308],
      [276, 288, 262],
      [470, 281, 255],
    ].map(([x, y, start], i) => {
      const g = group(chassis, "track" + i);
      const rows = [...g.children];
      if (rows.length) {
        const row = rows[0].cloneNode(true);
        rows.unshift(row);
        g.prepend(row);
      }
      return (travel) =>
        rows.forEach((row, j) => {
          const v = start + 14 * (j - 1) + (travel % 14);
          const left =
            x - 18 - 29 * Math.sqrt(Math.max(0, 1 - ((v - y) / 50) ** 2));
          row.style.opacity =
            smooth((v - start + 7) / 6) * smooth((y + 50 - v) / 8);
          row.setAttribute("d", "M" + left + " " + v + "h14");
        });
    });
    const wheels = [0, 1].map((i) => group(chassis, "wheel" + i));
    const shell = make(scene);
    group(shell, "car");
    const lamps = ["lamp0", "lamp1", "beacon0", "beacon1"].map((k, i) => {
      const g = group(shell, k),
        path = g.querySelector("path[d]");
      if (!path) return null;
      const e = make(g, "path", {
        d: path.getAttribute("d"),
        fill: i < 2 ? "#ffffea" : "#a7f4ff",
        stroke: i < 2 ? "#ffe25a" : "#2e8dff",
        "stroke-width": 2,
      });
      e.style.filter =
        "drop-shadow(0 0 7px " + (i < 2 ? "#ffcd24" : "#158aff") + ")";
      return e;
    });
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const reset = t >= 6.9;
      const u = reset ? 0 : Math.min(1, Math.max(0, (t - 1.25) / 5.5));
      const travel = 660 * u * u + 280 * u ** 4;
      const zoom =
        (reset ? 1 : 1 - 0.17 * smooth(t / 1.35)) / (1 - 0.88 * u ** 4);
      const left = 280 - 94 * u * u - 265 * u ** 6;
      const horizon = 160 - 175 * smooth((u - 0.71) / 0.28);
      scene.setAttribute(
        "transform",
        "translate(" +
          left +
          " " +
          horizon +
          ") scale(" +
          zoom +
          ") translate(-280 " +
          -horizon +
          ")",
      );
      scene.style.opacity = reset ? smooth((t - 6.9) / 0.85) : 1;
      shell.setAttribute(
        "transform",
        "translate(0 " + Math.sin(Math.PI * u) * 1.3 * Math.sin(29 * u) + ")",
      );
      tracks.forEach((move) => move(travel));
      wheels.forEach((wheel, i) => {
        const x = i ? 470 : 276,
          y = i ? 281 : 288;
        wheel.setAttribute(
          "transform",
          "translate(" +
            x +
            " " +
            y +
            ") scale(.58 1) rotate(" +
            ((-travel / 50) * 180) / Math.PI +
            ") scale(" +
            1 / 0.58 +
            " 1) translate(" +
            -x +
            " " +
            -y +
            ")",
        );
      });
      const intensity =
        smooth((t - 0.22) / 0.42) * (1 - smooth((t - 6.25) / 0.55));
      lamps.forEach((g, i) => {
        if (g)
          g.style.opacity =
            intensity *
            (i < 2
              ? 1
              : Math.pow(
                  (1 + Math.cos((t - 0.65) * Math.PI * 3.2 + i * Math.PI)) / 2,
                  1.5,
                ));
      });
    };
  }
  const draw = setup();
  return { draw, restore };
}
