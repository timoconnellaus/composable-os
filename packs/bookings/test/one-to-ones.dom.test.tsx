// @vitest-environment happy-dom
// One to ones as a person presses them (stage 152): a member on the phone and on the website, a
// coach's own day, and staff setting one up. What matters: the member is told what pays and what
// cancelling costs before they press; a time someone else just took says so and shows what is
// left; a parent books for a child; a coach marks one done and books the next; and a one to one
// that nobody can book yet says why. The host's answers are the screen previews' made-up gym.
import type { CalendarEntry } from "@composable-os/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { twoLocations } from "../../../apps/screens/previews/data/locations.ts";
import {
  booking,
  type cancelling,
  check,
  coachAsks,
  coachSession,
  comingUp,
  freeTimes,
  offered,
  oneToOneAnswers,
  oneToOneHooks,
  setup,
} from "../../../apps/screens/previews/data/one-to-ones.ts";
import { type Answers, at, dayAfter, NOW } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import type { OpenedEntry } from "../../../blocks/native-calendar/calendar-screen.tsx";
import { inputs } from "../../../blocks/test/react-native-shim.tsx";
import { PersonCoach } from "../blocks/bookings-coach-asks/person-coach.tsx";
import { TodayCoachAsks } from "../blocks/bookings-coach-asks/today-coach-asks.tsx";
import { CoachDay } from "../blocks/bookings-coach-day/coach-day.tsx";
import { CoverACoach } from "../blocks/bookings-cover/cover.tsx";
import { TodayCover } from "../blocks/bookings-cover/today-cover.tsx";
import { oneToOneOpener } from "../blocks/bookings-native-one-to-ones/calendar-opener.tsx";
import { OneToOnesScreen } from "../blocks/bookings-native-one-to-ones/one-to-ones-part.tsx";
import { OneToOneSetup } from "../blocks/bookings-one-to-one-setup/setup.tsx";
import { OneToOnes } from "../blocks/bookings-one-to-ones/one-to-ones.tsx";
import type { BookingsOperations } from "../client/index.ts";
import { signsFirst } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

type In<K extends keyof BookingsOperations> = BookingsOperations[K]["input"];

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
async function draw(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () =>
    root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>),
  );
  await settle();
}
/** Presses what says the words: the last such, as a sheet or a dialog sits over the page. */
async function press(words: string) {
  const target = [
    ...document.querySelectorAll<HTMLElement>(
      "rn-pressable, button, [role=switch], [role=radio], label",
    ),
  ]
    .filter((node) =>
      `${node.textContent ?? ""} ${node.getAttribute("aria-label") ?? ""}`.includes(words),
    )
    .at(-1);
  if (!target) throw new Error(`nothing to press says "${words}": ${document.body.textContent}`);
  await act(async () => target.click());
  await settle();
}
async function type(label: string, value: string) {
  const labelled = [...el.querySelectorAll("label")].find((l) => l.textContent?.includes(label));
  const input =
    el.querySelector<HTMLInputElement>(`[aria-label="${label}"]`) ??
    (labelled?.htmlFor
      ? (document.getElementById(labelled.htmlFor) as HTMLInputElement | null)
      : null);
  if (!input) throw new Error(`no box is called "${label}"`);
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
}
const says = (words: string) => expect(document.body.textContent).toContain(words);
const saysNo = (words: string) => expect(document.body.textContent).not.toContain(words);

const phone = (answers: Answers<BookingsOperations> = {}) => {
  const bookings = oneToOneHooks(answers);
  return draw(<OneToOnesScreen bookings={bookings} context={{ from: "Book" }} />);
};
const web = (answers: Answers<BookingsOperations> = {}) => {
  const bookings = oneToOneHooks(answers);
  return draw(<OneToOnes bookings={bookings} />);
};

/** A business with two locations, and an hour that costs $80 at the second. */
const TWO_LOCATIONS = {
  "location.list": {
    items: [
      { id: "loc_main", name: "Kestrel Lane", state: "open", main: true },
      { id: "loc_harbour", name: "Harbour Road", state: "open", main: false },
    ],
  } as never,
  "location.values.list": {
    items: [
      {
        of: { object: "bookings.servicelength", id: "len_60" },
        field: "price",
        location: "loc_harbour",
        value: 80,
      },
    ],
  } as never,
};

