import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
vi.mock('@/shared/hooks/useTopicFile', () => ({ useTopicFile: (_topic, file) => `/test/${file}` }));
import ProductsTask from './ProductsTask';
import { PRODUCT_FIND, PRODUCT_INTRO, PRODUCT_KITCHEN, PRODUCT_SORT, PRODUCT_WORD } from './modes';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const apple = { id: 'apple', names: ['Яблоко', 'Jabolko', 'Apple'], audio: { ru: 'apple.mp3' }, variant: { image: 'apple.webp' } };
const pear = { ...apple, id: 'pear', names: ['Груша', 'Hruška', 'Pear'], variant: { image: 'pear.webp' } };
const find = { type: PRODUCT_FIND, language: 'ru', product: apple, correct: 'apple', choices: [apple, pear], cue: 'listen' };
let root, container, props;
async function mount(task, overrides = {}) {
  container = document.createElement('div'); document.body.append(container); root = createRoot(container);
  props = { task, topicId: 'products_basic', sessionStatus: 'task_active', soundEnabled: true,
    playTopicFile: vi.fn().mockResolvedValue(true), stopTopicAudio: vi.fn(), playFeedback: vi.fn(),
    onCorrect: vi.fn(), onMistake: vi.fn(), onAdvance: vi.fn(), onPrevious: vi.fn(), ...overrides };
  await act(async () => root.render(<ProductsTask {...props} />));
}
function click(label) {
  const button = [...container.querySelectorAll('button')].find(node => node.getAttribute('aria-label') === label || node.textContent === label);
  expect(button, label).toBeTruthy(); act(() => button.click());
}
afterEach(() => { act(() => root?.unmount()); container?.remove(); vi.restoreAllMocks(); });

