import { expect, it } from "vitest";
import { readFile } from "node:fs/promises";
import JSZip from "jszip";
import { applyReleaseTopicCopy } from "./releaseTopicCopy";
import { getBuiltinTopicAsset, getBuiltinTopicAvatarPath } from "./builtinAssets";
import { catalogCoverPath } from "@/features/topics/catalogCovers";

it("gives the reading shelf and each reading activity a distinct bundled icon", async () => {
  const zip = await JSZip.loadAsync(await readFile("public/decks/reading_short_stories_v2.3.0.zip"));
  const record = JSON.parse(await zip.file("topic.json").async("string"));
  const {meta, modes} = applyReleaseTopicCopy(record);
  expect(meta.avatar).toBe(getBuiltinTopicAvatarPath(meta.id));
  expect(meta.avatar).toBe(catalogCoverPath(meta.id));
  const paths = [meta.avatar, ...modes.map(mode => mode.ui.icon)];
  const icons = paths.map(path => getBuiltinTopicAsset(meta.id, path));
  expect(new Set(icons).size).toBe(5);
  for (const icon of icons) {
    expect(icon).toMatch(/^data:image\/svg\+xml/);
    const svg = new DOMParser().parseFromString(decodeURIComponent(icon.split(",")[1]), "image/svg+xml");
    expect(svg.documentElement.localName).toBe("svg");
    expect(svg.documentElement.getAttribute("viewBox")).toBe("0 0 128 128");
  }
});