// One already booked: opened from the calendar on the phone, from the list on the website.
const ENTRY: CalendarEntry = {
  kind: "bookings.appointment",
  label: "Appointment",
  id: "apt_late",
  title: "Personal training",
  startsAt: at("07:00", dayAfter(1)),
  endsAt: at("07:45", dayAfter(1)),
  timeZone: "UTC",
  place: null,
  who: "Kai Mercer",
  person: { id: "per_priya", self: true, name: null },
  state: "booked",
  section: null,
};
const LEOS = { id: "apt_leo", person: { id: "per_leo", self: false, name: "Leo" } };
const fromCalendar = (
  entry: CalendarEntry,
  answers: Answers<BookingsOperations> = {},
  over: Partial<OpenedEntry> = {},
) => {
  const page = oneToOneOpener(oneToOneHooks(answers))["bookings.appointment"];
  return draw(
    page?.({
      id: entry.id,
      entry,
      back: "Calendar",
      onBack: () => {},
      done: () => {},
      say: () => {},
      refresh: () => {},
      ...over,
    }),
  );
};
/** The host's answer when it holds no date of birth for the one asking. */
const ages = {
  personId: "per_priya",
  name: "Priya",
  self: true,
  title: "Personal training",
  words: "16 and over",
  signIn: false,
};
const birthDateNeeded = {
  result: "refused",
  reason: "birth_date_needed",
  message: "Personal training is for 16 and over. Add your date of birth to carry on.",
  ages,
} as never;
const phoneOne = (whose: "mine" | "Leo", answers: Answers<BookingsOperations>) =>
  fromCalendar(whose === "mine" ? ENTRY : { ...ENTRY, ...LEOS }, answers);
const webOne = async (whose: "mine" | "Leo", answers: Answers<BookingsOperations>) => {
  await web(answers);
  says("Coming up");
  await press(whose === "mine" ? "45 min with Kai Mercer" : "for Leo");
};

