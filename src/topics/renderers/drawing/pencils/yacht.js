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
    const speed = smooth((t - 1.6) / 3.7),
      motor = smooth((t - 1.25) / 0.8) * (1 - smooth((t - 5.3) / 1.8));
    phase += 0.008 + 0.017 * speed;
    a[i] =
      smooth(t / 0.35) *
      (1 - smooth((t - 7) / 0.98)) *
      (noise * (0.065 + 0.048 * Math.sin(t * 3) + motor * 0.13) +
        motor * (0.042 * Math.sin(phase) + 0.014 * Math.sin(phase * 2)));
  }
  return a;
}

export const scene = vehicleScene(animate);
function animate(svg, data, make) {
  const items = [...svg.querySelectorAll("[data-finish-part]")];
  const scene = make(svg),
    group = (p, k) => {
      const g = make(p);
      g.append(...items.filter((e) => e.dataset.finishPart === k));
      return g;
    };
  const wake = make(scene),
    hull = make(scene);
  group(hull, "boat");
  const flag = group(hull, "flag");
  const foam = group(scene, "foam");
  const crest = data.steps
    .filter((s) => s.part === "foam")
    .map((s) => s.paths[0].d);
  const mask = make(foam, "path", {
    d:
      "M-40 277 H93 " +
      crest[0].replace(/^M[0-9 ]+/, "") +
      " " +
      crest[1].replace(/^M[0-9 ]+/, "") +
      " L590 265 V380 H-40Z",
    fill: "white",
  });
  foam.prepend(mask);
  make(hull, "path", {
    d: "M93 277 Q99 291 110 293 M526 265 Q508 289 471 293",
    fill: "none",
    stroke: "#25322c",
    "stroke-width": 2.6,
  });
  const sea = [0, 1, 2, 3].map((i) => group(scene, "wave" + i));
  sea.forEach((g, i) =>
    g.prepend(
      make(g, "path", {
        d: data.steps.find((s) => s.part === "wave" + i).paths[0].d,
        fill: "white",
      }),
    ),
  );
  const streaks = Array.from({ length: 7 }, (_, i) =>
    make(wake, "path", {
      stroke: i % 2 ? "#59b4eb" : "#9ed9f4",
      "stroke-width": 2 + (i % 3),
      "stroke-linecap": "round",
      fill: "none",
    }),
  );
  const spray = Array.from({ length: 32 }, (_, i) =>
    make(scene, "circle", {
      r: 1 + (i % 3),
      fill: i % 4 ? "white" : "#59b4eb",
    }),
  );
  return (t) => {
    const speed = smooth((t - 1.6) / 3),
      d = 28 * Math.max(0, t - 1.7) ** 2;
    const a = 0.69 * Math.sin(2.9 * t) + 1.85 * speed,
      heave = 2.7 * Math.sin(2.8 * t) + speed * 2;
    hull.setAttribute(
      "transform",
      `translate(${-d} ${heave}) rotate(${a} 310 276)`,
    );
    const swell = 1 - smooth((t - 1.6) / 1.9);
    mask.setAttribute(
      "transform",
      `translate(0 ${277 * (1 - swell) * 0.75}) scale(1 ${0.25 + 0.75 * swell})`,
    );
    foam.setAttribute(
      "transform",
      `translate(${4 * Math.sin(2 * t)} ${2 * Math.sin(3 * t)})`,
    );
    foam.querySelectorAll("path[data-finish-part]").forEach((e) => {
      e.style.opacity = swell;
      e.setAttribute("transform", mask.getAttribute("transform"));
    });
    const p = 5 * t + 0.009 * d;
    flag.setAttribute(
      "transform",
      `translate(421 54) skewY(${7 * Math.sin(p)}) scale(${1 - 0.08 * Math.sin(p * 0.5) ** 2} 1) translate(-421 -54)`,
    );
    sea.forEach((g, i) =>
      g.setAttribute(
        "transform",
        `translate(${(4 + i) * Math.sin(2 * t + i * 0.35) * smooth(t / 0.6)} ${2 * Math.sin(3 * t + i * 0.45) * smooth(t / 0.6)})`,
      ),
    );
    streaks.forEach((e, i) => {
      const x = 506 - d + 12 * Math.sin(i + t * 4),
        y = 273 + 2 * i + Math.sin(4 * t + i) * 3;
      const len = 60 + speed * (95 + 23 * i);
      e.setAttribute(
        "d",
        `M${x} ${y} q${len * 0.25} -9 ${len * 0.5} 0 t${len * 0.5} 0`,
      );
      e.style.opacity = speed * (0.6 + 0.3 * Math.sin(t * 6 + i));
    });
    spray.forEach((e, i) => {
      const u = (t * 1.7 + i * 0.618) % 1,
        front = i < 12;
      e.setAttribute("cx", (front ? 93 : 517) - d + u * (front ? 58 : 115));
      e.setAttribute(
        "cy",
        heave +
          (front ? 277 - 3.8 * a : 265 + 3.8 * a) -
          Math.sin(u * Math.PI) * (5 + (i % 13)) +
          u * 10,
      );
      e.style.opacity = speed * Math.sin(u * Math.PI);
    });
  };
}
