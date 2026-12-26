// @vitest-environment happy-dom
// A member gets in with the door code (native-get-in): the code while the host says yes, asked for
// again every 20 seconds; gone at once when the answer changes, when there is no signal past the
// time the host allows, and when the app is put away; each reason with its one step; the help when
// nobody is on.
import type { DoorCode, DoorHooks, DoorOpened, GetIn, OwnDoorCode } from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  doorCode,
  getInNow,
  linkedNow,
  owes,
  ownDoorCode,
} from "../../apps/screens/previews/data/getting-in.ts";
import { GetInButton } from "../native-get-in/get-in-button.tsx";
import { GetInScreen, type GetInScreenProps } from "../native-get-in/get-in-screen.tsx";
import { appState, opened } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const refetch = vi.fn();
const ask = vi.fn<() => Promise<DoorCode>>();
const open = vi.fn<(input: unknown) => Promise<DoorOpened>>();
const own = vi.fn<(input: unknown) => Promise<OwnDoorCode>>();
let unmount = () => {};
beforeEach(() => {
  vi.useFakeTimers();
  ask.mockReset().mockResolvedValue(doorCode);
  open.mockReset().mockResolvedValue({ result: "open", reason: null });
  own.mockReset().mockResolvedValue(ownDoorCode);
});
afterEach(() => {
  unmount();
  refetch.mockClear();
  vi.useRealTimers();
});

const hooks = (data: GetIn | undefined, isPending = false) =>
  ({
    useGetIn: () => ({ data, isPending, error: null, refetch }),
    useDoorCode: () => ({ mutateAsync: ask }),
    useOpenDoor: () => ({ mutateAsync: open }),
    useOwnDoorCode: () => ({ mutateAsync: own }),
  }) as unknown as DoorHooks;
const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

async function draw(node: ReactNode) {
  const el = document.createElement("div");
  document.body.append(el);
  const root = createRoot(el);
  await act(async () => root.render(node));
  unmount = () => {
    act(() => root.unmount());
    el.remove();
  };
  return el;
}
const screen = (data: GetIn | undefined, more: Partial<GetInScreenProps> = {}, isPending = false) =>
  draw(<GetInScreen door={hooks(data, isPending)} back="Home" onBack={() => {}} {...more} />);
const press = (el: HTMLElement, words: string) =>
  act(async () => {
    const target = [...el.querySelectorAll<HTMLElement>("rn-pressable")].find((n) =>
      n.textContent?.includes(words),
    );
    if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
    target.click();
  });

describe("the door code", () => {
  it("shows in big figures, and what to know when nobody is on", async () => {
    const text = (await screen(getInNow)).textContent;
    expect(text).toContain("4417#");
    expect(text).toContain("Don't pass it on");
    expect(text).not.toContain("counts as a warning");
    expect(text).toContain("Need help now? Call 000.");
    expect(text).toContain("Call us after hours");
    expect(text).toContain("DefibrillatorOn the wall by the front desk");
    expect(text).toContain("Address to give14 Kestrel Lane");
  });

  it("the first time says what bringing someone in leads to", async () => {
    ask.mockResolvedValue({
      ...doorCode,
      warning: "Coming in with someone who isn't a member counts as a warning.",
    });
    const el = await screen({ ...getInNow, help: null, nobodyOn: false });
    expect(el.textContent).toContain(
      "Coming in with someone who isn't a member counts as a warning.",
    );
    expect(el.textContent).not.toContain("Nobody is on");
  });

  it("goes when they are stopped, with the screen already open", async () => {
    const el = await screen(getInNow);
    expect(el.textContent).toContain("4417#");
    ask.mockResolvedValue({
      code: null,
      showFor: null,
      warning: null,
      reason: { ...owes, code: "on_hold", step: "message", words: "You can't come in just now." },
    });
    await pass(20_000);
    expect(el.textContent).not.toContain("4417#");
    expect(el.textContent).toContain("The door won't open yetYou can't come in just now.");
  });

  it("a new code replaces the old one", async () => {
    const el = await screen(getInNow);
    ask.mockResolvedValue({ ...doorCode, code: "9021*" });
    await pass(20_000);
    expect(el.textContent).toContain("9021*");
    expect(el.textContent).not.toContain("4417#");
  });

  it("with no signal it stays only as long as the host allows, and comes back by itself", async () => {
    const el = await screen(getInNow);
    ask.mockRejectedValue(new Error("offline"));
    await pass(29_000);
    expect(el.textContent).toContain("4417#");
    await pass(1_500);
    expect(el.textContent).not.toContain("4417#");
    expect(el.textContent).toContain("We could not check the door");
    ask.mockResolvedValue(doorCode);
    await pass(20_000);
    expect(el.textContent).toContain("4417#");
  });

  it("is off the screen while the app is put away, even when an answer comes then", async () => {
    let answer: (code: DoorCode) => void = () => {};
    const el = await screen(getInNow);
    ask.mockReturnValue(new Promise((done) => (answer = done)));
    await pass(20_000);
    await act(async () => appState.change("background"));
    expect(el.textContent).not.toContain("4417#");
    await act(async () => answer(doorCode));
    expect(el.textContent).not.toContain("4417#");
    ask.mockResolvedValue(doorCode);
    await act(async () => appState.change("active"));
    expect(el.textContent).toContain("4417#");
  });
});

