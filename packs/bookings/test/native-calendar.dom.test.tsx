// @vitest-environment happy-dom
// The Calendar tab as a member presses it (bookings-native-calendar over native-calendar, stage
// 142): one list of everything booked, a day pressed, a class booking opened, cancelled and taken
// back, a ticket opened, a past month, and no signal. The host's answers are the screen previews'
// made-up family; React Native is drawn with plain elements (blocks/test/react-native-shim.tsx).
import {
  CALENDAR_HOOKS_CALL,
  type CalendarEntry,
  type CalendarOperations,
  createCalendarHooks,
  NetworkError,
} from "@composable-os/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  familyBookings,
  familyCalendar,
  familyRepeats,
} from "../../../apps/screens/previews/data/calendar.ts";
import { type Answers, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { opened as links } from "../../../blocks/test/react-native-shim.tsx";
import { calendarTab } from "../blocks/bookings-native-calendar/calendar-tab.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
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

// Turns, not a wait in milliseconds: on a busy machine an answer can take longer than any one wait.
const settle = () =>
  act(async () => {
    for (let i = 0; i < 20; i++) await new Promise((done) => setTimeout(done, 0));
  });
const words = () => el.textContent ?? "";
const button = (name: string) => {
  const found = [...el.querySelectorAll("rn-pressable, button, [role=button]")].filter(
    (b) => (b.getAttribute("data-label") ?? b.textContent ?? "").trim() === name,
  );
  const last = found.at(-1);
  if (!last) throw new Error(`no button "${name}" in: ${words()}`);
  return last as HTMLElement;
};
const starting = (name: string) =>
  [...el.querySelectorAll("rn-pressable, button, [role=button]")].find((b) =>
    (b.textContent ?? "").startsWith(name),
  ) as HTMLElement;
const press = async (target: HTMLElement) => {
  await act(async () => target.click());
  await settle();
};

const asked: { name: string; input: unknown }[] = [];
const noting =
  <I, O>(name: string, answer: (input: I) => O) =>
  (input: I) => {
    asked.push({ name, input });
    return answer(input);
  };

async function open({
  calendar = {},
  bookings = {},
  at,
  addToPhone,
}: {
  calendar?: Answers<CalendarOperations>;
  bookings?: Answers<BookingsOperations>;
  at?: string;
  addToPhone?: (entry: CalendarEntry) => Promise<boolean>;
} = {}) {
  asked.length = 0;
  const tab = calendarTab({
    calendar: createCalendarHooks(
      react,
      fakeClient<CalendarOperations>(CALENDAR_HOOKS_CALL, {
        "me.calendar": noting("me.calendar", familyCalendar),
        ...calendar,
      }),
    ),
    bookings: createBookingsHooks(
      react,
      fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
        "x.bookings.mine": familyBookings,
        "x.bookings.repeats": { repeats: [] },
        ...bookings,
      }),
    ),
    ...(addToPhone ? { addToPhone } : {}),
  });
  const opened: string[] = [];
  const queries = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  act(() =>
    root.render(
      <QueryClientProvider client={queries}>
        {tab({ at, open: (name) => void opened.push(name) })}
      </QueryClientProvider>,
    ),
  );
  await settle();
  // A link's booking is read once the calendar has said whose it is.
  if (at) await settle();
  return { opened };
}

