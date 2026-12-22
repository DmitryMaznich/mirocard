import { act, useState } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import PlanTodayEditor from "./PlanTodayEditor.jsx";
import WeekPlanEditor from "./WeekPlanEditor.jsx";
import DailyOrientationRenderer from "@/topics/renderers/daily_orientation/index.jsx";
import { useAppStore } from "@/core/store";

// A phone and the wall tablet share one account document; this fake account
// stands in for the server between them.
function fakeAccount() {
  const store = new Map();
  return {
    store,
    kv: {
      list: vi.fn(async (prefix) => [...store].filter(([key]) => key.startsWith(prefix)).map(([key, value]) => ({ key, value }))),
      put: vi.fn(async (key, value) => { store.set(key, JSON.parse(JSON.stringify(value))); }),
    },
  };
}

describe("PlanTodayEditor — a change from the phone reaches the wall", () => {
  let roots = [];
  afterEach(() => {
    for (const { root, el } of roots) { act(() => root.unmount()); el.remove(); }
    roots = [];
    vi.useRealTimers();
    window.localStorage.clear();
  });

  async function mount(node) {
    const el = document.createElement("div");
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => root.render(node));
    roots.push({ root, el });
    return el;
  }

  it("switches today's school off on the phone; the wall shows it crossed out after its next check", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date(2026, 9, 7, 8, 0)); // a Wednesday
    const params = { weeklyPlan: "Ср: 🏫 Школа [утро], 📚 Занимаемся [вечер], 🛏️ Спать [ночь]" };
    const student = { id: "s1", importantDates: [] };
    const account = fakeAccount();

    const phone = await mount(<PlanTodayEditor params={params} student={student} kv={account.kv} />);
    const school = Array.from(phone.querySelectorAll(".dos-today__item")).find((b) => b.textContent.includes("Школа"));
    await act(async () => school.click());
    expect(school.getAttribute("aria-pressed")).toBe("true");
    expect(account.store.get("daily_orientation:plan:s1").days["2026-10-07"].off).toEqual(["школа"]);

    // The wall: a different device, so nothing of the phone's in its storage.
    window.localStorage.clear();
    useAppStore.setState({ activeStudentId: "s1", students: [student] });
    const wall = await mount(<DailyOrientationRenderer sessionParams={params} soundEnabled={false} accountKv={account.kv} />);
    await act(async () => {});
    const first = wall.querySelector(".daily-orientation__myday-part--morning .daily-orientation__myday-item");
    expect(first.classList.contains("daily-orientation__myday-item--cancelled")).toBe(true);
    expect(first.textContent).toContain("НЕ БУДЕТ");
  });

  // Once or every week, like an alarm clock (2026-12-21).
  function Week({ initial, account, onPlan }) {
    const [params, setParams] = useState({ weeklyPlan: initial, planPhotos: "" });
    return (
      <WeekPlanEditor
        weeklyPlan={params.weeklyPlan}
        planPhotos={params.planPhotos}
        onChange={(next) => { onPlan?.(next.weeklyPlan); setParams(next); }}
        student={{ id: "s1" }}
        kv={account.kv}
      />
    );
  }
  const byText = (el, text) => Array.from(el.querySelectorAll("button")).find((b) => b.textContent.startsWith(text));
  const byLabel = (el, label) => Array.from(el.querySelectorAll("button")).find((b) => b.getAttribute("aria-label") === label);
  const days = (account) => account.store.get("daily_orientation:plan:s1").days;

  it("«Убрать» → «Только 9 октября» switches the event off for that Friday only and shows it on the event", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date(2026, 9, 7, 8, 0)); // Wednesday 7 October
    const account = fakeAccount();
    const plans = [];
    const el = await mount(<Week initial="Пт: 🏫 Школа [утро], 🛏️ Спать [ночь]" account={account} onPlan={(plan) => plans.push(plan)} />);
    await act(async () => byLabel(el, "Школа: изменить").click());
    await act(async () => byText(el, "Убрать").click());
    await act(async () => byText(el, "Только 9 октября").click());
    expect(days(account)["2026-10-09"].off).toEqual(["школа"]);
    expect(plans).toEqual([]); // the weekly plan itself is untouched
    const chip = el.querySelector(".dos-plan__chip--off");
    expect(chip.textContent).toContain("Школа");
    expect(chip.textContent).toContain("не будет 9 окт");
    // Tap it again: «Вернуть на …» brings it back.
    await act(async () => byLabel(el, "Школа: изменить").click());
    await act(async () => byText(el, "Вернуть на 9 окт").click());
    expect(days(account)["2026-10-09"].off).toEqual([]);
    expect(el.querySelector(".dos-plan__chip--off")).toBeNull();
  });

  it("«Другие дни…» switches off several of the next such days; «Из всех недель» removes it from the plan", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date(2026, 9, 7, 8, 0));
    const account = fakeAccount();
    const plans = [];
    const el = await mount(<Week initial="Пт: 🏫 Школа [утро], 👟 Спорт [день]" account={account} onPlan={(plan) => plans.push(plan)} />);
    await act(async () => byLabel(el, "Спорт: изменить").click());
    await act(async () => byText(el, "Убрать").click());
    await act(async () => byText(el, "Другие дни").click());
    const dates = Array.from(el.querySelectorAll(".dos-plan__date")).map((b) => b.firstChild.textContent);
    expect(dates).toEqual(["9 октября", "16 октября", "23 октября", "30 октября"]);
    await act(async () => byText(el, "16 октября").click());
    await act(async () => byText(el, "23 октября").click());
    expect(days(account)["2026-10-16"].off).toEqual(["спорт"]);
    expect(days(account)["2026-10-23"].off).toEqual(["спорт"]);
    expect(days(account)["2026-10-09"]).toBeUndefined();
    await act(async () => byText(el, "Из всех недель").click());
    expect(plans.at(-1)).not.toContain("Спорт");
  });

  it("«+» → «Только 9 окт.» adds an event for that Friday only; «Каждую неделю» makes it weekly", async () => {
    vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] });
    vi.setSystemTime(new Date(2026, 9, 7, 8, 0));
    const account = fakeAccount();
    const plans = [];
    const el = await mount(<Week initial="Пт: 🏫 Школа [утро]" account={account} onPlan={(plan) => plans.push(plan)} />);
    await act(async () => byLabel(el, "Добавить дело: Пятница").click());
    expect(el.querySelector(".dos-plan__often [aria-checked='true']").textContent).toBe("Каждую неделю");
    await act(async () => byText(el, "Только 9 окт").click());
    const input = el.querySelector("#dos-plan-new");
    const setValue = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
    await act(async () => { setValue.call(input, "Бабушка"); input.dispatchEvent(new Event("input", { bubbles: true })); });
    await act(async () => byText(el, "Добавить").click());
    expect(plans).toEqual([]);
    expect(days(account)["2026-10-09"].added).toEqual([expect.objectContaining({ text: "Бабушка" })]);
    const once = el.querySelector(".dos-plan__chip--once");
    expect(once.textContent).toContain("только 9 окт");

    await act(async () => byLabel(el, "Бабушка: изменить").click());
    await act(async () => Array.from(el.querySelectorAll(".dos-plan__actions button")).find((b) => b.textContent === "Каждую неделю").click());
    expect(plans.at(-1)).toContain("Бабушка");
    expect(days(account)["2026-10-09"].added).toEqual([]);
    expect(el.querySelector(".dos-plan__chip--once")).toBeNull();
  });

  it("shows nothing without a student", async () => {
    const el = await mount(<PlanTodayEditor params={{}} student={null} kv={fakeAccount().kv} />);
    expect(el.textContent).toBe("");
  });
});
