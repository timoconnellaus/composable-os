// The member's bookings in the gym's app: today's, then the rest coming up, from x.bookings.mine,
// drawn by ClassesView; a booking opens on its own page (ClassView) to cancel it. Both views are
// written by hand to match the mock-up the owner agreed (ADR 1770). Cancelling is
// cancel-booking.ts, which the calendar's own page for a booking uses too.
// A class the business cancelled stays until its day has passed, with what it wrote for its
// members. One joined online has its link here once it is open (stage 154).
// A place that came free is asked about on its own page (stage 165, .kim/mockups/gym/classes, "ask").
// Not designed yet, so the old way stays: loading and a failed load.
import { dateIn, formatDay, type PayInApp, say, todayIn } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import {
  askFacts,
  bookedAtLabel,
  cancelByLabel,
  cancelledWords,
  classPaidWords,
  classTime,
  coachOf,
  hasPlace,
  isShownBooking,
  lengthAndCoach,
  linkLine,
  timeAndTitle,
  useBring,
  waitingNotice,
  waitingStatus,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { WhatToBring } from "../bookings-native-parts/what-to-bring.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { type BringHooks, useBringSomeone } from "../native-guests/bring-someone.tsx";
import { PayStep, usePayOffer } from "../native-pay/pay-step.tsx";
import { useAnswerPlace } from "./answer-place.ts";
import { useBookingCancel } from "./cancel-booking.ts";
import { useClassLink, useClock, withLink } from "./class-link.tsx";
import { ClassView, type ClassViewFact } from "./class-view.tsx";
import { ClassesView, type ClassesViewDay, type ClassesViewRow } from "./classes-view.tsx";
import { LateCancelSheet } from "./late-cancel-sheet.tsx";
import { type FaceHooks, WhosGoing } from "./whos-going.tsx";

type Hooks = Pick<
  BookingsHooks,
  | "useMyBookings"
  | "useCancel"
  | "useLeaveWaitlist"
  | "useAnswerFreePlace"
  | "useJoinLink"
  | "useWhatToBring"
  | "useChangeGear"
  | "useGoing"
>;

const NOTHING_TO_DO = { actions: [] };

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

/** A booking's status: booked, its waitlist place, or a drop-in not yet paid. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return say("Cancelled by the {term:business}");
  if (booking.state === "waiting") return waitingStatus(booking);
  if (booking.state === "pending") return "Not paid yet";
  return t("gym.bookings.booked");
}

/** The order of a class held while it is paid for, or null: the app may have closed on its page. */
export const toPayFor = (booking: MyBooking): string | null =>
  booking.state === "pending" && booking.classState !== "cancelled" ? booking.dropInOrderId : null;

/** "Thu 10 Dec": the day of a booking that is not today's, in its class's zone. */
function dayOf(booking: MyBooking): string {
  if (!booking.startsAt) return "";
  return formatDay(booking.startsAt, { zone: booking.timeZone, weekday: "short", year: false });
}

/**
 * The member's bookings in two groups: today's by their time ("5:30 pm · Handstands"), the rest
 * with their day ("Thu 10 Dec, 6:00 am · Bodyweight"). A group with nothing in it is left out.
 */
export function bookingDays(
  bookings: readonly MyBooking[],
  open: (booking: MyBooking) => void,
): ClassesViewDay[] {
  const today: ClassesViewRow[] = [];
  const later: ClassesViewRow[] = [];
  for (const b of bookings) {
    if (!isShownBooking(b)) continue;
    const isToday = dateIn(b.startsAt, b.timeZone) === todayIn(b.timeZone);
    (isToday ? today : later).push({
      id: b.id,
      title: isToday ? timeAndTitle(b) : `${dayOf(b)}, ${timeAndTitle(b)}`,
      detail: lengthAndCoach(b, coachOf(b), b.stream?.name, b.location?.name),
      status: statusOf(b),
      mine: b.classState !== "cancelled" && b.state !== "pending",
      onPress: () => open(b),
    });
  }
  return [
    { id: "today", label: t("gym.bookings.today"), rows: today },
    { id: "later", label: t("gym.bookings.comingUp"), rows: later },
  ].filter((day) => day.rows.length > 0);
}

/** A booking's facts on its own page: who and where, when it was booked, the free cancel. */
export function bookingFacts(booking: MyBooking, now = Date.now()): ClassViewFact[] {
  const facts: ClassViewFact[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value) facts.push({ label, value });
  };
  add(t("gym.bookings.coach"), coachOf(booking, true));
  if (booking.classState === "cancelled") return facts;
  if (booking.online?.joining) add(t("gym.bookings.yourPlace"), t("gym.classes.joiningOnline"));
  else add(t("gym.bookings.where"), whereLabel(booking));
  if (booking.online) {
    add(t("gym.classes.online"), linkLine(booking.online, booking.timeZone, now));
  }
  if (booking.state === "waiting") {
    return [...facts, ...askFacts(booking)];
  }
  add(t("gym.bookings.booked"), bookedAtLabel(booking));
  add(t("gym.bookings.cancelForFree"), cancelByLabel(booking));
  return facts;
}

/** Their own place in a class still to come, there in person: they can bring somebody (stage 181). */
export function canBringTo(
  booking: MyBooking,
  now: number,
): booking is MyBooking & { classId: string } {
  return (
    Boolean(booking.classId) &&
    booking.state === "booked" &&
    booking.classState !== "cancelled" &&
    !booking.online?.joining &&
    Date.parse(booking.startsAt ?? "") > now
  );
}