describe("the member's calendar", () => {
  it("lists everything booked, in order, by day, with a child's name on theirs", async () => {
    await open();
    const said = words();
    const order = [
      "Today, Mon 2 Mar",
      "6:30 pm · Strength",
      "Thu 5 Mar",
      "7:00 am · Personal training",
      "Sat 7 Mar",
      "9:00 am · Junior Movers",
      "45 min · Studio 1Leo",
      "Handstand workshop",
    ].map((part) => said.indexOf(part));
    expect(order.every((at) => at >= 0)).toBe(true);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(said).toContain("Leo and Ava");
  });

  it("shows only the day pressed, and all of it when pressed again", async () => {
    const { opened } = await open();
    const saturday = "Saturday 7 March, 2 bookings, for a child";
    await press(button(saturday));
    expect(words()).toContain("Junior Movers");
    expect(words()).not.toContain("Personal training");
    await press(button(saturday));
    expect(words()).toContain("Personal training");
    await press(button("Wednesday 4 March"));
    expect(words()).toContain("Nothing on Wed 4 Mar");
    await press(starting("Nothing on"));
    expect(opened).toEqual(["book"]);
  });

  it("opens a class booking, and cancels it with an Undo that books it back", async () => {
    await open({
      bookings: {
        "x.bookings.cancel": noting("cancel", (input: { confirm?: boolean }) => ({
          result: input.confirm ? ("cancelled" as const) : ("preview" as const),
          state: "cancelled" as const,
          message: "Cancelled. The class is back on your membership or pass.",
        })) as never,
        "x.bookings.book": noting("book", () => ({ result: "booked" })) as never,
      },
    });
    await press(starting("9:00 am · Junior Movers"));
    for (const part of [
      "Sat 7 Mar, 9:00 to 9:45 am",
      "Leo",
      "Studio 1",
      "Until 8:00 am that day",
    ]) {
      expect(words()).toContain(part);
    }
    await press(button("Cancel booking"));
    await press(button("Cancel booking"));
    expect(words()).toContain("Cancelled: Junior Movers, Sat 7 Mar, 9:00 am");
    await press(button("Undo"));
    expect(asked.filter((a) => a.name === "book").map((a) => a.input)).toEqual([
      expect.objectContaining({ forPersonId: "per_leo", waitlist: false }),
    ]);
    expect(words()).toContain("Booked: Junior Movers, Sat 7 Mar, 9:00 am");
  });

  /** The family's bookings, with something changed on the child's class. */
  const juniorWith =
    (change: Record<string, unknown>) =>
    (input: Parameters<typeof familyBookings>[0]): ReturnType<typeof familyBookings> => ({
      bookings: familyBookings(input).bookings.map((b) =>
        b.id === "bk_junior" ? { ...b, ...change } : b,
      ),
    });

  it("gives an online class's link once it is open, and Undo joins online again", async () => {
    const online = {
      joining: true,
      opensAt: new Date(Date.now() - 60_000).toISOString(),
      closesAt: new Date(Date.now() + 3_600_000).toISOString(),
    };
    const link = "https://video.example/junior";
    await open({
      bookings: {
        "x.bookings.mine": juniorWith({ online }),
        "x.bookings.joinLink": { result: "open", link, ...online },
        "x.bookings.cancel": ((input: { confirm?: boolean }) => ({
          result: input.confirm ? "cancelled" : "preview",
          state: "cancelled",
          message: "Cancelled. The class is back on your membership or pass.",
        })) as never,
        "x.bookings.book": noting("book", () => ({ result: "booked" })) as never,
      },
    });
    await press(starting("9:00 am · Junior Movers"));
    expect(words()).toContain("Joining online");
    expect(words()).not.toContain("Studio 1");
    await press(button("Open the class link"));
    expect(links.at(-1)).toBe(link);
    await press(button("Cancel booking"));
    await press(button("Cancel booking"));
    await press(button("Undo"));
    expect(asked.filter((a) => a.name === "book").map((a) => a.input)).toEqual([
      expect.objectContaining({ online: true }),
    ]);
  });

  it("says what the business wrote of a class it cancelled, with nothing to press", async () => {
    await open({
      bookings: {
        "x.bookings.mine": juniorWith({
          classState: "cancelled",
          cancelledReason: "Mei is away today.",
        }),
      },
    });
    await press(starting("9:00 am · Junior Movers"));
    expect(words()).toContain("Mei is away today.");
    expect(words()).not.toContain("Cancel booking");
  });

  it("does not offer Undo for a late cancel, and says what it cost", async () => {
    await open({
      bookings: {
        "x.bookings.cancel": (() => ({
          result: "cancelled",
          state: "late_cancelled",
          message: "Cancelled late. The class stays used.",
        })) as never,
      },
    });
    await press(starting("6:30 pm · Strength"));
    await press(button("Cancel booking"));
    await press(button("Cancel anyway"));
    expect(words()).toContain("Cancelled late. The class stays used.");
    expect(words()).not.toContain("Undo");
  });

  it("opens what no pack here draws with what the list knows, and adds it to the phone", async () => {
    const added: string[] = [];
    await open({
      addToPhone: async (entry) => {
        added.push(entry.id);
        return true;
      },
    });
    await press(starting("7:00 am · Personal training"));
    expect(words()).toContain("Thu 5 Mar, 7:00 to 8:00 am");
    expect(words()).toContain("Alex Chen");
    expect(words()).not.toContain("Cancel booking");
    await press(button("Add to phone calendar"));
    expect(added).toHaveLength(1);
    expect(words()).toContain("Added to your phone calendar");
  });

  it("goes back a month to what is past, and says how each went", async () => {
    await open();
    await press(button("Previous month"));
    expect(asked.at(-1)?.input).toEqual({ from: "2026-02-01", until: "2026-02-28" });
    for (const part of ["February", "Came", "Missed", "Cancelled"]) expect(words()).toContain(part);
    await press(starting("6:30 pm · Strength"));
    expect(words()).not.toContain("Cancel booking");
    expect(words()).not.toContain("Add to phone calendar");
  });

  it("opens another kind of entry an alert names", async () => {
    await open({ at: "bookings.appointment:apt_1" });
    expect(words()).toContain("Personal training");
    expect(words()).not.toContain("Junior Movers");
  });

  it("opens the booking a link names, and the calendar when it is over", async () => {
    await open({ at: "bk_strength" });
    expect(words()).toContain("Cancel booking");
    act(() => root.unmount());
    root = createRoot(el);
    // A child's, which their own bookings do not hold.
    await open({ at: "bk_junior" });
    expect(words()).toContain("Until 8:00 am that day");
    act(() => root.unmount());
    root = createRoot(el);
    await open({ at: "bk_gone" });
    expect(words()).toContain("Today, Mon 2 Mar");
  });

  it("says it could not load, and tries again", async () => {
    let up = false;
    await open({
      calendar: {
        "me.calendar": (input) => {
          if (!up) throw new NetworkError("offline");
          return familyCalendar(input);
        },
      },
    });
    expect(words()).toContain("We could not load your calendar.");
    up = true;
    await press(button("Try again"));
    expect(words()).toContain("6:30 pm · Strength");
  });
});

