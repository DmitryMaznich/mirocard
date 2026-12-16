import { memo, useMemo } from "react";
import { layoutWideLinesIntoRows } from "@/handwriting/wordEngine.js";
import { samplePath, toCubicPathD } from "@/handwriting/pathGeometry.js";

// A writing style shown by its own handwriting, not by its name (owner, 2026-12-14: the phone tray's style variants — a name has to be
// translated and «Британские соединённые наклонные» never fits a button). Two letters laid out by the engine exactly as a row writes them —
// the style's letters, its join between them, its slant, capitals only where the style writes only capitals (`script.caps`) — and cropped to
// the ink. No ruling: at this size the lines would be noise. With `text`, that text instead (the «Копии» panel: the row's letter written
// three times joined, as «Слитно» will write it).
const SAMPLE = { cyrillic: /* i18n: lesson content */ "ан", latin: "an" };
const snap = (_r, x) => x;

function strokesOf(text, map) {
  try {
    const seg = layoutWideLinesIntoRows([`${text}#1#c`], map, snap).placed[0]?.segments ?? [];
    return seg.flatMap((s) => s.strokes ?? []).filter((s) => !s.dashed && s.d);
  } catch { return []; }
}

function Propis2StyleSample({ map, script = "cyrillic", text = null, scale = 0.3 }) {
  const lay = useMemo(() => {
    const strokes = map ? strokesOf(text ?? SAMPLE[script] ?? SAMPLE.cyrillic, map) : [];
    const pts = strokes.flatMap((s) => samplePath(toCubicPathD(s.d), 24));
    if (!pts.length) return null;
    // cropped to the ink, drawn at one scale for every style (px per row unit), so the samples side by side keep their real sizes against
    // each other (the row's units: small letters 48 high)
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]), pad = 5;
    const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
    return { strokes, x0, y0, w: Math.max(...xs) - x0 + pad, h: Math.max(...ys) - y0 + pad };
  }, [map, script, text]);
  if (!lay) return null;
  const width = Math.round(lay.w * scale), height = Math.round(lay.h * scale);
  return (
    <svg className="p2-style-sample" viewBox={`${lay.x0} ${lay.y0} ${lay.w} ${lay.h}`} width={width} height={height} aria-hidden="true">
      {lay.strokes.map((s, i) => <path key={i} d={s.d} fill="none" stroke="currentColor" strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
}

export default memo(Propis2StyleSample);
