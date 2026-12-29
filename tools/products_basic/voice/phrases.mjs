// Everything the kitchen says in Russian (docs/products-review-2026-12-28.md, stage 2). Short phrases without
// a verb — «Рис — в шкаф» — so that a minimally verbal child can repeat them or build them on a communication device.
// Every phrase is recorded whole, never glued from words.
import { readFileSync } from 'node:fs';

export const cards = JSON.parse(readFileSync(new URL('../topic.json', import.meta.url), 'utf8')).cards;

// The word of the kitchen: basic, without «замороженный» or «в банке» — that is the rule's business, not the name's.
// Foods bought by the piece are in the plural, with several of them in the picture (group-picture.mjs).
const baseNames = {
  apple: 'Яблоки', pear: 'Груши', banana: 'Бананы', orange: 'Апельсины', mandarin: 'Мандарины', lemon: 'Лимоны', peach: 'Персики',
  plum: 'Сливы', cucumber: 'Огурцы', zucchini: 'Кабачки',
  onion: 'Лук', pepper: 'Перец', juice: 'Сок', beef: 'Мясо', salmon: 'Рыба', patty: 'Котлеты', sausage: 'Колбаса',
  fishPatty: 'Рыбные палочки',
};
export const baseName = card => baseNames[card.id] ?? card.packageName?.[0] ?? card.names[0];

export const where = {
  fridge: 'в холодильник', freezer: 'в морозилку', cupboard: 'в шкаф', dark: 'в ящик', breadbox: 'в хлебницу', fruitBowl: 'в вазу',
  door: 'на дверцу', ready: 'на верхнюю полку', raw: 'на среднюю полку', drawer: 'в ящик',
};

// The rule of a place, said after the first mistake.
export const rules = {
  fridge: 'Холодное — в холодильник.', freezer: 'Замороженное — в морозилку.', cupboard: 'Крупы, банки, бутылки — в шкаф.',
  dark: 'Картофель и лук — в ящик.', breadbox: 'Хлеб — в хлебницу.', fruitBowl: 'Фрукты — в вазу.',
  door: 'Напитки — на дверцу.', ready: 'Готовая еда — на верхнюю полку.', raw: 'Сырое мясо и рыба — на среднюю полку.', drawer: 'Овощи — в ящик.',
};
// Not a bare «Куда?»: its recording rose at the end and sounded like asking again (owner, 2026-12-28). This one falls.
// «А это куда?» rose at the end in every take. Three in turn, or one phrase repeated for every food wears off; always «куда», so «в шкаф» answers each of them.
export const questions = ['Куда положим?', 'Куда уберём?', 'Куда это положить?'];

// Places a food can go to: its storage place and, on step 3, its shelf (berries and herbs are not on step 3).
export function zonesOf(card) {
  const { place, shelf, ambiguous } = card.storage;
  if (ambiguous) return [];
  return [place, ...(shelf && (shelf !== 'drawer' || card.group === 'vegetable') ? [shelf] : [])];
}

// «Достань» (stage 3): the request names the food, the answer says where it stands. Asked are the cards with `fetch` in
// topic.json: recognisable without reading the package. The request is in the accusative.
const accusative = { salmon: 'рыбу', sausage: 'колбасу', corn: 'кукурузу', beet: 'свёклу', cabbage: 'капусту', strawberry: 'клубнику',
  raspberry: 'малину' };
const inside = { fridge: 'в холодильнике', freezer: 'в морозилке', cupboard: 'в шкафу', dark: 'в ящике', breadbox: 'в хлебнице', fruitBowl: 'в вазе' };
export function fetchPhrases(card) {
  if (!card.fetch) return null;
  const word = baseName(card);
  return { request: `Достань ${accusative[card.id] ?? word.toLowerCase()}.`, where: `${word} — ${inside[card.storage.place]}.` };
}

// Every text once, in recording order: names, answers, rules, the questions; then «Достань».
export function allTexts() {
  const kitchen = cards.filter(card => zonesOf(card).length);
  return [...new Set([
    ...kitchen.map(card => `${baseName(card)}.`),
    ...kitchen.flatMap(card => zonesOf(card).map(zone => `${baseName(card)} — ${where[zone]}.`)),
    ...Object.values(rules), ...questions,
    ...cards.flatMap(card => Object.values(fetchPhrases(card) ?? {})),
  ])];
}
