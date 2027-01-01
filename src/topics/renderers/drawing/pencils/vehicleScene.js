// Uncover the track, joints or hull behind the moving parts only during playback.
function animationSteps(lesson) {
  if (lesson.moving) return lesson.moving;
  if (lesson.fullTrack) {
    let i = 0;
    return lesson.steps.map((step) =>
      step.part === "rail" ? lesson.fullTrack[i++] : step,
    );
  }
  if (lesson.id === "yacht") {
    const bottom =
      "M71.18 230 Q240 270 532.07 257 Q529.62 260.52 526 265 Q508 289 471 293 H110 Q99 291 93 277 Q83.79 251.66 71.18 230Z";
    const last = lesson.steps.at(-1);
    return [
      ...lesson.steps.slice(0, -1),
      { ...last, d: bottom, regions: [{ ...last.regions[0], d: bottom }] },
    ];
  }
  return lesson.steps;
}

export function vehicleScene(animate) {
  return (svg, lesson, temporary) => {
    const make = (parent, tag = "g", attrs = {}) => {
      const node = document.createElementNS(svg.namespaceURI, tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      parent.append(node);
      return node;
    };
    const original = [...svg.childNodes];
    const layer = make(svg);
    const restore = () => svg.replaceChildren(...original);
    try {
      const steps = animationSteps(lesson);
      temporary(layer, { ...lesson, steps }).restore(steps.length);
      svg.replaceChildren(layer);
      return { draw: animate(layer, lesson, make), restore };
    } catch (error) {
      restore();
      throw error;
    }
  };
}
