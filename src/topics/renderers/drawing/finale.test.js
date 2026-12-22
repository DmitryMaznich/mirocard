import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDrawingFinale } from './finale.js';

let svg, queue, now, controller;
function advance(ms) {
  const until = now+ms;
  while (now < until) {
    now += Math.min(16, until-now);
    const jobs = [...queue.values()]; queue.clear();
    jobs.forEach(callback => callback(now));
  }
}
beforeEach(() => {
  now = 0; queue = new Map(); let id = 0;
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  vi.stubGlobal('requestAnimationFrame', callback => { queue.set(++id, callback); return id; });
  vi.stubGlobal('cancelAnimationFrame', key => queue.delete(key));
  document.body.innerHTML = '<svg><g data-finish-part="pupil" transform="translate(1 2)"></g><path data-finish-part="upper-lip"/><g data-finish-part="lower-lip"></g></svg>';
  svg = document.querySelector('svg');
  controller = createDrawingFinale(svg, { finale: { type: 'fish', mouth: [488, 368] } });
});
afterEach(() => { controller.dispose(); vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('finale playback lifecycle', () => {
  it('reports the actual animation start and natural end', () => {
    controller.dispose(); const onPlayingChange = vi.fn();
    controller = createDrawingFinale(svg, { finale: { type: 'fish', mouth: [488, 368] } }, { onPlayingChange });
    expect(controller.play()).toBe(true); expect(onPlayingChange.mock.calls).toEqual([[true]]);
    advance(4300); expect(onPlayingChange.mock.calls).toEqual([[true]]);
    advance(300); expect(onPlayingChange.mock.calls).toEqual([[true], [false]]);
    controller.stop(); expect(onPlayingChange).toHaveBeenCalledTimes(2);
  });
  it('releases playback on cancellation, replay and disposal', () => {
    controller.dispose(); const changes = [];
    controller = createDrawingFinale(svg, { finale: { type: 'fish', mouth: [488, 368] } }, { onPlayingChange: value => changes.push(value) });
    controller.play(); advance(500); controller.play(); advance(500); controller.dispose();
    expect(changes).toEqual([true, false, true, false]); expect(queue.size).toBe(0);
  });
  it('does not wait when reduced motion skips the animation', () => {
    controller.dispose(); const onPlayingChange = vi.fn();
    controller = createDrawingFinale(svg, { finale: { type: 'fish', mouth: [488, 368] } }, { onPlayingChange });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(controller.play()).toBe(false); expect(onPlayingChange).not.toHaveBeenCalled();
  });
});

describe('shark swim finale', () => {
  let lesson;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<defs data-occlusions=""><clipPath id="belly-clip"><path d="M0 0H800V500H0Z"/></clipPath></defs><g data-layer="colors"><g data-finish-part="body"><defs><clipPath id="blue-clip"><path d="M100 150H700V400H100Z"/></clipPath></defs><path clip-path="url(#blue-clip)" d="M100 200L700 300"/></g><g data-finish-part="eye"><path d="M270 220L280 220"/></g></g><g data-layer="drawing"><path data-finish-part="belly" clip-path="url(#belly-clip)"/><path data-finish-part="eye" d="M250 220C250 190 300 190 300 220Z"/></g>';
    lesson = { viewBox: '65 95 690 360', finale: { type: 'shark-swim', eye: { part: 'eye', centre: [279, 222], radius: [27, 28] }, tailRoot: 625, mouth: [190, 325] } };
    controller = createDrawingFinale(svg, lesson);
  });
  it('blinks, keeps both tail roots attached and swims left without a reflection', () => {
    const original = svg.innerHTML;
    expect(controller.play()).toBe(true); advance(630);
    const eye = svg.querySelector('[data-shark-eye]');
    expect(Number(eye.getAttribute('transform').match(/scale\(1 ([^)]+)/)[1])).toBeLessThan(.12);
    advance(1600);
    expect(Number(svg.querySelector('[data-shark-swimmer]').getAttribute('transform').match(/translate\(([^ ]+)/)[1])).toBeLessThan(0);
    const [a, b, c, d, e, f] = svg.querySelector('[data-shark-tail]').getAttribute('transform').slice(7, -1).split(' ').map(Number);
    for (const y of [265, 308]) {
      expect(a*625+c*y+e).toBeCloseTo(625); expect(b*625+d*y+f).toBeCloseTo(y);
    }
    expect(a*d-b*c).toBeGreaterThan(0);
    expect([...svg.querySelectorAll('[data-finale-bubble]')].some(node => Number(node.getAttribute('opacity')) > .1)).toBe(true);
    // Every copied clip reference targets a copied definition, never the original.
    const source = svg.querySelector('[data-finale] defs > g');
    for (const node of source.querySelectorAll('[clip-path]')) {
      const id = node.getAttribute('clip-path').slice(5, -1);
      expect(source.querySelector(`[id="${id}"]`)).not.toBeNull();
      expect(id).toMatch(/^shark-/);
    }
    advance(2400);
    expect(Number(svg.querySelector('[data-shark-swimmer]').getAttribute('transform').match(/translate\(([^ ]+)/)[1])).toBeLessThan(-760);
    advance(1800); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('restores on stop, replay and hiding, and honours reduced motion', () => {
    const original = svg.innerHTML;
    controller.play(); advance(900); controller.play();
    expect(svg.querySelectorAll('[data-finale]')).toHaveLength(1);
    controller.stop(); expect(svg.innerHTML).toBe(original);
    controller.play(); advance(500); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange')); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(original);
  });
  it('leaves an incomplete drawing untouched', () => {
    for (const eye of svg.querySelectorAll('[data-finish-part="eye"]')) eye.remove();
    const original = svg.innerHTML;
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('leaves the child-drawn seabed visible and stationary throughout the swim', () => {
    const seabed = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    seabed.dataset.layer = 'background';
    seabed.innerHTML = '<g data-layer="background-colors"><path data-finish-part="seabed-sand" fill="yellow"/></g><g data-layer="background-drawing"><path data-finish-part="seabed-leaves" d="M10 40Q0 20 10 0Q20 20 10 40Z"/></g>';
    svg.prepend(seabed);
    const original = svg.innerHTML, scenery = seabed.outerHTML;
    controller.play(); advance(2300);
    expect(seabed.outerHTML).toBe(scenery);
    expect(svg.querySelector('[data-finale] [data-layer="background"]')).toBeNull();
    advance(2400); expect(seabed.outerHTML).toBe(scenery);
    advance(1800); expect(svg.innerHTML).toBe(original);
  });
});

describe('perched parrot finale', () => {
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="background"><path data-finish-part="branch" d="M100 900Q350 700 600 900"/></g><g data-layer="colors"><g data-finish-part="head"><path d="M200 450L350 600"/></g><g data-finish-part="eye"/><g data-finish-part="crest-tall"/><g data-finish-part="crest-small"/><g data-finish-part="tail"/></g><g data-layer="drawing"><path data-finish-part="eye" d="M235 496C235 440 313 440 313 496Z"/><path data-finish-part="crest-tall" d="M330 422Q350 390 360 332Q420 360 374 440"/><path data-finish-part="crest-small" d="M374 440Q420 420 431 388Q470 440 400 485"/><path data-finish-part="tail" d="M543 725Q700 760 597 785Q640 870 512 772"/></g>';
    controller = createDrawingFinale(svg, { viewBox: '65 300 635 695', finale: {
      type: 'perched-parrot', eye: { part: 'eye', centre: [274, 496], radius: [39, 41], textureOffset: [-46, -94] },
      crest: [{ part: 'crest-tall', root: 422 }, { part: 'crest-small', root: 440 }], tail: { part: 'tail', root: 543 },
    } });
  });
  it('blinks, raises the free ends with fixed attachment seams and restores the exact drawing', () => {
    const original = svg.innerHTML, branch = svg.querySelector('[data-layer="background"]').outerHTML;
    expect(controller.play()).toBe(true); advance(580);
    expect(Number(svg.querySelector('[data-parrot-eye]').getAttribute('transform').match(/scale\(1 ([^)]+)/)[1])).toBeLessThan(.08);
    advance(870);
    for (const part of ['crest-tall', 'crest-small']) {
      const transform = svg.querySelector(`[data-parrot-motion="${part}"]`).getAttribute('transform');
      expect(Number(transform.match(/scale\(1 ([^)]+)/)[1])).toBeGreaterThan(1.2);
      const roots = [...transform.matchAll(/translate\(0 ([^)]+)/g)].map(match => Number(match[1]));
      expect(roots[0]).toBe(-roots[1]);
    }
    const [, b, , , , f] = svg.querySelector('[data-parrot-motion="tail"]').getAttribute('transform').slice(7, -1).split(' ').map(Number);
    expect(b).toBeLessThan(-.1); expect(543*b+f).toBeCloseTo(0);
    expect(svg.querySelector('[data-layer="background"]').outerHTML).toBe(branch);
    advance(1650);
    expect(svg.querySelector('[data-parrot-motion="tail"]').getAttribute('transform')).toBe('matrix(1 0 0 1 0 0)');
    advance(1300); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('cancels without overlap on replay, stopping and hiding; honours reduced motion', () => {
    const original = svg.innerHTML;
    controller.play(); advance(900); controller.play(); expect(svg.querySelectorAll('[data-finale]')).toHaveLength(1);
    controller.stop(); expect(svg.innerHTML).toBe(original);
    controller.play(); advance(700); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange')); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(original);
  });
  it('leaves an incomplete parrot untouched', () => {
    for (const node of svg.querySelectorAll('[data-finish-part="tail"]')) node.remove();
    const original = svg.innerHTML;
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
});

describe('house evening finale', () => {
  let lesson;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="background-drawing"><path data-finish-part="smoke" d="M100 50C90 30 80 30 70 50" style="stroke:#777b7c;stroke-width:3.5"/></g><g data-layer="colors"><g data-finish-part="window-side"><path d="M10 10L20 20" style="fill:none;stroke:#34c6e8;stroke-opacity:.56"/></g><g data-finish-part="window-attic"><path d="M30 10L40 20" style="stroke:#34c6e8"/></g></g><g data-layer="drawing"><path data-finish-part="window-side" d="M10 10L20 10L20 20Z"/></g>';
    lesson = { finale: { type: 'house-evening', smoke: { part: 'smoke', origin: [100, 50] }, windows: ['window-side', 'window-attic'] } };
    controller = createDrawingFinale(svg, lesson);
  });
  it('winds the real smoke out of its fixed chimney origin, warms the windows and restores the drawing', () => {
    const original = svg.innerHTML, outline = svg.querySelector('[data-layer="drawing"]').outerHTML;
    expect(controller.play()).toBe(true); advance(2000);
    const smoke = svg.querySelector('[data-finish-part="smoke"]');
    const first = smoke.getAttribute('d');
    expect(first).toMatch(/^M 100 50 C /);
    expect(smoke.getAttribute('transform')).toBeNull(); expect(smoke.getAttribute('opacity')).toBeNull();
    expect(svg.querySelectorAll('[data-house-smoke]')).toHaveLength(0);
    advance(500);
    expect(smoke.getAttribute('d')).not.toBe(first); expect(smoke.getAttribute('d')).toMatch(/^M 100 50 C /);
    for (const path of svg.querySelectorAll('[data-layer="colors"] path')) expect(path.style.stroke).toBe('rgb(255, 198, 85)');
    expect(svg.querySelector('[data-layer="drawing"]').outerHTML).toBe(outline);
    advance(5000); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('sways the whole trees from their roots and drifts a cloud without requiring window lights', () => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="background"><g data-layer="background-drawing"/></g><g data-layer="colors"><g data-finish-part="pine"><path d="M10 10L20 30Z"/></g><g data-finish-part="cloud"><path d="M40 10L60 10Z"/></g></g><g data-layer="drawing"><path data-finish-part="smoke" d="M100 50L90 10"/><path data-finish-part="pine" d="M10 10L20 30Z"/><path data-finish-part="cloud" d="M40 10L60 10Z"/></g>';
    lesson.finale.windows = [];
    lesson.finale.smoke.helix = { angle: 75 };
    lesson.finale.trees = [{part:'pine', root:30, silhouette:'M10 10L20 30Z'}];
    lesson.finale.cloud = {part:'cloud', distance:-65};
    lesson.finale.backdrop = [{d:'M10 10L20 30Z',clip:'M0 0H30V40H0Z'}];
    controller = createDrawingFinale(svg, lesson);
    const original = svg.innerHTML;
    expect(controller.play()).toBe(true); advance(1800);
    const trees = [...svg.querySelectorAll('[data-finish-part="pine"]')];
    expect(trees[0].getAttribute('transform')).toBe(trees[1].getAttribute('transform'));
    const values = trees[0].getAttribute('transform').match(/[-\d.e]+/g).map(Number);
    expect(Math.abs(values[2])).toBeGreaterThan(.001);
    expect(values[2]*30+values[4]).toBeCloseTo(0,8);
    expect(svg.querySelector('[data-house-tree-paper] path').getAttribute('transform')).toBe(trees[0].getAttribute('transform'));
    const clouds = [...svg.querySelectorAll('[data-finish-part="cloud"]')];
    expect(clouds[0].getAttribute('transform')).toBe(clouds[1].getAttribute('transform'));
    expect(clouds[0].getAttribute('transform')).toMatch(/^translate\(-/);
    expect(svg.querySelector('[data-finish-part="smoke"]').getAttribute('d')).toMatch(/^M 100 50 C /);
    advance(5500); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('cancels light and smoke on replay, stopping and hiding; honours reduced motion', () => {
    const original = svg.innerHTML;
    controller.play(); advance(2000); controller.play(); expect(svg.querySelectorAll('[data-finale]')).toHaveLength(1);
    advance(1000); controller.stop(); expect(svg.innerHTML).toBe(original);
    controller.play(); advance(2000); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange')); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(original);
  });
  it('leaves incomplete drawings untouched', () => {
    svg.querySelector('[data-layer="colors"] [data-finish-part="window-attic"]').remove();
    const original = svg.innerHTML;
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
});

describe('snowfall finale', () => {
  let lesson;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="background-drawing"><path data-finish-part="snowflake-1" d="M10 20L30 20" style="stroke:rgb(52, 198, 232)"/><path data-finish-part="snowflake-1" d="M15 11L25 29"/><path data-finish-part="snowflake-1" d="M15 29L25 11"/></g><path data-finish-part="snowman" d="M100 100L200 200"/>';
    lesson = { viewBox: '0 0 800 500', finale: { type: 'snowfall', part: 'snowflake-1', centre: [20, 20] } };
    controller = createDrawingFinale(svg, lesson);
  });
  it('uses the drawn three-line flakes, falls downward once and restores the exact drawing', () => {
    const original = svg.innerHTML;
    expect(svg.querySelector('[data-finale]')).toBeNull(); expect(controller.play()).toBe(true);
    const flakes = svg.querySelectorAll('[data-falling-snowflake]'); expect(flakes).toHaveLength(20);
    for (const flake of flakes) expect(flake.querySelectorAll('path')).toHaveLength(3);
    expect(flakes[0].querySelector('path').style.stroke).toBe('rgb(52, 198, 232)');
    advance(1300);
    const firstY = Number(flakes[0].getAttribute('transform').match(/translate\([^ ]+ ([^)]+)/)[1]);
    expect(firstY).toBeGreaterThan(0); expect(Number(flakes[0].getAttribute('opacity'))).toBeGreaterThan(0);
    advance(1200);
    const secondY = Number(flakes[0].getAttribute('transform').match(/translate\([^ ]+ ([^)]+)/)[1]);
    expect(secondY).toBeGreaterThan(firstY);
    expect(svg.querySelectorAll('[data-finish-part="snowflake-1"]')).toHaveLength(3);
    advance(4400); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('replays without overlap and cancels immediately on stopping or hiding', () => {
    const original = svg.innerHTML;
    controller.play(); advance(1000); controller.play();
    expect(svg.querySelectorAll('[data-finale]')).toHaveLength(1);
    controller.stop(); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
    controller.play(); advance(700); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0); expect(controller.play()).toBe(false);
  });
  it('keeps reduced-motion and incomplete lessons still', () => {
    const original = svg.innerHTML;
    vi.stubGlobal('matchMedia', () => ({ matches: true })); expect(controller.play()).toBe(false);
    expect(svg.innerHTML).toBe(original);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    svg.querySelector('path').remove(); const incomplete = svg.innerHTML;
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(incomplete); expect(queue.size).toBe(0);
  });
  it('moves the actual drawn flakes and squashes eye outlines and fills together for a blink', () => {
    controller.dispose();
    svg.insertAdjacentHTML('beforeend', '<g data-layer="colors"><g data-finish-part="eye-left"><path d="M100 90L104 90"/></g><g data-finish-part="eye-right"><path d="M120 90L124 90"/></g></g><g data-layer="drawing"><path data-finish-part="eye-left" d="M100 86Q108 90 100 94Q92 90 100 86Z"/><path data-finish-part="eye-right" d="M120 86Q128 90 120 94Q112 90 120 86Z"/></g>');
    lesson.finale.drawnFlakes = [{ part: 'snowflake-1', centre: [20, 20] }];
    lesson.finale.eyes = [{ part: 'eye-left', centre: [100, 90] }, { part: 'eye-right', centre: [120, 90] }];
    controller = createDrawingFinale(svg, lesson);
    const original = svg.innerHTML, actualFlake = svg.querySelector('path[data-finish-part="snowflake-1"]');
    controller.play(); advance(800);
    const moving = svg.querySelector('[data-drawn-snowflake="snowflake-1"]');
    expect(moving.contains(actualFlake)).toBe(true);
    expect(svg.querySelector('[data-layer="background-drawing"]').children).toHaveLength(0);
    expect(Number(moving.getAttribute('transform').match(/translate\([^ ]+ ([^)]+)/)[1])).toBeGreaterThan(0);
    for (const part of ['eye-left', 'eye-right']) {
      const pair = [...svg.querySelectorAll(`[data-finish-part="${part}"]`)];
      expect(pair).toHaveLength(2); expect(pair[0].getAttribute('transform')).toBe(pair[1].getAttribute('transform'));
      expect(Number(pair[0].getAttribute('transform').match(/scale\([^ ]+ ([^)]+)/)[1])).toBeLessThan(.15);
    }
    advance(500);
    expect(svg.querySelector('[data-finish-part="eye-left"]').getAttribute('transform')).toContain('scale(1 1)');
    advance(5600);
    expect(svg.innerHTML).toBe(original); expect(svg.querySelector('path[data-finish-part="snowflake-1"]')).toBe(actualFlake);
    expect(queue.size).toBe(0);
    controller.play(); advance(800); controller.stop(); expect(svg.innerHTML).toBe(original);
    controller.play(); advance(800); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange')); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
});

describe('car departure finale', () => {
  let horn;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<path data-finish-part="sun"/><g data-layer="drawing">'+
      ['body', 'wheel-1', 'hub-1', 'wheel-2', 'hub-2'].map(part => `<path data-finish-actor="car" data-finish-part="${part}"/>`).join('')+'</g><path data-finish-part="road"/>';
    horn = { play: vi.fn(), stop: vi.fn(), dispose: vi.fn(), setEnabled: vi.fn() };
    controller = createDrawingFinale(svg, { finale: { type: 'car-drive', track: [[235, 393], [575, 400], [1200, 340]],
      wheels: [{ rim: 'wheel-1', hub: 'hub-1', centre: [235, 393], radius: 29 }, { rim: 'wheel-2', hub: 'hub-2', centre: [575, 400], radius: 29 }] } }, { horn });
  });
  it('honks before moving right, turns both wheels and restores every original node', () => {
    const original = svg.innerHTML;
    expect(controller.play()).toBe(true); expect(horn.play).toHaveBeenCalledTimes(1);
    advance(400);
    const layer = svg.querySelector('[data-finale="car-drive"]');
    expect(layer.getAttribute('transform')).toContain('translate(0 0)');
    advance(1600);
    expect(Number(layer.getAttribute('transform').match(/translate\(([-\d.]+)/)[1])).toBeGreaterThan(0);
    expect(layer.contains(svg.querySelector('[data-finish-part="road"]'))).toBe(false);
    expect(layer.contains(svg.querySelector('[data-finish-part="sun"]'))).toBe(false);
    for (const number of [1, 2]) {
      const wheel = svg.querySelector(`[data-finish-part="wheel-${number}"]`);
      expect(wheel.getAttribute('transform')).toBe(svg.querySelector(`[data-finish-part="hub-${number}"]`).getAttribute('transform'));
      expect(wheel.getAttribute('transform')).toBe(svg.querySelector(`[data-car-spokes="wheel-${number}"]`).getAttribute('transform'));
    }
    advance(3400); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('cancels sound and motion on hiding, and honours reduced motion and mute', () => {
    const original = svg.innerHTML;
    controller.setSoundEnabled(false); expect(horn.setEnabled).toHaveBeenCalledWith(false);
    controller.play(); advance(1400);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(svg.innerHTML).toBe(original); expect(horn.stop).toHaveBeenCalled(); expect(queue.size).toBe(0);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    const count = horn.play.mock.calls.length;
    expect(controller.play()).toBe(false); expect(horn.play).toHaveBeenCalledTimes(count+1);
    expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('flashes twice before the delayed horn and drive, keeps the tire joints and ground still', () => {
    controller.dispose();
    controller = createDrawingFinale(svg, { viewBox: '0 520 705 455', finale: {
      type: 'car-drive', track: [[0, 854], [2000, 854]], hornDelay: .85, driveStart: 1.5, returnAt: 5.1, duration: 5.9, fitExit: true,
      lights: [{ d: 'M650 770H665V795H650Z' }], honkOrigin: [672, 782],
      ground: { d: 'M20 925H680V960H20Z', cutouts: ['M100 900H200V940H100Z'], fill: '#fdf9d5' },
      wheels: [{ rim: 'wheel-1', hub: 'hub-1', centre: [185, 854], radius: 67, spinHubOnly: true },
        { rim: 'wheel-2', hub: 'hub-2', centre: [501, 854], radius: 63, spinHubOnly: true }],
    } }, { horn });
    const original = svg.innerHTML, road = svg.querySelector('[data-finish-part="road"]').outerHTML;
    controller.play(); expect(horn.play).toHaveBeenCalledWith(.85);
    const lights = () => Number(svg.querySelector('[data-car-lights]').getAttribute('opacity'));
    advance(150); expect(lights()).toBeGreaterThan(.9);
    advance(210); expect(lights()).toBe(0);
    advance(200); expect(lights()).toBeGreaterThan(.9);
    advance(210); expect(lights()).toBe(0);
    advance(400); expect(Number(svg.querySelector('[data-car-honk]').getAttribute('opacity'))).toBeGreaterThan(.9);
    expect(svg.querySelector('[data-finale]').getAttribute('transform')).toContain('translate(0 0)');
    advance(1000);
    expect(svg.querySelector('[data-finish-part="wheel-1"]').getAttribute('transform')).toBeNull();
    expect(svg.querySelector('[data-finish-part="hub-1"]').getAttribute('transform')).toMatch(/^rotate\(/);
    expect(svg.querySelector('[data-finish-part="road"]').outerHTML).toBe(road);
    expect(svg.querySelector('[data-car-ground-patch]').getAttribute('transform')).toBeNull();
    advance(4300); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
});

describe('drawing finale', () => {
  it('plays once and restores the original drawing without leaving animated nodes', () => {
    expect(controller.play()).toBe(true);
    advance(2400);
    expect(svg.querySelectorAll('[data-finale-bubble]')).toHaveLength(3);
    expect(svg.querySelector('[data-finish-part="pupil"]').getAttribute('transform')).not.toBe('translate(1 2)');
    expect(svg.querySelector('[data-finish-part="upper-lip"]').getAttribute('transform')).toContain('rotate(15)');
    advance(2200);
    expect(svg.querySelector('[data-finale]')).toBeNull();
    expect(svg.querySelector('[data-finish-part="pupil"]').getAttribute('transform')).toBe('translate(1 2)');
    expect(svg.querySelector('[data-finish-part="upper-lip"]').hasAttribute('transform')).toBe(false);
    expect(queue.size).toBe(0);
  });
  it('cancels immediately when leaving or hiding the page and can restart cleanly', () => {
    controller.play(); advance(2000); controller.stop();
    expect(queue.size).toBe(0); expect(svg.querySelector('[data-finale]')).toBeNull();
    controller.play(); advance(1500);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(queue.size).toBe(0); expect(svg.querySelector('[data-finale]')).toBeNull();
    expect(svg.querySelector('[data-finish-part="pupil"]').getAttribute('transform')).toBe('translate(1 2)');
  });
  it('honours reduced motion and leaves lessons without a finale untouched', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(controller.play()).toBe(false); expect(queue.size).toBe(0);
    const other = createDrawingFinale(svg, {});
    expect(other.play()).toBe(false); other.dispose();
    expect(svg.querySelector('[data-finale]')).toBeNull();
  });
});

describe('running zebra finale', () => {
  let runningLesson;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="colors"><g data-finish-actor="zebra" data-finish-part="body"><defs><clipPath id="zebra-test-clip"><path d="M0 0L100 0L100 100Z"/></clipPath></defs><path clip-path="url(#zebra-test-clip)"/></g></g>' +
      '<g data-layer="drawing"><path data-finish-actor="zebra" data-finish-part="body" d="M10 10L80 10L80 30Z" transform="translate(1 2)"/></g>' +
      '<g data-finish-part="butterfly"><path d="M90 5L95 10"/></g><g data-finish-part="grass"><path d="M0 100L100 100"/></g>';
    const legs = Array.from({ length: 4 }, (_, i) => ({ part: `leg-${i}`, hoof: `hoof-${i}`, root: 30, cap: 70,
      mask: 'M10 30L20 30L20 90L10 90Z', phase: i%2*Math.PI }));
    for (const leg of legs) {
      svg.querySelector('[data-layer=drawing]').insertAdjacentHTML('beforeend', `<path data-finish-actor="zebra" data-finish-part="${leg.part}" d="M10 30 C10 50 10 70 10 90 L20 90 C20 70 20 50 20 30"/><path data-finish-actor="zebra" data-finish-part="${leg.hoof}" d="M10 70L20 70"/>`);
      svg.querySelector('[data-layer=colors]').insertAdjacentHTML('beforeend', `<g data-finish-actor="zebra" data-finish-part="${leg.hoof}"><path d="M10 70L20 70L20 90L10 90Z"/></g>`);
    }
    runningLesson = { finale: { type: 'zebra-run', torso: 'M10 10L80 10L80 30Z', legs, tail: [80, 20] } };
    controller = createDrawingFinale(svg, runningLesson);
  });
  it('runs left without mirroring, keeps four joined hooves and restores the exact drawing', () => {
    const original = svg.innerHTML;
    const scenery = svg.querySelector('[data-finish-part=butterfly]');
    const sceneMarkup = scenery.outerHTML;
    expect(controller.play()).toBe(true); advance(1000);
    const layer = svg.querySelector('[data-finale="zebra-run"]');
    expect(layer.getAttribute('transform')).not.toContain('scale');
    expect(Number(layer.getAttribute('transform').match(/translate\(([-\d.]+)/)[1])).toBeLessThan(0);
    expect(svg.querySelector('[data-finish-part="leg-0"]').getAttribute('d')).not.toContain('C10 50 10 70 10 90');
    const hoof = [...svg.querySelectorAll('[data-finish-part="hoof-0"]')];
    expect(hoof[0].getAttribute('transform')).toBe(hoof[1].getAttribute('transform'));
    expect(scenery.outerHTML).toBe(sceneMarkup); expect(layer.contains(scenery)).toBe(false);
    expect(svg.querySelectorAll('#zebra-test-clip')).toHaveLength(1);
    advance(2700); expect(layer.getAttribute('transform')).toContain('translate(-720 ');
    advance(1200);
    expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
  it('restores paths, transforms and layer order on cancellation and hiding', () => {
    const original = svg.innerHTML;
    controller.play(); advance(1300); controller.stop(); expect(svg.innerHTML).toBe(original);
    controller.play(); advance(900);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
    expect(controller.play()).toBe(false);
  });
  it('skips reduced motion and incomplete leg sets without moving any drawing parts', () => {
    const original = svg.innerHTML;
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(original);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    svg.querySelectorAll('[data-finish-part="hoof-3"]').forEach(node => node.remove());
    const incomplete = svg.innerHTML;
    expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(incomplete); expect(queue.size).toBe(0);
  });
  it('lets the butterfly follow later with paired wing motion and restores both actors', () => {
    controller.dispose();
    svg.querySelector('[data-finish-part=butterfly]').dataset.finishActor = 'butterfly';
    for (const part of ['butterfly-upper', 'butterfly-lower']) {
      svg.querySelector('[data-layer=colors]').insertAdjacentHTML('beforeend', `<g data-finish-actor="butterfly" data-finish-part="${part}"><path d="M90 5L100 5L95 15Z"/></g>`);
      svg.querySelector('[data-layer=drawing]').insertAdjacentHTML('beforeend', `<path data-finish-actor="butterfly" data-finish-part="${part}" d="M90 5L100 5L95 15Z"/>`);
    }
    runningLesson.finale.butterfly = { anchor: [90, 5], wings: [
      { part: 'butterfly-upper', hinge: [90, 5], angle: 50, phase: 0 },
      { part: 'butterfly-lower', hinge: [95, 10], angle: 45, phase: .5 },
    ] };
    const original = svg.innerHTML;
    controller = createDrawingFinale(svg, runningLesson);
    expect(controller.play()).toBe(true); advance(800);
    const flight = svg.querySelector('[data-finale-follower=butterfly]');
    expect(flight.getAttribute('transform')).toContain('translate(0 ');
    advance(600);
    expect(Number(flight.getAttribute('transform').match(/translate\(([-\d.]+)/)[1])).toBeLessThan(0);
    const wings = [...flight.querySelectorAll('[data-finish-part=butterfly-upper]')];
    expect(wings[0].getAttribute('transform')).toBe(wings[1].getAttribute('transform'));
    expect(wings[0].getAttribute('transform')).toContain('scale(1 ');
    controller.stop(); expect(svg.innerHTML).toBe(original);
    controller.play(); advance(5000); expect(svg.innerHTML).toBe(original); expect(queue.size).toBe(0);
  });
});

describe('striped fish finale', () => {
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<path data-finish-part="head" transform="translate(1 2)"/><g data-finish-part="head"/><path data-finish-part="tail"/><g data-finish-part="tail"/>' +
      '<path data-finish-part="stripes"/>'.repeat(13);
    controller = createDrawingFinale(svg, { finale: { type: 'striped-fish', tail: [470, 150] } });
  });
  it('waves through separate stripes, swims left, returns and restores the drawing', () => {
    expect(controller.play()).toBe(true); advance(900);
    const stripes = [...svg.querySelectorAll('[data-finish-part="stripes"]')];
    expect(new Set(stripes.map(node => node.getAttribute('transform'))).size).toBe(13);
    const tails = [...svg.querySelectorAll('[data-finish-part="tail"]')];
    expect(tails[0].getAttribute('transform')).toBe(tails[1].getAttribute('transform'));
    advance(2900);
    const head = svg.querySelector('[data-finish-part="head"]');
    expect(Number(head.getAttribute('transform').match(/translate\(([-\d.]+)/)[1])).toBeLessThan(-600);
    advance(700);
    expect(Number(head.getAttribute('transform').match(/translate\(([-\d.]+)/)[1])).toBeGreaterThan(570);
    advance(2800);
    expect(head.getAttribute('transform')).toBe('translate(1 2)');
    expect(stripes.every(node => !node.hasAttribute('transform'))).toBe(true);
    expect(svg.querySelector('[data-finale]')).toBeNull(); expect(queue.size).toBe(0);
  });
  it('adds rising bubbles during the finale without generating extra plants', () => {
    expect(svg.querySelector('[data-finale-scenery]')).toBeNull();
    controller.play(); advance(1200);
    const layer = svg.querySelector('[data-finale]');
    expect(svg.lastElementChild).toBe(layer);
    expect(layer.getAttribute('pointer-events')).toBe('none');
    const leaves = [...layer.querySelectorAll('[data-finale-leaf]')];
    expect(leaves).toHaveLength(0);
    const bubble = layer.querySelector('[data-finale-bubble]');
    expect(layer.querySelectorAll('[data-finale-bubble]')).toHaveLength(6);
    expect(Number(bubble.getAttribute('opacity'))).toBeGreaterThan(0);
    const height = Number(bubble.getAttribute('cy'));
    advance(500); expect(Number(bubble.getAttribute('cy'))).toBeLessThan(height);
    advance(4600);
    expect(Number(layer.querySelector('[data-finale-scenery]').getAttribute('opacity'))).toBe(0);
    controller.stop();
    expect(svg.querySelector('[data-finale-leaf]')).toBeNull();
    expect(svg.querySelector('[data-finale-bubble]')).toBeNull();
  });
  it('moves the drawn leaves in front for the swim, then restores their layer and drawing', () => {
    controller.dispose();
    const names = ['seaweed-1', 'seaweed-2', 'seaweed-3'];
    svg.insertAdjacentHTML('afterbegin', `<g data-layer="background">${names.map(name => `<path data-finish-part="${name}"/><g data-finish-part="${name}"/>`).join('')}</g>`);
    const background = svg.firstElementChild, original = background.innerHTML;
    controller = createDrawingFinale(svg, { finale: { type: 'striped-fish', tail: [470, 150], seaweedForeground: true, seaweed: names.map(part => ({ part, root: [40, 252] })) } });
    expect(controller.play()).toBe(true); advance(1500);
    expect(svg.querySelector('[data-finale]').previousElementSibling).toBe(background);
    for (const name of names) {
      const pair = [...background.querySelectorAll(`[data-finish-part="${name}"]`)];
      expect(pair[0].getAttribute('transform')).toContain('rotate(');
      expect(pair[0].getAttribute('transform')).toBe(pair[1].getAttribute('transform'));
    }
    controller.stop(); expect(background.innerHTML).toBe(original);
    expect(svg.firstElementChild).toBe(background);
    expect(background.children).toHaveLength(6);
  });
  it('stops without changing layer order or leaving transformed parts', () => {
    const nodes = [...svg.children];
    controller.play(); advance(2500); controller.stop();
    expect([...svg.children]).toEqual(nodes);
    expect(nodes[0].getAttribute('transform')).toBe('translate(1 2)');
    expect(nodes.slice(1).every(node => !node.hasAttribute('transform'))).toBe(true);
    expect(queue.size).toBe(0);
    controller.play(); advance(1000); controller.dispose();
    expect(queue.size).toBe(0); expect(svg.querySelector('[data-finale]')).toBeNull();
  });
  it('requires the full fish and respects reduced motion and hidden pages', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    expect(controller.play()).toBe(false);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    controller.play(); advance(1000);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true);
    document.dispatchEvent(new Event('visibilitychange'));
    expect(queue.size).toBe(0); expect(controller.play()).toBe(false);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    svg.querySelector('[data-finish-part="stripes"]').remove();
    expect(controller.play()).toBe(false); expect(queue.size).toBe(0);
  });
  it('keeps each coloured stripe inside its own moving outline and restores both layers', () => {
    controller.dispose();
    svg.querySelectorAll('[data-finish-part="stripes"]').forEach(node => node.remove());
    const names = Array.from({ length: 13 }, (_, i) => `stripe-${i+1}`);
    svg.innerHTML += names.map(name => `<path data-finish-part="${name}"/><g data-finish-part="${name}" clip-path="url(#${name})"><defs><clipPath id="${name}"><path/></clipPath></defs><path/></g>`).join('');
    const nodes = [...svg.children];
    controller = createDrawingFinale(svg, { finale: { type: 'striped-fish', tail: [470, 150], stripes: names } });
    expect(controller.play()).toBe(true); advance(1800);
    for (const name of names) {
      const pair = [...svg.querySelectorAll(`[data-finish-part="${name}"]`)];
      expect(pair[0].getAttribute('transform')).toBe(pair[1].getAttribute('transform'));
      expect(pair[1].getAttribute('clip-path')).toBe(`url(#${name})`);
    }
    controller.stop();
    expect([...svg.children]).toEqual(nodes);
    expect(nodes.slice(1).every(node => !node.hasAttribute('transform'))).toBe(true);
  });
});

describe('cat completion', () => {
  let meow, lesson, before;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="colors"><g data-finish-part="tail"><path d="M10 100L20 20"/></g><g data-finish-part="eye-left"><path d="M30 30L35 35"/></g><g data-finish-part="eye-right"><path d="M50 30L55 35"/></g></g><g data-layer="drawing"><path data-finish-part="tail" d="M10 100L20 20"/><path data-finish-part="eye-left" d="M30 30L35 35"/><path data-finish-part="eye-right" d="M50 30L55 35"/><path data-finish-part="mouth" d="M30 60L40 60" transform="translate(0 1)"/></g>';
    before = svg.innerHTML;
    meow = { play: vi.fn(), stop: vi.fn(), setEnabled: vi.fn(), dispose: vi.fn() };
    lesson = { finale: { type: 'cat', tail: { part: 'tail', root: [10, 100] }, eyes: [{ part: 'eye-left', centre: [32, 32] }, { part: 'eye-right', centre: [52, 32] }], mouth: { part: 'mouth', centre: [35, 60] } } };
    controller = createDrawingFinale(svg, lesson, { meow });
  });
  it('meows once, blinks both real eyes, sways the complete tail and restores the exact drawing', () => {
    expect(controller.play()).toBe(true); expect(meow.play).toHaveBeenCalledOnce();
    advance(500);
    expect(Number(svg.querySelector('[data-cat-mouth]').getAttribute('ry'))).toBeGreaterThan(8);
    const tails = [...svg.querySelectorAll('[data-finish-part="tail"]')];
    expect(tails[0].getAttribute('transform')).toEqual(tails[1].getAttribute('transform'));
    expect(tails[0].getAttribute('transform')).not.toContain('matrix(1 0 0 ');
    advance(1200);
    const left = svg.querySelector('[data-layer="drawing"] [data-finish-part="eye-left"]');
    expect(left.getAttribute('transform')).toContain('scale(1 0.0');
    expect(svg.querySelector('[data-cat-eye-patches] path').getAttribute('opacity')).toBe('1');
    advance(3500); expect(svg.innerHTML).toBe(before); expect(queue.size).toBe(0);
  });
  it('restores on interruption and replay; mute, visibility and reduced motion are respected', () => {
    controller.play(); advance(900); controller.play(); expect(svg.querySelectorAll('[data-finale="cat"]')).toHaveLength(1);
    controller.setSoundEnabled(false); expect(meow.setEnabled).toHaveBeenCalledWith(false);
    controller.stop(); expect(svg.innerHTML).toBe(before);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(true); expect(controller.play()).toBe(false);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
    vi.stubGlobal('matchMedia', () => ({ matches: true })); expect(controller.play()).toBe(false);
    expect(svg.innerHTML).toBe(before);
  });
});

describe('crocodile completion', () => {
  let before;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="colors"><g data-finish-part="jaw"><path d="M10 50L80 50L80 75L10 75Z"/></g><g data-finish-part="eye-left"><path d="M30 30L35 35"/></g><g data-finish-part="eye-right"><path d="M50 30L55 35"/></g></g><g data-layer="drawing"><path data-finish-part="jaw" d="M10 50L80 50"/><path data-finish-part="teeth" d="M10 50L15 55L20 50"/><path data-finish-part="eye-left" d="M30 30L35 35"/><path data-finish-part="eye-right" d="M50 30L55 35"/></g>';
    before = svg.innerHTML;
    controller = createDrawingFinale(svg, { finale: { type: 'crocodile', jaw: { part: 'jaw', hinge: [80, 50], edge: [10, 50] }, eyes: [{ part: 'eye-left', centre: [32, 32] }, { part: 'eye-right', centre: [52, 32] }] } });
  });
  it('blinks the whole eyes, opens the lower jaw at a fixed hinge and keeps teeth still', () => {
    expect(controller.play()).toBe(true); advance(370);
    expect(svg.querySelector('[data-layer="drawing"] [data-finish-part="eye-left"]').getAttribute('transform')).toContain('scale(1 0.0');
    advance(1130);
    const jaws = [...svg.querySelectorAll('[data-finish-part="jaw"]')];
    expect(jaws[0].getAttribute('transform')).toBe('rotate(-12 80 50)');
    expect(jaws[1].getAttribute('transform')).toBe(jaws[0].getAttribute('transform'));
    expect(svg.querySelector('[data-crocodile-mouth]').getAttribute('d')).not.toBe('M80 50 L10 50 L10 50 Z');
    expect(svg.querySelector('[data-finish-part="teeth"]').hasAttribute('transform')).toBe(false);
    advance(4200); expect(svg.innerHTML).toBe(before); expect(queue.size).toBe(0);
  });
  it('restores everything on replay, interruption, visibility loss and reduced motion', () => {
    controller.play(); advance(1500); controller.play(); expect(svg.querySelectorAll('[data-finale="crocodile"]')).toHaveLength(1);
    advance(500); controller.stop(); expect(svg.innerHTML).toBe(before);
    controller.play(); advance(1500); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true); document.dispatchEvent(new Event('visibilitychange')); expect(svg.innerHTML).toBe(before);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); vi.stubGlobal('matchMedia', () => ({ matches: true })); expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(before);
  });
});

describe('resting puppy completion', () => {
  let before;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="background"><path d="M0 120L200 120"/></g><g data-layer="colors"><g data-finish-part="tail"><defs><clipPath id="dog-tail"><path d="M100 100 C120 60 125 15 120 10 L110 100Z"/></clipPath></defs><g clip-path="url(#dog-tail)"><path d="M112 45L120 45"/></g></g><g data-finish-part="eye-left"><path d="M30 30L35 35"/></g><g data-finish-part="eye-right"><path d="M50 30L55 35"/></g></g><g data-layer="drawing"><path data-finish-part="tail" d="M100 100 C120 60 125 15 120 10 L110 100Z"/><path data-finish-part="body" d="M50 100L100 100"/><path data-finish-part="eye-left" d="M30 30L35 35"/><path data-finish-part="eye-right" d="M50 30L55 35"/></g>';
    before = svg.innerHTML;
    controller = createDrawingFinale(svg, { finale: { type: 'resting-dog', tail: { part: 'tail', root: [105, 100], anchor: [100, 100], amplitude: 20 }, eyes: [{ part: 'eye-left', centre: [32, 32] }, { part: 'eye-right', centre: [52, 32] }] } });
  });
  it('bends the tip and its pencil/clip geometry while keeping the base, body and floor still', () => {
    expect(controller.play()).toBe(true); advance(900);
    const outline = svg.querySelector('[data-layer="drawing"] [data-finish-part="tail"]');
    expect(outline.getAttribute('d')).toMatch(/^M100 100 /);
    expect(outline.getAttribute('d')).not.toContain('120 10');
    expect(svg.querySelector('#dog-tail path').getAttribute('d')).toBe(outline.getAttribute('d'));
    expect(svg.querySelector('[data-layer="colors"] g[clip-path] path').getAttribute('d')).not.toBe('M112 45L120 45');
    expect(svg.querySelector('[data-finish-part="body"]').getAttribute('d')).toBe('M50 100L100 100');
    expect(svg.querySelector('[data-layer="background"] path').getAttribute('d')).toBe('M0 120L200 120');
    expect(svg.querySelector('[data-layer="drawing"] [data-finish-part="eye-left"]').getAttribute('transform')).toContain('scale(1 0.0');
    advance(4500); expect(svg.innerHTML).toBe(before); expect(queue.size).toBe(0);
  });
  it('restores all path strings on interruption/replay and honours reduced motion', () => {
    controller.play(); advance(700); controller.play(); expect(svg.querySelectorAll('[data-finale="resting-dog"]')).toHaveLength(1);
    advance(800); controller.stop(); expect(svg.innerHTML).toBe(before);
    controller.play(); advance(700); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true); document.dispatchEvent(new Event('visibilitychange')); expect(svg.innerHTML).toBe(before);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); vi.stubGlobal('matchMedia', () => ({ matches: true })); expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(before);
  });
});

describe('boy blinking and smile', () => {
  let before;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="colors"><g data-finish-part="eye-left"><path d="M20 30L30 30L30 40Z"/></g><g data-finish-part="eye-right"><path d="M50 30L60 30L60 40Z"/></g><g data-finish-part="skin-face" opacity=".25"><path d="M0 0L90 90Z"/></g></g><g data-layer="drawing"><path data-finish-part="eye-left" d="M20 30L30 30L30 40Z"/><path data-finish-part="eye-right" d="M50 30L60 30L60 40Z"/><path data-finish-part="mouth" d="M30 60Q45 65 60 60" transform="translate(0 1)"/><path data-finish-part="mouth" d="M35 62Q45 75 60 60"/></g>';
    before = svg.innerHTML;
    controller = createDrawingFinale(svg, { finale: { type: 'boy-smile', eyes: [{ part: 'eye-left', centre: [25, 35] }, { part: 'eye-right', centre: [55, 35] }], mouth: { part: 'mouth', centre: [45, 65], mask: 'M35 62Q45 65 60 60Q45 75 35 62Z' }, skin: { patchColor: '#f9e1ea' } } });
  });
  it('blinks outline and pencil fill together, widens both smile curves and keeps their white interior aligned', () => {
    expect(controller.play()).toBe(true); advance(740);
    const eyes = [...svg.querySelectorAll('[data-layer="drawing"] [data-finish-part^="eye-"]')];
    expect(eyes.every(node => node.getAttribute('transform').includes('scale(1 0.0'))).toBe(true);
    expect(svg.querySelector('[data-boy-skin-patch="eye-left"]').getAttribute('opacity')).toBe('1');
    expect(svg.querySelectorAll('[data-boy-eyes-foreground] > g')).toHaveLength(2);
    advance(1500);
    const mouths = [...svg.querySelectorAll('[data-layer="drawing"] [data-finish-part="mouth"]')];
    expect(mouths[0].getAttribute('transform')).toContain('scale(1.28 1)');
    expect(mouths[1].getAttribute('transform')).toBe(mouths[0].getAttribute('transform'));
    expect(svg.querySelector('[data-boy-smile-fill] path').getAttribute('transform')).toBe(mouths[0].getAttribute('transform'));
    advance(4000); expect(svg.innerHTML).toBe(before); expect(queue.size).toBe(0);
  });
  it('restores layer order and original transforms on replay, interruption or hiding; respects reduced motion', () => {
    controller.play(); advance(2200); controller.play(); expect(svg.querySelectorAll('[data-finale="boy-smile"]')).toHaveLength(1);
    expect(svg.querySelectorAll('[data-boy-eyes-foreground] > g')).toHaveLength(2);
    controller.stop(); expect(svg.innerHTML).toBe(before);
    controller.play(); advance(2200); vi.spyOn(document, 'hidden', 'get').mockReturnValue(true); document.dispatchEvent(new Event('visibilitychange')); expect(svg.innerHTML).toBe(before);
    vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); vi.stubGlobal('matchMedia', () => ({ matches: true })); expect(controller.play()).toBe(false); expect(svg.innerHTML).toBe(before);
  });
});

describe('elephant finale', () => {
  let original, lesson;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="colors"><g data-finish-part="head"><defs><clipPath id="elephant-head-clip"><path d="M0 0H120V120H0Z"/></clipPath></defs><path clip-path="url(#elephant-head-clip)" d="M0 0H120V120H0Z" style="stroke:#777b7c"/></g><g data-finish-part="body"><path d="M0 0H120V120H0Z" style="stroke:#777b7c"/></g><g data-finish-part="tail"><path d="M90 50L120 30"/></g><g data-finish-part="tail-tuft"><path d="M120 30L130 20"/></g><g data-finish-part="rays"><path d="M150 0L150 10"/></g></g><g data-layer="drawing"><path data-finish-part="trunk" d="M40 40L50 90"/><path data-finish-part="nostril" d="M50 80L55 80"/><path data-finish-part="wrinkles" d="M40 60L50 60"/><path data-finish-part="tail" d="M90 50L120 30"/><path data-finish-part="tail-tuft" d="M120 30L130 20"/><path data-finish-part="rays" d="M150 0L150 10"/><path data-finish-part="sun-face" d="M140 25Q150 35 160 25"/></g>';
    lesson = { viewBox:'0 0 200 160', finale:{type:'elephant-play', duration:6.4, trunk:{headPart:'head',bodyPart:'body',parts:['trunk','nostril','wrinkles'],root:40,lowerShape:'M40 40L50 90L60 90L60 40Z'},tail:{parts:['tail','tail-tuft'],root:90},sun:{part:'rays',centre:[150,25]}}};
    original=svg.innerHTML;controller=createDrawingFinale(svg,lesson);
  });
  it('bends attached trunk and tail, moves colour and ink together, spins rays and restores the exact drawing', () => {
    expect(controller.play()).toBe(true);advance(800);
    const trunk=svg.querySelector('[data-elephant-motion="trunk"]'), tail=svg.querySelector('[data-elephant-motion="tail"]');
    const matrix=node=>node.getAttribute('transform').match(/[-\d.e]+/g).map(Number);
    const tr=matrix(trunk),ta=matrix(tail);
    expect(Math.abs(tr[2])).toBeGreaterThan(.1);expect(tr[2]*40+tr[4]).toBeCloseTo(0,8);
    expect(Math.abs(ta[1])).toBeGreaterThan(.1);expect(ta[1]*90+ta[5]).toBeCloseTo(0,8);
    expect(trunk.querySelector('[data-elephant-trunk-paper]')).not.toBeNull();expect(svg.querySelector('[data-elephant-chest]')).not.toBeNull();
    expect(svg.querySelector('[data-finish-part="trunk"]').getAttribute('visibility')).toBe('hidden');
    const rays=[...svg.querySelectorAll('[data-finish-part="rays"]')];expect(rays[0].getAttribute('transform')).toBe(rays[1].getAttribute('transform'));
    expect(rays[0].getAttribute('transform')).toMatch(/^rotate\(/);expect(svg.querySelector('[data-finish-part="sun-face"]').getAttribute('transform')).toBeNull();
    const clipIds=[...svg.querySelectorAll('[data-finale] clipPath')].map(n=>n.id);expect(new Set(clipIds).size).toBe(clipIds.length);
    advance(1300);expect(Math.sign(matrix(trunk)[2])).not.toBe(Math.sign(tr[2]));
    advance(5000);expect(svg.innerHTML).toBe(original);expect(queue.size).toBe(0);
  });
  it('cleans up on replay, cancellation and hiding and honours reduced motion', () => {
    controller.play();advance(1200);controller.play();expect(svg.querySelectorAll('[data-finale="elephant-play"]')).toHaveLength(1);
    controller.stop();expect(svg.innerHTML).toBe(original);
    controller.play();advance(1000);vi.spyOn(document,'hidden','get').mockReturnValue(true);document.dispatchEvent(new Event('visibilitychange'));expect(svg.innerHTML).toBe(original);
    vi.spyOn(document,'hidden','get').mockReturnValue(false);vi.stubGlobal('matchMedia',()=>({matches:true}));expect(controller.play()).toBe(false);expect(svg.innerHTML).toBe(original);
  });
  it('leaves an incomplete elephant untouched', () => {
    svg.querySelector('[data-finish-part="body"]').remove();const before=svg.innerHTML;
    expect(controller.play()).toBe(false);expect(svg.innerHTML).toBe(before);expect(queue.size).toBe(0);
  });
});

describe('airplane takeoff finale', () => {
  let original, lesson, engine;
  beforeEach(() => {
    controller.dispose();
    svg.innerHTML = '<g data-layer="colors"><g data-finish-actor="gear-0"/><g data-finish-actor="gear-1"/><g data-finish-actor="gear-2"/><g data-finish-actor="near-fan"/><g data-finish-actor="far-fan"/><g data-finish-actor="gear-0"/><g data-finish-actor="gear-1"/><g data-finish-actor="gear-2"/></g><g data-layer="drawing"><path data-finish-part="body" d="M0 0H200V80H0Z"/><path data-finish-actor="near-fan" d="M50 30L60 30"/><path data-finish-actor="far-fan" d="M140 30L150 30"/><path data-finish-actor="gear-0" d="M40 80V100"/><path data-finish-actor="gear-1" d="M70 80V100"/><path data-finish-actor="gear-2" d="M130 80V100"/></g><g data-layer="accents"/><g data-layer="labels"/><defs data-occlusions=""/>';
    lesson={viewBox:'0 0 220 140',finale:{type:'plane-takeoff',duration:6.8,body:'M0 0H200V80H0Z',engineMasks:['M40 60H60V85H40Z'],centre:[100,40],rotors:[{actor:'near-fan',centre:[50,30]},{actor:'far-fan',centre:[140,30]}],gears:[0,1,2].map(i=>({actor:`gear-${i}`,lift:90+i*4}))}};
    engine={play:vi.fn(),stop:vi.fn(),setEnabled:vi.fn(),dispose:vi.fn()};
    original=svg.innerHTML;controller=createDrawingFinale(svg,lesson,{engineSound:engine});
  });
  it('spools turbines, retracts masked gear, climbs right without mirroring and restores every original parent and sibling', () => {
    expect(controller.play()).toBe(true);expect(engine.play).toHaveBeenCalledTimes(1);advance(650);
    expect(svg.querySelector('[data-plane-rotor="0"]').getAttribute('transform')).toMatch(/^rotate\([1-9]/);
    expect(svg.querySelector('[data-plane-gear="0"]').getAttribute('transform')).toBe('translate(0 0)');
    advance(1100);expect(svg.querySelector('[data-plane-gear="0"]').getAttribute('transform')).toMatch(/^translate\(0 -/);
    expect(svg.querySelectorAll('[data-plane-undercarriage] [clip-path]')).toHaveLength(2);
    advance(1500);const pose=svg.querySelector('[data-plane-aircraft]').getAttribute('transform');const move=pose.match(/^translate\(([^ ]+) ([^)]+)\)/);
    expect(Number(move[1])).toBeGreaterThan(0);expect(Number(move[2])).toBeLessThan(0);expect(Number(pose.match(/scale\(([^)]+)\)/)[1])).toBeGreaterThan(.8);
    advance(3800);expect(svg.innerHTML).toBe(original);expect(queue.size).toBe(0);
  });
  it('cancels sound and restores the finished drawing on replay, hiding or disposal; respects mute and reduced motion', () => {
    controller.setSoundEnabled(false);expect(engine.setEnabled).toHaveBeenCalledWith(false);
    controller.play();advance(2000);controller.play();expect(svg.querySelectorAll('[data-finale="plane-takeoff"]')).toHaveLength(1);
    controller.stop();expect(svg.innerHTML).toBe(original);expect(engine.stop).toHaveBeenCalled();
    controller.play();advance(1000);vi.spyOn(document,'hidden','get').mockReturnValue(true);document.dispatchEvent(new Event('visibilitychange'));expect(svg.innerHTML).toBe(original);
    vi.spyOn(document,'hidden','get').mockReturnValue(false);vi.stubGlobal('matchMedia',()=>({matches:true}));const plays=engine.play.mock.calls.length;expect(controller.play()).toBe(false);expect(engine.play).toHaveBeenCalledTimes(plays);expect(svg.innerHTML).toBe(original);
    controller.dispose();expect(engine.dispose).toHaveBeenCalled();
  });
  it('leaves an incomplete aircraft untouched', () => {
    for(const n of svg.querySelectorAll('[data-finish-actor="gear-2"]'))n.remove();const before=svg.innerHTML;
    expect(controller.play()).toBe(false);expect(engine.play).not.toHaveBeenCalled();expect(svg.innerHTML).toBe(before);
  });
  it('drifts clouds independently from the aircraft and restores their exact drawing order', () => {
    controller.dispose();
    svg.querySelector('[data-layer=drawing]').insertAdjacentHTML('beforeend','<path data-finish-actor="cloud-0" d="M0 5H20"/><path data-finish-actor="cloud-1" d="M180 120H210"/>');
    lesson.finale.clouds=[{actor:'cloud-0',drift:65},{actor:'cloud-1',drift:45}];
    original=svg.innerHTML;controller=createDrawingFinale(svg,lesson,{engineSound:engine});
    controller.play();advance(3000);
    expect(svg.querySelector('[data-plane-aircraft] [data-finish-actor="cloud-0"]')).toBeNull();
    for (const cloud of svg.querySelectorAll('[data-plane-cloud]')) expect(cloud.getAttribute('transform')).toMatch(/^translate\(-/);
    advance(4100);expect(svg.innerHTML).toBe(original);
    controller.play();advance(1500);controller.stop();expect(svg.innerHTML).toBe(original);
  });
});

it('flies rotor colour and outline together, restoring all layers on replay and completion', () => {
  controller.dispose();
  svg.innerHTML = '<g data-layer="colors"><g data-finish-actor="rotor"/></g><g data-layer="drawing"><path data-finish-actor="hub"/><path data-finish-actor="rotor"/></g><g data-layer="labels"/>';
  const original = svg.innerHTML;
  const engineSound = { play:vi.fn(), stop:vi.fn(), dispose:vi.fn(), setEnabled:vi.fn() };
  controller = createDrawingFinale(svg, { finale:{type:'helicopter-takeoff', duration:6.8} }, { engineSound });
  expect(controller.play()).toBe(true);
  advance(1500);
  expect(svg.querySelectorAll('[transform*="matrix"] [data-finish-actor="rotor"]')).toHaveLength(2);
  expect(svg.querySelector('[transform*="matrix"] [data-finish-actor="hub"]')).toBeNull();
  controller.play();
  advance(5700);
  expect(svg.querySelector('[data-finale]').getAttribute('transform')).toContain('translate(633 -');
  advance(1200);
  expect(svg.innerHTML).toBe(original);
  expect(engineSound.play).toHaveBeenCalledTimes(2);
  expect(queue.size).toBe(0);
});

it('keeps rails still and restores the train after a full run or interruption', () => {
  controller.dispose();
  svg.innerHTML = '<g data-layer="drawing"><path data-finish-part="steam"/><path data-finish-part="steam"/><path data-finish-part="wheel-0"/><path data-finish-part="track"/></g>';
  const before = svg.innerHTML;
  const engineSound = { play:vi.fn(), stop:vi.fn(), dispose:vi.fn(), setEnabled:vi.fn() };
  controller = createDrawingFinale(svg, { finale:{type:'steam-train',duration:8} }, { engineSound });
  expect(controller.play()).toBe(true);
  advance(3000);
  expect(svg.querySelector('[data-finish-part="track"]').closest('[transform]')).toBeNull();
  expect(svg.querySelector('[data-finish-part="wheel-0"]').parentNode.getAttribute('transform')).toMatch(/^rotate\(-/);
  controller.stop();
  expect(svg.innerHTML).toBe(before);
  controller.play();
  advance(8100);
  expect(engineSound.play).toHaveBeenCalledTimes(2);
  expect(queue.size).toBe(0);
  expect(svg.innerHTML).toBe(before);
});