describe('products learning interaction', () => {
  it('prints package names in the lesson language on every package, target or not', async () => {
    const pos = { x: 50, y: 50, width: 40, size: 5, ink: '#222' };
    const beans = { id: 'beans', names: ['Фасоль в банке', 'Fižol v pločevinki', 'Canned beans'], packageName: ['Фасоль', 'Fižol', 'Beans'], audio: { sl: 'b.mp3' }, variant: { image: 'beans.webp', label: pos } };
    const corn = { ...beans, id: 'corn', names: ['Кукуруза', 'Koruza', 'Corn'], packageName: ['Кукуруза', 'Koruza', 'Corn'], variant: { image: 'corn.webp', label: pos } };
    await mount({ ...find, language: 'sl', product: apple, correct: 'apple', choices: [apple, beans, corn] });
    expect([...container.querySelectorAll('.products-label')].map(node => node.textContent)).toEqual(['Fižol', 'Koruza']);
    act(() => root.unmount()); container.remove();
    await mount({ type: PRODUCT_WORD, language: 'ru', product: beans, correct: 'beans', choices: [beans, corn], cue: 'read' });
    expect(container.querySelector('.products-display .products-label').textContent).toBe('Фасоль');
  });
  it('presents the listening prompt without revealing the target word', async () => {
    await mount(find);
    expect(props.playTopicFile).toHaveBeenCalledWith('products_basic', 'apple.mp3');
    expect(container.textContent).not.toContain('Яблоко');
    expect(container.querySelector('.products-prompt')).toBeNull();
    expect(container.querySelectorAll('.products-answer')).toHaveLength(2);
    click('Картинка 1');
    expect(props.onCorrect).toHaveBeenCalledWith('apple', 'apple', { assisted: false });
  });
  it.each([false, 'reject'])('remains usable when audio fails: %s', async failure => {
    await mount(find, { playTopicFile: failure === 'reject' ? vi.fn().mockRejectedValue(new Error('offline')) : vi.fn().mockResolvedValue(false) });
    expect(container.querySelector('.products-prompt').textContent).toBe('Яблоко');
    expect(container.querySelector('.products-audio-notice')).toBeTruthy();
    expect(container.querySelector('.products-answer').disabled).toBe(false);
    click('Картинка 1');
    expect(props.onCorrect).toHaveBeenCalledWith('apple', 'apple', { assisted: true });
    expect(props.playFeedback).not.toHaveBeenCalled();
  });
  it('counts sound disabled in a listening task as a supported text prompt', async () => {
    await mount(find, { soundEnabled: false });
    expect(props.playTopicFile).not.toHaveBeenCalled();
    click('Картинка 1');
    expect(props.onCorrect.mock.calls[0][2].assisted).toBe(true);
  });
  it('offers help before mistakes, records assistance and prevents duplicate submission', async () => {
    await mount({ ...find, type: PRODUCT_WORD });
    click('Показать подсказку');
    expect(container.querySelector('[data-mark=hint]')).toBeTruthy();
    click('Яблоко'); click('Яблоко');
    expect(props.onMistake).not.toHaveBeenCalled();
    expect(props.onCorrect).toHaveBeenCalledExactlyOnceWith('apple', 'apple', { assisted: true });
  });
  it('counts optional audio in reading as help without revealing the correct picture', async () => {
    await mount({ ...find, cue: 'read' });
    expect(props.playTopicFile).not.toHaveBeenCalled();
    click('Повторить название');
    await act(async () => {});
    expect(container.querySelector('[data-mark=hint]')).toBeNull();
    click('Картинка 1');
    expect(props.onCorrect.mock.calls[0][2].assisted).toBe(true);
  });
  it('uses a quiet retry, retaining the same target and allowing correction', async () => {
    await mount({ ...find, type: PRODUCT_WORD });
    click('Груша');
    expect(props.onMistake).toHaveBeenCalledExactlyOnceWith('apple', 'apple');
    expect(props.playFeedback).not.toHaveBeenCalled();
    expect(container.textContent).toContain('Посмотри ещё раз');
    click('Яблоко');
    expect(props.onCorrect).toHaveBeenCalledOnce();
  });
  it('does not count labeled opaque packages as independent picture recognition', async () => {
    await mount({ ...find, labelSupport: true });
    expect(container.textContent).toContain('С опорой на подписи');
    click('Картинка 1');
    expect(props.onCorrect.mock.calls[0][2].assisted).toBe(true);
  });
  it('autoplays a vocabulary model without grading navigation', async () => {
    await mount({ ...find, type: PRODUCT_INTRO });
    expect(props.playTopicFile).toHaveBeenCalledOnce();
    click('Дальше');
    expect(props.onAdvance).toHaveBeenCalledOnce(); expect(props.onCorrect).not.toHaveBeenCalled();
  });
  it('shows category pictures as optional teaching supports', async () => {
    const task = { ...find, type: PRODUCT_SORT, zones: ['fruit', 'vegetable'], correct: 'fruit', rule: 'fruitVeg',
      support: true, examples: { fruit: apple, vegetable: pear } };
    await mount(task);
    expect(container.querySelectorAll('.products-answer img')).toHaveLength(2);
    await act(async () => root.render(<ProductsTask {...props} task={{ ...task, support: false }} />));
    expect(container.querySelectorAll('.products-answer img')).toHaveLength(0);
  });
  const milk = { ...apple, id: 'milk', names: ['Молоко', 'Mleko', 'Milk'], variant: { image: 'milk.webp' } };
  const kitchenTask = { ...find, type: PRODUCT_KITCHEN, step: 1, scene: 'kitchen', zones: ['fridge', 'cupboard'], veiled: ['freezer'],
    correct: 'cupboard', seed: [{ product: milk, zone: 'fridge' }, { product: pear, zone: 'cupboard' }], placed: [] };
  it('keeps the seed and completed purchases visible and disables an already accepted purchase', async () => {
    await mount(kitchenTask, { sessionStatus: 'answer_correct' });
    expect(container.querySelectorAll('.pk-kept-item')).toHaveLength(3);
    expect(container.querySelector('[data-zone=cupboard]').disabled).toBe(true);
    expect(container.querySelector('[data-zone=cupboard]').dataset.state).toBe('correct');
    expect(container.querySelector('[data-zone=freezer]')).toBeNull();
  });
  it('a mistake changes nothing on the board; the hint lifts the sample, then pulses the place', async () => {
    await mount(kitchenTask);
    expect(container.querySelector('.pk-word b').textContent).toBe('Яблоко');
    click('Холодильник');
    expect(props.onMistake).toHaveBeenCalledWith('apple', 'apple');
    expect([...container.querySelectorAll('.pk-place[data-state]')]).toHaveLength(0);
    click('Показать подсказку');
    expect(container.querySelector('.pk-kept-item--raise')).toBeTruthy();
    expect(container.querySelector('[data-zone=cupboard]').dataset.state).toBeUndefined();
    click('Показать подсказку');
    expect(container.querySelector('[data-zone=cupboard]').dataset.state).toBe('hint');
    click('Шкаф');
    expect(props.onCorrect).toHaveBeenCalledWith('apple', 'apple', { assisted: true });
  });
});
