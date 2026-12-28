// @vitest-environment happy-dom
// Paying by card in the phone app as a person presses it (stage 171): the pay step itself, and the
// way to it from a room, a one to one, a class and the calendar. What matters: the amount is on the
// button; a card they have is one press; what happened on the payment page is the host's to say;
// the place is let go when they turn back, never while nobody knows; and where a gym does not take
// cards in the app, nothing about paying is there. The answers are the previews' made-up gym.
import type { CalendarEntry, PayInAppOperations, PaySheet } from "@composable-os/client";
import { describe, expect, it } from "vitest";
import {
  busyDay,
  justMe,
  myWeek,
  timetableOf,
} from "../../../apps/screens/previews/data/bookings.ts";
import { reformerNeeds } from "../../../apps/screens/previews/data/bring.ts";
import { check, oneToOneHooks } from "../../../apps/screens/previews/data/one-to-ones.ts";
import { payInApp } from "../../../apps/screens/previews/data/pay.ts";
import { myRooms, roomCheck, roomHooks } from "../../../apps/screens/previews/data/rooms.ts";
import { type Answers, at, fakeClient, NOW, react } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { PayStep, type PayWay } from "../../../blocks/native-pay/pay-step.tsx";
import { OneToOnesScreen } from "../blocks/bookings-native-one-to-ones/one-to-ones-part.tsx";
import { roomOpener } from "../blocks/bookings-native-rooms/calendar-opener.tsx";
import { RoomsScreen } from "../blocks/bookings-native-rooms/rooms-part.tsx";
import { TimetableScreen } from "../blocks/bookings-native-timetable/timetable-screen.tsx";
import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "../client/index.ts";
import { page, says, saysNo } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

type Paying = Answers<PayInAppOperations>;
const { draw, find, press } = page(new Date(`${NOW}Z`));

const HELD = { state: "to_pay" as const, expiresAt: at("09:40") };
const NO_CARD: Paying = {
  "order.inApp": { on: true, card: null, price: null, currency: "AUD" },
};
const OFF: Paying = {
  "order.inApp": { on: false, card: null, price: null, currency: "AUD" },
};
const toPay = (over: Partial<PayInAppOperations["order.toPay"]["output"]> = {}) => ({
  currency: "AUD",
  due: 2_400,
  giftCard: 0,
  credit: 0,
  card: 2_400,
  creditToUse: 0,
  takesGiftCard: false,
  ...over,
});

/** The host, remembering what it was asked to do. `after` is how the order stands once paid for. */
function host(answers: Paying = {}, after: "paid" | "to_pay" | "gone" = "paid") {
  const did: string[] = [];
  let state: "paid" | "to_pay" | "gone" = "to_pay";
  const sheet: PaySheet = {
    open: async (url) => {
      did.push(`opened ${url}`);
      state = after;
    },
    close: () => {},
  };
  const pay = payInApp(
    {
      "order.inAppState": () => ({ ...HELD, state }),
      "order.chargeSavedCard": (input) => {
        did.push(`charged ${input.amount}`);
        state = after;
        return { status: after === "to_pay" ? "declined" : "paid" };
      },
      "order.letGo": (input) => {
        did.push("let go");
        return { id: input.id };
      },
      ...answers,
    },
    sheet,
  );
  return { pay, did };
}

describe("the pay step", () => {
  const step = async (
    given: ReturnType<typeof host>,
    over: { start?: PayWay; keep?: boolean } = {},
  ) => {
    await draw(
      <PayStep
        pay={given.pay}
        order={{ id: "ord_1", minutes: 10 }}
        what={[{ title: "Sauna" }, { title: "Thu 5 Mar, 5:00 pm" }]}
        back="Check and book"
        onBack={() => given.did.push("back")}
        onPaid={() => given.did.push("paid")}
        onGone={(words) => given.did.push(words)}
        onPaying={(words) => given.did.push(words)}
        {...over}
      />,
    );
    return given.did;
  };

  it("says what, until when it is held, and pays with the card they have in one press", async () => {
    const did = await step(host());
    says("Sauna");
    says("Held for you until 9:40 am");
    says("Visa ending 4242");
    await press("Pay $24.00");
    expect(did).toEqual(["charged 2400", "paid"]);
  });

  it("another card opens the gym's payment page, and paid is the host's word", async () => {
    const did = await step(host());
    await press("Another card");
    await press("Pay $24.00");
    expect(did).toEqual(["opened https://pay.example/page", "paid"]);
  });

  it("with no card here, offers only the payment page", async () => {
    await step(host(NO_CARD));
    saysNo("Visa");
    saysNo("Another card");
    says("On our secure payment page");
  });

  it("a declined card keeps the place and says to try another", async () => {
    const did = await step(host({}, "to_pay"));
    await press("Pay $24.00");
    says("That card didn't work. Try another.");
    says("Held for you until 9:40 am");
    expect(did).toEqual(["charged 2400"]);
  });

  it("the page closed unpaid keeps the place, and says so", async () => {
    await step(host(NO_CARD, "to_pay"));
    await press("Pay $24.00");
    says("You haven't paid yet. It's still held for you.");
    expect(find("Pay $24.00")).toBeDefined();
  });

  it("its time over, says for how long it was held", async () => {
    const did = await step(host(NO_CARD, "gone"));
    await press("Pay $24.00");
    expect(did.at(-1)).toBe("We held your place for 10 minutes and it's gone. Try again.");
  });

  it("going back lets the place go; opened later it stays theirs until they cancel", async () => {
    const back = await step(host());
    await press("Check and book");
    expect(back).toEqual(["let go", "back"]);
    const kept = await step(host(), { keep: true });
    await press("Check and book");
    expect(kept).toEqual(["back"]);
    await press("Cancel booking");
    expect(kept.at(-1)).toBe("Cancelled. You haven't paid anything.");
  });

  it("chosen on the page before, pays without a second press", async () => {
    expect(await step(host(), { start: "saved" })).toEqual(["charged 2400", "paid"]);
  });

  it("chosen on the page before, but credit changes the amount: says so and waits", async () => {
    const credit = await step(
      host({
        "order.toPay": (input) =>
          input.credit === false
            ? toPay({ creditToUse: 1_000 })
            : toPay({ credit: 1_000, card: 1_400, creditToUse: 1_000 }),
      }),
      { start: "saved" },
    );
    expect(credit).toEqual([]);
    says("$10.00 of your credit is used first.");
    expect(find("Pay $14.00")).toBeDefined();
    await press("Keep my credit");
    expect(find("Pay $24.00")).toBeDefined();
  });

  it("paid on another phone or while the app was closed: said at once, with nothing opened", async () => {
    const did = await step(host({ "order.inAppState": { ...HELD, state: "paid" } }));
    expect(did).toEqual(["paid"]);
  });
});

