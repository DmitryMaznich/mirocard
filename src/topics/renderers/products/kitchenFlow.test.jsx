import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
vi.mock('@/shared/hooks/useTopicFile', () => ({ useTopicFile: (_topic, file) => `/test/${file}` }));
import ProductsTask from './ProductsTask';
import { PRODUCT_FETCH, PRODUCT_KITCHEN } from './modes';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const food = (id, place) => ({ id, names: [id, id, id], audio: { ru: `${id}.mp3` }, variant: { image: `${id}.webp`, cut: true }, storage: { place } });
const [milk, rice, juice] = [food('milk', 'fridge'), food('rice', 'cupboard'), food('juice', 'cupboard')];
const board = { type: PRODUCT_KITCHEN, language: 'ru', step: 1, scene: 'kitchen', zones: ['fridge', 'cupboard'], veiled: ['freezer'], seed: [], placed: [] };
const first = { ...board, product: milk, correct: 'fridge', inBag: [rice, juice] };
const second = { ...board, product: rice, correct: 'cupboard', placed: [{ product: milk, zone: 'fridge' }], inBag: [juice] };
let root, container, props;
const render = changes => act(async () => { props = { ...props, ...changes }; root.render(<ProductsTask {...props} />); });
const pointer = (node, type) => act(async () => { node.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX: 5, clientY: 5 })); });
const q = selector => container.querySelector(selector);
beforeEach(async () => {
  vi.useFakeTimers();
  // jsdom has no pointer capture and no PointerEvent fields
  Element.prototype.setPointerCapture = vi.fn();
  Object.defineProperty(MouseEvent.prototype, 'isPrimary', { configurable: true, get: () => true });
  Object.defineProperty(MouseEvent.prototype, 'pointerId', { configurable: true, get: () => 7 });
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  props = { task: first, topicId: 'products_basic', sessionStatus: 'task_active', soundEnabled: true, playTopicFile: vi.fn().mockResolvedValue(true), stopTopicAudio: vi.fn(),
    playFeedback: vi.fn(), onCorrect: vi.fn(), onMistake: vi.fn(), onAdvance: vi.fn(), onPrevious: vi.fn() };
  await render({});
});
afterEach(() => {
  act(() => root.unmount()); container.remove(); vi.useRealTimers();
  delete Element.prototype.setPointerCapture; delete MouseEvent.prototype.isPrimary; delete MouseEvent.prototype.pointerId;
});

it('the next purchase comes out of the bag while the answer is still said, and does not come out twice', async () => {
  expect(container.querySelectorAll('.pk-in-bag .pk-kept-item')).toHaveLength(2);
  await render({ sessionStatus: 'answer_correct' });
  expect(q('[data-next]')).toBeNull();
  await act(async () => vi.advanceTimersByTime(700));
  expect(q('[data-next]').dataset.next).toBe('rice');
  expect(container.querySelectorAll('.pk-in-bag .pk-kept-item')).toHaveLength(1);
  await render({ task: second, sessionStatus: 'task_active' });
  expect(q('[data-next]')).toBeNull();
  expect(q('.pk-on-table').classList.contains('pk-on-table--still')).toBe(true);
});
it('taking the next purchase at once goes on without waiting, with the same finger', async () => {
  await render({ sessionStatus: 'answer_correct' });
  await act(async () => vi.advanceTimersByTime(700));
  await pointer(q('[data-next]'), 'pointerdown');
  expect(props.onAdvance).toHaveBeenCalledOnce();
  await render({ task: second, sessionStatus: 'task_active' });
  expect(Element.prototype.setPointerCapture).toHaveBeenCalledExactlyOnceWith(7);
});
it('a tap on the purchase or on the bag asks again and lights up all the places', async () => {
  expect(q('.pk-room--inviting')).toBeNull();
  await pointer(q('.pk-on-table'), 'pointerdown');
  await pointer(q('.pk-on-table'), 'pointerup');
  expect(q('.pk-room--inviting')).toBeTruthy();
  expect(props.playTopicFile).toHaveBeenCalledTimes(2);
  await act(async () => q('.pk-bag').click());
  expect(props.playTopicFile).toHaveBeenCalledTimes(3);
  expect(props.onCorrect).not.toHaveBeenCalled();
});
it('full screen survives the next food and is left by the same button', async () => {
  await act(async () => q('.pk-screen-button').click());
  expect(q('.pk-host--expanded')).toBeTruthy();
  await render({ task: second });
  expect(q('.pk-host--expanded')).toBeTruthy();
  await act(async () => q('.pk-screen-button').click());
  expect(q('.pk-host--expanded')).toBeNull();
});
it('«Достань» has the same button', async () => {
  await render({ task: { ...board, type: PRODUCT_FETCH, product: milk, zone: 'fridge', correct: 'milk', items: [{ product: milk, zone: 'fridge' }] } });
  expect(q('.pk-screen-button').getAttribute('aria-label')).toBe('На весь экран');
});
it('the kitchen stays on the screen from food to food and every picture is loaded once', async () => {
  const loadTopicFileUrl = vi.fn(async (_topic, file) => `/late/${file}`);
  act(() => root.unmount()); root = createRoot(container);
  await render({ loadTopicFileUrl });
  const room = q('.pk-art');
  expect(room.getAttribute('src')).toBe('/late/media/scenes/kitchen-room.webp');
  await render({ sessionStatus: 'answer_correct' });
  await act(async () => vi.advanceTimersByTime(700));
  const rices = q('.pk-on-table img');
  await render({ task: second, sessionStatus: 'task_active' });
  expect(q('.pk-art')).toBe(room);
  expect(q('.pk-on-table img')).toBe(rices);
  expect(container.querySelectorAll('.pk-kept-item:not(:has(img))')).toHaveLength(0);
  const files = loadTopicFileUrl.mock.calls.map(call => call[1]);
  expect(files).toHaveLength(new Set(files).size);
});
it('mistakes and hints of one food do not stay for the next', async () => {
  await act(async () => q('.pk-hint-button').click());
  expect(q('.pk-hint-button').dataset.used).toBe('true');
  await act(async () => q('[data-zone="fridge"]').click());
  expect(props.onCorrect).toHaveBeenCalledOnce();
  await render({ task: second });
  expect(q('.pk-hint-button').dataset.used).toBe('false');
  await act(async () => q('[data-zone="cupboard"]').click());
  expect(props.onCorrect).toHaveBeenCalledTimes(2);
  expect(props.onCorrect.mock.calls[1][2].assisted).toBe(false);
});
it('the question changes with the food, a repeat asks the same one', async () => {
  const say = food => ({ ...food, voice: { ru: { word: food.id, name: `${food.id}.mp3`, questions: ['a.mp3', 'b.mp3', 'c.mp3'], places: {} } } });
  const playTopicFiles = vi.fn().mockResolvedValue(true);
  await render({ playTopicFiles, task: { ...first, product: say(milk) } });
  await act(async () => q('.pk-sound').click());
  await render({ task: { ...second, product: say(rice) } });
  expect(playTopicFiles.mock.calls.map(call => call[1].join())).toEqual(['milk.mp3,a.mp3', 'milk.mp3,a.mp3', 'rice.mp3,b.mp3']);
});
