// @vitest-environment happy-dom
// A class every week on the website's My bookings and for the desk (stage 166): what the member and
// staff see, and what each press asks the host for.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { family, foundPeople, myWeek, week } from "../../../apps/screens/previews/data/bookings.ts";
import { familyRepeats } from "../../../apps/screens/previews/data/calendar.ts";
import { weeklyOnClass } from "../../../apps/screens/previews/data/weekly.ts";
import { fakeClient, react } from "../../../apps/screens/src/fake.ts";
import { MyBookings } from "../blocks/bookings-timetable/my-bookings.tsx";
import { ClassWeekly, PersonWeekly } from "../blocks/bookings-weekly/weekly-staff.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "../client/index.ts";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let el: HTMLElement;
let root: Root;
beforeEach(() => {
  el = document.createElement("div");
  document.body.append(el);
  root = createRoot(el);
});
afterEach(() => {
  act(() => root.unmount());
  el.remove();
});

// Turns, not a wait in milliseconds: on a busy machine an answer can take longer than any one wait.
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
const words = () => document.body.textContent ?? "";
async function until<T>(what: string, read: () => T | null | undefined | false): Promise<T> {
  for (let tries = 0; tries < 200; tries++) {
    const found = read();
    if (found) return found;
    await settle();
  }
  throw new Error(`no ${what} in: ${words()}`);
}
const says = (text: string) => until(`"${text}"`, () => words().includes(text));
const named = (name: string) =>
  [...document.querySelectorAll<HTMLElement>("button")].find(
    (b) => (b.getAttribute("aria-label") ?? b.textContent?.trim()) === name,
  );
const press = async (name: string) => {
  const target = await until(`button "${name}"`, () => named(name));
  await act(async () => target.click());
  await settle();
};

type Answers = Parameters<typeof fakeClient<BookingsOperations>>[1];
const hooks = (answers: Answers) =>
  createBookingsHooks(react, fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, answers));
const show = (node: ReactNode) =>
  act(async () =>
    root.render(<QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider>),
  );

const [klass] = week.classes;
const [mine] = myWeek.bookings;
if (!klass || !mine) throw new Error("the previews have a class and a booking");
const booking = {
  ...mine,
  id: "bk_1",
  classId: "cls_9",
  title: "Strength",
  state: "booked",
  classState: "scheduled",
  changeBy: "2026-03-02T06:00:00.000Z",
};
const offer = {
  may: true,
  repeatId: null,
  weekday: 1,
  minute: 18 * 60 + 30,
  timeZone: mine.timeZone,
  held: 0,
} as unknown as BookingsOperations["x.bookings.repeatFor"]["output"];

const member = (answers: Answers = {}) =>
  show(
    <MyBookings
      bookings={hooks({
        "me.family": family,
        "x.bookings.mine": { ...myWeek, bookings: [booking] },
        "x.bookings.repeats": { repeats: [] },
        "x.bookings.repeatFor": offer,
        "x.bookings.changeOptions": {
          result: "options",
          until: null,
          guests: [],
          classes: [klass],
        },
        ...answers,
      })}
    />,
  );

describe("the member's bookings on the website", () => {
  it("lists what they have every week, and skips one", async () => {
    const skip = vi.fn(() => ({ result: "skipped" }) as never);
    await member({ "x.bookings.repeats": familyRepeats, "x.bookings.repeatSkip": skip });
    await says("Every week");
    const one = await until("a week to skip", () =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Skip ")),
    );
    await act(async () => one.click());
    await settle();
    expect(skip).toHaveBeenCalledWith(expect.objectContaining({ repeatId: "rpt_strength" }));
  });

  it("stops one, asking first what becomes of those booked", async () => {
    const stop = vi.fn(() => ({ result: "stopped", cancelled: 0, kept: 1 }) as never);
    await member({ "x.bookings.repeats": familyRepeats, "x.bookings.repeatStop": stop });
    const one = await until("a stop", () =>
      [...document.querySelectorAll("button")].find((b) => b.textContent?.startsWith("Stop ")),
    );
    await act(async () => one.click());
    expect(stop).not.toHaveBeenCalled();
    const keep = await until("keep", () =>
      [...document.querySelectorAll<HTMLElement>("[role=dialog] button")].find((b) =>
        /keep the/i.test(b.textContent ?? ""),
      ),
    );
    await act(async () => keep.click());
    await settle();
    expect(stop).toHaveBeenCalledWith({ repeatId: "rpt_strength", keep: true });
  });

  it("changes to another time of the same class, and says so when it filled up", async () => {
    const change = vi.fn(
      () => ({ result: "refused", reason: "full", message: "It filled up just now." }) as never,
    );
    await member({ "x.bookings.change": change });
    await press("Change booking for Strength");
    await says("Every Monday");
    const to = await until("a time", () =>
      [...document.querySelectorAll<HTMLElement>("[role=dialog] li button")].at(0),
    );
    await act(async () => to.click());
    expect(change).toHaveBeenCalledWith({ bookingId: "bk_1", toClassId: klass.id });
    await says("It filled up just now.");
    expect(document.querySelector("[role=dialog]")).toBeTruthy();
  });

  it("says that a guest's place goes too, before it is changed", async () => {
    await member({
      "x.bookings.changeOptions": {
        result: "options",
        until: null,
        guests: ["Tom"],
        classes: [klass],
      },
    });
    await press("Change booking for Strength");
    await says("Tom's place goes too.");
  });

  it("offers no other time once changing is no longer free", async () => {
    await member({ "x.bookings.mine": { ...myWeek, bookings: [{ ...booking, changeBy: null }] } });
    await press("Change booking for Strength");
    await says("Every Monday");
    expect(document.querySelector("[role=dialog] li")).toBeNull();
  });
});

describe("the desk", () => {
  it("sees who repeats on a class in their order and why a week was not booked, and stops one", async () => {
    const stop = vi.fn(() => ({ result: "stopped", cancelled: 1, kept: 0 }) as never);
    await show(
      <ClassWeekly
        classId="cls_1"
        bookings={hooks({
          "x.bookings.repeatsFor": weeklyOnClass,
          "x.bookings.findPeople": foundPeople,
          "x.bookings.repeatStopFor": stop,
        })}
      />,
    );
    await says("1. Priya Nair");
    await says("no classes left on their membership or pass");
    await says("their membership is paused");
    await press("Stop, 1. Priya Nair");
    const both = await until("cancel too", () =>
      [...document.querySelectorAll<HTMLElement>("[role=dialog] button")].find((b) =>
        /cancel/i.test(b.textContent ?? ""),
      ),
    );
    await act(async () => both.click());
    await settle();
    expect(stop).toHaveBeenCalledWith({ repeatId: "rpt_1", keep: false });
  });

  it("reads one person's, and says when there are none", async () => {
    await show(
      <PersonWeekly
        personId="per_1"
        bookings={hooks({ "x.bookings.repeatsFor": { at: null, repeats: [] } })}
      />,
    );
    await says("They have no class every week.");
  });
});
