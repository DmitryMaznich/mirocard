import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 873,
    low = 0;
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let i = 0; i < a.length; i++) {
    const x = rand() * 2 - 1;
    low += 0.18 * (x - low);
    a[i] = 0.041 * low + 0.008 * x;
    if (rand() < 0.0012) {
      const f = 560 + rand() * 1050,
        v = 0.015 + rand() * 0.035;
      for (let j = 0; j < 1800 && i - j >= 0; j++) {
        const u = j / 44100;
        a[i - j] +=
          v *
          Math.sin(2 * Math.PI * f * (u - 3 * u * u)) *
          Math.exp(-u * 103) *
          smooth(u / 0.002);
      }
    }
  }
  return a.map(
    (v, i) => v * smooth(i / 52000) * smooth((6.6 - i / 44100) / 1.3),
  );
}

export function scene(svg) {
  let restore;
  function setup() {
    const ns = svg.namespaceURI;
    const nodes = [...svg.querySelectorAll("[data-finish-part]")];
    const groups = ["cap0", "cap1", "stem0", "stem1", "grass0", "grass1"].map(
      (id) => nodes.filter((e) => e.dataset.finishPart === id),
    );
    const rain = document.createElementNS(ns, "g");
    svg.append(rain);
    const drops = Array.from({ length: 54 }, () => {
      const e = document.createElementNS(ns, "path");
      e.setAttribute("stroke", "#53abdb");
      e.setAttribute("stroke-width", 2.4);
      e.setAttribute("stroke-linecap", "round");
      e.setAttribute("fill", "none");
      rain.append(e);
      return e;
    });
    restore = () => {
      nodes.forEach((e) => e.removeAttribute("transform"));
      rain.remove();
    };
    const set = (i, v) =>
      groups[i].forEach((e) => e.setAttribute("transform", v));
    return (t) => {
      const wind = smooth(t / 1.1) * (1 - smooth((t - 5.8) / 1.6));
      const grow = [smooth((t - 1.35) / 2.35), smooth((t - 2.85) / 2.35)].map(
        (x) => x * (1 - smooth((t - 6.15) / 1.65)),
      );
      for (let i = 0; i < 2; i++) {
        const h = grow[i] * (i ? 27 : 21),
          base = i ? 375 : 258;
        set(i, "translate(0 " + -h + ")");
        set(
          i + 2,
          "translate(0 459) scale(1 " +
            (1 + h / (459 - base)) +
            ") translate(0 -459)",
        );
        set(
          i + 4,
          "translate(0 458) skewX(" +
            wind * 5 * Math.sin(3 * t + i) +
            ") translate(0 -458)",
        );
      }
      drops.forEach((e, i) => {
        const x = 12 + ((i * 137.27) % 496),
          period = 0.97 + (0.31 * (i % 7)) / 7,
          u = (t / period + i * 0.618) % 1;
        const y = u * 550 - 64;
        let hit = 457;
        for (const [j, cx, rx, cy, ry] of [
          [0, 207, 183, 205, 175],
          [1, 373, 97, 344, 91],
        ]) {
          const dx = (x - cx) / rx;
          if (Math.abs(dx) < 1)
            hit = Math.min(
              hit,
              cy - ry * Math.sqrt(1 - dx * dx) - grow[j] * (j ? 27 : 21),
            );
        }
        const v = (y - hit) / 45;
        e.setAttribute(
          "opacity",
          0.72 *
            smooth(t / 0.85) *
            (1 - smooth((t - 5.2) / 1.1)) *
            (1 - smooth(v)),
        );
        e.setAttribute(
          "d",
          v < 0
            ? "M" + x + " " + y + "l2 -12"
            : "M" +
                (x - 8 * v) +
                " " +
                (hit - 8 * Math.sin(v * Math.PI)) +
                "l-2 -2 M" +
                (x + 8 * v) +
                " " +
                (hit - 8 * Math.sin(v * Math.PI)) +
                "l2 -2",
        );
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
