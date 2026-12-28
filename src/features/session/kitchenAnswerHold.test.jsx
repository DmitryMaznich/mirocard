import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { readFile } from 'node:fs/promises';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useAppStore } from '@/core/store';
import { getDb, kv } from '@/core/db';
import { useSessionEngine } from './useSessionEngine';
import { createSessionState } from './sessionEngine';
import { createActiveSessionSnapshot } from './activeSession';
import { generateProductTasks } from '@/topics/renderers/products/engine';
import { PRODUCT_FETCH, PRODUCT_KITCHEN, PRODUCT_NAME, productsModes } from '@/topics/renderers/products/modes';

vi.mock('@/core/syncApi', () => ({ flushQueue: vi.fn().mockResolvedValue(undefined), pushOp: vi.fn().mockResolvedValue(undefined) }));
const topic = { ...JSON.parse(await readFile('tools/products_basic/topic.json', 'utf8')), modes: productsModes };
let root, host, engine;
function Exercise() {
  const current = useSessionEngine();
  useEffect(() => { engine = current; });
  return null;
}
const wait = ms => act(async () => new Promise(resolve => setTimeout(resolve, ms)));
beforeEach(async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  await kv.set(await getDb(), 'sessions', []);
  host = document.createElement('div'); document.body.append(host); root = createRoot(host);
});
async function start(type) {
  const mode = productsModes.find(item => item.type === type);
  const state = createSessionState(generateProductTasks(mode.type, topic.cards, {}), mode, 'kid', topic.meta.id, topic.meta.version, [], null, false, 1, true);
  useAppStore.setState({ account: null, students: [{ id: 'kid', rewardVideos: [] }], activeStudentId: 'kid', activeTopicId: topic.meta.id,
    activeModeId: mode.id, activeTextId: null, topicRecords: [topic], sessions: [], studentTopicLinks: {},
    activeSessionSnapshot: createActiveSessionSnapshot({ studentId: 'kid', topicId: topic.meta.id, modeId: mode.id }, state) });
  await act(async () => root.render(<Exercise />));
}
afterEach(async () => { await act(async () => root.unmount()); host.remove(); });

it.each([PRODUCT_KITCHEN, PRODUCT_FETCH])('%s waits for the end of the spoken answer, and only for that answer', async type => {
  await start(type);
  const answer = options => {
    const { product } = engine.sessionState.tasks[engine.sessionState.taskIndex];
    return act(async () => engine.onCorrect(product.id, product.id, options));
  };
  await answer({ assisted: true, holdMs: 1100 });
  await wait(800);
  expect(engine.sessionState.taskIndex).toBe(0);
  await wait(500);
  expect(engine.sessionState.taskIndex).toBe(1);
  await answer({ assisted: false });
  await wait(750);
  expect(engine.sessionState.taskIndex).toBe(2);
});

it('«Назови» goes on after the adult has marked the answer', async () => {
  await start(PRODUCT_NAME);
  for (const [index, mark] of ['easy', 'prompted', 'fail'].entries()) {
    const { product } = engine.sessionState.tasks[engine.sessionState.taskIndex];
    await act(async () => engine.onQualityAnswer(mark, product.id, product.id));
    await wait(700);
    expect(engine.sessionState.taskIndex).toBe(index + 1);
  }
});
