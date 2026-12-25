// The member's bookings on the gym's site (stage 96 step 8): what they have booked or wait for, from
// x.bookings.mine, drawn by MyBookingsView. Today's under "Today", the rest under "Coming up", each
// with the stream its class is in (stage 102).
// Under them, what they have every week, and "Change booking" on a booked one: every week from here
// on, or another time (stage 166, weekly.tsx).
// Each row's action asks its question in the view's dialog: Cancel booking, in time or late as the
// host answers it first (27290 late, 27610 in time), and Leave the waitlist. Not designed yet (stage 96 step 8's Status): the
// screen with nothing booked, the host's answer after a press, why the gym cancelled a class, and
// loading.
import { dateIn, formatClock, formatDay, say, todayIn } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import { lengthAndCoach, refusalMessage, waitlistPlace } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import {
  MyBookingsView,
  type MyBookingsViewProps,
  type MyBookingsViewQueueGroup,
  type MyBookingsViewWorkRow2,
} from "./my-bookings-view.tsx";
import { ChangeDialog, WeeklyBookings, type WeeklyHooks } from "./weekly.tsx";

type Hooks = Pick<BookingsHooks, "useMyBookings" | "useFamily" | "useCancel" | "useLeaveWaitlist"> &
  WeeklyHooks;

/** The question a row's action opened: a cancel the host answered (in time or late), or a leave. */
export type Asked =
  | { kind: "cancel"; booking: MyBooking; state: "cancelled" | "late_cancelled"; message: string }
  | { kind: "leave"; booking: MyBooking };

/** What a row's action and the dialog's buttons do. */
export interface MyBookingsActions {
  ask(booking: MyBooking): void;
  change(booking: MyBooking): void;
  confirm(asked: Asked): void;
  close(): void;
}

/** The states of a booking that still holds (or waits for) a place. */
const LIVE = new Set(["booked", "waiting", "pending"]);

/** A booking's status: booked, its waitlist place, a drop-in not yet paid, or cancelled by the gym. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return say("Cancelled by the {term:business}");
  if (booking.state === "waiting") return waitlistPlace(booking.position);
  if (booking.state === "pending") return "Not paid yet";
  return "Booked";
}

/** The view's props from the member's bookings: today's, then the rest. */
export function myBookingsProps(
  bookings: readonly MyBooking[],
  who: string,
  asked: Asked | null = null,
  on?: MyBookingsActions,
): MyBookingsViewProps {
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
    lengthAndCoach: lengthAndCoach(b, b.staffMember, b.stream?.name),
    status: statusOf(b),
    ...(b.state === "booked" && b.classState !== "cancelled"
      ? {
          more: {
            label: t("gym.repeat.changeBooking"),
            rowActionPress: {
              buttonPress: {
                onClick: on ? () => on.change(b) : undefined,
                disabled: !on,
                "aria-label": `${t("gym.repeat.changeBooking")} for ${b.title ?? "Class"}`,
              },
            },
          },
        }
      : {}),
    label: b.state === "waiting" ? "Leave the waitlist" : "Cancel booking",
    rowActionPress: {
      buttonPress: {
        onClick: on ? () => on.ask(b) : undefined,
        disabled: !on || b.state === "pending" || b.classState === "cancelled",
        // The name starts with the words the button shows (WCAG 2.5.3), then the class.
        "aria-label": `${b.state === "waiting" ? "Leave the waitlist for" : "Cancel booking for"} ${b.title ?? "Class"}`,
      },
    },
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
  const opened = asked?.booking;
  const day = opened
    ? `${formatDay(opened.startsAt, { zone: opened.timeZone, weekday: "short", year: false })}, ${formatClock(opened.startsAt, opened.timeZone)}`
    : "";
  const isOpenedToday = opened ? isToday(opened) : false;
  return {
    summary: who,
    // The question a row opened: the leave's, or the cancel's with the host's answer.
    leave: asked?.kind === "leave",
    // The host's answer says which: late (27290) or in time (27610).
    late: asked?.kind === "cancel" && asked.state === "late_cancelled",
    inTime: asked?.kind === "cancel" && asked.state === "cancelled",
    when2: opened?.startsAt ?? "",
    timeZone: opened?.timeZone ?? null,
    className: opened?.title ?? "",
    when: opened
      ? isOpenedToday
        ? `today ${formatClock(opened.startsAt, opened.timeZone)}`
        : day
      : "",
    summary2:
      asked?.kind === "leave"
        ? `${day}. You are ${waitlistPlace(asked.booking.position).replace(/^On/, "on")}. Leaving gives up that place.`
        : (asked?.message ?? ""),
    stayOnWaitlistPress: { onClick: () => on?.close() },
    keepBookingPress: { onClick: () => on?.close() },
    leaveWaitlistPress: { onClick: () => asked && on?.confirm(asked) },
    cancelLatePress: { onClick: () => asked && on?.confirm(asked) },
    cancelPress: { onClick: () => asked && on?.confirm(asked) },
    dialogOnOpenChange: (open: boolean) => {
      if (!open) on?.close();
    },
    queueGroups: groups,
    // The gym's cancelled classes are drawn by the view's own groups (27906): the host does not
    // say why yet, so they are rows of the groups above with their status.
    queueGroups2: [],
  };
}

