import { describe, expect, it } from "vitest";
import { createSessionState, handleAdvance, handleAnswer, handleStreakReset } from "@/features/session/sessionEngine";
import { rewardPolicy } from "../../../../shared/reward-policy.mjs";
import { generateClothesSortTasks, generateWardrobeTasks } from "./engine";
import { clothesSortMode, sortVariantLabels, sortZones, withWardrobeCompletion } from "./mode";
import { getWardrobeLocation, WARDROBE_GROUPS } from "./photos";

describe("clothes sorting", () => {
  it.each(Object.keys(sortVariantLabels))("uses valid and varied examples for %s", sortVariant => {
    const tasks = generateClothesSortTasks(Object.values(WARDROBE_GROUPS).flat(), { sortVariant });
    const categories = new Set(tasks.map(task => task.photo[task.rule]));
    expect(categories).toEqual(new Set(sortZones[sortVariant].map(zone => zone.id)));
    expect(new Set(tasks.map(task => task.photo.id)).size).toBe(tasks.length);
    if (sortVariant === "wardrobe") {
      expect(tasks).toHaveLength(25);
      tasks.forEach((task, index) => {
        expect(task.placed).toEqual(tasks.slice(0, index).map(previous => previous.photo));
      });
      for (const zone of categories) {
        expect(tasks.filter(task => task.photo.wardrobe === zone)).toHaveLength(5);
      }
    }
  });

  it("uses the drawer for underwear and socks, including the underwear card in saved sessions", () => {
    const tasks = generateClothesSortTasks([], { sortVariant: "wardrobe" });
    const drawerCards = tasks.filter(task => task.photo.wardrobe === "drawer").map(task => task.photo.id);
    expect(drawerCards.sort()).toEqual(["socks_1", "socks_2", "socks_3", "underwear_1", "underwear_3"]);
    expect(getWardrobeLocation({ id: "underwear_1", wardrobe: "shelves" })).toBe("drawer");
  });

  it("keeps the existing closet when upgrading a saved activity", () => {
    const kept = [{ id: "underwear_1", wardrobe: "shelves" }, { id: "socks_3", wardrobe: "drawer" }];
    const tasks = generateWardrobeTasks([], kept);
    expect(tasks).toHaveLength(25);
    expect(tasks[2].placed).toEqual(kept);
    expect(tasks.filter(({ photo }) => getWardrobeLocation(photo) === "drawer")).toHaveLength(5);
  });

  it("rewards the finished wardrobe once, even when the last item took a retry", () => {
    const params = { sortVariant: "wardrobe" };
    const mode = withWardrobeCompletion(clothesSortMode, params);
    const tasks = generateClothesSortTasks([], params);
    let state = createSessionState(tasks, mode, "student", "clothes_basic", "1.1.0", [], null, true, 1, true, rewardPolicy(null, "all"));

    expect(handleAdvance(state)).toBe(state);
    for (let i = 0; i < tasks.length; i++) {
      if (i === tasks.length - 1) state = handleStreakReset(state, null, tasks[i].photo.id);
      state = handleAnswer(state, true, null, tasks[i].photo.id);
      expect(state.streakCount).toBe(0);
      expect(state.rewardEarnedCount).toBe(0);
      state = handleAdvance(state);
    }
    expect(state).toMatchObject({ taskIndex: 24, status: "deck_exhausted", rewardEarnedCount: 1, incorrectCount: 1 });
    expect(handleAdvance(state)).toBe(state);
  });

  it.each([
    { strict: true, lossMode: "one", remaining: 2 },
    { strict: true, lossMode: "all", remaining: 0 },
    { strict: false, lossMode: "all", remaining: 3 },
  ])("keeps the task after a mistake and applies $lossMode with strict=$strict", ({ strict, lossMode, remaining }) => {
    const [task] = generateClothesSortTasks([], {});
    let state = createSessionState([task], clothesSortMode, "student", "clothes_basic", "1.1.0", [], null, true, 1, strict, rewardPolicy(null, lossMode));
    state = { ...state, streakCount: 3 };
    state = handleStreakReset(state, null, task.photo.id);
    expect(state.taskIndex).toBe(0);
    expect(state.streakCount).toBe(remaining);
    state = handleStreakReset(state, null, task.photo.id);
    expect(state.streakCount).toBe(remaining);
    state = handleAdvance(handleAnswer(state, true, null, task.photo.id));
    expect(state.streakCount).toBe(remaining);
    expect(state.statistics).toMatchObject({ firstTotal: 1, firstCorrect: 0, corrected: 1 });
    expect(state.status).toBe("task_active");
    expect(state.taskIndex).toBe(0);
    state = handleAnswer(state, true, null, task.photo.id);
    expect(state.streakCount).toBe(remaining + 1);
    expect(state.statistics).toMatchObject({ firstTotal: 2, firstCorrect: 1, corrected: 1 });
  });
});
