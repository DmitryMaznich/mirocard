// The strips' popups live at the end of <body> (owner, 2026-11-30: on the iPad «Штрихи», «Образец», «Точки» did nothing — iOS Safari
// clips a fixed popup to the horizontally scrolling strip it is in). The list must not be inside its strip, and a tap in it must not
// count as a tap «elsewhere» (which closes it before the choice lands).
import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, it, expect } from "vitest";
import Propis2Picker from "./Propis2Picker.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const Ico = () => <svg />;

describe("strip popups (PopupLayer)", () => {
  it("the list opens outside its strip, and picking in it works", async () => {
    const strip = document.createElement("div");
    strip.style.overflowX = "auto";
    document.body.appendChild(strip);
    const root = createRoot(strip);
    let value = "a";
    const render = () => root.render(<Propis2Picker label="Повтор" value={value} onChange={(v) => { value = v; render(); }} options={[{ id: "a", label: "A", Icon: Ico }, { id: "b", label: "B", Icon: Ico }]} />);
    await act(async () => { render(); });
    await act(async () => { strip.querySelector('button[aria-haspopup]').click(); });
    const list = document.querySelector('[role="listbox"][aria-label="Повтор"]');
    expect(list).not.toBeNull();
    expect(strip.contains(list)).toBe(false);
    expect(list.closest(".p2-popup-layer")?.parentElement).toBe(document.body);
    const opt = list.querySelector('[aria-label="B"]');
    await act(async () => { opt.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })); });
    expect(document.querySelector('[role="listbox"][aria-label="Повтор"]')).not.toBeNull(); // not closed by the tap «elsewhere»
    await act(async () => { opt.click(); });
    expect(value).toBe("b");
    expect(document.querySelector('[role="listbox"]')).toBeNull();
    await act(async () => { root.unmount(); });
    strip.remove();
  });
});
