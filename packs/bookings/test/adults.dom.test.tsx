// @vitest-environment happy-dom
// An adult with a child on the screens (stage 167): who is asked for when the host says one is
// needed, what is sent back with the booking, the business's words to tick, and who comes with whom
// on the lists. What the host refuses is tested against the real host
// (apps/runner/test/bookings-adults.test.ts).
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  busyDay,
  deskDay,
  family,
  foundPeople,
  hiitRoster,
  myWeek,
  timetableOf,
} from "../../../apps/screens/previews/data/bookings.ts";
import { reformerNeeds } from "../../../apps/screens/previews/data/bring.ts";
import { type Answers, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { ClassList } from "../blocks/bookings-class-list/class-list.tsx";
import { FrontDesk } from "../blocks/bookings-desk/desk.tsx";
import { ClassListScreen } from "../blocks/bookings-native-class-list/class-list-screen.tsx";
import { TimetableScreen } from "../blocks/bookings-native-timetable/timetable-screen.tsx";
import { MyBookings } from "../blocks/bookings-timetable/my-bookings.tsx";
import { Timetable } from "../blocks/bookings-timetable/timetable.tsx";
import {
  adultFact,
  adultMostWords,
  adultStill,
  adultUnderWords,
  agreeFirstWords,
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  comingFact,
  createBookingsHooks,
  withAdultLine,
} from "../client/index.ts";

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
const words = () => document.body.textContent ?? "";
async function until<T>(what: string, read: () => T | null | undefined | false): Promise<T> {
  for (let tries = 0; tries < 100; tries++) {
    const found = read();
    if (found) return found;
    await settle();
  }
  throw new Error(`no ${what} in: ${words()}`);
}
const says = (text: string) => until(`"${text}"`, () => words().includes(text));
const PRESSED = "button, rn-pressable, [role=button], [role=option], [role=radio]";
const labelOf = (node: Element) =>
  node.getAttribute("aria-label") ?? node.getAttribute("data-label") ?? node.textContent ?? "";
/** Presses the last thing with exactly these words, else that has them. */
async function press(name: string) {
  const target = await until(`"${name}" to press`, () => {
    const all = [...document.querySelectorAll<HTMLElement>(PRESSED)];
    return (
      all.findLast((node) => labelOf(node).trim() === name || node.textContent?.trim() === name) ??
      all.findLast((node) => labelOf(node).includes(name) || node.textContent?.includes(name))
    );
  });
  await act(async () => target.click());
  await settle();
}
/** The answer sent, on the page that asks. */
async function send() {
  const target = await until("the question", () =>
    document.querySelector<HTMLElement>("form[aria-label] [type=submit]"),
  );
  await act(async () => target.click());
  await settle();
}
/** The box beside these words. */
async function tick(name: string) {
  const label = await until(`"${name}" to tick`, () =>
    [...document.querySelectorAll("label")].find((one) => one.textContent?.trim() === name),
  );
  const box = document.getElementById(label.htmlFor);
  await act(async () => box?.click());
  await settle();
}
async function type(name: string, value: string) {
  const label = await until(`"${name}" to fill in`, () =>
    [...document.querySelectorAll("label")].find((one) => one.textContent?.trim() === name),
  );
  const box = document.getElementById(label.htmlFor);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(box, value);
    box?.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

const hooks = (answers: Answers<BookingsOperations>) =>
  createBookingsHooks(react, fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, answers));
const show = async (node: ReactNode) => {
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        {node}
      </QueryClientProvider>,
    ),
  );
  await settle();
};

