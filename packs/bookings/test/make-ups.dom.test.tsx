// @vitest-environment happy-dom
// Make-up classes as a person presses them (stage 182): on the phone and the website, who has one,
// until when and what it can be used for, and a class booked with it for the right person; the
// desk's add and take off, each with a reason; what pays for a class, changed before it is booked;
// and the gym's own rules. The answers are the previews' made-up gym.
import { act } from "react";
import { describe, expect, it, vi } from "vitest";
import { bookingSettings, onSale } from "../../../apps/screens/previews/data/booking-settings.ts";
import {
  busyDay,
  justMe,
  myWeek,
  timetableOf,
} from "../../../apps/screens/previews/data/bookings.ts";
import { makeUpHooks } from "../../../apps/screens/previews/data/make-ups.ts";
import { type Answers, NOW } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { PersonMakeUps } from "../blocks/bookings-make-ups/person-make-ups.tsx";
import { MakeUpsScreen } from "../blocks/bookings-native-make-ups/make-ups-screen.tsx";
import { TimetableScreen } from "../blocks/bookings-native-timetable/timetable-screen.tsx";
import { ClassSettings } from "../blocks/bookings-settings/class-settings.tsx";
import { MyBookings } from "../blocks/bookings-timetable/my-bookings.tsx";
import type { BookingsOperations } from "../client/index.ts";
import { page, says, saysNo } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

type Given = Answers<BookingsOperations>;
const { draw, press, type, find } = page(new Date(`${NOW}Z`));

const booked = (input: { classId: string; holderId?: string | undefined }) =>
  ({
    result: "booked",
    bookingId: "bkg_new",
    classId: input.classId,
    holderId: input.holderId ?? null,
    message: "Booked.",
  }) as const;

const onPhone = (personId: string) => (answers: Given) =>
  draw(
    <MakeUpsScreen
      bookings={makeUpHooks(answers)}
      personId={personId}
      back="Home"
      onBack={() => {}}
    />,
  );
const onWeb = (answers: Given) =>
  draw(
    <MyBookings
      bookings={makeUpHooks({
        "me.family": justMe,
        "x.bookings.mine": { ...myWeek, bookings: [] },
        "x.bookings.repeats": { repeats: [] },
        ...answers,
      })}
    />,
  );

describe("a member's make-ups", () => {
  it.each([
    ["on the phone", onPhone("per_priya"), "Use by Tue 31 Mar", "Book, "],
    ["on the website", onWeb, "See classes, Use by Tue 31 Mar", "Book "],
  ])("says when it ends and what for, and books with it %s", async (_where, open, row, first) => {
    const book = vi.fn(booked);
    await open({ "x.bookings.book": book });
    says("Use by Tue 31 Mar");
    says("For Strength or Mobility");
    says("Missed Strength, Wed 18 Feb");
    await press(row);
    says("Classes that take this make-up");
    await press(first);
    expect(book).toHaveBeenCalledTimes(1);
    expect(book.mock.calls[0]?.[0]).toMatchObject({ holderId: "mku_1", waitlist: false });
    expect(book.mock.calls[0]?.[0]).not.toHaveProperty("forPersonId");
    says("Booked with your make-up.");
  });

  it("a child's is said to be theirs alone, and books for them", async () => {
    const book = vi.fn(booked);
    await onPhone("per_leo")({ "x.bookings.book": book });
    says("Only Leo can use these.");
    await press("Use by Thu 30 Apr");
    says("Takes a make-up from");
    await press("Book, ");
    expect(book.mock.calls[0]?.[0]).toMatchObject({ holderId: "mku_3", forPersonId: "per_leo" });
  });

  it("a refusal stays on the page, in the host's words", async () => {
    await onPhone("per_priya")({
      "x.bookings.book": {
        result: "refused",
        reason: "full",
        message: "This class is full now.",
      } as never,
    });
    await press("Use by Tue 31 Mar");
    await press("Book, ");
    says("This class is full now.");
    says("Classes that take this make-up");
  });
});

