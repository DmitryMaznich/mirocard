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
      (0.13 * slow + 0.055 * fast) *
      smooth(t / 2) *
      smooth((7.4 - t) / 1.6) *
      (0.74 + 0.26 * Math.cos(4 * t));
  }
  return a;
}

export function scene(svg) {
  let restore;
  function setup() {
    const make = (tag, attrs = {}) => {
      let e = document.createElementNS(svg.namespaceURI, tag);
      for (let k in attrs) e.setAttribute(k, attrs[k]);
      svg.append(e);
      return e;
    };
    const nodes = [...svg.querySelectorAll("[data-finish-part]")];
    const balls = [0, 1, 2].map((i) =>
      nodes.filter((e) => e.dataset.finishPart === "ball" + i),
    );
    const strings = [0, 1, 2].map((i) =>
      nodes.find((e) => e.dataset.finishPart === "string" + i),
    );
    const original = strings.map((e) => e.getAttribute("d"));
    const bow = nodes.filter(
      (e) => !e.dataset.finishPart.match(/^(ball|string)/),
    );
    const ribbons = [-1, 1].map(() =>
      [6, 4].map((width) =>
        make("path", {
          fill: "none",
          stroke: width === 6 ? "#26352d" : "#ed1c24",
          "stroke-width": width,
          "stroke-linecap": "round",
        }),
      ),
    );
    restore = () => {
      balls.flat().forEach((e) => e.removeAttribute("transform"));
      bow.forEach((e) => (e.style.display = ""));
      strings.forEach((e, i) => e.setAttribute("d", original[i]));
      ribbons.flat().forEach((e) => e.remove());
      svg.style.opacity = "";
    };
    const base = [
      [204, 203],
      [140, 332],
      [267, 338],
    ];
    const gap =
      Math.max(0, (svg.clientHeight * 340) / svg.clientWidth - 476) / 2;
    return (t) => {
      const reset = t >= 7.15;
      svg.style.opacity = reset ? smooth((t - 7.15) / 0.75) : 1;
      if (reset) t = 0;
      const release = smooth((t - 2.2) / 1.25);
      bow.forEach((e) => (e.style.display = t > 1.05 ? "none" : ""));
      ribbons.forEach((pair, j) => {
        const q = j ? 1 : -1,
          u = smooth((t - 1.05 - j * 0.13) / 1.08),
          a = 1 - u;
        const y = 434 + 310 * Math.max(0, t - 2.3) ** 2;
        const x = 204 + 15 * Math.sin(t * 5) * smooth((t - 2.3) / 0.7);
        const d =
          "M" +
          x +
          " " +
          y +
          " c" +
          [q * 40 * a, -33 * a, q * 53 * a, 28 * a, 0, 2 * a].join(" ") +
          " q" +
          [
            q * (10 + 58 * u),
            14 - 23 * u,
            q * (21 + 89 * u),
            31 + 17 * u + 12 * u * Math.sin(t * 6 + j),
          ].join(" ");
        pair.forEach((e) => {
          e.style.display = t > 1.05 ? "" : "none";
          e.setAttribute("d", d);
        });
      });
      balls.forEach((parts, i) => {
        const [x, y] = base[i],
          v = Math.max(0, t - 2.4 - i * 0.64);
        const dy =
          3 * Math.sin(t * 3 + i) * smooth(t) -
          (520 + gap) * Math.pow(v / 3.35, 1.65);
        const dx =
          (i === 1 ? -1 : i === 2 ? 1 : 0) * 7 * release +
          8 * Math.sin(t * 2.35 + i * 2) * smooth(t);
        for (const e of parts)
          e.setAttribute("transform", "translate(" + dx + " " + dy + ")");
        const X = x + dx,
          Y = y + dy,
          tail = 204 + (X - 204 + 13 * Math.sin(t * 3 + i)) * release;
        const end = 433 + release * (dy + (i ? 19 : 0)),
          wave = 12 * Math.sin(3 * t + i) * release;
        strings[i].setAttribute(
          "d",
          i === 0
            ? "M" +
                X +
                " " +
                Y +
                " C" +
                [X - 25, Y + 65, X + 26 + wave, Y + 78, X, Y + 144].join(" ") +
                " Q" +
                [X - 14 - wave, Y + 188, tail, end].join(" ")
            : "M" +
                X +
                " " +
                Y +
                " C" +
                [
                  X + (i === 1 ? 3 : -4) + wave,
                  Y + 50,
                  tail + (i === 1 ? -8 : 13) - wave,
                  end - 47,
                  tail,
                  end,
                ].join(" "),
        );
      });
    };
  }

  const draw = setup();
  return { draw, restore };
}
