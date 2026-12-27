// @vitest-environment happy-dom
// Waitlist your way on the screens (stage 165): what a member is asked in the phone app and on the
// website and what their answer sends, the bell on a full class, and what staff can do for
// somebody waiting. The host decides who gets a place; these are its answers, made up.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  busyDay,
  hiitRoster,
  justMe,
  monday,
  myWeek,
  timetableOf,
} from "../../../apps/screens/previews/data/bookings.ts";
import { type Answers, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { TimetableScreen } from "../blocks/bookings-native-timetable/timetable-screen.tsx";
import { StaffTimetable } from "../blocks/bookings-staff-timetable/timetable.tsx";
import { MyBookings } from "../blocks/bookings-timetable/my-bookings.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
  type MyBooking,
  type TimetableClass,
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
const says = (text: string) => expect(words()).toContain(text);
const saysNo = (text: string) => expect(words()).not.toContain(text);
const pressables = () => [
  ...document.querySelectorAll<HTMLElement>('rn-pressable, button, [role="menuitem"]'),
];
/** Presses the last thing whose words are exactly these, else that has them. */
async function press(text: string) {
  const target =
    pressables().findLast((node) => node.textContent === text) ??
    pressables().findLast((node) => (node.textContent ?? "").includes(text)) ??
    // A row of the class's list is pressed anywhere on it: its name is as good as any.
    [...document.querySelectorAll<HTMLElement>("*")].findLast((node) => node.textContent === text);
  if (!target) throw new Error(`nothing to press says "${text}": ${words()}`);
  await act(async () => target.click());
  await settle();
}

const hooks = (answers: Answers<BookingsOperations>) =>
  createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.timetable": timetableOf(classes),
      "me.family": justMe,
      "x.bookings.mine": { bookings: [], placeAlerts: [] },
      ...answers,
    }),
  );
type Hooks = ReturnType<typeof hooks>;
async function show(screen: (bookings: Hooks) => ReactElement, answers = {}) {
  const bookings = hooks(answers);
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        {screen(bookings)}
      </QueryClientProvider>,
    ),
  );
  await settle();
}

const full = busyDay.find((c) => c.places.status === "sold_out") as TimetableClass;
const title = String(full.title);
/** The full class, whose waitlist does what `waitlist` says. */
const classesWith = (waitlist: Partial<NonNullable<TimetableClass["waitlist"]>>) =>
  busyDay.map((c) =>
    c.id === full.id
      ? { ...c, waitlist: { ...(full.waitlist as object), way: "ask", most: 10, ...waitlist } }
      : c,
  ) as typeof busyDay;
const classes = classesWith({});
const minutes = (n: number) => new Date(Date.parse(`${NOW}Z`) + n * 60_000).toISOString();
/** Second in line for the full class, with nothing to answer unless `over` says so. */
const waiter = (over: Partial<MyBooking> = {}): MyBooking => ({
  ...(myWeek.bookings[0] as MyBooking),
  id: "bk_wait",
  state: "waiting",
  position: 2,
  classId: full.id,
  title,
  startsAt: full.startsAt,
  endsAt: full.endsAt,
  timeZone: full.timeZone,
  cancelBy: null,
  place: null,
  answerBy: null,
  ...over,
});
const asked = waiter({ place: "asked", answerBy: minutes(60), freeMinutes: 30 });
const mineIs = (booking: MyBooking) => ({
  "x.bookings.mine": { bookings: [booking], placeAlerts: [] },
});

const app = (bookings: Hooks) => <TimetableScreen bookings={bookings} />;

