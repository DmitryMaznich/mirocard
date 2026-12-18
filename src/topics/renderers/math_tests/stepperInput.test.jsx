// The number of examples typed straight in between − and + (owner, 2026-12-18).
import { describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import { StepperInput } from "./Inspector.jsx";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

async function mount(value, onChange) {
  const el = document.createElement("div");
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => root.render(<StepperInput value={value} min={1} max={60} label="Примеров" onChange={onChange} />));
  return { input: el.querySelector("input"), root };
}
const type = async (input, text) => {
  await act(async () => input.focus());
  const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
  await act(async () => { set.call(input, text); input.dispatchEvent(new Event("input", { bubbles: true })); });
};

describe("math_tests: the count typed in", () => {
  it("takes the typed number when the field is left", async () => {
    const onChange = vi.fn();
    const { input, root } = await mount(8, onChange);
    await type(input, "24");
    await act(async () => input.blur());
    expect(onChange).toHaveBeenCalledWith(24);
    act(() => root.unmount());
  });

  it("keeps it within min and max, takes Enter, ignores junk", async () => {
    const onChange = vi.fn();
    const { input, root } = await mount(8, onChange);
    await type(input, "999");
    await act(async () => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(onChange).toHaveBeenLastCalledWith(60);
    await type(input, "0");
    await act(async () => input.blur());
    expect(onChange).toHaveBeenLastCalledWith(1);
    onChange.mockClear();
    await type(input, "");
    await act(async () => input.blur());
    expect(onChange).not.toHaveBeenCalled();
    expect(input.value).toBe("8");
    act(() => root.unmount());
  });
});