// The phone's and the website's are one run, so what a member is told is held to be the same.
describe.each([
  ["on the phone", phone, phoneOne],
  ["on the website", web, webOne],
])("a member's one to ones %s", (_where, open, openOne) => {
  it("picks a length, a coach and a time, is told what pays, and books it", async () => {
    const sent: In<"x.bookings.bookOneToOne">[] = [];
    await open({
      "x.bookings.bookOneToOne": (input) => {
        sent.push(input);
        return booking(input);
      },
    });
    says("Personal training");
    await press("Personal training30");
    await press("60 min");
    await press("Tess Walker");
    await press("See times");
    says("60 min with Tess Walker");
    await press("6:30");
    // Told before the press: what pays, that a long one uses 2, and until when it is free.
    says("10 pack");
    says("6 left, 4 after this");
    says("Uses 2 sessions");
    expect(sent).toEqual([]);
    await press("Book");
    expect(sent).toEqual([
      {
        serviceId: "svc_pt",
        lengthId: "len_60",
        startsAt: at("06:30", dayAfter(1)),
        staffMemberId: "stf_tess",
        holderId: "pas_10",
      },
    ]);
    says("Booked with Tess, tomorrow");
  });

  it("a time someone else just took: says so and shows what is left", async () => {
    let taken = false;
    await open({
      "x.bookings.oneToOneTimes": (input) => {
        const free = freeTimes(input);
        return taken
          ? {
              ...free,
              days: free.days.map((d) => ({
                ...d,
                times: d.times.filter((time) => !time.startsAt.includes("T06:30")),
              })),
            }
          : free;
      },
      "x.bookings.bookOneToOne": () => {
        taken = true;
        return {
          result: "refused",
          reason: "taken",
          message: "Someone just booked that time. Pick another.",
          startsAt: null,
          timesLeft: [],
        } as never;
      },
    });
    await press("Personal training30");
    await press("See times");
    await press("6:30");
    await press("Book");
    says("Someone just booked that time. Pick another.");
    says("Pick a time");
    saysNo("6:30");
    says("9:15");
  });

  it("a parent books for a child, whose own passes are the ones asked about", async () => {
    const asked: In<"x.bookings.oneToOneCheck">[] = [];
    const sent: In<"x.bookings.bookOneToOne">[] = [];
    await open({
      "x.bookings.oneToOneCheck": (input) => {
        asked.push(input);
        return check(input);
      },
      "x.bookings.bookOneToOne": (input) => {
        sent.push(input);
        return booking(input);
      },
    });
    await press("Personal training30");
    await press("Ava");
    await press("See times");
    await press("9:15");
    expect(asked.at(-1)?.personId).toBe("per_ava");
    // Ava holds nothing, so only paying at the gym is left, at the price they were shown.
    says("Pay at the gym");
    saysNo("10 pack");
    await press("Book");
    expect(sent).toEqual([expect.objectContaining({ personId: "per_ava", payThere: true })]);
    expect(sent[0]?.amount).toBe(50);
  });

  it("with nothing that covers it and no paying at the gym, says so and offers no Book", async () => {
    await open({
      "x.bookings.oneToOneCheck": (input) => ({
        ...(check(input) as Extract<ReturnType<typeof check>, { result: "check" }>),
        holders: [],
        there: null,
      }),
    });
    await press("Personal training30");
    await press("See times");
    await press("6:30");
    says("Nothing you have covers this");
    await expect(press("Agree and book")).rejects.toThrow();
    expect(
      [...document.querySelectorAll("button, rn-pressable")].some((b) => b.textContent === "Book"),
    ).toBe(false);
  });

  it("a day with no times left offers the next day that has some", async () => {
    await open();
    await press("Personal training30");
    await press("See times");
    // Three days from now has none; the fifth does.
    await press("Thu5");
    says("No times left on");
    await press("Go to");
    says("8:00");
  });

  it("a late cancel says what it costs and does nothing until it is pressed again", async () => {
    const sent: In<"x.bookings.cancelOneToOne">[] = [];
    await openOne("mine", {
      "x.bookings.cancelOneToOne": (input) => {
        sent.push(input);
        return {
          result: input.confirm ? "cancelled" : "preview",
          late: true,
          now: {
            cost: "uses",
            charge: null,
            back: null,
            backTo: null,
            on: null,
          },
          uses: 1,
          paid: null,
          owes: null,
          freeUntil: at("07:00"),
          moveUntil: null,
          currency: "AUD",
          message: "It uses the session.",
        };
      },
    });
    await press("Cancel booking");
    says("It uses the session.");
    says("It was free to cancel until");
    saysNo("Move it for free");
    expect(sent).toEqual([{ appointmentId: "apt_late" }]);
    await press("Cancel it");
    expect(sent.at(-1)).toEqual({ appointmentId: "apt_late", confirm: true, expect: "late" });
  });

  it("half back after the free time: says how much, and moves it free while that is allowed", async () => {
    const sent: In<"x.bookings.cancelOneToOne">[] = [];
    const answer = oneToOneAnswers["x.bookings.cancelOneToOne"] as typeof cancelling;
    await openOne("mine", {
      "x.bookings.cancelOneToOne": (input) => {
        sent.push(input);
        return answer(input);
      },
    });
    await press("Cancel booking");
    says("Cancel tomorrow?");
    says("You get $35 back, not $70.");
    says("Move it for free");
    await press("Cancel, get $35 back");
    // What they were shown goes back with the press, so a price that moved is refused by the host.
    expect(sent.at(-1)).toMatchObject({ appointmentId: "apt_late", confirm: true, charge: 35 });
  });

  it("one for two only: no time is offered until it says who comes too", async () => {
    const only = {
      ...offered,
      services: offered.services.map((s) => ({ ...s, forTwo: "only" as const, split: false })),
    };
    const sent: In<"x.bookings.bookOneToOne">[] = [];
    await open({
      "x.bookings.oneToOnes": only,
      "x.bookings.bookOneToOne": (input) => {
        sent.push(input);
        return booking(input);
      },
    });
    await press("Personal training30");
    says("Who is coming with you?");
    await press("See times");
    says("Add who is coming with you");
    saysNo("Pick a time");
    await press("Ava");
    await press("See times");
    await press("6:30");
    await press("Book");
    expect(sent).toMatchObject([{ second: { personId: "per_ava" } }]);
  });

  it("somebody else is brought by first and last name", async () => {
    const only = {
      ...offered,
      services: offered.services.map((s) => ({ ...s, forTwo: "only" as const, split: false })),
    };
    const sent: In<"x.bookings.bookOneToOne">[] = [];
    await open({
      "x.bookings.oneToOnes": only,
      "x.bookings.bookOneToOne": (input) => {
        sent.push(input);
        return booking(input);
      },
    });
    /** The website's box by its label, the phone's by the name it is read out as. */
    const name = async (label: string, need: string, text: string) => {
      const onWebsite = [...el.querySelectorAll("label")].some((l) =>
        l.textContent?.includes(label),
      );
      if (onWebsite) await type(label, text);
      else await act(async () => inputs.get(`${label}${need}`)?.(text));
    };
    await press("Personal training30");
    await press("Somebody else");
    await name("Their first name", ", required", "June");
    await name("Their last name", " (optional)", "Park");
    await press("See times");
    await press("6:30");
    await press("Book");
    expect(sent).toMatchObject([{ second: { name: "June Park" } }]);
  });

  it("a different coach is asked for from the booking, without saying why", async () => {
    const asked: In<"x.bookings.askAboutCoach">[] = [];
    await openOne("Leo", {
      "x.bookings.askAboutCoach": (input) => {
        asked.push(input);
        return { result: "asked", askId: "ask_1", message: "Asked." };
      },
    });
    await press("I'd like a different coach");
    says("You don't have to say why.");
    await press("Ask");
    expect(asked).toMatchObject([{ kind: "different", appointmentId: "apt_leo" }]);
  });

  it("says who stands in, that a week was left out and why, and stops a weekly time", async () => {
    const stopped: unknown[] = [];
    await open({
      "x.bookings.stopWeeklyTime": (input) => {
        stopped.push(input);
        return { result: "stopped", weeklyId: input.weeklyId, message: "Stopped." };
      },
    });
    says("Every Thursday, 6:30 am");
    says("Kai is away");
    says("Next review, week of");
    await press("Every Thursday");
    await press("Stop it");
    expect(stopped).toEqual([{ weeklyId: "wkt_priya" }]);
  });

  it("while it is still free, moving is offered first, with the same coach", async () => {
    const asked: In<"x.bookings.oneToOneTimes">[] = [];
    const moved: In<"x.bookings.moveOneToOne">[] = [];
    await openOne("Leo", {
      "x.bookings.oneToOneTimes": (input) => {
        asked.push(input);
        return freeTimes(input);
      },
      "x.bookings.moveOneToOne": (input) => {
        moved.push(input);
        return { result: "refused", reason: "taken", message: "That time has just gone." } as never;
      },
    });
    // Leo's, among the parent's own, by his name.
    says("Leo");
    await press("Cancel booking");
    await press("Move it for free");
    expect(asked.at(-1)).toMatchObject({
      appointmentId: "apt_leo",
      staffMemberId: "stf_rosa",
      personId: "per_leo",
    });
    await press("4:00");
    expect(moved).toEqual([{ appointmentId: "apt_leo", startsAt: at("16:00", dayAfter(2)) }]);
    says("That time has just gone.");
  });

  it("no date of birth held: asked for in place, with nothing booked or moved", async () => {
    await open({ "x.bookings.bookOneToOne": () => birthDateNeeded });
    await press("Personal training30");
    await press("See times");
    await press("6:30");
    await press("Book");
    says("Your date of birth");
    says("Personal training is for 16 and over. We only ask once.");
    await press("Check and book");
    says("10 pack");
    act(() => root.render(null));
    await openOne("Leo", {
      "x.bookings.oneToOneTimes": freeTimes,
      "x.bookings.moveOneToOne": () => birthDateNeeded,
    });
    await press("Move");
    await press("4:00");
    says("Your date of birth");
    await press("Move to");
    says("4:00");
  });

  it("a parent who has not signed for a child is asked to, with nothing booked", async () => {
    await open({
      "me.family.statement": { statement: "I am Leo's parent or guardian." },
      "x.bookings.bookOneToOne": () => {
        throw signsFirst("Leo");
      },
    });
    await press("Personal training30");
    await press("Leo");
    await press("See times");
    await press("6:30");
    await press("Book");
    says("I am Leo's parent or guardian.");
    saysNo("Booked");
  });

  it("on hold: the host's words, on the page where they pressed Book", async () => {
    const message = "Your bookings are on hold until 1 March. Message the gym.";
    await open({
      "x.bookings.bookOneToOne": () =>
        ({ result: "refused", reason: "on_hold", message, times: [] }) as never,
    });
    await press("Personal training30");
    await press("See times");
    await press("6:30");
    await press("Book");
    says(message);
    says("10 pack");
  });

  it("offers nothing: says so", async () => {
    await open({
      "x.bookings.oneToOnes": { ...offered, services: [] },
      "x.bookings.myOneToOnes": { ...comingUp, oneToOnes: [] },
    });
    says("No one to ones to book");
    saysNo("Coming up");
  });
});

