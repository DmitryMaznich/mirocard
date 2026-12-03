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
freezer and cupboard remain unchanged. The bag has a second clipped foreground layer to occlude the bottom of the
current purchase. No product pictures or audio recordings were regenerated.

Storage hit areas are percentages of the artwork in `products.css`; verify them
visually if the artwork changes. Shelves use a dedicated fridge illustration,
so the freezer is never presented as a vegetable drawer.

Methodology, limitations and the redesign rationale: `docs/products-methodology.md`.
