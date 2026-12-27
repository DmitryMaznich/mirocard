import { createDrawingFinale } from "./finale.js";
import { createPencilSound } from "./pencilSound.js";
import { drawingLabelAttributes, svgAttributeName } from "./labels.js";

// This player only knows strokes and clipped pencil regions. Lessons arrive as
// data from the topic ZIP; there is no dependency on the app store or routing.
const ns = "http://www.w3.org/2000/svg";
function element(tag, attrs, parent) {
  const node = document.createElementNS(ns, tag);
  if (tag === "path") for (const [key, value] of Object.entries({ fill: "none", stroke: "#26352d", "stroke-width": 3.5, "stroke-linecap": "round", "stroke-linejoin": "round" })) node.setAttribute(key, value);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.appendChild(node);
  return node;
}

export function createDrawingPlayer(svg, lesson, onChange = () => {}, prefix = "drawing", options = {}) {
  svg.replaceChildren();
  if (lesson.paperFrame) {
    const { x, y, width, height } = lesson.paperFrame;
    element("rect", { x, y, width, height, fill: "#fffefa", stroke: "#bbbfb4", "stroke-width": 2 }, svg);
  }
  const background = lesson.steps.some(step => step.background) ? element('g', { 'data-layer': 'background' }, svg) : null;
  const backgroundColors = background ? element('g', { 'data-layer': 'background-colors' }, background) : null;
  const backgroundDrawing = background ? element('g', { 'data-layer': 'background-drawing' }, background) : null;
  const colors = element("g", { "data-layer": "colors" }, svg);
  const drawing = element("g", { "data-layer": "drawing" }, svg);
  const accents = element("g", { "data-layer": "accents" }, svg);
  const captions = element("g", { "data-layer": "labels", "pointer-events": "none" }, svg);
  // An authored stroke stays whole until a later object covers it.
  const occlusionDefs = lesson.steps.some(step => step.paths?.some(item => item.occlusion))
    ? element('defs', { 'data-occlusions': '' }, svg) : null;
  const occludedNodes = [];
  const paintMasks = [];
  // Hide only the portion of a crossing line already covered by pencil.
  function coverLine(node, { d, paintSteps }) {
    const id = prefix + "-paint-" + paintMasks.length;
    const mask = element("mask", { id, maskUnits: "userSpaceOnUse", x: 0, y: 0, width: 520, height: 520 }, occlusionDefs);
    element("rect", { width: 520, height: 520, fill: "white" }, mask);
    node.setAttribute("mask", "url(#"+id+")");
    for (const number of paintSteps) {
      const clipId = id + "-" + number;
      const clip = element("clipPath", { id: clipId }, occlusionDefs);
      const edge = element("path", { d: "", stroke: "none", fill: "black" }, clip);
      const shape = paintSteps.length === 1 ? d : steps[number-1].d;
      element("path", { d: shape, fill: "black", stroke: "none", "fill-rule": "evenodd", "clip-path": "url(#"+clipId+")" }, mask);
      paintMasks.push({ edge, number });
    }
  }
  function updatePaintMasks(point) {
    for (const {edge, number} of paintMasks) {
      if (point && number !== index+1) continue;
      const height = point ? point.y + .32*point.x - 2 : index >= number ? 700 : 0;
      edge.setAttribute("d", height ? "M0 0 H520 V"+(height-166.4)+" L0 "+height+"Z" : "");
    }
  }
  const labels = (lesson.labels ?? []).map(label => {
    const attrs = Object.fromEntries(Object.entries(drawingLabelAttributes(label)).map(([key, value]) => [svgAttributeName(key), value]));
    const node = element('text', { ...attrs, 'data-label': label.id, visibility: 'hidden' }, captions);
    node.textContent = label.text;
    return { node, afterStep: label.afterStep ?? 0 };
  });
  const pencil = element("g", { visibility: "hidden", "data-pencil": "" }, svg);
  const pencilBody = element("g", { transform: "rotate(32)" }, pencil);
  element("path", { d: "M0 0 L-5 -14 V-66 H5 V-14 Z", style: "fill:#edb95b;stroke:#514535;stroke-width:1.2" }, pencilBody);
  element("path", { d: "M-5 -14 L0 0 L5 -14 Z", style: "fill:#f1d7ad;stroke:#514535;stroke-width:1.2" }, pencilBody);
  element("path", { d: "M-1.3 -4 L0 0 L1.3 -4 Z", style: "fill:#514535;stroke:none" }, pencilBody);
  const tip = element("circle", { r: 4, fill: "#749b80", visibility: "hidden" }, svg);
  let finalePlaying = false;
  // Some scenes need the complete background behind a moving character.
  // Detach its rendered nodes before disposing the temporary player.
  function temporary(target, data) {
    return { restore(count) {
      const painter = createDrawingPlayer(target, { ...data, finale: null }, undefined, prefix + "-scene");
      painter.restore(count);
      const nodes = [...target.childNodes];
      target.replaceChildren();
      painter.dispose();
      target.append(...nodes);
    } };
  }
  const finale = createDrawingFinale(svg, lesson, { temporary, onPlayingChange(value) { finalePlaying = value; emit(); } });
  finale.setSoundEnabled(options.effectsSoundEnabled !== false);
  const steps = lesson.steps;
  const sound = options.sound ?? createPencilSound();
  sound.setEnabled(options.soundEnabled !== false);
  let index = 0, busy = false, paused = false, version = 0, speed = 1, disposed = false;
  let frameId = null, animationResolve = null;
  const emit = () => {
    if (disposed) return;
    for (const { node, clipId, afterStep } of occludedNodes) {
      if (index >= afterStep) node.setAttribute('clip-path', `url(#${clipId})`);
      else node.removeAttribute('clip-path');
    }
    for (const { node, afterStep } of labels) node.setAttribute('visibility', index >= afterStep ? 'visible' : 'hidden');
    if (!busy) updatePaintMasks();
    onChange({ index, busy, paused, finalePlaying });
  };
  const path = (item, step) => {
    const node = element("path", { d: typeof item === "string" ? item : item.d }, step?.background ? backgroundDrawing : drawing);
    if (step?.tool && step.tool !== "black") {
      const ink = lesson.palette?.find(tool => tool.id === step.tool)?.color;
      if (ink) node.style.stroke = ink;
    }
    if (Number.isFinite(item.strokeWidth) && item.strokeWidth > 0) node.setAttribute("stroke-width", item.strokeWidth);
    if (item.fill) node.dataset.fill = item.fill;
    const part = item.part ?? step?.part;
    if (part) node.dataset.finishPart = part;
    if (step?.actor) node.dataset.finishActor = step.actor;
    if (item.occlusion?.paintSteps) coverLine(node, item.occlusion);
    else if (item.occlusion && occlusionDefs) {
      const { d, afterStep } = item.occlusion;
      const clipId = `${prefix}-occlusion-${occludedNodes.length}`;
      const clip = element('clipPath', { id: clipId, clipPathUnits: 'userSpaceOnUse' }, occlusionDefs);
      const [x, y, w, h] = lesson.viewBox.split(/\s+/).map(Number);
      element('path', {
        d: `M${x-8} ${y-8} h${w+16} v${h+16} h${-w-16} Z ${d}`,
        'clip-rule': 'evenodd', 'fill-rule': 'evenodd',
      }, clip);
      occludedNodes.push({ node, clipId, afterStep });
      if (index >= afterStep) node.setAttribute('clip-path', `url(#${clipId})`);
    }
    return node;
  };
function buildRegion(part,regionIndex){
 const container=element('g',{'data-region':regionIndex},part.background?backgroundColors:part.overlay?accents:colors);
 if(Number.isFinite(part.opacity))container.setAttribute('opacity',Math.max(0,Math.min(1,part.opacity)));
 if(part.part)container.dataset.finishPart=part.part;
 if(part.actor)container.dataset.finishActor=part.actor;
 const defs=element('defs',{},container);
 let seed=17;const random=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
 const {fill,d}=part;const i=regionIndex;
  const clip=element('clipPath',{id:`${prefix}-pencil-clip-${i}`,clipPathUnits:'userSpaceOnUse'},defs);
  const shape=element('path',{d,'clip-rule':'evenodd','fill-rule':'evenodd'},clip);
  const group=element('g',{'clip-path':`url(#${prefix}-pencil-clip-${i})`},container);
 let outerShape=null;
 if(part.clip){const outerClip=element('clipPath',{id:`${prefix}-outer-clip-${i}`},defs);outerShape=element('path',{d:part.clip},outerClip);container.setAttribute('clip-path',`url(#${prefix}-outer-clip-${i})`)}
  let box=shape.getBBox();
  if(outerShape){const outerBox=outerShape.getBBox();const x=Math.max(box.x,outerBox.x),y=Math.max(box.y,outerBox.y);box={x,y,width:Math.max(0,Math.min(box.x+box.width,outerBox.x+outerBox.width)-x),height:Math.max(0,Math.min(box.y+box.height,outerBox.y+outerBox.height)-y)}}
  // Scan the shape along diagonal rows. Every other row reverses direction.
  const commands=[];let row=0;
  const slope=-0.32;
  for(let y=box.y-6;y<=box.y+box.height+box.width*0.32+6;y+=4.3){
   let run=[];const runs=[];
   for(let x=box.x-3;x<=box.x+box.width+3;x+=2){
    const py=y+slope*(x-box.x),point=new DOMPoint(x,py),inside=shape.isPointInFill(point)&&(!outerShape||outerShape.isPointInFill(point));
    if(inside)run.push([x,py]);
    else if(run.length){runs.push(run);run=[]}
   }
   if(run.length)runs.push(run);
   if(row%2)runs.reverse();
   for(let points of runs){
    if(points.length<2)continue;
    if(row%2)points=points.reverse();
    let command=`M ${points[0][0]} ${points[0][1]} `;
    for(let k=1;k<points.length;k+=3){const [x,py]=points[k];command+=`L ${x.toFixed(2)} ${(py+(random()-.5)*.65).toFixed(2)} `}
    const last=points[points.length-1];command+=`L ${last[0]} ${last[1]} `;commands.push(command);
   }
   row++;
  }
  if(!commands.length)throw new Error('Empty pencil region '+i);
  const segments=[];let total=0;
  // Each stroke is a separate path: SVG restarts dash patterns at every M.
  // Future strokes stay hidden until the pencil actually reaches them.
  for(const command of commands){
   const strokeGroup=element('g',{visibility:'hidden'},group),layers=[];
   layers.push(element('path',{d:command,style:`fill:none;stroke:${fill};stroke-width:4.8;stroke-opacity:.56;stroke-linecap:round`},strokeGroup));
   for(let n=0;n<5;n++)layers.push(element('path',{d:command,transform:`translate(${(random()-.5)*.5},${(n-2)*.73})`,style:`fill:none;stroke:${fill};stroke-width:${(.35+random()*.35).toFixed(2)};stroke-opacity:${(.38+random()*.30).toFixed(2)};stroke-linecap:round`},strokeGroup));
   const length=layers[0].getTotalLength();
   for(const line of layers){line.style.strokeDasharray=length+' '+length;line.style.strokeDashoffset=length}
   segments.push({group:strokeGroup,layers,length,start:total});total+=length;
  }
  return {segments,length:total,fill,cursor:0};
}
  // A single child-controlled step can colour several separate shapes in order.
  // Each keeps its own mask and part tag; other lessons remain single-region.
  const colorParts = step => step.regions?.map(region => ({ ...step, ...region })) ?? [step];
  const regionId = (step, index, part) => step.regions ? `${index}-${part}` : index;
function revealRegion(region,distance){
 const segments=region.segments;
 while(region.cursor<segments.length-1&&distance>=segments[region.cursor].start+segments[region.cursor].length){
  const previous=segments[region.cursor];previous.group.setAttribute('visibility','visible');
  for(const line of previous.layers){line.style.strokeDashoffset=0;line.style.strokeDasharray='none'}
  region.cursor++;
 }
 const current=segments[region.cursor];
 const local=Math.max(0,Math.min(current.length,distance-current.start));
 current.group.setAttribute('visibility','visible');
 for(const line of current.layers)line.style.strokeDashoffset=current.length-local;
 const q=current.layers[0].getPointAtLength(local);
 pencil.setAttribute('transform',`translate(${q.x} ${q.y})`);
 return q;
}


  function redraw() {
    finale.stop();
    occlusionDefs?.replaceChildren(); occludedNodes.length = 0; paintMasks.length = 0;
    drawing.replaceChildren(); colors.replaceChildren(); accents.replaceChildren();
    backgroundColors?.replaceChildren(); backgroundDrawing?.replaceChildren();
    for (let i = 0; i < index; i++) {
      const step = steps[i];
      if (step.kind === "stroke") for (const item of step.paths) {
        const node = path(item, step); if (node.dataset.fill) node.style.fill = node.dataset.fill;
      } else colorParts(step).forEach((part, j) => {
        const region = buildRegion(part, regionId(step, i, j)); revealRegion(region, region.length);
      });
    }
    pencil.setAttribute("visibility", "hidden"); tip.setAttribute("visibility", "hidden");
  }
  function stop() {
    finale.stop();
    sound.stop();
    version++; if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null; animationResolve?.(); animationResolve = null;
    busy = false; paused = false;
  }
  function animate(duration, token, update) {
    return new Promise(resolve => {
      animationResolve = resolve;
      let elapsed = 0, last = performance.now();
      function tick(now) {
        if (disposed || token !== version) { resolve(); return; }
        if (!paused) elapsed += Math.min(64, now - last);
        last = now;
        const t = Math.min(1, elapsed / duration); update(t);
        if (t < 1) frameId = requestAnimationFrame(tick);
        else { frameId = null; animationResolve = null; resolve(); }
      }
      frameId = requestAnimationFrame(tick);
    });
  }
  async function next() {
    if (disposed || busy || index >= steps.length) return;
    finale.stop();
    sound.unlock();
    busy = true; paused = false; const token = ++version, step = steps[index], pace = speed; emit();
    if (step.kind === "stroke") {
      for (const item of step.paths) {
        if (token !== version || disposed) return;
        sound.beginStroke();
        const node = path(item, step), length = node.getTotalLength();
        node.style.strokeDasharray = length; node.style.strokeDashoffset = length;
        tip.setAttribute("visibility", "visible");
        await animate(Math.max(550, Math.min(4800, length * 6)) * pace, token, t => {
          node.style.strokeDashoffset = length * (1-t);
          const point = node.getPointAtLength(length*t); tip.setAttribute("cx", point.x); tip.setAttribute("cy", point.y);
          if (!paused) sound.move(point.x, point.y);
        });
        if (token !== version || disposed) return;
        node.style.strokeDasharray = "none"; if (node.dataset.fill) node.style.fill = node.dataset.fill;
      }
    } else {
      const parts = colorParts(step);
      for (let j = 0; j < parts.length; j++) {
        if (token !== version || disposed) return;
        sound.beginStroke();
        const region = buildRegion(parts[j], regionId(step, index, j)); pencil.setAttribute("visibility", "visible");
        pencil.querySelector("path").style.fill = region.fill;
        await animate(Math.max(650, Math.min(7000, region.length * .36)) * pace, token, t => { const point = revealRegion(region, region.length*t); updatePaintMasks(point); if (!paused) sound.move(point.x, point.y, region.cursor); });
      }
    }
    if (token !== version || disposed) return;
    tip.setAttribute("visibility", "hidden"); pencil.setAttribute("visibility", "hidden");
    sound.stop();
    busy = false; index++; emit();
  }
  emit();
  return {
    next,
    restore(value) { stop(); index = Math.max(0, Math.min(steps.length, Math.floor(Number(value) || 0))); redraw(); emit(); },
    playFinale() { return !disposed && !busy && index === steps.length ? finale.play() : false; },
    stopFinale() { finale.stop(); },
    back() { if (!disposed && !busy && index) { index--; redraw(); emit(); } },
    repeat() { if (!disposed && !busy && index) { index--; redraw(); return next(); } },
    reset() { if (!disposed) { stop(); index=0; redraw(); emit(); } },
    togglePause() { if (!disposed && busy) { paused=!paused; sound.stop(); if (!paused) sound.unlock(); emit(); } },
    setSoundEnabled(value) { sound.setEnabled(value); },
    setEffectsSoundEnabled(value) { finale.setSoundEnabled(value); },
    setSpeed(value) { speed = { slow: 1.65, normal: 1, fast: .6 }[value] ?? 1; },
    dispose() { disposed=true; stop(); finale.dispose(); sound.dispose(); svg.replaceChildren(); },
  };
}