describe("a class every week, in the calendar (stage 166)", () => {
  const weekly = { "x.bookings.repeats": noting("repeats", familyRepeats) };
  const [strength] = familyRepeats().repeats;
  if (!strength) throw new Error("no weekly booking");

  it("shows each week that has not opened, saying when it books itself", async () => {
    await open({ bookings: weekly });
    expect(words()).toContain("Mon 9 Mar6:30 pm · Strength60 min · books on Wed 4 Mar");
    expect(words()).toContain("60 min · books on Wed 11 Mar");
    // The mark says how often, on the booked one too.
    expect(el.querySelectorAll('[data-label="Every Monday"]')).toHaveLength(3);
  });

  it("skips a week, with an Undo that puts it back", async () => {
    await open({
      bookings: {
        ...weekly,
        "x.bookings.repeatSkip": noting("skip", (input: { skip?: boolean }) => ({
          result: input.skip === false ? ("put_back" as const) : ("skipped" as const),
          booked: false,
          message: null,
        })) as never,
      },
    });
    await press(
      [...el.querySelectorAll("rn-pressable")].find((b) =>
        (b.textContent ?? "").includes("books on Wed 4 Mar"),
      ) as HTMLElement,
    );
    for (const part of ["Mon 9 Mar, 6:30 to 7:30 pm", "Every Monday", "Wed 4 Mar, 8:00 am"]) {
      expect(words()).toContain(part);
    }
    await press(button("Skip this week"));
    expect(words()).toContain("Mon 9 Mar skipped");
    await press(button("Undo"));
    expect(asked.filter((a) => a.name === "skip").map((a) => a.input)).toEqual([
      { repeatId: "rpt_strength", date: "2026-03-09" },
      { repeatId: "rpt_strength", date: "2026-03-09", skip: false },
    ]);
    expect(words()).toContain("Mon 9 Mar is back on");
  });

  it("asks what becomes of the ones booked before it stops", async () => {
    await open({
      bookings: {
        ...weekly,
        "x.bookings.repeatStop": noting("stop", () => ({
          result: "stopped" as const,
          cancelled: 0,
          kept: 1,
        })) as never,
      },
    });
    await press(starting("6:30 pm · Strength"));
    expect(words()).toContain("RepeatsEvery Monday");
    await press(button("Stop every Monday"));
    expect(words()).toContain("Stop every Monday?");
    expect(asked.some((a) => a.name === "stop")).toBe(false);
    await press(button("Keep the one already booked"));
    expect(asked.filter((a) => a.name === "stop").map((a) => a.input)).toEqual([
      { repeatId: "rpt_strength", keep: true },
    ]);
    expect(words()).toContain("No more every Monday");
  });

  it("asks before it follows a class the gym moved", async () => {
    await open({
      bookings: {
        "x.bookings.repeats": {
          repeats: [
            {
              ...strength,
              state: "asking",
              weeks: [],
              held: 0,
              newTime: { weekday: 4, minute: 1080 },
            },
          ],
        },
        "x.bookings.repeatFollow": noting("follow", () => ({
          result: "following" as const,
          repeatId: "rpt_new",
          weekday: 4,
          minute: 1080,
        })) as never,
      },
    });
    expect(words()).toContain("Strength has moved to Thursday, 6:00 pm");
    await press(button("Book every Thursday"));
    expect(asked.filter((a) => a.name === "follow").map((a) => a.input)).toEqual([
      { repeatId: "rpt_strength" },
    ]);
    expect(words()).toContain("Strength, every Thursday 6:00 pm");
  });
});