const booking = (sent: unknown[]): Answers<BookingsOperations> => ({
  "x.bookings.bookRoom": (input) => {
    sent.push(input);
    return {
      result: "pending",
      orderId: "ord_1",
      total: 2_000,
      currency: "AUD",
      expiresAt: at("09:40"),
      roomBookingId: "rbk_new",
    };
  },
});

describe("a room", () => {
  const atCheck = async (given: ReturnType<typeof host>, answers: Answers<BookingsOperations>) => {
    await draw(
      <RoomsScreen bookings={roomHooks(answers)} context={{ from: "Book" }} pay={given.pay} />,
    );
    await press("Squash court");
    await press("Tue3");
    await press("9:00");
    await press("Check and book");
  };

  it("is paid for with one press on the check page, for the amount it says", async () => {
    const given = host();
    const sent: Record<string, unknown>[] = [];
    await atCheck(given, booking(sent));
    says("Visa ending 4242");
    says("Another card");
    await press("Pay $45 and book");
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ roomId: "rm_court", payNow: true, amount: 45 });
    expect(given.did).toEqual(["charged 2400"]);
    says("Paid. Squash court is yours");
  });

  it("where the gym takes no cards in the app, it is booked as before", async () => {
    await atCheck(host(OFF), {});
    saysNo("Another card");
    says("Pay at the gym");
    expect(find("Pay $")).toBeUndefined();
  });

  it("on a plan, the card pays for the people they bring", async () => {
    const sent: Record<string, unknown>[] = [];
    await draw(
      <RoomsScreen
        bookings={roomHooks({
          ...booking(sent),
          "x.bookings.roomCheck": (input) => ({ ...roomCheck(input), extras: 20 }) as never,
        })}
        context={{ from: "Book" }}
        pay={host().pay}
      />,
    );
    await press("SaunaYours");
    await press("4:00");
    await press("Check and book");
    await press("Pay $20 and book");
    expect(sent[0]).toMatchObject({ payNow: true, holderId: "mem_1", amount: 20 });
  });

  it("held and not paid for, opened from the calendar, is still there to pay for", async () => {
    const given = host();
    const one = { ...myRooms[1], id: "rbk_held", state: "pending" as const, orderId: "ord_1" };
    const said: string[] = [];
    const entry = {
      kind: "bookings.roombooking",
      label: "Room",
      id: one.id,
      title: "Squash court",
      startsAt: one.startsAt,
      endsAt: one.endsAt,
      timeZone: one.timeZone,
      place: null,
      who: null,
      person: { id: "per_priya", self: true, name: null },
      state: "to_pay",
      section: null,
    } as CalendarEntry;
    const hooks = roomHooks({
      "x.bookings.myRooms": { currency: "AUD", rooms: [one as (typeof myRooms)[number]] },
    });
    await draw(
      roomOpener(hooks, given.pay)["bookings.roombooking"]?.({
        id: one.id,
        entry,
        back: "Calendar",
        onBack: () => {},
        done: ({ message }) => said.push(message),
        say: () => {},
        refresh: () => {},
      }),
    );
    says("Held for you until 9:40 am");
    await press("Pay $24.00");
    expect(said[0]).toContain("Paid. Squash court is yours");
  });
});

