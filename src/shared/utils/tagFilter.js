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

// The words picked (propis2 word dictation, owner 2026-12-17): what the tags let through, minus the words taken out by hand
// (`excluded`), plus the words added by hand (`included`). A tag stays a filter, so tags of different groups still narrow each other;
// the hand edits sit on top and are kept when the tags change.
export function selectByTags(words, groups, selected, excluded = [], included = []) {
  const off = new Set(excluded ?? []);
  const on = new Set(included ?? []);
  const passed = new Set(filterByTags(words, groups, selected).map((w) => w.id));
  return words.filter((w) => on.has(w.id) || (passed.has(w.id) && !off.has(w.id)));
}

// A tap on one word: picked → out, not picked → in. A hand edit that only undoes another one just drops it.
export function toggleWord(id, { words, groups, selected, excluded = [], included = [] }) {
  const passes = filterByTags(words.filter((w) => w.id === id), groups, selected).length > 0;
  const off = (excluded ?? []).filter((x) => x !== id);
  const on = (included ?? []).filter((x) => x !== id);
  const isPicked = (included ?? []).includes(id) || (passes && !(excluded ?? []).includes(id));
  if (isPicked) return passes ? { excluded: [...off, id], included: on } : { excluded: off, included: on };
  return passes ? { excluded: off, included: on } : { excluded: off, included: [...on, id] };
}