const PRIYA = { personId: "p_10", name: "Priya", self: true };
const SAM = { personId: "p_12", name: "Sam", self: false };
const needed = (more: Record<string, unknown> = {}, adult: Record<string, unknown> = {}) => ({
  result: "refused",
  reason: "adult_needed",
  message: "Leo is 9. An adult must be with Leo.",
  adult: { name: "Leo", self: false, place: false, tick: null, adults: [PRIYA, SAM], ...adult },
  ...more,
});
const TICK = "Toilet trained";
/** The host's answer once Priya, who has a place too, is without what the class needs. */
const adultGear = needed(
  { reason: "adult_gear", message: "Choose an option for grip socks first." },
  { ...PRIYA, place: true, adults: [] },
);
const nothingToSay = {
  ...reformerNeeds,
  gear: reformerNeeds.gear.map((one) => ({ ...one, start: null, last: false })),
};
/** The gear Priya sends with herself, borrowing the socks. */
const PRIYA_BORROWS = {
  adult: { personId: "p_10", gear: [{ item: "gear_socks", way: "borrow" }] },
};
const booked = { result: "booked", bookingId: "b_new", classId: "c", holderId: null };

/** The host, as it answers a child's booking: an adult first, then a tick, then booked. */
function host(steps: Record<string, unknown>[]) {
  const sent: { adult?: unknown; ticked?: unknown }[] = [];
  let at = 0;
  const answer = (input: object) => {
    sent.push(input);
    return (steps[at++] ?? booked) as never;
  };
  return { sent, answer };
}

describe("on the website", () => {
  const open = (answer: (input: object) => never, more: Answers<BookingsOperations> = {}) =>
    show(
      <Timetable
        bookings={hooks({
          "x.bookings.timetable": timetableOf(busyDay),
          "me.family": family,
          "x.bookings.mine": { bookings: [] },
          "x.bookings.book": answer,
          ...more,
        })}
      />,
    );
  const bookKids = () => press("Book Kids Gymnastics");

  it("asks which adult is coming, and books again with the one chosen", async () => {
    const { sent, answer } = host([needed()]);
    await open(answer);
    await bookKids();
    await says("Leo is 9. An adult must be with Leo.");
    await says("Who is staying with Leo?");
    // Nothing chosen: nothing is sent.
    await send();
    await says("Choose who is coming");
    expect(sent).toHaveLength(1);
    await tick("Sam");
    await send();
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ adult: { personId: "p_12" } });
  });

  it("takes someone else by name, then the gym's own words to tick, and sends both", async () => {
    const { sent, answer } = host([needed(), needed({ reason: "tick_needed" }, { tick: TICK })]);
    await open(answer);
    await bookKids();
    await tick("Someone else");
    await send();
    await says("Add their name");
    await type("Their name", "Gran Nair");
    await send();
    await says("Before you book");
    await send();
    await says("Tick this to book");
    expect(sent).toHaveLength(2);
    await tick(TICK);
    await send();
    expect(sent[2]).toMatchObject({ adult: { name: "Gran Nair" }, ticked: TICK });
  });

  it("offers nobody by name where the adult needs a place, and says both are booked or neither", async () => {
    const { answer } = host([needed({}, { place: true })]);
    await open(answer);
    await bookKids();
    await says("Which adult is coming with Leo?");
    await says("Both are booked, or neither is.");
    expect(words()).not.toContain("Someone else");
  });

  it("asks again when that adult has as many as they can bring", async () => {
    const full = "One adult can bring 2. You've booked 2.";
    const { sent, answer } = host([needed(), needed({ reason: "adult_full", message: full })]);
    await open(answer);
    await bookKids();
    await tick("Me");
    await send();
    await says(full);
    await tick("Sam");
    await send();
    expect(sent.at(-1)).toMatchObject({ adult: { personId: "p_12" } });
  });

  it("asks the adult how they have what it needs, once they have a place too", async () => {
    const { sent, answer } = host([needed({}, { place: true }), adultGear]);
    await open(answer, { "x.bookings.whatToBring": nothingToSay });
    await bookKids();
    await tick("Me");
    await send();
    await says("You have a place too. Say how you have each of these.");
    // Only what is asked of them: the class's page has the rest.
    expect(words()).not.toContain("Bring water");
    await send();
    await says("Choose an option.");
    expect(sent).toHaveLength(2);
    await tick("Borrow$3.00");
    await send();
    expect(sent[2]).toMatchObject(PRIYA_BORROWS);
  });

  it("asks once about both when an adult cancels a place a child needs", async () => {
    const [mine] = myWeek.bookings;
    if (!mine) throw new Error("the previews have a booking");
    const sent: unknown[] = [];
    const cancel = (input: { withChildren?: boolean; confirm?: boolean }) => {
      sent.push(input);
      if (!input.withChildren) {
        return {
          result: "refused",
          reason: "adult_has_children",
          message: "Leo is there with you. Cancel Leo too?",
        } as never;
      }
      return {
        result: input.confirm ? "done" : "preview",
        state: "cancelled",
        message: "Both are free to cancel.",
      } as never;
    };
    await show(
      <MyBookings
        bookings={hooks({
          "me.family": family,
          "x.bookings.mine": { bookings: [{ ...mine, withChild: true }] },
          "x.bookings.repeats": { repeats: [] },
          "x.bookings.cancel": cancel,
        })}
      />,
    );
    await press("Cancel");
    await says("Leo is there with you. Cancel Leo too?");
    await says("Both are free to cancel.");
    // Nothing is cancelled until they say so.
    expect(sent.some((one) => (one as { confirm?: boolean }).confirm)).toBe(false);
  });
});

