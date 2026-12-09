// The member's bookings on the gym's site (stage 96 step 8): what they have booked or wait for, from
// x.bookings.mine, drawn by MyBookingsView. Today's under "Today", the rest under "Coming up".
// Not designed yet (stage 96 step 8's Status): what opens a booking's cancel or a waitlist's leave
// from here (the view draws both questions; cancelling stays on the timetable), the screen with
// nothing booked, why the gym cancelled a class, and loading.
import { dateIn, formatClock, formatDay, todayIn } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import { lengthAndCoach, waitlistPlace } from "@composable-os/pack-bookings/client";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import {
  MyBookingsView,
  type MyBookingsViewProps,
  type MyBookingsViewQueueGroup,
  type MyBookingsViewWorkRow2,
} from "./my-bookings-view.tsx";

type Hooks = Pick<BookingsHooks, "useMyBookings" | "useFamily">;

/** The states of a booking that still holds (or waits for) a place. */
const LIVE = new Set(["booked", "waiting", "pending"]);

/** A booking's status: booked, its waitlist place, a drop-in not yet paid, or cancelled by the gym. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return "Cancelled by the gym";
  if (booking.state === "waiting") return waitlistPlace(booking.position);
  if (booking.state === "pending") return "Not paid yet";
  return "Booked";
}

/** The view's props from the member's bookings: today's, then the rest. */
export function myBookingsProps(bookings: readonly MyBooking[], who: string): MyBookingsViewProps {
  const live = bookings.filter((b) => LIVE.has(b.state ?? ""));
  const isToday = (b: MyBooking) => dateIn(b.startsAt, b.timeZone) === todayIn(b.timeZone);
  const row = (b: MyBooking, i: number, withDay: boolean): MyBookingsViewWorkRow2 => ({
    id: b.id,
    divider: i > 0,
    title: [
      withDay
        ? `${formatDay(b.startsAt, { zone: b.timeZone, weekday: "short", year: false })}, ${formatClock(b.startsAt, b.timeZone)}`
        : formatClock(b.startsAt, b.timeZone),
      b.title ?? "Class",
    ].join(" · "),
    lengthAndCoach: lengthAndCoach(b, b.staffMember),
    status: statusOf(b),
  });
  const groups: MyBookingsViewQueueGroup[] = [];
  const today = live.filter(isToday);
  const later = live.filter((b) => !isToday(b));
  if (today.length)
    groups.push({
      id: "today",
      day: "Today",
      count: today.length,
      workRows: today.map((b, i) => row(b, i, false)),
    });
  if (later.length)
    groups.push({
      id: "later",
      day: "Coming up",
      count: later.length,
      workRows: later.map((b, i) => row(b, i, true)),
    });
  // The view's other state (a class the gym cancelled, drawn in fixed rows) is not used: a
  // cancelled class is a row of its day with its status.
  return {
    summary: who,
    queueGroups: groups,
    day: "",
    workRows: [],
    count: 0,
    day2: "",
    lengthAndCoach2: "",
    status2: "",
    title2: "",
    lengthAndCoach3: "",
    status3: "",
    title3: "",
    count2: 0,
    summary2: "",
    className: "",
    when: "",
    reason: "",
  };
}

export function MyBookings({ bookings }: { bookings: Hooks }) {
  const mine = bookings.useMyBookings({});
  const family = bookings.useFamily();
  const self = family.data?.people.find((p) => p.self);
  if (mine.isPending) return <p aria-busy="true">Loading your bookings…</p>;
  if (mine.error || !mine.data) {
    return <FieldError>We could not load your bookings. Try again soon.</FieldError>;
  }
  const props = myBookingsProps(mine.data.bookings, self?.name ?? "");
  return (
    <section className="grid gap-4" aria-label="My bookings">
      <MyBookingsView {...props} />
      {/* Not designed yet: nothing booked on the website. */}
      {props.queueGroups.length === 0 ? <EmptyState title="Nothing booked" /> : null}
    </section>
  );
}
