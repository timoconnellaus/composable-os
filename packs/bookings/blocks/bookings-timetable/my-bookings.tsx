// The member's bookings on the gym's site (stage 96 step 8): what they have booked or wait for, from
// x.bookings.mine, drawn by MyBookingsView. Today's under "Today", the rest under "Coming up", each
// with the stream its class is in (stage 102).
// Under them, what they have every week, and "Change booking" on a booked one: every week from here
// on, or another time (stage 166, weekly.tsx).
// Each row's action asks its question in the view's dialog: Cancel booking, in time or late as the
// host answers it first (27290 late, 27610 in time), and Leave the waitlist. Not designed yet (stage 96 step 8's Status): the
// screen with nothing booked, the host's answer after a press, and
// loading. A class the gym cancelled stays with the words it wrote for its members (stage 154).
import { dateIn, formatClock, formatDay, todayIn } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import {
  cancelledWords,
  coachOf,
  hasPlace,
  isShownBooking,
  lengthAndCoach,
  linkOpen,
  myMissLines,
  refusalMessage,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { useClassLink, useClock } from "./class-link.ts";
import {
  MyBookingsView,
  type MyBookingsViewProps,
  type MyBookingsViewQuestion,
  type MyBookingsViewRow,
} from "./my-bookings-view.tsx";
import { ChangeDialog, WeeklyBookings, type WeeklyHooks } from "./weekly.tsx";

type Hooks = Pick<
  BookingsHooks,
  "useMyBookings" | "useMyMisses" | "useFamily" | "useCancel" | "useLeaveWaitlist" | "useJoinLink"
> &
  WeeklyHooks;

/** The question a row's action opened: a cancel the host answered (in time or late), or a leave. */
export type Asked =
  | {
      kind: "cancel";
      booking: MyBooking;
      state: "cancelled" | "late_cancelled";
      message: string;
      /** The fee it said, which the host holds the yes to. */
      fee: number | null;
    }
  | { kind: "leave"; booking: MyBooking };

/** What a row's action and the dialog's buttons do. */
export interface MyBookingsActions {
  ask(booking: MyBooking): void;
  change(booking: MyBooking): void;
  confirm(asked: Asked): void;
  close(): void;
}

/** A booking's status: booked, its waitlist place, a drop-in not yet paid, or cancelled. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return t("gym.classes.cancelled");
  if (booking.state === "waiting") return waitlistPlace(booking.position);
  if (booking.state === "pending") return "Not paid yet";
  return booking.online?.joining ? t("gym.classes.joiningOnline") : t("gym.bookings.booked");
}

/** "Thu 10 Dec, 6:00 am", in the class's own zone. */
const whenOf = (b: MyBooking): string =>
  `${formatDay(b.startsAt, { zone: b.timeZone, weekday: "short", year: false })}, ${formatClock(b.startsAt, b.timeZone)}`;

/** The view's props from the member's bookings: today's, then the rest. */
export function myBookingsProps(
  bookings: readonly MyBooking[],
  who: string,
  asked: Asked | null = null,
  on?: MyBookingsActions,
  /** The link of the booking whose class is open now. */
  link: { bookingId: string; href?: string | undefined } | null = null,
  busy = false,
): MyBookingsViewProps {
  const live = bookings.filter(isShownBooking);
  const isToday = (b: MyBooking) => dateIn(b.startsAt, b.timeZone) === todayIn(b.timeZone);
  const row = (b: MyBooking, withDay: boolean): MyBookingsViewRow => {
    const cancelled = b.classState === "cancelled";
    const name = b.title ?? "Class";
    const label = b.state === "waiting" ? "Leave the waitlist" : "Cancel booking";
    return {
      id: b.id,
      title: [withDay ? whenOf(b) : formatClock(b.startsAt, b.timeZone), name].join(" · "),
      lengthAndCoach: lengthAndCoach(b, coachOf(b), b.stream?.name, b.location?.name),
      status: statusOf(b),
      strong: !cancelled,
      attention: cancelled ? cancelledWords(b) : undefined,
      link: link?.bookingId === b.id ? link.href : undefined,
      more:
        cancelled || b.state !== "booked"
          ? undefined
          : {
              label: t("gym.repeat.changeBooking"),
              press: {
                onClick: on ? () => on.change(b) : undefined,
                disabled: !on,
                "aria-label": `${t("gym.repeat.changeBooking")} for ${name}`,
              },
            },
      // Once marked as come, or too late for this business, there is nothing to cancel.
      action:
        cancelled || b.state === "attended" || b.cannotCancel
          ? undefined
          : {
              label,
              press: {
                onClick: on ? () => on.ask(b) : undefined,
                disabled: !on || b.state === "pending",
                // The name starts with the words the button shows (WCAG 2.5.3), then the class.
                "aria-label": `${label} for ${name}`,
              },
            },
    };
  };
  const today = live.filter(isToday);
  const later = live.filter((b) => !isToday(b));
  return {
    summary: who,
    groups: [
      { id: "today", day: "Today", rows: today.map((b) => row(b, false)) },
      { id: "later", day: "Coming up", rows: later.map((b) => row(b, true)) },
    ].filter((group) => group.rows.length > 0),
    question: asked ? questionOf(asked, isToday(asked.booking), on, busy) : null,
  };
}

/** What a row's press asks first: leaving a waitlist, or the cancel as the host answered it. */
function questionOf(
  asked: Asked,
  isToday: boolean,
  on: MyBookingsActions | undefined,
  busy: boolean,
): MyBookingsViewQuestion {
  const { booking } = asked;
  const className = booking.title ?? "Class";
  const presses = { busy, onKeep: () => on?.close(), onYes: () => on?.confirm(asked) };
  if (asked.kind === "leave") {
    return {
      ...presses,
      title: t("gym.bookings.leaveWaitlist", { className }),
      line: `${whenOf(booking)}. You are ${waitlistPlace(booking.position).replace(/^On/, "on")}. Leaving gives up that place.`,
      keep: t("gym.bookings.stayOnWaitlist"),
      yes: t("gym.app.class.leaveWaitlist"),
    };
  }
  const late = asked.state === "late_cancelled";
  return {
    ...presses,
    title: t("gym.bookings.cancelNamed", {
      className,
      when: isToday ? `today ${formatClock(booking.startsAt, booking.timeZone)}` : whenOf(booking),
    }),
    line: asked.message,
    keep: t(late ? "gym.app.booking.keepIt" : "gym.bookings.keepBooking"),
    yes: t(late ? "gym.app.booking.cancelAnyway" : "gym.app.booking.cancel"),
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
  const now = useClock();
  // One class at a time has its link open: the one on now or about to start.
  const joining = mine.data?.bookings.find((b) => hasPlace(b) && linkOpen(b.online, now)) ?? null;
  const link = useClassLink(bookings, joining, now);
  const count = bookings.useMyMisses({});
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
            setAsked({
              kind: "cancel",
              booking,
              state: answer.state,
              message: answer.message,
              fee: answer.fee ?? null,
            });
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
                expectFee: question.fee ?? 0,
              })
              .then((r) => (r.result === "refused" ? refusalMessage(r) : `${name}: ${r.message}`));
      done.then(setMessage, () => setMessage(FAILED)).finally(() => setAsked(null));
    },
    close() {
      setAsked(null);
    },
  };
  if (mine.isPending) return <PageSkeleton inPage shape="list" label="your bookings" />;
  if (mine.error || !mine.data) {
    return <FieldError>We could not load your bookings. Try again soon.</FieldError>;
  }
  const props = myBookingsProps(
    mine.data.bookings,
    self?.name ?? "",
    asked,
    on,
    joining && { bookingId: joining.id, href: link.action?.href },
    cancel.isPending || leave.isPending,
  );
  return (
    <section className="grid gap-4" aria-label="My bookings">
      <MyBookingsView {...props} lines={myMissLines(count.data)} />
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
      {link.line ? <p>{link.line}</p> : null}
      {/* Not designed yet: nothing booked on the website. */}
      {props.groups.length === 0 ? <EmptyState title="Nothing booked" /> : null}
    </section>
  );
}
