// @vitest-environment happy-dom
// Finding a class on a phone (stage 154): the days, the filter and its count, what is kept on the
// phone, a cancelled class with the next one of its kind, and an online class's link. The host's
// answers are the screen previews' made-up gym; React Native is drawn with plain elements.
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  busyDay,
  family,
  justMe,
  myWeek,
  timetableOf,
} from "../../../apps/screens/previews/data/bookings.ts";
import { type Answers, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { TimetableScreen } from "../blocks/bookings-native-timetable/timetable-screen.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
  type DeviceStorage,
} from "../client/index.ts";
import { t } from "../messages/en.ts";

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
const pressables = () => [...el.querySelectorAll<HTMLElement>("rn-pressable")];
/** Presses the last thing whose words are exactly these, else that has them. */
async function press(words: string) {
  const target =
    pressables().findLast((node) => node.textContent === words) ??
    pressables().findLast((node) => (node.textContent ?? "").includes(words));
  if (!target) throw new Error(`nothing to press says "${words}": ${el.textContent}`);
  await act(async () => target.click());
  await settle();
}
const says = (words: string) => expect(el.textContent).toContain(words);
const saysNo = (words: string) => expect(el.textContent).not.toContain(words);

/** The phone's own store, which outlives the app. */
function phone(kept: Record<string, string> = {}): DeviceStorage & { kept: typeof kept } {
  return {
    kept,
    getItem: async (key) => kept[key] ?? null,
    setItem: async (key, value) => {
      kept[key] = value;
    },
  };
}

async function open(answers: Answers<BookingsOperations> = {}, storage?: DeviceStorage) {
  const bookings = createBookingsHooks(
    react,
    fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
      "x.bookings.timetable": timetableOf(busyDay),
      "me.family": justMe,
      "x.bookings.mine": myWeek,
      ...answers,
    }),
  );
  await act(async () =>
    root.render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <TimetableScreen bookings={bookings} storage={storage} />
      </QueryClientProvider>,
    ),
  );
  await settle();
}

