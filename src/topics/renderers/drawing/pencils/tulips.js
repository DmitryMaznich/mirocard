import { smooth } from "./smooth.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  for (const [start, hz, end, len] of [
    [0.42, 1740, 2430, 0.21],
    [0.7, 2260, 1600, 0.26],
    [1.68, 1450, 2080, 0.29],
    [2.01, 1850, 2510, 0.14],
    [2.19, 2130, 1730, 0.23],
    [3.33, 1760, 2490, 0.23],
    [3.63, 2260, 1500, 0.32],
    [5.06, 1550, 2120, 0.24],
    [5.36, 1930, 2480, 0.17],
    [5.58, 2240, 1790, 0.23],
    [6.68, 1680, 2110, 0.31],
  ]) {
    let phase = 0;
    for (let j = 0; j < len * 44100; j++) {
      const u = j / (44100 * len),
        i = Math.floor(start * 44100) + j;
      phase +=
        (2 *
          Math.PI *
          (hz +
            (end - hz) * u +
            110 * Math.sin(u * 6.28) +
            38 * Math.sin(u * 27))) /
        44100;
      const v =
        0.043 *
        Math.sin(Math.PI * u) ** 1.6 *
        (Math.sin(phase) + 0.12 * Math.sin(2 * phase));
      a[i] += v;
      a[i + 3308] += 0.12 * v;
    }
  }
  return a;
}

export function scene(svg) {
  let restore;
  function setup() {
    const items = [...svg.querySelectorAll("[data-finish-part]")];
    const part = (id) => items.filter((e) => e.dataset.finishPart === id);
    const flowers = [
      [260, 174, 75, 136, 385],
      [106, 248, 65, 125, 416.5],
      [414, 290, 54, 101, 416.5],
    ].map(([x, y, a, h, base], i) => {
      const nodes = part("flower" + i),
        stems = part("stalk" + i);
      const top = nodes.find(
        (el) => el.tagName === "path" && el.getAttribute("d").includes("Q"),
      );
      const clips = nodes.flatMap((node) => [
        ...node.querySelectorAll("clipPath path"),
      ]);
      const originals = [top, ...clips].map((e) => [e, e.getAttribute("d")]);
      return { x, y, a, h, base, nodes, stems, top, clips, originals };
    });
    restore = () =>
      flowers.forEach((f) => {
        for (const [el, d] of f.originals) el.setAttribute("d", d);
        for (const el of [...f.nodes, ...f.stems])
          el.removeAttribute("transform");
      });
    return (t) =>
      flowers.forEach(
        ({ x, y, a, h, base, nodes, stems, top, clips, originals }, i) => {
          const opening =
            smooth((t - [1.4, 0.22, 2.58][i]) / 1.65) *
            (1 - smooth((t - 6.15) / 1.8));
          const wind =
            smooth((t - 0.35) / 3.45) * (1 - smooth((t - 6.4) / 1.55));
          const shear =
            0.056 * Math.sin(t * 2.52 - i * 0.18) * wind +
            [0, 0.055, -0.035][i] * opening;
          for (const el of stems)
            el.setAttribute(
              "transform",
              "matrix(1 0 " + shear + " 1 " + -shear * base + " 0)",
            );
          const scale = 1 + 0.132 * opening;
          for (const el of nodes)
            el.setAttribute(
              "transform",
              "translate(" +
                (x + shear * (y - base)) +
                " " +
                y +
                ") rotate(" +
                -shear * 51 +
                ") scale(" +
                scale +
                " " +
                (1 - 0.06 * opening) +
                ") translate(" +
                -x +
                " " +
                -y +
                ")",
            );
          const yy = y - h,
            v = yy + 25 + opening * 16,
            tip = yy - 16,
            side = a * (0.42 + 0.015 * opening);
          const d =
            "M" +
            (x - a) +
            " " +
            yy +
            " Q" +
            [
              x - a + 24,
              yy + 7 + opening * 7,
              x - side,
              v,
              x - 20,
              yy + opening * 13,
              x,
              tip,
              x + 20,
              yy + opening * 13,
              x + side,
              v,
              x + a - 24,
              yy + 7 + opening * 7,
              x + a,
              yy,
            ].join(" ");
          top.setAttribute("d", d);
          clips.forEach((el, j) =>
            el.setAttribute(
              "d",
              d + originals[j + 1][1].slice(originals[j + 1][1].indexOf(" C")),
            ),
          );
        },
      );
  }

  const draw = setup();
  return { draw, restore };
}
