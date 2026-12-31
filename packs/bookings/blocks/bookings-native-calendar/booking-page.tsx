// A class booking opened from the member's calendar (stage 142): when, for whom, who coaches it and
// where, until when it is free to change, "Add to phone calendar", and Cancel booking along the
// foot. Written by hand from the shared phone parts, to match the drawing the owner agreed
// (.kim/mockups/gym/one-calendar/). Since stage 166 it can be changed to another time while that is
// free, and one booked every week can be skipped or stopped (.kim/mockups/gym/classes/, "intime" and
// "rep-one"). Whether a cancel is in time, and whether a cancelled place can be had back, is the
// host's answer. A class joined online has its link here once it is open, and one the business
// cancelled what it wrote for its members (stage 154). While they wait, it says where they are in
// line, and asks about a place that came free (stage 165, .kim/mockups/gym/classes, "ask").
import {
  CALENDAR_SAYS,
  type CalendarEntry,
  entryState,
  entryWhen,
  type PayInApp,
} from "@composable-os/client";
import {
  adultAnswerOf,
  askFacts,
  type BookingsHooks,
  cancelledWords,
  classPaidWords,
  classTime,
  coachOf,
  comingFact,
  everyDay,
  freeToChangeLabel,
  hasPlace,
  linkLine,
  type MyBooking,
  refusalMessage,
  startsLabel,
  useAdultChange,
  useBring,
  useWeeklyBooking,
  type WeeklyBooking,
  waitingNotice,
  weekdayName,
  weekOf,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { AdultStep } from "../bookings-native-parts/adult-step.tsx";
import { WhatToBring } from "../bookings-native-parts/what-to-bring.tsx";
import { useAnswerPlace } from "../bookings-native-timetable/answer-place.ts";
import { canBringTo, toPayFor } from "../bookings-native-timetable/bookings-screen.tsx";
import { useBookingCancel } from "../bookings-native-timetable/cancel-booking.ts";
import { useClassLink, useClock, withLink } from "../bookings-native-timetable/class-link.tsx";
import type { ClassViewAction } from "../bookings-native-timetable/class-view.tsx";
import { LateCancelSheet } from "../bookings-native-timetable/late-cancel-sheet.tsx";
import { StopSheet } from "../bookings-native-timetable/repeat-parts.tsx";
import { type FaceHooks, WhosGoing } from "../bookings-native-timetable/whos-going.tsx";
import { type OpenedEntry, useAddToPhone } from "../native-calendar/calendar-screen.tsx";
import { type EntryFact, EntryPage } from "../native-calendar/entry-page.tsx";
import { type BringHooks, useBringSomeone } from "../native-guests/bring-someone.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { ChangePage } from "./change-page.tsx";
import type { RepeatHooks } from "./week-page.tsx";

export type BookingPageHooks = Pick<
  BookingsHooks,
  | "useMyBookings"
  | "useBook"
  | "useCancel"
  | "useLeaveWaitlist"
  | "useAnswerFreePlace"
  | "useJoinLink"
  | "useChangeOptions"
  | "useChange"
  | "useWithAdult"
  | "useSetAdult"
  | "useFamily"
  | "useWhatToBring"
  | "useChangeGear"
  | "useGoing"
> &
  RepeatHooks;

const CHANGE = () => t("gym.repeat.changeTime");

/** What the page says of a booking: whose it is, who coaches it and where, and what is left to do. */
function factsOf(
  entry: CalendarEntry | null,
  booking: MyBooking | undefined,
  repeat: WeeklyBooking | undefined,
  now: number,
  me: string | undefined,
): EntryFact[] {
  const waiting = booking?.state === "waiting";
  const joining = booking?.online?.joining;
  const coming = booking && comingFact(booking, me);
  const facts: { label: string; value: string | null | undefined }[] = [
    { label: CALENDAR_SAYS.whose, value: entry && (entry.person.name ?? CALENDAR_SAYS.you) },
    ...(coming ? [coming] : []),
    { label: t("gym.bookings.coach"), value: (booking && coachOf(booking, true)) || entry?.who },
    {
      label: t("gym.bookings.where"),
      value: joining ? null : (booking && whereLabel(booking)) || entry?.place,
    },
    {
      label: t("gym.bookings.yourPlace"),
      value: joining ? t("gym.classes.joiningOnline") : null,
    },
    {
      label: t("gym.classes.online"),
      value: booking?.online && linkLine(booking.online, booking.timeZone, now),
    },
    ...(booking ? askFacts(booking) : []),
    { label: t("gym.repeat.repeats"), value: repeat && everyDay(repeat) },
    { label: t("gym.app.booking.freeToChange"), value: booking && freeToChangeLabel(booking) },
    // "Came", "Missed", "Cancelled": what being in line has not said already.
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
  photos,
  guests,
}: OpenedEntry & {
  bookings: BookingPageHooks;
  pay?: PayInApp | undefined;
  photos?: FaceHooks | undefined;
  guests?: BringHooks | undefined;
}) {
  const child = entry && !entry.person.self ? entry.person.id : null;
  const me = bookings.useFamily().data?.people.find((p) => p.self)?.personId;
  const mine = bookings.useMyBookings(child ? { personId: child } : {});
  const book = bookings.useBook();
  const phone = useAddToPhone(entry, addToPhone);
  const booking = mine.data?.bookings.find((b) => b.id === id);
  const now = useClock();
  const link = useClassLink(bookings, booking && hasPlace(booking) ? booking : null, now);
  const unpaid = booking ? toPayFor(booking) : null;
  const offer = usePayOffer(pay, unpaid ? undefined : null);
  const cancelledClass = booking?.classState === "cancelled";
  const bring = useBring(
    { useState },
    bookings,
    booking && !cancelledClass ? { bookingId: booking.id } : null,
    {
      locked: Date.parse(booking?.startsAt ?? "") <= now,
      who: entry && !entry.person.self ? entry.person.name : null,
    },
  );
  const cancelling = useBookingCancel({
    bookings,
    onRefused: () => void mine.refetch?.(),
    onDone: (was, what) => {
      // A late cancel or a waitlist left says what it cost; one in time can be taken back.
      if (what.kind !== "cancelled") return done({ message: what.said });
      // With the make-up it gave, where it gave one, and until when that can be used.
      const message = what.makeUpId
        ? what.said
        : t("gym.app.booking.cancelled", {
            className: was.title ?? "Class",
            when: startsLabel(was),
          });
      // A class paid for by itself is refunded, not booked again.
      if (!was.classId || was.dropInOrderId) return done({ message: what.said });
      done({
        message,
        action: t("gym.app.undo"),
        onAction: () => void bookBack(was, was.classId as string, what.makeUpId ?? was.holderId),
      });
    },
  });

  const answering = useAnswerPlace({
    bookings,
    onRefused: () => {
      void mine.refetch?.();
      refresh();
    },
    onDone: (_was, { said }) => done({ message: said }),
  });
  const [changing, setChanging] = useState(false);
  const found = weekOf(bookings.useRepeats().data?.repeats, id);
  const steps = useWeeklyBooking({ useState }, bookings, {
    said: (message, undo) =>
      done({ message, ...(undo ? { action: t("gym.app.undo"), onAction: undo } : {}) }),
    stale: () => {
      void mine.refetch?.();
      refresh();
    },
  });

  // Somebody else stays with the child after all (stage 167).
  const staying = useAdultChange(
    { useState },
    bookings,
    booking,
    child ? { personId: child, name: entry?.person.name ?? null } : null,
    {
      changed: (message) => {
        say({ message });
        void mine.refetch?.();
        refresh();
      },
    },
  );

  /** What the foot offers: the cancel being asked about, or what can still be done to it. */
  function footOf(was: MyBooking): { line?: string; actions: ClassViewAction[] } {
    const foot = cancelling.footOf(was);
    if (foot.line) return foot;
    if (!found) {
      if (!was.changeBy) return foot;
      return { actions: [{ label: CHANGE(), onPress: () => setChanging(true) }, ...foot.actions] };
    }
    const { repeat, week } = found;
    const stop: ClassViewAction = {
      label: t("gym.repeat.stop", { day: weekdayName(repeat.weekday) }),
      destructive: true,
      disabled: steps.busy,
      onPress: () =>
        steps.askStop({ repeatId: repeat.id, weekday: repeat.weekday, held: repeat.held }),
    };
    // Too late to give the place back for free: the cancel says what it costs.
    if (was.state === "booked" && !was.cancelBy) return { actions: [...foot.actions, stop] };
    return {
      actions: [
        {
          label: t("gym.repeat.skip"),
          quiet: true,
          busy: steps.busy && !steps.asked,
          onPress: () => void steps.skip(repeat, week),
        },
        stop,
      ],
    };
  }

  /**
   * Undo: the same class for the same person, if it can be had: with the make-up the cancel gave in
   * its place, or from what it was booked with.
   */
  async function bookBack(was: MyBooking, classId: string, holderId: string | null) {
    try {
      const answer = await book.mutateAsync({
        classId,
        ...(child ? { forPersonId: child } : {}),
        ...(holderId ? { holderId } : {}),
        ...(was.online?.joining ? { online: true } : {}),
        // With whoever was staying with a child; a tick they gave is theirs again.
        ...adultAnswerOf(was),
        // How they had what it needs, as it stood.
        ...bring.gear,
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

  const guest = useBringSomeone(
    guests,
    booking && !child && canBringTo(booking, now)
      ? { object: "bookings.class", id: booking.classId }
      : null,
    booking?.title ?? "Class",
    refresh,
  );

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

  if (guest.page) return guest.page;

  if (changing && booking) {
    return (
      <ChangePage
        bookings={bookings}
        booking={booking}
        onBack={() => setChanging(false)}
        onChanged={(message) => done({ message })}
        onStale={() => {
          void mine.refetch?.();
          refresh();
        }}
      />
    );
  }

  if (staying.asked) {
    return (
      <AdultStep
        key={staying.asked.reason}
        asked={staying.asked}
        back={booking?.title ?? "Class"}
        onBack={staying.stop}
        submitLabel={t("gym.adult.save")}
        onAnswer={staying.save}
      />
    );
  }

  const coming = staying.may && !cancelledClass && booking?.state !== "attended";
  return (
    <>
      <EntryPage
        back={back}
        onBack={onBack}
        title={booking?.title ?? entry?.title ?? "Class"}
        when={entry ? entryWhen(entry) : booking ? classTime(booking) : ""}
        facts={factsOf(entry, booking, found?.repeat, now, me)}
        rows={[
          ...(found && booking?.changeBy && !cancelledClass
            ? [{ label: CHANGE(), onPress: () => setChanging(true) }]
            : []),
          ...(coming
            ? [
                {
                  label: t("gym.adult.change", { name: entry?.person.name ?? "" }),
                  onPress: staying.start,
                },
              ]
            : []),
          ...guest.rows,
          ...phone.rows,
        ]}
        toast={phone.said}
        notice={booking?.state === "waiting" && !cancelledClass ? waitingNotice(booking) : null}
        problem={
          booking && cancelledClass
            ? cancelledWords(booking)
            : ((booking && (answering.problemOf(booking) ?? cancelling.problemOf(booking))) ??
              steps.problem ??
              staying.problem)
        }
        {...(booking && !cancelledClass
          ? withLink(answering.footOf(booking, bring.ready) ?? footOf(booking), link)
          : {})}
      >
        {booking ? (
          <WhosGoing
            bookings={bookings}
            photos={photos}
            klass={{ id: booking.classId, state: booking.classState, endsAt: booking.endsAt }}
            now={now}
          />
        ) : null}
        <WhatToBring bring={bring} />
      </EntryPage>
      <StopSheet steps={steps} />
      <LateCancelSheet late={booking ? cancelling.lateOf(booking) : null} />
    </>
  );
}