describe("a one to one", () => {
  const atCheck = async (given: ReturnType<typeof host>, answers: Answers<BookingsOperations>) => {
    await draw(
      <OneToOnesScreen
        bookings={oneToOneHooks(answers)}
        context={{ from: "Book" }}
        pay={given.pay}
      />,
    );
    await press("Personal training30");
    await press("See times");
    await press("Tue3");
    await press("9:15");
  };

  it("their pass comes first, and a card is there for when they would rather pay", async () => {
    const given = host();
    const sent: Record<string, unknown>[] = [];
    await atCheck(given, {
      "x.bookings.bookOneToOne": (input) => {
        sent.push(input);
        return {
          result: "pending",
          orderId: "ord_1",
          total: 5_000,
          currency: "AUD",
          expiresAt: at("09:40"),
          appointmentId: "apt_new",
        };
      },
    });
    says("10 pack");
    expect(find("and book")?.textContent ?? "").not.toContain("Pay $");
    await press("Visa ending 4242");
    await press("Pay $");
    expect(sent[0]).toMatchObject({ payNow: true });
    expect(given.did).toHaveLength(1);
    says("Paid.");
  });

  it("by video, no card is offered", async () => {
    await atCheck(host(), {
      "x.bookings.oneToOneCheck": (input) => ({ ...check(input), now: null }) as never,
    });
    saysNo("Another card");
    saysNo("Visa");
  });
});

describe("a class", () => {
  const timetable = (given: ReturnType<typeof host> | null, answers: Answers<BookingsOperations>) =>
    draw(
      <TimetableScreen
        bookings={createBookingsHooks(
          react,
          fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
            "x.bookings.timetable": timetableOf(busyDay),
            "me.family": justMe,
            "x.bookings.mine": myWeek,
            ...answers,
          }),
        )}
        {...(given ? { pay: given.pay } : {})}
      />,
    );
  const nothingPays = (sent: unknown[]): Answers<BookingsOperations> => ({
    "x.bookings.book": (input) => {
      sent.push(input);
      return input.payNow
        ? ({
            result: "pending",
            orderId: "ord_1",
            total: 2_400,
            currency: "AUD",
            expiresAt: at("09:40"),
            bookingId: "bkg_new",
            classId: input.classId,
          } as never)
        : ({
            result: "refused",
            reason: "no_use",
            message: "You don't have a pass or membership for this class.",
          } as never);
    },
  });

  it("nothing they hold pays for it: the one class is offered at its price, and paid for", async () => {
    const given = host();
    const sent: Record<string, unknown>[] = [];
    await timetable(given, nothingPays(sent));
    await press("Book");
    await press("Book a place");
    says("You don't have a pass or membership for this class.");
    await press("Pay $24.00");
    says("Held for you until 9:40 am");
    await press("Pay $24.00");
    expect(sent).toHaveLength(2);
    expect(sent[1]).toMatchObject({ payNow: true });
    expect(given.did).toEqual(["charged 2400"]);
    says("Paid.");
  });

  const socks = {
    ...reformerNeeds,
    gear: reformerNeeds.gear.slice(0, 1).map((one) => ({ ...one, start: null, last: false })),
  } as BookingsOperations["x.bookings.whatToBring"]["output"];

  it("what they borrow is on the one payment, and is said before it", async () => {
    const sent: Record<string, unknown>[] = [];
    await timetable(host(), { ...nothingPays(sent), "x.bookings.whatToBring": socks });
    await press("Kids Gymnastics");
    await press("Borrow$3.00");
    says("$3.00 is added to your payment.");
    await press("Pay $27.00");
    says("Held for you until 9:40 am");
    expect(sent[1]).toMatchObject({
      payNow: true,
      gear: [{ item: "gear_socks", way: "borrow" }],
    });
  });

  it("every week: only this class is paid for, and the weeks after are set once it is", async () => {
    const given = host();
    const sent: Record<string, unknown>[] = [];
    const set: unknown[] = [];
    await timetable(given, {
      ...nothingPays(sent),
      "x.bookings.whatToBring": { ...reformerNeeds, gear: [], know: [], rules: [] },
      "x.bookings.repeatFor": {
        may: true,
        repeatId: null,
        weekday: 1,
        minute: 960,
        timeZone: "Europe/London",
        held: 0,
        dates: [],
      } as never,
      "x.bookings.repeatSet": (input) => {
        set.push(input);
        return { result: "set", repeatId: "r_1", weekday: 1, minute: 960, dates: [] };
      },
    });
    await press("Kids Gymnastics");
    await press("Every Monday");
    await press("Pay $24.00");
    expect(set).toEqual([]);
    await press("Pay $24.00");
    expect(given.did).toEqual(["charged 2400"]);
    expect(set).toHaveLength(1);
    says("Paid.");
    says("every Monday");
    // Nothing takes back what the card paid for but a cancel.
    expect(find("Undo")).toBeUndefined();
  });

  it.each([
    ["without paying in the app", null],
    ["with cards off", host(OFF)],
    ["with no price for one", host(NO_CARD)],
  ])("%s, it says only why", async (_, given) => {
    await timetable(given, nothingPays([]));
    await press("Book");
    await press("Book a place");
    says("You don't have a pass or membership for this class.");
    expect(find("Pay $")).toBeUndefined();
  });
});
