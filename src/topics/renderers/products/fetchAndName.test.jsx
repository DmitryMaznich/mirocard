import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFile } from 'node:fs/promises';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/shared/hooks/useTopicFile', () => ({ useTopicFile: (_topic, file) => `/test/${file}` }));
import ProductsTask from './ProductsTask';
import { fetchSteps, generateProductTasks, isDrawerFood } from './engine';
import { PRODUCT_FETCH, PRODUCT_NAME, productsModes } from './modes';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const topic = JSON.parse(await readFile('tools/products_basic/topic.json', 'utf8'));
const { cards } = topic;

describe('«Достань»: boards', () => {
  it.each(['1', '2', '3'])('step %s: the asked food stands in its own place, once, among foods that cannot be confused with it', step => {
    for (let round = 0; round < 60; round++) {
      const tasks = generateProductTasks(PRODUCT_FETCH, cards, { fetchStep: step });
      const { zones, shelf, ask } = fetchSteps[step];
      expect(tasks).toHaveLength(ask * 2);
      expect(new Set(tasks.map(task => task.correct)).size).toBe(tasks.length);
      for (const task of tasks) {
        const ids = task.items.map(item => item.product.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.filter(id => id === task.correct)).toHaveLength(1);
        for (const { product, zone } of task.items) {
          expect(product.storage.place).toBe(zone);
          expect(product.fetch).toBe(true);
        }
        for (const zone of zones) {
          const here = task.items.filter(item => item.zone === zone);
          expect(here.filter(({ product }) => zone !== 'fridge' || !isDrawerFood(product))).toHaveLength(shelf[zone]);
        }
        expect(ids.includes('peasCan') && ids.includes('peasFrozen')).toBe(false);
        expect(ids.includes('berriesFrozen') && ids.includes('strawberry')).toBe(false);
      }
    }
  });
});

let root, container, props;
async function mount(task, overrides = {}) {
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  props = { task, topicId: 'products_basic', sessionStatus: 'task_active', soundEnabled: true, playTopicFile: vi.fn().mockResolvedValue(true),
    playTopicFiles: vi.fn().mockResolvedValue(true), stopTopicAudio: vi.fn(), playFeedback: vi.fn(), onCorrect: vi.fn(), onMistake: vi.fn(),
    onQualityAnswer: vi.fn(), onQuality: vi.fn(), onCardShown: vi.fn(), ...overrides };
  await act(async () => root.render(<ProductsTask {...props} />));
}
const click = selector => act(async () => container.querySelector(selector).click());
const button = label => [...container.querySelectorAll('button')].find(node => node.textContent === label);
afterEach(() => { act(() => root?.unmount()); container?.remove(); vi.useRealTimers(); });

const food = (id, name, place) => ({ id, names: [name, name, name], audio: { ru: `${id}.mp3`, en: `${id}-en.mp3` }, variant: { image: `${id}.webp` }, storage: { place },
  voice: { ru: { word: name, name: `${id}-name.mp3`, places: {}, request: { text: `Достань ${id}`, file: `${id}-ask.mp3` }, where: { text: `${name} — там`, file: `${id}-where.mp3`, seconds: 2 } } } });
const milk = food('milk', 'Молоко', 'fridge');
const rice = food('rice', 'Рис', 'cupboard');
const fetchTask = { type: PRODUCT_FETCH, language: 'ru', step: 1, scene: 'kitchen', zones: ['fridge', 'cupboard'], veiled: ['freezer'], zone: 'fridge',
  product: milk, correct: 'milk', items: [{ product: milk, zone: 'fridge' }, { product: rice, zone: 'cupboard' }] };

describe('«Достань»: the screen', () => {
  it('asks, and says where the food stands after the right tap', async () => {
    await mount(fetchTask);
    expect(props.playTopicFile).toHaveBeenLastCalledWith('products_basic', 'milk-ask.mp3');
    expect(container.querySelector('.pk-request').textContent).toBe('Достань milk');
    await click('[data-food=milk]');
    expect(props.playTopicFile).toHaveBeenLastCalledWith('products_basic', 'milk-where.mp3');
    expect(props.onCorrect).toHaveBeenCalledExactlyOnceWith('milk', 'milk', { assisted: false, holdMs: 3000 });
  });
  it('mistakes: names the tapped food, then says the place, then lifts the food', async () => {
    await mount(fetchTask);
    await click('[data-food=rice]');
    expect(props.playTopicFiles).toHaveBeenLastCalledWith('products_basic', ['rice-name.mp3', 'milk-ask.mp3']);
    expect(container.querySelector('.pk-place[data-state=hint]')).toBeNull();
    await click('[data-food=rice]');
    expect(props.playTopicFiles).toHaveBeenLastCalledWith('products_basic', ['milk-where.mp3', 'milk-ask.mp3']);
    expect(container.querySelector('.pk-place[data-state=hint]')).toBeTruthy();
    expect(container.querySelector('.pk-kept-item--raise')).toBeNull();
    await click('[data-food=rice]');
    expect(container.querySelector('.pk-kept-item--raise').dataset.food).toBe('milk');
    expect(props.onMistake).toHaveBeenCalledTimes(3);
    await click('[data-food=milk]');
    expect(props.onCorrect.mock.calls[0][2].assisted).toBe(true);
  });
  it('without recordings says and shows the name alone', async () => {
    await mount({ ...fetchTask, language: 'en' });
    expect(props.playTopicFile).toHaveBeenLastCalledWith('products_basic', 'milk-en.mp3');
    expect(container.querySelector('.pk-request').textContent).toBe('Молоко');
    await click('[data-food=milk]');
    expect(props.onCorrect).toHaveBeenCalledOnce();
  });
});

describe('«Назови»', () => {
  const task = { type: PRODUCT_NAME, language: 'ru', product: milk, correct: 'milk' };
  it('shows the word only after the mark, then passes the mark on', async () => {
    vi.useFakeTimers();
    await mount(task);
    expect(container.textContent).not.toContain('Молоко');
    expect(props.playTopicFile).not.toHaveBeenCalled();
    act(() => button('Без помощи').click());
    act(() => button('С помощью').click());
    expect(container.textContent).toContain('Молоко');
    expect(props.playTopicFile).toHaveBeenCalledExactlyOnceWith('products_basic', 'milk.mp3');
    act(() => vi.runAllTimers());
    expect(props.onQualityAnswer).toHaveBeenCalledExactlyOnceWith('easy', 'milk', 'milk');
  });
  it('a prompted answer cannot be marked as independent', async () => {
    await mount(task);
    act(() => button('Подсказать').click());
    expect(container.textContent).toContain('Молоко');
    expect(button('Без помощи').disabled).toBe(true);
    expect(button('С помощью').disabled).toBe(false);
  });
  it('asks only foods recognizable without a label', () => {
    const mode = productsModes.find(item => item.id === PRODUCT_NAME);
    expect(mode.evaluation).toBe('adult');
    const ids = generateProductTasks(PRODUCT_NAME, topic.cards, { productSet: 'all' }).map(item => item.product.id);
    expect(ids).toContain('apple');
    for (const hidden of ['kefir', 'flour', 'cream']) expect(ids).not.toContain(hidden);
  });
});
