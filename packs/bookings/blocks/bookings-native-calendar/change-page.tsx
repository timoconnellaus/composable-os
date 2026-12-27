// "Change to": the other times one booked class can be changed to, each with its press (stage 166).
// Written by hand from the shared phone parts, to match the drawing the owner agreed
// (.kim/mockups/gym/classes/, "change"). Which times those are, and whether one still has a place at
// the press, is the host's answer: the old place is given up only as the new one is held.
import {
  type BookingsHooks,
  dayAndTime,
  type MyBooking,
  placesLabel,
  type TimetableClass,
  useBookingChange,
} from "@composable-os/pack-bookings/client";
import { t } from "@composable-os/pack-bookings/messages";
import { Fragment, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, View, Text as Words } from "react-native";
import { BackHeader } from "../native-base/back-header.tsx";
import { Button } from "../native-base/button.tsx";
import { List } from "../native-base/list.tsx";
import { Banner } from "../native-base/notice.tsx";
import { PageSkeleton } from "../native-base/page-skeleton.tsx";
import { Screen } from "../native-base/screen.tsx";
import { Text } from "../native-base/text.tsx";
import { theme } from "../native-base/theme.ts";

export function ChangePage({
  bookings,
  booking,
  onBack,
  onChanged,
  onStale,
}: {
  bookings: Pick<BookingsHooks, "useChangeOptions" | "useChange">;
  booking: MyBooking;
  onBack: () => void;
  /** "Moved to Fri 5 Feb, 6:00 am". */
  onChanged: (said: string) => void;
  onStale: () => void;
}) {
  const change = useBookingChange({ useState }, bookings, booking.id, {
    changed: onChanged,
    stale: onStale,
  });
  const from = booking.startsAt ? dayAndTime(booking.startsAt, booking.timeZone) : "";
  return (
    <Screen>
      <BackHeader
        back={booking.title ?? "Class"}
        onBack={onBack}
        title={t("gym.repeat.changeTo")}
        line={t("gym.repeat.changeFrom", { when: from })}
      />
      {change.problem ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="polite">
          <Banner tone="attention" message={change.problem} />
        </View>
      ) : null}
      {change.failed ? (
        <>
          <Text tone="danger" accessibilityRole="alert">
            {t("gym.repeat.noAnswer")}
          </Text>
          <Button quiet label={t("gym.app.home.tryAgain")} onPress={change.again} />
        </>
      ) : change.loading ? (
        <PageSkeleton shape="list" label="other times" />
      ) : change.classes.length ? (
        <List>
          {change.classes.map((klass, i) => (
            <Fragment key={klass.id}>
              {i > 0 ? <View style={styles.divider} /> : null}
              <TimeRow
                klass={klass}
                busy={change.to === klass.id}
                disabled={change.to !== null}
                onPress={() => void change.changeTo(klass.id)}
              />
            </Fragment>
          ))}
        </List>
      ) : change.problem ? null : (
        <Text tone="muted">{t("gym.repeat.changeNone")}</Text>
      )}
    </Screen>
  );
}

/** One time: when, who coaches it and the places left. The whole row is the press. */
function TimeRow({
  klass,
  busy,
  disabled,
  onPress,
}: {
  klass: TimetableClass;
  busy: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const when = klass.startsAt ? dayAndTime(klass.startsAt, klass.timeZone) : "";
  const detail = [klass.staffMember?.name, klass.location?.name, placesLabel(klass.places)]
    .filter(Boolean)
    .join(" · ");
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${t("gym.repeat.changeTo")} ${when}, ${detail}`}
      aria-busy={busy}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      style={styles.row}
    >
      <View style={styles.words}>
        <Words style={styles.when}>{when}</Words>
        <Words style={styles.detail}>{detail}</Words>
      </View>
      <View style={[styles.pill, disabled && !busy ? styles.off : null]}>
        {busy ? (
          <View aria-hidden>
            <ActivityIndicator color={theme.color.onPrimary} />
          </View>
        ) : (
          <Words style={styles.change}>{t("gym.repeat.change")}</Words>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  divider: { height: 1, alignSelf: "stretch", backgroundColor: theme.color.border },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 64,
    paddingLeft: theme.space.md,
    paddingRight: 12,
    paddingVertical: 12,
  },
  words: { flex: 1, minWidth: 0, gap: 2 },
  when: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    lineHeight: 19,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
    color: theme.color.text,
  },
  detail: {
    fontFamily: theme.font.family,
    fontSize: theme.font.small,
    lineHeight: 16,
    color: theme.color.muted,
  },
  pill: {
    minWidth: 84,
    minHeight: 40,
    paddingHorizontal: theme.space.md,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 20,
    backgroundColor: theme.color.primary,
  },
  change: {
    fontFamily: theme.font.family,
    fontSize: theme.font.body,
    fontWeight: "600",
    color: theme.color.onPrimary,
  },
  off: { opacity: 0.5 },
});