describe("finding a class on a phone", () => {
  it("shows today's classes first, and another day's when it is picked", async () => {
    await open();
    says("Kids Gymnastics");
    const today = el.textContent;
    await press("Tue3");
    expect(el.textContent).not.toBe(today);
    saysNo("Kids Gymnastics");
    says("Strength Foundations");
  });

  it("filters by coach over every day, says how many first, and keeps it on the phone", async () => {
    const storage = phone();
    await open({}, storage);
    await press("Filter");
    await press("Jonah Reyes");
    says("Show 3 classes");
    // Not applied until the button is pressed.
    expect(Object.keys(storage.kept)).toHaveLength(0);
    await press("Show 3 classes");
    saysNo("Kids Gymnastics");
    // Both days, the second not loaded before.
    says("Today, Mon 2 Mar");
    says("Tomorrow, Tue 3 Mar");
    expect(Object.values(storage.kept)).toHaveLength(1);

    // The app opened again on the same phone.
    act(() => root.unmount());
    root = createRoot(el);
    await open({}, storage);
    saysNo("Kids Gymnastics");
    says("Jonah Reyes");
    await press("Clear");
    says("Kids Gymnastics");
  });

  it("a coach who has left the timetable never hides every class", async () => {
    await open(
      {},
      phone({
        "bookings.classFilter": JSON.stringify({ staffMembers: ["stf_gone"] }),
      }),
    );
    says("Kids Gymnastics");
  });

  it("a cancelled class stays, says why, offers the next one and cannot be booked", async () => {
    await open();
    says("Mia is away today.");
    await press("Spin");
    says("Cancelled. Mia is away today.");
    says("Next Spin");
    says("Tue 3 Mar, 5:30 pm");
    expect(pressables().map((node) => node.textContent)).not.toContain("Book class");
    await press("See Tue 3 Mar");
    says("5:30 pm");
    saysNo("Kids Gymnastics");
  });

  it("shows who's going to a class from those who chose to be seen, and nothing when nobody is", async () => {
    const people = ["Tom F", "Mei Z", "Dean H", "Ana R", "Sol K"];
    const asked: unknown[] = [];
    let count = 8;
    await open({
      "x.bookings.going": (input) => {
        asked.push(input);
        return {
          going: count ? { count, people: people.map((name) => ({ name, picture: null })) } : null,
        };
      },
    });
    // Not asked for from the list: only for the class someone opens.
    expect(asked).toHaveLength(0);
    await press("Kids Gymnastics");
    says("8 going");
    expect(
      el.querySelector('[data-label^="8 going: Tom F, Mei Z, Dean H, Ana R, Sol K"]'),
    ).toBeTruthy();
    // One that is off has nobody going to it.
    await press(t("gym.app.titleClasses"));
    const before = asked.length;
    await press("Spin");
    saysNo("going");
    expect(asked).toHaveLength(before);
    act(() => root.unmount());
    root = createRoot(el);
    count = 0;
    await open({ "x.bookings.going": { going: null } });
    await press("Kids Gymnastics");
    saysNo("going");
  });

  it("a class not open to book yet says when, on its row and its page, with no Book", async () => {
    const day = busyDay.map((one) =>
      one.title === "Kids Gymnastics" ? { ...one, opensAt: "2026-03-02T21:00:00.000Z" } : one,
    );
    const asked: unknown[] = [];
    await open({
      "me.family": family,
      "x.bookings.timetable": (input) => {
        asked.push(input);
        return timetableOf(day)(input);
      },
    });
    const books = () =>
      pressables().filter((node) => (node.ariaLabel ?? "").startsWith("Book: Kids Gymnastics"));
    says("Booking opens");
    expect(books()).toHaveLength(0);
    await press("Kids Gymnastics");
    says("Booking opens");
    expect(pressables().map((node) => node.textContent)).not.toContain("Book class");
    // A child's own plan says when it opens to them.
    await press(t("gym.app.titleClasses"));
    await press("Who is it for?");
    await press("Leo");
    expect(asked).toContainEqual(expect.objectContaining({ forPersonId: "p_11" }));
  });

  it("a class for some ages asks for a date of birth that is not held, then books", async () => {
    const booked: unknown[] = [];
    let given = false;
    await open({
      "me.birthDate.set": () => {
        given = true;
        return {} as never;
      },
      "x.bookings.book": (input) => {
        booked.push(input);
        return given
          ? { result: "booked", bookingId: "b_new", classId: "c", holderId: null }
          : ({
              result: "refused",
              reason: "birth_date_needed",
              message: "We need your date of birth first.",
              ages: {
                personId: "p_10",
                self: true,
                title: "Kids Gymnastics",
                words: "Ages 6 to 12",
              },
            } as never);
      },
    });
    await press("Kids Gymnastics");
    await press("Book class");
    says("Kids Gymnastics is for ages 6 to 12.");
    expect(booked).toHaveLength(1);
  });

  it("a class here or online asks which on its page, and joins online as asked", async () => {
    const asked: unknown[] = [];
    await open({
      "x.bookings.book": (input) => {
        asked.push(input);
        throw new Error("no signal");
      },
    });
    await press("Mobility Flow");
    says("Link opens 6:15 pm");
    await press("Join online");
    expect(asked).toMatchObject([{ online: true }]);
  });

  it("someone booked gets the link once it is open, and it is not asked for before", async () => {
    const klass = busyDay.find((one) => one.title === "Mobility Flow");
    const first = myWeek.bookings[0];
    if (!klass || !first) throw new Error("the made-up gym changed");
    const booked = {
      bookings: [
        {
          ...first,
          state: "booked" as const,
          classId: klass.id,
          title: klass.title,
          startsAt: klass.startsAt,
          endsAt: klass.endsAt,
          online: {
            opensAt: klass.online?.opensAt ?? null,
            closesAt: klass.online?.closesAt ?? null,
            only: false,
            joining: true,
          },
        },
      ],
    } as typeof myWeek;
    const asked: unknown[] = [];
    const answers: Answers<BookingsOperations> = {
      "x.bookings.mine": booked,
      "x.bookings.joinLink": (input) => {
        asked.push(input);
        return {
          link: "https://video.example.com/mobility",
          opensAt: klass.online?.opensAt ?? null,
          closesAt: klass.online?.closesAt ?? null,
        };
      },
    };
    await open(answers);
    await press("Mobility Flow");
    says("Joining online");
    saysNo("Open the class link");
    expect(asked).toEqual([]);

    act(() => root.unmount());
    root = createRoot(el);
    vi.setSystemTime(new Date(Date.parse(String(klass.startsAt)) - 10 * 60_000));
    await open(answers);
    await press("Mobility Flow");
    says("Open the class link");
    expect(asked).toEqual([{ bookingId: first.id }]);
  });
});
