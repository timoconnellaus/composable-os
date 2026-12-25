// The member's bookings in the gym's app: today's, then the rest coming up, from x.bookings.mine,
// drawn by ClassesView; a booking opens on its own page (ClassView) to cancel it. Both views are
// written by hand to match the mock-up the owner agreed (ADR 1770). Whether a cancel is in time is
// the host's answer, asked first and confirmed on the page, with what it costs.
// A class the business cancelled stays until its day has passed, with what it wrote for its
// members. One joined online has its link here once it is open (stage 154).
// Not designed yet, so the old way stays: loading and a failed load. Not built:
// a place that came free.
import { dateIn, formatDay, say, todayIn } from "@composable-os/client";
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import {
  bookedAtLabel,
  cancelByLabel,
  cancelledWords,
  classTime,
  coachOf,
  lengthAndCoach,
  linkLine,
  refusalMessage,
  timeAndTitle,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { useWholeScreen } from "../native-base/whole-screen.ts";
import { useClassLink, useClock, withLink } from "./class-link.tsx";
import { ClassView, type ClassViewAction, type ClassViewFact } from "./class-view.tsx";
import { ClassesView, type ClassesViewDay, type ClassesViewRow } from "./classes-view.tsx";

type Hooks = Pick<
  BookingsHooks,
  "useMyBookings" | "useCancel" | "useLeaveWaitlist" | "useJoinLink"
>;

/** The states of a booking that still holds (or waits for) a place. */
const LIVE = new Set(["booked", "waiting", "pending"]);

/** Whether a booking is still theirs to see: one live, or of a class the business cancelled. */
const isShown = (b: MyBooking): boolean =>
  LIVE.has(b.state ?? "") ||
  (b.classState === "cancelled" && b.startsAt !== null && Date.parse(b.startsAt) > Date.now());

const NOTHING_TO_DO = { actions: [] };

const CANCEL_FAILED = "We could not cancel that just now. Check the connection and try again.";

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
    if (!isShown(b)) continue;
    const isToday = dateIn(b.startsAt, b.timeZone) === todayIn(b.timeZone);
    (isToday ? today : later).push({
      id: b.id,
      title: isToday ? timeAndTitle(b) : `${dayOf(b)}, ${timeAndTitle(b)}`,
      detail: lengthAndCoach(b, coachOf(b), b.stream?.name),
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
  else add(t("gym.bookings.where"), booking.room);
  if (booking.online) {
    add(t("gym.classes.online"), linkLine(booking.online, booking.timeZone, now));
  }
  if (booking.state === "waiting") {
    add(t("gym.bookings.yourPlace"), waitlistPlace(booking.position));
    return facts;
  }
  add(t("gym.bookings.booked"), bookedAtLabel(booking));
  add(t("gym.bookings.cancelForFree"), cancelByLabel(booking));
  return facts;
}

/**
 * What waits for the member's yes on a booking's page: a cancel the host has answered for (in
 * time or late, and what it costs), or leaving the waitlist.
 */
type Asked = { bookingId: string } & (
  | { kind: "cancel"; state: "cancelled" | "late_cancelled"; message: string }
  | { kind: "leave" }
);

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
  const leave = bookings.useLeaveWaitlist();
  const [openId, setOpenId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // What was refused, with the booking it was refused for, and what waits for the member's yes:
  // an answer that comes back after they have moved on never lands on another booking.
  const [problem, setProblem] = useState<{ bookingId: string; text: string } | null>(null);
  const [asked, setAsked] = useState<Asked | null>(null);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const refuse = (bookingId: string, text: string) => {
    setProblem({ bookingId, text });
    mine.refetch?.();
  };
  // A booking that is over (cancelled, left) has no page: the list is shown.
  const opened = mine.data?.bookings.find((b) => b.id === openId && isShown(b));
  const answering = cancel.isPending || leave.isPending;
  useWholeScreen(Boolean(opened));
  const now = useClock();
  const link = useClassLink(bookings, opened?.state === "booked" ? opened : null, now);

  /** Asks the host what a cancel would do: in time or late, and what it costs. */
  async function askCancel(booking: MyBooking) {
    setProblem(null);
    try {
      const answer = await cancel.mutateAsync({ bookingId: booking.id });
      if (answer.result === "refused") {
        refuse(booking.id, refusalMessage(answer, booking.timeZone));
      } else {
        setAsked({
          kind: "cancel",
          bookingId: booking.id,
          state: answer.state,
          message: answer.message,
        });
      }
    } catch {
      refuse(booking.id, CANCEL_FAILED);
    }
  }

  /** The member's yes: the cancel as the host answered it, or off the waitlist. */
  async function confirm(booking: MyBooking, sure: Asked) {
    const name = booking.title ?? "Class";
    setProblem(null);
    try {
      let said: string;
      if (sure.kind === "leave") {
        const result = await leave.mutateAsync({ bookingId: booking.id });
        if (result.result === "refused") {
          setAsked(null);
          refuse(booking.id, result.message);
          return;
        }
        said = `${name}: you left the waitlist.`;
      } else {
        const result = await cancel.mutateAsync({
          bookingId: booking.id,
          confirm: true,
          expect: sure.state,
        });
        if (result.result === "refused") {
          setAsked(null);
          refuse(booking.id, refusalMessage(result, booking.timeZone));
          return;
        }
        said = `${name}: ${result.message}`;
      }
      setAsked(null);
      setOpenId((id) => (id === booking.id ? null : id));
      setNotice(said);
      mine.refetch?.();
    } catch {
      refuse(booking.id, CANCEL_FAILED);
    }
  }

  /** What the foot of an opened booking offers, and the line that goes with it. */
  function footOf(booking: MyBooking): { line?: string; actions: ClassViewAction[] } {
    if (asked && asked.bookingId === booking.id) {
      const leaving = asked.kind === "leave";
      return {
        line: leaving
          ? t("gym.bookings.leaveWaitlist", { className: booking.title ?? "Class" })
          : asked.message,
        actions: [
          {
            label: leaving
              ? t("gym.app.class.leaveWaitlist")
              : asked.state === "late_cancelled"
                ? t("gym.app.booking.cancelLate")
                : t("gym.app.booking.cancel"),
            destructive: true,
            busy: answering,
            onPress: () => void confirm(booking, asked),
          },
          {
            label: leaving ? t("gym.bookings.stayOnWaitlist") : t("gym.bookings.keepBooking"),
            quiet: true,
            // Not while the yes is on its way: the answer would come back to a closed question.
            disabled: answering,
            onPress: () => setAsked(null),
          },
        ],
      };
    }
    if (booking.state === "waiting") {
      return {
        actions: [
          {
            label: t("gym.app.class.leaveWaitlist"),
            destructive: true,
            onPress: () => {
              setProblem(null);
              setAsked({ kind: "leave", bookingId: booking.id });
            },
          },
        ],
      };
    }
    // A drop-in not paid yet is not cancelled here: its hold on the place runs out by itself.
    if (booking.state !== "booked") return { actions: [] };
    return {
      actions: [
        {
          label: t("gym.app.booking.cancel"),
          quiet: true,
          busy: cancel.isPending,
          onPress: () => void askCancel(booking),
        },
      ],
    };
  }

  if (!mine.data)
    return (
      <Screen title={t("gym.app.titleBookings")}>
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
          back={t("gym.bookings.bookings")}
          onBack={() => {
            setOpenId(null);
            setAsked(null);
            setProblem(null);
          }}
          className={opened.title ?? "Class"}
          when={classTime(opened)}
          facts={bookingFacts(opened, now)}
          notice={opened.classState === "cancelled" ? { title: cancelledWords(opened) } : null}
          problem={problem?.bookingId === opened.id ? problem.text : null}
          {...(opened.classState === "cancelled" ? NOTHING_TO_DO : withLink(footOf(opened), link))}
        />
      ) : (
        <ClassesView
          title={t("gym.app.titleBookings")}
          days={bookingDays(mine.data.bookings, (b) => {
            setOpenId(b.id);
            setNotice(null);
            setProblem(null);
            setAsked(null);
          })}
          problem={problem?.text}
          notice={notice ? { message: notice } : null}
          empty={{
            title: t("gym.bookings.nothingBooked"),
            action: onSeeClasses
              ? { label: t("gym.bookings.seeClasses"), onPress: onSeeClasses }
              : null,
          }}
        />
      )}
    </View>
  );
}
