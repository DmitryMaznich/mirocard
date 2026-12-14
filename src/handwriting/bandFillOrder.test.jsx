import { describe, it, expect } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PrintPageView from "./PrintPageView.jsx";
import { buildPageTask } from "../topics/renderers/propis2/pageTask.js";

// `propis2` «Подсветка» on the copybook paper: the tinted band lies under the slants (owner, 2026-12-13: the slants vanished inside the
// highlighted band — the tint was drawn over the slant layer).
describe("the band tint and the slants", () => {
  it("the tint comes before the slant layer, on screen and in print", () => {
    const html = renderToStaticMarkup(<PrintPageView task={buildPageTask({ topicRecord: { wide: [] }, lines: [""], bandFill: "#e3ecf9" })} bare />);
    const fill = html.indexOf("data-band-fill");
    const slants = html.indexOf("data-simple-grid");
    expect(fill).toBeGreaterThan(-1);
    expect(slants).toBeGreaterThan(-1);
    expect(fill).toBeLessThan(slants);
  });
});
