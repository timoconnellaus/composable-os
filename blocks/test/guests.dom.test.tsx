// @vitest-environment happy-dom
// Bring a friend (stage 181) used as a member does, on the web and on the phone, over a fake host:
//   1. the free visits left, and who is coming with what they have still to do;
//   2. bringing somebody new sends who, what to and what it was said to cost, then hands over the link;
//   3. the host's no is said in its words, and there is nothing to press;
//   4. cancelling asks first.

import {
  ApiError,
  type GuestBrought,
  type GuestCheck,
  type GuestsHooks,
  type MyGuests,
} from "@composable-os/client";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { GuestsScreen } from "../native-guests/guests-screen.tsx";
import { YourGuests } from "../web-guests/guests.tsx";
import { inputs } from "./react-native-shim.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let host: HTMLElement;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
});

const CLASS = { object: "bookings.class", id: "cls_1" };
const MINE: MyGuests = {
  on: true,
  visits: false,
  memberThere: true,
  youngest: 16,
  free: [{ plan: "Unlimited", left: 1, of: 2, per: "month", again: "2027-04-01" }],
  to: [{ to: CLASS, title: "Reformer", startsAt: "2027-03-08T19:00:00.000Z", timezone: "UTC" }],
  coming: [
    {
      id: "gvs_1",
      name: "Nia Roberts",
      title: "Reformer",
      startsAt: "2027-03-08T19:00:00.000Z",
      allDay: false,
      timezone: "UTC",
      location: "Kestrel Lane Gym",
      record: CLASS,
      ready: false,
      emailed: true,
    },
  ],
  before: [],
};
const COST: GuestCheck["cost"] = {
  pay: "free",
  amount: null,
  currency: null,
  free: { left: 0, of: 2, per: "month" },
  pass: null,
};
const DONE: GuestBrought = {
  id: "gvs_2",
  name: "Tom",
  title: "Reformer",
  startsAt: "2027-03-08T19:00:00.000Z",
  bookedBoth: false,
  cost: COST,
  link: { sent: "member", url: "https://host.example.com/guest/gvs_2?token=t" },
};

function fake(no: ApiError | null = null) {
  const bring = vi.fn(async (_: unknown) => DONE);
  const cancel = vi.fn(async (_: unknown) => ({ id: "gvs_1" }));
  const answer = { isPending: false, error: null, refetch: vi.fn() };
  const hooks = {
    useGuests: () => ({ ...answer, data: MINE }),
    useGuestCheck: (input: unknown) => ({
      ...answer,
      error: input ? no : null,
      data: input && !no ? { title: "Reformer", bookBoth: false, cost: COST } : undefined,
    }),
    useBringGuest: () => ({ isPending: false, mutateAsync: bring }),
    useCancelGuest: () => ({ isPending: false, mutateAsync: cancel }),
    useGuestLink: () => ({ isPending: false, mutateAsync: vi.fn() }),
  } as unknown as GuestsHooks;
  return { hooks, bring, cancel };
}
function draw(what: ReactNode) {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root?.render(what));
}
const pressable = (words: string) => {
  const found = [
    ...host.querySelectorAll<HTMLElement>("button, [role=radio], label, rn-pressable"),
  ].find((b) => b.textContent?.includes(words));
  if (!found) throw new Error(`nothing says ${words}: ${host.textContent}`);
  return found;
};
const press = (words: string) => {
  const it = pressable(words);
  return act(async () => it.click());
};
/** Types into the box with this label, on the page or in the phone's stand-in. */
const write = (label: string, value: string) =>
  act(async () => {
    const said = [...host.querySelectorAll("label")].find((l) => l.textContent?.startsWith(label));
    const box = said && host.querySelector<HTMLInputElement>(`[id="${said.htmlFor}"]`);
    if (!box) {
      const type = [...inputs].find(([name]) => name.startsWith(label))?.[1];
      if (!type) throw new Error(`no box ${label}: ${[...inputs.keys()]}`);
      type(value);
      return;
    }
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, value);
    box.dispatchEvent(new Event("input", { bubbles: true }));
  });

const both = [
  ["the website", (hooks: GuestsHooks) => <YourGuests guests={hooks} />],
  [
    "the phone",
    (hooks: GuestsHooks) => <GuestsScreen guests={hooks} back="Account" onBack={() => {}} />,
  ],
] as const;

describe.each(both)("Bring a friend on %s", (_, screen) => {
  it("says the free visits left and who is coming", () => {
    draw(screen(fake().hooks));
    expect(host.textContent).toContain("1 left");
    expect(host.textContent).toMatch(/Start again on Thu,? 1 Apr/);
    expect(host.textContent).toContain("Nia Roberts");
  });

  it("books somebody new and gives the link to pass on", async () => {
    const { hooks, bring } = fake();
    draw(screen(hooks));
    await press("Bring someone");
    await write("First name", "Tom");
    await write("Mobile", "0400 000 111");
    await press("Reformer");
    expect(host.textContent).toContain("Free. After this, 0 of 2 free visits left this month.");
    expect(host.textContent).toContain(
      "You need to check in first, and they leave when you do. Guests are 16 and over.",
    );
    await press("Book them and send the link");
    expect(bring).toHaveBeenCalledWith({
      to: CLASS,
      guest: { firstName: "Tom", mobile: "0400 000 111" },
      expect: { pay: "free", amount: null },
    });
    expect(host.textContent).toContain("Tom is coming");
    expect(host.textContent).toContain("Send Tom this link, so they can sign before you come.");
  });

  it("says why not in the host's words, with nothing to press", async () => {
    const no = new ApiError(
      "limit_reached",
      "Tom has been 3 times this year. Tom can join, or buy a visit.",
      409,
    );
    const { hooks, bring } = fake(no);
    draw(screen(hooks));
    await press("Bring someone");
    await press("Reformer");
    expect(host.textContent).toContain("Tom can join, or buy a visit.");
    await press("Book them and send the link");
    expect(bring).not.toHaveBeenCalled();
  });
});

describe("Cancelling a guest", () => {
  it("asks first, on the website", async () => {
    const { hooks, cancel } = fake();
    draw(<YourGuests guests={hooks} />);
    await press("They aren't coming");
    expect(cancel).not.toHaveBeenCalled();
    expect(host.textContent).toContain("Cancel Nia Roberts's place? You keep yours.");
    await press("Cancel for Nia Roberts");
    expect(cancel).toHaveBeenCalledWith({ id: "gvs_1" });
  });

  it("asks first, on the phone", async () => {
    const { hooks, cancel } = fake();
    draw(<GuestsScreen guests={hooks} back="Account" onBack={() => {}} />);
    await press("Nia Roberts");
    await press("They aren't coming");
    await press("Cancel for Nia Roberts");
    expect(cancel).toHaveBeenCalledWith({ id: "gvs_1" });
    expect(host.textContent).toContain("Nia Roberts is no longer coming.");
  });
});
