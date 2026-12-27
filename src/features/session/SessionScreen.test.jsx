import { describe, expect, it } from "vitest";
import { shouldPreferBundledRenderer, shouldShowSessionStreak } from "./SessionScreen";

describe("shouldShowSessionStreak", () => {
  it("shows stars for evaluated spatial modes with an active video reward", () => {
    expect(shouldShowSessionStreak({
      mode: { type: "spatial_recognize", evaluation: "auto" },
      renderer: "spatial_prepositions",
      rewardAvailable: true,
    })).toBe(true);
  });

  it("keeps the header minimal when the spatial reward is unavailable", () => {
    expect(shouldShowSessionStreak({
      mode: { type: "spatial_recognize", evaluation: "auto" },
      renderer: "spatial_prepositions",
      rewardAvailable: false,
    })).toBe(false);
  });

  it("does not show reward stars for unscored spatial modes", () => {
    expect(shouldShowSessionStreak({
      mode: { type: "spatial_introduction", evaluation: "none" },
      renderer: "spatial_prepositions",
      rewardAvailable: true,
    })).toBe(false);
  });
});

describe("shouldPreferBundledRenderer", () => {
  it("does not let a legacy deck renderer override spatial prepositions", () => {
    expect(shouldPreferBundledRenderer("spatial_prepositions")).toBe(true);
  });

  it("keeps supporting dynamic renderers for other topics", () => {
    expect(shouldPreferBundledRenderer("flashcards")).toBe(false);
  });

  it("uses the current crocodile for the official topic even with a cached renderer", () => {
    expect(shouldPreferBundledRenderer("comparison", "compare_sign", "comparison")).toBe(true);
    expect(shouldPreferBundledRenderer("comparison", "compare_sign", "my-comparison")).toBe(false);
    expect(shouldPreferBundledRenderer("comparison", "compare_visual", "comparison")).toBe(false);
  });
  it('uses the current paper drawing flow with cached topic renderers', () => {
    expect(shouldPreferBundledRenderer('drawing', 'drawing_steps')).toBe(true);
    expect(shouldPreferBundledRenderer('drawing', 'drawing_first_lines')).toBe(false);
    expect(shouldPreferBundledRenderer('drawing', 'drawing_coloring')).toBe(false);
  });
});

it("uses the bundled sentence reader only in the short story reading mode", () => {
  expect(shouldPreferBundledRenderer("reading", "read_text", "reading_short_stories")).toBe(true);
  expect(shouldPreferBundledRenderer("reading", "read_text", "reading_poems")).toBe(false);
  expect(shouldPreferBundledRenderer("reading", "story_forms", "reading_short_stories")).toBe(false);
});
