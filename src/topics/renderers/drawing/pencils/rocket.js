import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 23,
    lo = 0,
    mid = 0,
    phase = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    const x = seed / 1073741824 - 1;
    const power = smooth((t - 0.35) / 3.2),
      env = (0.25 * smooth(t / 1.1) + 0.75 * power) * (1 - smooth((t - 4) / 3));
    lo += 0.016 * (x - lo);
    mid += (0.042 + 0.075 * power) * (x - mid);
    phase +=
      (2 *
        Math.PI *
        (53 + 49 * power + 2 * Math.sin(13 * t) - 30 * smooth((t - 4.1) / 2))) /
      44100;
    a[i] =
      env *
      (0.76 * lo +
        0.29 * mid +
        0.047 * Math.sin(phase) +
        0.023 * Math.sin(phase * 2.03));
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
    group(scene, "moon");
    const stars = [0, 1, 2].map((i) => group(scene, "star" + i));
    const rocket = make(scene),
      fire = group(rocket, "fire");
    group(rocket, "ship");
    const tr = (e, v) => e.setAttribute("transform", v);
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      scene.remove();
    };
    return (t) => {
      const z = smooth(t / 1.7),
        power = smooth((t - 0.55) / 2.3),
        u = Math.max(0, t - 2.22);
      const size = 1 - 0.23 * z - 0.22 * smooth(u / 3.5),
        lift = 43 * u * u;
      const shake = power * (1 - smooth(u / 1.6));
      tr(
        rocket,
        "translate(" +
          (237 + shake * (1.1 * Math.sin(t * 46) + 0.65 * Math.sin(t * 32))) +
          " " +
          (260 - lift + shake * Math.sin(t * 39)) +
          ") scale(" +
          size +
          ") translate(-237 -260)",
      );
      const flicker = 0.07 * Math.sin(t * 35) + 0.052 * Math.sin(t * 22);
      tr(
        fire,
        "translate(237 372) skewX(" +
          power * 2 * Math.sin(21 * t) +
          ") scale(1 " +
          (1 + power * (0.45 + flicker) + 0.45 * smooth(u / 1.8)) +
          ") translate(-237 -372)",
      );
      [
        [385, 76],
        [65, 241],
        [412, 241],
      ].forEach(([x, y], i) => {
        const pulse = Math.sin(t * 3.3 + i * 2.1) * z;
        tr(
          stars[i],
          "translate(" +
            x +
            " " +
            y +
            ") scale(" +
            (1 + 0.095 * pulse) +
            ") translate(" +
            -x +
            " " +
            -y +
            ")",
        );
        stars[i].style.opacity = 1 - (0.32 * z * (1 - pulse)) / 2;
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