it.each([
  [
    "on the phone",
    (answers: Answers<BookingsOperations>) =>
      draw(
        <OneToOnesScreen
          bookings={oneToOneHooks(answers)}
          context={{ from: "Book", location: "loc_2" }}
        />,
      ),
  ],
  ["on the website", web],
])(
  "with two locations %s, everything is asked of the one it is at, which is named",
  async (_where, open) => {
    const asked: Record<string, string | undefined> = {};
    const sent: In<"x.bookings.bookOneToOne">[] = [];
    await open({
      "location.shown": { ...twoLocations, home: "loc_2" },
      "x.bookings.oneToOnes": (input) => {
        asked.offered = input.location;
        return offered;
      },
      "x.bookings.oneToOneTimes": (input) => {
        asked.times = input.location;
        return freeTimes(input);
      },
      "x.bookings.oneToOneCheck": (input) => {
        asked.check = input.location;
        return { ...check(input), location: { id: "loc_2", name: "Harbour Road" } } as never;
      },
      "x.bookings.bookOneToOne": (input) => {
        sent.push(input);
        return booking(input);
      },
    });
    await press("Personal training30");
    await press("60 min");
    await press("Tess Walker");
    await press("See times");
    await press("6:30");
    says("Harbour Road");
    await press("Book");
    expect(asked).toEqual({ offered: "loc_2", times: "loc_2", check: "loc_2" });
    expect(sent).toMatchObject([{ location: "loc_2" }]);
  },
);

