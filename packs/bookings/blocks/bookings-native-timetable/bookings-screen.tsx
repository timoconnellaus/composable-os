// The member's bookings in the gym's app (stage 96 step 8): the next one, then the rest coming up,
// from x.bookings.mine, drawn by BookingsView; a booking opens on its own page (BookingView) to
// cancel it. Whether a cancel is in time is the host's answer, asked first and confirmed.
// Not designed yet (stage 96 step 8's Status), so the old timetable's way stays around the views:
// the host's answer after a press, the cancel's question (Confirm cancel or Keep it), loading.
// The views' other states (a place came free, a class the gym cancelled) wait on data the host
// does not give yet.
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import {
  bookedAtLabel,
  cancelByLabel,
  classTime,
  lengthAndCoach,
  nearDay,
  refusalMessage,
  waitlistPlace,
} from "@composable-os/pack-bookings/client";
import { type ReactNode, useState } from "react";
import { View } from "react-native";
import { Button } from "../native-base/button.tsx";
import { Text } from "../native-base/text.tsx";
import { BookingView } from "./booking-view.tsx";
import { BookingsView, type BookingsViewProps } from "./bookings-view.tsx";

type Hooks = Pick<BookingsHooks, "useMyBookings" | "useCancel">;

/** The states of a booking that still holds (or waits for) a place. */
const LIVE = new Set(["booked", "waiting", "pending"]);

const CANCEL_FAILED = "We could not cancel that just now. Check the connection and try again.";

/** A booking's status: booked, its waitlist place, or a drop-in not yet paid. */
function statusOf(booking: MyBooking): string {
  if (booking.classState === "cancelled") return "Cancelled by the gym";
  if (booking.state === "waiting") return waitlistPlace(booking.position);
  if (booking.state === "pending") return "Not paid yet";
  return "Booked";
}

/** The bookings view's props: the next booking in the hero, the rest under "Coming up". */
export function bookingsProps(
  bookings: readonly MyBooking[],
  open: (booking: MyBooking) => void,
  seeClasses: BookingsViewProps["nothingBookedAction"],
): BookingsViewProps {
  const live = bookings.filter((b) => LIVE.has(b.state ?? ""));
  const [next, ...rest] = live;
  return {
    empty: live.length === 0,
    className: next?.title ?? "",
    line: next
      ? [classTime(next), next.staffMember, statusOf(next)].filter(Boolean).join(" · ")
      : "",
    // The hero's kicker: the day of the next one ("Today", "Tomorrow", "Thu 10 Dec").
    when: next?.startsAt ? nearDay(next.startsAt, next.timeZone) : "",
    nativeHeroPress: next ? () => open(next) : undefined,
    day: "Coming up",
    count: String(rest.length),
    itemRows: rest.map((b, i) => ({
      id: b.id,
      title: `${classTime(b)} · ${b.title ?? "Class"}`,
      lengthAndCoach: lengthAndCoach(b, b.staffMember, b.stream?.name),
      status: statusOf(b),
      divider: i > 0,
      onPress: () => open(b),
    })),
    nothingBookedAction: seeClasses,
    // A class the gym cancelled is drawn in the view's own rows, with why: the host does not say
    // why yet, so it is a row with its status.
    itemRows2: [],
  };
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
  const [message, setMessage] = useState<string | null>(null);
  const [preview, setPreview] = useState<{
    state: "cancelled" | "late_cancelled";
    message: string;
  } | null>(null);
  const done = (text: string) => {
    setMessage(text);
    setPreview(null);
    mine.refetch?.();
  };
  const opened = mine.data?.bookings.find((b) => b.id === openId);

  async function askCancel(booking: MyBooking) {
    try {
      const asked = await cancel.mutateAsync({ bookingId: booking.id });
      if (asked.result === "refused") done(refusalMessage(asked, booking.timeZone));
      else setPreview({ state: asked.state, message: asked.message });
    } catch {
      done(CANCEL_FAILED);
    }
  }

  async function confirmCancel(booking: MyBooking) {
    if (!preview) return;
    try {
      const result = await cancel.mutateAsync({
        bookingId: booking.id,
        confirm: true,
        expect: preview.state,
      });
      setOpenId(null);
      done(
        result.result === "refused"
          ? refusalMessage(result, booking.timeZone)
          : `${booking.title ?? "Class"}: ${result.message}`,
      );
    } catch {
      done(CANCEL_FAILED);
    }
  }

  let view: ReactNode = null;
  if (opened) {
    view = (
      <BookingView
        className={opened.title ?? "Class"}
        when={classTime(opened)}
        bookingsBack={() => {
          setOpenId(null);
          setPreview(null);
        }}
        value={opened.staffMember ?? ""}
        value2={opened.room ?? ""}
        value3={bookedAtLabel(opened)}
        value4={cancelByLabel(opened)}
        cancelPress={() => void askCancel(opened)}
        // Not built yet: the late cancel drawn as its own state (stage 96 step 8's Status).
        value5=""
        timeZone={opened.timeZone ?? null}
        summary=""
        cancelLatePress={() => void askCancel(opened)}
      />
    );
  } else if (mine.data) {
    view = (
      <BookingsView
        {...bookingsProps(
          mine.data.bookings,
          (b) => {
            setOpenId(b.id);
            setMessage(null);
          },
          onSeeClasses ? { label: "See classes", onPress: onSeeClasses } : null,
        )}
      />
    );
  }
  return (
    <View style={{ flex: 1 }}>
      {/* Not designed yet: the host's answer after a press. */}
      {message ? <Text accessibilityRole="alert">{message}</Text> : null}
      {mine.isPending ? (
        <Text tone="muted" accessibilityRole="progressbar">
          Loading your bookings…
        </Text>
      ) : null}
      {mine.error ? <Text accessibilityRole="alert">We could not load your bookings.</Text> : null}
      {/* Not designed yet: the cancel's question, in time or late, as the host says it. */}
      {opened && preview ? (
        <View>
          <Text>{preview.message}</Text>
          <Button
            label="Confirm cancel"
            busy={cancel.isPending}
            onPress={() => void confirmCancel(opened)}
          />
          <Button label="Keep it" quiet onPress={() => setPreview(null)} />
        </View>
      ) : null}
      {view}
    </View>
  );
}