describe("changing to another time (stage 166)", () => {
  const time = (id: string, day: string, coach: string, remaining: number) => ({
    id,
    title: "Strength",
    startsAt: `${day}T06:00:00.000Z`,
    endsAt: `${day}T07:00:00.000Z`,
    timeZone: "Europe/London",
    staffMember: { id: "stf", name: coach },
    places: { status: "available", places: 14, available: remaining },
  });
  const options = noting("options", () => ({
    result: "options" as const,
    until: null,
    guests: ["Tom"],
    classes: [
      time("cls_thu", "2026-03-05", "Tess Moran", 3),
      time("cls_fri", "2026-03-06", "Jonah Reyes", 8),
    ],
  })) as never;

  it("changes at one press, and says where it moved to", async () => {
    await open({
      bookings: {
        "x.bookings.changeOptions": options,
        "x.bookings.change": noting("change", () => ({
          result: "changed" as const,
          bookingId: "bk_new",
          classId: "cls_fri",
          startsAt: "2026-03-06T06:00:00.000Z",
          timeZone: "Europe/London",
        })) as never,
      },
    });
    await press(starting("6:30 pm · Strength"));
    await press(button("Change to another time"));
    expect(words()).toContain("From Mon 2 Mar, 6:30 pm");
    expect(words()).toContain("Tess Moran · 3 places left");
    expect(words()).toContain("Tom's place goes too.");
    await press(button("Change to Fri 6 Mar, 6:00 am, Jonah Reyes · 8 places left"));
    expect(asked.filter((a) => a.name === "change").map((a) => a.input)).toEqual([
      { bookingId: "bk_strength", toClassId: "cls_fri" },
    ]);
    expect(words()).toContain("Moved to Fri 6 Mar, 6:00 am");
  });

  it("stays on the page when the time filled meanwhile, and says so", async () => {
    await open({
      bookings: {
        "x.bookings.changeOptions": options,
        "x.bookings.change": noting("change", () => ({
          result: "refused" as const,
          reason: "full" as const,
          message: "This class is full.",
        })) as never,
      },
    });
    await press(starting("6:30 pm · Strength"));
    await press(button("Change to another time"));
    await press(button("Change to Thu 5 Mar, 6:00 am, Tess Moran · 3 places left"));
    expect(words()).toContain("This class is full.");
    expect(words()).toContain("From Mon 2 Mar, 6:30 pm");
  });

  it("is not offered once it is too late, or where the gym has it off", async () => {
    await open({
      bookings: {
        "x.bookings.mine": (input) => ({
          bookings: familyBookings(input).bookings.map((b) => ({ ...b, changeBy: null })),
        }),
      },
    });
    await press(starting("6:30 pm · Strength"));
    expect(words()).toContain("Cancel booking");
    expect(words()).not.toContain("Change to another time");
  });
});
