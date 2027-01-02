import {
  BOOKINGS_HOOKS_CALL,
  type BookingsOperations,
  createBookingsHooks,
} from "@composable-os/pack-bookings/client";
import { StaffTimetable } from "../../../packs/bookings/blocks/bookings-staff-timetable/timetable.tsx";
import { at, fakeClient, react } from "../src/fake.ts";
import { monday, streams } from "./data/bookings.ts";

// Each day of the week answers with the same sample day; the Classes view reads the streams.
// The days the gym is closed, kept while the page is open: the week's Sunday to begin with.
type Closure = { id: string; reason: string | null; from: string; until: string };
const sunday = new Date(Date.parse(`${monday.date}T00:00:00Z`) + 6 * 86_400_000)
  .toISOString()
  .slice(0, 10);
let closures: Closure[] = [{ id: "clo_1", reason: "Stocktake", from: sunday, until: sunday }];
const bookings = createBookingsHooks(
  react,
  fakeClient<BookingsOperations>(BOOKINGS_HOOKS_CALL, {
    // The sample day on each day of the week, each class on its own date.
    "x.bookings.day": (input) => {
      const days = Math.round(
        (Date.parse(`${input.date}T00:00:00Z`) - Date.parse(`${monday.date}T00:00:00Z`)) /
          86_400_000,
      );
      const on = (iso: string | null) =>
        iso ? new Date(Date.parse(iso) + days * 86_400_000).toISOString() : iso;
      const closed = closures.find((c) => c.from <= input.date && input.date <= c.until) ?? null;
      return {
        date: input.date,
        closed,
        special: null,
        partly: [],
        classes: monday.classes.map((klass) => ({
          ...klass,
          id: days ? `${klass.id}_${days}` : klass.id,
          startsAt: on(klass.startsAt),
          endsAt: on(klass.endsAt),
          ...(closed ? { state: "cancelled" } : {}),
          // Thursday's strength class has too few people (stage 173).
          ...(days === 3 && klass.id === "cls_2"
            ? {
                booked: 1,
                available: 15,
                day: {
                  ...klass.day,
                  short: {
                    at: on(at("07:30")) ?? "",
                    needs: 3,
                    has: 1,
                    byItself: true,
                  },
                },
              }
            : {}),
        })),
      };
    },
    "x.bookings.streams": streams,
    // Who takes classes, and a label or a class added.
    "record.list": {
      items: ["Jonah Reyes", "Mia Laurent", "Sam Okafor"].map((name, i) => ({
        id: `stf_${i + 1}`,
        values: { name, active: true },
      })),
    } as unknown as BookingsOperations["record.list"]["output"],
    "record.create": { id: "new" } as BookingsOperations["record.create"]["output"],
    // People are booked on the days: it asks first, then the days are closed.
    "x.bookings.closeGym": (input) => {
      const cancelled = { classes: 2, bookings: 11 };
      if (!input.confirm) return { result: "confirm", classes: 2, cancelled };
      const id = `clo_${closures.length + 1}`;
      closures = [
        ...closures,
        { id, reason: input.reason ?? "Closed", from: input.from, until: input.until },
      ];
      return { result: "closed", id, cancelled };
    },
    "x.bookings.openGym": (input) => {
      closures = closures.filter((c) => c.id !== input.closureId);
      return { result: "opened" };
    },
    // A class dragged: people are booked on it, so it asks, then moves.
    "x.bookings.classMove": (input) =>
      input.confirm
        ? {
            result: "changed",
            added: [],
            moved: { classes: 1, bookings: 6 },
            cancelled: { classes: 0, bookings: 0 },
            clashes: [],
          }
        : {
            result: "confirm",
            classes: 1,
            moved: { classes: 1, bookings: 6 },
            cancelled: { classes: 0, bookings: 0 },
            clashes: [],
          },
    // People are booked: it asks first, and is done once told the count.
    "x.bookings.classTimes": (input) =>
      input.confirm
        ? {
            result: "changed",
            changed: 1,
            ended: 0,
            added: [],
            moved: { classes: 3, bookings: 9 },
            cancelled: { classes: 1, bookings: 2 },
            clashes: [],
          }
        : {
            result: "confirm",
            classes: 4,
            moved: { classes: 3, bookings: 9 },
            cancelled: { classes: 1, bookings: 2 },
            clashes: [],
          },
  }),
);

export const width = 1280;

export default function Preview() {
  // As in the admin: the page scrolls inside what holds it, and a panel beside it stays in sight.
  return (
    <div className="h-[760px] overflow-y-auto">
      <StaffTimetable bookings={bookings} />
    </div>
  );
}
