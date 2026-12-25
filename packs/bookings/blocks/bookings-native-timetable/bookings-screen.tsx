// The member's bookings in the gym's app: today's, then the rest coming up, from x.bookings.mine,
// drawn by ClassesView; a booking opens on its own page (ClassView) to cancel it. Both views are
// written by hand to match the mock-up the owner agreed (ADR 1770). Cancelling is
// cancel-booking.ts, which the calendar's own page for a booking uses too.
// Not designed yet, so the old way stays: loading and a failed load. Not built:
// a place that came free and why the gym cancelled a class (the host does not say yet).
import { dateIn, formatDay, say, todayIn } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import {
  bookedAtLabel,
  cancelByLabel,
  classTime,
  lengthAndCoach,
  timeAndTitle,
  waitlistPlace,
  whereLabel,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { useBookingCancel } from "./cancel-booking.ts";
import { ClassView, type ClassViewFact } from "./class-view.tsx";
import { ClassesView, type ClassesViewDay, type ClassesViewRow } from "./classes-view.tsx";

type Hooks = Pick<BookingsHooks, "useMyBookings" | "useCancel" | "useLeaveWaitlist">;

/** The states of a booking that still holds (or waits for) a place. */
const LIVE = new Set(["booked", "waiting", "pending"]);

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

/** A booking's status: booked, its waitlist place, or a drop-in not yet paid. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return say("Cancelled by the {term:business}");
  if (booking.state === "waiting") return waitlistPlace(booking.position);
  if (booking.state === "pending") return "Not paid yet";
  return t("gym.bookings.booked");
}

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
    if (!LIVE.has(b.state ?? "")) continue;
    const isToday = dateIn(b.startsAt, b.timeZone) === todayIn(b.timeZone);
    (isToday ? today : later).push({
      id: b.id,
      title: isToday ? timeAndTitle(b) : `${dayOf(b)}, ${timeAndTitle(b)}`,
      detail: lengthAndCoach(b, b.staffMember, b.stream?.name, b.location?.name),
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
export function bookingFacts(booking: MyBooking): ClassViewFact[] {
  const facts: ClassViewFact[] = [];
  const add = (label: string, value: string | null | undefined) => {
    if (value) facts.push({ label, value });
  };
  add(t("gym.bookings.coach"), booking.staffMember);
  add(t("gym.bookings.where"), whereLabel(booking));
  if (booking.state === "waiting") {
    add(t("gym.bookings.yourPlace"), waitlistPlace(booking.position));
    return facts;
  }
  add(t("gym.bookings.booked"), bookedAtLabel(booking));
  add(t("gym.bookings.cancelForFree"), cancelByLabel(booking));
  return facts;
}

export function BookingsScreen({
  title = t("gym.app.titleBookings"),
  bookings,
  openAt,
  seeClasses,
}: {
  /** The screen's title, which an opened booking's way back names. */
  title?: string;
  bookings: Hooks;
  /** The booking to open on, by its id: the list when it is over, or not theirs. */
  openAt?: string | undefined;
  /** The way to the timetable, from the screen with nothing booked: "See classes" unless named. */
  seeClasses?: { label?: string; onPress: () => void };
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

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  // A booking that is over (cancelled, left) has no page: the list is shown.
  const opened = mine.data?.bookings.find((b) => b.id === openId && LIVE.has(b.state ?? ""));
  useWholeScreen(Boolean(opened));

  if (!mine.data)
    return (
      <Screen title={title}>
        {mine.error ? (
          <Text tone="danger" accessibilityRole="alert">
            We could not load your bookings.
          </Text>
        ) : (
          <Text tone="muted" accessibilityRole="progressbar">
            Loading your bookings…
          </Text>
        )}
      </Screen>
    );
  return (
    <View style={{ flex: 1 }}>
      {opened ? (
        <ClassView
          back={title}
          onBack={() => {
            setOpenId(null);
            cancelling.clear();
          }}
          className={opened.title ?? "Class"}
          when={classTime(opened)}
          facts={bookingFacts(opened)}
          problem={cancelling.problemOf(opened)}
          {...cancelling.footOf(opened)}
        />
      ) : (
        <ClassesView
          title={title}
          days={bookingDays(mine.data.bookings, (b) => {
            setOpenId(b.id);
            setNotice(null);
            cancelling.clear();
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
