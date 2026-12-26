// @vitest-environment happy-dom
// Late cancels and no-shows as a person presses them (stage 164): the member reads what it costs
// before "Cancel anyway", and the yes carries the fee they were shown; one that can't be cancelled
// has no button; the desk lets someone off only with a reason; and fees start off, behind a "+",
// with the lawyer's warning beside them.
import { describe, expect, it } from "vitest";
import { bookingSettings } from "../../../apps/screens/previews/data/booking-settings.ts";
import { justMe, myWeek } from "../../../apps/screens/previews/data/bookings.ts";
import { missed, missHooks } from "../../../apps/screens/previews/data/misses.ts";
import { type Answers, NOW } from "../../../apps/screens/src/fake.ts";
import { wearWords } from "../../../apps/screens/src/words.ts";
import { ClassMisses } from "../blocks/bookings-misses/class-misses.tsx";
import { BookingsToSort } from "../blocks/bookings-misses/to-sort.tsx";
import { BookingsScreen } from "../blocks/bookings-native-timetable/bookings-screen.tsx";
import { ClassSettings } from "../blocks/bookings-settings/class-settings.tsx";
import { MyBookings } from "../blocks/bookings-timetable/my-bookings.tsx";
import type { BookingsOperations } from "../client/index.ts";
import { page, says, saysNo } from "./pressing.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
wearWords(true);

type Given = Answers<BookingsOperations>;
type In<K extends keyof BookingsOperations> = BookingsOperations[K]["input"];
type MyBooking = BookingsOperations["x.bookings.mine"]["output"]["bookings"][number];

const { draw, find, press, type } = page(new Date(`${NOW}Z`));
const COSTS = "It's 3 hours before class. You'll be charged $10.00, and it uses the class.";

const late: MyBooking = {
  ...(myWeek.bookings[0] as MyBooking),
  cancelBy: null,
  freeEnded: "2026-03-02T09:00:00.000Z",
};
const mine = (booking: MyBooking, sent: In<"x.bookings.cancel">[] = []): Given => ({
  "x.bookings.mine": { bookings: [booking] },
  "me.family": justMe,
  "x.bookings.myMisses": {
    late: { allowed: 2, used: 1, year: "2026" },
    missed: { allowed: 1, used: 0, year: "2026" },
    tooMany: null,
  },
  "x.bookings.cancel": (input) => {
    sent.push(input);
    return input.confirm
      ? {
          result: "cancelled",
          state: "late_cancelled",
          message: "Cancelled. You'll be charged $10.00.",
        }
      : { result: "preview", state: "late_cancelled", message: COSTS, cost: "fee", fee: 1000 };
  },
});

const phone = (answers: Given) =>
  draw(<BookingsScreen bookings={missHooks(answers)} openAt={late.id} />);
const web = (answers: Given) => draw(<MyBookings bookings={missHooks(answers)} />);

describe.each([
  ["on the phone", phone],
  ["on the website", web],
])("a member's late cancel %s", (_where, open) => {
  it("says what it costs first, and the yes carries the fee they were shown", async () => {
    const sent: In<"x.bookings.cancel">[] = [];
    await open(mine(late, sent));
    await press("Cancel booking");
    says(COSTS);
    expect(sent).toHaveLength(1);
    await press("Cancel anyway");
    expect(sent[1]).toEqual({
      bookingId: late.id,
      confirm: true,
      expect: "late_cancelled",
      expectFee: 1000,
    });
    says("Cancelled. You'll be charged $10.00.");
  });

  it("Keep it keeps it", async () => {
    const sent: In<"x.bookings.cancel">[] = [];
    await open(mine(late, sent));
    await press("Cancel booking");
    await press("Keep it");
    saysNo(COSTS);
    expect(sent).toHaveLength(1);
  });

  it("has no button once the business lets nobody cancel", async () => {
    await open(mine({ ...late, cannotCancel: true }));
    says("Morning HIIT");
    expect(find("Cancel booking")).toBeUndefined();
  });
});

it("a booking says when free cancelling ended, and the website the free ones used", async () => {
  await phone(mine(late));
  says("Ended 9:00 am");
  await web(mine(late));
  says("1 of 2 free late cancels used this year");
  says("0 of 1 free no-shows used this year");
});

describe("under a class's list", () => {
  const under = async (operations: string[]) => {
    let read = 0;
    await draw(
      <ClassMisses
        classId="cls_b1"
        bookings={missHooks({
          "access.mine": { operations },
          "x.bookings.missed": () => {
            read += 1;
            return missed;
          },
        })}
      />,
    );
    return read;
  };

  it("shows the front desk who missed it", async () => {
    expect(await under(["x.bookings.missed"])).toBeGreaterThan(0);
    says("Marcus Webb");
  });

  it("asks nothing for a coach, whom the host would refuse", async () => {
    expect(await under([])).toBe(0);
    saysNo("Marcus Webb");
  });
});

describe("bookings to sort", () => {
  it("lists what each came to, and lets someone off with a reason", async () => {
    const sent: In<"x.bookings.letOff">[] = [];
    let read = 0;
    await draw(
      <BookingsToSort
        bookings={missHooks({
          "x.bookings.missed": () => {
            read += 1;
            return missed;
          },
          "x.bookings.letOff": (input) => {
            sent.push(input);
            return {
              result: "let_off",
              bookingId: input.bookingId,
              fee: 20,
              classBack: true,
              canBook: true,
            };
          },
        })}
      />,
    );
    says("$20.00");
    says("Place was taken");
    // One that cost and counted for nothing has nothing to let off.
    expect(find("Let Tara Quinn off")).toBeUndefined();
    await press("Let Marcus Webb off");
    await press("Let Marcus Webb off");
    says("Add why you're letting them off");
    expect(sent).toEqual([]);
    await type("Why", "First week, showed them how");
    const before = read;
    await press("Let Marcus Webb off");
    expect(sent).toEqual([{ bookingId: "b1", reason: "First week, showed them how" }]);
    says("Marcus Webb let off. No fee, and it doesn't count.");
    says("They can book ahead again.");
    expect(read).toBeGreaterThan(before);
  });
});

describe("Class settings, Cancelling", () => {
  const set = (values: Record<string, string | number | boolean | null>): Given => ({
    "extensionSettings.list": { items: [{ extension: "bookings", values }] },
    "record.list": { items: [] },
    "settings.get": { baseCurrency: "AUD" },
  });

  it("starts with no fee and no stop", async () => {
    await draw(<ClassSettings bookings={missHooks(set({ lateMinutes: 240 }))} />);
    says("A late cancel still uses one of your classes.");
    saysNo("check with a lawyer");
    saysNo("stops booking ahead");
  });

  it("warns about the law beside the fees, and shows a member the free one a fee brings", async () => {
    const values = bookingSettings.items[0]?.values ?? {};
    await draw(<ClassSettings bookings={missHooks(set(values))} />);
    says("The law limits these fees, so check with a lawyer before you charge one.");
    says("it's your free one this year, so there's nothing to pay. The next one is $10.00.");
    says("stops booking ahead for");
    // 6:00 am is before 10:00 am: free until 9:00 pm the night before, not 4 hours before.
    says("Sun 22 Mar, 9:00 pm");
  });
});
