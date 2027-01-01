import { smooth } from "./smooth.js";
import { vehicleScene } from "./vehicleScene.js";
export function soundtrack() {
  const a = new Float32Array(44100 * 8);
  let seed = 5,
    noise = 0,
    phase = 0;
  for (let i = 0; i < a.length; i++) {
    const t = i / 44100;
    seed = (seed * 16807) % 2147483647;
    noise += 0.14 * (seed / 1073741824 - 1 - noise);
    const amp = smooth((t - 0.8) / 4) * (1 - smooth((t - 5.8) / 1.8));
    phase += 0.007 + 0.009 * amp;
    a[i] =
      amp *
      (0.035 * Math.sin(phase) +
        0.22 * noise +
        0.04 * Math.sin(phase * 2) * Math.pow(Math.cos(t * t * 4), 10));
  }
  return a;
}

export const scene = vehicleScene(animate);
function animate(svg, data, make) {
  function arrange(svg, data) {
    const colors = svg.querySelector('[data-layer="colors"]');
    const drawing = svg.querySelector('[data-layer="drawing"]');
    const pit = colors.querySelectorAll('[data-finish-part="side"]');
    if (!pit.length) return;
    for (const rail of colors.querySelectorAll('[data-finish-part="rail"]'))
      pit[0].before(rail);
    const backing = document.createElementNS(svg.namespaceURI, "path");
    backing.dataset.finishPart = "base";
    backing.setAttribute("fill", "white");
    backing.setAttribute(
      "d",
      "M60 274 Q75 302 110 296 L174 285 L419 245 L519 229 Q530 228 532 208 L526 209 L91 274Z",
    );
    const pads = [];
    pit[0].before(backing);
    for (const part of ["disc", "side"])
      for (const region of data.steps.find((s) => s.part === part).regions) {
        const pad = backing.cloneNode();
        pad.setAttribute("d", region.d);
        pads.push(pad);
      }
    for (const line of drawing.querySelectorAll('[data-finish-part="rail"]'))
      backing.before(line);
    backing.before(...pads);
  }

  arrange(svg, data);
  const items = [...svg.querySelectorAll("[data-finish-part]")];
  const scene = make(svg);
  const car = make(scene);
  car.append(...items.filter((e) => e.dataset.finishPart !== "rail"));
  const wheels = [217, 281, 453, 493].map((x, i) => {
    const r = x < 400 ? 18 : 12,
      y = 320 - 0.16 * x - r,
      g = make(car);
    const disc = car.querySelectorAll('g[data-finish-part="disc"]')[i];
    disc.before(g);
    g.append(disc);
    return (d) =>
      g.setAttribute(
        "transform",
        `translate(${x} ${y}) scale(.79 1) rotate(${(-d * 57) / r}) scale(${1 / 0.79} 1) translate(${-x} ${-y})`,
      );
  });
  const lamps = make(car);
  for (const p of data.steps.find((s) => s.part === "lights").paths)
    make(lamps, "path", {
      d: p.d,
      fill: "#fffcd0",
      style: "filter:drop-shadow(0 0 5px #ffcf00)",
    });
  return (t) => {
    const d = 23 * Math.max(0, t - 1) ** 2,
      k = 1 + d / 1900;
    car.setAttribute(
      "transform",
      `matrix(${k} 0 0 ${k} ${-d} ${0.16 * d + 320 * (1 - k)})`,
    );
    wheels.forEach((f) => f(d));
    lamps.style.opacity = smooth((t - 0.3) / 0.45);
  };
}
