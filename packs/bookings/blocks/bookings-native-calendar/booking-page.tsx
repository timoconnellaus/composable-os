// A class booking opened from the member's calendar (stage 142): when, for whom, who coaches it and
// where, until when it is free to change, "Add to phone calendar", and Cancel booking along the
// foot. Written by hand from the shared phone parts, to match the drawing the owner agreed
// (.kim/mockups/gym/one-calendar/). Whether a cancel is in time, and whether a cancelled place can
// be had back, is the host's answer. A class joined online has its link here once it is open, and
// one the business cancelled what it wrote for its members (stage 154).
import {
  CALENDAR_SAYS,
  type CalendarEntry,
  entryState,
  entryWhen,
  type PayInApp,
} from "@composable-os/client";
import {
  type BookingsHooks,
  cancelledWords,
  classPaidWords,
  classTime,
  coachOf,
  freeToChangeLabel,
  hasPlace,
  linkLine,
  type MyBooking,
  refusalMessage,
  startsLabel,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect } from "react";
import { toPayFor } from "../bookings-native-timetable/bookings-screen.tsx";
import { useBookingCancel } from "../bookings-native-timetable/cancel-booking.ts";
import { useClassLink, useClock, withLink } from "../bookings-native-timetable/class-link.tsx";
import { type OpenedEntry, useAddToPhone } from "../native-calendar/calendar-screen.tsx";
import { type EntryFact, EntryPage } from "../native-calendar/entry-page.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";

export type BookingPageHooks = Pick<
  BookingsHooks,
  "useMyBookings" | "useBook" | "useCancel" | "useLeaveWaitlist" | "useJoinLink"
>;

/** What the page says of a booking: whose it is, who coaches it and where, and what is left to do. */
function factsOf(
  entry: CalendarEntry | null,
  booking: MyBooking | undefined,
  now: number,
): EntryFact[] {
  const waiting = booking?.state === "waiting";
  const joining = booking?.online?.joining;
  const facts: { label: string; value: string | null | undefined }[] = [
    { label: CALENDAR_SAYS.whose, value: entry && (entry.person.name ?? CALENDAR_SAYS.you) },
    { label: t("gym.bookings.coach"), value: (booking && coachOf(booking, true)) || entry?.who },
    { label: t("gym.bookings.where"), value: joining ? null : (booking?.room ?? entry?.place) },
    {
      label: t("gym.bookings.yourPlace"),
      value: waiting
        ? waitlistPlace(booking.position)
        : joining
          ? t("gym.classes.joiningOnline")
          : null,
    },
    {
      label: t("gym.classes.online"),
      value: booking?.online && linkLine(booking.online, booking.timeZone, now),
    },
    { label: t("gym.app.booking.freeToChange"), value: booking && freeToChangeLabel(booking) },
    // "Came", "Missed", "Cancelled": what the waitlist's place has not said already.
    { label: entry?.label ?? "", value: entry && !waiting ? entryState(entry) : null },
  ];
  return facts.filter((fact): fact is EntryFact => Boolean(fact.value));
}

export function BookingPage({
  bookings,
  pay,
  id,
  entry,
  back,
  onBack,
  done,
  say,
  refresh,
  addToPhone,
}: OpenedEntry & { bookings: BookingPageHooks; pay?: PayInApp | undefined }) {
  const child = entry && !entry.person.self ? entry.person.id : null;
  const mine = bookings.useMyBookings(child ? { personId: child } : {});
  const book = bookings.useBook();
  const phone = useAddToPhone(entry, addToPhone);
  const booking = mine.data?.bookings.find((b) => b.id === id);
  const now = useClock();
  const link = useClassLink(bookings, booking && hasPlace(booking) ? booking : null, now);
  const unpaid = booking ? toPayFor(booking) : null;
  const offer = usePayOffer(pay, unpaid ? undefined : null);
  const cancelledClass = booking?.classState === "cancelled";
  const cancelling = useBookingCancel({
    bookings,
    onRefused: () => void mine.refetch?.(),
    onDone: (was, what) => {
      // A late cancel or a waitlist left says what it cost; one in time can be taken back.
      if (what.kind !== "cancelled") return done({ message: what.said });
      const message = t("gym.app.booking.cancelled", {
        className: was.title ?? "Class",
        when: startsLabel(was),
      });
      // A class paid for by itself is refunded, not booked again.
      if (!was.classId || was.dropInOrderId) return done({ message: what.said });
      done({
        message,
        action: t("gym.app.undo"),
        onAction: () => void bookBack(was, was.classId as string),
      });
    },
  });

  /** Undo: the same class for the same person, from what it was booked with, if it can be had. */
  async function bookBack(was: MyBooking, classId: string) {
    try {
      const answer = await book.mutateAsync({
        classId,
        ...(child ? { forPersonId: child } : {}),
        ...(was.holderId ? { holderId: was.holderId } : {}),
        ...(was.online?.joining ? { online: true } : {}),
        waitlist: false,
      });
      say({
        message:
          answer.result === "refused"
            ? refusalMessage(answer)
            : t("gym.bookings.bookedNamed", {
                className: was.title ?? "Class",
                when: startsLabel(was),
              }),
      });
    } catch {
      say({ message: t("gym.app.booking.notBookedBack") });
    }
    refresh();
  }

  // A link to a booking that is over, or not theirs: the calendar, which has what there is.
  const missing = !entry && !booking && Boolean(mine.data ?? mine.error);
  useEffect(() => {
    if (missing) onBack();
  }, [missing, onBack]);
  if (!entry && !booking) return null;
  // Held while it is paid for (stage 171): the app may have been closed on the payment page.
  if (booking && unpaid && pay && offer?.on) {
    const name = child ? entry?.person.name : null;
    return (
      <PayStep
        keep
        pay={pay}
        order={{ id: unpaid, minutes: null }}
        what={[
          { title: booking.title ?? "Class", detail: name ?? "" },
          { title: classTime(booking) },
        ]}
        back={back}
        onBack={onBack}
        onPaid={() => done({ message: classPaidWords(booking, name) })}
        onGone={(message) => done({ message })}
        onPaying={(message) => done({ message })}
      />
    );
  }

  return (
    <EntryPage
      back={back}
      onBack={onBack}
      title={booking?.title ?? entry?.title ?? "Class"}
      when={entry ? entryWhen(entry) : booking ? classTime(booking) : ""}
      facts={factsOf(entry, booking, now)}
      rows={phone.rows}
      toast={phone.said}
      problem={
        booking ? (cancelledClass ? cancelledWords(booking) : cancelling.problemOf(booking)) : null
      }
      {...(booking && !cancelledClass ? withLink(cancelling.footOf(booking), link) : {})}
    />
  );
}
