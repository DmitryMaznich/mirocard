// @vitest-environment node
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { allTexts, cards, fetchPhrases } from '../../../../tools/products_basic/voice/phrases.mjs';

it('«Достань»: every food that may be asked has a request and an answer', () => {
  const asked = cards.filter(card => card.fetch);
  expect(asked.length).toBeGreaterThan(30);
  for (const card of asked) {
    const { request, where } = fetchPhrases(card);
    expect(request).toMatch(/^Достань [а-яё ]+\.$/);
    expect(where).toMatch(/^[А-ЯЁ][а-яё ]+ — в [а-я]+\.$/);
  }
  expect(fetchPhrases(cards.find(card => card.id === 'salmon')).request).toBe('Достань рыбу.');
});
it('every text of the kitchen is recorded', () => {
  const clips = JSON.parse(readFileSync('tools/products_basic/voice/clips.json', 'utf8'));
  expect(allTexts().filter(text => !clips[text])).toEqual([]);
});