it("a date of birth given on the phone goes on to book, then to move", async () => {
  const given: unknown[] = [];
  const booked: unknown[] = [];
  const answers: Answers<BookingsOperations> = {
    "me.birthDate.set": ((input: unknown) => {
      given.push(input);
      return {};
    }) as never,
    "x.bookings.bookOneToOne": (input) => {
      if (!given.length) return birthDateNeeded;
      booked.push(input.startsAt);
      return booking(input);
    },
    "x.bookings.oneToOneTimes": freeTimes,
    "x.bookings.moveOneToOne": ((input: { startsAt: string }) => {
      if (!given.length) return birthDateNeeded;
      booked.push(input.startsAt);
      return { result: "refused", reason: "ages", message: "You are 15.", ages };
    }) as never,
  };
  const give = async (then: string) => {
    says("Your date of birth");
    await press("Not set");
    await press("Save");
    await press(then);
  };
  await phone(answers);
  await press("Personal training30");
  await press("See times");
  await press("6:30");
  await press("Book");
  await give("Book");
  expect(given).toEqual([{ birthDate: "1996-01-01" }]);
  expect(booked).toEqual([at("06:30", dayAfter(1))]);
  says("Booked with Tess");
  given.length = 0;
  booked.length = 0;
  act(() => root.render(null));
  await phoneOne("Leo", answers);
  await press("Move");
  await press("4:00");
  await give("Move");
  expect(booked).toEqual([at("16:00", dayAfter(2))]);
  // Too young after all: said over the times, with the booking as it was.
  says("You are 15.");
  saysNo("Your date of birth");
});

