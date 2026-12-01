import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import DrawingLaunchScreen from './DrawingLaunchScreen';
import ParamsScreen from './ParamsScreen';
import { useAppStore } from '@/core/store';
import { setUiLanguage } from '@/shared/i18n/uiLanguage';
import { createFigureGridLesson } from '@/topics/renderers/drawing/figureGrid.js';
const mocks = vi.hoisted(() => ({ persist: vi.fn(), start: vi.fn() }));
vi.mock('@/core/linkUtils', () => ({ persistStudentTopicLink: mocks.persist }));
vi.mock('@/features/timer/TimerContext', () => ({ useTimer: () => ({ markSessionStart: mocks.start }) }));
vi.mock('@/shared/hooks/useTopicFile', () => ({ loadTopicFileUrl: vi.fn(async () => null) }));
const source = JSON.parse(await readFile('tools/drawing/topic.json', 'utf8'));
const cards = ['yellow_house', 'snowman_broom'].map((id, i) => ({ id, conceptId: id, primary: true, label: i ? 'Снеговик' : 'Домик', lesson: { id, title: i ? 'Снеговик' : 'Домик', viewBox: '0 0 200 200', steps: [{ kind: 'stroke', tool: 'black', paths: ['M10 10L90 90'] }] } }));
const topic = { ...source, cards };
const initial = useAppStore.getState();
let root, host;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true; vi.clearAllMocks(); setUiLanguage('ru');
  useAppStore.setState({ activeStudentId: 'kid', activeTopicId: 'drawing', activeModeId: 'drawing_steps', activeTextId: null,
    students: [{ id: 'kid', name: 'Миша', rewardVideos: [] }], topicRecords: [topic], sessions: [],
    studentTopicLinks: { kid_drawing: { params: {}, videoRewardEnabled: false } }, screen: 'params', sessionReturnScreen: null, activeSessionSnapshot: null });
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); useAppStore.setState(initial, true); });
const click = async text => { const button = [...host.querySelectorAll('button')].find(button => button.textContent.trim() === text); expect(button).toBeTruthy(); await act(async () => button.click()); };
it('chooses a drawing before settings and saves exactly the chosen card and settings at launch', async () => {
  await act(async () => root.render(<DrawingLaunchScreen />));
  expect(host.querySelector('h1').textContent).toBe('Выберите рисунок');
  expect(host.querySelectorAll('.drawing-card')).toHaveLength(2);
  expect(host.textContent).not.toContain('Начать занятие');
  await click('Снеговик'); expect(host.querySelector('h1').textContent).toBe('Настройки');
  expect(host.textContent).not.toContain('Понятия');
  expect(host.querySelectorAll('.drawing-card')).toHaveLength(0);
  await click('Медленно');
  await click('Начать занятие');
  expect(mocks.persist).toHaveBeenCalledWith('kid', 'drawing', expect.objectContaining({ params: expect.objectContaining({ byMode: expect.objectContaining({ drawing_steps: expect.objectContaining({ drawingCardId: 'snowman_broom', speed: 'slow' }) }) }) }));
  expect(mocks.start).toHaveBeenCalledOnce(); expect(useAppStore.getState().screen).toBe('session');
});
it('returns from settings to the drawing gallery and can choose a different drawing', async () => {
  await act(async () => root.render(<DrawingLaunchScreen />)); await click('Домик');
  await act(async () => host.querySelector('.back-btn').click());
  expect(host.querySelector('h1').textContent).toBe('Выберите рисунок'); await click('Снеговик');
  expect(host.querySelector('h1').textContent).toBe('Настройки');
  expect(mocks.persist).not.toHaveBeenCalled();
});
it('opens the current drawing settings directly only when returning from a running session', async () => {
  useAppStore.setState({ sessionReturnScreen: 'session', studentTopicLinks: { kid_drawing: { params: { byMode: { drawing_steps: { drawingCardId: 'yellow_house' } } } } } });
  await act(async () => root.render(<DrawingLaunchScreen />)); expect(host.querySelector('h1').textContent).toBe('Настройки');
});
it('starts at the gallery for a new visit even when an older drawing is saved', async () => {
  useAppStore.setState({ studentTopicLinks: { kid_drawing: { params: { byMode: { drawing_steps: { drawingCardId: 'yellow_house' } } } } } });
  await act(async () => root.render(<DrawingLaunchScreen />)); expect(host.querySelectorAll('.drawing-card')).toHaveLength(2);
});

it('opens grid mode settings directly, clamps figure count, and saves them apart from paper drawings', async () => {
  const palette = [{ id: 'black' }, { id: 'red', name: 'Красный карандаш', color: '#b73316' }];
  const grid = { id: 'figure_grid', label: 'Учимся делить лист', lesson: { ...createFigureGridLesson(undefined, palette), availablePencils: palette } };
  useAppStore.setState({ activeModeId: 'drawing_figure_grid', topicRecords: [{ ...topic, cards: [grid, ...cards] }] });
  await act(async () => root.render(<ParamsScreen />));
  expect(host.querySelector('h1').textContent).toBe('Учимся делить лист');
  const preset = host.querySelector('.figure-grid-settings select');
  const choose = async (select, value) => act(async () => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  expect(preset.value).toBe('divide');
  expect(host.querySelectorAll('.figure-grid-settings svg path')).toHaveLength(2);
  const manual = host.querySelector('.figure-grid-settings__details');
  expect(manual.open).toBe(false);
  await choose(preset, 'touch');
  expect(manual.open).toBe(false);
  expect(host.querySelector('.figure-grid-settings__hint').textContent).toContain('того же размера');
  expect(host.querySelector('.figure-grid-settings__check input').checked).toBe(true);
  await choose(preset, 'colors');
  expect(host.querySelectorAll('.figure-grid-settings svg g path')).toHaveLength(8);
  await act(async () => { manual.open = true; });
  const [vertical, horizontal, figures] = host.querySelectorAll('.figure-grid-settings__counts select');
  await choose(figures, '5');
  await choose(vertical, '1');
  await choose(horizontal, '1');
  expect(figures.value).toBe('4');
  await click('Начать занятие');
  const saved = mocks.persist.mock.calls.at(-1)[2].params;
  expect(saved.byMode.drawing_figure_grid).toMatchObject({
    figureGrid: { verticalLines: 1, horizontalLines: 1, figureCount: 4, coloring: true },
  });

  await act(async () => {
    useAppStore.setState({ activeModeId: 'drawing_steps', studentTopicLinks: { kid_drawing: { params: saved } }, sessionReturnScreen: null });
    root.unmount();
  });
  root = createRoot(host);
  await act(async () => root.render(<DrawingLaunchScreen />));
  expect(host.querySelectorAll('.drawing-card')).toHaveLength(2);
  await click('Домик');
  expect(host.querySelector('.figure-grid-settings')).toBeNull();
  await click('Начать занятие');
  expect(mocks.persist.mock.calls.at(-1)[2].params.byMode.drawing_figure_grid.figureGrid).toEqual(saved.byMode.drawing_figure_grid.figureGrid);
});
