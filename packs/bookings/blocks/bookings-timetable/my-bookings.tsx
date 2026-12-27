// The member's bookings on the gym's site (stage 96 step 8): what they have booked or wait for, from
// x.bookings.mine, drawn by MyBookingsView. Today's under "Today", the rest under "Coming up", each
// with the stream its class is in (stage 102).
// Under them, what they have every week, and "Change booking" on a booked one: every week from here
// on, or another time (stage 166, weekly.tsx).
// Each row's action asks its question in the view's dialog: Cancel booking, in time or late as the
// host answers it first (27290 late, 27610 in time), and Leave the waitlist. Not designed yet (stage 96 step 8's Status): the
// screen with nothing booked, the host's answer after a press, and
// loading. A place that came free is asked about first, in the same dialog (stage 165). A class the gym cancelled stays with the words it wrote for its members (stage 154).
import {
  dateIn,
  formatClock,
  formatDay,
  purchaseErrorWords,
  signingRefusal,
  todayIn,
  withAgreements,
} from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import {
  answered,
  askFacts,
  askToCancel,
  cancelledWords,
  coachOf,
  hasPlace,
  isShownBooking,
  lengthAndCoach,
  linkOpen,
  myMissLines,
  placeAsk,
  refusalMessage,
  waitingStatus,
  youAreInLine,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useState } from "react";
import { EmptyState } from "../ui-empty-state/empty-state.tsx";
import { FieldError } from "../ui-field/field.tsx";
import { PageSkeleton } from "../ui-page-skeleton/page-skeleton.tsx";
import { useClassLink, useClock } from "./class-link.ts";
import { type MakeUpHooks, MakeUps } from "./make-ups.tsx";
import {
  MyBookingsView,
  type MyBookingsViewProps,
  type MyBookingsViewQuestion,
  type MyBookingsViewRow,
} from "./my-bookings-view.tsx";
import { ChangeDialog, WeeklyBookings, type WeeklyHooks } from "./weekly.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useMyBookings"
  | "useMyMisses"
  | "useFamily"
  | "useCancel"
  | "useLeaveWaitlist"
  | "useAnswerFreePlace"
  | "useJoinLink"
> &
  WeeklyHooks &
  MakeUpHooks;

/** The question a row's action opened: a cancel the host answered (in time or late), or a leave. */
export type Asked =
  | {
      kind: "cancel";
      booking: MyBooking;
      state: "cancelled" | "late_cancelled";
      message: string;
      /** The children there with them are cancelled too (stage 167). */
      withChildren?: boolean;
      /** The fee it said, which the host holds the yes to. */
      fee: number | null;
      /** They were told they get a make-up class: said again if they no longer do. */
      makeUp: boolean;
    }
  | { kind: "leave"; booking: MyBooking }
  | { kind: "place"; booking: MyBooking };

/** What a row's action and the dialog's buttons do. */
export interface MyBookingsActions {
  ask(booking: MyBooking): void;
  change(booking: MyBooking): void;
  confirm(asked: Asked): void;
  /** No to a place that came free. */
  decline(booking: MyBooking): void;
  close(): void;
}

/** A booking's status: booked, its waitlist place, a drop-in not yet paid, or cancelled. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return t("gym.classes.cancelled");
  if (booking.state === "waiting") return waitingStatus(booking);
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
    const ask = cancelled ? null : placeAsk(b);
    const label = ask
      ? t("gym.waitlist.answer")
      : b.state === "waiting"
        ? "Leave the waitlist"
        : "Cancel booking";
    return {
      id: b.id,
      title: [withDay ? whenOf(b) : formatClock(b.startsAt, b.timeZone), name].join(" · "),
      lengthAndCoach: lengthAndCoach(b, coachOf(b), b.stream?.name, b.location?.name),
      status: statusOf(b),
      strong: !cancelled,
      attention: cancelled ? cancelledWords(b) : ask?.line,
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
  if (asked.kind === "place") {
    const ask = placeAsk(booking);
    const free = askFacts(booking).at(-1);
    return {
      busy,
      title: ask?.title ?? className,
      line: [
        `${whenOf(booking)}.`,
        ask?.line,
        free && `${free.label}: ${free.value.replace(/^[A-Z]/, (c) => c.toLowerCase())}.`,
      ]
        .filter(Boolean)
        .join(" "),
      keep: t("gym.waitlist.no"),
      yes: t("gym.waitlist.yes"),
      gives: true,
      onKeep: () => on?.decline(booking),
      onYes: () => on?.confirm(asked),
      onClose: () => on?.close(),
    };
  }
  if (asked.kind === "leave") {
    return {
      ...presses,
      title: t("gym.bookings.leaveWaitlist", { className }),
      line: `${whenOf(booking)}. ${youAreInLine(booking.position)}. Leaving gives up that place.`,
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
  const people = bookings.useFamily().data?.people ?? [];
  const self = people.find((p) => p.self);
  const count = bookings.useMyMisses({});
  return (
    <>
      <Bookings
        bookings={bookings}
        name={self?.name ?? ""}
        own={{ personId: self?.personId, lines: myMissLines(count.data) }}
      />
      {/* A child's place is answered here too: the email about it comes to their parent. */}
      {people
        .filter((p) => !p.self)
        .map((p) => (
          <Bookings key={p.personId} bookings={bookings} name={p.name} childId={p.personId} />
        ))}
    </>
  );
}