export function MyBookings({ bookings }: { bookings: Hooks }) {
  const mine = bookings.useMyBookings({});
  const family = bookings.useFamily();
  const cancel = bookings.useCancel();
  const leave = bookings.useLeaveWaitlist();
  const [asked, setAsked] = useState<Asked | null>(null);
  const [changing, setChanging] = useState<MyBooking | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const self = family.data?.people.find((p) => p.self);
  const FAILED = "We could not do that just now. Check the connection and try again.";
  const stale = () => void mine.refetch?.();
  const on: MyBookingsActions = {
    change(booking) {
      setMessage(null);
      setChanging(booking);
    },
    ask(booking) {
      setMessage(null);
      if (booking.state === "waiting") {
        setAsked({ kind: "leave", booking });
        return;
      }
      // In time or late is the host's answer, asked before the member confirms.
      cancel.mutateAsync({ bookingId: booking.id }).then(
        (answer) => {
          if (answer.result === "refused") setMessage(refusalMessage(answer));
          else if (answer.result === "preview") {
            setAsked({ kind: "cancel", booking, state: answer.state, message: answer.message });
          }
        },
        () => setMessage(FAILED),
      );
    },
    confirm(question) {
      const name = question.booking.title ?? "Class";
      const done =
        question.kind === "leave"
          ? leave
              .mutateAsync({ bookingId: question.booking.id })
              .then((r) => (r.result === "refused" ? r.message : `${name}: you left the waitlist.`))
          : cancel
              .mutateAsync({
                bookingId: question.booking.id,
                confirm: true,
                expect: question.state,
              })
              .then((r) => (r.result === "refused" ? refusalMessage(r) : `${name}: ${r.message}`));
      done.then(setMessage, () => setMessage(FAILED)).finally(() => setAsked(null));
    },
    close() {
      setAsked(null);
    },
  };
  if (mine.isPending) return <p aria-busy="true">Loading your bookings…</p>;
  if (mine.error || !mine.data) {
    return <FieldError>We could not load your bookings. Try again soon.</FieldError>;
  }
  const props = myBookingsProps(mine.data.bookings, self?.name ?? "", asked, on);
  return (
    <section className="grid gap-4" aria-label="My bookings">
      <MyBookingsView {...props} />
      <WeeklyBookings
        bookings={bookings}
        personId={self?.personId}
        say={setMessage}
        stale={stale}
      />
      {changing ? (
        <ChangeDialog
          bookings={bookings}
          booking={changing}
          say={setMessage}
          stale={stale}
          onClose={() => setChanging(null)}
        />
      ) : null}
      {/* Not designed yet: the host's answer after a press. */}
      {message ? <p role="status">{message}</p> : null}
      {/* Not designed yet: nothing booked on the website. */}
      {props.queueGroups.length === 0 ? <EmptyState title="Nothing booked" /> : null}
    </section>
  );
}