describe("one opened from the phone's calendar", () => {
  it("adds to the phone's calendar, and a cancel goes back there and says so", async () => {
    const saved: string[] = [];
    const told: string[] = [];
    await fromCalendar(
      ENTRY,
      {},
      {
        addToPhone: async (entry) => saved.push(entry.id) > 0,
        done: ({ message }) => told.push(message),
      },
    );
    await press("Add to phone calendar");
    expect(saved).toEqual(["apt_late"]);
    says("Added to your phone calendar");
    await press("Cancel booking");
    await press("Cancel, get $35 back");
    expect(told).toHaveLength(1);
  });

  it("one that is over says how it stands, with nothing to cancel", async () => {
    const [one] = comingUp.oneToOnes;
    if (!one) throw new Error("the made-up gym has none");
    await fromCalendar(
      { ...ENTRY, state: "came" },
      { "x.bookings.myOneToOnes": { ...comingUp, oneToOnes: [{ ...one, state: "attended" }] } },
    );
    says("Came");
    saysNo("Cancel booking");
  });

  it("one that is not theirs, or no longer there, goes back to the calendar", async () => {
    let back = 0;
    await fromCalendar(
      ENTRY,
      { "x.bookings.myOneToOnes": { ...comingUp, oneToOnes: [] } },
      { onBack: () => back++ },
    );
    expect(back).toBeGreaterThan(0);
  });
});

describe("a coach's own day", () => {
  const day = (answers: Answers<BookingsOperations> = {}) => {
    const bookings = oneToOneHooks(answers);
    return draw(<CoachDay bookings={bookings} />);
  };

  it("lists theirs in order, opens one with what pays and the note, and marks a no-show", async () => {
    const marks: In<"x.bookings.coachMark">[] = [];
    await day({
      "x.bookings.coachMark": (input) => {
        marks.push(input);
        return { result: input.mark, appointmentId: input.appointmentId };
      },
    });
    says("3 one to ones, 1 done");
    await press("8:30 am · Priya Nair");
    says("10 pack");
    says("Left knee is still sore after Thursday.");
    await press("No-show");
    expect(marks).toEqual([{ appointmentId: "apt_priya", mark: "no_show" }]);
    says("Priya Nair is marked as a no-show");
  });

  it("marks one done, then books the next at the same time next week", async () => {
    const next: In<"x.bookings.coachBookNext">[] = [];
    await day({
      "x.bookings.coachBookNext": (input) => {
        next.push(input);
        return {
          result: "booked",
          appointmentId: "apt_next",
          staffMember: { id: "stf_tess", name: "Tess Walker" },
          startsAt: input.startsAt,
          endsAt: input.startsAt,
          timeZone: "Europe/London",
          uses: 1,
          owes: null,
          message: "Booked.",
        };
      },
    });
    await press("8:30 am · Priya Nair");
    await press("Mark done");
    says("Book Priya's next?");
    await press("Book");
    expect(next).toEqual([{ appointmentId: "apt_priya", startsAt: at("08:30", dayAfter(7)) }]);
    says("Priya is booked");
  });

  it("keeps the time every week, until a day, and says so", async () => {
    const held: In<"x.bookings.coachHoldWeekly">[] = [];
    await day({
      "x.bookings.coachHoldWeekly": (input) => {
        held.push(input);
        return { result: "held", weeklyId: "wkt_1", booked: 4, missed: [], message: "Kept." };
      },
    });
    await press("8:30 am · Priya Nair");
    await press("Mark done");
    await press("Every Monday, 8:30 am");
    says("Holds the time while a pass or plan pays");
    await press("Book");
    expect(held).toEqual([
      { appointmentId: "apt_priya", startsAt: at("08:30", dayAfter(7)), keepPaused: false },
    ]);
    says("Priya has every Monday, 8:30 am");
  });

  it("one that can't be kept every week is not offered it", async () => {
    await day({
      "x.bookings.coachOneToOne": (input) => ({ ...coachSession(input), mayHold: false }) as never,
    });
    await press("8:30 am · Priya Nair");
    await press("Mark done");
    saysNo("Every Monday");
  });

  it("a mark the host refuses keeps the page open with why", async () => {
    await day({
      "x.bookings.coachMark": () =>
        ({ result: "refused", reason: "too_early", message: "It has not started yet." }) as never,
    });
    await press("12:00 pm · June Papadopoulos-Henderson");
    await press("Mark done");
    says("It has not started yet.");
    saysNo("Book June's next?");
  });

  it("someone with no staff profile is told what to do", async () => {
    await day({
      "x.bookings.coachOneToOnes": {
        date: "2026-03-02",
        timeZone: "Europe/London",
        profile: false,
        sessions: [],
      },
    });
    says("You aren't set up to give one to ones");
  });
});