/** One person's bookings; of a child's, only those with a place to answer about. */
function Bookings({
  bookings,
  name: who,
  childId,
  own,
}: {
  bookings: Hooks;
  name: string;
  childId?: string;
  /** The member's own: their weekly bookings, and the free ones they have left. */
  own?: { personId: string | undefined; lines: ReturnType<typeof myMissLines> };
}) {
  const mine = bookings.useMyBookings(childId ? { personId: childId } : {});
  const place = bookings.useAnswerFreePlace();
  const cancel = bookings.useCancel();
  const leave = bookings.useLeaveWaitlist();
  const [asked, setAsked] = useState<Asked | null>(null);
  const [changing, setChanging] = useState<MyBooking | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const now = useClock();
  // One class at a time has its link open: the one on now or about to start.
  const joining = mine.data?.bookings.find((b) => hasPlace(b) && linkOpen(b.online, now)) ?? null;
  const link = useClassLink(bookings, joining, now);
  const FAILED = "We could not do that just now. Check the connection and try again.";
  const answer = (booking: MyBooking, yes: boolean) => {
    withAgreements(() => place.mutateAsync({ bookingId: booking.id, yes }))
      .then((outcome) =>
        outcome.kind === "done"
          ? answered(outcome.value, booking)
          : outcome.kind === "due"
            ? t("gym.waitlist.agreeFirst", {
                names: outcome.documents.map((d) => d.title).join(", "),
              })
            : outcome.message,
      )
      .then(setMessage, (error) =>
        setMessage(
          signingRefusal(error)?.message || (purchaseErrorWords(error) ?? t("gym.waitlist.failed")),
        ),
      )
      .finally(() => {
        setAsked(null);
        mine.refetch?.();
      });
  };
  const stale = () => void mine.refetch?.();
  const on: MyBookingsActions = {
    change(booking) {
      setMessage(null);
      setChanging(booking);
    },
    ask(booking) {
      setMessage(null);
      if (booking.state === "waiting") {
        setAsked({ kind: placeAsk(booking) ? "place" : "leave", booking });
        return;
      }
      // In time or late is the host's answer, asked before the member confirms.
      askToCancel(cancel.mutateAsync, booking.id).then(
        ({ answer, withChildren }) => {
          if (answer.result === "refused") setMessage(refusalMessage(answer));
          else if (answer.result === "preview") {
            setAsked({
              kind: "cancel",
              booking,
              state: answer.state,
              message: answer.message,
              withChildren,
              fee: answer.fee ?? null,
              makeUp: Boolean(answer.makeUp),
            });
          }
        },
        () => setMessage(FAILED),
      );
    },
    decline(booking) {
      answer(booking, false);
    },
    confirm(question) {
      if (question.kind === "place") {
        answer(question.booking, true);
        return;
      }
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
                ...(question.withChildren ? { withChildren: true } : {}),
                expectFee: question.fee ?? 0,
                ...(question.makeUp ? { expectMakeUp: true } : {}),
              })
              .then((r) => (r.result === "refused" ? refusalMessage(r) : `${name}: ${r.message}`));
      done.then(setMessage, () => setMessage(FAILED)).finally(() => setAsked(null));
    },
    close() {
      setAsked(null);
    },
  };
  // What was answered stays to be read once the question is gone.
  const shown = (mine.data?.bookings ?? []).filter((b) => !childId || placeAsk(b));
  if (childId && !shown.length) return message ? <p role="status">{message}</p> : null;
  if (mine.isPending) return <PageSkeleton inPage shape="list" label="your bookings" />;
  if (mine.error || !mine.data) {
    return <FieldError>We could not load your bookings. Try again soon.</FieldError>;
  }
  const props = myBookingsProps(
    shown,
    who,
    asked,
    on,
    joining && { bookingId: joining.id, href: link.action?.href },
    cancel.isPending || leave.isPending || place.isPending,
  );
  return (
    <section className="grid gap-4" aria-label="My bookings">
      <MyBookingsView {...props} lines={own?.lines ?? []} />
      <MakeUps bookings={bookings} say={setMessage} stale={stale} />
      {own ? (
        <WeeklyBookings
          bookings={bookings}
          personId={own.personId}
          say={setMessage}
          stale={stale}
        />
      ) : null}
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