describe("on the phone", () => {
  it("asks who is staying, then books with the answer", async () => {
    const { sent, answer } = host([needed()]);
    await show(
      <TimetableScreen
        bookings={hooks({
          "x.bookings.timetable": timetableOf(busyDay),
          "me.family": family,
          "x.bookings.mine": myWeek,
          "x.bookings.book": answer,
        })}
      />,
    );
    await press("Kids Gymnastics");
    await press("Book class");
    await says("Who is staying with Leo?");
    await press("Book class");
    await says("Choose who is coming");
    await press("Me");
    await press("Book class");
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ adult: { personId: "p_10" } });
  });

  it("asks the adult how they have what it needs, on a page of its own", async () => {
    const { sent, answer } = host([adultGear]);
    await show(
      <TimetableScreen
        bookings={hooks({
          "x.bookings.timetable": timetableOf(busyDay),
          "me.family": family,
          "x.bookings.mine": myWeek,
          "x.bookings.book": answer,
          "x.bookings.whatToBring": (input: { forPersonId?: string }) =>
            input.forPersonId ? { ...nothingToSay, gear: [] } : nothingToSay,
        })}
      />,
    );
    await press("Kids Gymnastics");
    await press("Book class");
    await says("What you need");
    await press("Book class");
    await says("Choose an option.");
    await press("Borrow, $3.00");
    await press("Book class · $3.00");
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject(PRIYA_BORROWS);
  });
});

describe("staff", () => {
  const [first] = hiitRoster.bookings;
  if (!first?.person) throw new Error("the previews have someone booked");
  const withPriya = {
    ...hiitRoster,
    bookings: [
      {
        ...first,
        person: { ...first.person, name: "Leo" },
        adult: { personId: "p_10", name: "Priya" },
      },
    ],
  };

  it("read who comes with a child on the class list, on the web and on the phone", async () => {
    await show(<ClassList bookings={hooks({ "x.bookings.roster": withPriya })} classId="cls_1" />);
    await says("Leo, with Priya");
    act(() => root.unmount());
    root = createRoot(el);
    await show(
      <ClassListScreen
        bookings={hooks({ "x.bookings.day": deskDay, "x.bookings.roster": withPriya })}
        date="2026-03-02"
        timeZone="Australia/Sydney"
      />,
    );
    await press("Morning HIIT");
    await says("Leo, with Priya");
  });

  it("say who is coming at the desk, or book anyway", async () => {
    const [person] = foundPeople.people;
    const { sent, answer } = host([needed({ message: "Ann is 9. An adult must be with Ann." })]);
    await show(
      <FrontDesk
        bookings={hooks({
          "x.bookings.day": deskDay,
          "x.bookings.findPeople": foundPeople,
          "person.ages": { ages: [] },
          "x.bookings.bookFor": answer,
        })}
      />,
    );
    const find = await until("box to find someone in", () =>
      el.querySelector<HTMLInputElement>("#desk-find"),
    );
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(find, "an");
      find.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const click = async (what: string) => {
      const target = await until(what, () => document.querySelector<HTMLElement>(what));
      await act(async () => target.click());
      await settle();
    };
    await click("#desk-class");
    await click("[role=option]");
    await click(`[id="desk-person-${person?.id}"]`);
    await press("Book them in");
    await says("Ann is 9. An adult must be with Ann.");
    await says("Book anyway");
    await tick("Sam");
    await press("Book them in");
    expect(sent.at(-1)).toMatchObject({ adult: { personId: "p_12" } });
  });
});

