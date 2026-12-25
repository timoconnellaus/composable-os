// @vitest-environment happy-dom
// The native base layer's parts (stage 95), pressed as a person
// presses them (happy-dom under Node; React Native drawn by react-native-shim.tsx): rows that tick,
// count and choose, the segments, the keypad and the number its keys leave, a notice's one press, a
// session's item and its sets, a run's stop, and the photo and camera of the coach's path.
import { act, createElement, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { Camera } from "../native-base/camera.tsx";
import { CheckRow } from "../native-base/check-row.tsx";
import { CountRow } from "../native-base/count-row.tsx";
import { Fact } from "../native-base/fact.tsx";
import { ItemRow } from "../native-base/item-row.tsx";
import { Keypad, type KeypadKey, keypadNext } from "../native-base/keypad.tsx";
import { StopPin } from "../native-base/map-markers.tsx";
import { Notice, NoticeBar } from "../native-base/notice.tsx";
import { OptionRow } from "../native-base/option-row.tsx";
import { Photo } from "../native-base/photo.tsx";
import { PullUpSheet } from "../native-base/pull-up-sheet.tsx";
import { RunStop } from "../native-base/run-stop.tsx";
import { Segments } from "../native-base/segments.tsx";
import { SessionItem } from "../native-base/session-item.tsx";
import { SetRow } from "../native-base/set-row.tsx";
import { Step, StepTrack } from "../native-base/step-track.tsx";
import { presses } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  presses.length = 0;
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});
const draw = (node: ReactNode) => act(() => root.render(node));
const all = (selector: string) => [...host.querySelectorAll<HTMLElement>(selector)];
const one = (selector: string) => {
  const found = host.querySelector<HTMLElement>(selector);
  if (!found) throw new Error(`nothing matches ${selector}`);
  return found;
};
/** The camera's view, which the screen gives the part. */
const Viewfinder = () => createElement("rn-camera-view");
const click = (el: HTMLElement) => act(() => el.click());

describe("rows that are pressed", () => {
  it("Fact is pressed only when given a press: a phone to call, as a link with its words", () => {
    let called = 0;
    draw(<Fact pressable label="Phone" value="0405 555 334" onPress={() => called++} />);
    expect(presses.map((p) => p.text)).toEqual(["Phone0405 555 334"]);
    expect(one("[data-role=link]")).toBeTruthy();
    act(() => presses[0]?.onPress());
    expect(called).toBe(1);
    presses.length = 0;
    draw(<Fact label="Window" value="8 to 10 am" />);
    expect(presses).toEqual([]);
    expect(host.querySelector("[data-role=link]")).toBeNull();
  });

  it("CheckRow is a checkbox: not ticked, ticked, and partly for a problem, which it says", () => {
    let pressed = 0;
    const row = (state: "waiting" | "checked" | "problem", mark?: string) => (
      <CheckRow
        state={state}
        quantity="20"
        title="PVC trap 50 mm"
        detail="Bin A3"
        mark={mark}
        onPress={() => pressed++}
      />
    );
    draw(row("waiting"));
    expect(one("[data-role=checkbox]").dataset.checked).toBe("false");
    click(one("[data-role=checkbox]"));
    expect(pressed).toBe(1);
    draw(row("checked"));
    expect(one("[data-role=checkbox]").dataset.checked).toBe("true");
    draw(row("problem", "18 arrived, 2 short"));
    expect(one("[data-role=checkbox]").dataset.checked).toBe("mixed");
    expect(host.textContent).toContain("18 arrived, 2 short");
  });

  it("CountRow shows the count once counted, and opens the count on a press", () => {
    let opened = 0;
    draw(
      <CountRow state="counted" title="Flexi hose 450 mm" count="12" onPress={() => opened++} />,
    );
    expect(host.textContent).toContain("12");
    click(one("[data-role=button]"));
    expect(opened).toBe(1);
  });

  it("OptionRow is a radio button, chosen or not; ItemRow a button that opens", () => {
    const chosen: string[] = [];
    draw(
      <>
        <OptionRow title="Van 1" selected onPress={() => chosen.push("van-1")} />
        <OptionRow title="Van 2" onPress={() => chosen.push("van-2")} />
        <ItemRow title="88 Marion Street" onPress={() => chosen.push("job")} />
      </>,
    );
    const radios = all("[data-role=radio]");
    expect(radios.map((r) => r.dataset.checked)).toEqual(["true", "false"]);
    click(radios[1] as HTMLElement);
    click(one("[data-role=button]"));
    expect(chosen).toEqual(["van-2", "job"]);
  });

  it("a row with nothing to do on a press cannot be pressed", () => {
    draw(<ItemRow title="88 Marion Street" />);
    expect(presses).toEqual([]);
  });
});

