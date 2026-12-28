# Products

`topic.json` is the canonical card data and release metadata. Mode schemas and
teaching notes come from `src/topics/renderers/products/modes.js`.

Run `node tools/products_basic/build.mjs` from the repository root, then
`npm run build`. The builder reuses immutable media from
`test-fixtures/decks/products_basic_v1.0.0.zip` and writes the version in `topic.json`.
The old archive is retained as the reproducible media source.

The transparent scene illustrations in `art/*.webp` were generated for
this redesign on 2026-12-03. They are backgrounds only: products, words, drop
areas, feedback and placed purchases are rendered as live application elements.
The refrigerator detail is clipped to the upper fridge opening so the original
freezer and cupboard remain unchanged. No product pictures or audio recordings were regenerated.
`shopping-bag.webp` is no longer packed (deck 1.2.0 puts the card on the worktop instead).

Since deck 1.2.0 the kitchen is cut into crops of `kitchen.webp` (fridge right, cupboard with
worktop left) in `src/topics/renderers/products/Kitchen.jsx`; storage places are given there in
picture pixels (1400×1050). Every card carries `storage` (where it is kept) — the kitchen basket
is drawn from it. Verify places visually if the artwork changes.

Since deck 1.3.0 the builder cuts the white background off every food picture (`cut-background.mjs`; white
packages have their own profile there — check a new picture on a coloured background).

Since deck 1.4.0 the kitchen speaks (Russian): `voice/phrases.mjs` holds the texts, `voice/cut.mjs` cuts the recorded
batches into `voice/ru/`, the builder packs them and writes `card.voice`.

Methodology, limitations and the redesign rationale: `docs/products-methodology.md`.

Kitchen words are plural for foods bought by the piece («Апельсины», `baseNames` in `voice/phrases.mjs`), and the kitchen shows
three of them: `group-picture.mjs` builds `media/groups/<id>.webp` from the single picture (`variant.group`). `engine.js` uses it
only in the kitchen and only for a language with recorded voice; other modes keep one piece and the singular word.

Since deck 1.5.0 two more modes. `products_fetch` («Достань продукт», `KitchenFetch.jsx`): the foods stand in the kitchen, the
child taps the one asked for. Only cards with `"fetch": true` in `topic.json` are used (recognisable without reading the package);
their phrases come from `fetchPhrases`. Foods one request would fit twice never stand together (`ambiguousPairs` in `engine.js`).
`products_name` («Назови продукт», `ProductName.jsx`): the adult asks and marks the answer.

`art/foods/<id>.webp` (transparent background) replaces a food picture of the first release: the whole sausage, deck 1.5.1.
