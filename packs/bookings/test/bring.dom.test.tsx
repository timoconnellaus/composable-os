// @vitest-environment happy-dom
// What to bring on the screens (stage 179): a class that needs grip socks on the phone, the same
// parts on the website and on a booking there is already, the desk's list of what to hand over, the
// gym's house rules and where they are set up. The host's answers are the screen previews' made-up
// gym; every price and refusal here is one of them.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  busyDay,
  justMe,
  myWeek,
  timetableOf,
} from "../../../apps/screens/previews/data/bookings.ts";
import {
  bringHooks,
  houseRules,
  reformerNeeds,
  socksToBorrow,
} from "../../../apps/screens/previews/data/bring.ts";
import { type Answers, NOW } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { BringSetup } from "../blocks/bookings-bring-setup/setup.tsx";
import { HouseRules } from "../blocks/bookings-house-rules/house-rules.tsx";
import { TimetableScreen } from "../blocks/bookings-native-timetable/timetable-screen.tsx";
import { ClassGear, DeskGear } from "../blocks/bookings-one-to-one-parts/class-gear.tsx";
import { WhatToBring } from "../blocks/bookings-one-to-one-parts/what-to-bring.tsx";
import { type BookingsHooks, type BookingsOperations, gotIt, useBring } from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${NOW}Z`) });
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
  vi.useRealTimers();
});

const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
let drawn = 0;
async function draw(page: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(
      <QueryClientProvider key={++drawn} client={client}>
        {page}
      </QueryClientProvider>,
    ),
  );
  await settle();
}
const words = () => document.body.textContent ?? "";
const says = (text: string) => expect(words()).toContain(text);
const saysNo = (text: string) => expect(words()).not.toContain(text);
/** Presses the last thing whose words, or whose name for a screen reader, are these. */
async function press(what: string) {
  const all = [
    ...document.querySelectorAll<HTMLElement>("rn-pressable, button, [role=radio], [role=option]"),
  ];
  const named = (node: HTMLElement) => node.getAttribute("aria-label") ?? node.ariaLabel ?? "";
  const target =
    all.findLast((node) => node.textContent?.trim() === what || named(node) === what) ??
    all.findLast((node) => (node.textContent ?? "").includes(what));
  if (!target) throw new Error(`nothing to press says "${what}": ${words()}`);
  await act(async () => target.click());
  await settle();
}

const [first] = reformerNeeds.gear;
if (!first) throw new Error("the previews' class needs something");
/** The class when they have never said how they have the socks. */
const neverSaid = { ...reformerNeeds, gear: [{ ...first, start: null, last: false }] };

const everyMonday = {
  weekday: 1,
  minute: 960,
  may: true,
  repeatId: null,
  held: 0,
  dates: ["2026-03-02", "2026-03-09"].map((day, i) => ({
    classId: `cls_m${i}`,
    startsAt: `${day}T16:00:00.000Z`,
  })),
};

describe("a class that needs something, on the phone", () => {
  async function open(answers: Answers<BookingsOperations> = {}) {
    const sent: unknown[] = [];
    const bookings = bringHooks({
      "x.bookings.timetable": timetableOf(busyDay),
      "me.family": justMe,
      "x.bookings.mine": { ...myWeek, bookings: [] },
      "x.bookings.book": (input) => {
        sent.push(input);
        return { result: "booked", bookingId: "b_new", classId: "c", holderId: null };
      },
      ...answers,
    });
    await draw(<TimetableScreen bookings={bookings} />);
    await press("Kids Gymnastics");
    return sent;
  }

  it("starts from last time, says what it comes to, and takes it off for who has some", async () => {
    const sent = await open();
    says("Got grip socks?");
    says("Same as last time");
    says("Got your towel?");
    says("Free with your plan");
    says("Arrive 10 minutes early");
    says("Take phone calls outside");
    // Gear, then good to know, then the house rules.
    const at = ["Got grip socks?", "Good to know", "House rules"].map((s) => words().indexOf(s));
    expect(at).toEqual([...at].sort((a, b) => a - b));
    says("Book class · $3.00");
    await press("I have some");
    saysNo("· $3.00");
    await press("Book class");
    expect(sent).toMatchObject([{ gear: [{ item: "gear_socks", way: "own" }] }]);
  });

  it("does not book while a must-have is not said, and says which", async () => {
    const sent = await open({ "x.bookings.whatToBring": neverSaid });
    saysNo("Choose an option");
    await press("Book class");
    expect(sent).toEqual([]);
    says("Choose an option for grip socks first.");
    says("Choose an option.");
    await press("Buy$15.00");
    saysNo("Choose an option");
    await press("Book class · $15.00");
    expect(sent).toMatchObject([{ gear: [{ item: "gear_socks", way: "buy" }] }]);
  });

  it("booked every week, asks once and sends the answer for every week", async () => {
    const set: unknown[] = [];
    const sent = await open({
      "x.bookings.whatToBring": neverSaid,
      "x.bookings.repeatFor": everyMonday,
      "x.bookings.repeatSet": (input) => {
        set.push(input);
        return { result: "set", repeatId: "r_1", weekday: 1, minute: 960, dates: [] };
      },
    });
    await press("Every Monday");
    await press("Book every Monday");
    expect([sent, set]).toEqual([[], []]);
    says("Choose an option for grip socks first.");
    await press("Borrow$3.00");
    says("What you borrow is $3.00 each time, to pay at the desk.");
    await press("Book every Monday · $3.00");
    const gear = [{ item: "gear_socks", way: "borrow" }];
    expect([sent, set]).toMatchObject([[{ gear }], [{ gear }]]);
  });

  it("says it once for several dates too", async () => {
    const booked: unknown[] = [];
    await open({
      "x.bookings.whatToBring": neverSaid,
      "x.bookings.repeatFor": everyMonday,
      "x.bookings.bookDates": (input) => {
        booked.push(input);
        return { dates: [] };
      },
    });
    await press("Book the next dates");
    says("Choose an option for grip socks first.");
    await press("Borrow$3.00");
    await press("Book the next dates");
    says("What you borrow is $3.00 each time, to pay at the desk.");
    await press("Book 2 dates");
    expect(booked).toMatchObject([{ gear: [{ item: "gear_socks", way: "borrow" }] }]);
  });

  it("asks for no gear while they do not have what the class needs first", async () => {
    const needs = {
      words: "Needs Tumbling 1",
      met: false,
      message: "Kids Gymnastics needs Tumbling 1 first.",
      from: [],
    };
    await open({
      "x.bookings.timetable": timetableOf(busyDay.map((one) => ({ ...one, needs }))),
    });
    says("Kids Gymnastics needs Tumbling 1 first.");
    saysNo("Got grip socks?");
    says("Good to know");
  });

  it("shows nothing for a class that needs nothing, and sends nothing", async () => {
    const none = { ...reformerNeeds, gear: [], know: [], rules: [] };
    const sent = await open({ "x.bookings.whatToBring": none });
    saysNo("Good to know");
    saysNo("House rules");
    await press("Book class");
    expect(sent[0]).not.toHaveProperty("gear");
  });
});

function Mine({ bookings }: { bookings: BookingsHooks }) {
  const bring = useBring({ useState }, bookings, { bookingId: "b_1" });
  return (
    <>
      <WhatToBring bring={bring} />
      <p>{bring.line}</p>
    </>
  );
}

function Asking({ bookings }: { bookings: BookingsHooks }) {
  const bring = useBring({ useState }, bookings, { classId: "c_1" });
  const [on, setOn] = useState(false);
  return (
    <>
      <WhatToBring bring={bring} />
      <button type="button" aria-label="Go on" onClick={() => bring.ready() && setOn(true)} />
      {on ? "Went on" : null}
    </>
  );
}

describe("a booking there is, on the website", () => {
  it("changes what was said at once, and puts it back when the host refuses", async () => {
    const sent: unknown[] = [];
    const bookings = bringHooks({
      "x.bookings.whatToBring": socksToBorrow,
      "x.bookings.changeGear": (input) => {
        sent.push(input);
        return { result: "refused", reason: "closed", message: "It is too late to change it." };
      },
    });
    await draw(<Mine bookings={bookings} />);
    const on = () =>
      [...document.querySelectorAll("[role=radio]")].findIndex(
        (r) => r.getAttribute("aria-checked") === "true",
      );
    expect(on()).toBe(1);
    says("$3.00 to pay at the desk.");
    const own = document.querySelector<HTMLElement>("[role=radio]");
    await act(async () => own?.click());
    await settle();
    expect(sent).toEqual([{ bookingId: "b_1", gear: [{ item: "gear_socks", way: "own" }] }]);
    says("It is too late to change it.");
    expect(on()).toBe(1);
  });

  it("goes to the thing not said when somebody presses to book", async () => {
    const bookings = bringHooks({ "x.bookings.whatToBring": neverSaid });
    await draw(<Asking bookings={bookings} />);
    await press("Go on");
    says("Choose an option.");
    const own = document.querySelector<HTMLElement>("[role=radio]");
    expect(document.activeElement).toBe(own);
    await act(async () => own?.click());
    saysNo("Choose an option");
    await press("Go on");
    says("Went on");
  });

  it("cannot be changed once it is paid for", async () => {
    const paid = { ...socksToBorrow, paid: "with_booking" as const };
    await draw(<Mine bookings={bringHooks({ "x.bookings.whatToBring": paid })} />);
    says("$3.00 paid.");
    for (const radio of document.querySelectorAll("[role=radio]")) {
      expect(radio.hasAttribute("disabled") || radio.ariaDisabled === "true").toBe(true);
    }
  });
});

describe("a class's list", () => {
  const person = (id: string, name: string, over: object) => ({
    id,
    person: { id: `p_${id}`, name },
    state: "booked",
    gear: [],
    gearDue: 0,
    gearPaid: null,
    ...over,
  });
  const socks = (way: string | null) => ({
    item: "gear_socks",
    name: "Grip socks",
    must: true,
    way,
  });
  const list = {
    gearLine: "1 to borrow, 1 still to ask",
    bookings: [
      person("1", "Priya Nair", { gear: [socks("borrow")], gearDue: 3 }),
      person("2", "Sam Okoro", { gear: [socks("own")] }),
      person("3", "Mia Chen", { gear: [socks(null)] }),
      person("4", "Lee Park", { state: "waiting", gear: [socks("borrow")], gearDue: 3 }),
    ],
  } as never;

  it("tells a coach who needs what, and no money", async () => {
    await draw(<ClassGear list={list} />);
    says("1 to borrow, 1 still to ask");
    says("Grip socks to borrow");
    says("Grip socks: not asked yet");
    saysNo("Sam Okoro");
    saysNo("Lee Park");
    saysNo("$");
  });

  it("the desk marks it paid", async () => {
    const sent: unknown[] = [];
    const changed = vi.fn();
    const bookings = bringHooks({
      "x.bookings.gearPaid": (input) => {
        sent.push(input);
        return { result: "saved", due: 3, paid: "at_desk" };
      },
    });
    await draw(<DeskGear bookings={bookings} list={list} onChanged={changed} />);
    await press("Paid $3.00: Priya Nair");
    expect(sent).toEqual([{ bookingId: "1", paid: true }]);
    expect(changed).toHaveBeenCalled();
  });
});

describe("house rules", () => {
  it("are read by anyone, by where they apply, and are not there while there are none", async () => {
    await draw(<HouseRules bookings={bringHooks()} />);
    for (const { where, rules } of houseRules.groups) {
      says(where ?? "Everywhere");
      for (const { rule } of rules) says(rule);
    }
    await draw(<HouseRules bookings={bringHooks({ "x.bookings.houseRules": { groups: [] } })} />);
    expect(el.textContent).toBe("");
  });

  it("are added from the common ones with one press, each offered until it is used", async () => {
    const sent: unknown[] = [];
    const bookings = bringHooks({
      "x.bookings.houseRulesSave": (input) => {
        sent.push(input);
        return { ids: ["rule_new"] };
      },
    });
    await draw(<BringSetup bookings={bookings} />);
    says("Must have · bring your own, borrow for $3.00 or buy for $15.00");
    // It is one of theirs already.
    const ready = [...document.querySelectorAll("ul[aria-label] button")].map((b) => b.textContent);
    expect(ready).not.toContain("Keep chalk in the bucket");
    await press("Ask before you film anyone");
    expect(sent).toMatchObject([{ rules: [{ rule: "Ask before you film anyone" }] }]);
  });
});

describe("the question", () => {
  it("fits the name of the thing", () => {
    expect(["Grip socks", "Towel", "Compass", "GPS"].map((name) => gotIt(name))).toEqual([
      "Got grip socks?",
      "Got your towel?",
      "Got your compass?",
      "Got GPS?",
    ]);
    expect(["Grip socks", "Towel"].map((name) => gotIt(name, "Leo"))).toEqual([
      "Has Leo got grip socks?",
      "Has Leo got their towel?",
    ]);
  });
});
