// Home, the first tab of a gym's app: the member's next booking as the card in the brand's colour,
// pressed to open it, or the way to book when they have none; then what other packs put on Home
// (`TabParts`: the news, and later posts, events and challenges). Follows the owner's drawing
// (.kim/mockups/gym/five-tabs/, screen "home"). The booking is the host's answer
// (x.bookings.mine, soonest first); nothing is worked out here but which one to show.
import type { BookingsHooks, MyBooking } from "@composable-os/pack-bookings/client";
import { hasPlace, startsLabel } from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";
import { MakeUpsPart } from "../bookings-native-make-ups/make-ups-part.tsx";
import { Button } from "../native-base/button.tsx";
import { Hero } from "../native-base/hero.tsx";
import { Screen } from "../native-base/screen.tsx";
import { TabParts } from "../native-base/tab-parts.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

/** The booking to show: the soonest with a place held, in a class that still runs. */
export function nextBooking(bookings: readonly MyBooking[]): MyBooking | undefined {
  return bookings.find((b) => hasPlace(b) && b.classState !== "cancelled");
}

/** "Today 5:30 pm · Tess Walker". */
export function nextLine(booking: MyBooking): string {
  const when = startsLabel(booking);
  return [when.charAt(0).toUpperCase() + when.slice(1), booking.staffMember]
    .filter(Boolean)
    .join(" · ");
}

export function HomeScreen({
  bookings,
  onOpenBooking,
  onBook,
  show,
  bookLabel = t("gym.app.home.bookAClass"),
}: {
  bookings: Pick<BookingsHooks, "useMyBookings"> & ComponentProps<typeof MakeUpsPart>["bookings"];
  onOpenBooking: (bookingId: string) => void;
  onBook: () => void;
  /** Opens a screen over Home. */
  show: ComponentProps<typeof MakeUpsPart>["context"]["show"];
  /** What "Nothing booked" offers. */
  bookLabel?: string;
}) {
  const mine = bookings.useMyBookings({});
  const next = nextBooking(mine.data?.bookings ?? []);
  return (
    <Screen title={t("gym.app.titleHome")}>
      {next ? (
        <Hero
          kicker={t("gym.app.home.next")}
          title={next.title ?? "Class"}
          line={nextLine(next)}
          onPress={() => onOpenBooking(next.id)}
        />
      ) : mine.data ? (
        <View style={styles.none}>
          <Text size="body" weight="semibold">
            {t("gym.bookings.nothingBooked")}
          </Text>
          <Button label={bookLabel} onPress={onBook} />
        </View>
      ) : mine.error ? (
        <View style={styles.none}>
          <Text tone="danger" accessibilityRole="alert">
            {t("gym.app.home.notLoaded")}
          </Text>
          <Button quiet label={t("gym.app.home.tryAgain")} onPress={() => void mine.refetch?.()} />
        </View>
      ) : (
        <View style={styles.none}>
          <Text tone="muted" accessibilityRole="progressbar">
            {t("gym.app.home.loading")}
          </Text>
        </View>
      )}
      <MakeUpsPart bookings={bookings} context={{ from: t("gym.app.titleHome"), show }} />
      <TabParts />
    </Screen>
  );
}

const styles = StyleSheet.create({
  none: {
    gap: 12,
    padding: theme.space.md,
    borderRadius: 12,
    backgroundColor: theme.color.surface,
  },
});
