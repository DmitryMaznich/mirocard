// A tag cloud filter (param type `tag_cloud`, first: the propis2 word dictation, tags by tools/propis2/wordTags.mjs, 2026-12-11): which items
// let through. Within a group the tags add up (С or Ш), groups narrow each other (Г and «звонкий на конце» → «снег», «друг»); a group
// with all or none of its tags picked does not narrow. `selected` null = everything (the default); an empty list = nothing.
export function filterByTags(words, groups, selected) {
  if (selected == null) return words;
  if (!selected.length) return [];
  const picked = new Set(selected);
  const narrowing = (groups ?? [])
    .map((g) => g.tags.map((t) => t.id))
    .map((ids) => ids.filter((id) => picked.has(id)))
    .filter((ids, i) => ids.length && ids.length < groups[i].tags.length);
  return words.filter((w) => narrowing.every((ids) => ids.some((id) => w.tags?.includes(id))));
}