describe("what pays for a class", () => {
  const open = async (answers: Given) => {
    await draw(
      <TimetableScreen
        bookings={makeUpHooks({
          "x.bookings.timetable": timetableOf(busyDay),
          "me.family": justMe,
          "x.bookings.mine": { ...myWeek, bookings: [] },
          "x.bookings.repeatFor": { may: false, repeatId: null, dates: [] } as never,
          ...answers,
        })}
      />,
    );
    // The class's row, not the "Book" on it.
    const row = [...document.querySelectorAll<HTMLElement>("[data-label]")].find((one) =>
      one.dataset.label?.startsWith("Strength Foundations"),
    );
    await act(async () => row?.click());
    await act(async () => new Promise((done) => setTimeout(done, 0)));
  };

  it("says the host's pick, and books with another one picked", async () => {
    const book = vi.fn(booked);
    await open({ "x.bookings.book": book });
    says("Booked with Make-up class.");
    await press("Pays with");
    says("6 left, until Tue 2 Jun");
    await press("10 visits");
    says("Booked with 10 visits.");
    await press("Book class");
    expect(book.mock.calls[0]?.[0]).toMatchObject({ holderId: "pas_ten" });
  });

  it("offers no choice with one thing to pay with, and leaves the pick to the host", async () => {
    const book = vi.fn(booked);
    await open({
      "x.bookings.payWith": {
        options: [{ id: "mem_1", title: "Unlimited", left: null, until: null }],
      },
      "x.bookings.book": book,
    });
    says("Booked with Unlimited.");
    saysNo("Pays with");
    await press("Book class");
    expect(book.mock.calls[0]?.[0]).not.toHaveProperty("holderId");
  });
});

describe("the desk", () => {
  const open = (answers: Given = {}) =>
    draw(<PersonMakeUps bookings={makeUpHooks(answers)} personId="per_priya" />);

  it("adds one for the class types the gym makes up, only with a reason", async () => {
    const give = vi.fn(() => ({ makeUpId: "mku_new", until: null }));
    await open({ "x.bookings.makeUpGive": give });
    says("Class ran short (Tess Walker)");
    await press("Add a make-up");
    await press("Add a make-up");
    says("Add a reason");
    expect(give).not.toHaveBeenCalled();
    await type("Why", "The room flooded");
    await type("Last day", "2026-04-30");
    await press("Add a make-up");
    expect(give).toHaveBeenCalledWith({
      personId: "per_priya",
      classTypeIds: ["ct_junior", "ct_strength"],
      lastDay: "2026-04-30",
      reason: "The room flooded",
    });
    says("Make-up added.");
  });

  it("takes one off, only with a reason", async () => {
    const off = vi.fn(({ makeUpId }: { makeUpId: string }) => ({ makeUpId }));
    await open({ "x.bookings.makeUpTakeOff": off });
    await press("Take off, Use by Tue 31 Mar");
    says("Take off this make-up?");
    await type("Why", "Added twice");
    await press("Take off");
    expect(off).toHaveBeenCalledWith({ makeUpId: "mku_1", reason: "Added twice" });
    says("Make-up taken off.");
  });
});

describe("Class settings", () => {
  const open = (answers: Given = {}) =>
    draw(
      <ClassSettings
        bookings={makeUpHooks({
          "extensionSettings.list": bookingSettings,
          "record.list": onSale,
          "settings.get": { baseCurrency: "AUD" },
          ...answers,
        })}
        links={{ list: (object) => `/o/${object}` } as never}
      />,
    );

  it("ticks the class types it is for, and says what a member sees", async () => {
    const save = vi.fn(() => ({}) as never);
    await open({ "record.update": save });
    says("Missed classes can be made up for");
    says("If they say so 4 hours before");
    const ticks = document.querySelector('[aria-label^="Class types whose"]');
    const label = [...(ticks?.querySelectorAll("label") ?? [])].find(
      (one) => one.textContent === "Mobility",
    );
    await act(async () => label?.click());
    expect(save).toHaveBeenCalledWith({
      object: "bookings.classtype",
      id: "ct_mobility",
      values: { makeUps: true },
    });
  });

  it("off, it is one sentence", async () => {
    const [item] = bookingSettings.items;
    await open({
      "extensionSettings.list": {
        items: [{ extension: "bookings", values: { ...item?.values, makeUps: "off" } }],
      },
    });
    says("Missed classes can be made up for");
    saysNo("A make-up can be used until");
    expect(find("Use make-ups in another class type")).toBeUndefined();
  });

  it("by the term, asks for the terms' dates", async () => {
    const [item] = bookingSettings.items;
    await open({
      "extensionSettings.list": {
        items: [{ extension: "bookings", values: { ...item?.values, makeUpUseBy: "term" } }],
      },
    });
    says("Your terms' dates aren't set");
    says("Add your terms");
  });
});