describe("covering a coach who is away", () => {
  it("offers only who the host says is free, leaves the rest, and tells people once", async () => {
    const saves: In<"x.bookings.coverSave">[] = [];
    await draw(
      <CoverACoach
        recordId="stf_kai"
        bookings={oneToOneHooks({
          "x.bookings.coverSave": (input) => {
            saves.push(input);
            return {
              covered: 0,
              asked: 0,
              left: [{ appointmentId: "apt_c1", message: "Tess is not free any more." }],
              message: "Nothing was covered.",
            };
          },
        })}
      />,
    );
    says("Nobody who gives it is free then.");
    says("asked to pick another time");
    await press("Cover 1 booking");
    expect(saves).toEqual([{ bookings: [{ appointmentId: "apt_c1", staffMemberId: "stf_tess" }] }]);
    says("Nothing was covered.");
    says("Tess is not free any more.");
  });

  it("with nobody to cover, Today shows nothing", async () => {
    await draw(
      <TodayCover
        bookings={oneToOneHooks({ "x.bookings.coverNeeded": { timeOff: true, staffMembers: [] } })}
      />,
    );
    expect(el.textContent).toBe("");
  });
});

describe("what was asked about a coach", () => {
  it("is answered on Today, and one asked not to have learns only that there is more", async () => {
    const answers: In<"x.bookings.answerCoachAsk">[] = [];
    await draw(
      <TodayCoachAsks
        bookings={oneToOneHooks({
          "x.bookings.coachAsks": { ...coachAsks, asks: coachAsks.asks.slice(1), hidden: 1 },
          "x.bookings.answerCoachAsk": (input) => {
            answers.push(input);
            return { result: "answered", askId: input.askId, message: "Answered." };
          },
        })}
      />,
    );
    saysNo("June");
    says("somebody else");
    await press("Yes to Tom Whitfield");
    expect(answers).toEqual([{ askId: "ask_tom", yes: true }]);
    says("Answered.");
  });

  it("whose coach somebody has is on their page, with what is kept for them", async () => {
    await draw(<PersonCoach bookings={oneToOneHooks()} personId="per_priya" />);
    says("Tess Walker");
    says("Every Thursday, 6:30 am");
  });
});