export function BookingsScreen({
  title = t("gym.app.titleBookings"),
  bookings,
  openAt,
  seeClasses,
  pay,
  photos,
  guests,
}: {
  /** The screen's title, which an opened booking's way back names. */
  title?: string;
  bookings: Hooks;
  /** The booking to open on, by its id: the list when it is over, or not theirs. */
  openAt?: string | undefined;
  /** The way to the timetable, from the screen with nothing booked: "See classes" unless named. */
  seeClasses?: { label?: string; onPress: () => void };
  /** Paying by card in the app (stage 171), for a class held and not paid for yet. */
  pay?: PayInApp | undefined;
  /** Opens the pictures of who is going. Their initials without it. */
  photos?: FaceHooks | undefined;
  /** `createGuestsHooks`. With it, a member whose plan lets them can bring somebody (stage 181). */
  guests?: BringHooks | undefined;
}) {
  const mine = bookings.useMyBookings({});
  const [openId, setOpenId] = useState<string | null>(openAt ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const cancelling = useBookingCancel({
    bookings,
    onDone: (booking, done) => {
      setOpenId((id) => (id === booking.id ? null : id));
      setNotice(done.said);
      mine.refetch?.();
    },
    onRefused: () => void mine.refetch?.(),
  });

  const answering = useAnswerPlace({
    bookings,
    onDone: (booking, done) => {
      setOpenId((id) => (id === booking.id ? null : id));
      setNotice(done.said);
      mine.refetch?.();
    },
    onRefused: () => void mine.refetch?.(),
  });

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // A booking that is over (cancelled, left) has no page: the list is shown.
  const opened = mine.data?.bookings.find((b) => b.id === openId && isShownBooking(b));
  useWholeScreen(Boolean(opened));
  const unpaid = opened ? toPayFor(opened) : null;
  const offer = usePayOffer(pay, unpaid ? undefined : null);
  const now = useClock();
  const link = useClassLink(bookings, opened && hasPlace(opened) ? opened : null, now);
  const bring = useBring(
    { useState },
    bookings,
    opened && opened.classState !== "cancelled" ? { bookingId: opened.id } : null,
    { locked: Date.parse(opened?.startsAt ?? "") <= now },
  );

  const guest = useBringSomeone(
    guests,
    opened && canBringTo(opened, now) ? { object: "bookings.class", id: opened.classId } : null,
    opened?.title ?? "Class",
    () => void mine.refetch?.(),
  );

  if (!mine.data)
    return (
      <Screen title={title}>
        {mine.error ? (
          <Text tone="danger" accessibilityRole="alert">
            We could not load your bookings.
          </Text>
        ) : (
          <PageSkeleton shape="list" label="your bookings" />
        )}
      </Screen>
    );
  if (guest.page) return guest.page;
  if (opened && unpaid && pay && offer?.on) {
    const over = (message: string) => {
      setOpenId(null);
      setNotice(message);
      void mine.refetch?.();
    };
    return (
      <PayStep
        keep
        pay={pay}
        order={{ id: unpaid, minutes: null }}
        what={[{ title: opened.title ?? "Class" }, { title: classTime(opened) }]}
        back={title}
        onBack={() => setOpenId(null)}
        onPaid={() => over(classPaidWords(opened))}
        onGone={over}
        onPaying={over}
      />
    );
  }
  return (
    <View style={{ flex: 1 }}>
      {opened ? (
        <ClassView
          back={title}
          onBack={() => {
            setOpenId(null);
            cancelling.clear();
            answering.clear();
          }}
          className={opened.title ?? "Class"}
          when={classTime(opened)}
          facts={bookingFacts(opened, now)}
          rows={guest.rows}
          going={
            <WhosGoing
              bookings={bookings}
              photos={photos}
              klass={{ id: opened.classId, state: opened.classState, endsAt: opened.endsAt }}
              now={now}
            />
          }
          notice={
            opened.classState === "cancelled"
              ? { title: cancelledWords(opened) }
              : opened.state === "waiting"
                ? waitingNotice(opened)
                : null
          }
          problem={answering.problemOf(opened) ?? cancelling.problemOf(opened)}
          {...(opened.classState === "cancelled"
            ? NOTHING_TO_DO
            : withLink(
                answering.footOf(opened, bring.ready) ?? {
                  ...(bring.line ? { line: bring.line } : {}),
                  ...cancelling.footOf(opened),
                },
                link,
              ))}
        >
          <WhatToBring bring={bring} />
        </ClassView>
      ) : null}
      <LateCancelSheet late={opened ? cancelling.lateOf(opened) : null} />
      {opened ? null : (
        <ClassesView
          title={title}
          days={bookingDays(mine.data.bookings, (b) => {
            setOpenId(b.id);
            setNotice(null);
            cancelling.clear();
            answering.clear();
          })}
          problem={cancelling.problem}
          notice={notice ? { message: notice } : null}
          empty={{
            title: t("gym.bookings.nothingBooked"),
            action: seeClasses
              ? {
                  label: seeClasses.label ?? t("gym.bookings.seeClasses"),
                  onPress: seeClasses.onPress,
                }
              : null,
          }}
        />
      )}
    </View>
  );
}
