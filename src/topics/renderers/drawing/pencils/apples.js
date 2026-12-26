import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let slow = 0,
    fast = 0,
    seed = 8;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const x = seed / 2147483648 - 1;
    slow += 0.019 * (x - slow);
    fast += 0.095 * (x - fast);
    a[i] =
      0.19 *
      (fast - slow) *
      smooth(t / 2) *
      smooth((7.4 - t) / 1.6) *
      (0.38 +
        0.23 * Math.cos(12 * t) +
        0.13 * Math.sin(37 * t) +
        0.42 * smooth((t - 4) / 1.4));
  }
  return a;
}

export function scene(svg, data) {
  let restore;
  const l = data;
  function setup() {
    const items = [...svg.querySelectorAll("[data-finish-part]")];
    const parts = (name) => items.filter((e) => e.dataset.finishPart === name);
    const groups = Array.from({ length: 5 }, (_, i) => parts("bug" + i));
    const leaf = parts("leaf1");
    const moving = [...groups.flat(), ...leaf];
    const saved = items
      .filter((e) => moving.includes(e))
      .map((e) => [e, e.parentNode, e.nextSibling]);
    const make = () => {
      const el = document.createElementNS(svg.namespaceURI, "g");
      svg.append(el);
      return el;
    };
    const worms = groups.map((nodes) => {
      const el = make();
      el.append(...nodes);
      return el;
    });
    const cover = make();
    cover.append(...leaf);
    const paper = (el, d) => {
      let p = document.createElementNS(svg.namespaceURI, "path");
      p.setAttribute("d", d);
      p.setAttribute("fill", "white");
      el.prepend(p);
    };
    paper(cover, l.steps[5].paths[0].d + "Z");
    worms.forEach((g, i) => paper(g, l.steps[i + 6].paths[0].d));
    restore = () => {
      for (const [e, p, next] of saved.reverse()) p.insertBefore(e, next);
      for (const g of [...worms, cover]) g.remove();
    };
    const points = [
      [132, 118],
      [157, 110],
      [184, 104],
      [212, 104],
      [244, 99],
    ];
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute(
      "d",
      "M132 118 Q170 101 212 104 Q230 104 244 99 C267 99 265 125 285 112 Q321 83 353 99 C379 111 390 88 411 80 Q433 67 448 64",
    );
    const total = path.getTotalLength();
    const get = (d) => path.getPointAtLength(Math.min(total, d));
    const initial = points.map(([x, y]) => {
      let best = 1e5,
        u = 0;
      for (let j = 0; j < 150; j++) {
        const p = get(j),
          err = Math.hypot(p.x - x, p.y - y);
        if (err < best) {
          best = err;
          u = j;
        }
      }
      return u;
    });
    return (t) => {
      const reset = t >= 6.9;
      const u = Math.min(1, Math.max(0, (t - 0.55) / 5.65)),
        fade = smooth((t - 6.1) / 0.4);
      const travel =
        (total - initial[0]) * (u - Math.sin(2 * Math.PI * u) * 0.095);
      const wiggle = smooth(t / 0.65) * (1 - smooth((t - 5.8) / 0.5));
      const tilt =
        wiggle *
        (1.6 * Math.sin(t * 4) + smooth((t - 3.6) / 1.2) * 4 * Math.sin(t * 7));
      cover.setAttribute("transform", "rotate(" + tilt + " 391 92)");
      worms.forEach((g, i) => {
        const [x, y] = points[i],
          phase = t * 8 - i * 0.8;
        const d =
          initial[i] +
          travel -
          1.6 * i * wiggle +
          1.1 * Math.sin(phase) * wiggle;
        const p = get(d),
          mix = smooth(t / 0.6);
        const dx = (p.x - x) * mix,
          dy = (p.y - y) * mix - 2.5 * wiggle * (0.25 + Math.sin(phase));
        const angle =
          i === 4
            ? wiggle * (9 * Math.sin(t * 4) - 13 * smooth((t - 2.7) / 1.3))
            : 0;
        const size = 1 + 0.025 * wiggle - 0.65 * smooth((d - total + 28) / 28);
        g.setAttribute(
          "transform",
          reset
            ? ""
            : "translate(" +
                (x + dx) +
                " " +
                (y + dy) +
                ") rotate(" +
                angle +
                ") scale(" +
                size +
                ") translate(" +
                -x +
                " " +
                -y +
                ")",
        );
        g.setAttribute(
          "opacity",
          reset
            ? smooth((t - 6.9) / 0.85)
            : (1 - fade) * (1 - smooth((d - total + 17) / 17)),
        );
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
