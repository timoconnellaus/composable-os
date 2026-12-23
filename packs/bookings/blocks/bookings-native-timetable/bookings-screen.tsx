// The member's bookings in the gym's app: today's, then the rest coming up, from x.bookings.mine,
// drawn by ClassesView; a booking opens on its own page (ClassView) to cancel it. Both views are
// written by hand to match the mock-up the owner agreed (ADR 1770). Whether a cancel is in time is
// the host's answer, asked first and confirmed on the page, with what it costs.
// Not designed yet, so the old way stays around the views: loading and a failed load. Not built:
// a place that came free and why the gym cancelled a class (the host does not say yet).
import { dateIn, formatDay, todayIn } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import {
  bookedAtLabel,
  cancelByLabel,
  classTime,
  lengthAndCoach,
  refusalMessage,
  timeAndTitle,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Text } from "../native-base/text.tsx";
import { ClassView, type ClassViewAction, type ClassViewFact } from "./class-view.tsx";
import { ClassesView, type ClassesViewDay, type ClassesViewRow } from "./classes-view.tsx";

type Hooks = Pick<BookingsHooks, "useMyBookings" | "useCancel">;

/** The states of a booking that still holds (or waits for) a place. */
const LIVE = new Set(["booked", "waiting", "pending"]);

const CANCEL_FAILED = "We could not cancel that just now. Check the connection and try again.";

/** How long the list says what just happened. */
const NOTICE_MS = 8000;

/** A booking's status: booked, its waitlist place, or a drop-in not yet paid. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return "Cancelled by the gym";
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
      detail: lengthAndCoach(b, b.staffMember, b.stream?.name),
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
  add(t("gym.bookings.where"), booking.room);
  if (booking.state === "waiting") {
    add(t("gym.bookings.yourPlace"), waitlistPlace(booking.position));
    return facts;
  }
  add(t("gym.bookings.booked"), bookedAtLabel(booking));
  add(t("gym.bookings.cancelForFree"), cancelByLabel(booking));
  return facts;
}

export function BookingsScreen({
  bookings,
  onSeeClasses,
}: {
  bookings: Hooks;
  /** Opens the timetable, from the screen with nothing booked. */
  onSeeClasses?: () => void;
}) {
  const mine = bookings.useMyBookings({});
  const cancel = bookings.useCancel();
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // A cancel the host has answered for, waiting for the member's yes.
  const [asked, setAsked] = useState<{
    state: "cancelled" | "late_cancelled";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const refuse = (text: string) => {
    setProblem(text);
    setAsked(null);
    mine.refetch?.();
  };
  const opened = mine.data?.bookings.find((b) => b.id === openId);

  async function askCancel(booking: MyBooking) {
    setProblem(null);
    try {
      const answer = await cancel.mutateAsync({ bookingId: booking.id });
      if (answer.result === "refused") refuse(refusalMessage(answer, booking.timeZone));
      else setAsked({ state: answer.state, message: answer.message });
    } catch {
      refuse(CANCEL_FAILED);
    }
  }

  async function confirmCancel(booking: MyBooking, expect: "cancelled" | "late_cancelled") {
    try {
      const result = await cancel.mutateAsync({ bookingId: booking.id, confirm: true, expect });
      if (result.result === "refused") {
        refuse(refusalMessage(result, booking.timeZone));
        return;
      }
      setAsked(null);
      setOpenId(null);
      setNotice(`${booking.title ?? "Class"}: ${result.message}`);
      mine.refetch?.();
    } catch {
      refuse(CANCEL_FAILED);
    }
  }

  /** What the foot of an opened booking offers, and the line that goes with it. */
  function footOf(booking: MyBooking): { line?: string; actions: ClassViewAction[] } {
    const waiting = booking.state === "waiting";
    if (asked) {
      return {
        line: asked.message,
        actions: [
          {
            label: waiting
              ? t("gym.app.class.leaveWaitlist")
              : asked.state === "late_cancelled"
                ? t("gym.app.booking.cancelLate")
                : t("gym.app.booking.cancel"),
            destructive: true,
            busy: cancel.isPending,
            onPress: () => void confirmCancel(booking, asked.state),
          },
          {
            label: waiting ? t("gym.bookings.stayOnWaitlist") : t("gym.bookings.keepBooking"),
            quiet: true,
            onPress: () => setAsked(null),
          },
        ],
      };
    }
    return {
      actions: [
        waiting
          ? {
              label: t("gym.app.class.leaveWaitlist"),
              destructive: true,
              busy: cancel.isPending,
              onPress: () => void askCancel(booking),
            }
          : {
              label: t("gym.app.booking.cancel"),
              quiet: true,
              busy: cancel.isPending,
              onPress: () => void askCancel(booking),
            },
      ],
    };
  }

  return (
    <View style={{ flex: 1 }}>
      {mine.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading your bookings…
        </Text>
      ) : null}
      {mine.error ? <Text accessibilityRole="alert">We could not load your bookings.</Text> : null}
      {opened ? (
        <ClassView
          back={t("gym.bookings.bookings")}
          onBack={() => {
            setOpenId(null);
            setAsked(null);
            setProblem(null);
          }}
          className={opened.title ?? "Class"}
          when={classTime(opened)}
          facts={bookingFacts(opened)}
          problem={problem}
          {...footOf(opened)}
        />
      ) : mine.data ? (
        <ClassesView
          title={t("gym.app.titleBookings")}
          days={bookingDays(mine.data.bookings, (b) => {
            setOpenId(b.id);
            setNotice(null);
            setProblem(null);
            setAsked(null);
          })}
          problem={problem}
          notice={notice ? { message: notice } : null}
          empty={{
            title: t("gym.bookings.nothingBooked"),
            action: onSeeClasses
              ? { label: t("gym.bookings.seeClasses"), onPress: onSeeClasses }
              : null,
          }}
        />
      ) : null}
    </View>
  );
}
