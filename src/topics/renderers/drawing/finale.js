import { pencilScene } from './pencils/index.js';
import { pencilAudio } from './pencils/audio.js';
import { createTrainSound, setupTrain } from './train.js';
import { createCarHorn } from './hornSound.js';
import { createCatMeow } from './meowSound.js';
import { createPlaneEngineSound } from './planeSound.js';

// Optional, finite celebrations using the finished drawing's own parts.
// The car's brief horn plays only after explicit completion; nothing loops.
const ns = 'http://www.w3.org/2000/svg';
const smooth = value => { const t = Math.max(0, Math.min(1, value)); return t*t*(3-2*t); };
let snowfallId = 0;
let sharkId = 0;
let parrotId = 0;
let carId = 0;
let houseId = 0;
let elephantId = 0;
let planeId = 0;
export function createDrawingFinale(svg, lesson, options = {}) {
  let frame = null, cleanup = null, playing = false;
  const reportPlaying = value => {
    if (playing === value) return;
    playing = value; options.onPlayingChange?.(value);
  };
  const horn = lesson.finale?.type === 'car-drive' ? options.horn ?? createCarHorn() : null;
  const meow = lesson.finale?.type === 'cat' ? options.meow ?? createCatMeow() : null;
  const helicopter = lesson.finale?.type === 'helicopter-takeoff';
  const isTrain = lesson.finale?.type === "steam-train";
  const series = lesson.finale?.type === 'pencil-series' && pencilScene(lesson.id);
  const engineSound = series ? pencilAudio(series.soundtrack) : isTrain ? options.engineSound ?? createTrainSound() : helicopter || lesson.finale?.type === 'plane-takeoff'
    ? options.engineSound ?? createPlaneEngineSound({ helicopter }) : null;
  function stop() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null; horn?.stop(); meow?.stop(); engineSound?.stop(); cleanup?.(); cleanup = null;
    reportPlaying(false);
  }
  function playBoySmile(config) {
    const parts = part => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === part);
    const eyes = (config.eyes ?? []).map(eye => ({ ...eye, nodes: parts(eye.part) })), mouth = parts(config.mouth?.part);
    if (eyes.length !== 2 || eyes.some(eye => !eye.nodes.length) || !mouth.length || !config.mouth.mask) return false;
    const originals = [...eyes.flatMap(eye => eye.nodes), ...mouth].map(node => [node, node.getAttribute('transform')]);
    const layer = document.createElementNS(ns, 'g'); layer.dataset.finale = 'boy-smile'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const makePatch = (d, part) => { const node = document.createElementNS(ns, 'path'); node.setAttribute('d', d); node.setAttribute('fill', config.skin?.patchColor ?? '#f9e1ea'); node.setAttribute('stroke', config.skin?.patchColor ?? '#f9e1ea'); node.setAttribute('stroke-width', '3'); node.setAttribute('opacity', '0'); node.dataset.boySkinPatch = part; layer.append(node); return node; };
    for (const eye of eyes) {
      const outline = eye.nodes.find(node => node.tagName.toLowerCase() === 'path');
      if (!outline) return false;
      eye.patch = makePatch(outline.getAttribute('d'), eye.part);
    }
    const mouthPatch = makePatch(config.mouth.mask, 'mouth');
    const colors = svg.querySelector('[data-layer="colors"]');
    const eyeColors = eyes.flatMap(eye => eye.nodes.filter(node => node.parentNode === colors));
    const positions = eyeColors.map(node => [node, node.parentNode, node.nextSibling]);
    const foreground = document.createElementNS(ns, 'g'); foreground.dataset.boyEyesForeground = '';
    if (colors) { colors.append(layer, foreground); for (const node of eyeColors) foreground.append(node); }
    else svg.insertBefore(layer, svg.firstChild);
    const whiteLayer = document.createElementNS(ns, 'g'); whiteLayer.dataset.boySmileFill = ''; whiteLayer.setAttribute('aria-hidden', 'true'); whiteLayer.setAttribute('pointer-events', 'none');
    const white = document.createElementNS(ns, 'path'); white.setAttribute('d', config.mouth.mask); white.setAttribute('fill', '#fffefa'); white.setAttribute('stroke', 'none'); white.setAttribute('opacity', '0'); whiteLayer.append(white);
    if (colors) colors.append(whiteLayer); else svg.insertBefore(whiteLayer, svg.querySelector('[data-layer="drawing"]'));
    cleanup = () => { for (const [node, transform] of originals) { if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform); } for (const [node, parent, next] of positions.slice().reverse()) parent.insertBefore(node, next?.parentNode === parent ? next : null); layer.remove(); foreground.remove(); whiteLayer.remove(); };
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now; const t = elapsed/1000;
      const blink = Math.max(...[.5, 2.9, 5.0].map(start => smooth((t-start)/.18)*(1-smooth((t-start-.24)/.26))));
      for (const eye of eyes) {
        const [x, y] = eye.centre;
        for (const node of eye.nodes) node.setAttribute('transform', `translate(${x} ${y}) scale(1 ${1-.94*blink}) translate(${-x} ${-y})`);
        eye.patch.setAttribute('opacity', String(smooth(blink/.14)));
      }
      const smile = smooth((t-1.15)/.8)*(1-smooth((t-4.5)/.8));
      const [mx, my] = config.mouth.centre;
      const transform = `translate(${mx} ${my}) scale(${1+((config.mouth.maxScale ?? 1.28)-1)*smile} 1) translate(${-mx} ${-my})`;
      for (const node of mouth) node.setAttribute('transform', transform);
      white.setAttribute('transform', transform); white.setAttribute('opacity', smile > .001 ? '1' : '0');
      mouthPatch.setAttribute('opacity', String(smooth(smile/.12)));
      if (t >= 5.8) { stop(); return; } frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playRestingDog(config) {
    const parts = part => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === part);
    const tail = parts(config.tail?.part), eyes = (config.eyes ?? []).map(eye => ({ ...eye, nodes: parts(eye.part) }));
    if (!tail.length || eyes.length !== 2 || eyes.some(eye => !eye.nodes.length) || !config.tail.root || !config.tail.anchor) return false;
    // One affine deformation preserves shared Bézier boundaries between the
    // tail and its spots, while fixing both attachment points at the rump.
    const [ax, ay] = config.tail.anchor, [bx, by] = config.tail.root;
    const dx = bx-ax, dy = by-ay, baseLength = Math.hypot(dx, dy);
    if (baseLength < 1e-6) return false;
    const tailPaths = [...new Set(tail.flatMap(node => node.tagName.toLowerCase() === 'path' ? [node] : [...node.querySelectorAll('path')]))].map(node => [node, node.getAttribute('d')]);
    const transforms = eyes.flatMap(eye => eye.nodes.map(node => [node, node.getAttribute('transform')]));
    const marker = document.createElementNS(ns, 'g'); marker.dataset.finale = 'resting-dog'; marker.setAttribute('aria-hidden', 'true'); svg.append(marker);
    cleanup = () => { for (const [node, d] of tailPaths) node.setAttribute('d', d); for (const [node, transform] of transforms) { if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform); } marker.remove(); };
    function bend(d, amount) {
      return d.replace(/([MLCQ])([^MLCQZ]*)/g, (_, command, coordinates) => {
        const values = coordinates.match(/-?\d*\.?\d+(?:e[-+]?\d+)?/gi)?.map(Number) ?? [];
        for (let i = 0; i+1 < values.length; i += 2) {
          const weight = ((values[i]-ax)*dy-(values[i+1]-ay)*dx)/(baseLength*90);
          values[i] += amount*weight;
        }
        return command+values.map(value => Number(value.toFixed(5))).join(' ')+' ';
      });
    }
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now; const t = elapsed/1000;
      const envelope = smooth(t/.45)*(1-smooth((t-4.4)/.7));
      const amount = (config.tail.amplitude ?? 20)*Math.sin(t*6)*envelope;
      for (const [node, d] of tailPaths) node.setAttribute('d', bend(d, amount));
      const blink = Math.max(...[.7, 2.7, 4.5].map(start => smooth((t-start)/.16)*(1-smooth((t-start-.22)/.23))));
      for (const eye of eyes) {
        const [x, y] = eye.centre;
        for (const node of eye.nodes) node.setAttribute('transform', `translate(${x} ${y}) scale(1 ${1-.94*blink}) translate(${-x} ${-y})`);
      }
      if (t >= 5.3) { stop(); return; } frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playCrocodile(config) {
    const parts = part => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === part);
    const jaw = parts(config.jaw?.part), eyes = (config.eyes ?? []).map(eye => ({ ...eye, nodes: parts(eye.part) }));
    if (!jaw.length || eyes.length !== 2 || eyes.some(eye => !eye.nodes.length) || !config.jaw.hinge || !config.jaw.edge) return false;
    const originals = [...jaw, ...eyes.flatMap(eye => eye.nodes)].map(node => [node, node.getAttribute('transform')]);
    const layer = document.createElementNS(ns, 'g'); layer.dataset.finale = 'crocodile'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const opening = document.createElementNS(ns, 'path'); opening.dataset.crocodileMouth = ''; opening.setAttribute('fill', '#573d36'); opening.setAttribute('stroke', 'none'); layer.append(opening);
    const colors = svg.querySelector('[data-layer="colors"]');
    if (colors) colors.insertBefore(layer, colors.firstChild); else svg.insertBefore(layer, svg.firstChild);
    for (const eye of eyes) {
      const source = eye.nodes.find(node => node.tagName.toLowerCase() === 'path');
      if (!source) continue;
      const patch = source.cloneNode(false); patch.removeAttribute('data-finish-part'); patch.removeAttribute('id'); patch.setAttribute('style', `fill:${config.eyePatch ?? '#30bb05'};stroke:none`); patch.setAttribute('opacity', '0'); patch.dataset.crocodileEyePatch = ''; layer.append(patch); eye.patch = patch;
    }
    cleanup = () => { for (const [node, transform] of originals) { if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform); } layer.remove(); };
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now; const t = elapsed/1000;
      const pulse = (start, attack, hold, release) => smooth((t-start)/attack)*(1-smooth((t-start-attack-hold)/release));
      const gape = Math.max(pulse(.7, .7, .25, .8), pulse(3.2, .65, .15, .8));
      const angle = -12*gape, radians = angle*Math.PI/180;
      const [hx, hy] = config.jaw.hinge, [ex, ey] = config.jaw.edge;
      const px = hx+(ex-hx)*Math.cos(radians)-(ey-hy)*Math.sin(radians);
      const py = hy+(ex-hx)*Math.sin(radians)+(ey-hy)*Math.cos(radians);
      opening.setAttribute('d', `M${hx} ${hy} L${ex} ${ey} L${px} ${py} Z`);
      for (const node of jaw) node.setAttribute('transform', `rotate(${angle} ${hx} ${hy})`);
      const blink = Math.max(pulse(.18, .16, .06, .23), pulse(2.5, .16, .06, .23), pulse(4.8, .16, .06, .23));
      for (const eye of eyes) {
        const [x, y] = eye.centre;
        for (const node of eye.nodes) node.setAttribute('transform', `translate(${x} ${y}) scale(1 ${1-.94*blink}) translate(${-x} ${-y})`);
        eye.patch?.setAttribute('opacity', String(smooth(blink/.12)));
      }
      if (t >= 5.5) { stop(); return; } frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playCat(config, reducedMotion) {
    const parts = part => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === part);
    const tail = parts(config.tail?.part), mouth = parts(config.mouth?.part);
    const eyes = (config.eyes ?? []).map(eye => ({ ...eye, nodes: parts(eye.part) }));
    if (!tail.length || !mouth.length || eyes.length !== 2 || eyes.some(eye => !eye.nodes.length)) return false;
    meow?.play();
    if (reducedMotion) return false;
    const originals = [...tail, ...mouth, ...eyes.flatMap(eye => eye.nodes)].map(node => [node, node.getAttribute('transform'), node.getAttribute('opacity')]);
    const layer = document.createElementNS(ns, 'g'); layer.dataset.finale = 'cat'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const colors = svg.querySelector('[data-layer="colors"]');
    const patches = document.createElementNS(ns, 'g'); patches.dataset.catEyePatches = '';
    if (colors) colors.insertBefore(patches, colors.firstChild); else svg.insertBefore(patches, svg.firstChild);
    for (const eye of eyes) {
      const shape = eye.nodes.find(node => node.tagName.toLowerCase() === 'path');
      if (!shape) continue;
      const patch = shape.cloneNode(false); patch.removeAttribute('data-finish-part'); patch.removeAttribute('id');
      patch.setAttribute('style', `fill:${config.eyePatch ?? '#efaa6c'};stroke:none`); patch.setAttribute('opacity', '0'); patches.append(patch); eye.patch = patch;
    }
    const opening = document.createElementNS(ns, 'ellipse');
    const [mx, my] = config.mouth.centre;
    for (const [key, value] of Object.entries({ cx: mx, cy: my+3, rx: 7, ry: 0, fill: '#593b34', opacity: 0, 'data-cat-mouth': '' })) opening.setAttribute(key, value);
    layer.append(opening); svg.append(layer);
    cleanup = () => { for (const [node, transform, opacity] of originals) {
      if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform);
      if (opacity === null) node.removeAttribute('opacity'); else node.setAttribute('opacity', opacity);
    } patches.remove(); layer.remove(); };
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now; const t = elapsed/1000;
      const envelope = smooth(t/.6)*(1-smooth((t-4.2)/.8));
      const ty = config.tail.root[1];
      // The base stays attached; a small slow sway is strongest at the tip.
      const shear = .055*Math.sin(t*2.3)*envelope;
      for (const node of tail) node.setAttribute('transform', `matrix(1 0 ${shear} 1 ${-ty*shear} 0)`);
      const blink = Math.max(...[1.5, 3.65].map(start => smooth((t-start)/.16)*(1-smooth((t-start-.21)/.23))));
      for (const eye of eyes) {
        const [ex, ey] = eye.centre;
        for (const node of eye.nodes) node.setAttribute('transform', `translate(${ex} ${ey}) scale(1 ${1-.93*blink}) translate(${-ex} ${-ey})`);
        eye.patch?.setAttribute('opacity', String(smooth(blink/.12)));
      }
      const speaking = smooth((t-.20)/.14)*(1-smooth((t-.91)/.30));
      opening.setAttribute('ry', String(9*speaking)); opening.setAttribute('opacity', String(speaking));
      for (const node of mouth) node.setAttribute('opacity', String(1-speaking));
      if (t >= 5) { stop(); return; } frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playHouse(config) {
    const smoke = [...svg.querySelectorAll('path[data-finish-part]')].filter(node => node.dataset.finishPart === config.smoke?.part);
    const windows = (config.windows ?? []).map(part => {
      const group = [...svg.querySelectorAll('[data-layer="colors"] > [data-finish-part]')].find(node => node.dataset.finishPart === part);
      return { strokes: group ? [...group.querySelectorAll('path')].filter(node => node.style.stroke && node.style.stroke !== 'none')
        .map(node => ({ node, style: node.getAttribute('style') })) : [], lastColor: null };
    });
    const parts = part => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === part);
    const trees = (config.trees ?? []).map(tree => ({ ...tree, nodes: parts(tree.part) }));
    const cloud = config.cloud ? parts(config.cloud.part) : [];
    if (trees.some(tree => !tree.nodes.length || !Number.isFinite(tree.root) || !tree.silhouette) || (config.cloud && !cloud.length)) return false;
    if (smoke.length !== 1 || (!windows.length && !trees.length) || windows.some(window => !window.strokes.length) ||
      config.smoke.origin?.length !== 2 || !config.smoke.origin.every(Number.isFinite)) return false;
    const [cx, cy] = config.smoke.origin;
    const original = smoke.map(node => [node, node.getAttribute('d')]);
    const transforms = [...trees.flatMap(tree => tree.nodes), ...cloud].map(node => [node, node.getAttribute('transform')]);
    const layer = document.createElementNS(ns, 'g');
    layer.dataset.finale = 'house-evening'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    svg.append(layer);
    const paper = document.createElementNS(ns, 'g'); paper.dataset.houseTreePaper = ''; paper.setAttribute('pointer-events', 'none');
    const colors = svg.querySelector('[data-layer=colors]'); svg.insertBefore(paper, colors ?? layer);
    for (const tree of trees) {
      tree.paper = document.createElementNS(ns, 'path'); tree.paper.setAttribute('d', tree.silhouette); tree.paper.setAttribute('fill', '#fffefa'); tree.paper.setAttribute('stroke', 'none'); paper.append(tree.paper);
    }
    const backdrop = document.createElementNS(ns, 'g'); backdrop.dataset.houseBackdrop = ''; backdrop.setAttribute('pointer-events', 'none');
    const background = svg.querySelector('[data-layer=background]'); if (background) background.insertBefore(backdrop, svg.querySelector('[data-layer=background-drawing]')); else svg.insertBefore(backdrop, paper);
    const backdropId = ++houseId;
    for (const [i, patch] of (config.backdrop ?? []).entries()) {
      const node = document.createElementNS(ns, 'path'); node.setAttribute('d', patch.d); node.setAttribute('fill', patch.fill ?? '#e7e6e3'); node.setAttribute('stroke', patch.stroke ?? 'none'); if (patch.stroke) { node.setAttribute('stroke-width', '3.5'); node.setAttribute('stroke-linecap', 'round'); }
      if (patch.clip) { const clip = document.createElementNS(ns, 'clipPath'), shape = document.createElementNS(ns, 'path'); const id = `house-backdrop-${backdropId}-${i}`; clip.id = id; shape.setAttribute('d', patch.clip); clip.append(shape); backdrop.append(clip); node.setAttribute('clip-path', `url(#${id})`); }
      backdrop.append(node);
    }
    cleanup = () => {
      for (const [node, value] of transforms) { if (value === null) node.removeAttribute('transform'); else node.setAttribute('transform', value); }
      paper.remove(); backdrop.remove();
      for (const [node, path] of original) node.setAttribute('d', path);
      for (const window of windows) for (const { node, style } of window.strokes) {
        if (style === null) node.removeAttribute('style'); else node.setAttribute('style', style);
      }
      layer.remove();
    };
    const cold = [52, 198, 232], warm = [255, 198, 85];
    const { pitch = 8, radiusX = 18, radiusY = 14, turns = 5, angle = 0 } = config.smoke.helix ?? {};
    const rotation = angle*Math.PI/180, cos = Math.cos(rotation), sin = Math.sin(rotation);
    const rotate = (p, point = false) => { const x = p[0]-(point ? cx : 0), y = p[1]-(point ? cy : 0); return [x*cos-y*sin+(point ? cx : 0), x*sin+y*cos+(point ? cy : 0)]; };
    const duration = config.duration ?? 6.8;
    // Travelling helix phase: each turn rotates and advances away from the
    // chimney. A tapered first turn keeps the real pencil line attached to it.
    const helix = t => {
      const phase = Math.PI*4*smooth(t/6.8);
      const motion = smooth(t/.5)*(1-smooth((t-6)/.8));
      const sample = u => {
        const z = Math.min(1, u/2.2), radius = smooth(z), dr = z < 1 ? 6*z*(1-z)/2.2 : 0;
        const angle = u-phase;
        const still = [cx-pitch*u+radiusX*Math.sin(u), cy-radiusY+radiusY*Math.cos(u)];
        const moving = [cx-pitch*u+radiusX*radius*Math.sin(angle), cy+radiusY*radius*(Math.cos(angle)-1)];
        const stillTangent = [-pitch+radiusX*Math.cos(u), -radiusY*Math.sin(u)];
        const movingTangent = [-pitch+radiusX*(dr*Math.sin(angle)+radius*Math.cos(angle)),
          radiusY*(dr*(Math.cos(angle)-1)-radius*Math.sin(angle))];
        return { point: rotate(still.map((value, j) => value+(moving[j]-value)*motion), true),
          tangent: rotate(stillTangent.map((value, j) => value+(movingTangent[j]-value)*motion)) };
      };
      let path = `M ${cx} ${cy}`;
      const count = Math.ceil(turns*12), step = turns*Math.PI*2/count;
      for (let i = 0; i < count; i++) {
        const a = sample(i*step), b = sample((i+1)*step);
        const first = a.point.map((value, j) => value+a.tangent[j]*step/3);
        const second = b.point.map((value, j) => value-b.tangent[j]*step/3);
        path += ' C '+[...first, ...second, ...b.point].map(value => value.toFixed(4)).join(' ');
      }
      return path;
    };
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now;
      const t = elapsed/1000;
      const envelope = smooth(t/.7)*(1-smooth((t-duration+.9)/.9));
      trees.forEach((tree, i) => {
        const shear = (tree.amplitude ?? .035)*envelope*Math.sin(t*1.65+(tree.phase ?? i*.65));
        const transform = `matrix(1 0 ${shear} 1 ${-tree.root*shear} 0)`;
        for (const node of [...tree.nodes, tree.paper]) node.setAttribute('transform', transform);
      });
      if (cloud.length) {
        const drift = (config.cloud.distance ?? -65)*Math.sin(Math.PI*Math.min(1,t/duration))**2;
        for (const node of cloud) node.setAttribute('transform', `translate(${drift} 0)`);
      }
      const path = helix(t);
      for (const node of smoke) node.setAttribute('d', path);
      windows.forEach((window, i) => {
        const light = smooth((t-.35-i*.25)/1.1)*(1-smooth((t-5.15)/1.1));
        const color = `rgb(${cold.map((value, j) => Math.round(value+(warm[j]-value)*light)).join(',')})`;
        if (color !== window.lastColor) {
          for (const { node } of window.strokes) node.style.stroke = color;
          window.lastColor = color;
        }
      });
      if (t >= duration) { stop(); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playSnowfall(config) {
    const template = [...svg.querySelectorAll('path[data-finish-part]')].filter(node => node.dataset.finishPart === config.part);
    const bounds = String(lesson.viewBox ?? '').trim().split(/\s+/).map(Number);
    if (template.length !== 3 || bounds.length !== 4 || !bounds.every(Number.isFinite) || bounds[2] <= 0 || bounds[3] <= 0 ||
      config.centre?.length !== 2 || !config.centre.every(Number.isFinite)) return false;
    const parts = name => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === name);
    const drawn = (config.drawnFlakes ?? []).map(flake => ({ ...flake, nodes: parts(flake.part) }));
    const eyes = (config.eyes ?? []).map(eye => ({ ...eye, nodes: parts(eye.part) }));
    if ([...drawn, ...eyes].some(part => part.centre?.length !== 2 || !part.centre.every(Number.isFinite)) ||
      drawn.some(flake => flake.nodes.length !== 3) || eyes.some(eye => !eye.nodes.some(node => node.tagName.toLowerCase() === 'path'))) return false;
    const [x, y, width, height] = bounds, [cx, cy] = config.centre;
    const layer = document.createElementNS(ns, 'g');
    layer.dataset.finale = 'snowfall'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const make = (tag, attrs, parent) => {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      parent.append(node); return node;
    };
    const clipId = `drawing-snowfall-${++snowfallId}`;
    const defs = make('defs', {}, layer), clip = make('clipPath', { id: clipId, clipPathUnits: 'userSpaceOnUse' }, defs);
    make('rect', { x, y, width, height }, clip);
    const particles = make('g', { 'clip-path': `url(#${clipId})` }, layer);
    const flakes = Array.from({ length: 20 }, (_, i) => {
      const node = make('g', { 'data-falling-snowflake': i, opacity: 0 }, particles);
      const shape = make('g', { transform: `translate(${-cx} ${-cy})` }, node);
      for (const source of template) {
        const path = source.cloneNode(false);
        path.removeAttribute('data-finish-part'); path.removeAttribute('data-finish-actor'); path.removeAttribute('id');
        path.style.strokeDasharray = 'none'; path.style.strokeDashoffset = '0'; shape.append(path);
      }
      return { node, delay: i*.085, duration: 4.5+i%5*.15, scale: .58+i%4*.14,
        startX: x+20+(i*.61803398875%1)*(width-40), phase: i*2.4 };
    });
    // Move the five real flakes, so the child's marks themselves come alive.
    const drawnNodes = new Set(drawn.flatMap(flake => flake.nodes));
    const positions = [...svg.querySelectorAll('[data-finish-part]')].filter(node => drawnNodes.has(node))
      .map(node => [node, node.parentNode, node.nextSibling]);
    for (const flake of drawn) {
      flake.group = make('g', { 'data-drawn-snowflake': flake.part }, particles);
      for (const node of flake.nodes) flake.group.append(node);
    }
    // The outline and its pencil fill squash together. A small blue patch
    // behind each eye fills the original hole in the head's shading.
    const transforms = eyes.flatMap(eye => eye.nodes.map(node => [node, node.getAttribute('transform')]));
    const eyeBackground = make('g', { 'data-snowfall-eye-background': '', 'pointer-events': 'none' }, svg);
    const colors = svg.querySelector('[data-layer="colors"]');
    if (colors) colors.insertBefore(eyeBackground, colors.firstChild);
    else svg.insertBefore(eyeBackground, svg.querySelector('[data-layer="drawing"]'));
    for (const eye of eyes) {
      eye.patch = eye.nodes.find(node => node.tagName.toLowerCase() === 'path').cloneNode(false);
      for (const name of ['id', 'data-finish-part', 'data-finish-actor', 'transform']) eye.patch.removeAttribute(name);
      eye.patch.setAttribute('style', 'fill:#d0e9f4;stroke:none'); eye.patch.setAttribute('opacity', '0'); eyeBackground.append(eye.patch);
    }
    svg.append(layer);
    cleanup = () => {
      for (const [node, transform] of transforms) {
        if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform);
      }
      for (const [node, parent, next] of positions.slice().reverse()) parent.insertBefore(node, next?.parentNode === parent ? next : null);
      eyeBackground.remove(); layer.remove();
    };
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now;
      const t = elapsed/1000;
      for (const flake of flakes) {
        const u = (t-flake.delay)/flake.duration, v = Math.max(0, Math.min(1, u));
        const drift = 12*v+Math.sin(v*Math.PI*2+flake.phase)*16*v;
        const py = y-20+(height+40)*v;
        flake.node.setAttribute('transform', `translate(${flake.startX+drift} ${py}) rotate(${Math.sin(t*.7+flake.phase)*12}) scale(${flake.scale})`);
        flake.node.setAttribute('opacity', String(u <= 0 || u >= 1 ? 0 : .8*smooth(v/.1)*(1-smooth((v-.88)/.12))*(1-smooth((t-5.8)/.35))));
      }
      for (const [i, flake] of drawn.entries()) {
        const [px, py] = flake.centre;
        const progress = t*(125+i*9)/(y+height+24-py), returning = t >= 6.2;
        const dy = returning ? 0 : t*(125+i*9);
        const dx = returning ? 0 : Math.sin(t*.9+i)*16*Math.min(1, t);
        const angle = returning ? 0 : Math.sin(t*.7+i)*10*Math.min(1, t);
        flake.group.setAttribute('transform', `translate(${dx} ${dy}) translate(${px} ${py}) rotate(${angle}) translate(${-px} ${-py})`);
        flake.group.setAttribute('opacity', String(returning ? smooth((t-6.2)/.55) : 1-smooth((progress-.84)/.16)));
      }
      const closing = Math.max(...[.55, 3.3].map(start => smooth((t-start)/.22)*(1-smooth((t-start-.30)/.28))));
      for (const eye of eyes) {
        const [ex, ey] = eye.centre;
        const transform = `translate(${ex} ${ey}) scale(${1+.05*closing} ${1-.88*closing}) translate(${-ex} ${-ey})`;
        for (const node of eye.nodes) node.setAttribute('transform', transform);
        eye.patch.setAttribute('opacity', String(smooth(closing/.15)));
      }
      if (t >= 6.8) { stop(); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playCar(config, reducedMotion) {
    const actor = [...svg.querySelectorAll('[data-finish-actor="car"]')];
    const wheels = (config.wheels ?? []).map(wheel => ({ ...wheel,
      nodes: actor.filter(node => [wheel.rim, wheel.hub, wheel.tire].includes(node.dataset.finishPart)) }));
    if (!actor.length || wheels.length !== 2 || wheels.some(wheel => !wheel.nodes.length) || !(config.track?.length >= 2)) return false;
    if (config.hornDelay) horn?.play(config.hornDelay); else horn?.play();
    if (reducedMotion) return false;
    const positions = actor.map(node => [node, node.parentNode, node.nextSibling]);
    const originals = actor.map(node => [node, node.getAttribute('transform')]);
    const layer = document.createElementNS(ns, 'g');
    layer.dataset.finale = 'car-drive'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const shape = (tag, attrs, parent = layer) => {
      const node = document.createElementNS(ns, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
      parent.append(node); return node;
    };
    for (const d of config.silhouette ?? []) shape('path', { d, fill: '#fffefa', stroke: 'none' });
    for (const node of actor) layer.append(node);
    for (const wheel of wheels) {
      const [x, y] = wheel.centre;
      wheel.spokes = shape('g', { 'data-car-spokes': wheel.rim, stroke: '#c6ddd3', 'stroke-width': 2.4, 'stroke-linecap': 'round', opacity: .85 });
      for (let i = 0; i < 3; i++) {
        const a = i*Math.PI*2/3;
        shape('path', { d: `M ${x+11*Math.cos(a)} ${y+11*Math.sin(a)} L ${x+24*Math.cos(a)} ${y+24*Math.sin(a)}` }, wheel.spokes);
      }
    }
    const honk = shape('g', { 'data-car-honk': '', stroke: '#dba143', 'stroke-width': 2.8, 'stroke-linecap': 'round', opacity: 0 });
    for (const d of ['M680 340L692 334', 'M683 351L699 351', 'M680 363L692 370']) shape('path', { d }, honk);
    if (config.honkOrigin) honk.setAttribute('transform', `translate(${config.honkOrigin[0]-680} ${config.honkOrigin[1]-351})`);
    const lights = shape('g', { 'data-car-lights': '', opacity: 0 });
    for (const [i, light] of (config.lights ?? []).entries()) {
      shape('path', { d: light.d, 'data-car-light': i, fill: '#ffe83e', stroke: '#ffe83e', 'stroke-width': 20, 'stroke-opacity': .2, 'fill-opacity': .45 }, lights);
      shape('path', { d: light.d, fill: '#fff8b6', stroke: '#fff2a1', 'stroke-width': 2 }, lights);
    }
    // Reveal the ground originally hidden by the parked wheels. The patch
    // stays in world coordinates while the car's white silhouette moves away.
    let groundPatch = null;
    if (config.ground) {
      groundPatch = shape('g', { 'data-car-ground-patch': '' }, svg);
      const id = `car-ground-${++carId}`, defs = shape('defs', {}, groundPatch);
      const clip = shape('clipPath', { id, clipPathUnits: 'userSpaceOnUse' }, defs);
      for (const d of config.ground.cutouts ?? []) shape('path', { d }, clip);
      const patch = shape('g', { 'clip-path': `url(#${id})` }, groundPatch);
      shape('path', { d: config.ground.d, fill: config.ground.fill, stroke: '#26352d', 'stroke-width': 1.6 }, patch);
    }
    svg.append(layer);
    cleanup = () => {
      for (const [node, transform] of originals) {
        if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform);
      }
      for (const [node, parent, next] of positions.slice().reverse()) parent.insertBefore(node, next?.parentNode === parent ? next : null);
      layer.remove(); groundPatch?.remove();
    };
    const track = x => {
      let i = 1;
      while (i < config.track.length-1 && config.track[i][0] < x) i++;
      const [a, b] = [config.track[i-1], config.track[i]];
      return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
    };
    const [[rx, ry], [fx, fy]] = wheels.map(wheel => wheel.centre);
    const baseAngle = Math.atan2(fy-ry, fx-rx);
    const driveStart = config.driveStart ?? .85, driveDuration = config.driveDuration ?? 3.25;
    const returnAt = config.returnAt ?? 4.45, duration = config.duration ?? 5.25;
    let distance = 830;
    if (config.fitExit) {
      const [, , width, height] = lesson.viewBox.split(/\s+/).map(Number), box = svg.getBoundingClientRect();
      const scale = Math.min(box.width/width, box.height/height);
      distance = width+Math.max(110, (scale > 0 ? (box.width/scale-width)/2 : 0)+64);
    }
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now;
      const t = elapsed/1000, returning = t >= returnAt;
      const dx = returning ? 0 : distance*smooth((t-driveStart)/driveDuration);
      const dy = returning ? 0 : track(rx+dx)-ry;
      const angle = returning ? 0 : (Math.atan2(track(fx+dx)-track(rx+dx), fx-rx)-baseAngle)*180/Math.PI;
      layer.setAttribute('transform', `translate(${dx} ${dy}) translate(${rx} ${ry}) rotate(${angle}) translate(${-rx} ${-ry})`);
      layer.setAttribute('opacity', String(returning ? smooth((t-returnAt)/.75) : 1));
      const hornTime = t-(config.hornDelay ?? 0);
      const pulse = smooth(hornTime/.04)*(1-smooth((hornTime-.48)/.12));
      honk.setAttribute('opacity', String(pulse));
      lights.setAttribute('opacity', String(Math.max(...[.06, .44].map(start => smooth((t-start)/.04)*(1-smooth((t-start-.17)/.09))))));
      for (const wheel of wheels) {
        const [x, y] = wheel.centre;
        const transform = `rotate(${returning ? 0 : dx/wheel.radius*180/Math.PI} ${x} ${y})`;
        for (const node of wheel.nodes) if (!wheel.spinHubOnly || node.dataset.finishPart === wheel.hub) node.setAttribute('transform', transform);
        wheel.spokes.setAttribute('transform', transform);
        if (wheel.spinHubOnly) wheel.spokes.setAttribute('opacity', String(returning ? 0 : .85*smooth((t-driveStart)/.15)));
      }
      if (t >= duration) { stop(); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playZebra(config) {
    const actor = [...svg.querySelectorAll('[data-finish-actor="zebra"]')];
    const parts = name => actor.filter(node => node.dataset.finishPart === name);
    if (!actor.length || config.legs?.length !== 4 || !config.torso) return false;
    const legs = config.legs.map(leg => ({ ...leg, nodes: parts(leg.part), hooves: parts(leg.hoof) }));
    if (legs.some(leg => !leg.nodes.length || !leg.hooves.length || !leg.mask || !(leg.cap > leg.root))) return false;
    const butterfly = config.butterfly ? [...svg.querySelectorAll('[data-finish-actor="butterfly"]')] : [];
    const wings = (config.butterfly?.wings ?? []).map(wing => ({ ...wing, nodes: butterfly.filter(node => node.dataset.finishPart === wing.part) }));
    if (config.butterfly && (!butterfly.length || wings.length !== 2 || wings.some(wing => !wing.nodes.length))) return false;
    // Only the leg curves bend. Their roots stay fixed; each complete hoof
    // (outline, mask and pencil texture) translates as one rigid piece.
    const parse = d => (d.match(/[MCLZ][^MCLZ]*/gi) ?? []).map(command => ({
      type: command[0], values: (command.slice(1).match(/[-+]?(?:\d*\.)?\d+(?:e[-+]?\d+)?/gi) ?? []).map(Number),
    }));
    const bend = (commands, root, cap, dx, dy) => commands.map(({ type, values }) => {
      const output = [];
      for (let i = 0; i < values.length; i += 2) {
        const weight = smooth((values[i+1]-root)/(cap-root));
        output.push((values[i]+dx*weight).toFixed(3), (values[i+1]+dy*weight).toFixed(3));
      }
      return type+' '+output.join(' ');
    }).join(' ');
    const moving = [...svg.querySelectorAll('[data-finish-actor]')].filter(node => actor.includes(node) || butterfly.includes(node));
    const positions = moving.map(node => [node, node.parentNode, node.nextSibling]);
    const transforms = moving.map(node => [node, node.getAttribute('transform')]);
    const originals = legs.flatMap(leg => leg.nodes.map(node => [node, node.getAttribute('d')]));
    const layer = document.createElementNS(ns, 'g');
    layer.dataset.finale = 'zebra-run'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const white = d => {
      const node = document.createElementNS(ns, 'path');
      node.setAttribute('d', d); node.setAttribute('fill', '#fffefa'); node.setAttribute('fill-rule', 'evenodd');
      node.setAttribute('stroke', 'none'); layer.append(node); return node;
    };
    white(config.torso); for (const d of config.extraBody ?? []) white(d);
    for (const leg of legs) {
      leg.curves = leg.nodes.map(node => [node, parse(leg.path ?? node.getAttribute('d'))]);
      leg.silhouette = white(leg.mask); leg.maskCurves = parse(leg.mask);
    }
    for (const node of actor) layer.append(node);
    svg.append(layer);
    const flight = butterfly.length ? document.createElementNS(ns, 'g') : null;
    if (flight) {
      flight.dataset.finaleFollower = 'butterfly'; flight.setAttribute('aria-hidden', 'true'); flight.setAttribute('pointer-events', 'none');
      for (const node of butterfly) flight.append(node);
      svg.append(flight);
    }
    cleanup = () => {
      for (const [node, d] of originals) node.setAttribute('d', d);
      for (const [node, transform] of transforms) {
        if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform);
      }
      // Reverse insertion also restores consecutive siblings in their exact order.
      for (const [node, parent, next] of positions.slice().reverse()) parent.insertBefore(node, next?.parentNode === parent ? next : null);
      layer.remove(); flight?.remove();
    };
    const tail = [...parts('tail'), ...parts('tail-tuft')];
    const [tx, ty] = config.tail ?? [414, 320];
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now;
      const t = elapsed/1000, returning = t >= 4;
      const energy = returning ? 0 : smooth((t-.3)/.3);
      const phase = (t-.4)*13;
      for (const leg of legs) {
        const stride = phase+leg.phase;
        const dx = 15*energy*Math.sin(stride), dy = -11*energy*Math.max(0, Math.cos(stride));
        for (const [node, commands] of leg.curves) node.setAttribute('d', bend(commands, leg.root, leg.cap, dx, dy));
        leg.silhouette.setAttribute('d', bend(leg.maskCurves, leg.root, leg.cap, dx, dy));
        for (const node of leg.hooves) node.setAttribute('transform', `translate(${dx} ${dy})`);
      }
      for (const node of tail) node.setAttribute('transform', `rotate(${5*energy*Math.sin(phase*.7)} ${tx} ${ty})`);
      const dx = returning ? 0 : -720*smooth((t-.45)/3.15);
      const dy = returning ? 0 : -4*energy*(.5+.5*Math.cos(phase*2));
      // The neck/front legs are already on the left and the tail on the right:
      // keep the original pose, rather than mirroring the animal tail-first.
      layer.setAttribute('transform', `translate(${dx} ${dy})`);
      // Once it has left the sheet, gently restore the completed paper model.
      layer.setAttribute('opacity', String(returning ? smooth((t-4)/.8) : 1));
      if (flight) {
        const flutter = returning ? 0 : smooth((t-.55)/.3);
        const flyX = returning ? 0 : -720*smooth((t-.95)/2.9);
        const flyY = returning ? 0 : flutter*(-9+8*Math.sin((t-.8)*5));
        const [ax, ay] = config.butterfly.anchor;
        const tilt = returning ? 0 : 3*flutter*Math.sin(t*6);
        flight.setAttribute('transform', `translate(${flyX} ${flyY}) rotate(${tilt} ${ax} ${ay})`);
        flight.setAttribute('opacity', String(returning ? smooth((t-4)/.8) : 1));
        for (const wing of wings) {
          const [x, y] = wing.hinge;
          const fold = 1-flutter*(.42-.38*Math.cos(t*21+wing.phase));
          const transform = `translate(${x} ${y}) rotate(${wing.angle}) scale(1 ${fold}) rotate(${-wing.angle}) translate(${-x} ${-y})`;
          for (const node of wing.nodes) node.setAttribute('transform', transform);
        }
      }
      if (t >= 4.8) { stop(); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playStripedFish(config) {
    const parts = name => [...svg.querySelectorAll(`[data-finish-part="${name}"]`)];
    const head = parts('head'), tail = parts('tail');
    // Older ZIPs contain single strokes; closed stripes pair their own outline
    // and pencil fill under one part name, even though they occupy different layers.
    const stripes = config.stripes ? config.stripes.map(parts) : parts('stripes').map(node => [node]);
    if (!head.length || !tail.length || stripes.length !== 13 || stripes.some(nodes => !nodes.length) || !config.tail?.every(Number.isFinite) || config.tail.length !== 2) return false;
    const original = [...head, ...tail, ...stripes.flat()].map(node => [node, node.getAttribute('transform')]);
    const layer = document.createElementNS(ns, 'g');
    layer.dataset.finale = 'striped-fish'; layer.setAttribute('aria-hidden', 'true');
    layer.setAttribute('pointer-events', 'none');
    const shape = (tag, attributes, parent) => {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
      parent.append(node); return node;
    };
    const scenery = shape('g', { 'data-finale-scenery': '', opacity: 0 }, layer);
    // These are the leaves the child drew. Bring their layer in front only
    // during the swim, then put it back at its exact original position.
    const leaves = (config.seaweed ?? []).map(({ part, root }) => ({ nodes: parts(part), root }));
    original.push(...leaves.flatMap(({ nodes }) => nodes.map(node => [node, node.getAttribute('transform')])));
    const foreground = config.seaweedForeground ? [...new Set(leaves.flatMap(({ nodes }) => nodes.map(node => node.closest('[data-layer="background"]'))).filter(Boolean))] : [];
    const positions = foreground.map(node => [node, node.parentNode, node.nextSibling]);
    for (const node of foreground) svg.append(node);
    const swimX = t => t < 1.2 ? 0 : t < 4.2 ? -650*smooth((t-1.2)/3) : 600*(1-smooth((t-4.2)/3));
    const bubbles = Array.from({ length: 6 }, (_, i) => {
      const delay = .5+i*.22;
      const circle = shape('circle', { 'data-finale-bubble': i, fill: '#d5f5f7', 'fill-opacity': .4,
        stroke: '#56b4c7', 'stroke-width': 1.3, opacity: 0 }, scenery);
      return { circle, delay, x: 73+swimX(delay), i };
    });
    svg.append(layer);
    cleanup = () => {
      for (const [node, transform] of original) {
        if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform);
      }
      layer.remove();
      for (const [node, parent, next] of positions) parent.insertBefore(node, next?.parentNode === parent ? next : null);
    };
    const [tx, ty] = config.tail;
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now;
      const t = elapsed/1000;
      const energy = smooth(t/.7)*(1-smooth((t-6.3)/.9));
      // Both sides of the wrap are entirely outside the 600-unit sheet.
      // The fish keeps facing its direction of travel, then settles at home.
      const dx = swimX(t);
      for (const node of head) node.setAttribute('transform', `translate(${dx} 0)`);
      stripes.forEach((nodes, i) => {
        const transform = `translate(${dx} ${5*energy*Math.sin(t*7-i*.48)})`;
        for (const node of nodes) node.setAttribute('transform', transform);
      });
      const angle = 9*energy*Math.sin(t*9);
      for (const node of tail) node.setAttribute('transform', `translate(${dx} 0) translate(${tx} ${ty}) rotate(${angle}) translate(${-tx} ${-ty})`);
      scenery.setAttribute('opacity', String(smooth((t-.2)/.6)*(1-smooth((t-5.1)/1))));
      leaves.forEach(({ nodes, root: [x, y] }, i) => {
        const transform = `rotate(${1.3*energy*Math.sin(t*2+i*.8)} ${x} ${y})`;
        for (const node of nodes) node.setAttribute('transform', transform);
      });
      for (const { circle, delay, x, i } of bubbles) {
        const u = (t-delay)/2.5, v = Math.max(0, Math.min(1, u));
        circle.setAttribute('cx', String(x+9*Math.sin(v*4+i)*v));
        circle.setAttribute('cy', String(148-(105+i*3)*v));
        circle.setAttribute('r', String((3+i%3)*(.8+.35*v)));
        circle.setAttribute('opacity', String(u < 0 || u > 1 ? 0 : smooth(u/.12)*(1-smooth((u-.75)/.25))));
      }
      if (t >= 7.2) { stop(); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return true;
  }
  function playShark(config) {
    const artwork = [...svg.children].filter(node => node.hasAttribute('data-layer') && node.dataset.layer !== 'background');
    const [x, y, width, height] = String(lesson.viewBox ?? '').split(/\s+/).map(Number);
    const eye = config.eye, root = config.tailRoot;
    if (!artwork.length || ![x, y, width, height, root, ...(eye?.centre ?? []), ...(eye?.radius ?? [])].every(Number.isFinite) ||
      eye?.centre?.length !== 2 || eye?.radius?.length !== 2 || width <= 0 || height <= 0 ||
      !artwork.some(node => node.querySelector(`[data-finish-part="${eye.part}"]`))) return false;
    const layer = document.createElementNS(ns, 'g');
    layer.dataset.finale = 'shark-swim'; layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const make = (tag, attrs, parent) => {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      parent.append(node); return node;
    };
    const prefix = `shark-${++sharkId}`, defs = make('defs', {}, layer);
    const source = make('g', { id: `${prefix}-art` }, defs);
    // Reuse the complete finished pencil drawing. Local IDs keep its colour
    // clips and the later fin's occlusion independent of the still original.
    for (const node of svg.children) if (artwork.includes(node) || node.matches('defs[data-occlusions]')) source.append(node.cloneNode(true));
    const localizeIds = (group, suffix) => {
      const ids = new Map([...group.querySelectorAll('[id]')].map(node => [node.id, `${prefix}-${suffix}-${node.id}`]));
      for (const node of group.querySelectorAll('*')) for (const attr of [...node.attributes]) {
        if (attr.name === 'id') node.setAttribute('id', ids.get(attr.value));
        else node.setAttribute(attr.name, attr.value.replace(/url\(#([^)]+)\)/g, (all, id) => ids.has(id) ? `url(#${ids.get(id)})` : all));
      }
    };
    localizeIds(source, 'drawing');
    const eyeNodes = [...source.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === eye.part);
    const [ex, ey] = eye.centre, [rx, ry] = eye.radius;
    const foreground = make('g', {}, source);
    const patchDefs = make('defs', {}, foreground);
    const fade = make('radialGradient', { id: `${prefix}-eye-fade` }, patchDefs);
    make('stop', { offset: '.76', 'stop-color': 'white' }, fade);
    make('stop', { offset: '1', 'stop-color': 'black' }, fade);
    const patchMask = make('mask', { id: `${prefix}-eye-patch`, maskUnits: 'userSpaceOnUse', x: ex-48, y: ey-48, width: 96, height: 96 }, patchDefs);
    make('ellipse', { cx: ex, cy: ey, rx: rx+13, ry: ry+13, fill: `url(#${prefix}-eye-fade)` }, patchMask);
    const patch = make('g', { mask: `url(#${prefix}-eye-patch)`, opacity: 0, 'data-shark-eye-patch': '' }, foreground);
    make('ellipse', { cx: ex, cy: ey, rx: rx+13, ry: ry+13, fill: '#fffefa' }, patch);
    const bodyColor = source.querySelector('[data-layer="colors"] [data-finish-part="body"]');
    if (bodyColor) {
      // Borrow a nearby, uninterrupted piece of the actual pencil texture,
      // so a blink never leaves a flat blue disk around the closed eye.
      const sample = bodyColor.cloneNode(true); localizeIds(sample, 'patch');
      sample.removeAttribute('data-finish-part'); sample.setAttribute('transform', 'translate(-111 -23)'); patch.append(sample);
    } else make('ellipse', { cx: ex, cy: ey, rx: rx+2, ry: ry+2, fill: config.color ?? '#34c6e8' }, patch);
    const eyeGroup = make('g', { 'data-shark-eye': '' }, foreground);
    make('ellipse', { cx: ex, cy: ey, rx, ry, fill: '#fffefa' }, eyeGroup);
    for (const node of eyeNodes) eyeGroup.append(node);
    const frontClip = make('clipPath', { id: `${prefix}-front`, clipPathUnits: 'userSpaceOnUse' }, defs);
    make('rect', { x: x-64, y: y-64, width: root-x+64, height: height+128 }, frontClip);
    const tailClip = make('clipPath', { id: `${prefix}-tail`, clipPathUnits: 'userSpaceOnUse' }, defs);
    make('rect', { x: root, y: y-64, width: x+width-root+64, height: height+128 }, tailClip);
    const scene = make('g', {}, layer);
    const swimmer = make('g', { 'data-shark-swimmer': '' }, scene);
    make('use', { href: `#${prefix}-art`, 'clip-path': `url(#${prefix}-front)` }, swimmer);
    const tail = make('g', { 'data-shark-tail': '' }, swimmer);
    make('use', { href: `#${prefix}-art`, 'clip-path': `url(#${prefix}-tail)` }, tail);
    // Wide preview boards can have space beside the fitted viewBox. Clear
    // that space too, so no tail remains visible at the physical SVG edge.
    const viewport = svg.getBoundingClientRect();
    const fitScale = Math.min(viewport.width/width, viewport.height/height);
    const sideMargin = fitScale > 0 ? Math.max(0, (viewport.width/fitScale-width)/2) : 0;
    const distance = width+Math.max(110, sideMargin+64);
    const travel = t => -distance*smooth((t-1.35)/3.2);
    const bubbles = Array.from({ length: 7 }, (_, i) => {
      const delay = .7+i*.26;
      const node = make('circle', { 'data-finale-bubble': i, fill: '#d5f5f7', 'fill-opacity': .35, stroke: '#34b8cc', 'stroke-width': 1.5, opacity: 0 }, scene);
      return { node, delay, i, startX: (config.mouth ?? [190, 325])[0]+travel(delay) };
    });
    const original = artwork.map(node => [node, node.getAttribute('visibility')]);
    for (const [node] of original) node.setAttribute('visibility', 'hidden');
    svg.append(layer);
    cleanup = () => {
      for (const [node, visibility] of original) {
        if (visibility === null) node.removeAttribute('visibility'); else node.setAttribute('visibility', visibility);
      }
      layer.remove();
    };
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now; const t = elapsed/1000;
      const returning = t >= 5.2, energy = returning ? 0 : smooth(t/.4);
      const dx = returning ? 0 : travel(t), dy = returning ? 0 : 3*energy*Math.sin(t*3.4);
      swimmer.setAttribute('transform', `translate(${dx} ${dy})`);
      swimmer.setAttribute('opacity', String(returning ? smooth((t-5.2)/.7) : 1));
      // An affine tail bend fixes every point of the shared vertical root.
      // Its pencil texture, outline and colour masks move together, with no gap.
      const sway = .075*energy*Math.sin(t*7), scale = 1-.08*energy*(.5+.5*Math.cos(t*7));
      tail.setAttribute('transform', `matrix(${scale} ${sway} 0 1 ${root*(1-scale)} ${-root*sway})`);
      const blink = returning ? 0 : Math.max(...[.45, 2.45].map(start => smooth((t-start)/.16)*(1-smooth((t-start-.23)/.22))));
      eyeGroup.setAttribute('transform', `translate(${ex} ${ey}) scale(1 ${1-.96*blink}) translate(${-ex} ${-ey})`);
      patch.setAttribute('opacity', String(smooth(blink/.12)));
      for (const { node, delay, i, startX } of bubbles) {
        const u = (t-delay)/2.3, v = Math.max(0, Math.min(1, u));
        node.setAttribute('cx', String(startX+12*Math.sin(v*4+i)*v));
        node.setAttribute('cy', String((config.mouth ?? [190, 325])[1]-(120+i*6)*v));
        node.setAttribute('r', String((4+i%3)*(.8+.3*v)));
        node.setAttribute('opacity', String(u < 0 || u > 1 ? 0 : smooth(u/.1)*(1-smooth((u-.72)/.28))));
      }
      if (t >= 6) { stop(); return; } frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playHelicopter(config) {
    const layers = [...svg.children].filter(node => ['colors','drawing','accents','labels'].includes(node.dataset.layer));
    const parts = [...svg.querySelectorAll('[data-finish-actor="rotor"],[data-finish-actor="hub"]')];
    if (!layers.length || !parts.some(node => node.dataset.finishActor === 'rotor')) return false;
    const positions = [...layers, ...parts].map(node => [node, node.parentNode, node.nextSibling]);
    const body = document.createElementNS(ns, 'g');
    body.dataset.finale = config.type;
    const rotor = document.createElementNS(ns, 'g');
    const hub = document.createElementNS(ns, 'g');
    for (const node of parts) {
      const target = node.dataset.finishActor === 'hub' ? hub : rotor;
      // Preserve the stroke style inherited from the original drawing layer.
      const wrapper = node.parentNode.cloneNode(false);
      wrapper.removeAttribute('data-layer');
      wrapper.removeAttribute('id');
      target.append(wrapper);
      wrapper.append(node);
    }
    body.append(...layers, rotor, hub);
    svg.append(body);
    cleanup = () => {
      for (const [node, parent, next] of positions.reverse()) parent.insertBefore(node, next);
      body.remove();
    };
    engineSound?.play();
    const box = svg.getBoundingClientRect();
    const extra = box.width ? Math.max(0, box.height * 1270 / box.width - 940) / 2 : 0;
    const start = performance.now();
    function tick(now) {
      const t = Math.max(0, (now - start) / 1000);
      if (t >= config.duration) { stop(); return; }
      const returning = t >= 5.85;
      const v = returning ? 0 : Math.max(0, t - .42);
      const angle = 2*Math.PI*1.22*(v < 1.6 ? v*v/3.2 : v-.8);
      const c = Math.cos(angle), s = Math.sin(angle);
      // Rotate in the rotor plane, then project back into the drawing.
      rotor.setAttribute('transform', `translate(633 356) matrix(${c} ${.265*s} ${-s/.265} ${c} 0 0) translate(-633 -356)`);
      const scale = returning ? 1 : 1 - .28*smooth(t/.73);
      const rise = returning ? 0 : 68*smooth((t-1.6)/1.15)
        + 7*Math.sin(5*(t-2.75))*smooth((t-2.75)/.36)
        + (1120+extra)*Math.max(0,(t-3.45)/2.25)**2;
      body.setAttribute('transform', `translate(633 ${600-rise}) scale(${scale}) translate(-633 -600)`);
      body.setAttribute('opacity', String(returning ? smooth((t-5.85)/.85) : 1));
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return true;
  }
  function playPlane(config) {
    const layers = [...svg.children].filter(node => ['colors','drawing','accents','labels'].includes(node.dataset.layer));
    const actors = [...svg.querySelectorAll('[data-finish-actor]')];
    const select = actor => actors.filter(node => node.dataset.finishActor === actor);
    const rotors = (config.rotors ?? []).map(rotor => ({ ...rotor, nodes: select(rotor.actor) }));
    const gears = (config.gears ?? []).map(gear => ({ ...gear, nodes: select(gear.actor) }));
    const clouds = (config.clouds ?? []).map(cloud => ({ ...cloud, nodes: select(cloud.actor) }));
    const bounds = String(lesson.viewBox ?? '').trim().split(/\s+/).map(Number);
    if (!layers.length || rotors.length !== 2 || gears.length !== 3 || !config.body ||
      rotors.some(rotor => !rotor.nodes.length || rotor.centre?.length !== 2 || !rotor.centre.every(Number.isFinite)) ||
      gears.some(gear => !gear.nodes.length || !Number.isFinite(gear.lift)) ||
      bounds.length !== 4 || !bounds.every(Number.isFinite) || bounds[2] <= 0 || bounds[3] <= 0) return false;
    const selected = new Set([...rotors,...gears,...clouds].flatMap(part => part.nodes));
    // Preserve document order across colours and outlines, including each
    // region's own clip definitions. Restore from the end on every exit path.
    const positions = actors.filter(node => selected.has(node)).map(node => [node,node.parentNode,node.nextSibling]);
    const layerPositions = layers.map(node => [node,node.parentNode,node.nextSibling]);
    const make = (tag, attrs, parent) => { const node = document.createElementNS(ns,tag); for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value); parent?.append(node); return node; };
    const layer = make('g', {'data-finale':'plane-takeoff','aria-hidden':'true','pointer-events':'none'});
    const defs = make('defs',{},layer), sky = make('g',{'data-plane-sky':''},layer), plane = make('g',{'data-plane-aircraft':''},layer);
    for (const [i,cloud] of clouds.entries()) {
      cloud.moving = make('g',{'data-plane-cloud':i},sky);
      for (const node of cloud.nodes) cloud.moving.append(node);
    }
    const undercarriage = make('g',{'data-plane-undercarriage':''},plane), art = make('g',{},plane);
    const [x,y,width,height] = bounds;
    const outside = `M${x-300} ${y-300}h${width+600}v${height+600}h${-width-600}Z `;
    const prefix = `plane-${++planeId}`;
    // Nested outside clips implement the union of body and engine masks;
    // overlapping shapes must not cancel each other through even-odd XOR.
    let clipped = undercarriage;
    for (const [i,d] of [config.body,...(config.engineMasks ?? [])].entries()) {
      const id = `${prefix}-cover-${i}`, clip = make('clipPath',{id,clipPathUnits:'userSpaceOnUse'},defs);
      make('path',{d:outside+d,'clip-rule':'evenodd','fill-rule':'evenodd'},clip);
      clipped = make('g',{'clip-path':`url(#${id})`},clipped);
    }
    for (const node of layers) art.append(node);
    for (const [i,gear] of gears.entries()) {
      gear.moving = make('g',{'data-plane-gear':i},clipped);
      for (const node of gear.nodes) gear.moving.append(node);
    }
    const rotorLayer = make('g',{},null); art.insertBefore(rotorLayer,art.querySelector('[data-layer=drawing]'));
    for (const [i,rotor] of rotors.entries()) {
      rotor.moving = make('g',{'data-plane-rotor':i},rotorLayer);
      for (const node of rotor.nodes) rotor.moving.append(node);
    }
    svg.append(layer);
    cleanup = () => {
      for (const [node,parent,next] of positions.slice().reverse()) parent.insertBefore(node,next?.parentNode === parent ? next : null);
      for (const [node,parent,next] of layerPositions.slice().reverse()) parent.insertBefore(node,next?.parentNode === parent ? next : null);
      layer.remove();
    };
    engineSound?.play();
    const viewport = svg.getBoundingClientRect(), fit = Math.min(viewport.width/width,viewport.height/height);
    const margin = fit > 0 ? Math.max(0,(viewport.width/fit-width)/2) : 0;
    const distance = width+2*margin+200, duration = config.duration ?? 6.8;
    const centre = config.centre ?? [x+width/2,y+height/2];
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64,now-last); last = now; const t=elapsed/1000;
      const returning = t >= 6, u = Math.max(0,Math.min(1,(t-1.85)/3.7));
      const travel = returning ? 0 : u*u;
      const rock = returning ? 0 : .65*Math.sin(t*2.8)*smooth(t/.4)*(1-smooth((t-1.7)/.6));
      const tilt = returning ? 0 : rock-7*smooth(u/.65), scale = returning ? 1 : 1-.14*smooth(u);
      const dx = distance*travel, dy = returning ? 0 : -distance*.38*travel-8*smooth((t-1.3)/.6);
      plane.setAttribute('transform',`translate(${dx} ${dy}) translate(${centre[0]} ${centre[1]}) rotate(${tilt}) scale(${scale}) translate(${-centre[0]} ${-centre[1]})`);
      plane.setAttribute('opacity',String(returning ? smooth((t-6)/.65) : 1));
      for (const cloud of clouds) {
        const drift = Number.isFinite(cloud.drift) ? cloud.drift : 50;
        cloud.moving.setAttribute('transform',`translate(${returning ? 0 : -drift*smooth(t/5.8)} 0)`);
        cloud.moving.setAttribute('opacity',String(returning ? smooth((t-6)/.65) : 1));
      }
      for (const gear of gears) gear.moving.setAttribute('transform',`translate(0 ${returning ? 0 : -gear.lift*smooth((t-1.1)/1.1)})`);
      const a=1.4, spin = returning ? 0 : t<a ? 300*a*((t/a)**3-.5*(t/a)**4) : 300*(t-a/2);
      for (const [i,rotor] of rotors.entries()) rotor.moving.setAttribute('transform',`rotate(${spin*(i ? 1.04 : 1)} ${rotor.centre[0]} ${rotor.centre[1]})`);
      if (t >= duration) { stop(); return; } frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);return true;
  }
  function playElephant(config) {
    const parts = name => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === name);
    const colors = svg.querySelector('[data-layer="colors"]');
    const headColor = [...(colors?.children ?? [])].find(node => node.dataset.finishPart === config.trunk?.headPart);
    const bodyColor = [...(colors?.children ?? [])].find(node => node.dataset.finishPart === config.trunk?.bodyPart);
    const trunk = (config.trunk?.parts ?? []).flatMap(parts), tail = (config.tail?.parts ?? []).flatMap(parts);
    const rays = parts(config.sun?.part);
    const bounds = String(lesson.viewBox ?? '').trim().split(/\s+/).map(Number);
    if (!headColor || !bodyColor || !trunk.length || !tail.length || !rays.length ||
      !Number.isFinite(config.trunk?.root) || !Number.isFinite(config.tail?.root) ||
      !config.trunk?.lowerShape || config.sun?.centre?.length !== 2 || !config.sun.centre.every(Number.isFinite) ||
      bounds.length !== 4 || !bounds.every(Number.isFinite) || bounds[2] <= 0 || bounds[3] <= 0) return false;
    const make = (tag, attrs, parent) => {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      parent?.append(node); return node;
    };
    const layer = make('g', { 'data-finale': 'elephant-play', 'aria-hidden': 'true', 'pointer-events': 'none' });
    const prefix = `elephant-${++elephantId}`, defs = make('defs', {}, layer);
    const [x, y, width, height] = bounds;
    const copy = (nodes, id) => {
      const group = make('g', { id, fill: 'none', stroke: '#26352d', 'stroke-width': 3.5,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, defs);
      for (const node of nodes) group.append(node.cloneNode(true));
      const ids = new Map([...group.querySelectorAll('[id]')].map(node => [node.id, `${id}-${node.id}`]));
      for (const node of group.querySelectorAll('*')) {
        node.removeAttribute('data-finish-part'); node.removeAttribute('data-finish-actor');
        for (const attr of [...node.attributes]) {
          if (attr.name === 'id') node.setAttribute('id', ids.get(attr.value));
          else node.setAttribute(attr.name, attr.value.replace(/url\(#([^)]+)\)/g, (all, key) => ids.has(key) ? `url(#${ids.get(key)})` : all));
        }
      }
      return group;
    };
    // Rebuild the small chest area hidden by the original trunk using the
    // drawing's actual grey pencil texture, sampled lower on the same body.
    copy([bodyColor], `${prefix}-body-texture`);
    const patchMask = make('mask', { id: `${prefix}-chest`, maskUnits: 'userSpaceOnUse', x: x-32, y: config.trunk.root, width: width+64, height: y+height-config.trunk.root+32 }, defs);
    // Cover the former outline's antialiasing margin as well as its fill.
    make('path', { d: config.trunk.lowerShape, fill: 'white', stroke: 'white', 'stroke-width': 12, 'stroke-linejoin': 'round' }, patchMask);
    const patch = make('g', { 'data-elephant-chest': '', mask: `url(#${prefix}-chest)` }, layer);
    make('rect', { x: x-32, y: config.trunk.root, width: width+64, height: y+height-config.trunk.root+32, fill: '#fffefa', stroke: 'none' }, patch);
    make('use', { href: `#${prefix}-body-texture`, transform: `translate(0 ${-(config.trunk.textureOffset ?? 95)})` }, patch);
    const rig = (nodes, name, axis, root) => {
      const id = `${prefix}-${name}`; copy(nodes, id);
      const stillId = `${id}-still`, moveId = `${id}-move`;
      const still = make('clipPath', { id: stillId, clipPathUnits: 'userSpaceOnUse' }, defs);
      const move = make('clipPath', { id: moveId, clipPathUnits: 'userSpaceOnUse' }, defs);
      // Both affine bends fix the whole seam, so the two sides meet exactly.
      if (axis === 'y') {
        make('rect', { x: x-64, y: y-64, width: width+128, height: root-y+64 }, still);
        make('rect', { x: x-64, y: root, width: width+128, height: y+height-root+64 }, move);
      } else {
        make('rect', { x: x-64, y: y-64, width: root-x+64, height: height+128 }, still);
        make('rect', { x: root, y: y-64, width: x+width-root+64, height: height+128 }, move);
      }
      make('use', { href: `#${id}`, 'clip-path': `url(#${stillId})` }, layer);
      const moving = make('g', { 'data-elephant-motion': name }, layer);
      make('use', { href: `#${id}`, 'clip-path': `url(#${moveId})` }, moving);
      return moving;
    };
    const trunkMotion = rig([headColor, ...trunk], 'trunk', 'y', config.trunk.root);
    // Pencil hatching remains on its original white paper, even over the
    // reconstructed chest. Otherwise two grey textures would darken it.
    trunkMotion.insertBefore(make('path', { d: config.trunk.lowerShape, fill: '#fffefa', stroke: 'none', 'data-elephant-trunk-paper': '' }), trunkMotion.firstChild);
    const tailMotion = rig(tail, 'tail', 'x', config.tail.root);
    const originals = [headColor, ...trunk, ...tail].map(node => [node, node.getAttribute('visibility')]);
    const transforms = rays.map(node => [node, node.getAttribute('transform')]);
    for (const [node] of originals) node.setAttribute('visibility', 'hidden');
    svg.insertBefore(layer, svg.querySelector('[data-layer="drawing"]'));
    cleanup = () => {
      for (const [node, value] of originals) { if (value === null) node.removeAttribute('visibility'); else node.setAttribute('visibility', value); }
      for (const [node, value] of transforms) { if (value === null) node.removeAttribute('transform'); else node.setAttribute('transform', value); }
      layer.remove();
    };
    let elapsed = 0, last = performance.now();
    const duration = config.duration ?? 6.4;
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now; const t = elapsed/1000;
      const envelope = smooth(t/.65)*(1-smooth((t-duration+.9)/.9));
      const sway = (config.trunk.amplitude ?? .3)*envelope*Math.sin(t*2.35);
      trunkMotion.setAttribute('transform', `matrix(1 0 ${sway} 1 ${-config.trunk.root*sway} 0)`);
      const wag = (config.tail.amplitude ?? .25)*envelope*Math.sin(t*5.2);
      tailMotion.setAttribute('transform', `matrix(1 ${wag} 0 1 0 ${-config.tail.root*wag})`);
      const [cx, cy] = config.sun.centre, angle = 360*smooth(t/duration);
      for (const node of rays) node.setAttribute('transform', `rotate(${angle} ${cx} ${cy})`);
      if (t >= duration) { stop(); return; } frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function playPerchedParrot(config) {
    const parts = name => [...svg.querySelectorAll('[data-finish-part]')].filter(node => node.dataset.finishPart === name);
    const feathers = (config.crest ?? []).map(part => ({ ...part, nodes: parts(part.part), axis: 'y' }));
    const tail = { ...config.tail, nodes: parts(config.tail?.part), axis: 'x' };
    const eye = config.eye, eyeNodes = parts(eye?.part);
    const bounds = String(lesson.viewBox ?? '').split(/\s+/).map(Number);
    if (feathers.length !== 2 || [...feathers, tail].some(part => !part.nodes.length || !Number.isFinite(part.root)) ||
      !eyeNodes.length || eye?.centre?.length !== 2 || eye?.radius?.length !== 2 ||
      ![...bounds, ...eye.centre, ...eye.radius].every(Number.isFinite) || bounds.length !== 4) return false;
    const layer = document.createElementNS(ns, 'g'); layer.dataset.finale = 'perched-parrot';
    layer.setAttribute('aria-hidden', 'true'); layer.setAttribute('pointer-events', 'none');
    const make = (tag, attrs, parent) => {
      const node = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      parent.append(node); return node;
    };
    const prefix = `parrot-${++parrotId}`, defs = make('defs', {}, layer);
    const [x, y, width, height] = bounds;
    const copy = (nodes, id, parent) => {
      const group = make('g', { id }, parent);
      for (const node of nodes) group.append(node.cloneNode(true));
      const ids = new Map([...group.querySelectorAll('[id]')].map(node => [node.id, `${id}-${node.id}`]));
      for (const node of group.querySelectorAll('*')) for (const attr of [...node.attributes]) {
        if (attr.name === 'id') node.setAttribute('id', ids.get(attr.value));
        else node.setAttribute(attr.name, attr.value.replace(/url\(#([^)]+)\)/g, (all, key) => ids.has(key) ? `url(#${ids.get(key)})` : all));
      }
      return group;
    };
    for (const [i, part] of [...feathers, tail].entries()) {
      const id = `${prefix}-part-${i}`;
      copy(part.nodes, id, defs);
      const stationary = make('clipPath', { id: `${id}-still`, clipPathUnits: 'userSpaceOnUse' }, defs);
      const moving = make('clipPath', { id: `${id}-moving`, clipPathUnits: 'userSpaceOnUse' }, defs);
      // The entire curved attachment stays stationary. Only the free end
      // stretches/lifts, and both sides of the clipping seam meet exactly.
      if (part.axis === 'y') {
        make('rect', { x: x-64, y: part.root, width: width+128, height: y+height-part.root+64 }, stationary);
        make('rect', { x: x-64, y: y-64, width: width+128, height: part.root-y+64 }, moving);
      } else {
        make('rect', { x: x-64, y: y-64, width: part.root-x+64, height: height+128 }, stationary);
        make('rect', { x: part.root, y: y-64, width: x+width-part.root+64, height: height+128 }, moving);
      }
      make('use', { href: `#${id}`, 'clip-path': `url(#${id}-still)` }, layer);
      part.moving = make('g', { 'data-parrot-motion': part.part }, layer);
      make('use', { href: `#${id}`, 'clip-path': `url(#${id}-moving)` }, part.moving);
    }
    const [ex, ey] = eye.centre, [rx, ry] = eye.radius;
    const fade = make('radialGradient', { id: `${prefix}-eye-fade` }, defs);
    make('stop', { offset: '.78', 'stop-color': 'white' }, fade); make('stop', { offset: '1', 'stop-color': 'black' }, fade);
    const mask = make('mask', { id: `${prefix}-eye-mask`, maskUnits: 'userSpaceOnUse', x: ex-rx-14, y: ey-ry-14, width: 2*rx+28, height: 2*ry+28 }, defs);
    make('ellipse', { cx: ex, cy: ey, rx: rx+13, ry: ry+13, fill: `url(#${prefix}-eye-fade)` }, mask);
    const patch = make('g', { mask: `url(#${prefix}-eye-mask)`, opacity: 0, 'data-parrot-eye-patch': '' }, layer);
    make('ellipse', { cx: ex, cy: ey, rx: rx+13, ry: ry+13, fill: '#fffefa' }, patch);
    const headColor = svg.querySelector(`[data-layer="colors"] [data-finish-part="${eye.headPart ?? 'head'}"]`);
    if (headColor && eye.textureOffset?.length === 2) {
      const sample = copy([headColor], `${prefix}-eye-texture`, patch);
      sample.setAttribute('transform', `translate(${eye.textureOffset.join(' ')})`);
    } else make('ellipse', { cx: ex, cy: ey, rx: rx+13, ry: ry+13, fill: eye.patchColor ?? '#0866d1' }, patch);
    const eyeGroup = make('g', { 'data-parrot-eye': '' }, layer);
    make('ellipse', { cx: ex, cy: ey, rx, ry, fill: '#fffefa' }, eyeGroup);
    copy(eyeNodes, `${prefix}-eye`, eyeGroup);
    const original = [...feathers.flatMap(part => part.nodes), ...tail.nodes, ...eyeNodes].map(node => [node, node.getAttribute('visibility')]);
    for (const [node] of original) node.setAttribute('visibility', 'hidden');
    svg.insertBefore(layer, svg.querySelector('[data-layer="drawing"]'));
    cleanup = () => {
      for (const [node, visibility] of original) {
        if (visibility === null) node.removeAttribute('visibility'); else node.setAttribute('visibility', visibility);
      }
      layer.remove();
    };
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now; const t = elapsed/1000;
      const crestLift = smooth((t-.6)/.65)*(1-smooth((t-1.6)/.75));
      for (const part of feathers) {
        const scale = 1+(part.lift ?? .22)*crestLift;
        part.moving.setAttribute('transform', `translate(0 ${part.root}) scale(1 ${scale}) translate(0 ${-part.root})`);
      }
      const tailLift = (tail.lift ?? .2)*smooth((t-1)/.7)*(1-smooth((t-2.1)/.85));
      tail.moving.setAttribute('transform', `matrix(1 ${-tailLift} 0 1 0 ${tail.root*tailLift})`);
      const blink = Math.max(...[.4, 3.05].map(start => smooth((t-start)/.16)*(1-smooth((t-start-.23)/.22))));
      eyeGroup.setAttribute('transform', `translate(${ex} ${ey}) scale(1 ${1-.96*blink}) translate(${-ex} ${-ey})`);
      patch.setAttribute('opacity', String(smooth(blink/.12)));
      if (t >= 4.1) { stop(); return; } frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick); return true;
  }
  function play() {
    stop();
    const config = lesson.finale;
    if (document.hidden) return false;
    const reducedMotion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (config?.type === 'car-drive') return playCar(config, reducedMotion);
    if (config?.type === 'cat') return playCat(config, reducedMotion);
    if (reducedMotion) return false;
    if (isTrain || series) {
      const scene = series ? series.scene(svg, lesson, options.temporary) : setupTrain(svg);
      if (!scene) return false;
      cleanup = scene.restore;
      engineSound.play();
      const start = performance.now();
      function tick(now) {
        const t = Math.max(0, (now-start)/1000);
        if (t >= config.duration) return stop();
        scene.draw(t);
        frame = requestAnimationFrame(tick);
      }
      tick(start);
      return true;
    }
    if (helicopter) return playHelicopter(config);
    if (config?.type === 'plane-takeoff') return playPlane(config);
    if (config?.type === 'elephant-play') return playElephant(config);
    if (config?.type === 'perched-parrot') return playPerchedParrot(config);
    if (config?.type === 'shark-swim') return playShark(config);
    if (config?.type === 'boy-smile') return playBoySmile(config);
    if (config?.type === 'resting-dog') return playRestingDog(config);
    if (config?.type === 'crocodile') return playCrocodile(config);
    if (config?.type === 'snowfall') return playSnowfall(config);
    if (config?.type === 'house-evening') return playHouse(config);
    if (config?.type === 'zebra-run') return playZebra(config);
    if (config?.type === 'striped-fish') return playStripedFish(config);
    if (config?.type !== 'fish') return false;
    const parts = name => [...svg.querySelectorAll(`[data-finish-part="${name}"]`)];
    const pupil = parts('pupil'), upper = parts('upper-lip'), lower = parts('lower-lip');
    if (!pupil.length || !upper.length || !lower.length) return false;
    const all = [...pupil, ...upper, ...lower];
    const original = all.map(node => [node, node.getAttribute('transform')]);
    const layer = document.createElementNS(ns, 'g');
    layer.dataset.finale = 'fish'; layer.setAttribute('aria-hidden', 'true');
    const mouth = document.createElementNS(ns, 'ellipse');
    const [mx, my] = config.mouth;
    mouth.setAttribute('cx', mx-14); mouth.setAttribute('cy', my);
    mouth.setAttribute('rx', '9'); mouth.setAttribute('ry', '0'); mouth.setAttribute('fill', '#26352d');
    const mouthLayer = document.createElementNS(ns, 'g'); mouthLayer.append(mouth);
    svg.insertBefore(mouthLayer, svg.firstChild);
    const bubbles = [0, .42, .86].map((delay, i) => {
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('fill', '#d5f5f7'); circle.setAttribute('fill-opacity', '.35');
      circle.setAttribute('stroke', '#34b8cc'); circle.setAttribute('stroke-width', '2.5');
      circle.setAttribute('opacity', '0'); circle.dataset.finaleBubble = String(i);
      layer.append(circle); return { circle, delay, i };
    });
    svg.append(layer);
    cleanup = () => {
      for (const [node, transform] of original) {
        if (transform === null) node.removeAttribute('transform'); else node.setAttribute('transform', transform);
      }
      layer.remove(); mouthLayer.remove();
    };
    const rotate = (nodes, angle) => nodes.forEach(node => node.setAttribute('transform', `translate(${mx} ${my}) rotate(${angle}) translate(${-mx} ${-my})`));
    let elapsed = 0, last = performance.now();
    function tick(now) {
      elapsed += Math.min(64, now-last); last = now;
      const t = elapsed/1000;
      const gaze = smooth((t-.15)/.65)*(1-smooth((t-3.5)/.7));
      for (const node of pupil) node.setAttribute('transform', `translate(${-6*gaze} ${-2*gaze})`);
      const opening = smooth((t-.95)/.45)*(1-smooth((t-3.35)/.65));
      rotate(upper, 15*opening); rotate(lower, -15*opening);
      mouth.setAttribute('ry', String(5*opening));
      for (const { circle, delay, i } of bubbles) {
        const u = (t-1.4-delay)/1.95;
        const v = Math.max(0, Math.min(1, u));
        circle.setAttribute('cx', String(mx-23-55*v+Math.sin(v*Math.PI*1.3+i)*9*v));
        circle.setAttribute('cy', String(my-3-(105+i*15)*v));
        circle.setAttribute('r', String((7+i*2)*(0.7+.4*v)));
        circle.setAttribute('opacity', String(u < 0 || u > 1 ? 0 : smooth(u/.13)*(1-smooth((u-.75)/.25))));
      }
      if (t >= 4.5) { stop(); return; }
      frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
    return true;
  }
  const onVisibility = () => { if (document.hidden) stop(); };
  document.addEventListener('visibilitychange', onVisibility);
  return { play: () => { const started = play(); if (started && frame !== null) reportPlaying(true); return started; }, stop, setSoundEnabled(value) { horn?.setEnabled(value); meow?.setEnabled(value); engineSound?.setEnabled(value); }, dispose() { stop(); horn?.dispose(); meow?.dispose(); engineSound?.dispose(); document.removeEventListener('visibilitychange', onVisibility); } };
}
