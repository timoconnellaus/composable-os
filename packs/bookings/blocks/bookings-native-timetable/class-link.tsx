// The link of an online class, for whoever is booked (stage 154): nothing until the host's time for
// it, then a button that opens it. The host gives the link by its own clock, and only to the
// booking's owner; it is asked for when the button is drawn and is never in the timetable.
import type { BookingsHooks } from "@composable-os/pack-bookings/client";
import { linkOpen } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { useEffect, useState } from "react";
import { Linking } from "react-native";
import type { ClassViewAction } from "./class-view.tsx";

/** The clock, looked at every half minute: a link opens and a class ends while the screen is up. */
export function useClock(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * What the foot of a booked online class offers: the button once the link is open, and a line when
 * there is no link to give. Nothing for a class that is not online, or before its time.
 */
export function useClassLink(
  bookings: Pick<BookingsHooks, "useJoinLink">,
  booking: {
    id: string;
    online: { opensAt: string | null; closesAt: string | null } | null;
  } | null,
  now: number,
): { line?: string; action?: ClassViewAction } {
  const open = Boolean(booking && linkOpen(booking.online, now));
  const answer = bookings.useJoinLink({ bookingId: booking?.id ?? "" }, open);
  if (!open) return {};
  const again = {
    label: t("gym.classes.tryAgain"),
    quiet: true,
    onPress: () => answer.refetch?.(),
  };
  if (answer.error) return { line: t("gym.classes.linkFailed"), action: again };
  const label = t("gym.classes.openLink");
  if (!answer.data) return { action: { label, busy: true, onPress: () => undefined } };
  const link = "link" in answer.data ? answer.data.link : null;
  if (!link) return { line: t("gym.classes.linkMissing"), action: again };
  return {
    action: { label, onPress: () => void Linking.openURL(link).catch(() => undefined) },
  };
}

/** The foot of a booking's page with the link first: joining is what they came for. */
export const withLink = (
  foot: { line?: string; actions: ClassViewAction[] },
  link: { line?: string; action?: ClassViewAction },
): { line?: string; actions: ClassViewAction[] } => ({
  ...foot,
  ...(link.line ? { line: link.line } : {}),
  actions: link.action ? [link.action, ...foot.actions] : foot.actions,
});