describe("Segments", () => {
  const segments = [
    { key: "low", label: "Low 3" },
    { key: "all", label: "All parts 15" },
    { key: "open", label: "Not counted 9" },
  ] as const;

  it("are tabs, the current one selected, and change on a press of another", () => {
    const changed: string[] = [];
    draw(<Segments segments={segments} current="all" onChange={(key) => changed.push(key)} />);
    const tabs = all("[data-role=tablist] > [data-role=tab]");
    expect(tabs.map((t) => t.textContent)).toEqual(["Low 3", "All parts 15", "Not counted 9"]);
    expect(tabs.map((t) => t.dataset.selected)).toEqual(["false", "true", "false"]);
    click(tabs[1] as HTMLElement);
    click(tabs[2] as HTMLElement);
    expect(changed).toEqual(["open"]);
  });

  it("draw two when given two", () => {
    draw(<Segments segments={[segments[0], segments[1]]} current="low" onChange={() => {}} />);
    expect(all("[data-role=tab]").map((t) => t.dataset.selected)).toEqual(["true", "false"]);
  });
});

describe("Keypad", () => {
  it("sends each key pressed, with delete named for a screen reader", () => {
    const keys: KeypadKey[] = [];
    draw(<Keypad deleteLabel="Delete" onKey={(key) => keys.push(key)} />);
    const labels = all("[data-role=button]").map((k) => k.dataset.label);
    expect(labels).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "Delete"]);
    click(one('[data-label="7"]'));
    click(one('[data-label="0"]'));
    click(one('[data-label="Delete"]'));
    expect(keys).toEqual(["7", "0", "delete"]);
    expect(one('[data-label="Delete"]').querySelector("[data-icon=delete]")).not.toBeNull();
  });

  it("keypadNext adds a digit, replaces a lone 0, stops at the most digits, and deletes to 0", () => {
    expect(keypadNext("0", "7")).toBe("7");
    expect(keypadNext("7", "0")).toBe("70");
    expect(keypadNext("0", "0")).toBe("0");
    expect(keypadNext("70", "delete")).toBe("7");
    expect(keypadNext("7", "delete")).toBe("0");
    expect(keypadNext("0", "delete")).toBe("0");
    expect(keypadNext("123456", "7")).toBe("123456");
    expect(keypadNext("12", "3", 2)).toBe("12");
    expect(keypadNext("", "4")).toBe("4");
  });
});

describe("Notice", () => {
  it("says what happened and offers its one press", () => {
    let undone = 0;
    draw(
      <Notice message="1 PVC trap 50 mm used from Van 1" action="Undo" onAction={() => undone++} />,
    );
    expect(host.textContent).toContain("1 PVC trap 50 mm used from Van 1");
    expect(presses.map((p) => p.text)).toEqual(["Undo"]);
    click(one("[data-role=button]"));
    expect(undone).toBe(1);
  });

  it("draws no press when it has none, and a NoticeBar passes its press on", () => {
    draw(<Notice tone="failed" message="Not sent" hasAction={false} />);
    expect(all("[data-role=button]")).toEqual([]);
    let again = 0;
    draw(<NoticeBar message="Not sent" action="Try again" noticeOnAction={() => again++} />);
    click(one("[data-role=button]"));
    expect(again).toBe(1);
  });
});

