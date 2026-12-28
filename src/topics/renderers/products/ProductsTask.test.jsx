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
  it('answers every mistake: the name again, then the sample, then the place', async () => {
    await mount(kitchenTask);
    expect(props.playTopicFile).toHaveBeenCalledTimes(1);
    click('Холодильник'); await act(async () => {});
    expect(props.playTopicFile).toHaveBeenCalledTimes(2);
    expect(container.querySelector('.pk-kept-item--raise')).toBeNull();
    click('Холодильник'); await act(async () => {});
    expect(container.querySelector('.pk-kept-item--raise')).toBeTruthy();
    expect(container.querySelector('[data-state=hint]')).toBeNull();
    click('Холодильник'); await act(async () => {});
    expect(container.querySelector('[data-state=hint]').dataset.zone).toBe('cupboard');
    expect(props.onMistake).toHaveBeenCalledTimes(3);
    click('Шкаф');
    expect(props.onCorrect).toHaveBeenCalledWith('apple', 'apple', { assisted: true });
  });
  it('speaks the place in the recorded words: question, rule after a mistake, answer instead of the chime', async () => {
    const voice = { ru: { word: 'Яблочко', name: 'name.mp3', question: 'where.mp3',
      places: { cupboard: { answer: 'answer.mp3', seconds: 1.5, rule: 'rule.mp3' } } } };
    const spoken = { ...kitchenTask, product: { ...apple, voice } };
    await mount(spoken, { playTopicFiles: vi.fn().mockResolvedValue(true) });
    const question = ['products_basic', ['name.mp3', 'where.mp3']];
    expect(props.playTopicFiles).toHaveBeenCalledWith(...question);
    expect(container.querySelector('.pk-word b').textContent).toBe('Яблочко');
    click('Холодильник'); await act(async () => {});
    expect(props.playTopicFile).toHaveBeenLastCalledWith('products_basic', 'rule.mp3');
    click('Холодильник'); await act(async () => {});
    expect(props.playTopicFiles).toHaveBeenCalledTimes(2);
    expect(props.playTopicFiles).toHaveBeenLastCalledWith(...question);
    click('Шкаф'); await act(async () => {});
    expect(props.playTopicFile).toHaveBeenLastCalledWith('products_basic', 'answer.mp3');
    expect(props.onCorrect).toHaveBeenCalledWith('apple', 'apple', { assisted: true, holdMs: 2200 });
    expect(props.playFeedback).not.toHaveBeenCalled();
  });
  it('without recordings for the language, or with the sound off, the kitchen neither speaks the answer nor waits', async () => {
    await mount(kitchenTask, { playTopicFiles: vi.fn() });
    click('Шкаф');
    expect(props.playTopicFiles).not.toHaveBeenCalled();
    expect(props.playFeedback).toHaveBeenCalledWith('correct');
    expect(props.onCorrect).toHaveBeenCalledWith('apple', 'apple', { assisted: false });
  });
  it('with sound and movement off the first mistake already lifts the sample', async () => {
    await mount(kitchenTask, { soundEnabled: false });
    click('Холодильник');
    expect(container.querySelector('.pk-kept-item--raise')).toBeTruthy();
  });
  it('shows the answer after the second mistake in the choice modes, never reading the word aloud', async () => {
    await mount({ ...find, type: PRODUCT_WORD });
    click('Груша');
    expect(container.querySelector('[data-mark=hint]')).toBeNull();
    click('Груша');
    expect(container.querySelector('[data-mark=hint]').textContent).toBe('Яблоко');
    expect(props.playTopicFile).not.toHaveBeenCalled();
  });
  it('a mistake has no colour on the board; the hint lifts the sample, then pulses the place', async () => {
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
