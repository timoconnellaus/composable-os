// The link of an online class, for whoever is booked (stage 154): nothing until the host's time for
// it, then a button that opens it in a new tab. The host gives the link by its own clock, and only
// to the booking's owner; it is asked for when the button is drawn and is never in the timetable.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { linkOpen } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import type { TimetableViewAction } from "./timetable-view.tsx";

/** The clock, looked at every half minute: a link opens and a class ends while the page is up. */
export function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** What a booked online class offers: its link once it is open, or a line when there is none. */
export function useClassLink(
  bookings: Pick<BookingsHooks, "useJoinLink">,
  booking: {
    id: string;
    online: { opensAt: string | null; closesAt: string | null } | null;
  } | null,
  now: number,
): { line?: string; action?: TimetableViewAction } {
  const open = Boolean(booking && linkOpen(booking.online, now));
  const answer = bookings.useJoinLink({ bookingId: booking?.id ?? "" }, open);
  if (!open) return {};
  const again: TimetableViewAction = {
    key: "again",
    label: t("gym.classes.tryAgain"),
    onPress: () => void answer.refetch?.(),
  };
  if (answer.error) return { line: t("gym.classes.linkFailed"), action: again };
  const action: TimetableViewAction = {
    key: "link",
    label: t("gym.classes.openLink"),
    variant: "default",
  };
  if (!answer.data) return { action: { ...action, disabled: true } };
  const link = "link" in answer.data ? answer.data.link : null;
  return link
    ? { action: { ...action, href: link } }
    : { line: t("gym.classes.linkMissing"), action: again };
}
