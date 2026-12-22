const smooth = (x) => {
  x = Math.max(0, Math.min(1, x));
  return x * x * (3 - 2 * x);
};
const dist = (t) => 59 * Math.max(0, t - 1.85) ** 2;
function soundtrack() {
  const rate = 44100,
    out = new Float32Array(8 * rate),
    tau = 2 * Math.PI;
  let seed = 127,
    low = 0;
  for (let i = 0; i < out.length; i++) {
    const t = i / rate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const hiss = seed / 2147483648 - 1;
    low += 0.12 * (hiss - low);
    for (const [start, len] of [
      [0.42, 0.39],
      [1.01, 0.68],
    ]) {
      const u = t - start;
      if (u < 0 || u > len) continue;
      const a =
        tau *
        (396 * u -
          0.62 * (1 - Math.exp(-40 * u)) -
          36 * Math.max(0, u - len + 0.13) ** 2);
      out[i] +=
        0.077 *
        smooth(u / 0.065) *
        smooth((len - u) / 0.14) *
        (Math.sin(a) +
          0.46 * Math.sin(a * 1.25) +
          0.19 * Math.sin(2 * a) +
          0.24 * low);
    }
    if (t > 1.8) {
      const d = dist(t),
        gain = smooth((t - 1.8) / 0.55) * smooth((6.65 - t) / 1.2);
      const phase = (d + 22) % 113;
      out[i] +=
        gain *
        (0.044 * low * Math.exp(-phase / 45) +
          0.012 * Math.sin(2 * Math.PI * (44 * t + d * 0.035)));
      for (const offset of [0, 32]) {
        const u = (phase - offset) / Math.max(100, 118 * (t - 1.85));
        if (u >= 0)
          out[i] +=
            gain *
            Math.exp(-u * 52) *
            (0.09 * Math.sin(tau * 113 * u) +
              0.04 * Math.sin(tau * 227 * u) +
              0.058 * hiss);
      }
    }
  }
  return out;
}

export function createTrainSound() {
  let ctx,
    buffer,
    source,
    enabled = true;
  function stop() {
    if (source) {
      source.stop();
      source.disconnect();
      source = null;
    }
  }
  return {
    play() {
      stop();
      if (!enabled || !globalThis.AudioContext) return;
      try {
        ctx ??= new AudioContext();
        if (ctx.state === "suspended") ctx.resume().catch(() => {});
        if (!buffer) {
          buffer = ctx.createBuffer(1, 44100 * 8, 44100);
          buffer.getChannelData(0).set(soundtrack());
        }
        source = ctx.createBufferSource();
        source.buffer = buffer;
        source.connect(ctx.destination);
        source.start();
      } catch {
        stop();
      }
    },
    stop,
    setEnabled(value) {
      enabled = value;
      if (!enabled) stop();
    },
    dispose() {
      stop();
      ctx?.close()?.catch(() => {});
      ctx = null;
      buffer = null;
    },
  };
}
export function setupTrain(svg) {
  if (svg.querySelectorAll('[data-finish-part="steam"]').length !== 2)
    return null;
  const box = svg.getBoundingClientRect();
  const extra = box.height
    ? Math.max(0, (box.width * 690) / box.height - 1300) / 2
    : 0;
  const make = (parent, tag = "g", attrs = {}) => {
    const el = document.createElementNS(svg.namespaceURI, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent.append(el);
    return el;
  };
  const layers = [...svg.children].filter((e) => e.dataset.layer);
  const items = layers
    .flatMap((g) => [...g.children])
    .map((e) => [e, e.parentNode]);
  const scene = make(svg),
    track = make(scene),
    train = make(scene),
    steam = make(scene);
  const xs = [226, 397, 568, 854, 1112],
    wheels = xs.map(() => make(train)),
    clouds = [];

  scene.dataset.finale = "steam-train";
  const body = make(train);
  for (const [el] of items) {
    const part = el.dataset.finishPart;
    if (part === "track") track.append(el);
    else if (part === "steam") {
      clouds.push(el);
      steam.append(el);
    } else if (part?.startsWith("wheel-"))
      wheels[Number(part.slice(6))].append(el);
    else body.append(el);
  }
  train.append(...wheels);
  const pins = wheels.map((el, i) =>
    make(el, "circle", { cx: xs[i], cy: 571, r: 5, fill: "#26352d" }),
  );
  const lamp = make(body);
  make(lamp, "path", {
    d: "M92 427L-10 395V502L92 470Z",
    fill: "#ffe057",
    opacity: 0.38,
  });
  make(lamp, "ellipse", { cx: 91, cy: 448, rx: 9, ry: 22, fill: "#fffbd1" });
  for (const y of [416, 448, 480])
    make(lamp, "path", {
      d: "M65 " + (448 + (y - 448) * 0.57) + " L30 " + y,
      stroke: "#ffbe18",
      "stroke-width": 6,
      "stroke-linecap": "round",
    });
  const puffs = [0.6, 1.14, 1.7, 2.2, 2.62, 3.01, 3.37, 3.69].map((start) => {
    const puff = clouds[1].cloneNode(true);
    puff.setAttribute("fill", "#fff");
    steam.append(puff);
    return { start, puff };
  });

  const restore = () => {
    for (const node of clouds) {
      {
        node.removeAttribute("transform");
        node.removeAttribute("opacity");
      }
    }
    for (const [el, parent] of items) parent.append(el);
    scene.remove();
  };
  const draw = (t) => {
    const returning = t >= 7,
      d = returning ? 0 : dist(t) + extra * smooth((t - 4) / 2.5);
    train.setAttribute("transform", "translate(" + -d + " 0)");
    train.setAttribute("opacity", returning ? smooth((t - 7) / 0.8) : 1);
    lamp.setAttribute("opacity", returning ? 0 : smooth(t / 0.35));
    wheels.forEach((g, i) => {
      g.setAttribute(
        "transform",
        "rotate(" + (-d * 180) / (60 * Math.PI) + " " + xs[i] + " 586)",
      );
      pins[i].setAttribute("opacity", returning ? 0 : smooth((t - 1.6) / 0.4));
    });
    clouds.forEach((g, i) => {
      g.setAttribute(
        "transform",
        "translate(" +
          (returning ? 0 : t * (76 + i * 12)) +
          " " +
          (returning ? 0 : -t * 16) +
          ")",
      );
      g.setAttribute(
        "opacity",
        returning
          ? smooth((t - 7) / 0.8)
          : 1 - smooth((t - 0.35 - i * 0.2) / 1.38),
      );
    });
    for (const { start, puff } of puffs) {
      const u = Math.max(0, t - start),
        scale = 0.22 + 0.68 * u;
      puff.setAttribute(
        "opacity",
        smooth(u / 0.16) * (1 - smooth((u - 1.04) / 0.73)),
      );
      puff.setAttribute(
        "transform",
        "translate(" +
          (205 - dist(start) + u * (79 + start * 9)) +
          " " +
          (222 - 89 * u) +
          ") scale(" +
          scale +
          ") translate(-495 -170)",
      );
    }
  };
  return { restore, draw };
}