describe("a session's parts", () => {
  it("SessionItem says whether it is open, and opens on a press", () => {
    let toggled = 0;
    const item = (open: boolean) => (
      <SessionItem
        open={open}
        label="A1"
        title="Front lever"
        facts="3 sets of 8 s"
        onToggle={() => toggled++}
        {...(open
          ? {
              content: <SetRow state="next" number="1" value="8" unit="s" tickLabel="Set 1 done" />,
            }
          : {})}
      />
    );
    draw(item(false));
    expect(one("[data-role=button]").dataset.expanded).toBe("false");
    click(one("[data-role=button]"));
    expect(toggled).toBe(1);
    draw(item(true));
    expect(one("[data-role=button]").dataset.expanded).toBe("true");
    expect(one("[data-role=checkbox]").dataset.label).toBe("Set 1 done");
  });

  it("SetRow's box logs the set and its target changes what was done", () => {
    const did: string[] = [];
    const row = (state: "next" | "done") => (
      <SetRow
        state={state}
        number="1"
        value="8"
        unit="s"
        tickLabel="Set 1 done"
        targetLabel="Change set 1"
        onTick={() => did.push("tick")}
        onTarget={() => did.push("target")}
      />
    );
    draw(row("next"));
    expect(one("[data-role=checkbox]").dataset.checked).toBe("false");
    click(one("[data-role=checkbox]"));
    // The target is heard as what it shows, then what a press does.
    click(one('[data-label="8 s, Change set 1"]'));
    expect(did).toEqual(["tick", "target"]);
    draw(row("done"));
    expect(one("[data-role=checkbox]").dataset.checked).toBe("true");
  });

  it("StepTrack gives each step the same share of its width, and is heard as its label", () => {
    draw(
      <StepTrack
        label="Step 2 of 3"
        steps={
          <>
            <Step state="done" />
            <Step state="current" />
            <Step state="planned" />
          </>
        }
      />,
    );
    // The track's row of steps holds one cell a step.
    const row = host.querySelector("rn-view > rn-view");
    expect(row?.children.length).toBe(3);
    expect(one("[data-role=image]").dataset.label).toBe("Step 2 of 3");
    draw(<StepTrack steps={<Step state="current" />} />);
    expect(host.querySelector("[data-role=image]")).toBeNull();
  });
});

describe("a run's parts", () => {
  it("RunStop shows its number until it is done, then a tick, and opens on a press", () => {
    let opened = 0;
    const stop = (state: "next" | "done") => (
      <RunStop
        state={state}
        number="2"
        place="88 Marion Street, Leichhardt"
        time="8:00 am"
        detail="Blocked kitchen sink"
        status="Window 8 to 10 am"
        onPress={() => opened++}
      />
    );
    draw(stop("next"));
    expect(host.textContent).toContain("288 Marion Street");
    expect(host.querySelector("rn-svg-path")).toBeNull();
    click(one("[data-role=button]"));
    expect(opened).toBe(1);
    draw(stop("done"));
    expect(host.textContent?.startsWith("88 Marion Street")).toBe(true);
    expect(host.querySelector("rn-svg-path")).not.toBeNull();
  });

  it("StopPin is an image with its label when given one, and its number until done", () => {
    draw(<StopPin state="later" number="3" label="Stop 3, 12 Hill Road" />);
    expect(one("[data-role=image]").dataset.label).toBe("Stop 3, 12 Hill Road");
    expect(host.textContent).toBe("3");
    draw(<StopPin state="done" number="3" />);
    expect(host.textContent).toBe("");
    expect(host.querySelector("[data-role=image]")).toBeNull();
  });

  it("PullUpSheet's handle is a press that says what it does", () => {
    let pulled = 0;
    draw(<PullUpSheet handleLabel="Show the run" onHandle={() => pulled++} content="3 stops" />);
    click(one('[data-label="Show the run"]'));
    expect(pulled).toBe(1);
    expect(host.textContent).toContain("3 stops");
    // With nothing to pull it, the handle is only drawn: not a button with no name.
    draw(<PullUpSheet content="3 stops" />);
    expect(host.querySelector("[data-role=button]")).toBeNull();
  });
});

describe("Photo and Camera (the coach's path)", () => {
  it("Photo draws the picture at its address, or the subject's figure while there is none", () => {
    draw(<Photo subject="body" label="Front, 3 March" />);
    expect(one("[data-role=image]").dataset.label).toBe("Front, 3 March");
    expect(host.querySelector("rn-image")).toBeNull();
    draw(<Photo subject="body" uri="https://host.example/photos/1" label="Front, 3 March" />);
    expect(one("rn-image").dataset.uri).toBe("https://host.example/photos/1");
  });

  it("Camera has one press, the shutter: nothing opens the phone's photo library", () => {
    let taken = 0;
    draw(
      <Camera subject="position" label="Take picture" onShutter={() => taken++}>
        <Viewfinder />
      </Camera>,
    );
    expect(presses.length).toBe(1);
    expect(all("[data-role=button]").map((b) => b.dataset.label)).toEqual(["Take picture"]);
    click(one("[data-role=button]"));
    expect(taken).toBe(1);
    expect(host.querySelector("rn-camera-view")).not.toBeNull();
  });

  it("Camera draws the figure over its view only when asked", () => {
    const figures = () => host.querySelectorAll("rn-view rn-view rn-view rn-view").length;
    draw(<Camera subject="body" label="Take picture" />);
    expect(figures()).toBe(7);
    draw(<Camera subject="body" ghost={false} label="Take picture" />);
    expect(figures()).toBe(0);
  });
});
