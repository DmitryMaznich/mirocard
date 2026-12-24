import { describe, it, expect } from "vitest";
import { insertCopyLater } from "./useSessionEngine.js";

describe("insertCopyLater", () => {
  const tasks = ["a", "b", "c", "d", "e", "f"].map((id) => ({ taskId: id }));
  it("puts a copy 3 tasks later, with its own taskId", () => {
    const out = insertCopyLater(tasks, 1);
    expect(out.map((t) => t.taskId)).toEqual(["a", "b", "c", "d", "e", "b_r", "f"]);
  });
  it("near the end — at the end; a copy is not copied again", () => {
    expect(insertCopyLater(tasks, 4).map((t) => t.taskId)).toEqual(["a", "b", "c", "d", "e", "f", "e_r"]);
    const once = insertCopyLater(tasks, 1);
    expect(insertCopyLater(once, 5)).toBe(once);
  });
});