describe("in the phone app", () => {
  it("asks somebody whose turn it is, and yes books that booking in", async () => {
    const answers: unknown[] = [];
    await show(app, {
      ...mineIs(asked),
      "x.bookings.answerFreePlace": (input: unknown) => {
        answers.push(input);
        return { result: "booked", freeUntil: minutes(30) };
      },
    });
    says("A place came free");
    await press(title);
    says(`A place came free in ${title}. Want it?`);
    says("Say yes by");
    says("For 30 minutes after you say yes");
    await press("Yes, book me in");
    expect(answers).toEqual([{ bookingId: "bk_wait", yes: true }]);
    says(`You're in ${title}`);
  });

  it("says the host's own words when the place could not be theirs", async () => {
    await show(app, {
      ...mineIs(asked),
      "x.bookings.answerFreePlace": {
        result: "refused",
        reason: "gone",
        message: "It's gone. You're still on the list.",
      },
    });
    await press(title);
    await press("Yes, book me in");
    says("It's gone. You're still on the list.");
  });

  it("with everyone told, nothing is held and the first yes gets it", async () => {
    await show(app, mineIs(waiter({ place: "open" })));
    await press(title);
    says("Everyone waiting was told. The first yes gets it.");
    saysNo("Held for you");
  });

  it("tells somebody waiting their place in line, and asks them nothing", async () => {
    await show(app, mineIs(waiter()));
    await press(title);
    says("You're 2nd in line");
    says("You can leave at any time, for free.");
    saysNo("Yes, book me in");
  });

  it("the bell on a full class is turned on without joining its waitlist", async () => {
    const rung: unknown[] = [];
    await show(app, {
      "x.bookings.tellMeIfPlaceOpens": (input: unknown) => {
        rung.push(input);
        return { on: true };
      },
    });
    await press(title);
    says("Join the waitlist");
    await press("Tell me if a place opens");
    expect(rung).toEqual([expect.objectContaining({ classId: full.id, on: true })]);
  });

  it("a waitlist with as many as the gym allows cannot be joined, but still has the bell", async () => {
    await show(app, {
      "x.bookings.timetable": timetableOf(classesWith({ waiting: 10 })),
    });
    await press(title);
    says("The waitlist is full.");
    saysNo("Join the waitlist");
    says("Tell me if a place opens");
  });
});

describe("on the website", () => {
  it("My bookings asks in a dialog, and no thanks sends a no", async () => {
    const answers: unknown[] = [];
    await show((bookings) => <MyBookings bookings={bookings} />, {
      ...mineIs(asked),
      "x.bookings.answerFreePlace": (input: unknown) => {
        answers.push(input);
        return { result: "passed" };
      },
    });
    says("A place came free");
    await press("Answer");
    says(`A place came free in ${title}. Want it?`);
    await press("No thanks");
    expect(answers).toEqual([{ bookingId: "bk_wait", yes: false }]);
    says("You're still on the waitlist for the next place.");
  });
});

describe("for staff", () => {
  const person = (id: string, name: string, over: object) => ({
    ...hiitRoster.bookings.at(-1),
    id,
    person: { id: `p_${id}`, name, email: null },
    state: "waiting",
    ...over,
  });
  const list = {
    ...hiitRoster,
    bookings: [
      person("first", "Ana Silva", {
        waitlist: {
          askedAt: minutes(-30),
          answerBy: minutes(-1),
          answer: "no",
          answeredAt: minutes(-20),
          toldAt: null,
        },
      }),
      person("second", "Kai Moore", { passedOver: "on_hold" }),
    ],
  };
  const desk = async (answers = {}) => {
    await show((bookings) => <StaffTimetable bookings={bookings} />, {
      "x.bookings.day": monday,
      "x.bookings.streams": { streams: [], unstreamed: [] },
      "x.bookings.classList": list,
      "record.list": { items: [] },
      ...answers,
    });
    await press("Lunchtime Yoga");
    await press("Open class");
  };

  it("reads who was asked and what they said, and why somebody was passed over", async () => {
    await desk();
    says("said no");
    says("Passed over: on hold");
  });

  it("offers a place by hand, and moves somebody to the front, but not who is there", async () => {
    const sent: unknown[] = [];
    await desk({
      "x.bookings.offerPlace": (input: unknown) => {
        sent.push(["offer", input]);
        return { result: "asked", answerBy: minutes(60) };
      },
      "x.bookings.moveUpWaitlist": (input: unknown) => {
        sent.push(["up", input]);
        return { result: "moved" };
      },
    });
    await press("Ana Silva");
    saysNo("Move to the front");
    await press("Offer them a place");
    says("Ana Silva is asked if they want a place.");
    await press("Kai Moore");
    await press("Move to the front");
    says("Kai Moore is first in line.");
    expect(sent).toEqual([
      ["offer", { bookingId: "first" }],
      ["up", { bookingId: "second" }],
    ]);
  });
});