describe("the words", () => {
  const asked = { under: 8, most: 2, place: false, tick: null };
  it("say the rule, and who is coming", () => {
    expect(adultFact(asked)).toEqual({ label: "Under 8", value: "An adult stays" });
    expect(adultFact({ ...asked, place: true })?.value).toBe("An adult books too");
    expect(adultFact({ ...asked, under: null })).toBeNull();
    const adult = { personId: "p_10", name: "Priya" };
    expect(comingFact({ adult, asked }, "p_10")).toEqual({ label: "Staying", value: "You" });
    expect(comingFact({ adult, asked }, "p_12")).toEqual({ label: "Staying", value: "Priya" });
    expect(comingFact({ adult: null, asked }, "p_10")).toBeNull();
    expect(withAdultLine("Leo", adult, "p_10")).toBe("Leo, with you");
    expect(withAdultLine("Leo", null)).toBe("Leo");
  });

  it("tell following the gym's setting from having no rule", () => {
    expect([null, 0, 13].map(adultUnderWords)).toEqual(["the usual age", "no age", "13"]);
    expect([null, 2, 20].map(adultMostWords)).toEqual([
      "the usual number of",
      "2",
      "any number of",
    ]);
  });

  it("ask only for what is still to be said", () => {
    const found = { ...asked, needed: true, adults: [PRIYA] };
    expect(adultStill(found, "Leo")?.reason).toBe("adult_needed");
    expect(adultStill(found, "Leo", { adult: { name: "Gran" } })).toBeNull();
    expect(adultStill({ ...found, needed: false }, "Leo")).toBeNull();
    const ticking = { ...found, needed: false, tick: TICK };
    expect(adultStill(ticking, "Leo")?.reason).toBe("tick_needed");
    expect(adultStill(ticking, "Leo", { ticked: TICK })).toBeNull();
    // An adult with a place of their own says how they have a must-have too.
    const gear = [{ ...reformerNeeds.gear[0], must: true }] as typeof reformerNeeds.gear;
    const placed = { ...found, place: true };
    const priya = { adult: { personId: "p_10" } };
    expect(adultStill(placed, "Leo", priya, { gear })?.reason).toBe("adult_gear");
    expect(adultStill(found, "Leo", priya, { gear })).toBeNull();
    expect(adultStill(placed, "Leo", { adult: { ...priya.adult, gear: [] } }, { gear })).toBeNull();
    // The words changed since it was ticked: asked again.
    expect(adultStill(ticking, "Leo", { ticked: "Can swim" })?.reason).toBe("tick_needed");
  });
});

describe("what must be agreed to first, as staff read it", () => {
  const due = (more: object) => ({
    details: {
      code: "invalid_input",
      details: {
        rule: "agreements_due",
        documents: [{ documentId: "d_1", versionId: "v_1", title: "Waiver" }],
        ...more,
      },
    },
  });
  it("says whose it is when it is the adult's, and nothing of another error", () => {
    expect(agreeFirstWords(due({ forAdult: { personId: "p_1", name: "Priya" } }))).toBe(
      "Priya has something to agree to first: Waiver.",
    );
    expect(agreeFirstWords(due({}))).toBe("Something must be agreed to first: Waiver.");
    expect(agreeFirstWords(new Error("gone"))).toBeNull();
  });
});
