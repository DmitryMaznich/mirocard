import {act} from "react";
import {createRoot} from "react-dom/client";
import {it, expect, vi} from "vitest";
import {useAppStore} from "@/core/store";
import {hashPin} from "@/shared/utils/pinHash";
import Verses from "./Verses";

it("requires a fresh adult PIN for each video and returns to the same verse step", async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const loadVideoById = vi.fn();
  vi.stubGlobal("YT", {
    Player: class {
      constructor(_, {events}) {
        this.loadVideoById = loadVideoById;
        queueMicrotask(() => events.onReady({target: this}));
      }
      unMute() {}
      destroy() {}
    },
  });
  const settings = useAppStore.getState().settings;
  const container = document.createElement("div");
  const root = createRoot(container);
  const get = s => container.querySelector(s);
  const click = s => act(() => get(s).click());
  const reward = () => [...container.querySelectorAll(".msr-menu button")].find(b => b.textContent.startsWith("Видеонаграда"));
  const request = () => act(() => reward().click());
  const enter = async digit => {
    for(let i=0;i<4;i++) await act(async () => get(".pin-key:nth-child("+digit+")").click());
  };
  const render = videos => root.render(<Verses Picture={()=>null} student={{id:"reader",rewardVideos:videos}}/>);
  try {
    useAppStore.setState({settings:{...settings,adultPinHash:null}});
    act(() => render(["https://youtu.be/aaaaaaaaaaa"]));
    expect(reward().disabled).toBe(true);
    const adultPinHash = await hashPin("1111");
    act(() => {
      useAppStore.setState({settings:{...settings,adultPinHash}});
      render([]);
    });
    expect(reward().disabled).toBe(true);
    act(() => render(["https://youtu.be/aaaaaaaaaaa"]));
    click(".msr-btn");
    expect(get(".verse-gap")).toBeTruthy();
    expect(get(".pin-gate")).toBeNull();
    request();
    await enter(2);
    await vi.waitFor(() => expect(get(".pin-gate__error").textContent).not.toBe(""));
    expect(get(".reward-modal__btn--watch")).toBeNull();
    click(".pin-gate__cancel");
    expect(get(".reward-modal__btn--watch")).toBeNull();
    request();
    await enter(1);
    await vi.waitFor(() => expect(get(".reward-modal__btn--watch")?.disabled).toBe(false));
    expect(loadVideoById).not.toHaveBeenCalled();
    click(".reward-modal__btn--watch");
    expect(loadVideoById).toHaveBeenCalledExactlyOnceWith("aaaaaaaaaaa");
    click(".video-reward-close");
    expect(get(".verse-gap")).toBeTruthy();
    expect(get(".msr-title").textContent).toBe("Кукла");
    request();
    expect(get(".pin-gate")).toBeTruthy();
    expect(get(".reward-modal__btn--watch")).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.unstubAllGlobals();
    useAppStore.setState({settings});
  }
});