describe("the door won't open yet", () => {
  const stopped = (step: typeof owes.step) =>
    ask.mockResolvedValue({
      code: null,
      showFor: null,
      warning: null,
      reason: { ...owes, step },
    });

  it("money owed: what is owed and the way to pay", async () => {
    stopped("pay");
    const pay = vi.fn();
    const el = await screen({ ...getInNow, comeIn: false }, { steps: { pay } });
    expect(el.textContent).toContain("Open, nobody on");
    expect(el.textContent).toContain("Staffed from");
    expect(el.textContent).toContain("You owe $64.00. Pay it to get in.");
    await press(el, "See what to pay");
    expect(pay).toHaveBeenCalled();
  });

  it("a date of birth is given here, and then it is asked again", async () => {
    stopped("birth_date");
    const give = { mutateAsync: vi.fn(async () => ({})), reset: vi.fn() };
    const el = await screen(getInNow, { birthDate: { useGiveBirthDate: () => give } });
    await press(el, "Add your date of birth");
    expect(el.textContent).toContain("Your date of birth");
    expect(el.textContent).toContain("We only ask once.");
  });

  it("a step the app has no way to take has no button", async () => {
    stopped("wait");
    expect((await screen(getInNow)).querySelectorAll("rn-pressable").length).toBe(3);
  });

  it("no signal at all, and one more try", async () => {
    const el = await screen(undefined);
    await press(el, "Try again");
    expect(refetch).toHaveBeenCalled();
  });
});

describe("where a tablet lets them in", () => {
  it("draws their own code, and asks for no door code", async () => {
    const el = await screen({ ...getInNow, way: "tablet" }, { ownCode: () => "Their own code" });
    expect(el.textContent).toBe("Their own code");
    expect(ask).not.toHaveBeenCalled();
  });
});

describe("a door that opens by itself", () => {
  const at = { lat: -33.9, lng: 151.2, accuracy: 12 };
  const where = vi.fn(async () => at as typeof at | "refused" | null);
  beforeEach(() => void where.mockReset().mockResolvedValue(at));

  it("asks where the phone is on the press and not before, opens, and says so for a while", async () => {
    const el = await screen(linkedNow, { where });
    expect(where).not.toHaveBeenCalled();
    expect(ask).not.toHaveBeenCalled();
    await press(el, "Open the door");
    expect(open).toHaveBeenCalledExactlyOnceWith({ door: "drl_1", at });
    expect(el.textContent).toContain("Door openFront door");
    await pass(6_000);
    expect(el.textContent).not.toContain("Door open");
  });

  it("away from it: move closer", async () => {
    open.mockResolvedValue({ result: "far", reason: null });
    const el = await screen(linkedNow, { where });
    await press(el, "Open the door");
    expect(el.textContent).toContain("Move closer to the door");
    expect(el.textContent).not.toContain("Door open");
  });

  it("stopped since the screen was drawn: the reason, and the host is asked again", async () => {
    open.mockResolvedValue({ result: "no", reason: owes });
    const el = await screen(linkedNow, { where });
    await press(el, "Open the door");
    expect(el.textContent).toContain("The door won't open yetYou owe $64.00. Pay it to get in.");
    expect(refetch).toHaveBeenCalled();
  });

  it("a phone that may not say where it is: nothing is opened, and how to change that", async () => {
    where.mockResolvedValue("refused");
    const el = await screen(linkedNow, { where });
    await press(el, "Open the door");
    expect(open).not.toHaveBeenCalled();
    await press(el, "Open settings");
    expect(opened).toContain("settings");
    where.mockResolvedValue(null);
    await press(el, "Open the door");
    expect(open).not.toHaveBeenCalled();
    expect(el.textContent).toContain("Your phone can't tell where you are yet.");
  });

  it("a door that can't be reached says so in the host's words", async () => {
    open.mockRejectedValue({
      code: "conflict",
      message: "The door can't be reached right now. Try again in a minute.",
    });
    const el = await screen(linkedNow, { where });
    await press(el, "Open the door");
    expect(el.textContent).toContain("The door can't be reached right now.");
  });

  it("more than one door: each by its name", async () => {
    const doors = [...linkedNow.doors, { id: "drl_2", name: "Sauna" }];
    const el = await screen({ ...linkedNow, doors }, { where });
    await press(el, "Open Sauna");
    expect(open).toHaveBeenCalledWith({ door: "drl_2", at });
  });

  it("a code of their own shows when asked for, and a new one is asked for once", async () => {
    const el = await screen(linkedNow, { where });
    expect(own).not.toHaveBeenCalled();
    await press(el, "Show my code");
    expect(own).toHaveBeenLastCalledWith({});
    expect(el.textContent).toContain("730518");
    own.mockResolvedValue({ ...ownDoorCode, code: "118264", fresh: true });
    await press(el, "Get a new code");
    expect(own).toHaveBeenLastCalledWith({ another: true });
    expect(el.textContent).toContain("118264");
    expect(el.textContent).toContain("the doors may need a minute to know it");
    await pass(20_000);
    expect(own).toHaveBeenLastCalledWith({});
    await act(async () => appState.change("background"));
    expect(el.textContent).not.toContain("118264");
  });

  it("a stopped card is named, and an app that can't say where it is offers no door", async () => {
    const el = await screen({ ...linkedNow, ownCode: false });
    expect(el.textContent).toContain(
      "Card 0412 stopped28 Feb 2026. Ask staff if you need another.",
    );
    expect(el.textContent).not.toContain("Open the door");
    expect(el.textContent).toContain("Use your card or fob");
  });
});

describe("the button", () => {
  it("shows only when the host says so, and opens the screen", async () => {
    const show = vi.fn();
    const none = await draw(
      <GetInButton door={hooks({ ...getInNow, button: false })} back="Home" show={show} />,
    );
    expect(none.textContent).toBe("");
    unmount();
    const el = await draw(<GetInButton door={hooks(getInNow)} back="Home" show={show} />);
    await press(el, "Get in");
    expect(show).toHaveBeenCalledTimes(1);
  });
});