describe("setting one up", () => {
  const setUp = (answers: Answers<BookingsOperations> = {}) => {
    const bookings = oneToOneHooks(answers);
    return draw(<OneToOneSetup bookings={bookings} />);
  };

  it("lists each with who can book it, and why nobody can", async () => {
    await setUp();
    says("Personal training");
    says("nobody gives it yet");
  });

  it("warns when someone who gives it has no hours set, before anybody finds no times", async () => {
    await setUp();
    await press("Personal training");
    says("Rosa Delgado");
    expect(
      [...document.querySelectorAll("[role=alert]")].some((a) =>
        a.textContent?.includes("Rosa Delgado"),
      ),
    ).toBe(true);
  });

  it("saves lengths, prices and what a long one uses together, and keeps the new one's id", async () => {
    const saves: In<"x.bookings.oneToOneSave">[] = [];
    await setUp({
      "x.bookings.oneToOneSave": (input) => {
        saves.push(input);
        return {
          result: "saved",
          serviceId: "svc_pt",
          online: input.online,
          lengthIds: [null, "len_60", "len_90"].slice(0, input.lengths.length),
        };
      },
    });
    await press("Personal training");
    await press("Length");
    await type("Minutes, length 3", "90");
    await type("Price, length 3", "120");
    // The phone beside it already shows what a member would see.
    says("$120");
    await press("Save");
    expect(saves[0]).toMatchObject({
      serviceId: "svc_pt",
      online: true,
      lengths: [
        { id: null, minutes: 45, price: 70, uses: 1 },
        { id: "len_60", minutes: 60, price: 85, uses: 2 },
        { id: null, minutes: 90, price: 120, uses: 1 },
      ],
    });
    says("Saved");
    // Saved again, the new length is the one there is, never a second.
    await press("Save");
    expect(saves[1]?.lengths[2]?.id).toBe("len_90");
  });

  it("saves what cancelling costs, in steps, and shows it as a member reads it", async () => {
    const saves: In<"x.bookings.oneToOneSave">[] = [];
    await setUp({
      "x.bookings.oneToOneSave": (input) => {
        saves.push(input);
        return { result: "saved", serviceId: "svc_pt", online: true, lengthIds: [null, "len_60"] };
      },
    });
    await press("Personal training");
    says("After that it costs 50%, from 4 hours before it uses the session.");
    await press("Another step");
    await press("Save");
    expect(saves[0]).toMatchObject({
      forTwo: "may",
      pairSplit: true,
      freeOnUs: true,
      cancel: {
        costs: "share",
        share: 50,
        steps: [
          { minutes: 240, costs: "uses" },
          { minutes: 60, costs: "uses" },
        ],
      },
      lengths: [{ each: 45 }, { each: null }],
    });
  });

  it("a regular review needs a plan, and is not offered without any", async () => {
    const saves: unknown[] = [];
    const save = {
      "x.bookings.oneToOneSave": (input: unknown) => {
        saves.push(input);
        return { result: "saved", serviceId: "svc_pt", online: true, lengthIds: [null, "len_60"] };
      },
    } as Answers<BookingsOperations>;
    await setUp(save);
    await press("Personal training");
    await press("Regular review");
    await press("Save");
    expect(saves).toEqual([]);
    await press("Coached");
    await press("Save");
    expect(saves).toMatchObject([{ reviewWeeks: 5, reviewPlans: ["pln_coached"] }]);
    act(() => root.render(null));
    await setUp({ "x.bookings.oneToOneSetup": { ...setup, plans: null } });
    await press("Personal training");
    saysNo("Regular review");
  });

  it("a change just saved can be put back", async () => {
    const saves: In<"x.bookings.oneToOneSave">[] = [];
    await setUp({
      "x.bookings.oneToOneSave": (input) => {
        saves.push(input);
        return { result: "saved", serviceId: "svc_pt", online: true, lengthIds: [null, "len_60"] };
      },
    });
    await press("Personal training");
    await press("Remove length 2");
    await press("Save");
    expect(saves[0]?.lengths).toHaveLength(1);
    await press("Undo");
    expect(saves[1]?.lengths.map((l) => l.minutes)).toEqual([45, 60]);
    says("Put back as it was");
  });

  it("a length that is not a number of minutes is said beside it, and nothing is saved", async () => {
    const saves: unknown[] = [];
    await setUp({
      "x.bookings.oneToOneSave": (input) => {
        saves.push(input);
        return { result: "saved", serviceId: "svc_pt", online: true, lengthIds: [null] };
      },
    });
    await press("Personal training");
    await type("Minutes, length 1", "7");
    await press("Save");
    says("Write each length in minutes, from 5 to 480, in steps of 5.");
    expect(saves).toEqual([]);
  });

  it("a price of its own at one location is saved with the rest, and Undo takes it back", async () => {
    const sets: In<"location.values.set">[] = [];
    await setUp({
      ...TWO_LOCATIONS,
      "x.bookings.oneToOneSave": {
        result: "saved",
        serviceId: "svc_pt",
        online: true,
        lengthIds: [null, "len_60"],
      },
      "location.values.set": (input) => {
        sets.push(input);
        return {} as never;
      },
    });
    await press("Personal training");
    says("At Harbour Road");
    await type("Price, length 2 at Harbour Road", "75");
    expect(sets).toEqual([]);
    await press("Save");
    const of = { object: "bookings.servicelength", id: "len_60" };
    expect(sets).toEqual([{ of, field: "price", location: "loc_harbour", value: 75 }]);
    await press("Undo");
    expect(sets[1]).toEqual({ of, field: "price", location: "loc_harbour", value: 80 });
  });

  it("with one location says nothing of locations", async () => {
    await setUp();
    await press("Personal training");
    saysNo("every location");
  });

  it("with none yet, says what one is and adds the first", async () => {
    await setUp({ "x.bookings.oneToOneSetup": { ...setup, services: [] } });
    says("No one to ones yet");
    await press("Add a one to one");
    says("New one to one");
    says("Nobody can book it until you pick someone.");
  });
});
